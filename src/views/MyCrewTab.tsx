import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bike,
  Calendar,
  Check,
  Clock,
  Handshake,
  Info,
  MapPin,
  RefreshCw,
  Save,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  computeRiderClassProfiles,
  computeRidingTimeStyleLabel,
} from '../utils/riderClass';
import { MeBadge } from '../components/MeBadge';
import { MetricInfoButton } from '../components/MetricInfoModal';
import { computeVerifiedCoRideCount } from '../utils/coRiding';
import { computeCrewRelations, type CrewFilterMode } from '../utils/crewRelation';
import type { RiderProfile, SeasonYear } from '../types';

export const MAX_CREW_SELECTION = 9; // 나 포함 최대 10명

/**
 * Computes verified co-ride count between `selfRider` and `peer`
 * (spacetime overlap + coarse start zone + athlete_count, with same-day fallback if not yet synced).
 */
export function computeCoRideCount(selfRider: RiderProfile | undefined, peer: RiderProfile): number {
  return computeVerifiedCoRideCount(selfRider, peer).count;
}

export function computePackRideCount(rider: RiderProfile): number {
  const rides = rider.totals.rides || 0;
  const pct = rider.totals.packRideRatioPct || 0;
  return Math.round((rides * pct) / 100);
}

function computeTenureYearsValue(firstRideIso?: string, lastRideIso?: string): number | null {
  if (!firstRideIso) return null;
  const startTs = Date.parse(firstRideIso);
  if (!Number.isFinite(startTs)) return null;
  const nowTs = Date.now();
  let endTs = nowTs;
  if (lastRideIso) {
    const lastTs = Date.parse(lastRideIso);
    if (Number.isFinite(lastTs) && nowTs - lastTs > 365 * 24 * 3600 * 1000) {
      endTs = Math.max(startTs, lastTs);
    }
  }
  const diffYears = (endTs - startTs) / (365.25 * 24 * 3600 * 1000);
  if (diffYears < 0) return 0.1;
  return Math.max(0.1, diffYears);
}

function formatTenureYears(firstRideIso?: string, lastRideIso?: string): string {
  const years = computeTenureYearsValue(firstRideIso, lastRideIso);
  if (years === null) return '—';
  return `${years.toFixed(1)}년`;
}

function formatCareerLine(rider: RiderProfile): string {
  const tenure = formatTenureYears(rider.stravaFirstRideAt, rider.stravaLastRideAt);
  if (tenure === '—') return '구력 정보 없음 (동기화 후 반영)';
  const parts: string[] = [];
  if (typeof rider.stravaAllTimeRides === 'number') {
    parts.push(`총 ${rider.stravaAllTimeRides.toLocaleString()}회`);
  }
  if (typeof rider.stravaAllTimeDistanceKm === 'number') {
    parts.push(`${rider.stravaAllTimeDistanceKm.toLocaleString()} km`);
  }
  return parts.length > 0 ? `구력 ${tenure} (${parts.join(' · ')})` : `구력 ${tenure}`;
}

function formatAllTimeRecordLine(rider: RiderProfile): string {
  const parts: string[] = [];
  if (typeof rider.stravaBiggestRideKm === 'number' && rider.stravaBiggestRideKm > 0) {
    parts.push(`최장 ${rider.stravaBiggestRideKm.toLocaleString()} km`);
  }
  if (typeof rider.stravaAllTimeElevationM === 'number' && rider.stravaAllTimeElevationM > 0) {
    parts.push(`누적 고도 ↑${rider.stravaAllTimeElevationM.toLocaleString()} m`);
  }
  return parts.length > 0 ? `구력 내 ${parts.join(' · ')}` : '구력 기간 최고 기록 (동기화 후 반영)';
}

/**
 * Returns true when either self or peer is Strava-unconnected, or when both are
 * connected and have zero cumulative verified co-rides across 2025~2027.
 */
export function isPeerBlockedByCoRide(
  selfRider: RiderProfile | undefined,
  peer: RiderProfile,
  coRidesSince2025ByUid?: Record<string, number>
): boolean {
  if (!selfRider || selfRider.uid === peer.uid) return false;
  if (!selfRider.stravaConnected || !peer.stravaConnected) return true;
  if (!coRidesSince2025ByUid) return false;
  return (coRidesSince2025ByUid[peer.uid] ?? 0) <= 0;
}

/**
 * Computes the default crew selection (up to 9 peers = 10 including self) when the user has not saved a custom selection yet:
 * Sorted by verified co-riding count with me, then pack ride count, then season distance.
 */
export function computeDefaultTop5Crew(
  allRiders: RiderProfile[],
  currentUserUid: string,
  coRidesSince2025ByUid?: Record<string, number>
): { selectedUids: string[]; reasonText: string } {
  const selfRider = allRiders.find((r) => r.uid === currentUserUid);
  const peers = allRiders.filter(
    (r) =>
      r.shareInCrew &&
      r.uid !== currentUserUid &&
      !isPeerBlockedByCoRide(selfRider, r, coRidesSince2025ByUid)
  );

  const scored = peers.map((peer) => {
    const coRides = coRidesSince2025ByUid
      ? coRidesSince2025ByUid[peer.uid] ?? computeCoRideCount(selfRider, peer)
      : computeCoRideCount(selfRider, peer);
    const packRides = computePackRideCount(peer);
    return { peer, coRides, packRides };
  });

  scored.sort((a, b) => {
    if (b.coRides !== a.coRides) return b.coRides - a.coRides;
    if (b.packRides !== a.packRides) return b.packRides - a.packRides;
    return (b.peer.totals.distanceKm || 0) - (a.peer.totals.distanceKm || 0);
  });

  const topPeers = scored.slice(0, MAX_CREW_SELECTION).map((s) => s.peer.uid);

  const reasonText =
    peers.length === 0
      ? '아직 선택 가능한 다른 크루원이 없습니다. Strava가 연동되어 있고 2025년 이후 함께 라이딩한 크루원을 본인 포함 최대 10명까지 선택할 수 있습니다.'
      : `초기 기본 선택 근거: 2025년 이후 나와 시간·코스가 겹쳐 함께 달린 합동·팩 라이딩 횟수가 많은 순서로 TOP ${topPeers.length}명이 자동 선택되었습니다. 원하는 크루원(본인 포함 최대 10명)을 선택 후 상단의 [내 크루 저장] 버튼을 눌러주세요.`;

  return { selectedUids: topPeers, reasonText };
}

export function doesSelfNeedSync(rider: RiderProfile): boolean {
  return (
    !rider.stravaConnected ||
    rider.lastSyncedAt === '미연동' ||
    (rider.stravaConnected && rider.totals.rides === 0 && !Array.isArray(rider.rideSessions))
  );
}

interface MyCrewTabProps {
  allRiders: RiderProfile[];
  currentUser: RiderProfile;
  seasonYear: SeasonYear;
  coRidesSince2025ByUid: Record<string, number>;
  savedSelectedUids: string[];
  hasSavedSelection: boolean;
  initialFilter?: CrewFilterMode;
  onConsumeInitialFilter?: () => void;
  onSaveCrewSelection: (selectedUids: string[]) => Promise<void> | void;
  onSelectMetricInfo?: (metricId: string) => void;
  onSyncStrava?: () => Promise<void> | void;
  onOpenSettings?: () => void;
}

export function MyCrewTab({
  allRiders,
  currentUser,
  seasonYear,
  coRidesSince2025ByUid,
  savedSelectedUids,
  hasSavedSelection,
  initialFilter = 'all',
  onConsumeInitialFilter,
  onSaveCrewSelection,
  onSelectMetricInfo,
  onSyncStrava,
  onOpenSettings,
}: MyCrewTabProps) {
  const defaultTop5 = useMemo(
    () => computeDefaultTop5Crew(allRiders, currentUser.uid, coRidesSince2025ByUid),
    [allRiders, currentUser.uid, coRidesSince2025ByUid]
  );

  const effectiveInitialSelection = useMemo(
    () => (hasSavedSelection ? savedSelectedUids : defaultTop5.selectedUids),
    [hasSavedSelection, savedSelectedUids, defaultTop5.selectedUids]
  );

  const [draftSelected, setDraftSelected] = useState<string[]>(effectiveInitialSelection);
  const [filterMode, setFilterMode] = useState<CrewFilterMode>(initialFilter);
  const [sortBy, setSortBy] = useState<
    'selected' | 'registeredMe' | 'coRide' | 'joined' | 'distance' | 'elevation' | 'tenure' | 'name'
  >('selected');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const selfNeedsSync = doesSelfNeedSync(currentUser);

  const showToast = (msg: string, durationMs = 2800) => {
    setNotice(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (initialFilter && initialFilter !== 'all') {
      setFilterMode(initialFilter);
      onConsumeInitialFilter?.();
    }
  }, [initialFilter, onConsumeInitialFilter]);

  const handleSyncClick = async () => {
    if (!currentUser.stravaConnected || !onSyncStrava) {
      onOpenSettings?.();
      return;
    }
    try {
      setSyncing(true);
      await onSyncStrava();
      showToast('Strava 동기화를 요청했습니다.', 2600);
    } catch {
      showToast('동기화 중 오류가 발생했습니다. 설정에서 다시 시도해 주세요.', 3200);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    setDraftSelected(effectiveInitialSelection);
  }, [effectiveInitialSelection]);

  const selectedSet = useMemo(() => new Set(draftSelected), [draftSelected]);

  const sharedPool = useMemo(
    () => allRiders.filter((r) => r.shareInCrew || r.uid === currentUser.uid),
    [allRiders, currentUser.uid]
  );

  const relations = useMemo(
    () => computeCrewRelations(sharedPool, currentUser.uid, draftSelected),
    [sharedPool, currentUser.uid, draftSelected]
  );

  const riderClassMap = useMemo(() => {
    const profiles = computeRiderClassProfiles(
      sharedPool.length > 0 ? sharedPool : [currentUser],
      undefined,
      seasonYear
    );
    return new Map(profiles.map((p) => [p.rider.uid, p.topClass]));
  }, [sharedPool, currentUser, seasonYear]);

  const allPeersCount = useMemo(
    () => sharedPool.filter((r) => r.uid !== currentUser.uid).length,
    [sharedPool, currentUser.uid]
  );

  const peers = useMemo(() => {
    const others = sharedPool.filter((r) => r.uid !== currentUser.uid);
    const filteredOthers = others.filter((peer) => {
      if (filterMode === 'selected') return selectedSet.has(peer.uid);
      if (filterMode === 'registered_me') return relations.isRegisteredMe(peer.uid);
      return true;
    });
    return filteredOthers
      .map((peer, idx) => {
        const coRides = computeCoRideCount(currentUser, peer);
        const packRides = computePackRideCount(peer);
        const tenureYears = computeTenureYearsValue(peer.stravaFirstRideAt, peer.stravaLastRideAt) ?? -1;
        const parsedJoinMs = peer.createdAt ? Date.parse(peer.createdAt) : Number.NaN;
        const joinTs = Number.isFinite(parsedJoinMs) ? parsedJoinMs : Number.MAX_SAFE_INTEGER;
        const blockedByCoRide = isPeerBlockedByCoRide(currentUser, peer, coRidesSince2025ByUid);
        const relation = relations.getStatus(peer.uid);
        return {
          peer,
          coRides,
          packRides,
          tenureYears,
          joinTs,
          joinFallbackIdx: idx,
          blockedByCoRide,
          relation,
        };
      })
      .sort((a, b) => {
        if (sortBy === 'registeredMe') {
          const aReg = a.relation === 'mutual' || a.relation === 'registered_me' ? 1 : 0;
          const bReg = b.relation === 'mutual' || b.relation === 'registered_me' ? 1 : 0;
          if (bReg !== aReg) return bReg - aReg;
          const aSel = selectedSet.has(a.peer.uid) ? 1 : 0;
          const bSel = selectedSet.has(b.peer.uid) ? 1 : 0;
          if (bSel !== aSel) return bSel - aSel;
          if (b.coRides !== a.coRides) return b.coRides - a.coRides;
          if (a.joinTs !== b.joinTs) return a.joinTs - b.joinTs;
          return a.peer.name.localeCompare(b.peer.name, 'ko');
        }
        if (sortBy === 'selected') {
          const aSel = selectedSet.has(a.peer.uid) ? 1 : 0;
          const bSel = selectedSet.has(b.peer.uid) ? 1 : 0;
          if (bSel !== aSel) return bSel - aSel;
        } else if (sortBy === 'joined') {
          if (a.joinTs !== b.joinTs) return a.joinTs - b.joinTs;
          if (a.joinFallbackIdx !== b.joinFallbackIdx) return a.joinFallbackIdx - b.joinFallbackIdx;
        } else if (sortBy === 'distance') {
          const diff = (b.peer.totals.distanceKm || 0) - (a.peer.totals.distanceKm || 0);
          if (diff !== 0) return diff;
        } else if (sortBy === 'elevation') {
          const diff = (b.peer.totals.elevationM || 0) - (a.peer.totals.elevationM || 0);
          if (diff !== 0) return diff;
        } else if (sortBy === 'tenure') {
          if (b.tenureYears !== a.tenureYears) return b.tenureYears - a.tenureYears;
        } else if (sortBy === 'name') {
          const cmp = a.peer.name.localeCompare(b.peer.name, 'ko');
          if (cmp !== 0) return cmp;
        }
        if (b.coRides !== a.coRides) return b.coRides - a.coRides;
        if (b.packRides !== a.packRides) return b.packRides - a.packRides;
        return (b.peer.totals.distanceKm || 0) - (a.peer.totals.distanceKm || 0);
      });
  }, [coRidesSince2025ByUid, currentUser, filterMode, relations, selectedSet, sharedPool, sortBy]);

  const isDirty = useMemo(() => {
    const aSel = [...draftSelected].sort().join(',');
    const bSel = [...effectiveInitialSelection].sort().join(',');
    return aSel !== bSel || !hasSavedSelection;
  }, [draftSelected, effectiveInitialSelection, hasSavedSelection]);

  const toggleSelect = (peer: RiderProfile, blockedByCoRide: boolean) => {
    const uid = peer.uid;
    if (draftSelected.includes(uid)) {
      setDraftSelected((prev) => prev.filter((id) => id !== uid));
      return;
    }
    if (blockedByCoRide) {
      if (!peer.stravaConnected) {
        showToast('Strava 미연동 크루원은 크루 ON 할 수 없습니다.', 3200);
      } else if (!currentUser.stravaConnected) {
        showToast('Strava 연동 및 동기화 후 함께 라이딩한 크루원을 선택할 수 있습니다.', 3200);
      } else {
        showToast('2025년 이후 나와 함께 라이딩한 기록이 없어 내 크루로 선택할 수 없습니다.', 3200);
      }
      return;
    }
    if (draftSelected.length >= MAX_CREW_SELECTION) {
      showToast(`본인 포함 최대 ${MAX_CREW_SELECTION + 1}명(크루원 ${MAX_CREW_SELECTION}명)까지만 선택할 수 있습니다.`);
      return;
    }
    setDraftSelected((prev) => (prev.includes(uid) ? prev : [...prev, uid]));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveCrewSelection(draftSelected);
      showToast(`내 크루(나 포함 ${draftSelected.length + 1}명)가 저장되었습니다.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5 pb-4">
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 px-4 py-3 text-xs font-bold shadow-xl text-center"
        >
          {notice}
        </div>
      )}

      {/* Sticky Top Save Bar (unified across Easy & Detailed modes) */}
      <div
        data-sticky-crew-save-bar
        className="sticky top-[calc(3.5rem+env(safe-area-inset-top)+0.35rem)] z-30 rounded-2xl border border-[#FC4C02]/35 bg-[var(--bg-card)]/95 backdrop-blur-md shadow-md px-3.5 py-2.5 flex items-center justify-between gap-2.5"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] shrink-0">
            <Users className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                내 크루
              </span>
              <span className="num whitespace-nowrap text-[11px] sm:text-xs font-extrabold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
                나 포함 {draftSelected.length + 1} / {MAX_CREW_SELECTION + 1}명
              </span>
              {isDirty && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold whitespace-nowrap">
                  변경됨
                </span>
              )}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">
              {isDirty ? '선택을 마친 뒤 저장 버튼을 눌러주세요' : '현재 선택이 대시보드에 반영 중입니다'}
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            isDirty
              ? 'bg-[#FC4C02] hover:bg-[#e54400] text-white shadow-sm shadow-[#FC4C02]/30'
              : 'bg-[var(--text-primary)] text-[var(--bg-card)] hover:opacity-90'
          } disabled:opacity-50`}
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? '저장 중...' : '내 크루 저장'}</span>
        </button>
      </div>

      {/* Header Info, Filter Chips & Sort Controls */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          여기서 선택한 <strong className="text-[var(--text-primary)]">본인 포함 최대 10명(다른 크루원 최대 9명)</strong>이 오버뷰 · 비교·리듬 · 엔진 메뉴에 표시됩니다. (2025년 이후 함께 라이딩한 크루원 및 Strava 미연동 크루원 선택 가능)
        </p>

        {/* Auto-selection rationale banner */}
        {!hasSavedSelection && allPeersCount > 0 && (
          <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-3.5 py-2.5 flex items-start gap-2 text-xs text-sky-800 dark:text-sky-200">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-500" />
            <p className="leading-relaxed">{defaultTop5.reasonText}</p>
          </div>
        )}

        {/* Filter Chips */}
        <div
          role="tablist"
          aria-label="크루원 관계 필터"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2 border-t border-[var(--border-color)]/70 pb-0.5"
        >
          {(
            [
              { id: 'all', label: `전체 (${allPeersCount})` },
              { id: 'selected', label: `내 선택 (${draftSelected.length}/${MAX_CREW_SELECTION})` },
              {
                id: 'registered_me',
                label: `나를 등록한 크루 (${relations.registeredMeCount})`,
                highlight: relations.registeredMeCount > 0,
              },
            ] as const
          ).map((f) => {
            const active = filterMode === f.id;
            const highlight = 'highlight' in f && f.highlight && !active;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterMode(f.id)}
                className={`num px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--text-primary)] text-[var(--bg-card)] border-transparent shadow-xs'
                    : highlight
                      ? 'bg-[var(--brand-soft)] text-[var(--brand)] border-[#FC4C02]/35 hover:border-[#FC4C02]'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[var(--brand)]/50'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)]/60">
          <div className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
            맞크루 <strong className="num text-emerald-600 dark:text-emerald-400">{relations.mutualCount}명</strong> · 전체 RCL 크루원 <strong className="num text-[var(--text-secondary)]">{allPeersCount}명</strong>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'selected', label: '선택됨 우선' },
                { id: 'registeredMe', label: '나를 등록한 순' },
                { id: 'coRide', label: '함께 탄 순' },
                { id: 'joined', label: '가입 순' },
                { id: 'distance', label: '누적 거리 순' },
                { id: 'elevation', label: '획득고도 순' },
                { id: 'tenure', label: '구력 순' },
                { id: 'name', label: '이름 순' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  sortBy === opt.id
                    ? 'bg-[var(--brand)] text-white border-transparent'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[var(--brand)]/50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Crew List (Self first as fixed default + selectable peers) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* 0. My Card (Always included by default, non-interactive indicator) */}
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)]/45 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-[var(--text-primary)] text-[var(--bg-card)] whitespace-nowrap">
              <MeBadge />
              <span>본인</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border-color)] whitespace-nowrap select-none">
              <Check className="w-3 h-3 text-[var(--text-muted)]" />
              <span>기본 포함</span>
            </span>
          </div>

          <div className="flex items-start gap-3">
            {currentUser.stravaAvatarUrl ? (
              <img
                src={currentUser.stravaAvatarUrl}
                alt={currentUser.name}
                className="w-12 h-12 rounded-full object-cover border-2 shrink-0"
                style={{ borderColor: currentUser.color }}
              />
            ) : (
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center text-white font-extrabold text-sm shrink-0 shadow-xs"
                style={{ backgroundColor: currentUser.color }}
              >
                {currentUser.initials}
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                  {currentUser.name}
                </span>
                {currentUser.stravaConnected && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    Strava
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <Bike className="w-3.5 h-3.5 text-[#FC4C02] shrink-0" />
                <span className="truncate">{currentUser.stravaBike || '자전거 미등록'}</span>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{currentUser.stravaLocation || '지역 정보 없음'}</span>
              </div>

              <div
                className="flex items-center gap-1 text-xs text-[var(--text-secondary)]"
                title={
                  currentUser.stravaFirstRideAt
                    ? `연속 라이딩 기준 시작일: ${currentUser.stravaFirstRideAt}${currentUser.stravaTenureRestarted ? ' (1년 이상 공백 후 재시작 반영)' : ''}`
                    : undefined
                }
              >
                <Calendar className="w-3.5 h-3.5 text-[#FC4C02] shrink-0" />
                <span className="num truncate font-semibold">{formatCareerLine(currentUser)}</span>
                {currentUser.stravaTenureRestarted && (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0 whitespace-nowrap">
                    재시작
                  </span>
                )}
                {onSelectMetricInfo && (
                  <MetricInfoButton metricId="cyclingTenure" onSelect={onSelectMetricInfo} />
                )}
              </div>

              <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="num truncate">{formatAllTimeRecordLine(currentUser)}</span>
              </div>

              {(() => {
                const topClass = riderClassMap.get(currentUser.uid);
                const timeStyle = computeRidingTimeStyleLabel(currentUser);
                if (!topClass && !timeStyle) return null;
                return (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {topClass && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--brand-soft)] text-[var(--brand)] border border-[#FC4C02]/25 whitespace-nowrap">
                        <span>{topClass.emoji}</span>
                        <span>
                          {topClass.name} · {topClass.key}
                        </span>
                      </span>
                    )}
                    {timeStyle && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-color)] whitespace-nowrap">
                        <Clock className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                        <span>{timeStyle}</span>
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-color)] text-center">
            <div className="rounded-lg bg-[var(--bg-card)]/80 px-2 py-1.5">
              <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 누적 거리</div>
              <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                {Math.round(currentUser.totals.distanceKm).toLocaleString()} km
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-card)]/80 px-2 py-1.5">
              <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 획득고도</div>
              <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                ↑{Math.round(currentUser.totals.elevationM).toLocaleString()} m
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-card)]/80 px-2 py-1.5">
              <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 총 라이딩</div>
              <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                {currentUser.totals.rides.toLocaleString()}회
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-card)]/80 px-2 py-1.5">
              <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 안장시간</div>
              <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                {Math.round(currentUser.totals.movingTimeH).toLocaleString()}시간
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-card)]/80 px-2 py-1.5">
              <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 평균 평속</div>
              <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                {currentUser.totals.avgSpeedKmh > 0 ? `${currentUser.totals.avgSpeedKmh.toFixed(1)} km/h` : '—'}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-card)]/80 px-2 py-1.5">
              <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 1회 평균 거리</div>
              <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                {currentUser.totals.avgDistancePerRideKm > 0
                  ? `${currentUser.totals.avgDistancePerRideKm.toFixed(1)} km`
                  : '—'}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-card)]/80 px-2 py-1.5">
              <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 업힐 밀도</div>
              <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                {currentUser.totals.climbingIndexMPerKm > 0
                  ? `${currentUser.totals.climbingIndexMPerKm.toFixed(1)} m/km`
                  : '—'}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-card)]/80 px-2 py-1.5">
              <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 최장 라이딩</div>
              <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                {currentUser.totals.longestRideKm > 0
                  ? `${Math.round(currentUser.totals.longestRideKm).toLocaleString()} km`
                  : '—'}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-card)]/80 px-2 py-1.5">
              <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 출석일수</div>
              <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                {currentUser.rhythm.activeDays.toLocaleString()}일
              </div>
            </div>
          </div>

          {selfNeedsSync && (
            <div className="rounded-xl border border-[#FC4C02]/35 bg-[#FC4C02]/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-primary)] font-medium leading-snug">
                {currentUser.stravaConnected
                  ? `${seasonYear}년 기록을 동기화하면 함께 탄 횟수를 확인할 수 있어요.`
                  : 'Strava를 연동·동기화하면 함께 탄 횟수를 확인할 수 있어요.'}
              </span>
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncClick}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FC4C02] hover:bg-[#e54400] text-white font-bold text-[11px] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                <span>
                  {!currentUser.stravaConnected
                    ? '연동하기'
                    : syncing
                      ? '동기화 중...'
                      : '동기화'}
                </span>
              </button>
            </div>
          )}
        </div>

        {peers.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center flex flex-col items-center justify-center space-y-2">
            <Users className="w-7 h-7 text-[var(--text-muted)] opacity-60" />
            {filterMode === 'registered_me' ? (
              <>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  아직 나를 '내 크루'로 등록한 크루원이 없어요.
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  함께 라이딩하고 서로 크루를 등록해 보세요!
                </p>
              </>
            ) : filterMode === 'selected' ? (
              <>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  선택된 크루원이 없습니다
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  '전체' 필터에서 함께 라이딩한 크루원을 선택해 보세요.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-[var(--text-primary)]">아직 다른 크루원이 없습니다</p>
                <p className="text-xs text-[var(--text-muted)]">
                  크루원이 RCL에 가입하고 승인되면 이곳에서 비교할 크루원(본인 포함 최대 10명)을 선택할 수 있습니다.
                </p>
              </>
            )}
          </section>
        ) : (
          peers.map(({ peer, coRides, blockedByCoRide, relation }) => {
            const isSelected = selectedSet.has(peer.uid);
            return (
              <div
                key={peer.uid}
                className={`rounded-2xl border p-4 transition-all space-y-3 ${
                  isSelected
                    ? 'border-[#FC4C02]/70 bg-[var(--brand-soft)]/20 shadow-xs'
                    : 'border-[var(--border-color)] bg-[var(--bg-card)]'
                }`}
              >
                {/* Top Row: Real Co-ride Badge / Unconnected Status + Relation Badge + Select Button */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {!peer.stravaConnected ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold border whitespace-nowrap rounded-lg bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-color)]">
                        Strava 미연동
                      </span>
                    ) : !selfNeedsSync && (coRides > 0 || Array.isArray(currentUser.rideSessions)) ? (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold border whitespace-nowrap ${
                          coRides > 0
                            ? 'rounded-full bg-[#FC4C02]/15 text-[#FC4C02] border-[#FC4C02]/35'
                            : 'rounded-lg bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-color)]'
                        }`}
                      >
                        {coRides > 0
                          ? `나와 ${seasonYear}년에 함께 탄 횟수 : ${coRides}회`
                          : `나와 ${seasonYear}년에 라이딩 한 적 없음`}
                      </span>
                    ) : null}

                    {relation === 'mutual' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                        <Handshake className="w-3 h-3 shrink-0" />
                        <span>맞크루</span>
                      </span>
                    )}
                    {relation === 'registered_me' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap bg-[var(--brand-soft)]/60 text-[var(--brand)] border-[#FC4C02]/35">
                        <UserPlus className="w-3 h-3 shrink-0" />
                        <span>나를 등록함</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-disabled={!isSelected && blockedByCoRide ? true : undefined}
                    onClick={() => toggleSelect(peer, blockedByCoRide)}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#FC4C02] text-white border-transparent'
                        : blockedByCoRide
                          ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-color)] opacity-65'
                          : 'bg-[var(--bg-page)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[#FC4C02]/50'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                    <span>{isSelected ? '선택된 내 크루' : '크루 선택하기'}</span>
                  </button>
                </div>

                {/* Profile Row: 1. 프로필사진 -> 2. 프로필명(이름) -> 3. 자전거 -> 4. 지역 */}
                <div className="flex items-start gap-3">
                  {peer.stravaAvatarUrl ? (
                    <img
                      src={peer.stravaAvatarUrl}
                      alt={peer.name}
                      className="w-12 h-12 rounded-full object-cover border-2 shrink-0"
                      style={{ borderColor: peer.color }}
                    />
                  ) : (
                    <div
                      className="w-12 h-12 rounded-full flex items-center justify-center text-white font-extrabold text-sm shrink-0 shadow-xs"
                      style={{ backgroundColor: peer.color }}
                    >
                      {peer.initials}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                        {peer.name}
                      </span>
                      {peer.stravaConnected && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          Strava
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                      <Bike className="w-3.5 h-3.5 text-[#FC4C02] shrink-0" />
                      <span className="truncate">{peer.stravaBike || '자전거 미등록'}</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{peer.stravaLocation || '지역 정보 없음'}</span>
                    </div>

                    <div
                      className="flex items-center gap-1 text-xs text-[var(--text-secondary)]"
                      title={
                        peer.stravaFirstRideAt
                          ? `연속 라이딩 기준 시작일: ${peer.stravaFirstRideAt}${peer.stravaTenureRestarted ? ' (1년 이상 공백 후 재시작 반영)' : ''}`
                          : undefined
                      }
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#FC4C02] shrink-0" />
                      <span className="num truncate font-semibold">{formatCareerLine(peer)}</span>
                      {peer.stravaTenureRestarted && (
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0 whitespace-nowrap">
                          재시작
                        </span>
                      )}
                      {onSelectMetricInfo && (
                        <MetricInfoButton metricId="cyclingTenure" onSelect={onSelectMetricInfo} />
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                      <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span className="num truncate">{formatAllTimeRecordLine(peer)}</span>
                    </div>

                    {(() => {
                      const topClass = riderClassMap.get(peer.uid);
                      const timeStyle = computeRidingTimeStyleLabel(peer);
                      if (!topClass && !timeStyle) return null;
                      return (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {topClass && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--brand-soft)] text-[var(--brand)] border border-[#FC4C02]/25 whitespace-nowrap">
                              <span>{topClass.emoji}</span>
                              <span>
                                {topClass.name} · {topClass.key}
                              </span>
                            </span>
                          )}
                          {timeStyle && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-color)] whitespace-nowrap">
                              <Clock className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                              <span>{timeStyle}</span>
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Season Stats Row: 시즌 9종 지표 */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-color)] text-center">
                  <div className="rounded-lg bg-[var(--bg-page)]/70 px-2 py-1.5">
                    <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 누적 거리</div>
                    <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                      {Math.round(peer.totals.distanceKm).toLocaleString()} km
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-page)]/70 px-2 py-1.5">
                    <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 획득고도</div>
                    <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                      ↑{Math.round(peer.totals.elevationM).toLocaleString()} m
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-page)]/70 px-2 py-1.5">
                    <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 총 라이딩</div>
                    <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                      {peer.totals.rides.toLocaleString()}회
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-page)]/70 px-2 py-1.5">
                    <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 안장시간</div>
                    <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                      {Math.round(peer.totals.movingTimeH).toLocaleString()}시간
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-page)]/70 px-2 py-1.5">
                    <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 평균 평속</div>
                    <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                      {peer.totals.avgSpeedKmh > 0 ? `${peer.totals.avgSpeedKmh.toFixed(1)} km/h` : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-page)]/70 px-2 py-1.5">
                    <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 1회 평균 거리</div>
                    <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                      {peer.totals.avgDistancePerRideKm > 0
                        ? `${peer.totals.avgDistancePerRideKm.toFixed(1)} km`
                        : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-page)]/70 px-2 py-1.5">
                    <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 업힐 밀도</div>
                    <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                      {peer.totals.climbingIndexMPerKm > 0
                        ? `${peer.totals.climbingIndexMPerKm.toFixed(1)} m/km`
                        : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-page)]/70 px-2 py-1.5">
                    <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 최장 라이딩</div>
                    <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                      {peer.totals.longestRideKm > 0
                        ? `${Math.round(peer.totals.longestRideKm).toLocaleString()} km`
                        : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-page)]/70 px-2 py-1.5">
                    <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 출석일수</div>
                    <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                      {peer.rhythm.activeDays.toLocaleString()}일
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
