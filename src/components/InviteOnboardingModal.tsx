import { useState } from 'react';
import { CheckCircle2, KeyRound, Mail, ShieldCheck, X } from 'lucide-react';

interface InviteOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  validCodes: string[];
}

export function InviteOnboardingModal({ open, onClose, validCodes }: InviteOnboardingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('taehyun.kim@example.com');
  const [code, setCode] = useState(validCodes[0] ?? 'RCL-513920');
  const [error, setError] = useState('');

  if (!open) return null;

  const verifyCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!validCodes.includes(cleaned) && !cleaned.startsWith('RCL-')) {
      setError('유효하지 않거나 만료된 초대 코드입니다. 메일로 받은 RCL-XXXXXX 코드를 확인해 주세요.');
      return;
    }
    setError('');
    setStep(3);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] p-5 safe-bottom shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
              신규 크루원 온보딩 미리보기
            </span>
            <h3 className="text-base font-bold text-[var(--text-primary)] mt-1">
              RCL · RideCrew League 합류
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-semibold">
          {[
            { n: 1, label: '1. 로그인' },
            { n: 2, label: '2. 초대코드' },
            { n: 3, label: '3. Strava 연결' },
          ].map((s) => (
            <div
              key={s.n}
              className={`flex-1 text-center py-1.5 rounded-lg ${
                step === s.n
                  ? 'bg-[var(--brand)] text-white'
                  : step > s.n
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {s.label}
            </div>
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              초대 메일을 받은 Google 계정으로 먼저 로그인합니다. 초대 승인된 크루원만 기록을 열람할 수 있습니다.
            </p>
            <div className="rounded-xl bg-[var(--bg-subtle)] p-3 flex items-center gap-2.5 text-xs">
              <Mail className="w-4 h-4 text-[var(--brand)] shrink-0" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-transparent flex-1 text-[var(--text-primary)] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full py-2.5 rounded-xl bg-[var(--text-primary)] text-[var(--bg-card)] text-sm font-semibold hover:opacity-90 cursor-pointer"
            >
              Google 계정으로 계속하기
            </button>
          </div>
        )}

        {step === 2 && (
          <form onSubmit={verifyCode} className="space-y-3">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              <strong className="text-[var(--text-primary)]">{email}</strong> 주소로 발송된 6자리 초대 코드를 입력하세요.
            </p>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="RCL-XXXXXX"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] font-mono text-sm uppercase tracking-wider text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand)]"
              />
            </div>
            {error && <p className="text-xs text-rose-500">{error}</p>}
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[var(--brand)] text-white text-sm font-semibold hover:opacity-90 cursor-pointer"
            >
              초대 코드 확인
            </button>
          </form>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>크루 초대 승인이 완료되었습니다! 이제 Strava를 연결해 2025·2026·2027 시즌 기록을 불러오세요.</span>
            </div>
            <div className="rounded-xl bg-[var(--bg-subtle)] p-3 space-y-1.5 text-[11px] text-[var(--text-secondary)]">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--brand)]" />
                프라이버시 & Strava 정책 준수 안내
              </div>
              <p>• 공개·비공개 활동(read, profile:read_all, activity:read_all)의 2025·2026·2027 시즌 요약 집계에만 사용합니다.</p>
              <p>• 개별 GPS 경로 원본은 저장하지 않으며, 연동 해제 시 데이터가 즉시 삭제됩니다.</p>
              <p>• Strava 데이터는 AI 학습/추론에 일절 사용하지 않습니다.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStep(1);
                onClose();
              }}
              className="w-full py-3 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-sm font-bold tracking-wide shadow-md cursor-pointer"
            >
              Connect with Strava
            </button>
            <div className="text-center text-[11px] font-semibold text-[var(--text-muted)]">
              Powered by Strava
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
