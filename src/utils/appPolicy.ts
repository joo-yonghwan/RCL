export interface AppRuntimePolicy {
  latestVersion: string;
  minSupportedVersion: string;
  forceLogoutBefore: string;
  updateNotice: string;
  updatedAt: string;
}

const STORAGE_SCHEMA_KEY = 'rcl.storageSchemaVersion';
const CURRENT_STORAGE_SCHEMA = '2';

/**
 * Parses a version string such as "v0.91.6b" or "0.91.6" into [major, minor, patch].
 */
export function parseVersionTuple(raw: string): [number, number, number] | null {
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.trim().match(/^v?(\d+)\.(\d+)\.(\d+)/i);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Compares two version strings numerically by [major, minor, patch].
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareVersions(a: string, b: string): number {
  const ta = parseVersionTuple(a);
  const tb = parseVersionTuple(b);
  if (!ta || !tb) return 0;
  for (let i = 0; i < 3; i++) {
    if (ta[i] < tb[i]) return -1;
    if (ta[i] > tb[i]) return 1;
  }
  return 0;
}

export const DEFAULT_FORCE_LOGOUT_NOTICE =
  'RCL v0.92.9b 업데이트(간편·상세 보기 도입) 적용을 위해 다시 로그인해 주세요.';

const LAST_LOGIN_PREFIX = 'rcl.lastLoginAt.';

export function getLastLoginAt(uid: string): string | null {
  try {
    return localStorage.getItem(`${LAST_LOGIN_PREFIX}${uid}`);
  } catch {
    return null;
  }
}

export function recordLastLoginAt(uid: string, iso: string = new Date().toISOString()): void {
  try {
    localStorage.setItem(`${LAST_LOGIN_PREFIX}${uid}`, iso);
  } catch {
    // ignore storage errors
  }
}

/**
 * Records a fresh interactive sign-in timestamp guaranteed to be newer than
 * `forceLogoutBefore` even if the client clock is slightly behind the server,
 * preventing infinite force-logout loops after re-authentication.
 */
export function recordFreshLoginAfterPolicy(uid: string, forceLogoutBefore?: string): void {
  const cutoffMs = forceLogoutBefore ? Date.parse(forceLogoutBefore) : 0;
  const safeMs =
    Number.isFinite(cutoffMs) && cutoffMs > 0
      ? Math.max(Date.now(), cutoffMs + 1000)
      : Date.now();
  recordLastLoginAt(uid, new Date(safeMs).toISOString());
}

export function clearLastLoginAt(uid: string): void {
  try {
    localStorage.removeItem(`${LAST_LOGIN_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}

/**
 * Safely clears only ephemeral UI selection caches while strictly preserving user preferences:
 * - `rcl.viewMode` & `rcl.viewModeBannerDismissed` (Easy/Detailed view mode preference)
 * - theme, mobile font size, notice dismissals, home screen banner state
 */
export function clearEphemeralClientState(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith('rcl.compare.selectedUids.') ||
        k.startsWith('rcl.engine.focusUid.') ||
        k === 'rcl.preview.crewSelection'
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

/**
 * Runs one-time client storage migration when STORAGE_SCHEMA_KEY advances.
 */
export function runClientStorageMigration(): void {
  try {
    const cur = localStorage.getItem(STORAGE_SCHEMA_KEY);
    if (cur === CURRENT_STORAGE_SCHEMA) return;
    // Validate JSON of preview crew selection so corrupt legacy data never breaks boot
    const rawPreview = localStorage.getItem('rcl.preview.crewSelection');
    if (rawPreview) {
      try {
        const parsed = JSON.parse(rawPreview);
        if (!parsed || !Array.isArray(parsed.selectedUids)) {
          localStorage.removeItem('rcl.preview.crewSelection');
        }
      } catch {
        localStorage.removeItem('rcl.preview.crewSelection');
      }
    }
    localStorage.setItem(STORAGE_SCHEMA_KEY, CURRENT_STORAGE_SCHEMA);
  } catch {
    // ignore
  }
}
