import { MeBadge } from './MeBadge';

interface RiderChipProps {
  label: string;
  color: string;
  selected: boolean;
  isSelf?: boolean;
  disabled?: boolean;
  muted?: boolean;
  title?: string;
  onClick?: () => void;
}

/**
 * Unified crew selector chip used consistently across Overview, Compare·Rhythm, and Engine tabs.
 */
export function RiderChip({
  label,
  color,
  selected,
  isSelf = false,
  disabled = false,
  muted = false,
  title,
  onClick,
}: RiderChipProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all whitespace-nowrap shrink-0 ${
        disabled
          ? 'border-[var(--border-color)] bg-[var(--bg-subtle)] text-[var(--text-muted)] opacity-45 cursor-not-allowed'
          : selected
            ? 'border-transparent text-white shadow-xs cursor-pointer'
            : muted
              ? 'border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-muted)] opacity-55 cursor-pointer hover:opacity-80'
              : 'border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--brand)]/50 cursor-pointer'
      }`}
      style={!disabled && selected ? { backgroundColor: color } : undefined}
    >
      {isSelf ? (
        <MeBadge />
      ) : (
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: selected ? 'rgba(255,255,255,0.9)' : color }}
        />
      )}
      <span>{label}</span>
    </button>
  );
}
