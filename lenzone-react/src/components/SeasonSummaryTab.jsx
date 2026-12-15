import React, { useMemo, useState } from 'react';
import { useNameDisplay } from '../context/NameDisplayContext';
import { FunCard, DivergingMeterBody } from './FunVisuals';
import { weekTeamResults } from '../lib/funStats';

// Season Summary: six easy-to-read graphs, every number computed from the real Sleeper data the
// rest of the site already loads. Nothing is estimated or made up; with no data yet a card says so.
// Each graph is its own component so other pages (Stats, My Season) can reuse it.

export const CLOSE_GAME_MARGIN = 10; // a "close" game is decided by fewer than this many points
const confColor = (conf) => (conf === 'AFC' ? 'var(--afc)' : 'var(--nfc)');
const short = (name, n = 14) => (name && name.length > n ? `${name.slice(0, n - 1)}…` : name);
const empty = (text) => <p className="py-6 text-center text-sm text-[var(--muted)]">{text}</p>;

function ConfLegend() {
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-[var(--text2)]">
      {['AFC', 'NFC'].map(c => (
        <span key={c} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full" style={{ background: confColor(c) }} />{c}</span>
      ))}
    </div>
  );
}

// ---- 1. Points for vs. points against ----------------------------------------------------------
export function PfPaScatter({ rows, highlight = null }) {
  const { displayName } = useNameDisplay();
  const pts = (rows || []).filter(r => Number.isFinite(r.pf) && Number.isFinite(r.paWeighted ?? r.pa) && r.pf > 0);
  if (!pts.length) return <FunCard chartId="pf-vs-pa" title="Points For vs. Points Against" subtitle="No completed weeks yet.">{null}</FunCard>;
  const W = 640, H = 420, L = 56, R = 20, T = 16, B = 48;
  const pa = (r) => r.paWeighted ?? r.pa;
  const all = pts.flatMap(r => [r.pf, pa(r)]);
  const lo = Math.floor(Math.min(...all) / 100) * 100 - 100, hi = Math.ceil(Math.max(...all) / 100) * 100 + 100;
  const x = (v) => L + ((v - lo) / (hi - lo)) * (W - L - R);
  // Fewer points against is better, so the axis runs upward: top-right = scores a lot, faces little.
  const y = (v) => T + ((v - lo) / (hi - lo)) * (H - T - B);
  const ticks = [];
  for (let v = Math.ceil(lo / 200) * 200; v <= hi; v += 200) ticks.push(v);
  const labelled = new Set([...pts].sort((a, b) => Math.abs((b.pf - pa(b))) - Math.abs((a.pf - pa(a)))).slice(0, 6).map(r => r.manager));
  if (highlight) labelled.add(highlight);
  return (
    <FunCard chartId="pf-vs-pa" title="Points For vs. Points Against"
      subtitle="Each dot is a team. Further right = scored more. Higher = opponents scored less (weighted like the scoring). Top-right is dominant; bottom-left is struggling. Dots above the dashed line scored more than they allowed.">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Points for versus points against, one dot per team">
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
        {pts.map(r => {
          const cx = x(r.pf), cy = y(pa(r));
          const name = displayName(r.manager, r.conf);
          const mine = highlight === r.manager;
          return (
            <g key={`${r.conf}:${r.manager}`}>
              <circle cx={cx} cy={cy} r={mine ? 8 : 6} fill={confColor(r.conf)} fillOpacity={mine ? 1 : 0.8} stroke="var(--surface)" strokeWidth="1.5">
                <title>{`${name}: ${r.pf.toFixed(1)} PF, ${pa(r).toFixed(1)} PA`}</title>
              </circle>
              {labelled.has(r.manager) && <text x={cx + (cx > W - 130 ? -9 : 9)} textAnchor={cx > W - 130 ? 'end' : 'start'} y={cy + 4} fontSize="11" fontWeight="700" fill="var(--text)">{short(name)}</text>}
            </g>
          );
        })}
      </svg>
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
export function BenchPoints({ benchByWeek, standings, highlight = null }) {
  const { displayName } = useNameDisplay();
  const items = useMemo(() => {
    const totals = {};
    Object.values(benchByWeek || {}).forEach(week => Object.entries(week).forEach(([key, v]) => { totals[key] = (totals[key] || 0) + v; }));
    const keys = Object.keys(totals);
    if (!keys.length) return [];
    const avg = keys.reduce((s, k) => s + totals[k], 0) / keys.length;
    const byKey = new Map((standings || []).map(s => [`${s.conf}:${s.manager}`, s]));
    return keys.map(k => {
      const s = byKey.get(k);
      const [conf, ...rest] = k.split(':');
      const manager = s?.manager ?? rest.join(':');
      return { manager, conf, value: avg - totals[k], detail: `${totals[k].toFixed(0)} pts left on bench`,
        title: `${displayName(manager, conf)}: ${totals[k].toFixed(1)} points left on the bench vs. a league average of ${avg.toFixed(1)}` };
    }).sort((a, b) => b.value - a.value);
  }, [benchByWeek, standings, displayName]);
  return (
    <FunCard chartId="bench-points" title="Points Left on the Bench"
      subtitle="Each week: the best lineup you could have set minus the lineup you did set, added up over the season. Bar = how you compare with the league average. Right = sharper lineups, left = more points wasted.">
      <DivergingMeterBody items={items} posLabel="Sharper than average" negLabel="Left more on the bench" digits={0} unit="pts" emptyText="Waiting on player data." highlight={highlight} />
    </FunCard>
  );
}

// ---- 5. Rank race -------------------------------------------------------------------------------
function RankPanel({ conf, history, latestCompletedWeek, highlight }) {
  const { displayName } = useNameDisplay();
  const [hot, setHot] = useState(null);
  const teams = Object.entries(history || {}).map(([manager, pts]) => ({ manager, pts: pts.filter(p => p.week >= 1) })).filter(t => t.pts.length);
  if (!teams.length) return null;
  const n = teams.length, weeks = latestCompletedWeek;
  const W = 640, H = 70 + n * 26, L = 36, R = 150, T = 28;
  const x = (w) => L + ((w - 1) / Math.max(1, weeks - 1)) * (W - L - R);
  const y = (r) => T + (r - 1) * ((H - T - 16) / Math.max(1, n - 1));
  const final = (t) => t.pts[t.pts.length - 1].rank;
  // Only dim a panel when the highlighted team is actually in it.
  const active = hot ?? (teams.some(t => t.manager === highlight) ? highlight : null);
  return (
    <div className="overflow-x-auto">
      <p className="mb-1 text-sm font-extrabold" style={{ color: confColor(conf) }}>{conf}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto min-w-[520px]" role="img" aria-label={`${conf} conference rank by week`}>
        {Array.from({ length: weeks }, (_, i) => i + 1).map(w => (
          <g key={w}>
            <line x1={x(w)} x2={x(w)} y1={T - 6} y2={H - 16} stroke="var(--border)" strokeDasharray="2 4" />
            <text x={x(w)} y={T - 12} textAnchor="middle" fontSize="10" fill="var(--muted)">{w}</text>
          </g>
        ))}
        {teams.map(t => {
          const on = active === t.manager, dim = active && !on;
          const d = t.pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.week)} ${y(p.rank)}`).join(' ');
          const name = displayName(t.manager, conf);
          return (
            <g key={t.manager} opacity={dim ? 0.18 : 1} onMouseEnter={() => setHot(t.manager)} onMouseLeave={() => setHot(null)} style={{ cursor: 'pointer' }}>
              <path d={d} fill="none" stroke={confColor(conf)} strokeWidth={on ? 3.5 : 2} strokeLinejoin="round" strokeLinecap="round" opacity={on ? 1 : 0.7} />
              <circle cx={x(t.pts[t.pts.length - 1].week)} cy={y(final(t))} r={on ? 5 : 3.5} fill={confColor(conf)} />
              <text x={W - R + 12} y={y(final(t)) + 4} fontSize="11" fontWeight={on ? 800 : 600} fill="var(--text)">{final(t)}. {short(name, 16)}</text>
              <title>{`${name}: ${t.pts.map(p => `Wk ${p.week} #${p.rank}`).join(', ')}`}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
export function RankRace({ history, latestCompletedWeek, highlight = null }) {
  if (!history || latestCompletedWeek < 2) return <FunCard chartId="rank-race" title="Rank Race" subtitle="Needs at least two completed weeks.">{null}</FunCard>;
  return (
    <FunCard chartId="rank-race" title="Rank Race"
      subtitle="Each team's conference rank after every week (1 = top). Follow a line to see who climbed and who collapsed. Hover a team to isolate it.">
      <div className="space-y-4">
        <RankPanel conf="NFC" history={history.nfc} latestCompletedWeek={latestCompletedWeek} highlight={highlight} />
        <RankPanel conf="AFC" history={history.afc} latestCompletedWeek={latestCompletedWeek} highlight={highlight} />
      </div>
    </FunCard>
  );
}

// ---- 7 & 8. Draft position / roster moves vs. final rank ---------------------------------------
function ConfScatter({ conf, rows, xOf, xLabel, diagonal, highlight }) {
  const { displayName } = useNameDisplay();
  const pts = rows.filter(r => r.conf === conf && xOf(r) != null && Number.isFinite(r.rank));
  if (!pts.length) return null;
  const n = Math.max(...pts.map(r => r.rank), 12);
  const xs = pts.map(xOf);
  const xMin = diagonal ? 1 : 0;
  const xMax = diagonal ? Math.max(n, ...xs) : Math.ceil((Math.max(...xs) + 2) / 10) * 10;
  const W = 520, H = 400, L = 46, R = 16, T = 14, B = 46;
  const x = (v) => L + ((v - xMin) / Math.max(1, xMax - xMin)) * (W - L - R);
  const y = (v) => T + ((v - 1) / Math.max(1, n - 1)) * (H - T - B);
  const xTicks = diagonal ? Array.from({ length: n }, (_, i) => i + 1) : Array.from({ length: xMax / 10 + 1 }, (_, i) => i * 10);
  return (
    <div>
      <p className="mb-1 text-sm font-extrabold" style={{ color: confColor(conf) }}>{conf}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`${conf}: ${xLabel} versus final rank`}>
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
        {pts.map(r => {
          const mine = highlight === r.manager;
          const name = displayName(r.manager, conf);
          return (
            <g key={r.manager}>
              <circle cx={x(xOf(r))} cy={y(r.rank)} r={mine ? 8 : 6} fill={confColor(conf)} stroke="var(--surface)" strokeWidth="1.5">
                <title>{`${name}: ${xLabel.replace(/ →$/, '')} ${xOf(r)}, finished #${r.rank}`}</title>
              </circle>
              <text x={x(xOf(r)) + (x(xOf(r)) > W - 110 ? -9 : 9)} textAnchor={x(xOf(r)) > W - 110 ? 'end' : 'start'} y={y(r.rank) + 4} fontSize="10" fontWeight={mine ? 800 : 600} fill="var(--text2)">{short(name, 12)}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
export function DraftVsFinish({ standings, highlight = null }) {
  const rows = standings || [];
  return (
    <FunCard chartId="draft-vs-finish" title="Draft Position vs. Finish"
      subtitle="Where each team picked in its conference draft (left = early pick) against where it finished. Dots above the dashed line finished better than they drafted; below it, worse.">
      {rows.some(r => r.draft != null) ? (
        <div className="grid gap-4 md:grid-cols-2">
          <ConfScatter conf="NFC" rows={rows} xOf={r => r.draft} xLabel="Draft pick →" diagonal highlight={highlight} />
          <ConfScatter conf="AFC" rows={rows} xOf={r => r.draft} xLabel="Draft pick →" diagonal highlight={highlight} />
        </div>
      ) : empty('No draft data yet.')}
    </FunCard>
  );
}
export function MovesVsFinish({ standings, highlight = null }) {
  const rows = standings || [];
  return (
    <FunCard chartId="moves-vs-finish" title="Roster Moves vs. Finish"
      subtitle="Waiver claims, free-agent adds, drops and trades (a drop and add in one week count as one) against final rank. Dots toward the top-right were busy and finished high.">
      {rows.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          <ConfScatter conf="NFC" rows={rows} xOf={r => r.moves ?? 0} xLabel="Roster moves →" highlight={highlight} />
          <ConfScatter conf="AFC" rows={rows} xOf={r => r.moves ?? 0} xLabel="Roster moves →" highlight={highlight} />
        </div>
      ) : empty('No standings yet.')}
    </FunCard>
  );
}

// ---- The tab ------------------------------------------------------------------------------------
export default function SeasonSummaryTab({ standings, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek, benchByWeek, standingsHistory, highlight = null }) {
  const close = useMemo(
    () => closeGameRecords({ latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers }),
    [latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers]
  );
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 animate-fade-in">
      <div>
        <h2 className="font-display text-2xl font-extrabold text-[var(--text)]">Season Summary</h2>
        <p className="text-sm text-[var(--text2)]">The regular season in six graphs. Real Sleeper results through Week {latestCompletedWeek}.</p>
      </div>
      <PfPaScatter rows={standings} highlight={highlight} />
      <RankRace history={standingsHistory} latestCompletedWeek={latestCompletedWeek} highlight={highlight} />
      <CloseGames records={close} highlight={highlight} />
      <BenchPoints benchByWeek={benchByWeek} standings={standings} highlight={highlight} />
      <DraftVsFinish standings={standings} highlight={highlight} />
      <MovesVsFinish standings={standings} highlight={highlight} />
    </div>
  );
}
