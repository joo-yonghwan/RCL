export type { ViewMode } from './types/viewMode';
export type TabId = 'overview' | 'granfondo' | 'compare' | 'engine' | 'crew' | 'myride';
export type CompareSubTab = 'style' | 'rhythm' | 'synergy';
export type SeasonYear = 2025 | 2026 | 2027;
export type ThemeMode = 'light' | 'dark';
export type MobileFontSize = 'small' | 'large';
export type UserRole = 'admin' | 'member';
export type ApprovalStatus = 'approved' | 'pending_approval' | 'rejected' | 'code_required';

export interface PendingApprovalUser {
  uid: string;
  displayName: string;
  initials: string;
  color: string;
  createdAt: string;
  codeVerifiedAt: string;
}

export type MetricCategory =
  | 'basic'
  | 'style'
  | 'rhythm'
  | 'synergy'
  | 'power'
  | 'hr'
  | 'combined'
  | 'granfondo';

export interface MetricGuide {
  id: string;
  name: string;
  shortLabel: string;
  category: MetricCategory;
  categoryLabel: string;
  unit?: string;
  meaning: string;
  formula: string;
  interpretation: string[];
}

export interface MonthlyBucket {
  month: number; // 1..12
  label: string; // '1월'..'12월'
  distanceKm: number;
  elevationM: number;
  adjustedDistanceKm: number;
  movingTimeH: number;
  rides: number;
}

export interface WeeklyBucket {
  week: number; // 1..17
  label: string; // 'W1'..'W17'
  dateLabel: string; // '1/4' etc.
  distanceKm: number;
  elevationM: number;
  adjustedDistanceKm: number;
  rides: number;
  cumDistanceKm: number;
  cumElevationM: number;
  cumAdjustedDistanceKm: number;
  ctl: number | null;
  atl: number | null;
  tsb: number | null;
  relativeEffort: number | null;
  efPower: number | null;
  efSpeedHr: number | null;
}

export interface DailyActivityBucket {
  date: string; // YYYY-MM-DD
  km: number;
  elevM: number;
  count: number;
}

export interface IndoorOutdoorStats {
  distanceKm: number;
  elevationM: number;
  adjustedDistanceKm: number;
  movingTimeH: number;
  rides: number;
  avgSpeedKmh: number;
}

export interface IndoorOutdoorMonthlyBucket {
  month: number; // 1..12
  label: string;
  outdoorKm: number;
  indoorKm: number;
  outdoorElevM: number;
  indoorElevM: number;
  outdoorRides: number;
  indoorRides: number;
}

export interface IndoorOutdoorWeeklyBucket {
  week: number;
  label: string;
  dateLabel: string;
  outdoorKm: number;
  indoorKm: number;
  outdoorElevM: number;
  indoorElevM: number;
  outdoorRides: number;
  indoorRides: number;
}

export interface IndoorOutdoorSummary {
  indoor: IndoorOutdoorStats;
  outdoor: IndoorOutdoorStats;
  indoorDistanceSharePct: number;
  indoorRideSharePct: number;
  monthly: IndoorOutdoorMonthlyBucket[];
  weekly: IndoorOutdoorWeeklyBucket[];
}

export interface BiometricHistoryEntry {
  effectiveDate: string; // YYYY-MM-DD
  weightKg: number | null;
  ftpWatts: number | null;
  maxHr: number | null;
}

export interface RideSessionFingerprint {
  startEpoch: number;
  endEpoch: number;
  lat: number | null;
  lng: number | null;
  km: number;
  isIndoor: boolean;
  athleteCount: number;
}

export interface RiderProfile {
  uid: string;
  name: string;
  initials: string;
  role: UserRole;
  color: string;
  tagline: string;
  stravaConnected: boolean;
  stravaAvatarUrl?: string;
  stravaLocation?: string;
  stravaBike?: string;
  stravaFirstRideAt?: string;
  stravaLastRideAt?: string;
  stravaTenureRestarted?: boolean;
  stravaAllTimeRides?: number;
  stravaAllTimeDistanceKm?: number;
  stravaAllTimeElevationM?: number;
  stravaBiggestRideKm?: number;
  selectedCrewUids?: string[];
  stravaFriendUids?: string[];
  hasSavedCrewSelection?: boolean;
  hasSavedGoals?: boolean;
  hasSavedGoalsByYear?: Partial<Record<SeasonYear, boolean>>;
  shareInCrew: boolean;
  shareWkg: boolean;
  autoPostStravaDescription?: boolean;
  preferredViewMode?: 'easy' | 'detailed';
  onboardingCompletedAt?: string;
  onboardingStep2Confirmed?: boolean;
  onboardingStep3SkippedNoCoRiders?: boolean;
  createdAt?: string;
  lastSyncedAt: string;
  cacheExpiresAt: string;
  goals2027: {
    distanceKm: number;
    elevationM: number;
  };
  goalsByYear?: Partial<Record<SeasonYear, { distanceKm: number; elevationM: number }>>;
  privateSettings: {
    weightKg: number | null;
    ftpWatts: number | null;
    maxHr: number | null;
    history?: BiometricHistoryEntry[];
    stravaProfileWeightKg?: number | null;
    stravaProfileFtpWatts?: number | null;
  };
  totals: {
    distanceKm: number;
    elevationM: number;
    adjustedDistanceKm: number;
    movingTimeH: number;
    elapsedTimeH: number;
    rides: number;
    longestRideKm: number;
    biggestClimbM: number;
    avgSpeedKmh: number;
    climbingIndexMPerKm: number;
    avgDistancePerRideKm: number;
    avgElevationPerRideM: number;
    centuryRideCount: number;
    centuryDistanceSharePct: number;
    coffeeRatioPct: number;
    gradeAdjustedSpeedKmh: number;
    packRideRatioPct: number;
    projectedYearEndKm: number;
    projectedYearEndElevM: number;
  };
  rhythm: {
    eddingtonE: number;
    eddingtonNextDaysNeeded: number;
    activeDays: number;
    activeWeeks: number;
    longestWeeklyStreak: number;
    maxRestGapDays: number;
    momentum4W: number; // ratio vs season weekly avg
    weekendRatioPct: number;
    goldenTimePct: {
      dawn: number;
      day: number;
      night: number;
    };
    seasonalGoldenTime?: {
      spring: { dawn: number; day: number; night: number; rides: number };
      summer: { dawn: number; day: number; night: number; rides: number };
      autumn: { dawn: number; day: number; night: number; rides: number };
      winter: { dawn: number; day: number; night: number; rides: number };
    };
    weekdayHourMatrix: [number, number, number][]; // [weekday 0(월)..6(일), slot 0(새벽)..2(야라), count]
    monthlyHourMatrix?: [number, number, number][]; // [month 0(1월)..11(12월), slot 0(새벽)..2(야라), count]
  };
  sensor: {
    hasPower: boolean;
    hasHr: boolean;
    avgNpWatts: number | null;
    avgWatts: number | null;
    vi: number | null; // NP / avgWatts
    peakRatio: number | null; // maxWatts / avgWatts
    totalKj: number | null;
    wPerKg: number | null; // only exposed if shareWkg
    ftpWPerKg: number | null;
    avgIf: number | null;
    currentCtl: number | null;
    currentAtl: number | null;
    currentTsb: number | null;
    totalRelativeEffort: number | null;
    hrZonePct: {
      z2: number;
      z3: number;
      z4Plus: number;
    } | null;
    peakHrSessions: number | null; // >= 90% HRmax
    avgEfPower: number | null;
    efGrowthPct: number | null; // MIP
    avgEfSpeedHr: number | null;
    recent8WLongestKm: number;
    recent8WMaxElevM: number;
    recent8WAvgWeeklyKm: number;
    recent8WAvgWeeklyElevM: number;
  };
  indoorOutdoor?: IndoorOutdoorSummary;
  monthly: MonthlyBucket[];
  weekly: WeeklyBucket[];
  daily: DailyActivityBucket[];
  rideSessions?: RideSessionFingerprint[];
}

export interface GranFondoCourse {
  id: string;
  name: string;
  distanceKm: number;
  elevationM: number;
  cutoffHours: number;
}

export interface GranFondoRsvp {
  uid: string;
  courseId: string;
  attending: boolean;
  targetTimeMin: number;
}

export interface GranFondoResult {
  uid: string;
  courseId: string;
  distanceKm: number;
  elevationM: number;
  movingTimeMin: number;
  elapsedTimeMin: number;
  avgSpeedKmh: number;
  npWatts: number | null;
  ifVal: number | null;
  kj: number | null;
  avgHr: number | null;
  maxHr: number | null;
  ef: number | null;
  readinessSnapshot: number;
  deviceName: string;
}

export interface GranFondoEvent {
  id: string;
  title: string;
  eventDate: string; // YYYY-MM-DD
  location: string;
  isFeatured: boolean;
  approvalStatus?: 'approved' | 'pending';
  createdBy?: string;
  createdByName?: string;
  courses: GranFondoCourse[];
  rsvps: GranFondoRsvp[];
  results: GranFondoResult[];
}

export type FeedbackCategory = 'praise' | 'metric' | 'granfondo' | 'ui' | 'other';
export type FeedbackStatus = 'received' | 'reviewing' | 'in_progress' | 'completed';

export interface FeedbackItem {
  id: string;
  uid: string;
  authorName: string;
  category: FeedbackCategory;
  title: string;
  description: string;
  status: FeedbackStatus;
  upvoterUids: string[];
  adminNote?: string;
  createdAt: string;
}

export interface CrewInvite {
  code: string;
  email: string;
  createdAt: string;
  expiresAt: string;
  status: 'pending' | 'used';
  usedByName?: string;
}
