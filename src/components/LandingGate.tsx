import { Eye, KeyRound, LogIn } from 'lucide-react';

interface LandingGateProps {
  open: boolean;
  onSignIn: () => void;
  onPreview: () => void;
  errorMessage?: string | null;
}

export function LandingGate({ open, onSignIn, onPreview, errorMessage }: LandingGateProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rcl-landing-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md"
    >
      <div className="w-full max-w-md rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl p-6 sm:p-7 space-y-5 text-center">
        {/* Brand Emblem */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#FC4C02] to-[#e03e00] text-white flex items-center justify-center shadow-lg shadow-[#FC4C02]/30 font-black text-xl tracking-tight">
            RCL
          </div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide bg-[var(--brand-soft)] text-[var(--brand)]">
            2027 SEASON · PRIVATE CREW
          </span>
          <h1
            id="rcl-landing-title"
            className="text-2xl font-black tracking-tight text-[var(--text-primary)]"
          >
            RideCrew League
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            우리 크루의 2027 시즌 주행 거리·획득고도·그란폰도·엔진 성장을 한눈에 기록하고 비교하세요.
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-[#FC4C02]/40 bg-[var(--brand-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] text-left"
          >
            {errorMessage}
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
        <div className="rounded-xl bg-[var(--bg-page)]/80 border border-[var(--border-color)] px-3.5 py-2.5 flex items-start gap-2 text-left text-xs text-[var(--text-muted)]">
          <KeyRound className="w-4 h-4 shrink-0 text-[var(--brand)] mt-0.5" />
          <span>
            비공개 크루 대시보드입니다. Google 로그인 후 본인 이메일로{' '}
            <strong className="text-[var(--text-secondary)]">초대 코드</strong>를 받아 입력하고,{' '}
            <strong className="text-[var(--text-secondary)]">크루장의 승인</strong>이 완료되면 입장하실 수 있습니다.
          </span>
        </div>
      </div>
    </div>
  );
}
