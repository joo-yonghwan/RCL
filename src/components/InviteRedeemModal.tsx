import { useState } from 'react';
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react';

interface InviteRedeemModalProps {
  open: boolean;
  email: string;
  onSubmitCode: (code: string) => Promise<void>;
  onSignOut: () => void;
}

export function InviteRedeemModal({
  open,
  email,
  onSubmitCode,
  onSignOut,
}: InviteRedeemModalProps) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError('');
    try {
      await onSubmitCode(code.trim().toUpperCase());
    } catch (err) {
      setError(err instanceof Error ? err.message : '초대 코드 확인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] p-5 safe-bottom shadow-2xl space-y-4"
      >
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
            <ShieldCheck className="w-3.5 h-3.5" />
            크루 초대 승인 필요
          </span>
          <h3 className="text-base font-extrabold text-[var(--text-primary)]">
            메일로 받은 초대 코드를 입력하세요
          </h3>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            현재 로그인된 <strong className="text-[var(--text-primary)]">{email}</strong> 계정으로 발송된 6자리 초대 코드(<code className="font-mono">RCL-XXXXXX</code>)를 입력하면 크루에 합류됩니다.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="RCL-123456"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] font-mono text-sm uppercase tracking-wider text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand)]"
            />
          </div>
          {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
          >
            {loading ? '확인 중...' : '초대 코드 확인 및 크루 합류'}
          </button>
        </form>

        <div className="pt-2 border-t border-[var(--border-color)] flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>다른 계정으로 초대받으셨나요?</span>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1 font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            로그아웃
          </button>
        </div>
      </div>
    </div>
  );
}
