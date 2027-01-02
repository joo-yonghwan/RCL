import { ArrowLeftRight, ChevronDown, X } from 'lucide-react';
import type { ViewMode } from '../types/viewMode';

interface ViewModeBannerProps {
  viewMode: ViewMode;
  dismissed: boolean;
  onToggleMode: (nextMode: ViewMode) => void;
  onDismiss: () => void;
  onExpand: () => void;
}

export function ViewModeBanner({
  viewMode,
  dismissed,
  onToggleMode,
  onDismiss,
  onExpand,
}: ViewModeBannerProps) {
  const isEasy = viewMode === 'easy';
  const nextMode: ViewMode = isEasy ? 'detailed' : 'easy';

  if (dismissed) {
    return (
      <div
        role="region"
        aria-label="현재 화면 보기 모드 상태"
        data-view-mode-mini-chip
        className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]/85 px-3 py-1.5 text-[11px]"
      >
        <button
          type="button"
          onClick={onExpand}
          className="inline-flex items-center gap-1.5 font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] truncate cursor-pointer"
          title="모드 안내 펼치기"
        >
          <span>{isEasy ? '✨ 간편 보기 중' : '📊 상세 보기 중'}</span>
          <ChevronDown className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
        </button>
        <button
          type="button"
          onClick={() => onToggleMode(nextMode)}
          className="inline-flex items-center gap-1 font-extrabold text-[var(--brand)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{isEasy ? '상세로 전환' : '간편으로 전환'}</span>
          <ArrowLeftRight className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="화면 보기 모드 안내"
      data-view-mode-banner
      className="mb-3 rounded-2xl border border-[#FC4C02]/35 bg-[var(--bg-card)] px-3.5 py-2.5 shadow-xs"
    >
      <div className="flex items-start sm:items-center justify-between gap-2.5">
        <div className="min-w-0 space-y-0.5">
          <div className="text-xs sm:text-[13px] font-extrabold text-[var(--text-primary)] flex items-center gap-1.5">
            <span>
              {isEasy
                ? "✨ 현재 '간편 보기'로 보고 있어요"
                : "📊 현재 '상세 보기'로 보고 있어요"}
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
            {isEasy
              ? '핵심 숫자, 응원 메시지, 크루 순위만 가볍게 카드로 보여드려요. 상단 우측 스위치로 언제든 바꿀 수 있어요.'
              : '파워·심박·DNA 6축 등 전문 분석 차트를 모두 보고 있어요. 가볍게 보려면 간편 보기를 켜보세요.'}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleMode(nextMode)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--brand-soft)] hover:bg-[#FC4C02] text-[var(--brand)] hover:text-white text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer"
          >
            <span>{isEasy ? '상세 보기로 전환' : '간편 보기로 전환'}</span>
            <ArrowLeftRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="모드 안내 배너 접기"
            title="한 줄 상태로 접기"
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
