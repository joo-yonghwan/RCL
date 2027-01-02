import { useRef } from 'react';
import { Info, X } from 'lucide-react';
import { METRICS_GLOSSARY } from '../data/metricsGlossary';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface MetricInfoButtonProps {
  metricId: string;
  onSelect: (metricId: string) => void;
  size?: 'sm' | 'md';
}

export function MetricInfoButton({ metricId, onSelect, size = 'sm' }: MetricInfoButtonProps) {
  const guide = METRICS_GLOSSARY[metricId];
  if (!guide) return null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onSelect(metricId);
      }}
      aria-label={`${guide.name} 설명 보기`}
      title={`${guide.name} 설명 보기`}
      className={`inline-flex items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--brand)] hover:bg-[var(--brand-soft)] transition-colors cursor-pointer shrink-0 ${
        size === 'sm' ? 'w-5 h-5' : 'w-6 h-6'
      }`}
    >
      <Info className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
    </button>
  );
}

interface MetricInfoModalProps {
  metricId: string | null;
  onClose: () => void;
}

export function MetricInfoModal({ metricId, onClose }: MetricInfoModalProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const guide = metricId ? METRICS_GLOSSARY[metricId] : null;

  useBodyScrollLock(Boolean(guide), overlayRef, scrollBodyRef, onClose);

  if (!guide) return null;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4 overscroll-contain"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="metric-info-title"
        className="w-full sm:max-w-md max-h-[86vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] shadow-2xl p-5 safe-bottom animate-in fade-in slide-in-from-bottom-4 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-color)] sm:hidden shrink-0" />
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] mb-1.5">
              {guide.categoryLabel}
            </span>
            <h3 id="metric-info-title" className="text-base font-bold text-[var(--text-primary)]">
              {guide.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          ref={scrollBodyRef}
          className="mt-4 space-y-3.5 text-sm overflow-y-auto overscroll-contain pr-0.5"
        >
          <div>
            <div className="text-xs font-semibold text-[var(--text-muted)] mb-1">
              무엇을 뜻하나요?
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">{guide.meaning}</p>
          </div>

          <div className="rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] px-3.5 py-2.5">
            <div className="text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              계산 공식
            </div>
            <code className="text-xs font-mono text-[var(--text-primary)] break-words">
              {guide.formula}
            </code>
          </div>

          <div>
            <div className="text-xs font-semibold text-[var(--text-muted)] mb-1.5">
              해석 기준
            </div>
            <ul className="space-y-1.5">
              {guide.interpretation.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs text-[var(--text-secondary)] leading-relaxed"
                >
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--brand)] shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-2.5 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--border-color)] text-sm font-semibold text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
        >
          확인
        </button>
      </div>
    </div>
  );
}
