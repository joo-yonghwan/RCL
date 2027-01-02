import type { TabId } from '../types';

export type ViewMode = 'easy' | 'detailed';

export const VIEW_MODE_STORAGE_KEY = 'rcl.viewMode';
export const VIEW_MODE_BANNER_DISMISSED_KEY = 'rcl.viewModeBannerDismissed';

export const TAB_LABELS_BY_MODE: Record<
  ViewMode,
  Record<Exclude<TabId, 'myride'>, { label: string; shortLabel: string }>
> = {
  detailed: {
    overview: { label: '오버뷰', shortLabel: '오버뷰' },
    granfondo: { label: '그란폰도', shortLabel: '그란폰도' },
    compare: { label: '비교·리듬', shortLabel: '비교·리듬' },
    engine: { label: '엔진', shortLabel: '엔진' },
    crew: { label: '내 크루', shortLabel: '내 크루' },
  },
  easy: {
    overview: { label: '홈', shortLabel: '홈' },
    granfondo: { label: '대회', shortLabel: '대회' },
    compare: { label: '순위·기록', shortLabel: '순위·기록' },
    engine: { label: '내 컨디션', shortLabel: '내 컨디션' },
    crew: { label: '내 크루', shortLabel: '내 크루' },
  },
};

export function isValidViewMode(val: unknown): val is ViewMode {
  return val === 'easy' || val === 'detailed';
}

export function getStoredViewMode(): ViewMode | null {
  try {
    const raw = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    return isValidViewMode(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function setStoredViewMode(mode: ViewMode): void {
  try {
    localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage failures
  }
}

export function isViewModeBannerDismissed(): boolean {
  try {
    return localStorage.getItem(VIEW_MODE_BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setViewModeBannerDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(VIEW_MODE_BANNER_DISMISSED_KEY, '1');
    } else {
      localStorage.removeItem(VIEW_MODE_BANNER_DISMISSED_KEY);
    }
  } catch {
    // ignore storage failures
  }
}
