import { Activity, ArrowRight, X } from 'lucide-react';

interface StravaPromptModalProps {
  open: boolean;
  userName: string;
  onGoToMyRide: () => void;
  onClose: () => void;
}

export function StravaPromptModal({
  open,
  userName,
  onGoToMyRide,
  onClose,
}: StravaPromptModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="strava-prompt-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-sm rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl p-5 space-y-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="absolute top-3.5 right-3.5 p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              가입 승인 완료!
            </span>
            <h3
              id="strava-prompt-title"
              className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] mt-0.5"
            >
              {userName}님, 환영합니다! 🎉
            </h3>
          </div>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          지금 <strong className="text-[var(--text-primary)]">Strava 계정을 연동</strong>하시면 2026·2027 시즌 주행 거리, 획득고도, 파워·심박 엔진 지표와 프로필 이름이 자동으로 반영됩니다.
        </p>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onGoToMyRide}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#FC4C02] hover:bg-[#e54502] text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer transition-colors"
          >
            <span>내 기록에서 Strava 연동하기</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] text-xs font-semibold cursor-pointer"
          >
            나중에 하기
          </button>
        </div>
      </div>
    </div>
  );
}
