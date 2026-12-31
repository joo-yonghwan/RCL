import { useEffect, useMemo, useState } from 'react';
import {
  Bike,
  Check,
  Info,
  MapPin,
  Save,
  Users,
} from 'lucide-react';
import type { RiderProfile, SeasonYear } from '../types';

export const MAX_CREW_SELECTION = 5;

/**
 * Computes how many days `selfRider` and `peer` rode on the same date.
 */
export function computeCoRideCount(selfRider: RiderProfile | undefined, peer: RiderProfile): number {
  if (!selfRider) return 0;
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
  return count;
}

export function computePackRideCount(rider: RiderProfile): number {
  const rides = rider.totals.rides || 0;
  const pct = rider.totals.packRideRatioPct || 0;
  return Math.round((rides * pct) / 100);
}

/**
 * Computes the default Top 5 crew selection when the user has not saved a custom selection yet:
 * Sorted by same-day co-riding count with me, then pack ride count, then season distance.
 */
export function computeDefaultTop5Crew(
  allRiders: RiderProfile[],
  currentUserUid: string
): { selectedUids: string[]; reasonText: string } {
  const selfRider = allRiders.find((r) => r.uid === currentUserUid);
  const peers = allRiders.filter((r) => r.shareInCrew && r.uid !== currentUserUid);

  const scored = peers.map((peer) => {
    const coRides = computeCoRideCount(selfRider, peer);
    const packRides = computePackRideCount(peer);
    return { peer, coRides, packRides };
  });

  scored.sort((a, b) => {
    if (b.coRides !== a.coRides) return b.coRides - a.coRides;
    if (b.packRides !== a.packRides) return b.packRides - a.packRides;
    return (b.peer.totals.distanceKm || 0) - (a.peer.totals.distanceKm || 0);
  });

  const top5 = scored.slice(0, MAX_CREW_SELECTION).map((s) => s.peer.uid);

  const reasonText =
    peers.length === 0
      ? '아직 다른 크루원이 없습니다. 크루원이 합류하면 여기에서 최대 5명을 선택할 수 있습니다.'
      : `초기 기본 선택 근거: 나와 함께 달린 합동·팩 라이딩 횟수가 가장 많은 순서로 TOP ${top5.length}명이 자동 선택되었습니다. 원하는 크루원(최대 5명)을 선택 후 저장하세요.`;

  return { selectedUids: top5, reasonText };
}

interface MyCrewTabProps {
  allRiders: RiderProfile[];
  currentUser: RiderProfile;
  seasonYear: SeasonYear;
  savedSelectedUids: string[];
  hasSavedSelection: boolean;
  onSaveCrewSelection: (selectedUids: string[]) => Promise<void> | void;
}

export function MyCrewTab({
  allRiders,
  currentUser,
  seasonYear,
  savedSelectedUids,
  hasSavedSelection,
  onSaveCrewSelection,
}: MyCrewTabProps) {
  const defaultTop5 = useMemo(
    () => computeDefaultTop5Crew(allRiders, currentUser.uid),
    [allRiders, currentUser.uid]
  );

  const effectiveInitialSelection = useMemo(
    () => (hasSavedSelection ? savedSelectedUids : defaultTop5.selectedUids),
    [hasSavedSelection, savedSelectedUids, defaultTop5.selectedUids]
  );

  const [draftSelected, setDraftSelected] = useState<string[]>(effectiveInitialSelection);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraftSelected(effectiveInitialSelection);
  }, [effectiveInitialSelection]);

  const selectedSet = useMemo(() => new Set(draftSelected), [draftSelected]);

  const peers = useMemo(() => {
    const others = allRiders.filter((r) => r.shareInCrew && r.uid !== currentUser.uid);
    return others
      .map((peer) => {
        const coRides = computeCoRideCount(currentUser, peer);
        const packRides = computePackRideCount(peer);
        return { peer, coRides, packRides };
      })
      .sort((a, b) => {
        if (b.coRides !== a.coRides) return b.coRides - a.coRides;
        if (b.packRides !== a.packRides) return b.packRides - a.packRides;
        return (b.peer.totals.distanceKm || 0) - (a.peer.totals.distanceKm || 0);
      });
  }, [allRiders, currentUser]);

  const isDirty = useMemo(() => {
    const aSel = [...draftSelected].sort().join(',');
    const bSel = [...effectiveInitialSelection].sort().join(',');
    return aSel !== bSel || !hasSavedSelection;
  }, [draftSelected, effectiveInitialSelection, hasSavedSelection]);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  const toggleSelect = (uid: string) => {
    setDraftSelected((prev) => {
      if (prev.includes(uid)) {
        return prev.filter((id) => id !== uid);
      }
      if (prev.length >= MAX_CREW_SELECTION) {
        showToast(`비교 크루원은 최대 ${MAX_CREW_SELECTION}명까지만 선택할 수 있습니다.`);
        return prev;
      }
      return [...prev, uid];
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveCrewSelection(draftSelected);
      showToast(`내 크루 선택(${draftSelected.length}명)이 저장되었습니다.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {notice && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 px-4 py-2.5 text-xs font-semibold shadow-lg">
          {notice}
        </div>
      )}

      {/* Header & Selection Summary */}
      <section className="rounded-2xl border border-[#FC4C02]/30 bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#FC4C02]" />
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">내 크루 관리</h2>
              <span className="num whitespace-nowrap text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
                선택 {draftSelected.length} / {MAX_CREW_SELECTION}명
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              여기서 선택한 <strong className="text-[var(--text-primary)]">최대 5명(본인 포함 최대 6명)</strong>만 오버뷰 · 그란폰도 · 비교·리듬 · 엔진 모든 메뉴에 표시됩니다.
            </p>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isDirty
                ? 'bg-[#FC4C02] hover:bg-[#e54400] text-white shadow-xs'
                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-color)]'
            } disabled:opacity-50`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? '저장 중...' : '크루 선택 저장'}</span>
          </button>
        </div>

        {/* Auto-selection rationale banner */}
        {!hasSavedSelection && peers.length > 0 && (
          <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-3.5 py-2.5 flex items-start gap-2 text-xs text-sky-800 dark:text-sky-200">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-500" />
            <p className="leading-relaxed">{defaultTop5.reasonText}</p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
          <span>전체 RCL 크루원 {peers.length}명</span>
          <span>·</span>
          <span>합동·팩 라이딩이 많은 순서로 정렬됩니다</span>
        </div>
      </section>

      {/* Crew List (Self first as fixed default + selectable peers) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* 0. My Card (Always included by default, non-interactive indicator) */}
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-subtle)]/45 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-[var(--text-primary)] text-[var(--bg-card)] whitespace-nowrap">
              나 (본인)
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
              <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--brand)]">
                {currentUser.totals.rides.toLocaleString()}회
              </div>
            </div>
          </div>
        </div>

        {peers.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center flex flex-col items-center justify-center space-y-2">
            <Users className="w-7 h-7 text-[var(--text-muted)] opacity-60" />
            <p className="text-sm font-bold text-[var(--text-primary)]">아직 다른 크루원이 없습니다</p>
            <p className="text-xs text-[var(--text-muted)]">
              크루원이 RCL에 가입하고 승인되면 이곳에서 비교할 크루원(최대 5명)을 선택할 수 있습니다.
            </p>
          </section>
        ) : (
          peers.map(({ peer, coRides }) => {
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
                {/* Top Row: Real Co-ride Badge + Select Button */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${
                      coRides > 0
                        ? 'bg-[#FC4C02]/15 text-[#FC4C02] border-[#FC4C02]/35'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-color)]'
                    }`}
                  >
                    {coRides > 0 ? `함께 탄 크루 · ${coRides}회` : 'RCL 크루원'}
                  </span>

                  <button
                    type="button"
                    onClick={() => toggleSelect(peer.uid)}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#FC4C02] text-white border-transparent'
                        : 'bg-[var(--bg-page)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[#FC4C02]/50'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                    <span>{isSelected ? '비교 선택됨' : '비교 선택'}</span>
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
                  </div>
                </div>

                {/* Season Stats Row: 해당년 누적거리 · 획득고도 · 팩/합동 횟수 */}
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
                    <div className="num whitespace-nowrap text-xs sm:text-sm font-extrabold text-[var(--brand)]">
                      {peer.totals.rides.toLocaleString()}회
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
