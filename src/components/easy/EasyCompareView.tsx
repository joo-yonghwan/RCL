import { useMemo, useState } from 'react';
import { ArrowUpRight, Calendar, Flame, Trophy, Users } from 'lucide-react';
import { computePaceOvertakeAlerts } from '../../data/mock2027Data';
import { computeCrewCoRidingSummary } from '../../utils/coRiding';
import {
  buildCrewRankings,
  getRiderPersona,
  type CrewRankingCategory,
} from '../../utils/humanInsight';
import { getKstCurrentYear } from '../../utils/kstDate';
import { MetricInfoButton } from '../MetricInfoModal';
import {
  EasyDotCalendar28,
  EasyHorizontalRankBars,
  PersonaAvatarSvg,
} from './EasyCharts';
import type { CompareSubTab, DailyActivityBucket, RiderProfile, SeasonYear } from '../../types';

interface EasyCompareViewProps {
  riders: RiderProfile[];
  currentUserUid: string;
  seasonYear: SeasonYear;
  prevSeasonDaily?: DailyActivityBucket[];
  onSwitchToDetailed: (subTab?: CompareSubTab) => void;
  onSelectMetricInfo?: (metricId: string) => void;
}

const RANK_TABS: { id: CrewRankingCategory; label: string; emoji: string }[] = [
  { id: 'distance', label: '거리왕', emoji: '🛣️' },
  { id: 'elevation', label: '업힐왕', emoji: '⛰️' },
  { id: 'activeDays', label: '출석왕', emoji: '📅' },
  { id: 'consistency', label: '꾸준왕', emoji: '🔥' },
];

export function EasyCompareView({
  riders,
  currentUserUid,
  seasonYear,
  prevSeasonDaily,
  onSwitchToDetailed,
  onSelectMetricInfo,
}: EasyCompareViewProps) {
  const [category, setCategory] = useState<CrewRankingCategory>('distance');

  const currentCalYear = useMemo(() => getKstCurrentYear(), []);
  const isFinishedSeason = seasonYear < currentCalYear;

  const currentUser = useMemo(
    () => riders.find((r) => r.uid === currentUserUid) ?? riders[0],
    [currentUserUid, riders]
  );

  const mergedHabitDaily = useMemo(() => {
    if (!currentUser) return [];
    if (!prevSeasonDaily || prevSeasonDaily.length === 0) return currentUser.daily;
    const byDate = new Map<string, DailyActivityBucket>();
    for (const d of prevSeasonDaily) {
      byDate.set(d.date, d);
    }
    for (const d of currentUser.daily) {
      byDate.set(d.date, d);
    }
    return Array.from(byDate.values());
  }, [currentUser, prevSeasonDaily]);

  const rankings = useMemo(
    () => buildCrewRankings(riders, currentUserUid, { seasonYear, isFinishedSeason }),
    [currentUserUid, isFinishedSeason, riders, seasonYear]
  );
  const activeRank = rankings[category];

  const persona = useMemo(
    () => (currentUser ? getRiderPersona(currentUser, seasonYear) : null),
    [currentUser, seasonYear]
  );

  const coRiding = useMemo(() => {
    const visible = riders.filter(
      (r) => r.uid === currentUserUid || (r.shareInCrew && r.stravaConnected)
    );
    const summary = computeCrewCoRidingSummary(visible, currentUserUid);
    const sortedPeers = visible
      .filter((r) => r.uid !== currentUserUid)
      .map((r) => ({
        rider: r,
        count: summary.peerCounts.get(r.uid) ?? 0,
      }))
      .sort((a, b) => b.count - a.count);
    return {
      myTogetherCount: summary.myTogetherCount,
      bestMate: sortedPeers[0] && sortedPeers[0].count > 0 ? sortedPeers[0] : null,
      runnerUpMate: sortedPeers[1] && sortedPeers[1].count > 0 ? sortedPeers[1] : null,
    };
  }, [currentUserUid, riders]);

  const overtakeAlerts = useMemo(() => {
    if (isFinishedSeason) return [];
    const connectedRiders = riders.filter(
      (r) => r.stravaConnected && (r.uid === currentUserUid || r.shareInCrew)
    );
    const all = computePaceOvertakeAlerts(connectedRiders, undefined, currentUserUid);
    const mine = all.filter(
      (a) => a.chaser.uid === currentUserUid || a.target.uid === currentUserUid
    );
    return (mine.length > 0 ? mine : all).slice(0, 2);
  }, [currentUserUid, isFinishedSeason, riders]);

  if (!currentUser) return null;

  return (
    <div className="space-y-4">
      {/* 1. Crew Competition Ranking Bundle Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Trophy className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                🏆 내 크루 경쟁 순위
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {isFinishedSeason
                  ? `${seasonYear} 시즌 최종 확정된 내 크루 순위 결과예요`
                  : `${seasonYear} 시즌 내 크루원 순위와 추격 현황을 한눈에 확인하세요`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSwitchToDetailed('rhythm')}
            className="self-start inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 hover:bg-[var(--brand-soft)]/70 text-[11px] font-bold text-[var(--brand)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <span>상세 보기</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 4 Category Filter Chips */}
        <div
          role="tablist"
          aria-label="크루 순위 분야 선택"
          className="grid grid-cols-4 gap-1.5 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-color)]"
        >
          {RANK_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(tab.id)}
                className={`py-1.5 px-1.5 sm:px-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1 ${
                  active
                    ? 'bg-[#FC4C02] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="hidden sm:inline">{tab.emoji}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Easy Explanation Strip for 꾸준왕 (E · Eddington Number) with (i) Button */}
        {category === 'consistency' && (
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/70 px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0 leading-snug text-[var(--text-secondary)]">
              <div className="font-bold text-[var(--text-primary)]">🔥 꾸준왕 점수(E)란?</div>
              <div className="mt-0.5">
                예: <strong className="num text-[var(--brand)]">E50</strong> = 하루에 50km 이상 탄 날이 50일 이상!
              </div>
            </div>
            {onSelectMetricInfo && (
              <MetricInfoButton metricId="eddington" onSelect={onSelectMetricInfo} size="md" />
            )}
          </div>
        )}

        {/* Top 3 Podium */}
        {activeRank.podium.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {activeRank.podium.map((p) => {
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
                  <div className="text-lg leading-none">{medal}</div>
                  <div className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                    {p.rider.name}
                  </div>
                  <div className="num text-xs font-black text-[var(--brand)] whitespace-nowrap">
                    {p.formattedValue}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Rival & Chaser Callouts */}
        {(activeRank.aheadRivalText || activeRank.behindChaserText) && (
          <div className="space-y-1.5">
            {activeRank.aheadRivalText && (
              <div className="rounded-xl bg-[var(--brand-soft)]/65 border border-[#FC4C02]/25 px-3 py-2 text-xs font-bold text-[var(--text-primary)]">
                {activeRank.aheadRivalText}
              </div>
            )}
            {activeRank.behindChaserText && (
              <div className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)]">
                {activeRank.behindChaserText}
              </div>
            )}
          </div>
        )}

        {/* Horizontal Bars */}
        <EasyHorizontalRankBars rows={activeRank.rows} />
      </section>

      {/* 2. My Riding Character Card */}
      {persona && (
        <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                🎭 내 라이딩 캐릭터
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {isFinishedSeason
                  ? `${seasonYear}년 내 라이딩 기록만으로 분석한 대표 성향이에요`
                  : '올해 내 라이딩 기록만으로 분석한 나의 대표 성향이에요'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSwitchToDetailed('style')}
              className="self-start inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 hover:bg-[var(--brand-soft)]/70 text-[11px] font-bold text-[var(--brand)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <span>상세 보기</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3.5 flex items-center gap-3.5">
            <PersonaAvatarSvg classKey={persona.classKey} size={56} />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm sm:text-base font-black text-[var(--text-primary)]">
                  {persona.emoji} {persona.title}
                </span>
                {persona.strengthBadges.map((badge) => (
                  <span
                    key={badge}
                    className="px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[10px] font-extrabold whitespace-nowrap"
                  >
                    #{badge}
                  </span>
                ))}
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {persona.oneLiner}
              </p>
            </div>
          </div>

          {/* Outdoor vs Indoor Ratio Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--text-secondary)]">
                야외 vs 실내 라이딩 비중
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[11px] font-extrabold text-[var(--text-primary)]">
                {persona.indoorStyleLabel}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden flex">
              <div
                className="h-full bg-[#FC4C02]"
                style={{ width: `${persona.outdoorPct}%` }}
              />
              <div
                className="h-full bg-indigo-500"
                style={{ width: `${persona.indoorPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] num">
              <span>☀️ 야외 {persona.outdoorPct}%</span>
              <span>🏠 실내 로라 {persona.indoorPct}%</span>
            </div>
          </div>
        </section>
      )}

      {/* 3. My Riding Habit Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#FC4C02]" />
            <h3 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
              📅 내 라이딩 습관
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="num px-2.5 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-extrabold whitespace-nowrap">
              <Flame className="w-3 h-3 inline mr-0.5 -mt-0.5" />
              최장 {currentUser.rhythm.longestWeeklyStreak}주 연속
            </span>
            <span className="num px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-primary)] text-[11px] font-extrabold whitespace-nowrap">
              총 {currentUser.rhythm.activeDays}일 출석
            </span>
          </div>
        </div>

        <EasyDotCalendar28 daily={mergedHabitDaily} seasonYear={seasonYear} />

        {persona && (
          <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)]">
            {persona.habitOneLiner}
          </div>
        )}
      </section>

      {/* 4. Best Mate & Overtake Radar Card */}
      <section className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#FC4C02]" />
            <h3 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
              {isFinishedSeason
                ? `🤝 ${seasonYear}년 단짝 메이트 결산`
                : '🤝 올해의 단짝 메이트 & 추월 레이더'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onSwitchToDetailed('synergy')}
            className="self-start inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[var(--brand)]/50 hover:bg-[var(--brand-soft)]/70 text-[11px] font-bold text-[var(--brand)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <span>상세 보기</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {coRiding.bestMate ? (
          <div className="rounded-xl border border-[#FC4C02]/35 bg-[var(--brand-soft)]/50 p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-9 h-9 rounded-full inline-flex items-center justify-center text-xs font-extrabold text-white shrink-0"
                style={{ backgroundColor: coRiding.bestMate.rider.color }}
              >
                {coRiding.bestMate.rider.initials}
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[var(--brand)]">
                  {seasonYear}년 최고의 라이딩 단짝
                </div>
                <div className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                  {coRiding.bestMate.rider.name}님과 총 {coRiding.bestMate.count}회 함께 달렸어요!
                </div>
              </div>
            </div>
            {coRiding.runnerUpMate && (
              <span className="hidden sm:inline num text-[11px] font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                2위 {coRiding.runnerUpMate.rider.name} ({coRiding.runnerUpMate.count}회)
              </span>
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
            {isFinishedSeason
              ? `${seasonYear}년에는 시간·코스가 겹친 크루 합동 라이딩 기록이 없었어요.`
              : `${seasonYear}년에 아직 시간·코스가 겹친 크루 합동 라이딩이 없어요. 주말 그룹 라이딩에서 함께 달려보세요!`}
          </div>
        )}

        {overtakeAlerts.length > 0 && (
          <div className="space-y-2">
            {overtakeAlerts.map((al) => {
              const iAmChaser = al.chaser.uid === currentUserUid;
              const iAmTarget = al.target.uid === currentUserUid;
              return (
                <div
                  key={`${al.chaser.uid}-${al.target.uid}`}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-extrabold text-[var(--text-primary)]">
                      {iAmChaser
                        ? `🔥 지금 페이스면 ${al.target.name}님을 추월해요!`
                        : iAmTarget
                          ? `⚡ ${al.chaser.name}님이 뒤에서 빠르게 따라오고 있어요!`
                          : `👀 ${al.chaser.name}님이 ${al.target.name}님을 추격 중!`}
                    </span>
                    <div className="num text-[11px] text-[var(--text-muted)] mt-0.5">
                      현재 {al.gapKm.toLocaleString()}km 차이 · 약 {al.weeksToOvertake.toFixed(1)}주 뒤 ({al.estDateLabel}) 예상
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
