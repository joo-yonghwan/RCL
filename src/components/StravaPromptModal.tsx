import { useState } from 'react';
import { Activity, ArrowRight, Check, Eye, RefreshCw, ShieldAlert } from 'lucide-react';

interface StravaPromptModalProps {
  open: boolean;
  userName: string;
  stravaConnected: boolean;
  needsStravaReauth?: boolean;
  reauthReason?: 'token_missing' | 'token_revoked' | 'scope_upgrade' | '';
  onConfirm: () => void;
  onGoToMyRide: () => void;
  onConnectStrava: () => Promise<void> | void;
  onPreview: () => void;
}

export function StravaPromptModal({
  open,
  userName,
  stravaConnected,
  needsStravaReauth = false,
  reauthReason = '',
  onConfirm,
  onGoToMyRide,
  onConnectStrava,
  onPreview,
}: StravaPromptModalProps) {
  const [connecting, setConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const isReauthMode = stravaConnected && needsStravaReauth;

  const handleDirectStrava = async () => {
    setErrorMsg('');
    setConnecting(true);
    try {
      await onConnectStrava();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Strava 연결 요청에 실패했습니다.');
      setConnecting(false);
    }
  };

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
            {isReauthMode ? <ShieldAlert className="w-5 h-5" /> : <Activity className="w-5 h-5" />}
          </div>
          <div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                isReauthMode
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {isReauthMode ? 'Strava 권한 재연동 필요' : stravaConnected ? 'RCL 크루 멤버' : '가입 승인 완료!'}
            </span>
            <h3
              id="strava-prompt-title"
              className="text-base font-extrabold text-[var(--text-primary)] mt-0.5"
            >
              {isReauthMode ? `${userName}님, Strava 재연동이 필요해요` : `${userName}님, 환영합니다! 🎉`}
            </h3>
          </div>
        </div>

        {isReauthMode ? (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {reauthReason === 'token_revoked' || reauthReason === 'token_missing' ? (
              <>
                현재 연결된 <strong className="text-[var(--text-primary)]">Strava 인증 권한이 만료되었거나 해제</strong>되어 최신 라이딩 기록을 동기화할 수 없습니다. 아래 버튼으로 바로 권한을 다시 연결해 주세요.
              </>
            ) : (
              <>
                <strong className="text-[var(--text-primary)]">비공개(나만 보기) 라이딩</strong>과 자전거(gear)·프로필 사진·지역 정보를 <strong className="text-[var(--text-primary)]">2025·2026·2027 시즌</strong>에 빠짐없이 반영하려면 <strong className="text-[var(--brand)]">Strava 권한 재연동</strong>이 필요합니다.
              </>
            )}
          </p>
        ) : stravaConnected ? (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            <strong className="text-[var(--text-primary)]">RideCrew League</strong>에 오신 것을 환영합니다.
            아래 확인 버튼을 눌러 실제 크루 대시보드로 입장하거나, 샘플 데이터로 미리보기를 둘러볼 수 있습니다.
          </p>
        ) : (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            지금 <strong className="text-[var(--text-primary)]">Strava 계정을 연동</strong>하시면 2025·2026·2027 시즌 주행 거리, 획득고도, 파워·심박 엔진 지표와 프로필·자전거 정보가 자동으로 반영됩니다.
          </p>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 font-medium">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {isReauthMode ? (
            <>
              <button
                type="button"
                disabled={connecting}
                onClick={handleDirectStrava}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#FC4C02] hover:bg-[#e54502] disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${connecting ? 'animate-spin' : ''}`} />
                <span>{connecting ? 'Strava로 이동 중...' : '지금 바로 Strava 재연동하기'}</span>
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] text-xs font-semibold cursor-pointer"
              >
                <span>나중에 하기</span>
              </button>
            </>
          ) : stravaConnected ? (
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
                disabled={connecting}
                onClick={handleDirectStrava}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#FC4C02] hover:bg-[#e54502] disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer transition-colors"
              >
                <span>{connecting ? 'Strava로 이동 중...' : '지금 바로 Strava 연동하기'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onGoToMyRide}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
              >
                <span>설정 화면으로 이동</span>
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] text-xs font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>확인 (나중에 연동하기)</span>
              </button>
            </>
          )}

          {!isReauthMode && (
            <button
              type="button"
              onClick={onPreview}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] text-xs font-semibold cursor-pointer transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>미리보기 둘러보기</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
