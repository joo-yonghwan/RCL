import type { RiderProfile } from '../types';

/**
 * 10 maximally separated hues across the color wheel (only 1 blue!) so up to 10 crew members
 * are visually unmistakable in charts, badges, and selector chips.
 * Index 0 (#FC4C02) is always reserved for "나" (currentUser).
 */
export const DISTINCT_RIDER_COLORS: readonly string[] = [
  '#FC4C02', // 0: Strava Orange (항상 나)
  '#2563EB', // 1: Cobalt Blue (유일한 파랑)
  '#16A34A', // 2: Emerald Green
  '#9333EA', // 3: Vivid Purple
  '#E11D48', // 4: Crimson Red
  '#CA8A04', // 5: Deep Gold / Ochre
  '#0D9488', // 6: Deep Teal
  '#DB2777', // 7: Hot Magenta
  '#92400E', // 8: Warm Brown
  '#475569', // 9: Charcoal Slate
];

/**
 * Ensures `currentUserUid` is always first and gets `#FC4C02`,
 * and every peer gets a guaranteed distinct color from the remaining 9 hues
 * (no duplicate or confusingly similar blues even if legacy Firestore docs collided).
 */
export function normalizeCrewOrderAndColors(
  riders: RiderProfile[],
  currentUserUid: string
): RiderProfile[] {
  const self = riders.find((r) => r.uid === currentUserUid);
  const peers = riders
    .filter((r) => r.uid !== currentUserUid)
    .sort((a, b) => a.uid.localeCompare(b.uid));

  const ordered = self ? [self, ...peers] : peers;
  const peerPalette = DISTINCT_RIDER_COLORS.slice(1);
  const used = new Set<string>([DISTINCT_RIDER_COLORS[0].toLowerCase()]);

  return ordered.map((r, idx) => {
    if (r.uid === currentUserUid) {
      return r.color.toLowerCase() === DISTINCT_RIDER_COLORS[0].toLowerCase()
        ? r
        : { ...r, color: DISTINCT_RIDER_COLORS[0] };
    }
    // Keep rider's stored color ONLY if it is in our distinct peer palette and unused
    const lower = (r.color || '').toLowerCase();
    const matchInPalette = peerPalette.find((c) => c.toLowerCase() === lower);
    if (matchInPalette && !used.has(lower)) {
      used.add(lower);
      return { ...r, color: matchInPalette };
    }
    // Otherwise pick the next unused distinct hue
    const nextFree =
      peerPalette.find((c) => !used.has(c.toLowerCase())) ??
      peerPalette[(idx - 1 + peerPalette.length) % peerPalette.length];
    used.add(nextFree.toLowerCase());
    return { ...r, color: nextFree };
  });
}
