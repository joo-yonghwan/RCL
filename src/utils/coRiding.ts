import type { RideSessionFingerprint, RiderProfile } from '../types';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Determines whether two Strava ride sessions represent a genuine co-ride
 * (overlapping ride time + nearby start zone / Strava group detection),
 * NOT merely riding separately on the same calendar day.
 */
export function areSessionsCoRide(
  a: RideSessionFingerprint,
  b: RideSessionFingerprint
): boolean {
  if (a.isIndoor !== b.isIndoor) return false;

  const overlapSec = Math.min(a.endEpoch, b.endEpoch) - Math.max(a.startEpoch, b.startEpoch);
  if (overlapSec < 10 * 60) return false; // < 10 min overlap cannot be a co-ride

  const durA = Math.max(60, a.endEpoch - a.startEpoch);
  const durB = Math.max(60, b.endEpoch - b.startEpoch);
  const minDur = Math.min(durA, durB);
  const overlapMin = overlapSec / 60;
  const startDiffMin = Math.abs(a.startEpoch - b.startEpoch) / 60;
  const kmRatio =
    Math.max(a.km, b.km) > 0 ? Math.min(a.km, b.km) / Math.max(a.km, b.km) : 0;

  // Indoor VirtualRide / trainer: require tight meetup alignment (start ±5m, overlap >=20m, distance within 15%)
  if (a.isIndoor && b.isIndoor) {
    return startDiffMin <= 5 && overlapMin >= 20 && kmRatio >= 0.85;
  }

  // Outdoor Ride: require >= 20 min overlap (or >= 45% of shorter ride for short 15~40m rides)
  const hasSolidOverlap = overlapMin >= 20 || (minDur >= 600 && overlapSec / minDur >= 0.45);
  if (!hasSolidOverlap) return false;

  const bothHaveCoords =
    typeof a.lat === 'number' &&
    typeof a.lng === 'number' &&
    typeof b.lat === 'number' &&
    typeof b.lng === 'number';

  if (bothHaveCoords) {
    const startDistKm = haversineKm(a.lat as number, a.lng as number, b.lat as number, b.lng as number);
    // Case 1: Started at same meetup / nearby parking (<= 5 km) within ±45 min (or >=30 min overlap)
    if (startDistKm <= 5 && (startDiffMin <= 45 || overlapMin >= 30)) {
      return true;
    }
    // Case 2: Mid-route joiners (started <= 20 km apart from home, rode together >= 40 min, both flagged as group ride by Strava)
    if (
      startDistKm <= 20 &&
      overlapMin >= 40 &&
      a.athleteCount > 1 &&
      b.athleteCount > 1 &&
      kmRatio >= 0.45
    ) {
      return true;
    }
    return false;
  }

  // Privacy-zone fallback (start_latlng hidden by Strava): require Strava group flag on both + tight start & similar distance
  return (
    a.athleteCount > 1 &&
    b.athleteCount > 1 &&
    startDiffMin <= 15 &&
    overlapMin >= 30 &&
    kmRatio >= 0.75
  );
}

/**
 * Counts verified co-rides between two riders.
 * Uses spacetime session matching when both riders have `rideSessions` synced;
 * falls back to legacy same-day check only when session fingerprints are not yet synced.
 */
export function computeVerifiedCoRideCount(
  selfRider: RiderProfile | undefined,
  peer: RiderProfile
): { count: number; method: 'spacetime' | 'same_day_fallback' } {
  if (!selfRider || selfRider.uid === peer.uid) {
    return { count: 0, method: 'spacetime' };
  }
  const hasSelfSessions = Array.isArray(selfRider.rideSessions);
  const hasPeerSessions = Array.isArray(peer.rideSessions);

  if (hasSelfSessions && hasPeerSessions) {
    const selfSessions = selfRider.rideSessions!;
    const peerSessions = peer.rideSessions!;
    const usedPeerIdx = new Set<number>();
    let count = 0;
    for (const sA of selfSessions) {
      for (let j = 0; j < peerSessions.length; j++) {
        if (usedPeerIdx.has(j)) continue;
        if (areSessionsCoRide(sA, peerSessions[j])) {
          count += 1;
          usedPeerIdx.add(j);
          break;
        }
      }
    }
    return { count, method: 'spacetime' };
  }

  // Legacy fallback for riders who haven't synced since v0.8.51
  const selfDates = new Set(
    selfRider.daily
      .filter((d) => (d.km || 0) > 0 || (d.count || 0) > 0)
      .map((d) => d.date)
  );
  let count = 0;
  for (const d of peer.daily) {
    if (((d.km || 0) > 0 || (d.count || 0) > 0) && selfDates.has(d.date)) {
      count += 1;
    }
  }
  return { count, method: 'same_day_fallback' };
}

export interface CrewCoRidingSummary {
  method: 'spacetime' | 'same_day_fallback';
  allCrewTogetherCount: number;
  myTogetherCount: number;
  myShareOfAllCrewPct: number;
  peerCounts: Map<string, number>;
}

/**
 * Computes crew-wide co-riding clusters (connected components of overlapping ride sessions)
 * so "전체 크루 합동 횟수" and "나와 함께 탄 횟수" reflect real shared rides, not coincidental same-day solo rides.
 */
export function computeCrewCoRidingSummary(
  riders: RiderProfile[],
  selfUid: string
): CrewCoRidingSummary {
  const allHaveSessions =
    riders.length > 0 && riders.every((r) => Array.isArray(r.rideSessions));

  if (allHaveSessions) {
    // Flatten all sessions with owner uid
    const nodes: { uid: string; session: RideSessionFingerprint }[] = [];
    for (const r of riders) {
      for (const s of r.rideSessions || []) {
        nodes.push({ uid: r.uid, session: s });
      }
    }
    const n = nodes.length;
    const visited = new Uint8Array(n);
    let allCrewTogetherCount = 0;
    let myTogetherCount = 0;
    const peerCounts = new Map<string, number>();

    // BFS connected components across overlapping sessions from different riders
    for (let i = 0; i < n; i++) {
      if (visited[i]) continue;
      visited[i] = 1;
      const queue = [i];
      const componentUids = new Set<string>([nodes[i].uid]);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (let j = 0; j < n; j++) {
          if (visited[j]) continue;
          if (nodes[cur].uid === nodes[j].uid) continue;
          if (areSessionsCoRide(nodes[cur].session, nodes[j].session)) {
            visited[j] = 1;
            queue.push(j);
            componentUids.add(nodes[j].uid);
          }
        }
      }
      if (componentUids.size >= 2) {
        allCrewTogetherCount += 1;
        if (componentUids.has(selfUid)) {
          myTogetherCount += 1;
          for (const uid of componentUids) {
            if (uid !== selfUid) {
              peerCounts.set(uid, (peerCounts.get(uid) ?? 0) + 1);
            }
          }
        }
      }
    }

    const myShareOfAllCrewPct =
      allCrewTogetherCount > 0 ? Math.round((myTogetherCount / allCrewTogetherCount) * 100) : 0;

    return {
      method: 'spacetime',
      allCrewTogetherCount,
      myTogetherCount,
      myShareOfAllCrewPct,
      peerCounts,
    };
  }

  // Fallback when some crew members haven't synced rideSessions yet
  const allDateRiderMap = new Map<string, Set<string>>();
  for (const r of riders) {
    for (const d of r.daily) {
      if ((d.km || 0) > 0 || (d.count || 0) > 0) {
        const set = allDateRiderMap.get(d.date) ?? new Set<string>();
        set.add(r.uid);
        allDateRiderMap.set(d.date, set);
      }
    }
  }
  let allCrewTogetherCount = 0;
  let myTogetherCount = 0;
  const peerCounts = new Map<string, number>();
  for (const [, uidSet] of allDateRiderMap) {
    if (uidSet.size >= 2) allCrewTogetherCount += 1;
    if (uidSet.has(selfUid) && uidSet.size >= 2) {
      myTogetherCount += 1;
      for (const otherUid of uidSet) {
        if (otherUid !== selfUid) {
          peerCounts.set(otherUid, (peerCounts.get(otherUid) ?? 0) + 1);
        }
      }
    }
  }
  const myShareOfAllCrewPct =
    allCrewTogetherCount > 0 ? Math.round((myTogetherCount / allCrewTogetherCount) * 100) : 0;

  return {
    method: 'same_day_fallback',
    allCrewTogetherCount,
    myTogetherCount,
    myShareOfAllCrewPct,
    peerCounts,
  };
}
