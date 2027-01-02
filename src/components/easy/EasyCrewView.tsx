import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, RefreshCw, Save, Users } from 'lucide-react';
import {
  computeCoRideCount,
  isPeerBlockedByCoRide,
  MAX_CREW_SELECTION,
} from '../../views/MyCrewTab';
import { getRiderPersona } from '../../utils/humanInsight';
import { MeBadge } from '../MeBadge';
import type { RiderProfile, SeasonYear } from '../../types';

interface EasyCrewViewProps {
  allRiders: RiderProfile[];
  currentUser: RiderProfile;
  seasonYear: SeasonYear;
  coRidesSince2025ByUid: Record<string, number>;
  savedSelectedUids: string[];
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
  onSaveCrewSelection,
  onSyncStrava,
  onOpenSettings,
  onSwitchToDetailed,
}: EasyCrewViewProps) {
  const [draftUids, setDraftUids] = useState<string[]>(savedSelectedUids);
  const [saving, setSaving] = useState(false);
  const [syncingSelf, setSyncingSelf] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    setDraftUids(savedSelectedUids);
  }, [savedSelectedUids]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 2800);
  };

  const selfRider = useMemo(
    () => allRiders.find((r) => r.uid === currentUser.uid) ?? currentUser,
    [allRiders, currentUser]
  );

  const visibleRiders = useMemo(() => {
    const pool = allRiders.filter((r) => r.uid === currentUser.uid || r.shareInCrew);
    const savedSet = new Set(savedSelectedUids);
    return [...pool].sort((a, b) => {
      if (a.uid === currentUser.uid) return -1;
      if (b.uid === currentUser.uid) return 1;
      const aSel = savedSet.has(a.uid) ? 1 : 0;
      const bSel = savedSet.has(b.uid) ? 1 : 0;
      if (bSel !== aSel) return bSel - aSel;
      const aCo = computeCoRideCount(selfRider, a);
      const bCo = computeCoRideCount(selfRider, b);
      if (bCo !== aCo) return bCo - aCo;
      return (b.totals.distanceKm || 0) - (a.totals.distanceKm || 0);
    });
  }, [allRiders, currentUser.uid, savedSelectedUids, selfRider]);

  const isDirty = useMemo(() => {
    if (draftUids.length !== savedSelectedUids.length) return true;
    const set = new Set(savedSelectedUids);
    return draftUids.some((id) => !set.has(id));
  }, [draftUids, savedSelectedUids]);

  const handleTogglePeer = (peer: RiderProfile) => {
    if (peer.uid === currentUser.uid) return;
    const already = draftUids.includes(peer.uid);
    if (already) {
      setDraftUids((prev) => prev.filter((id) => id !== peer.uid));
      return;
    }
    if (isPeerBlockedByCoRide(selfRider, peer, coRidesSince2025ByUid)) {
      showToast('2025년 이후 나와 함께 라이딩한 기록이 없는 크루원은 내 크루로 선택할 수 없습니다.');
      return;
    }
    if (draftUids.length >= MAX_CREW_SELECTION) {
      showToast(`본인을 제외하고 최대 ${MAX_CREW_SELECTION}명까지만 선택할 수 있습니다.`);
    }
    if (draftUids.length >= MAX_CREW_SELECTION) return;
    setDraftUids((prev) => [...prev, peer.uid]);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveCrewSelection(draftUids);
      showToast('선택된 내 크루 목록이 저장되었습니다!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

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

      {/* Top Selection Summary & Save Bar */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] shrink-0">
            <Users className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                내 크루 선택
              </h2>
              <span className="num px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-xs font-extrabold text-[var(--brand)]">
                {draftUids.length} / {MAX_CREW_SELECTION}명
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              순위·기록을 함께 볼 크루원을 크루 ON으로 켜고 저장하세요
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={onSwitchToDetailed}
            className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--brand)] whitespace-nowrap cursor-pointer"
          >
            <span>상세 프로필 보기</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
              isDirty
                ? 'bg-[#FC4C02] hover:bg-[#e54400] text-white shadow-sm'
                : 'bg-[var(--text-primary)] text-[var(--bg-card)] hover:opacity-90'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? '저장 중...' : '내 크루 저장'}</span>
          </button>
        </div>
      </section>

      {/* Slim Rider Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {visibleRiders.map((rider) => {
          const isMe = rider.uid === currentUser.uid;
          const persona = getRiderPersona(rider, seasonYear);
          const isSelected = isMe || draftUids.includes(rider.uid);
          const blocked = !isMe && isPeerBlockedByCoRide(selfRider, rider, coRidesSince2025ByUid);
          const yearCoRides = !isMe ? computeCoRideCount(selfRider, rider) : 0;
          const selfUnsynced =
            !selfRider.stravaConnected || selfRider.lastSyncedAt === '미연동';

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
                        나와 {seasonYear}년에 함께탄 횟수 : {yearCoRides}회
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
    </div>
  );
}
