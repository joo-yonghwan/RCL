import { auth } from './firebase';
import type { AppRuntimePolicy } from '../utils/appPolicy';

let authExpiredHandler: ((reason: string) => void) | null = null;
export function setAuthExpiredHandler(cb: ((reason: string) => void) | null): void {
  authExpiredHandler = cb;
}

async function authHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('로그인이 필요합니다.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = await authHeaders();
  const res = await fetch(path, {
    cache: 'no-store',
    ...init,
    headers: { ...headers, ...(init.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && authExpiredHandler) {
      authExpiredHandler(data.error || '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.');
    }
    throw new Error(data.error || `요청 실패 (${res.status})`);
  }
  return data as T;
}

export interface LoginLogEntry {
  id: string;
  uid: string;
  displayName: string;
  role: 'admin' | 'member';
  loginAt: string;
  lastSeenAt: string;
  durationSec: number;
  stravaConnected: boolean;
  crewCount: number;
  deviceType?: 'mobile' | 'desktop';
  viewMode?: 'easy' | 'detailed';
}

export const api = {
  bootstrap: (existingSessionLogId?: string) =>
    apiRequest<{
      user: Record<string, unknown>;
      approvalStatus: 'approved' | 'pending_approval' | 'rejected' | 'code_required';
      needsInvite: boolean;
      bootstrappedAsAdmin?: boolean;
      needsStravaReauth?: boolean;
      stravaReauthReason?: 'token_missing' | 'token_revoked' | 'scope_upgrade' | '';
      sessionLogId?: string;
      stravaConfigured: boolean;
      mailConfigured?: boolean;
    }>('/api/auth/bootstrap', {
      method: 'POST',
      body: JSON.stringify(
        existingSessionLogId ? { existingSessionLogId } : {}
      ),
    }),

  pingSession: (sessionLogId: string, durationSec: number) =>
    apiRequest<{ ok: boolean }>('/api/auth/session-ping', {
      method: 'POST',
      keepalive: true,
      body: JSON.stringify({ sessionLogId, durationSec }),
    }),

  listAdminLoginLogs: () =>
    apiRequest<{ logs: LoginLogEntry[]; reauthByUid?: Record<string, string> }>(
      '/api/admin/login-logs',
      { method: 'GET' }
    ),

  requestSelfInvite: () =>
    apiRequest<{ ok: boolean; email?: string; expiresMinutes?: number; alreadyApproved?: boolean }>(
      '/api/invites/request-self',
      { method: 'POST' }
    ),

  redeemInvite: (code: string) =>
    apiRequest<{
      ok: boolean;
      approvalStatus: 'pending_approval' | 'approved';
      user: Record<string, unknown>;
    }>('/api/invites/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  listPendingUsers: () =>
    apiRequest<{
      pending: Array<{
        uid: string;
        displayName: string;
        initials: string;
        color: string;
        createdAt: string;
        codeVerifiedAt: string;
      }>;
    }>('/api/admin/pending-users', { method: 'GET' }),

  approveUser: (uid: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(uid)}/approve`, {
      method: 'POST',
    }),

  rejectUser: (uid: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(uid)}/reject`, {
      method: 'POST',
    }),

  updateProfile: (payload: {
    goals2027?: { distanceKm: number; elevationM: number };
    goalsByYear?: Partial<Record<string, { distanceKm: number; elevationM: number }>>;
    shareInCrew?: boolean;
    shareWkg?: boolean;
    autoPostStravaDescription?: boolean;
    preferredViewMode?: 'easy' | 'detailed';
    onboardingCompleted?: boolean;
    onboardingStep2Confirmed?: boolean;
    onboardingStep3SkippedNoCoRiders?: boolean;
    tagline?: string;
    selectedCrewUids?: string[];
    stravaFriendUids?: string[];
  }) =>
    apiRequest<{ user: Record<string, unknown> }>('/api/me/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updatePrivateSettings: (payload: {
    weightKg: number | null;
    ftpWatts: number | null;
    maxHr: number | null;
    effectiveDate?: string;
    history?: Array<{
      effectiveDate: string;
      weightKg: number | null;
      ftpWatts: number | null;
      maxHr: number | null;
    }>;
    shareInCrew?: boolean;
    shareWkg?: boolean;
    autoPostStravaDescription?: boolean;
  }) =>
    apiRequest<{
      ok: boolean;
      privateSettings: {
        weightKg: number | null;
        ftpWatts: number | null;
        maxHr: number | null;
        history: Array<{
          effectiveDate: string;
          weightKg: number | null;
          ftpWatts: number | null;
          maxHr: number | null;
        }>;
        stravaProfileWeightKg?: number | null;
        stravaProfileFtpWatts?: number | null;
      };
      resynced: boolean;
    }>('/api/me/private-settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  createGranFondo: (payload: {
    title: string;
    eventDate: string;
    location: string;
    courseName: string;
    distanceKm: number;
    elevationM: number;
    cutoffHours: number;
    isFeatured: boolean;
  }) =>
    apiRequest<{ event: Record<string, unknown> }>('/api/granfondos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteGranFondo: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/granfondos/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  approveGranFondo: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/granfondos/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
    }),

  rejectGranFondo: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/granfondos/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
    }),

  createFeedback: (payload: { category: string; title: string; description: string }) =>
    apiRequest<{ item: Record<string, unknown> }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleFeedbackVote: (id: string) =>
    apiRequest<{ item: Record<string, unknown> }>(`/api/feedback/${encodeURIComponent(id)}/vote`, {
      method: 'POST',
    }),

  updateFeedbackStatus: (id: string, status: string, adminNote?: string) =>
    apiRequest<{ item: Record<string, unknown> }>(`/api/feedback/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminNote }),
    }),

  getStravaConnectUrl: (onboarding?: boolean) =>
    apiRequest<{ url: string }>(
      onboarding ? '/api/strava/connect-url?onboarding=1' : '/api/strava/connect-url',
      { method: 'GET' }
    ),

  syncStrava: () => apiRequest<{ ok: boolean }>('/api/strava/sync', { method: 'POST' }),

  autoRefreshStrava: () =>
    apiRequest<{ ok: boolean; triggeredUids?: string[] }>('/api/strava/auto-refresh', {
      method: 'POST',
    }),

  disconnectStrava: () =>
    apiRequest<{ ok: boolean }>('/api/strava/disconnect', { method: 'POST' }),

  removeCrewMember: (uid: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
    }),

  getAppMeta: async (): Promise<AppRuntimePolicy> => {
    const res = await fetch(`/api/app-meta?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`메타 조회 실패 (${res.status})`);
    return (await res.json()) as AppRuntimePolicy;
  },

  updateAppPolicy: (payload: {
    minSupportedVersion: string;
    forceLogoutBefore: string;
    updateNotice: string;
  }) =>
    apiRequest<{ ok: boolean; policy: AppRuntimePolicy }>('/api/admin/app-policy', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
