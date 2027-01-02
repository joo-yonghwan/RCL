import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  Lock,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import type { RiderProfile } from '../types';
import { isPeerBlockedByCoRide, MAX_CREW_SELECTION } from '../views/MyCrewTab';

export type OnboardingStep = 1 | 2 | 3 | 4;

interface OnboardingWizardProps {
  initialStep?: OnboardingStep;
  currentUser: RiderProfile;
  allRiders: RiderProfile[];
  coRidesSince2025ByUid: Record<string, number>;
  summariesLoaded: boolean;
  needsStravaReauth: boolean;
  stravaConfigured: boolean;
  onConnectStrava: () => Promise<void>;
  onSaveStep2: (payload: {
    weightKg: number;
    ftpWatts: number | null;
    shareWkg: boolean;
  }) => Promise<void>;
  onSaveStep3: (payload: {
    selectedCrewUids: string[];
    skippedNoCoRiders: boolean;
  }) => Promise<void>;
  onCompleteOnboarding: () => Promise<void>;
  onEnterPreview: () => void;
  onOpenSettings: () => void;
}

const STEP_LABELS: { step: OnboardingStep; title: string }[] = [
  { step: 1, title: 'Strava 연동' },
  { step: 2, title: '체중·FTP' },
  { step: 3, title: '내 크루' },
  { step: 4, title: '완료' },
];

export function OnboardingWizard({
  initialStep = 1,
  currentUser,
  allRiders,
  coRidesSince2025ByUid,
  summariesLoaded,
  needsStravaReauth,
  stravaConfigured,
  onConnectStrava,
  onSaveStep2,
  onSaveStep3,
  onCompleteOnboarding,
  onEnterPreview,
  onOpenSettings,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<OnboardingStep>(initialStep);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Step 2 state (prefilled from privateSettings or Strava athlete profile)
  const initialWeight =
    currentUser.privateSettings.weightKg ??
    currentUser.privateSettings.stravaProfileWeightKg ??
    null;
  const initialFtp =
    currentUser.privateSettings.ftpWatts ??
    currentUser.privateSettings.stravaProfileFtpWatts ??
    null;

  const [weightInput, setWeightInput] = useState<string>(
    initialWeight !== null && initialWeight > 0 ? String(initialWeight) : ''
  );
  const [ftpInput, setFtpInput] = useState<string>(
    initialFtp !== null && initialFtp > 0 ? String(initialFtp) : ''
  );
  const [noPowerMeter, setNoPowerMeter] = useState<boolean>(
    Boolean(currentUser.onboardingStep2Confirmed && initialFtp === null)
  );
  const [shareWkg, setShareWkg] = useState<boolean>(Boolean(currentUser.shareWkg));

  // Step 3 state
  const [selectedUids, setSelectedUids] = useState<string[]>(
    () => (currentUser.selectedCrewUids ?? []).slice(0, MAX_CREW_SELECTION)
  );
  const [step3Skipped, setStep3Skipped] = useState<boolean>(
    Boolean(currentUser.onboardingStep3SkippedNoCoRiders)
  );

  // Sync step if initialStep changes (e.g. ?onboarding=step2 after Strava OAuth return)
  useEffect(() => {
    setStep(initialStep);
  }, [initialStep]);

  // Keep Step 2 prefilled when Strava profile values arrive after sync
  useEffect(() => {
    if (!weightInput && initialWeight !== null && initialWeight > 0) {
      setWeightInput(String(initialWeight));
    }
    if (!ftpInput && !noPowerMeter && initialFtp !== null && initialFtp > 0) {
      setFtpInput(String(initialFtp));
    }
  }, [ftpInput, initialFtp, initialWeight, noPowerMeter, weightInput]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(''), 3000);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const stravaReady = Boolean(currentUser.stravaConnected && !needsStravaReauth);

  // Partition peers into eligible (2025+ co-rides >= 1 & Strava connected) vs blocked
  const { eligiblePeers, blockedPeers } = useMemo(() => {
    const others = allRiders.filter((r) => r.uid !== currentUser.uid && r.shareInCrew);
    const eligible: { rider: RiderProfile; coRides: number }[] = [];
    const blocked: { rider: RiderProfile; coRides: number }[] = [];
    for (const peer of others) {
      const coRides = coRidesSince2025ByUid[peer.uid] ?? 0;
      if (isPeerBlockedByCoRide(currentUser, peer, coRidesSince2025ByUid)) {
        blocked.push({ rider: peer, coRides });
      } else {
        eligible.push({ rider: peer, coRides });
      }
    }
    eligible.sort((a, b) => b.coRides - a.coRides || a.rider.name.localeCompare(b.rider.name, 'ko'));
    blocked.sort((a, b) => a.rider.name.localeCompare(b.rider.name, 'ko'));
    return { eligiblePeers: eligible, blockedPeers: blocked };
  }, [allRiders, coRidesSince2025ByUid, currentUser]);

  // Keep selectedUids filtered to valid eligible peers once summaries are loaded
  useEffect(() => {
    if (!summariesLoaded) return;
    const eligibleSet = new Set(eligiblePeers.map((e) => e.rider.uid));
    setSelectedUids((prev) => prev.filter((uid) => eligibleSet.has(uid)).slice(0, MAX_CREW_SELECTION));
  }, [eligiblePeers, summariesLoaded]);

  const handleStep1Connect = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      await onConnectStrava();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Strava 연동 URL 생성에 실패했습니다.');
      setBusy(false);
    }
  };

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const w = Number(weightInput);
    if (!Number.isFinite(w) || w < 20 || w > 250) {
      setErrorMsg('체중은 20~250kg 사이의 숫자로 입력해 주세요.');
      return;
    }
    let f: number | null = null;
    if (!noPowerMeter) {
      const trimmedFtp = ftpInput.trim();
      if (!trimmedFtp) {
        setErrorMsg('FTP를 입력하거나 "파워미터 없음 / 나중에 입력"을 선택해 주세요.');
        return;
      }
      const parsedFtp = Number(trimmedFtp);
      if (!Number.isFinite(parsedFtp) || parsedFtp < 50 || parsedFtp > 600) {
        setErrorMsg('FTP는 50~600W 사이의 숫자로 입력해 주세요.');
        return;
      }
      f = Math.round(parsedFtp);
    }

    setBusy(true);
    try {
      await onSaveStep2({
        weightKg: Math.round(w * 10) / 10,
        ftpWatts: f,
        shareWkg,
      });
      setStep(3);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '신체·센서 정보 저장에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePeer = (peer: RiderProfile, isBlocked: boolean) => {
    if (isBlocked) {
      if (!peer.stravaConnected) {
        setToastMsg('Strava 미연동 크루원은 내 크루로 선택할 수 없습니다.');
      } else {
        setToastMsg('2025년 이후 나와 함께 라이딩한 기록이 없어 내 크루로 선택할 수 없습니다.');
      }
      return;
    }
    setSelectedUids((prev) => {
      if (prev.includes(peer.uid)) {
        return prev.filter((id) => id !== peer.uid);
      }
      if (prev.length >= MAX_CREW_SELECTION) {
        setToastMsg(`크루원은 최대 ${MAX_CREW_SELECTION}명까지만 선택할 수 있습니다.`);
        return prev;
      }
      return [...prev, peer.uid];
    });
  };

  const handleStep3Submit = async (skipNoCoRiders: boolean) => {
    setErrorMsg('');
    if (!skipNoCoRiders && selectedUids.length === 0) {
      setErrorMsg('최소 1명 이상의 크루원을 선택해 주세요.');
      return;
    }
    setBusy(true);
    try {
      await onSaveStep3({
        selectedCrewUids: skipNoCoRiders ? [] : selectedUids,
        skippedNoCoRiders: skipNoCoRiders,
      });
      setStep3Skipped(skipNoCoRiders);
      setStep(4);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '내 크루 설정 저장에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const handleFinish = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      await onCompleteOnboarding();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '온보딩 완료 처리에 실패했습니다.');
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-3 sm:py-6 space-y-4">
      {/* Top Blind Notice + Quick Escape Actions */}
      <div className="rounded-2xl border border-[#FC4C02]/30 bg-[var(--brand-soft)]/55 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Lock className="w-4 h-4 text-[var(--brand)] shrink-0" />
          <span className="font-semibold text-[var(--text-primary)] leading-snug">
            초기 설정(3단계)을 완료하면 RCL 대시보드의 모든 기능이 열립니다.
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onEnterPreview}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[var(--brand)]/50 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>미리보기</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[var(--brand)]/50 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>설정</span>
          </button>
        </div>
      </div>

      {/* Main 4-Step Wizard Card */}
      <section className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-lg p-5 sm:p-7 space-y-5">
        {/* Progress Indicator */}
        <nav aria-label="온보딩 진행 단계" className="grid grid-cols-4 gap-1.5">
          {STEP_LABELS.map(({ step: sNum, title }) => {
            const isActive = step === sNum;
            const isDone = step > sNum;
            return (
              <div
                key={sNum}
                className={`rounded-xl px-2 py-2 text-center border transition-colors ${
                  isActive
                    ? 'border-[#FC4C02] bg-[var(--brand-soft)] text-[var(--brand)]'
                    : isDone
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-[var(--border-color)] bg-[var(--bg-page)]/60 text-[var(--text-muted)]'
                }`}
              >
                <div className="num text-[10px] font-black uppercase tracking-wide">
                  {sNum < 4 ? `Step ${sNum}` : '완료'}
                </div>
                <div className="text-[11px] font-bold truncate mt-0.5">{title}</div>
              </div>
            );
          })}
        </nav>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300"
          >
            {errorMsg}
          </div>
        )}

        {toastMsg && (
          <div
            role="status"
            className="rounded-xl border border-[#FC4C02]/40 bg-[var(--brand-soft)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)]"
          >
            {toastMsg}
          </div>
        )}

        {/* ==================== STEP 1: Strava Connect ==================== */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-extrabold">
                <Zap className="w-3.5 h-3.5" />
                <span>1단계 · Strava 계정 연동</span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-[var(--text-primary)]">
                {currentUser.name}님, Strava를 연동해 주세요
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                Strava를 연동해야 시즌 거리·획득고도·목표 신호등·컨디션·크루 비교 등 RCL의 모든 기능을 이용하실 수 있습니다.
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-page)]/70 p-3.5 space-y-1.5 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>안전한 데이터 원칙</span>
              </div>
              <p className="leading-relaxed text-[var(--text-muted)]">
                · 라이딩 원본 파일·GPS 경로는 저장하지 않고 시즌 통계만 집계합니다.
                <br />· 설정 화면에서 언제든 한 번에 Strava 연동을 해제할 수 있습니다.
              </p>
            </div>

            {currentUser.stravaConnected ? (
              <div className="space-y-3">
                <div
                  className={`rounded-2xl border px-3.5 py-3 flex items-start gap-2.5 text-xs ${
                    needsStravaReauth
                      ? 'border-amber-500/45 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  {needsStravaReauth ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                  )}
                  <div className="space-y-0.5">
                    <div className="font-bold">
                      {needsStravaReauth
                        ? 'Strava 권한 재인증이 필요합니다'
                        : '현재 Strava 계정이 연동되어 있습니다'}
                    </div>
                    <p className="text-[11px] opacity-90 leading-relaxed">
                      {needsStravaReauth
                        ? '토큰 만료 또는 권한(activity:write 등) 갱신을 위해 다시 연동해 주세요.'
                        : '아래 버튼으로 최신 권한을 다시 연동하거나, 기존 연동을 유지한 채 다음 단계로 이동할 수 있습니다.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    disabled={busy || !stravaConfigured}
                    onClick={handleStep1Connect}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl font-bold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-50 ${
                      needsStravaReauth
                        ? 'bg-[#FC4C02] hover:bg-[#e54400] text-white shadow-md shadow-[#FC4C02]/25'
                        : 'border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)] text-[var(--text-primary)]'
                    }`}
                  >
                    <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                    <span>{busy ? 'Strava 이동 중...' : 'Strava 다시 연동하기'}</span>
                  </button>

                  {stravaReady && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setErrorMsg('');
                        setStep(2);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white font-bold text-xs sm:text-sm shadow-md shadow-[#FC4C02]/25 transition-colors cursor-pointer"
                    >
                      <span>기존 연동 유지하고 다음으로</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busy || !stravaConfigured}
                  onClick={handleStep1Connect}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white font-bold text-sm shadow-md shadow-[#FC4C02]/25 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Zap className="w-4 h-4" />
                  <span>{busy ? 'Strava 인증 페이지로 이동 중...' : 'Strava 지금 연동하기'}</span>
                </button>
                {!stravaConfigured && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 text-center">
                    서버에 Strava API 키가 아직 설정되지 않았습니다. 관리자에게 문의해 주세요.
                  </p>
                )}
              </div>
            )}

            <div className="pt-1 border-t border-[var(--border-color)]/70 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onEnterPreview}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--brand)] cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>먼저 미리보기 둘러보기</span>
              </button>
              <span className="text-[11px] text-[var(--text-muted)]">1 / 4 단계</span>
            </div>
          </div>
        )}

        {/* ==================== STEP 2: Weight & FTP ==================== */}
        {step === 2 && (
          <form onSubmit={handleStep2Submit} className="space-y-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-extrabold">
                <Lock className="w-3.5 h-3.5" />
                <span>2단계 · 체중 / FTP 확인</span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-[var(--text-primary)]">
                정확한 컨디션 분석을 위한 신체 정보
              </h2>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Strava 프로필에서 불러온 값을 확인하거나 직접 입력해 주세요.
              </p>
            </div>

            {/* Privacy Assurance Card */}
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>철저한 비공개 격리 안내</span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                체중과 FTP는 본인만 볼 수 있는 비공개 공간에 안전하게 격리 저장되며,{' '}
                <strong className="text-[var(--text-primary)]">다른 크루원에게 절대 공개되지 않습니다.</strong>
                <br />
                W/kg(체중당 파워)는 원하시는 경우에만 크루와 선택 공유할 수 있으며, Strava 활동 자동 요약에도 체중·W/kg·원본 FTP는 절대 포함되지 않습니다.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--text-primary)]">
                  체중 (kg) <span className="text-[var(--brand)]">*</span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={20}
                  max={250}
                  required
                  placeholder="예: 68.5"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  className="num w-full px-3 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-color)] text-sm font-bold text-[var(--text-primary)] focus:outline-none focus:border-[#FC4C02]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--text-primary)]">
                  FTP (W)
                </label>
                <input
                  type="number"
                  min={50}
                  max={600}
                  disabled={noPowerMeter}
                  placeholder={noPowerMeter ? '파워미터 미사용' : '예: 250'}
                  value={noPowerMeter ? '' : ftpInput}
                  onChange={(e) => setFtpInput(e.target.value)}
                  className="num w-full px-3 py-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-color)] text-sm font-bold text-[var(--text-primary)] focus:outline-none focus:border-[#FC4C02] disabled:opacity-50"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={noPowerMeter}
                  onChange={(e) => setNoPowerMeter(e.target.checked)}
                  className="w-4 h-4 accent-[#FC4C02] rounded"
                />
                <span>파워미터 없음 / 나중에 입력 (체중만 먼저 저장)</span>
              </label>

              <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] cursor-pointer">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    체중당 파워(W/kg) 크루 공유
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    체중 원본은 비공개 유지 · W/kg 결과값만 선택 공유 (설정에서 언제든 변경 가능)
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={shareWkg}
                  onChange={(e) => setShareWkg(e.target.checked)}
                  className="w-4 h-4 accent-[#FC4C02] shrink-0"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)]/70">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setErrorMsg('');
                  setStep(1);
                }}
                className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>이전</span>
              </button>

              <button
                type="submit"
                disabled={busy}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-xs sm:text-sm font-bold shadow-md shadow-[#FC4C02]/25 transition-colors cursor-pointer disabled:opacity-50"
              >
                <span>{busy ? '저장 중...' : '저장하고 다음으로'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* ==================== STEP 3: My Crew Selection ==================== */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-extrabold">
                <Users className="w-3.5 h-3.5" />
                <span>3단계 · 내 크루 설정</span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-[var(--text-primary)]">
                함께 달린 크루원을 선택해 주세요
              </h2>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                2025년 이후 나와 단 1번이라도 함께 라이딩한 크루원만 '내 크루'로 선택할 수 있어요. (최대 {MAX_CREW_SELECTION}명)
              </p>
            </div>

            {!summariesLoaded ? (
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-8 flex flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <RefreshCw className="w-5 h-5 animate-spin text-[var(--brand)]" />
                <span>크루원 합동 라이딩 기록을 확인하고 있어요...</span>
              </div>
            ) : eligiblePeers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--bg-page)]/60 p-5 text-center space-y-2">
                <Users className="w-6 h-6 mx-auto text-[var(--text-muted)] opacity-70" />
                <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  아직 2025년 이후 함께 라이딩한 크루원이 없어요.
                </p>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  첫 합동 라이딩 후 '내 크루' 탭에서 언제든 크루원을 추가할 수 있어요.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[var(--text-secondary)]">
                    선택 가능 크루원 ({eligiblePeers.length}명)
                  </span>
                  <span className="num font-extrabold text-[var(--brand)]">
                    {selectedUids.length} / {MAX_CREW_SELECTION}명 선택됨
                  </span>
                </div>

                <div className="max-h-64 overflow-y-auto space-y-2 pr-0.5">
                  {eligiblePeers.map(({ rider, coRides }) => {
                    const checked = selectedUids.includes(rider.uid);
                    return (
                      <button
                        key={rider.uid}
                        type="button"
                        onClick={() => handleTogglePeer(rider, false)}
                        className={`w-full text-left rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                          checked
                            ? 'border-[#FC4C02]/70 bg-[var(--brand-soft)]/35'
                            : 'border-[var(--border-color)] bg-[var(--bg-page)]/60 hover:border-[#FC4C02]/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {rider.stravaAvatarUrl ? (
                            <img
                              src={rider.stravaAvatarUrl}
                              alt={rider.name}
                              className="w-9 h-9 rounded-full object-cover border shrink-0"
                              style={{ borderColor: rider.color }}
                            />
                          ) : (
                            <span
                              className="w-9 h-9 rounded-full inline-flex items-center justify-center text-xs font-extrabold text-white shrink-0"
                              style={{ backgroundColor: rider.color }}
                            >
                              {rider.initials}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                              {rider.name}
                            </div>
                            <div className="num text-[11px] font-semibold text-[var(--brand)]">
                              2025년 이후 함께 탄 횟수 : {coRides}회
                            </div>
                          </div>
                        </div>

                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#FC4C02] border-[#FC4C02] text-white'
                              : 'border-[var(--border-color)] bg-[var(--bg-card)]'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })}

                  {blockedPeers.map(({ rider }) => (
                    <button
                      key={rider.uid}
                      type="button"
                      onClick={() => handleTogglePeer(rider, true)}
                      className="w-full text-left rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)]/50 px-3 py-2 flex items-center justify-between gap-2.5 opacity-60 cursor-not-allowed"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[11px] font-extrabold text-white shrink-0"
                          style={{ backgroundColor: rider.color }}
                        >
                          {rider.initials}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {rider.name}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {!rider.stravaConnected
                              ? 'Strava 미연동'
                              : '2025년 이후 합동 라이딩 없음'}
                          </div>
                        </div>
                      </div>
                      <Lock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)]/70">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setErrorMsg('');
                  setStep(2);
                }}
                className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>이전</span>
              </button>

              {summariesLoaded && eligiblePeers.length === 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStep3Submit(true)}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-xs sm:text-sm font-bold shadow-md shadow-[#FC4C02]/25 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>{busy ? '저장 중...' : '나중에 설정하고 다음으로'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy || !summariesLoaded}
                  onClick={() => handleStep3Submit(false)}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-xs sm:text-sm font-bold shadow-md shadow-[#FC4C02]/25 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>{busy ? '저장 중...' : '저장하고 다음으로'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* ==================== STEP 4: Celebration Complete ==================== */}
        {step === 4 && (
          <div className="py-3 text-center space-y-5">
            {/* Lightweight SVG Confetti & Celebration Emblem */}
            <div className="relative mx-auto w-28 h-28 flex items-center justify-center">
              <svg
                viewBox="0 0 120 120"
                className="w-28 h-28 animate-[pulse_2.4s_ease-in-out_infinite]"
                aria-hidden="true"
              >
                <circle cx="60" cy="60" r="44" fill="#FC4C02" fillOpacity="0.12" />
                <circle cx="60" cy="60" r="32" fill="#FC4C02" fillOpacity="0.2" />
                {/* Confetti dots & ribbons */}
                <circle cx="22" cy="28" r="4" fill="#FC4C02" />
                <circle cx="98" cy="30" r="4" fill="#10B981" />
                <circle cx="24" cy="90" r="3.5" fill="#3B82F6" />
                <circle cx="96" cy="88" r="4" fill="#F59E0B" />
                <rect x="40" y="14" width="6" height="6" rx="1.5" transform="rotate(25 40 14)" fill="#F59E0B" />
                <rect x="78" y="16" width="6" height="6" rx="1.5" transform="rotate(-20 78 16)" fill="#EC4899" />
                <path d="M15 58 L23 52" stroke="#10B981" strokeWidth="3" strokeLinecap="round" />
                <path d="M97 56 L105 62" stroke="#3B82F6" strokeWidth="3" strokeLinecap="round" />
                {/* Party Cone */}
                <path
                  d="M44 76 L58 38 L78 58 Z"
                  fill="#FC4C02"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path d="M51 58 L66 72" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" />
                <path d="M68 42 C74 34, 82 32, 86 26" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" fill="none" />
                <path d="M74 48 C82 46, 90 48, 96 44" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" fill="none" />
              </svg>
            </div>

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>모든 준비가 끝났습니다</span>
              </div>
              <h2 className="text-2xl font-black text-[var(--text-primary)]">환영합니다! 🎉</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                이제 RCL의 모든 기능을 이용하실 수 있습니다.
              </p>
            </div>

            {/* 3 Completion Summary Badges */}
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Strava 연동 완료</span>
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>체중/FTP 확인 완료</span>
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] border border-[#FC4C02]/30 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {step3Skipped || selectedUids.length === 0
                    ? '내 크루 추후 설정'
                    : `내 크루 ${selectedUids.length}명 설정`}
                </span>
              </span>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleFinish}
              className="w-full sm:w-auto sm:min-w-[200px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white font-extrabold text-sm shadow-md shadow-[#FC4C02]/25 transition-colors cursor-pointer disabled:opacity-50"
            >
              <span>{busy ? '입장 중...' : '확인'}</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
