import { useMemo, useState } from 'react';
import type * as echarts from 'echarts';
import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Info,
  Mountain,
  Route,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { EChartBox, getChartTheme } from '../components/EChartBox';
import { MeBadge } from '../components/MeBadge';
import { MetricInfoButton } from '../components/MetricInfoModal';
import { RiderChip } from '../components/RiderChip';
import {
  computePaceOvertakeAlerts,
  daysBetween,
} from '../data/mock2027Data';
import { computeGoalAttainmentForecast } from '../utils/goalProbability';
import type { GranFondoEvent, RiderProfile, SeasonYear, ThemeMode } from '../types';

const OVERVIEW_SEASONS: SeasonYear[] = [2025, 2026, 2027];

interface OverviewTabProps {
  riders: RiderProfile[];
  allRiders?: RiderProfile[];
  currentUser: RiderProfile;
  granFondos: GranFondoEvent[];
  seasonYear: SeasonYear;
  onChangeSeasonYear: (year: SeasonYear) => void;
  theme: ThemeMode;
  onSelectMetricInfo: (metricId: string) => void;
  onToggleRsvp: (eventId: string, courseId: string) => void;
  onGoToGranFondo: (eventId: string) => void;
}

export function OverviewTab({
  riders,
  allRiders,
  currentUser,
  granFondos,
  seasonYear,
  onChangeSeasonYear,
  theme,
  onSelectMetricInfo,
  onToggleRsvp,
  onGoToGranFondo,
}: OverviewTabProps) {
  // Overview shows only Strava-connected crew members (always keeping self first)
  const activeRiders = useMemo(() => {
    const filtered = riders.filter(
      (r) => (r.shareInCrew && r.stravaConnected) || r.uid === currentUser.uid
    );
    return [...filtered].sort((a, b) =>
      a.uid === currentUser.uid ? -1 : b.uid === currentUser.uid ? 1 : 0
    );
  }, [riders, currentUser.uid]);
  const attendancePool = useMemo(() => (allRiders && allRiders.length > 0 ? allRiders : riders), [allRiders, riders]);
  const [raceMetric, setRaceMetric] = useState<'distance' | 'elevation' | 'adjusted'>('distance');
  const [raceGranularity, setRaceGranularity] = useState<'weekly' | 'monthly'>('weekly');
  const [hiddenUids, setHiddenUids] = useState<string[]>([]);

  const todayIso = useMemo(() => {
    const kst = new Date(Date.now() + 9 * 3600 * 1000);
    return kst.toISOString().slice(0, 10);
  }, []);

  // Featured upcoming Gran Fondo
  const featuredEvent = useMemo(() => {
    const upcoming = granFondos
      .filter((e) => daysBetween(todayIso, e.eventDate) >= 0)
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
    return upcoming.find((e) => e.isFeatured) ?? upcoming[0] ?? granFondos[0];
  }, [granFondos, todayIso]);

  const featuredDDay = featuredEvent ? daysBetween(todayIso, featuredEvent.eventDate) : 0;
  const featuredMyRsvp = featuredEvent?.rsvps.find((r) => r.uid === currentUser.uid);
  const attendancePoolIds = useMemo(() => new Set(attendancePool.map((r) => r.uid)), [attendancePool]);
  const featuredAttendees = featuredEvent
    ? featuredEvent.rsvps.filter((r) => r.attending && attendancePoolIds.has(r.uid))
    : [];

  const currentCalendarYear = useMemo(() => new Date().getFullYear(), []);
  const isCompletedSeason = seasonYear < currentCalendarYear;

  // My annual goal & year-end attainment probability
  const myGoalForecasts = useMemo(() => {
    const yrGoal = currentUser.goalsByYear?.[seasonYear] ?? currentUser.goals2027;
    const distGoal = Math.max(100, Math.round(yrGoal.distanceKm || 6000));
    const elevGoal = Math.max(100, Math.round(yrGoal.elevationM || 70000));
    return {
      dist: computeGoalAttainmentForecast(currentUser.totals.distanceKm, distGoal, seasonYear),
      elev: computeGoalAttainmentForecast(currentUser.totals.elevationM, elevGoal, seasonYear),
    };
  }, [
    currentUser.goals2027,
    currentUser.goalsByYear,
    currentUser.totals.distanceKm,
    currentUser.totals.elevationM,
    seasonYear,
  ]);

  // Team aggregate KPIs
  const teamTotals = useMemo(() => {
    const dist = activeRiders.reduce((s, r) => s + r.totals.distanceKm, 0);
    const elev = activeRiders.reduce((s, r) => s + r.totals.elevationM, 0);
    const hours = activeRiders.reduce((s, r) => s + r.totals.movingTimeH, 0);
    const rides = activeRiders.reduce((s, r) => s + r.totals.rides, 0);
    return {
      dist: Math.round(dist),
      elev: Math.round(elev),
      hours: Math.round(hours),
      rides,
    };
  }, [activeRiders]);

  const myTotals = useMemo(() => {
    const rawDist = currentUser.totals.distanceKm || 0;
    const rawElev = currentUser.totals.elevationM || 0;
    const dist = Math.round(rawDist);
    const elev = Math.round(rawElev);
    const hours = Math.round(currentUser.totals.movingTimeH);
    const rides = currentUser.totals.rides;
    const pct = (mine: number, total: number) =>
      total > 0 ? Math.round((mine / total) * 100) : 0;
    return {
      dist,
      elev,
      hours,
      rides,
      distShare: pct(dist, teamTotals.dist),
      elevShare: pct(elev, teamTotals.elev),
      hoursShare: pct(hours, teamTotals.hours),
      ridesShare: pct(rides, teamTotals.rides),
      seoulBusan: (rawDist / 400).toFixed(1),
      crossCountry: (rawDist / 633).toFixed(1),
      namsan: Math.round(rawElev / 262),
      everest: (rawElev / 8848).toFixed(1),
    };
  }, [currentUser, teamTotals]);

  const overtakeAlerts = useMemo(
    () => (isCompletedSeason ? [] : computePaceOvertakeAlerts(activeRiders, todayIso, currentUser.uid)),
    [activeRiders, isCompletedSeason, todayIso]
  );

  const toggleSeriesUid = (uid: string) => {
    setHiddenUids((prev) =>
      prev.includes(uid)
        ? prev.filter((id) => id !== uid)
        : prev.length < activeRiders.length - 1
          ? [...prev, uid]
          : prev
    );
  };

  // Chart 1: 2027 Cumulative Race Line Chart
  const raceChartOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const visible = activeRiders.filter((r) => !hiddenUids.includes(r.uid));
    const unit = raceMetric === 'elevation' ? 'm' : raceMetric === 'adjusted' ? 'km eq' : 'km';

    let xLabels: string[] = [];
    const series: echarts.SeriesOption[] = [];

    if (raceGranularity === 'weekly') {
      xLabels = activeRiders[0]?.weekly.map((w) => w.dateLabel) ?? [];
      for (const r of visible) {
        series.push({
          name: r.name,
          type: 'line',
          smooth: 0.25,
          symbol: 'circle',
          symbolSize: 5,
          showSymbol: false,
          lineStyle: { width: r.uid === currentUser.uid ? 3 : 2, color: r.color },
          itemStyle: { color: r.color },
          data: r.weekly.map((w) =>
            raceMetric === 'distance'
              ? w.cumDistanceKm
              : raceMetric === 'elevation'
                ? w.cumElevationM
                : w.cumAdjustedDistanceKm
          ),
        });
      }
    } else {
      const months = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      xLabels = months.map((m) => `${m + 1}월`);
      for (const r of visible) {
        let acc = 0;
        const data = months.map((m) => {
          const mb = r.monthly[m];
          const add =
            raceMetric === 'distance'
              ? mb.distanceKm
              : raceMetric === 'elevation'
                ? mb.elevationM
                : mb.adjustedDistanceKm;
          acc += add;
          return Math.round(acc);
        });
        series.push({
          name: r.name,
          type: 'line',
          smooth: 0.2,
          symbol: 'circle',
          symbolSize: 7,
          lineStyle: { width: r.uid === currentUser.uid ? 3 : 2, color: r.color },
          itemStyle: { color: r.color },
          data,
        });
      }
    }

    return {
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: ct.tooltipBg,
        borderColor: ct.tooltipBorder,
        textStyle: { color: ct.tooltipText, fontSize: 12 },
        valueFormatter: (val) => `${Number(val).toLocaleString()} ${unit}`,
      },
      grid: { left: 48, right: 16, top: 18, bottom: 28 },
      xAxis: {
        type: 'category',
        data: xLabels,
        axisLine: { lineStyle: { color: ct.grid } },
        axisLabel: { color: ct.axis, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLabel: {
          color: ct.axis,
          fontSize: 11,
          formatter: (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)),
        },
        splitLine: { lineStyle: { color: ct.grid, type: 'dashed' } },
      },
      series,
    };
  }, [activeRiders, currentUser.uid, hiddenUids, raceGranularity, raceMetric, seasonYear, theme]);

  // 7-Category Multi-Crown Leaderboard
  const leaderboards = useMemo(() => {
    const sortBy = (fn: (r: RiderProfile) => number) =>
      [...activeRiders].sort((a, b) => fn(b) - fn(a));

    const efRiders = activeRiders.filter((r) => r.sensor.efGrowthPct !== null);

    return [
      {
        id: 'lb-dist',
        metricId: 'distance',
        title: '거리왕',
        subtitle: `${seasonYear} 누적 주행거리`,
        badge: 'KM',
        entries: sortBy((r) => r.totals.distanceKm).slice(0, 10).map((r) => ({
          rider: r,
          value: `${r.totals.distanceKm.toLocaleString()} km`,
        })),
      },
      {
        id: 'lb-elev',
        metricId: 'elevation',
        title: '업힐왕',
        subtitle: `${seasonYear} 누적 획득고도`,
        badge: 'ELEV',
        entries: sortBy((r) => r.totals.elevationM).slice(0, 10).map((r) => ({
          rider: r,
          value: `${r.totals.elevationM.toLocaleString()} m`,
        })),
      },
      {
        id: 'lb-adj',
        metricId: 'adjustedDistance',
        title: '종합볼륨왕',
        subtitle: '업힐 보정 거리 순위',
        badge: 'EQ',
        entries: sortBy((r) => r.totals.adjustedDistanceKm).slice(0, 10).map((r) => ({
          rider: r,
          value: `${r.totals.adjustedDistanceKm.toLocaleString()} km`,
        })),
      },
      {
        id: 'lb-eddington',
        metricId: 'eddington',
        title: '에딩턴(E)왕',
        subtitle: 'E km 이상을 E일 달성',
        badge: 'E-NUM',
        entries: sortBy((r) => r.rhythm.eddingtonE).slice(0, 10).map((r) => ({
          rider: r,
          value: `E = ${r.rhythm.eddingtonE}`,
        })),
      },
      {
        id: 'lb-consist',
        metricId: 'consistency',
        title: '꾸준함왕',
        subtitle: `${seasonYear} 라이딩 출석일수`,
        badge: 'DAYS',
        entries: sortBy((r) => r.rhythm.activeDays).slice(0, 10).map((r) => ({
          rider: r,
          value: `${r.rhythm.activeDays}일 (${r.rhythm.longestWeeklyStreak}주 연속)`,
        })),
      },
      {
        id: 'lb-century',
        metricId: 'avgVolumeAndCentury',
        title: '그란폰도왕',
        subtitle: '100km↑ 장거리 · 최장기록',
        badge: '100K+',
        entries: sortBy(
          (r) => r.totals.centuryRideCount * 1000 + r.totals.longestRideKm
        )
          .slice(0, 10)
          .map((r) => ({
            rider: r,
            value: `${r.totals.centuryRideCount}회 (최장 ${r.totals.longestRideKm}km)`,
          })),
      },
      {
        id: 'lb-mip',
        metricId: 'efPower',
        title: '엔진 성장 MIP',
        subtitle: '유산소 효율(EF) 상승률',
        badge: 'MIP',
        entries: [...efRiders]
          .sort((a, b) => (b.sensor.efGrowthPct ?? -99) - (a.sensor.efGrowthPct ?? -99))
          .slice(0, 10)
          .map((r) => {
            const g = r.sensor.efGrowthPct ?? 0;
            return {
              rider: r,
              value: `${g > 0 ? '+' : g < 0 ? '-' : ''}${Math.abs(g).toFixed(1)}%`,
            };
          }),
      },
    ];
  }, [activeRiders, seasonYear]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 0. Season Year Switcher Bar (Overview Top — 2025 / 2026 / 2027) */}
      <section className="rounded-2xl border border-[#FC4C02]/30 bg-[var(--bg-card)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-snug">
            {(() => {
              const curYr = Math.min(2027, Math.max(2025, currentCalendarYear)) as SeasonYear;
              const otherYrs = `${OVERVIEW_SEASONS.filter((y) => y !== curYr)
                .map((y) => String(y).slice(-2))
                .join('~')}년`;
              return seasonYear === curYr ? (
                <>
                  지금은 <strong className="text-[var(--text-primary)]">{curYr}년</strong>입니다.{' '}
                  <strong className="text-[var(--brand)]">{otherYrs}</strong> 기록도 확인해 보세요!{' '}
                  <span className="text-[var(--text-muted)]">
                    (다른 메뉴에서는 상단 헤더의 연도 버튼을 눌러 전환할 수 있어요)
                  </span>
                </>
              ) : (
                <>
                  지금은 <strong className="text-[var(--brand)]">{seasonYear}년</strong> 기록을 보고 있습니다.{' '}
                  <span className="text-[var(--text-muted)]">
                    (다른 메뉴에서도 상단 헤더의 연도 버튼을 눌러 전환할 수 있어요)
                  </span>
                </>
              );
            })()}
          </p>
        </div>
        <div
          role="tablist"
          aria-label="시즌 연도 전환"
          className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-color)] self-stretch sm:self-auto shrink-0"
        >
          {OVERVIEW_SEASONS.map((yr) => {
            const active = yr === seasonYear;
            return (
              <button
                key={yr}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeSeasonYear(yr)}
                className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-extrabold num whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-[#FC4C02] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {yr}년
              </button>
            );
          })}
        </div>
      </section>

      {/* 0.5. My Annual Goal & Dec 31 Attainment Probability Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Target className="w-4 h-4 text-[#FC4C02] shrink-0" />
            <MeBadge />
            <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
              {seasonYear} 연간 목표 & {isCompletedSeason ? '최종 성공 여부' : '성공 가능성'}
            </h3>
            <MetricInfoButton metricId="goalProbability" onSelect={onSelectMetricInfo} />
          </div>
          <span className="num text-[11px] font-semibold text-[var(--text-muted)] whitespace-nowrap">
            {myGoalForecasts.dist.status === 'completed'
              ? `${seasonYear} 시즌 최종 결산`
              : myGoalForecasts.dist.status === 'upcoming'
                ? '시즌 시작 전'
                : `1월 1일~오늘 (${myGoalForecasts.dist.elapsedDays}/${myGoalForecasts.dist.totalDays}일)`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              {
                key: 'dist',
                label: '목표 거리',
                unit: 'km',
                prefix: '',
                barColor: '#FC4C02',
                fc: myGoalForecasts.dist,
              },
              {
                key: 'elev',
                label: '목표 획득고도',
                unit: 'm',
                prefix: '↑',
                barColor: '#2563EB',
                fc: myGoalForecasts.elev,
              },
            ] as const
          ).map(({ key, label, unit, prefix, barColor, fc }) => {
            const prob = fc.probabilityPct;
            const isCompleted = fc.status === 'completed';
            const achieved = fc.actual >= fc.goal;
            const probTone = isCompleted
              ? achieved
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-color)]'
              : prob === null || prob === 0
                ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-color)]'
                : prob >= 75
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : prob >= 45
                    ? 'bg-[#FC4C02]/12 text-[#FC4C02] border-[#FC4C02]/30'
                    : 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30';
            return (
              <div
                key={key}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {label}
                    </div>
                    <div className="num text-base sm:text-lg font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                      {prefix}
                      {fc.goal.toLocaleString()}{' '}
                      <span className="text-xs font-semibold text-[var(--text-muted)]">{unit}</span>
                    </div>
                  </div>
                  {isCompleted ? (
                    <div
                      data-goal-result
                      aria-label={`${achieved ? '성공' : '실패'} ${fc.achievedPct}%`}
                      className="flex flex-col items-end gap-1 shrink-0"
                    >
                      <div className="flex items-center gap-2">
                        <div className="flex items-baseline gap-1.5">
                          <span
                            className={`text-base sm:text-lg font-black leading-none tracking-tight whitespace-nowrap ${
                              achieved
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {achieved ? '성공' : '실패'}
                          </span>
                          <span
                            data-goal-pct
                            className={`num text-[11px] font-bold leading-none px-1.5 py-0.5 rounded-md whitespace-nowrap ${
                              achieved
                                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-500/12 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {fc.achievedPct}%
                          </span>
                        </div>
                        {achieved ? (
                          <svg
                            data-goal-face="smile"
                            viewBox="0 0 44 44"
                            aria-hidden="true"
                            className="w-10 h-10 sm:w-11 sm:h-11 shrink-0"
                          >
                            <defs>
                              <radialGradient id={`rcl-smile-bg-${key}`} cx="34%" cy="28%" r="72%">
                                <stop offset="0%" stopColor="#FEF9C3" />
                                <stop offset="45%" stopColor="#FDE047" />
                                <stop offset="100%" stopColor="#F59E0B" />
                              </radialGradient>
                              <radialGradient id={`rcl-smile-blush-${key}`} cx="50%" cy="50%" r="50%">
                                <stop offset="0%" stopColor="#FB7185" stopOpacity="0.65" />
                                <stop offset="100%" stopColor="#FB7185" stopOpacity="0" />
                              </radialGradient>
                              <filter id={`rcl-smile-shadow-${key}`} x="-20%" y="-20%" width="140%" height="140%">
                                <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#D97706" floodOpacity="0.28" />
                              </filter>
                            </defs>
                            <g filter={`url(#rcl-smile-shadow-${key})`}>
                              <circle cx="22" cy="21" r="17.5" fill={`url(#rcl-smile-bg-${key})`} />
                            </g>
                            <ellipse cx="16.5" cy="10.5" rx="6.5" ry="3.2" fill="#FFFFFF" opacity="0.45" transform="rotate(-18 16.5 10.5)" />
                            <ellipse cx="12.5" cy="24" rx="4.2" ry="2.8" fill={`url(#rcl-smile-blush-${key})`} />
                            <ellipse cx="31.5" cy="24" rx="4.2" ry="2.8" fill={`url(#rcl-smile-blush-${key})`} />
                            <path d="M12.8 19.2 C13.8 15.8 17.2 15.8 18.2 19.2" fill="none" stroke="#451A03" strokeWidth="2.4" strokeLinecap="round" />
                            <path d="M25.8 19.2 C26.8 15.8 30.2 15.8 31.2 19.2" fill="none" stroke="#451A03" strokeWidth="2.4" strokeLinecap="round" />
                            <path d="M15.2 24.4 Q22 30.6 28.8 24.4" fill="none" stroke="#451A03" strokeWidth="2.4" strokeLinecap="round" />
                          </svg>
                        ) : (
                          <svg
                            data-goal-face="cry"
                            viewBox="0 0 44 44"
                            aria-hidden="true"
                            className="w-10 h-10 sm:w-11 sm:h-11 shrink-0"
                          >
                            <defs>
                              <radialGradient id={`rcl-cry-bg-${key}`} cx="35%" cy="26%" r="74%">
                                <stop offset="0%" stopColor="#EFF6FF" />
                                <stop offset="50%" stopColor="#BFDBFE" />
                                <stop offset="100%" stopColor="#60A5FA" />
                              </radialGradient>
                              <linearGradient id={`rcl-tear-${key}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#7DD3FC" />
                                <stop offset="100%" stopColor="#0284C7" />
                              </linearGradient>
                              <filter id={`rcl-cry-shadow-${key}`} x="-20%" y="-20%" width="140%" height="140%">
                                <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#2563EB" floodOpacity="0.24" />
                              </filter>
                            </defs>
                            <g filter={`url(#rcl-cry-shadow-${key})`}>
                              <circle cx="22" cy="21" r="17.5" fill={`url(#rcl-cry-bg-${key})`} />
                            </g>
                            <ellipse cx="16.5" cy="10.5" rx="6.5" ry="3" fill="#FFFFFF" opacity="0.52" transform="rotate(-18 16.5 10.5)" />
                            <path d="M12.5 16.8 L16.8 15.2" fill="none" stroke="#1E3A8A" strokeWidth="1.9" strokeLinecap="round" opacity="0.7" />
                            <path d="M31.5 16.8 L27.2 15.2" fill="none" stroke="#1E3A8A" strokeWidth="1.9" strokeLinecap="round" opacity="0.7" />
                            <ellipse cx="16" cy="20.4" rx="2.1" ry="2.5" fill="#1E293B" />
                            <circle cx="15.3" cy="19.5" r="0.75" fill="#FFFFFF" />
                            <ellipse cx="28" cy="20.4" rx="2.1" ry="2.5" fill="#1E293B" />
                            <circle cx="27.3" cy="19.5" r="0.75" fill="#FFFFFF" />
                            <path d="M13.2 22.8 C11.8 25.4 11.4 27.6 13.4 28.2 C15.4 27.6 14.8 25.4 13.2 22.8 Z" fill={`url(#rcl-tear-${key})`} />
                            <circle cx="12.9" cy="25.8" r="0.65" fill="#FFFFFF" opacity="0.85" />
                            <path d="M17 28.4 Q22 24.4 27 28.4" fill="none" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
                          </svg>
                        )}
                      </div>
                      <span className="text-[10px] sm:text-[11px] font-medium text-[var(--text-muted)] opacity-65 leading-tight text-right">
                        {achieved ? '내년에는 더 높은 목표로' : '괜찮아, 이만큼도 충분해'}
                      </span>
                    </div>
                  ) : (
                    <div
                      className={`rounded-xl border px-2.5 py-1 text-right shrink-0 ${probTone}`}
                    >
                      <div className="text-[10px] font-bold leading-tight opacity-85">
                        {`${seasonYear}년 성공 가능성`}
                      </div>
                      <div className="num text-base sm:text-lg font-black leading-tight whitespace-nowrap">
                        {prob === null
                          ? '—'
                          : prob === 0
                            ? '알수없음'
                            : `${prob}%`}
                      </div>
                    </div>
                  )}
                </div>

                <div className="h-2 rounded-full bg-[var(--border-color)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, fc.achievedPct)}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)] num">
                  <span>
                    {isCompleted ? '최종 실적' : '현재 실적'}{' '}
                    <strong className="text-[var(--text-primary)]">
                      {prefix}
                      {fc.actual.toLocaleString()} {unit}
                    </strong>{' '}
                    ({fc.achievedPct}%)
                  </span>
                  {!isCompleted && (
                    <span>
                      {fc.status === 'upcoming'
                        ? '시작 대기'
                        : `보정 연말 예상 ${prefix}${fc.smoothedProjected.toLocaleString()} ${unit}`}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 1. Upcoming Gran Fondo D-Day & One-Tap RSVP Banner */}
      {featuredEvent && (
        <section className="rounded-2xl border border-[#FC4C02]/30 bg-gradient-to-br from-[#FC4C02]/10 via-[var(--bg-card)] to-[var(--bg-card)] p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="num inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FC4C02] text-white text-xs font-extrabold">
                  {featuredDDay > 0 ? `D-${featuredDDay}` : featuredDDay === 0 ? 'D-DAY' : '종료'}
                </span>
                <span className="text-xs font-semibold text-[var(--brand)]">
                  {featuredDDay < 0 ? '시즌 대표 그란폰도' : '다가오는 대표 그란폰도'}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  {featuredEvent.eventDate} · {featuredEvent.location}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[var(--text-primary)] tracking-tight">
                {featuredEvent.title}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                {featuredEvent.courses.map((c) => (
                  <span
                    key={c.id}
                    className="num px-2 py-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)]"
                  >
                    {c.name} · ↑{c.elevationM.toLocaleString()}m
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              {/* Attendees avatar stack */}
              <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-color)]">
                <div className="flex items-center gap-1">
                  {featuredAttendees.slice(0, 5).map((rsvp) => {
                    const rider = attendancePool.find((r) => r.uid === rsvp.uid);
                    if (!rider) return null;
                    return rider.stravaAvatarUrl ? (
                      <img
                        key={rider.uid}
                        src={rider.stravaAvatarUrl}
                        alt={rider.name}
                        title={`${rider.name} 참석`}
                        style={{ borderColor: rider.color }}
                        className="w-7 h-7 rounded-full object-cover border-2 shadow-xs shrink-0 bg-[var(--bg-subtle)]"
                      />
                    ) : (
                      <span
                        key={rider.uid}
                        title={`${rider.name} 참석`}
                        style={{ backgroundColor: rider.color }}
                        className="w-7 h-7 rounded-full text-[10px] font-bold text-white flex items-center justify-center shadow-xs shrink-0"
                      >
                        {rider.initials}
                      </span>
                    );
                  })}
                  {featuredAttendees.length > 5 && (
                    <span className="num w-7 h-7 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-color)] text-[10px] font-extrabold text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                      +{featuredAttendees.length - 5}
                    </span>
                  )}
                </div>
                <div className="text-xs">
                  <div className="font-bold text-[var(--text-primary)] num">
                    {featuredAttendees.length}명 참석 확정
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    전체 {attendancePool.length}명 중
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {featuredDDay < 0 ? (
                  featuredMyRsvp?.attending && (
                    <span className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold whitespace-nowrap">
                      <CheckCircle2 className="w-4 h-4" />
                      참석 완료
                    </span>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleRsvp(
                        featuredEvent.id,
                        featuredMyRsvp?.courseId ?? featuredEvent.courses[0].id
                      )
                    }
                    className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      featuredMyRsvp?.attending
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                        : 'bg-[var(--text-primary)] hover:opacity-90 text-[var(--bg-card)] shadow-sm'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {featuredMyRsvp?.attending ? '참석 확정됨 (취소)' : '나 참석할래요!'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onGoToGranFondo(featuredEvent.id)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-xs font-extrabold shadow-md shadow-[#FC4C02]/30 transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>{featuredDDay < 0 ? '결과 보기' : '준비도 보기'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. Self-First KPI Cards + Crew Totals & Responsive Milestones */}
      <section className="space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Route className="w-3.5 h-3.5 text-[#FC4C02] shrink-0" />
                <span className="truncate">누적 거리</span>
              </span>
              <MetricInfoButton metricId="distance" onSelect={onSelectMetricInfo} />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <MeBadge />
              <div className="num text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                {myTotals.dist.toLocaleString()}{' '}
                <span className="text-xs font-semibold text-[var(--text-muted)]">km</span>
              </div>
            </div>
            <div className="mt-1.5 inline-flex flex-col items-start gap-0.5 px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-[11px] font-bold text-[var(--text-secondary)]">
              <span className="text-[10px] font-semibold text-[var(--text-muted)] leading-tight">내 크루 총 합산</span>
              <div className="flex items-center gap-1 leading-tight">
                <span className="num text-[var(--text-primary)]">
                  {teamTotals.dist.toLocaleString()} km
                </span>
                <span className="num text-[10px] font-semibold text-[var(--brand)]">
                  ({myTotals.distShare}%)
                </span>
              </div>
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-1.5 leading-snug flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-1.5 gap-y-0.5">
              <span>
                서울↔부산 <strong className="num text-[var(--text-secondary)]">{myTotals.seoulBusan}회</strong>
              </span>
              <span className="hidden sm:inline">·</span>
              <span>
                국토종주 <strong className="num text-[var(--text-secondary)]">{myTotals.crossCountry}회</strong>
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Mountain className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span className="truncate">획득고도</span>
              </span>
              <MetricInfoButton metricId="elevation" onSelect={onSelectMetricInfo} />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <MeBadge />
              <div className="num text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                {myTotals.elev.toLocaleString()}{' '}
                <span className="text-xs font-semibold text-[var(--text-muted)]">m</span>
              </div>
            </div>
            <div className="mt-1.5 inline-flex flex-col items-start gap-0.5 px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-[11px] font-bold text-[var(--text-secondary)]">
              <span className="text-[10px] font-semibold text-[var(--text-muted)] leading-tight">내 크루 총 합산</span>
              <div className="flex items-center gap-1 leading-tight">
                <span className="num text-[var(--text-primary)]">
                  {teamTotals.elev.toLocaleString()} m
                </span>
                <span className="num text-[10px] font-semibold text-[var(--brand)]">
                  ({myTotals.elevShare}%)
                </span>
              </div>
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-1.5 leading-snug flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-1.5 gap-y-0.5">
              <span>
                남산 <strong className="num text-[var(--text-secondary)]">{myTotals.namsan}회</strong>
              </span>
              <span className="hidden sm:inline">·</span>
              <span>
                에베레스트 <strong className="num text-[var(--text-secondary)]">{myTotals.everest}회</strong>
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="truncate">총 안장시간</span>
              </span>
              <MetricInfoButton metricId="movingTime" onSelect={onSelectMetricInfo} />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <MeBadge />
              <div className="num text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                {myTotals.hours.toLocaleString()}{' '}
                <span className="text-xs font-semibold text-[var(--text-muted)]">시간</span>
              </div>
            </div>
            <div className="mt-1.5 inline-flex flex-col items-start gap-0.5 px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-[11px] font-bold text-[var(--text-secondary)]">
              <span className="text-[10px] font-semibold text-[var(--text-muted)] leading-tight">내 크루 총 합산</span>
              <div className="flex items-center gap-1 leading-tight">
                <span className="num text-[var(--text-primary)]">
                  {teamTotals.hours.toLocaleString()} 시간
                </span>
                <span className="num text-[10px] font-semibold text-[var(--brand)]">
                  ({myTotals.hoursShare}%)
                </span>
              </div>
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-1.5 leading-snug">
              안장 위 순수 페달링 합산 ({activeRiders.length}명)
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">총 라이딩 횟수</span>
              </span>
              <MetricInfoButton metricId="consistency" onSelect={onSelectMetricInfo} />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <MeBadge />
              <div className="num text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                {myTotals.rides.toLocaleString()}{' '}
                <span className="text-xs font-semibold text-[var(--text-muted)]">회</span>
              </div>
            </div>
            <div className="mt-1.5 inline-flex flex-col items-start gap-0.5 px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-[11px] font-bold text-[var(--text-secondary)]">
              <span className="text-[10px] font-semibold text-[var(--text-muted)] leading-tight">내 크루 총 합산</span>
              <div className="flex items-center gap-1 leading-tight">
                <span className="num text-[var(--text-primary)]">
                  {teamTotals.rides.toLocaleString()} 회
                </span>
                <span className="num text-[10px] font-semibold text-[var(--brand)]">
                  ({myTotals.ridesShare}%)
                </span>
              </div>
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-1.5 leading-snug">
              로드 + 실내 통합
              <br />
              {seasonYear} 시즌 기준
            </div>
          </div>
        </div>
      </section>

      {/* 3. Chart 1: 2027 Cumulative Race Line Chart */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                {seasonYear} 누적 레이스 시계열 곡선
              </h3>
              <MetricInfoButton
                metricId={
                  raceMetric === 'distance'
                    ? 'distance'
                    : raceMetric === 'elevation'
                      ? 'elevation'
                      : 'adjustedDistance'
                }
                onSelect={onSelectMetricInfo}
              />
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              1월 1일부터 현재까지 크루원들의 누적 추이를 비교합니다 (크루원 칩을 눌러 표시 전환)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-color)]">
              {(
                [
                  { id: 'distance', label: '거리' },
                  { id: 'elevation', label: '획득고도' },
                  { id: 'adjusted', label: '업힐보정' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setRaceMetric(m.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    raceMetric === m.id
                      ? 'bg-[var(--bg-card)] text-[var(--brand)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-color)]">
              {(
                [
                  { id: 'weekly', label: '주간' },
                  { id: 'monthly', label: '월간' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setRaceGranularity(g.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    raceGranularity === g.id
                      ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Member filter chips (unified RiderChip tone & manner, always self-first) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5">
          {activeRiders.map((r) => {
            const isSelf = r.uid === currentUser.uid;
            const isHidden = !isSelf && hiddenUids.includes(r.uid);
            return (
              <RiderChip
                key={r.uid}
                label={r.name}
                color={r.color}
                selected={!isHidden}
                isSelf={isSelf}
                muted={isHidden}
                title={isSelf ? '나는 항상 기본 표시됩니다' : undefined}
                onClick={() => {
                  if (!isSelf) toggleSeriesUid(r.uid);
                }}
              />
            );
          })}
        </div>

        <EChartBox option={raceChartOption} height={275} />
      </section>

      {/* 4. Pace Overtake Radar + 4W Momentum Badges */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-[#FC4C02]" />
              <h3 className="text-sm font-bold text-[var(--text-primary)]">추월 레이더 (Pace Forecast)</h3>
              <MetricInfoButton metricId="paceForecast" onSelect={onSelectMetricInfo} />
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">최근 4주 페이스 기준</span>
          </div>

          {isCompletedSeason ? (
            <p className="text-xs text-[var(--text-muted)] py-3">
              {seasonYear}년은 종료된 시즌입니다. 최종 누적 거리 순위가 확정되었습니다.
            </p>
          ) : overtakeAlerts.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-3">
              현재 4주 페이스 기준 26주 내 순위 변동 예정이 없습니다.
            </p>
          ) : (
            <div className="space-y-2">
              {overtakeAlerts.map((a) => (
                <div
                  key={`${a.chaser.uid}-${a.target.uid}`}
                  className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="leading-relaxed">
                    <strong style={{ color: a.chaser.color }}>{a.chaser.name}</strong>님이 현재 페이스 유지 시{' '}
                    <strong className="text-[var(--text-primary)]">
                      약 {a.weeksToOvertake.toFixed(1)}주 후 ({a.estDateLabel})
                    </strong>에{' '}
                    <strong style={{ color: a.target.color }}>{a.target.name}</strong>님 추월 예상
                  </div>
                  <span className="num px-2 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-color)] text-[11px] font-bold text-[var(--text-secondary)] shrink-0">
                    -{a.gapKm}km
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-bold text-[var(--text-primary)]">최근 4주 폼 모멘텀</h3>
              <MetricInfoButton metricId="momentum4W" onSelect={onSelectMetricInfo} />
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">시즌 평균 대비 배수</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {activeRiders.map((r) => {
              const m = r.rhythm.momentum4W;
              const status =
                m >= 1.2
                  ? { icon: '🔥', label: '급상승', cls: 'text-[#FC4C02] bg-[#FC4C02]/10' }
                  : m >= 0.8
                    ? { icon: '✅', label: '안정', cls: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' }
                    : { icon: '😴', label: '휴식', cls: 'text-slate-500 bg-slate-500/10' };
              return (
                <div
                  key={r.uid}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-2.5 flex items-center justify-between gap-1.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-xs font-bold text-[var(--text-primary)] min-w-0">
                      {r.uid === currentUser.uid && <MeBadge />}
                      <span className="truncate">{r.name}</span>
                    </div>
                    <div className="num text-[11px] text-[var(--text-muted)]">{m.toFixed(2)}x</div>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold whitespace-nowrap ${status.cls}`}>
                    {status.icon} {status.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Chart 2: 7-Crown Leaderboard Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[#FC4C02]" />
            <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
              {seasonYear} 다관왕 리더보드 (7개 부문)
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>눌러서 지표 해설 확인</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {leaderboards.map((lb) => (
            <div
              key={lb.id}
              className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[var(--brand-soft)] text-[var(--brand)]">
                      {lb.badge}
                    </span>
                    <h4 className="text-sm font-bold text-[var(--text-primary)]">{lb.title}</h4>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{lb.subtitle}</p>
                </div>
                <MetricInfoButton metricId={lb.metricId} onSelect={onSelectMetricInfo} />
              </div>

              <div className="space-y-1.5">
                {lb.entries.map((entry, idx) => (
                  <div
                    key={entry.rider.uid}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs ${
                      entry.rider.uid === currentUser.uid
                        ? 'bg-[var(--brand-soft)]/70 font-bold'
                        : 'bg-[var(--bg-subtle)]/60'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`num inline-flex items-center justify-center w-5 h-5 rounded-md text-[11px] font-extrabold shrink-0 ${
                          idx === 0
                            ? 'bg-[#FC4C02] text-white'
                            : idx === 1
                              ? 'bg-slate-600 text-white dark:bg-slate-300 dark:text-slate-900'
                              : idx === 2
                                ? 'bg-amber-600/85 text-white'
                                : 'bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border-color)]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: entry.rider.color }}
                      />
                      {entry.rider.uid === currentUser.uid && <MeBadge />}
                      <span className="truncate text-[var(--text-primary)]">
                        {entry.rider.name}
                      </span>
                    </div>
                    <span className="num whitespace-nowrap text-[11px] font-bold text-[var(--text-primary)] shrink-0">
                      {entry.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
