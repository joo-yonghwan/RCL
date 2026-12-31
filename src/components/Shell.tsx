import type { ReactNode } from 'react';
import { formatLocalSyncTime } from '../utils/formatTime';
import {
  Activity,
  BarChart3,
  BookOpen,
  Flag,
  LayoutDashboard,
  LogIn,
  LogOut,
  MessageSquarePlus,
  Moon,
  Sun,
  UserCircle2,
} from 'lucide-react';
import type { TabId, ThemeMode } from '../types';

interface ShellProps {
  activeTab: TabId;
  onChangeTab: (tab: TabId) => void;
  seasonYear: 2026 | 2027;
  onChangeSeasonYear: (year: 2026 | 2027) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenGlossary: () => void;
  onOpenFeedback: () => void;
  openFeedbackCount: number;
  lastSyncedLabel: string;
  signedInUser: { displayName: string; email: string; isAdmin: boolean } | null;
  onSignIn: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

const TABS: { id: TabId; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: '오버뷰', shortLabel: '오버뷰', icon: LayoutDashboard },
  { id: 'granfondo', label: '그란폰도', shortLabel: '그란폰도', icon: Flag },
  { id: 'compare', label: '비교·리듬', shortLabel: '비교·리듬', icon: BarChart3 },
  { id: 'engine', label: '엔진', shortLabel: '엔진', icon: Activity },
  { id: 'myride', label: '내 기록', shortLabel: '내 기록', icon: UserCircle2 },
];

export function Shell({
  activeTab,
  onChangeTab,
  seasonYear,
  onChangeSeasonYear,
  theme,
  onToggleTheme,
  onOpenGlossary,
  onOpenFeedback,
  openFeedbackCount,
  lastSyncedLabel,
  signedInUser,
  onSignIn,
  onSignOut,
  children,
}: ShellProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Sticky GNB */}
      <header className="sticky top-0 z-40 h-14 border-b border-[var(--border-color)] bg-[var(--bg-card)]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-5 flex items-center justify-between gap-2">
          {/* Left: Boxed RCL + Full Name (RideCrew League) + Clickable Season Year Badge */}
          <div className="flex items-center gap-1 sm:gap-2 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => onChangeTab('overview')}
              className="flex items-center gap-1 sm:gap-2 cursor-pointer shrink-0"
            >
              <span className="inline-flex items-center justify-center px-1.5 sm:px-2 h-6 sm:h-8 rounded-lg bg-[#FC4C02] text-white font-black text-[10px] sm:text-xs tracking-wider shadow-sm shrink-0">
                RCL
              </span>
              <div className="text-left leading-tight shrink-0">
                <div className="text-[11px] sm:text-sm font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
                  RideCrew League
                </div>
                <div className="text-[10px] text-[var(--text-muted)] hidden sm:block truncate">
                  동기화 {formatLocalSyncTime(lastSyncedLabel)}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onChangeSeasonYear(seasonYear === 2027 ? 2026 : 2027)}
              title="클릭하여 2026 / 2027 시즌 전환"
              aria-label={`현재 ${seasonYear} 시즌, 클릭하여 ${seasonYear === 2027 ? 2026 : 2027} 시즌으로 전환`}
              className="inline-flex items-center gap-0.5 text-[10px] sm:text-[11px] font-extrabold px-1.5 sm:px-2 py-0.5 rounded-md bg-[var(--brand-soft)] hover:bg-[#FC4C02] text-[var(--brand)] hover:text-white border border-[#FC4C02]/30 transition-colors shrink-0 cursor-pointer num whitespace-nowrap"
            >
              <span>{seasonYear}</span>
              <span className="text-[9px] opacity-80">⇄</span>
            </button>
          </div>

          {/* Center: Desktop 5-Tab GNB */}
          <nav aria-label="메인 메뉴" className="hidden lg:flex items-center gap-1">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Theme Toggle, Feedback, Glossary, Auth */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
              title={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
              className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 text-[var(--text-primary)] transition-colors cursor-pointer"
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
              aria-label="크루 앱 개선 요청"
              title="크루 앱 개선 요청"
              className="relative inline-flex items-center justify-center gap-1 w-8 h-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4 text-[var(--brand)]" />
              <span className="hidden xl:inline">개선요청</span>
              {openFeedbackCount > 0 && (
                <span className="num absolute -top-1 -right-1 sm:static inline-flex items-center justify-center min-w-[15px] h-[15px] sm:min-w-[16px] sm:h-[16px] px-1 rounded-full bg-[var(--brand)] text-white text-[9px] sm:text-[10px] font-bold">
                  {openFeedbackCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenGlossary}
              aria-label="지표 사전 열기"
              title="전체 지표 사전"
              className="inline-flex items-center justify-center gap-1 w-8 h-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-[var(--accent-blue)]" />
              <span className="hidden xl:inline">지표사전</span>
            </button>

            {signedInUser ? (
              <button
                type="button"
                onClick={onSignOut}
                title={`${signedInUser.displayName} (${signedInUser.email}) — 로그아웃`}
                className="inline-flex items-center justify-center gap-1 w-8 h-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-rose-500/50 text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <span className="max-w-[54px] sm:max-w-[76px] truncate hidden sm:inline">
                  {signedInUser.displayName}
                </span>
                <LogOut className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-3 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-[11px] sm:text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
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
                <span className="leading-none whitespace-nowrap">{t.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
