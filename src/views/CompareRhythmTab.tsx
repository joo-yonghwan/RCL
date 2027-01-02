import { useEffect, useMemo, useRef, useState } from 'react';
import type * as echarts from 'echarts';
import { Info } from 'lucide-react';
import { EChartBox, getChartTheme } from '../components/EChartBox';
import { MeBadge } from '../components/MeBadge';
import { MetricInfoButton } from '../components/MetricInfoModal';
import { RiderChip } from '../components/RiderChip';
import { computePairwiseOvertake } from '../data/mock2027Data';
import { computeCrewCoRidingSummary } from '../utils/coRiding';
import { computeRiderClassProfiles, RIDER_CLASS_META } from '../utils/riderClass';
import { getKstCurrentYear } from '../utils/kstDate';
import { scrollToPageTop } from '../utils/scrollTop';
import type { CompareSubTab, RiderProfile, SeasonYear, ThemeMode } from '../types';

interface CompareRhythmTabProps {
  riders: RiderProfile[];
  currentUserUid: string;
  seasonYear: SeasonYear;
  theme: ThemeMode;
  onSelectMetricInfo: (metricId: string) => void;
  initialSubTab?: CompareSubTab;
  onConsumeInitialSubTab?: () => void;
}

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
const MONTHS = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];
const TIME_SLOTS = ['새벽', '주간', '야라'];
const MAX_STYLE_COMPARE = 3;

function getRiderIndoorOutdoor(r: RiderProfile) {
  if (r.indoorOutdoor) {
    return { hasData: true, io: r.indoorOutdoor };
  }
  return {
    hasData: false,
    io: {
      indoor: {
        distanceKm: 0,
        elevationM: 0,
        adjustedDistanceKm: 0,
        movingTimeH: 0,
        rides: 0,
        avgSpeedKmh: 0,
      },
      outdoor: {
        distanceKm: r.totals.distanceKm,
        elevationM: r.totals.elevationM,
        adjustedDistanceKm: r.totals.adjustedDistanceKm,
        movingTimeH: r.totals.movingTimeH,
        rides: r.totals.rides,
        avgSpeedKmh: r.totals.avgSpeedKmh,
      },
      indoorDistanceSharePct: 0,
      indoorRideSharePct: 0,
      monthly: r.monthly.map((m) => ({
        month: m.month,
        label: m.label,
        outdoorKm: m.distanceKm,
        indoorKm: 0,
        outdoorElevM: m.elevationM,
        indoorElevM: 0,
        outdoorRides: m.rides,
        indoorRides: 0,
      })),
      weekly: r.weekly.map((w) => ({
        week: w.week,
        label: w.label,
        dateLabel: w.dateLabel,
        outdoorKm: w.distanceKm,
        indoorKm: 0,
        outdoorElevM: w.elevationM,
        indoorElevM: 0,
        outdoorRides: w.rides,
        indoorRides: 0,
      })),
    },
  };
}

function getIndoorStyleBadge(indoorPct: number, totalKm: number) {
  if (totalKm <= 0) {
    return { label: '기록 없음', cls: 'bg-slate-500/15 text-[var(--text-muted)]' };
  }
  if (indoorPct >= 50) {
    return { label: '로라 장인', cls: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300' };
  }
  if (indoorPct >= 15) {
    return { label: '하이브리드', cls: 'bg-sky-500/15 text-sky-600 dark:text-sky-300' };
  }
  return { label: '야외파', cls: 'bg-[#FC4C02]/15 text-[#FC4C02]' };
}

export function CompareRhythmTab({
  riders,
  currentUserUid,
  seasonYear,
  theme,
  onSelectMetricInfo,
  initialSubTab,
  onConsumeInitialSubTab,
}: CompareRhythmTabProps) {
  const sharedRiders = useMemo(
    () =>
      riders
        .filter((r) => r.uid === currentUserUid || r.shareInCrew)
        .sort((a, b) => (a.uid === currentUserUid ? -1 : b.uid === currentUserUid ? 1 : 0)),
    [riders, currentUserUid]
  );
  const unconnectedPeerCount = useMemo(
    () => sharedRiders.filter((r) => r.uid !== currentUserUid && !r.stravaConnected).length,
    [sharedRiders, currentUserUid]
  );
  const [showUnconnected, setShowUnconnected] = useState(false);
  const activeRiders = useMemo(
    () =>
      sharedRiders.filter(
        (r) => r.uid === currentUserUid || showUnconnected || r.stravaConnected
      ),
    [sharedRiders, currentUserUid, showUnconnected]
  );
  const storageKey = `rcl.compare.selectedUids.${currentUserUid}`;
  const [subTab, setSubTab] = useState<CompareSubTab>(initialSubTab ?? 'style');

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
      onConsumeInitialSubTab?.();
    }
  }, [initialSubTab, onConsumeInitialSubTab]);
  const [selectedUids, setSelectedUids] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter((id): id is string => typeof id === 'string');
          if (currentUserUid) {
            return Array.from(new Set([currentUserUid, ...valid])).slice(0, MAX_STYLE_COMPARE);
          }
          if (valid.length > 0) return valid.slice(0, MAX_STYLE_COMPARE);
        }
      }
    } catch {
      // ignore
    }
    return currentUserUid ? [currentUserUid] : activeRiders.slice(0, 1).map((r) => r.uid);
  });
  const [barMetric, setBarMetric] = useState<'distance' | 'elevation' | 'rides'>('distance');
  const [barRange, setBarRange] = useState<'monthly' | 'weekly12'>('monthly');
  const [barRideEnv, setBarRideEnv] = useState<'all' | 'outdoor' | 'indoor'>('all');
  const [calendarScope, setCalendarScope] = useState<'crew' | string>(currentUserUid || 'crew');
  const [ioRhythmScope, setIoRhythmScope] = useState<'crew' | string>(currentUserUid || 'crew');
  const [ioRhythmMetric, setIoRhythmMetric] = useState<'distance' | 'rides'>('distance');
  const [classRadarMode, setClassRadarMode] = useState<'tendency' | 'ability' | 'both'>(() =>
    selectedUids.length <= 1 ? 'both' : 'tendency'
  );
  const prevSelectedBeforeSoloRef = useRef<string[] | null>(null);

  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = () => setIsCompactViewport(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Re-sync when activeRiders or currentUserUid changes (always include currentUser, max 3)
  useEffect(() => {
    if (activeRiders.length === 0) return;
    setSelectedUids((prev) => {
      const valid = prev.filter((id) => activeRiders.some((r) => r.uid === id));
      const self = activeRiders.find((r) => r.uid === currentUserUid);
      if (self) {
        return Array.from(new Set([self.uid, ...valid])).slice(0, MAX_STYLE_COMPARE);
      }
      return valid.length > 0 ? valid.slice(0, MAX_STYLE_COMPARE) : [activeRiders[0].uid];
    });
  }, [activeRiders, currentUserUid]);

  // Keep ioRhythmScope valid when activeRiders changes
  useEffect(() => {
    if (ioRhythmScope !== 'crew' && !activeRiders.some((r) => r.uid === ioRhythmScope)) {
      setIoRhythmScope(activeRiders.some((r) => r.uid === currentUserUid) ? currentUserUid : 'crew');
    }
  }, [activeRiders, currentUserUid, ioRhythmScope]);

  // Keep calendarScope valid when activeRiders changes
  useEffect(() => {
    if (calendarScope !== 'crew' && !activeRiders.some((r) => r.uid === calendarScope)) {
      setCalendarScope(activeRiders.some((r) => r.uid === currentUserUid) ? currentUserUid : 'crew');
    }
  }, [activeRiders, currentUserUid, calendarScope]);

  const selectedRiders = useMemo(
    () => activeRiders.filter((r) => selectedUids.includes(r.uid)),
    [activeRiders, selectedUids]
  );

  const hasMissingIndoorOutdoorData = useMemo(
    () => activeRiders.some((r) => r.totals.rides > 0 && !r.indoorOutdoor),
    [activeRiders]
  );

  const toggleMember = (uid: string) => {
    if (uid === currentUserUid) return; // '나'는 항상 기본 선택 유지
    const base =
      currentUserUid && !selectedUids.includes(currentUserUid)
        ? [currentUserUid, ...selectedUids]
        : selectedUids;

    let next: string[];
    if (base.includes(uid)) {
      next = base.filter((id) => id !== uid);
    } else {
      if (base.length >= MAX_STYLE_COMPARE) {
        const dropIdx = base.findIndex((id) => id !== currentUserUid);
        if (dropIdx >= 0) {
          next = [...base.slice(0, dropIdx), ...base.slice(dropIdx + 1), uid];
        } else {
          next = [...base.slice(1), uid];
        }
      } else {
        next = [...base, uid];
      }
    }
    prevSelectedBeforeSoloRef.current = null;
    setSelectedUids(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // Chart 5: Monthly / Weekly12 Grouped Bar (with All / Outdoor / Indoor filter)
  const volumeBarOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const unit = barMetric === 'distance' ? 'km' : barMetric === 'elevation' ? 'm' : '회';

    let labels: string[] = [];
    const series: echarts.SeriesOption[] = [];

    if (barRange === 'monthly') {
      const months = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      labels = months.map((m) => `${m + 1}월`);
      for (const r of selectedRiders) {
        const { io } = getRiderIndoorOutdoor(r);
        series.push({
          name: r.name,
          type: 'bar',
          barMaxWidth: 22,
          itemStyle: { color: r.color, borderRadius: [5, 5, 0, 0] },
          data: months.map((m) => {
            if (barRideEnv === 'all') {
              return barMetric === 'distance'
                ? r.monthly[m]?.distanceKm ?? 0
                : barMetric === 'elevation'
                  ? r.monthly[m]?.elevationM ?? 0
                  : r.monthly[m]?.rides ?? 0;
            }
            const bucket = io.monthly[m];
            if (!bucket) return 0;
            if (barRideEnv === 'outdoor') {
              return barMetric === 'distance'
                ? bucket.outdoorKm
                : barMetric === 'elevation'
                  ? bucket.outdoorElevM
                  : bucket.outdoorRides;
            }
            return barMetric === 'distance'
              ? bucket.indoorKm
              : barMetric === 'elevation'
                ? bucket.indoorElevM
                : bucket.indoorRides;
          }),
        });
      }
    } else {
      const longestWeekly = selectedRiders.reduce(
        (best, r) => (r.weekly.length > best.length ? r.weekly : best),
        activeRiders[0]?.weekly ?? []
      );
      const sample = longestWeekly.slice(-12);
      labels = sample.map((w) => w.dateLabel);
      for (const r of selectedRiders) {
        const { io } = getRiderIndoorOutdoor(r);
        const ioWeeks = io.weekly.slice(-12);
        series.push({
          name: r.name,
          type: 'bar',
          barMaxWidth: 12,
          itemStyle: { color: r.color, borderRadius: [3, 3, 0, 0] },
          data: r.weekly.slice(-12).map((w, idx) => {
            if (barRideEnv === 'all') {
              return barMetric === 'distance'
                ? w.distanceKm
                : barMetric === 'elevation'
                  ? w.elevationM
                  : w.rides;
            }
            const bw = ioWeeks[idx];
            if (!bw) return 0;
            if (barRideEnv === 'outdoor') {
              return barMetric === 'distance'
                ? bw.outdoorKm
                : barMetric === 'elevation'
                  ? bw.outdoorElevM
                  : bw.outdoorRides;
            }
            return barMetric === 'distance'
              ? bw.indoorKm
              : barMetric === 'elevation'
                ? bw.indoorElevM
                : bw.indoorRides;
          }),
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
      legend: {
        bottom: 2,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 12,
        textStyle: { color: ct.axis, fontSize: 11 },
      },
      grid: { left: 46, right: 14, top: 16, bottom: 56 },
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
  }, [activeRiders, barMetric, barRange, barRideEnv, selectedRiders, theme]);

  // Monthly Outdoor vs Indoor Seasonal Transition Data & Stacked Chart (Rhythm Sub-tab)
  const monthlyIndoorOutdoorStats = useMemo(() => {
    const targets =
      ioRhythmScope === 'crew'
        ? activeRiders
        : activeRiders.filter((r) => r.uid === ioRhythmScope);
    const months = Array.from({ length: 12 }, (_, mIdx) => {
      let outdoorKm = 0;
      let indoorKm = 0;
      let outdoorRides = 0;
      let indoorRides = 0;
      for (const r of targets) {
        const { io } = getRiderIndoorOutdoor(r);
        const bm = io.monthly[mIdx];
        if (!bm) continue;
        outdoorKm += bm.outdoorKm;
        indoorKm += bm.indoorKm;
        outdoorRides += bm.outdoorRides;
        indoorRides += bm.indoorRides;
      }
      return {
        label: `${mIdx + 1}월`,
        outdoorKm: Math.round(outdoorKm),
        indoorKm: Math.round(indoorKm),
        outdoorRides,
        indoorRides,
      };
    });
    const totalOutdoorKm = months.reduce((s, m) => s + m.outdoorKm, 0);
    const totalIndoorKm = months.reduce((s, m) => s + m.indoorKm, 0);
    const totalOutdoorRides = months.reduce((s, m) => s + m.outdoorRides, 0);
    const totalIndoorRides = months.reduce((s, m) => s + m.indoorRides, 0);
    const sumKm = totalOutdoorKm + totalIndoorKm;
    const sumRides = totalOutdoorRides + totalIndoorRides;
    const indoorKmPct = sumKm > 0 ? Math.round((totalIndoorKm / sumKm) * 1000) / 10 : 0;
    const outdoorKmPct = sumKm > 0 ? Math.round((100 - indoorKmPct) * 10) / 10 : 0;
    const indoorRidesPct = sumRides > 0 ? Math.round((totalIndoorRides / sumRides) * 1000) / 10 : 0;
    const outdoorRidesPct = sumRides > 0 ? Math.round((100 - indoorRidesPct) * 10) / 10 : 0;

    return {
      months,
      totalOutdoorKm,
      totalIndoorKm,
      totalOutdoorRides,
      totalIndoorRides,
      outdoorKmPct,
      indoorKmPct,
      outdoorRidesPct,
      indoorRidesPct,
    };
  }, [activeRiders, ioRhythmScope]);

  const monthlyIndoorOutdoorOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const unit = ioRhythmMetric === 'distance' ? 'km' : '회';
    const outSeries = monthlyIndoorOutdoorStats.months.map((m) =>
      ioRhythmMetric === 'distance' ? m.outdoorKm : m.outdoorRides
    );
    const inSeries = monthlyIndoorOutdoorStats.months.map((m) =>
      ioRhythmMetric === 'distance' ? m.indoorKm : m.indoorRides
    );
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        confine: true,
        backgroundColor: ct.tooltipBg,
        borderColor: ct.tooltipBorder,
        textStyle: { color: ct.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [];
          if (arr.length === 0) return '';
          const idx = Number(arr[0]?.dataIndex ?? 0);
          const m = monthlyIndoorOutdoorStats.months[idx];
          if (!m) return '';
          const outV = ioRhythmMetric === 'distance' ? m.outdoorKm : m.outdoorRides;
          const inV = ioRhythmMetric === 'distance' ? m.indoorKm : m.indoorRides;
          const tot = outV + inV;
          const inPct = tot > 0 ? Math.round((inV / tot) * 100) : 0;
          return [
            `<strong>${m.label}</strong> (총 ${tot.toLocaleString()} ${unit})`,
            `🟠 야외: ${outV.toLocaleString()} ${unit} (${tot > 0 ? 100 - inPct : 0}%)`,
            `🟣 실내: ${inV.toLocaleString()} ${unit} (${inPct}%)`,
          ].join('<br/>');
        },
      },
      legend: {
        bottom: 2,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 12,
        textStyle: { color: ct.axis, fontSize: 11 },
      },
      grid: { left: 46, right: 14, top: 16, bottom: 56 },
      xAxis: {
        type: 'category',
        data: monthlyIndoorOutdoorStats.months.map((m) => m.label),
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
          name: '야외 (Ride)',
          type: 'bar',
          stack: 'io',
          barMaxWidth: 26,
          itemStyle: { color: '#FC4C02', borderRadius: [0, 0, 3, 3] },
          data: outSeries,
        },
        {
          name: '실내 (로라·즈위프트)',
          type: 'bar',
          stack: 'io',
          barMaxWidth: 26,
          itemStyle: { color: '#6366F1', borderRadius: [5, 5, 0, 0] },
          data: inSeries,
        },
      ],
    };
  }, [ioRhythmMetric, monthlyIndoorOutdoorStats, theme]);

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
      legend: {
        bottom: 2,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 12,
        textStyle: { color: ct.axis, fontSize: 11 },
      },
      radar: {
        radius: '58%',
        center: ['50%', '43%'],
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

  // Chart 7B: 6-Axis Rider Class Radar (역량 Ability vs 성향 Tendency — 6 Classes)
  const CLASS_META = RIDER_CLASS_META;

  const riderClassProfiles = useMemo(
    () => computeRiderClassProfiles(selectedRiders, undefined, seasonYear),
    [selectedRiders, seasonYear]
  );

  const isSoloCompare = selectedRiders.length <= 1;

  useEffect(() => {
    if (!isSoloCompare && classRadarMode === 'both') {
      setClassRadarMode('tendency');
    }
  }, [classRadarMode, isSoloCompare]);

  const effectiveClassRadarMode =
    !isSoloCompare && classRadarMode === 'both' ? 'tendency' : classRadarMode;

  const getComplementaryHex = (hex: string): string => {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return '#0EA5E9';
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = (g - b) / d + (g < b ? 6 : 0);
          break;
        case g:
          h = (b - r) / d + 2;
          break;
        default:
          h = (r - g) / d + 4;
      }
      h /= 6;
    }
    const compH = (h + 0.5) % 1;
    const compS = Math.max(0.65, s);
    const compL = Math.min(0.56, Math.max(0.42, l));
    const hue2rgb = (p: number, q: number, t: number) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    const q = compL < 0.5 ? compL * (1 + compS) : compL + compS - compL * compS;
    const p = 2 * compL - q;
    const toHex = (x: number) =>
      Math.round(x * 255)
        .toString(16)
        .padStart(2, '0');
    return `#${toHex(hue2rgb(p, q, compH + 1 / 3))}${toHex(hue2rgb(p, q, compH))}${toHex(hue2rgb(p, q, compH - 1 / 3))}`;
  };

  const classRadarOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const seriesData =
      effectiveClassRadarMode === 'both'
        ? riderClassProfiles.flatMap((p) => {
            const compColor = getComplementaryHex(p.rider.color);
            return [
              {
                name: `${p.rider.name} (성향)`,
                value: p.tendency,
                lineStyle: { color: p.rider.color, width: 2.6, type: 'solid' as const },
                itemStyle: { color: p.rider.color },
                areaStyle: { color: p.rider.color, opacity: 0.16 },
              },
              {
                name: `${p.rider.name} (역량)`,
                value: p.ability,
                lineStyle: { color: compColor, width: 1.4, type: 'solid' as const },
                itemStyle: { color: compColor },
                areaStyle: { color: compColor, opacity: 0.1 },
              },
            ];
          })
        : riderClassProfiles.map((p) => ({
            name: p.rider.name,
            value: effectiveClassRadarMode === 'ability' ? p.ability : p.tendency,
            lineStyle: {
              color: p.rider.color,
              width: 2,
              type: 'solid' as const,
            },
            itemStyle: { color: p.rider.color },
            areaStyle: { color: p.rider.color, opacity: 0.16 },
          }));

    return {
      tooltip: {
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
      radar: {
        radius: '56%',
        center: ['50%', '42%'],
        indicator: CLASS_META.map((c) => ({ name: c.label, max: 100 })),
        axisName: { color: ct.axis, fontSize: 10, lineHeight: 13 },
        splitLine: { lineStyle: { color: ct.grid } },
        splitArea: { areaStyle: { color: [ct.splitAreaA, ct.splitAreaB] } },
      },
      series: [
        {
          type: 'radar',
          data: seriesData,
        },
      ],
    };
  }, [CLASS_META, effectiveClassRadarMode, riderClassProfiles, theme]);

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
      calendar: isCompactViewport
        ? [
            {
              range: [`${seasonYear}-01-01`, `${seasonYear}-06-30`],
              cellSize: ['auto', 13],
              top: 22,
              left: 24,
              right: 8,
              splitLine: { lineStyle: { color: ct.grid, width: 1 } },
              itemStyle: {
                color: theme === 'dark' ? '#162032' : '#f1f5f9',
                borderColor: ct.surface,
                borderWidth: 1.5,
                borderRadius: 2,
              },
              yearLabel: { show: false },
              monthLabel: { color: ct.axis, fontSize: 10, nameMap: 'en', margin: 6 },
              dayLabel: {
                color: ct.axis,
                fontSize: 9,
                firstDay: 1,
                margin: 5,
                nameMap: ['일', '월', '화', '수', '목', '금', '토'],
              },
            },
            {
              range: [`${seasonYear}-07-01`, `${seasonYear}-12-31`],
              cellSize: ['auto', 13],
              top: 142,
              left: 24,
              right: 8,
              splitLine: { lineStyle: { color: ct.grid, width: 1 } },
              itemStyle: {
                color: theme === 'dark' ? '#162032' : '#f1f5f9',
                borderColor: ct.surface,
                borderWidth: 1.5,
                borderRadius: 2,
              },
              yearLabel: { show: false },
              monthLabel: { color: ct.axis, fontSize: 10, nameMap: 'en', margin: 6 },
              dayLabel: {
                color: ct.axis,
                fontSize: 9,
                firstDay: 1,
                margin: 5,
                nameMap: ['일', '월', '화', '수', '목', '금', '토'],
              },
            },
          ]
        : {
            range: [`${seasonYear}-01-01`, `${seasonYear}-12-31`],
            cellSize: ['auto', 16],
            top: 26,
            left: 30,
            right: 10,
            splitLine: { lineStyle: { color: ct.grid, width: 1.5 } },
            itemStyle: {
              color: theme === 'dark' ? '#162032' : '#f1f5f9',
              borderColor: ct.surface,
              borderWidth: 2,
              borderRadius: 3,
            },
            yearLabel: { show: false },
            monthLabel: { color: ct.axis, fontSize: 11, nameMap: 'en' },
            dayLabel: {
              color: ct.axis,
              fontSize: 10,
              firstDay: 1,
              nameMap: ['일', '월', '화', '수', '목', '금', '토'],
            },
          },
      series: isCompactViewport
        ? [
            { type: 'heatmap', coordinateSystem: 'calendar', calendarIndex: 0, data },
            { type: 'heatmap', coordinateSystem: 'calendar', calendarIndex: 1, data },
          ]
        : [{ type: 'heatmap', coordinateSystem: 'calendar', data }],
    };
  }, [activeRiders, calendarScope, isCompactViewport, seasonYear, theme]);

  // Chart 9A: Weekday x GoldenTime Heatmap Matrix (새벽 top -> 주간 -> 야라 bottom)
  const goldenTimeOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const scopeRiders =
      calendarScope === 'crew'
        ? activeRiders
        : activeRiders.filter((r) => r.uid === calendarScope);
    const scopeLabel =
      calendarScope === 'crew' ? '크루 누적' : `${scopeRiders[0]?.name ?? '라이더'} 누적`;
    const agg = Array.from({ length: 7 }, () => [0, 0, 0]);
    for (const r of scopeRiders) {
      for (const [wd, sl, cnt] of r.rhythm.weekdayHourMatrix) {
        if (agg[wd]) agg[wd][sl] += cnt;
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
          return `<strong>${WEEKDAYS[v[0]]}요일 · ${TIME_SLOTS[v[1]]}</strong><br/>${scopeLabel} ${v[2]}회`;
        },
      },
      grid: { left: 46, right: 12, top: 12, bottom: 28 },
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
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: ct.axis, fontSize: 11, fontWeight: 600 },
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
  }, [activeRiders, calendarScope, theme]);

  // Chart 9B: Monthly (1~12월) x GoldenTime Heatmap Matrix (same format as Weekday x Time)
  const monthlyGoldenTimeOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const scopeRiders =
      calendarScope === 'crew'
        ? activeRiders
        : activeRiders.filter((r) => r.uid === calendarScope);
    const scopeLabel =
      calendarScope === 'crew' ? '크루 누적' : `${scopeRiders[0]?.name ?? '라이더'} 누적`;
    const agg = Array.from({ length: 12 }, () => [0, 0, 0]);
    for (const r of scopeRiders) {
      if (r.rhythm.monthlyHourMatrix && r.rhythm.monthlyHourMatrix.length > 0) {
        for (const [m, sl, cnt] of r.rhythm.monthlyHourMatrix) {
          if (agg[m]) agg[m][sl] += cnt;
        }
      }
    }
    const data: [number, number, number][] = [];
    let maxCnt = 1;
    for (let m = 0; m < 12; m++) {
      for (let sl = 0; sl < 3; sl++) {
        data.push([m, sl, agg[m][sl]]);
        if (agg[m][sl] > maxCnt) maxCnt = agg[m][sl];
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
          return `<strong>${MONTHS[v[0]]} · ${TIME_SLOTS[v[1]]}</strong><br/>${scopeLabel} ${v[2]}회`;
        },
      },
      grid: { left: 46, right: 12, top: 12, bottom: 28 },
      xAxis: {
        type: 'category',
        data: MONTHS,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: ct.text, fontSize: 11, fontWeight: 600, interval: 0 },
      },
      yAxis: {
        type: 'category',
        data: TIME_SLOTS,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: ct.axis, fontSize: 11, fontWeight: 600 },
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
            fontSize: 10,
            fontWeight: 700,
          },
          itemStyle: { borderRadius: 5, borderColor: ct.surface, borderWidth: 2 },
        },
      ],
    };
  }, [activeRiders, calendarScope, theme]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Sticky Named Metric Group Tabs (+ Crew Member Chips on Style tab) */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 -mx-3 px-3 sm:-mx-5 sm:px-5 py-2 bg-[var(--bg-page)] space-y-2">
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
                scrollToPageTop();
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

        {/* Sticky Crew Member Chips (Riding Style tab — max 3 including self, self always first) */}
        {subTab === 'style' && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5">
            {activeRiders.map((r) => {
              const selected = selectedUids.includes(r.uid);
              return (
                <RiderChip
                  key={r.uid}
                  label={r.name}
                  color={r.color}
                  selected={selected}
                  isSelf={r.uid === currentUserUid}
                  onClick={() => toggleMember(r.uid)}
                />
              );
            })}
            <span className="num text-[10px] font-semibold text-[var(--text-muted)] px-1.5 whitespace-nowrap shrink-0">
              {selectedRiders.length}/{Math.min(MAX_STYLE_COMPARE, activeRiders.length)}명
            </span>
          </div>
        )}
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

      {/* GROUP: RIDING STYLE */}
      {subTab === 'style' && (
        <div className="space-y-4">
          {/* Chart 5: Monthly / Weekly12 Volume Bar */}
          <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  월별·주별 볼륨 비교
                </h3>
                <MetricInfoButton
                  metricId={
                    barRideEnv !== 'all'
                      ? 'indoorOutdoor'
                      : barMetric === 'elevation'
                        ? 'elevation'
                        : 'distance'
                  }
                  onSelect={onSelectMetricInfo}
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-color)]">
                  {(
                    [
                      { id: 'all', label: '전체' },
                      { id: 'outdoor', label: '야외만' },
                      { id: 'indoor', label: '실내만' },
                    ] as const
                  ).map((env) => (
                    <button
                      key={env.id}
                      type="button"
                      onClick={() => setBarRideEnv(env.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        barRideEnv === env.id
                          ? env.id === 'indoor'
                            ? 'bg-indigo-600 text-white'
                            : env.id === 'outdoor'
                              ? 'bg-[#FC4C02] text-white'
                              : 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {env.label}
                    </button>
                  ))}
                </div>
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
            {barRideEnv !== 'all' && hasMissingIndoorOutdoorData && (
              <p className="text-[11px] text-[var(--text-muted)]">
                ※ 일부 크루원의 실내·야외 세부 기록은 Strava 최신 동기화 후 반영됩니다.
              </p>
            )}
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
                <MetricInfoButton metricId="riderDna" onSelect={onSelectMetricInfo} />
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                크루 최고치=100 기준 정규화 비교 (선택된 {selectedRiders.length}명)
              </p>
              <EChartBox option={dnaRadarOption} height={270} />
            </section>
          </div>

          {/* Chart 7B: Rider Class 6-Axis Radar (동시 보기 / 성향 / 역량) */}
          <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    라이더 클래스 6축 레이더 (
                    {effectiveClassRadarMode === 'both'
                      ? '성향 + 역량'
                      : effectiveClassRadarMode === 'tendency'
                        ? '성향'
                        : '역량'}
                    )
                  </h3>
                  <MetricInfoButton metricId="riderClass" onSelect={onSelectMetricInfo} />
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {effectiveClassRadarMode === 'both'
                    ? '굵은 선=성향(상대적 특화) · 얇은 보색 선=역량(절대 기량)을 내 기록 단독으로 한 그래프에서 비교합니다.'
                    : effectiveClassRadarMode === 'tendency'
                      ? '성향 모드: 6개 클래스 중 어떤 스타일이 상대적으로 가장 강한지 특화 프로필을 보여줍니다.'
                      : '역량 모드: 6개 클래스(클라이머·펀처·올라운더·TT·로드/트랙스프린터)별 절대 기량 점수를 비교합니다.'}
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-color)] self-start">
                {(
                  [
                    { id: 'tendency', label: '성향' },
                    { id: 'ability', label: '역량' },
                    { id: 'both', label: '나만 동시보기' },
                  ] as const
                ).map((mode) => {
                  const isActive = effectiveClassRadarMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        if (mode.id === 'both') {
                          if (selectedUids.length > 1) {
                            prevSelectedBeforeSoloRef.current = [...selectedUids];
                          }
                          const soloUid = currentUserUid || activeRiders[0]?.uid;
                          if (soloUid) {
                            setSelectedUids([soloUid]);
                          }
                          setClassRadarMode('both');
                        } else {
                          if (
                            effectiveClassRadarMode === 'both' &&
                            prevSelectedBeforeSoloRef.current &&
                            prevSelectedBeforeSoloRef.current.length > 1
                          ) {
                            const restored = prevSelectedBeforeSoloRef.current
                              .filter((id) => activeRiders.some((r) => r.uid === id))
                              .slice(0, MAX_STYLE_COMPARE);
                            const withSelf = currentUserUid
                              ? Array.from(new Set([currentUserUid, ...restored])).slice(
                                  0,
                                  MAX_STYLE_COMPARE
                                )
                              : restored;
                            if (withSelf.length > 0) {
                              setSelectedUids(withSelf);
                              try {
                                localStorage.setItem(storageKey, JSON.stringify(withSelf));
                              } catch {
                                // ignore
                              }
                            }
                            prevSelectedBeforeSoloRef.current = null;
                          }
                          setClassRadarMode(mode.id);
                        }
                      }}
                      className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[var(--brand)] text-white'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected riders' detected primary class badges */}
            <div className="flex flex-wrap items-center gap-2">
              {riderClassProfiles.map((p) => (
                <span
                  key={p.rider.uid}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border border-[var(--border-color)] bg-[var(--bg-page)]/70"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: p.rider.color }}
                  />
                  {p.rider.uid === currentUserUid && <MeBadge />}
                  <span className="text-[var(--text-primary)]">{p.rider.name}</span>
                  <span className="text-[var(--brand)]">
                    {p.topClass.emoji} {p.topClass.name} ({p.topClass.key})
                  </span>
                </span>
              ))}
            </div>

            <EChartBox option={classRadarOption} height={300} />
          </section>

          {/* Outdoor vs Indoor (Trainer/Zwift) Crew Share & My 4-Metric Comparison */}
          {(() => {
            const selfRider =
              activeRiders.find((r) => r.uid === currentUserUid) ?? activeRiders[0];
            const selfIo = selfRider ? getRiderIndoorOutdoor(selfRider).io : null;
            const selfIndoorPct = selfIo?.indoorDistanceSharePct ?? 0;
            const selfTotalKm = (selfIo?.outdoor.distanceKm ?? 0) + (selfIo?.indoor.distanceKm ?? 0);
            const selfBadge = getIndoorStyleBadge(selfIndoorPct, selfTotalKm);

            const sortedIoRiders = [...activeRiders].sort((a, b) => {
              const aIo = getRiderIndoorOutdoor(a).io;
              const bIo = getRiderIndoorOutdoor(b).io;
              const aTot = aIo.outdoor.distanceKm + aIo.indoor.distanceKm;
              const bTot = bIo.outdoor.distanceKm + bIo.indoor.distanceKm;
              const aOutPct = aTot > 0 ? aIo.outdoor.distanceKm / aTot : -1;
              const bOutPct = bTot > 0 ? bIo.outdoor.distanceKm / bTot : -1;
              if (bOutPct !== aOutPct) return bOutPct - aOutPct;
              return (b.totals.distanceKm || 0) - (a.totals.distanceKm || 0);
            });

            return (
              <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                        야외 vs 실내(로라·즈위프트) 비중 비교
                      </h3>
                      <MetricInfoButton metricId="indoorOutdoor" onSelect={onSelectMetricInfo} />
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      야외 로드(Ride)와 실내 로라·즈위프트(VirtualRide / trainer) 비중을 크루별로 비교합니다.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold shrink-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FC4C02]/12 text-[#FC4C02]">
                      <span className="w-2 h-2 rounded-full bg-[#FC4C02]" />
                      야외
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                      <span className="w-2 h-2 rounded-full bg-indigo-500" />
                      실내
                    </span>
                  </div>
                </div>

                {hasMissingIndoorOutdoorData && (
                  <p className="text-[11px] text-[var(--text-muted)] rounded-xl bg-[var(--bg-subtle)] px-3 py-2">
                    ※ 일부 크루원의 실내·야외 세부 기록은 Strava 최신 동기화 후 반영됩니다.
                  </p>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Left: Crew 100% Stacked Horizontal Bars */}
                  <div className="lg:col-span-7 space-y-2.5">
                    {sortedIoRiders.map((r) => {
                      const { io } = getRiderIndoorOutdoor(r);
                      const outKm = io.outdoor.distanceKm;
                      const inKm = io.indoor.distanceKm;
                      const totKm = outKm + inKm;
                      const inPct = totKm > 0 ? Math.round((inKm / totKm) * 1000) / 10 : 0;
                      const outPct = totKm > 0 ? Math.round((100 - inPct) * 10) / 10 : 0;
                      const badge = getIndoorStyleBadge(inPct, totKm);
                      const isSelf = r.uid === currentUserUid;

                      return (
                        <div
                          key={r.uid}
                          className={`rounded-xl border px-3 py-2.5 space-y-1.5 ${
                            isSelf
                              ? 'border-[#FC4C02]/45 bg-[var(--brand-soft)]/30'
                              : 'border-[var(--border-color)] bg-[var(--bg-subtle)]/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: r.color }}
                              />
                              {isSelf && <MeBadge />}
                              <span className="font-bold text-[var(--text-primary)] truncate">
                                {r.name}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0 ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                            <span className="num whitespace-nowrap text-[11px] font-bold text-[var(--text-primary)] shrink-0">
                              <span className="text-[#FC4C02]">야외 {outPct.toFixed(0)}%</span>
                              <span className="text-[var(--text-muted)] mx-1">·</span>
                              <span className="text-indigo-600 dark:text-indigo-300">
                                실내 {inPct.toFixed(0)}%
                              </span>
                            </span>
                          </div>

                          <div className="h-2.5 rounded-full bg-[var(--border-color)] overflow-hidden flex">
                            {totKm > 0 ? (
                              <>
                                <div
                                  className="h-full bg-[#FC4C02] transition-all"
                                  style={{ width: `${outPct}%` }}
                                />
                                <div
                                  className="h-full bg-indigo-500 transition-all"
                                  style={{ width: `${inPct}%` }}
                                />
                              </>
                            ) : null}
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] num">
                            <span>
                              야외 {outKm.toLocaleString()}km ({io.outdoor.rides}회)
                            </span>
                            <span>
                              실내 {inKm.toLocaleString()}km ({io.indoor.rides}회)
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Right: My Outdoor vs Indoor 4-Metric Summary Card */}
                  {selfRider && selfIo && (
                    <div className="lg:col-span-5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)]/55 p-3.5 space-y-3 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
                          <MeBadge />
                          <span>내 야외 vs 실내 핵심 4지표</span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${selfBadge.cls}`}
                        >
                          {selfBadge.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {[
                          {
                            label: '누적 거리',
                            outVal: `${selfIo.outdoor.distanceKm.toLocaleString()} km`,
                            inVal: `${selfIo.indoor.distanceKm.toLocaleString()} km`,
                            outNum: selfIo.outdoor.distanceKm,
                            inNum: selfIo.indoor.distanceKm,
                          },
                          {
                            label: '획득고도',
                            outVal: `↑${selfIo.outdoor.elevationM.toLocaleString()} m`,
                            inVal: `↑${selfIo.indoor.elevationM.toLocaleString()} m`,
                            outNum: selfIo.outdoor.elevationM,
                            inNum: selfIo.indoor.elevationM,
                          },
                          {
                            label: '안장시간',
                            outVal: `${selfIo.outdoor.movingTimeH.toFixed(1)} h`,
                            inVal: `${selfIo.indoor.movingTimeH.toFixed(1)} h`,
                            outNum: selfIo.outdoor.movingTimeH,
                            inNum: selfIo.indoor.movingTimeH,
                          },
                          {
                            label: '평균 평속',
                            outVal:
                              selfIo.outdoor.rides > 0
                                ? `${selfIo.outdoor.avgSpeedKmh.toFixed(1)} km/h`
                                : '—',
                            inVal:
                              selfIo.indoor.rides > 0
                                ? `${selfIo.indoor.avgSpeedKmh.toFixed(1)} km/h`
                                : '—',
                            outNum: selfIo.outdoor.avgSpeedKmh,
                            inNum: selfIo.indoor.avgSpeedKmh,
                          },
                        ].map((tile) => {
                          const sum = tile.outNum + tile.inNum;
                          const outShare = sum > 0 ? Math.round((tile.outNum / sum) * 100) : 50;
                          return (
                            <div
                              key={tile.label}
                              className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-2.5 space-y-1.5"
                            >
                              <div className="text-[11px] font-bold text-[var(--text-muted)]">
                                {tile.label}
                              </div>
                              <div className="space-y-0.5 text-xs num">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[10px] font-bold text-[#FC4C02]">야외</span>
                                  <span className="font-extrabold text-[var(--text-primary)]">
                                    {tile.outVal}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                                    실내
                                  </span>
                                  <span className="font-extrabold text-[var(--text-primary)]">
                                    {tile.inVal}
                                  </span>
                                </div>
                              </div>
                              {sum > 0 && (
                                <div className="h-1.5 rounded-full bg-[var(--border-color)] overflow-hidden flex">
                                  <div
                                    className="h-full bg-[#FC4C02]"
                                    style={{ width: `${outShare}%` }}
                                  />
                                  <div
                                    className="h-full bg-indigo-500"
                                    style={{ width: `${100 - outShare}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="text-[11px] text-[var(--text-muted)] flex items-center justify-between pt-1 border-t border-[var(--border-color)] num">
                        <span>횟수 기준 실내 비중</span>
                        <strong className="text-[var(--text-primary)]">
                          실내 {selfIo.indoor.rides}회 / 전체{' '}
                          {selfIo.outdoor.rides + selfIo.indoor.rides}회 (
                          {selfIo.indoorRideSharePct.toFixed(0)}%)
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            );
          })()}

          {/* Riding Style Comparison: 7 Metric Ranking Cards (No Horizontal Scroll) */}
          {(() => {
            const styleCards = [
              {
                key: 'climbingIndex',
                title: '업힐 밀도',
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
                title: '커피 비율 (휴식 비중)',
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
                title: '고도 보정 평속',
                metricId: 'gradeAdjustedSpeed',
                items: [...activeRiders]
                  .sort((a, b) => b.totals.gradeAdjustedSpeedKmh - a.totals.gradeAdjustedSpeedKmh)
                  .map((r) => ({
                    rider: r,
                    value: r.totals.gradeAdjustedSpeedKmh,
                    label: `${r.totals.gradeAdjustedSpeedKmh} km/h`,
                  })),
              },
              {
                key: 'indoorShare',
                title: '실내(로라) 비중',
                metricId: 'indoorOutdoor',
                items: [...activeRiders]
                  .sort(
                    (a, b) =>
                      getRiderIndoorOutdoor(b).io.indoorDistanceSharePct -
                      getRiderIndoorOutdoor(a).io.indoorDistanceSharePct
                  )
                  .map((r) => {
                    const { io } = getRiderIndoorOutdoor(r);
                    return {
                      rider: r,
                      value: io.indoorDistanceSharePct,
                      label: `${io.indoorDistanceSharePct.toFixed(1)}% (${io.indoor.distanceKm.toLocaleString()}km)`,
                    };
                  }),
              },
            ];

            return (
              <section className="space-y-3">
                <div className="flex items-center justify-between px-0.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    라이딩 스타일 지표별 순위 (7개 지표)
                  </h3>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>클릭으로 해설 확인</span>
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
                                    {it.rider.uid === currentUserUid && <MeBadge />}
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
          {/* Wrapper so calendarScope chips stay sticky through Calendar + GoldenTime matrices */}
          <div className="space-y-4">
            <div className="sticky top-[calc(var(--rcl-rhythm-sticky-top)+env(safe-area-inset-top))] z-20 -mx-3 px-3 sm:-mx-5 sm:px-5 py-2 bg-[var(--bg-page)]/95 backdrop-blur-sm border-b border-[var(--border-color)]/60">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
                {activeRiders
                  .filter((r) => r.uid === currentUserUid)
                  .map((r) => (
                    <RiderChip
                      key={r.uid}
                      label={r.name}
                      color={r.color}
                      selected={calendarScope === r.uid}
                      isSelf
                      onClick={() => setCalendarScope(r.uid)}
                    />
                  ))}
                {activeRiders
                  .filter((r) => r.uid !== currentUserUid)
                  .map((r) => (
                    <RiderChip
                      key={r.uid}
                      label={r.name}
                      color={r.color}
                      selected={calendarScope === r.uid}
                      onClick={() => setCalendarScope(r.uid)}
                    />
                  ))}
                <button
                  type="button"
                  onClick={() => setCalendarScope('crew')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    calendarScope === 'crew'
                      ? 'border-transparent bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs'
                      : 'border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--brand)]/50'
                  }`}
                >
                  크루 합산 (정모)
                </button>
              </div>
            </div>

            {/* Chart 8: Season Calendar Heatmap */}
            <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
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
              <div>
                <EChartBox option={calendarOption} height={isCompactViewport ? 248 : 168} />
              </div>
            </section>

            {/* Chart 9A & 9B: Weekday x GoldenTime + Monthly x GoldenTime */}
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

              <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    월별 × 시간대 골든타임 매트릭스
                  </h3>
                  <MetricInfoButton metricId="goldenTime" onSelect={onSelectMetricInfo} />
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  1월~12월 월별 새벽·주간·야라 라이딩 빈도 분포를 한눈에 비교합니다.
                </p>
                <EChartBox option={monthlyGoldenTimeOption} height={210} />
              </section>
            </div>
          </div>

          {/* Chart 9C: Monthly Outdoor vs Indoor Seasonal Transition Stacked Bar */}
          <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    {seasonYear} 월별 야외 vs 실내 계절 전환 리듬
                  </h3>
                  <MetricInfoButton metricId="indoorOutdoor" onSelect={onSelectMetricInfo} />
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  동계·장마철 실내 로라 전환과 봄·가을 야외 라이딩 흐름을 월별 누적 막대로 확인합니다.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-color)] self-start sm:self-auto shrink-0">
                {(
                  [
                    { id: 'distance', label: '거리 (km)' },
                    { id: 'rides', label: '횟수 (회)' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setIoRhythmMetric(m.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      ioRhythmMetric === m.id
                        ? 'bg-[var(--bg-card)] text-[var(--brand)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sticky Scope Selector Chips (Self first, other riders, Crew total rightmost) */}
            <div className="sticky top-[calc(var(--rcl-rhythm-sticky-top)+env(safe-area-inset-top))] z-20 -mx-4 px-4 sm:-mx-5 sm:px-5 py-2 bg-[var(--bg-card)]/95 backdrop-blur-sm border-y border-[var(--border-color)]/60">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
                {activeRiders
                  .filter((r) => r.uid === currentUserUid)
                  .map((r) => (
                    <RiderChip
                      key={r.uid}
                      label={r.name}
                      color={r.color}
                      selected={ioRhythmScope === r.uid}
                      isSelf
                      onClick={() => setIoRhythmScope(r.uid)}
                    />
                  ))}
                {activeRiders
                  .filter((r) => r.uid !== currentUserUid)
                  .map((r) => (
                    <RiderChip
                      key={r.uid}
                      label={r.name}
                      color={r.color}
                      selected={ioRhythmScope === r.uid}
                      onClick={() => setIoRhythmScope(r.uid)}
                    />
                  ))}
                <button
                  type="button"
                  onClick={() => setIoRhythmScope('crew')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    ioRhythmScope === 'crew'
                      ? 'border-transparent bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs'
                      : 'border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--brand)]/50'
                  }`}
                >
                  크루 합산
                </button>
              </div>
            </div>

            {/* Annual Outdoor vs Indoor Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-[#FC4C02]/30 bg-[#FC4C02]/8 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#FC4C02]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FC4C02]" />
                  야외 (Ride)
                </span>
                <span className="num font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                  {ioRhythmMetric === 'distance'
                    ? `${monthlyIndoorOutdoorStats.totalOutdoorKm.toLocaleString()} km (${monthlyIndoorOutdoorStats.outdoorKmPct}%) · ${monthlyIndoorOutdoorStats.totalOutdoorRides}회`
                    : `${monthlyIndoorOutdoorStats.totalOutdoorRides.toLocaleString()}회 (${monthlyIndoorOutdoorStats.outdoorRidesPct}%) · ${monthlyIndoorOutdoorStats.totalOutdoorKm.toLocaleString()}km`}
                </span>
              </div>
              <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-indigo-600 dark:text-indigo-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                  실내 (로라·즈위프트)
                </span>
                <span className="num font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                  {ioRhythmMetric === 'distance'
                    ? `${monthlyIndoorOutdoorStats.totalIndoorKm.toLocaleString()} km (${monthlyIndoorOutdoorStats.indoorKmPct}%) · ${monthlyIndoorOutdoorStats.totalIndoorRides}회`
                    : `${monthlyIndoorOutdoorStats.totalIndoorRides.toLocaleString()}회 (${monthlyIndoorOutdoorStats.indoorRidesPct}%) · ${monthlyIndoorOutdoorStats.totalIndoorKm.toLocaleString()}km`}
                </span>
              </div>
            </div>

            {hasMissingIndoorOutdoorData && (
              <p className="text-[11px] text-[var(--text-muted)]">
                ※ 실내·야외 분리 데이터는 최신 Strava 동기화 완료 후 반영됩니다.
              </p>
            )}

            <EChartBox option={monthlyIndoorOutdoorOption} height={245} />
          </section>

          {/* Eddington Mission Board */}
          {(() => {
            const isPastRhythmSeason = seasonYear < getKstCurrentYear();
            return (
              <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {isPastRhythmSeason
                      ? `${seasonYear} 에딩턴 수(E) 최종 결산`
                      : '에딩턴 수(E) & 다음 E+1 미션 보드'}
                  </h3>
                  <MetricInfoButton metricId="eddington" onSelect={onSelectMetricInfo} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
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
                          {r.uid === currentUserUid && <MeBadge />}
                          <span className="font-bold text-[var(--text-primary)] truncate">{r.name}</span>
                          <span className="num px-2 py-0.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-color)] font-extrabold text-[var(--brand)] shrink-0">
                            E = {r.rhythm.eddingtonE}
                          </span>
                        </div>
                        <span className="num whitespace-nowrap text-[11px] text-[var(--text-secondary)] shrink-0">
                          {isPastRhythmSeason ? (
                            <>하루 {r.rhythm.eddingtonE}km↑ × {r.rhythm.eddingtonE}일 확정</>
                          ) : (
                            <>
                              {r.rhythm.eddingtonE + 1}km↑{' '}
                              <strong className="text-[var(--text-primary)]">
                                {r.rhythm.eddingtonNextDaysNeeded}일
                              </strong>{' '}
                              남음
                            </>
                          )}
                        </span>
                      </div>
                    ))}
                </div>
              </section>
            );
          })()}

          {/* Consistency, Streak, Max Rest Gap, Weekend Index Cards */}
          <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                꾸준함 · 모멘텀 · 공백일 · 주말 편중도 & 시간대 성향
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'consistency', label: '꾸준함' },
                    { id: 'momentum4W', label: '4주 모멘텀' },
                    { id: 'weekendIndex', label: '주말 편중도' },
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[...activeRiders]
                .sort(
                  (a, b) =>
                    (b.rhythm.longestWeeklyStreak || 0) - (a.rhythm.longestWeeklyStreak || 0) ||
                    (b.rhythm.activeDays || 0) - (a.rhythm.activeDays || 0)
                )
                .map((r) => {
                const mom = Number.isFinite(r.rhythm.momentum4W) ? r.rhythm.momentum4W : 0;
                const momBadge =
                  mom >= 1.2
                    ? { icon: '🔥', label: `급상승 ${mom.toFixed(2)}x`, cls: 'bg-[var(--brand-soft)] text-[var(--brand)]' }
                    : mom >= 0.8
                      ? { icon: '✅', label: `안정 ${mom.toFixed(2)}x`, cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' }
                      : { icon: '😴', label: `휴식 ${mom.toFixed(2)}x`, cls: 'bg-slate-500/10 text-[var(--text-muted)]' };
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
                      {r.uid === currentUserUid && <MeBadge />}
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
        </div>
      )}

      {subTab === 'synergy' && (() => {
        const crewTotalKm = activeRiders.reduce((s, r) => s + (r.totals.distanceKm || 0), 0);
        const crewTotalElevM = activeRiders.reduce((s, r) => s + (r.totals.elevationM || 0), 0);
        const sortedByDist = [...activeRiders].sort((a, b) => b.totals.distanceKm - a.totals.distanceKm);
        const todayIso = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

        // Verified co-riding stats (spacetime overlap + coarse start location + athlete_count, fallback to same-day if unsynced)
        const selfRider = activeRiders.find((r) => r.uid === currentUserUid) ?? activeRiders[0];
        const coSummary = computeCrewCoRidingSummary(activeRiders, selfRider?.uid || currentUserUid);
        const allCrewTogetherDays = coSummary.allCrewTogetherCount;
        const myTogetherDays = coSummary.myTogetherCount;
        const myShareOfAllCrewPct = coSummary.myShareOfAllCrewPct;
        const peerCoRides = activeRiders
          .filter((r) => !selfRider || r.uid !== selfRider.uid)
          .map((peer) => {
            const count = coSummary.peerCounts.get(peer.uid) ?? 0;
            const pctOfAllCrew =
              allCrewTogetherDays > 0
                ? Math.min(100, Math.round((count / allCrewTogetherDays) * 100))
                : 0;
            return { peer, count, pctOfAllCrew };
          })
          .sort(
            (a, b) =>
              Number(b.peer.stravaConnected) - Number(a.peer.stravaConnected) ||
              b.count - a.count ||
              b.peer.totals.distanceKm - a.peer.totals.distanceKm
          );

        return (
          <div className="space-y-4">
            {/* 0. '나' 기준 크루원별 합동 라이딩 횟수 & 전체 합동 대비 비율 */}
            <section className="rounded-2xl border border-[#FC4C02]/30 bg-[var(--bg-card)] p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      나와 크루원 합동 라이딩
                    </h3>
                    <MetricInfoButton metricId="coRiding" onSelect={onSelectMetricInfo} />
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {seasonYear} 시즌 기준:{' '}
                    <strong className="text-[var(--text-primary)]">{selfRider?.name ?? '나'}</strong> ·{' '}
                    {coSummary.method === 'spacetime'
                      ? '주행 시각 겹침·출발 위치·그룹 라이딩 신호 정밀 매칭'
                      : '같은 날 라이딩 기준 · 크루원 재동기화 시 정밀 매칭 적용'}
                  </p>
                  {selfRider && !selfRider.stravaConnected && (
                    <p className="text-[11px] text-[#FC4C02] font-medium mt-0.5">
                      Strava를 연동·동기화하면 함께 탄 횟수가 자동으로 집계됩니다.
                    </p>
                  )}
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
                        {!peer.stravaConnected ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border-color)] text-[10px] font-bold whitespace-nowrap shrink-0">
                            Strava 미연동
                          </span>
                        ) : (
                          <span className="num whitespace-nowrap font-bold text-[var(--text-primary)] shrink-0">
                            {count}회{' '}
                            <span className="text-[var(--brand)]">({pctOfAllCrew}%)</span>
                          </span>
                        )}
                      </div>
                      <div className="h-2 rounded-full bg-[var(--border-color)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${peer.stravaConnected ? Math.min(100, pctOfAllCrew) : 0}%`,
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
                    <strong className="num text-[var(--text-primary)]">{Math.round(crewTotalKm).toLocaleString()} km</strong> · 획득고도{' '}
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
            {(() => {
              const isPastSeason = seasonYear < getKstCurrentYear();
              return (
                <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        {seasonYear} 목표 달성률 {isPastSeason ? '(시즌 결산)' : '& 연말 완주 페이스'}
                      </h3>
                      <MetricInfoButton metricId="paceForecast" onSelect={onSelectMetricInfo} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[...activeRiders]
                      .sort((a, b) => {
                        const aGoal = Math.max(1, (a.goalsByYear?.[seasonYear] ?? a.goals2027).distanceKm || 6000);
                        const bGoal = Math.max(1, (b.goalsByYear?.[seasonYear] ?? b.goals2027).distanceKm || 6000);
                        return b.totals.distanceKm / bGoal - a.totals.distanceKm / aGoal;
                      })
                      .map((r) => {
                      const yrGoal = r.goalsByYear?.[seasonYear] ?? r.goals2027;
                      const distGoal = Math.max(1, yrGoal.distanceKm || 6000);
                      const elevGoal = Math.max(1, yrGoal.elevationM || 70000);
                      const distPct = Math.round((r.totals.distanceKm / distGoal) * 100);
                      const elevPct = Math.round((r.totals.elevationM / elevGoal) * 100);
                      const projKm = Math.round(r.totals.projectedYearEndKm || 0);
                      const onTrack = isPastSeason ? r.totals.distanceKm >= distGoal : projKm >= distGoal;
                      return (
                        <div
                          key={r.uid}
                          className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                              {r.uid === currentUserUid && <MeBadge />}
                              <span className="text-sm font-bold text-[var(--text-primary)]">{r.name}</span>
                            </div>
                            <span
                              className={`num whitespace-nowrap text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                onTrack
                                  ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                                  : 'bg-sky-500/10 text-sky-600 dark:text-sky-400'
                              }`}
                            >
                              {isPastSeason
                                ? `시즌 최종 ${Math.round(r.totals.distanceKm).toLocaleString()} km`
                                : `연말 예상 ${projKm.toLocaleString()} km`}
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
              );
            })()}

            {/* 3. 추월 레이더 & 솔로 vs 팩 라이딩 비율 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    추월 레이더 (최근 4주 주간 페이스 기준)
                  </h3>
                  <MetricInfoButton metricId="paceForecast" onSelect={onSelectMetricInfo} />
                </div>
                {seasonYear < getKstCurrentYear() ? (
                  <p className="text-xs text-[var(--text-muted)] py-2">
                    {seasonYear}년은 종료된 시즌입니다. 최종 누적 거리 순위가 확정되었습니다.
                  </p>
                ) : sortedByDist.length < 2 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    크루원이 2명 이상이면 추월 예상 시점을 자동 계산합니다.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {sortedByDist.slice(0, -1).map((leader, idx) => {
                      const chaser = sortedByDist[idx + 1];
                      const fc = computePairwiseOvertake(leader, chaser, todayIso);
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
                              격차 {fc.gapKm.toLocaleString()} km
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                            <span className="num text-[var(--text-muted)]">
                              4주 평균: {leader.name} {Math.round(fc.leaderPace)}km/주 · {chaser.name} {Math.round(fc.chaserPace)}km/주
                            </span>
                            {fc.weeksToOvertake !== null && fc.estDateLabel !== null ? (
                              <span className="num whitespace-nowrap font-bold text-[var(--brand)]">
                                ⚡ 약 {fc.weeksToOvertake.toFixed(1)}주 후 ({fc.estDateLabel}) 추월 예상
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
                  {[...activeRiders]
                    .sort((a, b) => (b.totals.packRideRatioPct || 0) - (a.totals.packRideRatioPct || 0))
                    .map((r) => {
                    const packPct = Math.max(0, Math.min(100, Math.round(r.totals.packRideRatioPct || 0)));
                    const soloPct = 100 - packPct;
                    return (
                      <div key={r.uid} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                            {r.uid === currentUserUid && <MeBadge />}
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
