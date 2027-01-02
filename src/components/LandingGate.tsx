import { ExternalLink, Eye, KeyRound, LogIn } from 'lucide-react';

interface LandingGateProps {
  open: boolean;
  onSignIn: () => void;
  onPreview: () => void;
  errorMessage?: string | null;
  externalUrl?: string;
}

export function LandingGate({
  open,
  onSignIn,
  onPreview,
  errorMessage,
  externalUrl,
}: LandingGateProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rcl-landing-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md"
    >
      <div className="w-full max-w-md rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl p-5 sm:p-7 space-y-4 sm:space-y-5 text-center">
        {/* Brand Emblem */}
        <div className="flex flex-col items-center gap-1.5 sm:gap-2">
          <img
            src="/rcl-logo.png"
            alt="RCL"
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl shadow-lg shadow-[#FC4C02]/30 object-contain"
          />
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide bg-[var(--brand-soft)] text-[var(--brand)] mt-0.5">
            2027 SEASON · PRIVATE CREW
          </span>
          <h1
            id="rcl-landing-title"
            className="text-2xl font-black tracking-tight text-[var(--text-primary)]"
          >
            RideCrew League
          </h1>
          <p className="text-sm font-semibold text-[var(--brand)] tracking-tight leading-snug">
            함께 달리고, 함께 성장하다.
          </p>
          <p className="text-[13px] sm:text-sm text-[var(--text-secondary)] leading-relaxed pt-0.5">
            우리 크루의 2027 시즌 거리·목표·대회·컨디션을
            <br />
            한눈에 기록하고 비교하세요.
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-[#FC4C02]/40 bg-[var(--brand-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] text-left space-y-2"
          >
            <div>{errorMessage}</div>
            {externalUrl && (
              <div className="space-y-1.5 pt-1 border-t border-[#FC4C02]/25">
                <p className="text-[11px] font-medium text-[var(--text-secondary)] leading-snug">
                  카카오톡·밴드·인스타그램 등 인앱 브라우저에서는 Google 로그인이 제한될 수 있습니다. 아래 버튼으로 외부 브라우저(Chrome·Safari)에서 열어 주세요.
                </p>
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FC4C02] hover:bg-[#e54502] text-white text-xs font-bold transition-colors"
                >
                  <span>외부 브라우저(새 창)에서 열기</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        )}

        {/* Primary / Secondary Actions */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onSignIn}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#e54502] text-white font-bold text-sm shadow-md shadow-[#FC4C02]/25 transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            Google로 시작하기
          </button>

          <button
            type="button"
            onClick={onPreview}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] font-semibold text-sm transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4 text-[var(--text-muted)]" />
            미리보기 둘러보기
          </button>
        </div>

        {/* Invite code + Admin approval notice */}
        <div className="rounded-xl bg-[var(--bg-page)]/80 border border-[var(--border-color)] px-3.5 py-2.5 flex items-start gap-2 text-left text-xs text-[var(--text-muted)] leading-relaxed">
          <KeyRound className="w-4 h-4 shrink-0 text-[var(--brand)] mt-0.5" />
          <span>
            현재 <strong className="font-semibold text-[var(--text-secondary)]">최대 10명까지</strong>{' '}
            참여할 수 있는 데모 버전입니다. Google 로그인 후{' '}
            <strong className="font-semibold text-[var(--text-secondary)]">초대코드</strong> 입력 및{' '}
            <strong className="font-semibold text-[var(--text-secondary)]">관리자 승인</strong>이 완료되면 입장 가능하며, 추후 인원을 점차 확대할 예정입니다.
          </span>
        </div>
      </div>
    </div>
  );
}
