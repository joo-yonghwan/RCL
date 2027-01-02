import { useMemo } from 'react';
import { ArrowRight, ArrowUpRight, Flame, Mountain, Route, Trophy, Users } from 'lucide-react';
import {
  buildCrewRankings,
  getEnergyAndMilestones,
  getRiderPersona,
  getSeasonBriefing,
} from '../../utils/humanInsight';
import { getKstCurrentYear, getKstTodayIso } from '../../utils/kstDate';
import { EasyCircularGauge, PersonaAvatarSvg } from './EasyCharts';
import type { GranFondoEvent, RiderProfile, SeasonYear } from '../../types';

interface EasyOverviewViewProps {
  riders: RiderProfile[];
  currentUser: RiderProfile;
  granFondos: GranFondoEvent[];
  seasonYear: SeasonYear;
  onSwitchToDetailed: () => void;
  onGoToCompare: () => void;
  onGoToGranFondo: (eventId: string) => void;
}

export function EasyOverviewView({
  riders,
  currentUser,
  granFondos,
  seasonYear,
  onSwitchToDetailed,
  onGoToCompare,
  onGoToGranFondo,
}: EasyOverviewViewProps) {
  const currentCalYear = useMemo(() => getKstCurrentYear(), []);
  const isFinishedSeason = seasonYear < currentCalYear;

  const myGoals = useMemo(() => {
    const g = currentUser.goalsByYear?.[seasonYear] ?? currentUser.goals2027;
    return {
      distanceKm: Math.max(100, Math.round(g.distanceKm || 6000)),
      elevationM: Math.max(100, Math.round(g.elevationM || 70000)),
    };
  }, [currentUser.goals2027, currentUser.goalsByYear, seasonYear]);

  const briefing = useMemo(
    () => getSeasonBriefing(currentUser, myGoals, seasonYear, isFinishedSeason, currentUser.uid),
    [currentUser, isFinishedSeason, myGoals, seasonYear]
  );

  const persona = useMemo(
    () => getRiderPersona(currentUser, seasonYear),
    [currentUser, seasonYear]
  );

  const funStats = useMemo(() => getEnergyAndMilestones(currentUser), [currentUser]);

  const rankings = useMemo(
    () => buildCrewRankings(riders, currentUser.uid, { seasonYear, isFinishedSeason }),
    [currentUser.uid, isFinishedSeason, riders, seasonYear]
  );
  const distRanking = rankings.distance;

  const crewTotals = useMemo(() => {
    const active = riders.filter(
      (r) => r.uid === currentUser.uid || (r.shareInCrew && r.stravaConnected)
    );
    return {
      count: active.length,
      distKm: Math.round(active.reduce((s, r) => s + (r.totals.distanceKm || 0), 0)),
      elevM: Math.round(active.reduce((s, r) => s + (r.totals.elevationM || 0), 0)),
      rides: active.reduce((s, r) => s + (r.totals.rides || 0), 0),
    };
  }, [currentUser.uid, riders]);

  const upcomingEvent = useMemo(() => {
    const todayIso = getKstTodayIso();
    const future = granFondos
      .filter((e) => e.eventDate >= todayIso)
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
    return future.find((e) => e.isFeatured) ?? future[0] ?? null;
  }, [granFondos]);

  const distProbText = isFinishedSeason
    ? briefing.distForecast.actual >= briefing.distForecast.goal
      ? '내년에는 더 높은 목표로'
      : '괜찮아, 이만큼도 충분해'
    : briefing.distForecast.probabilityPct === null || briefing.distForecast.probabilityPct === 0
      ? '성공 가능성 알수없음'
      : `성공 가능성 ${briefing.distForecast.probabilityPct}%`;

  const elevProbText = isFinishedSeason
    ? briefing.elevForecast.actual >= briefing.elevForecast.goal
      ? '내년에는 더 높은 목표로'
      : '괜찮아, 이만큼도 충분해'
    : briefing.elevForecast.probabilityPct === null || briefing.elevForecast.probabilityPct === 0
      ? '성공 가능성 알수없음'
      : `성공 가능성 ${briefing.elevForecast.probabilityPct}%`;

  return (
    <div className="space-y-4">
      {/* 1. Hero Briefing Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <PersonaAvatarSvg classKey={persona.classKey} size={48} />
              <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-extrabold whitespace-nowrap">
                  <span>{persona.emoji}</span>
                  <span>{persona.title}</span>
                </span>
                <span className="num text-[11px] font-bold text-[var(--text-muted)] whitespace-nowrap">
                  {seasonYear} 시즌
                </span>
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

          <div className="space-y-1">
            <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] leading-snug">
              {briefing.headline}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {briefing.subline}
            </p>
          </div>
        </div>

        {/* Core 3 KPI Big Numbers */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-xl bg-[var(--bg-subtle)]/80 border border-[var(--border-color)]/60 p-3 text-center sm:text-left">
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
              <Route className="w-3.5 h-3.5 text-[#FC4C02]" />
              <span>내 누적 거리</span>
            </div>
            <div className="num text-base sm:text-xl font-black text-[var(--text-primary)] mt-1 whitespace-nowrap">
              {Math.round(currentUser.totals.distanceKm).toLocaleString()}
              <span className="text-xs font-bold text-[var(--text-muted)] ml-0.5">km</span>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-subtle)]/80 border border-[var(--border-color)]/60 p-3 text-center sm:text-left">
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
              <Mountain className="w-3.5 h-3.5 text-blue-500" />
              <span>내 획득고도</span>
            </div>
            <div className="num text-base sm:text-xl font-black text-[var(--text-primary)] mt-1 whitespace-nowrap">
              ↑{Math.round(currentUser.totals.elevationM).toLocaleString()}
              <span className="text-xs font-bold text-[var(--text-muted)] ml-0.5">m</span>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-subtle)]/80 border border-[var(--border-color)]/60 p-3 text-center sm:text-left">
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
              <Flame className="w-3.5 h-3.5 text-emerald-500" />
              <span>라이딩 횟수</span>
            </div>
            <div className="num text-base sm:text-xl font-black text-[var(--text-primary)] mt-1 whitespace-nowrap">
              {currentUser.totals.rides.toLocaleString()}
              <span className="text-xs font-bold text-[var(--text-muted)] ml-0.5">회</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Goal Traffic Light Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
              🎯 {seasonYear}년 목표 달성 신호등
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {isFinishedSeason
                ? `${seasonYear}년 연간 목표 대비 최종 달성 결과예요`
                : '내 연간 목표 대비 현재 위치와 성공 가능성을 신호등으로 보여드려요'}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <EasyCircularGauge
            pct={briefing.distForecast.achievedPct}
            color="#FC4C02"
            label="거리 목표"
            valueText={`${Math.round(currentUser.totals.distanceKm).toLocaleString()} km`}
            goalText={`${myGoals.distanceKm.toLocaleString()} km`}
            probabilityText={distProbText}
            status={briefing.distTraffic}
          />
          <EasyCircularGauge
            pct={briefing.elevForecast.achievedPct}
            color="#2563EB"
            label="획득고도 목표"
            valueText={`↑${Math.round(currentUser.totals.elevationM).toLocaleString()} m`}
            goalText={`↑${myGoals.elevationM.toLocaleString()} m`}
            probabilityText={elevProbText}
            status={briefing.elevTraffic}
          />
        </div>

        <div className="rounded-xl bg-[var(--brand-soft)]/70 border border-[#FC4C02]/25 px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)] flex items-center justify-between gap-2">
          <span>💡 {briefing.actionGuide}</span>
        </div>
      </section>

      {/* 3. Crew Ranking Mini Board Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Trophy className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                크루 랭킹 미니 보드
              </h3>
              <p className="num text-[11px] text-[var(--text-muted)]">
                내 크루 총 합산 {crewTotals.distKm.toLocaleString()}km · ↑{crewTotals.elevM.toLocaleString()}m · {crewTotals.rides.toLocaleString()}회
              </p>
            </div>
          </div>

          {distRanking.myRow && (
            <span className="num px-3 py-1 rounded-full bg-[#FC4C02] text-white text-xs font-extrabold whitespace-nowrap">
              {isFinishedSeason
                ? `거리왕 최종 ${distRanking.myRow.rank}위 / ${distRanking.totalCount}명`
                : `거리왕 ${distRanking.myRow.rank}위 / ${distRanking.totalCount}명`}
            </span>
          )}
        </div>

        {/* Mini Podium Preview */}
        <div className="grid grid-cols-3 gap-2">
          {distRanking.podium.map((p) => {
            const medal = p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : '🥉';
            return (
              <div
                key={p.rider.uid}
                className={`rounded-xl p-2.5 border text-center space-y-1 ${
                  p.isMe
                    ? 'border-[#FC4C02]/60 bg-[var(--brand-soft)]/50'
                    : 'border-[var(--border-color)] bg-[var(--bg-page)]/50'
                }`}
              >
                <div className="text-base leading-none">{medal}</div>
                <div className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                  {p.rider.name}
                </div>
                <div className="num text-[11px] font-bold text-[var(--text-secondary)] whitespace-nowrap">
                  {p.formattedValue}
                </div>
              </div>
            );
          })}
        </div>

        {distRanking.aheadRivalText && (
          <div className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]">
            {distRanking.aheadRivalText}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {upcomingEvent && (
            <button
              type="button"
              onClick={() => onGoToGranFondo(upcomingEvent.id)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--brand)] cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-[#FC4C02]" />
              <span className="truncate">다음 대회: {upcomingEvent.title}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onGoToCompare}
            className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--text-primary)] text-[var(--bg-card)] text-xs font-extrabold hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            <span>전체 크루 순위 보기</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* 4. Fun Conversions Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
            {isFinishedSeason
              ? `🍱 ${seasonYear}년 내가 달린 기록을 환산하면?`
              : '🍱 올해 내가 달린 기록을 환산하면?'}
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            {seasonYear}년 내 개인 누적 기록 기준 재미있는 환산표예요
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3 space-y-1">
            <div className="text-lg">🚄</div>
            <div className="text-[11px] font-semibold text-[var(--text-muted)]">서울-부산 (400km)</div>
            <div className="num text-base font-black text-[var(--text-primary)] whitespace-nowrap">
              {funStats.seoulBusan}회
            </div>
            <div className="num text-[10px] text-[var(--text-muted)] whitespace-nowrap">
              국토종주 {funStats.crossCountry}회 분량
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3 space-y-1">
            <div className="text-lg">🗼</div>
            <div className="text-[11px] font-semibold text-[var(--text-muted)]">남산 등반 (262m)</div>
            <div className="num text-base font-black text-[var(--text-primary)] whitespace-nowrap">
              {funStats.namsan.toLocaleString()}회
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">연속으로 오른 높이</div>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3 space-y-1">
            <div className="text-lg">🏔️</div>
            <div className="text-[11px] font-semibold text-[var(--text-muted)]">에베레스트 (8,848m)</div>
            <div className="num text-base font-black text-[var(--text-primary)] whitespace-nowrap">
              {funStats.everest}회
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">세계 최고봉 기준</div>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3 space-y-1">
            <div className="text-lg">🍲</div>
            <div className="text-[11px] font-semibold text-[var(--text-muted)]">
              태운 에너지{funStats.isEstimatedKcal ? ' (추정)' : ''}
            </div>
            <div className="num text-sm sm:text-base font-black text-[var(--text-primary)] whitespace-nowrap">
              국밥 {funStats.gukbap}그릇
            </div>
            <div className="num text-[10px] text-[var(--text-muted)] whitespace-nowrap">
              🍗 치킨 {funStats.chicken}마리 ({funStats.kcal.toLocaleString()}kcal)
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
