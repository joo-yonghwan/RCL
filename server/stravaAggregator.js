/**
 * Server-side in-memory aggregator for 2027 Strava activities.
 * Filters strictly to Road ('Ride') + Indoor ('VirtualRide') in 2027,
 * computes Tier 1/2/3 metrics and time-series buckets, and discards raw GPS/activity payloads.
 */

const ALLOWED_TYPES = new Set(['Ride', 'VirtualRide']);

function computeEddington(dailyKms) {
  const sorted = [...dailyKms].sort((a, b) => b - a);
  let e = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] >= i + 1) e = i + 1;
    else break;
  }
  const target = e + 1;
  const already = sorted.filter((d) => d >= target).length;
  return { e, nextNeeded: Math.max(1, target - already) };
}

function getIsoDate(startDateLocal) {
  if (!startDateLocal || typeof startDateLocal !== 'string') return null;
  return startDateLocal.slice(0, 10);
}

function getLocalMinutes(startDateLocal) {
  if (!startDateLocal || typeof startDateLocal !== 'string' || startDateLocal.length < 16) return 12 * 60;
  const h = Number(startDateLocal.slice(11, 13));
  const m = Number(startDateLocal.slice(14, 16));
  if (!Number.isFinite(h)) return 12 * 60;
  return h * 60 + (Number.isFinite(m) ? m : 0);
}

// Monthly average sunrise/sunset in Seoul (KST, minutes since midnight)
// Dawn: 04:00 ~ sunrise | Day: sunrise ~ (sunset - 60m) | Night: (sunset - 60m) ~ 04:00
const SEOUL_MONTHLY_SUN = [
  { sunrise: 7 * 60 + 45, sunset: 17 * 60 + 38 }, // Jan
  { sunrise: 7 * 60 + 20, sunset: 18 * 60 + 10 }, // Feb
  { sunrise: 6 * 60 + 42, sunset: 18 * 60 + 40 }, // Mar
  { sunrise: 5 * 60 + 57, sunset: 19 * 60 + 8 },  // Apr
  { sunrise: 5 * 60 + 23, sunset: 19 * 60 + 36 }, // May
  { sunrise: 5 * 60 + 11, sunset: 19 * 60 + 55 }, // Jun
  { sunrise: 5 * 60 + 24, sunset: 19 * 60 + 52 }, // Jul
  { sunrise: 5 * 60 + 48, sunset: 19 * 60 + 23 }, // Aug
  { sunrise: 6 * 60 + 14, sunset: 18 * 60 + 41 }, // Sep
  { sunrise: 6 * 60 + 40, sunset: 17 * 60 + 58 }, // Oct
  { sunrise: 7 * 60 + 11, sunset: 17 * 60 + 23 }, // Nov
  { sunrise: 7 * 60 + 38, sunset: 17 * 60 + 18 }, // Dec
];

export function aggregateSeasonActivities(rawActivities, options = {}) {
  const {
    seasonYear = 2027,
    privateSettings = {},
    shareWkg = false,
    nowDate = new Date(),
  } = options;

  const weightKg = Number(privateSettings.weightKg) > 0 ? Number(privateSettings.weightKg) : null;
  const ftpWatts = Number(privateSettings.ftpWatts) > 0 ? Number(privateSettings.ftpWatts) : null;
  const maxHrSetting = Number(privateSettings.maxHr) > 0 ? Number(privateSettings.maxHr) : null;

  const yearPrefix = `${seasonYear}-`;
  const rides2027 = (Array.isArray(rawActivities) ? rawActivities : []).filter((a) => {
    const st = a.sport_type || a.type;
    if (!ALLOWED_TYPES.has(st)) return false;
    const iso = getIsoDate(a.start_date_local);
    return iso !== null && iso.startsWith(yearPrefix);
  });

  const yearStartMs = Date.UTC(seasonYear, 0, 1);
  const effectiveEndMs = Math.max(yearStartMs, Math.min(nowDate.getTime(), Date.UTC(seasonYear, 11, 31)));
  const elapsedDays = Math.max(1, Math.floor((effectiveEndMs - yearStartMs) / 86400000) + 1);
  const weekCount = Math.min(53, Math.max(1, Math.ceil(elapsedDays / 7)));

  const monthlyAcc = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    label: `${idx + 1}월`,
    distanceKm: 0,
    elevationM: 0,
    adjustedDistanceKm: 0,
    movingTimeH: 0,
    rides: 0,
  }));

  const weeklyAcc = Array.from({ length: weekCount }, (_, idx) => {
    const wkDate = new Date(yearStartMs + idx * 7 * 86400000);
    return {
      week: idx + 1,
      label: `W${idx + 1}`,
      dateLabel: `${wkDate.getUTCMonth() + 1}/${wkDate.getUTCDate()}`,
      distanceKm: 0,
      elevationM: 0,
      adjustedDistanceKm: 0,
      rides: 0,
      tss: 0,
      re: 0,
      efSum: 0,
      efCnt: 0,
      spdHrSum: 0,
      spdHrCnt: 0,
    };
  });

  const dailyMap = new Map();
  const matrixCounts = Array.from({ length: 7 }, () => [0, 0, 0]);
  const monthlyMatrixCounts = Array.from({ length: 12 }, () => [0, 0, 0]);
  const timeSlotTotals = [0, 0, 0];
  const seasonalSlotCounts = {
    spring: [0, 0, 0],
    summer: [0, 0, 0],
    autumn: [0, 0, 0],
    winter: [0, 0, 0],
  };

  function getSeasonKey(monthIdx) {
    if (monthIdx >= 2 && monthIdx <= 4) return 'spring';
    if (monthIdx >= 5 && monthIdx <= 7) return 'summer';
    if (monthIdx >= 8 && monthIdx <= 10) return 'autumn';
    return 'winter';
  }

  function getMonthlySunSlot(monthIdx, localMins) {
    const sun = SEOUL_MONTHLY_SUN[monthIdx] || SEOUL_MONTHLY_SUN[3];
    const dawnStart = 4 * 60; // 04:00
    const nightStart = sun.sunset - 60; // 일몰 1시간 전부터 야라
    if (localMins >= dawnStart && localMins < sun.sunrise) return 0; // 새벽 (04:00 ~ 일출)
    if (localMins >= sun.sunrise && localMins < nightStart) return 1; // 주간 (일출 ~ 일몰 1시간 전)
    return 2; // 야라 (일몰 1시간 전 ~ 04:00)
  }

  let totalDist = 0;
  let totalElev = 0;
  let totalMovingH = 0;
  let totalElapsedH = 0;
  let totalRides = 0;
  let longestKm = 0;
  let biggestClimb = 0;
  let centuryCount = 0;
  let centuryDist = 0;
  let weekendDist = 0;
  let packRides = 0;

  let powerRides = 0;
  let hrRides = 0;
  let npWeightedSum = 0;
  let npMovingHSum = 0;
  let avgWWeightedSum = 0;
  let peakRatioSum = 0;
  let peakRatioCnt = 0;
  let totalKj = 0;
  let totalRe = 0;
  let peakHrSessions = 0;
  let hrZ2 = 0;
  let hrZ3 = 0;
  let hrZ4Plus = 0;

  const indoorAcc = { distanceKm: 0, elevationM: 0, movingTimeH: 0, rides: 0 };
  const outdoorAcc = { distanceKm: 0, elevationM: 0, movingTimeH: 0, rides: 0 };
  const ioMonthlyAcc = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    label: `${idx + 1}월`,
    outdoorKm: 0,
    indoorKm: 0,
    outdoorElevM: 0,
    indoorElevM: 0,
    outdoorRides: 0,
    indoorRides: 0,
  }));
  const ioWeeklyAcc = Array.from({ length: weekCount }, (_, idx) => {
    const wkDate = new Date(yearStartMs + idx * 7 * 86400000);
    return {
      week: idx + 1,
      label: `W${idx + 1}`,
      dateLabel: `${wkDate.getUTCMonth() + 1}/${wkDate.getUTCDate()}`,
      outdoorKm: 0,
      indoorKm: 0,
      outdoorElevM: 0,
      indoorElevM: 0,
      outdoorRides: 0,
      indoorRides: 0,
    };
  });

  let recent8WLongestKm = 0;
  let recent8WMaxElevM = 0;
  let recent8WDist = 0;
  let recent8WElev = 0;
  const recent8WCutoffMs = effectiveEndMs - 56 * 86400000;

  for (const act of rides2027) {
    const iso = getIsoDate(act.start_date_local);
    if (!iso) continue;
    const dt = new Date(`${iso}T00:00:00Z`);
    const dayMs = dt.getTime();
    const dayOffset = Math.max(0, Math.floor((dayMs - yearStartMs) / 86400000));
    const weekIdx = Math.min(weekCount - 1, Math.floor(dayOffset / 7));
    const monthIdx = dt.getUTCMonth();
    const jsDay = dt.getUTCDay();
    const weekday = jsDay === 0 ? 6 : jsDay - 1;
    const isWeekend = weekday >= 5;

    const km = Math.max(0, (Number(act.distance) || 0) / 1000);
    const elevM = Math.max(0, Number(act.total_elevation_gain) || 0);
    const movingS = Math.max(1, Number(act.moving_time) || 0);
    const elapsedS = Math.max(movingS, Number(act.elapsed_time) || movingS);
    const movingH = movingS / 3600;
    const elapsedH = elapsedS / 3600;
    const speedKmh = km / Math.max(0.01, movingH);
    const adjKm = km + elevM / 100;
    const isIndoor = (act.sport_type || act.type) === 'VirtualRide' || Boolean(act.trainer);

    totalDist += km;
    totalElev += elevM;
    totalMovingH += movingH;
    totalElapsedH += elapsedH;
    totalRides += 1;
    if (isIndoor) {
      indoorAcc.distanceKm += km;
      indoorAcc.elevationM += elevM;
      indoorAcc.movingTimeH += movingH;
      indoorAcc.rides += 1;
      ioMonthlyAcc[monthIdx].indoorKm += km;
      ioMonthlyAcc[monthIdx].indoorElevM += elevM;
      ioMonthlyAcc[monthIdx].indoorRides += 1;
      ioWeeklyAcc[weekIdx].indoorKm += km;
      ioWeeklyAcc[weekIdx].indoorElevM += elevM;
      ioWeeklyAcc[weekIdx].indoorRides += 1;
    } else {
      outdoorAcc.distanceKm += km;
      outdoorAcc.elevationM += elevM;
      outdoorAcc.movingTimeH += movingH;
      outdoorAcc.rides += 1;
      ioMonthlyAcc[monthIdx].outdoorKm += km;
      ioMonthlyAcc[monthIdx].outdoorElevM += elevM;
      ioMonthlyAcc[monthIdx].outdoorRides += 1;
      ioWeeklyAcc[weekIdx].outdoorKm += km;
      ioWeeklyAcc[weekIdx].outdoorElevM += elevM;
      ioWeeklyAcc[weekIdx].outdoorRides += 1;
    }
    if (km > longestKm) longestKm = km;
    if (elevM > biggestClimb) biggestClimb = elevM;
    if (km >= 100) {
      centuryCount += 1;
      centuryDist += km;
    }
    if (isWeekend) weekendDist += km;
    if ((Number(act.athlete_count) || 1) > 1) packRides += 1;

    if (dayMs >= recent8WCutoffMs) {
      recent8WDist += km;
      recent8WElev += elevM;
      if (km > recent8WLongestKm) recent8WLongestKm = km;
      if (elevM > recent8WMaxElevM) recent8WMaxElevM = elevM;
    }

    const localMins = getLocalMinutes(act.start_date_local);
    const seasonKey = getSeasonKey(monthIdx);
    const slot = getMonthlySunSlot(monthIdx, localMins);
    matrixCounts[weekday][slot] += 1;
    monthlyMatrixCounts[monthIdx][slot] += 1;
    timeSlotTotals[slot] += 1;
    seasonalSlotCounts[seasonKey][slot] += 1;

    const curDay = dailyMap.get(iso) || { date: iso, km: 0, elevM: 0, count: 0 };
    curDay.km = Math.round((curDay.km + km) * 10) / 10;
    curDay.elevM = Math.round(curDay.elevM + elevM);
    curDay.count += 1;
    dailyMap.set(iso, curDay);

    monthlyAcc[monthIdx].distanceKm += km;
    monthlyAcc[monthIdx].elevationM += elevM;
    monthlyAcc[monthIdx].adjustedDistanceKm += adjKm;
    monthlyAcc[monthIdx].movingTimeH += movingH;
    monthlyAcc[monthIdx].rides += 1;

    weeklyAcc[weekIdx].distanceKm += km;
    weeklyAcc[weekIdx].elevationM += elevM;
    weeklyAcc[weekIdx].adjustedDistanceKm += adjKm;
    weeklyAcc[weekIdx].rides += 1;

    // Power meter metrics (real device_watts ONLY)
    const hasDeviceWatts = act.device_watts === true && Number(act.average_watts) > 0;
    const avgW = hasDeviceWatts ? Number(act.average_watts) : null;
    const npW = hasDeviceWatts
      ? Number(act.weighted_average_watts) || Number(act.average_watts)
      : null;
    const maxW = hasDeviceWatts && Number(act.max_watts) > 0 ? Number(act.max_watts) : null;
    const kj = hasDeviceWatts && Number(act.kilojoules) > 0 ? Number(act.kilojoules) : null;

    if (hasDeviceWatts && npW && avgW) {
      powerRides += 1;
      npWeightedSum += npW * movingH;
      avgWWeightedSum += avgW * movingH;
      npMovingHSum += movingH;
      if (kj) totalKj += kj;
      if (maxW) {
        peakRatioSum += maxW / avgW;
        peakRatioCnt += 1;
      }
      const effFtp = ftpWatts || Math.max(150, Math.round(npW / 0.78));
      const ifVal = npW / effFtp;
      const tss = (movingS * npW * ifVal) / (effFtp * 3600) * 100;
      weeklyAcc[weekIdx].tss += tss;
    }

    // Heart rate metrics
    const hasHr = act.has_heartrate === true && Number(act.average_heartrate) > 0;
    if (hasHr) {
      hrRides += 1;
      const avgHr = Number(act.average_heartrate);
      const maxHrAct = Number(act.max_heartrate) || avgHr;
      const re = Number(act.suffer_score) || Math.round(movingH * 50);
      totalRe += re;
      weeklyAcc[weekIdx].re += re;
      weeklyAcc[weekIdx].spdHrSum += speedKmh / avgHr;
      weeklyAcc[weekIdx].spdHrCnt += 1;

      if (hasDeviceWatts && npW) {
        weeklyAcc[weekIdx].efSum += npW / avgHr;
        weeklyAcc[weekIdx].efCnt += 1;
      }

      const refMaxHr = maxHrSetting || 185;
      const hrPct = avgHr / refMaxHr;
      if (hrPct < 0.72) hrZ2 += 1;
      else if (hrPct < 0.82) hrZ3 += 1;
      else hrZ4Plus += 1;

      if (maxHrAct >= refMaxHr * 0.9) peakHrSessions += 1;
    }
  }

  const daily = [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date));
  let maxRestGapDays = 0;
  for (let i = 1; i < daily.length; i++) {
    const gap = Math.round(
      (new Date(`${daily[i].date}T00:00:00Z`).getTime() -
        new Date(`${daily[i - 1].date}T00:00:00Z`).getTime()) /
        86400000
    ) - 1;
    if (gap > maxRestGapDays) maxRestGapDays = gap;
  }

  const hasPower = powerRides > 0;
  const hasHr = hrRides > 0;

  let cumDist = 0;
  let cumElev = 0;
  let cumAdj = 0;
  let ctl = 0;
  let atl = 0;
  let activeWeeks = 0;
  let curStreak = 0;
  let longestStreak = 0;

  const weekly = weeklyAcc.map((w) => {
    cumDist += w.distanceKm;
    cumElev += w.elevationM;
    cumAdj += w.adjustedDistanceKm;

    if (w.rides > 0) {
      activeWeeks += 1;
      curStreak += 1;
      if (curStreak > longestStreak) longestStreak = curStreak;
    } else {
      curStreak = 0;
    }

    let wCtl = null;
    let wAtl = null;
    let wTsb = null;
    if (hasPower) {
      const dailyTss = w.tss / 7;
      ctl = ctl + (dailyTss - ctl) * (7 / 42);
      atl = atl + (dailyTss - atl) * 0.65;
      wCtl = Math.round(ctl * 10) / 10;
      wAtl = Math.round(atl * 10) / 10;
      wTsb = Math.round((ctl - atl) * 10) / 10;
    }

    return {
      week: w.week,
      label: w.label,
      dateLabel: w.dateLabel,
      distanceKm: Math.round(w.distanceKm),
      elevationM: Math.round(w.elevationM),
      adjustedDistanceKm: Math.round(w.adjustedDistanceKm),
      rides: w.rides,
      cumDistanceKm: Math.round(cumDist),
      cumElevationM: Math.round(cumElev),
      cumAdjustedDistanceKm: Math.round(cumAdj),
      ctl: wCtl,
      atl: wAtl,
      tsb: wTsb,
      relativeEffort: hasHr ? Math.round(w.re) : null,
      efPower: hasPower && w.efCnt > 0 ? Math.round((w.efSum / w.efCnt) * 100) / 100 : null,
      efSpeedHr: hasHr && w.spdHrCnt > 0 ? Math.round((w.spdHrSum / w.spdHrCnt) * 1000) / 1000 : null,
    };
  });

  const monthly = monthlyAcc.map((m) => ({
    ...m,
    distanceKm: Math.round(m.distanceKm),
    elevationM: Math.round(m.elevationM),
    adjustedDistanceKm: Math.round(m.adjustedDistanceKm),
    movingTimeH: Math.round(m.movingTimeH * 10) / 10,
  }));

  const recent4W = weekly.slice(-4);
  const last4WAvg =
    recent4W.length > 0 ? recent4W.reduce((s, w) => s + w.distanceKm, 0) / recent4W.length : 0;
  const seasonAvg = totalDist / weekCount;
  const momentum4W = seasonAvg > 0 ? Math.round((last4WAvg / seasonAvg) * 100) / 100 : 1;

  const { e: eddingtonE, nextNeeded: eddingtonNextDaysNeeded } = computeEddington(
    daily.map((d) => d.km)
  );

  const avgSpeedKmh = totalMovingH > 0 ? Math.round((totalDist / totalMovingH) * 10) / 10 : 0;
  const climbingIndex = totalDist > 0 ? Math.round((totalElev / totalDist) * 10) / 10 : 0;
  const coffeeRatioPct =
    totalElapsedH > 0
      ? Math.round(((totalElapsedH - totalMovingH) / totalElapsedH) * 1000) / 10
      : 0;
  const gradeAdjustedSpeedKmh = Math.round((avgSpeedKmh + climbingIndex * 0.22) * 10) / 10;

  const totalSlots = Math.max(1, timeSlotTotals[0] + timeSlotTotals[1] + timeSlotTotals[2]);
  const dawnPct = Math.round((timeSlotTotals[0] / totalSlots) * 100);
  const dayPct = Math.round((timeSlotTotals[1] / totalSlots) * 100);
  const nightPct = Math.max(0, 100 - dawnPct - dayPct);

  const weekdayHourMatrix = [];
  for (let wd = 0; wd < 7; wd++) {
    for (let sl = 0; sl < 3; sl++) {
      weekdayHourMatrix.push([wd, sl, matrixCounts[wd][sl]]);
    }
  }

  const monthlyHourMatrix = [];
  for (let m = 0; m < 12; m++) {
    for (let sl = 0; sl < 3; sl++) {
      monthlyHourMatrix.push([m, sl, monthlyMatrixCounts[m][sl]]);
    }
  }

  const avgNpWatts = hasPower && npMovingHSum > 0 ? Math.round(npWeightedSum / npMovingHSum) : null;
  const avgWatts = hasPower && npMovingHSum > 0 ? Math.round(avgWWeightedSum / npMovingHSum) : null;
  const vi = avgNpWatts && avgWatts ? Math.round((avgNpWatts / avgWatts) * 100) / 100 : null;
  const peakRatio = peakRatioCnt > 0 ? Math.round((peakRatioSum / peakRatioCnt) * 10) / 10 : null;

  const validEfPower = weekly.map((w) => w.efPower).filter((v) => v !== null);
  const validEfSpdHr = weekly.map((w) => w.efSpeedHr).filter((v) => v !== null);
  const efSeries = validEfPower.length >= 2 ? validEfPower : validEfSpdHr;
  let efGrowthPct = null;
  if (efSeries.length >= 2) {
    const half = Math.max(1, Math.floor(efSeries.length / 2));
    const early = efSeries.slice(0, half).reduce((a, b) => a + b, 0) / half;
    const recent = efSeries.slice(-half).reduce((a, b) => a + b, 0) / half;
    if (early > 0) efGrowthPct = Math.round(((recent - early) / early) * 1000) / 10;
  }

  const totalHrZones = hrZ2 + hrZ3 + hrZ4Plus;
  const hrZonePct =
    totalHrZones > 0
      ? {
          z2: Math.round((hrZ2 / totalHrZones) * 100),
          z3: Math.round((hrZ3 / totalHrZones) * 100),
          z4Plus: Math.max(
            0,
            100 - Math.round((hrZ2 / totalHrZones) * 100) - Math.round((hrZ3 / totalHrZones) * 100)
          ),
        }
      : null;

  const lastW = weekly[weekly.length - 1] || {};
  const syncedAtIso = nowDate.toISOString();
  const cacheExpiresIso = new Date(nowDate.getTime() + 7 * 86400000).toISOString().slice(0, 10);

  const toSeasonPct = (arr) => {
    const tot = arr[0] + arr[1] + arr[2];
    if (tot <= 0) return { dawn: 0, day: 0, night: 0, rides: 0 };
    const d = Math.round((arr[0] / tot) * 100);
    const dy = Math.round((arr[1] / tot) * 100);
    return { dawn: d, day: dy, night: Math.max(0, 100 - d - dy), rides: tot };
  };
  const seasonalGoldenTime = {
    spring: toSeasonPct(seasonalSlotCounts.spring),
    summer: toSeasonPct(seasonalSlotCounts.summer),
    autumn: toSeasonPct(seasonalSlotCounts.autumn),
    winter: toSeasonPct(seasonalSlotCounts.winter),
  };

  const indoorOutdoor = {
    indoor: {
      distanceKm: Math.round(indoorAcc.distanceKm),
      elevationM: Math.round(indoorAcc.elevationM),
      adjustedDistanceKm: Math.round(indoorAcc.distanceKm + indoorAcc.elevationM / 100),
      movingTimeH: Math.round(indoorAcc.movingTimeH * 10) / 10,
      rides: indoorAcc.rides,
      avgSpeedKmh:
        indoorAcc.movingTimeH > 0
          ? Math.round((indoorAcc.distanceKm / indoorAcc.movingTimeH) * 10) / 10
          : 0,
    },
    outdoor: {
      distanceKm: Math.round(outdoorAcc.distanceKm),
      elevationM: Math.round(outdoorAcc.elevationM),
      adjustedDistanceKm: Math.round(outdoorAcc.distanceKm + outdoorAcc.elevationM / 100),
      movingTimeH: Math.round(outdoorAcc.movingTimeH * 10) / 10,
      rides: outdoorAcc.rides,
      avgSpeedKmh:
        outdoorAcc.movingTimeH > 0
          ? Math.round((outdoorAcc.distanceKm / outdoorAcc.movingTimeH) * 10) / 10
          : 0,
    },
    indoorDistanceSharePct:
      totalDist > 0 ? Math.round((indoorAcc.distanceKm / totalDist) * 1000) / 10 : 0,
    indoorRideSharePct:
      totalRides > 0 ? Math.round((indoorAcc.rides / totalRides) * 1000) / 10 : 0,
    monthly: ioMonthlyAcc.map((m) => ({
      month: m.month,
      label: m.label,
      outdoorKm: Math.round(m.outdoorKm),
      indoorKm: Math.round(m.indoorKm),
      outdoorElevM: Math.round(m.outdoorElevM),
      indoorElevM: Math.round(m.indoorElevM),
      outdoorRides: m.outdoorRides,
      indoorRides: m.indoorRides,
    })),
    weekly: ioWeeklyAcc.map((w) => ({
      week: w.week,
      label: w.label,
      dateLabel: w.dateLabel,
      outdoorKm: Math.round(w.outdoorKm),
      indoorKm: Math.round(w.indoorKm),
      outdoorElevM: Math.round(w.outdoorElevM),
      indoorElevM: Math.round(w.indoorElevM),
      outdoorRides: w.outdoorRides,
      indoorRides: w.indoorRides,
    })),
  };

  return {
    season: seasonYear,
    totals: {
      distanceKm: Math.round(totalDist),
      elevationM: Math.round(totalElev),
      adjustedDistanceKm: Math.round(totalDist + totalElev / 100),
      movingTimeH: Math.round(totalMovingH * 10) / 10,
      elapsedTimeH: Math.round(totalElapsedH * 10) / 10,
      rides: totalRides,
      longestRideKm: Math.round(longestKm * 10) / 10,
      biggestClimbM: Math.round(biggestClimb),
      avgSpeedKmh,
      climbingIndexMPerKm: climbingIndex,
      avgDistancePerRideKm: totalRides > 0 ? Math.round((totalDist / totalRides) * 10) / 10 : 0,
      avgElevationPerRideM: totalRides > 0 ? Math.round(totalElev / totalRides) : 0,
      centuryRideCount: centuryCount,
      centuryDistanceSharePct:
        totalDist > 0 ? Math.round((centuryDist / totalDist) * 1000) / 10 : 0,
      coffeeRatioPct,
      gradeAdjustedSpeedKmh,
      packRideRatioPct: totalRides > 0 ? Math.round((packRides / totalRides) * 100) : 0,
      projectedYearEndKm: Math.round((totalDist / elapsedDays) * 365),
      projectedYearEndElevM: Math.round((totalElev / elapsedDays) * 365),
    },
    rhythm: {
      eddingtonE,
      eddingtonNextDaysNeeded,
      activeDays: daily.length,
      activeWeeks,
      longestWeeklyStreak: longestStreak,
      maxRestGapDays,
      momentum4W,
      weekendRatioPct: totalDist > 0 ? Math.round((weekendDist / totalDist) * 100) : 0,
      goldenTimePct: { dawn: dawnPct, day: dayPct, night: nightPct },
      seasonalGoldenTime,
      weekdayHourMatrix,
      monthlyHourMatrix,
    },
    sensor: {
      hasPower,
      hasHr,
      avgNpWatts,
      avgWatts,
      vi,
      peakRatio,
      totalKj: hasPower ? Math.round(totalKj) : null,
      wPerKg:
        shareWkg && hasPower && weightKg && avgNpWatts
          ? Math.round((avgNpWatts / weightKg) * 100) / 100
          : null,
      ftpWPerKg:
        shareWkg && hasPower && weightKg && ftpWatts
          ? Math.round((ftpWatts / weightKg) * 100) / 100
          : null,
      avgIf: hasPower && ftpWatts && avgNpWatts ? Math.round((avgNpWatts / ftpWatts) * 100) / 100 : null,
      currentCtl: lastW.ctl ?? null,
      currentAtl: lastW.atl ?? null,
      currentTsb: lastW.tsb ?? null,
      totalRelativeEffort: hasHr ? Math.round(totalRe) : null,
      hrZonePct,
      peakHrSessions: hasHr ? peakHrSessions : null,
      avgEfPower:
        validEfPower.length > 0
          ? Math.round((validEfPower.reduce((a, b) => a + b, 0) / validEfPower.length) * 100) / 100
          : null,
      efGrowthPct,
      avgEfSpeedHr:
        validEfSpdHr.length > 0
          ? Math.round((validEfSpdHr.reduce((a, b) => a + b, 0) / validEfSpdHr.length) * 1000) /
            1000
          : null,
      recent8WLongestKm: Math.round(recent8WLongestKm * 10) / 10,
      recent8WMaxElevM: Math.round(recent8WMaxElevM),
      recent8WAvgWeeklyKm: Math.round((recent8WDist / 8) * 10) / 10,
      recent8WAvgWeeklyElevM: Math.round(recent8WElev / 8),
    },
    indoorOutdoor,
    monthly,
    weekly,
    daily,
    syncedAt: syncedAtIso,
    cacheExpiresAt: cacheExpiresIso,
  };
}

export const aggregate2027Activities = aggregateSeasonActivities;

/**
 * Matches completed Gran Fondo race dates against 2027 Strava rides (no raw GPS stored).
 */
export function matchGranFondoRaceResults(rawActivities, events, userRsvps, ftpWatts) {
  const rides = (Array.isArray(rawActivities) ? rawActivities : []).filter((a) =>
    ALLOWED_TYPES.has(a.sport_type || a.type)
  );
  const matched = [];

  for (const ev of events) {
    const rsvp = userRsvps.find((r) => r.eventId === ev.id && r.attending);
    if (!rsvp) continue;
    const course = ev.courses?.find((c) => c.id === rsvp.courseId) || ev.courses?.[0];
    if (!course) continue;

    const sameDayRides = rides
      .filter((a) => getIsoDate(a.start_date_local) === ev.eventDate)
      .sort((a, b) => (Number(b.distance) || 0) - (Number(a.distance) || 0));

    const best = sameDayRides[0];
    if (!best) continue;
    const distKm = Math.round(((Number(best.distance) || 0) / 1000) * 10) / 10;
    if (distKm < course.distanceKm * 0.65) continue;

    const movingMin = Math.max(1, Math.round((Number(best.moving_time) || 0) / 60));
    const elapsedMin = Math.max(movingMin, Math.round((Number(best.elapsed_time) || 0) / 60));
    const avgSpeedKmh = Math.round((distKm / (movingMin / 60)) * 10) / 10;
    const hasPower = best.device_watts === true && Number(best.average_watts) > 0;
    const npWatts = hasPower
      ? Math.round(Number(best.weighted_average_watts) || Number(best.average_watts))
      : null;
    const avgHr = best.has_heartrate && Number(best.average_heartrate) > 0
      ? Math.round(Number(best.average_heartrate))
      : null;

    matched.push({
      eventId: ev.id,
      courseId: course.id,
      distanceKm: distKm,
      elevationM: Math.round(Number(best.total_elevation_gain) || 0),
      movingTimeMin: movingMin,
      elapsedTimeMin: elapsedMin,
      avgSpeedKmh,
      npWatts,
      ifVal: npWatts && ftpWatts ? Math.round((npWatts / ftpWatts) * 100) / 100 : null,
      kj: hasPower && Number(best.kilojoules) > 0 ? Math.round(Number(best.kilojoules)) : null,
      avgHr,
      maxHr: best.has_heartrate && Number(best.max_heartrate) > 0
        ? Math.round(Number(best.max_heartrate))
        : null,
      ef: npWatts && avgHr ? Math.round((npWatts / avgHr) * 100) / 100 : null,
      readinessSnapshot: 80,
      deviceName: typeof best.device_name === 'string' && best.device_name ? best.device_name : 'Strava Recorded',
    });
  }
  return matched;
}
