import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, Handshake, Info, RefreshCw, Save, UserPlus, Users } from 'lucide-react';
import {
  computeCoRideCount,
  computeDefaultTop5Crew,
  doesSelfNeedSync,
  isPeerBlockedByCoRide,
  MAX_CREW_SELECTION,
} from '../../views/MyCrewTab';
import { computeCrewRelations, type CrewFilterMode } from '../../utils/crewRelation';
import { getRiderPersona } from '../../utils/humanInsight';
import { MeBadge } from '../MeBadge';
import type { RiderProfile, SeasonYear } from '../../types';

interface EasyCrewViewProps {
  allRiders: RiderProfile[];
  currentUser: RiderProfile;
  seasonYear: SeasonYear;
  coRidesSince2025ByUid: Record<string, number>;
  savedSelectedUids: string[];
  hasSavedSelection?: boolean;
  initialFilter?: CrewFilterMode;
  onConsumeInitialFilter?: () => void;
  onSaveCrewSelection: (selectedUids: string[]) => Promise<void> | void;
  onSyncStrava?: () => Promise<void> | void;
  onOpenSettings?: () => void;
  onSwitchToDetailed: () => void;
}

export function EasyCrewView({
  allRiders,
  currentUser,
  seasonYear,
  coRidesSince2025ByUid,
  savedSelectedUids,
  hasSavedSelection = true,
  initialFilter = 'all',
  onConsumeInitialFilter,
  onSaveCrewSelection,
  onSyncStrava,
  onOpenSettings,
  onSwitchToDetailed,
}: EasyCrewViewProps) {
  const defaultTop5 = useMemo(
    () => computeDefaultTop5Crew(allRiders, currentUser.uid, coRidesSince2025ByUid),
    [allRiders, currentUser.uid, coRidesSince2025ByUid]
  );

  const effectiveInitialSelection = useMemo(
    () => (hasSavedSelection ? savedSelectedUids : defaultTop5.selectedUids),
    [hasSavedSelection, savedSelectedUids, defaultTop5.selectedUids]
  );

  const [draftUids, setDraftUids] = useState<string[]>(effectiveInitialSelection);
  const [filterMode, setFilterMode] = useState<CrewFilterMode>(initialFilter);
  const [sortBy, setSortBy] = useState<'selected' | 'registeredMe' | 'coRide' | 'joined' | 'distance'>('selected');
  const [saving, setSaving] = useState(false);
  const [syncingSelf, setSyncingSelf] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDraftUids(effectiveInitialSelection);
  }, [effectiveInitialSelection]);

  useEffect(() => {
    if (initialFilter && initialFilter !== 'all') {
      setFilterMode(initialFilter);
      onConsumeInitialFilter?.();
    }
  }, [initialFilter, onConsumeInitialFilter]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg('');
      toastTimerRef.current = null;
    }, 2800);
  };

  const selfRider = useMemo(
    () => allRiders.find((r) => r.uid === currentUser.uid) ?? currentUser,
    [allRiders, currentUser]
  );
  const selfUnsynced = doesSelfNeedSync(selfRider);

  const sharedPool = useMemo(
    () => allRiders.filter((r) => r.uid === currentUser.uid || r.shareInCrew),
    [allRiders, currentUser.uid]
  );
  const relations = useMemo(
    () => computeCrewRelations(sharedPool, currentUser.uid, draftUids),
    [sharedPool, currentUser.uid, draftUids]
  );

  const visibleRiders = useMemo(() => {
    const selectedSet = new Set(draftUids);
    const filteredPool = sharedPool.filter((rider) => {
      if (rider.uid === currentUser.uid) return filterMode !== 'registered_me';
      if (filterMode === 'selected') return selectedSet.has(rider.uid);
      if (filterMode === 'registered_me') return relations.isRegisteredMe(rider.uid);
      return true;
    });

    const indexed = filteredPool.map((rider, idx) => {
      const parsedJoinMs = rider.createdAt ? Date.parse(rider.createdAt) : Number.NaN;
      return {
        rider,
        idx,
        joinTs: Number.isFinite(parsedJoinMs) ? parsedJoinMs : Number.MAX_SAFE_INTEGER,
        coRides: rider.uid === currentUser.uid ? Number.MAX_SAFE_INTEGER : computeCoRideCount(selfRider, rider),
      };
    });

    return indexed
      .sort((a, b) => {
        if (a.rider.uid === currentUser.uid) return -1;
        if (b.rider.uid === currentUser.uid) return 1;
        if (sortBy === 'registeredMe') {
          const aReg = relations.isRegisteredMe(a.rider.uid) ? 1 : 0;
          const bReg = relations.isRegisteredMe(b.rider.uid) ? 1 : 0;
          if (bReg !== aReg) return bReg - aReg;
          const aSel = selectedSet.has(a.rider.uid) ? 1 : 0;
          const bSel = selectedSet.has(b.rider.uid) ? 1 : 0;
          if (bSel !== aSel) return bSel - aSel;
        } else if (sortBy === 'selected') {
          const aSel = selectedSet.has(a.rider.uid) ? 1 : 0;
          const bSel = selectedSet.has(b.rider.uid) ? 1 : 0;
          if (bSel !== aSel) return bSel - aSel;
        } else if (sortBy === 'joined') {
          if (a.joinTs !== b.joinTs) return a.joinTs - b.joinTs;
          if (a.idx !== b.idx) return a.idx - b.idx;
        } else if (sortBy === 'distance') {
          const diff = (b.rider.totals.distanceKm || 0) - (a.rider.totals.distanceKm || 0);
          if (diff !== 0) return diff;
        }
        if (b.coRides !== a.coRides) return b.coRides - a.coRides;
        if (a.joinTs !== b.joinTs) return a.joinTs - b.joinTs;
        return a.rider.name.localeCompare(b.rider.name, 'ko');
      })
      .map((x) => x.rider);
  }, [currentUser.uid, draftUids, filterMode, relations, selfRider, sharedPool, sortBy]);

  const isDirty = useMemo(() => {
    const aSel = [...draftUids].sort().join(',');
    const bSel = [...effectiveInitialSelection].sort().join(',');
    return aSel !== bSel || !hasSavedSelection;
  }, [draftUids, effectiveInitialSelection, hasSavedSelection]);

  const handleTogglePeer = (peer: RiderProfile) => {
    if (peer.uid === currentUser.uid) return;
    const already = draftUids.includes(peer.uid);
    if (already) {
      setDraftUids((prev) => prev.filter((id) => id !== peer.uid));
      return;
    }
    if (isPeerBlockedByCoRide(selfRider, peer, coRidesSince2025ByUid)) {
      if (!peer.stravaConnected) {
        showToast('Strava 미연동 크루원은 크루 ON 할 수 없습니다.');
      } else if (!selfRider.stravaConnected) {
        showToast('Strava 연동 및 동기화 후 함께 라이딩한 크루원을 선택할 수 있습니다.');
      } else {
        showToast('2025년 이후 나와 함께 라이딩한 기록이 없는 크루원은 내 크루로 선택할 수 없습니다.');
      }
      return;
    }
    if (draftUids.length >= MAX_CREW_SELECTION) {
      showToast(`본인 포함 최대 ${MAX_CREW_SELECTION + 1}명(크루원 ${MAX_CREW_SELECTION}명)까지만 선택할 수 있습니다.`);
      return;
    }
    setDraftUids((prev) => [...prev, peer.uid]);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveCrewSelection(draftUids);
      showToast(`내 크루(나 포함 ${draftUids.length + 1}명)가 저장되었습니다!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const peerCount = Math.max(0, sharedPool.length - 1);

  return (
    <div className="space-y-4 pb-6">
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md rounded-xl bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 text-xs font-bold shadow-xl text-center"
        >
          {toastMsg}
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
                나 포함 {draftUids.length + 1} / {MAX_CREW_SELECTION + 1}명
              </span>
              {isDirty && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold whitespace-nowrap">
                  변경됨
                </span>
              )}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">
              {isDirty
                ? '크루 ON/OFF 선택 후 저장 버튼을 눌러주세요'
                : '현재 선택이 순위·기록에 반영 중입니다'}
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer transition-all shrink-0 ${
            isDirty
              ? 'bg-[#FC4C02] hover:bg-[#e54400] text-white shadow-sm shadow-[#FC4C02]/30'
              : 'bg-[var(--text-primary)] text-[var(--bg-card)] hover:opacity-90'
          } disabled:opacity-50`}
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? '저장 중...' : '내 크루 저장'}</span>
        </button>
      </div>

      {/* Sub-header: Filter Chips, Sort Chips, Auto-selection Rationale & Detailed Bridge */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3.5 sm:p-4 shadow-xs space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            순위·기록을 함께 볼 크루원을 <strong className="text-[var(--text-primary)]">크루 ON</strong>으로 켜고 상단에서 저장하세요
          </p>
          <button
            type="button"
            onClick={onSwitchToDetailed}
            className="self-start inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 hover:bg-[var(--brand-soft)]/70 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--brand)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <span>상세 프로필 보기</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {!hasSavedSelection && peerCount > 0 && (
          <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-2 flex items-start gap-2 text-xs text-sky-800 dark:text-sky-200">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-500" />
            <p className="leading-relaxed">{defaultTop5.reasonText}</p>
          </div>
        )}

        {/* Filter Chips */}
        <div
          role="tablist"
          aria-label="크루원 관계 필터"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-[var(--border-color)]/70 pb-0.5"
        >
          {(
            [
              { id: 'all', label: `전체 (${peerCount})` },
              { id: 'selected', label: `내 선택 (${draftUids.length}/${MAX_CREW_SELECTION})` },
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
                className={`num px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                  active
                    ? 'bg-[var(--text-primary)] text-[var(--bg-card)] border-transparent shadow-xs'
                    : highlight
                      ? 'bg-[var(--brand-soft)] text-[var(--brand)] border-[#FC4C02]/35 hover:border-[#FC4C02]'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[var(--brand)]/50'
                }`}
              >
                <span>{f.label}</span>
              </button>
            );
          })}
        </div>

        {/* Sort Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-color)]/60">
          <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
            맞크루 <strong className="num text-emerald-600 dark:text-emerald-400">{relations.mutualCount}명</strong>
          </span>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'selected', label: '선택됨 우선' },
                { id: 'registeredMe', label: '나를 등록한 순' },
                { id: 'coRide', label: '함께 탄 순' },
                { id: 'joined', label: '가입 순' },
                { id: 'distance', label: '누적 거리 순' },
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

      {/* Slim Rider Cards or Empty State */}
      {filterMode === 'registered_me' && visibleRiders.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center flex flex-col items-center justify-center space-y-2">
          <UserPlus className="w-7 h-7 text-[var(--text-muted)] opacity-60" />
          <p className="text-sm font-bold text-[var(--text-primary)] leading-relaxed">
            아직 나를 &apos;내 크루&apos;로 등록한 크루원이 없어요.
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            함께 라이딩하고 서로 크루를 등록해 보세요!
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {visibleRiders.map((rider) => {
            const isMe = rider.uid === currentUser.uid;
            const persona = getRiderPersona(rider, seasonYear);
            const isSelected = isMe || draftUids.includes(rider.uid);
            const relation = !isMe ? relations.getStatus(rider.uid) : 'none';
            const blocked = !isMe && isPeerBlockedByCoRide(selfRider, rider, coRidesSince2025ByUid);
            const yearCoRides = !isMe ? computeCoRideCount(selfRider, rider) : 0;

            return (
              <div
                key={rider.uid}
                className={`rounded-2xl border p-3.5 transition-colors flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'border-[#FC4C02]/45 bg-[var(--bg-card)] shadow-xs'
                    : 'border-[var(--border-color)] bg-[var(--bg-card)]/75'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {rider.stravaAvatarUrl ? (
                    <img
                      src={rider.stravaAvatarUrl}
                      alt={rider.name}
                      className="w-11 h-11 rounded-full object-cover border-2 shrink-0"
                      style={{ borderColor: rider.color }}
                    />
                  ) : (
                    <span
                      className="w-11 h-11 rounded-full inline-flex items-center justify-center text-sm font-extrabold text-white shrink-0"
                      style={{ backgroundColor: rider.color }}
                    >
                      {rider.initials}
                    </span>
                  )}

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                        {rider.name}
                      </span>
                      {isMe && <MeBadge />}
                      {relation === 'mutual' && (
                        <span
                          data-relation-badge="mutual"
                          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-extrabold whitespace-nowrap"
                        >
                          <Handshake className="w-3 h-3" />
                          <span>맞크루</span>
                        </span>
                      )}
                      {relation === 'registered_me' && (
                        <span
                          data-relation-badge="registered_me"
                          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[var(--brand-soft)]/70 text-[var(--brand)] border border-[#FC4C02]/35 text-[10px] font-extrabold whitespace-nowrap"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>나를 등록함</span>
                        </span>
                      )}
                      {rider.stravaConnected && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[10px] font-bold text-[var(--text-secondary)] whitespace-nowrap">
                          {persona.emoji} {persona.shortName}
                        </span>
                      )}
                    </div>

                    <div className="num text-xs font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                      {rider.stravaConnected
                        ? `${seasonYear} 누적 ${Math.round(rider.totals.distanceKm).toLocaleString()} km · ${rider.totals.rides}회`
                        : 'Strava 미연동'}
                    </div>

                    {/* Co-ride / Sync status line */}
                    {isMe ? (
                      selfUnsynced && (
                        <button
                          type="button"
                          disabled={syncingSelf}
                          onClick={async () => {
                            if (!selfRider.stravaConnected && onOpenSettings) {
                              onOpenSettings();
                              return;
                            }
                            if (onSyncStrava) {
                              setSyncingSelf(true);
                              try {
                                await onSyncStrava();
                              } finally {
                                setSyncingSelf(false);
                              }
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FC4C02] text-white text-[11px] font-bold cursor-pointer"
                        >
                          <RefreshCw className={`w-3 h-3 ${syncingSelf ? 'animate-spin' : ''}`} />
                          <span>{selfRider.stravaConnected ? '지금 동기화' : 'Strava 연동하기'}</span>
                        </button>
                      )
                    ) : !rider.stravaConnected ? (
                      <span className="inline-block px-2 py-0.5 rounded-md bg-slate-500/15 text-[11px] font-semibold text-[var(--text-muted)]">
                        Strava 미연동
                      </span>
                    ) : !selfUnsynced ? (
                      yearCoRides > 0 ? (
                        <span className="inline-block num text-[11px] font-bold text-[var(--brand)]">
                          나와 {seasonYear}년에 함께 탄 횟수 : {yearCoRides}회
                        </span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                          나와 {seasonYear}년에 라이딩 한 적 없음
                        </span>
                      )
                    ) : null}
                  </div>
                </div>

                {/* Right Crew ON/OFF Control */}
                <div className="shrink-0">
                  {isMe ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-extrabold whitespace-nowrap">
                      <Check className="w-3.5 h-3.5" />
                      <span>나 (항상 포함)</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isSelected}
                      aria-disabled={!isSelected && blocked ? true : undefined}
                      onClick={() => handleTogglePeer(rider)}
                      className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap border ${
                        isSelected
                          ? 'bg-[#FC4C02] text-white border-[#FC4C02] shadow-xs'
                          : blocked
                            ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-color)] opacity-60'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[var(--brand)]'
                      }`}
                    >
                      {isSelected ? '크루 ON' : '크루 OFF'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
