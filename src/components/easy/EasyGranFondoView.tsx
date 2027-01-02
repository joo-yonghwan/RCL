import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Flag,
  MapPin,
  Minus,
  Plus,
  Trophy,
  Users,
} from 'lucide-react';
import { computeGranFondoReadiness, daysBetween, formatMinutes } from '../../data/mock2027Data';
import { getKstTodayIso } from '../../utils/kstDate';
import type { TrafficLightStatus } from '../../utils/humanInsight';
import { EasyCircularGauge } from './EasyCharts';
import { MeBadge } from '../MeBadge';
import { MetricInfoButton } from '../MetricInfoModal';
import type { GranFondoEvent, RiderProfile, SeasonYear } from '../../types';

function cleanCourseName(name: string): string {
  return name.replace(/\s*\(\d+(?:\.\d+)?km\)\s*$/i, '').trim();
}

interface EasyGranFondoViewProps {
  events: GranFondoEvent[];
  selectedEventId: string;
  onSelectEventId: (id: string) => void;
  riders: RiderProfile[];
  allRiders?: RiderProfile[];
  currentUser: RiderProfile;
  seasonYear: SeasonYear;
  onToggleRsvp: (eventId: string, courseId: string) => void;
  onUpdateRsvpCourse: (eventId: string, courseId: string, targetTimeMin: number) => void;
  onSwitchToDetailed: () => void;
  onSelectMetricInfo?: (metricId: string) => void;
}

const TARGET_PRESETS_MIN = [270, 300, 330, 360, 420];

export function EasyGranFondoView({
  events,
  selectedEventId,
  onSelectEventId,
  riders,
  allRiders,
  currentUser,
  seasonYear,
  onToggleRsvp,
  onUpdateRsvpCourse,
  onSwitchToDetailed,
  onSelectMetricInfo,
}: EasyGranFondoViewProps) {
  const [crewScope, setCrewScope] = useState<'all' | 'crew'>('all');

  const approvedEvents = useMemo(
    () => events.filter((e) => e.approvalStatus !== 'pending'),
    [events]
  );

  const event = useMemo(
    () => approvedEvents.find((e) => e.id === selectedEventId) ?? approvedEvents[0] ?? null,
    [approvedEvents, selectedEventId]
  );

  const todayIso = useMemo(() => getKstTodayIso(), []);

  const riderPool = useMemo(() => {
    if (crewScope === 'crew') return riders;
    return allRiders && allRiders.length > 0 ? allRiders : riders;
  }, [allRiders, crewScope, riders]);

  const riderByUid = useMemo(() => new Map(riderPool.map((r) => [r.uid, r])), [riderPool]);

  const myReadiness = useMemo(() => {
    if (!event) return null;
    const myRsvpRow = event.rsvps.find((r) => r.uid === currentUser.uid);
    const course =
      event.courses.find((c) => c.id === myRsvpRow?.courseId) ?? event.courses[0];
    if (!course) return null;
    return computeGranFondoReadiness(currentUser, course.distanceKm, course.elevationM);
  }, [currentUser, event]);

  if (!event) {
    return (
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 text-center space-y-3">
        <div className="text-3xl">🏁</div>
        <h2 className="text-base font-extrabold text-[var(--text-primary)]">
          {seasonYear}년 등록된 대회가 아직 없어요
        </h2>
        <p className="text-xs text-[var(--text-muted)]">
          상세 보기에서 새 그란폰도 대회를 등록하거나 다른 시즌을 확인해 보세요.
        </p>
        <button
          type="button"
          onClick={onSwitchToDetailed}
          className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-extrabold cursor-pointer"
        >
          <span>상세 대회 관리 열기</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </section>
    );
  }

  const dDay = daysBetween(todayIso, event.eventDate);
  const isFinished = dDay < 0;
  const myRsvp = event.rsvps.find((r) => r.uid === currentUser.uid);
  const isAttending = Boolean(myRsvp?.attending);
  const defaultCourse = event.courses[0];
  const selectedCourse =
    event.courses.find((c) => c.id === myRsvp?.courseId) ?? defaultCourse;
  const targetTimeMin = myRsvp?.targetTimeMin ?? 300;

  const attendees = event.rsvps
    .filter((r) => r.attending && riderByUid.has(r.uid))
    .map((r) => ({ rsvp: r, rider: riderByUid.get(r.uid)! }));

  const myResult = event.results.find((res) => res.uid === currentUser.uid) ?? null;
  const allResults = event.results
    .filter((res) => riderByUid.has(res.uid))
    .map((res) => ({ res, rider: riderByUid.get(res.uid)! }))
    .sort((a, b) => a.res.movingTimeMin - b.res.movingTimeMin);

  return (
    <div className="space-y-4">
      {/* Event Switcher Pills (if multiple events) */}
      {approvedEvents.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {approvedEvents.map((ev) => {
            const active = ev.id === event.id;
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectEventId(ev.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#FC4C02] text-white border-[#FC4C02]'
                    : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[var(--brand)]'
                }`}
              >
                {ev.title}
              </button>
            );
          })}
        </div>
      )}

      {/* 0. Primary Readiness Traffic Light Card (matching Home Goal Traffic Light UI) */}
      {!isFinished && myReadiness && selectedCourse && (() => {
        const readinessStatus: TrafficLightStatus =
          myReadiness.totalScore >= 80
            ? { emoji: '🟢', label: '출전 준비 완료', tone: 'emerald' }
            : myReadiness.totalScore >= 55
              ? { emoji: '🟡', label: '순조로운 준비', tone: 'amber' }
              : myReadiness.totalScore >= 30
                ? { emoji: '🔵', label: '체력 쌓기 중', tone: 'sky' }
                : { emoji: '🌱', label: '이제 시작', tone: 'slate' };
        const ringColor =
          myReadiness.totalScore >= 80
            ? '#10B981'
            : myReadiness.totalScore >= 55
              ? '#F59E0B'
              : '#FC4C02';
        return (
          <section className="rounded-2xl border border-[#FC4C02]/35 bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                    🏁 내 대회 준비도
                  </h2>
                  {onSelectMetricInfo && (
                    <MetricInfoButton metricId="granFondoReadiness" onSelect={onSelectMetricInfo} />
                  )}
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {event.title} · {cleanCourseName(selectedCourse.name)} 기준 현재 준비 상태예요
                </p>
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

            <EasyCircularGauge
              pct={myReadiness.totalScore}
              color={ringColor}
              label={`${cleanCourseName(selectedCourse.name)} 준비 점수`}
              valueText={`${myReadiness.totalScore}점 / 100점`}
              goalText="100점"
              centerText={`${myReadiness.totalScore}점`}
              probabilityText={`${selectedCourse.distanceKm}km · ↑${selectedCourse.elevationM.toLocaleString()}m`}
              status={readinessStatus}
            />

            <div className="rounded-xl bg-[var(--brand-soft)]/70 border border-[#FC4C02]/25 px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)]">
              💡 {myReadiness.advice}
            </div>
          </section>
        );
      })()}

      {/* 1. Large D-Day Countdown Hero Card */}
      <section className="rounded-2xl border border-[#FC4C02]/35 bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`num px-3 py-1 rounded-full text-xs sm:text-sm font-black whitespace-nowrap ${
                  dDay === 0
                    ? 'bg-rose-600 text-white'
                    : dDay > 0
                      ? 'bg-[#FC4C02] text-white'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {dDay === 0 ? '🔥 D-DAY' : dDay > 0 ? `🏁 D-${dDay}` : '🏆 대회 완료'}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap ${
                  isAttending
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {isAttending ? '✓ 내 상태: 참가 확정' : '내 상태: 미응답'}
              </span>
            </div>

            <h2 className="text-lg sm:text-xl font-black text-[var(--text-primary)] leading-tight">
              {event.title}
            </h2>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1 num">
                <Calendar className="w-3.5 h-3.5 text-[#FC4C02]" />
                <span>{event.eventDate}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#FC4C02]" />
                <span>{event.location}</span>
              </span>
              {selectedCourse && (
                <span className="inline-flex items-center gap-1 num font-semibold text-[var(--text-primary)]">
                  <Flag className="w-3.5 h-3.5 text-[#FC4C02]" />
                  <span>
                    {cleanCourseName(selectedCourse.name)} · {selectedCourse.distanceKm}km · ↑
                    {selectedCourse.elevationM.toLocaleString()}m
                  </span>
                </span>
              )}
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

        {/* Completed Race Celebration Card */}
        {isFinished && (myResult || allResults.length > 0) && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
              <div>
                <div className="text-sm font-black text-[var(--text-primary)]">
                  {myResult
                    ? `🎉 완주 축하합니다! ${formatMinutes(myResult.movingTimeMin)}에 골인했어요!`
                    : `👏 ${crewScope === 'crew' ? '내 크루원' : '크루원'} ${allResults.length}명이 멋지게 완주한 대회예요!`}
                </div>
                {myResult && (
                  <div className="num text-xs text-[var(--text-secondary)] mt-0.5">
                    주행 {myResult.distanceKm}km · 획득고도 ↑{myResult.elevationM.toLocaleString()}m · 평속 {myResult.avgSpeedKmh.toFixed(1)}km/h
                  </div>
                )}
              </div>
            </div>

            {allResults.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {allResults.map(({ res, rider }) => (
                  <div
                    key={res.uid}
                    className="rounded-xl bg-[var(--bg-card)]/90 border border-[var(--border-color)] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] font-extrabold text-white shrink-0"
                        style={{ backgroundColor: rider.color }}
                      >
                        {rider.initials}
                      </span>
                      <span className="font-bold text-[var(--text-primary)] truncate">
                        {rider.name}
                      </span>
                      {rider.uid === currentUser.uid && <MeBadge />}
                    </div>
                    <span className="num font-extrabold text-[var(--brand)] whitespace-nowrap">
                      {formatMinutes(res.movingTimeMin)} ({res.avgSpeedKmh.toFixed(1)}km/h)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* My One-Click RSVP & Target Time Controls */}
        {!isFinished && selectedCourse && (
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[var(--text-primary)]">
                {isAttending
                  ? '🙌 참가 확정 완료! 코스나 목표 완주 시간을 골라보세요.'
                  : '이 대회에 함께 나가시나요? 버튼 한 번으로 참가 신청하세요!'}
              </div>
              <button
                type="button"
                onClick={() => onToggleRsvp(event.id, selectedCourse.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                  isAttending
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-[#FC4C02] hover:bg-[#e54400] text-white'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isAttending ? '참가 확정됨 (취소하려면 클릭)' : '원클릭 참가 확정하기'}</span>
              </button>
            </div>

            {isAttending && (
              <div className="space-y-2.5 pt-2 border-t border-[var(--border-color)]/70">
                {event.courses.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-[var(--text-muted)] mr-1">코스:</span>
                    {event.courses.map((c) => {
                      const active = c.id === selectedCourse.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onUpdateRsvpCourse(event.id, c.id, targetTimeMin)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                            active
                              ? 'bg-[#FC4C02] text-white'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {cleanCourseName(c.name)} ({c.distanceKm}km)
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-bold text-[var(--text-secondary)]">
                      <Clock className="w-3.5 h-3.5 text-[#FC4C02]" />
                      <span>내 목표 완주 시간</span>
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateRsvpCourse(
                            event.id,
                            selectedCourse.id,
                            Math.max(60, targetTimeMin - 15)
                          )
                        }
                        aria-label="15분 단축"
                        className="w-7 h-7 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="num text-sm font-black text-[var(--brand)] min-w-[74px] text-center whitespace-nowrap">
                        {formatMinutes(targetTimeMin)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateRsvpCourse(
                            event.id,
                            selectedCourse.id,
                            Math.min(900, targetTimeMin + 15)
                          )
                        }
                        aria-label="15분 추가"
                        className="w-7 h-7 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {TARGET_PRESETS_MIN.map((preset) => {
                      const active = targetTimeMin === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => onUpdateRsvpCourse(event.id, selectedCourse.id, preset)}
                          className={`num px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            active
                              ? 'bg-[#FC4C02] text-white'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {formatMinutes(preset)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Attending Crew Avatar List Card (with 전체 RCL / 내 크루 Scope Switcher) */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#FC4C02]" />
            <h3 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
              참가 크루원 ({attendees.length}명)
            </h3>
          </div>

          <div
            role="tablist"
            aria-label="참가자 표시 범위"
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-color)]"
          >
            {(
              [
                { id: 'all', label: '전체 RCL' },
                { id: 'crew', label: '내 크루' },
              ] as const
            ).map((opt) => {
              const active = crewScope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCrewScope(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#FC4C02] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {attendees.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {attendees.map(({ rsvp, rider }) => {
              const cName =
                event.courses.find((c) => c.id === rsvp.courseId)?.name ?? '기본 코스';
              return (
                <div
                  key={rider.uid}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {rider.stravaAvatarUrl ? (
                      <img
                        src={rider.stravaAvatarUrl}
                        alt={rider.name}
                        className="w-8 h-8 rounded-full object-cover border shrink-0"
                        style={{ borderColor: rider.color }}
                      />
                    ) : (
                      <span
                        className="w-8 h-8 rounded-full inline-flex items-center justify-center text-xs font-extrabold text-white shrink-0"
                        style={{ backgroundColor: rider.color }}
                      >
                        {rider.initials}
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                          {rider.name}
                        </span>
                        {rider.uid === currentUser.uid && <MeBadge />}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">{cName}</div>
                    </div>
                  </div>
                  <span className="num text-xs font-extrabold text-[var(--brand)] whitespace-nowrap">
                    목표 {formatMinutes(rsvp.targetTimeMin)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl bg-[var(--bg-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
            {crewScope === 'crew'
              ? '내 크루 중 아직 참가 신청한 라이더가 없어요. 전체 RCL로 바꿔 보거나 먼저 신청해 보세요!'
              : '아직 참가 신청한 크루원이 없어요. 위 버튼으로 가장 먼저 신청해 보세요!'}
          </div>
        )}
      </section>
    </div>
  );
}
