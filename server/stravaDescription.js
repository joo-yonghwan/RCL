const RCL_SITE_URL = 'https://rcl2027.cloud.run';
const RCL_HEADER_MARKER = 'RCL · RideCrew League';

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getViLabel(vi) {
  if (!Number.isFinite(vi)) return '';
  if (vi <= 1.05) return '항속·TT형';
  if (vi <= 1.14) return '밸런스형';
  return '공격형';
}

export function getIfLabel(ifVal) {
  if (!Number.isFinite(ifVal)) return '';
  if (ifVal < 0.65) return '리커버리';
  if (ifVal < 0.75) return '지구력';
  if (ifVal < 0.85) return '템포';
  if (ifVal < 0.95) return '역치·스위트스팟';
  return '한계 돌파';
}

export function getEfStatusLabel(currentEf, baselineEf) {
  if (!Number.isFinite(currentEf) || !Number.isFinite(baselineEf) || baselineEf <= 0) {
    return '';
  }
  const diffPct = ((currentEf - baselineEf) / baselineEf) * 100;
  if (diffPct >= 3) return '효율 상승 ▲';
  if (diffPct <= -3) return '피로 주의 ▼';
  return '평소 수준';
}

export function getMomentumLabel(m) {
  if (!Number.isFinite(m)) return '';
  if (m >= 1.2) return '급상승';
  if (m >= 0.8) return '안정';
  return '휴식';
}

export function hasRclSummary(description) {
  if (!description || typeof description !== 'string') return false;
  return (
    description.includes('rcl2027.cloud.run') ||
    description.includes('[RCL') ||
    description.includes(RCL_HEADER_MARKER)
  );
}

/**
 * Mirrors src/utils/goalProbability.ts (14-day Bayesian-smoothed logistic model).
 * Returns null for completed/upcoming seasons or invalid goals.
 */
export function computeGoalSuccessPct(actual, goal, seasonYear, nowDate = new Date()) {
  const safeGoal = Math.round(Number(goal) || 0);
  const safeActual = Math.max(0, Math.round(Number(actual) || 0));
  if (safeGoal <= 0) return null;

  const totalDays = isLeapYear(seasonYear) ? 366 : 365;
  const kstNow = new Date(nowDate.getTime() + 9 * 3600 * 1000);
  const currentYear = kstNow.getUTCFullYear();

  if (seasonYear !== currentYear) return null;
  if (safeActual >= safeGoal) return 100;
  if (safeActual <= 0) return 0;

  const yearStartUtc = Date.UTC(seasonYear, 0, 1);
  const todayUtc = Date.UTC(
    kstNow.getUTCFullYear(),
    kstNow.getUTCMonth(),
    kstNow.getUTCDate()
  );
  const elapsedDays = Math.max(
    1,
    Math.min(totalDays, Math.floor((todayUtc - yearStartUtc) / 86400000) + 1)
  );
  const remainingDays = Math.max(0, totalDays - elapsedDays);

  const PRIOR_DAYS = 14;
  const smoothedDailyPace =
    (safeActual + safeGoal * (PRIOR_DAYS / totalDays)) / (elapsedDays + PRIOR_DAYS);
  const smoothedProjected = Math.round(safeActual + smoothedDailyPace * remainingDays);
  const paceRatio = smoothedProjected / safeGoal;

  const progressRatio = elapsedDays / totalDays;
  const sigma = 0.15 + 0.35 * (1 - progressRatio);
  const z = (paceRatio - 1) / sigma;
  const rawProb = 100 / (1 + Math.exp(-1.7 * z));
  return Math.max(1, Math.min(99, Math.round(rawProb)));
}

function resolveFtpForDate(privateSettings, activityDateIso) {
  if (!privateSettings || typeof privateSettings !== 'object') return null;
  const dateKey = String(activityDateIso || '').slice(0, 10);
  const history = Array.isArray(privateSettings.history) ? privateSettings.history : [];
  if (dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && history.length > 0) {
    const sorted = [...history].sort((a, b) =>
      String(a?.effectiveDate || '').localeCompare(String(b?.effectiveDate || ''))
    );
    let matched = null;
    for (const item of sorted) {
      if (item && String(item.effectiveDate || '') <= dateKey) {
        const ftp = Number(item.ftpWatts);
        if (Number.isFinite(ftp) && ftp > 0) matched = ftp;
      }
    }
    if (matched !== null) return matched;
  }
  const fallback = Number(privateSettings.ftpWatts ?? privateSettings.stravaProfileFtpWatts);
  return Number.isFinite(fallback) && fallback > 0 ? fallback : null;
}

function resolveMaxHrForDate(privateSettings, activityDateIso) {
  if (!privateSettings || typeof privateSettings !== 'object') return null;
  const dateKey = String(activityDateIso || '').slice(0, 10);
  const history = Array.isArray(privateSettings.history) ? privateSettings.history : [];
  if (dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && history.length > 0) {
    const sorted = [...history].sort((a, b) =>
      String(a?.effectiveDate || '').localeCompare(String(b?.effectiveDate || ''))
    );
    let matched = null;
    for (const item of sorted) {
      if (item && String(item.effectiveDate || '') <= dateKey) {
        const hr = Number(item.maxHr);
        if (Number.isFinite(hr) && hr > 0) matched = hr;
      }
    }
    if (matched !== null) return matched;
  }
  const fallback = Number(privateSettings.maxHr);
  return Number.isFinite(fallback) && fallback > 0 ? fallback : null;
}

function getEasyTrafficLight(dProb, totDist, goalDist) {
  if (goalDist > 0 && Number.isFinite(totDist) && totDist >= goalDist) {
    return '🏆 목표 달성! (100%)';
  }
  if (dProb === null || !Number.isFinite(dProb) || dProb <= 0) return '';
  if (dProb >= 100) return '🏆 목표 달성! (100%)';
  if (dProb >= 65) return `🟢 순항 중 (달성 확률 ${dProb}%)`;
  if (dProb >= 30) return `🟡 분발 필요 (달성 확률 ${dProb}%)`;
  return `🔵 시동 걸기 (달성 확률 ${dProb}%)`;
}

function getEasyClimbLabel(climbIdx) {
  if (!Number.isFinite(climbIdx)) return '';
  if (climbIdx < 6) return `평지 위주(${climbIdx.toFixed(1)}m/km)`;
  if (climbIdx < 15) return `오르막 보통(${climbIdx.toFixed(1)}m/km)`;
  return `본격 산악(${climbIdx.toFixed(1)}m/km)`;
}

function getEasyViLabel(vi) {
  if (!Number.isFinite(vi)) return '';
  if (vi <= 1.05) return '꾸준한 항속 주행';
  if (vi <= 1.14) return '밸런스형 주행';
  return '어택·공격형 주행';
}

function getEasyEffortLabel(ifVal, avgHr, maxHr) {
  if (Number.isFinite(ifVal) && ifVal > 0 && ifVal <= 2.0) {
    if (ifVal < 0.65) return '편안한 회복 페이스';
    if (ifVal < 0.75) return '꾸준한 지구력 페이스';
    if (ifVal < 0.85) return '기분 좋은 중강도 페이스';
    if (ifVal < 0.95) return '매콤한 고강도 페이스';
    return '한계 돌파 전력 질주';
  }
  if (Number.isFinite(avgHr) && avgHr > 0 && Number.isFinite(maxHr) && maxHr > 0) {
    const ratio = avgHr / maxHr;
    if (ratio < 0.7) return '편안한 유산소 페이스';
    if (ratio <= 0.82) return '기분 좋은 중강도 페이스';
    return '숨 가쁜 고강도 페이스';
  }
  return '';
}

function getEasyEfLabel(currentEf, baselineEf) {
  if (!Number.isFinite(currentEf) || !Number.isFinite(baselineEf) || baselineEf <= 0) {
    return '';
  }
  const diffPct = ((currentEf - baselineEf) / baselineEf) * 100;
  if (diffPct >= 3) return '심폐 효율 평소보다 상승 ▲';
  if (diffPct <= -3) return '피로 누적·회복 필요 ▼';
  return '심폐 효율 평소 수준 유지';
}

function getEasyMomentumLabel(m) {
  if (!Number.isFinite(m) || m <= 0) return '';
  if (m >= 1.2) return '최근 4주 라이딩 상승세 🔥';
  if (m >= 0.8) return '최근 4주 꾸준한 리듬 유지 👍';
  return '가볍게 다시 시동 거는 중 🌱';
}

function averageWeeklyField(weekly, key) {
  if (!Array.isArray(weekly)) return null;
  const vals = weekly
    .map((w) => (w && typeof w[key] === 'number' && Number.isFinite(w[key]) && w[key] > 0 ? w[key] : null))
    .filter((v) => v !== null);
  if (vals.length === 0) return null;
  return vals.reduce((s, v) => s + v, 0) / vals.length;
}

function fmtInt(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-US');
}

/**
 * Formats the RCL summary block for Strava activity description, linked to viewMode ('easy' | 'detailed').
 * - First content line: `🏁 {year}년 시즌 현황`
 * - Brand line placed right above the bottom URL (`🚴 RCL · RideCrew League {year} (베타)` for easy, without `(베타)` for detailed)
 * - NEVER includes weightKg, W/kg, or raw FTP.
 * - Omits unavailable metrics gracefully.
 */
export function formatRclStravaSummary({
  seasonYear,
  activity,
  summary,
  userGoals,
  privateSettings,
  viewMode = 'detailed',
  nowDate = new Date(),
}) {
  const isEasy = viewMode === 'easy';
  const year = Number(seasonYear) || new Date(nowDate.getTime() + 9 * 3600 * 1000).getUTCFullYear();
  const lines = ['──────────────', `🏁 ${year}년 시즌 현황`];

  const totDist = Number(summary?.totals?.distanceKm);
  const totElev = Number(summary?.totals?.elevationM);
  const goalDist = Number(userGoals?.distanceKm) > 0 ? Number(userGoals.distanceKm) : 0;
  const goalElev = Number(userGoals?.elevationM) > 0 ? Number(userGoals.elevationM) : 0;

  const dProb = goalDist > 0 ? computeGoalSuccessPct(totDist, goalDist, year, nowDate) : null;
  const eProb = goalElev > 0 ? computeGoalSuccessPct(totElev, goalElev, year, nowDate) : null;

  const actDistKm = Number(activity?.distance) > 0 ? Number(activity.distance) / 1000 : 0;
  const actElevM = Number(activity?.total_elevation_gain) >= 0 ? Number(activity.total_elevation_gain) : 0;
  const movingSec = Number(activity?.moving_time) > 0 ? Number(activity.moving_time) : 0;
  const elapsedSec = Number(activity?.elapsed_time) > 0 ? Number(activity.elapsed_time) : 0;
  const hasRealPower = Boolean(activity?.device_watts);
  const npWatts =
    hasRealPower && Number(activity?.weighted_average_watts) > 0
      ? Number(activity.weighted_average_watts)
      : null;
  const avgWatts =
    hasRealPower && Number(activity?.average_watts) > 0 ? Number(activity.average_watts) : null;
  const avgHr =
    activity?.has_heartrate && Number(activity?.average_heartrate) > 0
      ? Number(activity.average_heartrate)
      : null;

  const activityDateIso = activity?.start_date_local || activity?.start_date || '';
  const ftpWatts = resolveFtpForDate(privateSettings, activityDateIso);
  const maxHr = resolveMaxHrForDate(privateSettings, activityDateIso);

  const rawKj = hasRealPower && Number(activity?.kilojoules) > 0 ? Number(activity.kilojoules) : 0;
  const rawCal = Number(activity?.calories) > 0 ? Number(activity.calories) : 0;
  const kcal = rawKj > 0 ? Math.round(rawKj) : rawCal > 0 ? Math.round(rawCal) : 0;
  const momentum = Number(summary?.rhythm?.momentum4W);

  if (isEasy) {
    // 1) 올해 누적 (초안 A)
    if (Number.isFinite(totDist) && Number.isFinite(totElev) && (totDist > 0 || totElev > 0)) {
      const distPart =
        goalDist > 0
          ? `${fmtInt(totDist)}km (목표 ${Math.round((totDist / goalDist) * 100)}%)`
          : `${fmtInt(totDist)}km`;
      lines.push(`📊 올해 누적: ${distPart} · 오르막 ↑${fmtInt(totElev)}m`);
    }

    // 2) 연말 목표 신호등
    const trafficLight = getEasyTrafficLight(dProb, totDist, goalDist);
    if (trafficLight) {
      lines.push(`🎯 연말 목표 신호등: ${trafficLight}`);
    }

    // 3) 오늘 코스는
    const courseParts = [];
    if (actDistKm >= 1) {
      const climbIdx = Math.round((actElevM / actDistKm) * 10) / 10;
      const climbLabel = getEasyClimbLabel(climbIdx);
      if (climbLabel) courseParts.push(climbLabel);
    }
    if (elapsedSec > 0 && movingSec > 0 && elapsedSec >= movingSec) {
      const coffeePct = Math.round(((elapsedSec - movingSec) / elapsedSec) * 100);
      courseParts.push(`쉬어감 ${coffeePct}%`);
    }
    if (npWatts !== null && avgWatts !== null && avgWatts > 0) {
      const vi = Math.round((npWatts / avgWatts) * 100) / 100;
      if (Number.isFinite(vi) && vi >= 0.8 && vi <= 2.5) {
        const easyVi = getEasyViLabel(vi);
        if (easyVi) courseParts.push(easyVi);
      }
    }
    if (courseParts.length > 0) {
      lines.push(`🔥 오늘 코스는: ${courseParts.join(' · ')}`);
    }

    // 4) 오늘 컨디션 (IF/HR 페이스 + EF 효율 일상어)
    const condParts = [];
    const ifVal =
      npWatts !== null && ftpWatts !== null && ftpWatts > 0
        ? Math.round((npWatts / ftpWatts) * 100) / 100
        : null;
    const effortText = getEasyEffortLabel(ifVal, avgHr, maxHr);
    if (effortText) condParts.push(effortText);

    if (npWatts !== null && avgHr !== null) {
      const currentEf = npWatts / avgHr;
      const baselineEf = averageWeeklyField(summary?.weekly, 'efPower');
      const efText = getEasyEfLabel(currentEf, baselineEf);
      if (efText) condParts.push(efText);
    } else if (avgHr !== null && actDistKm > 0 && movingSec > 0) {
      const avgSpeedKmh = actDistKm / (movingSec / 3600);
      const currentEf = avgSpeedKmh / avgHr;
      const baselineEf = averageWeeklyField(summary?.weekly, 'efSpeedHr');
      const efText = getEasyEfLabel(currentEf, baselineEf);
      if (efText) condParts.push(efText);
    }
    if (condParts.length > 0) {
      lines.push(`⚡ 오늘 컨디션: ${condParts.join(' · ')}`);
    }

    // 5) 태운 칼로리
    if (kcal >= 50) {
      const gukbap = (kcal / 650).toFixed(1);
      const chicken = (kcal / 1800).toFixed(1);
      lines.push(`🍖 태운 칼로리: ${fmtInt(kcal)}kcal (🍲 국밥 ${gukbap}그릇 · 🍗 치킨 ${chicken}마리)`);
    }

    // 6) 최근 흐름
    if (Number.isFinite(momentum) && momentum > 0) {
      const flowText = getEasyMomentumLabel(momentum);
      if (flowText) lines.push(`📈 최근 흐름: ${flowText}`);
    }

    lines.push(`🚴 ${RCL_HEADER_MARKER} ${year} (베타)`);
    lines.push(`👉 ${RCL_SITE_URL}`);
    return lines.join('\n');
  }

  // ---------- Detailed Mode (전문 지표 요약) ----------
  if (Number.isFinite(totDist) && Number.isFinite(totElev) && (totDist > 0 || totElev > 0)) {
    const distPart =
      goalDist > 0
        ? `${fmtInt(totDist)}km (${Math.round((totDist / goalDist) * 100)}%)`
        : `${fmtInt(totDist)}km`;
    const elevPart =
      goalElev > 0
        ? `↑${fmtInt(totElev)}m (${Math.round((totElev / goalElev) * 100)}%)`
        : `↑${fmtInt(totElev)}m`;
    lines.push(`📊 시즌 누적: ${distPart} · ${elevPart}`);
  }

  const eddington = Number(summary?.rhythm?.eddingtonE);
  const probParts = [];
  if (dProb !== null && dProb > 0) probParts.push(`거리 ${dProb}%`);
  if (eProb !== null && eProb > 0) probParts.push(`고도 ${eProb}%`);
  if (Number.isFinite(eddington) && eddington > 0) probParts.push(`에딩턴 E${Math.round(eddington)}`);
  if (probParts.length > 0) {
    lines.push(`🎯 성공 가능성: ${probParts.join(' · ')}`);
  }

  const styleParts = [];
  if (actDistKm >= 1) {
    const climbIdx = Math.round((actElevM / actDistKm) * 10) / 10;
    styleParts.push(`업힐밀도 ${climbIdx.toFixed(1)}m/km`);
  }
  if (elapsedSec > 0 && movingSec > 0 && elapsedSec >= movingSec) {
    const coffeePct = Math.round(((elapsedSec - movingSec) / elapsedSec) * 100);
    styleParts.push(`휴식 ${coffeePct}%`);
  }
  if (npWatts !== null && avgWatts !== null && avgWatts > 0) {
    const vi = Math.round((npWatts / avgWatts) * 100) / 100;
    if (Number.isFinite(vi) && vi >= 0.8 && vi <= 2.5) {
      const viLabel = getViLabel(vi);
      styleParts.push(`VI ${vi.toFixed(2)}${viLabel ? ` (${viLabel})` : ''}`);
    }
  }
  if (styleParts.length > 0) {
    lines.push(`🔥 오늘 성향: ${styleParts.join(' · ')}`);
  }

  const perfParts = [];
  if (npWatts !== null && ftpWatts !== null && ftpWatts > 0) {
    const ifVal = Math.round((npWatts / ftpWatts) * 100) / 100;
    if (Number.isFinite(ifVal) && ifVal > 0 && ifVal <= 2.0) {
      const ifLabel = getIfLabel(ifVal);
      perfParts.push(`IF ${ifVal.toFixed(2)}${ifLabel ? ` (${ifLabel})` : ''}`);
    }
  }

  if (npWatts !== null && avgHr !== null) {
    const currentEf = npWatts / avgHr;
    const baselineEf = averageWeeklyField(summary?.weekly, 'efPower');
    const efLabel = getEfStatusLabel(currentEf, baselineEf);
    perfParts.push(`EF ${currentEf.toFixed(2)}${efLabel ? ` (${efLabel})` : ''}`);
  } else if (avgHr !== null && actDistKm > 0 && movingSec > 0) {
    const avgSpeedKmh = actDistKm / (movingSec / 3600);
    const currentEf = avgSpeedKmh / avgHr;
    const baselineEf = averageWeeklyField(summary?.weekly, 'efSpeedHr');
    const efLabel = getEfStatusLabel(currentEf, baselineEf);
    perfParts.push(`EF ${currentEf.toFixed(3)}${efLabel ? ` (${efLabel})` : ''}`);
  }
  if (perfParts.length > 0) {
    lines.push(`⚡ 퍼포먼스: ${perfParts.join(' · ')}`);
  }

  if (kcal >= 50) {
    const gukbap = (kcal / 650).toFixed(1);
    const chicken = (kcal / 1800).toFixed(1);
    lines.push(`🍖 소모 에너지: ${fmtInt(kcal)}kcal (🍲 국밥 ${gukbap}그릇 · 🍗 치킨 ${chicken}마리)`);
  }

  if (Number.isFinite(momentum) && momentum > 0) {
    const mLabel = getMomentumLabel(momentum);
    lines.push(`📈 모멘텀: 최근 4주 ${momentum.toFixed(2)}x (${mLabel})`);
  }

  lines.push(`🚴 ${RCL_HEADER_MARKER} ${year}`);
  lines.push(`👉 ${RCL_SITE_URL}`);
  return lines.join('\n');
}

/**
 * Preserves existing user description and appends summaryBlock.
 * Returns null if existingDescription already contains an RCL summary.
 */
export function appendRclSummaryToDescription(existingDescription, summaryBlock) {
  const existing = typeof existingDescription === 'string' ? existingDescription.trim() : '';
  if (hasRclSummary(existing)) return null;
  if (!summaryBlock || typeof summaryBlock !== 'string') return null;
  return existing ? `${existing}\n\n${summaryBlock.trim()}` : summaryBlock.trim();
}
