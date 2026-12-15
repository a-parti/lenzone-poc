import React, { useMemo, useRef, useState } from 'react';
import { useNameDisplay } from '../context/NameDisplayContext';
import { useTeamLogo } from '../context/TeamLogoContext';
import { FunCard, DivergingMeterBody, LuckMeter, SeasonBoomOrBustMeter, WaiverWireMeter, FleeceMeter, ConfTag } from './FunVisuals';
import { Segmented } from './ui';
import ExportControls from './ExportControls';
import useElementPngExport from '../hooks/useElementPngExport';
import { weekTeamResults } from '../lib/funStats';
import { buildPostseasonSeeds } from '../lib/statsMath';
import { HIGH_SCORE_PRIZES } from '../lib/highScorePrizes';
import { computeAwards } from '../lib/seasonAwards';

// Season Summary: the regular season in graphs, league-wide or for one conference. Every number is
// computed from the real Sleeper data the rest of the site already loads. Nothing is estimated or
// made up; with no data yet a card says so. Each graph is its own component so other pages
// (My Season) can reuse it.

export const CLOSE_GAME_MARGIN = 10; // a "close" game is decided by fewer than this many points
const confColor = (conf) => (conf === 'AFC' ? 'var(--afc)' : 'var(--nfc)');
const short = (name, n = 14) => (name && name.length > n ? `${name.slice(0, n - 1)}…` : name);
const empty = (text) => <p className="py-6 text-center text-sm text-[var(--muted)]">{text}</p>;
const colorOf = (hexColorMap, manager, conf) => hexColorMap?.[manager] || confColor(conf);

// A team picture on a chart, ringed in the team's own colour. Positioned over the SVG with
// percentages of the plot box, so it lines up at any size (and exports like any other <img>).
function LogoDot({ manager, conf, x, y, W, H, size = 24, mine = false, color, title, dim = false }) {
  const logo = useTeamLogo(manager);
  const [failed, setFailed] = useState(false);
  const ring = color || confColor(conf);
  const px = mine ? size + 8 : size;
  return (
    <span title={title} style={{
      position: 'absolute', left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: px, height: px,
      transform: 'translate(-50%,-50%)', borderRadius: '9999px', border: `${mine ? 3 : 2}px solid ${ring}`, background: ring,
      overflow: 'hidden', opacity: dim ? 0.4 : 1, zIndex: mine ? 3 : 1,
      boxShadow: mine ? `0 0 0 2px var(--surface), 0 0 10px 2px ${ring}` : '0 0 0 1px var(--surface)'
    }}>
      {logo && !failed && <img src={logo} alt="" loading="eager" onError={() => setFailed(true)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
    </span>
  );
}
function PlotBox({ W, H, label, svg, children, minWidth }) {
  return (
    <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}`, ...(minWidth ? { minWidth } : {}) }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" role="img" aria-label={label}>{svg}</svg>
      {children}
    </div>
  );
}

function ConfLegend() {
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-[var(--text2)]">
      <span>Ring colour = the team's own colour. Hover a dot for the name and numbers.</span>
    </div>
  );
}

// ---- 1. Points for vs. points against ----------------------------------------------------------
export function PfPaScatter({ rows, highlight = null, hexColorMap = null }) {
  const { displayName } = useNameDisplay();
  const pa = (r) => r.paWeighted ?? r.pa;
  const pts = (rows || []).filter(r => Number.isFinite(r.pf) && Number.isFinite(pa(r)) && r.pf > 0);
  if (!pts.length) return <FunCard chartId="pf-vs-pa" title="Points For vs. Points Against" subtitle="No completed weeks yet.">{null}</FunCard>;
  const W = 640, H = 420, L = 56, R = 20, T = 16, B = 48;
  const all = pts.flatMap(r => [r.pf, pa(r)]);
  const lo = Math.floor(Math.min(...all) / 100) * 100 - 100, hi = Math.ceil(Math.max(...all) / 100) * 100 + 100;
  const x = (v) => L + ((v - lo) / (hi - lo)) * (W - L - R);
  // Fewer points against is better, so the axis runs upward: top-right = scores a lot, faces little.
  const y = (v) => T + ((v - lo) / (hi - lo)) * (H - T - B);
  const ticks = [];
  for (let v = Math.ceil(lo / 200) * 200; v <= hi; v += 200) ticks.push(v);
  return (
    <FunCard chartId="pf-vs-pa" title="Points For vs. Points Against"
      subtitle="Each picture is a team. Further right = scored more. Higher = opponents scored less (weighted like the scoring). Top-right is dominant; bottom-left is struggling. Teams above the dashed line scored more than they allowed.">
      <PlotBox W={W} H={H} label="Points for versus points against, one picture per team" svg={<>
        {ticks.map(v => (
          <g key={v}>
            <line x1={x(v)} x2={x(v)} y1={T} y2={H - B} stroke="var(--border)" strokeDasharray="2 4" />
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray="2 4" />
            <text x={x(v)} y={H - B + 16} textAnchor="middle" fontSize="11" fill="var(--muted)">{v}</text>
            <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{v}</text>
          </g>
        ))}
        <line x1={x(lo)} y1={y(lo)} x2={x(hi)} y2={y(hi)} stroke="var(--border2)" strokeDasharray="6 4" />
        <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--text2)">Points scored (season total) →</text>
        <text transform={`translate(14 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--text2)">Points against (fewer allowed is higher ↑)</text>
      </>}>
        {pts.map(r => (
          <LogoDot key={`${r.conf}:${r.manager}`} manager={r.manager} conf={r.conf} x={x(r.pf)} y={y(pa(r))} W={W} H={H} size={34}
            color={colorOf(hexColorMap, r.manager, r.conf)} mine={highlight === r.manager}
            title={`${displayName(r.manager, r.conf)}: ${r.pf.toFixed(1)} PF, ${pa(r).toFixed(1)} PA`} />
        ))}
      </PlotBox>
      <ConfLegend />
    </FunCard>
  );
}

// ---- 2. Close-game record -----------------------------------------------------------------------
export function closeGameRecords({ latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers }) {
  const rec = {};
  for (let w = 1; w <= latestCompletedWeek; w++) {
    weekTeamResults(w, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers).forEach(r => {
      const key = `${r.conf}:${r.manager}`;
      const t = rec[key] || (rec[key] = { manager: r.manager, conf: r.conf, wins: 0, losses: 0 });
      [r.intraOppScore, r.crossOppScore].forEach(opp => {
        if (opp == null) return;
        const d = r.score - opp;
        if (d === 0 || Math.abs(d) >= CLOSE_GAME_MARGIN) return;
        if (d > 0) t.wins += 1; else t.losses += 1;
      });
    });
  }
  return Object.values(rec);
}
export function CloseGames({ records, highlight = null }) {
  const { displayName } = useNameDisplay();
  const items = (records || []).map(r => ({
    manager: r.manager, conf: r.conf, value: r.wins - r.losses,
    detail: `${r.wins}-${r.losses} in close games`,
    title: `${displayName(r.manager, r.conf)}: ${r.wins} wins and ${r.losses} losses in games decided by under ${CLOSE_GAME_MARGIN} points`
  })).sort((a, b) => b.value - a.value);
  return (
    <FunCard chartId="close-games" title="Close Games"
      subtitle={`Wins minus losses in games decided by under ${CLOSE_GAME_MARGIN} points. Counts both of a team's games each week. Right = wins the nail-biters, left = loses them.`}>
      <DivergingMeterBody items={items} posLabel="Wins the close ones" negLabel="Loses the close ones" digits={0} unit="net" emptyText="No completed weeks yet." highlight={highlight} />
    </FunCard>
  );
}

// ---- 4. Points left on the bench ----------------------------------------------------------------
export function BenchPoints({ benchByWeek, standings, highlight = null, scope = 'ALL' }) {
  const { displayName } = useNameDisplay();
  const items = useMemo(() => {
    const totals = {};
    Object.values(benchByWeek || {}).forEach(week => Object.entries(week).forEach(([key, v]) => {
      if (scope !== 'ALL' && !key.startsWith(`${scope}:`)) return;
      totals[key] = (totals[key] || 0) + v;
    }));
    const keys = Object.keys(totals);
    if (!keys.length) return [];
    const avg = keys.reduce((s, k) => s + totals[k], 0) / keys.length;
    const byKey = new Map((standings || []).map(s => [`${s.conf}:${s.manager}`, s]));
    return keys.map(k => {
      const st = byKey.get(k);
      const [conf, ...rest] = k.split(':');
      const manager = st?.manager ?? rest.join(':');
      return { manager, conf, value: avg - totals[k], detail: `${totals[k].toFixed(0)} pts left on bench`,
        title: `${displayName(manager, conf)}: ${totals[k].toFixed(1)} points left on the bench vs. an average of ${avg.toFixed(1)}` };
    }).sort((a, b) => b.value - a.value);
  }, [benchByWeek, standings, displayName, scope]);
  return (
    <FunCard chartId="bench-points" title="Points Left on the Bench"
      subtitle="Each week: the best lineup you could have set minus the lineup you did set, added up over the season. Bar = how you compare with the average. Right = sharper lineups, left = more points wasted.">
      <DivergingMeterBody items={items} posLabel="Sharper than average" negLabel="Left more on the bench" digits={0} unit="pts" emptyText="Waiting on player data." highlight={highlight} />
    </FunCard>
  );
}

// ---- 5. Rank race -------------------------------------------------------------------------------
function RankPanel({ conf, history, latestCompletedWeek, highlight, hexColorMap }) {
  const { displayName } = useNameDisplay();
  const [hot, setHot] = useState(null);
  const teams = Object.entries(history || {}).map(([manager, pts]) => ({ manager, pts: pts.filter(p => p.week >= 1) })).filter(t => t.pts.length);
  if (!teams.length) return null;
  const n = teams.length, weeks = latestCompletedWeek;
  const W = 640, H = 90 + n * 30, L = 36, R = 170, T = 34;
  const x = (w) => L + ((w - 1) / Math.max(1, weeks - 1)) * (W - L - R);
  const y = (r) => T + (r - 1) * ((H - T - 20) / Math.max(1, n - 1));
  const final = (t) => t.pts[t.pts.length - 1].rank;
  // Only dim a panel when the highlighted team is actually in it.
  const active = hot ?? (teams.some(t => t.manager === highlight) ? highlight : null);
  return (
    <div className="overflow-x-auto">
      <p className="mb-1 text-sm font-extrabold" style={{ color: confColor(conf) }}>{conf}</p>
      <PlotBox W={W} H={H} minWidth={560} label={`${conf} conference rank by week`} svg={<>
        {Array.from({ length: weeks }, (_, i) => i + 1).map(w => (
          <g key={w}>
            <line x1={x(w)} x2={x(w)} y1={T - 8} y2={H - 20} stroke="var(--border)" strokeDasharray="2 4" />
            <text x={x(w)} y={T - 14} textAnchor="middle" fontSize="10" fill="var(--muted)">{w}</text>
          </g>
        ))}
        {teams.map(t => {
          const on = active === t.manager, dim = active && !on;
          const color = colorOf(hexColorMap, t.manager, conf);
          const d = t.pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.week)} ${y(p.rank)}`).join(' ');
          return (
            <g key={t.manager} opacity={dim ? 0.3 : 1}>
              <path d={d} fill="none" stroke={color} strokeWidth={on ? 4 : 2.5} strokeLinejoin="round" strokeLinecap="round" opacity={on ? 1 : 0.8} />
              <text x={W - R + 22} y={y(final(t)) + 4} fontSize="11" fontWeight={on ? 800 : 600} fill="var(--text)">{final(t)}. {short(displayName(t.manager, conf), 16)}</text>
            </g>
          );
        })}
      </>}>
        {teams.map(t => {
          const on = active === t.manager, dim = active && !on;
          return (
            <span key={t.manager} onMouseEnter={() => setHot(t.manager)} onMouseLeave={() => setHot(null)}>
              <LogoDot manager={t.manager} conf={conf} x={x(weeks)} y={y(final(t))} W={W} H={H} size={20} dim={dim} mine={on && highlight === t.manager}
                color={colorOf(hexColorMap, t.manager, conf)}
                title={`${displayName(t.manager, conf)}: ${t.pts.map(p => `Wk ${p.week} #${p.rank}`).join(', ')}`} />
            </span>
          );
        })}
      </PlotBox>
    </div>
  );
}
export function RankRace({ history, latestCompletedWeek, highlight = null, hexColorMap = null, scope = 'ALL' }) {
  if (!history || latestCompletedWeek < 2) return <FunCard chartId="rank-race" title="Rank Race" subtitle="Needs at least two completed weeks.">{null}</FunCard>;
  return (
    <FunCard chartId="rank-race" title="Rank Race"
      subtitle="Each team's conference rank after every week (1 = top), in the team's own colour, with its picture at the finish. Follow a line to see who climbed and who collapsed. Hover a picture to isolate that team.">
      <div className="space-y-4">
        {scope !== 'AFC' && <RankPanel conf="NFC" history={history.nfc} latestCompletedWeek={latestCompletedWeek} highlight={highlight} hexColorMap={hexColorMap} />}
        {scope !== 'NFC' && <RankPanel conf="AFC" history={history.afc} latestCompletedWeek={latestCompletedWeek} highlight={highlight} hexColorMap={hexColorMap} />}
      </div>
    </FunCard>
  );
}

// ---- 7 & 8. Draft position / roster moves vs. final rank ---------------------------------------
function ConfScatter({ conf, rows, xOf, xLabel, diagonal, highlight, hexColorMap }) {
  const { displayName } = useNameDisplay();
  const pts = rows.filter(r => r.conf === conf && xOf(r) != null && Number.isFinite(r.rank));
  if (!pts.length) return null;
  const n = Math.max(...pts.map(r => r.rank), 12);
  const xs = pts.map(xOf);
  const xMin = diagonal ? 1 : 0;
  const xMax = diagonal ? Math.max(n, ...xs) : Math.ceil((Math.max(...xs) + 2) / 10) * 10;
  const W = 520, H = 400, L = 46, R = 22, T = 18, B = 46;
  const x = (v) => L + ((v - xMin) / Math.max(1, xMax - xMin)) * (W - L - R);
  const y = (v) => T + ((v - 1) / Math.max(1, n - 1)) * (H - T - B);
  const xTicks = diagonal ? Array.from({ length: n }, (_, i) => i + 1) : Array.from({ length: xMax / 10 + 1 }, (_, i) => i * 10);
  return (
    <div>
      <p className="mb-1 text-sm font-extrabold" style={{ color: confColor(conf) }}>{conf}</p>
      <PlotBox W={W} H={H} label={`${conf}: ${xLabel} versus final rank`} svg={<>
        {Array.from({ length: n }, (_, i) => i + 1).map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray="2 4" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{v}</text>
          </g>
        ))}
        {xTicks.map(v => <text key={v} x={x(v)} y={H - B + 16} textAnchor="middle" fontSize="11" fill="var(--muted)">{v}</text>)}
        {diagonal && <line x1={x(1)} y1={y(1)} x2={x(n)} y2={y(n)} stroke="var(--border2)" strokeDasharray="6 4" />}
        <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--text2)">{xLabel}</text>
        <text transform={`translate(12 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--text2)">Final rank (1 = best)</text>
      </>}>
        {pts.map(r => (
          <LogoDot key={r.manager} manager={r.manager} conf={conf} x={x(xOf(r))} y={y(r.rank)} W={W} H={H} size={34}
            color={colorOf(hexColorMap, r.manager, conf)} mine={highlight === r.manager}
            title={`${displayName(r.manager, conf)}: ${xLabel.replace(/ →$/, '')} ${xOf(r)}, finished #${r.rank}`} />
        ))}
      </PlotBox>
    </div>
  );
}
function PanelGrid({ rows, scope, ...rest }) {
  const both = scope === 'ALL';
  return (
    <div className={both ? 'grid gap-4 md:grid-cols-2' : 'mx-auto max-w-2xl'}>
      {scope !== 'AFC' && <ConfScatter conf="NFC" rows={rows} {...rest} />}
      {scope !== 'NFC' && <ConfScatter conf="AFC" rows={rows} {...rest} />}
    </div>
  );
}
export function DraftVsFinish({ standings, highlight = null, hexColorMap = null, scope = 'ALL' }) {
  const rows = standings || [];
  return (
    <FunCard chartId="draft-vs-finish" title="Draft Position vs. Finish"
      subtitle="Where each team picked in its conference draft (left = early pick) against where it finished. Teams above the dashed line finished better than they drafted; below it, worse.">
      {rows.some(r => r.draft != null)
        ? <PanelGrid rows={rows} scope={scope} xOf={r => r.draft} xLabel="Draft pick →" diagonal highlight={highlight} hexColorMap={hexColorMap} />
        : empty('No draft data yet.')}
    </FunCard>
  );
}
export function MovesVsFinish({ standings, highlight = null, hexColorMap = null, scope = 'ALL' }) {
  const rows = standings || [];
  return (
    <FunCard chartId="moves-vs-finish" title="Roster Moves vs. Finish"
      subtitle="Waiver claims, free-agent adds, drops and trades (a drop and add in one week count as one) against final rank. Teams toward the top-right were busy and finished high.">
      {rows.length
        ? <PanelGrid rows={rows} scope={scope} xOf={r => r.moves ?? 0} xLabel="Roster moves →" highlight={highlight} hexColorMap={hexColorMap} />
        : empty('No standings yet.')}
    </FunCard>
  );
}

// ---- Season superlatives ------------------------------------------------------------------------
// Real single-game records for the chosen scope, from posted weekly scores only.
export function seasonSuperlatives({ latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, scope }) {
  const games = [];
  for (let w = 1; w <= latestCompletedWeek; w++) {
    weekTeamResults(w, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers).forEach(r => {
      if (scope !== 'ALL' && r.conf !== scope) return;
      games.push({ week: w, manager: r.manager, conf: r.conf, score: r.score, opps: [r.intraOppScore, r.crossOppScore].filter(v => v != null) });
    });
  }
  if (!games.length) return [];
  const pick = (arr, cmp) => arr.reduce((best, g) => (best == null || cmp(g, best) ? g : best), null);
  const wins = games.flatMap(g => g.opps.map(o => ({ ...g, margin: g.score - o }))).filter(g => g.margin > 0);
  const out = [];
  const hi = pick(games, (a, b) => a.score > b.score);
  const lo = pick(games, (a, b) => a.score < b.score);
  const blowout = pick(wins, (a, b) => a.margin > b.margin);
  const close = pick(wins, (a, b) => a.margin < b.margin);
  if (hi) out.push({ key: 'hi', label: 'Highest score', g: hi, value: hi.score.toFixed(1), note: `Week ${hi.week}` });
  if (lo) out.push({ key: 'lo', label: 'Lowest score', g: lo, value: lo.score.toFixed(1), note: `Week ${lo.week}` });
  if (blowout) out.push({ key: 'blow', label: 'Biggest win', g: blowout, value: `+${blowout.margin.toFixed(1)}`, note: `Week ${blowout.week}` });
  if (close) out.push({ key: 'close', label: 'Closest win', g: close, value: `+${close.margin.toFixed(2)}`, note: `Week ${close.week}` });
  return out;
}
export function Superlatives({ items, hexColorMap = null }) {
  const { displayName } = useNameDisplay();
  return (
    <FunCard chartId="season-superlatives" title="Season Records" subtitle="The single-game extremes of the regular season, from real posted scores.">
      {items.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(it => <Tile key={it.key} it={it} name={displayName(it.g.manager, it.g.conf)} color={colorOf(hexColorMap, it.g.manager, it.g.conf)} />)}
        </div>
      ) : empty('No completed weeks yet.')}
    </FunCard>
  );
}
function Tile({ it, name, color }) {
  const logo = useTeamLogo(it.g.manager);
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface2)]/50 p-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">{it.label}</p>
      <p className="mt-0.5 text-2xl font-black tabular-nums text-[var(--text)]">{it.value}</p>
      <div className="mt-1 flex items-center gap-2">
        {logo ? <img src={logo} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" style={{ boxShadow: `0 0 0 2px ${color}` }} /> : <span className="h-6 w-6 shrink-0 rounded-full" style={{ background: color }} />}
        <span className="min-w-0 truncate text-sm font-semibold text-[var(--text)]">{name}</span>
      </div>
      <p className="text-xs text-[var(--text2)]">{it.note}</p>
    </div>
  );
}

// ---- Small team cell used by the tables below ----------------------------------------------------
function TeamBit({ manager, conf, size = 22, color, name, strong = false }) {
  const logo = useTeamLogo(manager);
  const ring = color || confColor(conf);
  return (
    <span className="flex min-w-0 items-center gap-2">
      {logo
        ? <img src={logo} alt="" loading="eager" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size, boxShadow: `0 0 0 2px ${ring}` }} />
        : <span className="shrink-0 rounded-full" style={{ width: size, height: size, background: ring }} />}
      {name != null && <span className={`min-w-0 truncate text-sm ${strong ? 'font-extrabold' : 'font-semibold'} text-[var(--text)]`}>{name}</span>}
    </span>
  );
}

// ---- Playoff seeds ------------------------------------------------------------------------------
const SEED_STATUS = {
  BYE: ['Bye', 'text-[var(--pos)]'], PLAYOFF: ['Playoff', 'text-[var(--accent)]'],
  WILDCARD: ['Wild card', 'text-[var(--live)]'], TOILET_BOWL: ['Toilet Bowl', 'text-[var(--muted)]']
};
export function PlayoffSeeds({ rows, scope = 'ALL', highlight = null, hexColorMap = null, latestCompletedWeek }) {
  const { displayName } = useNameDisplay();
  const confs = ['NFC', 'AFC'].filter(c => scope === 'ALL' || scope === c);
  return (
    <FunCard chartId="playoff-seeds" title="Playoff Seeds"
      subtitle={`Seeds from the standings through Week ${latestCompletedWeek}: top seeds by League Points, then the wild card, then the Toilet Bowl.`}>
      <div className={`grid gap-4 ${confs.length > 1 ? 'md:grid-cols-2' : ''}`}>
        {confs.map(conf => {
          const seeds = buildPostseasonSeeds((rows || []).filter(r => r.conf === conf), conf);
          if (!seeds.length) return null;
          return (
            <div key={conf}>
              <p className="mb-1 text-sm font-extrabold" style={{ color: confColor(conf) }}>{conf}</p>
              <ul className="divide-y divide-[var(--border2)]">
                {seeds.map(t => {
                  const [label, tone] = SEED_STATUS[t.status] || SEED_STATUS.TOILET_BOWL;
                  const mine = highlight === t.manager;
                  return (
                    <li key={t.manager} data-my-team={mine ? 'true' : undefined} className={`grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 py-1.5 ${mine ? 'bg-[var(--accent)]/10' : ''}`}>
                      <span className="text-sm font-black tabular-nums text-[var(--text2)]">{t.seed}</span>
                      <TeamBit manager={t.manager} conf={conf} color={colorOf(hexColorMap, t.manager, conf)} name={displayName(t.manager, conf)} strong={mine} />
                      <span className="text-right leading-tight">
                        <span className={`block text-xs font-bold ${tone}`}>{label}</span>
                        <span className="block text-[11px] tabular-nums text-[var(--muted)]">{t.overallRecord} · {Number(t.totalPts).toFixed(1)} LP · {Number(t.pf).toFixed(0)} PF</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </FunCard>
  );
}

// ---- Weekly high scores -------------------------------------------------------------------------
// The top score of each completed week (real posted scores). The prize choice comes from the
// commissioner's prize log, and is shown only when the log's winner is that same team; if the log
// names someone else for a week, it says so instead of guessing which is right.
export function weeklyHighScores({ latestCompletedWeek, afcSeason, nfcSeason, scope }) {
  const out = [];
  for (let w = 1; w <= latestCompletedWeek; w++) {
    let best = null;
    [['AFC', afcSeason], ['NFC', nfcSeason]].forEach(([conf, season]) => {
      if (scope !== 'ALL' && scope !== conf) return;
      Object.entries(season?.scoreByWeek?.[w] || {}).forEach(([manager, score]) => {
        if (score > 0 && (!best || score > best.score)) best = { week: w, manager, conf, score };
      });
    });
    if (best) out.push(best);
  }
  return out;
}
export function WeeklyHighScores({ items, scope, afcData, nfcData, hexColorMap = null, highlight = null }) {
  const { displayName } = useNameDisplay();
  const ownerKey = (g) => {
    const id = (g.conf === 'AFC' ? afcData : nfcData)?.ownerIdMap?.[g.manager];
    return id != null ? `${g.conf}:${id}` : null;
  };
  return (
    <FunCard chartId="weekly-high-scores" title="Weekly High Scores"
      subtitle={scope === 'ALL' ? 'The top score of each week across both conferences, with the prize that week\'s winner picked.' : `The top ${scope} score of each week. Prizes are awarded league-wide, so one shows only where that team also had the league's top score.`}>
      {items.length ? (
        <ul className="divide-y divide-[var(--border2)]">
          {items.map(g => {
            const prize = HIGH_SCORE_PRIZES[g.week];
            const matches = prize && ownerKey(g) === prize.owner;
            const mine = highlight === g.manager;
            return (
              <li key={g.week} data-my-team={mine ? 'true' : undefined} className={`grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-x-3 py-1.5 ${mine ? 'bg-[var(--accent)]/10' : ''}`}>
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">Wk {g.week}</span>
                <span className="flex min-w-0 items-center gap-2">
                  <TeamBit manager={g.manager} conf={g.conf} color={colorOf(hexColorMap, g.manager, g.conf)} name={displayName(g.manager, g.conf)} strong={mine} />
                  <ConfTag conf={g.conf} />
                </span>
                <span className="text-right leading-tight">
                  <span className="block text-sm font-black tabular-nums text-[var(--text)]">{g.score.toFixed(1)}</span>
                  {matches && <span className="block text-[11px] font-semibold text-[var(--text2)]">{prize.choice === 'wine' ? '🍷 Wine' : '💵 $15'}</span>}
                  {prize && !matches && scope === 'ALL' && <span className="block text-[11px] text-[var(--neg)]" title="The prize log's winner for this week differs from the top score in the Sleeper data">Log lists {prize.winner}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      ) : empty('No completed weeks yet.')}
    </FunCard>
  );
}

// ---- Head to head (within a conference) ----------------------------------------------------------
export function headToHead(season, managers, latestCompletedWeek) {
  const res = {};
  managers.forEach(m => { res[m] = {}; });
  for (let w = 1; w <= latestCompletedWeek; w++) {
    (season?.scheduleByWeek?.[w] || []).forEach(([a, b]) => {
      const sa = season.scoreByWeek?.[w]?.[a], sb = season.scoreByWeek?.[w]?.[b];
      if (!(sa > 0 || sb > 0) || !res[a] || !res[b]) return;
      const rec = (m, o, win) => { const c = res[m][o] || (res[m][o] = { w: 0, l: 0, t: 0, games: [] }); if (win === 1) c.w += 1; else if (win === 0) c.l += 1; else c.t += 1; };
      rec(a, b, sa > sb ? 1 : sa < sb ? 0 : 0.5); rec(b, a, sb > sa ? 1 : sb < sa ? 0 : 0.5);
      res[a][b].games.push(`Wk ${w}: ${sa.toFixed(1)}–${sb.toFixed(1)}`); res[b][a].games.push(`Wk ${w}: ${sb.toFixed(1)}–${sa.toFixed(1)}`);
    });
  }
  return res;
}
function H2HMatrix({ conf, season, rows, latestCompletedWeek, highlight, hexColorMap }) {
  const { displayName } = useNameDisplay();
  const order = rows.filter(r => r.conf === conf).sort((a, b) => a.rank - b.rank).map(r => r.manager);
  const data = useMemo(() => headToHead(season, order, latestCompletedWeek), [season, order.join('|'), latestCompletedWeek]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!order.length) return null;
  return (
    <div className="overflow-x-auto">
      <p className="mb-1 text-sm font-extrabold" style={{ color: confColor(conf) }}>{conf} <span className="text-xs font-semibold text-[var(--muted)]">· rows in standings order, each cell is that row's record against the column's team</span></p>
      <table className="border-separate border-spacing-0.5 text-center text-[11px]">
        <thead>
          <tr>
            <th />
            {order.map(o => <th key={o} className="p-0.5 font-normal" title={displayName(o, conf)}><div className="flex justify-center"><TeamBit manager={o} conf={conf} size={22} color={colorOf(hexColorMap, o, conf)} /></div></th>)}
          </tr>
        </thead>
        <tbody>
          {order.map(m => (
            <tr key={m} data-my-team={highlight === m ? 'true' : undefined}>
              <th className="min-w-[8.5rem] max-w-[11rem] pr-2 text-left font-normal"><TeamBit manager={m} conf={conf} size={20} color={colorOf(hexColorMap, m, conf)} name={displayName(m, conf)} strong={highlight === m} /></th>
              {order.map(o => {
                if (o === m) return <td key={o} className="h-7 w-9 rounded bg-[var(--surface2)]/40" />;
                const c = data[m]?.[o];
                if (!c) return <td key={o} className="h-7 w-9 rounded bg-[var(--surface2)]/20 text-[var(--muted)]">–</td>;
                const net = c.w + c.t / 2 - (c.l + c.t / 2);
                const bg = net > 0 ? 'color-mix(in srgb, var(--pos) 35%, transparent)' : net < 0 ? 'color-mix(in srgb, var(--neg) 35%, transparent)' : 'color-mix(in srgb, var(--muted) 25%, transparent)';
                return <td key={o} className="h-7 w-9 rounded font-bold tabular-nums text-[var(--text)]" style={{ background: bg }} title={`${displayName(m, conf)} vs ${displayName(o, conf)}: ${c.games.join(', ')}`}>{c.w}-{c.l}{c.t ? `-${c.t}` : ''}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function HeadToHead({ afcSeason, nfcSeason, rows, latestCompletedWeek, scope = 'ALL', highlight = null, hexColorMap = null }) {
  return (
    <FunCard chartId="head-to-head" title="Head to Head"
      subtitle="Every in-conference matchup this season. Green = the row team won it, red = lost it, grey = split. Teams that haven't met show a dash. Hover a cell for the scores.">
      <div className="space-y-4">
        {scope !== 'AFC' && <H2HMatrix conf="NFC" season={nfcSeason} rows={rows} latestCompletedWeek={latestCompletedWeek} highlight={highlight} hexColorMap={hexColorMap} />}
        {scope !== 'NFC' && <H2HMatrix conf="AFC" season={afcSeason} rows={rows} latestCompletedWeek={latestCompletedWeek} highlight={highlight} hexColorMap={hexColorMap} />}
      </div>
    </FunCard>
  );
}

// ---- Season awards ------------------------------------------------------------------------------
// Every fun award, with the winner and the next two places for the chosen scope. A tie at the top is
// shown as "+N tied" rather than picking one at random.
// One award as a card that can be exported on its own (the share button), e.g. for the group chat.
function AwardCard({ a, ranking, tied, highlight, hexColorMap }) {
  const { displayName } = useNameDisplay();
  const ref = useRef(null);
  const imageExport = useElementPngExport(ref, `lenzone-award-${a.id}`, { minWidth: 460 });
  const win = ranking[0];
  const mine = highlight === win.manager;
  return (
    <div ref={ref} data-mode={imageExport.exportTheme} data-scheme={imageExport.scheme} data-my-team={mine ? 'true' : undefined}
      className={`relative rounded-xl border border-[var(--border)] p-3 ${mine ? 'bg-[var(--accent)]/10' : 'bg-[var(--surface2)]/40'}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">{a.title}</p>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="text-xl leading-none">{a.emoji}</span>
          <ExportControls theme={imageExport.exportTheme} onThemeChange={imageExport.setExportTheme} onCopy={imageExport.copyPng} onDownload={imageExport.downloadPng}
            exporting={imageExport.exporting} copyState={imageExport.copyState} downloadState={imageExport.downloadState} label="Share" />
        </span>
      </div>
      <div className="mt-1.5"><TeamBit manager={win.manager} conf={win.conf} size={28} color={colorOf(hexColorMap, win.manager, win.conf)} name={displayName(win.manager, win.conf)} strong /></div>
      <p className="mt-1 text-sm font-black tabular-nums text-[var(--text)]">{win.display}{tied > 1 ? <span className="ml-1.5 text-[11px] font-semibold text-[var(--muted)]">+{tied - 1} tied</span> : null}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-[var(--muted)]">{a.blurb}</p>
      {ranking.length > 2 && !a.manual && (
        <ol className="mt-2 space-y-0.5 border-t border-[var(--border)] pt-1.5 text-[11px] text-[var(--text2)]">
          {ranking.slice(1, 3).map((r, i) => (
            <li key={`${r.conf}:${r.manager}`} className="flex items-center justify-between gap-2" style={highlight === r.manager ? { fontWeight: 800 } : undefined}>
              <span className="flex min-w-0 items-center gap-1.5"><span className="w-3 shrink-0 text-[var(--muted)]">{i + 2}</span><TeamBit manager={r.manager} conf={r.conf} size={16} color={colorOf(hexColorMap, r.manager, r.conf)} name={displayName(r.manager, r.conf)} /></span>
              <span className="shrink-0 tabular-nums">{r.display}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
export function AwardsBoard({ awards, scope = 'ALL', highlight = null, hexColorMap = null }) {
  const cards = awards.map(a => {
    const ranking = scope === 'ALL' ? a.ranking : a.ranking.filter(r => r.conf === scope);
    if ((a.manual || a.single) ? ranking.length < 1 : ranking.length < 2) return null;
    const tied = (a.manual || a.single) ? 1 : ranking.filter(r => r.display === ranking[0].display).length;
    return { a, ranking, tied };
  }).filter(Boolean);
  return (
    <FunCard chartId="season-awards" title="Season Awards"
      subtitle={`${cards.length} awards, all computed from real results${scope === 'ALL' ? ' across the whole league' : ` within the ${scope}`} (plus the commissioner's picks). Runners-up underneath. Tap Share on any card for its own image.`}>
      {cards.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map(c => <AwardCard key={c.a.id} {...c} highlight={highlight} hexColorMap={hexColorMap} />)}
        </div>
      ) : empty('No awards yet.')}
    </FunCard>
  );
}

// ---- Rivalry: any two teams, head to head ------------------------------------------------------------
// Every game the two teams played each other this season (in-conference or cross-conference), plus
// their season lines side by side. Real scores only; two teams that never met show that plainly.
export function rivalryGames(a, b, { latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers }) {
  const games = [];
  for (let w = 1; w <= latestCompletedWeek; w++) {
    const row = weekTeamResults(w, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers).find(r => r.manager === a.manager && r.conf === a.conf);
    if (!row) continue;
    if (row.intraOpp === b.manager && b.conf === a.conf) games.push({ week: w, kind: 'In-conference', mine: row.score, theirs: row.intraOppScore });
    if (row.crossOpp === b.manager && b.conf !== a.conf) games.push({ week: w, kind: 'Cross-conference', mine: row.score, theirs: row.crossOppScore });
  }
  return games.filter(g => g.theirs != null);
}
export function RivalryCard({ standings, highlight = null, hexColorMap = null, ...data }) {
  const { displayName } = useNameDisplay();
  const teams = useMemo(() => [...(standings || [])].sort((x, y) => displayName(x.manager, x.conf).localeCompare(displayName(y.manager, y.conf))), [standings, displayName]);
  const keyOf = (r) => `${r.conf}:${r.manager}`;
  const byKey = new Map((standings || []).map(r => [keyOf(r), r]));
  const [aKey, setA] = useState(() => (highlight && [...byKey.values()].find(r => r.manager === highlight) ? keyOf([...byKey.values()].find(r => r.manager === highlight)) : (standings?.[0] ? keyOf(standings[0]) : '')));
  const [bKey, setB] = useState(() => (standings?.length > 1 ? keyOf(standings[1]) : ''));
  const A = byKey.get(aKey), B = byKey.get(bKey);
  const games = useMemo(() => (A && B && aKey !== bKey ? rivalryGames(A, B, data) : []), [A, B, aKey, bKey, data.latestCompletedWeek, data.afcSeason, data.nfcSeason]); // eslint-disable-line react-hooks/exhaustive-deps
  const w = games.filter(g => g.mine > g.theirs).length, l = games.filter(g => g.mine < g.theirs).length;
  const margin = games.length ? games.reduce((s, g) => s + (g.mine - g.theirs), 0) / games.length : null;
  const select = (value, onChange, label) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">{label}
      <select value={value} onChange={e => onChange(e.target.value)} className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-2 text-sm font-semibold normal-case tracking-normal text-[var(--text)]">
        {teams.map(r => <option key={keyOf(r)} value={keyOf(r)}>{displayName(r.manager, r.conf)} ({r.conf})</option>)}
      </select>
    </label>
  );
  const line = (r) => r && [
    ['Record', r.overallRecord], ['Standing', `${r.rank}${['th', 'st', 'nd', 'rd'][(r.rank % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][r.rank % 100] || 'th'} in ${r.conf}`],
    ['Points for', Number(r.pf).toFixed(1)], ['League Points', Number(r.totalPts).toFixed(1)]
  ];
  return (
    <FunCard chartId="rivalry" title="Rivalry Card" subtitle="Pick any two teams. Every game they played each other this season, with their season lines side by side.">
      <div className="flex flex-wrap items-end gap-3">{select(aKey, setA, 'Team A')}<span className="pb-2 text-sm font-black text-[var(--muted)]">vs</span>{select(bKey, setB, 'Team B')}</div>
      {A && B && aKey !== bKey ? (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="flex flex-col items-center gap-1 text-center"><TeamBit manager={A.manager} conf={A.conf} size={40} color={colorOf(hexColorMap, A.manager, A.conf)} /><span className="text-sm font-extrabold text-[var(--text)]">{displayName(A.manager, A.conf)}</span></div>
            <div className="text-center"><div className="font-display text-3xl font-black tabular-nums text-[var(--text)]">{games.length ? `${w}-${l}` : '—'}</div><div className="text-[11px] font-semibold text-[var(--muted)]">{games.length ? `${games.length} meeting${games.length === 1 ? '' : 's'}${margin != null ? ` · avg margin ${margin > 0 ? '+' : ''}${margin.toFixed(1)}` : ''}` : 'never met this season'}</div></div>
            <div className="flex flex-col items-center gap-1 text-center"><TeamBit manager={B.manager} conf={B.conf} size={40} color={colorOf(hexColorMap, B.manager, B.conf)} /><span className="text-sm font-extrabold text-[var(--text)]">{displayName(B.manager, B.conf)}</span></div>
          </div>
          {games.length > 0 && (
            <ul className="divide-y divide-[var(--border2)] text-sm">
              {games.map(g => (
                <li key={g.week} className="grid grid-cols-[4rem_1fr_auto] items-center gap-2 py-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">Wk {g.week}</span>
                  <span className="text-xs text-[var(--text2)]">{g.kind}</span>
                  <span className="font-bold tabular-nums"><span className={g.mine > g.theirs ? 'text-[var(--pos)]' : 'text-[var(--text2)]'}>{g.mine.toFixed(2)}</span> – <span className={g.theirs > g.mine ? 'text-[var(--pos)]' : 'text-[var(--text2)]'}>{g.theirs.toFixed(2)}</span></span>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-[1fr_auto_1fr] gap-x-3 gap-y-1 border-t border-[var(--border)] pt-2 text-sm">
            {line(A).map(([label, v], i) => (
              <React.Fragment key={label}><span className="text-right font-bold tabular-nums text-[var(--text)]">{v}</span><span className="text-center text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">{label}</span><span className="font-bold tabular-nums text-[var(--text)]">{line(B)[i][1]}</span></React.Fragment>
            ))}
          </div>
        </div>
      ) : empty('Pick two different teams.')}
    </FunCard>
  );
}

// ---- The tab ------------------------------------------------------------------------------------
export default function SeasonSummaryTab({
  standings, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek, benchByWeek,
  standingsHistory, highlight = null, hexColorMap = null, luck = null, seasonBoom = null, waiver = null, fleece = null, afcData = null, nfcData = null, draft = null
}) {
  const [scope, setScope] = useState('ALL');
  const inScope = (r) => scope === 'ALL' || r.conf === scope;
  const rows = useMemo(() => (standings || []).filter(inScope), [standings, scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = useMemo(
    () => closeGameRecords({ latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers }).filter(inScope),
    [latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, scope] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const records = useMemo(
    () => seasonSuperlatives({ latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, scope }),
    [latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, scope]
  );
  const highs = useMemo(
    () => weeklyHighScores({ latestCompletedWeek, afcSeason, nfcSeason, scope }),
    [latestCompletedWeek, afcSeason, nfcSeason, scope]
  );
  const awards = useMemo(
    () => computeAwards({ latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, standings, luck, seasonBoom, waiver, fleece, benchByWeek, standingsHistory, ownerIdMaps: { AFC: afcData?.ownerIdMap, NFC: nfcData?.ownerIdMap }, draft }),
    [latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, standings, luck, seasonBoom, waiver, fleece, benchByWeek, standingsHistory, afcData, nfcData, draft]
  );
  const label = scope === 'ALL' ? 'the whole league' : `the ${scope}`;
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-[var(--text)]">Season Summary</h2>
          <p className="text-sm text-[var(--text2)]">The regular season for {label}. Real Sleeper results through Week {latestCompletedWeek}.</p>
        </div>
        <Segmented ariaLabel="Conference" value={scope} onChange={setScope}
          options={[{ value: 'ALL', label: 'Whole league' }, { value: 'NFC', label: 'NFC' }, { value: 'AFC', label: 'AFC' }]} />
      </div>
      <Superlatives items={records} hexColorMap={hexColorMap} />
      <AwardsBoard awards={awards} scope={scope} highlight={highlight} hexColorMap={hexColorMap} />
      <PlayoffSeeds rows={standings} scope={scope} highlight={highlight} hexColorMap={hexColorMap} latestCompletedWeek={latestCompletedWeek} />
      <WeeklyHighScores items={highs} scope={scope} afcData={afcData} nfcData={nfcData} hexColorMap={hexColorMap} highlight={highlight} />
      <PfPaScatter rows={rows} highlight={highlight} hexColorMap={hexColorMap} />
      <RankRace history={standingsHistory} latestCompletedWeek={latestCompletedWeek} highlight={highlight} hexColorMap={hexColorMap} scope={scope} />
      <HeadToHead afcSeason={afcSeason} nfcSeason={nfcSeason} rows={standings} latestCompletedWeek={latestCompletedWeek} scope={scope} highlight={highlight} hexColorMap={hexColorMap} />
      <RivalryCard standings={standings} highlight={highlight} hexColorMap={hexColorMap} latestCompletedWeek={latestCompletedWeek} afcSeason={afcSeason} nfcSeason={nfcSeason} schedule={schedule} afcManagers={afcManagers} nfcManagers={nfcManagers} />
      <CloseGames records={close} highlight={highlight} />
      <BenchPoints benchByWeek={benchByWeek} standings={standings} highlight={highlight} scope={scope} />
      <DraftVsFinish standings={rows} highlight={highlight} hexColorMap={hexColorMap} scope={scope} />
      <MovesVsFinish standings={rows} highlight={highlight} hexColorMap={hexColorMap} scope={scope} />
      {luck && <LuckMeter luck={luck.filter(inScope)} />}
      {seasonBoom && <SeasonBoomOrBustMeter rows={seasonBoom.filter(inScope)} />}
      {waiver && <WaiverWireMeter rows={waiver.filter(inScope)} />}
      {fleece && <FleeceMeter data={{ ...fleece, byTeam: (fleece.byTeam || []).filter(inScope), trades: (fleece.trades || []).filter(inScope) }} />}
    </div>
  );
}
