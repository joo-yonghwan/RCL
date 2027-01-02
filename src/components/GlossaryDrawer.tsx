import { useMemo, useRef, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { METRICS_LIST } from '../data/metricsGlossary';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { MetricCategory } from '../types';

interface GlossaryDrawerProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORIES: { id: 'all' | MetricCategory; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'basic', label: '기본 지표' },
  { id: 'style', label: '라이딩 스타일' },
  { id: 'rhythm', label: '리듬·꾸준함' },
  { id: 'synergy', label: '크루 시너지' },
  { id: 'power', label: '파워 엔진' },
  { id: 'hr', label: '심박 강도' },
  { id: 'combined', label: '엔진 성장' },
  { id: 'granfondo', label: '그란폰도' },
];

export function GlossaryDrawer({ open, onClose }: GlossaryDrawerProps) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<'all' | MetricCategory>('all');
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useBodyScrollLock(open, overlayRef, scrollBodyRef, onClose);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return METRICS_LIST.filter((m) => {
      if (cat !== 'all' && m.category !== cat) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.shortLabel.toLowerCase().includes(q) ||
        m.meaning.toLowerCase().includes(q) ||
        m.formula.toLowerCase().includes(q) ||
        m.interpretation.some((line) => line.toLowerCase().includes(q))
      );
    });
  }, [query, cat]);

  if (!open) return null;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px] overscroll-contain"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="전체 지표 사전"
        className="w-full max-w-lg h-full bg-[var(--bg-card)] border-l border-[var(--border-color)] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-color)]">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[var(--brand)]" />
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">RCL 지표 사전</h2>
              <p className="text-xs text-[var(--text-muted)]">
                대시보드에서 사용하는 {METRICS_LIST.length}개 지표의 의미·공식·해석 기준
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="지표 사전 닫기"
            className="p-2 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 border-b border-[var(--border-color)]">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="지표명, 키워드 검색 (예: 꾸준왕, 에딩턴, 국밥, 신호등, EF)"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand)]"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCat(c.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  cat === c.id
                    ? 'bg-[var(--brand)] text-white'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--border-color)]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div ref={scrollBodyRef} className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="text-center py-10 text-sm text-[var(--text-muted)]">
              검색 조건에 맞는 지표가 없습니다.
            </div>
          ) : (
            filtered.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">{m.name}</h3>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] shrink-0">
                    {m.categoryLabel}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{m.meaning}</p>
                <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] px-2.5 py-1.5">
                  <code className="text-[11px] font-mono text-[var(--text-primary)] break-words">
                    {m.formula}
                  </code>
                </div>
                <ul className="space-y-1">
                  {m.interpretation.map((line, i) => (
                    <li
                      key={i}
                      className="text-[11px] text-[var(--text-muted)] flex items-start gap-1.5"
                    >
                      <span className="mt-1 w-1 h-1 rounded-full bg-[var(--brand)] shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
