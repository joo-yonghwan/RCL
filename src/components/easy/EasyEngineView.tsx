import { useMemo } from 'react';
import { Activity, ArrowUpRight, BatteryCharging, Heart, TrendingUp, Zap } from 'lucide-react';
import { getConditionBattery } from '../../utils/humanInsight';
import { getKstCurrentYear } from '../../utils/kstDate';
import { EasyBatteryGauge, EasyMiniSparkline } from './EasyCharts';
import type { RiderProfile, SeasonYear } from '../../types';

interface EasyEngineViewProps {
  currentUser: RiderProfile;
  seasonYear: SeasonYear;
  onSwitchToDetailed: () => void;
  onOpenSettings: () => void;
}

export function EasyEngineView({
  currentUser,
  seasonYear,
  onSwitchToDetailed,
  onOpenSettings,
}: EasyEngineViewProps) {
  const currentCalYear = useMemo(() => getKstCurrentYear(), []);
  const isFinishedSeason = seasonYear < currentCalYear;

  const battery = useMemo(
    () => getConditionBattery(currentUser, true, { seasonYear, isFinishedSeason }),
    [currentUser, isFinishedSeason, seasonYear]
  );

  const toneBadgeMap: Record<typeof battery.tone, string> = {
    emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    sky: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    orange: 'bg-[#FC4C02]/15 text-[#FC4C02] border-[#FC4C02]/30',
  };

  return (
    <div className="space-y-4">
      {/* 1. Condition Battery Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <BatteryCharging className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                {isFinishedSeason ? `🔋 ${seasonYear}년 시즌 마감 컨디션` : '🔋 내 컨디션 배터리'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {isFinishedSeason
                  ? `${seasonYear} 시즌 마감 시점의 운동량과 회복 흐름을 요약해 보여드려요`
                  : '최근 운동량과 피로·회복 흐름을 배터리로 알기 쉽게 보여드려요'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwitchToDetailed}
            className="self-start inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 hover:bg-[var(--brand-soft)]/70 text-[11px] font-bold text-[var(--brand)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <span>상세 보기</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-4">
          <EasyBatteryGauge pct={battery.batteryPct} tone={battery.tone} />
          <div className="space-y-1.5 sm:text-right">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-extrabold ${toneBadgeMap[battery.tone]}`}
            >
              {battery.statusLabel}
            </span>
            <div className="num text-[11px] text-[var(--text-muted)]">
              {isFinishedSeason ? '마감 4주 라이딩' : '최근 4주 라이딩'} {battery.recent4WRides}회 · 활동 리듬 {(currentUser.rhythm.momentum4W || 0).toFixed(2)}x
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-[var(--brand-soft)]/70 border border-[#FC4C02]/25 px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)] leading-relaxed">
          {battery.actionAdvice}
        </div>
      </section>

      {/* Sensorless Friendly Guidance Card */}
      {!battery.hasSensorData && (
        <section className="rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-rose-500 shrink-0" />
            <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
              심박계나 파워미터가 있으면 더 정확해져요!
            </h3>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            지금은 최근 4주 주행 거리와 라이딩 빈도를 바탕으로 라이트 컨디션을 보여드리고 있어요.
            스마트워치·심박계 또는 파워미터를 연결해 스트라바에 기록하면 내 심폐 성장률까지 자동으로 분석됩니다.
          </p>
          <div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
            >
              신체·센서 설정 확인하기 →
            </button>
          </div>
        </section>
      )}

      {/* 2. Engine Growth Report Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
              <TrendingUp className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                📈 {seasonYear}년 엔진 성장 리포트
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                {battery.efUnitLabel} 최근 흐름
              </p>
            </div>
          </div>

          {battery.efTrendPct !== null && (
            <span
              className={`num px-2.5 py-0.5 rounded-full text-xs font-extrabold whitespace-nowrap ${
                battery.efTrendPct >= 3
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : battery.efTrendPct <= -3
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
              }`}
            >
              {battery.efTrendPct > 0 ? '+' : ''}
              {battery.efTrendPct.toFixed(1)}% {battery.efTrendPct >= 3 ? '▲' : battery.efTrendPct <= -3 ? '▼' : '━'}
            </span>
          )}
        </div>

        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 px-3 pt-3 pb-2">
          <EasyMiniSparkline
            values={battery.efSparkline}
            color={
              battery.efTrendPct !== null && battery.efTrendPct >= 3
                ? '#10B981'
                : battery.efTrendPct !== null && battery.efTrendPct <= -3
                  ? '#F59E0B'
                  : '#FC4C02'
            }
          />
        </div>

        <div className="space-y-1">
          <div className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
            {battery.efHeadline}
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {battery.efSubline}
          </p>
        </div>
      </section>

      {/* 3. Everyday Riding Style 1-Line Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#FC4C02]" />
            <h3 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
              ⚡ 내 주행 스타일 한 줄 요약
            </h3>
          </div>
          {battery.wkgValue !== null && (
            <span className="num px-2.5 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-xs font-extrabold whitespace-nowrap">
              체중당 파워 {battery.wkgValue.toFixed(2)} W/kg
            </span>
          )}
        </div>

        <div className="space-y-2">
          {battery.viText && (
            <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Activity className="w-3.5 h-3.5 text-[#FC4C02] shrink-0" />
              <span>{battery.viText}</span>
            </div>
          )}
          {battery.ifText && (
            <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>{battery.ifText}</span>
            </div>
          )}
          {!battery.viText && !battery.ifText && (
            <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
              평균 속도 <strong className="num">{currentUser.totals.avgSpeedKmh.toFixed(1)} km/h</strong> ·
              1회 평균 <strong className="num">{currentUser.totals.avgDistancePerRideKm.toFixed(0)} km</strong>를
              즐겨 타는 라이더예요!
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
