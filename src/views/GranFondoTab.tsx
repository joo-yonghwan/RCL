import { useEffect, useMemo, useState } from 'react';
import type * as echarts from 'echarts';
import {
  Calendar,
  CheckCircle2,
  Coffee,
  Flag,
  MapPin,
  Plus,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { EChartBox, getChartTheme } from '../components/EChartBox';
import { MeBadge } from '../components/MeBadge';
import { MetricInfoButton } from '../components/MetricInfoModal';
import {
  computeGranFondoReadiness,
  daysBetween,
  formatMinutes,
} from '../data/mock2027Data';
import { getKstTodayIso } from '../utils/kstDate';
import { scrollToPageTop } from '../utils/scrollTop';
import type { GranFondoEvent, RiderProfile, SeasonYear, ThemeMode, UserRole } from '../types';

interface GranFondoTabProps {
  events: GranFondoEvent[];
  selectedEventId: string;
  onSelectEventId: (id: string) => void;
  riders: RiderProfile[];
  allRiders?: RiderProfile[];
  currentUser: RiderProfile;
  currentRole: UserRole;
  seasonYear: SeasonYear;
  theme: ThemeMode;
  onToggleRsvp: (eventId: string, courseId: string) => void;
  onUpdateRsvpCourse: (eventId: string, courseId: string, targetTimeMin: number) => void;
  onAddEvent: (payload: {
    title: string;
    eventDate: string;
    location: string;
    courseName: string;
    distanceKm: number;
    elevationM: number;
    cutoffHours: number;
    isFeatured: boolean;
  }) => void;
  onDeleteEvent?: (id: string) => Promise<void> | void;
  onApproveEvent?: (id: string) => Promise<void> | void;
  onRejectEvent?: (id: string) => Promise<void> | void;
  onSelectMetricInfo: (metricId: string) => void;
}

export function GranFondoTab({
  events,
  selectedEventId,
  onSelectEventId,
  riders,
  allRiders,
  currentUser,
  currentRole,
  seasonYear,
  theme,
  onToggleRsvp,
  onUpdateRsvpCourse,
  onAddEvent,
  onDeleteEvent,
  onApproveEvent,
  onRejectEvent,
  onSelectMetricInfo,
}: GranFondoTabProps) {
  const approvedEvents = useMemo(
    () => events.filter((e) => e.approvalStatus !== 'pending'),
    [events]
  );
  const pendingEvents = useMemo(
    () => events.filter((e) => e.approvalStatus === 'pending'),
    [events]
  );
  const visiblePendingEvents = useMemo(
    () => (currentRole === 'admin' ? pendingEvents : []),
    [currentRole, pendingEvents]
  );

  const event = useMemo(
    () => approvedEvents.find((e) => e.id === selectedEventId) ?? approvedEvents[0],
    [approvedEvents, selectedEventId]
  );

  const todayIso = useMemo(() => getKstTodayIso(), []);

  const dDay = event ? daysBetween(todayIso, event.eventDate) : 0;
  const isCompleted = Boolean(event && dDay < 0);
  const [viewMode, setViewMode] = useState<'readiness' | 'results'>(
    isCompleted ? 'results' : 'readiness'
  );
  const [attendanceScope, setAttendanceScope] = useState<'all' | 'crew'>('all');
  const [showAddModal, setShowAddModal] = useState(false);

  // Sync default mode when switching event
  useEffect(() => {
    setViewMode(isCompleted ? 'results' : 'readiness');
  }, [event?.id, isCompleted]);

  // Add Gran Fondo modal form state (Admin only)
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState(`${seasonYear}-09-18`);
  useEffect(() => {
    setNewDate(`${seasonYear}-09-18`);
  }, [seasonYear]);
  const [newLocation, setNewLocation] = useState('');
  const [newCourseName, setNewCourseName] = useState('그란폰도 (135km)');
  const [newDist, setNewDist] = useState('135');
  const [newElev, setNewElev] = useState('2400');
  const [newCutoff, setNewCutoff] = useState('7.5');
  const [newFeatured, setNewFeatured] = useState(false);

  const myRsvp = event?.rsvps.find((r) => r.uid === currentUser.uid);
  const [targetTimeDraft, setTargetTimeDraft] = useState<string>(
    String(myRsvp?.targetTimeMin ?? 300)
  );
  useEffect(() => {
    setTargetTimeDraft(String(myRsvp?.targetTimeMin ?? 300));
  }, [event?.id, myRsvp?.targetTimeMin]);

  const fullRiderPool = useMemo(
    () =>
      (allRiders && allRiders.length > 0 ? allRiders : riders).filter(
        (r) => r.shareInCrew || r.uid === currentUser.uid
      ),
    [allRiders, riders, currentUser.uid]
  );
  const crewRiderPool = useMemo(
    () => riders.filter((r) => r.shareInCrew || r.uid === currentUser.uid),
    [riders, currentUser.uid]
  );
  const activePool = attendanceScope === 'all' ? fullRiderPool : crewRiderPool;

  const fullPoolIdSet = useMemo(() => new Set(fullRiderPool.map((r) => r.uid)), [fullRiderPool]);
  const crewPoolIdSet = useMemo(() => new Set(crewRiderPool.map((r) => r.uid)), [crewRiderPool]);

  const allAttendingRsvps = useMemo(
    () => (event ? event.rsvps.filter((r) => r.attending && fullPoolIdSet.has(r.uid)) : []),
    [event, fullPoolIdSet]
  );
  const crewAttendingRsvps = useMemo(
    () => (event ? event.rsvps.filter((r) => r.attending && crewPoolIdSet.has(r.uid)) : []),
    [event, crewPoolIdSet]
  );
  const attendingRsvps = attendanceScope === 'all' ? allAttendingRsvps : crewAttendingRsvps;

  // Compute readiness for each attending rider in active scope
  const readinessRows = useMemo(() => {
    if (!event) return [];
    return attendingRsvps
      .map((rsvp) => {
        const rider = activePool.find((r) => r.uid === rsvp.uid);
        const course =
          event.courses.find((c) => c.id === rsvp.courseId) ?? event.courses[0];
        if (!rider || !course) return null;
        const breakdown = computeGranFondoReadiness(
          rider,
          course.distanceKm,
          course.elevationM
        );
        return { rider, rsvp, course, breakdown };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.breakdown.totalScore - a.breakdown.totalScore);
  }, [activePool, attendingRsvps, event]);

  const myReadiness = readinessRows.find((r) => r.rider.uid === currentUser.uid);

  // Chart 3A: Pre-race Readiness Horizontal Bar
  const readinessBarOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const reversed = [...readinessRows].reverse();
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        confine: true,
        backgroundColor: ct.tooltipBg,
        borderColor: ct.tooltipBorder,
        textStyle: { color: ct.tooltipText, fontSize: 12 },
        valueFormatter: (v) => `${v}점 / 100`,
      },
      grid: { left: 62, right: 34, top: 12, bottom: 24 },
      xAxis: {
        type: 'value',
        max: 100,
        axisLabel: { color: ct.axis, fontSize: 11 },
        splitLine: { lineStyle: { color: ct.grid, type: 'dashed' } },
      },
      yAxis: {
        type: 'category',
        data: reversed.map((r) => r.rider.name),
        axisLine: { lineStyle: { color: ct.grid } },
        axisLabel: { color: ct.text, fontSize: 12, fontWeight: 600 },
      },
      series: [
        {
          name: '준비도 점수',
          type: 'bar',
          barWidth: 18,
          data: reversed.map((r) => ({
            value: r.breakdown.totalScore,
            itemStyle: { color: r.rider.color, borderRadius: [0, 8, 8, 0] },
          })),
          label: {
            show: true,
            position: 'right',
            formatter: '{c}점',
            color: ct.text,
            fontSize: 11,
            fontWeight: 700,
          },
        },
      ],
    };
  }, [readinessRows, theme]);

  // Chart 3B: 4-Axis Readiness Radar
  const readinessRadarOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    const top4 = readinessRows.slice(0, 4);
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
          { name: '장거리 내성', max: 100 },
          { name: '업힐 적응', max: 100 },
          { name: '볼륨 일관성', max: 100 },
          { name: '컨디션/폼', max: 100 },
        ],
        axisName: { color: ct.axis, fontSize: 11 },
        splitLine: { lineStyle: { color: ct.grid } },
        splitArea: { areaStyle: { color: [ct.splitAreaA, ct.splitAreaB] } },
      },
      series: [
        {
          type: 'radar',
          data: top4.map((row) => ({
            name: row.rider.name,
            value: [
              row.breakdown.longRideScore,
              row.breakdown.climbScore,
              row.breakdown.volumeScore,
              row.breakdown.conditionScore,
            ],
            lineStyle: { color: row.rider.color, width: 2 },
            itemStyle: { color: row.rider.color },
            areaStyle: { color: row.rider.color, opacity: 0.14 },
          })),
        },
      ],
    };
  }, [readinessRows, theme]);

  // Post-Race Results
  const sortedResults = useMemo(() => {
    if (!event) return [];
    return [...event.results]
      .sort((a, b) => a.movingTimeMin - b.movingTimeMin)
      .map((res) => ({
        res,
        rider: activePool.find((r) => r.uid === res.uid),
      }))
      .filter((x): x is { res: GranFondoEvent['results'][number]; rider: RiderProfile } =>
        Boolean(x.rider)
      );
  }, [activePool, event]);

  // Chart 4: Post-Race Stacked Time (Moving + Rest/Aid) & Avg Speed
  const resultChartOption = useMemo<echarts.EChartsOption>(() => {
    const ct = getChartTheme(theme);
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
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
      grid: { left: 46, right: 46, top: 34, bottom: 56 },
      xAxis: {
        type: 'category',
        data: sortedResults.map((x) => x.rider.name),
        axisLine: { lineStyle: { color: ct.grid } },
        axisLabel: { color: ct.text, fontSize: 12, fontWeight: 600 },
      },
      yAxis: [
        {
          type: 'value',
          name: '시간(분)',
          nameTextStyle: { color: ct.axis, fontSize: 11 },
          axisLabel: { color: ct.axis, fontSize: 11 },
          splitLine: { lineStyle: { color: ct.grid, type: 'dashed' } },
        },
        {
          type: 'value',
          name: '평속(km/h)',
          min: 20,
          nameTextStyle: { color: ct.axis, fontSize: 11 },
          axisLabel: { color: ct.axis, fontSize: 11 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: '순수 안장시간(분)',
          type: 'bar',
          stack: 'time',
          barWidth: 24,
          itemStyle: { color: '#2563EB', borderRadius: [0, 0, 4, 4] },
          data: sortedResults.map((x) => x.res.movingTimeMin),
        },
        {
          name: '보급·휴식시간(분)',
          type: 'bar',
          stack: 'time',
          barWidth: 24,
          itemStyle: { color: '#F59E0B', borderRadius: [6, 6, 0, 0] },
          data: sortedResults.map((x) =>
            Math.max(0, x.res.elapsedTimeMin - x.res.movingTimeMin)
          ),
        },
        {
          name: '평균 평속(km/h)',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.2,
          symbol: 'circle',
          symbolSize: 8,
          itemStyle: { color: '#FC4C02' },
          lineStyle: { color: '#FC4C02', width: 2.5 },
          data: sortedResults.map((x) => x.res.avgSpeedKmh),
        },
      ],
    };
  }, [sortedResults, theme]);

  const specialBadges = useMemo(() => {
    if (sortedResults.length === 0) return [];
    const fastest = sortedResults[0];
    const mostAid = [...sortedResults].sort(
      (a, b) =>
        b.res.elapsedTimeMin - b.res.movingTimeMin - (a.res.elapsedTimeMin - a.res.movingTimeMin)
    )[0];
    const highestKj = [...sortedResults]
      .filter((x) => x.res.kj !== null)
      .sort((a, b) => (b.res.kj ?? 0) - (a.res.kj ?? 0))[0];
    const topPrep = [...sortedResults].sort(
      (a, b) => b.res.readinessSnapshot - a.res.readinessSnapshot
    )[0];

    return [
      {
        icon: Trophy,
        color: 'text-[#FC4C02]',
        title: '팩 리더 (최단 이동)',
        rider: fastest.rider.name,
        detail: `${formatMinutes(fastest.res.movingTimeMin)} · ${fastest.res.avgSpeedKmh} km/h`,
      },
      {
        icon: Coffee,
        color: 'text-amber-500',
        title: '보급소 VIP',
        rider: mostAid.rider.name,
        detail: `보급·휴식 ${Math.max(0, mostAid.res.elapsedTimeMin - mostAid.res.movingTimeMin)}분`,
      },
      ...(highestKj
        ? [
            {
              icon: Zap,
              color: 'text-blue-500',
              title: '강철 엔진 (최고 kJ)',
              rider: highestKj.rider.name,
              detail: `${highestKj.res.kj?.toLocaleString()} kJ · NP ${highestKj.res.npWatts}W`,
            },
          ]
        : []),
      {
        icon: Flag,
        color: 'text-emerald-500',
        title: '준비왕의 증명',
        rider: topPrep.rider.name,
        detail: `준비도 ${topPrep.res.readinessSnapshot}점 → ${formatMinutes(topPrep.res.movingTimeMin)}`,
      },
    ];
  }, [sortedResults]);

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newLocation.trim()) return;
    onAddEvent({
      title: newTitle.trim(),
      eventDate: newDate,
      location: newLocation.trim(),
      courseName: newCourseName.trim() || `그란폰도 (${newDist}km)`,
      distanceKm: Number(newDist) || 120,
      elevationM: Number(newElev) || 2000,
      cutoffHours: Number(newCutoff) || 7,
      isFeatured: newFeatured,
    });
    setNewTitle('');
    setNewLocation('');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 1. Event Selector Chips + Crew Add Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 flex-1">
          {approvedEvents.map((ev) => {
            const diff = daysBetween(todayIso, ev.eventDate);
            const active = ev.id === event?.id;
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectEventId(ev.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                    : 'border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--brand)]/50'
                }`}
              >
                <span>{ev.title}</span>
                <span
                  className={`num px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                    diff < 0
                      ? 'bg-slate-500/15 text-[var(--text-muted)]'
                      : 'bg-[#FC4C02] text-white'
                  }`}
                >
                  {diff < 0 ? '종료' : `D-${diff}`}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {currentRole === 'admin' && onDeleteEvent && event && approvedEvents.length > 1 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`'${event.title}' 대회를 삭제할까요?`)) {
                  onDeleteEvent(event.id);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              대회 삭제
            </button>
          )}
          {currentRole === 'admin' && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              새 대회 추가
            </button>
          )}
        </div>
      </div>

      {/* Pending Approval Gran Fondos (Admin only cleanup for any legacy pending requests) */}
      {visiblePendingEvents.length > 0 && (
        <section className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-extrabold text-amber-800 dark:text-amber-200">
              승인 대기 그란폰도 요청 ({visiblePendingEvents.length}건)
            </h3>
          </div>
          <div className="space-y-2">
            {visiblePendingEvents.map((pe) => {
              const c = pe.courses[0];
              return (
                <div
                  key={pe.id}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-[var(--text-primary)]">{pe.title}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                        승인 대기
                      </span>
                      {pe.createdByName && (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          요청자: {pe.createdByName}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] num">
                      {pe.eventDate} · {pe.location}
                      {c ? ` · ${c.name} (${c.distanceKm}km / ↑${c.elevationM.toLocaleString()}m)` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onApproveEvent?.(pe.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      승인
                    </button>
                    <button
                      type="button"
                      onClick={() => onRejectEvent?.(pe.id)}
                      className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-bold cursor-pointer"
                    >
                      거절
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {!event ? (
        <section className="rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--bg-card)] p-8 sm:p-10 text-center space-y-2">
          <div className="w-11 h-11 mx-auto rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center">
            <Flag className="w-5 h-5" />
          </div>
          <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
            {seasonYear}년 그란폰도 없음
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            {seasonYear}년에 등록된 그란폰도 대회가 없습니다.{' '}
            {currentRole === 'admin'
              ? '상단 연도 버튼을 전환하거나 우측 상단 [새 대회 추가] 버튼으로 대회를 등록해 보세요.'
              : '상단 헤더의 연도 버튼을 전환해 다른 시즌 대회를 확인해 보세요.'}
          </p>
        </section>
      ) : (
        <>
      {/* 2. Selected Event Header + Aligned RSVP Controls + Attendees Roster */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`num px-2.5 py-0.5 rounded-full font-extrabold ${
                  dDay < 0 ? 'bg-slate-500/15 text-[var(--text-secondary)]' : 'bg-[#FC4C02] text-white'
                }`}
              >
                {dDay < 0 ? `종료 (${Math.abs(dDay)}일 전)` : `D-${dDay}`}
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                <Calendar className="w-3.5 h-3.5" />
                {event.eventDate}
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                <MapPin className="w-3.5 h-3.5" />
                {event.location}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[var(--text-primary)]">
              {event.title}
            </h2>
            <div className="flex flex-wrap gap-2 pt-1">
              {event.courses.map((c) => {
                const cleanCourseName = c.name.replace(/\s*\(\d+(?:\.\d+)?km\)\s*$/i, '').trim();
                return (
                  <div
                    key={c.id}
                    className="text-xs px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] num"
                  >
                    <strong className="text-[var(--text-primary)]">{cleanCourseName}</strong> · 거리{' '}
                    {c.distanceKm.toLocaleString()}km · ↑{c.elevationM.toLocaleString()}m · 컷오프{' '}
                    {c.cutoffHours}시간
                  </div>
                );
              })}
            </div>
          </div>

          {/* Aligned My Attendance Control Box */}
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/70 p-3.5 space-y-3 lg:w-[320px] shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold text-[var(--text-secondary)] whitespace-nowrap">
                  내 참석 상태
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap ${
                    myRsvp?.attending
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : myRsvp
                        ? 'bg-slate-500/15 text-[var(--text-muted)]'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {myRsvp?.attending ? '✓ 참석 확정' : myRsvp ? '미참석' : '미응답'}
                </span>
              </div>
              {!isCompleted ? (
                <button
                  type="button"
                  onClick={() =>
                    onToggleRsvp(event.id, myRsvp?.courseId ?? event.courses[0].id)
                  }
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                    myRsvp?.attending
                      ? 'border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400'
                      : 'bg-[#FC4C02] hover:bg-[#e54400] text-white shadow-xs'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {myRsvp?.attending ? '참석 취소' : '참석 신청'}
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-[var(--text-muted)] whitespace-nowrap">
                  종료된 대회
                </span>
              )}
            </div>

            {!isCompleted && myRsvp?.attending && (
              <div className="grid grid-cols-[1fr_110px] gap-2 pt-2.5 border-t border-[var(--border-color)]/80 text-xs">
                <div className="min-w-0">
                  <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                    참가 코스
                  </label>
                  <select
                    aria-label="참가 코스 선택"
                    value={myRsvp.courseId}
                    onChange={(e) =>
                      onUpdateRsvpCourse(event.id, e.target.value, myRsvp.targetTimeMin)
                    }
                    className="w-full h-8 px-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs font-semibold"
                  >
                    {event.courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                    목표 시간 (분)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="number"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      min={60}
                      max={900}
                      step={10}
                      value={targetTimeDraft}
                      onChange={(e) => {
                        setTargetTimeDraft(e.target.value);
                        const parsed = Number(e.target.value);
                        if (Number.isFinite(parsed) && parsed >= 60 && parsed <= 900) {
                          onUpdateRsvpCourse(event.id, myRsvp.courseId, parsed);
                        }
                      }}
                      onBlur={() => {
                        const clamped = Math.min(900, Math.max(60, Number(targetTimeDraft) || 300));
                        setTargetTimeDraft(String(clamped));
                        if (clamped !== myRsvp.targetTimeMin) {
                          onUpdateRsvpCourse(event.id, myRsvp.courseId, clamped);
                        }
                      }}
                      className="num w-full h-8 pl-2 pr-6 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-xs font-bold text-right text-[var(--text-primary)]"
                    />
                    <span className="absolute right-2 text-[11px] text-[var(--text-muted)] pointer-events-none">
                      분
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Attending Crew Roster Strip with Scope Switcher (전체 RCL vs 내 비교 크루) */}
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)]/55 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <Users className="w-3.5 h-3.5 text-[#FC4C02]" />
              <span>참석 크루원</span>
              <span className="num px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-extrabold">
                {attendingRsvps.length}명 / {activePool.length}명
              </span>
            </div>
            <div className="inline-flex rounded-lg bg-[var(--bg-card)] p-0.5 border border-[var(--border-color)] text-[11px]">
              <button
                type="button"
                onClick={() => setAttendanceScope('all')}
                className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  attendanceScope === 'all'
                    ? 'bg-[#FC4C02] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                전체 RCL ({allAttendingRsvps.length})
              </button>
              <button
                type="button"
                onClick={() => setAttendanceScope('crew')}
                className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  attendanceScope === 'crew'
                    ? 'bg-[#FC4C02] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                내 크루 ({crewAttendingRsvps.length})
              </button>
            </div>
          </div>

          {attendingRsvps.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              {attendanceScope === 'crew' && allAttendingRsvps.length > 0
                ? `내 크루 중 참석자는 없지만, 전체 RCL에서는 ${allAttendingRsvps.length}명이 참석 예정입니다.`
                : '아직 참석 신청한 크루원이 없습니다. 위 [참석 신청] 버튼으로 첫 참가자가 되어보세요!'}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {attendingRsvps.map((rv) => {
                const rider = activePool.find((r) => r.uid === rv.uid);
                if (!rider) return null;
                const course = event.courses.find((c) => c.id === rv.courseId) ?? event.courses[0];
                const courseShort = course ? course.name.split(' ')[0] : '';
                const isSelf = rider.uid === currentUser.uid;
                return (
                  <span
                    key={rider.uid}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border ${
                      isSelf
                        ? 'border-[#FC4C02]/50 bg-[var(--brand-soft)] font-bold text-[var(--text-primary)]'
                        : 'border-[var(--border-color)] bg-[var(--bg-card)] font-semibold text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: rider.color }}
                    />
                    {isSelf && <MeBadge />}
                    <span>{rider.name}</span>
                    {courseShort && (
                      <span className="text-[10px] font-medium text-[var(--text-muted)]">
                        · {courseShort}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Mode Switcher: Pre-Race Readiness vs Post-Race Results */}
        <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--border-color)]">
          <button
            type="button"
            onClick={() => {
              setViewMode('readiness');
              scrollToPageTop();
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              viewMode === 'readiness'
                ? 'bg-[var(--brand)] text-white'
                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            대회 전 · 준비상태 비교
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('results');
              scrollToPageTop();
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              viewMode === 'results'
                ? 'bg-[var(--brand)] text-white'
                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            대회 후 · 결과 비교 {event.results.length > 0 ? `(${event.results.length}명)` : '(예정)'}
          </button>
        </div>
      </section>

      {/* 3A. PRE-RACE READINESS MODE */}
      {viewMode === 'readiness' && (
        <div className="space-y-4">
          {myReadiness && (
            <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    내 준비상태 체크 ({myReadiness.course.name})
                  </h3>
                  <MetricInfoButton metricId="granFondoReadiness" onSelect={onSelectMetricInfo} />
                </div>
                <span className="num text-lg font-extrabold text-[var(--brand)]">
                  {myReadiness.breakdown.totalScore}점 / 100
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {[
                  { label: '장거리 내성 (30%)', val: myReadiness.breakdown.longRideScore, sub: `최근 8주 최장 ${currentUser.sensor.recent8WLongestKm}km` },
                  { label: '업힐 적응도 (30%)', val: myReadiness.breakdown.climbScore, sub: `최근 8주 최대 ↑${currentUser.sensor.recent8WMaxElevM.toLocaleString()}m` },
                  { label: '볼륨 일관성 (20%)', val: myReadiness.breakdown.volumeScore, sub: `주간 평균 ${currentUser.sensor.recent8WAvgWeeklyKm}km` },
                  { label: '컨디션·테이퍼 (20%)', val: myReadiness.breakdown.conditionScore, sub: currentUser.sensor.currentCtl ? `CTL ${currentUser.sensor.currentCtl} · TSB ${currentUser.sensor.currentTsb}` : `4주 모멘텀 ${currentUser.rhythm.momentum4W}x` },
                ].map((axis) => (
                  <div
                    key={axis.label}
                    className="rounded-xl bg-[var(--bg-subtle)] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--text-secondary)]">{axis.label}</span>
                      <span className="num font-extrabold text-[var(--text-primary)]">{axis.val}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--border-color)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#FC4C02]"
                        style={{ width: `${axis.val}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">{axis.sub}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-[var(--brand-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)]">
                💡 <strong>보완 가이드:</strong> {myReadiness.breakdown.advice}
              </div>
            </section>
          )}

          {readinessRows.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center text-sm text-[var(--text-muted)]">
              아직 참석 신청한 크루원이 없습니다. 상단의 &ldquo;참석 신청&rdquo;을 눌러 첫 번째 참가자가 되어보세요!
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-2">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    참석 크루원 준비도 종합 순위
                  </h3>
                  <MetricInfoButton metricId="granFondoReadiness" onSelect={onSelectMetricInfo} />
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  선택한 코스(거리·고도) 대비 최근 8주 훈련 데이터 기반 자동 채점
                </p>
                <EChartBox option={readinessBarOption} height={260} />
              </div>

              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-2">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  4축 준비 밸런스 비교 (상위 4명)
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  장거리 · 업힐 · 볼륨 · 컨디션 중 각자의 강점과 보완 영역 비교
                </p>
                <EChartBox option={readinessRadarOption} height={260} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3B. POST-RACE RESULTS MODE */}
      {viewMode === 'results' && (
        <div className="space-y-4">
          {sortedResults.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center space-y-2">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {isCompleted
                  ? `종료된 대회입니다 (${event.eventDate}) · 아직 매칭된 완주 기록이 없습니다`
                  : `아직 대회가 진행되지 않았습니다 (${event.eventDate} 개최 예정)`}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {isCompleted
                  ? '참가 크루원이 설정에서 Strava 동기화를 실행하면 대회 당일 라이딩 기록이 자동 매칭되어 완주 결과가 표시됩니다.'
                  : '대회 종료 후 Strava를 동기화하면 당일 라이딩 기록이 자동 매칭되어 크루원별 완주시간·보급시간·파워/심박 결과가 비교됩니다.'}
              </p>
            </div>
          ) : (
            <>
              {/* Special Post-Race Badges */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {specialBadges.map((b) => {
                  const Icon = b.icon;
                  return (
                    <div
                      key={b.title}
                      className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3.5 space-y-1"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)]">
                        <Icon className={`w-3.5 h-3.5 ${b.color}`} />
                        <span>{b.title}</span>
                      </div>
                      <div className="text-base font-extrabold text-[var(--text-primary)]">
                        {b.rider}
                      </div>
                      <div className="num text-[11px] text-[var(--text-secondary)]">{b.detail}</div>
                    </div>
                  );
                })}
              </div>

              {/* Chart 4: Stacked Time + Avg Speed */}
              <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-2">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    완주시간 (순수 이동 vs 보급·휴식) & 평균 평속 비교
                  </h3>
                  <MetricInfoButton metricId="coffeeRatio" onSelect={onSelectMetricInfo} />
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  안장시간이 비슷해도 보급소 체류시간에 따라 전체 경과시간이 달라집니다
                </p>
                <EChartBox option={resultChartOption} height={280} />
              </section>

              {/* Detailed Result Table */}
              <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--border-color)] flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    참석 크루원 상세 결과표
                  </h3>
                  <span className="text-[11px] text-[var(--text-muted)]">가로 스크롤 지원</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">순위</th>
                        <th className="py-2.5 px-3 font-semibold">라이더</th>
                        <th className="py-2.5 px-3 font-semibold text-right">안장시간</th>
                        <th className="py-2.5 px-3 font-semibold text-right">경과(보급)</th>
                        <th className="py-2.5 px-3 font-semibold text-right">평속</th>
                        <th className="py-2.5 px-3 font-semibold text-right">NP / IF</th>
                        <th className="py-2.5 px-3 font-semibold text-right">일량(kJ)</th>
                        <th className="py-2.5 px-3 font-semibold text-right">심박 / EF</th>
                        <th className="py-2.5 px-3 font-semibold text-right">사전준비도</th>
                        <th className="py-2.5 px-3 font-semibold">기록 기기</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-color)]">
                      {sortedResults.map(({ res, rider }, idx) => (
                        <tr key={rider.uid} className="hover:bg-[var(--bg-subtle)]/40">
                          <td className="py-2.5 px-3 font-bold num">
                            {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}`}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-[var(--text-primary)] whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="inline-block w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: rider.color }}
                              />
                              {rider.uid === currentUser.uid && <MeBadge />}
                              <span>{rider.name}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right num font-bold text-[var(--text-primary)]">
                            {formatMinutes(res.movingTimeMin)}
                          </td>
                          <td className="py-2.5 px-3 text-right num text-[var(--text-secondary)]">
                            {formatMinutes(res.elapsedTimeMin)} (+{Math.max(0, res.elapsedTimeMin - res.movingTimeMin)}분)
                          </td>
                          <td className="py-2.5 px-3 text-right num font-semibold">
                            {res.avgSpeedKmh.toFixed(1)} km/h
                          </td>
                          <td className="py-2.5 px-3 text-right num text-[var(--text-secondary)]">
                            {res.npWatts ? `${res.npWatts}W (${res.ifVal?.toFixed(2)})` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right num text-[var(--text-secondary)]">
                            {res.kj ? `${res.kj.toLocaleString()} kJ` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right num text-[var(--text-secondary)]">
                            {res.avgHr
                              ? `${res.avgHr}bpm${res.ef ? ` · ${res.ef.toFixed(2)}` : ''}`
                              : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right num font-bold text-emerald-600 dark:text-emerald-400">
                            {res.readinessSnapshot}점
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                            {res.deviceName}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

        </>
      )}

      {/* Admin Only: Add New Gran Fondo Modal */}
      {showAddModal && currentRole === 'admin' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={() => setShowAddModal(false)}
        >
          <form
            onSubmit={handleCreateEvent}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] p-5 safe-bottom shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
                  크루장 전용
                </span>
                <h3 className="text-base font-bold text-[var(--text-primary)] mt-1">
                  새 그란폰도 대회 추가
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">대회명</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="예: 무주 그란폰도 2027"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">개최일</label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">장소</label>
                  <input
                    type="text"
                    required
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="예: 전북 무주군"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">대표 코스명</label>
                <input
                  type="text"
                  required
                  value={newCourseName}
                  onChange={(e) => setNewCourseName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">거리(km)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    min={20}
                    max={400}
                    value={newDist}
                    onChange={(e) => setNewDist(e.target.value)}
                    className="num w-full px-2.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">고도(m)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    min={100}
                    max={8000}
                    value={newElev}
                    onChange={(e) => setNewElev(e.target.value)}
                    className="num w-full px-2.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">컷오프(h)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step={0.5}
                    min={2}
                    max={24}
                    value={newCutoff}
                    onChange={(e) => setNewCutoff(e.target.value)}
                    className="num w-full px-2.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-color)] text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newFeatured}
                  onChange={(e) => setNewFeatured(e.target.checked)}
                  className="rounded accent-[#FC4C02]"
                />
                <span className="text-[var(--text-secondary)]">
                  오버뷰 상단 대표 D-Day 대회로 설정
                </span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#FC4C02] hover:bg-[#e54400] text-white text-sm font-bold cursor-pointer"
            >
              그란폰도 등록하기
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
