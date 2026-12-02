import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { buildSeasonReport, buildCompare, COMPARE_LEAGUE, COMPARE_CONF, COMPARE_TWIN } from '../lib/mySeason';
import { STANDINGS_PTS } from '../lib/terms';
import { CONF_STYLES, positionStyle } from '../lib/theme';
import { useMatchupPreview } from '../context/MatchupPreviewContext';
import TeamName from './TeamName';
import TeamMiniLogo from './TeamMiniLogo';
import PlayerNameButton from './PlayerNameButton';
import { TeamPicker } from './shared';
import { TradeCard } from './FunVisuals';
import { useNameDisplay } from '../context/NameDisplayContext';
import Abbr from './Abbr';
import ScrollCue from './ScrollCue';
import { CardHeader, Segmented, JumpBar } from './ui';

// A team name (opens the roster) with the fantasy manager's name in small subtext, the same
// team/manager pairing used across the site (see the name display setting).
function Who({ manager, conf, showLogo = false, className = '', align = 'items-start' }) {
  const { mode, displayName, managerName } = useNameDisplay();
  const primary = displayName(manager, conf);
  const secondary = mode === 'teams' ? managerName(manager, conf) : manager;
  return (
    <span className={`inline-flex min-w-0 flex-col leading-tight ${align}`}>
      <TeamName manager={manager} conf={conf} showLogo={showLogo} className={className} />
      {secondary && secondary !== primary && <span className="truncate text-[11px] font-medium text-[var(--muted)]">{secondary}</span>}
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

// One container per object: CARD has its own padding; FRAME is the same box with no padding, for a
// CardHeader on top and a BODY block (or a table) below.
const CARD = 'rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-sm sm:p-4';
const FRAME = 'overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm';
const BODY = 'p-3 sm:p-4';
const KICKER = 'text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]';
const HINT = 'text-[11px] leading-snug text-[var(--muted)]';
const TAP = 'text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]';
// Last grid item stretches to fill its row at each breakpoint (static class names so Tailwind sees them).
const SPAN_SM = ['sm:col-span-1', 'sm:col-span-2'];
const SPAN_LG = ['lg:col-span-1', 'lg:col-span-3', 'lg:col-span-2'];
const SPAN_XL = ['xl:col-span-1', 'xl:col-span-4', 'xl:col-span-3', 'xl:col-span-2'];
const fillLastRow = (n) => `${SPAN_SM[n % 2]} ${SPAN_LG[n % 3]} ${SPAN_XL[n % 4]}`;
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
// `compare` ({ name, mine, theirs, better, gap, note }) adds a You | target row under the number with the
// better side in green and the gap underneath.
function Tile({ label, value, caption, tone = 'text-[var(--text)]', detail, span = '', compare }) {
  const [open, setOpen] = useState(false);
  const body = (
    <>
      <div className={KICKER}>{label}</div>
      <div className={`mt-1 font-display text-2xl font-black tabular-nums leading-none ${tone}`}>{value}</div>
      {compare && (
        <div className="mt-2 border-t border-[var(--border)] pt-2">
          <div className="grid grid-cols-2 gap-2">
            {[['mine', 'You', 'var(--accent)', compare.mine], ['theirs', compare.name, CMP, compare.theirs]].map(([side, name, color, v]) => (
              <div key={side} className="min-w-0">
                <div className="truncate text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color }} title={name}>{name}</div>
                <div className={`font-display text-base font-black tabular-nums leading-tight ${compare.better === side ? 'text-[var(--pos)]' : 'text-[var(--text2)]'}`}>{v}</div>
              </div>
            ))}
          </div>
          {(compare.gap || compare.note) && (
            <div className="mt-1 text-[11px] leading-snug text-[var(--text2)]">
              {compare.gap && <span className={`font-bold tabular-nums ${compare.better === 'mine' ? 'text-[var(--pos)]' : ''}`}>{compare.gap}</span>}
              {compare.gap && compare.note ? ' · ' : ''}{compare.note}
            </div>
          )}
        </div>
      )}
      {caption && <div className="mt-1.5 text-xs leading-snug text-[var(--text2)]">{caption}</div>}
      {detail && <div className={`mt-1.5 ${TAP}`}>{open ? 'Hide details' : 'Tap for details'}</div>}
    </>
  );
  if (!detail) return <div className={`${CARD} ${span}`}>{body}</div>;
  return (
    <div className={`${CARD} ${open && !span ? 'sm:col-span-2' : span}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} className="block w-full text-left">{body}</button>
      {open && <div className="mt-2 border-t border-[var(--border)] pt-2 text-xs text-[var(--text2)]">{detail}</div>}
    </div>
  );
}

// A single game, clickable: opens the matchup preview for that week.
function GameCard({ title, game, team, conf, tone, children, them }) {
  const { openPreview } = useMatchupPreview();
  const who = useWhoLabel();
  if (!game) return null;
  return (
    <button type="button" onClick={() => openPreview(team, conf, game.week)} className={`${CARD} text-left transition-colors hover:bg-[var(--surface2)]/60`}>
      <div className="flex items-baseline justify-between gap-2">
        <div className={KICKER}>{title}</div>
        <div className="text-[11px] font-semibold text-[var(--muted)]">Wk {game.week} · {game.kind}</div>
      </div>
      <div className="mt-1 font-display text-2xl font-black tabular-nums leading-none text-[var(--text)]">
        {game.mine.toFixed(2)} <span className="text-base font-semibold text-[var(--muted)]">to</span> {game.theirs.toFixed(2)}
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-2 text-xs text-[var(--text2)]">
        <span className="min-w-0 truncate">vs <span className="font-semibold">{who(game.opp, game.oppConf)}</span></span>
        <span className={`shrink-0 font-bold ${tone}`}>{children}</span>
      </div>
      {them}
    </button>
  );
}

const RESULT_STYLE = { W: 'text-[var(--pos)]', L: 'text-[var(--neg)]', T: 'text-[var(--text2)]' };

// "Compare with": your team stays in the accent color; the other team or average is always this one.
// A violet mixed from two theme colors: the theme's red, green, amber, blue and teal are all taken by
// results, opponents and your own team, so none of them is free on its own.
const CMP = 'color-mix(in srgb, var(--proj) 50%, var(--coral, var(--neg)))';
const COMPARE_KEY = 'lenzone_compare_with';
const readCompare = () => {
  try { return window.localStorage.getItem(COMPARE_KEY) || null; } catch { return null; }
};
const writeCompare = (v) => {
  try { if (v) window.localStorage.setItem(COMPARE_KEY, v); else window.localStorage.removeItem(COMPARE_KEY); } catch { /* storage blocked */ }
};
// Who wins a stat: 'mine', 'theirs', or null for a tie. `low` means fewer is better.
const winnerOf = (mine, theirs, low = false) => {
  if (!Number.isFinite(mine) || !Number.isFinite(theirs) || Math.abs(mine - theirs) < 1e-9) return null;
  return (mine > theirs) !== low ? 'mine' : 'theirs';
};
// Small round of the compare color, used wherever the other side is named.
const CmpDot = () => <span aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: CMP }} />;
// A name cut to about 11 characters for tight labels (the full name goes in a title).
const clipName = (s, n = 11) => { const t = String(s ?? ''); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
// "<name> 12.3 · you +4.5" line in the compare color; the gap turns green when you're ahead. `ahead` null = no gap shown.
function ThemLine({ label, text, gap, ahead, className = '' }) {
  return (
    <div className={`mt-1 truncate text-[11px] tabular-nums ${className}`} title={`${label} ${text}`}>
      <span className="font-bold" style={{ color: CMP }}>{label} {text}</span>
      {gap != null && <span className={ahead ? 'font-bold text-[var(--pos)]' : 'text-[var(--text2)]'}> · {gap}</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Charts. They share the conventions of the league-wide graphs: round axis steps with a little
// headroom, the app's win/loss colors, dashed reference lines, hover to read an exact value (a
// dashed line follows the hovered week), click to open that week's matchup, and a legend with counts.
// ---------------------------------------------------------------------------------------------
// `hint` becomes the muted text beside the title; keep it to a short line.
function ChartCard({ title, hint, legend, action, children }) {
  return (
    <div className={FRAME}>
      <CardHeader title={title} meta={hint}>{action}</CardHeader>
      <div className={BODY}>
        {children}
        {legend && <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text2)]">{legend}</div>}
      </div>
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

// The charts below draw at their real pixel width: the svg's viewBox is the width of the box it sits
// in, so a phone gets ~11px text and a laptop gets the same, instead of one fixed viewBox that is
// scaled up or down (which shrank axis text to ~4px on a phone). Returns [ref for the <svg>, width].
function useFitWidth(fallback = 760) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => { const n = Math.round(el.getBoundingClientRect().width); if (n > 0) setWidth(n); };
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}
// Chart text size in real pixels, and the width below which the right-hand hover readout is dropped
// (on a phone a tap opens the matchup, so the readout would only eat a third of the plot).
const CHART_FS = 11.5;
const COMPACT_W = 520;

// Your score each week: bar color is the result (see CATEGORY), the faint dashed cap is the best
// lineup you could have started, the short solid tick is your pregame projection, and the dashed
// grey tick is the league median that week. Weeks with the league's high score are flagged.
function WeeklyScoresChart({ weeks, onPick, extra, cmp }) {
  const [hover, setHover] = useState(null);
  const [svgRef, W] = useFitWidth(1100);
  const compact = W < COMPACT_W;
  const H = compact ? 250 : 320;
  const PAD = compact ? { l: 34, r: 8, t: 22, b: 26 } : { l: 42, r: 100, t: 26, b: 28 };
  const cs = (w) => (cmp ? cmp.weeks[w.week]?.score : null);
  const rawMax = Math.max(1, ...weeks.flatMap(w => [w.score, w.maxScore, w.projected, w.leagueMedian, cs(w)].filter(Number.isFinite)));
  const ticks = ticksBetween(0, rawMax);
  const domainMax = rawMax * 1.08;
  const slot = (W - PAD.l - PAD.r) / weeks.length;
  const bar = Math.min(44, slot * 0.64);
  // Three-digit score labels need ~21px; when a phone is showing many weeks they are left to the tap/tooltip.
  const showValues = slot >= 21;
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / domainMax);
  const counts = weeks.reduce((c, w) => ({ ...c, [w.category]: (c[w.category] || 0) + 1 }), {});
  const hovered = hover != null ? weeks.find(w => w.week === hover) : null;
  const hasMax = weeks.some(w => Number.isFinite(w.maxScore));
  const hasProj = weeks.some(w => Number.isFinite(w.projected));
  return (
    <ChartCard
      title="Your score each week"
      legend={(
        <>
          {Object.entries(CATEGORY).map(([k, c]) => <Swatch key={k} color={c.color} label={`${c.label} (${counts[k] || 0})`} />)}
          {hasMax && <Swatch color="var(--muted)" label="Best possible lineup" dashed />}
          {hasProj && <Swatch color="var(--text)" label="Pregame projection" tick />}
          <Swatch color="var(--muted)" label="League median" dashed />
          {cmp && <span className="flex items-center gap-1.5 font-semibold" style={{ color: CMP }}><span className="inline-block h-2.5 w-2.5 rotate-45 border-2 border-[var(--surface)]" style={{ background: CMP }} />{cmp.name}</span>}
          {extra}
        </>
      )}
    >
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Your score each week" style={{ fontFamily: DATA_FONT }} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeOpacity="0.35" />
            <text x={PAD.l - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={CHART_FS} fill="var(--muted)">{Math.round(t)}</text>
          </g>
        ))}
        {hovered && (
          <g pointerEvents="none">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(hovered.score)} y2={y(hovered.score)} stroke={CATEGORY[hovered.category].color} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
            {!compact && <text x={W - PAD.r + 6} y={y(hovered.score)} dominantBaseline="middle" fontSize={CHART_FS} fontWeight="700" fill={CATEGORY[hovered.category].color}>Wk {hovered.week}: {hovered.score.toFixed(2)}</text>}
            {Number.isFinite(cs(hovered)) && (
              <>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(cs(hovered))} y2={y(cs(hovered))} stroke={CMP} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
                {!compact && <text x={W - PAD.r + 6} y={y(cs(hovered)) + (Math.abs(y(cs(hovered)) - y(hovered.score)) < 14 ? (cs(hovered) > hovered.score ? -14 : 14) : 0)} dominantBaseline="middle" fontSize={CHART_FS} fontWeight="700" fill={CMP}>{cmp.short}: {cs(hovered).toFixed(2)}</text>}
              </>
            )}
          </g>
        )}
        {weeks.map((w, i) => {
          const cx = PAD.l + slot * i + slot / 2;
          const color = CATEGORY[w.category].color;
          const top = Math.max(w.score, w.maxScore ?? 0);
          const dim = hover != null && hover !== w.week;
          return (
            <g key={w.week} onClick={() => onPick(w.week)} onMouseEnter={() => setHover(w.week)} style={{ cursor: 'pointer' }} opacity={dim ? 0.45 : 1}>
              <title>{`Week ${w.week}: ${w.score.toFixed(2)} · ${ordinal(w.leagueRank)} of ${w.leagueTeams}${w.maxScore ? ` · best possible ${w.maxScore.toFixed(2)}` : ''}${w.projected ? ` · projected ${w.projected.toFixed(2)}` : ''} · league median ${w.leagueMedian.toFixed(2)}.${Number.isFinite(cs(w)) ? ` ${cmp.name}: ${cs(w).toFixed(2)}.` : ''} ${CATEGORY[w.category].label}.`}</title>
              <rect x={cx - slot / 2} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} fill="transparent" />
              {w.maxScore != null && w.maxScore > w.score && (
                <rect x={cx - bar / 2} y={y(w.maxScore)} width={bar} height={y(w.score) - y(w.maxScore)} rx="3" fill={color} fillOpacity="0.12" stroke={color} strokeOpacity="0.7" strokeDasharray="4 3" />
              )}
              <rect x={cx - bar / 2} y={y(w.score)} width={bar} height={Math.max(1, y(0) - y(w.score))} rx="3" fill={color} fillOpacity="0.88" />
              {Number.isFinite(w.projected) && <line x1={cx - bar / 2 - 3} x2={cx + bar / 2 + 3} y1={y(w.projected)} y2={y(w.projected)} stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />}
              <line x1={cx - slot / 2 + 2} x2={cx + slot / 2 - 2} y1={y(w.leagueMedian)} y2={y(w.leagueMedian)} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="4 3" />
              {/* With a comparison on, the score sits inside the bar so the marker never covers it. */}
              {showValues && <text x={cx} y={cmp ? y(w.score) + 14 : y(top) - 6} textAnchor="middle" fontSize={CHART_FS} fontWeight="800" fill={cmp ? 'var(--surface)' : 'var(--text)'}>{w.score.toFixed(0)}</text>}
              {w.isHighScore && (showValues
                ? <text x={cx} y={y(top) - 19} textAnchor="middle" fontSize={CHART_FS} fontWeight="800" fill="var(--pos)">HIGH</text>
                : <circle cx={cx} cy={y(top) - 8} r="3" fill="var(--pos)" />)}
              {Number.isFinite(cs(w)) && <rect x={cx - 6} y={y(cs(w)) - 6} width="12" height="12" transform={`rotate(45 ${cx} ${y(cs(w))})`} fill={CMP} stroke="var(--surface)" strokeWidth="1.5" />}
              <text x={cx} y={H - 9} textAnchor="middle" fontSize={CHART_FS} fill="var(--muted)">{w.week}</text>
            </g>
          );
        })}
        {cmp && (
          <polyline pointerEvents="none" fill="none" stroke={CMP} strokeWidth="1.5" strokeOpacity="0.7" strokeLinejoin="round"
            points={weeks.filter(w => Number.isFinite(cs(w))).map(w => `${PAD.l + slot * weeks.indexOf(w) + slot / 2},${y(cs(w))}`).join(' ')} />
        )}
      </svg>
      {/* Sub-graph on the same week columns: where each week's score ranked among every team that week. */}
      <ScoringRankStrip weeks={weeks} W={W} PAD={PAD} slot={slot} hover={hover} setHover={setHover} onPick={onPick} cmp={cmp} />
    </ChartCard>
  );
}

// Your scoring rank each week (1 = the highest score in the league that week), as a line under the
// score bars so each point sits under its own week.
function ScoringRankStrip({ weeks, W, PAD, slot, hover, setHover, onPick, cmp }) {
  const H = W < COMPACT_W ? 120 : 140, top = 22, bottom = 22;
  const cr = (w) => (cmp?.kind === 'manager' ? cmp.weeks[w.week]?.leagueRank : null);
  const cmpWeeks = weeks.filter(w => Number.isFinite(cr(w)));
  const teams = Math.max(...weeks.map(w => w.leagueTeams));
  const x = (i) => PAD.l + slot * i + slot / 2;
  const y = (r) => top + (H - top - bottom) * ((r - 1) / (teams - 1));
  const pts = weeks.map((w, i) => `${x(i)},${y(w.leagueRank)}`).join(' ');
  const grid = [1, Math.round(teams / 4), Math.round(teams / 2), Math.round((teams * 3) / 4), teams];
  return (
    <div className="mt-1 border-t border-[var(--border)] pt-2">
      <div className={KICKER}>Scoring rank, 1 = top of {teams} <span className="font-medium normal-case tracking-normal">that week</span>{cmpWeeks.length > 0 && <span className="ml-2 font-bold normal-case tracking-normal" style={{ color: CMP }}><CmpDot />{cmp.name}</span>}</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Your scoring rank each week" style={{ fontFamily: DATA_FONT }} onMouseLeave={() => setHover(null)}>
        {grid.map(r => (
          <g key={r}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(r)} y2={y(r)} stroke="var(--border)" strokeOpacity="0.35" />
            <text x={PAD.l - 6} y={y(r)} textAnchor="end" dominantBaseline="middle" fontSize={CHART_FS} fill="var(--muted)">{r}</text>
          </g>
        ))}
        {cmpWeeks.length > 0 && <polyline pointerEvents="none" points={cmpWeeks.map(w => `${x(weeks.indexOf(w))},${y(cr(w))}`).join(' ')} fill="none" stroke={CMP} strokeWidth="2" strokeOpacity="0.8" strokeLinejoin="round" />}
        <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
        {weeks.map((w, i) => {
          const dim = hover != null && hover !== w.week;
          const c = cr(w);
          return (
            <g key={w.week} onClick={() => onPick(w.week)} onMouseEnter={() => setHover(w.week)} style={{ cursor: 'pointer' }} opacity={dim ? 0.45 : 1}>
              <title>{`Week ${w.week}: ${ordinal(w.leagueRank)} of ${w.leagueTeams} in scoring${Number.isFinite(c) ? `, ${cmp.name} ${ordinal(c)}` : ''}. Tap for the matchup.`}</title>
              <rect x={x(i) - slot / 2} y={top - 12} width={slot} height={H - top - bottom + 24} fill="transparent" />
              {Number.isFinite(c) && <circle cx={x(i)} cy={y(c)} r="3.5" fill={CMP} stroke="var(--surface)" strokeWidth="1.5" />}
              <circle cx={x(i)} cy={y(w.leagueRank)} r="4.5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
              <text x={x(i)} y={y(w.leagueRank) - 9} textAnchor="middle" fontSize={CHART_FS} fontWeight="800" fill="var(--text)">{w.leagueRank}</text>
              {Number.isFinite(c) && c !== w.leagueRank && <text x={x(i)} y={y(c) + (c > w.leagueRank ? 15 : -9)} textAnchor="middle" fontSize={CHART_FS} fontWeight="800" fill={CMP}>{c}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Rank after each completed week, 1 at the top. For the conference chart the top 5 spots are
// shaded (playoffs) and the dashed line marks the 6th (wild card); the overall chart is among all teams.
function RankChart({ title, hint, ranks, teams, zones, onPick, action, cmpRanks, cmpName, cmpShort }) {
  const [hover, setHover] = useState(null);
  const [svgRef, W] = useFitWidth(760);
  const compact = W < COMPACT_W;
  const H = compact ? 210 : 230;
  const PAD = compact ? { l: 30, r: 10, t: 14, b: 26 } : { l: 34, r: 96, t: 14, b: 26 };
  const cr = (i) => (cmpRanks && Number.isFinite(cmpRanks[i]) ? cmpRanks[i] : null);
  const x = (i) => PAD.l + ((W - PAD.l - PAD.r) * (ranks.length === 1 ? 0.5 : i / (ranks.length - 1)));
  const y = (r) => PAD.t + (H - PAD.t - PAD.b) * ((r - 1) / (teams - 1));
  const pts = ranks.map((r, i) => `${x(i)},${y(r)}`).join(' ');
  const gridRanks = zones ? [1, 5, 6, teams] :[1, Math.round(teams / 4), Math.round(teams / 2), Math.round((teams * 3) / 4), teams];
  const hovered = hover != null ? { week: hover + 1, rank: ranks[hover] } : null;
  return (
    <ChartCard
      title={title} hint={hint} action={action}
      legend={zones || cmpRanks ? (
        <>
          {zones && <Swatch color="var(--pos)" label="Playoff spots (top 5)" />}
          {zones && <Swatch color="var(--muted)" label="6th spot (wild card)" dashed />}
          {cmpRanks && <Swatch color={CMP} label={cmpName} tick />}
        </>
      ) : null}
    >
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title} style={{ fontFamily: DATA_FONT }} onMouseLeave={() => setHover(null)}>
        {zones && <rect x={PAD.l} y={y(1) - 6} width={W - PAD.l - PAD.r} height={y(5) - y(1) + 12} fill="var(--pos)" fillOpacity="0.08" />}
        {gridRanks.map(r => (
          <g key={r}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(r)} y2={y(r)} stroke="var(--border)" strokeOpacity="0.45" strokeDasharray={zones && r === 6 ? '4 3' : undefined} />
            <text x={PAD.l - 6} y={y(r)} textAnchor="end" dominantBaseline="middle" fontSize={CHART_FS} fill="var(--muted)">{r}</text>
          </g>
        ))}
        {hovered && (
          <g pointerEvents="none">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(hovered.rank)} y2={y(hovered.rank)} stroke="var(--accent)" strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
            {!compact && <text x={W - PAD.r + 6} y={y(hovered.rank)} dominantBaseline="middle" fontSize={CHART_FS} fontWeight="700" fill="var(--accent)">Wk {hovered.week}: {ordinal(hovered.rank)}</text>}
            {cr(hover) != null && (
              <>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(cr(hover))} y2={y(cr(hover))} stroke={CMP} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
                {!compact && <text x={W - PAD.r + 6} y={y(cr(hover)) + (Math.abs(y(cr(hover)) - y(hovered.rank)) < 14 ? (cr(hover) > hovered.rank ? 14 : -14) : 0)} dominantBaseline="middle" fontSize={CHART_FS} fontWeight="700" fill={CMP}>{cmpShort}: {ordinal(cr(hover))}</text>}
              </>
            )}
          </g>
        )}
        {cmpRanks && <polyline pointerEvents="none" points={ranks.map((_, i) => (cr(i) != null ? `${x(i)},${y(cr(i))}` : null)).filter(Boolean).join(' ')} fill="none" stroke={CMP} strokeWidth="2.5" strokeLinejoin="round" />}
        <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
        {ranks.map((r, i) => (
          <g key={i} onClick={() => onPick(i + 1)} onMouseEnter={() => setHover(i)} style={{ cursor: 'pointer' }}>
            <title>{`After Week ${i + 1}: ${ordinal(r)}${zones ? ' in the conference' : ` of ${teams}`}${cr(i) != null ? `, ${cmpName} ${ordinal(cr(i))}` : ''}. Tap for that week's matchup.`}</title>
            <circle cx={x(i)} cy={y(r)} r="11" fill="transparent" />
            {cr(i) != null && <circle cx={x(i)} cy={y(cr(i))} r="3.5" fill={CMP} stroke="var(--surface)" strokeWidth="1.5" />}
            <circle cx={x(i)} cy={y(r)} r="4" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={CHART_FS} fill="var(--muted)">{i + 1}</text>
          </g>
        ))}
      </svg>
    </ChartCard>
  );
}

// One value per week, up or down from zero: green above, red below. Used for luck and projections.
function WeeklyDivergingChart({ title, hint, weeks, getValue, unit, posLabel, negLabel, onPick, total, below, getCmp, cmpName, cmpShort }) {
  const [hover, setHover] = useState(null);
  const [svgRef, W] = useFitWidth(760);
  const items = weeks.map(w => ({ week: w.week, value: getValue(w), cmp: getCmp ? getCmp(w) : NaN })).filter(i => Number.isFinite(i.value));
  if (items.length === 0) return null;
  const compact = W < COMPACT_W;
  const H = compact ? 210 : 230;
  const PAD = compact ? { l: 36, r: 8, t: 18, b: 26 } : { l: 40, r: 96, t: 18, b: 26 };
  const cmpItems = items.filter(i => Number.isFinite(i.cmp));
  const comparing = cmpItems.length > 0;
  const cmpTotal = cmpItems.reduce((s, i) => s + i.cmp, 0);
  const maxAbs = Math.max(0.5, ...items.map(i => Math.abs(i.value)), ...cmpItems.map(i => Math.abs(i.cmp)));
  const ticks = ticksBetween(-maxAbs, maxAbs, 4, true);
  const lo = Math.min(...ticks), hi = Math.max(...ticks);
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - lo) / (hi - lo));
  const slot = (W - PAD.l - PAD.r) / items.length;
  const bar = Math.min(38, slot * 0.6);
  // With a comparison, each week gets two thinner bars side by side: yours on the left, theirs on the right.
  const bw = comparing ? bar * 0.5 : bar;
  const hovered = hover != null ? items.find(i => i.week === hover) : null;
  const pos = items.filter(i => i.value > 0).length, neg = items.filter(i => i.value < 0).length;
  return (
    <ChartCard
      title={title} hint={hint}
      legend={(
        <>
          <Swatch color="var(--pos)" label={`${posLabel} (${pos})`} />
          <Swatch color="var(--neg)" label={`${negLabel} (${neg})`} />
          {total != null && <span className="font-bold tabular-nums text-[var(--text)]">Season total {signed(total, 1)} {unit === 'LP' ? <Abbr term="LP" /> : unit}</span>}
          {comparing && <span className="flex items-center gap-1.5 font-bold tabular-nums" style={{ color: CMP }}><span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: CMP }} />{cmpName} (right bars): {signed(cmpTotal, 1)} {unit === 'LP' ? <Abbr term="LP" /> : unit}</span>}
        </>
      )}
    >
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${posLabel} and ${negLabel.toLowerCase()} by week`} style={{ fontFamily: DATA_FONT }} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--border2)' : 'var(--border)'} strokeOpacity={t === 0 ? 1 : 0.35} strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={PAD.l - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={CHART_FS} fill="var(--muted)">{t > 0 ? `+${t}` : t}</text>
          </g>
        ))}
        {hovered && (
          <g pointerEvents="none">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(hovered.value)} y2={y(hovered.value)} stroke={hovered.value >= 0 ? 'var(--pos)' : 'var(--neg)'} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
            {!compact && <text x={W - PAD.r + 6} y={y(hovered.value)} dominantBaseline="middle" fontSize={CHART_FS} fontWeight="700" fill={hovered.value >= 0 ? 'var(--pos)' : 'var(--neg)'}>Wk {hovered.week}: {signed(hovered.value)}</text>}
            {Number.isFinite(hovered.cmp) && (
              <>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(hovered.cmp)} y2={y(hovered.cmp)} stroke={CMP} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
                {!compact && <text x={W - PAD.r + 6} y={y(hovered.cmp) + (Math.abs(y(hovered.cmp) - y(hovered.value)) < 14 ? (hovered.cmp > hovered.value ? -14 : 14) : 0)} dominantBaseline="middle" fontSize={CHART_FS} fontWeight="700" fill={CMP}>{cmpShort}: {signed(hovered.cmp)}</text>}
              </>
            )}
          </g>
        )}
        {items.map((it, i) => {
          const cx = PAD.l + slot * i + slot / 2;
          const up = it.value >= 0;
          const dim = hover != null && hover !== it.week;
          const mx = comparing ? cx - bw - 1 : cx - bw / 2;
          const cup = it.cmp >= 0;
          return (
            <g key={it.week} onClick={() => onPick(it.week)} onMouseEnter={() => setHover(it.week)} style={{ cursor: 'pointer' }} opacity={dim ? 0.45 : 1}>
              <title>{`Week ${it.week}: ${signed(it.value)} ${unit}${Number.isFinite(it.cmp) ? `, ${cmpName} ${signed(it.cmp)}` : ''}. Tap for the matchup.`}</title>
              <rect x={cx - slot / 2} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} fill="transparent" />
              <rect x={mx} y={up ? y(it.value) : y(0)} width={bw} height={Math.max(1, Math.abs(y(it.value) - y(0)))} rx="3" fill={up ? 'var(--pos)' : 'var(--neg)'} fillOpacity="0.88" />
              {Number.isFinite(it.cmp) && <rect x={cx + 1} y={cup ? y(it.cmp) : y(0)} width={bw} height={Math.max(1, Math.abs(y(it.cmp) - y(0)))} rx="3" fill={CMP} fillOpacity="0.85" />}
              {slot >= (comparing ? 34 : 20) && (() => {
                // A low bar's label sits under it; when the bar reaches the bottom of the plot it would
                // land on the week numbers, so it goes just inside the bar's end instead.
                const under = !up && y(it.value) + 13 <= H - PAD.b + 1;
                return <text x={comparing ? mx + bw / 2 : cx} y={up ? y(it.value) - 5 : under ? y(it.value) + 13 : y(it.value) - 5} textAnchor="middle" fontSize={CHART_FS} fontWeight="800" fill={up || under ? 'var(--text)' : 'var(--surface)'}>{signed(it.value, Math.abs(it.value) >= 10 ? 0 : 1)}</text>;
              })()}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize={CHART_FS} fill="var(--muted)">{it.week}</text>
            </g>
          );
        })}
      </svg>
      {below}
    </ChartCard>
  );
}

// All five lines on one chart: you (thick, with dots), the two opponents (thin, small dots) and the
// league high and average (thin dashed, no dots). Each line can be tapped off in the legend.
const COMPARE_SERIES = [
  { key: 'score', label: 'You', short: 'You', color: 'var(--accent)', width: 3, dots: 4 },
  { key: 'intraOppScore', label: 'In-conference opponent', short: 'In-conf', color: 'var(--proj)', width: 1.5, dots: 2.5 },
  { key: 'crossOppScore', label: 'Cross-conference opponent', short: 'Cross', color: 'var(--live)', width: 1.5, dots: 2.5 },
  { key: 'leagueHigh', label: 'League high', short: 'High', color: 'var(--pos)', width: 1.5, dashed: true },
  { key: 'leagueAvg', label: 'League average', short: 'Avg', color: 'var(--muted)', width: 1.5, dashed: true }
];
function LineCompareChart({ title, hint, weeks, series, onPick }) {
  const [hover, setHover] = useState(null);
  const [off, setOff] = useState([]);
  // The line under the pointer (or the legend chip you're on) is drawn bold; the others fade back.
  const [focus, setFocus] = useState(null);
  const [svgRef, W] = useFitWidth(760);
  const compact = W < COMPACT_W;
  const H = compact ? 260 : 300;
  const PAD = compact ? { l: 34, r: 10, t: 14, b: 26 } : { l: 38, r: 116, t: 14, b: 26 };
  const vals = weeks.flatMap(w => series.map(s => w[s.key]).filter(Number.isFinite));
  const shown = series.filter(s => !off.includes(s.key));
  const ticks = ticksBetween(Math.min(...vals) * 0.9, Math.max(...vals), 5, true);
  const lo = Math.min(...ticks), hi = Math.max(...ticks);
  const x = (i) => PAD.l + ((W - PAD.l - PAD.r) * (weeks.length === 1 ? 0.5 : i / (weeks.length - 1)));
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - lo) / (hi - lo));
  const path = (key) => weeks.map((w, i) => (Number.isFinite(w[key]) ? `${i === 0 || !Number.isFinite(weeks[i - 1][key]) ? 'M' : 'L'}${x(i)},${y(w[key])}` : '')).join(' ');
  const hw = hover != null ? weeks[hover] : null;
  // Pointer over a week column: focus the shown line closest to it (within ~24px), if any.
  const focusNearest = (e, w) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || !box.height) return;
    const py = (e.clientY - box.top) * (H / box.height);
    let best = null, bestD = 24;
    shown.forEach(s => { if (Number.isFinite(w[s.key])) { const d = Math.abs(y(w[s.key]) - py); if (d < bestD) { best = s.key; bestD = d; } } });
    setFocus(best);
  };
  const dim = (key) => focus != null && focus !== key;
  return (
    <ChartCard title={title} hint={hint}
      legend={(
        <>
          {series.map(s => {
            const on = !off.includes(s.key);
            return (
              <button key={s.key} type="button" aria-pressed={on} title={on ? 'Tap to hide this line' : 'Tap to show this line'}
                onMouseEnter={() => setFocus(s.key)} onMouseLeave={() => setFocus(null)} onFocus={() => setFocus(s.key)} onBlur={() => setFocus(null)}
                onClick={() => setOff(o => (o.includes(s.key) ? o.filter(k => k !== s.key) : [...o, s.key]))}
                className={`ctl-chip ctl-chip-legend ${on ? '' : 'opacity-50 line-through'}`}>
                <Swatch color={s.color} label={s.label} tick={!s.dashed} dashed={s.dashed} />
              </button>
            );
          })}
          <span className="text-[var(--muted)]">Tap a name to hide its line</span>
        </>
      )}>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title} style={{ fontFamily: DATA_FONT }} onMouseLeave={() => { setHover(null); setFocus(null); }}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeOpacity="0.35" />
            <text x={PAD.l - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={CHART_FS} fill="var(--muted)">{Math.round(t)}</text>
          </g>
        ))}
        {hw && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="var(--border2)" strokeDasharray="4 4" />
            {!compact && <text x={W - PAD.r + 6} y={PAD.t + 8} fontSize={CHART_FS} fontWeight="700" fill="var(--text)">Wk {hw.week}</text>}
            {!compact && shown.map((s, i) => Number.isFinite(hw[s.key]) && <text key={s.key} x={W - PAD.r + 6} y={PAD.t + 24 + i * 14} fontSize={CHART_FS} fontWeight={focus === s.key ? 900 : 700} fill={s.color} opacity={dim(s.key) ? 0.45 : 1}>{s.short} {hw[s.key].toFixed(2)}</text>)}
          </g>
        )}
        {shown.slice().reverse().map(s => <path key={s.key} d={path(s.key)} fill="none" stroke={s.color} strokeWidth={focus === s.key ? s.width + 2 : s.width} strokeLinejoin="round" strokeDasharray={s.dashed ? '6 4' : undefined} opacity={dim(s.key) ? 0.18 : s.key === 'score' || focus === s.key ? 1 : 0.85} />)}
        {weeks.map((w, i) => (
          <g key={w.week} onClick={() => onPick(w.week)} onMouseEnter={() => setHover(i)} onMouseMove={(e) => focusNearest(e, w)} style={{ cursor: 'pointer' }}>
            <title>{`Week ${w.week}: ${series.map(s => `${s.label.toLowerCase()} ${Number.isFinite(w[s.key]) ? w[s.key].toFixed(2) : '—'}`).join(' · ')}. Tap for the matchup.`}</title>
            <rect x={x(i) - Math.min(12, (W - PAD.l - PAD.r) / Math.max(1, weeks.length - 1) / 2)} y={PAD.t} width={Math.min(24, (W - PAD.l - PAD.r) / Math.max(1, weeks.length - 1))} height={H - PAD.t - PAD.b} fill="transparent" />
            {shown.map(s => s.dots && Number.isFinite(w[s.key]) && <circle key={s.key} cx={x(i)} cy={y(w[s.key])} r={focus === s.key ? s.dots + 1.5 : s.dots} fill={s.key === 'score' ? 'var(--surface)' : s.color} stroke={s.color} strokeWidth="2" opacity={dim(s.key) ? 0.25 : 1} />)}
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={CHART_FS} fill="var(--muted)">{w.week}</text>
          </g>
        ))}
      </svg>
    </ChartCard>
  );
}

// How much of your best possible lineup you started each week.
function EfficiencyChart({ weeks, onPick, misses = [], perfectWeeks = 0, avgLeft = null, seasonPct = null, wide = false, leftTotal = null, worstWeek = null, cmp }) {
  const [hover, setHover] = useState(null);
  const [svgRef, W] = useFitWidth(760);
  const items = weeks.filter(w => Number.isFinite(w.maxScore) && w.maxScore > 0).map(w => ({ week: w.week, pct: (w.score / w.maxScore) * 100, left: w.maxScore - w.score, cmp: cmp ? cmp.weeks[w.week]?.effPct ?? null : null }));
  if (items.length === 0) return null;
  const compact = W < COMPACT_W;
  const H = compact ? 200 : 220;
  const PAD = compact ? { l: 38, r: 8, t: 16, b: 26 } : { l: 40, r: 96, t: 16, b: 26 };
  const cmpItems = items.filter(i => Number.isFinite(i.cmp));
  const cmpPct = cmpItems.length ? cmpItems.reduce((s, i) => s + i.cmp, 0) / cmpItems.length : null;
  const floor = Math.max(0, Math.floor((Math.min(...items.flatMap(i => [i.pct, i.cmp].filter(Number.isFinite))) - 5) / 10) * 10);
  const ticks = []; for (let v = floor; v <= 100; v += 10) ticks.push(v);
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - floor) / (100 - floor));
  const slot = (W - PAD.l - PAD.r) / items.length;
  const bar = Math.min(38, slot * 0.6);
  const colorFor = (p) => (p >= 90 ? 'var(--pos)' : p >= 80 ? 'var(--live)' : 'var(--neg)');
  const hovered = hover != null ? items.find(i => i.week === hover) : null;
  return (
    <ChartCard title={<span title="Your score as a share of the best lineup you could have started that week">Lineup efficiency</span>} hint={leftTotal != null ? `${leftTotal.toFixed(1)} pts left on the bench${worstWeek ? ` · worst Week ${worstWeek.week} (${worstWeek.left.toFixed(2)})` : ''}` : null}
      legend={<><Swatch color="var(--pos)" label="90%+" /><Swatch color="var(--live)" label="80–90%" /><Swatch color="var(--neg)" label="Under 80%" />{cmpPct != null && <span className="flex items-center gap-1.5 font-semibold" style={{ color: CMP }}><span className="inline-block h-2.5 w-2.5 rotate-45 border-2 border-[var(--surface)]" style={{ background: CMP }} />{cmp.name}</span>}</>}>
      <div className={wide ? 'xl:grid xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start xl:gap-6' : ''}>
      <div>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Lineup efficiency by week" style={{ fontFamily: DATA_FONT }} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeOpacity="0.35" />
            <text x={PAD.l - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={CHART_FS} fill="var(--muted)">{t}%</text>
          </g>
        ))}
        {hovered && (
          <g pointerEvents="none">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(hovered.pct)} y2={y(hovered.pct)} stroke={colorFor(hovered.pct)} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
            {!compact && <text x={W - PAD.r + 6} y={y(hovered.pct)} dominantBaseline="middle" fontSize={CHART_FS} fontWeight="700" fill={colorFor(hovered.pct)}>Wk {hovered.week}: {hovered.pct.toFixed(1)}%</text>}
            {Number.isFinite(hovered.cmp) && (
              <>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(hovered.cmp)} y2={y(hovered.cmp)} stroke={CMP} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
                {!compact && <text x={W - PAD.r + 6} y={y(hovered.cmp) + (Math.abs(y(hovered.cmp) - y(hovered.pct)) < 14 ? (hovered.cmp > hovered.pct ? -14 : 14) : 0)} dominantBaseline="middle" fontSize={CHART_FS} fontWeight="700" fill={CMP}>{cmp.short}: {hovered.cmp.toFixed(1)}%</text>}
              </>
            )}
          </g>
        )}
        {items.map((it, i) => {
          const cx = PAD.l + slot * i + slot / 2;
          const dim = hover != null && hover !== it.week;
          return (
            <g key={it.week} onClick={() => onPick(it.week)} onMouseEnter={() => setHover(it.week)} style={{ cursor: 'pointer' }} opacity={dim ? 0.45 : 1}>
              <title>{`Week ${it.week}: ${it.pct.toFixed(1)}% of your best lineup (${it.left.toFixed(2)} points left on the table)${Number.isFinite(it.cmp) ? `. ${cmp.name}: ${it.cmp.toFixed(1)}%` : ''}. Tap for the matchup.`}</title>
              <rect x={cx - slot / 2} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} fill="transparent" />
              <rect x={cx - bar / 2} y={y(it.pct)} width={bar} height={Math.max(1, y(floor) - y(it.pct))} rx="3" fill={colorFor(it.pct)} fillOpacity="0.88" />
              {slot >= 21 && <text x={cx} y={Number.isFinite(it.cmp) ? y(it.pct) + 14 : y(it.pct) - 5} textAnchor="middle" fontSize={CHART_FS} fontWeight="800" fill={Number.isFinite(it.cmp) ? 'var(--surface)' : 'var(--text)'}>{it.pct.toFixed(0)}</text>}
              {Number.isFinite(it.cmp) && <rect x={cx - 6} y={y(it.cmp) - 6} width="12" height="12" transform={`rotate(45 ${cx} ${y(it.cmp)})`} fill={CMP} stroke="var(--surface)" strokeWidth="1.5" />}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize={CHART_FS} fill="var(--muted)">{it.week}</text>
            </g>
          );
        })}
      </svg>
      </div>
      <div>
      <div className={`grid grid-cols-3 divide-x divide-[var(--border)] border-t border-[var(--border)] pt-2 text-center ${wide ? 'mt-3 xl:mt-0 xl:border-t-0 xl:pt-0' : 'mt-3'}`}>
        <div className="px-1"><div className="font-display text-lg font-black tabular-nums">{seasonPct != null ? `${seasonPct.toFixed(1)}%` : '—'}</div><div className="text-[11px] font-semibold leading-tight text-[var(--muted)]">Season efficiency</div>{cmpPct != null && <div className="mt-0.5 text-[11px] font-bold tabular-nums" style={{ color: CMP }}>{cmp.short} {cmpPct.toFixed(1)}%</div>}</div>
        <div className="px-1"><div className="font-display text-lg font-black tabular-nums">{avgLeft != null ? avgLeft.toFixed(1) : '—'}</div><div className="text-[11px] font-semibold leading-tight text-[var(--muted)]">Points left a week</div></div>
        <div className="px-1"><div className="font-display text-lg font-black tabular-nums">{perfectWeeks}</div><div className="text-[11px] font-semibold leading-tight text-[var(--muted)]">Perfect lineups</div></div>
      </div>
      {misses.length > 0 && (
        <div className="mt-3 border-t border-[var(--border)] pt-2">
          <div className={KICKER}>Biggest sit/start misses</div>
          <ul className="mt-1 divide-y divide-[var(--border)]/60 text-xs">
            {misses.map(m => (
              <li key={`${m.week}-${m.benched.id}`} className="flex items-baseline justify-between gap-3 py-1.5">
                <button type="button" onClick={() => onPick(m.week)} className="min-w-0 text-left hover:underline">
                  <span className="font-bold text-[var(--text2)]">Wk {m.week}</span>{' '}
                  <span className="text-[var(--text2)]">started</span> <b className="text-[var(--text)]">{m.started.name}</b> ({m.started.points.toFixed(2)}){' '}
                  <span className="text-[var(--text2)]">over</span> <b className="text-[var(--text)]">{m.benched.name}</b> ({m.benched.points.toFixed(2)}) <span className="text-[var(--muted)]">· {m.pos}</span>
                </button>
                <span className="shrink-0 font-bold tabular-nums text-[var(--neg)]">−{m.gain.toFixed(2)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      </div>
      </div>
    </ChartCard>
  );
}

// The one collapsible used for every deep-dive section: the title and a one-line summary always
// show, the body only after a tap on the header. `flush` removes the body padding for tables that
// run edge to edge; sibling blocks are then separated by a thin divider.
function Collapsible({ id, title, summary, flush = false, children }) {
  const [open, setOpen] = useState(false);
  return (
    <section id={id} className={`scroll-mt-16 ${FRAME}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left sm:px-4">
        <span className="min-w-0">
          <span className="block font-[family-name:var(--font-serif)] text-[1.0625rem] font-bold leading-snug tracking-[-0.01em] text-[var(--text)] sm:text-lg">{title}</span>
          {summary && <span className="block text-xs leading-snug text-[var(--text2)]">{summary}</span>}
        </span>
        <span className={`shrink-0 ${TAP}`}>{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && <div className={flush ? 'divide-y divide-[var(--border)] border-t border-[var(--border)]' : `space-y-3 border-t border-[var(--border)] ${BODY}`}>{children}</div>}
    </section>
  );
}

// Slim sticky row of chips that scroll to each section. Scrolls sideways on a phone, with a fade
// on the edge that has more.
const JUMPS = [['overview', 'Overview'], ['graphs', 'Graphs'], ['players', 'Players'], ['stats', 'Stats'], ['draft', 'Draft'], ['moves', 'Moves'], ['h2h', 'Head to head']];

function Section({ id, title, hint, children }) {
  return (
    <section id={id} className="scroll-mt-14">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 style={{ fontFamily: 'var(--font-body)' }} className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--text2)]">{title}</h2>
        {hint && <span className={HINT}>{hint}</span>}
      </div>
      {children}
    </section>
  );
}

// A ranked list of players with a proportional bar. Names open the player card; position and NFL
// team sit under each name. `getValue` / `fmt` let one list show points, counts or signed deltas.
function PlayerList({ title, hint, rows, empty, getValue = p => p.points, fmt = v => `${v.toFixed(1)}`, unit = 'pts', sub, tone = 'var(--accent)', toneOf, gamesOf, them }) {
  const [open, setOpen] = useState(null);
  const max = Math.max(1, ...rows.map(r => Math.abs(getValue(r))));
  return (
    <div className={FRAME}>
      <CardHeader title={title} meta={hint} />
      {rows.length === 0 ? <p className={`${BODY} text-xs text-[var(--muted)]`}>{empty}</p> : (
        <ol className={`${BODY} space-y-2`}>
          {rows.map((p, i) => {
            const v = getValue(p);
            return (
              <li key={p.id}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate">
                    <span className="mr-1.5 text-xs font-bold tabular-nums text-[var(--muted)]">{i + 1}</span>
                    <PlayerNameButton playerId={p.id} name={p.name} position={p.pos} className="font-semibold text-[var(--text)]" />
                    <span className="ml-1.5 text-[11px] font-semibold text-[var(--muted)]">{posTeam(p)}</span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums text-[var(--text)]">{fmt(v)} <span className="text-[11px] font-semibold text-[var(--muted)]">{v === 1 ? unit.replace(/s$/, '') : unit}</span></span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]">
                  <div className="h-full rounded-full" style={{ width: `${(Math.abs(v) / max) * 100}%`, background: toneOf ? toneOf(p) : tone }} />
                </div>
                {(sub || (gamesOf && gamesOf(p).length > 0)) && (
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    {sub ? <div className="min-w-0 text-[11px] text-[var(--muted)]">{sub(p)}</div> : <span />}
                    {gamesOf && gamesOf(p).length > 0 && (
                      <button type="button" aria-expanded={open === p.id} onClick={() => setOpen(o => (o === p.id ? null : p.id))}
                        className={`-my-3 inline-flex min-h-10 shrink-0 items-center ${TAP}`}>
                        {open === p.id ? 'Hide' : `${gamesOf(p).length} game${gamesOf(p).length === 1 ? '' : 's'}`}
                      </button>
                    )}
                  </div>
                )}
                {open === p.id && gamesOf && (
                  <ul className="mt-1 space-y-0.5 border-l-2 border-[var(--border)] pl-2.5 text-[11px]">
                    {gamesOf(p).map((g, gi) => (
                      <li key={gi} className="flex items-baseline justify-between gap-2">
                        <button type="button" onClick={g.onClick} className="text-left text-[var(--text2)] hover:underline">{g.label}</button>
                        <span className="shrink-0 font-bold tabular-nums text-[var(--text)]">{g.value}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {them && (
        <div className="border-t border-[var(--border)] px-3 pb-3 pt-2 sm:px-4 sm:pb-4">
          <div className="truncate text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: CMP }} title={them.name}>{them.name}</div>
          <ul className="mt-1 space-y-0.5">
            {them.rows.map(p => (
              <li key={p.id} className="flex items-baseline justify-between gap-2 text-xs">
                <span className="min-w-0 truncate"><PlayerNameButton playerId={p.id} name={p.name} position={p.pos} className="font-semibold text-[var(--text2)]" /> <span className="text-[11px] text-[var(--muted)]">{posTeam(p)}</span></span>
                <span className="shrink-0 font-bold tabular-nums text-[var(--text2)]">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>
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
// `vs` ({ name, short, mine, theirs, low, dec, suffix }) adds the comparison under the number: their
// value in the compare color, then your gap (green when you're ahead, plain when you're not).
function StatChip({ label, value, sub, rank, conf, vs }) {
  const third = rank ? Math.ceil(rank.overallOf / 3) : 0;
  const tone = !rank ? '' : rank.overall <= third ? 'text-[var(--pos)]' : rank.overall > rank.overallOf - third ? 'text-[var(--neg)]' : 'text-[var(--muted)]';
  const show = vs && Number.isFinite(vs.theirs) && Number.isFinite(vs.mine);
  const fv = (v) => `${v.toLocaleString(undefined, { minimumFractionDigits: vs.dec, maximumFractionDigits: vs.dec })}${vs.suffix || ''}`;
  const diff = show ? vs.mine - vs.theirs : 0;
  const even = show && Math.abs(Number(diff.toFixed(vs.dec))) === 0;
  const winner = show ? winnerOf(vs.mine, vs.theirs, vs.low) : null;
  return (
    <div className="border-l-2 border-[var(--border)] pl-3">
      <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--muted)]">{label}</div>
      <div className="font-display text-xl font-black tabular-nums leading-tight text-[var(--text)]">{value}</div>
      {show && (
        <div className="text-[11px] tabular-nums" title={`${vs.name}: ${fv(vs.theirs)}`}>
          <span className="font-bold" style={{ color: CMP }}>{vs.short} {fv(vs.theirs)}</span>
          <span className={even ? 'text-[var(--muted)]' : winner === 'mine' ? 'font-bold text-[var(--pos)]' : 'text-[var(--text2)]'}> · {even ? 'even' : signed(diff, vs.dec)}</span>
        </div>
      )}
      {sub && <div className="text-[11px] text-[var(--text2)]">{sub}</div>}
      {rank && <div className={`mt-0.5 text-[11px] font-bold tabular-nums ${tone}`} title="#1 is best. Where fewer is better (turnovers, points allowed), fewer ranks higher.">#{rank.conf} in {conf} · #{rank.overall} of {rank.overallOf}</div>}
    </div>
  );
}

const TOP_STATS = new Set(['offense.totalYards', 'offense.passYd', 'offense.rushYd', 'offense.recYd', 'offense.touchdowns', 'offense.turnovers', 'offense.compPct', 'offense.sacksTaken', 'defense.sacks', 'defense.takeaways', 'defense.ptsAllowedPerGame', 'kicking.fgm']);
const ONE_DECIMAL_STATS = new Set(['offense.compPct', 'offense.yPerAtt', 'offense.yPerCarry', 'offense.yPerRec', 'defense.ptsAllowedPerGame']);
function TeamStatSheet({ stats, ranks, conf, cmp }) {
  const g = stats.games;
  const per = (v) => `${(v / g).toFixed(1)} per game`;
  const o = stats.offense, d = stats.defense, k = stats.kicking;
  // Wraps StatChip so each chip looks up its own rank by "group.key".
  // Only the main stats show until "All" is picked.
  const [all, setAll] = useState(false);
  let shownChips = 0, groupStart = 0;
  const chip = (rk, props) => {
    if (!all && !TOP_STATS.has(rk)) return null;
    shownChips += 1;
    let vs = null;
    if (cmp) {
      const [grp, key] = rk.split('.');
      const dec = Math.max(ONE_DECIMAL_STATS.has(rk) ? 1 : 0, cmp.isAvg ? 1 : 0);
      vs = { name: cmp.name, short: cmp.short, mine: stats[grp]?.[key], theirs: cmp.statOf(rk), low: cmp.low.has(rk), dec, suffix: rk === 'offense.compPct' ? '%' : '' };
    }
    return <StatChip {...props} rank={ranks?.[rk]} conf={conf} vs={vs} />;
  };
  const group = (title, children) => {
    const had = shownChips - groupStart;
    groupStart = shownChips;
    if (!had) return null;
    return (
      <div>
        <div className={`mb-1.5 ${KICKER}`}>{title}</div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{children}</div>
      </div>
    );
  };
  return (
    <div className={FRAME}>
      <CardHeader title="Team stats" meta={`${g} week${g === 1 ? '' : 's'} of lineups`}>
        <Segmented ariaLabel="Stats shown" size="sm" value={all ? 'all' : 'main'} onChange={(v) => setAll(v === 'all')} options={[{ value: 'main', label: 'Main' }, { value: 'all', label: 'All' }]} />
      </CardHeader>
      <div className={`${BODY} space-y-3`}>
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
          {chip('kicking.xpm', { label: 'Extra points', value: `${n0(k.xpm)}/${n0(k.xpa)}`, sub: k.xpa > 0 ? `${(k.xpm / k.xpa * 100).toFixed(1)}%` : null })}
        </>
      ))}
      <details className={HINT}>
        <summary className="inline-flex min-h-10 cursor-pointer items-center font-bold uppercase tracking-wider text-[var(--accent)]">How this works</summary>
        <div className="space-y-1">
          {cmp && <p><span className="font-bold" style={{ color: CMP }}>{cmp.name}</span> sits under each number, then your gap. Green means you're ahead.</p>}
          <p>Only weeks a player was in your starting lineup count, not stats from before or after he was on your roster.</p>
          <p>#1 is best, among all teams and in your conference. Fewer-is-better stats (turnovers, sacks taken, points allowed) rank that way. <span className="font-bold text-[var(--pos)]">Green</span> is the top third, <span className="font-bold text-[var(--neg)]">red</span> the bottom third.</p>
        </div>
      </details>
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
// (Tap a column header to sort the players within each position.)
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

function StarterStatGrid({ grid, weights, cmp }) {
  const [sortKey, setSortKey] = useState('points');
  // The target's total for the same position(s), on the columns the sheet has them for (starts, points, points per start).
  const themRow = (positions, label, key) => {
    if (!cmp) return null;
    const pts = positions.map(p => cmp.statOf(`pos.${p}.points`)), sts = positions.map(p => cmp.statOf(`pos.${p}.starts`));
    if (![...pts, ...sts].every(Number.isFinite)) return null;
    const tp = pts.reduce((a, b) => a + b, 0), ts = sts.reduce((a, b) => a + b, 0);
    return (
      <tr key={key} className="border-t border-[var(--border)]/50 text-[11px] font-bold" style={{ color: CMP }}>
        <td className="uppercase tracking-wider" title={`${cmp.name} ${label}`}>{cmp.short} {label}</td>
        {buildGridColumns(weights || {}).map(c => (
          <td key={c.key} className="text-right tabular-nums">{c.key === 'gs' ? (cmp.isAvg ? ts.toFixed(1) : ts) : c.key === 'points' ? n1(tp) : c.avg ? (ts > 0 ? n1(tp / ts) : '—') : ''}</td>
        ))}
      </tr>
    );
  };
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
    <div className="max-h-[75vh] overflow-auto">
      <table className="w-full min-w-[64rem] text-sm [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:px-2.5 [&_th]:py-1.5">
        <thead className="sticky top-0 z-20 bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)] shadow-[0_1px_0_var(--border)]">
          <tr className="border-b border-[var(--border)]/60">
            <th rowSpan={2} className="text-left align-bottom">Player</th>
            {groups.map((g, i) => <th key={i} colSpan={g.span} className={`text-center text-[11px] tracking-wider ${g.name ? 'border-l border-[var(--border)]/60' : ''}`}>{g.name}</th>)}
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
                <tr className="bg-[var(--surface2)]/60"><td colSpan={GRID_COLUMNS.length + 1} className="text-[11px] font-black uppercase tracking-[0.2em] text-[var(--text2)]">{g.pos}</td></tr>
                {rows.map(r => (
                  <tr key={r.id} className="border-t border-[var(--border)]/50">
                    <td className="min-w-[11rem]">
                      <PlayerNameButton playerId={r.id} name={r.name} position={r.pos} className="font-semibold text-[var(--text)]" />
                      <span className="ml-1.5 text-[11px] font-semibold text-[var(--muted)]">{r.team}</span>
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
                {themRow([g.pos], `${g.pos} total`, `${g.pos}-them`)}
              </React.Fragment>
            );
          })}
        </tbody>
        <tfoot className="sticky bottom-0 z-10 bg-[var(--surface2)] shadow-[0_-1px_0_var(--border2)]">
          <tr className="font-bold">
            <td className="text-[11px] uppercase tracking-wider">All QB / RB / WR / TE</td>
            {GRID_COLUMNS.map(c => <td key={c.key} className="text-right tabular-nums">{c.key === 'gs' ? '' : (total(allRows, c) ? c.fmt(total(allRows, c)) : '—')}</td>)}
          </tr>
          {themRow(['QB', 'RB', 'WR', 'TE'], 'QB / RB / WR / TE', 'all-them')}
        </tfoot>
      </table>
    </div>
  );
}

// One line above the kicker / defense tables: the target's total for each item, then your gap.
// `items`: [{ label, mine, key (a statOf key), dec, low }].
function CmpStrip({ cmp, items }) {
  const shown = (cmp ? items : []).map(it => ({ ...it, theirs: cmp.statOf(it.key) })).filter(it => Number.isFinite(it.theirs) && Number.isFinite(it.mine));
  if (!shown.length) return null;
  const dec = (it) => Math.max(it.dec ?? 0, cmp.isAvg ? 1 : 0);
  return (
    <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 px-3 py-2 text-xs sm:px-4">
      <span className="font-bold" style={{ color: CMP }} title={cmp.name}><CmpDot />{cmp.name}</span>
      {shown.map(it => {
        const diff = it.mine - it.theirs, even = Math.abs(Number(diff.toFixed(dec(it)))) === 0;
        return (
          <span key={it.key} className="tabular-nums text-[var(--text2)]">
            {it.label} <span className="font-bold" style={{ color: CMP }}>{it.theirs.toFixed(dec(it))}</span>
            <span className={!even && winnerOf(it.mine, it.theirs, it.low) === 'mine' ? 'font-bold text-[var(--pos)]' : 'text-[var(--muted)]'}> · {even ? 'even' : `you ${signed(diff, dec(it))}`}</span>
          </span>
        );
      })}
    </div>
  );
}

// Kickers and team defenses each get their own table, with the columns that matter for them.
const SIMPLE_TABLE = 'w-full min-w-[34rem] text-sm [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:px-2.5 [&_th]:py-1.5';
const SIMPLE_HEAD = 'bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)]';
const avgPts = (r) => (r.gs ? r.points / r.gs : 0);
const num = 'text-right tabular-nums';

const FG_BUCKETS = [['0_19', '0-19'], ['20_29', '20-29'], ['30_39', '30-39'], ['40_49', '40-49'], ['50_59', '50-59'], ['60p', '60+']];
// made/attempted with the percentage in small type underneath ("5/6" over "83%"); a dash when there were no tries.
function MadeAtt({ made, att, bold = false }) {
  if (!att) return <span className="text-[var(--muted)]">—</span>;
  return (
    <span className="inline-flex flex-col items-end leading-tight">
      <span className={bold ? 'font-bold' : ''}>{made}/{att}</span>
      <span className="text-[10px] font-normal text-[var(--muted)]">{Math.round(made / att * 100)}%</span>
    </span>
  );
}
const PA_BUCKETS = [['pts_allow_0', '0'], ['pts_allow_1_6', '1-6'], ['pts_allow_7_13', '7-13'], ['pts_allow_14_20', '14-20'], ['pts_allow_21_27', '21-27'], ['pts_allow_28_34', '28-34'], ['pts_allow_35p', '35+']];
const FP_TITLE = 'Fantasy points under your league scoring, not real NFL points';

function KickerTable({ rows, weights = {} }) {
  if (!rows.length) return null;
  const buckets = FG_BUCKETS;
  const ks = rows.map(r => r.kick).filter(Boolean);
  const tsum = (f) => ks.reduce((s, k) => s + f(k), 0);
  const tot = {
    b: Object.fromEntries(FG_BUCKETS.map(([b]) => [b, { made: tsum(k => k.buckets[b].made), att: tsum(k => k.buckets[b].att) }])),
    f50: { made: tsum(k => k.f50.made), att: tsum(k => k.f50.att) },
    fgm: tsum(k => k.fgm), fga: tsum(k => k.fga), xpm: tsum(k => k.xpm), xpa: tsum(k => k.xpa), longFg: Math.max(0, ...ks.map(k => k.longFg))
  };
  const hs = 'text-right';
  const bl = 'border-l border-[var(--border)]/60';
  return (
    <ScrollCue fadeVar="--surface" scrollerClassName="scroll-thin" hint="Swipe or scroll sideways for more">
      <table className={`${SIMPLE_TABLE} min-w-[52rem]`}>
        <thead className={SIMPLE_HEAD}>
          <tr>
            <th className="text-left" rowSpan={2}>Kickers</th><th className={hs} rowSpan={2}>GS</th>
            <th className={`${hs} min-w-[4.5rem] whitespace-normal leading-tight`} rowSpan={2} title={FP_TITLE}>Fantasy pts</th>
            <th className={`${hs} min-w-[4.5rem] whitespace-normal leading-tight`} rowSpan={2} title="Fantasy points per start (not real NFL points)">Fantasy pts / start</th>
            <th colSpan={buckets.length + 1} className={`${bl} text-center text-[11px] tracking-wider`} title="Field goals made / attempted, by distance in yards">FG made / tried, by yards</th>
            <th colSpan={4} className={`${bl} text-center text-[11px] tracking-wider`}>Totals</th>
          </tr>
          <tr>
            {buckets.map(([k, l], i) => <th key={k} className={`${hs} ${i === 0 ? bl : ''}`} title={`Field goals made / attempted from ${l} yards`}>{l}</th>)}
            <th className={hs} title="Field goals made / attempted from 50 yards or more (50-59 and 60+ combined)">50+</th>
            <th className={`${hs} ${bl}`} title="All field goals made / attempted">FG</th><th className={hs} title="Extra points made / attempted">XP</th><th className={hs} title="Longest field goal, in yards">Long</th><th className={hs} title="Field goal percentage">FG %</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]/50">
          {rows.map(r => (
            <tr key={r.id}>
              <td className="min-w-[11rem]"><PlayerNameButton playerId={r.id} name={r.name} position={r.pos} className="font-semibold text-[var(--text)]" /> <span className="ml-1 text-[11px] font-semibold text-[var(--muted)]">{r.team}</span></td>
              <td className={num}>{r.gs}</td>
              <td className={num}>{n1(r.points)}</td>
              <td className={num}>{n1(avgPts(r))}</td>
              {buckets.map(([k], i) => <td key={k} className={`${num} ${i === 0 ? bl : ''}`}><MadeAtt made={r.kick.buckets[k].made} att={r.kick.buckets[k].att} /></td>)}
              <td className={num}><MadeAtt bold made={r.kick.f50.made} att={r.kick.f50.att} /></td>
              <td className={`${num} ${bl}`}><MadeAtt bold made={r.kick.fgm} att={r.kick.fga} /></td>
              <td className={num}><MadeAtt made={r.kick.xpm} att={r.kick.xpa} /></td>
              <td className={num}>{dash(r.maxes.fgm_lng)}</td>
              <td className={num}>{r.kick.fgPct != null ? `${r.kick.fgPct.toFixed(1)}%` : '—'}</td>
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
              {buckets.map(([k], i) => <td key={k} className={`${num} ${i === 0 ? bl : ''}`}><MadeAtt made={tot.b[k].made} att={tot.b[k].att} /></td>)}
              <td className={num}><MadeAtt bold made={tot.f50.made} att={tot.f50.att} /></td>
              <td className={`${num} ${bl}`}><MadeAtt bold made={tot.fgm} att={tot.fga} /></td>
              <td className={num}><MadeAtt made={tot.xpm} att={tot.xpa} /></td>
              <td className={num}>{dash(tot.longFg)}</td>
              <td className={num}>{tot.fga ? `${(tot.fgm / tot.fga * 100).toFixed(1)}%` : '—'}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </ScrollCue>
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
    <ScrollCue fadeVar="--surface" scrollerClassName="scroll-thin" hint="Swipe or scroll sideways for more">
      <table className={`${SIMPLE_TABLE} min-w-[56rem]`}>
        <thead className={SIMPLE_HEAD}>
          <tr>
            <th className="text-left" rowSpan={2}>Defenses</th><th className={hs} rowSpan={2}>GS</th>
            <th className={`${hs} min-w-[4.5rem] whitespace-normal leading-tight`} rowSpan={2} title={FP_TITLE}>Fantasy pts</th>
            <th className={`${hs} min-w-[4.5rem] whitespace-normal leading-tight`} rowSpan={2} title="Fantasy points per start (not real NFL points)">Fantasy pts / start</th>
            {cols.length > 0 && <th colSpan={cols.length} className={`${bl} text-center text-[11px] tracking-wider`}>Big plays</th>}
            {brackets.length > 0 && <th colSpan={brackets.length} className={`${bl} text-center text-[11px] tracking-wider`} title="How many games the defense landed in each real points-allowed bracket">Games by points allowed</th>}
            <th colSpan={2} className={`${bl} text-center text-[11px] tracking-wider`}>Context</th>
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
    </ScrollCue>
  );
}

// Bars are colored by position, the same palette as the position tags. Categories take the position
// that scores them (passing = QB, rushing = RB, receiving = WR, kicking = K, defense = DEF).
const POS_BAR = { QB: 'var(--neg)', RB: 'var(--pos)', WR: 'var(--proj)', TE: 'var(--live)', K: 'var(--coral)', DEF: 'var(--nfc)' };
const POS_LEGEND = [['QB', 'Passing'], ['RB', 'Rushing'], ['WR', 'Receiving'], ['K', 'Kicking'], ['DEF', 'Defense']];
function catPos(id) {
  if (id.startsWith('pass_')) return 'QB';
  if (id.startsWith('rush_')) return 'RB';
  if (id === 'rec' || id.startsWith('rec_')) return 'WR';
  if (id.startsWith('fgm_') || id === 'fgmiss' || id === 'xpm' || id === 'xpmiss') return 'K';
  if (['sack', 'int', 'ff', 'fum_rec', 'def_td', 'safe', 'blk_kick', 'pts_allow'].includes(id)) return 'DEF';
  return null;
}
const barColor = (pos, points) => (points < 0 ? 'var(--neg)' : POS_BAR[pos] || 'var(--accent)');

// Where your fantasy points came from: each scoring category's stat total x the league's weight, as
// sorted bars, with the category's rank among all teams and in your conference.
function FantasyBreakdown({ stats, categories, weights, ranks, conf, sources, onPickWeek, cmp }) {
  const [mode, setMode] = useState('cat');
  const [openCat, setOpenCat] = useState(null);
  const b = stats.breakdown;
  const rows = categories.map(c => ({ ...c, ...b.cats[c.id], rank: ranks?.[`cat.${c.id}`] }))
    .filter(c => Math.abs(c.points) > 1e-9).sort((a, c) => c.points - a.points);
  if (!rows.length) return null;
  // The target's points in each category (null when it has none), drawn as a tick on the bar and a number under yours.
  const themOf = (r) => { const v = cmp ? cmp.statOf(`cat.${r.id}`) : null; return Number.isFinite(v) ? v : null; };
  const maxAbs = Math.max(...rows.map(r => Math.abs(r.points)), ...rows.map(r => Math.abs(themOf(r) ?? 0)), 1);
  const gap = b.actual - b.explained;
  const wText = (c) => {
    const ws = [...new Set(c.keys.map(k => weights[k]))];
    return ws.length === 1 ? ` × ${ws[0]}` : '';
  };
  const cnt = (c) => (c.total >= 100 ? Math.round(c.total).toLocaleString() : (Math.round(c.total * 10) / 10).toLocaleString());
  return (
    <div className="space-y-2">
      {sources && (
        <div className="flex flex-wrap items-center justify-start gap-x-3 gap-y-1">
          <Segmented ariaLabel="Group fantasy points by" size="sm" value={mode} onChange={setMode} options={[{ value: 'cat', label: 'By category' }, { value: 'player', label: 'By player' }]} />
          <span className={HINT}>Tap a row to open it</span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[var(--text2)]">
        {POS_LEGEND.map(([pos, label]) => (
          <span key={pos} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: POS_BAR[pos] }} />{label}</span>
        ))}
      </div>
      {sources && mode === 'player' && <PlayerExplorer sources={sources} onPickWeek={onPickWeek} />}
      <ul className={`space-y-3.5 ${sources && mode === 'player' ? 'hidden' : ''}`}>
        {rows.map(r => {
          const sc = sources?.categories.find(x => x.id === r.id);
          const open = openCat === r.id;
          const share = sources?.total ? `${Math.round((r.points / sources.total) * 100)}%` : '';
          const third = r.rank ? Math.ceil(r.rank.overallOf / 3) : 0;
          const tone = !r.rank ? 'text-[var(--muted)]' : r.rank.overall <= third ? 'text-[var(--pos)]' : r.rank.overall > r.rank.overallOf - third ? 'text-[var(--neg)]' : 'text-[var(--muted)]';
          const neg = r.points < 0;
          const th = themOf(r);
          return (
            <li key={r.id}>
            <button type="button" aria-expanded={sc ? open : undefined} disabled={!sc} onClick={() => setOpenCat(open ? null : r.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 rounded-lg py-1 text-left enabled:hover:bg-[var(--surface2)]/60 sm:grid-cols-[13.5rem_minmax(0,1fr)_8rem_11.5rem]">
              <div className="order-1 min-w-0 text-sm font-bold text-[var(--text)] sm:order-none sm:truncate" title={r.label}>{sc ? <Chevron open={open} /> : null} {r.label}</div>
              <div className="relative order-3 col-span-2 h-3 overflow-hidden rounded-full bg-[var(--surface2)] sm:order-none sm:col-span-1">
                <div className="h-full rounded-full" style={{ width: `${Math.max(1.5, (Math.abs(r.points) / maxAbs) * 100)}%`, background: barColor(catPos(r.id), r.points) }} />
                {th != null && <div aria-hidden="true" className="absolute inset-y-0 w-[3px] -translate-x-1/2 rounded-full border-x border-[var(--surface)]" style={{ left: `${Math.min(99, Math.max(1, (Math.abs(th) / maxAbs) * 100))}%`, background: CMP }} />}
              </div>
              <div className="order-2 text-right sm:order-none">
                <div className="text-base font-extrabold tabular-nums text-[var(--text)]" title={`${cnt(r)} counted${wText(r)} = ${r.points.toFixed(1)} fantasy points`}>
                  {r.points > 0 ? '+' : ''}{r.points.toFixed(1)}<span className="ml-1.5 text-xs font-semibold text-[var(--text2)]">{share}</span>
                </div>
                {th != null && (
                  <div className="text-[11px] font-bold tabular-nums" style={{ color: CMP }} title={`${cmp.name}: ${th.toFixed(1)}`}>
                    {cmp.short} {th > 0 ? '+' : ''}{th.toFixed(1)}<span className={r.points > th + 0.05 ? 'text-[var(--pos)]' : 'text-[var(--text2)]'}> · {signed(r.points - th)}</span>
                  </div>
                )}
              </div>
              <div className="order-4 col-span-2 flex items-center justify-between gap-2 sm:contents">
                <span className="text-xs text-[var(--text2)] sm:hidden">{cnt(r)}{wText(r)}</span>
                <span className={`text-right text-xs font-bold tabular-nums ${tone}`}>
                  {r.rank ? `#${r.rank.conf} in ${conf} · #${r.rank.overall} of ${r.rank.overallOf}` : ''}
                </span>
              </div>
            </button>
            {sc && open && <div className="ml-4 mt-2 border-l-2 border-[var(--border)] pl-3"><CategoryPlayers cat={sc} onPickWeek={onPickWeek} /></div>}
            </li>
          );
        })}
      </ul>
      {cmp && rows.some(r => themOf(r) != null) && <p className={HINT}><span aria-hidden="true" className="mr-1 inline-block h-2.5 w-[3px] rounded-full align-middle" style={{ background: CMP }} /><span className="font-bold" style={{ color: CMP }}>{cmp.name}</span> marks the bar and sits under each number, then your gap.</p>}
      <p className={HINT}>
        Adds up to <span className="font-bold text-[var(--text2)]">{b.explained.toFixed(1)}</span> of <span className="font-bold text-[var(--text2)]">{b.actual.toFixed(1)}</span> fantasy pts
        {Math.abs(gap) < 0.05 ? ', every point accounted for.' : <>, a gap of <span className="font-bold text-[var(--text2)]">{gap > 0 ? '+' : ''}{gap.toFixed(1)}</span> (bonuses, stat corrections or weeks with missing stats).</>}
      </p>
      <details className={HINT}>
        <summary className="inline-flex min-h-10 cursor-pointer items-center font-bold uppercase tracking-wider text-[var(--accent)]">How this works</summary>
        <p>Each bar is a stat total times your league's scoring weight, counting only weeks those players started for you. #1 means the most fantasy points in that category. Hover a number to see the stat count behind it.</p>
      </details>
    </div>
  );
}

// Explorer helpers: how a category's stat total reads next to a player ("1,207 rec yds").
const STAT_UNITS = {
  pass_yd: 'pass yds', pass_td: 'pass TDs', pass_int: 'INTs', rush_yd: 'rush yds', rush_td: 'rush TDs', rec: 'catches', rec_yd: 'rec yds', rec_td: 'rec TDs',
  two_pt: '2-pt conversions', fum_lost: 'fumbles lost', fum_rec_td: 'fumble-recovery TDs', fgmiss: 'missed FGs', xpm: 'extra points', xpmiss: 'missed XPs',
  sack: 'sacks', int: 'INTs', ff: 'forced fumbles', fum_rec: 'fumble recoveries', def_td: 'TDs', safe: 'safeties', blk_kick: 'blocked kicks'
};
function statText(catId, n) {
  if (catId === 'pts_allow') return '';
  const unit = STAT_UNITS[catId] || (catId.startsWith('fgm_') ? 'FGs' : '');
  const v = Math.abs(n) >= 100 ? Math.round(n).toLocaleString() : (Math.round(n * 10) / 10).toLocaleString();
  return `${v} ${unit}`.trim();
}
const signedPts = (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;

function Chevron({ open }) {
  return <span aria-hidden="true" className="inline-block w-3 shrink-0 text-center text-[var(--muted)]">{open ? '▾' : '▸'}</span>;
}

// One expandable line: chevron + name block on the left, stat + fantasy pts on the right, a share bar under it.
function ExplorerRow({ open, onToggle, name, meta, tag = null, stat, points, share, bar, pos, children }) {
  return (
    <li className="rounded-lg">
      <div className="flex items-start gap-2">
        <button type="button" aria-expanded={open} aria-label={open ? 'Hide details' : 'Show details'} onClick={onToggle} className="mt-0.5 shrink-0 rounded px-0.5 text-sm hover:bg-[var(--surface2)]"><Chevron open={open} /></button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <div className="min-w-0 text-sm"><span className="font-bold text-[var(--text)]">{name}</span>{tag ? <span className={`ml-2 inline-block rounded px-1.5 py-px text-xs font-bold tabular-nums ${positionStyle(tag.pos)}`} title={`Rank among your ${tag.pos} starters by fantasy points`}>#{tag.rank} {tag.pos}</span> : null}{meta ? <span className="ml-2 text-xs text-[var(--text2)]">{meta}</span> : null}</div>
            <button type="button" aria-expanded={open} onClick={onToggle} className="shrink-0 text-right text-base font-extrabold tabular-nums text-[var(--text)]">
              {stat ? <span className="mr-2 text-xs font-normal text-[var(--text2)]">{stat}</span> : null}
              {signedPts(points)}<span className="ml-1.5 text-xs font-semibold text-[var(--text2)]">{share}</span>
            </button>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface2)]"><div className="h-full rounded-full" style={{ width: `${bar}%`, background: barColor(pos, points) }} /></div>
        </div>
      </div>
      {open && <div className="ml-5 mt-2 border-l-2 border-[var(--border)] pl-3">{children}</div>}
    </li>
  );
}

// Week lines: tap one to open that week's matchup.
function WeekLines({ weeks, catId, onPickWeek }) {
  return (
    <ul className="space-y-0.5">
      {weeks.map(w => (
        <li key={w.week}>
          <button type="button" onClick={() => onPickWeek(w.week)} className="flex min-h-9 w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-sm hover:bg-[var(--surface2)]" title={`Tap to open the Week ${w.week} matchup`}>
            <span><span className="font-semibold text-[var(--text)]">Week {w.week}</span>{w.stat != null && catId && statText(catId, w.stat) ? <span className="ml-2 text-xs text-[var(--text2)]">{statText(catId, w.stat)}</span> : null}</span>
            <span className="font-bold tabular-nums text-[var(--text)]">{signedPts(w.points)} <span className="text-xs font-normal text-[var(--text2)]">fantasy pts</span></span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// Players behind one category. Each player expands to the weeks he scored it.
function CategoryPlayers({ cat, onPickWeek }) {
  const [open, setOpen] = useState(null);
  const max = Math.max(...cat.players.map(p => Math.abs(p.points)), 1);
  return (
    <ul className="space-y-3">
      {cat.players.map(p => (
        <ExplorerRow key={p.id} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)}
          name={<PlayerNameButton playerId={p.id} name={p.name} position={p.pos} className="font-semibold text-[var(--text)]" />} meta={posTeam(p)}
          pos={p.pos} stat={statText(cat.id, p.statTotal)} points={p.points} share="" bar={Math.max(1.5, (Math.abs(p.points) / max) * 100)}>
          <WeekLines weeks={p.weeks} catId={cat.id} onPickWeek={onPickWeek} />
        </ExplorerRow>
      ))}
    </ul>
  );
}

// By player: every starter, the categories he scored in, and the weeks behind each.
function PlayerExplorer({ sources, onPickWeek }) {
  const [open, setOpen] = useState(null);
  const [openCat, setOpenCat] = useState(null);
  const max = Math.max(...sources.players.map(p => Math.abs(p.points)), 1);
  // Rank within position among your starters ("#1 RB"), by fantasy points.
  const posRank = new Map();
  const seen = {};
  [...sources.players].sort((a, b) => b.points - a.points).forEach(p => { seen[p.pos] = (seen[p.pos] || 0) + 1; posRank.set(p.id, seen[p.pos]); });
  return (
    <ul className="space-y-4">
      {sources.players.map(p => {
        const cmax = Math.max(...p.categories.map(c => Math.abs(c.points)), 1);
        return (
          <ExplorerRow key={p.id} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)}
            tag={p.pos ? { pos: p.pos, rank: posRank.get(p.id) } : null}
            name={<PlayerNameButton playerId={p.id} name={p.name} position={p.pos} className="font-semibold text-[var(--text)]" />}
            meta={`${posTeam(p)} · ${p.starts} ${p.starts === 1 ? 'start' : 'starts'}`}
            pos={p.pos} points={p.points} share={sources.total ? `${Math.round((p.points / sources.total) * 100)}%` : ''} bar={Math.max(1.5, (Math.abs(p.points) / max) * 100)}>
            <ul className="space-y-3">
              {p.categories.map(c => {
                const key = `${p.id}:${c.id}`;
                return (
                  <ExplorerRow key={c.id} open={openCat === key} onToggle={() => setOpenCat(openCat === key ? null : key)}
                    name={c.label} pos={catPos(c.id)} stat={statText(c.id, c.statTotal)} points={c.points} share={p.points ? `${Math.round((c.points / p.points) * 100)}%` : ''} bar={Math.max(1.5, (Math.abs(c.points) / cmax) * 100)}>
                    <WeekLines weeks={c.weeks} catId={c.id} onPickWeek={onPickWeek} />
                  </ExplorerRow>
                );
              })}
            </ul>
          </ExplorerRow>
        );
      })}
    </ul>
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
  if (items.length === 0) return <p className={`${BODY} text-xs text-[var(--muted)]`}>No waiver or free-agent moves yet.</p>;
  return (
    <div className="overflow-x-auto">
      <p className={`${HINT} px-3 py-2 sm:px-4`}>Points count only in weeks the player started in a lineup.</p>
      <table className="w-full min-w-[46rem] text-left text-sm [&_td]:px-3 [&_td]:py-1.5 [&_th]:px-3 [&_th]:py-1.5">
        <thead className="bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)]">
          <tr>
            {WAIVER_COLUMNS.map(c => {
              const active = c.key === sortKey;
              return (
                <th key={c.key} className={c.right ? 'text-right' : ''} aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {c.get ? (
                    <button type="button" onClick={() => handleSort(c.key)} className={`font-semibold uppercase hover:text-[var(--text)] ${active ? 'text-[var(--text)]' : ''}`}>
                      {c.label}<span className="ml-1 text-[11px]">{active ? (sortDir === 'desc' ? '▼' : '▲') : ''}</span>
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
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-black uppercase tracking-wider ${i.kind === 'add' ? 'bg-[var(--pos)]/15 text-[var(--pos)]' : 'bg-[var(--neg)]/15 text-[var(--neg)]'}`}>{i.kind === 'add' ? 'Add' : 'Drop'}</span>
              </td>
              <td className="min-w-[11rem]">
                <PlayerNameButton playerId={i.id} name={i.name} position={i.pos} className="font-semibold text-[var(--text)]" />
                <div className="text-[11px] font-semibold text-[var(--muted)]">{posTeam(i)}</div>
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
                  : (i.starts ? 'Started elsewhere since' : 'Nobody started him since')}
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
function DraftReview({ picks }) {
  const who = useWhoLabel();
  const maxAbs = Math.max(1, ...picks.map(p => Math.abs(p.value)));
  return (
    <div>
      <ol className="divide-y divide-[var(--border)]">
        {picks.map(p => (
          <li key={p.pickNo} className="grid items-center gap-x-4 gap-y-1 py-1.5 text-sm first:pt-0 sm:grid-cols-[6.5rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_6rem]">
            <div className="whitespace-nowrap text-xs font-bold tabular-nums text-[var(--muted)]">Rd {p.round} · #{p.pickNo}</div>
            <div className="min-w-0">
              <PlayerNameButton playerId={p.playerId} name={p.name} position={p.pos} className="font-semibold text-[var(--text)]" />
              <div className="text-[11px] font-semibold text-[var(--muted)]">{posTeam({ pos: p.pos, team: p.team })}</div>
            </div>
            <div className="text-xs">
              <div className={`font-bold ${NOW_STYLE[p.status]}`}>{p.status === 'kept' ? 'Still on your roster' : p.status === 'moved' ? `Now on ${who(p.now, p.conf)}` : 'Free agent now'}</div>
              <div className="text-[11px] text-[var(--muted)]">{p.forMeStarts ? `${p.forMePoints.toFixed(1)} pts in ${p.forMeStarts} start${p.forMeStarts === 1 ? '' : 's'} for you (${p.perStart.toFixed(1)} a start)` : 'Never started for you'}</div>
              {(p.outWeeks.length > 0 || p.limitedWeeks.length > 0) && (
                <div className="text-[11px] font-semibold text-[var(--live)]" title="Out: didn't play. Limited: under half his usual snaps. Only weeks he was on your roster.">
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
            <div className="sm:text-right">{p.verdict && <span className={`rounded-full px-2 py-0.5 text-[11px] font-black uppercase tracking-wider ${VERDICT_STYLE[p.verdict]}`}>{p.verdict}</span>}</div>
          </li>
        ))}
      </ol>
      <details className={`mt-2 ${HINT}`}>
        <summary className="inline-flex min-h-10 cursor-pointer items-center font-bold uppercase tracking-wider text-[var(--accent)]">How picks are graded</summary>
        <div className="space-y-1">
          <p>Only weeks you started the player count, as points over a replacement-level player. That's compared with what picks in the same draft slot (both conferences) usually return.</p>
          <p>Injuries aren't adjusted for. A pick who got hurt scores low because you started someone else, so games he was out or limited are listed on each pick (from real games-played and snap counts).</p>
          <p>Verdicts rank each pick against every pick in both drafts: Steal is the top 10%, Hit the next 20%, Miss the next 20% from the bottom, Bust the bottom 10%.</p>
        </div>
      </details>
    </div>
  );
}

function WeekByWeek({ report, conf, latestCompletedWeek, onPick, cmp }) {
  const otherConf = conf === 'AFC' ? 'NFC' : 'AFC';
  // Each opponent group is three aligned columns: result, opponent (team + manager), and score.
  const oppCells = (name, c, score, res, first) => {
    const divider = first ? 'border-l border-[var(--border)]/60' : '';
    return (
      <>
        <td className={`w-8 text-center font-extrabold ${divider} ${RESULT_STYLE[res] || ''}`}>{res || ''}</td>
        <td className={cmp ? 'min-w-[8.5rem]' : 'min-w-[10rem]'}>{name ? <Who manager={name} conf={c} className="text-[13px]" /> : <span className="text-[var(--muted)]">—</span>}</td>
        <td className="w-16 text-right tabular-nums text-[var(--text2)]">{score != null ? score.toFixed(2) : <span className="text-[var(--muted)]">—</span>}</td>
      </>
    );
  };
  const stickyHead = 'sticky z-[1] bg-[var(--surface2)]';
  // The whole row lights up on hover, frozen columns included (they need an opaque color of their own).
  const rowHover = 'color-mix(in srgb, var(--accent) 14%, var(--surface))';
  const stickyCell = 'sticky z-[1] bg-[var(--surface)] group-hover:bg-[color-mix(in_srgb,var(--accent)_14%,var(--surface))]';
  const groupHead = 'border-l border-[var(--border)]/60 text-center text-[11px] tracking-wider';
  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
      <table className={`w-full ${cmp ? 'min-w-[58rem] [&_td]:px-2 [&_th]:px-2' : 'min-w-[56rem] [&_td]:px-3 [&_th]:px-3'} text-left text-sm [&_td]:py-1.5 [&_th]:py-1.5`}>
        <thead className="bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)]">
          <tr className="border-b border-[var(--border)]/60">
            <th rowSpan={2} className={`${stickyHead} left-0 w-10 align-bottom`}>Wk</th>
            <th rowSpan={2} className={`${stickyHead} left-10 text-right align-bottom`}>My score</th>
            <th rowSpan={2} className="text-right align-bottom" title="The best lineup you could have started from your roster">Best possible</th>
            <th rowSpan={2} className="text-right align-bottom">League avg</th>
            <th rowSpan={2} className="text-right align-bottom">League rank</th>
            {cmp && <th colSpan={2} className={`${groupHead} whitespace-nowrap`} style={{ color: CMP }} title={cmp.name}>{cmp.short}</th>}
            <th colSpan={3} className={groupHead}>In-conference</th>
            <th colSpan={3} className={groupHead}>Cross-conference</th>
          </tr>
          <tr>
            {cmp && <><th className="border-l border-[var(--border)]/60 text-right">Score</th><th className="text-right" title="Your score minus theirs">You +/−</th></>}
            <th className="border-l border-[var(--border)]/60 text-center">Res</th><th>Opponent</th><th className="text-right">Score</th>
            <th className="border-l border-[var(--border)]/60 text-center">Res</th><th>Opponent</th><th className="text-right">Score</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]/70">
          {report.weeks.map(w => (
            <tr key={w.week} onClick={() => onPick(w.week)} className="group cursor-pointer" onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = rowHover; }} onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = ''; }} title="Tap to open this week">
              <td className={`${stickyCell} left-0 font-bold text-[var(--text2)]`}>{w.week}</td>
              <td className={`${stickyCell} left-10 text-right font-bold tabular-nums`}>{w.score.toFixed(2)}</td>
              <td className="text-right tabular-nums text-[var(--text2)]">{w.maxScore != null ? w.maxScore.toFixed(2) : '—'}</td>
              <td className="text-right tabular-nums text-[var(--text2)]">{w.leagueAvg.toFixed(1)}</td>
              <td className="whitespace-nowrap text-right tabular-nums text-[var(--text2)]">{ordinal(w.leagueRank)} of {w.leagueTeams}</td>
              {cmp && (() => {
                const cs = cmp.weeks[w.week]?.score;
                const ok = Number.isFinite(cs);
                return (
                  <>
                    <td className="border-l border-[var(--border)]/60 text-right font-semibold tabular-nums" style={{ color: CMP }}>{ok ? cs.toFixed(2) : '—'}</td>
                    <td className={`text-right font-bold tabular-nums ${ok && w.score > cs ? 'text-[var(--pos)]' : 'text-[var(--text2)]'}`}>{ok ? signed(w.score - cs, 2) : '—'}</td>
                  </>
                );
              })()}
              {oppCells(w.intraOpp, conf, w.intraOppScore, w.intraResult, true)}
              {oppCells(w.crossOpp, otherConf, w.crossOppScore, w.crossResult, true)}
            </tr>
          ))}
          {report.upcoming.map(u => (
            <tr key={`up-${u.week}`} onClick={() => onPick(u.week)} className="group cursor-pointer" onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = rowHover; }} onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = ''; }} title="Tap to open this week">
              <td className={`${stickyCell} left-0 font-bold text-[var(--muted)]`}>{u.week}</td>
              <td className={`${stickyCell} left-10 whitespace-nowrap text-right text-xs font-semibold text-[var(--muted)]`}>{u.week === latestCompletedWeek + 1 ? 'This week' : 'Upcoming'}</td>
              <td className="text-right text-[var(--muted)]">—</td>
              <td className="text-right text-[var(--muted)]">—</td>
              <td className="text-right text-[var(--muted)]">—</td>
              {cmp && <><td className="border-l border-[var(--border)]/60 text-right text-[var(--muted)]">—</td><td className="text-right text-[var(--muted)]">—</td></>}
              {oppCells(u.intraOpp, conf, null, null, true)}
              {oppCells(u.crossOpp, otherConf, null, null, true)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Rank chart with a Conference | Overall switch.
function RankSwitchCard({ report, conf, confTeams, onPick, cmp }) {
  const [mode, setMode] = useState(report.ranks ? 'conf' : 'overall');
  const both = report.ranks && report.overallRanks;
  const m = both ? mode : (report.ranks ? 'conf' : 'overall');
  const action = both ? <Segmented ariaLabel="Rank among" size="sm" value={m} onChange={setMode} options={[{ value: 'conf', label: conf }, { value: 'overall', label: 'Overall' }]} /> : null;
  if (m === 'conf') {
    return (
      <RankChart title="Your rank each week" ranks={report.ranks.list} teams={confTeams} zones onPick={onPick} action={action}
        cmpRanks={cmp?.kind === 'manager' ? cmp.ranks : null} cmpShort={cmp?.short} cmpName={cmp?.conf && cmp.conf !== conf ? `${cmp.name} (rank in the ${cmp.conf})` : cmp?.name}
        hint={`Best ${ordinal(report.ranks.best)} · worst ${ordinal(report.ranks.worst)} · now ${ordinal(report.ranks.now)}`} />
    );
  }
  return (
    <RankChart title="Your rank each week" ranks={report.overallRanks.list} teams={report.leagueSize} onPick={onPick} action={action}
      cmpRanks={cmp?.kind === 'manager' ? cmp.overallRanks : null} cmpShort={cmp?.short} cmpName={cmp?.name}
      hint={<>Best {ordinal(report.overallRanks.best)} · worst {ordinal(report.overallRanks.worst)} · now {ordinal(report.overallRanks.now)} · by <Abbr term="LP" />, then <Abbr term="PF" /></>} />
  );
}

// "Compare with" picker for the hero: none, league average, your conference average, or any other
// manager (grouped by conference). The chip next to it names both sides in their chart colors.
function ComparePicker({ value, onChange, afcManagers, nfcManagers, team, conf, name, twinName = null }) {
  const who = useWhoLabel();
  const optStyle = { background: 'var(--surface)', color: 'var(--text)' };
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-3 py-2">
      <label htmlFor="ms-compare" className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">Compare with</label>
      {name && <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CMP }} />}
      <select id="ms-compare" aria-label="Compare with" value={value || ''} onChange={(e) => onChange(e.target.value || null)}
        className="min-h-10 min-w-0 flex-1 rounded-lg border border-[var(--accent)]/50 bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none sm:w-64 sm:flex-none">
        <option value="" style={optStyle}>Pick a team or average…</option>
        <option value={COMPARE_LEAGUE} style={optStyle}>League average</option>
        <option value={COMPARE_CONF} style={optStyle}>My conference average</option>
        {twinName && <option value={COMPARE_TWIN} style={optStyle}>Draft twin: {twinName}</option>}
        <optgroup label="AFC" style={optStyle}>
          {afcManagers.filter(m => m !== team).map(m => <option key={m} value={m} style={optStyle}>{who(m, 'AFC')}</option>)}
        </optgroup>
        <optgroup label="NFC" style={optStyle}>
          {nfcManagers.filter(m => m !== team).map(m => <option key={m} value={m} style={optStyle}>{who(m, 'NFC')}</option>)}
        </optgroup>
      </select>
      {name && <button type="button" onClick={() => onChange(null)} className={`min-h-10 px-1 ${TAP}`}>Clear</button>}
    </div>
  );
}

// Your games against the picked manager this season, with the score and who won each.
function HeadToHeadCard({ games, name, onPick, span = '' }) {
  const rec = { w: games.filter(g => g.margin > 0).length, l: games.filter(g => g.margin < 0).length, t: games.filter(g => g.margin === 0).length };
  const tone = rec.w > rec.l ? 'text-[var(--pos)]' : rec.w < rec.l ? 'text-[var(--neg)]' : 'text-[var(--text)]';
  return (
    <div className={`${FRAME} ${span}`}>
      <CardHeader title={`You vs. ${name}`} meta="this season">
        {games.length > 0 && <span className={`font-display text-xl font-black tabular-nums ${tone}`}>{fmtRecord(rec)}</span>}
      </CardHeader>
      {games.length === 0 ? (
        <p className={`${BODY} text-xs text-[var(--text2)]`}>You haven't played them yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--border)] px-3 text-xs sm:px-4">
          {games.map(g => {
            const res = g.margin > 0 ? 'W' : g.margin < 0 ? 'L' : 'T';
            return (
              <li key={`${g.week}-${g.kind}`}>
                <button type="button" onClick={() => onPick(g.week)} className="flex min-h-10 w-full items-center justify-between gap-3 text-left hover:underline">
                  <span className="text-[var(--text2)]">Week {g.week} · {g.kind}</span>
                  <span className="shrink-0 tabular-nums"><span className="font-bold text-[var(--text)]">{g.mine.toFixed(2)}</span> <span className="text-[var(--muted)]">to</span> <span className="font-bold" style={{ color: CMP }}>{g.theirs.toFixed(2)}</span> <span className={`ml-1 font-extrabold ${RESULT_STYLE[res]}`}>{res}</span></span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function MySeasonTab({
  team, onPickTeam, afcManagers, nfcManagers, latestCompletedWeek, seasonWeeks,
  afcSeason, nfcSeason, schedule, standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama,
  standingsHistory, playersDB, draft, afcTransactions, nfcTransactions, afcRosterIdMap, nfcRosterIdMap,
  afcData, nfcData, projectionsByWeek, nflByTeamWeek, weekStats, statsLoaded, draftSlots = null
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

  // Compare with: remembered per device; ignored (and cleared) if it's your own team or no longer a manager.
  const [compareRaw, setCompareRaw] = useState(readCompare);
  const managersLoaded = afcManagers.length + nfcManagers.length > 0;
  // Draft twin: the team in the other conference's league that picked from the same draft slot as you.
  const twin = useMemo(() => {
    if (!conf || !draftSlots) return null;
    const mine = draftSlots.get(`${conf}:${team}`);
    if (mine == null) return null;
    const otherConf = conf === 'AFC' ? 'NFC' : 'AFC';
    return (otherConf === 'AFC' ? afcManagers : nfcManagers).find(m => draftSlots.get(`${otherConf}:${m}`) === mine) || null;
  }, [conf, team, draftSlots, afcManagers, nfcManagers]);
  const compareKnown = compareRaw === COMPARE_LEAGUE || compareRaw === COMPARE_CONF || compareRaw === COMPARE_TWIN || afcManagers.includes(compareRaw) || nfcManagers.includes(compareRaw);
  const resolvedCompare = compareRaw === COMPARE_TWIN ? twin : compareRaw;
  const target = conf && resolvedCompare && resolvedCompare !== team && compareKnown ? resolvedCompare : null;
  useEffect(() => {
    if (compareRaw && managersLoaded && (compareRaw === team || !compareKnown)) { setCompareRaw(null); writeCompare(null); }
  }, [compareRaw, team, managersLoaded, compareKnown]);
  const pickCompare = (v) => { setCompareRaw(v); writeCompare(v); };
  // Built only when a target is chosen. `report` already changes whenever any of these inputs do.
  const cmpData = useMemo(() => (report && target ? buildCompare({
    target, conf, report,
    base: {
      afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek, standings, luck, boomBust, seasonBoom, sitStart,
      standingsHistory, playersDB, seasonWeeks, afcData, nfcData, projectionsByWeek, nflByTeamWeek, draft, fleece, waiver, drama
    }
  }) : null), [report, target]); // eslint-disable-line react-hooks/exhaustive-deps
  const cmpName = !cmpData ? null : cmpData.kind === 'manager' ? `${displayName(target, cmpData.conf)}${compareRaw === COMPARE_TWIN ? ' (draft twin)' : ''}` : cmpData.kind === 'league' ? 'League average' : `${conf} average`;
  const cmp = cmpData ? {
    // The name shown for the target: the team or manager name per the name display setting (the draft-twin note stays in the picker).
    ...cmpData, name: cmpData.kind === 'manager' ? displayName(target, cmpData.conf) : cmpName, isAvg: cmpData.kind !== 'manager',
    label: cmpData.kind === 'manager' ? displayName(target, cmpData.conf) : cmpData.kind === 'league' ? 'League avg' : `${conf} avg`,
    short: cmpData.kind === 'manager' ? clipName(displayName(target, cmpData.conf)) : cmpData.kind === 'league' ? 'League avg' : `${conf} avg`,
    low: new Set(report?.statCompare?.low || []),
    statOf: (rk) => {
      const sc = report?.statCompare;
      if (!sc) return null;
      if (cmpData.kind === 'manager') {
        const sheet = sc.sheets[target];
        const [g, k, f] = rk.split('.');
        if (g === 'cat') return sheet?.breakdown?.cats?.[k]?.points ?? null;
        if (g === 'pos') return sheet?.byPos?.[k]?.[f] ?? null;
        return sheet?.[g]?.[k] ?? null;
      }
      return sc.avg[cmpData.kind === 'league' ? 'league' : conf]?.[rk] ?? null;
    }
  } : null;

  const status = latestCompletedWeek >= seasonWeeks ? 'Final regular season' : `Through Week ${latestCompletedWeek} of ${seasonWeeks}`;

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
  // Five-line chart: a manager gets a sixth line; a conference average adds its own; for the league
  // average the existing league-average line is the comparison, so it just takes the compare color.
  const lineWeeks = cmp && cmp.kind !== 'league' ? weeks.map(w => ({ ...w, cmpScore: cmp.weeks[w.week]?.score })) : weeks;
  const lineSeries = !cmp ? COMPARE_SERIES : cmp.kind === 'league'
    ? COMPARE_SERIES.map(s => (s.key === 'leagueAvg' ? { ...s, color: CMP, width: 3, dashed: false, dots: 3 } : s))
    : [...COMPARE_SERIES, { key: 'cmpScore', label: cmp.name, short: cmp.short, color: CMP, width: 3, dots: 3 }];
  const confTeams = (conf === 'AFC' ? afcManagers : nfcManagers).length;
  const luckTotal = weeks.reduce((s, w) => s + (w.lpEarned - w.lpExpected), 0);
  const projWeeks = weeks.filter(w => Number.isFinite(w.projected));
  const projTotal = projWeeks.reduce((s, w) => s + (w.score - w.projected), 0);
  // Players moved by trade: acquired by you vs. sent to other teams (picks and FAAB aren't players).
  const playersTradedIn = report.tradeList.reduce((s, tr) => s + (tr.sides.find(x => x.manager === team)?.got?.length || 0), 0);
  const playersTradedOut = report.tradeList.reduce((s, tr) => s + tr.sides.filter(x => x.manager !== team).reduce((n, o) => n + (o.got?.length || 0), 0), 0);

  // Graph cards after the full-width weekly chart sit two to a row on desktop; if the efficiency chart
  // would land alone in a row, it takes the full width and lays its numbers beside the bars.
  const graphsBefore = (report.ranks || report.overallRanks ? 1 : 0) + 1 + (projWeeks.length > 0 ? 1 : 0) + 1;
  const effWide = graphsBefore % 2 === 0;

  // One-line summaries for the collapsed sections.
  const dm = report.draftSummary;
  const draftSummary = dm ? `${ordinal(dm.rank)} of ${dm.teams} drafts · ${signed(dm.net, 0)} pts vs. what those slots usually return` : `${report.myPicks.length} picks`;
  const tr = report.trades;
  const tradesSummary = tr ? `${tr.trades} trade${tr.trades === 1 ? '' : 's'} · ${tr.won}-${tr.lost} · ${signed(tr.net, 0)} pts over replacement${tr.early ? ` · ${tr.early} too early to grade` : ''}` : `${report.tradeList.length} trade${report.tradeList.length === 1 ? '' : 's'}`;
  const wv = report.waiver;
  const waiverSummary = wv ? `${wv.pickups} pickup${wv.pickups === 1 ? '' : 's'} · ${signed(wv.net, 0)} pts over replacement${wv.best ? ` · best: ${wv.best.name} (${signed(wv.best.value, 0)})` : ''}` : 'Every add and drop';
  const dr = report.drama;
  const dramaSummary = dr ? `Drama score ${dr.score} · top: ${dr.top.player} (+${dr.top.points})` : '';
  const bd = report.teamStats?.breakdown;
  const topCat = bd ? report.scoringCategories.map(c => ({ label: c.label, points: bd.cats[c.id]?.points || 0 })).sort((a, c) => c.points - a.points)[0] : null;
  const explorerSummary = bd ? `${bd.actual.toFixed(1)} fantasy pts from starters${topCat ? ` · biggest: ${topCat.label} (${signed(topCat.points, 1)})` : ''}` : '';
  const h2hSummary = `${report.headToHead.length} opponents`;
  // The target's side of each collapsed summary: " · <name> ..." in the compare color (an average shows 1-decimal means).
  const withThem = (base, text) => (cmp && text ? <>{base} · <span className="font-bold" style={{ color: CMP }}>{cmp.label} {text}</span></> : base);
  const pl = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const cd = cmp?.draft, ct = cmp?.trades, cw = cmp?.waiver;
  const themDraft = cd && Number.isFinite(cd.net) ? `${cd.rank ? `${ordinal(cd.rank)} of ${cd.teams} · ` : ''}${signed(cd.net, 0)} pts` : null;
  const themTrades = ct && Number.isFinite(ct.net) ? (cmp.isAvg ? `${ct.trades.toFixed(1)} trades · ${signed(ct.net, 0)} pts` : `${pl(ct.trades, 'trade')} · ${ct.won}-${ct.lost} · ${signed(ct.net, 0)} pts`) : null;
  const themWaiver = cw && Number.isFinite(cw.net) ? `${cmp.isAvg ? cw.pickups.toFixed(1) : cw.pickups} pickup${!cmp.isAvg && cw.pickups === 1 ? '' : 's'} · ${signed(cw.net, 0)} pts` : cmp && !cmp.isAvg && report.waiver ? '0 pickups' : null;
  const themDrama = cmp && Number.isFinite(cmp.dramaScore) ? `score ${Math.round(cmp.dramaScore)}` : null;
  const posSum = (get) => ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].reduce((s, p) => s + get(p), 0);
  const themFantasy = cmp && report.statCompare && report.teamStats?.byPos && ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].every(p => Number.isFinite(cmp.statOf(`pos.${p}.points`)))
    ? `${posSum(p => cmp.statOf(`pos.${p}.points`)).toFixed(1)} fantasy pts` : null;

  // Highlights: the target's matching week or game. An average's "best week" is its best weekly average.
  const cmpWeekRows = cmp ? Object.entries(cmp.weeks || {}).map(([wk, x]) => ({ week: Number(wk), score: x?.score })).filter(x => Number.isFinite(x.score)) : [];
  const cmpBestWk = cmpWeekRows.reduce((a, x) => (!a || x.score > a.score ? x : a), null);
  const cmpWorstWk = cmpWeekRows.reduce((a, x) => (!a || x.score < a.score ? x : a), null);
  const weekThem = (theirs, mine, high) => (cmp && theirs
    ? <ThemLine label={cmp.short} text={`${high ? 'best' : 'worst'} ${theirs.score.toFixed(2)} (Wk ${theirs.week})`} gap={signed(mine - theirs.score, 2)} ahead={high ? mine > theirs.score : mine < theirs.score} />
    : null);
  // For margins `loss` means a smaller gap is better; the closest win / loss carry no verdict.
  const gameThem = (g, mine, loss, verdict = true) => {
    if (cmp?.kind !== 'manager' || !g || !mine) return null;
    const a = Math.abs(g.margin), m = Math.abs(mine.margin);
    return <ThemLine label={cmp.short} text={`by ${a.toFixed(2)} (Wk ${g.week})`} gap={verdict ? `you ${loss ? (m < a ? 'lost by less' : m > a ? 'lost by more' : 'even') : (m > a ? 'won by more' : m < a ? 'won by less' : 'even')}` : null} ahead={verdict && (loss ? m < a : m > a)} />;
  };

  // Player lists: the target's own top players for the same list (a single manager only; an average has no players).
  const themRows = (list, text) => (cmp?.kind === 'manager' && list?.length ? { name: cmp.name, rows: list.map(p => ({ id: p.id, name: p.name, pos: p.pos, team: p.team, text: text(p) })) } : null);
  const cmpPosTotal = cmp ? Object.values(cmp.byPos || {}).reduce((s, v) => s + v, 0) : 0;

  // The You | Them row on a quick-hit tile. `low` = fewer is better; `neutral` = no winner (like roster moves).
  const numCmp = ({ mine, theirs, low = false, dec = 1, neutral = false, note }) => {
    if (!cmp || !Number.isFinite(mine) || !Number.isFinite(theirs)) return undefined;
    const diff = mine - theirs;
    return {
      name: cmp.name, mine: mine.toFixed(dec), theirs: theirs.toFixed(dec), better: neutral ? null : winnerOf(mine, theirs, low),
      gap: Math.abs(Number(diff.toFixed(dec))) === 0 ? 'Even' : `You ${signed(diff, dec)}`, note
    };
  };
  const recCmp = (mine, theirs, note) => {
    if (!cmp || !mine || !theirs) return undefined;
    const net = (r) => r.w - r.l;
    const diff = net(mine) - net(theirs);
    return { name: cmp.name, mine: fmtRecord(mine), theirs: fmtRecord(theirs), better: winnerOf(net(mine), net(theirs)), gap: diff === 0 ? 'Even' : `You ${signed(diff, 0)} net`, note };
  };

  const tiles = [
    row && { key: 'pf', label: <>Points For (<Abbr term="PF" />)</>, value: row.pf.toFixed(1), caption: `${ordinal(report.pfRank)} of ${report.leagueSize} · ${(weeks.length ? row.pf / weeks.length : 0).toFixed(1)} a week`,
      compare: numCmp({ mine: row.pf, theirs: cmp?.pf }) },
    report.allPlay && { label: 'All-play record', compare: recCmp(report.allPlay, cmp?.allPlay), value: fmtRecord(report.allPlay), caption: `Your score against all ${report.leagueSize - 1} other teams, every week. Your record minus schedule luck.` },
    report.mean != null && report.spread != null && { label: 'Typical range', compare: numCmp({ mine: report.mean, theirs: cmp?.mean, note: 'average week' }), value: `${Math.round(report.mean - report.spread)}–${Math.round(report.mean + report.spread)}`, caption: `Most weeks land here. You average ${report.mean.toFixed(1)}, give or take ${report.spread.toFixed(0)}. Narrower is steadier.` },
    report.winStreak > 0 && { label: 'Longest win streak', compare: numCmp({ mine: report.winStreak, theirs: cmp?.winStreak, dec: 0 }), value: report.winStreak, caption: `Games in a row, both weekly games counted.${report.lossStreak > 1 ? ` Longest losing streak: ${report.lossStreak}.` : ''}` },
    { label: 'Close games', compare: recCmp(report.closeRecord, cmp?.closeRecord), value: fmtRecord(report.closeRecord), caption: `Decided by under ${report.closeMargin} points.`,
      detail: closeGames.length ? (
        <ul className="space-y-1">
          {closeGames.map(g => (
            <li key={`${g.week}-${g.opp}`} className="flex justify-between gap-2">
              <button type="button" onClick={() => pickWeek(g.week)} className="text-left hover:underline">Week {g.week} vs <b>{who(g.opp, g.oppConf)}</b></button>
              <span className={`font-bold tabular-nums ${g.margin > 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>{g.margin > 0 ? 'W' : 'L'} {Math.abs(g.margin).toFixed(2)}</span>
            </li>
          ))}
        </ul>
      ) : null },
    { label: 'Roster moves', compare: numCmp({ mine: row?.moves ?? report.moves, theirs: cmp?.moves, dec: cmp?.isAvg ? 1 : 0, neutral: true }), value: row?.moves ?? report.moves,
      caption: `${report.movesRank ? `${ordinal(report.movesRank.overall)} most in the league, ${ordinal(report.movesRank.conf)} in the ${conf} (average ${report.movesRank.avg.toFixed(1)}, most ${report.movesRank.most}). ` : ''}${report.moves} waiver / free-agent · ${report.tradeList.length} trade${report.tradeList.length === 1 ? '' : 's'} (${playersTradedIn} in, ${playersTradedOut} out)${report.faabTotal ? ` · $${report.faabTotal} FAAB bid` : ''}. Counted like the standings.`,
      detail: report.faabByWeek.length ? (
        <div className="space-y-2.5">
          <div className={KICKER}>FAAB by week</div>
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
    report.bestGame && { label: 'Best player game', compare: numCmp({ mine: report.bestGame.best.points, theirs: cmp?.bestGame?.points, dec: 2, note: cmp?.bestGame ? `${cmp.bestGame.name}, Wk ${cmp.bestGame.week}` : undefined }), value: report.bestGame.best.points.toFixed(2), caption: <><PlayerNameButton playerId={report.bestGame.id} name={report.bestGame.name} position={report.bestGame.pos} className="font-semibold" /> ({posTeam(report.bestGame)}), Week {report.bestGame.best.week}, started for you.</> }
  ].filter(Boolean);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-sm sm:p-4">
        <div className="flex min-w-0 items-center gap-3">
          <TeamMiniLogo manager={team} size={44} />
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-x-2 break-words font-display text-2xl font-black leading-tight text-[var(--text)]">
              {displayName(team, conf)}
              <span className={`rounded-full px-2 py-0.5 font-sans text-[11px] font-bold ${CONF_STYLES[conf].badge}`}>{conf}</span>
            </h1>
            <p className="text-xs text-[var(--text2)]">
              {(() => {
                const secondary = nameMode === 'teams' ? managerName(team, conf) : team;
                return secondary && secondary !== displayName(team, conf) ? <span className="font-semibold">{secondary} · </span> : null;
              })()}
              {status}
            </p>
          </div>
        </div>
        {row && (
          <div className="flex items-center gap-x-6">
            <div><div className="font-display text-2xl font-black tabular-nums leading-tight">{row.overallRecord}</div><div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">Record</div></div>
            <div><div className="font-display text-2xl font-black tabular-nums leading-tight">{ordinal(row.rank)}</div><div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">in {conf}</div></div>
            <div><div className="font-display text-2xl font-black tabular-nums leading-tight">{row.totalPts.toFixed(1)}</div><div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]"><Abbr term="LP" /></div></div>
          </div>
        )}
        <ComparePicker value={compareRaw === COMPARE_TWIN && target ? COMPARE_TWIN : target} onChange={pickCompare} afcManagers={afcManagers} nfcManagers={nfcManagers} team={team} conf={conf} name={cmpName}
          twinName={twin ? who(twin, conf === 'AFC' ? 'NFC' : 'AFC') : null} />
      </section>

      {weeks.length > 0 && <JumpBar prefix="ms-" items={report.myPicks.length > 0 ? JUMPS : JUMPS.filter(([id]) => id !== 'draft')} />}

      {weeks.length === 0 ? (
        <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">No completed weeks yet. Check back after Week 1.</p>
      ) : (
        <>
          <div id="ms-overview" className="scroll-mt-14 space-y-6">
          <Section title="Week by week" hint="Tap a week to open it">
            <WeekByWeek report={report} conf={conf} latestCompletedWeek={latestCompletedWeek} onPick={pickWeek} cmp={cmp} />
          </Section>

          <Section title="Highlights" hint="Tap a card to open that week">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {best && (
                <button type="button" onClick={() => pickWeek(best.week)} className={`${CARD} text-left transition-colors hover:bg-[var(--surface2)]/60`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className={KICKER}>Best week</div>
                    <div className="text-[11px] font-semibold text-[var(--muted)]">Wk {best.week}</div>
                  </div>
                  <div className="mt-1 font-display text-2xl font-black tabular-nums leading-none text-[var(--pos)]">{best.score.toFixed(2)}</div>
                  <div className="mt-1.5 text-xs text-[var(--text2)]">{ordinal(best.leagueRank)} of {best.leagueTeams} that week · league avg {best.leagueAvg.toFixed(1)}</div>
                  {weekThem(cmpBestWk, best.score, true)}
                </button>
              )}
              {worst && worst !== best && (
                <button type="button" onClick={() => pickWeek(worst.week)} className={`${CARD} text-left transition-colors hover:bg-[var(--surface2)]/60`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className={KICKER}>Worst week</div>
                    <div className="text-[11px] font-semibold text-[var(--muted)]">Wk {worst.week}</div>
                  </div>
                  <div className="mt-1 font-display text-2xl font-black tabular-nums leading-none text-[var(--neg)]">{worst.score.toFixed(2)}</div>
                  <div className="mt-1.5 text-xs text-[var(--text2)]">{ordinal(worst.leagueRank)} of {worst.leagueTeams} that week · league avg {worst.leagueAvg.toFixed(1)}</div>
                  {weekThem(cmpWorstWk, worst.score, false)}
                </button>
              )}
              <GameCard title="Biggest win" game={bigWin} team={team} conf={conf} tone="text-[var(--pos)]" them={gameThem(cmp?.bigWin, bigWin, false)}>by {bigWin?.margin.toFixed(2)}</GameCard>
              <GameCard title="Worst loss" game={bigLoss} team={team} conf={conf} tone="text-[var(--neg)]" them={gameThem(cmp?.bigLoss, bigLoss, true)}>by {bigLoss ? Math.abs(bigLoss.margin).toFixed(2) : ''}</GameCard>
              <GameCard title="Closest win" game={closestWin} team={team} conf={conf} tone="text-[var(--pos)]" them={gameThem(cmp?.closestWin, closestWin, false, false)}>by {closestWin ? closestWin.margin.toFixed(2) : ''}</GameCard>
              <GameCard title="Closest loss" game={closestLoss} team={team} conf={conf} tone="text-[var(--neg)]" them={gameThem(cmp?.closestLoss, closestLoss, true, false)}>by {closestLoss ? Math.abs(closestLoss.margin).toFixed(2) : ''}</GameCard>
            </div>
          </Section>

          <Section title="Quick hits">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {cmp?.kind === 'manager' && <HeadToHeadCard span="sm:col-span-2" games={report.games.filter(g => g.opp === target)} name={cmp.name} onPick={pickWeek} />}
              {tiles.map(({ key, ...t }, i) => <Tile key={key || t.label} {...t} span={prizeList.length === 0 && i === tiles.length - 1 && cmp?.kind !== 'manager' ? fillLastRow(tiles.length) : ''} />)}
              {prizeList.length > 0 && (
                <div className={`${CARD} ${cmp?.kind === 'manager' ? '' : fillLastRow(tiles.length + 1)}`}>
                  <div className={KICKER}>Trophy case</div>
                  <ul className="mt-1.5 flex flex-wrap gap-1.5 text-sm text-[var(--text)]">
                    {prizeList.map(([k, n]) => <li key={k} className="flex items-center gap-2 rounded-full bg-[var(--surface2)] px-2.5 py-0.5"><span>{PRIZE_LABELS[k] || k}</span><span className="font-bold tabular-nums">{n}</span></li>)}
                  </ul>
                </div>
              )}
            </div>
          </Section>
          </div>

          <Section id="ms-graphs" title="Graphs" hint="Hover for numbers, tap a week to open it">
            <div className="grid gap-3 xl:grid-cols-2">
              <div className="xl:col-span-2">
                <WeeklyScoresChart weeks={weeks} onPick={pickWeek} cmp={cmp} extra={(
                  <>
                    <span className="font-bold tabular-nums text-[var(--text)]">Above league average: {report.aboveAvg} of {weeks.length} weeks{report.aboveBest > 1 ? ` (longest run ${report.aboveBest})` : ''}</span>
                    {report.boomBust && <span className="font-bold tabular-nums text-[var(--text)]">Top-25% weeks {report.boomBust.boom} · bottom-25% weeks {report.boomBust.bust}</span>}
                  </>
                )} />
              </div>
              {(report.ranks || report.overallRanks) && <RankSwitchCard report={report} conf={conf} confTeams={confTeams} onPick={pickWeek} cmp={cmp} />}
              <WeeklyDivergingChart title={<span title="Expected is what that week's score would earn against every team">Luck each week</span>} getCmp={w => cmp?.weeks[w.week]?.luck ?? NaN} cmpName={cmp?.name} cmpShort={cmp?.short}
                hint={report.luck ? <><Abbr term="LP" /> earned {report.luck.wins.toFixed(1)} vs. {report.luck.expected.toFixed(1)} expected</> : null}
                weeks={weeks} getValue={w => w.lpEarned - w.lpExpected} unit={STANDINGS_PTS.short} posLabel="Lucky weeks" negLabel="Unlucky weeks" total={luckTotal} onPick={pickWeek} />
              {projWeeks.length > 0 && (
                <WeeklyDivergingChart title={<span title="Your score minus the pregame projection for the lineup you started">Vs. projections each week</span>} getCmp={w => cmp?.weeks[w.week]?.projDelta ?? NaN} cmpName={cmp?.name} cmpShort={cmp?.short}
                  hint={`Beat it in ${projWeeks.filter(w => w.score > w.projected).length} of ${projWeeks.length} weeks`}
                  weeks={weeks} getValue={w => (Number.isFinite(w.projected) ? w.score - w.projected : NaN)} unit="pts" posLabel="Beat projection" negLabel="Missed projection" total={projTotal} onPick={pickWeek}
                  below={(
                    <details className="mt-1 text-xs text-[var(--text2)]">
                      <summary className={`inline-flex min-h-10 cursor-pointer items-center ${TAP}`}>Scores vs. projections</summary>
                      <ul className="space-y-1">
                        {projWeeks.map(w => {
                          const d = w.score - w.projected;
                          return (
                            <li key={w.week} className="flex justify-between gap-2">
                              <button type="button" onClick={() => pickWeek(w.week)} className="text-left hover:underline">Week {w.week}: scored {w.score.toFixed(2)}, projected {w.projected.toFixed(2)}</button>
                              <span className={`font-bold tabular-nums ${d >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>{signed(d, 2)}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </details>
                  )} />
              )}
              <LineCompareChart title="Your score vs. your opponents and the league"
                hint={`${fmtRecord(report.inConfRecord)} in ${conf} · ${fmtRecord(report.crossRecord)} vs. ${conf === 'AFC' ? 'NFC' : 'AFC'}`}
                weeks={lineWeeks} series={lineSeries} onPick={pickWeek} />
              <div className={effWide ? 'xl:col-span-2' : ''}>
                <EfficiencyChart wide={effWide} cmp={cmp} weeks={weeks} onPick={pickWeek} misses={report.lineupMisses} perfectWeeks={report.perfectWeeks} avgLeft={report.avgLeft} seasonPct={report.sitStart?.pct}
                  leftTotal={report.sitStart?.left ?? null} worstWeek={report.sitStart?.worst || null} />
              </div>
            </div>
          </Section>

          <Section id="ms-players" title="Your players" hint="Points count only in weeks the player started for you">
            <div className="grid gap-3 lg:grid-cols-3">
              <PlayerList title="Scored the most for you" rows={report.topStarters.slice(0, 5)} empty="No starter points yet." them={themRows(cmp?.players?.top, p => `${p.points.toFixed(1)} pts`)}
                sub={p => `${p.starts} start${p.starts === 1 ? '' : 's'} · best game ${p.best.points.toFixed(2)} (Wk ${p.best.week})`} tone="var(--pos)"
                gamesOf={p => p.log.map(g => ({ label: `Week ${g.week}`, value: g.points.toFixed(2), onClick: () => pickWeek(g.week) }))} />
              <PlayerList title="Scored on your bench" rows={report.topBench} empty="Nothing notable sat on your bench." them={themRows(cmp?.players?.bench, p => `${p.points.toFixed(1)} pts`)}
                sub={p => `${p.weeks} week${p.weeks === 1 ? '' : 's'} on the bench · best ${p.best.points.toFixed(2)} (Wk ${p.best.week})`} tone="var(--neg)"
                gamesOf={p => p.log.map(g => ({ label: `Week ${g.week} (on your bench)`, value: g.points.toFixed(2), onClick: () => pickWeek(g.week) }))} />
              <div className={FRAME}>
                <CardHeader title="Points by position" />
                <ul className={`${BODY} space-y-2`}>
                  {report.byPosition.map(p => (
                    <li key={p.pos}>
                      <div className="flex justify-between text-sm"><span className="font-semibold text-[var(--text)]">{p.pos}</span><span className="tabular-nums text-[var(--text2)]">{p.points.toFixed(1)} <span className="text-[11px] text-[var(--muted)]">({Math.round(p.share * 100)}%)</span></span></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]"><div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${p.share * 100}%` }} /></div>
                      {cmp && Number.isFinite(cmp.byPos?.[p.pos]) && <ThemLine label={cmp.short} text={`${cmp.byPos[p.pos].toFixed(1)}${cmpPosTotal ? ` (${Math.round((cmp.byPos[p.pos] / cmpPosTotal) * 100)}%)` : ''}`} gap={signed(p.points - cmp.byPos[p.pos])} ahead={p.points > cmp.byPos[p.pos]} />}
                    </li>
                  ))}
                </ul>
              </div>
              <PlayerList title={<span title="Points below Sleeper's pregame projection, added up over the weeks you started him">Biggest busts vs. projections</span>} hint="2+ starts" them={themRows(cmp?.players?.busts, p => signed(p.deltaSum, 0))}
                rows={report.bustsVsProj} getValue={p => p.deltaSum} fmt={v => signed(v, 0)} empty="Nobody is far under their projections." toneOf={() => 'var(--neg)'}
                sub={p => `Worst game: ${p.worstDelta.points.toFixed(2)} vs ${p.worstDelta.projected.toFixed(2)} projected (Wk ${p.worstDelta.week}) · ${p.deltaStarts} starts`}
                gamesOf={p => p.deltaLog.map(g => ({ label: `Week ${g.week}: ${g.points.toFixed(2)} vs ${g.projected.toFixed(2)} projected`, value: signed(g.delta, 2), onClick: () => pickWeek(g.week) }))} />
              <PlayerList title={<span title="Points above Sleeper's pregame projection, added up over the weeks you started him">Biggest risers vs. projections</span>} hint="2+ starts" them={themRows(cmp?.players?.risers, p => signed(p.deltaSum, 0))}
                rows={report.risersVsProj} getValue={p => p.deltaSum} fmt={v => signed(v, 0)} empty="Nobody is far over their projections." toneOf={() => 'var(--pos)'}
                sub={p => `Best game: ${p.bestDelta.points.toFixed(2)} vs ${p.bestDelta.projected.toFixed(2)} projected (Wk ${p.bestDelta.week}) · ${p.deltaStarts} starts`}
                gamesOf={p => p.deltaLog.map(g => ({ label: `Week ${g.week}: ${g.points.toFixed(2)} vs ${g.projected.toFixed(2)} projected`, value: signed(g.delta, 2), onClick: () => pickWeek(g.week) }))} />
              <PlayerList title={<span title="Games his team played while he was on your roster and he didn't (injury, IR, suspension or inactive). Byes don't count.">Out the most games</span>} hint="Byes don't count"
                rows={report.mostMissed} getValue={p => p.missed.length} fmt={v => `${v}`} unit="games" empty={report.hasStats ? 'Nobody on your roster has missed a game.' : 'Loading games-played data…'} toneOf={() => 'var(--neg)'}
                sub={p => `Week${p.missed.length === 1 ? '' : 's'} ${p.missed.join(', ')}${p.startedMissed ? ` · you started him ${p.startedMissed} of those` : ''}${p.nowStatus ? ` · now listed ${p.nowStatus}` : ''}`} />
              <PlayerList title={<span title="Games out, plus games he played under half his usual snaps (hurt mid-game or a lost role). Snap counts are real; Sleeper doesn't label the injury.">Missed or left early</span>} hint="Out, or under half his snaps"
                rows={report.mostHurt} getValue={p => p.hurt} fmt={v => `${v}`} unit="games" empty={report.hasStats ? 'No player stands out.' : 'Loading snap-count data…'} toneOf={() => 'var(--live)'}
                sub={p => `${p.missed.length} out${p.limited.length ? ` · ${p.limited.length} limited (wk ${p.limited.join(', ')})` : ''}`} />
              <PlayerList title="Scored the most against you" rows={report.topAgainst} empty="No opposing lineup data yet." tone="var(--neg)"
                sub={p => `${p.games} game${p.games === 1 ? '' : 's'} against you · best ${p.best.points.toFixed(2)} (Wk ${p.best.week}, for ${who(p.best.opp, conf)})`}
                gamesOf={p => p.log.map(g => {
                  const oppConf = g.kind === 'In-conference' ? conf : (conf === 'AFC' ? 'NFC' : 'AFC');
                  return {
                    label: `Week ${g.week} · for ${who(g.opp, oppConf)} (${g.kind.toLowerCase()}) · you ${g.youScored.toFixed(2)}, they ${g.theyScored != null ? g.theyScored.toFixed(2) : '—'}`,
                    value: g.points.toFixed(2), onClick: () => pickWeek(g.week)
                  };
                })} />
            </div>
          </Section>

          <Section id="ms-stats" title="Starter stats" hint="Box-score stats from the weeks each player started for you">
            {!statsLoaded && !report.teamStats ? (
              <p className={`${CARD} text-center text-xs text-[var(--muted)]`}>Loading box-score stats…</p>
            ) : !report.teamStats ? (
              <p className={`${CARD} text-center text-xs text-[var(--muted)]`}>No box-score stats yet.</p>
            ) : (
              <div className="space-y-3">
                <TeamStatSheet stats={report.teamStats} ranks={report.statRanks} conf={conf} cmp={report.statCompare ? cmp : null} />
                <Collapsible title="Where your fantasy points came from" summary={withThem(explorerSummary || 'By scoring category and by player', themFantasy)}>
                  <FantasyBreakdown stats={report.teamStats} categories={report.scoringCategories} weights={report.scoringWeights} ranks={report.statRanks} conf={conf} sources={report.pointSources} onPickWeek={pickWeek} cmp={report.statCompare ? cmp : null} />
                </Collapsible>
                <Collapsible flush title="Starter grid" summary="QB, RB, WR and TE starters by position. Tap a header to sort.">
                <StarterStatGrid grid={report.statGrid} weights={report.scoringWeights} cmp={report.statCompare ? cmp : null} />
                </Collapsible>
                {report.kickerRows?.length > 0 && (
                  <Collapsible flush title="Kickers" summary="Field goals by distance, extra points and fantasy points. Scrolls sideways.">
                    <CmpStrip cmp={report.statCompare ? cmp : null} items={[
                      { label: 'Fantasy pts', key: 'pos.K.points', mine: report.teamStats.byPos?.K?.points, dec: 1 },
                      { label: 'FG made', key: 'kicking.fgm', mine: report.teamStats.kicking.fgm },
                      { label: 'Extra points', key: 'kicking.xpm', mine: report.teamStats.kicking.xpm }]} />
                    <KickerTable rows={report.kickerRows} weights={report.scoringWeights} />
                  </Collapsible>
                )}
                {report.defenseRows?.length > 0 && (
                  <Collapsible flush title="Team defenses" summary="Sacks, takeaways, points allowed and fantasy points. Scrolls sideways.">
                    <CmpStrip cmp={report.statCompare ? cmp : null} items={[
                      { label: 'Fantasy pts', key: 'pos.DEF.points', mine: report.teamStats.byPos?.DEF?.points, dec: 1 },
                      { label: 'Sacks', key: 'defense.sacks', mine: report.teamStats.defense.sacks },
                      { label: 'Takeaways', key: 'defense.takeaways', mine: report.teamStats.defense.takeaways },
                      { label: 'Pts allowed / game', key: 'defense.ptsAllowedPerGame', mine: report.teamStats.defense.ptsAllowedPerGame, dec: 1, low: true }]} />
                    <DefenseTable rows={report.defenseRows} weights={report.scoringWeights} />
                  </Collapsible>
                )}
              </div>
            )}
          </Section>

          {report.myPicks.length > 0 && (
            <Collapsible id="ms-draft" title="Draft review" summary={withThem(draftSummary, themDraft)}>
              <DraftReview picks={report.myPicks} />
            </Collapsible>
          )}

          <Section id="ms-moves" title="Moves">
          <div className="space-y-3">
          {report.tradeList.length > 0 && (
            <Collapsible title="Your trades" summary={withThem(tradesSummary, themTrades)}>
              <p className={HINT}>Graded like the Fleece Meter: points over replacement at the same position, in weeks the new team started him.</p>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--muted)]">
                <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-[var(--accent)]" />started for new team</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-[var(--muted)]" />benched / elsewhere</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-[var(--border2)] opacity-60" />before the trade</span>
              </div>
              {report.tradeList.map(tr => <TradeCard key={tr.id} trade={tr} />)}
            </Collapsible>
          )}

          <Collapsible flush title="Waiver wire & drops" summary={withThem(waiverSummary, themWaiver)}>
            <WaiverLog log={report.moveLog} />
          </Collapsible>

          {report.dramaPlayers.length > 0 && (
            <Collapsible title="Drama on your roster" summary={withThem(dramaSummary || 'Real-life headlines around your players', themDrama && `drama ${themDrama}`)}>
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
              <p className={HINT}>Tap a source to read it.</p>
            </Collapsible>
          )}
          </div>
          </Section>

          <Collapsible flush id="ms-h2h" title="Head to head" summary={h2hSummary}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
                <thead className="bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)]">
                  <tr><th>Opponent</th><th>Record</th><th className="text-right">Avg margin</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/70">
                  {report.headToHead.map(o => (
                    <tr key={o.manager}>
                      <td>{cmp?.kind === 'manager' && o.manager === target && <CmpDot />}<Who manager={o.manager} conf={o.conf} showLogo className="font-semibold" /></td>
                      <td className="font-bold tabular-nums">{fmtRecord(o)}</td>
                      <td className={`text-right tabular-nums font-semibold ${o.margin >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>{signed(o.margin / o.games, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Collapsible>
        </>
      )}
    </div>
  );
}
