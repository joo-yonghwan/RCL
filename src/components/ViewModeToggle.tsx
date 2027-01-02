import type { ViewMode } from '../types/viewMode';

interface ViewModeToggleProps {
  viewMode: ViewMode;
  onChange: (mode: ViewMode) => void;
  size?: 'header' | 'settings';
}

export function ViewModeToggle({
  viewMode,
  onChange,
  size = 'header',
}: ViewModeToggleProps) {
  const isHeader = size === 'header';

  return (
    <div
      role="radiogroup"
      aria-label="화면 보기 모드 전환 (간편 또는 상세)"
      data-view-mode-toggle
      className={`inline-flex items-center rounded-full border border-[var(--border-color)] bg-[var(--bg-subtle)] p-0.5 shrink-0 ${
        isHeader ? 'h-[30px] sm:h-8' : 'h-9'
      }`}
    >
      {(
        [
          { id: 'easy', label: '간편' },
          { id: 'detailed', label: '상세' },
        ] as const
      ).map((opt) => {
        const active = viewMode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              if (!active) onChange(opt.id);
            }}
            className={`h-full rounded-full font-extrabold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center ${
              isHeader
                ? 'px-2 sm:px-2.5 text-[11px] sm:text-xs min-w-[37px] sm:min-w-[42px]'
                : 'px-3.5 text-xs min-w-[54px]'
            } ${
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
  );
}
