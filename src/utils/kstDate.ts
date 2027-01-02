import type { SeasonYear } from '../types';

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** Returns a Date shifted by +9h whose UTC getters represent KST wall-clock components. */
export function getKstShiftedDate(nowDate: Date = new Date()): Date {
  return new Date(nowDate.getTime() + KST_OFFSET_MS);
}

/** Current calendar year in Korea Standard Time (UTC+9). */
export function getKstCurrentYear(nowDate: Date = new Date()): number {
  return getKstShiftedDate(nowDate).getUTCFullYear();
}

/** Current calendar date (YYYY-MM-DD) in Korea Standard Time (UTC+9). */
export function getKstTodayIso(nowDate: Date = new Date()): string {
  return getKstShiftedDate(nowDate).toISOString().slice(0, 10);
}

/** Default active RCL season year (clamped to supported 2025..2027). */
export function getKstDefaultSeasonYear(nowDate: Date = new Date()): SeasonYear {
  const yr = getKstCurrentYear(nowDate);
  if (yr >= 2027) return 2027;
  if (yr <= 2025) return 2025;
  return 2026;
}

/** True when the given season year is strictly in the past relative to KST today. */
export function isSeasonFinished(seasonYear: SeasonYear, nowDate: Date = new Date()): boolean {
  return seasonYear < getKstCurrentYear(nowDate);
}
