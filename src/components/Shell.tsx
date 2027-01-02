import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatLocalSyncTime } from '../utils/formatTime';
import {
  Activity,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Flag,
  Hourglass,
  LayoutDashboard,
  LogIn,
  MessageSquarePlus,
  Moon,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import type { SeasonYear, TabId, ThemeMode } from '../types';
import { TAB_LABELS_BY_MODE, type ViewMode } from '../types/viewMode';
import { ViewModeToggle } from './ViewModeToggle';

const SEASON_OPTIONS: SeasonYear[] = [2027, 2026, 2025];
const PULL_THRESHOLD_PX = 54;
const PULL_MAX_PX = 96;

interface ShellProps {
  activeTab: TabId;
  onChangeTab: (tab: TabId) => void;
  seasonYear: SeasonYear;
  onChangeSeasonYear: (year: SeasonYear) => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenGlossary: () => void;
  onOpenFeedback: () => void;
  onPullRefresh?: () => Promise<void> | void;
  openFeedbackCount: number;
  pendingApprovalCount?: number;
  lastSyncedLabel: string;
  signedInUser: { displayName: string; email: string; isAdmin: boolean } | null;
  onSignIn: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

const TABS: { id: Exclude<TabId, 'myride'>; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', icon: LayoutDashboard },
  { id: 'granfondo', icon: Flag },
  { id: 'compare', icon: BarChart3 },
  { id: 'engine', icon: Activity },
  { id: 'crew', icon: Users },
];

export function Shell({
  activeTab,
  onChangeTab,
  seasonYear,
  onChangeSeasonYear,
  viewMode,
  onChangeViewMode,
  theme,
  onToggleTheme,
  onOpenGlossary,
  onOpenFeedback,
  onPullRefresh,
  openFeedbackCount,
  pendingApprovalCount = 0,
  lastSyncedLabel,
  signedInUser,
  onSignIn,
  children,
}: ShellProps) {
  const [seasonMenuOpen, setSeasonMenuOpen] = useState(false);
  const seasonMenuRef = useRef<HTMLDivElement | null>(null);
  const [pullPx, setPullPx] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshDone, setRefreshDone] = useState(false);
  const pullStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const pullPxRef = useRef(0);
  const isRefreshingRef = useRef(false);
  const onPullRefreshRef = useRef(onPullRefresh);
  onPullRefreshRef.current = onPullRefresh;

  useEffect(() => {
    const getScrollTop = (): number =>
      Math.max(
        window.scrollY || 0,
        document.scrollingElement?.scrollTop || 0,
        document.documentElement.scrollTop || 0,
        document.body.scrollTop || 0
      );

    const isScrollableAncestor = (el: EventTarget | null): boolean => {
      let node = el as HTMLElement | null;
      while (node && node !== document.body && node !== document.documentElement) {
        if (node.getAttribute?.('role') === 'dialog') return true;
        const tag = node.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollTop > 2) {
          return true;
        }
        node = node.parentElement;
      }
      return false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isRefreshingRef.current || !onPullRefreshRef.current) return;
      if (e.touches.length !== 1) {
        pullStartRef.current = null;
        return;
      }
      if (getScrollTop() > 4 || isScrollableAncestor(e.target)) {
        pullStartRef.current = null;
        return;
      }
      const t = e.touches[0];
      pullStartRef.current = { x: t.clientX, y: t.clientY, active: false };
    };

    const onTouchMove = (e: TouchEvent) => {
      const start = pullStartRef.current;
      if (!start || isRefreshingRef.current || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;

      if (!start.active) {
        if (dy < 6) {
          if (dy < -8) pullStartRef.current = null;
          return;
        }
        if (getScrollTop() > 4 || Math.abs(dx) * 1.15 > dy) {
          pullStartRef.current = null;
          return;
        }
        start.active = true;
      }

      if (dy <= 0) {
        pullPxRef.current = 0;
        setPullPx(0);
        return;
      }

      // Prevent native iOS rubber-banding / Android browser hijack while actively pulling at top
      if (e.cancelable && getScrollTop() <= 4) {
        e.preventDefault();
      }

      const damped = Math.min(PULL_MAX_PX, Math.round(dy * 0.55));
      pullPxRef.current = damped;
      setPullPx(damped);
    };

    const cancelPull = () => {
      pullStartRef.current = null;
      if (!isRefreshingRef.current && pullPxRef.current > 0) {
        pullPxRef.current = 0;
        setPullPx(0);
      }
    };

    const finishPull = async () => {
      const start = pullStartRef.current;
      const dist = pullPxRef.current;
      pullStartRef.current = null;
      if (!start?.active) {
        if (dist > 0) {
          pullPxRef.current = 0;
          setPullPx(0);
        }
        return;
      }
      if (dist >= PULL_THRESHOLD_PX && !isRefreshingRef.current && onPullRefreshRef.current) {
        isRefreshingRef.current = true;
        setIsRefreshing(true);
        setRefreshDone(false);
        pullPxRef.current = PULL_THRESHOLD_PX;
        setPullPx(PULL_THRESHOLD_PX);
        const startedAt = Date.now();
        try {
          await onPullRefreshRef.current();
        } catch {
          // ignore refresh errors
        } finally {
          const elapsed = Date.now() - startedAt;
          const remain = Math.max(0, 600 - elapsed);
          window.setTimeout(() => {
            setIsRefreshing(false);
            setRefreshDone(true);
            window.setTimeout(() => {
              isRefreshingRef.current = false;
              setRefreshDone(false);
              pullPxRef.current = 0;
              setPullPx(0);
            }, 500);
          }, remain);
        }
      } else {
        pullPxRef.current = 0;
        setPullPx(0);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', finishPull, { passive: true });
    window.addEventListener('touchcancel', cancelPull, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', finishPull);
      window.removeEventListener('touchcancel', cancelPull);
    };
  }, []);

  useEffect(() => {
    if (!seasonMenuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (seasonMenuRef.current && !seasonMenuRef.current.contains(e.target as Node)) {
        setSeasonMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSeasonMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [seasonMenuOpen]);

  const showPullIndicator = isRefreshing || refreshDone || pullPx >= 10;
  const pullProgress = Math.min(1, pullPx / PULL_THRESHOLD_PX);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Global Mobile Pull-to-Refresh Indicator */}
      {showPullIndicator && (
        <div
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-transform duration-150"
          style={{
            top: `calc(3.75rem + env(safe-area-inset-top) + ${Math.round(pullProgress * 16)}px)`,
          }}
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-[#FC4C02]/35 bg-[var(--bg-card)]/95 backdrop-blur-md shadow-xl text-xs font-bold text-[var(--text-primary)] whitespace-nowrap">
            <span
              className={`inline-flex items-center justify-center w-6 h-6 rounded-full ${
                refreshDone
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-[#FC4C02]/15 text-[#FC4C02]'
              }`}
            >
              {refreshDone ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Hourglass
                  className={`w-3.5 h-3.5 ${isRefreshing ? 'rcl-hourglass-spin' : ''}`}
                  style={
                    !isRefreshing
                      ? { transform: `rotate(${Math.round(pullProgress * 180)}deg)` }
                      : undefined
                  }
                />
              )}
            </span>
            <span>
              {refreshDone
                ? '새로고침 완료'
                : isRefreshing
                  ? '최신 기록 불러오는 중...'
                  : pullPx >= PULL_THRESHOLD_PX
                    ? '놓으면 새로고침'
                    : '당겨서 새로고침'}
            </span>
          </div>
        </div>
      )}

      {/* Sticky GNB */}
      <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] border-b border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="max-w-7xl mx-auto h-14 px-2.5 sm:px-5 flex items-center justify-between gap-1.5 sm:gap-2">
          {/* Left: Boxed RCL + Brand Name + Compact Slow-Blinking Season Switcher */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => onChangeTab('overview')}
              className="flex items-center gap-1 sm:gap-2 cursor-pointer shrink-0"
            >
              <img
                src="/rcl-logo.png"
                alt="RCL"
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg shadow-sm shrink-0 object-contain"
              />
              <div className="text-left leading-tight shrink-0">
                <div className="text-[11px] sm:text-sm font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
                  <span className="min-[390px]:hidden">RCL</span>
                  <span className="hidden min-[390px]:inline">RideCrew League</span>
                </div>
                <div className="text-[10px] text-[var(--text-muted)] hidden sm:block truncate">
                  동기화 {formatLocalSyncTime(lastSyncedLabel)}
                </div>
              </div>
            </button>
            <div ref={seasonMenuRef} className="relative shrink-0">
              <button
                key={`season-btn-${activeTab}`}
                type="button"
                onClick={() => setSeasonMenuOpen((v) => !v)}
                aria-haspopup="listbox"
                aria-expanded={seasonMenuOpen}
                title="클릭하여 2025 / 2026 / 2027 시즌 전환"
                aria-label={`현재 ${seasonYear} 시즌, 클릭하여 연도 전환`}
                className="rcl-slow-blink inline-flex items-center gap-0.5 text-[11px] sm:text-xs font-extrabold px-1.5 sm:px-2.5 py-1 rounded-lg bg-[#FC4C02] hover:bg-[#e54400] text-white border border-white/25 shadow-sm transition-colors shrink-0 cursor-pointer num whitespace-nowrap"
              >
                <Calendar className="w-3 h-3 hidden sm:inline shrink-0" />
                <span className="sm:hidden">{String(seasonYear).slice(2)}년</span>
                <span className="hidden sm:inline">{seasonYear}</span>
                <ChevronDown
                  className={`w-3 h-3 shrink-0 transition-transform ${
                    seasonMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {seasonMenuOpen && (
                <div
                  role="listbox"
                  aria-label="시즌 연도 선택"
                  className="absolute left-0 top-full mt-1.5 z-50 w-36 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-xl p-1 space-y-0.5"
                >
                  {SEASON_OPTIONS.map((yr) => {
                    const active = yr === seasonYear;
                    const currentCalYr = Math.min(2027, Math.max(2025, new Date().getFullYear()));
                    return (
                      <button
                        key={yr}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          onChangeSeasonYear(yr);
                          setSeasonMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer num ${
                          active
                            ? 'bg-[#FC4C02] text-white'
                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <span>
                          {yr}년{yr === currentCalYr ? ' (현재)' : ''}
                        </span>
                        {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Center: Desktop 5-Tab GNB */}
          <nav aria-label="메인 메뉴" className="hidden lg:flex items-center gap-1">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              const tabText = TAB_LABELS_BY_MODE[viewMode][t.id].label;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 xl:px-3.5 py-2 rounded-xl text-xs xl:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tabText}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Theme (sm+), Feedback, Glossary (detailed only), [간편|상세] Switch, Settings */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
              title={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
              className="hidden sm:inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenFeedback}
              aria-label="RCL 개선 요청 & 칭찬하기"
              title="RCL 개선 요청 & 칭찬하기"
              className="relative inline-flex items-center justify-center gap-1 w-[30px] h-[30px] sm:w-auto sm:h-9 sm:px-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4 text-[var(--brand)]" />
              <span className="hidden xl:inline">개선·칭찬</span>
              {openFeedbackCount > 0 && (
                <span className="num absolute -top-1 -right-1 sm:static inline-flex items-center justify-center min-w-[15px] h-[15px] sm:min-w-[16px] sm:h-[16px] px-1 rounded-full bg-[var(--brand)] text-white text-[9px] sm:text-[10px] font-bold">
                  {openFeedbackCount}
                </span>
              )}
            </button>

            {viewMode === 'detailed' && (
              <button
                type="button"
                onClick={onOpenGlossary}
                aria-label="지표 사전 열기"
                title="전체 지표 사전"
                className="inline-flex items-center justify-center gap-1 w-[30px] h-[30px] sm:w-auto sm:h-9 sm:px-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[var(--accent-blue)]" />
                <span className="hidden xl:inline">지표사전</span>
              </button>
            )}

            <ViewModeToggle viewMode={viewMode} onChange={onChangeViewMode} size="header" />

            <button
              type="button"
              onClick={() => onChangeTab('myride')}
              aria-label={
                pendingApprovalCount > 0 ? `설정 (가입 승인 대기 ${pendingApprovalCount}명)` : '설정'
              }
              title={
                pendingApprovalCount > 0 ? `설정 · 가입 승인 대기 ${pendingApprovalCount}명` : '설정'
              }
              className={`relative inline-flex items-center justify-center gap-1 w-[30px] h-[30px] sm:w-auto sm:h-9 sm:px-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'myride'
                  ? 'border-[#FC4C02] bg-[#FC4C02] text-white'
                  : 'border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 text-[var(--text-primary)]'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span className="hidden xl:inline">설정</span>
              {pendingApprovalCount > 0 && (
                <span
                  data-pending-approval-badge
                  className={`num absolute -top-1 -right-1 sm:static inline-flex items-center justify-center min-w-[15px] h-[15px] sm:min-w-[16px] sm:h-[16px] px-1 rounded-full text-[9px] sm:text-[10px] font-bold ${
                    activeTab === 'myride'
                      ? 'bg-white text-[#FC4C02]'
                      : 'bg-amber-500 text-white'
                  }`}
                >
                  {pendingApprovalCount}
                </span>
              )}
            </button>

            {!signedInUser && (
              <button
                type="button"
                onClick={onSignIn}
                className="hidden sm:inline-flex items-center gap-1 h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-[11px] sm:text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>로그인</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-5 pt-4 pb-24 lg:pb-10">
        {children}
      </main>

      {/* Subtle Strava Footer Attribution (Desktop) */}
      <footer className="hidden lg:block border-t border-[var(--border-color)] bg-[var(--bg-card)]/60">
        <div className="max-w-7xl mx-auto px-5 py-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>RCL · RideCrew League {seasonYear} Season (로드 + 실내 통합 집계 · GPS 원본 비저장)</span>
          <span className="font-semibold text-[#FC4C02]">Powered by Strava</span>
        </div>
      </footer>

      {/* Mobile Bottom 5-Tab Navigation Bar */}
      <nav
        aria-label="모바일 하단 메뉴"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-color)] bg-[var(--bg-card)]/95 backdrop-blur-md safe-bottom"
      >
        <div className="grid grid-cols-5 h-14 max-w-xl mx-auto px-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            const shortText = TAB_LABELS_BY_MODE[viewMode][t.id].shortLabel;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTab(t.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  active ? 'text-[var(--brand)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <span
                  className={`inline-flex items-center justify-center w-9 h-6 rounded-full transition-colors ${
                    active ? 'bg-[var(--brand-soft)]' : ''
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="leading-none whitespace-nowrap">{shortText}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
