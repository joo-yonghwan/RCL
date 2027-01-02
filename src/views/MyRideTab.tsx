import { NoticeText } from '../components/NoticeText';
import { useEffect, useMemo, useState } from 'react';
import { formatLocalSyncTime } from '../utils/formatTime';
import { getKstCurrentYear, getKstTodayIso } from '../utils/kstDate';
import {
  Bike,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Instagram,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Type,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { FeedbackBoard } from '../components/FeedbackDrawer';
import { MeBadge } from '../components/MeBadge';
import { MetricInfoButton } from '../components/MetricInfoModal';
import type { LoginLogEntry } from '../lib/api';
import { PILOT_STRAVA_LIMIT } from '../data/mock2027Data';
import {
  LATEST_NOTICE,
  RCL_NOTICES,
  getNoticeDismissState,
  resetNoticeDismissal,
} from '../data/notices';
import { APP_DEVELOPER, APP_DEVELOPER_INSTAGRAM_URL, APP_VERSION } from '../version';
import { DEFAULT_FORCE_LOGOUT_NOTICE, type AppRuntimePolicy } from '../utils/appPolicy';
import type {
  BiometricHistoryEntry,
  FeedbackCategory,
  FeedbackItem,
  FeedbackStatus,
  GranFondoEvent,
  MobileFontSize,
  PendingApprovalUser,
  RiderProfile,
  SeasonYear,
  ThemeMode,
  UserRole,
  ViewMode,
} from '../types';

const GOAL_YEARS: SeasonYear[] = [2025, 2026, 2027];

interface YearGoalStats {
  distanceKm: number;
  elevationM: number;
  projectedYearEndKm: number;
  projectedYearEndElevM: number;
  eddingtonE: number;
  eddingtonNextDaysNeeded: number;
}

interface MyRideTabProps {
  currentUser: RiderProfile;
  currentRole: UserRole;
  seasonYear: SeasonYear;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  viewModeBannerDismissed: boolean;
  onResetViewModeBanner: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenGlossary: () => void;
  myStatsByYear: Record<SeasonYear, YearGoalStats>;
  isLiveAuthenticated: boolean;
  stravaConfigured: boolean;
  onToggleRolePreview: () => void;
  connectedStravaCount: number;
  onUpdateGoals: (year: SeasonYear, distanceKm: number, elevationM: number) => Promise<void> | void;
  onUpdatePrivateSettings: (payload: {
    weightKg: number | null;
    ftpWatts: number | null;
    maxHr: number | null;
    effectiveDate?: string;
    history?: BiometricHistoryEntry[];
    shareInCrew: boolean;
    shareWkg: boolean;
    autoPostStravaDescription?: boolean;
  }) => Promise<{ resynced: boolean } | void> | void;
  onManualSync: () => Promise<void> | void;
  onConnectStrava: () => Promise<void> | void;
  onDisconnectStrava: () => Promise<void> | void;
  pendingUsers: PendingApprovalUser[];
  onApproveUser: (uid: string) => Promise<void> | void;
  onRejectUser: (uid: string) => Promise<void> | void;
  onRefreshPendingUsers: () => Promise<void> | void;
  crewMembers: RiderProfile[];
  onRemoveCrewMember: (uid: string) => Promise<void> | void;
  registeredMeCount?: number;
  onOpenRegisteredMeCrew?: () => void;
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
  mobileFontSize: MobileFontSize;
  onChangeMobileFontSize: (size: MobileFontSize) => void;
  isStandaloneApp: boolean;
  homeShortcutOverviewDismissed: boolean;
  onTriggerHomeInstall: () => Promise<void> | void;
  onResetHomeShortcutBanner: () => void;
  appPolicy?: AppRuntimePolicy | null;
  onUpdateAppPolicy?: (payload: {
    minSupportedVersion: string;
    forceLogoutBefore: string;
    updateNotice: string;
  }) => Promise<void>;
  loginLogs?: LoginLogEntry[];
  onRefreshLoginLogs?: () => Promise<void> | void;
  reauthByUid?: Record<string, string>;
  granFondos?: GranFondoEvent[];
}

export function MyRideTab({
  currentUser,
  currentRole,
  seasonYear,
  viewMode,
  onChangeViewMode,
  viewModeBannerDismissed,
  onResetViewModeBanner,
  theme,
  onToggleTheme,
  onOpenGlossary,
  myStatsByYear,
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
  mobileFontSize,
  onChangeMobileFontSize,
  isStandaloneApp,
  homeShortcutOverviewDismissed,
  onTriggerHomeInstall,
  onResetHomeShortcutBanner,
  appPolicy,
  onUpdateAppPolicy,
  registeredMeCount = 0,
  onOpenRegisteredMeCrew,
  loginLogs = [],
  onRefreshLoginLogs,
  reauthByUid = {},
  granFondos = [],
}: MyRideTabProps) {
  const [policyMinVersion, setPolicyMinVersion] = useState(appPolicy?.minSupportedVersion || '');
  const [policyNotice, setPolicyNotice] = useState(appPolicy?.updateNotice || '');
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [refreshingLoginLogs, setRefreshingLoginLogs] = useState(false);

  const joinDateLabel = useMemo(() => {
    if (!currentUser.createdAt) return '미리보기';
    const dt = new Date(currentUser.createdAt);
    if (Number.isNaN(dt.getTime())) return String(currentUser.createdAt).slice(0, 10);
    const kst = new Date(dt.getTime() + 9 * 3600 * 1000);
    const y = kst.getUTCFullYear();
    const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
    const d = String(kst.getUTCDate()).padStart(2, '0');
    return `${y}.${m}.${d}`;
  }, [currentUser.createdAt]);

  useEffect(() => {
    setPolicyMinVersion(appPolicy?.minSupportedVersion || '');
    setPolicyNotice(appPolicy?.updateNotice || '');
  }, [appPolicy?.minSupportedVersion, appPolicy?.updateNotice]);

  const todayKst = useMemo(() => getKstTodayIso(), []);
  const currentCalendarYear = useMemo(() => getKstCurrentYear(), []);
  const homeTabName = viewMode === 'easy' ? '홈' : '오버뷰';

  const adminInsights = useMemo(() => {
    const nowMs = Date.now();
    const ms7d = 7 * 24 * 60 * 60 * 1000;
    const ms14d = 14 * 24 * 60 * 60 * 1000;

    // 1) Per-member activity from 7-week loginLogs
    const visits7dByUid = new Map<string, number>();
    const dur7dByUid = new Map<string, number>();
    const lastLoginMsByUid = new Map<string, number>();
    const active7dUids = new Set<string>();
    let totalVisits7d = 0;

    for (const log of loginLogs) {
      const ms = Date.parse(log.loginAt);
      if (!Number.isFinite(ms)) continue;
      const prevLast = lastLoginMsByUid.get(log.uid) ?? 0;
      if (ms > prevLast) lastLoginMsByUid.set(log.uid, ms);
      if (nowMs - ms <= ms7d) {
        totalVisits7d += 1;
        active7dUids.add(log.uid);
        visits7dByUid.set(log.uid, (visits7dByUid.get(log.uid) ?? 0) + 1);
        dur7dByUid.set(log.uid, (dur7dByUid.get(log.uid) ?? 0) + Math.max(0, log.durationSec || 0));
      }
    }

    const inactive14dNames: string[] = [];
    if (loginLogs.length > 0) {
      for (const m of crewMembers) {
        const lastMs = lastLoginMsByUid.get(m.uid) ?? 0;
        if (!lastMs || nowMs - lastMs >= ms14d) {
          inactive14dNames.push(m.name);
        }
      }
    }

    // 2) Crew relation counts (how many each member selected vs how many selected them)
    const registeredMeCountByUid = new Map<string, number>();
    for (const m of crewMembers) {
      if (!Array.isArray(m.selectedCrewUids)) continue;
      for (const targetUid of m.selectedCrewUids) {
        if (targetUid !== m.uid) {
          registeredMeCountByUid.set(targetUid, (registeredMeCountByUid.get(targetUid) ?? 0) + 1);
        }
      }
    }

    // 3) Feedback post counts per uid
    const feedbackCountByUid = new Map<string, number>();
    for (const fb of feedbackItems) {
      feedbackCountByUid.set(fb.uid, (feedbackCountByUid.get(fb.uid) ?? 0) + 1);
    }

    // 4) Upcoming GranFondo RSVP status
    const upcomingEvent =
      granFondos
        .filter((ev) => ev.approvalStatus !== 'pending' && ev.eventDate >= todayKst)
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate))[0] ?? null;
    const rsvpByUid = new Map<string, { attending: boolean }>();
    if (upcomingEvent) {
      for (const r of upcomingEvent.rsvps) {
        rsvpByUid.set(r.uid, { attending: r.attending });
      }
    }

    return {
      active7dCount: active7dUids.size,
      totalVisits7d,
      inactive14dNames,
      visits7dByUid,
      dur7dByUid,
      lastLoginMsByUid,
      registeredMeCountByUid,
      feedbackCountByUid,
      upcomingEvent,
      rsvpByUid,
      nowMs,
    };
  }, [crewMembers, feedbackItems, granFondos, loginLogs, todayKst]);

  const [goalYear, setGoalYear] = useState<SeasonYear>(seasonYear);
  const activeYearGoal = currentUser.goalsByYear?.[goalYear] ?? currentUser.goals2027;
  const activeYearStats = myStatsByYear[goalYear] ?? {
    distanceKm: currentUser.totals.distanceKm,
    elevationM: currentUser.totals.elevationM,
    projectedYearEndKm: currentUser.totals.projectedYearEndKm,
    projectedYearEndElevM: currentUser.totals.projectedYearEndElevM,
    eddingtonE: currentUser.rhythm.eddingtonE,
    eddingtonNextDaysNeeded: currentUser.rhythm.eddingtonNextDaysNeeded,
  };
  const isCompletedGoalYear = goalYear < currentCalendarYear;

  const [goalKm, setGoalKm] = useState<string>(String(activeYearGoal.distanceKm));
  const [goalElev, setGoalElev] = useState<string>(String(activeYearGoal.elevationM));
  const [savingGoals, setSavingGoals] = useState(false);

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
  const [autoPostStravaDesc, setAutoPostStravaDesc] = useState(
    currentUser.autoPostStravaDescription !== false
  );
  const [stravaDescPreviewOpen, setStravaDescPreviewOpen] = useState(false);
  const [stravaPreviewMode, setStravaPreviewMode] = useState<ViewMode>(viewMode);
  const [savingPrivate, setSavingPrivate] = useState(false);

  useEffect(() => {
    setStravaPreviewMode(viewMode);
  }, [viewMode]);

  // Collapsible dated biometric history state (Option 1)
  const [historyOpen, setHistoryOpen] = useState(false);
  const [newHistDate, setNewHistDate] = useState<string>(todayKst);
  const [newHistWeight, setNewHistWeight] = useState<string>('');
  const [newHistFtp, setNewHistFtp] = useState<string>('');

  // Notice archive state: newest notice expanded by default, older notices collapsed
  const [expandedNoticeIds, setExpandedNoticeIds] = useState<Record<string, boolean>>(() =>
    LATEST_NOTICE ? { [LATEST_NOTICE.id]: true } : {}
  );
  const [latestNoticeDismissState, setLatestNoticeDismissState] = useState<
    'visible' | 'today' | 'forever'
  >(() => (LATEST_NOTICE ? getNoticeDismissState(LATEST_NOTICE.id) : 'visible'));
  const [newHistMaxHr, setNewHistMaxHr] = useState<string>('');

  const [savedNotice, setSavedNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [refreshingPending, setRefreshingPending] = useState(false);

  useEffect(() => {
    setGoalYear(seasonYear);
  }, [seasonYear]);

  useEffect(() => {
    if (viewMode === 'easy') {
      setHistoryOpen(false);
    }
  }, [viewMode]);

  useEffect(() => {
    const g = currentUser.goalsByYear?.[goalYear] ?? currentUser.goals2027;
    setGoalKm(String(g.distanceKm));
    setGoalElev(String(g.elevationM));
  }, [currentUser.uid, goalYear, currentUser.goalsByYear, currentUser.goals2027]);

  useEffect(() => {
    setWeightKg(currentUser.privateSettings.weightKg?.toString() ?? '');
    setFtpWatts(currentUser.privateSettings.ftpWatts?.toString() ?? '');
    setMaxHr(currentUser.privateSettings.maxHr?.toString() ?? '');
    setShareInCrew(currentUser.shareInCrew);
    setShareWkg(currentUser.shareWkg);
    setAutoPostStravaDesc(currentUser.autoPostStravaDescription !== false);
  }, [
    currentUser.uid,
    currentUser.privateSettings.weightKg,
    currentUser.privateSettings.ftpWatts,
    currentUser.privateSettings.maxHr,
    currentUser.shareInCrew,
    currentUser.shareWkg,
    currentUser.autoPostStravaDescription,
  ]);

  const sortedHistoryDesc = useMemo(() => {
    const raw = currentUser.privateSettings.history ?? [];
    return [...raw].sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
  }, [currentUser.privateSettings.history]);

  const parsedGoalKm = Number(goalKm) || 0;
  const parsedGoalElev = Number(goalElev) || 0;
  const distPct = Math.round((activeYearStats.distanceKm / Math.max(1, parsedGoalKm)) * 100);
  const elevPct = Math.round((activeYearStats.elevationM / Math.max(1, parsedGoalElev)) * 100);

  const showNotice = (msg: string) => {
    setErrorNotice('');
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 3600);
  };

  const showError = (err: unknown) => {
    setSavedNotice('');
    setErrorNotice(err instanceof Error ? err.message : String(err));
  };

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGoals(true);
    try {
      await onUpdateGoals(
        goalYear,
        Math.max(100, Math.round(Number(goalKm) || 5000)),
        Math.max(100, Math.round(Number(goalElev) || 50000))
      );
      showNotice(`${goalYear}년 연간 목표가 독립 저장되었습니다.`);
    } catch (err) {
      showError(err);
    } finally {
      setSavingGoals(false);
    }
  };

  const handleSavePrivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrivate(true);
    try {
      const res = await onUpdatePrivateSettings({
        weightKg: weightKg ? Number(weightKg) : null,
        ftpWatts: ftpWatts ? Number(ftpWatts) : null,
        maxHr: maxHr ? Number(maxHr) : null,
        effectiveDate: todayKst,
        shareInCrew,
        shareWkg,
        autoPostStravaDescription: autoPostStravaDesc,
      });
      if (res && res.resynced) {
        showNotice('신체·센서 설정 저장 및 날짜별 W/kg·IF 재집계가 완료되었습니다!');
      } else {
        showNotice('신체·센서 및 공유 설정이 안전하게 저장되었습니다.');
      }
    } catch (err) {
      showError(err);
    } finally {
      setSavingPrivate(false);
    }
  };

  const handleAddHistoryEntry = async () => {
    const cleanDate = newHistDate.trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      showError('올바른 기준 날짜(YYYY-MM-DD)를 선택해 주세요.');
      return;
    }
    const w = newHistWeight.trim() ? Number(newHistWeight) : null;
    const f = newHistFtp.trim() ? Number(newHistFtp) : null;
    const h = newHistMaxHr.trim() ? Number(newHistMaxHr) : null;
    if (w === null && f === null && h === null) {
      showError('체중, FTP, 최대심박 중 최소 1개 이상 입력해 주세요.');
      return;
    }
    setSavingPrivate(true);
    try {
      const existing = currentUser.privateSettings.history ?? [];
      const map = new Map<string, BiometricHistoryEntry>();
      existing.forEach((item) => map.set(item.effectiveDate, item));
      map.set(cleanDate, {
        effectiveDate: cleanDate,
        weightKg: w,
        ftpWatts: f,
        maxHr: h,
      });
      const nextHistory = [...map.values()].sort((a, b) =>
        a.effectiveDate.localeCompare(b.effectiveDate)
      );
      const latestW =
        [...nextHistory].reverse().find((x) => x.weightKg !== null)?.weightKg ??
        (weightKg ? Number(weightKg) : null);
      const latestF =
        [...nextHistory].reverse().find((x) => x.ftpWatts !== null)?.ftpWatts ??
        (ftpWatts ? Number(ftpWatts) : null);
      const latestH =
        [...nextHistory].reverse().find((x) => x.maxHr !== null)?.maxHr ??
        (maxHr ? Number(maxHr) : null);
      const res = await onUpdatePrivateSettings({
        weightKg: latestW,
        ftpWatts: latestF,
        maxHr: latestH,
        history: nextHistory,
        shareInCrew,
        shareWkg,
        autoPostStravaDescription: autoPostStravaDesc,
      });
      setNewHistWeight('');
      setNewHistFtp('');
      setNewHistMaxHr('');
      showNotice(
        res && res.resynced
          ? `${cleanDate} 이력 추가 및 과거 기록 재집계가 완료되었습니다!`
          : `${cleanDate} 날짜별 이력이 저장되었습니다.`
      );
    } catch (err) {
      showError(err);
    } finally {
      setSavingPrivate(false);
    }
  };

  const handleDeleteHistoryEntry = async (targetDate: string) => {
    setSavingPrivate(true);
    try {
      const nextHistory = (currentUser.privateSettings.history ?? []).filter(
        (item) => item.effectiveDate !== targetDate
      );
      const latestW =
        [...nextHistory].reverse().find((x) => x.weightKg !== null)?.weightKg ?? null;
      const latestF =
        [...nextHistory].reverse().find((x) => x.ftpWatts !== null)?.ftpWatts ?? null;
      const latestH =
        [...nextHistory].reverse().find((x) => x.maxHr !== null)?.maxHr ?? null;
      const res = await onUpdatePrivateSettings({
        weightKg: latestW,
        ftpWatts: latestF,
        maxHr: latestH,
        history: nextHistory,
        shareInCrew,
        shareWkg,
        autoPostStravaDescription: autoPostStravaDesc,
      });
      showNotice(
        res && res.resynced
          ? `${targetDate} 이력 삭제 및 기록 재집계가 완료되었습니다.`
          : `${targetDate} 이력이 삭제되었습니다.`
      );
    } catch (err) {
      showError(err);
    } finally {
      setSavingPrivate(false);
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
            <div className="text-xs num">
              <div className="text-[10px] text-[var(--text-muted)]">RCL 가입일</div>
              <div className="font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                {joinDateLabel}
              </div>
            </div>

            {signedInUser && onEnterPreview && (
              <button
                type="button"
                onClick={onEnterPreview}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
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

      {/* 1. Display & App Preferences (화면 보기 모드 · 테마 · 모바일 글꼴 · 홈 화면 바로가기 통합) */}
      <section className="rounded-2xl border border-[#FC4C02]/30 bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
              화면 · 앱 표시 설정
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              보기 모드, 테마, 모바일 글꼴 크기와 앱 바로가기를 한곳에서 설정합니다
            </p>
          </div>
        </div>

        {/* 1-1. View Mode */}
        <div className="pt-3 border-t border-[var(--border-color)]/70 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                화면 보기 모드 (간편 / 상세)
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {viewMode === 'easy'
                  ? '간편 보기: 핵심 숫자·응원 메시지·크루 순위를 쉬운 카드 형태로 가볍게 보여드립니다.'
                  : '상세 보기: 파워(NP·IF·VI·CTL/TSB), 심박 강도, DNA 6축 등 모든 전문 분석 차트를 보여드립니다.'}
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label="화면 보기 모드"
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-color)] self-stretch sm:self-auto shrink-0"
            >
              {(
                [
                  { id: 'easy', label: '간편 보기' },
                  { id: 'detailed', label: '상세 보기' },
                ] as const
              ).map((opt) => {
                const active = viewMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChangeViewMode(opt.id)}
                    className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#FC4C02] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
            <span>
              상단 [간편 | 상세] 스위치로 언제든 바꿀 수 있으며, 스트라바 자동 업로드 요약 문구도 선택한 모드에 맞춰 자동 연동됩니다.
            </span>
            {viewModeBannerDismissed && (
              <button
                type="button"
                onClick={() => {
                  onResetViewModeBanner();
                  showNotice(`${homeTabName} 상단의 모드 상태 안내 배너가 다시 펼쳐집니다.`);
                }}
                className="px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
              >
                상단 모드 안내 펼치기
              </button>
            )}
          </div>
        </div>

        {/* 1-2. Theme (Light / Dark) */}
        <div className="pt-3 border-t border-[var(--border-color)]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-primary)] shrink-0 mt-0.5">
              {theme === 'dark' ? (
                <Moon className="w-4 h-4 text-amber-400" />
              ) : (
                <Sun className="w-4 h-4 text-[#FC4C02]" />
              )}
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                화면 테마 (라이트 / 다크)
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                현재 기기(모바일/PC)에 맞춰 밝은 화면 또는 어두운 화면으로 전환합니다.
              </p>
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label="화면 테마"
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-color)] self-stretch sm:self-auto shrink-0"
          >
            {(
              [
                { id: 'light', label: '라이트', icon: Sun },
                { id: 'dark', label: '다크', icon: Moon },
              ] as const
            ).map((opt) => {
              const active = theme === opt.id;
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    if (!active) onToggleTheme();
                  }}
                  className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#FC4C02] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 1-3. Mobile-only Font Size */}
        <div className="pt-3 border-t border-[var(--border-color)]/70 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-[var(--bg-subtle)] text-[var(--brand)] shrink-0 mt-0.5">
                <Type className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  모바일 화면 글꼴 크기
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  모바일 화면 전용 설정입니다 (PC·태블릿 화면에는 적용되지 않습니다).
                </p>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="모바일 화면 글꼴 크기"
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-color)] self-stretch sm:self-auto shrink-0"
            >
              {(
                [
                  { id: 'small', label: '작게 (기본)' },
                  { id: 'large', label: '크게' },
                ] as const
              ).map((opt) => {
                const active = mobileFontSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChangeMobileFontSize(opt.id)}
                    className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#FC4C02] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-page)]/70 border border-[var(--border-color)] px-3.5 py-2 text-xs text-[var(--text-secondary)] leading-relaxed">
            <span className="font-bold text-[var(--text-primary)]">미리보기:</span> 오늘도 안전한 라이딩 되세요! {seasonYear} 시즌 누적 거리 · 획득고도
          </div>
        </div>

        {/* 1-4. Mobile Home Screen Shortcut */}
        <div className="pt-3 border-t border-[var(--border-color)]/70 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-[var(--bg-subtle)] text-[var(--brand)] shrink-0 mt-0.5">
                <Smartphone className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  홈 화면에 바로가기 추가
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  모바일 바탕화면에 RCL 앱 아이콘을 추가해 한 번에 실행할 수 있습니다. (모바일 전용 · PC 제외)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isStandaloneApp ? (
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold whitespace-nowrap">
                  <Check className="w-3.5 h-3.5" />
                  홈 화면 앱으로 실행 중
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    Promise.resolve(onTriggerHomeInstall()).catch(() => {});
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-xs font-extrabold whitespace-nowrap cursor-pointer shadow-xs transition-colors"
                >
                  홈 화면에 추가
                </button>
              )}
            </div>
          </div>

          {!isStandaloneApp && homeShortcutOverviewDismissed && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <span>{homeTabName} 상단의 바로가기 추가 안내는 닫힌 상태입니다.</span>
              <button
                type="button"
                onClick={() => {
                  onResetHomeShortcutBanner();
                  showNotice(`${homeTabName} 상단의 홈 화면 추가 안내가 다시 표시됩니다.`);
                }}
                className="px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
              >
                {homeTabName} 안내 다시 보이기
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 1. My Annual Goals (Per-Year Independent Storage + Inline Year Tabs) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleSaveGoals}
          className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Target className="w-4 h-4 text-[#FC4C02] shrink-0" />
                <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                  내 {goalYear} 연간 목표 {isCompletedGoalYear ? '(시즌 결산)' : '& 페이스 예상'}
                </h3>
                <MetricInfoButton metricId="paceForecast" onSelect={onSelectMetricInfo} />
              </div>
              <span className="num text-xs font-bold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] shrink-0">
                E = {activeYearStats.eddingtonE}
              </span>
            </div>

            {/* In-card Year Switcher (independent from global header) */}
            <div
              role="tablist"
              aria-label="연간 목표 연도 선택"
              className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-color)]"
            >
              {GOAL_YEARS.map((yr) => {
                const active = yr === goalYear;
                const savedMark = Boolean(currentUser.hasSavedGoalsByYear?.[yr]);
                return (
                  <button
                    key={yr}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setGoalYear(yr)}
                    className={`num px-2.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1 ${
                      active
                        ? 'bg-[#FC4C02] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{yr}년</span>
                    {savedMark && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          active ? 'bg-white' : 'bg-emerald-500'
                        }`}
                        title="저장됨"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">목표 거리 (km)</span>
                <span className="num font-bold text-[var(--text-primary)]">
                  {activeYearStats.distanceKm.toLocaleString()} / {parsedGoalKm.toLocaleString()} km ({distPct}%)
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#FC4C02]"
                  style={{ width: `${Math.min(100, distPct)}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <span>
                  {isCompletedGoalYear ? (
                    <>
                      최종 시즌 결산:{' '}
                      <strong className="num text-[var(--text-primary)]">
                        {activeYearStats.distanceKm.toLocaleString()} km
                      </strong>{' '}
                      ({distPct >= 100 ? '달성 🎉' : `${distPct}%`})
                    </>
                  ) : (
                    <>
                      현재 페이스 연말 예상:{' '}
                      <strong className="num text-[var(--text-primary)]">
                        {activeYearStats.projectedYearEndKm.toLocaleString()} km
                      </strong>
                    </>
                  )}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={100}
                  max={100000}
                  step={1}
                  value={goalKm}
                  onChange={(e) => setGoalKm(e.target.value)}
                  aria-label={`${goalYear}년 연간 목표 거리`}
                  className="num w-24 px-2 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-right text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">목표 획득고도 (m)</span>
                <span className="num font-bold text-[var(--text-primary)]">
                  {activeYearStats.elevationM.toLocaleString()} / {parsedGoalElev.toLocaleString()} m ({elevPct}%)
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-500"
                  style={{ width: `${Math.min(100, elevPct)}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <span>
                  {isCompletedGoalYear ? (
                    <>
                      최종 시즌 결산:{' '}
                      <strong className="num text-[var(--text-primary)]">
                        ↑{activeYearStats.elevationM.toLocaleString()} m
                      </strong>{' '}
                      ({elevPct >= 100 ? '달성 🎉' : `${elevPct}%`})
                    </>
                  ) : (
                    <>
                      현재 페이스 연말 예상:{' '}
                      <strong className="num text-[var(--text-primary)]">
                        {activeYearStats.projectedYearEndElevM.toLocaleString()} m
                      </strong>
                    </>
                  )}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={100}
                  max={1000000}
                  step={1}
                  value={goalElev}
                  onChange={(e) => setGoalElev(e.target.value)}
                  aria-label={`${goalYear}년 연간 목표 획득고도`}
                  className="num w-24 px-2 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-right text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>
          </div>

          {goalYear === 2027 && used2026GoalDefault ? (
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              ※ 아직 2027년 목표를 저장하지 않아 <strong className="text-[var(--text-secondary)]">2026년 기록</strong>을 기본 목표로 채워두었습니다. 원하는 목표로 수정 후 저장해 보세요!
            </p>
          ) : !currentUser.hasSavedGoalsByYear?.[goalYear] ? (
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              ※ {goalYear}년 목표는 연도별로 독립 저장됩니다. 원하는 수치를 입력해 저장해 보세요.
            </p>
          ) : null}

          <div className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2">
            {isCompletedGoalYear ? (
              <span>
                🏁 {goalYear} 시즌 최종 에딩턴 수:{' '}
                <strong className="num text-[var(--brand)]">E = {activeYearStats.eddingtonE}</strong>{' '}
                (하루 {activeYearStats.eddingtonE}km 이상 × {activeYearStats.eddingtonE}일)
              </span>
            ) : (
              <span>
                🎯 다음 에딩턴 미션: <strong>{activeYearStats.eddingtonE + 1}km 이상</strong>{' '}
                <strong className="text-[var(--brand)]">
                  {activeYearStats.eddingtonNextDaysNeeded}일
                </strong>{' '}
                추가 달성 시 E={activeYearStats.eddingtonE + 1}
              </span>
            )}
            <MetricInfoButton metricId="eddington" onSelect={onSelectMetricInfo} />
          </div>

          <button
            type="submit"
            disabled={savingGoals}
            className="w-full py-2 rounded-xl bg-[var(--text-primary)] text-[var(--bg-card)] text-xs font-bold hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            {savingGoals ? '저장 중...' : `${goalYear}년 목표 저장`}
          </button>
        </form>

        {/* 2. Private Biometric & Sensor Settings (Dated History Option 1) */}
        <form
          onSubmit={handleSavePrivate}
          className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Lock className="w-4 h-4 text-emerald-500 shrink-0" />
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                개인 신체·센서 & 공유 설정
              </h3>
            </div>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 whitespace-nowrap shrink-0">
              체중 비공개 격리
            </span>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  FTP (W)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={50}
                  max={600}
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
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={100}
                  max={240}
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
                  inputMode="decimal"
                  step="0.1"
                  min={20}
                  max={250}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="68"
                  className="num w-full px-2.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--text-muted)]">
              <span>
                저장 시 <strong className="num text-[var(--text-secondary)]">{todayKst}</strong> 기준 이력으로 기록되어 과거 활동의 W/kg·IF 왜곡을 방지합니다.
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {!ftpWatts && currentUser.privateSettings.stravaProfileFtpWatts && (
                  <button
                    type="button"
                    onClick={() =>
                      setFtpWatts(String(currentUser.privateSettings.stravaProfileFtpWatts))
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] font-bold cursor-pointer whitespace-nowrap"
                  >
                    Strava FTP({currentUser.privateSettings.stravaProfileFtpWatts}W) 불러오기
                  </button>
                )}
                {ftpWatts &&
                  currentUser.privateSettings.stravaProfileFtpWatts &&
                  Number(ftpWatts) === currentUser.privateSettings.stravaProfileFtpWatts && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                      Strava FTP({currentUser.privateSettings.stravaProfileFtpWatts}W) 자동 연동
                    </span>
                  )}
                {!weightKg && currentUser.privateSettings.stravaProfileWeightKg && (
                  <button
                    type="button"
                    onClick={() =>
                      setWeightKg(String(currentUser.privateSettings.stravaProfileWeightKg))
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] font-bold cursor-pointer whitespace-nowrap"
                  >
                    Strava 체중({currentUser.privateSettings.stravaProfileWeightKg}kg) 불러오기
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Collapsible Dated Biometric History Drawer (Option 1) */}
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/50 overflow-hidden">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              aria-expanded={historyOpen}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#FC4C02]" />
                <span>
                  {viewMode === 'easy'
                    ? historyOpen
                      ? '고급 신체·센서 이력 접기'
                      : '고급 신체·센서 이력 펼치기'
                    : '날짜별 변화 이력 관리'}
                </span>
                <span className="num px-1.5 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-color)] text-[10px] text-[var(--text-muted)]">
                  {sortedHistoryDesc.length}건
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[var(--text-muted)] transition-transform ${
                  historyOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {historyOpen && (
              <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-[var(--border-color)]">
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  과거 시즌(2025·2026)의 체중·FTP·최대심박을 날짜별로 입력해 두면, 각 라이딩 날짜 시점의 수치로 W/kg · IF · 심박존이 자동 재계산됩니다.
                </p>

                {sortedHistoryDesc.length > 0 ? (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                    {sortedHistoryDesc.map((entry) => (
                      <div
                        key={entry.effectiveDate}
                        className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0 num">
                          <span className="font-extrabold text-[var(--text-primary)]">
                            {entry.effectiveDate}
                          </span>
                          <span className="text-[var(--text-secondary)]">
                            체중 <strong>{entry.weightKg !== null ? `${entry.weightKg}kg` : '—'}</strong>
                          </span>
                          <span className="text-[var(--text-secondary)]">
                            FTP <strong>{entry.ftpWatts !== null ? `${entry.ftpWatts}W` : '—'}</strong>
                          </span>
                          <span className="text-[var(--text-secondary)]">
                            HR <strong>{entry.maxHr !== null ? `${entry.maxHr}` : '—'}</strong>
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={savingPrivate}
                          onClick={() => handleDeleteHistoryEntry(entry.effectiveDate)}
                          aria-label={`${entry.effectiveDate} 이력 삭제`}
                          className="p-1 rounded-md text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0 disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-[var(--text-muted)] py-1">
                    아직 저장된 날짜별 이력이 없습니다. 위 수치를 저장하거나 아래에서 과거 이력을 추가해 보세요.
                  </div>
                )}

                {/* Inline Past-Date History Add Row */}
                <div className="pt-2 border-t border-[var(--border-color)]/70 space-y-2">
                  <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                    과거 날짜 이력 추가 · 수정
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
                    <input
                      type="date"
                      max={todayKst}
                      value={newHistDate}
                      onChange={(e) => setNewHistDate(e.target.value)}
                      aria-label="기준 날짜"
                      className="num px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)]"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min={20}
                      max={250}
                      placeholder="체중(kg)"
                      value={newHistWeight}
                      onChange={(e) => setNewHistWeight(e.target.value)}
                      aria-label="이력 체중"
                      className="num px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)]"
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      min={50}
                      max={600}
                      placeholder="FTP(W)"
                      value={newHistFtp}
                      onChange={(e) => setNewHistFtp(e.target.value)}
                      aria-label="이력 FTP"
                      className="num px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)]"
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      min={100}
                      max={240}
                      placeholder="최대심박"
                      value={newHistMaxHr}
                      onChange={(e) => setNewHistMaxHr(e.target.value)}
                      aria-label="이력 최대심박"
                      className="num px-2 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingPrivate}
                    onClick={handleAddHistoryEntry}
                    className="w-full inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-[#FC4C02]/40 bg-[var(--brand-soft)]/60 hover:bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{savingPrivate ? '반영 및 재집계 중...' : '이력 추가 및 기록 재반영'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-subtle)] cursor-pointer">
              <div>
                <div className="font-semibold text-[var(--text-primary)]">크루 대시보드 통계 공유</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  끄면 다른 크루원의 비교·리더보드에서 내 기록이 숨겨집니다 (내 화면에서는 그대로 확인 가능)
                </div>
              </div>
              <input
                type="checkbox"
                checked={shareInCrew}
                onChange={(e) => setShareInCrew(e.target.checked)}
                className="w-4 h-4 accent-[#FC4C02]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]/70">
              <div className="flex items-center gap-2 min-w-0 text-[11px] sm:text-xs text-[var(--text-secondary)]">
                <Users className="w-3.5 h-3.5 text-[#FC4C02] shrink-0" />
                {registeredMeCount > 0 ? (
                  <span className="leading-snug">
                    현재 <strong className="text-[var(--text-primary)]">{registeredMeCount}명의 크루원</strong>이 나를 '내 크루'로 등록해 함께 보고 있어요.
                  </span>
                ) : (
                  <span className="text-[var(--text-muted)] leading-snug">
                    아직 나를 '내 크루'로 등록한 크루원이 없어요.
                  </span>
                )}
              </div>
              {registeredMeCount > 0 && onOpenRegisteredMeCrew && (
                <button
                  type="button"
                  onClick={onOpenRegisteredMeCrew}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--brand-soft)]/70 hover:bg-[var(--brand-soft)] text-[var(--brand)] border border-[#FC4C02]/30 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <span>내 크루에서 보기 →</span>
                </button>
              )}
            </div>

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

            <div className="rounded-xl bg-[var(--bg-subtle)] overflow-hidden">
              <label className="flex items-center justify-between gap-2 p-2.5 cursor-pointer">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[var(--text-primary)]">
                      스트라바 활동 설명에 RCL 요약 자동 추가
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] whitespace-nowrap">
                      {viewMode === 'easy'
                        ? '간편 보기 연동 · 쉬운 요약'
                        : '상세 보기 연동 · 전문 지표'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                    선택한 <strong>화면 보기 모드(간편/상세)</strong>에 맞춰 쉬운 일상어 요약 또는 전문 지표 요약이 자동 연동됩니다 · 체중·W/kg·FTP 미포함 · 중복 방지 적용
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoPostStravaDesc}
                  onChange={(e) => setAutoPostStravaDesc(e.target.checked)}
                  className="w-4 h-4 accent-[#FC4C02] shrink-0"
                />
              </label>
              <div className="px-2.5 pb-2.5">
                <button
                  type="button"
                  onClick={() => setStravaDescPreviewOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand)] hover:underline cursor-pointer"
                >
                  <span>{stravaDescPreviewOpen ? '요약 문구 미리보기 닫기' : '요약 문구 미리보기'}</span>
                </button>
                {stravaDescPreviewOpen && (
                  <div className="mt-2 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-card)] p-0.5 border border-[var(--border-color)] text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => setStravaPreviewMode('easy')}
                          className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                            stravaPreviewMode === 'easy'
                              ? 'bg-[#FC4C02] text-white'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          간편 보기 문구{viewMode === 'easy' ? ' (적용 중)' : ''}
                        </button>
                        <button
                          type="button"
                          onClick={() => setStravaPreviewMode('detailed')}
                          className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                            stravaPreviewMode === 'detailed'
                              ? 'bg-[#FC4C02] text-white'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          상세 보기 문구{viewMode === 'detailed' ? ' (적용 중)' : ''}
                        </button>
                      </div>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        상단 [간편 | 상세] 전환 시 다음 업로드부터 자동 반영
                      </span>
                    </div>
                    <pre className="p-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-[11px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap break-words font-sans">
                      {stravaPreviewMode === 'easy'
                        ? `──────────────
🏁 ${seasonYear}년 시즌 현황
📊 올해 누적: 1,240km (목표 21%) · 오르막 ↑14,800m
🎯 연말 목표 신호등: 🟢 순항 중 (달성 확률 72%)
🔥 오늘 코스는: 오르막 보통(12.4m/km) · 쉬어감 14% · 밸런스형 주행
⚡ 오늘 컨디션: 기분 좋은 중강도 페이스 · 심폐 효율 평소보다 상승 ▲
🍖 태운 칼로리: 1,620kcal (🍲 국밥 2.5그릇 · 🍗 치킨 0.9마리)
📈 최근 흐름: 최근 4주 라이딩 상승세 🔥
🚴 RCL · RideCrew League ${seasonYear} (베타)
👉 https://rcl2027.cloud.run`
                        : `──────────────
🏁 ${seasonYear}년 시즌 현황
📊 시즌 누적: 1,240km (21%) · ↑14,800m (21%)
🎯 성공 가능성: 거리 72% · 고도 65% · 에딩턴 E58
🔥 오늘 성향: 업힐밀도 12.4m/km · 휴식 14% · VI 1.09 (밸런스형)
⚡ 퍼포먼스: IF 0.82 (템포) · EF 1.48 (효율 상승 ▲)
🍖 소모 에너지: 1,620kcal (🍲 국밥 2.5그릇 · 🍗 치킨 0.9마리)
📈 모멘텀: 최근 4주 1.24x (급상승)
🚴 RCL · RideCrew League ${seasonYear}
👉 https://rcl2027.cloud.run`}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPrivate}
            className="w-full py-2 rounded-xl bg-[var(--text-primary)] text-[var(--bg-card)] text-xs font-bold hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            {savingPrivate ? '저장 및 기록 재집계 중...' : '설정 저장'}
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
                {currentUser.stravaConnected ? '연결됨' : '미연결'}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              2025~2027년 로드+실내 활동(비공개 포함) 요약만 집계하며 GPS 경로 원본은 저장하지 않습니다 · 캐시 TTL 7일{' '}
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
                      showNotice('2025~2027년 Strava 요약 집계를 최신화했습니다.');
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

      {/* 4. Glossary (지표 사전 — 모바일 상단 헤더에서 설정으로 통합) */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-blue-500/12 text-[var(--accent-blue)] shrink-0 mt-0.5">
              <BookOpen className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                RCL 지표 사전
              </h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                꾸준왕(E), 목표 신호등, 국밥·치킨 환산부터 파워(NP·IF·VI·CTL/TSB)·심박·EF까지 모든 지표의 의미와 계산식을 한눈에 찾아볼 수 있습니다. (PC에서는 상단 아이콘으로도 바로 열 수 있습니다)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenGlossary}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 border border-[var(--border-color)] text-xs font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
            <span>지표 사전 열기</span>
          </button>
        </div>
      </section>

      {/* 5. Crew App Feedback Board (inline) */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
            RCL 개선 요청 & 칭찬하기
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            <NoticeText text="개선 아이디어나 응원·칭찬 한마디를 남겨주세요 (PC에서는 화면 상단 {FEEDBACK_ICON} 아이콘으로도 바로 열 수 있습니다)" />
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

      {/* 6. Notice Archive (Newest expanded by default, older collapsed, dated) */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-[#FC4C02]/15 text-[#FC4C02] shrink-0">
              <Megaphone className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                공지사항 ({RCL_NOTICES.length})
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                최신 공지는 펼쳐져 있으며, 이전 공지는 날짜를 눌러 확인할 수 있습니다
              </p>
            </div>
          </div>
          {LATEST_NOTICE && latestNoticeDismissState !== 'visible' && (
            <button
              type="button"
              onClick={() => {
                if (!LATEST_NOTICE) return;
                resetNoticeDismissal(LATEST_NOTICE.id);
                setLatestNoticeDismissState('visible');
                setSavedNotice('다음 접속부터 공지 팝업이 다시 표시됩니다.');
                window.setTimeout(() => setSavedNotice(''), 2600);
              }}
              className="px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
            >
              {latestNoticeDismissState === 'forever' ? '팝업 숨김 해제' : '오늘 숨김 해제'}
            </button>
          )}
        </div>

        <div className="space-y-2">
          {RCL_NOTICES.map((notice, idx) => {
            const isLatest = idx === 0;
            const isOpen = !!expandedNoticeIds[notice.id];
            return (
              <div
                key={notice.id}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setExpandedNoticeIds((prev) => ({ ...prev, [notice.id]: !prev[notice.id] }))
                  }
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-subtle)]/70 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="num text-[11px] font-bold text-[var(--text-muted)] shrink-0">
                      {notice.date.replace(/-/g, '.')}
                    </span>
                    {isLatest && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#FC4C02]/15 text-[#FC4C02] text-[10px] font-extrabold shrink-0">
                        최신
                      </span>
                    )}
                    <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                      {notice.title}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[var(--border-color)]/70 space-y-2 text-xs sm:text-[13px] leading-relaxed text-[var(--text-secondary)]">
                    {notice.paragraphs.map((p, pIdx) => (
                      <p
                        key={pIdx}
                        className={
                          pIdx >= notice.paragraphs.length - 2
                            ? 'text-[var(--text-primary)] font-medium'
                            : undefined
                        }
                      >
                        <NoticeText text={p} />
                      </p>
                    ))}
                    <div className="pt-2 border-t border-dashed border-[var(--border-color)] text-right text-[11px] font-bold text-[var(--text-primary)]">
                      {notice.signature}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 7. Admin Only: Pending Member Approvals & Pilot Capacity */}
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
                const autoSummaryOn = m.autoPostStravaDescription !== false;
                const syncTimeText =
                  m.stravaConnected && m.lastSyncedAt && m.lastSyncedAt !== '미연동'
                    ? formatLocalSyncTime(m.lastSyncedAt)
                    : '미동기화';
                const reauthReason = reauthByUid[m.uid] || '';
                const visits7d = adminInsights.visits7dByUid.get(m.uid) ?? 0;
                const dur7dSec = adminInsights.dur7dByUid.get(m.uid) ?? 0;
                const dur7dMin = Math.round(dur7dSec / 60);
                const lastLoginMs = adminInsights.lastLoginMsByUid.get(m.uid) ?? 0;
                const daysAgo = lastLoginMs
                  ? Math.max(0, Math.floor((adminInsights.nowMs - lastLoginMs) / 86400000))
                  : null;
                const lastLoginLabel =
                  daysAgo === null ? '기록 없음' : daysAgo === 0 ? '오늘' : `${daysAgo}일 전`;
                const selectedCrewCnt = Array.isArray(m.selectedCrewUids)
                  ? m.selectedCrewUids.length
                  : 0;
                const regMeCnt = adminInsights.registeredMeCountByUid.get(m.uid) ?? 0;
                const fbCnt = adminInsights.feedbackCountByUid.get(m.uid) ?? 0;
                const rsvpInfo = adminInsights.upcomingEvent
                  ? adminInsights.rsvpByUid.get(m.uid)
                  : undefined;
                const rsvpLabel = !adminInsights.upcomingEvent
                  ? '예정 대회 없음'
                  : rsvpInfo
                    ? rsvpInfo.attending
                      ? '대회 참가 확정'
                      : '대회 미참석'
                    : '대회 미응답';

                return (
                  <div
                    key={m.uid}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 px-3 py-2.5 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: m.color }}
                        />
                        <span className="font-bold text-[var(--text-primary)] truncate">
                          {m.name}
                        </span>
                        {m.role === 'admin' && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-muted)] shrink-0">
                            크루장
                          </span>
                        )}
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold whitespace-nowrap shrink-0 ${
                            m.stravaConnected
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-color)]'
                          }`}
                        >
                          {m.stravaConnected ? 'Strava 연동' : 'Strava 미연동'}
                        </span>
                        {m.stravaConnected && (
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold whitespace-nowrap shrink-0 ${
                              autoSummaryOn
                                ? 'bg-[var(--brand-soft)]/70 text-[var(--brand)] border-[#FC4C02]/30'
                                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-color)]'
                            }`}
                          >
                            {autoSummaryOn ? '자동요약 ON' : '자동요약 OFF'}
                          </span>
                        )}
                        {reauthReason && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded border font-bold whitespace-nowrap shrink-0 bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/35">
                            재인증 필요 ({reauthReason})
                          </span>
                        )}
                        {isSelf && <MeBadge />}
                      </div>

                      <div className="text-[11px] text-[var(--text-muted)] pl-4 space-y-0.5 leading-snug tabular-nums">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          {m.stravaConnected && (
                            <>
                              <span>마지막 동기화: {syncTimeText}</span>
                              <span>·</span>
                            </>
                          )}
                          <span>
                            최근 7일 {visits7d}회 ({dur7dSec > 0 ? `${dur7dMin}분` : '0분'})
                          </span>
                          <span>·</span>
                          <span>
                            최종 접속{' '}
                            <span
                              className={
                                daysAgo !== null && daysAgo >= 14
                                  ? 'font-bold text-amber-600 dark:text-amber-400'
                                  : ''
                              }
                            >
                              {lastLoginLabel}
                            </span>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>
                            크루 {selectedCrewCnt}명 선택 / 나를 등록 {regMeCnt}명
                          </span>
                          <span>·</span>
                          <span>{rsvpLabel}</span>
                          <span>·</span>
                          <span>게시판 {fbCnt}건</span>
                        </div>
                      </div>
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

          {/* 7-Week Login History (KST) */}
          <div className="pt-3 border-t border-[var(--border-color)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-[var(--text-primary)]">
                  최근 7주일 로그인 기록 (KST · {loginLogs.length}건)
                </h4>
                <p className="text-[11px] text-[var(--text-muted)]">
                  일시(요일 포함), 이름, 접속 기기, 뷰 모드, 체류시간, 스트라바 연동, 크루 명수를 확인합니다
                </p>
              </div>
              {onRefreshLoginLogs && (
                <button
                  type="button"
                  disabled={refreshingLoginLogs}
                  onClick={async () => {
                    setRefreshingLoginLogs(true);
                    try {
                      await onRefreshLoginLogs();
                    } catch (err) {
                      showError(err);
                    } finally {
                      setRefreshingLoginLogs(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 text-[11px] font-semibold text-[var(--text-secondary)] cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3 h-3 ${refreshingLoginLogs ? 'animate-spin' : ''}`} />
                  새로고침
                </button>
              )}
            </div>

            <div className="num rounded-xl bg-[var(--bg-subtle)]/80 border border-[var(--border-color)] px-3 py-2 text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                이번 주(7일) 활성 크루원{' '}
                <strong className="text-[var(--text-primary)]">{adminInsights.active7dCount}명</strong>
                {' '}(총 {adminInsights.totalVisits7d}회 방문)
              </span>
              <span className="text-[var(--text-muted)]">·</span>
              <span>
                14일 이상 미접속{' '}
                <strong
                  className={
                    adminInsights.inactive14dNames.length > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }
                >
                  {adminInsights.inactive14dNames.length}명
                </strong>
                {adminInsights.inactive14dNames.length > 0
                  ? ` (${adminInsights.inactive14dNames.slice(0, 3).join(', ')}${adminInsights.inactive14dNames.length > 3 ? ` 외 ${adminInsights.inactive14dNames.length - 3}명` : ''})`
                  : ''}
              </span>
            </div>

            {loginLogs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-color)] bg-[var(--bg-page)]/50 px-3.5 py-3 text-xs text-[var(--text-muted)]">
                최근 7주일 내 기록된 로그인 내역이 아직 없습니다.
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/50 divide-y divide-[var(--border-color)]/70">
                {loginLogs.map((log) => {
                  const dt = new Date(log.loginAt);
                  const kstLabel = (() => {
                    if (Number.isNaN(dt.getTime())) return log.loginAt || '—';
                    const kst = new Date(dt.getTime() + 9 * 3600 * 1000);
                    const y = kst.getUTCFullYear();
                    const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
                    const d = String(kst.getUTCDate()).padStart(2, '0');
                    const hh = String(kst.getUTCHours()).padStart(2, '0');
                    const mm = String(kst.getUTCMinutes()).padStart(2, '0');
                    const dow = ['일', '월', '화', '수', '목', '금', '토'][kst.getUTCDay()];
                    return `${y}.${m}.${d} (${dow}) ${hh}:${mm}`;
                  })();
                  const durLabel = (() => {
                    const s = Math.max(0, Math.round(log.durationSec || 0));
                    if (s < 60) return s > 0 ? `${s}초` : '1분 미만';
                    const h = Math.floor(s / 3600);
                    const m = Math.floor((s % 3600) / 60);
                    const rem = s % 60;
                    if (h > 0) return m > 0 ? `${h}시간 ${m}분` : `${h}시간`;
                    return rem > 0 ? `${m}분 ${rem}초` : `${m}분`;
                  })();
                  const deviceLabel = log.deviceType === 'mobile' ? '📱 모바일' : '💻 PC';
                  const modeLabel = log.viewMode === 'easy' ? '간편' : '상세';
                  return (
                    <div
                      key={log.id}
                      className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[var(--text-primary)] truncate">
                            {log.displayName}
                          </span>
                          {log.role === 'admin' && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--brand-soft)] text-[var(--brand)] font-bold">
                              크루장
                            </span>
                          )}
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-color)] text-[var(--text-secondary)] font-semibold whitespace-nowrap">
                            {deviceLabel} · {modeLabel}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold whitespace-nowrap ${
                              log.stravaConnected
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-color)]'
                            }`}
                          >
                            {log.stravaConnected ? 'Strava 연동' : 'Strava 미연동'}
                          </span>
                          <span className="num text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-semibold whitespace-nowrap">
                            크루 {log.crewCount}명
                          </span>
                        </div>
                        <div className="num text-[11px] text-[var(--text-muted)]">
                          {kstLabel} KST
                        </div>
                      </div>
                      <div className="num text-[11px] font-bold text-[var(--text-primary)] whitespace-nowrap shrink-0">
                        체류 {durLabel}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Service Update & Force-Logout Policy (Admin Control) */}
          {onUpdateAppPolicy && (
            <div className="pt-3 border-t border-[var(--border-color)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  서비스 업데이트 · 강제 로그아웃 정책 (3단계 제어)
                </div>
                <span className="num text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border-color)]">
                  현재 배포 {APP_VERSION}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                1단계(일반 배포)는 버전이 다르면 상단 새로고침 배너가 자동 표시됩니다. 아래 설정으로 2단계(필수 새로고침 최소 버전) 및 3단계(전체 강제 재로그인)를 제어할 수 있습니다.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px]">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    최소 지원 버전 (2단계 필수 새로고침)
                  </span>
                  <input
                    type="text"
                    value={policyMinVersion}
                    onChange={(e) => setPolicyMinVersion(e.target.value)}
                    placeholder={`예: ${APP_VERSION} (비워두면 미적용)`}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] font-mono"
                  />
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    업데이트 안내 문구 (선택)
                  </span>
                  <input
                    type="text"
                    value={policyNotice}
                    onChange={(e) => setPolicyNotice(e.target.value)}
                    placeholder="예: 주요 기능 개선으로 새로고침이 필요합니다."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-xs text-[var(--text-primary)]"
                  />
                </label>
              </div>

              {appPolicy?.forceLogoutBefore && (
                <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                  현재 강제 로그아웃 기준 시각: <strong className="num">{formatLocalSyncTime(appPolicy.forceLogoutBefore)}</strong> 이전 로그인 사용자 대상
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingPolicy}
                  onClick={async () => {
                    setSavingPolicy(true);
                    try {
                      await onUpdateAppPolicy({
                        minSupportedVersion: policyMinVersion.trim(),
                        forceLogoutBefore: appPolicy?.forceLogoutBefore || '',
                        updateNotice: policyNotice.trim(),
                      });
                    } finally {
                      setSavingPolicy(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#FC4C02] hover:bg-[#e54400] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {savingPolicy ? '저장 중...' : '업데이트 정책 저장'}
                </button>
                <button
                  type="button"
                  disabled={savingPolicy}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        '지금 시점 이전에 로그인한 모든 사용자에게 재로그인(강제 로그아웃)을 요청할까요?'
                      )
                    ) {
                      return;
                    }
                    setSavingPolicy(true);
                    try {
                      await onUpdateAppPolicy({
                        minSupportedVersion: policyMinVersion.trim(),
                        forceLogoutBefore: new Date().toISOString(),
                        updateNotice: policyNotice.trim() || DEFAULT_FORCE_LOGOUT_NOTICE,
                      });
                    } finally {
                      setSavingPolicy(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer"
                >
                  지금 기준 전체 강제 재로그인
                </button>
                {(appPolicy?.minSupportedVersion || appPolicy?.forceLogoutBefore || appPolicy?.updateNotice) && (
                  <button
                    type="button"
                    disabled={savingPolicy}
                    onClick={async () => {
                      setSavingPolicy(true);
                      try {
                        await onUpdateAppPolicy({
                          minSupportedVersion: '',
                          forceLogoutBefore: '',
                          updateNotice: '',
                        });
                      } finally {
                        setSavingPolicy(false);
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
                  >
                    정책 초기화
                  </button>
                )}
              </div>
            </div>
          )}

          <p className="text-[11px] text-[var(--text-muted)]">
            ※ Standard Tier 10명 한도 도달 시 Strava Developer Program 인원 증설 심사를 신청해 11명 이상으로 확장할 수 있습니다.
          </p>
        </section>
      )}

      {/* 8. Preview Controls (Only when browsing unauthenticated demo) */}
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

      {/* 9. App Version & Developer Info */}
      <footer className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)]/60 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <div className="flex items-center gap-2">
          <img
            src="/rcl-logo.png"
            alt="RCL"
            className="w-6 h-6 rounded-md shrink-0 object-contain"
          />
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
            aria-label={`Instagram @${APP_DEVELOPER}`}
            title={`Instagram @${APP_DEVELOPER}`}
            className="rcl-slow-blink inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FC4C02] hover:bg-[#e54400] border border-white/25 shadow-sm text-[11px] font-extrabold text-white transition-colors"
          >
            <span>{APP_DEVELOPER}</span>
            <Instagram className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </footer>
    </div>
  );
}
