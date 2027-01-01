import { useEffect, useState } from 'react';
import { formatLocalSyncTime } from '../utils/formatTime';
import {
  Bike,
  Check,
  Clock,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Target,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { FeedbackBoard } from '../components/FeedbackDrawer';
import { MetricInfoButton } from '../components/MetricInfoModal';
import { PILOT_STRAVA_LIMIT } from '../data/mock2027Data';
import { APP_DEVELOPER, APP_DEVELOPER_INSTAGRAM_URL, APP_VERSION } from '../version';
import type {
  FeedbackCategory,
  FeedbackItem,
  FeedbackStatus,
  PendingApprovalUser,
  RiderProfile,
  SeasonYear,
  UserRole,
} from '../types';

interface MyRideTabProps {
  currentUser: RiderProfile;
  currentRole: UserRole;
  seasonYear: SeasonYear;
  isLiveAuthenticated: boolean;
  stravaConfigured: boolean;
  onToggleRolePreview: () => void;
  connectedStravaCount: number;
  onUpdateGoals: (distanceKm: number, elevationM: number) => Promise<void> | void;
  onUpdatePrivateSettings: (payload: {
    weightKg: number | null;
    ftpWatts: number | null;
    maxHr: number | null;
    shareInCrew: boolean;
    shareWkg: boolean;
  }) => Promise<void> | void;
  onManualSync: () => Promise<void> | void;
  onConnectStrava: () => Promise<void> | void;
  onDisconnectStrava: () => Promise<void> | void;
  pendingUsers: PendingApprovalUser[];
  onApproveUser: (uid: string) => Promise<void> | void;
  onRejectUser: (uid: string) => Promise<void> | void;
  onRefreshPendingUsers: () => Promise<void> | void;
  crewMembers: RiderProfile[];
  onRemoveCrewMember: (uid: string) => Promise<void> | void;
  onOpenOnboardingPreview: () => void;
  feedbackItems: FeedbackItem[];
  onCreateFeedback: (payload: {
    category: FeedbackCategory;
    title: string;
    description: string;
  }) => Promise<void> | void;
  onToggleFeedbackUpvote: (id: string) => Promise<void> | void;
  onUpdateFeedbackStatus: (
    id: string,
    status: FeedbackStatus,
    adminNote?: string
  ) => Promise<void> | void;
  onSelectMetricInfo: (metricId: string) => void;
  signedInUser?: { displayName: string; email: string } | null;
  onSignIn?: () => void;
  onSignOut?: () => void;
  onEnterPreview?: () => void;
  used2026GoalDefault?: boolean;
}

export function MyRideTab({
  currentUser,
  currentRole,
  seasonYear,
  isLiveAuthenticated,
  stravaConfigured,
  onToggleRolePreview,
  connectedStravaCount,
  onUpdateGoals,
  onUpdatePrivateSettings,
  onManualSync,
  onConnectStrava,
  onDisconnectStrava,
  pendingUsers,
  onApproveUser,
  onRejectUser,
  onRefreshPendingUsers,
  crewMembers,
  onRemoveCrewMember,
  onOpenOnboardingPreview,
  feedbackItems,
  onCreateFeedback,
  onToggleFeedbackUpvote,
  onUpdateFeedbackStatus,
  onSelectMetricInfo,
  signedInUser,
  onSignIn,
  onSignOut,
  onEnterPreview,
  used2026GoalDefault,
}: MyRideTabProps) {
  const [goalKm, setGoalKm] = useState(currentUser.goals2027.distanceKm);
  const [goalElev, setGoalElev] = useState(currentUser.goals2027.elevationM);
  const [weightKg, setWeightKg] = useState<string>(
    currentUser.privateSettings.weightKg?.toString() ?? ''
  );
  const [ftpWatts, setFtpWatts] = useState<string>(
    currentUser.privateSettings.ftpWatts?.toString() ?? ''
  );
  const [maxHr, setMaxHr] = useState<string>(
    currentUser.privateSettings.maxHr?.toString() ?? ''
  );
  const [shareInCrew, setShareInCrew] = useState(currentUser.shareInCrew);
  const [shareWkg, setShareWkg] = useState(currentUser.shareWkg);
  const [savedNotice, setSavedNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [refreshingPending, setRefreshingPending] = useState(false);

  useEffect(() => {
    setGoalKm(currentUser.goals2027.distanceKm);
    setGoalElev(currentUser.goals2027.elevationM);
    setWeightKg(currentUser.privateSettings.weightKg?.toString() ?? '');
    setFtpWatts(currentUser.privateSettings.ftpWatts?.toString() ?? '');
    setMaxHr(currentUser.privateSettings.maxHr?.toString() ?? '');
    setShareInCrew(currentUser.shareInCrew);
    setShareWkg(currentUser.shareWkg);
  }, [
    currentUser.uid,
    currentUser.goals2027.distanceKm,
    currentUser.goals2027.elevationM,
    currentUser.privateSettings.weightKg,
    currentUser.privateSettings.ftpWatts,
    currentUser.privateSettings.maxHr,
    currentUser.shareInCrew,
    currentUser.shareWkg,
  ]);

  const distPct = Math.round((currentUser.totals.distanceKm / Math.max(1, goalKm)) * 100);
  const elevPct = Math.round((currentUser.totals.elevationM / Math.max(1, goalElev)) * 100);

  const showNotice = (msg: string) => {
    setErrorNotice('');
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 3200);
  };

  const showError = (err: unknown) => {
    setSavedNotice('');
    setErrorNotice(err instanceof Error ? err.message : String(err));
  };

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await onUpdateGoals(
        Math.max(500, Number(goalKm) || 5000),
        Math.max(5000, Number(goalElev) || 50000)
      );
      showNotice(`${seasonYear} 연간 목표가 저장되었습니다.`);
    } catch (err) {
      showError(err);
    }
  };

  const handleSavePrivate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await onUpdatePrivateSettings({
        weightKg: weightKg ? Number(weightKg) : null,
        ftpWatts: ftpWatts ? Number(ftpWatts) : null,
        maxHr: maxHr ? Number(maxHr) : null,
        shareInCrew,
        shareWkg,
      });
      showNotice('신체·센서 및 공유 설정이 안전하게 저장되었습니다.');
    } catch (err) {
      showError(err);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {savedNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md rounded-xl bg-emerald-600 text-white px-4 py-3 text-xs font-bold shadow-xl flex items-center justify-between gap-2"
        >
          <span>✓ {savedNotice}</span>
          <button
            type="button"
            onClick={() => setSavedNotice('')}
            aria-label="닫기"
            className="text-white/80 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {errorNotice && (
        <div
          role="alert"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md rounded-xl bg-rose-600 text-white px-4 py-3 text-xs font-bold shadow-xl flex items-center justify-between gap-2"
        >
          <span>! {errorNotice}</span>
          <button
            type="button"
            onClick={() => setErrorNotice('')}
            aria-label="닫기"
            className="text-white/80 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 0. My Profile & Account (프로필사진 · 이름 · 자전거 · 지역 · 시즌 요약 · 로그아웃) */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {currentUser.stravaAvatarUrl ? (
              <img
                src={currentUser.stravaAvatarUrl}
                alt={currentUser.name}
                className="w-12 h-12 rounded-full object-cover border-2 shrink-0"
                style={{ borderColor: currentUser.color }}
              />
            ) : (
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center text-white font-extrabold text-sm shrink-0"
                style={{ backgroundColor: currentUser.color }}
              >
                {currentUser.initials}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-base font-extrabold text-[var(--text-primary)] truncate">
                  {currentUser.name}
                </h2>
                {currentRole === 'admin' && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] whitespace-nowrap">
                    크루장
                  </span>
                )}
              </div>
              {signedInUser?.email && (
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {signedInUser.email}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1 min-w-0">
                  <Bike className="w-3.5 h-3.5 text-[#FC4C02] shrink-0" />
                  <span className="truncate">{currentUser.stravaBike || '자전거 미등록'}</span>
                </span>
                <span className="inline-flex items-center gap-1 min-w-0 text-[var(--text-muted)]">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{currentUser.stravaLocation || '지역 정보 없음'}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border-color)]">
            <div className="flex items-center gap-3 text-xs num">
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 누적 거리</div>
                <div className="font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                  {Math.round(currentUser.totals.distanceKm).toLocaleString()} km
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">{seasonYear} 획득고도</div>
                <div className="font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                  ↑{Math.round(currentUser.totals.elevationM).toLocaleString()} m
                </div>
              </div>
            </div>

            {signedInUser && onEnterPreview && (
              <button
                type="button"
                onClick={onEnterPreview}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>미리보기</span>
              </button>
            )}

            {signedInUser && onSignOut ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-rose-500/50 hover:text-rose-500 text-xs font-bold text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>로그아웃</span>
              </button>
            ) : !signedInUser && onSignIn ? (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Google 로그인</span>
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* 1. My 2027 Annual Goals + Pace Projection */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleSaveGoals}
          className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[#FC4C02]" />
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                내 {seasonYear} 연간 목표 & 페이스 예상
              </h3>
              <MetricInfoButton metricId="paceForecast" onSelect={onSelectMetricInfo} />
            </div>
            <span className="num text-xs font-bold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
              E = {currentUser.rhythm.eddingtonE}
            </span>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">목표 거리 (km)</span>
                <span className="num font-bold text-[var(--text-primary)]">
                  {currentUser.totals.distanceKm.toLocaleString()} / {goalKm.toLocaleString()} km ({distPct}%)
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div className="h-full rounded-full bg-[#FC4C02]" style={{ width: `${Math.min(100, distPct)}%` }} />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <span>
                  현재 페이스 연말 예상:{' '}
                  <strong className="num text-[var(--text-primary)]">
                    {currentUser.totals.projectedYearEndKm.toLocaleString()} km
                  </strong>
                </span>
                <input
                  type="number"
                  min={500}
                  step={500}
                  value={goalKm}
                  onChange={(e) => setGoalKm(Number(e.target.value))}
                  aria-label="연간 목표 거리"
                  className="num w-24 px-2 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-right text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">목표 획득고도 (m)</span>
                <span className="num font-bold text-[var(--text-primary)]">
                  {currentUser.totals.elevationM.toLocaleString()} / {goalElev.toLocaleString()} m ({elevPct}%)
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div className="h-full rounded-full bg-blue-500" style={{ width: `${Math.min(100, elevPct)}%` }} />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <span>
                  현재 페이스 연말 예상:{' '}
                  <strong className="num text-[var(--text-primary)]">
                    {currentUser.totals.projectedYearEndElevM.toLocaleString()} m
                  </strong>
                </span>
                <input
                  type="number"
                  min={5000}
                  step={5000}
                  value={goalElev}
                  onChange={(e) => setGoalElev(Number(e.target.value))}
                  aria-label="연간 목표 획득고도"
                  className="num w-24 px-2 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-right text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>
          </div>

          {used2026GoalDefault && (
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              ※ 아직 목표를 저장하지 않아 <strong className="text-[var(--text-secondary)]">2026년 기록</strong>을 기본 목표로 채워두었습니다. 원하는 목표로 수정 후 저장해 보세요!
            </p>
          )}

          <div className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2">
            <span>
              🎯 다음 에딩턴 미션: <strong>{currentUser.rhythm.eddingtonE + 1}km 이상</strong>{' '}
              <strong className="text-[var(--brand)]">
                {currentUser.rhythm.eddingtonNextDaysNeeded}일
              </strong>{' '}
              추가 달성 시 E={currentUser.rhythm.eddingtonE + 1}
            </span>
            <MetricInfoButton metricId="eddington" onSelect={onSelectMetricInfo} />
          </div>

          <button
            type="submit"
            className="w-full py-2 rounded-xl bg-[var(--text-primary)] text-[var(--bg-card)] text-xs font-bold hover:opacity-90 cursor-pointer"
          >
            목표 저장
          </button>
        </form>

        {/* 2. Private Biometric & Sensor Settings */}
        <form
          onSubmit={handleSavePrivate}
          className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-emerald-500" />
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                개인 신체·센서 & 공유 설정
              </h3>
            </div>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              체중 비공개 격리
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div>
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                FTP (W)
              </label>
              <input
                type="number"
                min={80}
                max={550}
                value={ftpWatts}
                onChange={(e) => setFtpWatts(e.target.value)}
                placeholder="260"
                className="num w-full px-2.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                최대심박 (bpm)
              </label>
              <input
                type="number"
                min={120}
                max={230}
                value={maxHr}
                onChange={(e) => setMaxHr(e.target.value)}
                placeholder="186"
                className="num w-full px-2.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                체중 (kg · 비공개)
              </label>
              <input
                type="number"
                step="0.1"
                min={35}
                max={150}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="68"
                className="num w-full px-2.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-subtle)] cursor-pointer">
              <div>
                <div className="font-semibold text-[var(--text-primary)]">크루 대시보드 통계 공유</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  끄면 내 기록이 크루 비교·리더보드에서 즉시 숨겨집니다
                </div>
              </div>
              <input
                type="checkbox"
                checked={shareInCrew}
                onChange={(e) => setShareInCrew(e.target.checked)}
                className="w-4 h-4 accent-[#FC4C02]"
              />
            </label>

            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-subtle)] cursor-pointer">
              <div>
                <div className="font-semibold text-[var(--text-primary)]">
                  체중당 파워(W/kg) 결과값 공유 (Opt-in)
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  체중 원본은 타 크루원에게 절대 노출되지 않으며 W/kg 계산 결과만 선택 공유됩니다
                </div>
              </div>
              <input
                type="checkbox"
                checked={shareWkg}
                onChange={(e) => setShareWkg(e.target.checked)}
                className="w-4 h-4 accent-[#FC4C02]"
              />
            </label>
          </div>

          <button
            type="submit"
            className="w-full py-2 rounded-xl bg-[var(--text-primary)] text-[var(--bg-card)] text-xs font-bold hover:opacity-90 cursor-pointer"
          >
            설정 저장
          </button>
        </form>
      </div>

      {/* 3. Strava OAuth Connection & Compliance Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                Strava 계정 연동 관리
              </h3>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  currentUser.stravaConnected
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-slate-500/15 text-[var(--text-muted)]'
                }`}
              >
                {currentUser.stravaConnected ? '연결됨 (read, profile:read_all, activity:read)' : '미연결'}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              2026~2027년 로드+실내 활동 요약만 집계하며 GPS 경로 원본은 저장하지 않습니다 · 캐시 TTL 7일{' '}
              {currentUser.cacheExpiresAt ? `(만료: ${currentUser.cacheExpiresAt})` : ''}
            </p>
            {isLiveAuthenticated && !stravaConfigured && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                ※ 실데이터 연동을 위해 Strava API 앱 키(Client ID · Secret) 설정이 필요합니다.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {currentUser.stravaConnected ? (
              <>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={async () => {
                    setSyncing(true);
                    try {
                      await onManualSync();
                      showNotice('2026~2027년 Strava 요약 집계를 최신화했습니다.');
                    } catch (err) {
                      showError(err);
                    } finally {
                      setSyncing(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? '동기화 중...' : '지금 동기화'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await onConnectStrava();
                    } catch (err) {
                      showError(err);
                    }
                  }}
                  title="자전거(gear)·프로필 사진·지역 권한을 다시 동의하고 최신화합니다"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#FC4C02]/45 bg-[var(--brand-soft)]/50 text-[var(--brand)] hover:bg-[var(--brand-soft)] text-xs font-bold cursor-pointer"
                >
                  Strava 권한 재연동
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  연동 해제
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await onConnectStrava();
                  } catch (err) {
                    showError(err);
                  }
                }}
                className="px-4 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-xs font-extrabold tracking-wide cursor-pointer"
              >
                Connect with Strava
              </button>
            )}
          </div>
        </div>

        {confirmDisconnect && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-rose-700 dark:text-rose-300 font-medium">
              Strava 연동을 해제하면 저장된 시즌 요약·대회 결과·토큰이 <strong>즉시 완전 삭제</strong>됩니다. 계속할까요?
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDisconnect(false)}
                className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] text-[var(--text-primary)] font-semibold cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await onDisconnectStrava();
                    setConfirmDisconnect(false);
                    showNotice('Strava 연동이 해제되고 데이터가 즉시 삭제되었습니다.');
                  } catch (err) {
                    showError(err);
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
              >
                해제 및 삭제
              </button>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-[var(--border-color)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            Strava 데이터는 AI 학습/추론에 일절 사용하지 않습니다 · 최근 동기화 {formatLocalSyncTime(currentUser.lastSyncedAt)}
          </span>
          <span className="font-bold text-[#FC4C02]">Powered by Strava</span>
        </div>
      </section>

      {/* 4. Admin Only: Pending Member Approvals & Pilot Capacity */}
      {currentRole === 'admin' && (
        <section className="rounded-2xl border border-[#FC4C02]/30 bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
                크루장 전용 관리
              </span>
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)] mt-1">
                크루원 가입 승인 & 파일럿 인원 현황
              </h3>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-subtle)] text-xs">
              <Users className="w-4 h-4 text-[var(--brand)]" />
              <span className="font-semibold text-[var(--text-secondary)]">Strava 연결 인원</span>
              <span className="num font-extrabold text-[var(--text-primary)]">
                {connectedStravaCount} / {PILOT_STRAVA_LIMIT}명
              </span>
            </div>
          </div>

          {/* Pending Approvals List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                <h4 className="text-xs font-bold text-[var(--text-primary)]">
                  가입 승인 대기 ({pendingUsers.length}명)
                </h4>
              </div>
              <button
                type="button"
                disabled={refreshingPending}
                onClick={async () => {
                  setRefreshingPending(true);
                  try {
                    await onRefreshPendingUsers();
                  } catch (err) {
                    showError(err);
                  } finally {
                    setRefreshingPending(false);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 text-[11px] font-semibold text-[var(--text-secondary)] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${refreshingPending ? 'animate-spin' : ''}`} />
                새로고침
              </button>
            </div>

            {pendingUsers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-color)] bg-[var(--bg-page)]/50 px-3.5 py-3 text-xs text-[var(--text-muted)]">
                현재 승인 대기 중인 신청자가 없습니다. 신규 크루원이 이메일 초대 코드를 인증하면 이곳에 표시됩니다.
              </div>
            ) : (
              <div className="space-y-2">
                {pendingUsers.map((p) => (
                  <div
                    key={p.uid}
                    className="rounded-xl border border-amber-500/35 bg-amber-500/5 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--text-primary)] truncate">
                          {p.displayName}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          이메일 초대코드 인증 완료 ·{' '}
                          {p.codeVerifiedAt ? p.codeVerifiedAt.slice(0, 16).replace('T', ' ') : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          Promise.resolve(onApproveUser(p.uid))
                            .then(() => showNotice(`${p.displayName}님의 가입을 승인했습니다!`))
                            .catch(showError);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        승인
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`'${p.displayName}'님의 가입 신청을 거절할까요?`)) {
                            Promise.resolve(onRejectUser(p.uid))
                              .then(() => showNotice(`${p.displayName}님의 가입 신청을 거절했습니다.`))
                              .catch(showError);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-bold text-[11px] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        거절
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Registered Crew Members Management */}
          <div className="pt-3 border-t border-[var(--border-color)] space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[var(--text-primary)]">
                등록된 크루원 관리 ({crewMembers.length}명)
              </h4>
              <span className="text-[11px] text-[var(--text-muted)]">
                중복·미사용 계정을 즉시 제거할 수 있습니다
              </span>
            </div>
            <div className="space-y-1.5">
              {crewMembers.map((m) => {
                const isSelf = m.uid === currentUser.uid;
                return (
                  <div
                    key={m.uid}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: m.color }}
                      />
                      <span className="font-bold text-[var(--text-primary)] truncate">
                        {m.name}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-muted)] shrink-0">
                        {m.role === 'admin' ? '크루장' : '크루원'}
                      </span>
                      {isSelf && (
                        <span className="text-[10px] font-bold text-[var(--brand)] shrink-0">
                          (나)
                        </span>
                      )}
                    </div>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `'${m.name}' 계정을 크루에서 삭제할까요? (관련 기록이 함께 삭제됩니다)`
                            )
                          ) {
                            Promise.resolve(onRemoveCrewMember(m.uid)).catch((err) => {
                              setErrorNotice(
                                err instanceof Error ? err.message : '크루원 삭제 실패'
                              );
                            });
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-semibold text-[11px] shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        삭제
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-[var(--text-muted)]">
            ※ Standard Tier 10명 한도 도달 시 Strava Developer Program 인원 증설 심사를 신청해 11명 이상으로 확장할 수 있습니다.
          </p>
        </section>
      )}

      {/* 5. Crew App Feedback Board (inline) */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
            RCL 개선 요청 & 칭찬하기
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            상단 GNB의 말풍선(💬) 버튼으로도 언제든 바로 열 수 있습니다
          </p>
        </div>
        <FeedbackBoard
          items={feedbackItems}
          currentUid={currentUser.uid}
          currentRole={currentRole}
          onCreate={onCreateFeedback}
          onToggleUpvote={onToggleFeedbackUpvote}
          onUpdateStatus={onUpdateFeedbackStatus}
        />
      </section>

      {/* 6. Preview Controls (Only when browsing unauthenticated demo) */}
      {!isLiveAuthenticated && (
        <section className="rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--bg-card)]/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[var(--text-secondary)]">
            <UserCheck className="w-4 h-4 text-[var(--brand)] shrink-0" />
            <span>
              둘러보기 모드 권한 체험:{' '}
              <strong className="text-[var(--text-primary)]">
                {currentRole === 'admin' ? '크루장 (Admin)' : '일반 크루원 (Member)'}
              </strong>
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onToggleRolePreview}
              className="px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[var(--brand)] font-semibold text-[var(--text-primary)] cursor-pointer"
            >
              {currentRole === 'admin' ? '일반 크루원 시점으로 보기' : '크루장 시점으로 복귀'}
            </button>
            <button
              type="button"
              onClick={onOpenOnboardingPreview}
              className="px-3 py-1.5 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] font-bold cursor-pointer"
            >
              초대코드 온보딩 미리보기
            </button>
          </div>
        </section>
      )}

      {/* 7. App Version & Developer Info */}
      <footer className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)]/60 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <div className="flex items-center gap-2">
          <img
            src="/rcl-logo.png"
            alt="RCL"
            className="w-6 h-6 rounded-md shrink-0 object-contain"
          />
          <span className="font-semibold text-[var(--text-secondary)]">RideCrew League</span>
          <span className="num px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-color)] text-[11px] font-bold text-[var(--text-primary)]">
            {APP_VERSION}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-[var(--text-muted)]">Made by</span>
          <a
            href={APP_DEVELOPER_INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${APP_DEVELOPER} Instagram`}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-color)] hover:border-[#FC4C02] hover:text-[#FC4C02] text-[11px] font-bold text-[var(--text-primary)] transition-colors"
          >
            <span>{APP_DEVELOPER}</span>
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="w-3.5 h-3.5 shrink-0"
              fill="none"
            >
              <defs>
                <linearGradient id="rcl-ig-grad" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#FD5949" />
                  <stop offset="50%" stopColor="#D6249F" />
                  <stop offset="100%" stopColor="#285AEB" />
                </linearGradient>
              </defs>
              <rect
                x="2.2"
                y="2.2"
                width="19.6"
                height="19.6"
                rx="5.5"
                stroke="url(#rcl-ig-grad)"
                strokeWidth="2.1"
              />
              <circle cx="12" cy="12" r="4.3" stroke="url(#rcl-ig-grad)" strokeWidth="2.1" />
              <circle cx="17.4" cy="6.6" r="1.25" fill="url(#rcl-ig-grad)" />
            </svg>
          </a>
        </div>
      </footer>
    </div>
  );
}
