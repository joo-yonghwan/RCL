import { useEffect, useMemo, useState } from 'react';
import type * as echarts from 'echarts';
import { EChartBox, getChartTheme } from '../components/EChartBox';
import { MetricInfoButton } from '../components/MetricInfoModal';
import type { CompareSubTab, RiderProfile, SeasonYear, ThemeMode } from '../types';

interface CompareRhythmTabProps {
  riders: RiderProfile[];
  currentUserUid: string;
  seasonYear: SeasonYear;
  theme: ThemeMode;
  onSelectMetricInfo: (metricId: string) => void;
}

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
const TIME_SLOTS = ['새벽 (계절별)', '주간 (계절별)', '야라 (계절별)'];

export function CompareRhythmTab({
  riders,
  currentUserUid,
  seasonYear,
  theme,
  onSelectMetricInfo,
}: CompareRhythmTabProps) {
  const activeRiders = useMemo(() => riders.filter((r) => r.shareInCrew), [riders]);
  const storageKey = `rcl.compare.selectedUids.${currentUserUid}`;
  const [subTab, setSubTab] = useState<CompareSubTab>('style');
  const [selectedUids, setSelectedUids] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter((id): id is string => typeof id === 'string');
          if (valid.length > 0) return valid;
        }
      }
    } catch {
      // ignore
    }
    return currentUserUid ? [currentUserUid] : activeRiders.slice(0, 1).map((r) => r.uid);
  });
  const [barMetric, setBarMetric] = useState<'distance' | 'elevation' | 'rides'>('distance');
  const [barRange, setBarRange] = useState<'monthly' | 'weekly12'>('monthly');
  const [calendarScope, setCalendarScope] = useState<'crew' | string>('crew');

  // Re-sync when activeRiders or currentUserUid changes (ensure at least currentUser is selected if none match)
  useEffect(() => {
    if (activeRiders.length === 0) return;
    setSelectedUids((prev) => {
      const valid = prev.filter((id) => activeRiders.some((r) => r.uid === id));
      if (valid.length > 0) return valid;
      const self = activeRiders.find((r) => r.uid === currentUserUid);
      return [self ? self.uid : activeRiders[0].uid];
    });
  }, [activeRiders, currentUserUid]);

  const selectedRiders = useMemo(
    () => activeRiders.filter((r) => selectedUids.includes(r.uid)),
    [activeRiders, selectedUids]
  );

  const toggleMember = (uid: string) => {
    setSelectedUids((prev) => {
      let next: string[];
      if (prev.includes(uid)) {
        if (prev.length <= 1) return prev; // Keep at least 1 member
        next = prev.filter((id) => id !== uid);
      } else if (prev.length >= 4) {
        next = [...prev.slice(1), uid]; // Max 4 members
      } else {
        next = [...prev, uid];
      }
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Chart 5: Monthly / Weekly12 Grouped Bar
  const volumeBarOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const unit = barMetric === 'distance' ? 'km' : barMetric === 'elevation' ? 'm' : '회';

    let labels: string[] = [];
    const series: echarts.SeriesOption[] = [];

    if (barRange === 'monthly') {
      const months = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      labels = months.map((m) => `${m + 1}월`);
      for (const r of selectedRiders) {
        series.push({
          name: r.name,
          type: 'bar',
          barMaxWidth: 22,
          itemStyle: { color: r.color, borderRadius: [5, 5, 0, 0] },
          data: months.map((m) =>
            barMetric === 'distance'
              ? r.monthly[m]?.distanceKm ?? 0
              : barMetric === 'elevation'
                ? r.monthly[m]?.elevationM ?? 0
                : r.monthly[m]?.rides ?? 0
          ),
        });
      }
    } else {
      const sample = activeRiders[0]?.weekly.slice(-12) ?? [];
      labels = sample.map((w) => w.dateLabel);
      for (const r of selectedRiders) {
        series.push({
          name: r.name,
          type: 'bar',
          barMaxWidth: 12,
          itemStyle: { color: r.color, borderRadius: [3, 3, 0, 0] },
          data: r.weekly.slice(-12).map((w) =>
            barMetric === 'distance'
              ? w.distanceKm
              : barMetric === 'elevation'
                ? w.elevationM
                : w.rides
          ),
        });
      }
    }

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        confine: true,
        backgroundColor: ct.tooltipBg,
        borderColor: ct.tooltipBorder,
        textStyle: { color: ct.tooltipText, fontSize: 12 },
        valueFormatter: (v) => `${Number(v).toLocaleString()} ${unit}`,
      },
      legend: { bottom: 0, textStyle: { color: ct.axis, fontSize: 11 } },
      grid: { left: 46, right: 14, top: 16, bottom: 38 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: ct.grid } },
        axisLabel: { color: ct.axis, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: ct.axis, fontSize: 11 },
        splitLine: { lineStyle: { color: ct.grid, type: 'dashed' } },
      },
      series,
    };
  }, [activeRiders, barMetric, barRange, selectedRiders, theme]);

  // Chart 6: Distance vs Elevation 4-Quadrant Bubble Scatter
  const quadrantOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const avgDist =
      activeRiders.reduce((s, r) => s + r.totals.distanceKm, 0) / Math.max(1, activeRiders.length);
    const avgElev =
      activeRiders.reduce((s, r) => s + r.totals.elevationM, 0) / Math.max(1, activeRiders.length);

    return {
      tooltip: {
        confine: true,
        backgroundColor: ct.tooltipBg,
        borderColor: ct.tooltipBorder,
        textStyle: { color: ct.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const p = params as { data?: { rider: RiderProfile } };
          const r = p.data?.rider;
          if (!r) return '';
          return `<strong>${r.name}</strong><br/>거리: ${r.totals.distanceKm.toLocaleString()} km<br/>고도: ${r.totals.elevationM.toLocaleString()} m<br/>업힐밀도: ${r.totals.climbingIndexMPerKm} m/km<br/>횟수: ${r.totals.rides}회`;
        },
      },
      grid: { left: 54, right: 20, top: 34, bottom: 38 },
      xAxis: {
        type: 'value',
        name: '누적 거리(km)',
        nameLocation: 'middle',
        nameGap: 24,
        nameTextStyle: { color: ct.axis, fontSize: 11 },
        axisLabel: { color: ct.axis, fontSize: 11 },
        splitLine: { lineStyle: { color: ct.grid, type: 'dashed' } },
      },
      yAxis: {
        type: 'value',
        name: '획득고도(m)',
        nameTextStyle: { color: ct.axis, fontSize: 11 },
        axisLabel: {
          color: ct.axis,
          fontSize: 11,
          formatter: (v: number) => `${(v / 1000).toFixed(0)}k`,
        },
        splitLine: { lineStyle: { color: ct.grid, type: 'dashed' } },
      },
      series: [
        {
          type: 'scatter',
          symbolSize: (val: number[]) => Math.max(18, Math.min(42, (val[2] ?? 30) * 0.55)),
          label: {
            show: true,
            position: 'top',
            formatter: (p: unknown) => ((p as { data?: { name: string } }).data?.name ?? ''),
            color: ct.text,
            fontSize: 11,
            fontWeight: 700,
          },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: ct.axis, type: 'dotted', opacity: 0.7 },
            label: { show: false },
            data: [{ xAxis: Math.round(avgDist) }, { yAxis: Math.round(avgElev) }],
          },
          data: activeRiders.map((r) => ({
            name: r.name,
            value: [r.totals.distanceKm, r.totals.elevationM, r.totals.rides],
            rider: r,
            itemStyle: {
              color: r.color,
              opacity: selectedUids.includes(r.uid) ? 0.95 : 0.45,
              borderColor: ct.surface,
              borderWidth: 2,
            },
          })),
        },
      ],
    };
  }, [activeRiders, selectedUids, theme]);

  // Chart 7: 6-Axis Rider DNA Radar
  const dnaRadarOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const maxDist = Math.max(...activeRiders.map((r) => r.totals.distanceKm), 1);
    const maxElev = Math.max(...activeRiders.map((r) => r.totals.elevationM), 1);
    const maxSpd = Math.max(...activeRiders.map((r) => r.totals.avgSpeedKmh), 1);
    const maxDays = Math.max(...activeRiders.map((r) => r.rhythm.activeDays), 1);
    const maxLong = Math.max(...activeRiders.map((r) => r.totals.longestRideKm), 1);
    const maxClimbIdx = Math.max(...activeRiders.map((r) => r.totals.climbingIndexMPerKm), 1);

    return {
      tooltip: {
        confine: true,
        backgroundColor: ct.tooltipBg,
        borderColor: ct.tooltipBorder,
        textStyle: { color: ct.tooltipText, fontSize: 12 },
      },
      legend: { bottom: 0, textStyle: { color: ct.axis, fontSize: 11 } },
      radar: {
        radius: '62%',
        center: ['50%', '45%'],
        indicator: [
          { name: '누적 거리', max: 100 },
          { name: '획득고도', max: 100 },
          { name: '평균 평속', max: 100 },
          { name: '꾸준함', max: 100 },
          { name: '최장 거리', max: 100 },
          { name: '업힐 밀도', max: 100 },
        ],
        axisName: { color: ct.axis, fontSize: 11 },
        splitLine: { lineStyle: { color: ct.grid } },
        splitArea: { areaStyle: { color: [ct.splitAreaA, ct.splitAreaB] } },
      },
      series: [
        {
          type: 'radar',
          data: selectedRiders.map((r) => ({
            name: r.name,
            value: [
              Math.round((r.totals.distanceKm / maxDist) * 100),
              Math.round((r.totals.elevationM / maxElev) * 100),
              Math.round((r.totals.avgSpeedKmh / maxSpd) * 100),
              Math.round((r.rhythm.activeDays / maxDays) * 100),
              Math.round((r.totals.longestRideKm / maxLong) * 100),
              Math.round((r.totals.climbingIndexMPerKm / maxClimbIdx) * 100),
            ],
            lineStyle: { color: r.color, width: 2 },
            itemStyle: { color: r.color },
            areaStyle: { color: r.color, opacity: 0.14 },
          })),
        },
      ],
    };
  }, [activeRiders, selectedRiders, theme]);

  // Chart 8: 2027 Season Calendar Heatmap (Crew Meetup / Individual)
  const calendarOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const map = new Map<string, { km: number; riders: number }>();

    const targetRiders =
      calendarScope === 'crew'
        ? activeRiders
        : activeRiders.filter((r) => r.uid === calendarScope);

    for (const r of targetRiders) {
      for (const d of r.daily) {
        const cur = map.get(d.date) ?? { km: 0, riders: 0 };
        cur.km += d.km;
        cur.riders += 1;
        map.set(d.date, cur);
      }
    }

    const data: [string, number, number][] = [];
    map.forEach((v, date) => {
      data.push([date, Math.round(v.km), v.riders]);
    });

    const maxVal =
      calendarScope === 'crew'
        ? Math.max(250, ...data.map((d) => d[1]))
        : Math.max(120, ...data.map((d) => d[1]));

    return {
      tooltip: {
        confine: true,
        backgroundColor: ct.tooltipBg,
        borderColor: ct.tooltipBorder,
        textStyle: { color: ct.tooltipText, fontSize: 12 },
        formatter: (p: unknown) => {
          const val = (p as { value?: [string, number, number] }).value;
          if (!val) return '';
          return calendarScope === 'crew'
            ? `<strong>${val[0]}</strong><br/>크루 합산: ${val[1]} km<br/>참여 라이더: ${val[2]}명${val[2] >= 4 ? ' 🔥 정모/단체' : ''}`
            : `<strong>${val[0]}</strong><br/>주행 거리: ${val[1]} km`;
        },
      },
      visualMap: {
        dimension: 1,
        min: 1,
        max: maxVal,
        show: false,
        inRange: {
          color:
            theme === 'dark'
              ? ['#431407', '#9a3412', '#ea580c', '#fc4c02', '#fdba74']
              : ['#ffedd5', '#fed7aa', '#fb923c', '#fc4c02', '#c2410c'],
        },
      },
      calendar: {
        range: seasonYear === 2026 ? ['2026-01-01', '2026-12-31'] : ['2027-01-01', '2027-12-31'],
        cellSize: [18, 18],
        top: 28,
        left: 34,
        right: 12,
        splitLine: { lineStyle: { color: ct.grid, width: 1.5 } },
        itemStyle: {
          color: theme === 'dark' ? '#162032' : '#f1f5f9',
          borderColor: ct.surface,
          borderWidth: 2,
          borderRadius: 3,
        },
        yearLabel: { show: false },
        monthLabel: { color: ct.axis, fontSize: 11, nameMap: 'en' },
        dayLabel: { color: ct.axis, fontSize: 10, firstDay: 1, nameMap: ['일', '월', '화', '수', '목', '금', '토'] },
      },
      series: [{ type: 'heatmap', coordinateSystem: 'calendar', data }],
    };
  }, [activeRiders, calendarScope, seasonYear, theme]);

  // Chart 9: Weekday x GoldenTime Heatmap Matrix
  const goldenTimeOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const agg = Array.from({ length: 7 }, () => [0, 0, 0]);
    for (const r of activeRiders) {
      for (const [wd, sl, cnt] of r.rhythm.weekdayHourMatrix) {
        agg[wd][sl] += cnt;
      }
    }
    const data: [number, number, number][] = [];
    let maxCnt = 1;
    for (let wd = 0; wd < 7; wd++) {
      for (let sl = 0; sl < 3; sl++) {
        data.push([wd, sl, agg[wd][sl]]);
        if (agg[wd][sl] > maxCnt) maxCnt = agg[wd][sl];
      }
    }

    return {
      tooltip: {
        confine: true,
        backgroundColor: ct.tooltipBg,
        borderColor: ct.tooltipBorder,
        textStyle: { color: ct.tooltipText, fontSize: 12 },
        formatter: (p: unknown) => {
          const v = (p as { value?: [number, number, number] }).value;
          if (!v) return '';
          return `<strong>${WEEKDAYS[v[0]]}요일 · ${TIME_SLOTS[v[1]]}</strong><br/>크루 누적 ${v[2]}회`;
        },
      },
      grid: { left: 82, right: 14, top: 12, bottom: 28 },
      xAxis: {
        type: 'category',
        data: WEEKDAYS,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: ct.text, fontSize: 12, fontWeight: 600 },
      },
      yAxis: {
        type: 'category',
        data: TIME_SLOTS,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: ct.axis, fontSize: 11 },
      },
      visualMap: {
        min: 0,
        max: maxCnt,
        show: false,
        inRange: {
          color:
            theme === 'dark'
              ? ['#162032', '#1e3a8a', '#2563eb', '#38bdf8']
              : ['#eff6ff', '#bfdbfe', '#60a5fa', '#2563eb'],
        },
      },
      series: [
        {
          type: 'heatmap',
          data,
          label: {
            show: true,
            color: theme === 'dark' ? '#f8fafc' : '#0f172a',
            fontSize: 11,
            fontWeight: 700,
          },
          itemStyle: { borderRadius: 6, borderColor: ct.surface, borderWidth: 3 },
        },
      ],
    };
  }, [activeRiders, theme]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Sticky Named Metric Group Tabs */}
      <div className="sticky top-14 z-30 -mx-3 px-3 sm:-mx-5 sm:px-5 py-2 bg-[var(--bg-page)]/92 backdrop-blur-md">
        <div
          role="tablist"
          aria-label="비교 지표 그룹"
          className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-card)] p-1 border border-[var(--border-color)] shadow-xs"
        >
          {(
            [
              { id: 'style', label: '라이딩 스타일', desc: '업힐 밀도 · 종합 볼륨 · 커피 비율' },
              { id: 'rhythm', label: '리듬·꾸준함', desc: '잔디 · 골든타임 · 에딩턴 · 모멘텀' },
              { id: 'synergy', label: '크루 시너지', desc: '합동 라이딩 · 목표 달성 · 추월 레이더' },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={subTab === g.id}
              onClick={() => {
                setSubTab(g.id);
                if (window.scrollY > 80) window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`px-1.5 py-2 rounded-lg text-center transition-colors cursor-pointer ${
                subTab === g.id
                  ? 'bg-[var(--brand)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <div className="text-xs sm:text-sm font-bold whitespace-nowrap">{g.label}</div>
              <div
                className={`hidden sm:block text-[10px] mt-0.5 ${
                  subTab === g.id ? 'text-white/80' : 'text-[var(--text-muted)]'
                }`}
              >
                {g.desc}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* GROUP: RIDING STYLE */}
      {subTab === 'style' && (
        <div className="space-y-4">
          {/* Member Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {activeRiders.map((r) => {
              const selected = selectedUids.includes(r.uid);
              return (
                <button
                  key={r.uid}
                  type="button"
                  onClick={() => toggleMember(r.uid)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                    selected
                      ? 'border-transparent text-white shadow-xs'
                      : 'border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                  style={selected ? { backgroundColor: r.color } : undefined}
                >
                  <span>{r.name}</span>
                </button>
              );
            })}
          </div>

          {/* Chart 5: Monthly / Weekly12 Volume Bar */}
          <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  월별·주별 볼륨 비교
                </h3>
                <MetricInfoButton
                  metricId={barMetric === 'elevation' ? 'elevation' : 'distance'}
                  onSelect={onSelectMetricInfo}
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-color)]">
                  {(
                    [
                      { id: 'distance', label: '거리' },
                      { id: 'elevation', label: '획득고도' },
                      { id: 'rides', label: '횟수' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setBarMetric(m.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        barMetric === m.id
                          ? 'bg-[var(--bg-card)] text-[var(--brand)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-color)]">
                  {(
                    [
                      { id: 'monthly', label: '월별' },
                      { id: 'weekly12', label: '최근 12주' },
                    ] as const
                  ).map((rg) => (
                    <button
                      key={rg.id}
                      type="button"
                      onClick={() => setBarRange(rg.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        barRange === rg.id
                          ? 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {rg.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <EChartBox option={volumeBarOption} height={260} />
          </section>

          {/* Chart 6 & Chart 7: Quadrant + 6-Axis Radar */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  거리 × 획득고도 4분면 맵
                </h3>
                <MetricInfoButton metricId="climbingIndex" onSelect={onSelectMetricInfo} />
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                점선 평균 기준 우상단: 올라운더 · 좌상단: 업힐형 · 우하단: 평지 장거리형 (원 크기=횟수)
              </p>
              <EChartBox option={quadrantOption} height={270} />
            </section>

            <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  라이더 DNA 6축 레이더
                </h3>
                <MetricInfoButton metricId="gradeAdjustedSpeed" onSelect={onSelectMetricInfo} />
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                크루 최고치=100 기준 정규화 비교 (선택된 {selectedRiders.length}명)
              </p>
              <EChartBox option={dnaRadarOption} height={270} />
            </section>
          </div>

          {/* Riding Style Comparison: 6 Metric Ranking Cards (No Horizontal Scroll) */}
          {(() => {
            const styleCards = [
              {
                key: 'climbingIndex',
                title: '업힐밀도',
                metricId: 'climbingIndex',
                items: [...activeRiders]
                  .sort((a, b) => b.totals.climbingIndexMPerKm - a.totals.climbingIndexMPerKm)
                  .map((r) => ({
                    rider: r,
                    value: r.totals.climbingIndexMPerKm,
                    label: `${r.totals.climbingIndexMPerKm} m/km`,
                  })),
              },
              {
                key: 'adjustedDistance',
                title: '업힐보정 거리',
                metricId: 'adjustedDistance',
                items: [...activeRiders]
                  .sort((a, b) => b.totals.adjustedDistanceKm - a.totals.adjustedDistanceKm)
                  .map((r) => ({
                    rider: r,
                    value: r.totals.adjustedDistanceKm,
                    label: `${r.totals.adjustedDistanceKm.toLocaleString()} km`,
                  })),
              },
              {
                key: 'avgVolume',
                title: '1회 평균 (거리 · 고도)',
                metricId: 'avgVolumeAndCentury',
                items: [...activeRiders]
                  .sort((a, b) => b.totals.avgDistancePerRideKm - a.totals.avgDistancePerRideKm)
                  .map((r) => ({
                    rider: r,
                    value: r.totals.avgDistancePerRideKm,
                    label: `${r.totals.avgDistancePerRideKm}km · ↑${r.totals.avgElevationPerRideM}m`,
                  })),
              },
              {
                key: 'centuryShare',
                title: '100km↑ 장거리 비중',
                metricId: 'avgVolumeAndCentury',
                items: [...activeRiders]
                  .sort((a, b) => b.totals.centuryDistanceSharePct - a.totals.centuryDistanceSharePct)
                  .map((r) => ({
                    rider: r,
                    value: r.totals.centuryDistanceSharePct,
                    label: `${r.totals.centuryRideCount}회 (${r.totals.centuryDistanceSharePct}%)`,
                  })),
              },
              {
                key: 'coffeeRatio',
                title: '커피비율 (휴식 비중)',
                metricId: 'coffeeRatio',
                items: [...activeRiders]
                  .sort((a, b) => b.totals.coffeeRatioPct - a.totals.coffeeRatioPct)
                  .map((r) => ({
                    rider: r,
                    value: r.totals.coffeeRatioPct,
                    label: `${r.totals.coffeeRatioPct}%`,
                  })),
              },
              {
                key: 'gradeAdjustedSpeed',
                title: '고도보정 평속',
                metricId: 'gradeAdjustedSpeed',
                items: [...activeRiders]
                  .sort((a, b) => b.totals.gradeAdjustedSpeedKmh - a.totals.gradeAdjustedSpeedKmh)
                  .map((r) => ({
                    rider: r,
                    value: r.totals.gradeAdjustedSpeedKmh,
                    label: `${r.totals.gradeAdjustedSpeedKmh} km/h`,
                  })),
              },
            ];

            return (
              <section className="space-y-3">
                <div className="flex items-center justify-between px-0.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    라이딩 스타일 지표별 순위 (6개 지표)
                  </h3>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    (i) 클릭으로 해설 확인
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {styleCards.map((card) => {
                    const maxVal = Math.max(1, ...card.items.map((it) => it.value || 0));
                    return (
                      <div
                        key={card.key}
                        className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                            {card.title}
                          </h4>
                          <MetricInfoButton metricId={card.metricId} onSelect={onSelectMetricInfo} />
                        </div>

                        <div className="space-y-2.5">
                          {card.items.map((it, idx) => {
                            const pct = Math.max(4, Math.min(100, Math.round(((it.value || 0) / maxVal) * 100)));
                            const isSelected = selectedUids.includes(it.rider.uid);
                            return (
                              <div
                                key={it.rider.uid}
                                className={`space-y-1 rounded-lg px-2 py-1.5 transition-colors ${
                                  isSelected ? 'bg-[var(--brand-soft)]/35' : ''
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="num text-[10px] font-bold text-[var(--text-muted)] w-4 shrink-0">
                                      #{idx + 1}
                                    </span>
                                    <span
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{ backgroundColor: it.rider.color }}
                                    />
                                    <span className="font-bold text-[var(--text-primary)] truncate">
                                      {it.rider.name}
                                    </span>
                                  </div>
                                  <span className="num whitespace-nowrap font-bold text-[var(--text-primary)] shrink-0">
                                    {it.label}
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-[var(--border-color)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full transition-all"
                                    style={{
                                      width: `${pct}%`,
                                      backgroundColor: it.rider.color,
                                      opacity: isSelected ? 1 : 0.65,
                                    }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}
        </div>
      )}

      {/* SUB-TAB B: RHYTHM & PATTERNS */}
      {subTab === 'rhythm' && (
        <div className="space-y-4">
          {/* Chart 8: 2027 Season Calendar Heatmap */}
          <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    {seasonYear} 시즌 라이딩 잔디 캘린더
                  </h3>
                  <MetricInfoButton metricId="consistency" onSelect={onSelectMetricInfo} />
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  크루 합산 보기에서 색이 진한 날은 크루원 다수가 함께 달린 정모·대회일입니다
                </p>
              </div>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setCalendarScope('crew')}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer ${
                    calendarScope === 'crew'
                      ? 'bg-[var(--brand)] text-white'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  크루 합산 (정모)
                </button>
                {activeRiders.map((r) => (
                  <button
                    key={r.uid}
                    type="button"
                    onClick={() => setCalendarScope(r.uid)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      calendarScope === r.uid
                        ? 'text-white'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                    }`}
                    style={calendarScope === r.uid ? { backgroundColor: r.color } : undefined}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <div className="min-w-[540px]">
                <EChartBox option={calendarOption} height={175} />
              </div>
            </div>
          </section>

          {/* Chart 9: Golden Time Matrix + Eddington Mission Board */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  요일 × 시간대 골든타임 매트릭스
                </h3>
                <MetricInfoButton metricId="goldenTime" onSelect={onSelectMetricInfo} />
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                월별 실제 일출·일몰 시각 기준으로 새벽(04시~일출)과 야라(일몰 1시간 전~04시)를 자동 분류합니다.
              </p>
              <EChartBox option={goldenTimeOption} height={210} />
            </section>

            <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  에딩턴 수(E) & 다음 E+1 미션 보드
                </h3>
                <MetricInfoButton metricId="eddington" onSelect={onSelectMetricInfo} />
              </div>
              <div className="space-y-2">
                {[...activeRiders]
                  .sort((a, b) => b.rhythm.eddingtonE - a.rhythm.eddingtonE)
                  .map((r) => (
                    <div
                      key={r.uid}
                      className="rounded-xl bg-[var(--bg-subtle)]/70 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: r.color }}
                        />
                        <span className="font-bold text-[var(--text-primary)]">{r.name}</span>
                        <span className="num px-2 py-0.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-color)] font-extrabold text-[var(--brand)]">
                          E = {r.rhythm.eddingtonE}
                        </span>
                      </div>
                      <span className="num text-[11px] text-[var(--text-secondary)]">
                        {r.rhythm.eddingtonE + 1}km↑{' '}
                        <strong className="text-[var(--text-primary)]">
                          {r.rhythm.eddingtonNextDaysNeeded}일
                        </strong>{' '}
                        남음
                      </span>
                    </div>
                  ))}
              </div>
            </section>
          </div>

          {/* Consistency, Streak, Max Rest Gap, Weekend Index Cards */}
          <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  꾸준함 · 모멘텀 · 공백일 · 주말 편중도 & 시간대 성향
                </h3>
                <MetricInfoButton metricId="weekendIndex" onSelect={onSelectMetricInfo} />
                <MetricInfoButton metricId="momentum4W" onSelect={onSelectMetricInfo} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {activeRiders.map((r) => {
                const mom = Number.isFinite(r.rhythm.momentum4W) ? r.rhythm.momentum4W : 0;
                const momBadge =
                  mom >= 1.3
                    ? { icon: '🔥', label: `급상승 ${mom.toFixed(2)}x`, cls: 'bg-[var(--brand-soft)] text-[var(--brand)]' }
                    : mom <= 0.5
                      ? { icon: '😴', label: `슬럼프 ${mom.toFixed(2)}x`, cls: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' }
                      : { icon: '✅', label: `유지 ${mom.toFixed(2)}x`, cls: 'bg-[var(--bg-card)] text-[var(--text-secondary)]' };
                return (
                <div
                  key={r.uid}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: r.color }}
                      />
                      <span className="text-sm font-bold text-[var(--text-primary)] truncate">{r.name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className={`num whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-full border border-[var(--border-color)] ${momBadge.cls}`}>
                        {momBadge.icon} {momBadge.label}
                      </span>
                      <span className="num whitespace-nowrap text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-secondary)]">
                        주말 {r.rhythm.weekendRatioPct}%
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-[var(--bg-card)] p-2">
                      <div className="text-[10px] text-[var(--text-muted)]">출석일</div>
                      <div className="num text-sm font-extrabold text-[var(--text-primary)]">
                        {r.rhythm.activeDays}일
                      </div>
                    </div>
                    <div className="rounded-lg bg-[var(--bg-card)] p-2">
                      <div className="text-[10px] text-[var(--text-muted)]">최장 스트릭</div>
                      <div className="num text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                        {r.rhythm.longestWeeklyStreak}주
                      </div>
                    </div>
                    <div className="rounded-lg bg-[var(--bg-card)] p-2">
                      <div className="text-[10px] text-[var(--text-muted)]">최장 공백</div>
                      <div className="num text-sm font-extrabold text-amber-600 dark:text-amber-400">
                        {r.rhythm.maxRestGapDays}일
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-[var(--text-muted)] num">
                      <span>새벽 {r.rhythm.goldenTimePct.dawn}%</span>
                      <span>주간 {r.rhythm.goldenTimePct.day}%</span>
                      <span>야라 {r.rhythm.goldenTimePct.night}%</span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden flex bg-[var(--border-color)]">
                      <div
                        className="bg-amber-400"
                        style={{ width: `${r.rhythm.goldenTimePct.dawn}%` }}
                      />
                      <div
                        className="bg-sky-500"
                        style={{ width: `${r.rhythm.goldenTimePct.day}%` }}
                      />
                      <div
                        className="bg-indigo-500"
                        style={{ width: `${r.rhythm.goldenTimePct.night}%` }}
                      />
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </section>

          {/* 내가 강한 계절 & 계절별 골든타임 (봄 · 여름 · 가을 · 겨울) */}
          {(() => {
            const seasonDefs = [
              { key: 'spring' as const, emoji: '🌸', name: '봄 (3~5월)', months: [2, 3, 4] },
              { key: 'summer' as const, emoji: '☀️', name: '여름 (6~8월)', months: [5, 6, 7] },
              { key: 'autumn' as const, emoji: '🍂', name: '가을 (9~11월)', months: [8, 9, 10] },
              { key: 'winter' as const, emoji: '❄️', name: '겨울 (12~2월)', months: [11, 0, 1] },
            ];
            const scopeRiders = selectedRiders.length > 0 ? selectedRiders : activeRiders;
            const selfRider =
              activeRiders.find((r) => r.uid === currentUserUid) ?? scopeRiders[0];
            const hasSeasonalData = scopeRiders.some((r) => Boolean(r.rhythm.seasonalGoldenTime));

            // Compute seasonal distance/elevation for selfRider (내가 어떤 계절에 강한지!)
            const mySeasonStats = seasonDefs.map((s) => {
              const km = selfRider
                ? s.months.reduce((sum, m) => sum + (selfRider.monthly[m]?.distanceKm || 0), 0)
                : 0;
              const elev = selfRider
                ? s.months.reduce((sum, m) => sum + (selfRider.monthly[m]?.elevationM || 0), 0)
                : 0;
              const rides = selfRider
                ? s.months.reduce((sum, m) => sum + (selfRider.monthly[m]?.rides || 0), 0)
                : 0;
              return { ...s, km: Math.round(km), elev: Math.round(elev), rides };
            });
            const myTotalKm = mySeasonStats.reduce((sum, s) => sum + s.km, 0);
            const strongestSeason = [...mySeasonStats].sort((a, b) => b.km - a.km)[0];

            return (
              <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      내가 강한 계절 & 계절별 골든타임
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      월별 실제 일출·일몰 시각 기준으로 새벽과 야라를 분류합니다
                    </p>
                  </div>
                  {strongestSeason && strongestSeason.km > 0 && (
                    <span className="num whitespace-nowrap inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] border border-[#FC4C02]/30">
                      🏆 {selfRider?.name}님 최강 계절: {strongestSeason.emoji} {strongestSeason.name.split(' ')[0]} ({strongestSeason.km.toLocaleString()}km · {myTotalKm > 0 ? Math.round((strongestSeason.km / myTotalKm) * 100) : 0}%)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {mySeasonStats.map((s) => {
                    const isBest = Boolean(strongestSeason && strongestSeason.km > 0 && s.key === strongestSeason.key);
                    const sharePct = myTotalKm > 0 ? Math.round((s.km / myTotalKm) * 100) : 0;

                    let totalSlotRides = 0;
                    let wDawn = 0;
                    let wDay = 0;
                    let wNight = 0;
                    for (const r of scopeRiders) {
                      const b = r.rhythm.seasonalGoldenTime?.[s.key];
                      if (b && b.rides > 0) {
                        totalSlotRides += b.rides;
                        wDawn += b.dawn * b.rides;
                        wDay += b.day * b.rides;
                        wNight += b.night * b.rides;
                      }
                    }
                    const dawn = totalSlotRides > 0 ? Math.round(wDawn / totalSlotRides) : 0;
                    const day = totalSlotRides > 0 ? Math.round(wDay / totalSlotRides) : 0;
                    const night = totalSlotRides > 0 ? Math.max(0, 100 - dawn - day) : 0;
                    const topSlot =
                      totalSlotRides === 0
                        ? null
                        : dawn >= day && dawn >= night
                          ? `🌅 새벽 ${dawn}%`
                          : day >= night
                            ? `☀️ 주간 ${day}%`
                            : `🌙 야라 ${night}%`;

                    return (
                      <div
                        key={s.key}
                        className={`rounded-xl border p-3.5 space-y-2 ${
                          isBest
                            ? 'border-[#FC4C02]/60 bg-[var(--brand-soft)]/25'
                            : 'border-[var(--border-color)] bg-[var(--bg-page)]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-[var(--text-primary)]">
                            {s.emoji} {s.name}
                          </span>
                          {isBest ? (
                            <span className="num whitespace-nowrap text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#FC4C02] text-white">
                              🏆 최강
                            </span>
                          ) : topSlot ? (
                            <span className="num whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-secondary)]">
                              {topSlot}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex items-baseline justify-between gap-2 num">
                          <span className="text-base font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                            {s.km.toLocaleString()} km
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                            ↑{s.elev.toLocaleString()}m ({sharePct}%)
                          </span>
                        </div>

                        {totalSlotRides > 0 ? (
                          <>
                            <div className="h-2 rounded-full overflow-hidden flex bg-[var(--border-color)]">
                              <div className="bg-amber-400" style={{ width: `${dawn}%` }} />
                              <div className="bg-sky-500" style={{ width: `${day}%` }} />
                              <div className="bg-indigo-500" style={{ width: `${night}%` }} />
                            </div>
                            <div className="flex justify-between text-[10px] text-[var(--text-muted)] num">
                              <span>새벽 {dawn}%</span>
                              <span>주간 {day}%</span>
                              <span>야라 {night}%</span>
                            </div>
                          </>
                        ) : (
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {hasSeasonalData
                              ? '해당 계절 시간대 기록 없음'
                              : '수동 동기화 시 시간대 비율 집계'}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}
        </div>
      )}

      {subTab === 'synergy' && (() => {
        const crewTotalKm = activeRiders.reduce((s, r) => s + (r.totals.distanceKm || 0), 0);
        const crewTotalElevM = activeRiders.reduce((s, r) => s + (r.totals.elevationM || 0), 0);
        const sortedByDist = [...activeRiders].sort((a, b) => b.totals.distanceKm - a.totals.distanceKm);
        const avgWeekly4W = (r: RiderProfile) => {
          const last4 = r.weekly.slice(-4);
          if (last4.length === 0) return 0;
          return last4.reduce((sum, w) => sum + (w.distanceKm || 0), 0) / last4.length;
        };

        // Co-riding (same-day) stats anchored on logged-in user (no manual crew selection)
        const selfRider = activeRiders.find((r) => r.uid === currentUserUid) ?? activeRiders[0];
        const allDateRiderMap = new Map<string, Set<string>>();
        for (const r of activeRiders) {
          for (const d of r.daily) {
            if ((d.km || 0) > 0 || (d.count || 0) > 0) {
              const set = allDateRiderMap.get(d.date) ?? new Set<string>();
              set.add(r.uid);
              allDateRiderMap.set(d.date, set);
            }
          }
        }
        let allCrewTogetherDays = 0;
        let myTogetherDays = 0;
        const peerCountMap = new Map<string, number>();
        for (const [, uidSet] of allDateRiderMap) {
          if (uidSet.size >= 2) allCrewTogetherDays += 1;
          if (selfRider && uidSet.has(selfRider.uid) && uidSet.size >= 2) {
            myTogetherDays += 1;
            for (const otherUid of uidSet) {
              if (otherUid !== selfRider.uid) {
                peerCountMap.set(otherUid, (peerCountMap.get(otherUid) ?? 0) + 1);
              }
            }
          }
        }
        const myShareOfAllCrewPct =
          allCrewTogetherDays > 0 ? Math.round((myTogetherDays / allCrewTogetherDays) * 100) : 0;
        const peerCoRides = activeRiders
          .filter((r) => !selfRider || r.uid !== selfRider.uid)
          .map((peer) => {
            const count = peerCountMap.get(peer.uid) ?? 0;
            const pctOfAllCrew =
              allCrewTogetherDays > 0 ? Math.round((count / allCrewTogetherDays) * 100) : 0;
            return { peer, count, pctOfAllCrew };
          })
          .sort((a, b) => b.count - a.count || b.peer.totals.distanceKm - a.peer.totals.distanceKm);

        return (
          <div className="space-y-4">
            {/* 0. '나' 기준 크루원별 합동 라이딩 횟수 & 전체 합동 대비 비율 */}
            <section className="rounded-2xl border border-[#FC4C02]/30 bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    나와 크루원 합동 라이딩
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    기준: <strong className="text-[var(--text-primary)]">{selfRider?.name ?? '나'}</strong> · 같은 날 함께 달린 라이딩 기준
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] num">
                  <span className="px-2.5 py-1 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-semibold whitespace-nowrap">
                    전체 크루 합동 <strong className="text-[var(--text-primary)]">{allCrewTogetherDays}회</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-bold whitespace-nowrap">
                    내 합동 참여 {myTogetherDays}회 ({myShareOfAllCrewPct}%)
                  </span>
                </div>
              </div>

              {peerCoRides.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-2">
                  다른 크루원이 합류하면 크루원별 함께 탄 횟수와 전체 합동 대비 비율이 자동으로 집계됩니다.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {peerCoRides.map(({ peer, count, pctOfAllCrew }) => (
                    <div
                      key={peer.uid}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: peer.color }}
                          />
                          <span className="font-bold text-[var(--text-primary)] truncate">
                            {peer.name}
                          </span>
                        </div>
                        <span className="num whitespace-nowrap font-bold text-[var(--text-primary)] shrink-0">
                          {count}회{' '}
                          <span className="text-[var(--brand)]">({pctOfAllCrew}%)</span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--border-color)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, pctOfAllCrew)}%`,
                            backgroundColor: peer.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 1. 크루 합산 마일스톤 환산 */}
            <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    크루 합산 마일스톤 환산
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    전체 {activeRiders.length}명 누적 거리{' '}
                    <strong className="num text-[var(--text-primary)]">{Math.round(crewTotalKm).toLocaleString()} km</strong> · 누적 고도{' '}
                    <strong className="num text-[var(--text-primary)]">{Math.round(crewTotalElevM).toLocaleString()} m</strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { emoji: '🚄', title: '서울 ↔ 부산 (400km)', val: `${(crewTotalKm / 400).toFixed(1)}회`, sub: '편도 기준' },
                  { emoji: '🗺️', title: '국토종주 (633km)', val: `${(crewTotalKm / 633).toFixed(1)}회`, sub: '인천~부산' },
                  { emoji: '🗼', title: '남산 업힐 (262m)', val: `${Math.round(crewTotalElevM / 262).toLocaleString()}회`, sub: '고도 환산' },
                  { emoji: '🏔️', title: '에베레스트 (8,848m)', val: `${(crewTotalElevM / 8848).toFixed(1)}회`, sub: '에베레스팅' },
                ].map((m) => (
                  <div
                    key={m.title}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3 space-y-1"
                  >
                    <div className="text-xs text-[var(--text-muted)] flex items-center gap-1">
                      <span>{m.emoji}</span>
                      <span className="truncate">{m.title}</span>
                    </div>
                    <div className="num whitespace-nowrap text-xl font-extrabold text-[var(--text-primary)]">
                      {m.val}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">{m.sub}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* 2. 개인 목표 달성률 & 연말 페이스 예측 */}
            <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {seasonYear} 목표 달성률 & 연말 완주 페이스
                  </h3>
                  <MetricInfoButton metricId="paceForecast" onSelect={onSelectMetricInfo} />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeRiders.map((r) => {
                  const distGoal = Math.max(1, r.goals2027.distanceKm || 6000);
                  const elevGoal = Math.max(1, r.goals2027.elevationM || 70000);
                  const distPct = Math.round((r.totals.distanceKm / distGoal) * 100);
                  const elevPct = Math.round((r.totals.elevationM / elevGoal) * 100);
                  const projKm = Math.round(r.totals.projectedYearEndKm || 0);
                  const onTrack = projKm >= distGoal;
                  return (
                    <div
                      key={r.uid}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                          <span className="text-sm font-bold text-[var(--text-primary)]">{r.name}</span>
                        </div>
                        <span
                          className={`num whitespace-nowrap text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            onTrack
                              ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                              : 'bg-sky-500/10 text-sky-600 dark:text-sky-400'
                          }`}
                        >
                          연말 예상 {projKm.toLocaleString()} km
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        <div>
                          <div className="flex justify-between mb-1 num">
                            <span className="text-[var(--text-secondary)]">거리 목표</span>
                            <span className="font-bold text-[var(--text-primary)] whitespace-nowrap">
                              {Math.round(r.totals.distanceKm).toLocaleString()} / {distGoal.toLocaleString()} km ({distPct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[var(--border-color)] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${Math.min(100, distPct)}%`, backgroundColor: r.color }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between mb-1 num">
                            <span className="text-[var(--text-secondary)]">고도 목표</span>
                            <span className="font-bold text-[var(--text-primary)] whitespace-nowrap">
                              {Math.round(r.totals.elevationM).toLocaleString()} / {elevGoal.toLocaleString()} m ({elevPct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[var(--border-color)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-amber-500 transition-all"
                              style={{ width: `${Math.min(100, elevPct)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 3. 추월 레이더 & 솔로 vs 팩 라이딩 비율 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    추월 레이더 (최근 4주 주간 페이스 기준)
                  </h3>
                  <MetricInfoButton metricId="paceForecast" onSelect={onSelectMetricInfo} />
                </div>
                {sortedByDist.length < 2 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    2명 이상의 라이더를 선택하면 추월 예상 시점을 계산합니다.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {sortedByDist.slice(0, -1).map((leader, idx) => {
                      const chaser = sortedByDist[idx + 1];
                      const gap = Math.max(0, leader.totals.distanceKm - chaser.totals.distanceKm);
                      const leaderPace = avgWeekly4W(leader);
                      const chaserPace = avgWeekly4W(chaser);
                      const paceDiff = chaserPace - leaderPace;
                      const weeksToOvertake = paceDiff > 0.5 && gap > 0 ? gap / paceDiff : null;
                      return (
                        <div
                          key={`${leader.uid}-${chaser.uid}`}
                          className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                              <span className="num text-[var(--text-muted)]">#{idx + 1}</span>
                              <span>{leader.name}</span>
                              <span className="text-[var(--text-muted)]">←</span>
                              <span>{chaser.name}</span>
                            </div>
                            <span className="num whitespace-nowrap font-bold text-[var(--text-secondary)]">
                              격차 {Math.round(gap).toLocaleString()} km
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                            <span className="num text-[var(--text-muted)]">
                              4주 평균: {leader.name} {Math.round(leaderPace)}km/주 · {chaser.name} {Math.round(chaserPace)}km/주
                            </span>
                            {weeksToOvertake !== null ? (
                              <span className="num whitespace-nowrap font-bold text-[var(--brand)]">
                                ⚡ 약 {weeksToOvertake.toFixed(1)}주 후 추월 예상
                              </span>
                            ) : (
                              <span className="num whitespace-nowrap text-[var(--text-muted)]">
                                현재 선두 유지 페이스
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      솔로 vs 팩(그룹) 라이딩 비율
                    </h3>
                    <MetricInfoButton metricId="packRatio" onSelect={onSelectMetricInfo} />
                  </div>
                </div>
                <div className="space-y-3">
                  {activeRiders.map((r) => {
                    const packPct = Math.max(0, Math.min(100, Math.round(r.totals.packRideRatioPct || 0)));
                    const soloPct = 100 - packPct;
                    return (
                      <div key={r.uid} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                            <span className="font-bold text-[var(--text-primary)]">{r.name}</span>
                          </div>
                          <span className="num whitespace-nowrap text-[var(--text-secondary)]">
                            팩 <strong className="text-[var(--brand)]">{packPct}%</strong> · 솔로 {soloPct}%
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full overflow-hidden flex bg-[var(--border-color)]">
                          <div
                            className="bg-[#FC4C02]"
                            style={{ width: `${packPct}%` }}
                            title={`팩 라이딩 ${packPct}%`}
                          />
                          <div
                            className="bg-slate-400/70 dark:bg-slate-600"
                            style={{ width: `${soloPct}%` }}
                            title={`솔로 라이딩 ${soloPct}%`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
