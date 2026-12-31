import { Activity, ArrowRight, Check, Eye } from 'lucide-react';

interface StravaPromptModalProps {
  open: boolean;
  userName: string;
  stravaConnected: boolean;
  onConfirm: () => void;
  onGoToMyRide: () => void;
  onPreview: () => void;
}

export function StravaPromptModal({
  open,
  userName,
  stravaConnected,
  onConfirm,
  onGoToMyRide,
  onPreview,
}: StravaPromptModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="strava-prompt-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-sm rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              {stravaConnected ? 'RCL 크루 멤버' : '가입 승인 완료!'}
            </span>
            <h3
              id="strava-prompt-title"
              className="text-base font-extrabold text-[var(--text-primary)] mt-0.5"
            >
              {userName}님, 환영합니다! 🎉
            </h3>
          </div>
        </div>

        {stravaConnected ? (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            <strong className="text-[var(--text-primary)]">RideCrew League</strong>에 오신 것을 환영합니다.
            아래 확인 버튼을 눌러 실제 크루 대시보드로 입장하거나, 샘플 데이터로 미리보기를 둘러볼 수 있습니다.
          </p>
        ) : (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            지금 <strong className="text-[var(--text-primary)]">Strava 계정을 연동</strong>하시면 2026·2027 시즌 주행 거리, 획득고도, 파워·심박 엔진 지표와 프로필·자전거 정보가 자동으로 반영됩니다.
          </p>
        )}

        <div className="flex flex-col gap-2">
          {stravaConnected ? (
            <button
              type="button"
              onClick={onConfirm}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#FC4C02] hover:bg-[#e54502] text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>확인 (RCL 시작하기)</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onGoToMyRide}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#FC4C02] hover:bg-[#e54502] text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer transition-colors"
              >
                <span>설정에서 Strava 연동하기</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-xs font-bold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>확인 (나중에 연동하기)</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onPreview}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] text-xs font-semibold cursor-pointer transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>미리보기 둘러보기</span>
          </button>
        </div>
      </div>
    </div>
  );
}
