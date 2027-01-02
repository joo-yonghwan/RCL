import { NoticeText } from './NoticeText';
import { useRef } from 'react';
import { Megaphone, X } from 'lucide-react';
import type { NoticeEntry } from '../data/notices';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface NoticeModalProps {
  notice: NoticeEntry | null;
  open: boolean;
  onClose: () => void;
  onDismissToday: () => void;
  onDismissForever: () => void;
}

export function NoticeModal({
  notice,
  open,
  onClose,
  onDismissToday,
  onDismissForever,
}: NoticeModalProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useBodyScrollLock(Boolean(open && notice), overlayRef, scrollBodyRef, onClose);

  if (!open || !notice) return null;

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rcl-notice-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs overscroll-contain"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/70">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-[#FC4C02]/15 text-[#FC4C02] shrink-0">
              <Megaphone className="w-4 h-4" />
            </span>
            <h2
              id="rcl-notice-modal-title"
              className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] tracking-tight"
            >
              공지
            </h2>
            <span className="num text-[11px] font-semibold text-[var(--text-muted)] px-2 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-color)]">
              {notice.date.replace(/-/g, '.')}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="공지 닫기"
            className="inline-flex items-center justify-center w-8 h-8 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div
          ref={scrollBodyRef}
          className="px-5 py-5 overflow-y-auto overscroll-contain space-y-3 text-[13px] sm:text-sm leading-relaxed text-[var(--text-secondary)]"
        >
          <p className="text-base sm:text-lg font-extrabold text-[var(--text-primary)] tracking-tight">
            {notice.title}
          </p>

          <div className="space-y-2.5">
            {notice.paragraphs.map((text, idx) => (
              <p
                key={idx}
                className={
                  idx >= notice.paragraphs.length - 2
                    ? 'text-[var(--text-primary)] font-medium'
                    : undefined
                }
              >
                <NoticeText text={text} />
              </p>
            ))}
          </div>

          <div className="pt-3 mt-1 border-t border-dashed border-[var(--border-color)] flex items-center justify-end">
            <span className="text-xs font-bold text-[var(--text-primary)]">
              {notice.signature}
            </span>
          </div>
        </div>

        {/* Bottom Action Footer */}
        <div className="px-4 py-3 border-t border-[var(--border-color)] bg-[var(--bg-subtle)]/50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onDismissToday}
              className="px-2.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[var(--brand)]/50 text-[11px] sm:text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
            >
              오늘 하루 안보기
            </button>
            <button
              type="button"
              onClick={onDismissForever}
              className="px-2.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[var(--brand)]/50 text-[11px] sm:text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
            >
              다시 안보기
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-xs sm:text-sm font-bold shadow-xs transition-colors whitespace-nowrap cursor-pointer shrink-0"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
