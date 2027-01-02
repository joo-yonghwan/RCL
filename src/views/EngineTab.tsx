import { useEffect, useMemo, useState } from 'react';
import type * as echarts from 'echarts';
import { Activity, Flame, Heart, ShieldAlert, TrendingUp, Zap } from 'lucide-react';
import { EChartBox, getChartTheme } from '../components/EChartBox';
import { MeBadge } from '../components/MeBadge';
import { MetricInfoButton } from '../components/MetricInfoModal';
import { RiderChip } from '../components/RiderChip';
import { scrollToPageTop } from '../utils/scrollTop';
import type { RiderProfile, SeasonYear, ThemeMode } from '../types';

interface EngineTabProps {
  riders: RiderProfile[];
  currentUser: RiderProfile;
  seasonYear: SeasonYear;
  theme: ThemeMode;
  onSelectMetricInfo: (metricId: string) => void;
}

export function EngineTab({ riders, currentUser, seasonYear, theme, onSelectMetricInfo }: EngineTabProps) {
  const sharedRiders = useMemo(
    () =>
      riders
        .filter((r) => r.uid === currentUser.uid || r.shareInCrew)
        .sort((a, b) => (a.uid === currentUser.uid ? -1 : b.uid === currentUser.uid ? 1 : 0)),
    [riders, currentUser.uid]
  );
  const unconnectedPeerCount = useMemo(
    () => sharedRiders.filter((r) => r.uid !== currentUser.uid && !r.stravaConnected).length,
    [sharedRiders, currentUser.uid]
  );
  const [showUnconnected, setShowUnconnected] = useState(false);
  const activeRiders = useMemo(
    () =>
      sharedRiders.filter(
        (r) => r.uid === currentUser.uid || showUnconnected || r.stravaConnected
      ),
    [sharedRiders, currentUser.uid, showUnconnected]
  );
  const powerRiders = useMemo(
    () => activeRiders.filter((r) => r.sensor.hasPower),
    [activeRiders]
  );
  const hrRiders = useMemo(() => activeRiders.filter((r) => r.sensor.hasHr), [activeRiders]);

  const focusStorageKey = `rcl.engine.focusUid.${currentUser.uid}`;
  const [efMode, setEfMode] = useState<'power' | 'speedHr'>('power');
  const [group, setGroup] = useState<'power' | 'hr' | 'growth'>('power');
  const [hiddenGrowthUids, setHiddenGrowthUids] = useState<string[]>([]);
  const loadMode: 'pmc' | 're' = group === 'hr' ? 're' : 'pmc';
  const [focusUid, setFocusUid] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(focusStorageKey);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return currentUser.uid;
  });

  useEffect(() => {
    try {
      if (focusUid) localStorage.setItem(focusStorageKey, focusUid);
    } catch {
      // ignore
    }
  }, [focusStorageKey, focusUid]);

  const focusRider = useMemo(
    () => activeRiders.find((r) => r.uid === focusUid) ?? activeRiders.find((r) => r.uid === currentUser.uid) ?? activeRiders[0],
    [activeRiders, currentUser.uid, focusUid]
  );

  const mipLeader = useMemo(() => {
    return [...activeRiders]
      .filter((r) => r.sensor.efGrowthPct !== null)
      .sort((a, b) => (b.sensor.efGrowthPct ?? -99) - (a.sensor.efGrowthPct ?? -99))[0];
  }, [activeRiders]);

  const growthEligibleRiders = useMemo(
    () =>
      efMode === 'power'
        ? activeRiders.filter((r) => r.sensor.hasPower && r.sensor.hasHr)
        : hrRiders,
    [activeRiders, efMode, hrRiders]
  );

  const toggleGrowthUid = (uid: string) => {
    if (uid === currentUser.uid && growthEligibleRiders.some((r) => r.uid === currentUser.uid)) {
      return;
    }
    setHiddenGrowthUids((prev) => {
      if (prev.includes(uid)) return prev.filter((id) => id !== uid);
      const visibleCount = growthEligibleRiders.filter((r) => !prev.includes(r.uid)).length;
      if (visibleCount <= 1) return prev;
      return [...prev, uid];
    });
  };

  // Chart 10: Aerobic Efficiency (EF) Growth Line Chart
  const efChartOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const filteredList = growthEligibleRiders.filter(
      (r) => r.uid === currentUser.uid || !hiddenGrowthUids.includes(r.uid)
    );
    const visibleList = filteredList.length > 0 ? filteredList : growthEligibleRiders;
    const longestWeekly = activeRiders.reduce(
      (best, r) => (r.weekly.length > best.length ? r.weekly : best),
      activeRiders[0]?.weekly ?? []
    );
    const xLabels = longestWeekly.map((w) => w.dateLabel);
    const unit = efMode === 'power' ? 'W/bpm' : 'km/h/bpm';

    return {
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: ct.tooltipBg,
        borderColor: ct.tooltipBorder,
        textStyle: { color: ct.tooltipText, fontSize: 12 },
        valueFormatter: (v) => (v === null || v === undefined ? '—' : `${v} ${unit}`),
      },
      legend: {
        bottom: 2,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 12,
        textStyle: { color: ct.axis, fontSize: 11 },
      },
      grid: { left: 48, right: 16, top: 18, bottom: visibleList.length > 4 ? 66 : 56 },
      xAxis: {
        type: 'category',
        data: xLabels,
        axisLine: { lineStyle: { color: ct.grid } },
        axisLabel: { color: ct.axis, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: { color: ct.axis, fontSize: 11 },
        splitLine: { lineStyle: { color: ct.grid, type: 'dashed' } },
      },
      series: visibleList.map((r) => ({
        name: r.name,
        type: 'line',
        smooth: 0.3,
        connectNulls: true,
        symbol: 'circle',
        symbolSize: 5,
        showSymbol: false,
        lineStyle: { width: r.uid === currentUser.uid ? 3 : 2, color: r.color },
        itemStyle: { color: r.color },
        data: r.weekly.map((w) => (efMode === 'power' ? w.efPower : w.efSpeedHr)),
      })),
    };
  }, [activeRiders, currentUser.uid, efMode, growthEligibleRiders, hiddenGrowthUids, theme]);

  // Chart 11: CTL / ATL / TSB (PMC) OR Relative Effort (HR)
  const loadChartOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const xLabels = focusRider?.weekly.map((w) => w.dateLabel) ?? [];

    if (loadMode === 'pmc' && focusRider?.sensor.hasPower) {
      return {
        tooltip: {
          trigger: 'axis',
          confine: true,
          backgroundColor: ct.tooltipBg,
          borderColor: ct.tooltipBorder,
          textStyle: { color: ct.tooltipText, fontSize: 12 },
        },
        legend: {
          bottom: 2,
          icon: 'roundRect',
          itemWidth: 10,
          itemHeight: 10,
          itemGap: 12,
          textStyle: { color: ct.axis, fontSize: 11 },
        },
        grid: { left: 42, right: 44, top: 34, bottom: 56 },
        xAxis: {
          type: 'category',
          data: xLabels,
          axisLine: { lineStyle: { color: ct.grid } },
          axisLabel: { color: ct.axis, fontSize: 11 },
        },
        yAxis: [
          {
            type: 'value',
            name: 'CTL / ATL',
            nameTextStyle: { color: ct.axis, fontSize: 10 },
            axisLabel: { color: ct.axis, fontSize: 11 },
            splitLine: { lineStyle: { color: ct.grid, type: 'dashed' } },
          },
          {
            type: 'value',
            name: '폼(TSB)',
            nameTextStyle: { color: ct.axis, fontSize: 10 },
            axisLabel: { color: ct.axis, fontSize: 11 },
            splitLine: { show: false },
          },
        ],
        series: [
          {
            name: '체력 (CTL)',
            type: 'line',
            smooth: 0.3,
            symbol: 'none',
            lineStyle: { color: '#2563EB', width: 2.5 },
            itemStyle: { color: '#2563EB' },
            areaStyle: { color: 'rgba(37,99,235,0.12)' },
            data: focusRider.weekly.map((w) => w.ctl),
          },
          {
            name: '피로 (ATL)',
            type: 'line',
            smooth: 0.3,
            symbol: 'none',
            lineStyle: { color: '#FC4C02', width: 2, type: 'dashed' },
            itemStyle: { color: '#FC4C02' },
            data: focusRider.weekly.map((w) => w.atl),
          },
          {
            name: '컨디션/폼 (TSB)',
            type: 'bar',
            yAxisIndex: 1,
            barMaxWidth: 14,
            data: focusRider.weekly.map((w) => ({
              value: w.tsb,
              itemStyle: {
                color: (w.tsb ?? 0) >= 0 ? 'rgba(16,185,129,0.55)' : 'rgba(244,63,94,0.45)',
                borderRadius: [3, 3, 3, 3],
              },
            })),
          },
        ],
      };
    }

    // Heart Rate Relative Effort Weekly Bar
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        confine: true,
        backgroundColor: ct.tooltipBg,
        borderColor: ct.tooltipBorder,
        textStyle: { color: ct.tooltipText, fontSize: 12 },
        valueFormatter: (v) => (v === null ? '—' : `${v} 점`),
      },
      legend: {
        bottom: 2,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 12,
        textStyle: { color: ct.axis, fontSize: 11 },
      },
      grid: { left: 42, right: 16, top: 18, bottom: 56 },
      xAxis: {
        type: 'category',
        data: xLabels,
        axisLine: { lineStyle: { color: ct.grid } },
        axisLabel: { color: ct.axis, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: ct.axis, fontSize: 11 },
        splitLine: { lineStyle: { color: ct.grid, type: 'dashed' } },
      },
      series: [
        {
          name: `${focusRider?.name ?? ''} 주간 상대적 노력도`,
          type: 'bar',
          barMaxWidth: 20,
          itemStyle: { color: '#e11d48', borderRadius: [5, 5, 0, 0] },
          data: focusRider?.weekly.map((w) => w.relativeEffort) ?? [],
        },
      ],
    };
  }, [focusRider, loadMode, theme]);

  const viDesc = (vi: number | null) => {
    if (vi === null) return '파워미터 미연결';
    if (vi <= 1.05) return '일정한 항속 · TT형';
    if (vi <= 1.14) return '밸런스 로드 주행형';
    return '어택·인터벌 공격형';
  };

  const tsbDesc = (tsb: number | null) => {
    if (tsb === null) return '파워미터 필요';
    if (tsb >= 5) return '테이퍼링 · 최상 컨디션';
    if (tsb >= -10) return '균형 유지 · 실전 가능';
    return '강도 높은 훈련 자극 중';
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Sensor Coverage Banner */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Activity className="w-5 h-5 text-[#FC4C02] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              파워미터 · 심박계 실측 데이터 자동 집계
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              실측 파워미터(<code className="font-mono">device_watts: true</code>) {powerRiders.length}명 · 심박계 {hrRiders.length}명 자동 반영 (센서 미보유 크루원은 — 표시)
            </p>
          </div>
        </div>
        {mipLeader && (
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs shrink-0">
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <div>
              <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                {seasonYear} 엔진 성장 MIP 1위
              </div>
              <div className="font-extrabold text-[var(--text-primary)] num">
                {mipLeader.name} (
                {(() => {
                  const g = mipLeader.sensor.efGrowthPct ?? 0;
                  return `${g > 0 ? '+' : g < 0 ? '-' : ''}${Math.abs(g).toFixed(1)}%`;
                })()}
                )
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Sticky Named Metric Group Tabs (+ Crew Member Chips) */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 -mx-3 px-3 sm:-mx-5 sm:px-5 py-2 bg-[var(--bg-page)] space-y-2">
        <div
          role="tablist"
          aria-label="엔진 지표 그룹"
          className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-card)] p-1 border border-[var(--border-color)] shadow-xs"
        >
          {(
            [
              { id: 'power', label: '파워 엔진', desc: 'W/kg · VI · 체력·피로·폼 · kJ' },
              { id: 'hr', label: '심박 강도', desc: '노력도 · Zone 분포 · 한계 세션' },
              { id: 'growth', label: '엔진 성장', desc: '유산소 효율(EF) · MIP' },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={group === g.id}
              onClick={() => {
                setGroup(g.id);
                scrollToPageTop();
              }}
              className={`px-2 py-2 rounded-lg text-center transition-colors cursor-pointer ${
                group === g.id
                  ? 'bg-[var(--brand)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <div className="text-xs sm:text-sm font-bold whitespace-nowrap">{g.label}</div>
              <div
                className={`hidden sm:block text-[10px] mt-0.5 ${
                  group === g.id ? 'text-white/80' : 'text-[var(--text-muted)]'
                }`}
              >
                {g.desc}
              </div>
            </button>
          ))}
        </div>

        {/* Sticky Crew Switcher (unified RiderChip across Power / HR / Growth, always self-first) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5">
          {activeRiders.map((r) => {
            if (group === 'growth') {
              const eligible =
                efMode === 'power'
                  ? r.sensor.hasPower && r.sensor.hasHr
                  : r.sensor.hasHr;
              const isSelf = r.uid === currentUser.uid;
              const disabled = !eligible;
              const isHidden = !disabled && !isSelf && hiddenGrowthUids.includes(r.uid);
              return (
                <RiderChip
                  key={r.uid}
                  label={disabled ? `${r.name} (미연결)` : r.name}
                  color={r.color}
                  selected={!disabled && !isHidden}
                  isSelf={isSelf}
                  disabled={disabled}
                  muted={isHidden}
                  title={isSelf && !disabled ? '나는 항상 기본 표시됩니다' : undefined}
                  onClick={() => {
                    if (!disabled) toggleGrowthUid(r.uid);
                  }}
                />
              );
            }
            const disabled =
              (loadMode === 'pmc' && !r.sensor.hasPower) ||
              (loadMode === 're' && !r.sensor.hasHr);
            const selected = focusRider?.uid === r.uid;
            return (
              <RiderChip
                key={r.uid}
                label={disabled ? `${r.name} (미연결)` : r.name}
                color={r.color}
                selected={selected}
                isSelf={r.uid === currentUser.uid}
                disabled={disabled}
                onClick={() => setFocusUid(r.uid)}
              />
            );
          })}
        </div>
      </div>

      {unconnectedPeerCount > 0 && (
        <div className="flex justify-end -mt-2">
          <button
            type="button"
            onClick={() => setShowUnconnected((v) => !v)}
            className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--brand)]/50 transition-colors cursor-pointer"
          >
            {showUnconnected
              ? `Strava 미연동 ${unconnectedPeerCount}명 숨기기`
              : `Strava 미연동 ${unconnectedPeerCount}명 숨김 중 · 보기`}
          </button>
        </div>
      )}

      {/* Chart 10: Aerobic Efficiency (EF) Growth Curve */}
      {group === 'growth' && (
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                유산소 효율(EF) & 엔진 성장 시계열
              </h3>
              <MetricInfoButton metricId="efPower" onSelect={onSelectMetricInfo} />
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              곡선이 우상향할수록 같은 심박수에서 더 높은 파워/속도를 낼 수 있는 체력 성장을 뜻합니다
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-color)] self-start">
            <button
              type="button"
              onClick={() => setEfMode('power')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                efMode === 'power'
                  ? 'bg-[var(--bg-card)] text-[var(--brand)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              파워 EF (W/bpm)
            </button>
            <button
              type="button"
              onClick={() => setEfMode('speedHr')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                efMode === 'speedHr'
                  ? 'bg-[var(--bg-card)] text-[var(--brand)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              스피드-심박 EF
            </button>
          </div>
        </div>

        <EChartBox option={efChartOption} height={265} />
      </section>
      )}

      {/* MIP (Engine Growth Rate) Ranking */}
      {group === 'growth' && (
        <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <h3 className="text-sm font-bold text-[var(--text-primary)]">엔진 성장률(MIP) 순위</h3>
            <MetricInfoButton metricId="efPower" onSelect={onSelectMetricInfo} />
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            유효 EF 주차 기준 시즌 전반부 대비 후반부 평균 EF 변화율 — 심박계가 있어야 계산됩니다
          </p>
          <div className="space-y-2">
            {[...activeRiders]
              .sort((a, b) => (b.sensor.efGrowthPct ?? -999) - (a.sensor.efGrowthPct ?? -999))
              .map((r, idx) => {
                const g = r.sensor.efGrowthPct;
                return (
                  <div
                    key={r.uid}
                    className="rounded-xl bg-[var(--bg-subtle)]/70 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="num w-5 text-[var(--text-muted)] font-bold">
                        {g === null ? '—' : idx + 1}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: r.color }}
                      />
                      {r.uid === currentUser.uid && <MeBadge />}
                      <span className="font-bold text-[var(--text-primary)] truncate">{r.name}</span>
                    </div>
                    <span
                      className={`num font-extrabold whitespace-nowrap ${
                        g === null
                          ? 'text-[var(--text-muted)]'
                          : g >= 3
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : g <= -3
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {g === null ? '—' : `${g > 0 ? '+' : g < 0 ? '−' : ''}${Math.abs(g).toFixed(1)}%`}
                    </span>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* Chart 11: CTL/ATL/TSB vs Relative Effort */}
      {group !== 'growth' && (
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                {loadMode === 'pmc'
                  ? '체력(CTL) · 피로(ATL) · 컨디션(TSB) 추이'
                  : '주간 상대적 노력도 (Relative Effort)'}
              </h3>
              <MetricInfoButton
                metricId={loadMode === 'pmc' ? 'ctlAtlTsb' : 'relativeEffort'}
                onSelect={onSelectMetricInfo}
              />
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {loadMode === 'pmc'
                ? 'IF·추정 TSS 기반 주간 체력·피로·폼 변화 — 대회 직전 TSB가 양수(+)로 올라오면 최상 컨디션'
                : '심박 존 기반 Strava 상대적 노력도(suffer_score) 주간 누적'}
            </p>
          </div>
        </div>

        {focusRider && loadMode === 'pmc' && focusRider.sensor.hasPower && (
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[var(--bg-subtle)] p-2.5 text-center">
              <div className="text-[11px] text-[var(--text-muted)]">현재 체력 (CTL)</div>
              <div className="num text-base font-extrabold text-blue-600 dark:text-blue-400">
                {focusRider.sensor.currentCtl}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">42일 장기 체력</div>
            </div>
            <div className="rounded-xl bg-[var(--bg-subtle)] p-2.5 text-center">
              <div className="text-[11px] text-[var(--text-muted)]">현재 피로 (ATL)</div>
              <div className="num text-base font-extrabold text-[#FC4C02]">
                {focusRider.sensor.currentAtl}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">7일 단기 피로</div>
            </div>
            <div className="rounded-xl bg-[var(--bg-subtle)] p-2.5 text-center">
              <div className="text-[11px] text-[var(--text-muted)]">컨디션/폼 (TSB)</div>
              <div
                className={`num text-base font-extrabold ${
                  (focusRider.sensor.currentTsb ?? 0) >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-500'
                }`}
              >
                {(focusRider.sensor.currentTsb ?? 0) > 0 ? '+' : ''}
                {focusRider.sensor.currentTsb}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {tsbDesc(focusRider.sensor.currentTsb)}
              </div>
            </div>
          </div>
        )}

        {loadMode === 'pmc' && !focusRider?.sensor.hasPower ? (
          <div className="rounded-xl bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--text-muted)] flex flex-col items-center gap-1.5">
            <ShieldAlert className="w-5 h-5 text-amber-500" />
            <span>
              {focusRider?.name}님은 실측 파워미터 기록이 없어 CTL/ATL/TSB를 계산할 수 없습니다. 상단에서 <strong>심박 강도</strong> 탭으로 전환해 보세요!
            </span>
          </div>
        ) : (
          <EChartBox option={loadChartOption} height={260} />
        )}
      </section>
      )}

      {/* Power Profile Card (파워 엔진 탭) */}
      {group === 'power' && (
        <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-[#FC4C02]" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  파워 프로필 (W/kg · VI · 펀치력 · 총 일량)
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'wPerKg', label: 'W/kg' },
                    { id: 'vi', label: '가변성 VI' },
                    { id: 'peakRatio', label: '펀치력' },
                    { id: 'totalKj', label: '총 일량' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectMetricInfo(item.id)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border border-[var(--border-color)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[#FC4C02] hover:text-[#FC4C02] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{item.label}</span>
                    <span className="text-[10px] opacity-80">ⓘ</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--bg-subtle)]/75 border border-[var(--border-color)]/70 px-3 py-2 text-[11px] text-[var(--text-muted)] space-y-1 leading-relaxed">
              <p>
                <strong className="text-[var(--text-secondary)]">주행 성향(~형, VI 기준):</strong>{' '}
                ≤1.05 일정한 항속·TT형 · 1.06~1.14 밸런스 로드 주행형 · ≥1.15 어택·인터벌 공격형
              </p>
              <p>
                <strong className="text-[var(--text-secondary)]">에너지 환산 (총 일량 kJ):</strong>{' '}
                인체 효율(~24%) 기준 1 kJ ≈ 1 kcal · 🍲 국밥 1그릇(650 kcal) · 🍗 치킨 1마리(1,800 kcal)
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {activeRiders.map((r) => {
              const gukbap = r.sensor.totalKj ? (r.sensor.totalKj / 650).toFixed(1) : null;
              const chicken = r.sensor.totalKj ? (r.sensor.totalKj / 1800).toFixed(1) : null;
              const isSelfRow = r.uid === currentUser.uid;
              return (
                <div
                  key={r.uid}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: r.color }}
                      />
                      {isSelfRow && <MeBadge />}
                      <span className="text-xs font-bold text-[var(--text-primary)]">{r.name}</span>
                      {!r.sensor.hasPower && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                          파워미터 없음
                        </span>
                      )}
                    </div>
                    <span className="num text-xs font-extrabold text-[var(--brand)]">
                      {!r.sensor.hasPower
                        ? '—'
                        : (isSelfRow || r.shareWkg) && r.sensor.ftpWPerKg
                          ? `FTP ${r.sensor.ftpWPerKg.toFixed(2)} W/kg${isSelfRow && !r.shareWkg ? ' (나만 보기)' : ''}`
                          : 'W/kg 비공개'}
                    </span>
                  </div>

                  {r.sensor.hasPower ? (
                    <>
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="rounded-lg bg-[var(--bg-card)] p-1.5">
                          <div className="text-[10px] text-[var(--text-muted)]">가변성 VI</div>
                          <div className="num font-bold text-[var(--text-primary)]">
                            {r.sensor.vi?.toFixed(2)}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[var(--bg-card)] p-1.5">
                          <div className="text-[10px] text-[var(--text-muted)]">펀치력</div>
                          <div className="num font-bold text-[var(--text-primary)]">
                            {r.sensor.peakRatio?.toFixed(1)}x
                          </div>
                        </div>
                        <div className="rounded-lg bg-[var(--bg-card)] p-1.5">
                          <div className="text-[10px] text-[var(--text-muted)]">총 일량</div>
                          <div className="num font-bold text-[var(--text-primary)]">
                            {r.sensor.totalKj?.toLocaleString()} kJ
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--text-muted)]">
                        <span>{viDesc(r.sensor.vi)}</span>
                        <span className="num">
                          🍲 국밥 {gukbap}그릇 · 🍗 치킨 {chicken}마리
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="text-[11px] text-[var(--text-muted)]">
                      실측 파워미터 연결 시 W/kg · VI · 펀치력 · 총 kJ가 자동 집계됩니다.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Heart Rate Zone & Peak Sessions Card (심박 강도 탭) */}
      {group === 'hr' && (
        <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Heart className="w-4 h-4 text-rose-500" />
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                심박 강도 분포 (Zone) & 한계 세션
              </h3>
            </div>
            <MetricInfoButton metricId="hrZones" onSelect={onSelectMetricInfo} />
          </div>

          <div className="space-y-2.5">
            {[...activeRiders]
              .sort((a, b) => {
                const aScore = a.sensor.hasHr ? (a.sensor.peakHrSessions ?? 0) : -1;
                const bScore = b.sensor.hasHr ? (b.sensor.peakHrSessions ?? 0) : -1;
                return bScore - aScore;
              })
              .map((r) => (
              <div
                key={r.uid}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: r.color }}
                    />
                    {r.uid === currentUser.uid && <MeBadge />}
                    <span className="text-xs font-bold text-[var(--text-primary)]">{r.name}</span>
                  </div>
                  {r.sensor.hasHr ? (
                    <span className="num inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400">
                      <Flame className="w-3 h-3" />
                      90%↑ 한계 {r.sensor.peakHrSessions}회
                    </span>
                  ) : (
                    <span className="text-[11px] text-[var(--text-muted)]">심박계 미연결 (—)</span>
                  )}
                </div>

                {r.sensor.hrZonePct ? (
                  <>
                    <div className="h-2.5 rounded-full overflow-hidden flex bg-[var(--border-color)]">
                      <div
                        className="bg-emerald-500"
                        style={{ width: `${r.sensor.hrZonePct.z2}%` }}
                        title={`Zone 2 ${r.sensor.hrZonePct.z2}%`}
                      />
                      <div
                        className="bg-amber-500"
                        style={{ width: `${r.sensor.hrZonePct.z3}%` }}
                        title={`Zone 3 ${r.sensor.hrZonePct.z3}%`}
                      />
                      <div
                        className="bg-rose-500"
                        style={{ width: `${r.sensor.hrZonePct.z4Plus}%` }}
                        title={`Zone 4+ ${r.sensor.hrZonePct.z4Plus}%`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] num">
                      <span>Z2 유산소 {r.sensor.hrZonePct.z2}%</span>
                      <span>Z3 템포 {r.sensor.hrZonePct.z3}%</span>
                      <span>Z4+ 역치 {r.sensor.hrZonePct.z4Plus}%</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {r.sensor.hrZonePct.z2 >= 55
                        ? '유산소 베이스 충실형 · 장거리 지구력에 유리'
                        : r.sensor.hrZonePct.z4Plus >= 22
                          ? '고강도 빡라 성향 · 회복 관리 병행 권장'
                          : '유산소와 템포가 고르게 섞인 밸런스형'}
                    </div>
                  </>
                ) : (
                  <div className="text-[11px] text-[var(--text-muted)]">
                    심박계 기록이 연동되면 Zone 성향 및 상대적 노력도가 표시됩니다.
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
