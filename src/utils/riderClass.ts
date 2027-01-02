import type { RiderProfile } from '../types';

export interface RiderClassMeta {
  key: 'CLMB' | 'PCH' | 'ALLR' | 'TTST' | 'RSPT' | 'TSPT';
  name: string;
  emoji: string;
  label: string;
}

export const RIDER_CLASS_META: RiderClassMeta[] = [
  { key: 'CLMB', name: '클라이머', emoji: '🏔️', label: '클라이머\n(CLMB)' },
  { key: 'PCH', name: '펀처', emoji: '⚡', label: '펀처\n(PCH)' },
  { key: 'ALLR', name: '올라운더', emoji: '🌟', label: '올라운더\n(ALLR)' },
  { key: 'TTST', name: '타임트라이얼', emoji: '⏱️', label: '타임트라이얼\n(TTST)' },
  { key: 'RSPT', name: '로드스프린터', emoji: '🚀', label: '로드스프린터\n(RSPT)' },
  { key: 'TSPT', name: '트랙스프린터', emoji: '🔥', label: '트랙스프린터\n(TSPT)' },
];

export interface RiderClassProfile {
  rider: RiderProfile;
  ability: number[];
  tendency: number[];
  topClass: RiderClassMeta;
}

function getSeasonProgressFactor(seasonYear?: number): number {
  const nowKst = new Date(Date.now() + 9 * 3600 * 1000);
  const curYear = nowKst.getUTCFullYear();
  if (!seasonYear || seasonYear < curYear) return 1;
  if (seasonYear > curYear) return 0.25;
  const startMs = Date.UTC(curYear, 0, 1);
  const endMs = Date.UTC(curYear + 1, 0, 1);
  const totalDays = Math.round((endMs - startMs) / 86400000);
  const elapsedDays = Math.max(
    1,
    Math.floor((Date.UTC(nowKst.getUTCFullYear(), nowKst.getUTCMonth(), nowKst.getUTCDate()) - startMs) / 86400000) + 1
  );
  return Math.max(0.15, Math.min(1, elapsedDays / totalDays));
}

export function computeRiderClassProfiles(
  targetRiders: RiderProfile[],
  _cohortRiders?: RiderProfile[],
  seasonYear?: number
): RiderClassProfile[] {
  const clamp = (v: number, lo = 10, hi = 100) => Math.max(lo, Math.min(hi, Math.round(v)));
  // Crew-independent absolute annual benchmarks (scaled by elapsed days for in-progress seasons)
  const progress = getSeasonProgressFactor(seasonYear);
  const adjBenchmark = Math.max(1000, Math.round(6000 * progress));
  const elevBenchmark = Math.max(10000, Math.round(60000 * progress));
  const daysBenchmark = Math.max(20, Math.round(120 * progress));

  return targetRiders.map((r) => {
    const climbIdxScore = Math.min(100, (r.totals.climbingIndexMPerKm / 18) * 100);
    const elevScore = Math.min(100, (r.totals.elevationM / elevBenchmark) * 100);
    const spdScore = Math.min(100, Math.max(0, ((r.totals.avgSpeedKmh - 18) / 16) * 100));
    const gasScore = Math.min(100, Math.max(0, ((r.totals.gradeAdjustedSpeedKmh - 20) / 16) * 100));
    const longScore = Math.min(100, (r.totals.longestRideKm / 150) * 100);
    const steadyScore = Math.max(0, Math.min(100, 100 - r.totals.coffeeRatioPct * 2.4));
    const adjScore = Math.min(100, (r.totals.adjustedDistanceKm / adjBenchmark) * 100);
    const daysScore = Math.min(100, (r.rhythm.activeDays / daysBenchmark) * 100);

    const wkgScore = r.sensor.ftpWPerKg
      ? Math.min(100, Math.max(0, ((r.sensor.ftpWPerKg - 1.8) / 2.7) * 100))
      : null;
    const viAttackScore = r.sensor.vi
      ? Math.min(100, Math.max(0, ((r.sensor.vi - 1.0) / 0.25) * 100))
      : null;
    const viSteadyScore = r.sensor.vi
      ? Math.min(100, Math.max(0, 100 - ((r.sensor.vi - 1.0) / 0.25) * 100))
      : null;
    const punchScore = r.sensor.peakRatio
      ? Math.min(100, Math.max(0, ((r.sensor.peakRatio - 1.8) / 2.6) * 100))
      : null;
    const npScore = r.sensor.avgNpWatts
      ? Math.min(100, Math.max(0, ((r.sensor.avgNpWatts - 110) / 160) * 100))
      : null;
    const peakHrScore = Math.min(100, ((r.sensor.peakHrSessions ?? 0) / 12) * 100);
    const shortBurstScore = Math.max(
      0,
      Math.min(100, 100 - Math.max(0, r.totals.avgDistancePerRideKm - 30) * 1.1)
    );

    const clmb = clamp(
      wkgScore !== null
        ? climbIdxScore * 0.45 + wkgScore * 0.35 + elevScore * 0.2
        : climbIdxScore * 0.65 + elevScore * 0.35
    );
    const pch = clamp(
      punchScore !== null && viAttackScore !== null
        ? punchScore * 0.4 + viAttackScore * 0.35 + climbIdxScore * 0.25
        : climbIdxScore * 0.45 + peakHrScore * 0.3 + gasScore * 0.25
    );
    const allr = clamp(adjScore * 0.35 + gasScore * 0.35 + daysScore * 0.3);
    const ttst = clamp(
      viSteadyScore !== null
        ? spdScore * 0.35 + longScore * 0.25 + steadyScore * 0.2 + viSteadyScore * 0.2
        : spdScore * 0.4 + longScore * 0.3 + steadyScore * 0.3
    );
    const rspt = clamp(
      punchScore !== null && npScore !== null
        ? spdScore * 0.4 + npScore * 0.35 + punchScore * 0.25
        : spdScore * 0.65 + (100 - climbIdxScore * 0.4) * 0.35
    );
    const tspt = clamp(
      punchScore !== null && viAttackScore !== null
        ? punchScore * 0.45 + viAttackScore * 0.3 + shortBurstScore * 0.25
        : shortBurstScore * 0.4 + peakHrScore * 0.3 + spdScore * 0.3
    );

    const ability = [clmb, pch, allr, ttst, rspt, tspt];
    const mean = ability.reduce((a, b) => a + b, 0) / 6;
    const tendency = ability.map((v) => clamp(58 + (v - mean) * 2.1, 18, 100));

    let topIdx = 0;
    for (let i = 1; i < 6; i++) {
      if (tendency[i] > tendency[topIdx]) topIdx = i;
    }

    return {
      rider: r,
      ability,
      tendency,
      topClass: RIDER_CLASS_META[topIdx],
    };
  });
}

export function computeRidingTimeStyleLabel(rider: RiderProfile): string | null {
  if (rider.totals.rides <= 0) return null;
  const wk = rider.rhythm.weekendRatioPct ?? 50;
  const dayLabel = wk >= 65 ? '주말' : wk <= 40 ? '평일' : '데일리';
  const { dawn = 0, day = 0, night = 0 } = rider.rhythm.goldenTimePct ?? {};
  if (dawn === 0 && day === 0 && night === 0) return `${dayLabel} 라이더`;
  let slotLabel = '주간파';
  if (dawn >= day && dawn >= night) slotLabel = '새벽파';
  else if (night >= dawn && night >= day) slotLabel = '야라파';
  return `${dayLabel} ${slotLabel}`;
}
