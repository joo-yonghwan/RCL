import type { SeasonYear } from '../types';

export interface GoalAttainmentForecast {
  status: 'active' | 'completed' | 'upcoming';
  actual: number;
  goal: number;
  achievedPct: number;
  elapsedDays: number;
  totalDays: number;
  smoothedProjected: number;
  paceRatio: number;
  probabilityPct: number | null; // null when upcoming
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Computes annual goal attainment probability on Dec 31 based on YTD performance since Jan 1.
 *
 * Formula:
 * 1) 14-day Bayesian-smoothed daily pace:
 *      v_adj = (A + G * (14 / D)) / (d + 14)
 *      P_adj = A + v_adj * (D - d)
 *      R = P_adj / G
 * 2) Remaining-season uncertainty sigma = 0.15 + 0.35 * (1 - d / D)
 * 3) Standard Normal CDF logistic approximation:
 *      z = (R - 1) / sigma
 *      Prob(%) = clamp(1, 99, round(100 / (1 + exp(-1.7 * z))))
 *    (A >= G => 100%, A <= 0 => 0%)
 */
export function computeGoalAttainmentForecast(
  actual: number,
  goal: number,
  seasonYear: SeasonYear,
  nowDate: Date = new Date()
): GoalAttainmentForecast {
  const safeGoal = Math.max(1, Math.round(Number(goal) || 1));
  const safeActual = Math.max(0, Math.round(Number(actual) || 0));
  const achievedPct = Math.round((safeActual / safeGoal) * 100);
  const totalDays = isLeapYear(seasonYear) ? 366 : 365;

  // Evaluate calendar year/date in KST (UTC+9)
  const kstNow = new Date(nowDate.getTime() + 9 * 3600 * 1000);
  const currentYear = kstNow.getUTCFullYear();

  if (seasonYear < currentYear) {
    return {
      status: 'completed',
      actual: safeActual,
      goal: safeGoal,
      achievedPct,
      elapsedDays: totalDays,
      totalDays,
      smoothedProjected: safeActual,
      paceRatio: safeActual / safeGoal,
      probabilityPct: safeActual >= safeGoal ? 100 : 0,
    };
  }

  if (seasonYear > currentYear) {
    return {
      status: 'upcoming',
      actual: safeActual,
      goal: safeGoal,
      achievedPct,
      elapsedDays: 0,
      totalDays,
      smoothedProjected: 0,
      paceRatio: 0,
      probabilityPct: null,
    };
  }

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

  if (safeActual >= safeGoal) {
    return {
      status: 'active',
      actual: safeActual,
      goal: safeGoal,
      achievedPct,
      elapsedDays,
      totalDays,
      smoothedProjected: Math.max(safeActual, Math.round((safeActual / elapsedDays) * totalDays)),
      paceRatio: Math.max(1, safeActual / safeGoal),
      probabilityPct: 100,
    };
  }

  if (safeActual <= 0) {
    return {
      status: 'active',
      actual: 0,
      goal: safeGoal,
      achievedPct: 0,
      elapsedDays,
      totalDays,
      smoothedProjected: 0,
      paceRatio: 0,
      probabilityPct: 0,
    };
  }

  const PRIOR_DAYS = 14;
  const smoothedDailyPace =
    (safeActual + safeGoal * (PRIOR_DAYS / totalDays)) / (elapsedDays + PRIOR_DAYS);
  const smoothedProjected = Math.round(safeActual + smoothedDailyPace * remainingDays);
  const paceRatio = smoothedProjected / safeGoal;

  const progressRatio = elapsedDays / totalDays;
  const sigma = 0.15 + 0.35 * (1 - progressRatio);
  const z = (paceRatio - 1) / sigma;
  const rawProb = 100 / (1 + Math.exp(-1.7 * z));
  const probabilityPct = Math.max(1, Math.min(99, Math.round(rawProb)));

  return {
    status: 'active',
    actual: safeActual,
    goal: safeGoal,
    achievedPct,
    elapsedDays,
    totalDays,
    smoothedProjected,
    paceRatio,
    probabilityPct,
  };
}
