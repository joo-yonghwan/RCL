import { useEffect, useState } from 'react';
import {
  Clock,
  Eye,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ApprovalStatus } from '../types';

interface InviteRedeemModalProps {
  open: boolean;
  email: string;
  approvalStatus: ApprovalStatus;
  onRequestCode: () => Promise<void>;
  onSubmitCode: (code: string) => Promise<void>;
  onRefreshStatus: () => Promise<void>;
  onPreview?: () => void;
  onSignOut: () => void;
}

export function InviteRedeemModal({
  open,
  email,
  approvalStatus,
  onRequestCode,
  onSubmitCode,
  onRefreshStatus,
  onPreview,
  onSignOut,
}: InviteRedeemModalProps) {
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  if (!open) return null;

  const handleRequestCode = async () => {
    setSending(true);
    setError('');
    setNotice('');
    try {
      await onRequestCode();
      setNotice(`${email}로 1회용 초대 코드를 발송했습니다. 메일함(스팸함 포함)을 확인해 주세요.`);
      setCooldown(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : '초대 코드 발송에 실패했습니다.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await onSubmitCode(code.trim().toUpperCase());
      setCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '초대 코드 확인에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefresh = async () => {
    setChecking(true);
    setError('');
    try {
      await onRefreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : '승인 상태 확인에 실패했습니다.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] p-5 safe-bottom shadow-2xl space-y-4"
      >
        {approvalStatus === 'pending_approval' ? (
          <>
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <Clock className="w-3.5 h-3.5" />
                2단계 · 관리자 승인 대기 중
              </span>
              <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                가입 신청이 접수되었습니다!
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                <strong className="text-[var(--text-primary)]">{email}</strong> 계정의 초대 코드 인증이 완료되었습니다.
                <br />
                <strong>관리자가 승인</strong>을 완료하면 바로 대시보드와 Strava 연동을 이용하실 수 있습니다.
              </p>
            </div>

            {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}

            <button
              type="button"
              onClick={handleRefresh}
              disabled={checking}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              {checking ? '승인 여부 확인 중...' : '승인 상태 새로고침'}
            </button>
          </>
        ) : approvalStatus === 'rejected' ? (
          <>
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                <ShieldAlert className="w-3.5 h-3.5" />
                가입 승인 보류
              </span>
              <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                가입 신청이 승인되지 않았습니다
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                관리자에게 문의하시거나, 아래 버튼으로 초대 코드를 다시 받아 재신청하실 수 있습니다.
              </p>
            </div>

            {notice && <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{notice}</p>}
            {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}

            <button
              type="button"
              onClick={handleRequestCode}
              disabled={sending || cooldown > 0}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)] text-[var(--text-primary)] text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Mail className="w-3.5 h-3.5 text-[var(--brand)]" />
              {sending
                ? '이메일 발송 중...'
                : cooldown > 0
                  ? `${cooldown}초 후 재발송 가능`
                  : '내 이메일로 초대 코드 다시 받기'}
            </button>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
                <ShieldCheck className="w-3.5 h-3.5" />
                1단계 · 초대 코드 이메일 인증
              </span>
              <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                이메일로 초대 코드를 받아 가입 신청하세요
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                로그인된 <strong className="text-[var(--text-primary)]">{email}</strong> 주소로 1회용 초대 코드를 받은 뒤 입력해 주세요.
                <br />
                코드 확인 후 <strong>관리자의 승인</strong>이 완료되면 입장하실 수 있습니다.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRequestCode}
              disabled={sending || cooldown > 0}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-[#FC4C02]/40 bg-[var(--brand-soft)] hover:bg-[#FC4C02] text-[var(--brand)] hover:text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              <Mail className="w-4 h-4" />
              {sending
                ? '이메일 발송 중...'
                : cooldown > 0
                  ? `발송 완료 (${cooldown}초 후 재발송 가능)`
                  : '내 이메일로 초대 코드 받기'}
            </button>

            {notice && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium bg-emerald-500/10 rounded-lg px-3 py-2">
                {notice}
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="메일로 받은 코드 입력 (예: RCL-123456)"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] font-mono text-sm uppercase tracking-wider text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand)]"
                />
              </div>
              {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                {submitting ? '확인 중...' : '초대 코드 확인 및 가입 신청'}
              </button>
            </form>
          </>
        )}

        {onPreview && (
          <button
            type="button"
            onClick={onPreview}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)] text-[var(--text-primary)] text-xs font-bold transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[var(--brand)]" />
            <span>
              {approvalStatus === 'pending_approval'
                ? '승인 기다리는 동안 대시보드 미리보기'
                : '먼저 샘플 데이터로 대시보드 미리보기'}
            </span>
          </button>
        )}

        <div className="pt-2 border-t border-[var(--border-color)] flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>다른 Google 계정으로 이용하시나요?</span>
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
