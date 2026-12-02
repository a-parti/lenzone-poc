import React, { useMemo, useState } from 'react';
import { buildSeasonReport } from '../lib/mySeason';
import { STANDINGS_PTS } from '../lib/terms';
import { CONF_STYLES } from '../lib/theme';
import { useMatchupPreview } from '../context/MatchupPreviewContext';
import TeamName from './TeamName';
import TeamMiniLogo from './TeamMiniLogo';
import PlayerNameButton from './PlayerNameButton';
import { TeamPicker } from './shared';
import { TradeCard } from './FunVisuals';
import { useNameDisplay } from '../context/NameDisplayContext';

// A team name (opens the roster) with the fantasy manager's name in small subtext, the same
// team/manager pairing used across the site (see the name display setting).
function Who({ manager, conf, showLogo = false, className = '', align = 'items-start' }) {
  const { mode, displayName, managerName } = useNameDisplay();
  const primary = displayName(manager, conf);
  const secondary = mode === 'teams' ? managerName(manager, conf) : manager;
  return (
    <span className={`inline-flex min-w-0 flex-col leading-tight ${align}`}>
      <TeamName manager={manager} conf={conf} showLogo={showLogo} className={className} />
      {secondary && secondary !== primary && <span className="truncate text-[10px] font-medium text-[var(--muted)]">{secondary}</span>}
    </span>
  );
}

// "Team (manager)" as plain text, for sentences and tooltips.
function useWhoLabel() {
  const { mode, displayName, managerName } = useNameDisplay();
  return (manager, conf) => {
    const primary = displayName(manager, conf);
    const secondary = mode === 'teams' ? managerName(manager, conf) : null;
    return secondary && secondary !== primary ? `${primary} (${secondary})` : primary;
  };
}

const PRIZE_LABELS = {
  wine: 'High score (wine)', cash: 'High score ($15)', perfect: 'Perfect lineup', heartbreak: 'Heartbreak loss',
  lucky: 'Lucky win', bench: 'Bench blunder', low: 'Lowest score'
};

const signed = (n, digits = 1) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;
const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};
const fmtRecord = (r) => `${r.w}-${r.l}${r.t ? `-${r.t}` : ''}`;
const posTeam = (p) => [p.pos, p.team].filter(Boolean).join(' · ');

const CARD = 'rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm';
const KICKER = 'text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--muted)]';
const DATA_FONT = "'DM Sans', ui-sans-serif, sans-serif";

// Win/loss colors match the weekly scores chart: green won both games, violet won only the
// in-conference game, amber won only the cross-conference game, red won neither.
const CATEGORY = {
  both: { color: 'var(--pos)', label: 'Won both' },
  inconf: { color: 'var(--proj)', label: 'Won in-conference only' },
  cross: { color: 'var(--live)', label: 'Won cross-conference only' },
  none: { color: 'var(--neg)', label: 'No wins' }
};

// Round gridline steps (1/2/5/10 x a power of ten) so the axis reads the same way every week, with
// just a little headroom above the tallest value, like the weekly scores chart.
function niceStep(range, target = 5) {
  const raw = range / target || 1;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const r = raw / mag;
  return (r > 7 ? 10 : r > 3.5 ? 5 : r > 1.4 ? 2 : 1) * mag;
}
// Gridline values from `min` to `max`. With `cover` the last tick reaches at least `max`, so a chart
// whose domain is set by its ticks never clips its tallest value.
function ticksBetween(min, max, target = 5, cover = false) {
  const step = niceStep(max - min, target);
  const start = Math.floor(min / step) * step;
  const out = [];
  for (let v = start; ; v += step) {
    out.push(Number(v.toFixed(6)));
    if (v >= max - step * 0.001 || (!cover && v + step > max + step * 0.001)) break;
  }
  return out;
}

// A stat tile. With `detail` it's a button that opens the extra rows underneath, so the grid stays
// quick to scan and the hardcore detail is one tap away.
function Tile({ label, value, caption, tone = 'text-[var(--text)]', detail }) {
  const [open, setOpen] = useState(false);
  const body = (
    <>
      <div className={KICKER}>{label}</div>
      <div className={`mt-1 font-display text-3xl font-black tabular-nums leading-none ${tone}`}>{value}</div>
      {caption && <div className="mt-2 text-xs leading-snug text-[var(--text2)]">{caption}</div>}
      {detail && <div className="mt-2 text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">{open ? 'Hide details' : 'Tap for details'}</div>}
    </>
  );
  if (!detail) return <div className={CARD}>{body}</div>;
  return (
    <div className={`${CARD} ${open ? 'sm:col-span-2' : ''}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} className="block w-full text-left">{body}</button>
      {open && <div className="mt-3 border-t border-[var(--border)]/70 pt-3 text-xs text-[var(--text2)]">{detail}</div>}
    </div>
  );
}

// A single game, clickable: opens the matchup preview for that week.
function GameCard({ title, game, team, conf, tone, children }) {
  const { openPreview } = useMatchupPreview();
  const who = useWhoLabel();
  if (!game) return null;
  return (
    <button type="button" onClick={() => openPreview(team, conf, game.week)} className={`${CARD} text-left transition-colors hover:bg-[var(--surface2)]/60`}>
      <div className={KICKER}>{title}</div>
      <div className="mt-1 text-sm text-[var(--text2)]">Week {game.week} · {game.kind}</div>
      <div className="mt-1 font-display text-2xl font-black tabular-nums text-[var(--text)]">
        {game.mine.toFixed(1)} <span className="text-base font-semibold text-[var(--muted)]">to</span> {game.theirs.toFixed(1)}
      </div>
      <div className="mt-1 flex items-start gap-1 text-xs text-[var(--text2)]">
        vs <span className="font-semibold">{who(game.opp, game.oppConf)}</span>
      </div>
      <div className={`mt-1 text-xs font-bold ${tone}`}>{children}</div>
    </button>
  );
}

const RESULT_STYLE = { W: 'text-[var(--pos)]', L: 'text-[var(--neg)]', T: 'text-[var(--text2)]' };

// ---------------------------------------------------------------------------------------------
// Charts. They share the conventions of the league-wide graphs: round axis steps with a little
// headroom, the app's win/loss colors, dashed reference lines, hover to read an exact value (a
// dashed line follows the hovered week), click to open that week's matchup, and a legend with counts.
// ---------------------------------------------------------------------------------------------
function ChartCard({ title, hint, legend, children }) {
  return (
    <div className={CARD}>
      <div className={KICKER}>{title}</div>
      {hint && <p className="mb-2 mt-0.5 text-[11px] text-[var(--muted)]">{hint}</p>}
      {children}
      {legend && <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-[var(--text2)]">{legend}</div>}
    </div>
  );
}
const Swatch = ({ color, label, dashed, tick }) => (
  <span className="flex items-center gap-1.5">
    {tick ? <span className="inline-block h-0.5 w-3 rounded" style={{ background: color }} />
      : dashed ? <span className="inline-block w-3 border-t-2 border-dashed" style={{ borderColor: color }} />
        : <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} />}
    {label}
  </span>
);

// Your score each week: bar color is the result (see CATEGORY), the faint dashed cap is the best
// lineup you could have started, the short solid tick is your pregame projection, and the dashed
// grey tick is the league median that week. Weeks with the league's high score are flagged.
function WeeklyScoresChart({ weeks, onPick }) {
  const [hover, setHover] = useState(null);
  const W = 1100, H = 300, PAD = { l: 40, r: 80, t: 26, b: 28 };
  const rawMax = Math.max(1, ...weeks.flatMap(w => [w.score, w.maxScore, w.projected, w.leagueMedian].filter(Number.isFinite)));
  const ticks = ticksBetween(0, rawMax);
  const domainMax = rawMax * 1.08;
  const slot = (W - PAD.l - PAD.r) / weeks.length;
  const bar = Math.min(40, slot * 0.6);
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / domainMax);
  const counts = weeks.reduce((c, w) => ({ ...c, [w.category]: (c[w.category] || 0) + 1 }), {});
  const hovered = hover != null ? weeks.find(w => w.week === hover) : null;
  const hasMax = weeks.some(w => Number.isFinite(w.maxScore));
  const hasProj = weeks.some(w => Number.isFinite(w.projected));
  return (
    <ChartCard
      title="Your score each week"
      hint="Bar color is that week's result. Hover for the numbers; click a week to open its matchup."
      legend={(
        <>
          {Object.entries(CATEGORY).map(([k, c]) => <Swatch key={k} color={c.color} label={`${c.label} (${counts[k] || 0})`} />)}
          {hasMax && <Swatch color="var(--muted)" label="Best possible lineup" dashed />}
          {hasProj && <Swatch color="var(--text)" label="Pregame projection" tick />}
          <Swatch color="var(--muted)" label="League median" dashed />
        </>
      )}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Your score each week" style={{ fontFamily: DATA_FONT }} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeOpacity="0.35" />
            <text x={PAD.l - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="10" fill="var(--muted)">{Math.round(t)}</text>
          </g>
        ))}
        {hovered && (
          <g pointerEvents="none">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(hovered.score)} y2={y(hovered.score)} stroke={CATEGORY[hovered.category].color} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
            <text x={W - PAD.r + 6} y={y(hovered.score)} dominantBaseline="middle" fontSize="10" fontWeight="700" fill={CATEGORY[hovered.category].color}>Wk {hovered.week}: {hovered.score.toFixed(1)}</text>
          </g>
        )}
        {weeks.map((w, i) => {
          const cx = PAD.l + slot * i + slot / 2;
          const color = CATEGORY[w.category].color;
          const top = Math.max(w.score, w.maxScore ?? 0);
          const dim = hover != null && hover !== w.week;
          return (
            <g key={w.week} onClick={() => onPick(w.week)} onMouseEnter={() => setHover(w.week)} style={{ cursor: 'pointer' }} opacity={dim ? 0.45 : 1}>
              <title>{`Week ${w.week}: ${w.score.toFixed(1)} · ${ordinal(w.leagueRank)} of ${w.leagueTeams}${w.maxScore ? ` · best possible ${w.maxScore.toFixed(1)}` : ''}${w.projected ? ` · projected ${w.projected.toFixed(1)}` : ''} · league median ${w.leagueMedian.toFixed(1)}. ${CATEGORY[w.category].label}.`}</title>
              <rect x={cx - slot / 2} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} fill="transparent" />
              {w.maxScore != null && w.maxScore > w.score && (
                <rect x={cx - bar / 2} y={y(w.maxScore)} width={bar} height={y(w.score) - y(w.maxScore)} rx="3" fill={color} fillOpacity="0.12" stroke={color} strokeOpacity="0.7" strokeDasharray="4 3" />
              )}
              <rect x={cx - bar / 2} y={y(w.score)} width={bar} height={Math.max(1, y(0) - y(w.score))} rx="3" fill={color} fillOpacity="0.88" />
              {Number.isFinite(w.projected) && <line x1={cx - bar / 2 - 3} x2={cx + bar / 2 + 3} y1={y(w.projected)} y2={y(w.projected)} stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />}
              <line x1={cx - slot / 2 + 2} x2={cx + slot / 2 - 2} y1={y(w.leagueMedian)} y2={y(w.leagueMedian)} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="4 3" />
              <text x={cx} y={y(top) - 6} textAnchor="middle" fontSize="10" fontWeight="800" fill="var(--text)">{w.score.toFixed(0)}</text>
              {w.isHighScore && <text x={cx} y={y(top) - 17} textAnchor="middle" fontSize="8" fontWeight="800" fill="var(--pos)">HIGH</text>}
              <text x={cx} y={H - 9} textAnchor="middle" fontSize="10" fill="var(--muted)">{w.week}</text>
            </g>
          );
        })}
      </svg>
      {/* Sub-graph on the same week columns: where each week's score ranked among every team that week. */}
      <ScoringRankStrip weeks={weeks} W={W} PAD={PAD} slot={slot} hover={hover} setHover={setHover} onPick={onPick} />
    </ChartCard>
  );
}

// Your scoring rank each week (1 = the highest score in the league that week), as a line under the
// score bars so each point sits under its own week.
function ScoringRankStrip({ weeks, W, PAD, slot, hover, setHover, onPick }) {
  const H = 130, top = 22, bottom = 22;
  const teams = Math.max(...weeks.map(w => w.leagueTeams));
  const x = (i) => PAD.l + slot * i + slot / 2;
  const y = (r) => top + (H - top - bottom) * ((r - 1) / (teams - 1));
  const pts = weeks.map((w, i) => `${x(i)},${y(w.leagueRank)}`).join(' ');
  const grid = [1, Math.round(teams / 4), Math.round(teams / 2), Math.round((teams * 3) / 4), teams];
  return (
    <div className="mt-1 border-t border-[var(--border)]/60 pt-2">
      <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">Scoring rank among all {teams} teams <span className="font-medium normal-case tracking-normal">· 1 is the league's top score that week</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Your scoring rank each week" style={{ fontFamily: DATA_FONT }} onMouseLeave={() => setHover(null)}>
        {grid.map(r => (
          <g key={r}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(r)} y2={y(r)} stroke="var(--border)" strokeOpacity="0.35" />
            <text x={PAD.l - 6} y={y(r)} textAnchor="end" dominantBaseline="middle" fontSize="10" fill="var(--muted)">{r}</text>
          </g>
        ))}
        <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
        {weeks.map((w, i) => {
          const dim = hover != null && hover !== w.week;
          return (
            <g key={w.week} onClick={() => onPick(w.week)} onMouseEnter={() => setHover(w.week)} style={{ cursor: 'pointer' }} opacity={dim ? 0.45 : 1}>
              <title>{`Week ${w.week}: ${ordinal(w.leagueRank)} of ${w.leagueTeams} in scoring. Click for the matchup.`}</title>
              <rect x={x(i) - slot / 2} y={top - 12} width={slot} height={H - top - bottom + 24} fill="transparent" />
              <circle cx={x(i)} cy={y(w.leagueRank)} r="4.5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
              <text x={x(i)} y={y(w.leagueRank) - 9} textAnchor="middle" fontSize="9" fontWeight="800" fill="var(--text)">{w.leagueRank}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Rank after each completed week, 1 at the top. For the conference chart the top 5 spots are
// shaded (playoffs) and the dashed line marks the 6th (wild card); the overall chart is among all teams.
function RankChart({ title, hint, ranks, teams, zones, onPick }) {
  const [hover, setHover] = useState(null);
  const W = 760, H = 220, PAD = { l: 38, r: 70, t: 14, b: 26 };
  const x = (i) => PAD.l + ((W - PAD.l - PAD.r) * (ranks.length === 1 ? 0.5 : i / (ranks.length - 1)));
  const y = (r) => PAD.t + (H - PAD.t - PAD.b) * ((r - 1) / (teams - 1));
  const pts = ranks.map((r, i) => `${x(i)},${y(r)}`).join(' ');
  const gridRanks = zones ? [1, 5, 6, teams] :[1, Math.round(teams / 4), Math.round(teams / 2), Math.round((teams * 3) / 4), teams];
  const hovered = hover != null ? { week: hover + 1, rank: ranks[hover] } : null;
  return (
    <ChartCard
      title={title} hint={hint}
      legend={zones ? (
        <>
          <Swatch color="var(--pos)" label="Playoff spots (top 5)" />
          <Swatch color="var(--muted)" label="6th spot (wild card)" dashed />
        </>
      ) : null}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title} style={{ fontFamily: DATA_FONT }} onMouseLeave={() => setHover(null)}>
        {zones && <rect x={PAD.l} y={y(1) - 6} width={W - PAD.l - PAD.r} height={y(5) - y(1) + 12} fill="var(--pos)" fillOpacity="0.08" />}
        {gridRanks.map(r => (
          <g key={r}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(r)} y2={y(r)} stroke="var(--border)" strokeOpacity="0.45" strokeDasharray={zones && r === 6 ? '4 3' : undefined} />
            <text x={PAD.l - 6} y={y(r)} textAnchor="end" dominantBaseline="middle" fontSize="10" fill="var(--muted)">{r}</text>
          </g>
        ))}
        {hovered && (
          <g pointerEvents="none">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(hovered.rank)} y2={y(hovered.rank)} stroke="var(--accent)" strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
            <text x={W - PAD.r + 6} y={y(hovered.rank)} dominantBaseline="middle" fontSize="10" fontWeight="700" fill="var(--accent)">Wk {hovered.week}: {ordinal(hovered.rank)}</text>
          </g>
        )}
        <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
        {ranks.map((r, i) => (
          <g key={i} onClick={() => onPick(i + 1)} onMouseEnter={() => setHover(i)} style={{ cursor: 'pointer' }}>
            <title>{`After Week ${i + 1}: ${ordinal(r)}${zones ? ' in the conference' : ` of ${teams}`}. Click for that week's matchup.`}</title>
            <circle cx={x(i)} cy={y(r)} r="11" fill="transparent" />
            <circle cx={x(i)} cy={y(r)} r="4" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--muted)">{i + 1}</text>
          </g>
        ))}
      </svg>
    </ChartCard>
  );
}

// One value per week, up or down from zero: green above, red below. Used for luck and projections.
function WeeklyDivergingChart({ title, hint, weeks, getValue, unit, posLabel, negLabel, onPick, total }) {
  const [hover, setHover] = useState(null);
  const items = weeks.map(w => ({ week: w.week, value: getValue(w) })).filter(i => Number.isFinite(i.value));
  if (items.length === 0) return null;
  const W = 760, H = 220, PAD = { l: 42, r: 70, t: 16, b: 26 };
  const maxAbs = Math.max(0.5, ...items.map(i => Math.abs(i.value)));
  const ticks = ticksBetween(-maxAbs, maxAbs, 4, true);
  const lo = Math.min(...ticks), hi = Math.max(...ticks);
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - lo) / (hi - lo));
  const slot = (W - PAD.l - PAD.r) / items.length;
  const bar = Math.min(38, slot * 0.6);
  const hovered = hover != null ? items.find(i => i.week === hover) : null;
  const pos = items.filter(i => i.value > 0).length, neg = items.filter(i => i.value < 0).length;
  return (
    <ChartCard
      title={title} hint={hint}
      legend={(
        <>
          <Swatch color="var(--pos)" label={`${posLabel} (${pos})`} />
          <Swatch color="var(--neg)" label={`${negLabel} (${neg})`} />
          {total != null && <span className="font-bold text-[var(--text)]">Season total {signed(total, 1)} {unit}</span>}
        </>
      )}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title} style={{ fontFamily: DATA_FONT }} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--border2)' : 'var(--border)'} strokeOpacity={t === 0 ? 1 : 0.35} strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={PAD.l - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="10" fill="var(--muted)">{t > 0 ? `+${t}` : t}</text>
          </g>
        ))}
        {hovered && (
          <g pointerEvents="none">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(hovered.value)} y2={y(hovered.value)} stroke={hovered.value >= 0 ? 'var(--pos)' : 'var(--neg)'} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
            <text x={W - PAD.r + 6} y={y(hovered.value)} dominantBaseline="middle" fontSize="10" fontWeight="700" fill={hovered.value >= 0 ? 'var(--pos)' : 'var(--neg)'}>Wk {hovered.week}: {signed(hovered.value)}</text>
          </g>
        )}
        {items.map((it, i) => {
          const cx = PAD.l + slot * i + slot / 2;
          const up = it.value >= 0;
          const dim = hover != null && hover !== it.week;
          return (
            <g key={it.week} onClick={() => onPick(it.week)} onMouseEnter={() => setHover(it.week)} style={{ cursor: 'pointer' }} opacity={dim ? 0.45 : 1}>
              <title>{`Week ${it.week}: ${signed(it.value)} ${unit}. Click for the matchup.`}</title>
              <rect x={cx - slot / 2} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} fill="transparent" />
              <rect x={cx - bar / 2} y={up ? y(it.value) : y(0)} width={bar} height={Math.max(1, Math.abs(y(it.value) - y(0)))} rx="3" fill={up ? 'var(--pos)' : 'var(--neg)'} fillOpacity="0.88" />
              <text x={cx} y={up ? y(it.value) - 5 : y(it.value) + 12} textAnchor="middle" fontSize="9" fontWeight="800" fill="var(--text)">{signed(it.value, Math.abs(it.value) >= 10 ? 0 : 1)}</text>
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--muted)">{it.week}</text>
            </g>
          );
        })}
      </svg>
    </ChartCard>
  );
}

// Lines over the weeks: your score against another set of numbers (your two opponents, or the
// league's high and average), on the same axis so they read directly against each other.
const OPPONENT_SERIES = [
  { key: 'score', label: 'You', color: 'var(--accent)', width: 3 },
  { key: 'intraOppScore', label: 'In-conference opponent', color: 'var(--proj)', width: 2 },
  { key: 'crossOppScore', label: 'Cross-conference opponent', color: 'var(--live)', width: 2 }
];
const LEAGUE_SERIES = [
  { key: 'score', label: 'You', color: 'var(--accent)', width: 3 },
  { key: 'leagueHigh', label: 'League high', color: 'var(--pos)', width: 2 },
  { key: 'leagueAvg', label: 'League average', color: 'var(--muted)', width: 2, dashed: true }
];
function LineCompareChart({ title, hint, weeks, series, onPick }) {
  const [hover, setHover] = useState(null);
  const W = 760, H = 240, PAD = { l: 38, r: 70, t: 14, b: 26 };
  const vals = weeks.flatMap(w => series.map(s => w[s.key]).filter(Number.isFinite));
  const ticks = ticksBetween(Math.min(...vals) * 0.9, Math.max(...vals), 5, true);
  const lo = Math.min(...ticks), hi = Math.max(...ticks);
  const x = (i) => PAD.l + ((W - PAD.l - PAD.r) * (weeks.length === 1 ? 0.5 : i / (weeks.length - 1)));
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - lo) / (hi - lo));
  const path = (key) => weeks.map((w, i) => (Number.isFinite(w[key]) ? `${i === 0 || !Number.isFinite(weeks[i - 1][key]) ? 'M' : 'L'}${x(i)},${y(w[key])}` : '')).join(' ');
  const hw = hover != null ? weeks[hover] : null;
  return (
    <ChartCard title={title} hint={hint}
      legend={series.map(s => <Swatch key={s.key} color={s.color} label={s.label} tick={!s.dashed} dashed={s.dashed} />)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title} style={{ fontFamily: DATA_FONT }} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeOpacity="0.35" />
            <text x={PAD.l - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="10" fill="var(--muted)">{Math.round(t)}</text>
          </g>
        ))}
        {hw && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="var(--border2)" strokeDasharray="4 4" />
            <text x={W - PAD.r + 6} y={PAD.t + 8} fontSize="10" fontWeight="700" fill="var(--text)">Wk {hw.week}</text>
            {series.map((s, i) => Number.isFinite(hw[s.key]) && <text key={s.key} x={W - PAD.r + 6} y={PAD.t + 22 + i * 13} fontSize="10" fontWeight="700" fill={s.color}>{hw[s.key].toFixed(1)}</text>)}
          </g>
        )}
        {series.slice().reverse().map(s => <path key={s.key} d={path(s.key)} fill="none" stroke={s.color} strokeWidth={s.width} strokeLinejoin="round" strokeDasharray={s.dashed ? '6 4' : undefined} opacity={s.key === 'score' ? 1 : 0.85} />)}
        {weeks.map((w, i) => (
          <g key={w.week} onClick={() => onPick(w.week)} onMouseEnter={() => setHover(i)} style={{ cursor: 'pointer' }}>
            <title>{`Week ${w.week}: ${series.map(s => `${s.label.toLowerCase()} ${Number.isFinite(w[s.key]) ? w[s.key].toFixed(1) : '—'}`).join(' · ')}. Click for the matchup.`}</title>
            <rect x={x(i) - 12} y={PAD.t} width="24" height={H - PAD.t - PAD.b} fill="transparent" />
            {series.map(s => Number.isFinite(w[s.key]) && <circle key={s.key} cx={x(i)} cy={y(w[s.key])} r={s.key === 'score' ? 4 : 3} fill="var(--surface)" stroke={s.color} strokeWidth="2" />)}
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--muted)">{w.week}</text>
          </g>
        ))}
      </svg>
    </ChartCard>
  );
}

// How much of your best possible lineup you started each week.
function EfficiencyChart({ weeks, onPick, misses = [], perfectWeeks = 0, avgLeft = null, seasonPct = null }) {
  const [hover, setHover] = useState(null);
  const items = weeks.filter(w => Number.isFinite(w.maxScore) && w.maxScore > 0).map(w => ({ week: w.week, pct: (w.score / w.maxScore) * 100, left: w.maxScore - w.score }));
  if (items.length === 0) return null;
  const W = 760, H = 210, PAD = { l: 38, r: 70, t: 16, b: 26 };
  const floor = Math.max(0, Math.floor((Math.min(...items.map(i => i.pct)) - 5) / 10) * 10);
  const ticks = []; for (let v = floor; v <= 100; v += 10) ticks.push(v);
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - floor) / (100 - floor));
  const slot = (W - PAD.l - PAD.r) / items.length;
  const bar = Math.min(38, slot * 0.6);
  const colorFor = (p) => (p >= 90 ? 'var(--pos)' : p >= 80 ? 'var(--live)' : 'var(--neg)');
  const hovered = hover != null ? items.find(i => i.week === hover) : null;
  return (
    <ChartCard title="Lineup efficiency" hint="Your score as a share of the best lineup you could have started from your roster that week."
      legend={<><Swatch color="var(--pos)" label="90%+" /><Swatch color="var(--live)" label="80–90%" /><Swatch color="var(--neg)" label="Under 80%" /></>}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Lineup efficiency by week" style={{ fontFamily: DATA_FONT }} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeOpacity="0.35" />
            <text x={PAD.l - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="10" fill="var(--muted)">{t}%</text>
          </g>
        ))}
        {hovered && (
          <g pointerEvents="none">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(hovered.pct)} y2={y(hovered.pct)} stroke={colorFor(hovered.pct)} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
            <text x={W - PAD.r + 6} y={y(hovered.pct)} dominantBaseline="middle" fontSize="10" fontWeight="700" fill={colorFor(hovered.pct)}>Wk {hovered.week}: {hovered.pct.toFixed(1)}%</text>
          </g>
        )}
        {items.map((it, i) => {
          const cx = PAD.l + slot * i + slot / 2;
          const dim = hover != null && hover !== it.week;
          return (
            <g key={it.week} onClick={() => onPick(it.week)} onMouseEnter={() => setHover(it.week)} style={{ cursor: 'pointer' }} opacity={dim ? 0.45 : 1}>
              <title>{`Week ${it.week}: ${it.pct.toFixed(1)}% of your best lineup (${it.left.toFixed(1)} points left on the table). Click for the matchup.`}</title>
              <rect x={cx - slot / 2} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} fill="transparent" />
              <rect x={cx - bar / 2} y={y(it.pct)} width={bar} height={Math.max(1, y(floor) - y(it.pct))} rx="3" fill={colorFor(it.pct)} fillOpacity="0.88" />
              <text x={cx} y={y(it.pct) - 5} textAnchor="middle" fontSize="9" fontWeight="800" fill="var(--text)">{it.pct.toFixed(0)}</text>
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--muted)">{it.week}</text>
            </g>
          );
        })}
      </svg>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-[var(--surface2)]/50 py-2"><div className="font-display text-lg font-black tabular-nums">{seasonPct != null ? `${seasonPct.toFixed(1)}%` : '—'}</div><div className="text-[9px] font-bold uppercase tracking-wider text-[var(--muted)]">Season efficiency</div></div>
        <div className="rounded-lg bg-[var(--surface2)]/50 py-2"><div className="font-display text-lg font-black tabular-nums">{avgLeft != null ? avgLeft.toFixed(1) : '—'}</div><div className="text-[9px] font-bold uppercase tracking-wider text-[var(--muted)]">Pts left a week</div></div>
        <div className="rounded-lg bg-[var(--surface2)]/50 py-2"><div className="font-display text-lg font-black tabular-nums">{perfectWeeks}</div><div className="text-[9px] font-bold uppercase tracking-wider text-[var(--muted)]">Perfect lineups</div></div>
      </div>
      {misses.length > 0 && (
        <div className="mt-3">
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">Biggest sit/start misses</div>
          <ul className="mt-1 divide-y divide-[var(--border)]/60 text-xs">
            {misses.map(m => (
              <li key={`${m.week}-${m.benched.id}`} className="flex items-baseline justify-between gap-3 py-1.5">
                <button type="button" onClick={() => onPick(m.week)} className="min-w-0 text-left hover:underline">
                  <span className="font-bold text-[var(--text2)]">Wk {m.week}</span>{' '}
                  <span className="text-[var(--text2)]">started</span> <b className="text-[var(--text)]">{m.started.name}</b> ({m.started.points.toFixed(1)}){' '}
                  <span className="text-[var(--text2)]">over</span> <b className="text-[var(--text)]">{m.benched.name}</b> ({m.benched.points.toFixed(1)}) <span className="text-[var(--muted)]">· {m.pos}</span>
                </button>
                <span className="shrink-0 font-bold tabular-nums text-[var(--neg)]">−{m.gain.toFixed(1)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartCard>
  );
}

function Section({ title, hint, children }) {
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--text2)]">{title}</h2>
        {hint && <span className="text-[11px] text-[var(--muted)]">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

// A ranked list of players with a proportional bar. Names open the player card; position and NFL
// team sit under each name. `getValue` / `fmt` let one list show points, counts or signed deltas.
function PlayerList({ title, hint, rows, empty, getValue = p => p.points, fmt = v => `${v.toFixed(1)}`, unit = 'pts', sub, tone = 'var(--accent)', toneOf, gamesOf }) {
  const [open, setOpen] = useState(null);
  const max = Math.max(1, ...rows.map(r => Math.abs(getValue(r))));
  return (
    <div className={CARD}>
      <div className={KICKER}>{title}</div>
      {hint && <p className="mt-0.5 text-[11px] text-[var(--muted)]">{hint}</p>}
      {rows.length === 0 ? <p className="mt-3 text-xs text-[var(--muted)]">{empty}</p> : (
        <ol className="mt-2 space-y-2.5">
          {rows.map((p, i) => {
            const v = getValue(p);
            return (
              <li key={p.id}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate">
                    <span className="mr-1.5 text-xs font-bold tabular-nums text-[var(--muted)]">{i + 1}</span>
                    <PlayerNameButton playerId={p.id} name={p.name} position={p.pos} className="font-semibold text-[var(--text)]" />
                  </span>
                  <span className="shrink-0 font-bold tabular-nums text-[var(--text)]">{fmt(v)} <span className="text-[10px] font-semibold text-[var(--muted)]">{v === 1 ? unit.replace(/s$/, '') : unit}</span></span>
                </div>
                <div className="text-[10px] font-semibold text-[var(--muted)]">{posTeam(p)}</div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]">
                  <div className="h-full rounded-full" style={{ width: `${(Math.abs(v) / max) * 100}%`, background: toneOf ? toneOf(p) : tone }} />
                </div>
                {sub && <div className="mt-0.5 text-[11px] text-[var(--muted)]">{sub(p)}</div>}
                {gamesOf && gamesOf(p).length > 0 && (
                  <>
                    <button type="button" aria-expanded={open === p.id} onClick={() => setOpen(o => (o === p.id ? null : p.id))}
                      className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                      {open === p.id ? 'Hide games' : `Show ${gamesOf(p).length} game${gamesOf(p).length === 1 ? '' : 's'}`}
                    </button>
                    {open === p.id && (
                      <ul className="mt-1 space-y-0.5 rounded-lg bg-[var(--surface2)]/60 p-2 text-[11px]">
                        {gamesOf(p).map((g, gi) => (
                          <li key={gi} className="flex items-baseline justify-between gap-2">
                            <button type="button" onClick={g.onClick} className="text-left text-[var(--text2)] hover:underline">{g.label}</button>
                            <span className="shrink-0 font-bold tabular-nums text-[var(--text)]">{g.value}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Starter stats: real box-score stats, counted only in the weeks each player was in your lineup.
// ---------------------------------------------------------------------------------------------
const n0 = (v) => (v == null ? '—' : Math.round(v).toLocaleString());
const n1 = (v) => (v == null ? '—' : v.toFixed(1));
const dash = (v, f = n0) => (v ? f(v) : <span className="text-[var(--muted)]/60">—</span>);

// One stat on the team sheet, NFL-style: the big number, a label, a per-game or rate line, and where
// it ranks among all teams and in your conference (green top third, red bottom third).
function StatChip({ label, value, sub, rank, conf }) {
  const third = rank ? Math.ceil(rank.overallOf / 3) : 0;
  const tone = !rank ? '' : rank.overall <= third ? 'text-[var(--pos)]' : rank.overall > rank.overallOf - third ? 'text-[var(--neg)]' : 'text-[var(--muted)]';
  return (
    <div className="rounded-lg border border-[var(--border)]/70 bg-[var(--surface2)]/40 px-3 py-2">
      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">{label}</div>
      <div className="font-display text-xl font-black tabular-nums leading-tight text-[var(--text)]">{value}</div>
      {sub && <div className="text-[11px] text-[var(--text2)]">{sub}</div>}
      {rank && <div className={`mt-0.5 text-[11px] font-bold tabular-nums ${tone}`} title="1 is best. Stats where fewer is better, like turnovers and points allowed, are ranked that way.">#{rank.conf} in {conf} · #{rank.overall} of {rank.overallOf}</div>}
    </div>
  );
}

function TeamStatSheet({ stats, ranks, conf }) {
  const g = stats.games;
  const per = (v) => `${(v / g).toFixed(1)} per game`;
  const o = stats.offense, d = stats.defense, k = stats.kicking;
  // Wraps StatChip so each chip looks up its own rank by "group.key".
  const chip = (rk, props) => <StatChip {...props} rank={ranks?.[rk]} conf={conf} />;
  const group = (title, children) => (
    <div>
      <div className={`mb-1.5 ${KICKER}`}>{title}</div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{children}</div>
    </div>
  );
  return (
    <div className={`${CARD} space-y-4`}>
      {group('Offense', (
        <>
          {chip('offense.totalYards', { label: 'Total yards', value: n0(o.totalYards), sub: per(o.totalYards) })}
          {chip('offense.passYd', { label: 'Passing yards', value: n0(o.passYd), sub: per(o.passYd) })}
          {chip('offense.rushYd', { label: 'Rushing yards', value: n0(o.rushYd), sub: per(o.rushYd) })}
          {chip('offense.recYd', { label: 'Receiving yards', value: n0(o.recYd), sub: per(o.recYd) })}
          {chip('offense.touchdowns', { label: 'Touchdowns', value: n0(o.touchdowns), sub: `${n0(o.passTd)} pass · ${n0(o.rushTd)} rush · ${n0(o.recTd)} rec` })}
          {chip('offense.firstDowns', { label: 'First downs', value: n0(o.firstDowns), sub: per(o.firstDowns) })}
          {chip('offense.compPct', { label: 'Completion %', value: o.compPct != null ? `${o.compPct.toFixed(1)}%` : '—', sub: `${n0(o.cmp)} of ${n0(o.passAtt)}` })}
          {chip('offense.yPerAtt', { label: 'Yards / attempt', value: n1(o.yPerAtt), sub: 'passing' })}
          {chip('offense.yPerCarry', { label: 'Yards / carry', value: n1(o.yPerCarry), sub: `${n0(o.rushAtt)} carries` })}
          {chip('offense.yPerRec', { label: 'Yards / catch', value: n1(o.yPerRec), sub: `${n0(o.recs)} of ${n0(o.targets)} targets` })}
          {chip('offense.turnovers', { label: 'Turnovers', value: n0(o.turnovers), sub: `${n0(o.interceptions)} INT · ${n0(o.fumblesLost)} fumbles lost` })}
          {chip('offense.sacksTaken', { label: 'Sacks taken', value: n0(o.sacksTaken), sub: per(o.sacksTaken) })}
          {chip('offense.longPass', { label: 'Longest pass', value: n0(o.longPass), sub: 'yards' })}
          {chip('offense.longRush', { label: 'Longest run', value: n0(o.longRush), sub: 'yards' })}
          {chip('offense.longRec', { label: 'Longest catch', value: n0(o.longRec), sub: 'yards' })}
        </>
      ))}
      {d.games > 0 && group('Defense', (
        <>
          {chip('defense.sacks', { label: 'Sacks', value: n0(d.sacks), sub: `${(d.sacks / d.games).toFixed(1)} per game` })}
          {chip('defense.interceptions', { label: 'Interceptions', value: n0(d.interceptions) })}
          {chip('defense.forcedFumbles', { label: 'Forced fumbles', value: n0(d.forcedFumbles) })}
          {chip('defense.fumbleRecoveries', { label: 'Fumble recoveries', value: n0(d.fumbleRecoveries) })}
          {chip('defense.takeaways', { label: 'Takeaways', value: n0(d.interceptions + d.fumbleRecoveries), sub: 'INT + recoveries' })}
          {chip('defense.touchdowns', { label: 'Defense & special teams TDs', value: n0(d.touchdowns), sub: d.safeties ? `${d.safeties} safet${d.safeties === 1 ? 'y' : 'ies'}` : null })}
          {chip('defense.ptsAllowedPerGame', { label: 'Real points allowed', value: n1(d.ptsAllowedPerGame), sub: 'per game (NFL points)' })}
          {chip('defense.ydsAllowedPerGame', { label: 'Yards allowed', value: n0(d.ydsAllowedPerGame), sub: 'per game' })}
        </>
      ))}
      {k.fga > 0 && group('Kicking', (
        <>
          {chip('kicking.fgm', { label: 'Field goals', value: `${n0(k.fgm)}/${n0(k.fga)}`, sub: k.fgPct != null ? `${k.fgPct.toFixed(1)}%` : null })}
          {chip('kicking.longFg', { label: 'Longest FG', value: n0(k.longFg), sub: 'yards' })}
          {chip('kicking.xpm', { label: 'Extra points', value: `${n0(k.xpm)}/${n0(k.xpa)}` })}
        </>
      ))}
      <div className="space-y-1 text-[11px] text-[var(--muted)]">
        <p><span className="font-bold text-[var(--text2)]">Ranks:</span> #1 is best, among all teams and within your conference. Stats where fewer is better, like turnovers, sacks taken and points allowed, are ranked that way. <span className="font-bold text-[var(--pos)]">Green</span> is the top third, <span className="font-bold text-[var(--neg)]">red</span> the bottom third.</p>
        <p>{g} week{g === 1 ? '' : 's'} of lineups. Only the weeks each player was in a starting lineup count, and a player's stats before or after he was on that roster don't.</p>
      </div>
    </div>
  );
}

// One grid for every offensive starter: grouped column headers (passing / rushing / receiving),
// players grouped by position with a subtotal per position, and a team total. Click a column header
// to sort the players within each position.
// Columns come from the league's scoring: a stat column shows only if the league scores it. Attempts,
// completions and targets are always shown as context.
const FANTASY_TITLE = 'Fantasy points under your league scoring, not real NFL points';
function buildGridColumns(w) {
  const cols = [
    { key: 'gs', label: 'GS', title: 'Games started for you', get: r => r.gs, fmt: v => v },
    { key: 'points', label: 'Fantasy pts', title: `${FANTASY_TITLE}, in the weeks he started for you`, get: r => r.points, fmt: n1, wide: true },
    { key: 'avg', label: 'Fantasy pts / start', title: 'Fantasy points per start (not real NFL points)', get: r => (r.gs ? r.points / r.gs : 0), fmt: n1, avg: true, wide: true }
  ];
  // scored = the scoring key that must carry a weight for the column to show (none = context column).
  const add = (group, key, label, title, scored) => {
    if (scored && !w[scored]) return;
    cols.push({ group, key, label, title, get: r => r.sums[key], fmt: n0 });
  };
  add('Passing', 'pass_cmp', 'Cmp', 'Completions (context)');
  add('Passing', 'pass_att', 'Att', 'Pass attempts (context)');
  add('Passing', 'pass_yd', 'Yds', 'Passing yards', 'pass_yd');
  add('Passing', 'pass_td', 'TD', 'Passing touchdowns', 'pass_td');
  add('Passing', 'pass_int', 'INT', 'Interceptions thrown', 'pass_int');
  add('Passing', 'pass_2pt', '2PT', 'Two-point conversion passes', 'pass_2pt');
  add('Rushing', 'rush_att', 'Att', 'Carries (context)');
  add('Rushing', 'rush_yd', 'Yds', 'Rushing yards', 'rush_yd');
  add('Rushing', 'rush_td', 'TD', 'Rushing touchdowns', 'rush_td');
  add('Rushing', 'rush_2pt', '2PT', 'Two-point conversion runs', 'rush_2pt');
  add('Receiving', 'rec_tgt', 'Tgt', 'Targets (context)');
  add('Receiving', 'rec', 'Rec', 'Receptions', 'rec');
  add('Receiving', 'rec_yd', 'Yds', 'Receiving yards', 'rec_yd');
  add('Receiving', 'rec_td', 'TD', 'Receiving touchdowns', 'rec_td');
  add('Receiving', 'rec_2pt', '2PT', 'Two-point conversion catches', 'rec_2pt');
  add('Ball security', 'fum_lost', 'Fum lost', 'Fumbles lost', 'fum_lost');
  add('Ball security', 'fum_rec_td', 'Fum rec TD', 'Fumble-recovery touchdowns', 'fum_rec_td');
  return cols;
}

function StarterStatGrid({ grid, weights }) {
  const [sortKey, setSortKey] = useState('points');
  const GRID_COLUMNS = useMemo(() => buildGridColumns(weights || {}), [weights]);
  const col = GRID_COLUMNS.find(c => c.key === sortKey) || GRID_COLUMNS[1];
  // Column totals; the Avg column is points per start across the rows, not a sum of averages.
  const total = (rows, c) => (c.avg
    ? (rows.reduce((s, r) => s + r.gs, 0) ? rows.reduce((s, r) => s + r.points, 0) / rows.reduce((s, r) => s + r.gs, 0) : 0)
    : rows.reduce((s, r) => s + (c.get(r) || 0), 0));
  const allRows = grid.flatMap(g => g.rows);
  const groups = GRID_COLUMNS.reduce((acc, c) => {
    const name = c.group || '';
    const last = acc[acc.length - 1];
    if (last && last.name === name) last.span += 1; else acc.push({ name, span: 1 });
    return acc;
  }, []);
  const cell = (c, r) => <td key={c.key} className={`text-right tabular-nums ${c.key === sortKey ? 'bg-[var(--surface2)]/40 font-semibold' : ''}`}>{c.key === 'gs' || c.key === 'points' || c.avg ? c.fmt(c.get(r)) : dash(c.get(r), c.fmt)}</td>;
  // The wrapper scrolls (up to 75% of the screen height) so the header and totals row stay pinned
  // while you scroll through every starter.
  return (
    <div className="max-h-[75vh] overflow-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
      <table className="w-full min-w-[64rem] text-sm [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:px-2.5 [&_th]:py-1.5">
        <thead className="sticky top-0 z-20 bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)] shadow-[0_1px_0_var(--border)]">
          <tr className="border-b border-[var(--border)]/60">
            <th rowSpan={2} className="text-left align-bottom">Player</th>
            {groups.map((g, i) => <th key={i} colSpan={g.span} className={`text-center text-[10px] tracking-wider ${g.name ? 'border-l border-[var(--border)]/60' : ''}`}>{g.name}</th>)}
          </tr>
          <tr>
            {GRID_COLUMNS.map(c => (
              <th key={c.key} className={`text-right ${c.wide ? 'min-w-[4.5rem] whitespace-normal leading-tight' : ''} ${c.group && GRID_COLUMNS.find(x => x.group === c.group) === c ? 'border-l border-[var(--border)]/60' : ''}`} title={c.title}>
                <button type="button" onClick={() => setSortKey(c.key)} className={`font-semibold hover:text-[var(--text)] ${c.key === sortKey ? 'text-[var(--text)]' : ''}`}>
                  {c.label}{c.key === sortKey && ' ▼'}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.map(g => {
            const rows = [...g.rows].sort((a, b) => (col.get(b) || 0) - (col.get(a) || 0) || b.points - a.points);
            return (
              <React.Fragment key={g.pos}>
                <tr className="bg-[var(--surface2)]/60"><td colSpan={GRID_COLUMNS.length + 1} className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--text2)]">{g.pos}</td></tr>
                {rows.map(r => (
                  <tr key={r.id} className="border-t border-[var(--border)]/50">
                    <td className="min-w-[11rem]">
                      <PlayerNameButton playerId={r.id} name={r.name} position={r.pos} className="font-semibold text-[var(--text)]" />
                      <span className="ml-1.5 text-[10px] font-semibold text-[var(--muted)]">{r.team}</span>
                    </td>
                    {GRID_COLUMNS.map(c => cell(c, r))}
                  </tr>
                ))}
                {rows.length > 1 && (
                  <tr className="border-t border-[var(--border)]/50 text-[var(--text2)]">
                    <td className="text-[11px] font-bold uppercase tracking-wider">{g.pos} total</td>
                    {GRID_COLUMNS.map(c => <td key={c.key} className="text-right tabular-nums font-bold">{c.key === 'gs' ? '' : (total(rows, c) ? c.fmt(total(rows, c)) : '')}</td>)}
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
        <tfoot className="sticky bottom-0 z-10 bg-[var(--surface2)] shadow-[0_-1px_0_var(--border2)]">
          <tr className="font-bold">
            <td className="text-[11px] uppercase tracking-wider">All QB / RB / WR / TE</td>
            {GRID_COLUMNS.map(c => <td key={c.key} className="text-right tabular-nums">{c.key === 'gs' ? '' : (total(allRows, c) ? c.fmt(total(allRows, c)) : '—')}</td>)}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// Kickers and team defenses each get their own table, with the columns that matter for them.
const SIMPLE_TABLE = 'w-full min-w-[34rem] text-sm [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:px-2.5 [&_th]:py-1.5';
const SIMPLE_HEAD = 'bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)]';
const avgPts = (r) => (r.gs ? r.points / r.gs : 0);
const num = 'text-right tabular-nums';

const FG_BUCKETS = [['fgm_0_19', '0-19'], ['fgm_20_29', '20-29'], ['fgm_30_39', '30-39'], ['fgm_40_49', '40-49'], ['fgm_50_59', '50-59'], ['fgm_60p', '60+']];
const PA_BUCKETS = [['pts_allow_0', '0'], ['pts_allow_1_6', '1-6'], ['pts_allow_7_13', '7-13'], ['pts_allow_14_20', '14-20'], ['pts_allow_21_27', '21-27'], ['pts_allow_28_34', '28-34'], ['pts_allow_35p', '35+']];
const FP_TITLE = 'Fantasy points under your league scoring, not real NFL points';

function KickerTable({ rows, weights = {} }) {
  if (!rows.length) return null;
  const sum = (k) => rows.reduce((s, r) => s + (r.sums[k] || 0), 0);
  const buckets = FG_BUCKETS.filter(([k]) => weights[k]);
  const extra = [['fgmiss', 'FG missed', 'Field goals missed'], ['xpm', 'XP made', 'Extra points made'], ['xpmiss', 'XP missed', 'Extra points missed']].filter(([k]) => weights[k]);
  const hs = 'text-right';
  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
      <table className={`${SIMPLE_TABLE} min-w-[52rem]`}>
        <thead className={SIMPLE_HEAD}>
          <tr>
            <th className="text-left" rowSpan={2}>Kickers</th><th className={hs} rowSpan={2}>GS</th>
            <th className={`${hs} min-w-[4.5rem] whitespace-normal leading-tight`} rowSpan={2} title={FP_TITLE}>Fantasy pts</th>
            <th className={`${hs} min-w-[4.5rem] whitespace-normal leading-tight`} rowSpan={2} title="Fantasy points per start (not real NFL points)">Fantasy pts / start</th>
            {buckets.length > 0 && <th colSpan={buckets.length} className="border-l border-[var(--border)]/60 text-center text-[10px] tracking-wider" title="Field goals made, by distance in yards">FG made, by yards</th>}
            {extra.length > 0 && <th colSpan={extra.length} className="border-l border-[var(--border)]/60 text-center text-[10px] tracking-wider">Misses and PATs</th>}
            <th colSpan={3} className="border-l border-[var(--border)]/60 text-center text-[10px] tracking-wider">Context</th>
          </tr>
          <tr>
            {buckets.map(([k, l], i) => <th key={k} className={`${hs} ${i === 0 ? 'border-l border-[var(--border)]/60' : ''}`} title={`Field goals made from ${l} yards`}>{l}</th>)}
            {extra.map(([k, l, t], i) => <th key={k} className={`${hs} ${i === 0 ? 'border-l border-[var(--border)]/60' : ''}`} title={t}>{l}</th>)}
            <th className={`${hs} border-l border-[var(--border)]/60`} title="Field goals made / attempted">FG</th><th className={hs}>FG %</th><th className={hs} title="Longest field goal">Long</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]/50">
          {rows.map(r => (
            <tr key={r.id}>
              <td className="min-w-[11rem]"><PlayerNameButton playerId={r.id} name={r.name} position={r.pos} className="font-semibold text-[var(--text)]" /> <span className="ml-1 text-[10px] font-semibold text-[var(--muted)]">{r.team}</span></td>
              <td className={num}>{r.gs}</td>
              <td className={num}>{n1(r.points)}</td>
              <td className={num}>{n1(avgPts(r))}</td>
              {buckets.map(([k], i) => <td key={k} className={`${num} ${i === 0 ? 'border-l border-[var(--border)]/60' : ''}`}>{dash(r.sums[k])}</td>)}
              {extra.map(([k], i) => <td key={k} className={`${num} ${i === 0 ? 'border-l border-[var(--border)]/60' : ''}`}>{dash(r.sums[k])}</td>)}
              <td className={`${num} border-l border-[var(--border)]/60`}>{n0(r.sums.fgm || 0)}/{n0(r.sums.fga || 0)}</td>
              <td className={num}>{r.sums.fga ? `${((r.sums.fgm || 0) / r.sums.fga * 100).toFixed(1)}%` : '—'}</td>
              <td className={num}>{dash(r.maxes.fgm_lng)}</td>
            </tr>
          ))}
        </tbody>
        {rows.length > 1 && (
          <tfoot className="bg-[var(--surface2)] font-bold">
            <tr className="border-t-2 border-[var(--border2)]">
              <td className="text-[11px] uppercase tracking-wider">All kickers</td>
              <td className={num}>{rows.reduce((s, r) => s + r.gs, 0)}</td>
              <td className={num}>{n1(rows.reduce((s, r) => s + r.points, 0))}</td>
              <td className={num}>{n1(rows.reduce((s, r) => s + r.points, 0) / Math.max(1, rows.reduce((s, r) => s + r.gs, 0)))}</td>
              {buckets.map(([k], i) => <td key={k} className={`${num} ${i === 0 ? 'border-l border-[var(--border)]/60' : ''}`}>{dash(sum(k))}</td>)}
              {extra.map(([k], i) => <td key={k} className={`${num} ${i === 0 ? 'border-l border-[var(--border)]/60' : ''}`}>{dash(sum(k))}</td>)}
              <td className={`${num} border-l border-[var(--border)]/60`}>{n0(sum('fgm'))}/{n0(sum('fga'))}</td>
              <td className={num}>{sum('fga') ? `${(sum('fgm') / sum('fga') * 100).toFixed(1)}%` : '—'}</td>
              <td className={num}>{dash(Math.max(...rows.map(r => r.maxes.fgm_lng || 0)))}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function DefenseTable({ rows, weights = {} }) {
  if (!rows.length) return null;
  const sum = (k) => rows.reduce((s, r) => s + (r.sums[k] || 0), 0);
  const played = rows.reduce((s, r) => s + r.played, 0);
  // Stat columns the league scores; each can roll up several feed keys (defense + special teams versions).
  const totalOf = (r, keys) => keys.reduce((s, k) => s + (r.sums[k] || 0), 0);
  const cols = [
    ['Sacks', ['sack'], 'Sacks'], ['INT', ['int'], 'Interceptions'], ['FF', ['ff', 'st_ff', 'def_st_ff'], 'Forced fumbles'],
    ['FR', ['fum_rec', 'def_st_fum_rec', 'st_fum_rec'], 'Fumble recoveries'], ['TD', ['def_td', 'def_st_td', 'st_td'], 'Defensive and special teams touchdowns'],
    ['Safe', ['safe'], 'Safeties'], ['Blk', ['blk_kick'], 'Blocked kicks']
  ].map(([label, keys, title]) => ({ label, keys: keys.filter(k => weights[k]), title })).filter(c => c.keys.length);
  const brackets = PA_BUCKETS.filter(([k]) => weights[k]);
  const hs = 'text-right';
  const bl = 'border-l border-[var(--border)]/60';
  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
      <table className={`${SIMPLE_TABLE} min-w-[56rem]`}>
        <thead className={SIMPLE_HEAD}>
          <tr>
            <th className="text-left" rowSpan={2}>Defenses</th><th className={hs} rowSpan={2}>GS</th>
            <th className={`${hs} min-w-[4.5rem] whitespace-normal leading-tight`} rowSpan={2} title={FP_TITLE}>Fantasy pts</th>
            <th className={`${hs} min-w-[4.5rem] whitespace-normal leading-tight`} rowSpan={2} title="Fantasy points per start (not real NFL points)">Fantasy pts / start</th>
            {cols.length > 0 && <th colSpan={cols.length} className={`${bl} text-center text-[10px] tracking-wider`}>Big plays</th>}
            {brackets.length > 0 && <th colSpan={brackets.length} className={`${bl} text-center text-[10px] tracking-wider`} title="How many games the defense landed in each real points-allowed bracket">Games by points allowed</th>}
            <th colSpan={2} className={`${bl} text-center text-[10px] tracking-wider`}>Context</th>
          </tr>
          <tr>
            {cols.map((c, i) => <th key={c.label} className={`${hs} ${i === 0 ? bl : ''}`} title={c.title}>{c.label}</th>)}
            {brackets.map(([k, l], i) => <th key={k} className={`${hs} ${i === 0 ? bl : ''}`} title={`Games where the defense allowed ${l} real points`}>{l}</th>)}
            <th className={`${hs} ${bl}`} title="Real NFL points allowed per game">Pts allowed / g</th><th className={hs} title="Yards allowed per game">Yds allowed / g</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]/50">
          {rows.map(r => (
            <tr key={r.id}>
              <td className="min-w-[11rem]"><PlayerNameButton playerId={r.id} name={r.name} position={r.pos} className="font-semibold text-[var(--text)]" /></td>
              <td className={num}>{r.gs}</td>
              <td className={num}>{n1(r.points)}</td>
              <td className={num}>{n1(avgPts(r))}</td>
              {cols.map((c, i) => <td key={c.label} className={`${num} ${i === 0 ? bl : ''}`}>{dash(totalOf(r, c.keys))}</td>)}
              {brackets.map(([k], i) => <td key={k} className={`${num} ${i === 0 ? bl : ''}`}>{dash(r.sums[k])}</td>)}
              <td className={`${num} ${bl}`}>{r.played ? n1((r.sums.pts_allow || 0) / r.played) : '—'}</td>
              <td className={num}>{r.played ? n0((r.sums.yds_allow || 0) / r.played) : '—'}</td>
            </tr>
          ))}
        </tbody>
        {rows.length > 1 && (
          <tfoot className="bg-[var(--surface2)] font-bold">
            <tr className="border-t-2 border-[var(--border2)]">
              <td className="text-[11px] uppercase tracking-wider">All defenses</td>
              <td className={num}>{rows.reduce((s, r) => s + r.gs, 0)}</td>
              <td className={num}>{n1(rows.reduce((s, r) => s + r.points, 0))}</td>
              <td className={num}>{n1(rows.reduce((s, r) => s + r.points, 0) / Math.max(1, rows.reduce((s, r) => s + r.gs, 0)))}</td>
              {cols.map((c, i) => <td key={c.label} className={`${num} ${i === 0 ? bl : ''}`}>{n0(rows.reduce((s, r) => s + totalOf(r, c.keys), 0))}</td>)}
              {brackets.map(([k], i) => <td key={k} className={`${num} ${i === 0 ? bl : ''}`}>{n0(sum(k))}</td>)}
              <td className={`${num} ${bl}`}>{played ? n1(sum('pts_allow') / played) : '—'}</td>
              <td className={num}>{played ? n0(sum('yds_allow') / played) : '—'}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

// Where your fantasy points came from: each scoring category's stat total x the league's weight, as
// sorted bars, with the category's rank among all teams and in your conference.
function FantasyBreakdown({ stats, categories, weights, ranks, conf }) {
  const b = stats.breakdown;
  const rows = categories.map(c => ({ ...c, ...b.cats[c.id], rank: ranks?.[`cat.${c.id}`] }))
    .filter(c => Math.abs(c.points) > 1e-9).sort((a, c) => c.points - a.points);
  if (!rows.length) return null;
  const maxAbs = Math.max(...rows.map(r => Math.abs(r.points)), 1);
  const gap = b.actual - b.explained;
  const wText = (c) => {
    const ws = [...new Set(c.keys.map(k => weights[k]))];
    return ws.length === 1 ? ` × ${ws[0]}` : '';
  };
  const cnt = (c) => (c.total >= 100 ? Math.round(c.total).toLocaleString() : (Math.round(c.total * 10) / 10).toLocaleString());
  return (
    <div className={`${CARD} space-y-3`}>
      <div>
        <div className="font-display text-sm font-black text-[var(--text)]">Where your fantasy points came from</div>
        <p className="text-[11px] text-[var(--muted)]">Each bar is a stat total times your league's scoring weight, for the weeks those players started for you. Ranks are for fantasy points in that category: #1 is the most among all teams.</p>
      </div>
      <ul className="space-y-1.5">
        {rows.map(r => {
          const third = r.rank ? Math.ceil(r.rank.overallOf / 3) : 0;
          const tone = !r.rank ? 'text-[var(--muted)]' : r.rank.overall <= third ? 'text-[var(--pos)]' : r.rank.overall > r.rank.overallOf - third ? 'text-[var(--neg)]' : 'text-[var(--muted)]';
          const neg = r.points < 0;
          return (
            <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[11rem_minmax(0,1fr)_5rem_9.5rem]">
              <div className="order-1 min-w-0 text-xs font-semibold text-[var(--text)] sm:order-none sm:truncate" title={r.label}>{r.label}</div>
              <div className="order-3 col-span-2 h-2 overflow-hidden rounded-full bg-[var(--surface2)] sm:order-none sm:col-span-1">
                <div className="h-full rounded-full" style={{ width: `${Math.max(1.5, (Math.abs(r.points) / maxAbs) * 100)}%`, background: neg ? 'var(--neg)' : 'var(--accent)' }} />
              </div>
              <div className="order-2 text-right text-xs font-bold tabular-nums text-[var(--text)] sm:order-none" title={`${cnt(r)} counted${wText(r)} = ${r.points.toFixed(1)} fantasy points`}>
                {r.points > 0 ? '+' : ''}{r.points.toFixed(1)}
              </div>
              <div className="order-4 col-span-2 flex items-center justify-between gap-2 sm:contents">
                <span className="text-[10px] text-[var(--muted)] sm:hidden">{cnt(r)}{wText(r)}</span>
                <span className={`text-right text-[11px] font-bold tabular-nums ${tone}`}>
                  {r.rank ? `#${r.rank.conf} in ${conf} · #${r.rank.overall} of ${r.rank.overallOf}` : ''}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-[var(--muted)]">
        Categories add up to <span className="font-bold text-[var(--text2)]">{b.explained.toFixed(1)}</span> fantasy points; your starters' real fantasy total was <span className="font-bold text-[var(--text2)]">{b.actual.toFixed(1)}</span>
        {Math.abs(gap) < 0.05 ? ', so every point is accounted for.' : <>, a gap of <span className="font-bold text-[var(--text2)]">{gap > 0 ? '+' : ''}{gap.toFixed(1)}</span>. That is scoring this breakdown doesn't cover (such as bonuses, stat corrections or weeks where a stat feed was missing).</>}
        {' '}Hover a number to see the stat count behind it.
      </p>
    </div>
  );
}

// Sortable columns for the waiver grid. Every sort falls back to newest first.
const WAIVER_COLUMNS = [
  { key: 'move', label: 'Move', get: i => i.kind },
  { key: 'player', label: 'Player', get: i => i.name.toLowerCase() },
  { key: 'week', label: 'Week', get: i => i.week, right: true },
  { key: 'type', label: 'Type / FAAB', get: i => (i.kind === 'add' ? (i.type === 'waiver' ? i.bid : 0) : -1), right: true },
  { key: 'points', label: 'Points', get: i => i.points, right: true },
  { key: 'starts', label: 'Starts', get: i => i.starts, right: true },
  { key: 'note', label: 'Note' }
];

// Every add and drop as a row in one sortable grid. Adds show what the player scored in your
// lineup (and the FAAB you bid); drops show what he scored for other teams afterward.
function WaiverLog({ log }) {
  const [sortKey, setSortKey] = useState('week');
  const [sortDir, setSortDir] = useState('desc');
  const items = useMemo(() => {
    const col = WAIVER_COLUMNS.find(c => c.key === sortKey);
    const flat = log.flatMap(m => [
      ...m.adds.map(p => ({ ...p, kind: 'add', week: m.week, created: m.created, bid: p.bid, type: m.type, key: `${m.id}-a-${p.id}` })),
      ...m.drops.map(p => ({ ...p, kind: 'drop', week: m.week, created: m.created, bid: 0, type: m.type, key: `${m.id}-d-${p.id}` }))
    ]);
    return flat.sort((a, b) => {
      const av = col.get(a), bv = col.get(b);
      const cmp = typeof av === 'string' ? av.localeCompare(bv) : av - bv;
      return (sortDir === 'asc' ? cmp : -cmp) || b.created - a.created;
    });
  }, [log, sortKey, sortDir]);
  const max = Math.max(1, ...items.map(i => i.points));
  const handleSort = (key) => {
    if (key === sortKey) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir(key === 'player' || key === 'move' ? 'asc' : 'desc'); }
  };
  if (items.length === 0) return <p className={`${CARD} text-xs text-[var(--muted)]`}>No waiver or free-agent moves to show.</p>;
  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
      <table className="w-full min-w-[46rem] text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
        <thead className="bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)]">
          <tr>
            {WAIVER_COLUMNS.map(c => {
              const active = c.key === sortKey;
              return (
                <th key={c.key} className={c.right ? 'text-right' : ''} aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {c.get ? (
                    <button type="button" onClick={() => handleSort(c.key)} className={`font-semibold uppercase hover:text-[var(--text)] ${active ? 'text-[var(--text)]' : ''}`}>
                      {c.label}<span className="ml-1 text-[10px]">{active ? (sortDir === 'desc' ? '▼' : '▲') : ''}</span>
                    </button>
                  ) : <span className="font-semibold">{c.label}</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]/70">
          {items.map(i => (
            <tr key={i.key}>
              <td className="w-16">
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${i.kind === 'add' ? 'bg-[var(--pos)]/15 text-[var(--pos)]' : 'bg-[var(--neg)]/15 text-[var(--neg)]'}`}>{i.kind === 'add' ? 'Add' : 'Drop'}</span>
              </td>
              <td className="min-w-[11rem]">
                <PlayerNameButton playerId={i.id} name={i.name} position={i.pos} className="font-semibold text-[var(--text)]" />
                <div className="text-[10px] font-semibold text-[var(--muted)]">{posTeam(i)}</div>
              </td>
              <td className="text-right font-bold tabular-nums text-[var(--text2)]">{i.week}</td>
              <td className="whitespace-nowrap text-right tabular-nums text-[var(--text2)]">
                {i.kind === 'drop' ? <span className="text-[var(--muted)]">—</span> : i.type === 'waiver' ? `$${i.bid} FAAB` : 'Free agent'}
              </td>
              <td className="w-44">
                <div className="flex items-center justify-end gap-2">
                  <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-[var(--surface2)] sm:block">
                    <div className="h-full rounded-full" style={{ width: `${(i.points / max) * 100}%`, background: i.kind === 'add' ? 'var(--pos)' : 'var(--neg)' }} />
                  </div>
                  <span className="w-12 text-right font-bold tabular-nums text-[var(--text)]">{i.points.toFixed(1)}</span>
                </div>
              </td>
              <td className="text-right tabular-nums text-[var(--text2)]">{i.starts || <span className="text-[var(--muted)]">—</span>}</td>
              <td className="whitespace-nowrap text-[11px] text-[var(--muted)]">
                {i.kind === 'add'
                  ? (i.starts ? 'In your lineup' : 'Never started for you')
                  : (i.starts ? 'Started for other teams since' : 'Not started by anyone since')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const VERDICT_STYLE = {
  Steal: 'bg-[var(--pos)] text-[var(--surface)]', Hit: 'bg-[var(--live)] text-[var(--surface)]',
  'As expected': 'bg-[var(--surface2)] text-[var(--text)]', Miss: 'bg-[var(--surface2)] text-[var(--neg)]', Bust: 'bg-[var(--neg)] text-[var(--surface)]'
};
const NOW_STYLE = { kept: 'text-[var(--pos)]', moved: 'text-[var(--live)]', dropped: 'text-[var(--neg)]' };

// Your draft, pick by pick, graded the way the Draft Value meter does: points over replacement in
// the weeks you started him, minus what that draft slot usually returns.
function DraftReview({ picks, summary }) {
  const who = useWhoLabel();
  const maxAbs = Math.max(1, ...picks.map(p => Math.abs(p.value)));
  return (
    <div className={CARD}>
      {summary && (
        <div className="mb-3 flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <div><span className="font-display text-2xl font-black tabular-nums">{ordinal(summary.rank)}</span> <span className="text-xs text-[var(--text2)]">of {summary.teams} drafts</span></div>
          <div className={`text-sm font-bold tabular-nums ${summary.net >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>{signed(summary.net, 0)} pts vs. what those draft slots usually return</div>
        </div>
      )}
      <ol className="divide-y divide-[var(--border)]/70">
        {picks.map(p => (
          <li key={p.pickNo} className="grid items-center gap-x-4 gap-y-1 py-2 text-sm sm:grid-cols-[6.5rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_6rem]">
            <div className="whitespace-nowrap text-xs font-bold tabular-nums text-[var(--muted)]">Rd {p.round} · #{p.pickNo}</div>
            <div className="min-w-0">
              <PlayerNameButton playerId={p.playerId} name={p.name} position={p.pos} className="font-semibold text-[var(--text)]" />
              <div className="text-[10px] font-semibold text-[var(--muted)]">{posTeam({ pos: p.pos, team: p.team })}</div>
            </div>
            <div className="text-xs">
              <div className={`font-bold ${NOW_STYLE[p.status]}`}>{p.status === 'kept' ? 'Still on your roster' : p.status === 'moved' ? `Now on ${who(p.now, p.conf)}` : 'Free agent now'}</div>
              <div className="text-[11px] text-[var(--muted)]">{p.forMeStarts ? `${p.forMePoints.toFixed(0)} pts in ${p.forMeStarts} start${p.forMeStarts === 1 ? '' : 's'} for you (${p.perStart.toFixed(1)} a start)` : 'Never started for you'}</div>
              {(p.outWeeks.length > 0 || p.limitedWeeks.length > 0) && (
                <div className="text-[11px] font-semibold text-[var(--live)]" title="Weeks he did not play, or took under half his usual snaps, while on your roster">
                  {p.outWeeks.length > 0 && `Out ${p.outWeeks.length} game${p.outWeeks.length === 1 ? '' : 's'} (wk ${p.outWeeks.join(', ')})`}
                  {p.outWeeks.length > 0 && p.limitedWeeks.length > 0 && ' · '}
                  {p.limitedWeeks.length > 0 && `Limited ${p.limitedWeeks.length} (wk ${p.limitedWeeks.join(', ')})`}
                </div>
              )}
            </div>
            <div>
              <div className="flex justify-between text-[11px] tabular-nums"><span className="text-[var(--muted)]">vs. slot</span><span className={`font-bold ${p.value >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>{signed(p.value, 0)}</span></div>
              <div className="relative mt-1 h-1.5 rounded-full bg-[var(--surface2)]">
                <span className="absolute inset-y-0 left-1/2 w-px bg-[var(--border2)]" />
                <span className="absolute inset-y-0 rounded-full" style={{ background: p.value >= 0 ? 'var(--pos)' : 'var(--neg)', ...(p.value >= 0 ? { left: '50%' } : { right: '50%' }), width: `${(Math.abs(p.value) / maxAbs) * 50}%` }} />
              </div>
            </div>
            <div className="sm:text-right">{p.verdict && <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${VERDICT_STYLE[p.verdict]}`}>{p.verdict}</span>}</div>
          </li>
        ))}
      </ol>
      <div className="mt-3 space-y-1 text-[11px] text-[var(--muted)]">
        <p><b className="text-[var(--text2)]">How it's graded:</b> every completed week of the season counts, but only the weeks you started the player, measured in points over a replacement-level player. That's compared with what the picks around that draft slot (in both leagues) usually return. Injuries aren't adjusted for: a pick who got hurt scores low because you started a replacement, so the games he was out or limited (from the real games-played and snap-count stats) are shown on each pick.</p>
        <p><b className="text-[var(--text2)]">Verdicts</b> rank each pick against every pick in both drafts: Steal is the top 10%, Hit the next 20%, Miss the next 20% from the bottom, Bust the bottom 10%.</p>
      </div>
    </div>
  );
}

function WeekByWeek({ report, conf, latestCompletedWeek, onPick }) {
  const otherConf = conf === 'AFC' ? 'NFC' : 'AFC';
  // Each opponent group is three aligned columns: result, opponent (team + manager), and score.
  const oppCells = (name, c, score, res, first) => {
    const divider = first ? 'border-l border-[var(--border)]/60' : '';
    return (
      <>
        <td className={`w-8 text-center font-extrabold ${divider} ${RESULT_STYLE[res] || ''}`}>{res || ''}</td>
        <td className="min-w-[10rem]">{name ? <Who manager={name} conf={c} className="text-[13px]" /> : <span className="text-[var(--muted)]">—</span>}</td>
        <td className="w-16 text-right tabular-nums text-[var(--text2)]">{score != null ? score.toFixed(1) : <span className="text-[var(--muted)]">—</span>}</td>
      </>
    );
  };
  const stickyHead = 'sticky z-[1] bg-[var(--surface2)]';
  const stickyCell = 'sticky z-[1] bg-[var(--surface)]';
  const groupHead = 'border-l border-[var(--border)]/60 text-center text-[10px] tracking-wider';
  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
      <table className="w-full min-w-[56rem] text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
        <thead className="bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)]">
          <tr className="border-b border-[var(--border)]/60">
            <th rowSpan={2} className={`${stickyHead} left-0 w-10 align-bottom`}>Wk</th>
            <th rowSpan={2} className={`${stickyHead} left-10 text-right align-bottom`}>My score</th>
            <th rowSpan={2} className="text-right align-bottom">My max</th>
            <th rowSpan={2} className="text-right align-bottom">League avg</th>
            <th rowSpan={2} className="text-right align-bottom">League rank</th>
            <th colSpan={3} className={groupHead}>In-conference</th>
            <th colSpan={3} className={groupHead}>Cross-conference</th>
          </tr>
          <tr>
            <th className="border-l border-[var(--border)]/60 text-center">Res</th><th>Opponent</th><th className="text-right">Score</th>
            <th className="border-l border-[var(--border)]/60 text-center">Res</th><th>Opponent</th><th className="text-right">Score</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]/70">
          {report.weeks.map(w => (
            <tr key={w.week} onClick={() => onPick(w.week)} className="cursor-pointer hover:bg-[var(--surface2)]/50" title="Open this week's matchup">
              <td className={`${stickyCell} left-0 font-bold text-[var(--text2)]`}>{w.week}</td>
              <td className={`${stickyCell} left-10 text-right font-bold tabular-nums`}>{w.score.toFixed(1)}</td>
              <td className="text-right tabular-nums text-[var(--text2)]">{w.maxScore != null ? w.maxScore.toFixed(1) : '—'}</td>
              <td className="text-right tabular-nums text-[var(--text2)]">{w.leagueAvg.toFixed(1)}</td>
              <td className="whitespace-nowrap text-right tabular-nums text-[var(--text2)]">{ordinal(w.leagueRank)} of {w.leagueTeams}</td>
              {oppCells(w.intraOpp, conf, w.intraOppScore, w.intraResult, true)}
              {oppCells(w.crossOpp, otherConf, w.crossOppScore, w.crossResult, true)}
            </tr>
          ))}
          {report.upcoming.map(u => (
            <tr key={`up-${u.week}`} onClick={() => onPick(u.week)} className="cursor-pointer hover:bg-[var(--surface2)]/60" title="Open this week's matchup">
              <td className={`${stickyCell} left-0 font-bold text-[var(--muted)]`}>{u.week}</td>
              <td className={`${stickyCell} left-10 whitespace-nowrap text-right text-xs font-semibold text-[var(--muted)]`}>{u.week === latestCompletedWeek + 1 ? 'This week' : 'Upcoming'}</td>
              <td className="text-right text-[var(--muted)]">—</td>
              <td className="text-right text-[var(--muted)]">—</td>
              <td className="text-right text-[var(--muted)]">—</td>
              {oppCells(u.intraOpp, conf, null, null, true)}
              {oppCells(u.crossOpp, otherConf, null, null, true)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function MySeasonTab({
  team, onPickTeam, afcManagers, nfcManagers, latestCompletedWeek, seasonWeeks,
  afcSeason, nfcSeason, schedule, standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama,
  standingsHistory, playersDB, draft, afcTransactions, nfcTransactions, afcRosterIdMap, nfcRosterIdMap,
  afcData, nfcData, projectionsByWeek, nflByTeamWeek, weekStats, statsLoaded
}) {
  const { openPreview } = useMatchupPreview();
  const who = useWhoLabel();
  const { mode: nameMode, displayName, managerName } = useNameDisplay();
  const conf = afcManagers.includes(team) ? 'AFC' : nfcManagers.includes(team) ? 'NFC' : null;
  const report = useMemo(() => (conf ? buildSeasonReport({
    manager: team, conf, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek,
    standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama, standingsHistory, playersDB, draft,
    transactions: conf === 'AFC' ? afcTransactions : nfcTransactions,
    rosterIdMap: conf === 'AFC' ? afcRosterIdMap : nfcRosterIdMap, seasonWeeks,
    afcData, nfcData, projectionsByWeek, nflByTeamWeek, weekStats
  }) : null), [weekStats, team, conf, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek, standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama, standingsHistory, playersDB, draft, afcTransactions, nfcTransactions, afcRosterIdMap, nfcRosterIdMap, seasonWeeks, afcData, nfcData, projectionsByWeek, nflByTeamWeek]);

  const status = latestCompletedWeek >= seasonWeeks ? 'Final regular season' : `Through Week ${latestCompletedWeek} · updates each week, final after Week ${seasonWeeks}`;

  if (!report) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-16 text-center">
        <h1 className="font-display text-3xl font-black text-[var(--text)]">My Season</h1>
        <p className="text-sm text-[var(--text2)]">Pick your team to see your season in review.</p>
        <TeamPicker afcManagers={afcManagers} nfcManagers={nfcManagers} value={team} onChange={onPickTeam} prefix={null} />
      </div>
    );
  }

  const { row, weeks, best, worst, bigWin, bigLoss, closestWin, closestLoss } = report;
  const pickWeek = (week) => openPreview(team, conf, week);
  const prizeList = report.prizes ? Object.entries(report.prizes).filter(([, n]) => n > 0) : [];
  const closeGames = report.games.filter(g => Math.abs(g.margin) < report.closeMargin);
  const confTeams = (conf === 'AFC' ? afcManagers : nfcManagers).length;
  const luckTotal = weeks.reduce((s, w) => s + (w.lpEarned - w.lpExpected), 0);
  const projWeeks = weeks.filter(w => Number.isFinite(w.projected));
  const projTotal = projWeeks.reduce((s, w) => s + (w.score - w.projected), 0);
  // Players moved by trade: acquired by you vs. sent to other teams (picks and FAAB aren't players).
  const playersTradedIn = report.tradeList.reduce((s, tr) => s + (tr.sides.find(x => x.manager === team)?.got?.length || 0), 0);
  const playersTradedOut = report.tradeList.reduce((s, tr) => s + tr.sides.filter(x => x.manager !== team).reduce((n, o) => n + (o.got?.length || 0), 0), 0);

  const tiles = [
    row && { label: 'Points for', value: row.pf.toFixed(0), caption: `${ordinal(report.pfRank)} of ${report.leagueSize} teams · ${(weeks.length ? row.pf / weeks.length : 0).toFixed(1)} a week` },
    report.allPlay && { label: 'All-play record', value: fmtRecord(report.allPlay), caption: `Your weekly scores against all ${report.leagueSize - 1} other teams, every week. The record with zero schedule luck.` },
    report.luck && { label: 'Luck', value: signed(report.luck.luck), tone: report.luck.luck >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]', caption: `${STANDINGS_PTS.short} ${report.luck.luck >= 0 ? 'above' : 'below'} what playing everyone each week would have earned (${report.luck.wins.toFixed(1)} vs ${report.luck.expected.toFixed(1)} expected).` },
    report.mean != null && report.spread != null && { label: 'Typical range', value: `${Math.round(report.mean - report.spread)}–${Math.round(report.mean + report.spread)}`, caption: `Most of your weeks land in this range. Your average is ${report.mean.toFixed(1)} and a typical week is about ${report.spread.toFixed(0)} points above or below it. A narrower range means a steadier team.` },
    report.boomBust && { label: 'Hot & cold weeks', value: `${report.boomBust.boom} / ${report.boomBust.bust}`, caption: 'Weeks in the league’s top 25% vs. its bottom 25%.' },
    { label: 'Weeks above average', value: `${report.aboveAvg} of ${weeks.length}`, caption: `Scored above that week's league average${report.aboveBest > 1 ? `; longest run ${report.aboveBest} weeks` : ''}.` },
    report.winStreak > 0 && { label: 'Longest win streak', value: report.winStreak, caption: `Games in a row, counting both of each week's games.${report.lossStreak > 1 ? ` Longest losing streak: ${report.lossStreak}.` : ''}` },
    { label: 'Close games', value: fmtRecord(report.closeRecord), caption: `Record in games decided by under ${report.closeMargin} points.`,
      detail: closeGames.length ? (
        <ul className="space-y-1">
          {closeGames.map(g => (
            <li key={`${g.week}-${g.opp}`} className="flex justify-between gap-2">
              <button type="button" onClick={() => pickWeek(g.week)} className="text-left hover:underline">Week {g.week} vs <b>{who(g.opp, g.oppConf)}</b></button>
              <span className={`font-bold tabular-nums ${g.margin > 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>{g.margin > 0 ? 'W' : 'L'} {Math.abs(g.margin).toFixed(1)}</span>
            </li>
          ))}
        </ul>
      ) : null },
    { label: 'In-conference / cross', value: `${fmtRecord(report.inConfRecord)} · ${fmtRecord(report.crossRecord)}`, caption: `Your record in ${conf} games, then against the ${conf === 'AFC' ? 'NFC' : 'AFC'}.` },
    report.projection && { label: 'Beat your projection', value: `${report.projection.beat} of ${report.projection.weeks}`, caption: `Weeks you scored more than Sleeper projected for the lineup you started. Added up over the season, you finished ${Math.abs(report.projection.total).toFixed(0)} points ${report.projection.total >= 0 ? 'above' : 'below'} those projections.`,
      detail: projWeeks.length ? (
        <ul className="space-y-1">
          {projWeeks.map(w => {
            const d = w.score - w.projected;
            return (
              <li key={w.week} className="flex justify-between gap-2">
                <button type="button" onClick={() => pickWeek(w.week)} className="text-left hover:underline">Week {w.week}: scored {w.score.toFixed(1)}, projected {w.projected.toFixed(1)}</button>
                <span className={`font-bold tabular-nums ${d >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>{signed(d)}</span>
              </li>
            );
          })}
        </ul>
      ) : null },
    report.sitStart && { label: 'Bench points', value: report.sitStart.left.toFixed(0), caption: `Left on the bench vs. your best possible lineup. You started ${report.sitStart.pct.toFixed(1)}% of it${report.sitStart.worst ? `; worst was Week ${report.sitStart.worst.week} (${report.sitStart.worst.left.toFixed(1)})` : ''}.` },
    { label: 'Roster moves', value: row?.moves ?? report.moves,
      caption: `${report.movesRank ? `${ordinal(report.movesRank.overall)} most in the league and ${ordinal(report.movesRank.conf)} in the ${conf} (league average ${report.movesRank.avg.toFixed(1)}, most ${report.movesRank.most}). ` : ''}Every completed waiver claim, free-agent add, drop and trade, same as the standings. ${report.moves} waiver / free-agent · ${report.tradeList.length} trade${report.tradeList.length === 1 ? '' : 's'} (${playersTradedIn} player${playersTradedIn === 1 ? '' : 's'} in, ${playersTradedOut} out)${report.faabTotal ? ` · $${report.faabTotal} FAAB bid` : ''}.`,
      detail: report.faabByWeek.length ? (
        <div className="space-y-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">FAAB by week</div>
          {report.faabByWeek.map(w => {
            const maxSpent = Math.max(1, ...report.faabByWeek.map(x => x.spent));
            return (
              <div key={w.week}>
                <div className="flex justify-between gap-2"><span className="font-semibold text-[var(--text)]">Week {w.week}</span><span className="font-bold tabular-nums text-[var(--text)]">${w.spent}</span></div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]"><div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(w.spent / maxSpent) * 100}%` }} /></div>
                <ul className="mt-1 space-y-0.5">
                  {w.adds.map(p => (
                    <li key={p.id} className="flex justify-between gap-2 text-[11px]">
                      <span><PlayerNameButton playerId={p.id} name={p.name} position={p.pos} className="font-semibold text-[var(--text)]" /> <span className="text-[var(--muted)]">{posTeam(p)}</span></span>
                      <span className="font-bold tabular-nums">{p.bid > 0 ? `$${p.bid}` : 'free'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      ) : null },
    report.waiver && { label: 'Waiver payoff', value: signed(report.waiver.net, 0), tone: report.waiver.net >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]', caption: `Points over replacement from ${report.waiver.pickups} pickup${report.waiver.pickups === 1 ? '' : 's'}${report.waiver.best ? `. Best: ${report.waiver.best.name} (${signed(report.waiver.best.value, 0)})` : ''}.` },
    report.trades && { label: 'Trades', value: `${report.trades.won}-${report.trades.lost}`, caption: `${report.trades.trades} trade${report.trades.trades === 1 ? '' : 's'}${report.trades.early ? `, ${report.trades.early} too early to grade` : ''}. Lineup points won or lost: ${signed(report.trades.net, 0)}. Full breakdown below.` },
    report.bestGame && { label: 'Best player game', value: report.bestGame.best.points.toFixed(1), caption: <><PlayerNameButton playerId={report.bestGame.id} name={report.bestGame.name} position={report.bestGame.pos} className="font-semibold" /> ({posTeam(report.bestGame)}) in Week {report.bestGame.best.week}, in your lineup.</> },
    report.draftSummary && { label: 'Draft', value: ordinal(report.draftSummary.rank), caption: `Your draft ranks ${ordinal(report.draftSummary.rank)} of ${report.draftSummary.teams} (${signed(report.draftSummary.net, 0)} pts vs. draft slots). Review below.` },
    report.drama && { label: 'Drama', value: report.drama.score, caption: `Most dramatic player: ${report.drama.top.player} (+${report.drama.top.points}). Details below.` }
  ].filter(Boolean);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <div className="flex min-w-0 items-center gap-4">
          <TeamMiniLogo manager={team} size={56} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${CONF_STYLES[conf].badge}`}>{conf}</span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">My Season</span>
            </div>
            <h1 className="truncate font-display text-3xl font-black text-[var(--text)]">{displayName(team, conf)}</h1>
            {(() => {
              const secondary = nameMode === 'teams' ? managerName(team, conf) : team;
              return secondary && secondary !== displayName(team, conf) ? <p className="text-sm font-semibold text-[var(--text2)]">{secondary}</p> : null;
            })()}
            <p className="text-xs text-[var(--text2)]">{status}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          {row && (
            <>
              <div><div className="font-display text-3xl font-black tabular-nums">{row.overallRecord}</div><div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Record</div></div>
              <div><div className="font-display text-3xl font-black tabular-nums">{ordinal(row.rank)}</div><div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">in {conf}</div></div>
              <div><div className="font-display text-3xl font-black tabular-nums">{row.totalPts.toFixed(1)}</div><div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">{STANDINGS_PTS.short}</div></div>
            </>
          )}
          <TeamPicker afcManagers={afcManagers} nfcManagers={nfcManagers} value={team} onChange={onPickTeam} prefix={null} />
        </div>
      </section>

      {weeks.length === 0 ? (
        <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--muted)]">No completed weeks yet. Check back after Week 1.</p>
      ) : (
        <>
          <Section title="Week by week" hint="Click a week to open its matchup. Upcoming weeks show who you play.">
            <WeekByWeek report={report} conf={conf} latestCompletedWeek={latestCompletedWeek} onPick={pickWeek} />
          </Section>

          <Section title="Highlights" hint="Tap one to open that week's matchup">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {best && (
                <button type="button" onClick={() => pickWeek(best.week)} className={`${CARD} text-left transition-colors hover:bg-[var(--surface2)]/60`}>
                  <div className={KICKER}>Best week</div>
                  <div className="mt-1 font-display text-3xl font-black tabular-nums text-[var(--pos)]">{best.score.toFixed(1)}</div>
                  <div className="mt-1 text-xs text-[var(--text2)]">Week {best.week} · {ordinal(best.leagueRank)} of {best.leagueTeams} that week (league average {best.leagueAvg.toFixed(1)})</div>
                </button>
              )}
              {worst && worst !== best && (
                <button type="button" onClick={() => pickWeek(worst.week)} className={`${CARD} text-left transition-colors hover:bg-[var(--surface2)]/60`}>
                  <div className={KICKER}>Worst week</div>
                  <div className="mt-1 font-display text-3xl font-black tabular-nums text-[var(--neg)]">{worst.score.toFixed(1)}</div>
                  <div className="mt-1 text-xs text-[var(--text2)]">Week {worst.week} · {ordinal(worst.leagueRank)} of {worst.leagueTeams} that week (league average {worst.leagueAvg.toFixed(1)})</div>
                </button>
              )}
              <GameCard title="Biggest win" game={bigWin} team={team} conf={conf} tone="text-[var(--pos)]">by {bigWin?.margin.toFixed(1)}</GameCard>
              <GameCard title="Worst loss" game={bigLoss} team={team} conf={conf} tone="text-[var(--neg)]">by {bigLoss ? Math.abs(bigLoss.margin).toFixed(1) : ''}</GameCard>
              <GameCard title="Closest win" game={closestWin} team={team} conf={conf} tone="text-[var(--pos)]">by {closestWin ? closestWin.margin.toFixed(1) : ''}</GameCard>
              <GameCard title="Closest loss" game={closestLoss} team={team} conf={conf} tone="text-[var(--neg)]">by {closestLoss ? Math.abs(closestLoss.margin).toFixed(1) : ''}</GameCard>
            </div>
          </Section>

          <Section title="Graphs" hint="Hover for exact numbers. Click any week to open its matchup.">
            <div className="grid gap-4 xl:grid-cols-2">
              <div className="xl:col-span-2"><WeeklyScoresChart weeks={weeks} onPick={pickWeek} /></div>
              {report.ranks && (
                <RankChart title={`Your ${conf} rank, week by week`} ranks={report.ranks.list} teams={confTeams} zones onPick={pickWeek}
                  hint={`Within your conference of ${confTeams}. Best ${ordinal(report.ranks.best)}, worst ${ordinal(report.ranks.worst)}, now ${ordinal(report.ranks.now)}.`} />
              )}
              {report.overallRanks && (
                <RankChart title="Your overall rank, week by week" ranks={report.overallRanks.list} teams={report.leagueSize} onPick={pickWeek}
                  hint={`Among all ${report.leagueSize} teams in both conferences, ranked by ${STANDINGS_PTS.short} then points. Best ${ordinal(report.overallRanks.best)}, worst ${ordinal(report.overallRanks.worst)}, now ${ordinal(report.overallRanks.now)}.`} />
              )}
              <WeeklyDivergingChart title="Luck, week by week" hint={`${STANDINGS_PTS.short} you earned minus what that week's score would usually earn against everyone.`}
                weeks={weeks} getValue={w => w.lpEarned - w.lpExpected} unit={STANDINGS_PTS.short} posLabel="Lucky weeks" negLabel="Unlucky weeks" total={luckTotal} onPick={pickWeek} />
              {projWeeks.length > 0 && (
                <WeeklyDivergingChart title="Vs. projections, week by week" hint="Your score minus the pregame projection for the lineup you started."
                  weeks={weeks} getValue={w => (Number.isFinite(w.projected) ? w.score - w.projected : NaN)} unit="pts" posLabel="Beat projection" negLabel="Missed projection" total={projTotal} onPick={pickWeek} />
              )}
              <LineCompareChart title="Your score vs. the league" hint="You against the league's high score and the league average each week. A line near the high means you led the league."
                weeks={weeks} series={LEAGUE_SERIES} onPick={pickWeek} />
              <LineCompareChart title="Points for vs. points against" hint="What you scored each week against the two teams you played. Above their line means you beat them."
                weeks={weeks} series={OPPONENT_SERIES} onPick={pickWeek} />
              <EfficiencyChart weeks={weeks} onPick={pickWeek} misses={report.lineupMisses} perfectWeeks={report.perfectWeeks} avgLeft={report.avgLeft} seasonPct={report.sitStart?.pct} />
            </div>
          </Section>

          <Section title="Quick hits" hint="Tiles with “Tap for details” open up">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {tiles.map(t => <Tile key={t.label} {...t} />)}
              {prizeList.length > 0 && (
                <div className={CARD}>
                  <div className={KICKER}>Trophy case</div>
                  <ul className="mt-2 space-y-1 text-sm text-[var(--text)]">
                    {prizeList.map(([k, n]) => <li key={k} className="flex justify-between gap-2"><span>{PRIZE_LABELS[k] || k}</span><span className="font-bold tabular-nums">{n}</span></li>)}
                  </ul>
                </div>
              )}
            </div>
          </Section>

          <Section title="Your players" hint="Starting points count only in the weeks you started them. Tap a name for the player card.">
            <div className="grid gap-4 lg:grid-cols-3">
              <PlayerList title="Scored the most for you" rows={report.topStarters.slice(0, 5)} empty="No starter points yet."
                sub={p => `${p.starts} start${p.starts === 1 ? '' : 's'} · best game ${p.best.points.toFixed(1)} (Wk ${p.best.week})`} tone="var(--pos)"
                gamesOf={p => p.log.map(g => ({ label: `Week ${g.week}`, value: g.points.toFixed(1), onClick: () => pickWeek(g.week) }))} />
              <PlayerList title="Scored on your bench" hint="Points you left on the bench" rows={report.topBench} empty="Nothing notable sat on your bench."
                sub={p => `${p.weeks} week${p.weeks === 1 ? '' : 's'} on the bench · best ${p.best.points.toFixed(1)} (Wk ${p.best.week})`} tone="var(--neg)"
                gamesOf={p => p.log.map(g => ({ label: `Week ${g.week} (on your bench)`, value: g.points.toFixed(1), onClick: () => pickWeek(g.week) }))} />
              <div className={CARD}>
                <div className={KICKER}>Points by position</div>
                <p className="mt-0.5 text-[11px] text-[var(--muted)]">Where your starting-lineup points came from</p>
                <ul className="mt-2 space-y-2">
                  {report.byPosition.map(p => (
                    <li key={p.pos}>
                      <div className="flex justify-between text-sm"><span className="font-semibold text-[var(--text)]">{p.pos}</span><span className="tabular-nums text-[var(--text2)]">{p.points.toFixed(0)} <span className="text-[10px] text-[var(--muted)]">({Math.round(p.share * 100)}%)</span></span></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]"><div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${p.share * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              </div>
              <PlayerList title="Biggest busts vs. projections" hint="Points below Sleeper's pregame projection, summed over the weeks you started him (2+ starts)"
                rows={report.bustsVsProj} getValue={p => p.deltaSum} fmt={v => signed(v, 0)} empty="Nobody is far under their projections." toneOf={() => 'var(--neg)'}
                sub={p => `Worst game: ${p.worstDelta.points.toFixed(1)} vs ${p.worstDelta.projected.toFixed(1)} projected (Wk ${p.worstDelta.week}) · ${p.deltaStarts} starts`}
                gamesOf={p => p.deltaLog.map(g => ({ label: `Week ${g.week}: ${g.points.toFixed(1)} vs ${g.projected.toFixed(1)} projected`, value: signed(g.delta), onClick: () => pickWeek(g.week) }))} />
              <PlayerList title="Biggest risers vs. projections" hint="Points above Sleeper's pregame projection, summed over the weeks you started him (2+ starts)"
                rows={report.risersVsProj} getValue={p => p.deltaSum} fmt={v => signed(v, 0)} empty="Nobody is far over their projections." toneOf={() => 'var(--pos)'}
                sub={p => `Best game: ${p.bestDelta.points.toFixed(1)} vs ${p.bestDelta.projected.toFixed(1)} projected (Wk ${p.bestDelta.week}) · ${p.deltaStarts} starts`}
                gamesOf={p => p.deltaLog.map(g => ({ label: `Week ${g.week}: ${g.points.toFixed(1)} vs ${g.projected.toFixed(1)} projected`, value: signed(g.delta), onClick: () => pickWeek(g.week) }))} />
              <PlayerList title="Out the most games" hint="Games he was on your roster, his team played, and he did not play: injury, IR, suspension or inactive. Byes don't count."
                rows={report.mostMissed} getValue={p => p.missed.length} fmt={v => `${v}`} unit="games" empty={report.hasStats ? 'Nobody on your roster has missed a game.' : 'Loading real games-played data…'} toneOf={() => 'var(--neg)'}
                sub={p => `Week${p.missed.length === 1 ? '' : 's'} ${p.missed.join(', ')}${p.startedMissed ? ` · you started him ${p.startedMissed} of those` : ''}${p.nowStatus ? ` · now listed ${p.nowStatus}` : ''}`} />
              <PlayerList title="Missed or left early" hint="Games out, plus games he played under half his usual snaps (hurt in-game or a lost role). Snap counts are real; Sleeper doesn't label the injury."
                rows={report.mostHurt} getValue={p => p.hurt} fmt={v => `${v}`} unit="games" empty={report.hasStats ? 'No player stands out.' : 'Loading real snap-count data…'} toneOf={() => 'var(--live)'}
                sub={p => `${p.missed.length} out${p.limited.length ? ` · ${p.limited.length} limited (wk ${p.limited.join(', ')})` : ''}`} />
              <PlayerList title="Scored the most against you" hint="Players on your opponents' lineups" rows={report.topAgainst} empty="No opposing lineup data yet." tone="var(--neg)"
                sub={p => `${p.games} game${p.games === 1 ? '' : 's'} against you · best ${p.best.points.toFixed(1)} (Wk ${p.best.week}, for ${who(p.best.opp, conf)})`}
                gamesOf={p => p.log.map(g => {
                  const oppConf = g.kind === 'In-conference' ? conf : (conf === 'AFC' ? 'NFC' : 'AFC');
                  return {
                    label: `Week ${g.week} · for ${who(g.opp, oppConf)} (${g.kind.toLowerCase()}) · you ${g.youScored.toFixed(1)}, they ${g.theyScored != null ? g.theyScored.toFixed(1) : '—'}`,
                    value: g.points.toFixed(1), onClick: () => pickWeek(g.week)
                  };
                })} />
            </div>
          </Section>

          <Section title="Starter stats" hint="Real box-score stats for every stat your league scores, counting only the weeks each player was in your lineup. Points here always mean fantasy points (your league's scoring), never real NFL points. Click a column to sort.">
            {!statsLoaded && !report.teamStats ? (
              <p className={`${CARD} text-center text-xs text-[var(--muted)]`}>Loading box-score stats…</p>
            ) : !report.teamStats ? (
              <p className={`${CARD} text-center text-xs text-[var(--muted)]`}>No box-score stats available yet.</p>
            ) : (
              <div className="space-y-4">
                <TeamStatSheet stats={report.teamStats} ranks={report.statRanks} conf={conf} />
                <FantasyBreakdown stats={report.teamStats} categories={report.scoringCategories} weights={report.scoringWeights} ranks={report.statRanks} conf={conf} />
                <StarterStatGrid grid={report.statGrid} weights={report.scoringWeights} />
                <KickerTable rows={report.kickerRows} weights={report.scoringWeights} />
                <DefenseTable rows={report.defenseRows} weights={report.scoringWeights} />
              </div>
            )}
          </Section>

          {report.myPicks.length > 0 && (
            <Section title="Draft review" hint="Each pick graded against its draft slot, and where he is now">
              <DraftReview picks={report.myPicks} summary={report.draftSummary} />
            </Section>
          )}

          {report.tradeList.length > 0 && (
            <Section title="Your trades" hint="Graded the way the Fleece Meter does: lineup points each side got from the deal">
              <div className={`${CARD} space-y-2`}>
                <div className="flex flex-wrap items-center gap-3 text-[10px] text-[var(--muted)]">
                  <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-[var(--accent)]" />started for new team</span>
                  <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-[var(--muted)]" />benched / elsewhere</span>
                  <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-[var(--border2)] opacity-60" />before the trade</span>
                </div>
                {report.tradeList.map(tr => <TradeCard key={tr.id} trade={tr} />)}
              </div>
            </Section>
          )}

          <Section title="Waiver wire & drops" hint="Every add and drop. Points count in the weeks the player was in a starting lineup.">
            <WaiverLog log={report.moveLog} />
          </Section>

          {report.dramaPlayers.length > 0 && (
            <Section title="Drama on your roster" hint="Real-life headlines around your players. Tap a source to read it.">
              <div className={CARD}>
                <ul className="grid gap-x-8 gap-y-3 text-xs lg:grid-cols-2">
                  {report.dramaPlayers.map(p => (
                    <li key={p.player}>
                      <div className="text-sm font-bold text-[var(--text)]">{p.player} <span className="font-normal text-[var(--muted)]">{[p.position, p.nflTeam].filter(Boolean).join(' · ')}</span> <span className="text-[var(--text2)]">+{p.points}</span></div>
                      {p.evidence.slice(0, 2).map(e => (
                        <div key={`${e.tag}|${e.text}`} className="text-[var(--text2)]">
                          <span className="font-bold">{e.tag}</span> · {e.date ? `${e.date} · ` : ''}{e.text}{' '}
                          {e.link ? <a href={e.link} target="_blank" rel="noreferrer" className="underline">({e.source})</a> : <span>({e.source})</span>}
                        </div>
                      ))}
                    </li>
                  ))}
                </ul>
              </div>
            </Section>
          )}

          <details className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-bold">
              Head to head
              <span className="text-xs font-semibold text-[var(--muted)] group-open:hidden">Show</span>
              <span className="hidden text-xs font-semibold text-[var(--muted)] group-open:inline">Hide</span>
            </summary>
            <div className="overflow-x-auto border-t border-[var(--border)]">
              <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
                <thead className="bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)]">
                  <tr><th>Opponent</th><th>Record</th><th className="text-right">Avg margin</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/70">
                  {report.headToHead.map(o => (
                    <tr key={o.manager}>
                      <td><Who manager={o.manager} conf={o.conf} showLogo className="font-semibold" /></td>
                      <td className="font-bold tabular-nums">{fmtRecord(o)}</td>
                      <td className={`text-right tabular-nums font-semibold ${o.margin >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>{signed(o.margin / o.games)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
