import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  onSnapshot,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { ExternalLink, LogIn, X } from 'lucide-react';
import { EasyCompareView } from './components/easy/EasyCompareView';
import { EasyCrewView } from './components/easy/EasyCrewView';
import { EasyEngineView } from './components/easy/EasyEngineView';
import { EasyGranFondoView } from './components/easy/EasyGranFondoView';
import { EasyOverviewView } from './components/easy/EasyOverviewView';
import { FeedbackDrawer } from './components/FeedbackDrawer';
import { GlossaryDrawer } from './components/GlossaryDrawer';
import { HomeScreenGuideModal } from './components/HomeScreenGuideModal';
import { InviteOnboardingModal } from './components/InviteOnboardingModal';
import { InviteRedeemModal } from './components/InviteRedeemModal';
import { LandingGate } from './components/LandingGate';
import { MetricInfoModal } from './components/MetricInfoModal';
import { NoticeModal } from './components/NoticeModal';
import { OnboardingWizard, type OnboardingStep } from './components/OnboardingWizard';
import { Shell } from './components/Shell';
import { ViewModeBanner } from './components/ViewModeBanner';
import {
  LATEST_NOTICE,
  dismissNoticeForever,
  dismissNoticeForToday,
  shouldShowNoticePopup,
} from './data/notices';
import { useHomeScreenInstall } from './hooks/useHomeScreenInstall';
import {
  getStoredViewMode,
  isValidViewMode,
  isViewModeBannerDismissed,
  setStoredViewMode,
  setViewModeBannerDismissed,
  type ViewMode,
} from './types/viewMode';
import { computeCrewRelations, type CrewFilterMode } from './utils/crewRelation';
import { getKstDefaultSeasonYear } from './utils/kstDate';
import { normalizeCrewOrderAndColors } from './utils/riderColors';
import { scrollToPageTop } from './utils/scrollTop';

const LIVE_MVP_URL = 'https://rcl2027.cloud.run';
const IS_DEV_STAGING_HOST =
  typeof window !== 'undefined' && window.location.hostname.startsWith('dev---');
const IS_PREVIEW_HOST =
  typeof window !== 'undefined' &&
  window.location.hostname.endsWith('.run.app') &&
  !IS_DEV_STAGING_HOST;
const IDLE_OVERVIEW_RESET_MS = 30 * 60 * 1000; // 30 minutes of inactivity resets back to Overview
const LAST_ACTIVE_STORAGE_KEY = 'rcl.lastActiveAt';
import {
  CURRENT_USER_UID,
  DEFAULT_PREVIEW_CREW_SELECTION,
  INITIAL_FEEDBACK,
  INITIAL_GRAN_FONDOS,
  INITIAL_GRAN_FONDOS_2025,
  INITIAL_GRAN_FONDOS_2026,
  INITIAL_INVITES,
  INITIAL_RIDERS,
  INITIAL_RIDERS_2025,
  INITIAL_RIDERS_2026,
} from './data/mock2027Data';
import { api, setAuthExpiredHandler, type LoginLogEntry } from './lib/api';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import {
  clearEphemeralClientState,
  clearLastLoginAt,
  compareVersions,
  DEFAULT_FORCE_LOGOUT_NOTICE,
  getLastLoginAt,
  recordFreshLoginAfterPolicy,
  recordLastLoginAt,
  runClientStorageMigration,
  type AppRuntimePolicy,
} from './utils/appPolicy';
import { APP_VERSION } from './version';
import type {
  ApprovalStatus,
  BiometricHistoryEntry,
  CompareSubTab,
  DailyActivityBucket,
  FeedbackCategory,
  FeedbackItem,
  FeedbackStatus,
  GranFondoEvent,
  GranFondoResult,
  GranFondoRsvp,
  PendingApprovalUser,
  RiderProfile,
  RideSessionFingerprint,
  MobileFontSize,
  SeasonYear,
  TabId,
  ThemeMode,
  UserRole,
} from './types';
import { computeVerifiedCoRideCount, type CoRideRiderInput } from './utils/coRiding';
import {
  computeDefaultTop5Crew,
  isPeerBlockedByCoRide,
  MAX_CREW_SELECTION,
  MyCrewTab,
} from './views/MyCrewTab';
import { MyRideTab } from './views/MyRideTab';

// Lazy-load ECharts-heavy Detailed views so Easy mode launches with zero ECharts bundle overhead
const OverviewTab = lazy(() =>
  import('./views/OverviewTab').then((m) => ({ default: m.OverviewTab }))
);
const GranFondoTab = lazy(() =>
  import('./views/GranFondoTab').then((m) => ({ default: m.GranFondoTab }))
);
const CompareRhythmTab = lazy(() =>
  import('./views/CompareRhythmTab').then((m) => ({ default: m.CompareRhythmTab }))
);
const EngineTab = lazy(() =>
  import('./views/EngineTab').then((m) => ({ default: m.EngineTab }))
);

function getThemeStorageKey(): string {
  if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1023px)').matches) {
    return 'rcl.theme.mobile';
  }
  return 'rcl.theme.desktop';
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(getThemeStorageKey());
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

const MOBILE_FONT_SIZE_KEY = 'rcl.mobileFontSize';

function getInitialMobileFontSize(): MobileFontSize {
  try {
    const saved = localStorage.getItem(MOBILE_FONT_SIZE_KEY);
    if (saved === 'large') return 'large';
  } catch {
    // ignore
  }
  return 'small';
}

function buildEmptyRiderFromUserDoc(
  u: Record<string, unknown>,
  priv?: {
    weightKg?: number | null;
    ftpWatts?: number | null;
    maxHr?: number | null;
    history?: BiometricHistoryEntry[];
    stravaProfileWeightKg?: number | null;
    stravaProfileFtpWatts?: number | null;
  },
  summary?: Record<string, unknown>,
  summary2026?: Record<string, unknown>
): RiderProfile {
  const uid = String(u.uid || '');
  const name = String(u.displayName || '크루원');
  const hasSavedGoals = Boolean(u.hasSavedGoals);
  const rawGoalsByYear = (u.goalsByYear as Record<string, { distanceKm?: number; elevationM?: number }>) || {};
  const rawSavedByYear = (u.hasSavedGoalsByYear as Record<string, boolean>) || {};
  const goals = (u.goals2027 as { distanceKm?: number; elevationM?: number }) || {};
  const s2026Totals = summary2026?.totals as { distanceKm?: number; elevationM?: number } | undefined;
  const fallbackDist =
    !hasSavedGoals && !rawSavedByYear['2027'] && s2026Totals && (s2026Totals.distanceKm || 0) >= 100
      ? Math.max(100, Math.round(Number(s2026Totals.distanceKm) / 100) * 100)
      : Number(rawGoalsByYear['2027']?.distanceKm ?? goals.distanceKm) || 6000;
  const fallbackElev =
    !hasSavedGoals && !rawSavedByYear['2027'] && s2026Totals && (s2026Totals.elevationM || 0) >= 100
      ? Math.max(100, Math.round(Number(s2026Totals.elevationM) / 1000) * 1000)
      : Number(rawGoalsByYear['2027']?.elevationM ?? goals.elevationM) || 70000;

  const parsedGoalsByYear: Partial<Record<SeasonYear, { distanceKm: number; elevationM: number }>> = {
    2027: { distanceKm: fallbackDist, elevationM: fallbackElev },
  };
  for (const yr of [2025, 2026] as const) {
    const g = rawGoalsByYear[String(yr)];
    if (g && (Number(g.distanceKm) > 0 || Number(g.elevationM) > 0)) {
      parsedGoalsByYear[yr] = {
        distanceKm: Number(g.distanceKm) || 6000,
        elevationM: Number(g.elevationM) || 70000,
      };
    }
  }
  const hasSavedGoalsByYear: Partial<Record<SeasonYear, boolean>> = {
    2025: Boolean(rawSavedByYear['2025']),
    2026: Boolean(rawSavedByYear['2026']),
    2027: Boolean(rawSavedByYear['2027'] || hasSavedGoals),
  };
  const defaultMonthly = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    label: `${idx + 1}월`,
    distanceKm: 0,
    elevationM: 0,
    adjustedDistanceKm: 0,
    movingTimeH: 0,
    rides: 0,
  }));
  const defaultWeekly = Array.from({ length: 17 }, (_, idx) => ({
    week: idx + 1,
    label: `W${idx + 1}`,
    dateLabel: `${Math.floor((idx * 7) / 30) + 1}/${((idx * 7) % 28) + 1}`,
    distanceKm: 0,
    elevationM: 0,
    adjustedDistanceKm: 0,
    rides: 0,
    cumDistanceKm: 0,
    cumElevationM: 0,
    cumAdjustedDistanceKm: 0,
    ctl: null,
    atl: null,
    tsb: null,
    relativeEffort: null,
    efPower: null,
    efSpeedHr: null,
  }));

  const sTotals = summary?.totals as RiderProfile['totals'] | undefined;
  const sRhythm = summary?.rhythm as RiderProfile['rhythm'] | undefined;
  const sSensor = summary?.sensor as RiderProfile['sensor'] | undefined;

  return {
    uid,
    name,
    initials: String(u.initials || name.slice(-2)),
    role: u.role === 'admin' ? 'admin' : 'member',
    color: String(u.color || '#FC4C02'),
    tagline: String(u.tagline || 'RCL 2027 크루원'),
    stravaConnected: Boolean(u.stravaConnected),
    stravaAvatarUrl: typeof u.stravaAvatarUrl === 'string' ? u.stravaAvatarUrl : undefined,
    stravaLocation: typeof u.stravaLocation === 'string' ? u.stravaLocation : undefined,
    stravaBike: typeof u.stravaBike === 'string' ? u.stravaBike : undefined,
    stravaFirstRideAt: typeof u.stravaFirstRideAt === 'string' ? u.stravaFirstRideAt : undefined,
    stravaLastRideAt: typeof u.stravaLastRideAt === 'string' ? u.stravaLastRideAt : undefined,
    stravaTenureRestarted: Boolean(u.stravaTenureRestarted),
    stravaAllTimeRides: typeof u.stravaAllTimeRides === 'number' ? u.stravaAllTimeRides : undefined,
    stravaAllTimeDistanceKm:
      typeof u.stravaAllTimeDistanceKm === 'number' ? u.stravaAllTimeDistanceKm : undefined,
    stravaAllTimeElevationM:
      typeof u.stravaAllTimeElevationM === 'number' ? u.stravaAllTimeElevationM : undefined,
    stravaBiggestRideKm:
      typeof u.stravaBiggestRideKm === 'number' ? u.stravaBiggestRideKm : undefined,
    selectedCrewUids: Array.isArray(u.selectedCrewUids)
      ? u.selectedCrewUids.filter((v): v is string => typeof v === 'string')
      : undefined,
    stravaFriendUids: Array.isArray(u.stravaFriendUids)
      ? u.stravaFriendUids.filter((v): v is string => typeof v === 'string')
      : undefined,
    hasSavedCrewSelection: Boolean(u.hasSavedCrewSelection),
    hasSavedGoals: Boolean(hasSavedGoalsByYear[2027]),
    hasSavedGoalsByYear,
    shareInCrew: u.shareInCrew !== false,
    shareWkg: Boolean(u.shareWkg),
    autoPostStravaDescription: u.autoPostStravaDescription !== false,
    preferredViewMode: isValidViewMode(u.preferredViewMode) ? u.preferredViewMode : undefined,
    onboardingCompletedAt:
      typeof u.onboardingCompletedAt === 'string' && u.onboardingCompletedAt
        ? u.onboardingCompletedAt
        : undefined,
    onboardingStep2Confirmed: Boolean(u.onboardingStep2Confirmed),
    onboardingStep3SkippedNoCoRiders: Boolean(u.onboardingStep3SkippedNoCoRiders),
    createdAt:
      typeof u.createdAt === 'string' && u.createdAt
        ? u.createdAt
        : typeof u.codeVerifiedAt === 'string' && u.codeVerifiedAt
          ? u.codeVerifiedAt
          : undefined,
    lastSyncedAt: String(u.lastSyncedAt || '미연동'),
    cacheExpiresAt: String(u.cacheExpiresAt || ''),
    goals2027: {
      distanceKm: fallbackDist,
      elevationM: fallbackElev,
    },
    goalsByYear: parsedGoalsByYear,
    privateSettings: {
      weightKg: priv?.weightKg ?? null,
      ftpWatts: priv?.ftpWatts ?? null,
      maxHr: priv?.maxHr ?? null,
      history: priv?.history ?? [],
      stravaProfileWeightKg: priv?.stravaProfileWeightKg ?? null,
      stravaProfileFtpWatts: priv?.stravaProfileFtpWatts ?? null,
    },
    totals: sTotals ?? {
      distanceKm: 0,
      elevationM: 0,
      adjustedDistanceKm: 0,
      movingTimeH: 0,
      elapsedTimeH: 0,
      rides: 0,
      longestRideKm: 0,
      biggestClimbM: 0,
      avgSpeedKmh: 0,
      climbingIndexMPerKm: 0,
      avgDistancePerRideKm: 0,
      avgElevationPerRideM: 0,
      centuryRideCount: 0,
      centuryDistanceSharePct: 0,
      coffeeRatioPct: 0,
      gradeAdjustedSpeedKmh: 0,
      packRideRatioPct: 0,
      projectedYearEndKm: 0,
      projectedYearEndElevM: 0,
    },
    rhythm: sRhythm ?? {
      eddingtonE: 0,
      eddingtonNextDaysNeeded: 1,
      activeDays: 0,
      activeWeeks: 0,
      longestWeeklyStreak: 0,
      maxRestGapDays: 0,
      momentum4W: 1,
      weekendRatioPct: 0,
      goldenTimePct: { dawn: 0, day: 0, night: 0 },
      weekdayHourMatrix: [],
      monthlyHourMatrix: [],
    },
    sensor: (() => {
      const baseSensor: RiderProfile['sensor'] = sSensor ?? {
        hasPower: false,
        hasHr: false,
        avgNpWatts: null,
        avgWatts: null,
        vi: null,
        peakRatio: null,
        totalKj: null,
        wPerKg: null,
        ftpWPerKg: null,
        avgIf: null,
        currentCtl: null,
        currentAtl: null,
        currentTsb: null,
        totalRelativeEffort: null,
        hrZonePct: null,
        peakHrSessions: null,
        avgEfPower: null,
        efGrowthPct: null,
        avgEfSpeedHr: null,
        recent8WLongestKm: 0,
        recent8WMaxElevM: 0,
        recent8WAvgWeeklyKm: 0,
        recent8WAvgWeeklyElevM: 0,
      };
      // Owner-only client fallback: Firestore seasonSummaries omits W/kg when shareWkg=false to keep peers from seeing it,
      // but the owner (whose `priv` doc is loaded exclusively for self) can still see their own W/kg locally.
      if (priv && baseSensor.hasPower) {
        const effWeight = priv.weightKg ?? priv.stravaProfileWeightKg ?? null;
        const effFtp = priv.ftpWatts ?? priv.stravaProfileFtpWatts ?? null;
        const localFtpWkg =
          baseSensor.ftpWPerKg ??
          (effWeight && effWeight > 0 && effFtp && effFtp > 0
            ? Math.round((effFtp / effWeight) * 100) / 100
            : null);
        const localWkg =
          baseSensor.wPerKg ??
          (effWeight && effWeight > 0 && baseSensor.avgNpWatts && baseSensor.avgNpWatts > 0
            ? Math.round((baseSensor.avgNpWatts / effWeight) * 100) / 100
            : null);
        if (localFtpWkg !== baseSensor.ftpWPerKg || localWkg !== baseSensor.wPerKg) {
          return { ...baseSensor, ftpWPerKg: localFtpWkg, wPerKg: localWkg };
        }
      }
      return baseSensor;
    })(),
    indoorOutdoor: summary?.indoorOutdoor as RiderProfile['indoorOutdoor'] | undefined,
    monthly: (summary?.monthly as RiderProfile['monthly']) ?? defaultMonthly,
    weekly: (summary?.weekly as RiderProfile['weekly']) ?? defaultWeekly,
    daily: (summary?.daily as RiderProfile['daily']) ?? [],
    rideSessions: Array.isArray(summary?.rideSessions)
      ? (summary.rideSessions as RideSessionFingerprint[])
      : undefined,
  };
}

function parsePrivateSettingsDoc(d: Record<string, unknown>): {
  weightKg?: number | null;
  ftpWatts?: number | null;
  maxHr?: number | null;
  history?: BiometricHistoryEntry[];
  stravaProfileWeightKg?: number | null;
  stravaProfileFtpWatts?: number | null;
} {
  const rawHist = Array.isArray(d.history) ? d.history : [];
  const history: BiometricHistoryEntry[] = rawHist
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const effectiveDate = typeof rec.effectiveDate === 'string' ? rec.effectiveDate.slice(0, 10) : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) return null;
      return {
        effectiveDate,
        weightKg: typeof rec.weightKg === 'number' ? rec.weightKg : null,
        ftpWatts: typeof rec.ftpWatts === 'number' ? rec.ftpWatts : null,
        maxHr: typeof rec.maxHr === 'number' ? rec.maxHr : null,
      };
    })
    .filter((v): v is BiometricHistoryEntry => v !== null)
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
  return {
    weightKg: typeof d.weightKg === 'number' ? d.weightKg : null,
    ftpWatts: typeof d.ftpWatts === 'number' ? d.ftpWatts : null,
    maxHr: typeof d.maxHr === 'number' ? d.maxHr : null,
    history,
    stravaProfileWeightKg:
      typeof d.stravaProfileWeightKg === 'number' ? d.stravaProfileWeightKg : null,
    stravaProfileFtpWatts:
      typeof d.stravaProfileFtpWatts === 'number' ? d.stravaProfileFtpWatts : null,
  };
}

function getDefaultSeasonYear(): SeasonYear {
  return getKstDefaultSeasonYear();
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [mobileFontSize, setMobileFontSize] = useState<MobileFontSize>(getInitialMobileFontSize);
  const homeInstall = useHomeScreenInstall();
  const [seasonYear, setSeasonYear] = useState<SeasonYear>(getDefaultSeasonYear);
  const initialStravaCallbackRef = useRef<boolean>(
    typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('strava'))
  );
  const [activeTab, setActiveTab] = useState<TabId>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      // Only honor ?tab= when returning from an active Strava OAuth redirect; fresh visits always open Overview
      if (params.get('strava')) {
        const p = params.get('tab');
        if (p === 'myride' || p === 'granfondo' || p === 'compare' || p === 'engine' || p === 'crew') {
          return p;
        }
      }
    }
    return 'overview';
  });

  // Auth + Bootstrap State
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const prevAuthUidRef = useRef<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus>('code_required');
  const [needsInvite, setNeedsInvite] = useState(false);
  const [isCrewApproved, setIsCrewApproved] = useState(false);
  const [liveRole, setLiveRole] = useState<UserRole>('member');
  const [stravaConfigured, setStravaConfigured] = useState(false);
  const [needsStravaReauth, setNeedsStravaReauth] = useState(false);
  const [overviewSyncNoticeDismissed, setOverviewSyncNoticeDismissed] = useState(false);
  const [overviewSyncing, setOverviewSyncing] = useState(false);
  const [authBanner, setAuthBanner] = useState<{
    message: string;
    externalUrl?: string;
    persistent?: boolean;
  } | null>(null);

  // View Mode State (Easy vs Detailed)
  const [explicitViewMode, setExplicitViewMode] = useState<ViewMode | null>(getStoredViewMode);
  const [viewModeBannerDismissed, setViewModeBannerDismissedState] = useState<boolean>(
    isViewModeBannerDismissed
  );
  const [viewModeToast, setViewModeToast] = useState<string>('');
  const viewModeToastTimerRef = useRef<number | null>(null);

  // Notice Layer Popup State (Landing Gate + Approved Overview)
  const [noticeClosedOnGate, setNoticeClosedOnGate] = useState(false);
  const [noticeClosedOnOverview, setNoticeClosedOnOverview] = useState(false);
  const [noticeCheckTick, setNoticeCheckTick] = useState(0);

  // Live Firestore collections (only populated after auth + crew approval)
  const [liveUsersLoaded, setLiveUsersLoaded] = useState(false);
  const [liveSummariesLoaded, setLiveSummariesLoaded] = useState(false);
  const [livePrivateLoaded, setLivePrivateLoaded] = useState(false);
  const [onboardingUrlStep, setOnboardingUrlStep] = useState<OnboardingStep | null>(null);
  const [appPolicy, setAppPolicy] = useState<AppRuntimePolicy | null>(null);
  const [softUpdateVersion, setSoftUpdateVersion] = useState<string | null>(null);
  const [mandatoryUpdate, setMandatoryUpdate] = useState<{
    minVersion: string;
    notice: string;
  } | null>(null);
  const [liveUserDocs, setLiveUserDocs] = useState<Record<string, Record<string, unknown>>>({});
  const [liveSummaryDocs, setLiveSummaryDocs] = useState<Record<string, Record<string, unknown>>>({});
  const [liveMyPrivate, setLiveMyPrivate] = useState<{
    weightKg?: number | null;
    ftpWatts?: number | null;
    maxHr?: number | null;
    history?: BiometricHistoryEntry[];
    stravaProfileWeightKg?: number | null;
    stravaProfileFtpWatts?: number | null;
  }>({});
  const [liveGfDocs, setLiveGfDocs] = useState<Omit<GranFondoEvent, 'rsvps' | 'results'>[]>([]);
  const [liveRsvps, setLiveRsvps] = useState<(GranFondoRsvp & { eventId: string })[]>([]);
  const [liveResults, setLiveResults] = useState<(GranFondoResult & { eventId: string })[]>([]);
  const [liveFeedback, setLiveFeedback] = useState<FeedbackItem[]>([]);
  const [pendingUsers, setPendingUsers] = useState<PendingApprovalUser[]>([]);
  const [adminLoginLogs, setAdminLoginLogs] = useState<LoginLogEntry[]>([]);
  const [adminReauthByUid, setAdminReauthByUid] = useState<Record<string, string>>({});
  const sessionLogIdRef = useRef<string>('');
  const sessionStartMsRef = useRef<number>(Date.now());

  // Demo Preview State (shown before signing in)
  const [demoRole, setDemoRole] = useState<UserRole>('admin');
  const [selectedEventId, setSelectedEventId] = useState<string>(
    (getDefaultSeasonYear() === 2026 ? INITIAL_GRAN_FONDOS_2026 : INITIAL_GRAN_FONDOS)[0].id
  );

  // Overlays & Drawers
  const [activeMetricInfoId, setActiveMetricInfoId] = useState<string | null>(null);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  const isLiveMode = !IS_PREVIEW_HOST && Boolean(fbUser && isCrewApproved) && !previewMode;
  const showLandingGate = !IS_PREVIEW_HOST && authReady && !fbUser && !previewMode;
  const showInviteGate = Boolean(!IS_PREVIEW_HOST && fbUser && needsInvite && !previewMode);
  const isGateLocked = showLandingGate || showInviteGate;

  // Priority: 1) Explicit saved preference (localStorage or user toggle) -> 2) Existing live crew ('detailed') -> 3) Preview/New user ('easy')
  const viewMode: ViewMode = explicitViewMode ?? (isLiveMode ? 'detailed' : 'easy');
  const userLockedViewModeRef = useRef<ViewMode | null>(getStoredViewMode());

  const handleChangeViewMode = useCallback(
    (nextMode: ViewMode) => {
      userLockedViewModeRef.current = nextMode;
      setExplicitViewMode(nextMode);
      setStoredViewMode(nextMode);
      if (fbUser) {
        setLiveUserDocs((prev) => {
          const cur = prev[fbUser.uid];
          if (!cur) return prev;
          return {
            ...prev,
            [fbUser.uid]: { ...cur, preferredViewMode: nextMode },
          };
        });
      }
      if (viewModeToastTimerRef.current) {
        window.clearTimeout(viewModeToastTimerRef.current);
      }
      setViewModeToast(
        nextMode === 'easy'
          ? '✨ 간편 보기로 전환했어요. 언제든 상단에서 상세 보기로 바꿀 수 있어요.'
          : '📊 상세 보기로 전환했어요. 모든 파워·심박·DNA 지표를 확인하세요.'
      );
      viewModeToastTimerRef.current = window.setTimeout(() => {
        setViewModeToast('');
        viewModeToastTimerRef.current = null;
      }, 2200);

      if (!IS_PREVIEW_HOST && fbUser && isCrewApproved) {
        api.updateProfile({ preferredViewMode: nextMode }).catch(() => {});
      }
    },
    [fbUser, isCrewApproved]
  );

  const handleDismissViewModeBanner = useCallback(() => {
    setViewModeBannerDismissedState(true);
    setViewModeBannerDismissed(true);
  }, []);

  const handleExpandViewModeBanner = useCallback(() => {
    setViewModeBannerDismissedState(false);
    setViewModeBannerDismissed(false);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    const headerBg = theme === 'dark' ? '#111827' : '#FFFFFF';
    root.style.backgroundColor = headerBg;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', headerBg);
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('rcl-font-large', mobileFontSize === 'large');
    try {
      localStorage.setItem(MOBILE_FONT_SIZE_KEY, mobileFontSize);
    } catch {
      // ignore
    }
  }, [mobileFontSize]);

  // Surface Strava callback redirect status if present and clean URL query params so mobile shortcuts always open Overview
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const st = params.get('strava');
    if (st === 'connected') {
      setAuthBanner({ message: 'Strava 계정 연동 및 2025~2027 기록 동기화가 완료되었습니다!' });
    } else if (st === 'denied') {
      setAuthBanner({ message: 'Strava 권한 동의가 취소되었습니다.' });
    } else if (st === 'error' || st === 'invalid_state') {
      setAuthBanner({ message: 'Strava 연동 처리 중 오류가 발생했습니다. 다시 시도해 주세요.' });
    }
    const obParam = params.get('onboarding');
    if (obParam === 'step2') setOnboardingUrlStep(2);
    else if (obParam === 'step1') setOnboardingUrlStep(1);
    if (params.has('strava') || params.has('tab') || params.has('onboarding')) {
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (!authBanner || authBanner.externalUrl || authBanner.persistent) return;
    const t = window.setTimeout(() => setAuthBanner(null), 5000);
    return () => window.clearTimeout(t);
  }, [authBanner]);

  const runBootstrap = async () => {
    let existingSessionLogId = '';
    try {
      existingSessionLogId = sessionStorage.getItem('rcl.sessionLogId') || '';
    } catch {
      // ignore
    }
    const res = await api.bootstrap(existingSessionLogId || undefined);
    if (res.sessionLogId) {
      sessionLogIdRef.current = res.sessionLogId;
      if (res.sessionLogId !== existingSessionLogId) {
        sessionStartMsRef.current = Date.now();
      }
      try {
        sessionStorage.setItem('rcl.sessionLogId', res.sessionLogId);
      } catch {
        // ignore
      }
    }
    setStravaConfigured(Boolean(res.stravaConfigured));
    setNeedsStravaReauth(Boolean(res.needsStravaReauth));
    const st: ApprovalStatus = res.approvalStatus || (res.needsInvite ? 'code_required' : 'approved');
    setApprovalStatus(st);
    setNeedsInvite(st !== 'approved');
    setIsCrewApproved(st === 'approved');
    const role = res.user?.role === 'admin' ? 'admin' : 'member';
    setLiveRole(role);

    // Sync ViewMode: never overwrite an explicit user setting stored on this device
    const serverMode = res.user?.preferredViewMode;
    const localMode = userLockedViewModeRef.current ?? getStoredViewMode();
    if (localMode) {
      userLockedViewModeRef.current = localMode;
      setExplicitViewMode(localMode);
      setStoredViewMode(localMode);
      if (st === 'approved' && serverMode !== localMode) {
        api.updateProfile({ preferredViewMode: localMode }).catch(() => {});
      }
    } else if (isValidViewMode(serverMode)) {
      userLockedViewModeRef.current = serverMode;
      setExplicitViewMode(serverMode);
      setStoredViewMode(serverMode);
    }

    if (res.bootstrappedAsAdmin) {
      setAuthBanner({
        message: '첫 크루원으로 로그인되어 자동으로 RCL 관리자(Admin) 권한이 부여되었습니다!',
      });
    }
    return res;
  };

  // Auth listener + Bootstrap (wait for Firebase persistence before deciding logged-out state)
  useEffect(() => {
    if (IS_PREVIEW_HOST) {
      setAuthReady(true);
      return;
    }
    let active = true;
    let unsubAuth: (() => void) | undefined;

    auth
      .authStateReady()
      .catch(() => {})
      .finally(() => {
        if (!active) return;
        unsubAuth = onAuthStateChanged(auth, async (user) => {
          if (!active) return;
          const prevUid = prevAuthUidRef.current;
          prevAuthUidRef.current = user?.uid ?? null;
          setFbUser(user);
          if (!user) {
            setIsCrewApproved(false);
            setNeedsInvite(false);
            setApprovalStatus('code_required');
            setLiveRole('member');
            setLiveUsersLoaded(false);
            setLiveSummariesLoaded(false);
            setLiveUserDocs({});
            setLiveSummaryDocs({});
            setLiveMyPrivate({});
            setLiveGfDocs([]);
            setLiveRsvps([]);
            setLiveResults([]);
            setLiveFeedback([]);
            setPendingUsers([]);
            setLivePrivateLoaded(false);
            setNeedsStravaReauth(false);
            setActiveTab('overview');
            setNoticeClosedOnOverview(false);
            setAuthReady(true);
            return;
          }
          setPreviewMode(false);
          if (prevUid !== null && prevUid !== user.uid) {
            recordLastLoginAt(user.uid);
          }
          // On fresh sign-in / account switch without Strava OAuth return, always open Overview at top
          if (prevUid !== user.uid && !initialStravaCallbackRef.current) {
            setActiveTab('overview');
            scrollToPageTop();
          }
          initialStravaCallbackRef.current = false;
          setLiveUsersLoaded(false);
          setLiveSummariesLoaded(false);
          setLivePrivateLoaded(false);
          setAuthReady(false);
          try {
            await runBootstrap();
          } catch (err) {
            setAuthBanner({
              message: err instanceof Error ? err.message : '계정 초기화에 실패했습니다.',
            });
          } finally {
            if (active) setAuthReady(true);
          }
        });
      });

    return () => {
      active = false;
      if (unsubAuth) unsubAuth();
    };
  }, []);

  // Scoped Firestore realtime listeners (strictly gated on auth + crew approval!)
  useEffect(() => {
    if (!fbUser || !isCrewApproved) return;
    const unsubs: Unsubscribe[] = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users'), where('crewMember', '==', true)),
        (snap) => {
          const next: Record<string, Record<string, unknown>> = {};
          snap.docs.forEach((d) => {
            next[d.id] = d.data();
          });
          setLiveUserDocs(next);
          setLiveUsersLoaded(true);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'users')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'seasonSummaries'),
        (snap) => {
          const next: Record<string, Record<string, unknown>> = {};
          snap.docs.forEach((d) => {
            const data = d.data();
            if (data.uid) {
              const yr = d.id.startsWith('2025_')
                ? 2025
                : d.id.startsWith('2026_')
                  ? 2026
                  : d.id.startsWith('2027_')
                    ? 2027
                    : Number(data.season) === 2025
                      ? 2025
                      : Number(data.season) === 2026
                        ? 2026
                        : 2027;
              next[`${yr}_${String(data.uid)}`] = data;
            }
          });
          setLiveSummaryDocs(next);
          setLiveSummariesLoaded(true);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'seasonSummaries')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'userPrivateSettings', fbUser.uid),
        (snap) => {
          if (snap.exists()) {
            setLiveMyPrivate(parsePrivateSettingsDoc(snap.data() as Record<string, unknown>));
          } else {
            setLiveMyPrivate({});
          }
          setLivePrivateLoaded(true);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `userPrivateSettings/${fbUser.uid}`)
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'granFondos'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Omit<GranFondoEvent, 'rsvps' | 'results'>)
            .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
          setLiveGfDocs(list);
          if (list.length > 0) {
            setSelectedEventId((cur) => (list.some((e) => e.id === cur) ? cur : list[0].id));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'granFondos')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'granFondoRsvps'),
        (snap) => {
          setLiveRsvps(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                eventId: String(data.eventId),
                uid: String(data.ownerId),
                courseId: String(data.courseId),
                attending: Boolean(data.attending),
                targetTimeMin: Number(data.targetTimeMin) || 300,
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'granFondoRsvps')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'granFondoResults'),
        (snap) => {
          setLiveResults(
            snap.docs.map((d) => d.data() as GranFondoResult & { eventId: string })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'granFondoResults')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'featureRequests'),
        (snap) => {
          setLiveFeedback(snap.docs.map((d) => d.data() as FeedbackItem));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'featureRequests')
      )
    );

    if (liveRole === 'admin') {
      api
        .listPendingUsers()
        .then((res) => setPendingUsers(res.pending))
        .catch(() => {});
      api
        .listAdminLoginLogs()
        .then((res) => {
          setAdminLoginLogs(res.logs);
          setAdminReauthByUid(res.reauthByUid || {});
        })
        .catch(() => {});
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [fbUser, isCrewApproved, liveRole]);

  // Periodically report session duration for live authenticated users
  useEffect(() => {
    if (!fbUser) return;
    const sendPing = () => {
      const sid = sessionLogIdRef.current;
      if (!sid) return;
      const elapsedSec = Math.max(0, Math.round((Date.now() - sessionStartMsRef.current) / 1000));
      api.pingSession(sid, elapsedSec).catch(() => {});
    };
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendPing();
      }
    }, 60 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') sendPing();
    };
    window.addEventListener('pagehide', sendPing);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', sendPing);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fbUser]);

  const [tabReloadKey, setTabReloadKey] = useState(0);
  const lastAutoSyncTriggerRef = useRef<number>(0);
  const lastFocusRefreshRef = useRef<number>(0);

  const refreshLiveData = useCallback(async () => {
    if (!fbUser || !isCrewApproved) return;
    try {
      const [
        usersRes,
        summariesRes,
        privRes,
        gfRes,
        rsvpsRes,
        resultsRes,
        fbRes,
      ] = await Promise.allSettled([
        getDocsFromServer(query(collection(db, 'users'), where('crewMember', '==', true))),
        getDocsFromServer(collection(db, 'seasonSummaries')),
        getDocFromServer(doc(db, 'userPrivateSettings', fbUser.uid)),
        getDocsFromServer(collection(db, 'granFondos')),
        getDocsFromServer(collection(db, 'granFondoRsvps')),
        getDocsFromServer(collection(db, 'granFondoResults')),
        getDocsFromServer(collection(db, 'featureRequests')),
      ]);

      if (usersRes.status === 'fulfilled') {
        const next: Record<string, Record<string, unknown>> = {};
        usersRes.value.docs.forEach((d) => {
          next[d.id] = d.data();
        });
        setLiveUserDocs(next);
        setLiveUsersLoaded(true);
      }

      if (summariesRes.status === 'fulfilled') {
        const next: Record<string, Record<string, unknown>> = {};
        summariesRes.value.docs.forEach((d) => {
          const data = d.data();
          if (data.uid) {
            const yr = d.id.startsWith('2025_')
              ? 2025
              : d.id.startsWith('2026_')
                ? 2026
                : d.id.startsWith('2027_')
                  ? 2027
                  : Number(data.season) === 2025
                    ? 2025
                    : Number(data.season) === 2026
                      ? 2026
                      : 2027;
            next[`${yr}_${String(data.uid)}`] = data;
          }
        });
        setLiveSummaryDocs(next);
        setLiveSummariesLoaded(true);
      }

      if (privRes.status === 'fulfilled') {
        if (privRes.value.exists()) {
          setLiveMyPrivate(parsePrivateSettingsDoc(privRes.value.data() as Record<string, unknown>));
        } else {
          setLiveMyPrivate({});
        }
      }

      if (gfRes.status === 'fulfilled') {
        const list = gfRes.value.docs
          .map((d) => d.data() as Omit<GranFondoEvent, 'rsvps' | 'results'>)
          .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
        setLiveGfDocs(list);
      }

      if (rsvpsRes.status === 'fulfilled') {
        setLiveRsvps(
          rsvpsRes.value.docs.map((d) => {
            const data = d.data();
            return {
              eventId: String(data.eventId),
              uid: String(data.ownerId),
              courseId: String(data.courseId),
              attending: Boolean(data.attending),
              targetTimeMin: Number(data.targetTimeMin) || 300,
            };
          })
        );
      }

      if (resultsRes.status === 'fulfilled') {
        setLiveResults(
          resultsRes.value.docs.map((d) => d.data() as GranFondoResult & { eventId: string })
        );
      }

      if (fbRes.status === 'fulfilled') {
        setLiveFeedback(fbRes.value.docs.map((d) => d.data() as FeedbackItem));
      }

      if (liveRole === 'admin') {
        api
          .listPendingUsers()
          .then((res) => setPendingUsers(res.pending))
          .catch(() => {});
      }

      // Throttled background Strava refresh check (2 min client / 15 min server cooldown)
      const now = Date.now();
      if (now - lastAutoSyncTriggerRef.current > 2 * 60 * 1000) {
        lastAutoSyncTriggerRef.current = now;
        api.autoRefreshStrava().catch(() => {});
      }
    } catch {
      // non-fatal; realtime onSnapshot listeners remain active
    }
  }, [fbUser, isCrewApproved, liveRole]);

  // Reload fresh server values every time a tab/page loads or season changes
  useEffect(() => {
    if (!fbUser || !isCrewApproved || previewMode) return;
    refreshLiveData();
  }, [activeTab, tabReloadKey, seasonYear, fbUser, isCrewApproved, previewMode, refreshLiveData]);

  // Track last activity timestamp & reset to Overview after 30 min idle (e.g. reopening mobile home shortcut)
  useEffect(() => {
    const touchLastActive = () => {
      try {
        localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(Date.now()));
      } catch {
        // ignore
      }
    };
    touchLastActive();

    const handleResume = () => {
      if (document.visibilityState === 'hidden') {
        touchLastActive();
        return;
      }
      const now = Date.now();
      let wasIdle = false;
      try {
        const last = Number(localStorage.getItem(LAST_ACTIVE_STORAGE_KEY) || 0);
        if (last > 0 && now - last >= IDLE_OVERVIEW_RESET_MS) {
          wasIdle = true;
        }
      } catch {
        // ignore
      }
      touchLastActive();

      if (wasIdle) {
        setActiveTab('overview');
        setNoticeClosedOnOverview(false);
        setNoticeCheckTick((t) => t + 1);
        setTabReloadKey((k) => k + 1);
        scrollToPageTop();
        if (fbUser && isCrewApproved && !previewMode) {
          lastFocusRefreshRef.current = now;
          refreshLiveData();
        }
        return;
      }

      if (!fbUser || !isCrewApproved || previewMode) return;
      if (now - lastFocusRefreshRef.current < 10_000) return;
      lastFocusRefreshRef.current = now;
      refreshLiveData();
    };

    const onHide = () => touchLastActive();
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        handleResume();
      }
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [fbUser, isCrewApproved, previewMode, refreshLiveData]);

  // Always start at top on any main tab change
  useEffect(() => {
    scrollToPageTop();
  }, [activeTab]);

  const [crewFilterPreset, setCrewFilterPreset] = useState<CrewFilterMode | null>(null);
  const [compareSubTabPreset, setCompareSubTabPreset] = useState<CompareSubTab | null>(null);

  const handleChangeTab = useCallback((nextTab: TabId) => {
    setCrewFilterPreset(null);
    setCompareSubTabPreset(null);
    setActiveTab(nextTab);
    setTabReloadKey((k) => k + 1);
    scrollToPageTop();
    try {
      localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  const handleOpenRegisteredMeCrew = useCallback(() => {
    setCrewFilterPreset('registered_me');
    setActiveTab('crew');
    setTabReloadKey((k) => k + 1);
    scrollToPageTop();
    try {
      localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  // One-time client storage schema migration + global 401 session expiry guard
  useEffect(() => {
    runClientStorageMigration();
  }, []);

  const handlingAuthExpiryRef = useRef(false);
  useEffect(() => {
    setAuthExpiredHandler((reason) => {
      if (handlingAuthExpiryRef.current || !auth.currentUser) return;
      handlingAuthExpiryRef.current = true;
      const uid = auth.currentUser.uid;
      clearLastLoginAt(uid);
      signOutUser()
        .catch(() => {})
        .finally(() => {
          setAuthBanner({
            message: reason || '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
          });
          window.setTimeout(() => {
            handlingAuthExpiryRef.current = false;
          }, 3000);
        });
    });
    return () => setAuthExpiredHandler(null);
  }, []);

  const lastPolicyCheckMsRef = useRef(0);
  const checkAppPolicy = useCallback(
    async (force = false) => {
      const now = Date.now();
      if (!force && now - lastPolicyCheckMsRef.current < 60 * 1000) return;
      lastPolicyCheckMsRef.current = now;
      try {
        const meta = await api.getAppMeta();
        setAppPolicy(meta);

        // Level 3: Force Logout if forceLogoutBefore is newer than user's lastLoginAt
        if (!IS_PREVIEW_HOST && fbUser && meta.forceLogoutBefore) {
          const cutoffMs = Date.parse(meta.forceLogoutBefore);
          const lastLoginIso = getLastLoginAt(fbUser.uid);
          const lastLoginMs = lastLoginIso ? Date.parse(lastLoginIso) : 0;
          if (Number.isFinite(cutoffMs) && (!Number.isFinite(lastLoginMs) || lastLoginMs < cutoffMs)) {
            clearEphemeralClientState();
            clearLastLoginAt(fbUser.uid);
            await signOutUser().catch(() => {});
            setAuthBanner({
              message: meta.updateNotice || DEFAULT_FORCE_LOGOUT_NOTICE,
              persistent: true,
            });
            return;
          }
        }
        if (!IS_PREVIEW_HOST && fbUser && !getLastLoginAt(fbUser.uid)) {
          recordLastLoginAt(fbUser.uid);
        }

        // Level 2: Mandatory Reload if APP_VERSION < minSupportedVersion
        if (meta.minSupportedVersion && compareVersions(APP_VERSION, meta.minSupportedVersion) < 0) {
          setMandatoryUpdate({
            minVersion: meta.minSupportedVersion,
            notice:
              meta.updateNotice ||
              '필수 업데이트가 적용되었습니다. 최신 버전으로 새로고침해 주세요.',
          });
          return;
        }
        setMandatoryUpdate(null);

        // Level 1: Soft Update Banner if server latestVersion differs from APP_VERSION
        if (meta.latestVersion && meta.latestVersion !== APP_VERSION) {
          setSoftUpdateVersion(meta.latestVersion);
        } else {
          setSoftUpdateVersion(null);
        }
      } catch {
        // non-fatal policy check failure
      }
    },
    [fbUser]
  );

  useEffect(() => {
    checkAppPolicy(true);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        checkAppPolicy(false);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [checkAppPolicy]);

  const handleUpdateAppPolicy = async (payload: {
    minSupportedVersion: string;
    forceLogoutBefore: string;
    updateNotice: string;
  }) => {
    if (!isLiveMode) {
      setAppPolicy({
        latestVersion: APP_VERSION,
        ...payload,
        updatedAt: new Date().toISOString(),
      });
      setAuthBanner({ message: '미리보기 모드에서 업데이트 정책을 테스트 적용했습니다.' });
      return;
    }
    if (!(await ensureSignedInForWrite())) return;
    // If admin triggers forceLogoutBefore=now, update admin's own lastLoginAt so admin isn't booted immediately
    if (payload.forceLogoutBefore && fbUser) {
      recordLastLoginAt(fbUser.uid, new Date(Date.now() + 2000).toISOString());
    }
    const res = await api.updateAppPolicy(payload);
    if (res.policy) setAppPolicy(res.policy);
    setAuthBanner({
      message: payload.forceLogoutBefore
        ? '업데이트 · 강제 재로그인 정책이 적용되었습니다.'
        : '서비스 업데이트 정책이 저장되었습니다.',
    });
  };

  const handlePullRefresh = useCallback(async () => {
    await checkAppPolicy(true);
    // 1) Check if a newer frontend bundle was deployed (useful in mobile PWA standalone mode)
    try {
      const curScript = document.querySelector('script[type="module"][src*="/assets/"]');
      const curSrc = curScript?.getAttribute('src') || '';
      if (curSrc) {
        const htmlRes = await fetch(`/?_ptr=${Date.now()}`, { cache: 'no-store' });
        if (htmlRes.ok) {
          const html = await htmlRes.text();
          const match = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
          if (match && match[1] && match[1] !== curSrc) {
            window.location.reload();
            return;
          }
        }
      }
    } catch {
      // non-fatal; continue with data refresh
    }

    // 2) Refresh Firestore live data & trigger Strava auto-refresh if eligible
    if (fbUser && isCrewApproved && !previewMode) {
      await refreshLiveData();
      api
        .autoRefreshStrava()
        .then((res) => {
          if (Array.isArray(res?.triggeredUids) && res.triggeredUids.length > 0) {
            window.setTimeout(() => {
              refreshLiveData().catch(() => {});
            }, 3000);
          }
        })
        .catch(() => {});
    }
    setTabReloadKey((k) => k + 1);
    setNoticeCheckTick((t) => t + 1);
  }, [checkAppPolicy, fbUser, isCrewApproved, previewMode, refreshLiveData]);

  const sampleRidersForSeason =
    seasonYear === 2025
      ? INITIAL_RIDERS_2025
      : seasonYear === 2026
        ? INITIAL_RIDERS_2026
        : INITIAL_RIDERS;
  const sampleGranFondosForSeason =
    seasonYear === 2025
      ? INITIAL_GRAN_FONDOS_2025
      : seasonYear === 2026
        ? INITIAL_GRAN_FONDOS_2026
        : INITIAL_GRAN_FONDOS;

  // Compose live riders (strictly real crew members only — no virtual/sample users in live mode)
  const liveRiders = useMemo<RiderProfile[]>(() => {
    return Object.values(liveUserDocs).map((u) => {
      const uid = String(u.uid || '');
      const priv = fbUser && uid === fbUser.uid ? liveMyPrivate : undefined;
      return buildEmptyRiderFromUserDoc(
        u,
        priv,
        liveSummaryDocs[`${seasonYear}_${uid}`],
        liveSummaryDocs[`2026_${uid}`]
      );
    });
  }, [fbUser, liveMyPrivate, liveSummaryDocs, liveUserDocs, seasonYear]);

  const effectiveUid = isLiveMode && fbUser ? fbUser.uid : CURRENT_USER_UID;
  const effectiveRiders = useMemo<RiderProfile[]>(
    () => normalizeCrewOrderAndColors(isLiveMode ? liveRiders : sampleRidersForSeason, effectiveUid),
    [effectiveUid, isLiveMode, liveRiders, sampleRidersForSeason]
  );
  const effectiveRole: UserRole = isLiveMode ? liveRole : demoRole;

  const currentUser = useMemo<RiderProfile>(() => {
    if (isLiveMode && fbUser) {
      const found = effectiveRiders.find((r) => r.uid === fbUser.uid);
      if (found) return found;
      return buildEmptyRiderFromUserDoc(
        { uid: fbUser.uid, displayName: fbUser.displayName || '나', role: liveRole },
        liveMyPrivate
      );
    }
    return effectiveRiders.find((r) => r.uid === CURRENT_USER_UID) ?? effectiveRiders[0];
  }, [effectiveRiders, fbUser, isLiveMode, liveMyPrivate, liveRole]);

  const myStatsByYear = useMemo<
    Record<
      SeasonYear,
      {
        distanceKm: number;
        elevationM: number;
        projectedYearEndKm: number;
        projectedYearEndElevM: number;
        eddingtonE: number;
        eddingtonNextDaysNeeded: number;
      }
    >
  >(() => {
    const empty = {
      distanceKm: 0,
      elevationM: 0,
      projectedYearEndKm: 0,
      projectedYearEndElevM: 0,
      eddingtonE: 0,
      eddingtonNextDaysNeeded: 1,
    };
    const pick = (yr: SeasonYear) => {
      if (isLiveMode && fbUser) {
        const s = liveSummaryDocs[`${yr}_${fbUser.uid}`] as
          | {
              totals?: RiderProfile['totals'];
              rhythm?: RiderProfile['rhythm'];
            }
          | undefined;
        if (!s?.totals) return empty;
        return {
          distanceKm: Math.round(Number(s.totals.distanceKm) || 0),
          elevationM: Math.round(Number(s.totals.elevationM) || 0),
          projectedYearEndKm: Math.round(Number(s.totals.projectedYearEndKm) || 0),
          projectedYearEndElevM: Math.round(Number(s.totals.projectedYearEndElevM) || 0),
          eddingtonE: Number(s.rhythm?.eddingtonE) || 0,
          eddingtonNextDaysNeeded: Number(s.rhythm?.eddingtonNextDaysNeeded) || 1,
        };
      }
      const pool =
        yr === 2025 ? INITIAL_RIDERS_2025 : yr === 2026 ? INITIAL_RIDERS_2026 : INITIAL_RIDERS;
      const r = pool.find((x) => x.uid === CURRENT_USER_UID) ?? pool[0];
      if (!r) return empty;
      return {
        distanceKm: Math.round(r.totals.distanceKm),
        elevationM: Math.round(r.totals.elevationM),
        projectedYearEndKm: Math.round(r.totals.projectedYearEndKm),
        projectedYearEndElevM: Math.round(r.totals.projectedYearEndElevM),
        eddingtonE: r.rhythm.eddingtonE,
        eddingtonNextDaysNeeded: r.rhythm.eddingtonNextDaysNeeded,
      };
    };
    return {
      2025: pick(2025),
      2026: pick(2026),
      2027: pick(2027),
    };
  }, [fbUser, isLiveMode, liveSummaryDocs]);

  // Preview-mode local crew selection (live mode stores on Firestore users/{uid})
  const [previewCrewState, setPreviewCrewState] = useState<{
    selectedUids: string[];
    hasSaved: boolean;
  }>(() => {
    try {
      const raw = localStorage.getItem('rcl.preview.crewSelection');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.selectedUids)) {
          return {
            selectedUids: parsed.selectedUids.slice(0, MAX_CREW_SELECTION),
            hasSaved: Boolean(parsed.hasSaved),
          };
        }
      }
    } catch {
      // ignore
    }
    return {
      selectedUids: DEFAULT_PREVIEW_CREW_SELECTION,
      hasSaved: true,
    };
  });

  const effectiveHasSavedCrewSelection = isLiveMode
    ? Boolean(currentUser.hasSavedCrewSelection)
    : previewCrewState.hasSaved;

  // Cumulative verified co-ride count with currentUser across 2025, 2026, and 2027
  const coRidesSince2025ByUid = useMemo<Record<string, number>>(() => {
    const totals: Record<string, number> = {};
    const seasons: SeasonYear[] = [2025, 2026, 2027];

    const buildLiveInput = (uid: string, yr: SeasonYear): CoRideRiderInput => {
      const userDoc = liveUserDocs[uid];
      const summary = liveSummaryDocs[`${yr}_${uid}`];
      return {
        uid,
        stravaConnected: Boolean(userDoc?.stravaConnected),
        rideSessions: Array.isArray(summary?.rideSessions)
          ? (summary.rideSessions as RideSessionFingerprint[])
          : undefined,
        daily: Array.isArray(summary?.daily)
          ? (summary.daily as { date: string; km?: number; count?: number }[])
          : [],
      };
    };

    for (const peer of effectiveRiders) {
      if (peer.uid === currentUser.uid) continue;
      let sum = 0;
      for (const yr of seasons) {
        if (isLiveMode) {
          const selfIn = buildLiveInput(currentUser.uid, yr);
          const peerIn = buildLiveInput(peer.uid, yr);
          sum += computeVerifiedCoRideCount(selfIn, peerIn).count;
        } else {
          const pool =
            yr === 2025 ? INITIAL_RIDERS_2025 : yr === 2026 ? INITIAL_RIDERS_2026 : INITIAL_RIDERS;
          const selfIn = pool.find((r) => r.uid === currentUser.uid);
          const peerIn = pool.find((r) => r.uid === peer.uid);
          if (selfIn && peerIn) {
            sum += computeVerifiedCoRideCount(selfIn, peerIn).count;
          }
        }
      }
      totals[peer.uid] = sum;
    }
    return totals;
  }, [currentUser.uid, effectiveRiders, isLiveMode, liveSummaryDocs, liveUserDocs]);

  const effectiveSelectedCrewUids = useMemo<string[]>(() => {
    const riderByUid = new Map(effectiveRiders.map((r) => [r.uid, r]));
    if (effectiveHasSavedCrewSelection) {
      const raw = isLiveMode ? currentUser.selectedCrewUids ?? [] : previewCrewState.selectedUids;
      return raw
        .filter((id) => {
          if (id === currentUser.uid) return false;
          const peer = riderByUid.get(id);
          if (!peer) return false;
          return !isPeerBlockedByCoRide(currentUser, peer, coRidesSince2025ByUid);
        })
        .slice(0, MAX_CREW_SELECTION);
    }
    return computeDefaultTop5Crew(effectiveRiders, currentUser.uid, coRidesSince2025ByUid).selectedUids;
  }, [
    coRidesSince2025ByUid,
    currentUser,
    effectiveHasSavedCrewSelection,
    effectiveRiders,
    isLiveMode,
    previewCrewState.selectedUids,
  ]);

  const myRegisteredMeCount = useMemo(() => {
    const sharedPool = effectiveRiders.filter(
      (r) => r.uid === currentUser.uid || r.shareInCrew
    );
    return computeCrewRelations(sharedPool, currentUser.uid, effectiveSelectedCrewUids)
      .registeredMeCount;
  }, [currentUser.uid, effectiveRiders, effectiveSelectedCrewUids]);

  // Auto-persist deselection if a previously selected Strava-unconnected peer connects Strava
  // and has 0 cumulative co-rides with currentUser since 2025.
  const lastAutoPruneKeyRef = useRef<string>('');
  useEffect(() => {
    if (!effectiveHasSavedCrewSelection || !currentUser.stravaConnected) return;
    if (isLiveMode && (!liveUsersLoaded || !liveSummariesLoaded)) return;

    const raw = isLiveMode ? currentUser.selectedCrewUids ?? [] : previewCrewState.selectedUids;
    if (raw.length === 0) return;

    const hasSyncedSessionsForUid = (uid: string): boolean => {
      if (!isLiveMode) return true;
      return ([2025, 2026, 2027] as const).some((yr) =>
        Array.isArray(liveSummaryDocs[`${yr}_${uid}`]?.rideSessions)
      );
    };
    if (isLiveMode && !hasSyncedSessionsForUid(currentUser.uid)) return;

    const riderByUid = new Map(effectiveRiders.map((r) => [r.uid, r]));
    const pruned = raw
      .filter((id) => {
        if (id === currentUser.uid) return false;
        const peer = riderByUid.get(id);
        if (!peer) return true;
        if (isLiveMode && peer.stravaConnected && !hasSyncedSessionsForUid(peer.uid)) {
          return true; // Wait until peer has synced rideSessions before auto-pruning
        }
        return !isPeerBlockedByCoRide(currentUser, peer, coRidesSince2025ByUid);
      })
      .slice(0, MAX_CREW_SELECTION);

    if (pruned.length === raw.length) return;
    const pruneKey = `${currentUser.uid}:${raw.join(',')}->${pruned.join(',')}`;
    if (lastAutoPruneKeyRef.current === pruneKey) return;
    lastAutoPruneKeyRef.current = pruneKey;

    if (isLiveMode) {
      api.updateProfile({ selectedCrewUids: pruned }).catch(() => {});
    } else {
      const next = { selectedUids: pruned, hasSaved: true };
      setPreviewCrewState(next);
      try {
        localStorage.setItem('rcl.preview.crewSelection', JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }, [
    coRidesSince2025ByUid,
    currentUser,
    effectiveHasSavedCrewSelection,
    effectiveRiders,
    isLiveMode,
    liveSummariesLoaded,
    liveSummaryDocs,
    liveUsersLoaded,
    previewCrewState.selectedUids,
  ]);

  // Global filtered crew list: always includes currentUser FIRST (#FC4C02) + up to 9 selected crew members (max 10 total) with maximally distinct colors
  const visibleCrewRiders = useMemo<RiderProfile[]>(() => {
    const allowed = new Set<string>([currentUser.uid, ...effectiveSelectedCrewUids]);
    const filtered = effectiveRiders.filter((r) => allowed.has(r.uid));
    const list = filtered.some((r) => r.uid === currentUser.uid)
      ? filtered
      : [currentUser, ...filtered];
    return normalizeCrewOrderAndColors(list, currentUser.uid);
  }, [currentUser, effectiveRiders, effectiveSelectedCrewUids]);

  const handleSaveCrewSelection = async (selectedUids: string[]) => {
    const riderByUid = new Map(effectiveRiders.map((r) => [r.uid, r]));
    const cleanSelected = selectedUids
      .filter((id) => {
        if (id === currentUser.uid) return false;
        const peer = riderByUid.get(id);
        if (!peer) return false;
        return !isPeerBlockedByCoRide(currentUser, peer, coRidesSince2025ByUid);
      })
      .slice(0, MAX_CREW_SELECTION);
    if (isLiveMode) {
      if (!(await ensureSignedInForWrite())) return;
      await api.updateProfile({
        selectedCrewUids: cleanSelected,
      });
    } else {
      const next = { selectedUids: cleanSelected, hasSaved: true };
      setPreviewCrewState(next);
      try {
        localStorage.setItem('rcl.preview.crewSelection', JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  };

  const effectiveGranFondos = useMemo<GranFondoEvent[]>(() => {
    const prefix = `${seasonYear}-`;
    if (!isLiveMode) {
      return sampleGranFondosForSeason.filter((ev) => ev.eventDate.startsWith(prefix));
    }
    const seasonLive = liveGfDocs.filter((ev) => ev.eventDate.startsWith(prefix));
    if (seasonLive.length === 0) {
      return INITIAL_GRAN_FONDOS.filter((ev) => ev.eventDate.startsWith(prefix)).map((ev) => ({
        ...ev,
        rsvps: [],
        results: [],
      }));
    }
    return seasonLive.map((ev) => ({
      ...ev,
      rsvps: liveRsvps.filter((r) => r.eventId === ev.id),
      results: liveResults.filter((r) => r.eventId === ev.id),
    }));
  }, [isLiveMode, liveGfDocs, liveResults, liveRsvps, sampleGranFondosForSeason, seasonYear]);

  // Keep selectedEventId in sync with active season events in both live and preview modes
  useEffect(() => {
    setSelectedEventId((cur) =>
      effectiveGranFondos.some((e) => e.id === cur) ? cur : effectiveGranFondos[0]?.id || cur
    );
  }, [seasonYear, effectiveGranFondos]);

  const effectiveFeedback = isLiveMode ? liveFeedback : INITIAL_FEEDBACK;

  // Deferred Google Sign-In helper for any save action
  const ensureSignedInForWrite = async (): Promise<boolean> => {
    if (IS_PREVIEW_HOST) {
      setAuthBanner({
        message: '미리보기 전용 사이트입니다. 실서비스에서 로그인해 기록을 저장하세요.',
        externalUrl: LIVE_MVP_URL,
      });
      return false;
    }
    if (auth.currentUser && isCrewApproved) return true;
    if (auth.currentUser && needsInvite) {
      setAuthBanner({ message: '초대 코드 인증 및 관리자 승인을 먼저 완료해 주세요.' });
      return false;
    }
    const res = await signInWithGoogle();
    if (!res.ok) {
      setAuthBanner({
        message: res.errorMessage || '저장하려면 Google 계정이 필요합니다.',
        externalUrl: res.needsExternalBrowser ? res.standaloneUrl : undefined,
      });
      return false;
    }
    if (auth.currentUser) {
      recordFreshLoginAfterPolicy(auth.currentUser.uid, appPolicy?.forceLogoutBefore);
    }
    return false; // Auth listener will bootstrap user; next click writes to live Firestore
  };

  const handleSignInClick = async () => {
    if (IS_PREVIEW_HOST) {
      window.location.href = LIVE_MVP_URL;
      return;
    }
    const res = await signInWithGoogle();
    if (!res.ok && (res.errorMessage || res.needsExternalBrowser)) {
      setAuthBanner({
        message: res.errorMessage || '새 창에서 열어 Google 로그인을 완료해 주세요.',
        externalUrl: res.needsExternalBrowser ? res.standaloneUrl : undefined,
      });
    } else {
      if (auth.currentUser) {
        recordFreshLoginAfterPolicy(auth.currentUser.uid, appPolicy?.forceLogoutBefore);
      }
      setAuthBanner(null);
    }
  };

  const handleRequestSelfInvite = async () => {
    const res = await api.requestSelfInvite();
    if (res.alreadyApproved) {
      await runBootstrap();
    } else {
      setApprovalStatus('code_required');
    }
  };

  const handleRedeemInvite = async (code: string) => {
    const res = await api.redeemInvite(code);
    if (res.ok) {
      const redeemedMode = (res.user as Record<string, unknown> | undefined)?.preferredViewMode;
      if (isValidViewMode(redeemedMode)) {
        setExplicitViewMode(redeemedMode);
        setStoredViewMode(redeemedMode);
      }
      if (res.approvalStatus === 'approved') {
        setApprovalStatus('approved');
        setNeedsInvite(false);
        setIsCrewApproved(true);
      } else {
        setApprovalStatus('pending_approval');
        setNeedsInvite(true);
        setIsCrewApproved(false);
      }
    }
  };

  // Direct Firestore owner write for Gran Fondo RSVP
  const handleToggleRsvp = async (eventId: string, courseId: string) => {
    if (!(await ensureSignedInForWrite()) || !auth.currentUser) return;
    const uid = auth.currentUser.uid;
    const existing = liveRsvps.find((r) => r.eventId === eventId && r.uid === uid);
    const docId = `${eventId}_${uid}`;
    try {
      await setDoc(doc(db, 'granFondoRsvps', docId), {
        eventId,
        ownerId: uid,
        courseId,
        attending: existing ? !existing.attending : true,
        targetTimeMin: existing?.targetTimeMin ?? 300,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `granFondoRsvps/${docId}`);
    }
  };

  const handleUpdateRsvpCourse = async (
    eventId: string,
    courseId: string,
    targetTimeMin: number
  ) => {
    if (!(await ensureSignedInForWrite()) || !auth.currentUser) return;
    const uid = auth.currentUser.uid;
    const docId = `${eventId}_${uid}`;
    try {
      await setDoc(doc(db, 'granFondoRsvps', docId), {
        eventId,
        ownerId: uid,
        courseId,
        attending: true,
        targetTimeMin,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `granFondoRsvps/${docId}`);
    }
  };

  const handleAddGranFondo = async (payload: {
    title: string;
    eventDate: string;
    location: string;
    courseName: string;
    distanceKm: number;
    elevationM: number;
    cutoffHours: number;
    isFeatured: boolean;
  }) => {
    if (!(await ensureSignedInForWrite())) return;
    const res = await api.createGranFondo(payload);
    if (res.event?.approvalStatus === 'pending') {
      setAuthBanner({
        message: '그란폰도 등록 요청이 접수되었습니다. 관리자 승인 후 크루 전체에 공개됩니다.',
      });
    } else if (res.event?.id) {
      setSelectedEventId(String(res.event.id));
    }
  };

  const handleCreateFeedback = async (payload: {
    category: FeedbackCategory;
    title: string;
    description: string;
  }) => {
    if (!(await ensureSignedInForWrite())) return;
    await api.createFeedback(payload);
  };

  const handleToggleFeedbackUpvote = async (id: string) => {
    if (!(await ensureSignedInForWrite())) return;
    await api.toggleFeedbackVote(id);
  };

  const handleUpdateFeedbackStatus = async (
    id: string,
    status: FeedbackStatus,
    adminNote?: string
  ) => {
    if (!(await ensureSignedInForWrite())) return;
    await api.updateFeedbackStatus(id, status, adminNote);
  };

  const handleUpdateGoals = async (
    year: SeasonYear,
    distanceKm: number,
    elevationM: number
  ) => {
    if (!(await ensureSignedInForWrite())) return;
    await api.updateProfile({
      goalsByYear: {
        [String(year)]: { distanceKm, elevationM },
      },
    });
  };

  const handleUpdatePrivateSettings = async (payload: {
    weightKg: number | null;
    ftpWatts: number | null;
    maxHr: number | null;
    effectiveDate?: string;
    history?: BiometricHistoryEntry[];
    shareInCrew: boolean;
    shareWkg: boolean;
    autoPostStravaDescription?: boolean;
  }): Promise<{ resynced: boolean }> => {
    if (!(await ensureSignedInForWrite()) || !auth.currentUser) {
      return { resynced: false };
    }
    const res = await api.updatePrivateSettings({
      weightKg: payload.weightKg,
      ftpWatts: payload.ftpWatts,
      maxHr: payload.maxHr,
      effectiveDate: payload.effectiveDate,
      history: payload.history,
      shareInCrew: payload.shareInCrew,
      shareWkg: payload.shareWkg,
      ...(typeof payload.autoPostStravaDescription === 'boolean'
        ? { autoPostStravaDescription: payload.autoPostStravaDescription }
        : {}),
    });
    if (res.privateSettings) {
      setLiveMyPrivate(res.privateSettings);
    }
    if (res.resynced) {
      await refreshLiveData();
    }
    return { resynced: Boolean(res.resynced) };
  };

  const handleConnectStrava = async (onboarding?: boolean) => {
    if (!(await ensureSignedInForWrite())) return;
    const { url } = await api.getStravaConnectUrl(onboarding === true);
    window.location.assign(url);
  };

  const handleManualSync = async () => {
    if (!(await ensureSignedInForWrite())) return;
    await api.syncStrava();
  };

  const handleDisconnectStrava = async () => {
    if (!(await ensureSignedInForWrite())) return;
    await api.disconnectStrava();
  };

  const handleRefreshPendingUsers = async () => {
    if (!(await ensureSignedInForWrite())) return;
    const res = await api.listPendingUsers();
    setPendingUsers(res.pending);
  };

  const handleRefreshLoginLogs = async () => {
    if (!isLiveMode) return;
    const res = await api.listAdminLoginLogs();
    setAdminLoginLogs(res.logs);
    setAdminReauthByUid(res.reauthByUid || {});
  };

  const prevSeasonDailyForCurrentUser = useMemo<DailyActivityBucket[]>(() => {
    if (seasonYear <= 2025) return [];
    const prevYear = (seasonYear - 1) as SeasonYear;
    if (isLiveMode && fbUser) {
      const s = liveSummaryDocs[`${prevYear}_${fbUser.uid}`] as
        | { daily?: DailyActivityBucket[] }
        | undefined;
      return Array.isArray(s?.daily) ? s.daily : [];
    }
    const prevSampleList = prevYear === 2026 ? INITIAL_RIDERS_2026 : INITIAL_RIDERS_2025;
    return prevSampleList.find((r) => r.uid === currentUser.uid)?.daily ?? [];
  }, [currentUser.uid, fbUser, isLiveMode, liveSummaryDocs, seasonYear]);

  const effectiveLoginLogs = useMemo<LoginLogEntry[]>(() => {
    if (isLiveMode) return adminLoginLogs;
    // Sample 7-week login logs in Preview mode when role === 'admin'
    const now = Date.now();
    return [
      {
        id: 'preview-log-1',
        uid: CURRENT_USER_UID,
        displayName: currentUser.name,
        role: 'admin',
        loginAt: new Date(now - 2 * 3600 * 1000).toISOString(),
        lastSeenAt: new Date(now - 10 * 60 * 1000).toISOString(),
        durationSec: 495,
        stravaConnected: true,
        crewCount: effectiveSelectedCrewUids.length,
        deviceType: 'mobile',
        viewMode: 'easy',
      },
      {
        id: 'preview-log-2',
        uid: 'rider-seoyeon',
        displayName: '박서연',
        role: 'member',
        loginAt: new Date(now - 18 * 3600 * 1000).toISOString(),
        lastSeenAt: new Date(now - 17 * 3600 * 1000).toISOString(),
        durationSec: 320,
        stravaConnected: true,
        crewCount: 3,
        deviceType: 'mobile',
        viewMode: 'easy',
      },
      {
        id: 'preview-log-3',
        uid: 'rider-junho',
        displayName: '이준호',
        role: 'member',
        loginAt: new Date(now - 5 * 24 * 3600 * 1000).toISOString(),
        lastSeenAt: new Date(now - 5 * 24 * 3600 * 1000 + 180000).toISOString(),
        durationSec: 185,
        stravaConnected: true,
        crewCount: 3,
        deviceType: 'desktop',
        viewMode: 'detailed',
      },
      {
        id: 'preview-log-4',
        uid: 'rider-jiwoo',
        displayName: '한지우',
        role: 'member',
        loginAt: new Date(now - 21 * 24 * 3600 * 1000).toISOString(),
        lastSeenAt: new Date(now - 21 * 24 * 3600 * 1000 + 95000).toISOString(),
        durationSec: 95,
        stravaConnected: false,
        crewCount: 2,
        deviceType: 'mobile',
        viewMode: 'easy',
      },
    ];
  }, [adminLoginLogs, currentUser.name, effectiveSelectedCrewUids.length, isLiveMode]);

  const handleApproveUser = async (uid: string) => {
    if (!(await ensureSignedInForWrite())) return;
    await api.approveUser(uid);
    setPendingUsers((prev) => prev.filter((p) => p.uid !== uid));
  };

  const handleRejectUser = async (uid: string) => {
    if (!(await ensureSignedInForWrite())) return;
    await api.rejectUser(uid);
    setPendingUsers((prev) => prev.filter((p) => p.uid !== uid));
  };

  // 4-step Onboarding Wizard & Blind Gate
  const step1Complete = Boolean(currentUser.stravaConnected && !needsStravaReauth);
  const step2Complete = Boolean(
    currentUser.privateSettings.weightKg &&
      currentUser.privateSettings.weightKg > 0 &&
      (currentUser.onboardingStep2Confirmed ||
        (typeof currentUser.privateSettings.ftpWatts === 'number' &&
          currentUser.privateSettings.ftpWatts > 0))
  );
  const step3Complete = Boolean(
    effectiveSelectedCrewUids.length > 0 || currentUser.onboardingStep3SkippedNoCoRiders
  );
  const isOnboardingComplete = Boolean(
    step1Complete && step2Complete && step3Complete && currentUser.onboardingCompletedAt
  );
  const needsOnboardingWizard = Boolean(
    isLiveMode &&
      fbUser &&
      liveUsersLoaded &&
      livePrivateLoaded &&
      !isOnboardingComplete
  );
  const isBlindedByOnboarding = Boolean(needsOnboardingWizard && activeTab !== 'myride');

  const initialOnboardingStep = useMemo<OnboardingStep>(() => {
    if (!step1Complete) return 1;
    if (onboardingUrlStep && onboardingUrlStep >= 1 && onboardingUrlStep <= 4) {
      return onboardingUrlStep;
    }
    if (!step2Complete) return 2;
    if (!step3Complete) return 3;
    return 4;
  }, [step1Complete, step2Complete, step3Complete, onboardingUrlStep]);

  const handleOnboardingSaveStep2 = async (payload: {
    weightKg: number;
    ftpWatts: number | null;
    shareWkg: boolean;
  }) => {
    if (!(await ensureSignedInForWrite())) return;
    const res = await api.updatePrivateSettings({
      weightKg: payload.weightKg,
      ftpWatts: payload.ftpWatts,
      maxHr:
        typeof currentUser.privateSettings.maxHr === 'number'
          ? currentUser.privateSettings.maxHr
          : null,
      shareWkg: payload.shareWkg,
      shareInCrew: currentUser.shareInCrew,
    });
    if (res.privateSettings) {
      setLiveMyPrivate(res.privateSettings);
    }
    await api.updateProfile({
      shareWkg: payload.shareWkg,
      onboardingStep2Confirmed: true,
    });
  };

  const handleOnboardingSaveStep3 = async (payload: {
    selectedCrewUids: string[];
    skippedNoCoRiders: boolean;
  }) => {
    if (!(await ensureSignedInForWrite())) return;
    await api.updateProfile({
      selectedCrewUids: payload.selectedCrewUids,
      onboardingStep3SkippedNoCoRiders: payload.skippedNoCoRiders,
    });
  };

  const handleCompleteOnboarding = async () => {
    if (!(await ensureSignedInForWrite())) return;
    await api.updateProfile({
      onboardingCompleted: true,
    });
    setOnboardingUrlStep(null);
    setActiveTab('overview');
    scrollToPageTop();
  };

  // Notice layer popup: shown on initial Landing Gate (login/preview) AND on Overview after approved sign-in
  const noticePopupEligible = useMemo(
    () => Boolean(LATEST_NOTICE && shouldShowNoticePopup(LATEST_NOTICE.id)),
    [noticeCheckTick]
  );
  const showNoticeOnGate = Boolean(showLandingGate && noticePopupEligible && !noticeClosedOnGate);
  const showNoticeOnOverview = Boolean(
    isLiveMode &&
      liveUsersLoaded &&
      activeTab === 'overview' &&
      !needsOnboardingWizard &&
      !showInviteGate &&
      noticePopupEligible &&
      !noticeClosedOnOverview
  );
  const showNoticeModal = showNoticeOnGate || showNoticeOnOverview;

  const handleCloseNotice = useCallback(() => {
    if (showNoticeOnGate) setNoticeClosedOnGate(true);
    if (showNoticeOnOverview) setNoticeClosedOnOverview(true);
  }, [showNoticeOnGate, showNoticeOnOverview]);

  const handleDismissNoticeToday = useCallback(() => {
    if (LATEST_NOTICE) dismissNoticeForToday(LATEST_NOTICE.id);
    setNoticeClosedOnGate(true);
    setNoticeClosedOnOverview(true);
    setNoticeCheckTick((t) => t + 1);
  }, []);

  const handleDismissNoticeForever = useCallback(() => {
    if (LATEST_NOTICE) dismissNoticeForever(LATEST_NOTICE.id);
    setNoticeClosedOnGate(true);
    setNoticeClosedOnOverview(true);
    setNoticeCheckTick((t) => t + 1);
  }, []);

  const needsStravaSync = useMemo(() => {
    if (!isLiveMode || !currentUser.stravaConnected || needsStravaReauth) return false;
    const missingMonthlyMatrix =
      currentUser.totals.rides > 0 &&
      (!currentUser.rhythm.monthlyHourMatrix ||
        currentUser.rhythm.monthlyHourMatrix.length === 0 ||
        !currentUser.indoorOutdoor);
    if (missingMonthlyMatrix) return true;
    const raw = (currentUser.lastSyncedAt || '').trim();
    if (!raw || raw === '미연동') return true;
    const iso = /^\d{4}-\d{2}-\d{2}T/.test(raw)
      ? raw
      : /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw)
        ? `${raw.replace(' ', 'T')}${raw.length === 16 ? ':00Z' : 'Z'}`
        : '';
    if (!iso) return false;
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return false;
    return Date.now() - dt.getTime() > 24 * 60 * 60 * 1000;
  }, [currentUser, isLiveMode, needsStravaReauth]);

  const used2026GoalDefault = useMemo(() => {
    if (!isLiveMode || currentUser.hasSavedGoals) return false;
    const s2026 = liveSummaryDocs[`2026_${currentUser.uid}`] as
      | { totals?: { distanceKm?: number; elevationM?: number } }
      | undefined;
    return Boolean(
      s2026?.totals &&
        ((s2026.totals.distanceKm || 0) >= 100 || (s2026.totals.elevationM || 0) >= 100)
    );
  }, [currentUser.hasSavedGoals, currentUser.uid, isLiveMode, liveSummaryDocs]);

  const openFeedbackCount = useMemo(
    () => effectiveFeedback.filter((f) => f.status !== 'completed').length,
    [effectiveFeedback]
  );

  const connectedStravaCount = useMemo(
    () =>
      isLiveMode
        ? Object.values(liveUserDocs).filter((u) => Boolean(u.stravaConnected)).length
        : INITIAL_RIDERS.filter((r) => r.stravaConnected).length,
    [isLiveMode, liveUserDocs]
  );

  const handleToggleTheme = useCallback(() => {
    setTheme((t) => {
      const next: ThemeMode = t === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(getThemeStorageKey(), next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  if (!IS_PREVIEW_HOST && !authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--bg-page)] text-[var(--text-primary)]">
        <img
          src="/rcl-logo.png"
          alt="RCL"
          className="w-14 h-14 rounded-2xl shadow-lg shadow-[#FC4C02]/30 animate-pulse object-contain"
        />
        <div className="text-xs font-semibold text-[var(--text-muted)]">
          RideCrew League 불러오는 중...
        </div>
      </div>
    );
  }

  const detailedFallback = (
    <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center text-xs font-semibold text-[var(--text-muted)]">
      상세 분석 차트를 불러오는 중...
    </div>
  );

  const renderMobileHomeBanner = (positionClass: string) =>
    homeInstall.showOverviewBanner ? (
      <div
        role="region"
        aria-label="홈 화면 바로가기 추가 안내"
        className={`md:hidden ${positionClass} rounded-2xl border border-[#FC4C02]/35 bg-[var(--bg-card)] shadow-md shadow-[#FC4C02]/10 px-3 py-2.5 flex items-center justify-between gap-2`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="/rcl-logo.png"
            alt="RCL"
            className="w-8 h-8 rounded-xl shadow-xs shrink-0 object-contain"
          />
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-[var(--text-primary)] leading-tight truncate">
              RCL을 앱처럼 홈 화면에 추가해 보세요
            </div>
            <div className="text-[11px] text-[var(--text-muted)] leading-snug truncate">
              아이콘 한 번 터치로 바로 접속할 수 있어요
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              homeInstall.triggerInstall().catch(() => {});
            }}
            className="px-2.5 py-1.5 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-[11px] font-extrabold whitespace-nowrap cursor-pointer shadow-xs"
          >
            바로가기 추가
          </button>
          <button
            type="button"
            onClick={homeInstall.dismissOverviewBanner}
            aria-label="홈 화면 추가 안내 닫기"
            title="이미 추가했거나 닫기"
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    ) : null;

  return (
    <>
      <div
        className={
          isGateLocked
            ? 'blur-sm pointer-events-none select-none transition-[filter] duration-200'
            : ''
        }
        aria-hidden={isGateLocked || undefined}
      >
        <Shell
          activeTab={activeTab}
          onChangeTab={handleChangeTab}
          seasonYear={seasonYear}
          onChangeSeasonYear={setSeasonYear}
          viewMode={viewMode}
          onChangeViewMode={handleChangeViewMode}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onOpenGlossary={() => setGlossaryOpen(true)}
          onOpenFeedback={() => setFeedbackOpen(true)}
          onPullRefresh={handlePullRefresh}
          openFeedbackCount={openFeedbackCount}
          pendingApprovalCount={isLiveMode && liveRole === 'admin' ? pendingUsers.length : 0}
          lastSyncedLabel={currentUser.lastSyncedAt}
          signedInUser={
            !IS_PREVIEW_HOST && fbUser
              ? {
                  displayName: currentUser.name,
                  email: fbUser.email || '',
                  isAdmin: liveRole === 'admin',
                }
              : null
          }
          onSignIn={handleSignInClick}
          onSignOut={() => {
            signOutUser().catch(() => {});
          }}
        >
          {/* Status / Auth / Preview Strip */}
          {softUpdateVersion && !mandatoryUpdate && !isGateLocked && (
            <div
              role="status"
              aria-live="polite"
              className="mb-3 rounded-xl border border-[#FC4C02]/45 bg-[#FC4C02]/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-xs"
            >
              <span className="font-semibold text-[var(--text-primary)]">
                새 버전(<strong className="num text-[var(--brand)]">{softUpdateVersion}</strong>)이 업데이트되었습니다.
                {appPolicy?.updateNotice ? ` ${appPolicy.updateNotice}` : ''}
              </span>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3 py-1 rounded-lg bg-[#FC4C02] hover:bg-[#e54400] text-white font-bold whitespace-nowrap cursor-pointer"
              >
                지금 새로고침
              </button>
            </div>
          )}

          {homeInstall.installToast && !isGateLocked && (
            <div
              role="status"
              aria-live="polite"
              className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md rounded-xl bg-emerald-600 text-white px-4 py-3 text-xs font-bold shadow-xl text-center"
            >
              ✓ {homeInstall.installToast}
            </div>
          )}

          {viewModeToast && !isGateLocked && (
            <div
              role="status"
              aria-live="polite"
              data-view-mode-toast
              className="fixed bottom-18 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md rounded-2xl bg-slate-900/95 dark:bg-slate-800/95 border border-white/15 text-white px-4 py-2.5 text-xs font-bold shadow-xl text-center backdrop-blur-xs"
            >
              {viewModeToast}
            </div>
          )}

          {authBanner && !isGateLocked && (
            <div
              role="status"
              aria-live="polite"
              className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-lg rounded-xl border border-[#FC4C02]/60 bg-[var(--bg-card)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs shadow-xl"
            >
              <span className="font-bold text-[var(--text-primary)]">{authBanner.message}</span>
              <div className="flex items-center gap-2 shrink-0">
                {authBanner.externalUrl && (
                  <a
                    href={authBanner.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FC4C02] text-white font-bold"
                  >
                    {IS_PREVIEW_HOST ? '실서비스 바로가기' : '새 창에서 로그인'}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setAuthBanner(null)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] font-semibold cursor-pointer"
                >
                  닫기
                </button>
              </div>
            </div>
          )}

          {IS_DEV_STAGING_HOST && (
            <div className="mb-3 rounded-xl border border-indigo-500/45 bg-indigo-500/10 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-primary)]">
                <strong className="text-indigo-600 dark:text-indigo-400">
                  🧪 DEV 검증서버 ({APP_VERSION})
                </strong>{' '}
                · 운영서버(<span className="num font-semibold">rcl2027.cloud.run</span>) 트래픽에는 반영되지 않은 개발자 검증 전용 URL입니다.
              </span>
              <a
                href={LIVE_MVP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
              >
                현재 운영서버 열기
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          {IS_PREVIEW_HOST ? (
            <div className="mb-3 rounded-xl border border-[#FC4C02]/35 bg-[var(--bg-card)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm">
              <span className="text-[var(--text-secondary)]">
                <strong className="text-[var(--brand)]">미리보기 사이트</strong> · Google 로그인 후 초대 코드를 받아 실제 RCL 크루에 참여할 수 있습니다.
              </span>
              <a
                href={LIVE_MVP_URL}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#FC4C02] hover:bg-[#e54502] text-white font-bold whitespace-nowrap transition-colors"
              >
                실서비스 · 초대코드 받기
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ) : previewMode && fbUser && isCrewApproved ? (
            <div className="mb-3 rounded-xl border border-[#FC4C02]/45 bg-[var(--bg-card)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm">
              <span className="text-[var(--text-secondary)]">
                <strong className="text-[var(--brand)]">미리보기 모드</strong> · {seasonYear} 시즌 샘플 데이터로 둘러보는 중입니다.
              </span>
              <button
                type="button"
                onClick={() => setPreviewMode(false)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#FC4C02] hover:bg-[#e54502] text-white font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                실제 RCL로 전환하기
              </button>
            </div>
          ) : previewMode && fbUser && needsInvite ? (
            <div className="mb-3 rounded-xl border border-amber-500/45 bg-[var(--bg-card)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm">
              <span className="text-[var(--text-secondary)]">
                <strong className="text-amber-600 dark:text-amber-400">
                  {approvalStatus === 'pending_approval' ? '승인 대기 중 · 미리보기' : '초대 인증 전 · 미리보기'}
                </strong>{' '}
                · {seasonYear} 시즌 샘플 데이터로 둘러보는 중입니다.
              </span>
              <button
                type="button"
                onClick={() => setPreviewMode(false)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#FC4C02] hover:bg-[#e54502] text-white font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                {approvalStatus === 'pending_approval' ? '승인 상태 확인하기' : '초대 코드 입력으로 돌아가기'}
              </button>
            </div>
          ) : !fbUser && previewMode ? (
            <div className="mb-3 rounded-xl border border-[#FC4C02]/35 bg-[var(--bg-card)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm">
              <span className="text-[var(--text-secondary)]">
                <strong className="text-[var(--brand)]">미리보기 중</strong> · Google 로그인 후 이메일로 <strong className="text-[var(--text-primary)]">초대 코드</strong>를 받아 RCL에 참여할 수 있습니다.
              </span>
              <button
                type="button"
                onClick={handleSignInClick}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#FC4C02] hover:bg-[#e54502] text-white font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                로그인 · 초대코드 받기
              </button>
            </div>
          ) : null}

          {isBlindedByOnboarding ? (
            <OnboardingWizard
              initialStep={initialOnboardingStep}
              currentUser={currentUser}
              allRiders={effectiveRiders}
              coRidesSince2025ByUid={coRidesSince2025ByUid}
              summariesLoaded={liveSummariesLoaded}
              needsStravaReauth={needsStravaReauth}
              stravaConfigured={stravaConfigured}
              onConnectStrava={() => handleConnectStrava(true)}
              onSaveStep2={handleOnboardingSaveStep2}
              onSaveStep3={handleOnboardingSaveStep3}
              onCompleteOnboarding={handleCompleteOnboarding}
              onEnterPreview={() => {
                setPreviewMode(true);
                setActiveTab('overview');
              }}
              onOpenSettings={() => setActiveTab('myride')}
            />
          ) : (<>
          {activeTab === 'overview' && (
            <>
              <ViewModeBanner
                viewMode={viewMode}
                dismissed={viewModeBannerDismissed}
                onToggleMode={handleChangeViewMode}
                onDismiss={handleDismissViewModeBanner}
                onExpand={handleExpandViewModeBanner}
              />

              {viewModeBannerDismissed && renderMobileHomeBanner('mb-3')}

              {isLiveMode &&
                liveUsersLoaded &&
                !overviewSyncNoticeDismissed &&
                (!currentUser.stravaConnected || needsStravaReauth || needsStravaSync) && (
                  <div className="mb-3 rounded-2xl border border-[#FC4C02]/40 bg-[var(--brand-soft)]/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <div className="text-[var(--text-primary)] leading-relaxed">
                      <span className="inline-block font-extrabold text-[var(--brand)] mr-1.5">
                        {!currentUser.stravaConnected ? '[안내]' : '[공지]'}
                      </span>
                      {!currentUser.stravaConnected ? (
                        <span>
                          <strong>Strava 계정</strong>을 연동하면 내 기록과 크루 순위가 자동으로 집계됩니다.
                        </span>
                      ) : needsStravaReauth ? (
                        <span>
                          비공개(나만 보기) 라이딩 기록과 자전거(gear)·프로필 정보를 빠짐없이 불러오려면{' '}
                          <strong>Strava 권한 재연동</strong>이 필요합니다.
                        </span>
                      ) : (
                        <span>
                          새 지표(월별 골든타임 등) 반영과 최신 라이딩 기록 업데이트를 위해{' '}
                          <strong>지금 동기화</strong>를 진행해 주세요.
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!currentUser.stravaConnected ? (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await handleConnectStrava();
                            } catch (err) {
                              setAuthBanner({
                                message:
                                  err instanceof Error ? err.message : 'Strava 연동에 실패했습니다.',
                              });
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#FC4C02] hover:bg-[#e54502] text-white font-bold whitespace-nowrap cursor-pointer transition-colors"
                        >
                          Strava 연동하기
                        </button>
                      ) : needsStravaReauth ? (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await handleConnectStrava();
                            } catch (err) {
                              setAuthBanner({
                                message:
                                  err instanceof Error ? err.message : 'Strava 재연동에 실패했습니다.',
                              });
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#FC4C02] hover:bg-[#e54502] text-white font-bold whitespace-nowrap cursor-pointer transition-colors"
                        >
                          Strava 권한 재연동
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={overviewSyncing}
                          onClick={async () => {
                            setOverviewSyncing(true);
                            try {
                              await handleManualSync();
                              setAuthBanner({
                                message: '2025~2027년 Strava 기록 동기화가 완료되었습니다!',
                              });
                              setOverviewSyncNoticeDismissed(true);
                            } catch (err) {
                              setAuthBanner({
                                message:
                                  err instanceof Error ? err.message : 'Strava 동기화에 실패했습니다.',
                              });
                            } finally {
                              setOverviewSyncing(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#FC4C02] hover:bg-[#e54502] disabled:opacity-60 text-white font-bold whitespace-nowrap cursor-pointer transition-colors"
                        >
                          {overviewSyncing ? '동기화 중...' : '지금 동기화'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setOverviewSyncNoticeDismissed(true)}
                        className="px-2 py-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] font-semibold cursor-pointer"
                      >
                        닫기
                      </button>
                    </div>
                  </div>
                )}

              {viewMode === 'easy' ? (
                <EasyOverviewView
                  key={`easy-overview-${tabReloadKey}`}
                  riders={visibleCrewRiders}
                  currentUser={currentUser}
                  granFondos={effectiveGranFondos.filter((ev) => ev.approvalStatus !== 'pending')}
                  seasonYear={seasonYear}
                  onSwitchToDetailed={() => handleChangeViewMode('detailed')}
                  onGoToCompare={() => handleChangeTab('compare')}
                  onGoToGranFondo={(evId) => {
                    setSelectedEventId(evId);
                    handleChangeTab('granfondo');
                  }}
                />
              ) : (
                <Suspense fallback={detailedFallback}>
                  <OverviewTab
                    key={`overview-${tabReloadKey}`}
                    riders={visibleCrewRiders}
                    allRiders={effectiveRiders}
                    currentUser={currentUser}
                    granFondos={effectiveGranFondos.filter((ev) => ev.approvalStatus !== 'pending')}
                    seasonYear={seasonYear}
                    onChangeSeasonYear={setSeasonYear}
                    theme={theme}
                    onSelectMetricInfo={setActiveMetricInfoId}
                    onToggleRsvp={handleToggleRsvp}
                    onGoToGranFondo={(evId) => {
                      setSelectedEventId(evId);
                      handleChangeTab('granfondo');
                    }}
                  />
                </Suspense>
              )}

              {!viewModeBannerDismissed && renderMobileHomeBanner('mt-3')}
            </>
          )}

          {activeTab === 'granfondo' &&
            (viewMode === 'easy' ? (
              <EasyGranFondoView
                key={`easy-granfondo-${tabReloadKey}`}
                events={effectiveGranFondos}
                selectedEventId={selectedEventId}
                onSelectEventId={setSelectedEventId}
                riders={visibleCrewRiders}
                allRiders={effectiveRiders}
                currentUser={currentUser}
                seasonYear={seasonYear}
                onToggleRsvp={handleToggleRsvp}
                onUpdateRsvpCourse={handleUpdateRsvpCourse}
                onSwitchToDetailed={() => handleChangeViewMode('detailed')}
                onSelectMetricInfo={setActiveMetricInfoId}
              />
            ) : (
              <Suspense fallback={detailedFallback}>
                <GranFondoTab
                  key={`granfondo-${tabReloadKey}`}
                  events={effectiveGranFondos}
                  selectedEventId={selectedEventId}
                  onSelectEventId={setSelectedEventId}
                  riders={visibleCrewRiders}
                  allRiders={effectiveRiders}
                  currentUser={currentUser}
                  currentRole={effectiveRole}
                  seasonYear={seasonYear}
                  theme={theme}
                  onToggleRsvp={handleToggleRsvp}
                  onUpdateRsvpCourse={handleUpdateRsvpCourse}
                  onAddEvent={handleAddGranFondo}
                  onDeleteEvent={async (id) => {
                    if (!(await ensureSignedInForWrite())) return;
                    await api.deleteGranFondo(id);
                    setAuthBanner({ message: '선택한 그란폰도 대회가 삭제되었습니다.' });
                  }}
                  onApproveEvent={async (id) => {
                    if (!(await ensureSignedInForWrite())) return;
                    await api.approveGranFondo(id);
                    setAuthBanner({ message: '요청된 그란폰도 대회를 승인해 전체 공개했습니다!' });
                  }}
                  onRejectEvent={async (id) => {
                    if (!(await ensureSignedInForWrite())) return;
                    await api.rejectGranFondo(id);
                    setAuthBanner({ message: '요청된 그란폰도 대회를 거절했습니다.' });
                  }}
                  onSelectMetricInfo={setActiveMetricInfoId}
                />
              </Suspense>
            ))}

          {activeTab === 'compare' &&
            (viewMode === 'easy' ? (
              <EasyCompareView
                key={`easy-compare-${tabReloadKey}`}
                riders={visibleCrewRiders}
                currentUserUid={currentUser.uid}
                seasonYear={seasonYear}
                prevSeasonDaily={prevSeasonDailyForCurrentUser}
                onSwitchToDetailed={(subTab) => {
                  setCompareSubTabPreset(subTab ?? null);
                  handleChangeViewMode('detailed');
                }}
                onSelectMetricInfo={setActiveMetricInfoId}
              />
            ) : (
              <Suspense fallback={detailedFallback}>
                <CompareRhythmTab
                  key={`compare-${tabReloadKey}`}
                  riders={visibleCrewRiders}
                  currentUserUid={currentUser.uid}
                  seasonYear={seasonYear}
                  theme={theme}
                  onSelectMetricInfo={setActiveMetricInfoId}
                  initialSubTab={compareSubTabPreset ?? undefined}
                  onConsumeInitialSubTab={() => setCompareSubTabPreset(null)}
                />
              </Suspense>
            ))}

          {activeTab === 'engine' &&
            (viewMode === 'easy' ? (
              <EasyEngineView
                key={`easy-engine-${tabReloadKey}`}
                currentUser={currentUser}
                seasonYear={seasonYear}
                onSwitchToDetailed={() => handleChangeViewMode('detailed')}
                onOpenSettings={() => handleChangeTab('myride')}
              />
            ) : (
              <Suspense fallback={detailedFallback}>
                <EngineTab
                  key={`engine-${tabReloadKey}`}
                  riders={visibleCrewRiders}
                  currentUser={currentUser}
                  seasonYear={seasonYear}
                  theme={theme}
                  onSelectMetricInfo={setActiveMetricInfoId}
                />
              </Suspense>
            ))}

          {activeTab === 'crew' &&
            (viewMode === 'easy' ? (
              <EasyCrewView
                key={`easy-crew-${tabReloadKey}`}
                allRiders={effectiveRiders}
                currentUser={currentUser}
                seasonYear={seasonYear}
                coRidesSince2025ByUid={coRidesSince2025ByUid}
                savedSelectedUids={effectiveSelectedCrewUids}
                hasSavedSelection={effectiveHasSavedCrewSelection}
                initialFilter={crewFilterPreset ?? 'all'}
                onConsumeInitialFilter={() => setCrewFilterPreset(null)}
                onSaveCrewSelection={handleSaveCrewSelection}
                onSyncStrava={handleManualSync}
                onOpenSettings={() => setActiveTab('myride')}
                onSwitchToDetailed={() => handleChangeViewMode('detailed')}
              />
            ) : (
              <MyCrewTab
                key={`crew-${tabReloadKey}`}
                allRiders={effectiveRiders}
                currentUser={currentUser}
                seasonYear={seasonYear}
                coRidesSince2025ByUid={coRidesSince2025ByUid}
                savedSelectedUids={effectiveSelectedCrewUids}
                hasSavedSelection={effectiveHasSavedCrewSelection}
                initialFilter={crewFilterPreset ?? 'all'}
                onConsumeInitialFilter={() => setCrewFilterPreset(null)}
                onSaveCrewSelection={handleSaveCrewSelection}
                onSelectMetricInfo={setActiveMetricInfoId}
                onSyncStrava={handleManualSync}
                onOpenSettings={() => setActiveTab('myride')}
              />
            ))}
          </>)}

          {activeTab === 'myride' && (
            <MyRideTab
              key={`myride-${tabReloadKey}`}
              currentUser={currentUser}
              currentRole={effectiveRole}
              seasonYear={seasonYear}
              viewMode={viewMode}
              onChangeViewMode={handleChangeViewMode}
              viewModeBannerDismissed={viewModeBannerDismissed}
              onResetViewModeBanner={handleExpandViewModeBanner}
              theme={theme}
              onToggleTheme={handleToggleTheme}
              onOpenGlossary={() => setGlossaryOpen(true)}
              myStatsByYear={myStatsByYear}
              isLiveAuthenticated={isLiveMode}
              stravaConfigured={stravaConfigured}
              onToggleRolePreview={() =>
                setDemoRole((r) => (r === 'admin' ? 'member' : 'admin'))
              }
              connectedStravaCount={connectedStravaCount}
              onUpdateGoals={handleUpdateGoals}
              onUpdatePrivateSettings={handleUpdatePrivateSettings}
              onManualSync={handleManualSync}
              onConnectStrava={handleConnectStrava}
              onDisconnectStrava={handleDisconnectStrava}
              pendingUsers={pendingUsers}
              onApproveUser={handleApproveUser}
              onRejectUser={handleRejectUser}
              onRefreshPendingUsers={handleRefreshPendingUsers}
              loginLogs={effectiveLoginLogs}
              onRefreshLoginLogs={handleRefreshLoginLogs}
              reauthByUid={isLiveMode ? adminReauthByUid : {}}
              granFondos={effectiveGranFondos}
              crewMembers={effectiveRiders}
              registeredMeCount={myRegisteredMeCount}
              onOpenRegisteredMeCrew={handleOpenRegisteredMeCrew}
              onRemoveCrewMember={async (uid) => {
                if (!(await ensureSignedInForWrite())) return;
                await api.removeCrewMember(uid);
                setAuthBanner({ message: '선택한 크루원이 목록에서 삭제되었습니다.' });
              }}
              onOpenOnboardingPreview={() => setOnboardingOpen(true)}
              feedbackItems={effectiveFeedback}
              onCreateFeedback={handleCreateFeedback}
              onToggleFeedbackUpvote={handleToggleFeedbackUpvote}
              onUpdateFeedbackStatus={handleUpdateFeedbackStatus}
              onSelectMetricInfo={setActiveMetricInfoId}
              signedInUser={
                !IS_PREVIEW_HOST && fbUser
                  ? {
                      displayName: currentUser.name,
                      email: fbUser.email || '',
                    }
                  : null
              }
              onSignIn={handleSignInClick}
              onSignOut={() => {
                signOutUser().catch(() => {});
              }}
              onEnterPreview={
                !IS_PREVIEW_HOST && fbUser && isCrewApproved && !previewMode
                  ? () => {
                      setPreviewMode(true);
                      setActiveTab('overview');
                    }
                  : undefined
              }
              used2026GoalDefault={used2026GoalDefault}
              mobileFontSize={mobileFontSize}
              onChangeMobileFontSize={setMobileFontSize}
              isStandaloneApp={homeInstall.isStandalone}
              homeShortcutOverviewDismissed={homeInstall.overviewDismissed}
              onTriggerHomeInstall={homeInstall.triggerInstall}
              onResetHomeShortcutBanner={homeInstall.resetOverviewBanner}
              appPolicy={appPolicy}
              onUpdateAppPolicy={handleUpdateAppPolicy}
            />
          )}
        </Shell>
      </div>

      <LandingGate
        open={showLandingGate}
        onSignIn={handleSignInClick}
        onPreview={() => setPreviewMode(true)}
        errorMessage={authBanner?.message}
        externalUrl={authBanner?.externalUrl}
      />

      {IS_DEV_STAGING_HOST && showLandingGate && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[80] px-3 py-1 rounded-full bg-indigo-600 text-white text-[11px] font-extrabold shadow-lg whitespace-nowrap pointer-events-none">
          🧪 DEV 검증서버 ({APP_VERSION}) · 운영 무영향
        </div>
      )}

      <MetricInfoModal
        metricId={activeMetricInfoId}
        onClose={() => setActiveMetricInfoId(null)}
      />

      <GlossaryDrawer open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />

      <FeedbackDrawer
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        items={effectiveFeedback}
        currentUid={currentUser.uid}
        currentRole={effectiveRole}
        onCreate={handleCreateFeedback}
        onToggleUpvote={handleToggleFeedbackUpvote}
        onUpdateStatus={handleUpdateFeedbackStatus}
      />

      <InviteOnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        validCodes={INITIAL_INVITES.filter((i) => i.status === 'pending').map((i) => i.code)}
      />

      <InviteRedeemModal
        open={showInviteGate}
        email={fbUser?.email || ''}
        approvalStatus={approvalStatus}
        onRequestCode={handleRequestSelfInvite}
        onSubmitCode={handleRedeemInvite}
        onRefreshStatus={async () => {
          await runBootstrap();
        }}
        onPreview={() => {
          setPreviewMode(true);
          setActiveTab('overview');
        }}
        onSignOut={() => {
          signOutUser().catch(() => {});
        }}
      />

      <NoticeModal
        notice={LATEST_NOTICE}
        open={showNoticeModal}
        onClose={handleCloseNotice}
        onDismissToday={handleDismissNoticeToday}
        onDismissForever={handleDismissNoticeForever}
      />

      <HomeScreenGuideModal
        open={homeInstall.guideOpen}
        platform={homeInstall.platform}
        isInAppBrowser={homeInstall.isInAppBrowser}
        overviewDismissed={homeInstall.overviewDismissed}
        viewMode={viewMode}
        onClose={homeInstall.closeGuide}
        onMarkAdded={() => {
          homeInstall.dismissOverviewBanner();
          homeInstall.closeGuide();
        }}
      />

      {mandatoryUpdate && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-card)] border border-[#FC4C02]/45 p-5 shadow-2xl space-y-4 text-center">
            <div className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FC4C02]/15 text-[#FC4C02] text-[11px] font-extrabold">
              필수 업데이트 안내
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                최신 버전({mandatoryUpdate.minVersion}) 적용이 필요합니다
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {mandatoryUpdate.notice}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                clearEphemeralClientState();
                window.location.reload();
              }}
              className="w-full py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-sm font-bold cursor-pointer"
            >
              지금 업데이트 (새로고침)
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default App;
