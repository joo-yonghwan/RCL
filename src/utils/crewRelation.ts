export type CrewRelationStatus = 'mutual' | 'registered_me' | 'i_selected' | 'none';
export type CrewFilterMode = 'all' | 'selected' | 'registered_me';

export interface CrewUserLike {
  uid: string;
  selectedCrewUids?: string[];
  shareInCrew?: boolean;
}

export interface CrewRelationSummary {
  /** Set of peer UIDs whose selectedCrewUids array safely includes myUid. */
  registeredMeUidSet: Set<string>;
  /** Total count of other crew users who registered me. */
  registeredMeCount: number;
  /** Count of mutual crew relationships (both selected each other). */
  mutualCount: number;
  /** Returns the bidirectional relation status for a given peer UID. */
  getStatus: (peerUid: string) => CrewRelationStatus;
  /** True when the peer has registered me (either 'mutual' or 'registered_me'). */
  isRegisteredMe: (peerUid: string) => boolean;
}

/**
 * Pure client-side helper to compute bidirectional "My Crew" relations from already-loaded user docs.
 * Safely guards against missing or non-array `selectedCrewUids` fields.
 */
export function computeCrewRelations(
  crewUsers: readonly CrewUserLike[],
  myUid: string,
  mySelectedUids: readonly string[]
): CrewRelationSummary {
  const mySelectedSet = new Set(mySelectedUids);
  const registeredMeUidSet = new Set<string>();

  for (const u of crewUsers) {
    if (!u || !u.uid || u.uid === myUid) continue;
    if (Array.isArray(u.selectedCrewUids) && u.selectedCrewUids.includes(myUid)) {
      registeredMeUidSet.add(u.uid);
    }
  }

  let mutualCount = 0;
  for (const uid of registeredMeUidSet) {
    if (mySelectedSet.has(uid)) {
      mutualCount += 1;
    }
  }

  const getStatus = (peerUid: string): CrewRelationStatus => {
    const iSelected = mySelectedSet.has(peerUid);
    const registeredMe = registeredMeUidSet.has(peerUid);
    if (iSelected && registeredMe) return 'mutual';
    if (!iSelected && registeredMe) return 'registered_me';
    if (iSelected) return 'i_selected';
    return 'none';
  };

  return {
    registeredMeUidSet,
    registeredMeCount: registeredMeUidSet.size,
    mutualCount,
    getStatus,
    isRegisteredMe: (peerUid: string) => registeredMeUidSet.has(peerUid),
  };
}
