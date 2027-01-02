import { MeBadge } from '../MeBadge';
import { formatGoalPct } from '../../utils/goalProbability';
import type { CrewRankingRow, TrafficLightStatus } from '../../utils/humanInsight';
import { getKstCurrentYear, getKstTodayIso } from '../../utils/kstDate';
import type { DailyActivityBucket, SeasonYear } from '../../types';
import type { RiderClassMeta } from '../../utils/riderClass';

export function PersonaAvatarSvg({
  classKey,
  size = 52,
}: {
  classKey: RiderClassMeta['key'];
  size?: number;
}) {
  const palette: Record<
    RiderClassMeta['key'],
    { bg1: string; bg2: string; stroke: string }
  > = {
    CLMB: { bg1: '#10B981', bg2: '#047857', stroke: '#ECFDF5' },
    PCH: { bg1: '#F59E0B', bg2: '#D97706', stroke: '#FFFBEB' },
    ALLR: { bg1: '#FC4C02', bg2: '#EA580C', stroke: '#FFF7ED' },
    TTST: { bg1: '#2563EB', bg2: '#1D4ED8', stroke: '#EFF6FF' },
    RSPT: { bg1: '#8B5CF6', bg2: '#6D28D9', stroke: '#F5F3FF' },
    TSPT: { bg1: '#EF4444', bg2: '#B91C1C', stroke: '#FEF2F2' },
  };
  const p = palette[classKey] ?? palette.ALLR;
  const gradId = `persona-grad-${classKey}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-xs"
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="6" x2="50" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={p.bg1} />
          <stop offset="100%" stopColor={p.bg2} />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="52" height="52" rx="16" fill={`url(#${gradId})`} />
      <rect
        x="2.75"
        y="2.75"
        width="50.5"
        height="50.5"
        rx="15.25"
        stroke="white"
        strokeOpacity="0.24"
        strokeWidth="1.5"
      />
      {classKey === 'CLMB' && (
        <path
          d="M11 40L23 20L30 31L36 23L45 40H11Z"
          stroke={p.stroke}
          strokeWidth="2.6"
          strokeLinejoin="round"
          fill="white"
          fillOpacity="0.16"
        />
      )}
      {classKey === 'PCH' && (
        <path
          d="M31 12L17 30H28L25 44L39 26H28L31 12Z"
          stroke={p.stroke}
          strokeWidth="2.5"
          strokeLinejoin="round"
          fill="white"
          fillOpacity="0.2"
        />
      )}
      {classKey === 'ALLR' && (
        <>
          <polygon
            points="28,12 41,20 41,36 28,44 15,36 15,20"
            stroke={p.stroke}
            strokeWidth="2.5"
            fill="white"
            fillOpacity="0.16"
          />
          <circle cx="28" cy="28" r="4.5" fill={p.stroke} />
        </>
      )}
      {classKey === 'TTST' && (
        <>
          <circle
            cx="28"
            cy="29"
            r="14"
            stroke={p.stroke}
            strokeWidth="2.6"
            fill="white"
            fillOpacity="0.14"
          />
          <path
            d="M28 29L35 23M24 11H32"
            stroke={p.stroke}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      )}
      {classKey === 'RSPT' && (
        <path
          d="M13 33H36M22 25H42M17 40H31M36 20L43 25L36 30"
          stroke={p.stroke}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {classKey === 'TSPT' && (
        <path
          d="M28 13C34 20 39 25 39 33C39 39.5 34.2 44 28 44C21.8 44 17 39.5 17 33C17 28 20 24 23 20C23 24 25.5 26 28 26C26.5 21 27 16.5 28 13Z"
          stroke={p.stroke}
          strokeWidth="2.5"
          strokeLinejoin="round"
          fill="white"
          fillOpacity="0.2"
        />
      )}
    </svg>
  );
}

export function TrafficLightBadge({ status }: { status: TrafficLightStatus }) {
  const clsMap: Record<TrafficLightStatus['tone'], string> = {
    gold: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    sky: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    slate: 'bg-slate-500/15 text-[var(--text-secondary)] border-[var(--border-color)]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-extrabold whitespace-nowrap ${clsMap[status.tone]}`}
    >
      <span>{status.emoji}</span>
      <span>{status.label}</span>
    </span>
  );
}

export function EasyCircularGauge({
  pct,
  color = '#FC4C02',
  label,
  valueText,
  goalText,
  probabilityText,
  status,
  centerText,
}: {
  pct: number;
  color?: string;
  label: string;
  valueText: string;
  goalText: string;
  probabilityText?: string | null;
  status: TrafficLightStatus;
  centerText?: string;
}) {
  const safePct = Math.max(0, Math.round((pct || 0) * 10) / 10);
  const clamped = Math.min(100, safePct);
  const r = 33;
  const c = 2 * Math.PI * r;
  const dashOffset = c - (clamped / 100) * c;

  return (
    <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)]/60 p-3 flex items-center gap-3">
      <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
        <svg width="80" height="80" viewBox="0 0 80 80" className="-rotate-90" aria-hidden="true">
          <circle
            cx="40"
            cy="40"
            r={r}
            fill="none"
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
            strokeWidth="7.5"
          />
          <circle
            cx="40"
            cy="40"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="7.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="num text-[13px] font-extrabold text-[var(--text-primary)] leading-none">
            {centerText ?? `${formatGoalPct(safePct)}%`}
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="text-xs font-bold text-[var(--text-secondary)]">{label}</span>
          <TrafficLightBadge status={status} />
        </div>
        <div className="num text-sm sm:text-base font-extrabold text-[var(--text-primary)] whitespace-nowrap truncate">
          {valueText}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--text-muted)]">
          <span className="num whitespace-nowrap">목표 {goalText}</span>
          {probabilityText && (
            <span className="num font-semibold text-[var(--text-secondary)] whitespace-nowrap">
              {probabilityText}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function EasyBatteryGauge({
  pct,
  tone,
}: {
  pct: number;
  tone: 'emerald' | 'amber' | 'sky' | 'orange';
}) {
  const clamped = Math.max(8, Math.min(100, Math.round(pct || 0)));
  const fillColors: Record<typeof tone, { c1: string; c2: string }> = {
    emerald: { c1: '#10B981', c2: '#059669' },
    amber: { c1: '#F59E0B', c2: '#D97706' },
    sky: { c1: '#38BDF8', c2: '#0284C7' },
    orange: { c1: '#FC4C02', c2: '#EA580C' },
  };
  const fc = fillColors[tone];
  const innerMaxW = 126;
  const fillW = Math.round((clamped / 100) * innerMaxW);

  return (
    <div className="inline-flex items-center gap-3">
      <svg width="154" height="52" viewBox="0 0 154 52" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={`bat-grad-${tone}`} x1="6" y1="6" x2="136" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={fc.c1} />
            <stop offset="100%" stopColor={fc.c2} />
          </linearGradient>
        </defs>
        <rect
          x="3"
          y="6"
          width="138"
          height="40"
          rx="11"
          stroke="currentColor"
          className="text-slate-300 dark:text-slate-700"
          strokeWidth="2.5"
        />
        <rect
          x="143"
          y="18"
          width="7"
          height="16"
          rx="3"
          fill="currentColor"
          className="text-slate-300 dark:text-slate-700"
        />
        <rect x="9" y="12" width={fillW} height="28" rx="7" fill={`url(#bat-grad-${tone})`} />
      </svg>
      <div className="num text-2xl sm:text-3xl font-black text-[var(--text-primary)] whitespace-nowrap">
        {clamped}%
      </div>
    </div>
  );
}

export function EasyMiniSparkline({
  values,
  color = '#FC4C02',
  height = 64,
}: {
  values: number[];
  color?: string;
  height?: number;
}) {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length < 2) {
    return (
      <div className="h-14 rounded-xl bg-[var(--bg-subtle)] flex items-center justify-center text-xs text-[var(--text-muted)]">
        2주 이상 기록이 쌓이면 추세선이 표시됩니다
      </div>
    );
  }

  const w = 280;
  const h = height;
  const padX = 10;
  const padY = 10;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;

  const coords = clean.map((v, i) => {
    const x = padX + (i / (clean.length - 1)) * (w - padX * 2);
    const y = h - padY - ((v - min) / span) * (h - padY * 2);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  });

  const linePath = coords.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const areaPath = `${linePath} L${coords[coords.length - 1].x},${h - 2} L${coords[0].x},${h - 2} Z`;
  const first = coords[0];
  const last = coords[coords.length - 1];

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-16 overflow-visible"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="easy-spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill="url(#easy-spark-fill)" />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={first.x} cy={first.y} r="3.2" fill={color} fillOpacity="0.55" />
      <circle cx={last.x} cy={last.y} r="4.5" fill={color} />
    </svg>
  );
}

const EASY_WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

export function EasyDotCalendar28({
  daily,
  seasonYear,
}: {
  daily: DailyActivityBucket[];
  seasonYear: SeasonYear;
}) {
  const currentYear = getKstCurrentYear();
  const todayIso = getKstTodayIso();

  // Pick anchor end date: for completed seasons or mock data whose latest date differs, anchor to latest recorded day or today
  const sortedDates = daily
    .filter((d) => (d.km || 0) > 0 || (d.count || 0) > 0)
    .map((d) => d.date)
    .sort();
  let anchorIso = todayIso;
  if (seasonYear < currentYear) {
    anchorIso = sortedDates[sortedDates.length - 1] || `${seasonYear}-12-31`;
  } else if (sortedDates.length > 0 && sortedDates[sortedDates.length - 1] > todayIso) {
    // Preview mock data in 2027 (SIMULATED_TODAY = 2027-04-25)
    anchorIso = sortedDates[sortedDates.length - 1];
  }

  const byDate = new Map<string, DailyActivityBucket>();
  for (const d of daily) {
    byDate.set(d.date, d);
  }

  // Align the 4-week grid strictly to Mon(0)..Sun(6) so every column matches the weekday label below
  const anchorDt = new Date(`${anchorIso}T00:00:00Z`);
  const anchorMs = anchorDt.getTime();
  const anchorDowMon0 = (anchorDt.getUTCDay() + 6) % 7;
  const thisWeekMonMs = anchorMs - anchorDowMon0 * 86400000;
  const gridStartMs = thisWeekMonMs - 3 * 7 * 86400000;

  const days: { date: string; km: number; label: string; isFuture: boolean; weekday: string }[] = [];
  for (let i = 0; i < 28; i++) {
    const dt = new Date(gridStartMs + i * 86400000);
    const iso = dt.toISOString().slice(0, 10);
    const isFuture = iso > anchorIso;
    const item = isFuture ? undefined : byDate.get(iso);
    days.push({
      date: iso,
      km: Math.round(item?.km || 0),
      label: `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}`,
      isFuture,
      weekday: EASY_WEEKDAYS[i % 7],
    });
  }

  const activeCount = days.filter((d) => !d.isFuture && d.km > 0).length;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
        <span>최근 4주 라이딩 발자국</span>
        <span className="num font-bold text-[var(--text-primary)]">
          최근 4주 중 <strong className="text-[var(--brand)]">{activeCount}일</strong> 라이딩
        </span>
      </div>
      <div
        aria-label="요일"
        className="grid grid-cols-7 gap-1.5 pb-0.5 text-center"
      >
        {EASY_WEEKDAYS.map((dow, idx) => (
          <span
            key={dow}
            className={`text-[10px] font-bold leading-none ${
              idx === 5
                ? 'text-sky-600 dark:text-sky-400'
                : idx === 6
                  ? 'text-rose-500 dark:text-rose-400'
                  : 'text-[var(--text-muted)]'
            }`}
          >
            {dow}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const level = d.isFuture
            ? 'bg-transparent text-[var(--text-muted)]/45 border-dashed border-[var(--border-color)]/60'
            : d.km >= 80
              ? 'bg-[#FC4C02] text-white border-[#FC4C02]'
              : d.km >= 40
                ? 'bg-[#FC4C02]/75 text-white border-[#FC4C02]/60'
                : d.km > 0
                  ? 'bg-[#FC4C02]/25 text-[var(--brand)] border-[#FC4C02]/40'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-color)]/60';
          return (
            <div
              key={d.date}
              title={
                d.isFuture
                  ? `${d.date} (${d.weekday}) · 예정`
                  : d.km > 0
                    ? `${d.date} (${d.weekday}): ${d.km}km`
                    : `${d.date} (${d.weekday}): 휴식`
              }
              className={`h-8 rounded-lg border flex flex-col items-center justify-center leading-none ${level}`}
            >
              <span className="num text-[9px] font-semibold opacity-85">{d.label}</span>
              {!d.isFuture && d.km > 0 && (
                <span className="num text-[9px] font-extrabold mt-0.5">{d.km}k</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EasyHorizontalRankBars({ rows }: { rows: CrewRankingRow[] }) {
  const medal = (rank: number) =>
    rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `${rank}위`;

  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <div
          key={row.rider.uid}
          className={`rounded-xl p-2.5 border transition-colors ${
            row.isMe
              ? 'border-[#FC4C02]/55 bg-[var(--brand-soft)]/50'
              : 'border-[var(--border-color)] bg-[var(--bg-page)]/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="num text-xs font-extrabold w-7 text-center shrink-0">
                {medal(row.rank)}
              </span>
              {row.rider.stravaAvatarUrl ? (
                <img
                  src={row.rider.stravaAvatarUrl}
                  alt={row.rider.name}
                  className="w-6 h-6 rounded-full object-cover shrink-0 border"
                  style={{ borderColor: row.rider.color }}
                />
              ) : (
                <span
                  className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] font-extrabold text-white shrink-0"
                  style={{ backgroundColor: row.rider.color }}
                >
                  {row.rider.initials}
                </span>
              )}
              <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                {row.rider.name}
              </span>
              {row.isMe && <MeBadge />}
            </div>

            <div className="text-right shrink-0">
              <div className="num text-xs sm:text-sm font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                {row.formattedValue}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${row.ratioPct}%`,
                  backgroundColor: row.isMe ? '#FC4C02' : row.rider.color,
                }}
              />
            </div>
            <span className="num text-[10px] text-[var(--text-muted)] whitespace-nowrap shrink-0">
              {row.subInfo}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
