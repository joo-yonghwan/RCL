import { useRef } from 'react';
import { AlertCircle, Share, Smartphone, X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { MobilePlatform } from '../hooks/useHomeScreenInstall';
import type { ViewMode } from '../types/viewMode';

interface HomeScreenGuideModalProps {
  open: boolean;
  platform: MobilePlatform;
  isInAppBrowser: boolean;
  overviewDismissed: boolean;
  viewMode?: ViewMode;
  onClose: () => void;
  onMarkAdded: () => void;
}

export function HomeScreenGuideModal({
  open,
  platform,
  isInAppBrowser,
  overviewDismissed,
  viewMode = 'easy',
  onClose,
  onMarkAdded,
}: HomeScreenGuideModalProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const homeTabName = viewMode === 'easy' ? '홈' : '오버뷰';

  useBodyScrollLock(open, overlayRef, scrollBodyRef, onClose);

  if (!open) return null;

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rcl-a2hs-title"
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4 overscroll-contain"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/rcl-logo.png"
              alt="RCL"
              className="w-9 h-9 rounded-xl shadow-xs shrink-0 object-contain"
            />
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--brand-soft)] text-[var(--brand)]">
                <Smartphone className="w-3 h-3" />
                모바일 전용 · 앱처럼 실행
              </span>
              <h2
                id="rcl-a2hs-title"
                className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] mt-0.5 truncate"
              >
                홈 화면에 RCL 바로가기 추가
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="inline-flex items-center justify-center w-8 h-8 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div
          ref={scrollBodyRef}
          className="px-5 py-4 overflow-y-auto overscroll-contain space-y-3 text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]"
        >
          {isInAppBrowser && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <p className="leading-snug">
                카카오톡·밴드·인스타그램 등 인앱 브라우저에서는 바로가기 생성이 제한될 수 있습니다. 우측 메뉴에서{' '}
                <strong>{platform === 'ios' ? 'Safari' : 'Chrome 또는 삼성 인터넷'}</strong>으로 먼저 연 뒤 진행해 주세요.
              </p>
            </div>
          )}

          {platform === 'ios' ? (
            <ol className="space-y-2.5">
              <li className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-page)]/80 border border-[var(--border-color)] p-3">
                <span className="num inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#FC4C02] text-white text-[11px] font-extrabold shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Safari 하단(또는 상단)의{' '}
                  <strong className="text-[var(--text-primary)]">공유 아이콘</strong>{' '}
                  <span
                    role="img"
                    aria-label="공유 아이콘"
                    className="inline-flex items-center justify-center align-middle mx-0.5 w-6 h-6 rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--brand)]"
                  >
                    <Share className="w-3.5 h-3.5" />
                  </span>{' '}
                  을 눌러주세요.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-page)]/80 border border-[var(--border-color)] p-3">
                <span className="num inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#FC4C02] text-white text-[11px] font-extrabold shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  메뉴를 아래로 내려{' '}
                  <strong className="text-[var(--text-primary)]">「홈 화면에 추가」</strong> 를 선택하세요.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-page)]/80 border border-[var(--border-color)] p-3">
                <span className="num inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#FC4C02] text-white text-[11px] font-extrabold shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  우측 상단 <strong className="text-[var(--text-primary)]">「추가」</strong> 를 누르면 바탕화면에 RCL 앱 아이콘이 생성됩니다.
                </span>
              </li>
            </ol>
          ) : (
            <ol className="space-y-2.5">
              <li className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-page)]/80 border border-[var(--border-color)] p-3">
                <span className="num inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#FC4C02] text-white text-[11px] font-extrabold shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  브라우저 우측 상단(또는 하단){' '}
                  <strong className="text-[var(--text-primary)]">메뉴 (⋮ 또는 ≡)</strong> 버튼을 눌러주세요.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-page)]/80 border border-[var(--border-color)] p-3">
                <span className="num inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#FC4C02] text-white text-[11px] font-extrabold shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  <strong className="text-[var(--text-primary)]">「홈 화면에 추가」</strong> 또는{' '}
                  <strong className="text-[var(--text-primary)]">「앱 설치」</strong> 를 선택하세요.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-page)]/80 border border-[var(--border-color)] p-3">
                <span className="num inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#FC4C02] text-white text-[11px] font-extrabold shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  <strong className="text-[var(--text-primary)]">「추가 / 설치」</strong> 를 누르면 바탕화면에 RCL 앱 아이콘이 생성됩니다.
                </span>
              </li>
            </ol>
          )}

          <p className="hidden md:block text-[11px] text-[var(--text-muted)] pt-1">
            ※ 스마트폰(모바일) 브라우저에서 열어 진행해 주세요.
          </p>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[var(--border-color)] bg-[var(--bg-subtle)]/50 safe-bottom flex items-center justify-between gap-2">
          {!overviewDismissed ? (
            <button
              type="button"
              onClick={onMarkAdded}
              className="px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[var(--brand)]/50 text-[11px] sm:text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
            >
              이미 추가했어요 ({homeTabName}에서 닫기)
            </button>
          ) : (
            <span className="text-[11px] text-[var(--text-muted)]">
              언제든 설정에서 다시 볼 수 있어요
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
