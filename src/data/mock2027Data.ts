import type {
  CrewInvite,
  DailyActivityBucket,
  FeedbackItem,
  GranFondoEvent,
  MonthlyBucket,
  RiderProfile,
  WeeklyBucket,
} from '../types';

export const SIMULATED_TODAY = '2027-04-25';
export const CURRENT_USER_UID = 'rider-doyun';
export const DEFAULT_PREVIEW_CREW_SELECTION: string[] = [
  'rider-seoyeon',
  'rider-junho',
  'rider-minjae',
  'rider-haeun',
  'rider-taehoon',
];
export const PILOT_STRAVA_LIMIT = 10;

// Deterministic PRNG so mock 2027 time-series stays reproducible and consistent across reloads
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface RiderSeedConfig {
  uid: string;
  name: string;
  initials: string;
  role: 'admin' | 'member';
  color: string;
  tagline: string;
  seed: number;
  hasPower: boolean;
  hasHr: boolean;
  shareWkg: boolean;
  weightKg: number | null;
  ftpWatts: number | null;
  maxHr: number | null;
  goalKm: number;
  goalElevM: number;
  weeklyRideProb: number;
  avgRideKm: number;
  elevPerKm: number;
  baseSpeedKmh: number;
  coffeeFactor: number;
  packProb: number;
  weekendBias: number;
  timeBias: [number, number, number]; // dawn, day, night
  momentumTrend: number; // >1 ramping up in April, <1 tapering/resting
  efStart: number | null;
  efEnd: number | null;
  viBase: number | null;
  peakRatioBase: number | null;
  hrZoneBias: [number, number, number] | null;
  centuryBonus: number;
}

const RIDER_CONFIGS: RiderSeedConfig[] = [
  {
    uid: 'rider-doyun',
    name: '홍길동',
    initials: '길동',
    role: 'admin',
    color: '#FC4C02',
    tagline: '올라운더 · 설악 208km 준비중',
    seed: 202701,
    hasPower: true,
    hasHr: true,
    shareWkg: true,
    weightKg: 68,
    ftpWatts: 262,
    maxHr: 186,
    goalKm: 8000,
    goalElevM: 95000,
    weeklyRideProb: 0.54,
    avgRideKm: 64,
    elevPerKm: 13.8,
    baseSpeedKmh: 28.9,
    coffeeFactor: 0.13,
    packProb: 0.58,
    weekendBias: 0.62,
    timeBias: [0.46, 0.34, 0.2],
    momentumTrend: 1.28,
    efStart: 1.38,
    efEnd: 1.51,
    viBase: 1.09,
    peakRatioBase: 3.4,
    hrZoneBias: [48, 34, 18],
    centuryBonus: 5,
  },
  {
    uid: 'rider-seoyeon',
    name: '박서연',
    initials: '서연',
    role: 'member',
    color: '#2563EB',
    tagline: '산악 클라이머 · 업힐 밀도 1위',
    seed: 202702,
    hasPower: true,
    hasHr: true,
    shareWkg: true,
    weightKg: 54,
    ftpWatts: 218,
    maxHr: 192,
    goalKm: 6800,
    goalElevM: 110000,
    weeklyRideProb: 0.48,
    avgRideKm: 59,
    elevPerKm: 19.2,
    baseSpeedKmh: 26.8,
    coffeeFactor: 0.11,
    packProb: 0.44,
    weekendBias: 0.58,
    timeBias: [0.54, 0.3, 0.16],
    momentumTrend: 1.34,
    efStart: 1.19,
    efEnd: 1.34,
    viBase: 1.14,
    peakRatioBase: 3.1,
    hrZoneBias: [42, 36, 22],
    centuryBonus: 3,
  },
  {
    uid: 'rider-junho',
    name: '이준호',
    initials: '준호',
    role: 'member',
    color: '#16A34A',
    tagline: '평지 항속 디젤 · 거리 선두',
    seed: 202703,
    hasPower: true,
    hasHr: true,
    shareWkg: true,
    weightKg: 74,
    ftpWatts: 278,
    maxHr: 182,
    goalKm: 9500,
    goalElevM: 65000,
    weeklyRideProb: 0.58,
    avgRideKm: 71,
    elevPerKm: 7.4,
    baseSpeedKmh: 31.6,
    coffeeFactor: 0.08,
    packProb: 0.34,
    weekendBias: 0.51,
    timeBias: [0.22, 0.28, 0.5],
    momentumTrend: 1.06,
    efStart: 1.54,
    efEnd: 1.62,
    viBase: 1.03,
    peakRatioBase: 2.7,
    hrZoneBias: [61, 27, 12],
    centuryBonus: 7,
  },
  {
    uid: 'rider-minjae',
    name: '최민재',
    initials: '민재',
    role: 'member',
    color: '#9333EA',
    tagline: '주말 그란폰도 전사 · 펀처',
    seed: 202704,
    hasPower: true,
    hasHr: true,
    shareWkg: false, // opt-out of W/kg crew share!
    weightKg: 71,
    ftpWatts: 252,
    maxHr: 188,
    goalKm: 6000,
    goalElevM: 75000,
    weeklyRideProb: 0.33,
    avgRideKm: 82,
    elevPerKm: 13.1,
    baseSpeedKmh: 28.4,
    coffeeFactor: 0.19,
    packProb: 0.72,
    weekendBias: 0.84,
    timeBias: [0.32, 0.56, 0.12],
    momentumTrend: 0.88,
    efStart: 1.36,
    efEnd: 1.41,
    viBase: 1.19,
    peakRatioBase: 3.9,
    hrZoneBias: [34, 38, 28],
    centuryBonus: 4,
  },
  {
    uid: 'rider-haeun',
    name: '정하은',
    initials: '하은',
    role: 'member',
    color: '#E11D48',
    tagline: '새벽 개근러 · 심박 기반 훈련',
    seed: 202705,
    hasPower: false,
    hasHr: true,
    shareWkg: false,
    weightKg: null,
    ftpWatts: null,
    maxHr: 189,
    goalKm: 5500,
    goalElevM: 55000,
    weeklyRideProb: 0.56,
    avgRideKm: 44,
    elevPerKm: 10.6,
    baseSpeedKmh: 26.2,
    coffeeFactor: 0.15,
    packProb: 0.61,
    weekendBias: 0.43,
    timeBias: [0.68, 0.2, 0.12],
    momentumTrend: 1.21,
    efStart: null,
    efEnd: null,
    viBase: null,
    peakRatioBase: null,
    hrZoneBias: [58, 30, 12],
    centuryBonus: 1,
  },
  {
    uid: 'rider-jiwoo',
    name: '한지우',
    initials: '지우',
    role: 'member',
    color: '#CA8A04',
    tagline: '카페·보급 투어러 · 즐라파',
    seed: 202706,
    hasPower: false,
    hasHr: false,
    shareWkg: false,
    weightKg: null,
    ftpWatts: null,
    maxHr: null,
    goalKm: 3500,
    goalElevM: 32000,
    weeklyRideProb: 0.28,
    avgRideKm: 48,
    elevPerKm: 9.2,
    baseSpeedKmh: 24.4,
    coffeeFactor: 0.31,
    packProb: 0.78,
    weekendBias: 0.79,
    timeBias: [0.2, 0.62, 0.18],
    momentumTrend: 0.68,
    efStart: null,
    efEnd: null,
    viBase: null,
    peakRatioBase: null,
    hrZoneBias: null,
    centuryBonus: 0,
  },
  {
    uid: 'rider-taehoon',
    name: '최태훈',
    initials: '태훈',
    role: 'member',
    color: '#0D9488',
    tagline: '평지 TT 크루저 · 퇴근 야라파',
    seed: 202707,
    hasPower: true,
    hasHr: true,
    shareWkg: true,
    weightKg: 74,
    ftpWatts: 255,
    maxHr: 184,
    goalKm: 7000,
    goalElevM: 50000,
    weeklyRideProb: 0.48,
    avgRideKm: 56,
    elevPerKm: 6.8,
    baseSpeedKmh: 31.1,
    coffeeFactor: 0.08,
    packProb: 0.44,
    weekendBias: 0.48,
    timeBias: [0.15, 0.3, 0.55],
    momentumTrend: 1.09,
    efStart: 1.32,
    efEnd: 1.42,
    viBase: 1.04,
    peakRatioBase: 2.4,
    hrZoneBias: [52, 34, 14],
    centuryBonus: 3,
  },
  {
    uid: 'rider-yujin',
    name: '강유진',
    initials: '유진',
    role: 'member',
    color: '#DB2777',
    tagline: '주말 그란폰도 챌린저 · 업힐 러버',
    seed: 202708,
    hasPower: false,
    hasHr: true,
    shareWkg: false,
    weightKg: null,
    ftpWatts: null,
    maxHr: 192,
    goalKm: 4800,
    goalElevM: 68000,
    weeklyRideProb: 0.41,
    avgRideKm: 62,
    elevPerKm: 15.4,
    baseSpeedKmh: 25.8,
    coffeeFactor: 0.17,
    packProb: 0.66,
    weekendBias: 0.74,
    timeBias: [0.38, 0.48, 0.14],
    momentumTrend: 1.15,
    efStart: null,
    efEnd: null,
    viBase: null,
    peakRatioBase: null,
    hrZoneBias: [42, 38, 20],
    centuryBonus: 2,
  },
];

function computeEddington(dailyKms: number[]): { e: number; nextNeeded: number } {
  const sorted = [...dailyKms].sort((a, b) => b - a);
  let e = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] >= i + 1) {
      e = i + 1;
    } else {
      break;
    }
  }
  const target = e + 1;
  const alreadyMeetingNext = sorted.filter((d) => d >= target).length;
  return { e, nextNeeded: Math.max(1, target - alreadyMeetingNext) };
}

function buildRider(cfg: RiderSeedConfig): RiderProfile {
  const rand = mulberry32(cfg.seed);
  const start = new Date('2027-01-01T00:00:00Z');
  const end = new Date(`${SIMULATED_TODAY}T00:00:00Z`);
  const totalDays = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1; // 115 days

  const daily: DailyActivityBucket[] = [];
  const monthlyAcc: MonthlyBucket[] = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    label: `${idx + 1}월`,
    distanceKm: 0,
    elevationM: 0,
    adjustedDistanceKm: 0,
    movingTimeH: 0,
    rides: 0,
  }));

  const weekCount = 17;
  const weeklyAcc = Array.from({ length: weekCount }, (_, idx) => {
    const wkDate = new Date(start.getTime() + idx * 7 * 86400000);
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

  // Weekday (0=Mon..6=Sun) x Slot (0=Dawn, 1=Day, 2=Night)
  const matrixCounts = Array.from({ length: 7 }, () => [0, 0, 0]);
  const monthlyMatrixCounts = Array.from({ length: 12 }, () => [0, 0, 0]);
  const timeSlotTotals = [0, 0, 0];

  // Shared crew group-ride dates so crew heatmap highlights popular meetup days!
  const crewMeetupDays = new Set([
    '2027-01-16',
    '2027-02-06',
    '2027-02-20',
    '2027-03-06',
    '2027-03-20',
    '2027-04-04', // Hwacheon DMZ Rally!
    '2027-04-17',
    '2027-04-24',
  ]);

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
  let totalKj = 0;
  let peakHrSessions = 0;

  let recent8WLongestKm = 0;
  let recent8WMaxElevM = 0;
  let recent8WDist = 0;
  let recent8WElev = 0;

  let lastRideDayIdx = -1;
  let maxRestGapDays = 0;
  let centuryBoostLeft = cfg.centuryBonus;

  for (let d = 0; d < totalDays; d++) {
    const dt = new Date(start.getTime() + d * 86400000);
    const iso = dt.toISOString().slice(0, 10);
    const jsDay = dt.getUTCDay(); // 0=Sun..6=Sat
    const weekday = jsDay === 0 ? 6 : jsDay - 1; // 0=Mon..6=Sun
    const isWeekend = weekday >= 5;
    const weekIdx = Math.min(weekCount - 1, Math.floor(d / 7));
    const monthIdx = dt.getUTCMonth();

    // Ramp probability across Jan -> Apr using momentumTrend
    const progress = d / totalDays;
    const seasonFactor = 0.8 + 0.4 * progress * cfg.momentumTrend;
    const dayProb =
      cfg.weeklyRideProb *
      (isWeekend ? 1.45 * cfg.weekendBias + 0.4 : 1.15 * (1 - cfg.weekendBias) + 0.25) *
      seasonFactor;

    const isMeetup = crewMeetupDays.has(iso) && rand() < cfg.packProb + 0.28;
    const didRide = isMeetup || rand() < Math.min(0.88, dayProb);

    if (!didRide) continue;

    if (lastRideDayIdx >= 0) {
      maxRestGapDays = Math.max(maxRestGapDays, d - lastRideDayIdx - 1);
    }
    lastRideDayIdx = d;

    let km = cfg.avgRideKm * (0.62 + rand() * 0.78) * (isWeekend ? 1.25 : 0.82);
    if (isWeekend && centuryBoostLeft > 0 && d > 25 && rand() < 0.28) {
      km = 104 + rand() * 58;
      centuryBoostLeft--;
    }
    if (iso === '2027-04-04' && cfg.uid !== 'rider-jiwoo') {
      // Hwacheon DMZ Rally day
      km = 74;
    }
    km = Math.round(km * 10) / 10;

    const elevM = Math.round(km * cfg.elevPerKm * (0.72 + rand() * 0.56));
    const speedKmh = Math.max(
      20,
      cfg.baseSpeedKmh - (elevM / Math.max(1, km) - cfg.elevPerKm) * 0.16 + (rand() - 0.5) * 2.4
    );
    const movingH = km / speedKmh;
    const coffeeRatio = Math.min(0.45, Math.max(0.03, cfg.coffeeFactor + (rand() - 0.5) * 0.08));
    const elapsedH = movingH / (1 - coffeeRatio);

    totalDist += km;
    totalElev += elevM;
    totalMovingH += movingH;
    totalElapsedH += elapsedH;
    totalRides += 1;
    if (km > longestKm) longestKm = km;
    if (elevM > biggestClimb) biggestClimb = elevM;
    if (km >= 100) {
      centuryCount += 1;
      centuryDist += km;
    }
    if (isWeekend) weekendDist += km;
    if (isMeetup || rand() < cfg.packProb) packRides += 1;

    // Recent 8 weeks (last 56 days)
    if (d >= totalDays - 56) {
      recent8WDist += km;
      recent8WElev += elevM;
      if (km > recent8WLongestKm) recent8WLongestKm = km;
      if (elevM > recent8WMaxElevM) recent8WMaxElevM = elevM;
    }

    // Time of day slot
    const rTime = rand();
    const slot = rTime < cfg.timeBias[0] ? 0 : rTime < cfg.timeBias[0] + cfg.timeBias[1] ? 1 : 2;
    matrixCounts[weekday][slot] += 1;
    monthlyMatrixCounts[monthIdx][slot] += 1;
    timeSlotTotals[slot] += 1;

    daily.push({ date: iso, km, elevM, count: 1 });

    const adjKm = km + elevM / 100;
    monthlyAcc[monthIdx].distanceKm += km;
    monthlyAcc[monthIdx].elevationM += elevM;
    monthlyAcc[monthIdx].adjustedDistanceKm += adjKm;
    monthlyAcc[monthIdx].movingTimeH += movingH;
    monthlyAcc[monthIdx].rides += 1;

    weeklyAcc[weekIdx].distanceKm += km;
    weeklyAcc[weekIdx].elevationM += elevM;
    weeklyAcc[weekIdx].adjustedDistanceKm += adjKm;
    weeklyAcc[weekIdx].rides += 1;

    // Sensor calculations per ride
    if (cfg.hasPower && cfg.ftpWatts && cfg.efStart && cfg.efEnd) {
      const intensityFactor = 0.68 + rand() * 0.19;
      const np = cfg.ftpWatts * intensityFactor;
      const rideTss = movingH * intensityFactor * intensityFactor * 100;
      const rideKj = Math.round((np / (cfg.viBase ?? 1.08)) * movingH * 3.6);
      totalKj += rideKj;
      weeklyAcc[weekIdx].tss += rideTss;

      const efCur = cfg.efStart + (cfg.efEnd - cfg.efStart) * progress + (rand() - 0.5) * 0.04;
      weeklyAcc[weekIdx].efSum += efCur;
      weeklyAcc[weekIdx].efCnt += 1;
    }
    if (cfg.hasHr && cfg.maxHr) {
      const avgHr = cfg.maxHr * (0.71 + rand() * 0.13);
      const rideRe = Math.round(movingH * (42 + rand() * 38));
      weeklyAcc[weekIdx].re += rideRe;
      weeklyAcc[weekIdx].spdHrSum += speedKmh / avgHr;
      weeklyAcc[weekIdx].spdHrCnt += 1;
      if (rand() < 0.24) peakHrSessions += 1;
    }
  }

  // Round monthly buckets
  const monthly: MonthlyBucket[] = monthlyAcc.map((m) => ({
    ...m,
    distanceKm: Math.round(m.distanceKm),
    elevationM: Math.round(m.elevationM),
    adjustedDistanceKm: Math.round(m.adjustedDistanceKm),
    movingTimeH: Math.round(m.movingTimeH * 10) / 10,
  }));

  // Compute weekly cumulative + CTL/ATL/TSB + EF
  let cumDist = 0;
  let cumElev = 0;
  let cumAdj = 0;
  let ctl = cfg.hasPower ? 36 + rand() * 14 : 0;
  let atl = ctl;
  let activeWeeks = 0;
  let curStreak = 0;
  let longestStreak = 0;

  const weekly: WeeklyBucket[] = weeklyAcc.map((w) => {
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

    let wCtl: number | null = null;
    let wAtl: number | null = null;
    let wTsb: number | null = null;

    if (cfg.hasPower) {
      // Weekly exponentially weighted approximation of CTL(42d) & ATL(7d)
      const dailyAvgTss = w.tss / 7;
      ctl = ctl + (dailyAvgTss - ctl) * (7 / 42);
      atl = atl + (dailyAvgTss - atl) * 0.65;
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
      relativeEffort: cfg.hasHr ? Math.round(w.re) : null,
      efPower: cfg.hasPower && w.efCnt > 0 ? Math.round((w.efSum / w.efCnt) * 100) / 100 : null,
      efSpeedHr: cfg.hasHr && w.spdHrCnt > 0 ? Math.round((w.spdHrSum / w.spdHrCnt) * 1000) / 1000 : null,
    };
  });

  const last4WDist = weekly.slice(-4).reduce((s, w) => s + w.distanceKm, 0) / 4;
  const seasonAvgWeeklyDist = totalDist / weekCount;
  const momentum4W = Math.round((last4WDist / Math.max(1, seasonAvgWeeklyDist)) * 100) / 100;

  const { e: eddingtonE, nextNeeded: eddingtonNextDaysNeeded } = computeEddington(
    daily.map((x) => x.km)
  );

  const avgSpeedKmh = Math.round((totalDist / Math.max(0.1, totalMovingH)) * 10) / 10;
  const climbingIndex = Math.round((totalElev / Math.max(1, totalDist)) * 10) / 10;
  const adjustedDist = Math.round(totalDist + totalElev / 100);
  const coffeeRatioPct =
    Math.round(((totalElapsedH - totalMovingH) / Math.max(0.1, totalElapsedH)) * 1000) / 10;
  const gradeAdjustedSpeedKmh = Math.round((avgSpeedKmh + climbingIndex * 0.22) * 10) / 10;

  const totalSlots = Math.max(1, timeSlotTotals[0] + timeSlotTotals[1] + timeSlotTotals[2]);
  const weekdayHourMatrix: [number, number, number][] = [];
  for (let wd = 0; wd < 7; wd++) {
    for (let sl = 0; sl < 3; sl++) {
      weekdayHourMatrix.push([wd, sl, matrixCounts[wd][sl]]);
    }
  }
  const monthlyHourMatrix: [number, number, number][] = [];
  for (let m = 0; m < 12; m++) {
    for (let sl = 0; sl < 3; sl++) {
      monthlyHourMatrix.push([m, sl, monthlyMatrixCounts[m][sl]]);
    }
  }

  // Sensor summary stats
  const validEfPower = weekly.map((w) => w.efPower).filter((v): v is number => v !== null);
  const validEfSpdHr = weekly.map((w) => w.efSpeedHr).filter((v): v is number => v !== null);
  const earlyEf =
    validEfPower.length >= 4
      ? validEfPower.slice(0, 4).reduce((a, b) => a + b, 0) / 4
      : validEfSpdHr.length >= 4
        ? validEfSpdHr.slice(0, 4).reduce((a, b) => a + b, 0) / 4
        : null;
  const recentEf =
    validEfPower.length >= 4
      ? validEfPower.slice(-4).reduce((a, b) => a + b, 0) / 4
      : validEfSpdHr.length >= 4
        ? validEfSpdHr.slice(-4).reduce((a, b) => a + b, 0) / 4
        : null;
  const efGrowthPct =
    earlyEf && recentEf ? Math.round(((recentEf - earlyEf) / earlyEf) * 1000) / 10 : null;

  const avgNpWatts =
    cfg.hasPower && cfg.ftpWatts ? Math.round(cfg.ftpWatts * 0.77) : null;
  const avgWatts =
    avgNpWatts && cfg.viBase ? Math.round(avgNpWatts / cfg.viBase) : null;

  const lastW = weekly[weekly.length - 1];

  const mockGearMap: Record<
    string,
    {
      bike: string;
      location: string;
      firstRideAt: string;
      allTimeRides: number;
      allTimeDistanceKm: number;
      allTimeElevationM: number;
      biggestRideKm: number;
    }
  > = {
    'rider-minsu': { bike: 'Specialized S-Works Tarmac SL8', location: '서울, 대한민국', firstRideAt: '2021-05-14', allTimeRides: 612, allTimeDistanceKm: 34820, allTimeElevationM: 382400, biggestRideKm: 214 },
    'rider-seoyeon': { bike: 'Pinarello Dogma F', location: '성남, 경기도', firstRideAt: '2020-03-22', allTimeRides: 748, allTimeDistanceKm: 41250, allTimeElevationM: 612800, biggestRideKm: 226 },
    'rider-junho': { bike: 'Canyon Aeroad CFR', location: '용인, 경기도', firstRideAt: '2022-08-05', allTimeRides: 428, allTimeDistanceKm: 25640, allTimeElevationM: 218500, biggestRideKm: 188 },
    'rider-doyun': { bike: 'Cervélo S5', location: '서울 송파구, 대한민국', firstRideAt: '2021-04-18', allTimeRides: 685, allTimeDistanceKm: 42180, allTimeElevationM: 495200, biggestRideKm: 232 },
    'rider-haeun': { bike: 'Trek Émonda SLR 7', location: '하남, 경기도', firstRideAt: '2023-04-10', allTimeRides: 315, allTimeDistanceKm: 16420, allTimeElevationM: 194300, biggestRideKm: 165 },
    'rider-jiwoo': { bike: 'Giant TCR Advanced Pro', location: '수원, 경기도', firstRideAt: '2024-03-18', allTimeRides: 194, allTimeDistanceKm: 9840, allTimeElevationM: 88200, biggestRideKm: 138 },
    'rider-taehoon': { bike: 'BMC Timemachine Road', location: '분당, 경기도', firstRideAt: '2019-09-01', allTimeRides: 892, allTimeDistanceKm: 52310, allTimeElevationM: 432600, biggestRideKm: 268 },
    'rider-yujin': { bike: 'Colnago V4Rs', location: '서울 강남구, 대한민국', firstRideAt: '2022-05-11', allTimeRides: 462, allTimeDistanceKm: 27900, allTimeElevationM: 312400, biggestRideKm: 205 },
  };
  const mockGear = mockGearMap[cfg.uid] ?? {
    bike: 'Road Bike',
    location: '서울, 대한민국',
    firstRideAt: '2022-06-01',
    allTimeRides: 350,
    allTimeDistanceKm: 18500,
    allTimeElevationM: 185000,
    biggestRideKm: 175,
  };

  return {
    uid: cfg.uid,
    name: cfg.name,
    initials: cfg.initials,
    role: cfg.role,
    color: cfg.color,
    tagline: cfg.tagline,
    stravaConnected: true,
    stravaBike: mockGear.bike,
    stravaLocation: mockGear.location,
    stravaFirstRideAt: mockGear.firstRideAt,
    stravaAllTimeRides: mockGear.allTimeRides,
    stravaAllTimeDistanceKm: mockGear.allTimeDistanceKm,
    stravaAllTimeElevationM: mockGear.allTimeElevationM,
    stravaBiggestRideKm: mockGear.biggestRideKm,
    stravaFriendUids:
      cfg.uid === 'rider-minsu'
        ? ['rider-seoyeon', 'rider-junho', 'rider-doyun', 'rider-haeun']
        : undefined,
    selectedCrewUids: (() => {
      // Mock bidirectional "My Crew" relations for preview mode:
      // - rider-seoyeon, rider-junho: default-selected -> 'mutual' (맞크루)
      // - rider-jiwoo, rider-yujin: default-unselected -> 'registered_me' (나를 등록함)
      // - rider-taehoon: intentionally omitted (undefined) to verify safe handling
      const map: Record<string, string[] | undefined> = {
        'rider-seoyeon': [CURRENT_USER_UID, 'rider-junho', 'rider-haeun'],
        'rider-junho': [CURRENT_USER_UID, 'rider-seoyeon', 'rider-minjae'],
        'rider-minjae': ['rider-seoyeon', 'rider-haeun'],
        'rider-haeun': ['rider-seoyeon', 'rider-minjae'],
        'rider-jiwoo': [CURRENT_USER_UID, 'rider-seoyeon'],
        'rider-yujin': [CURRENT_USER_UID, 'rider-haeun'],
        'rider-taehoon': undefined,
      };
      return map[cfg.uid];
    })(),
    shareInCrew: true,
    shareWkg: cfg.shareWkg,
    lastSyncedAt: '2027-04-25T08:15:00+09:00',
    cacheExpiresAt: '2027-05-02',
    goals2027: {
      distanceKm: cfg.goalKm,
      elevationM: cfg.goalElevM,
    },
    goalsByYear: {
      2025: {
        distanceKm: Math.round((cfg.goalKm * 0.85) / 100) * 100,
        elevationM: Math.round((cfg.goalElevM * 0.85) / 1000) * 1000,
      },
      2026: {
        distanceKm: Math.round((cfg.goalKm * 0.92) / 100) * 100,
        elevationM: Math.round((cfg.goalElevM * 0.92) / 1000) * 1000,
      },
      2027: {
        distanceKm: cfg.goalKm,
        elevationM: cfg.goalElevM,
      },
    },
    hasSavedGoals: true,
    hasSavedGoalsByYear: { 2025: true, 2026: true, 2027: true },
    privateSettings: {
      weightKg: cfg.weightKg,
      ftpWatts: cfg.ftpWatts,
      maxHr: cfg.maxHr,
      history:
        cfg.weightKg || cfg.ftpWatts || cfg.maxHr
          ? [
              {
                effectiveDate: '2025-03-01',
                weightKg: cfg.weightKg ? Math.round((cfg.weightKg + 2.5) * 10) / 10 : null,
                ftpWatts: cfg.ftpWatts ? Math.max(120, cfg.ftpWatts - 16) : null,
                maxHr: cfg.maxHr ? cfg.maxHr + 1 : null,
              },
              {
                effectiveDate: '2026-06-01',
                weightKg: cfg.weightKg ? Math.round((cfg.weightKg + 1.0) * 10) / 10 : null,
                ftpWatts: cfg.ftpWatts ? Math.max(120, cfg.ftpWatts - 7) : null,
                maxHr: cfg.maxHr,
              },
              {
                effectiveDate: '2027-01-01',
                weightKg: cfg.weightKg,
                ftpWatts: cfg.ftpWatts,
                maxHr: cfg.maxHr,
              },
            ]
          : [],
    },
    totals: {
      distanceKm: Math.round(totalDist),
      elevationM: Math.round(totalElev),
      adjustedDistanceKm: adjustedDist,
      movingTimeH: Math.round(totalMovingH * 10) / 10,
      elapsedTimeH: Math.round(totalElapsedH * 10) / 10,
      rides: totalRides,
      longestRideKm: Math.round(longestKm * 10) / 10,
      biggestClimbM: biggestClimb,
      avgSpeedKmh,
      climbingIndexMPerKm: climbingIndex,
      avgDistancePerRideKm: Math.round((totalDist / Math.max(1, totalRides)) * 10) / 10,
      avgElevationPerRideM: Math.round(totalElev / Math.max(1, totalRides)),
      centuryRideCount: centuryCount,
      centuryDistanceSharePct: Math.round((centuryDist / Math.max(1, totalDist)) * 1000) / 10,
      coffeeRatioPct,
      gradeAdjustedSpeedKmh,
      packRideRatioPct: Math.round((packRides / Math.max(1, totalRides)) * 100),
      projectedYearEndKm: Math.round((totalDist / totalDays) * 365),
      projectedYearEndElevM: Math.round((totalElev / totalDays) * 365),
    },
    rhythm: {
      eddingtonE,
      eddingtonNextDaysNeeded,
      activeDays: daily.length,
      activeWeeks,
      longestWeeklyStreak: longestStreak,
      maxRestGapDays,
      momentum4W,
      weekendRatioPct: Math.round((weekendDist / Math.max(1, totalDist)) * 100),
      goldenTimePct: {
        dawn: Math.round((timeSlotTotals[0] / totalSlots) * 100),
        day: Math.round((timeSlotTotals[1] / totalSlots) * 100),
        night: Math.max(
          0,
          100 -
            Math.round((timeSlotTotals[0] / totalSlots) * 100) -
            Math.round((timeSlotTotals[1] / totalSlots) * 100)
        ),
      },
      weekdayHourMatrix,
      monthlyHourMatrix,
    },
    sensor: {
      hasPower: cfg.hasPower,
      hasHr: cfg.hasHr,
      avgNpWatts,
      avgWatts,
      vi: cfg.viBase,
      peakRatio: cfg.peakRatioBase,
      totalKj: cfg.hasPower ? Math.round(totalKj) : null,
      wPerKg:
        cfg.hasPower && cfg.weightKg && avgNpWatts
          ? Math.round((avgNpWatts / cfg.weightKg) * 100) / 100
          : null,
      ftpWPerKg:
        cfg.hasPower && cfg.weightKg && cfg.ftpWatts
          ? Math.round((cfg.ftpWatts / cfg.weightKg) * 100) / 100
          : null,
      avgIf: cfg.hasPower && cfg.ftpWatts && avgNpWatts ? Math.round((avgNpWatts / cfg.ftpWatts) * 100) / 100 : null,
      currentCtl: lastW.ctl,
      currentAtl: lastW.atl,
      currentTsb: lastW.tsb,
      totalRelativeEffort: cfg.hasHr
        ? weekly.reduce((s, w) => s + (w.relativeEffort ?? 0), 0)
        : null,
      hrZonePct: cfg.hrZoneBias
        ? { z2: cfg.hrZoneBias[0], z3: cfg.hrZoneBias[1], z4Plus: cfg.hrZoneBias[2] }
        : null,
      peakHrSessions: cfg.hasHr ? peakHrSessions : null,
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
      recent8WMaxElevM: recent8WMaxElevM,
      recent8WAvgWeeklyKm: Math.round((recent8WDist / 8) * 10) / 10,
      recent8WAvgWeeklyElevM: Math.round(recent8WElev / 8),
    },
    indoorOutdoor: buildMockIndoorOutdoor(
      monthly,
      weekly,
      avgSpeedKmh,
      [0.24, 0.14, 0.42, 0.11, 0.54, 0.08, 0.35, 0.29][cfg.seed % 8]
    ),
    monthly,
    weekly,
    daily,
    rideSessions: buildMockRideSessions(daily, avgSpeedKmh, cfg.seed),
  };
}

function buildMockRideSessions(
  daily: RiderProfile['daily'],
  avgSpeedKmh: number,
  seed: number,
  forceSolo = false
): NonNullable<RiderProfile['rideSessions']> {
  return daily.map((d, idx) => {
    const dayUtcSec = Math.floor(Date.parse(`${d.date}T00:00:00Z`) / 1000);
    const dtObj = new Date(`${d.date}T00:00:00Z`);
    const isWeekend = dtObj.getUTCDay() === 0 || dtObj.getUTCDay() === 6;
    // Weekend group rides share Banpo Han River meetup (~07:00 KST = 22:00 prev UTC) with slight jitter;
    // weekday solo rides (or forceSolo peers) have distinct times & coordinates so solo rides don't false-match!
    const isGroupRide = !forceSolo && isWeekend && (idx + seed) % 3 !== 0;
    const kstStartHour = isGroupRide ? 7 : 6 + ((seed + idx * 3) % 14);
    const startEpoch = dayUtcSec + (kstStartHour - 9) * 3600 + ((seed % 7) * 60);
    const durSec = Math.max(1800, Math.round((d.km / Math.max(18, avgSpeedKmh)) * 3600));
    return {
      startEpoch,
      endEpoch: startEpoch + durSec,
      lat: isGroupRide
        ? 37.51
        : Math.round((37.4 + (forceSolo ? 0.25 : 0) + ((seed % 19) * 0.02)) * 100) / 100,
      lng: isGroupRide
        ? 127.01
        : Math.round((126.85 + (forceSolo ? 0.25 : 0) + ((seed % 17) * 0.02)) * 100) / 100,
      km: d.km,
      isIndoor: false,
      athleteCount: isGroupRide ? 4 : 1,
    };
  });
}

// Monthly Korean indoor tendency multiplier (winter Jan/Feb/Dec & monsoon Jul peak indoors)
const MONTHLY_INDOOR_SEASON_MULT = [1.85, 1.65, 1.05, 0.55, 0.42, 0.68, 1.35, 1.12, 0.45, 0.42, 0.95, 1.75];

function buildMockIndoorOutdoor(
  monthly: RiderProfile['monthly'],
  weekly: RiderProfile['weekly'],
  avgSpeedKmh: number,
  baseIndoorRatio: number
): NonNullable<RiderProfile['indoorOutdoor']> {
  let inKm = 0;
  let inElev = 0;
  let inTimeH = 0;
  let inRides = 0;
  let outKm = 0;
  let outElev = 0;
  let outTimeH = 0;
  let outRides = 0;

  const ioMonthly = monthly.map((m, idx) => {
    const share = Math.min(0.88, Math.max(0, baseIndoorRatio * (MONTHLY_INDOOR_SEASON_MULT[idx] ?? 1)));
    const iKm = Math.round(m.distanceKm * share);
    const oKm = Math.max(0, m.distanceKm - iKm);
    const iElev = Math.round(m.elevationM * share * 0.72);
    const oElev = Math.max(0, m.elevationM - iElev);
    const iRides = m.rides > 0 ? Math.min(m.rides, Math.round(m.rides * Math.min(0.92, share * 1.12))) : 0;
    const oRides = Math.max(0, m.rides - iRides);
    const iTime = m.movingTimeH * share * 0.92;
    const oTime = Math.max(0, m.movingTimeH - iTime);

    inKm += iKm;
    inElev += iElev;
    inTimeH += iTime;
    inRides += iRides;
    outKm += oKm;
    outElev += oElev;
    outTimeH += oTime;
    outRides += oRides;

    return {
      month: m.month,
      label: m.label,
      outdoorKm: oKm,
      indoorKm: iKm,
      outdoorElevM: oElev,
      indoorElevM: iElev,
      outdoorRides: oRides,
      indoorRides: iRides,
    };
  });

  const ioWeekly = weekly.map((w) => {
    const mNum = Number(w.dateLabel.split('/')[0]) || 1;
    const mult = MONTHLY_INDOOR_SEASON_MULT[Math.min(11, Math.max(0, mNum - 1))] ?? 1;
    const share = Math.min(0.88, Math.max(0, baseIndoorRatio * mult));
    const iKm = Math.round(w.distanceKm * share);
    const oKm = Math.max(0, w.distanceKm - iKm);
    const iElev = Math.round(w.elevationM * share * 0.72);
    const oElev = Math.max(0, w.elevationM - iElev);
    const iRides = w.rides > 0 ? Math.min(w.rides, Math.round(w.rides * Math.min(0.92, share * 1.12))) : 0;
    const oRides = Math.max(0, w.rides - iRides);
    return {
      week: w.week,
      label: w.label,
      dateLabel: w.dateLabel,
      outdoorKm: oKm,
      indoorKm: iKm,
      outdoorElevM: oElev,
      indoorElevM: iElev,
      outdoorRides: oRides,
      indoorRides: iRides,
    };
  });

  const totalKm = Math.max(1, inKm + outKm);
  const totalRides = Math.max(1, inRides + outRides);

  return {
    indoor: {
      distanceKm: Math.round(inKm),
      elevationM: Math.round(inElev),
      adjustedDistanceKm: Math.round(inKm + inElev / 100),
      movingTimeH: Math.round(inTimeH * 10) / 10,
      rides: inRides,
      avgSpeedKmh: inTimeH > 0 ? Math.round((inKm / inTimeH) * 10) / 10 : Math.round((avgSpeedKmh + 1.8) * 10) / 10,
    },
    outdoor: {
      distanceKm: Math.round(outKm),
      elevationM: Math.round(outElev),
      adjustedDistanceKm: Math.round(outKm + outElev / 100),
      movingTimeH: Math.round(outTimeH * 10) / 10,
      rides: outRides,
      avgSpeedKmh: outTimeH > 0 ? Math.round((outKm / outTimeH) * 10) / 10 : avgSpeedKmh,
    },
    indoorDistanceSharePct: Math.round((inKm / totalKm) * 1000) / 10,
    indoorRideSharePct: Math.round((inRides / totalRides) * 1000) / 10,
    monthly: ioMonthly,
    weekly: ioWeekly,
  };
}

export const INITIAL_RIDERS: RiderProfile[] = RIDER_CONFIGS.map(buildRider);

export const INITIAL_GRAN_FONDOS: GranFondoEvent[] = [
  {
    id: 'gf-seorak-2027',
    title: '설악 그란폰도 2027',
    eventDate: '2027-05-29',
    location: '강원 인제군 상남면',
    isFeatured: true,
    courses: [
      { id: 'seorak-gran', name: '그란폰도 (208km)', distanceKm: 208, elevationM: 3600, cutoffHours: 12 },
      { id: 'seorak-medio', name: '메디오폰도 (105km)', distanceKm: 105, elevationM: 2050, cutoffHours: 7 },
    ],
    rsvps: [
      { uid: 'rider-doyun', courseId: 'seorak-gran', attending: true, targetTimeMin: 540 },
      { uid: 'rider-seoyeon', courseId: 'seorak-gran', attending: true, targetTimeMin: 525 },
      { uid: 'rider-junho', courseId: 'seorak-gran', attending: true, targetTimeMin: 560 },
      { uid: 'rider-minjae', courseId: 'seorak-medio', attending: true, targetTimeMin: 270 },
      { uid: 'rider-haeun', courseId: 'seorak-medio', attending: true, targetTimeMin: 310 },
      { uid: 'rider-jiwoo', courseId: 'seorak-medio', attending: false, targetTimeMin: 360 },
    ],
    results: [],
  },
];

export const INITIAL_FEEDBACK: FeedbackItem[] = [
  {
    id: 'fb-1',
    uid: 'rider-seoyeon',
    authorName: '박서연',
    category: 'granfondo',
    title: '설악 그란폰도 구간별(구룡령·조침령) 예상 페이스 계산기 추가 요청',
    description: '대회 준비도 화면에서 내 FTP나 최근 업힐 평속 기준으로 컷오프 여유 시간을 미리 가늠해보고 싶어요!',
    status: 'reviewing',
    upvoterUids: ['rider-seoyeon', 'rider-doyun', 'rider-junho', 'rider-minjae'],
    adminNote: 'Phase 2에서 코스 주요 업힐 구간 메타데이터 추가와 함께 검토 중입니다.',
    createdAt: '2027-04-21',
  },
  {
    id: 'fb-2',
    uid: 'rider-haeun',
    authorName: '정하은',
    category: 'metric',
    title: '새벽 정모 출석왕 뱃지도 리더보드에 넣어주세요',
    description: '주말 장거리 못 타도 평일 새벽 꾸준히 타는 멤버들이 빛날 수 있으면 좋겠어요!',
    status: 'in_progress',
    upvoterUids: ['rider-haeun', 'rider-jiwoo', 'rider-doyun'],
    adminNote: '꾸준함왕에 출석일수+연속스트릭 반영 완료! 새벽 뱃지도 다음 업데이트에 반영 예정입니다.',
    createdAt: '2027-04-18',
  },
  {
    id: 'fb-3',
    uid: 'rider-minjae',
    authorName: '최민재',
    category: 'ui',
    title: '야간 라이딩 후 볼 때 다크모드가 기본으로 유지되면 좋겠어요',
    description: '모바일에서 야라 끝나고 확인할 때 화면이 너무 밝아서 눈이 부십니다.',
    status: 'completed',
    upvoterUids: ['rider-minjae', 'rider-junho', 'rider-doyun', 'rider-seoyeon', 'rider-haeun'],
    adminNote: '상단 우측 라이트/다크 토글 및 자동 저장 적용 완료했습니다!',
    createdAt: '2027-04-10',
  },
];

export const INITIAL_INVITES: CrewInvite[] = [
  {
    code: 'RCL-849201',
    email: 'seoyeon.park@example.com',
    createdAt: '2027-01-05',
    expiresAt: '2027-01-12',
    status: 'used',
    usedByName: '박서연',
  },
  {
    code: 'RCL-513920',
    email: 'taehyun.kim@example.com',
    createdAt: '2027-04-23',
    expiresAt: '2027-04-30',
    status: 'pending',
  },
];

export interface ReadinessBreakdown {
  totalScore: number;
  longRideScore: number; // 0..100
  climbScore: number; // 0..100
  volumeScore: number; // 0..100
  conditionScore: number; // 0..100
  advice: string;
}

export function computeGranFondoReadiness(
  rider: RiderProfile,
  courseDistKm: number,
  courseElevM: number
): ReadinessBreakdown {
  // 1. Long ride endurance (30%): 8W longest >= 75% of race distance = 100
  const longRideScore = Math.min(
    100,
    Math.round((rider.sensor.recent8WLongestKm / Math.max(1, courseDistKm * 0.78)) * 100)
  );
  // 2. Climb readiness (30%): 8W max single elev >= 65% of course elev OR weekly elev >= 55% of course elev
  const singleClimbRatio = rider.sensor.recent8WMaxElevM / Math.max(1, courseElevM * 0.65);
  const weeklyClimbRatio = rider.sensor.recent8WAvgWeeklyElevM / Math.max(1, courseElevM * 0.55);
  const climbScore = Math.min(100, Math.round(Math.max(singleClimbRatio, weeklyClimbRatio) * 100));
  // 3. Volume consistency (20%): 8W avg weekly distance >= 1.1x course distance
  const volumeScore = Math.min(
    100,
    Math.round((rider.sensor.recent8WAvgWeeklyKm / Math.max(1, courseDistKm * 0.95)) * 100)
  );
  // 4. Condition / Taper (20%)
  let conditionScore: number;
  if (rider.sensor.hasPower && rider.sensor.currentCtl !== null && rider.sensor.currentTsb !== null) {
    const ctlPart = Math.min(70, (rider.sensor.currentCtl / 65) * 70);
    const tsbPart = rider.sensor.currentTsb >= -15 && rider.sensor.currentTsb <= 15 ? 30 : 18;
    conditionScore = Math.min(100, Math.round(ctlPart + tsbPart));
  } else {
    conditionScore = Math.min(100, Math.round(rider.rhythm.momentum4W * 72));
  }

  const totalScore = Math.round(
    longRideScore * 0.3 + climbScore * 0.3 + volumeScore * 0.2 + conditionScore * 0.2
  );

  const weakest = [
    { key: 'long', score: longRideScore, msg: `대회 전 ${Math.round(courseDistKm * 0.75)}km 이상 장거리 라이딩 1회 권장` },
    { key: 'climb', score: climbScore, msg: `업힐 적응 보완 — ${Math.round(courseElevM * 0.6).toLocaleString()}m↑ 산악 코스 1회 권장` },
    { key: 'volume', score: volumeScore, msg: '주간 주행 볼륨을 조금 더 끌어올리면 후반 체력 유지에 유리' },
    { key: 'cond', score: conditionScore, msg: '대회 7~10일 전 강도를 줄여 피로(ATL)를 털어내는 테이퍼링 권장' },
  ].sort((a, b) => a.score - b.score)[0];

  const advice =
    totalScore >= 80
      ? '준비 완료! 대회 1주일 전 컨디션 조절(테이퍼링)과 보급 전략만 점검하세요.'
      : weakest.msg;

  return {
    totalScore,
    longRideScore,
    climbScore,
    volumeScore,
    conditionScore,
    advice,
  };
}

export function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}시간 ${String(m).padStart(2, '0')}분`;
}

export interface PaceOvertakeAlert {
  chaser: RiderProfile;
  target: RiderProfile;
  gapKm: number;
  weeksToOvertake: number;
  estDateLabel: string;
}

export const OVERTAKE_MIN_PACE_DIFF_KM = 1;
export const OVERTAKE_MAX_WEEKS = 26;

export interface PairwiseOvertakeForecast {
  gapKm: number;
  leaderPace: number;
  chaserPace: number;
  paceDiff: number;
  weeksToOvertake: number | null;
  estDateLabel: string | null;
}

export function computePairwiseOvertake(
  leader: RiderProfile,
  chaser: RiderProfile,
  baseDateIso?: string
): PairwiseOvertakeForecast {
  const leaderLast4 = leader.weekly.slice(-4);
  const chaserLast4 = chaser.weekly.slice(-4);
  const leaderPace =
    leaderLast4.reduce((s, w) => s + (w.distanceKm || 0), 0) / Math.max(1, leaderLast4.length);
  const chaserPace =
    chaserLast4.reduce((s, w) => s + (w.distanceKm || 0), 0) / Math.max(1, chaserLast4.length);
  const gap = Math.max(0, leader.totals.distanceKm - chaser.totals.distanceKm);
  const paceDiff = chaserPace - leaderPace;

  if (paceDiff >= OVERTAKE_MIN_PACE_DIFF_KM && gap > 0) {
    const rawWeeks = gap / paceDiff;
    if (rawWeeks <= OVERTAKE_MAX_WEEKS) {
      const anchorIso =
        baseDateIso || new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
      const anchorMs = new Date(`${anchorIso}T00:00:00Z`).getTime();
      const anchorYear = new Date(anchorMs).getUTCFullYear();
      const est = new Date(anchorMs + Math.round(rawWeeks * 7) * 86400000);
      const estYear = est.getUTCFullYear();
      const estMonth = est.getUTCMonth() + 1;
      const estWeekOfMonth = Math.ceil(est.getUTCDate() / 7);
      const estDateLabel =
        estYear > anchorYear
          ? `${estYear}년 ${estMonth}월 ${estWeekOfMonth}주차`
          : `${estMonth}월 ${estWeekOfMonth}주차`;
      return {
        gapKm: Math.round(gap),
        leaderPace,
        chaserPace,
        paceDiff,
        weeksToOvertake: Math.max(0.1, Math.round(rawWeeks * 10) / 10),
        estDateLabel,
      };
    }
  }

  return {
    gapKm: Math.round(gap),
    leaderPace,
    chaserPace,
    paceDiff,
    weeksToOvertake: null,
    estDateLabel: null,
  };
}

export function computePaceOvertakeAlerts(
  riders: RiderProfile[],
  baseDateIso?: string,
  currentUserUid?: string
): PaceOvertakeAlert[] {
  const active = riders
    .filter((r) => r.shareInCrew || (currentUserUid ? r.uid === currentUserUid : false))
    .sort((a, b) => b.totals.distanceKm - a.totals.distanceKm);

  const alerts: PaceOvertakeAlert[] = [];
  for (let i = 1; i < active.length; i++) {
    const chaser = active[i];
    const target = active[i - 1];
    const fc = computePairwiseOvertake(target, chaser, baseDateIso);
    if (fc.weeksToOvertake !== null && fc.estDateLabel !== null) {
      alerts.push({
        chaser,
        target,
        gapKm: fc.gapKm,
        weeksToOvertake: fc.weeksToOvertake,
        estDateLabel: fc.estDateLabel,
      });
    }
  }
  return alerts;
}

// ---------- 2026 Completed Season Sample Data (for 2026 ↔ 2027 season switcher) ----------
const MONTH_WEIGHTS_2026 = [0.04, 0.05, 0.08, 0.11, 0.13, 0.11, 0.09, 0.08, 0.12, 0.11, 0.05, 0.03];

export const INITIAL_RIDERS_2026: RiderProfile[] = INITIAL_RIDERS.map((r, idx) => {
  const fullYearFactor = [2.45, 2.35, 2.6, 2.2, 2.5, 2.3][idx % 6];
  const totalDist = Math.round(r.totals.distanceKm * fullYearFactor);
  const totalElev = Math.round(r.totals.elevationM * (fullYearFactor * 0.96));
  const totalAdj = Math.round(totalDist + totalElev / 100);
  const totalMovingH = Math.round(r.totals.movingTimeH * fullYearFactor * 10) / 10;
  const totalElapsedH = Math.round(r.totals.elapsedTimeH * fullYearFactor * 10) / 10;
  const totalRides = Math.round(r.totals.rides * fullYearFactor);

  const monthly = MONTH_WEIGHTS_2026.map((w, mIdx) => {
    const dist = Math.round(totalDist * w);
    const elev = Math.round(totalElev * w);
    return {
      month: mIdx + 1,
      label: `${mIdx + 1}월`,
      distanceKm: dist,
      elevationM: elev,
      adjustedDistanceKm: Math.round(dist + elev / 100),
      movingTimeH: Math.round(totalMovingH * w * 10) / 10,
      rides: Math.max(1, Math.round(totalRides * w)),
    };
  });

  let cumD = 0;
  let cumE = 0;
  let cumA = 0;
  const weekly = r.weekly.map((wk, wIdx) => {
    const scale = fullYearFactor * (0.9 + ((wIdx + idx) % 4) * 0.05);
    const d = Math.round(wk.distanceKm * scale);
    const e = Math.round(wk.elevationM * scale);
    const a = Math.round(d + e / 100);
    cumD += d;
    cumE += e;
    cumA += a;
    return {
      ...wk,
      distanceKm: d,
      elevationM: e,
      adjustedDistanceKm: a,
      cumDistanceKm: cumD,
      cumElevationM: cumE,
      cumAdjustedDistanceKm: cumA,
    };
  });

  const daily = r.daily.map((d) => ({
    ...d,
    date: d.date.replace(/^2027-/, '2026-'),
  }));

  return {
    ...r,
    lastSyncedAt: '2026-12-31 23:59',
    totals: {
      ...r.totals,
      distanceKm: totalDist,
      elevationM: totalElev,
      adjustedDistanceKm: totalAdj,
      movingTimeH: totalMovingH,
      elapsedTimeH: totalElapsedH,
      rides: totalRides,
      centuryRideCount: Math.round(r.totals.centuryRideCount * 2.2),
      projectedYearEndKm: totalDist,
      projectedYearEndElevM: totalElev,
    },
    rhythm: {
      ...r.rhythm,
      eddingtonE: Math.min(120, r.rhythm.eddingtonE + 14),
      activeDays: Math.min(310, Math.round(r.rhythm.activeDays * 2.4)),
      activeWeeks: Math.min(52, Math.round(r.rhythm.activeWeeks * 2.8)),
      longestWeeklyStreak: Math.min(36, Math.round(r.rhythm.longestWeeklyStreak * 1.9)),
      monthlyHourMatrix: monthly.flatMap((mObj, mIdx) => {
        const tot = mObj.rides || 0;
        const dawnShare = mIdx >= 5 && mIdx <= 7 ? 0.42 : mIdx >= 2 && mIdx <= 4 ? 0.28 : 0.18;
        const nightShare = mIdx <= 1 || mIdx === 11 ? 0.36 : 0.24;
        const dawn = Math.round(tot * dawnShare);
        const night = Math.round(tot * nightShare);
        const day = Math.max(0, tot - dawn - night);
        return [
          [mIdx, 0, dawn] as [number, number, number],
          [mIdx, 1, day] as [number, number, number],
          [mIdx, 2, night] as [number, number, number],
        ];
      }),
    },
    indoorOutdoor: buildMockIndoorOutdoor(
      monthly,
      weekly,
      r.totals.avgSpeedKmh,
      [0.24, 0.14, 0.42, 0.11, 0.54, 0.08, 0.35, 0.29][idx % 8]
    ),
    monthly,
    weekly,
    daily,
    rideSessions: buildMockRideSessions(
      daily,
      r.totals.avgSpeedKmh,
      idx * 3 + 2,
      idx === 6
    ),
  };
});

export const INITIAL_GRAN_FONDOS_2026: GranFondoEvent[] = INITIAL_GRAN_FONDOS.map((ev) => ({
  ...ev,
  id: ev.id.replace('2027', '2026'),
  title: ev.title.replace('2027', '2026'),
  eventDate: ev.eventDate.replace(/^2027-/, '2026-'),
  results:
    ev.results.length > 0
      ? ev.results
      : ev.rsvps
          .filter((rv) => rv.attending)
          .map((rv, idx) => {
            const course = ev.courses.find((c) => c.id === rv.courseId) || ev.courses[0];
            const movingTimeMin = Math.max(120, rv.targetTimeMin - 8 + idx * 14);
            return {
              uid: rv.uid,
              courseId: course.id,
              distanceKm: course.distanceKm,
              elevationM: course.elevationM,
              movingTimeMin,
              elapsedTimeMin: movingTimeMin + 24,
              avgSpeedKmh: Math.round((course.distanceKm / (movingTimeMin / 60)) * 10) / 10,
              npWatts: 195 + idx * 8,
              ifVal: 0.78,
              kj: Math.round(course.distanceKm * 18),
              avgHr: 152 + idx * 2,
              maxHr: 178 + idx,
              ef: 1.28,
              readinessSnapshot: 84,
              deviceName: 'Garmin Edge 840',
            };
          }),
}));

// ---------- 2025 Completed Season Sample Data (for 2025 / 2026 / 2027 season switcher) ----------
const MONTH_WEIGHTS_2025 = [0.03, 0.04, 0.09, 0.12, 0.14, 0.1, 0.08, 0.07, 0.13, 0.11, 0.06, 0.03];

export const INITIAL_RIDERS_2025: RiderProfile[] = INITIAL_RIDERS_2026.map((r, idx) => {
  const factor2025 = [0.91, 0.96, 0.87, 0.94, 0.89, 0.93][idx % 6];
  const totalDist = Math.round(r.totals.distanceKm * factor2025);
  const totalElev = Math.round(r.totals.elevationM * (factor2025 * 0.95));
  const totalAdj = Math.round(totalDist + totalElev / 100);
  const totalMovingH = Math.round(r.totals.movingTimeH * factor2025 * 10) / 10;
  const totalElapsedH = Math.round(r.totals.elapsedTimeH * factor2025 * 10) / 10;
  const totalRides = Math.max(12, Math.round(r.totals.rides * factor2025));

  const monthly = MONTH_WEIGHTS_2025.map((w, mIdx) => {
    const dist = Math.round(totalDist * w);
    const elev = Math.round(totalElev * w);
    return {
      month: mIdx + 1,
      label: `${mIdx + 1}월`,
      distanceKm: dist,
      elevationM: elev,
      adjustedDistanceKm: Math.round(dist + elev / 100),
      movingTimeH: Math.round(totalMovingH * w * 10) / 10,
      rides: Math.max(1, Math.round(totalRides * w)),
    };
  });

  let cumD = 0;
  let cumE = 0;
  let cumA = 0;
  const weekly = r.weekly.map((wk, wIdx) => {
    const scale = factor2025 * (0.92 + ((wIdx + idx) % 3) * 0.06);
    const d = Math.round(wk.distanceKm * scale);
    const e = Math.round(wk.elevationM * scale);
    const a = Math.round(d + e / 100);
    cumD += d;
    cumE += e;
    cumA += a;
    return {
      ...wk,
      distanceKm: d,
      elevationM: e,
      adjustedDistanceKm: a,
      cumDistanceKm: cumD,
      cumElevationM: cumE,
      cumAdjustedDistanceKm: cumA,
    };
  });

  const daily = r.daily.map((d) => ({
    ...d,
    date: d.date.replace(/^2026-/, '2025-'),
    km: Math.round(d.km * factor2025 * 10) / 10,
  }));

  return {
    ...r,
    lastSyncedAt: '2025-12-31 23:59',
    totals: {
      ...r.totals,
      distanceKm: totalDist,
      elevationM: totalElev,
      adjustedDistanceKm: totalAdj,
      movingTimeH: totalMovingH,
      elapsedTimeH: totalElapsedH,
      rides: totalRides,
      centuryRideCount: Math.max(1, Math.round(r.totals.centuryRideCount * factor2025)),
      projectedYearEndKm: totalDist,
      projectedYearEndElevM: totalElev,
    },
    rhythm: {
      ...r.rhythm,
      eddingtonE: Math.max(30, r.rhythm.eddingtonE - 6),
      activeDays: Math.max(20, Math.round(r.rhythm.activeDays * factor2025)),
      activeWeeks: Math.max(12, Math.min(52, Math.round(r.rhythm.activeWeeks * factor2025))),
      longestWeeklyStreak: Math.max(3, Math.round(r.rhythm.longestWeeklyStreak * factor2025)),
      monthlyHourMatrix: monthly.flatMap((mObj, mIdx) => {
        const tot = mObj.rides || 0;
        const dawnShare = mIdx >= 5 && mIdx <= 7 ? 0.39 : mIdx >= 2 && mIdx <= 4 ? 0.26 : 0.16;
        const nightShare = mIdx <= 1 || mIdx === 11 ? 0.38 : 0.25;
        const dawn = Math.round(tot * dawnShare);
        const night = Math.round(tot * nightShare);
        const day = Math.max(0, tot - dawn - night);
        return [
          [mIdx, 0, dawn] as [number, number, number],
          [mIdx, 1, day] as [number, number, number],
          [mIdx, 2, night] as [number, number, number],
        ];
      }),
    },
    indoorOutdoor: buildMockIndoorOutdoor(
      monthly,
      weekly,
      r.totals.avgSpeedKmh,
      [0.21, 0.12, 0.38, 0.09, 0.49, 0.07, 0.31, 0.26][idx % 8]
    ),
    monthly,
    weekly,
    daily,
    rideSessions: buildMockRideSessions(
      daily,
      r.totals.avgSpeedKmh,
      idx * 5 + 4,
      idx === 5
    ),
  };
});

export const INITIAL_GRAN_FONDOS_2025: GranFondoEvent[] = INITIAL_GRAN_FONDOS_2026.map((ev) => ({
  ...ev,
  id: ev.id.replace('2026', '2025'),
  title: ev.title.replace('2026', '2025'),
  eventDate: ev.eventDate.replace(/^2026-/, '2025-'),
  results: ev.results.map((res) => ({
    ...res,
    movingTimeMin: res.movingTimeMin + 9,
    elapsedTimeMin: res.elapsedTimeMin + 12,
    avgSpeedKmh: Math.round((res.distanceKm / ((res.movingTimeMin + 9) / 60)) * 10) / 10,
    readinessSnapshot: Math.max(60, res.readinessSnapshot - 4),
  })),
}));

