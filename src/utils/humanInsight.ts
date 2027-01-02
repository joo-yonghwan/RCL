import { computeGoalAttainmentForecast, formatGoalPct, type GoalAttainmentForecast } from './goalProbability';
import { getKstCurrentYear, getKstTodayIso } from './kstDate';
import { computeRiderClassProfiles, type RiderClassMeta } from './riderClass';
import type { RiderProfile, SeasonYear } from '../types';

export type TrafficLightTone = 'gold' | 'emerald' | 'amber' | 'sky' | 'slate';

export interface TrafficLightStatus {
  emoji: string;
  label: string;
  tone: TrafficLightTone;
}

export interface SeasonBriefingResult {
  headline: string;
  subline: string;
  distForecast: GoalAttainmentForecast;
  elevForecast: GoalAttainmentForecast;
  distTraffic: TrafficLightStatus;
  elevTraffic: TrafficLightStatus;
  weeklyNeededKm: number;
  weeklyNeededElevM: number;
  actionGuide: string;
  isFinishedSeason: boolean;
  hasRecentGap14d: boolean;
}

export interface RiderPersonaResult {
  classKey: RiderClassMeta['key'];
  emoji: string;
  title: string;
  shortName: string;
  strengthBadges: [string, string];
  oneLiner: string;
  outdoorPct: number;
  indoorPct: number;
  indoorStyleLabel: string;
  habitOneLiner: string;
}

export interface ConditionBatteryResult {
  hasSensorData: boolean;
  hasPower: boolean;
  hasHr: boolean;
  batteryPct: number;
  statusLabel: string;
  tone: 'emerald' | 'amber' | 'sky' | 'orange';
  actionAdvice: string;
  efTrendPct: number | null;
  efHeadline: string;
  efSubline: string;
  efSparkline: number[];
  efUnitLabel: string;
  viText: string | null;
  ifText: string | null;
  wkgValue: number | null;
  recent4WRides: number;
}

export interface EnergyAndMilestonesResult {
  kcal: number;
  isEstimatedKcal: boolean;
  gukbap: string;
  chicken: string;
  seoulBusan: string;
  crossCountry: string;
  namsan: number;
  everest: string;
}

export type CrewRankingCategory = 'distance' | 'elevation' | 'activeDays' | 'consistency';

export interface CrewRankingRow {
  rank: number;
  rider: RiderProfile;
  value: number;
  formattedValue: string;
  ratioPct: number;
  isMe: boolean;
  subInfo: string;
}

export interface CrewCategoryRanking {
  category: CrewRankingCategory;
  title: string;
  crownTitle: string;
  unit: string;
  rows: CrewRankingRow[];
  podium: CrewRankingRow[];
  myRow: CrewRankingRow | null;
  totalCount: number;
  aheadRivalText: string | null;
  behindChaserText: string | null;
}

function getKstDateString(nowDate: Date = new Date()): string {
  return getKstTodayIso(nowDate);
}

function deterministicPick<T>(items: readonly T[], seedKey: string): T {
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = Math.abs(hash >>> 0) % items.length;
  return items[idx];
}

function computeTrafficLight(
  forecast: GoalAttainmentForecast,
  isFinishedSeason: boolean
): TrafficLightStatus {
  if (isFinishedSeason) {
    if (forecast.actual >= forecast.goal) {
      return { emoji: '🏆', label: '성공', tone: 'gold' };
    }
    return { emoji: '😢', label: '실패', tone: 'slate' };
  }
  if (forecast.actual >= forecast.goal) {
    return { emoji: '🏆', label: '목표 달성', tone: 'gold' };
  }
  const prob = forecast.probabilityPct ?? 0;
  if (prob >= 65) {
    return { emoji: '🟢', label: '순항 중', tone: 'emerald' };
  }
  if (prob >= 30) {
    return { emoji: '🟡', label: '분발 필요', tone: 'amber' };
  }
  return { emoji: '🔵', label: '시동 걸기', tone: 'sky' };
}

function hasGapOver14Days(rider: RiderProfile, seasonYear: SeasonYear, nowDate: Date): boolean {
  const todayKst = getKstDateString(nowDate);
  if (!todayKst.startsWith(String(seasonYear))) return false;
  const activeDates = rider.daily
    .filter((d) => (d.km || 0) > 0 || (d.count || 0) > 0)
    .map((d) => d.date)
    .filter((d) => d <= todayKst)
    .sort();
  if (activeDates.length === 0) return true;
  const lastDate = activeDates[activeDates.length - 1];
  const diffMs =
    new Date(`${todayKst}T00:00:00Z`).getTime() - new Date(`${lastDate}T00:00:00Z`).getTime();
  return diffMs / 86400000 >= 14;
}

/**
 * 4.1 Season Briefing & Goal Traffic Light (supports both active and completed seasons)
 */
export function getSeasonBriefing(
  rider: RiderProfile,
  goals: { distanceKm: number; elevationM: number },
  year: SeasonYear,
  isFinishedSeason: boolean,
  uid: string,
  nowDate: Date = new Date()
): SeasonBriefingResult {
  const safeDistGoal = Math.max(100, Math.round(goals.distanceKm || 6000));
  const safeElevGoal = Math.max(100, Math.round(goals.elevationM || 70000));

  const distForecast = computeGoalAttainmentForecast(
    rider.totals.distanceKm,
    safeDistGoal,
    year,
    nowDate
  );
  const elevForecast = computeGoalAttainmentForecast(
    rider.totals.elevationM,
    safeElevGoal,
    year,
    nowDate
  );

  const distTraffic = computeTrafficLight(distForecast, isFinishedSeason);
  const elevTraffic = computeTrafficLight(elevForecast, isFinishedSeason);

  const remainingDays = Math.max(1, distForecast.totalDays - distForecast.elapsedDays);
  const remainingWeeks = Math.max(1, remainingDays / 7);
  const remKm = Math.max(0, safeDistGoal - distForecast.actual);
  const remElev = Math.max(0, safeElevGoal - elevForecast.actual);
  const weeklyNeededKm = remKm > 0 ? Math.max(1, Math.round(remKm / remainingWeeks)) : 0;
  const weeklyNeededElevM = remElev > 0 ? Math.max(10, Math.round(remElev / remainingWeeks)) : 0;

  const seed = `${getKstDateString(nowDate)}:${uid}:${year}`;
  const hasRecentGap14d = !isFinishedSeason && hasGapOver14Days(rider, year, nowDate);
  const distKmFmt = Math.round(rider.totals.distanceKm).toLocaleString();

  if (isFinishedSeason) {
    if (distForecast.actual >= safeDistGoal) {
      const pool = [
        `🏆 ${year}년 목표를 멋지게 완주한 해였어요!`,
        `🎉 ${year}년 목표 초과 달성! 총 ${distKmFmt}km를 달린 눈부신 시즌이었어요.`,
        `✨ ${year}년 약속했던 목표를 완벽하게 해낸 멋진 한 해였어요!`,
      ] as const;
      return {
        headline: deterministicPick(pool, seed),
        subline: `최종 누적 ${distKmFmt}km (${formatGoalPct(distForecast.achievedPct)}%) · 획득고도 ↑${Math.round(rider.totals.elevationM).toLocaleString()}m`,
        distForecast,
        elevForecast,
        distTraffic,
        elevTraffic,
        weeklyNeededKm: 0,
        weeklyNeededElevM: 0,
        actionGuide: '내년에는 더 높은 목표로! 멋진 완주 기록을 남겼어요.',
        isFinishedSeason: true,
        hasRecentGap14d: false,
      };
    }

    if (distForecast.actual > 0) {
      const pool = [
        `👏 목표엔 살짝 못 미쳤지만, 값진 ${distKmFmt}km를 쌓은 ${year}년이었어요!`,
        `🚴 숫자보다 소중한 ${rider.totals.rides}번의 라이딩 추억을 남긴 ${year}년이었어요!`,
        `🌟 괜찮아, 이만큼도 충분해! 무려 ${distKmFmt}km를 달린 뜻깊은 ${year}년이었어요.`,
      ] as const;
      return {
        headline: deterministicPick(pool, seed),
        subline: `최종 누적 ${distKmFmt}km (목표의 ${formatGoalPct(distForecast.achievedPct)}%) · 총 ${rider.totals.rides}회 라이딩`,
        distForecast,
        elevForecast,
        distTraffic,
        elevTraffic,
        weeklyNeededKm: 0,
        weeklyNeededElevM: 0,
        actionGuide: '괜찮아, 이만큼도 충분해 — 다음 시즌은 더 가벼울 거예요!',
        isFinishedSeason: true,
        hasRecentGap14d: false,
      };
    }

    return {
      headline: `📖 ${year}년엔 기록된 라이딩이 없어요. 새 시즌 스토리를 채워보세요!`,
      subline: '스트라바 동기화 시 과거 시즌 기록도 자동으로 채워집니다.',
      distForecast,
      elevForecast,
      distTraffic,
      elevTraffic,
      weeklyNeededKm: 0,
      weeklyNeededElevM: 0,
      actionGuide: '상단 연도 버튼으로 현재 시즌을 확인해 보세요!',
      isFinishedSeason: true,
      hasRecentGap14d: false,
    };
  }

  // Active (or upcoming) season
  let headline = '';
  if (distForecast.actual <= 0) {
    const pool = [
      '🌱 첫 라이딩만 기록하면 올해 시즌 스토리가 시작돼요!',
      '🚲 안장 위 첫 페달을 밟아볼까요? 기분 좋은 첫 기록을 기다리고 있어요!',
      '✨ 가벼운 동네 한 바퀴로 올해 첫 라이딩 테이프를 끊어보세요!',
    ] as const;
    headline = deterministicPick(pool, seed);
  } else if (distForecast.actual >= safeDistGoal) {
    const pool = [
      '🎉 올해 목표 조기 달성! 이제부턴 보너스 라이딩 타임이에요!',
      '🏆 벌써 올해 목표 골인! 남은 시즌은 부담 없이 즐기기만 하면 돼요!',
      '🌟 목표 100% 돌파 완료! 달리는 모든 순간이 새 기록이에요!',
    ] as const;
    headline = deterministicPick(pool, seed);
  } else if ((distForecast.probabilityPct ?? 0) >= 80) {
    const pool = [
      '🔥 이 페이스면 연말 목표 여유롭게 통과! 지금 폼 미쳤어요.',
      '🚀 페달이 정말 가볍네요! 지금 리듬만 유지하면 연말 목표는 따 놓은 당상이에요.',
      '⚡ 순항 그 자체! 크루원들도 놀랄 만큼 탄탄한 페이스로 달리고 있어요.',
    ] as const;
    headline = deterministicPick(pool, seed);
  } else if ((distForecast.probabilityPct ?? 0) >= 50 && !hasRecentGap14d) {
    const pool = [
      `👍 딱 좋은 흐름이에요! 매주 ${weeklyNeededKm}km씩만 타면 완전 안정권!`,
      `😊 아주 기분 좋은 리듬이에요! 주당 약 ${weeklyNeededKm}km 페이스면 연말 목표 골인!`,
      `🚴 차곡차곡 잘 쌓이고 있어요! 매주 ${weeklyNeededKm}km 정도만 즐겁게 달려봐요.`,
    ] as const;
    headline = deterministicPick(pool, seed);
  } else if ((distForecast.probabilityPct ?? 0) >= 25 && !hasRecentGap14d) {
    const pool = [
      '🚴 슬슬 시동 걸 타이밍! 이번 주말 가볍게 한 바퀴 달려볼까요?',
      '🌤️ 바람 쐬기 딱 좋은 때예요! 주말 마실 라이딩으로 기분 전환 어때요?',
      '🙌 아직 시즌은 길어요! 한 번 두 번 타다 보면 금세 탄력 붙을 거예요.',
    ] as const;
    headline = deterministicPick(pool, seed);
  } else {
    const pool = [
      '☕ 잠시 숨 고르는 중이군요! 부담 없이 동네 마실부터 다시 시작해요.',
      '🌿 잘 쉬는 것도 실력이에요! 내킬 때 짧고 가볍게 페달만 굴려봐요.',
      '😊 기록 부담은 내려놓고, 맛있는 커피 한 잔 마시러 자전거 꺼내볼까요?',
    ] as const;
    headline = deterministicPick(pool, seed);
  }

  const actionGuide =
    distForecast.actual >= safeDistGoal
      ? '올해 거리 목표를 이미 달성했어요! 안전하고 즐거운 보너스 라이딩을 즐겨보세요.'
      : `남은 기간 매주 약 ${weeklyNeededKm.toLocaleString()}km씩 타면 ${year}년 목표 성공!`;

  return {
    headline,
    subline:
      distForecast.actual > 0
        ? `올해 목표의 ${formatGoalPct(distForecast.achievedPct)}% 달성 중 · 총 ${rider.totals.rides}번 안장에 올랐어요`
        : `${year}년 목표 ${safeDistGoal.toLocaleString()}km · 언제든 첫 라이딩을 시작해 보세요`,
    distForecast,
    elevForecast,
    distTraffic,
    elevTraffic,
    weeklyNeededKm,
    weeklyNeededElevM,
    actionGuide,
    isFinishedSeason: false,
    hasRecentGap14d,
  };
}

const PERSONA_MAP: Record<
  RiderClassMeta['key'],
  {
    emoji: string;
    title: string;
    shortName: string;
    strengthBadges: [string, string];
    oneLiner: string;
  }
> = {
  CLMB: {
    emoji: '⛰️',
    title: '산을 먹는 클라이머',
    shortName: '클라이머',
    strengthBadges: ['오르막 강자', '고도 수집가'],
    oneLiner: '오르막만 보면 오히려 눈이 반짝이는 산악형 라이더예요!',
  },
  PCH: {
    emoji: '⚡',
    title: '폭발적인 펀처',
    shortName: '펀처',
    strengthBadges: ['순간 가속력', '언덕 어택커'],
    oneLiner: '짧고 매콤한 언덕과 어택 구간에서 진가가 폭발하는 스타일이에요!',
  },
  ALLR: {
    emoji: '🧭',
    title: '빈틈없는 올라운더',
    shortName: '올라운더',
    strengthBadges: ['육각형 밸런스', '꾸준한 지구력'],
    oneLiner: '평지·오르막·장거리 어디서든 흔들림 없이 달리는 만능 라이더예요!',
  },
  TTST: {
    emoji: '⏱️',
    title: '지치지 않는 항속 머신',
    shortName: '항속 머신',
    strengthBadges: ['평지 디젤', '강철 페이스'],
    oneLiner: '한 번 속도를 올리면 기차처럼 일정하게 밀어붙이는 항속 장인이에요!',
  },
  RSPT: {
    emoji: '🚀',
    title: '바람을 가르는 스프린터',
    shortName: '스프린터',
    strengthBadges: ['고속 질주', '평지 화력'],
    oneLiner: '시원한 평지 가속과 속도감 있는 주행을 즐기는 스피드 스타예요!',
  },
  TSPT: {
    emoji: '🔥',
    title: '단거리 화력왕',
    shortName: '화력왕',
    strengthBadges: ['고강도 임팩트', '순간 파워'],
    oneLiner: '짧은 시간에도 굵고 강렬하게 에너지를 쏟아붓는 파워 라이더예요!',
  },
};

function buildHabitOneLiner(rider: RiderProfile, year: SeasonYear): string {
  if (rider.totals.rides <= 0) {
    return '첫 라이딩이 기록되면 나만의 주요 라이딩 시간대를 알려드려요 🌱';
  }
  const wk = rider.rhythm.weekendRatioPct ?? 50;
  const dayPart = wk >= 65 ? '주로 주말' : wk <= 40 ? '주로 평일' : '평일·주말 가리지 않고';
  const { dawn = 0, day = 0, night = 0 } = rider.rhythm.goldenTimePct ?? {};
  const indoorPct = Math.max(
    0,
    Math.min(100, Math.round(rider.indoorOutdoor?.indoorDistanceSharePct ?? 0))
  );

  // Determine seasonal context in KST for active season (winter: Dec~Feb, summer: Jun~Aug)
  const kstMonth = Number(getKstTodayIso().slice(5, 7)) || 1;
  const isActiveYear = year === getKstCurrentYear();
  const isWinter = isActiveYear && (kstMonth === 12 || kstMonth <= 2);
  const isSummer = isActiveYear && kstMonth >= 6 && kstMonth <= 8;

  if (indoorPct >= 50) {
    if (dawn >= day && dawn >= night && dawn > 0) {
      return `${dayPart} 이른 아침 실내 로라 위에서 땀 흘리는 부지런한 인도어 라이더 🏠`;
    }
    if (night >= dawn && night >= day && night > 0) {
      return `${dayPart} 저녁 시간 실내 로라에서 꾸준히 페달을 돌리는 인도어 야라파 🏠`;
    }
    return `${dayPart} 날씨에 구애받지 않고 실내에서 집중 트레이닝을 즐기는 로라 장인 🏠`;
  }

  if (indoorPct >= 20) {
    if (dawn >= day && dawn >= night && dawn > 0) {
      return `${dayPart} 오전·새벽에 야외와 실내 로라를 균형 있게 달리는 아침형 라이더 🌅`;
    }
    if (night >= dawn && night >= day && night > 0) {
      return `${dayPart} 저녁 시간대 야외 야라와 실내 로라를 유연하게 오가는 하이브리드 라이더 🌙`;
    }
    return `${dayPart} 낮 시간대 야외 주행과 실내 트레이닝을 조화롭게 이어가는 라이더 ☀️`;
  }

  if (dawn >= day && dawn >= night && dawn > 0) {
    return isWinter
      ? `${dayPart} 차가운 겨울 아침 공기를 가르며 하루를 여는 열정 아침형 라이더 🌅`
      : `${dayPart} 상쾌한 오전·새벽 공기를 가르는 아침형 라이더 🌅`;
  }
  if (night >= dawn && night >= day && night > 0) {
    return isWinter
      ? `${dayPart} 추운 겨울 밤공기도 뚫고 달리는 열정 야라파 라이더 🌙`
      : isSummer
        ? `${dayPart} 한낮 더위를 피해 시원한 저녁·밤 공기를 달리는 야라파 라이더 🌙`
        : `${dayPart} 선선한 저녁·밤 공기를 가르는 감성 야라파 라이더 🌙`;
  }
  return isWinter
    ? `${dayPart} 포근한 한낮 햇살을 골라 달리는 겨울철 주간 라이더 ☀️`
    : `${dayPart} 따스한 낮 햇살 아래 달리는 정석 주간 라이더 ☀️`;
}

/**
 * 4.2 Friendly Rider Persona derived strictly from riderClass.ts
 */
export function getRiderPersona(rider: RiderProfile, year: SeasonYear): RiderPersonaResult {
  const profile = computeRiderClassProfiles([rider], undefined, year)[0];
  const key = profile?.topClass.key ?? 'ALLR';
  const meta = PERSONA_MAP[key];

  const indoorPct = Math.max(
    0,
    Math.min(100, Math.round(rider.indoorOutdoor?.indoorDistanceSharePct ?? 0))
  );
  const outdoorPct = rider.totals.distanceKm > 0 ? Math.max(0, 100 - indoorPct) : 0;
  const indoorStyleLabel =
    rider.totals.distanceKm <= 0
      ? '출발 대기'
      : indoorPct >= 50
        ? '실내 로라 장인'
        : indoorPct >= 15
          ? '야외·실내 하이브리드'
          : '100% 바람 맞기 야외파';

  return {
    classKey: key,
    emoji: meta.emoji,
    title: meta.title,
    shortName: meta.shortName,
    strengthBadges: meta.strengthBadges,
    oneLiner: meta.oneLiner,
    outdoorPct,
    indoorPct,
    indoorStyleLabel,
    habitOneLiner: buildHabitOneLiner(rider, year),
  };
}

function translateViEveryday(vi: number | null): string | null {
  if (vi === null || !Number.isFinite(vi) || vi <= 0) return null;
  if (vi <= 1.05) {
    return `일정하게 밀어붙이는 항속형 페이스 (VI ${vi.toFixed(2)})`;
  }
  if (vi <= 1.14) {
    return `평지와 오르막 강약을 고르게 조절하는 밸런스형 페이스 (VI ${vi.toFixed(2)})`;
  }
  return `언덕과 가속 구간에서 과감하게 힘주는 공격형 페이스 (VI ${vi.toFixed(2)})`;
}

function translateIfEveryday(ifVal: number | null): string | null {
  if (ifVal === null || !Number.isFinite(ifVal) || ifVal <= 0) return null;
  if (ifVal < 0.65) {
    return `편안하게 대화하며 타는 회복·마실 강도 (IF ${ifVal.toFixed(2)})`;
  }
  if (ifVal < 0.75) {
    return `길고 꾸준하게 타기 좋은 지구력 강도 (IF ${ifVal.toFixed(2)})`;
  }
  if (ifVal < 0.85) {
    return `기분 좋게 땀이 흐르는 지구력·템포 구간을 즐기는 편 (IF ${ifVal.toFixed(2)})`;
  }
  if (ifVal < 0.95) {
    return `심장이 쫄깃해지는 매콤한 훈련 강도를 즐기는 편 (IF ${ifVal.toFixed(2)})`;
  }
  return `매 라이딩 한계를 시험하는 고강도 질주형 (IF ${ifVal.toFixed(2)})`;
}

/**
 * 4.3 Condition Battery, EF Growth Sparkline & Everyday Riding Style Translation
 */
export function getConditionBattery(
  rider: RiderProfile,
  isSelf = true,
  options?: { seasonYear?: SeasonYear; isFinishedSeason?: boolean }
): ConditionBatteryResult {
  const curYr = getKstCurrentYear();
  const isFinished =
    options?.isFinishedSeason ??
    (options?.seasonYear !== undefined ? options.seasonYear < curYr : false);
  const yrLabel = options?.seasonYear ? `${options.seasonYear}년` : '시즌';

  const hasPower = Boolean(rider.sensor.hasPower);
  const hasHr = Boolean(rider.sensor.hasHr);
  const hasSensorData = hasPower || hasHr;

  const recent4Weeks = rider.weekly.slice(-4);
  const recent4WRides = recent4Weeks.reduce((s, w) => s + (w.rides || 0), 0);
  const momentum = rider.rhythm.momentum4W || 0;
  const tsb = rider.sensor.currentTsb;
  const ctl = rider.sensor.currentCtl;
  const efGrowth = rider.sensor.efGrowthPct;

  // Sparkline points: prefer power EF -> speedHr EF -> weekly distance
  const powerEfPts = rider.weekly
    .map((w) => w.efPower)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  const speedEfPts = rider.weekly
    .map((w) => w.efSpeedHr)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  const distPts = rider.weekly.slice(-8).map((w) => Math.round(w.distanceKm || 0));

  const efSparkline =
    hasPower && powerEfPts.length >= 2
      ? powerEfPts.slice(-10)
      : hasHr && speedEfPts.length >= 2
        ? speedEfPts.slice(-10)
        : distPts;
  const efUnitLabel =
    hasPower && powerEfPts.length >= 2
      ? '파워 효율'
      : hasHr && speedEfPts.length >= 2
        ? '심박 대비 속도 효율'
        : '주간 주행 거리';

  // Compute EF headline (unified ±3% threshold with Strava auto summary)
  let efHeadline = isFinished
    ? `${yrLabel}엔 효율 추이를 계산할 심박·파워 기록이 충분하지 않았어요`
    : '꾸준히 타면 내 심폐 효율 변화를 한눈에 알려드려요';
  let efSubline = isFinished
    ? '심박계 또는 파워미터가 연동된 시즌에는 시즌 전체 심폐 효율 변화가 기록됩니다.'
    : '최소 2주 이상 심박 또는 파워 기록이 쌓이면 성장 곡선이 그려집니다.';
  let computedTrendPct: number | null = efGrowth;
  if (computedTrendPct === null && hasHr && speedEfPts.length >= 2) {
    const first = speedEfPts[0];
    const last = speedEfPts[speedEfPts.length - 1];
    if (first > 0) {
      computedTrendPct = Math.round(((last - first) / first) * 1000) / 10;
    }
  }

  if (computedTrendPct !== null && Number.isFinite(computedTrendPct)) {
    if (computedTrendPct >= 3) {
      efHeadline = isFinished
        ? `${yrLabel} 시즌 동안 같은 심박에서 더 효율적으로 성장했어요 (+${computedTrendPct.toFixed(1)}% ▲)`
        : `최근 같은 심박에서 더 효율적으로 달리고 있어요 (+${computedTrendPct.toFixed(1)}% ▲)`;
      efSubline = isFinished
        ? `${yrLabel} 꾸준한 페달링으로 심폐 엔진을 한층 단단하게 키운 시즌이었어요.`
        : '심폐 엔진이 한층 단단해졌어요! 같은 힘으로 더 멀리·빨리 갈 수 있는 상태예요.';
    } else if (computedTrendPct <= -3) {
      efHeadline = isFinished
        ? `${yrLabel} 시즌 후반에는 심박 대비 효율이 완만하게 쉬어갔어요 (${computedTrendPct.toFixed(1)}% ▼)`
        : `최근 심박 대비 효율이 살짝 쉬어가는 중이에요 (${computedTrendPct.toFixed(1)}% ▼)`;
      efSubline = isFinished
        ? '계절 전환이나 시즌오프 휴식기가 자연스럽게 반영된 흐름이에요.'
        : '피로가 조금 쌓였거나 휴식기일 수 있어요. 충분한 수면과 가벼운 회복 주행을 추천해요.';
    } else {
      const sign = computedTrendPct > 0 ? '+' : '';
      efHeadline = isFinished
        ? `${yrLabel} 시즌 내내 탄탄하고 안정적인 심폐 효율을 유지했어요 (${sign}${computedTrendPct.toFixed(1)}%)`
        : `탄탄하고 안정적인 심폐 효율을 유지하고 있어요 (${sign}${computedTrendPct.toFixed(1)}%)`;
      efSubline = isFinished
        ? '큰 기복 없이 내 페이스를 꾸준히 지켜낸 알찬 한 해였어요!'
        : '기복 없이 내 페이스를 꾸준히 지켜내고 있어요. 아주 좋은 흐름이에요!';
    }
  }

  const wkgValue =
    (isSelf || rider.shareWkg) &&
    typeof rider.sensor.ftpWPerKg === 'number' &&
    rider.sensor.ftpWPerKg > 0
      ? rider.sensor.ftpWPerKg
      : (isSelf || rider.shareWkg) &&
          typeof rider.sensor.wPerKg === 'number' &&
          rider.sensor.wPerKg > 0
        ? rider.sensor.wPerKg
        : null;

  if (!hasSensorData) {
    // Friendly activity-based light battery when no HR/power sensor exists
    const lightPct =
      rider.totals.rides <= 0
        ? 80
        : momentum >= 1.35
          ? 52
          : momentum >= 0.85
            ? 88
            : 74;
    const lightLabel = isFinished
      ? rider.totals.rides > 0
        ? `${yrLabel} 시즌 완주`
        : `${yrLabel} 기록 없음`
      : rider.totals.rides <= 0
        ? '출발 준비 완료'
        : momentum >= 1.35
          ? '열정 과열 · 회복 권장'
          : momentum >= 0.85
            ? '활력 충전 · 좋은 리듬'
            : '가볍게 충전됨';
    const lightAdvice = isFinished
      ? rider.totals.rides > 0
        ? `🏁 총 ${rider.totals.rides}회 라이딩으로 ${yrLabel} 시즌을 멋지게 마무리했어요!`
        : `📖 ${yrLabel}에는 집계된 라이딩 기록이 없었어요.`
      : rider.totals.rides <= 0
        ? '🌤️ 에너지 넉넉해요! 가벼운 첫 라이딩으로 시즌을 열어볼까요?'
        : momentum >= 1.35
          ? '🔋 최근 4주간 평소보다 훨씬 많이 달렸어요! 하루이틀 푹 쉬어주면 더 좋아져요.'
          : momentum >= 0.85
            ? '⚡ 최근 4주 라이딩 리듬이 아주 좋아요! 이번 주도 기분 좋게 달려봐요.'
            : '🌤️ 몸이 가볍게 충전돼 있어요! 슬슬 기분 전환 겸 페달 밟아볼까요?';

    return {
      hasSensorData: false,
      hasPower: false,
      hasHr: false,
      batteryPct: lightPct,
      statusLabel: lightLabel,
      tone: momentum >= 1.35 ? 'amber' : momentum >= 0.85 ? 'emerald' : 'sky',
      actionAdvice: lightAdvice,
      efTrendPct: null,
      efHeadline: isFinished
        ? `${yrLabel}에는 심박계·파워미터 기록 없이 주행 거리 중심으로 집계되었어요`
        : '심박계나 파워미터가 연결되면 엔진 성장률이 표시돼요',
      efSubline: isFinished
        ? `${yrLabel} 마지막 4주 동안 총 ${recent4WRides}회 라이딩으로 시즌을 마쳤어요.`
        : `최근 4주 동안 총 ${recent4WRides}회 라이딩하며 활동 리듬을 이어가고 있어요.`,
      efSparkline: distPts,
      efUnitLabel: '주간 주행 거리',
      viText: null,
      ifText: null,
      wkgValue,
      recent4WRides,
    };
  }

  // Sensor-backed battery calculation (TSB + momentum)
  let batteryPct = 75;
  let statusLabel = isFinished ? `${yrLabel} 시즌 마감` : '충전 완료 · 예열';
  let tone: ConditionBatteryResult['tone'] = 'sky';
  let actionAdvice = isFinished
    ? `🏁 여유 있는 회복 컨디션으로 ${yrLabel} 시즌을 깔끔하게 마무리했어요.`
    : '🌤️ 몸이 가볍게 충전돼 있어요! 슬슬 페달 밟아볼까요?';

  if ((tsb !== null && tsb <= -14) || (tsb === null && momentum >= 1.35)) {
    const raw = tsb !== null ? Math.round(56 + Math.max(-20, tsb + 14) * 0.9) : 48;
    batteryPct = Math.max(38, Math.min(55, raw));
    statusLabel = isFinished ? `${yrLabel} 열정 완주` : '피로 누적 · 회복 날';
    tone = 'amber';
    actionAdvice = isFinished
      ? `🔥 시즌 막바지까지 열정적으로 페달을 밟으며 ${yrLabel}을 마무리했어요!`
      : '🔋 요즘 정말 열심히 달렸어요! 오늘은 푹 쉬거나 살랑살랑 회복 라이딩 어때요?';
  } else if (
    (tsb !== null && tsb > -14 && tsb <= 14 && (ctl ?? 0) >= 18) ||
    (momentum >= 0.85 && momentum < 1.35)
  ) {
    const bonus = computedTrendPct && computedTrendPct > 0 ? Math.min(6, Math.round(computedTrendPct)) : 0;
    batteryPct = Math.max(84, Math.min(96, 88 + bonus));
    statusLabel = isFinished ? `${yrLabel} 탄탄한 피니시` : '최적 컨디션';
    tone = 'emerald';
    actionAdvice = isFinished
      ? `🏆 좋은 체력과 균형 잡힌 컨디션으로 ${yrLabel} 시즌을 기분 좋게 완주했어요!`
      : '⚡ 컨디션 최상! 오늘 좋아하는 코스에서 기분 좋게 기록 경신 노려볼 만해요!';
  } else {
    batteryPct = 72;
    statusLabel = isFinished ? `${yrLabel} 시즌오프 회복` : '충전 완료 · 예열';
    tone = 'sky';
    actionAdvice = isFinished
      ? `🏁 차분한 시즌오프 회복 모드로 ${yrLabel} 시즌을 마무리했어요.`
      : '🌤️ 다리가 가볍게 쉬어 있어요! 가벼운 예열 라이딩으로 리듬을 깨워볼까요?';
  }

  // Unified Z4+ >= 22% threshold with Detailed EngineTab
  const hrFallbackStyle =
    !hasPower && hasHr && rider.sensor.hrZonePct
      ? rider.sensor.hrZonePct.z2 >= 55
        ? `편안한 유산소(Z2 ${rider.sensor.hrZonePct.z2}%) 위주로 탄탄하게 체력을 쌓는 스타일`
        : rider.sensor.hrZonePct.z4Plus >= 22
          ? `심장이 뛰는 고강도(Z4+ ${rider.sensor.hrZonePct.z4Plus}%) 구간을 즐기는 열정파`
          : `유산소와 중강도 템포(Z3 ${rider.sensor.hrZonePct.z3}%)를 균형 있게 타는 스타일`
      : null;

  return {
    hasSensorData: true,
    hasPower,
    hasHr,
    batteryPct,
    statusLabel,
    tone,
    actionAdvice,
    efTrendPct: computedTrendPct,
    efHeadline,
    efSubline,
    efSparkline,
    efUnitLabel,
    viText: translateViEveryday(rider.sensor.vi),
    ifText: translateIfEveryday(rider.sensor.avgIf) ?? hrFallbackStyle,
    wkgValue,
    recent4WRides,
  };
}

/**
 * 4.4 Fun Energy (Gukbap & Chicken) and Landmark Milestones
 */
export function getEnergyAndMilestones(rider: RiderProfile): EnergyAndMilestonesResult {
  const dist = Math.max(0, rider.totals.distanceKm || 0);
  const elev = Math.max(0, rider.totals.elevationM || 0);
  const sensorKj =
    typeof rider.sensor.totalKj === 'number' && rider.sensor.totalKj > 0
      ? Math.round(rider.sensor.totalKj)
      : 0;
  const estimatedKcal = sensorKj <= 0 && dist > 0 ? Math.round(dist * 24) : 0;
  const kcal = sensorKj > 0 ? sensorKj : estimatedKcal;

  return {
    kcal,
    isEstimatedKcal: sensorKj <= 0 && estimatedKcal > 0,
    gukbap: (kcal / 650).toFixed(1),
    chicken: (kcal / 1800).toFixed(1),
    seoulBusan: (dist / 400).toFixed(1),
    crossCountry: (dist / 633).toFixed(1),
    namsan: Math.round(elev / 262),
    everest: (elev / 8848).toFixed(1),
  };
}

/**
 * 4.5 Crew Rankings Bundle (Distance, Elevation, Active Days, Consistency)
 */
export function buildCrewRankings(
  crewMembers: RiderProfile[],
  myUid: string,
  options?: { seasonYear?: SeasonYear; isFinishedSeason?: boolean }
): Record<CrewRankingCategory, CrewCategoryRanking> {
  const curYr = getKstCurrentYear();
  const isFinished =
    options?.isFinishedSeason ??
    (options?.seasonYear !== undefined ? options.seasonYear < curYr : false);
  const yrPrefix = options?.seasonYear ? `${options.seasonYear}년 ` : '';

  const eligible = crewMembers.filter(
    (r) => r.uid === myUid || (r.shareInCrew && r.stravaConnected)
  );
  const list = eligible.length > 0 ? eligible : crewMembers;

  const makeCategory = (
    category: CrewRankingCategory,
    title: string,
    crownTitle: string,
    unit: string,
    getValue: (r: RiderProfile) => number,
    formatValue: (v: number) => string,
    getSubInfo: (r: RiderProfile) => string,
    formatGap: (gap: number) => string
  ): CrewCategoryRanking => {
    const sorted = [...list].sort((a, b) => {
      const diff = getValue(b) - getValue(a);
      if (diff !== 0) return diff;
      if (a.uid === myUid) return -1;
      if (b.uid === myUid) return 1;
      return (b.totals.distanceKm || 0) - (a.totals.distanceKm || 0);
    });

    const maxVal = Math.max(1, sorted[0] ? getValue(sorted[0]) : 1);
    const rows: CrewRankingRow[] = sorted.map((r, idx) => {
      const val = Math.max(0, getValue(r));
      return {
        rank: idx + 1,
        rider: r,
        value: val,
        formattedValue: formatValue(val),
        ratioPct: maxVal > 0 ? Math.max(4, Math.round((val / maxVal) * 100)) : 0,
        isMe: r.uid === myUid,
        subInfo: getSubInfo(r),
      };
    });

    const myIdx = rows.findIndex((x) => x.isMe);
    const myRow = myIdx >= 0 ? rows[myIdx] : null;

    let aheadRivalText: string | null = null;
    let behindChaserText: string | null = null;

    if (myRow && rows.length > 1) {
      if (isFinished) {
        if (myIdx === 0) {
          aheadRivalText = `🏆 ${yrPrefix}내 크루 ${crownTitle} 최종 1위로 시즌을 마무리했어요!`;
        } else if (myIdx > 0) {
          const ahead = rows[myIdx - 1];
          const gap = Math.max(0, ahead.value - myRow.value);
          aheadRivalText =
            gap === 0
              ? `🏁 ${yrPrefix}최종 ${myRow.rank}위 (${ahead.rider.name}님과 동률로 시즌 마감)`
              : `🏁 ${yrPrefix}최종 ${myRow.rank}위 (${ahead.rank}위 ${ahead.rider.name}님과 ${formatGap(gap)} 차이로 시즌 마감)`;
        }

        if (myIdx >= 0 && myIdx < rows.length - 1) {
          const behind = rows[myIdx + 1];
          const gap = Math.max(0, myRow.value - behind.value);
          if (behind.value > 0 || myRow.value > 0) {
            behindChaserText =
              gap === 0
                ? `👏 ${behind.rank}위 ${behind.rider.name}님과 나란히 동률 기록으로 시즌을 마쳤어요.`
                : `👏 ${behind.rank}위 ${behind.rider.name}님보다 ${formatGap(gap)} 앞선 기록으로 시즌을 마쳤어요.`;
          }
        }
      } else {
        if (myIdx === 0) {
          aheadRivalText = `👑 현재 내 크루 ${crownTitle} 1위! 선두를 멋지게 지키고 있어요`;
        } else if (myIdx > 0) {
          const ahead = rows[myIdx - 1];
          const gap = Math.max(0, ahead.value - myRow.value);
          aheadRivalText =
            gap === 0
              ? `⚡ 앞선 ${ahead.rider.name}님과 동률! 다음 라이딩 한 번이면 단독 역전이에요 👀`
              : `👀 앞선 ${ahead.rider.name}님까지 딱 ${formatGap(gap)}! 곧 따라잡을 수 있어요`;
        }

        if (myIdx >= 0 && myIdx < rows.length - 1) {
          const behind = rows[myIdx + 1];
          const gap = Math.max(0, myRow.value - behind.value);
          if (behind.value > 0 || myRow.value > 0) {
            behindChaserText =
              gap === 0
                ? `💨 뒤에서 ${behind.rider.name}님이 나란히 동률로 추격 중이에요!`
                : `💨 뒤에서 ${behind.rider.name}님이 ${formatGap(gap)} 차이로 바짝 추격 중!`;
          }
        }
      }
    }

    return {
      category,
      title,
      crownTitle,
      unit,
      rows,
      podium: rows.slice(0, 3),
      myRow,
      totalCount: rows.length,
      aheadRivalText,
      behindChaserText,
    };
  };

  return {
    distance: makeCategory(
      'distance',
      '거리왕',
      '거리왕',
      'km',
      (r) => Math.round(r.totals.distanceKm || 0),
      (v) => `${v.toLocaleString()} km`,
      (r) => `${r.totals.rides}회 라이딩`,
      (g) => `${Math.round(g).toLocaleString()}km`
    ),
    elevation: makeCategory(
      'elevation',
      '업힐왕',
      '업힐왕',
      'm',
      (r) => Math.round(r.totals.elevationM || 0),
      (v) => `↑${v.toLocaleString()} m`,
      (r) => `밀도 ${(r.totals.climbingIndexMPerKm || 0).toFixed(1)}m/km`,
      (g) => `↑${Math.round(g).toLocaleString()}m`
    ),
    activeDays: makeCategory(
      'activeDays',
      '출석왕',
      '출석왕',
      '일',
      (r) => Math.round(r.rhythm.activeDays || 0),
      (v) => `${v.toLocaleString()}일`,
      (r) => `총 ${r.totals.rides}회`,
      (g) => `${Math.round(g)}일`
    ),
    consistency: makeCategory(
      'consistency',
      '꾸준왕',
      '꾸준왕',
      'E',
      (r) => Math.round(r.rhythm.eddingtonE || 0),
      (v) => `E${v}`,
      (r) => `최장 ${r.rhythm.longestWeeklyStreak || 0}주 연속`,
      (g) => `E+${Math.round(g)}`
    ),
  };
}
