import { auth } from './firebase';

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
    ...init,
    headers: { ...headers, ...(init.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `요청 실패 (${res.status})`);
  }
  return data as T;
}

export const api = {
  bootstrap: () =>
    apiRequest<{
      user: Record<string, unknown>;
      needsInvite: boolean;
      bootstrappedAsAdmin?: boolean;
      stravaConfigured: boolean;
    }>('/api/auth/bootstrap', { method: 'POST' }),

  redeemInvite: (code: string) =>
    apiRequest<{ ok: boolean; user: Record<string, unknown> }>('/api/invites/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  listInvites: () =>
    apiRequest<{ invites: Array<Record<string, unknown>> }>('/api/invites', { method: 'GET' }),

  createInvite: (email: string) =>
    apiRequest<{
      invite: {
        code: string;
        email: string;
        createdAt: string;
        expiresAt: string;
        status: 'pending' | 'used';
      };
      mail: { delivered: boolean; reason?: string; previewText: string };
    }>('/api/invites', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  updateProfile: (payload: {
    goals2027?: { distanceKm: number; elevationM: number };
    shareInCrew?: boolean;
    shareWkg?: boolean;
    tagline?: string;
  }) =>
    apiRequest<{ user: Record<string, unknown> }>('/api/me/profile', {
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

  getStravaConnectUrl: () =>
    apiRequest<{ url: string }>('/api/strava/connect-url', { method: 'GET' }),

  syncStrava: () => apiRequest<{ ok: boolean }>('/api/strava/sync', { method: 'POST' }),

  disconnectStrava: () =>
    apiRequest<{ ok: boolean }>('/api/strava/disconnect', { method: 'POST' }),

  removeCrewMember: (uid: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
    }),
};
