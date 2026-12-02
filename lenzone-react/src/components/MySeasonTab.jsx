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

const CARD = 'rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm';
const KICKER = 'text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--muted)]';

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
  if (!game) return null;
  return (
    <button type="button" onClick={() => openPreview(team, conf, game.week)} className={`${CARD} text-left transition-colors hover:bg-[var(--surface2)]/60`}>
      <div className={KICKER}>{title}</div>
      <div className="mt-1 text-sm text-[var(--text2)]">Week {game.week} · {game.kind}</div>
      <div className="mt-1 font-display text-2xl font-black tabular-nums text-[var(--text)]">
        {game.mine.toFixed(1)} <span className="text-base font-semibold text-[var(--muted)]">to</span> {game.theirs.toFixed(1)}
      </div>
      <div className="mt-1 flex items-center gap-1 text-xs text-[var(--text2)]">
        vs <span className="font-semibold">{game.opp}</span>
      </div>
      <div className={`mt-1 text-xs font-bold ${tone}`}>{children}</div>
    </button>
  );
}

const RESULT_STYLE = { W: 'text-[var(--pos)]', L: 'text-[var(--neg)]', T: 'text-[var(--text2)]' };

// Every completed week's score as a bar, green above the league's average that week and red below,
// with the average as a dashed marker. Hover for the numbers, click a bar for that week's matchup.
function WeeklyScoresChart({ weeks, onPick }) {
  const W = 640, H = 200, PAD = { l: 34, r: 8, t: 10, b: 24 };
  const max = Math.max(...weeks.map(w => Math.max(w.score, w.leagueAvg))) * 1.08;
  const slot = (W - PAD.l - PAD.r) / weeks.length;
  const bar = Math.min(34, slot * 0.62);
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Your score each week against the league average">
      {[0, 0.5, 1].map(f => (
        <g key={f}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(max * f)} y2={y(max * f)} stroke="var(--border)" strokeWidth="1" />
          <text x={PAD.l - 5} y={y(max * f) + 3} textAnchor="end" fontSize="9" fill="var(--muted)">{Math.round(max * f)}</text>
        </g>
      ))}
      {weeks.map((w, i) => {
        const cx = PAD.l + slot * i + slot / 2;
        const above = w.score > w.leagueAvg;
        return (
          <g key={w.week} onClick={() => onPick(w.week)} style={{ cursor: 'pointer' }} className="group">
            <title>{`Week ${w.week}: ${w.score.toFixed(1)} (league average ${w.leagueAvg.toFixed(1)}, ${ordinal(w.leagueRank)} of ${w.leagueTeams}). Click for the matchup.`}</title>
            <rect x={cx - slot / 2} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} fill="transparent" />
            <rect x={cx - bar / 2} y={y(w.score)} width={bar} height={Math.max(1, y(0) - y(w.score))} rx="2" fill={above ? 'var(--pos)' : 'var(--neg)'} opacity="0.8" className="group-hover:opacity-100" />
            <line x1={cx - bar / 2 - 3} x2={cx + bar / 2 + 3} y1={y(w.leagueAvg)} y2={y(w.leagueAvg)} stroke="var(--text)" strokeWidth="1.5" strokeDasharray="3 2" />
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="9" fill="var(--muted)">{w.week}</text>
          </g>
        );
      })}
    </svg>
  );
}

// Conference rank after each completed week (1 at the top); the dashed lines mark the 5th and 6th spots.
function RankJourney({ ranks, teams, onPick }) {
  const W = 640, H = 200, PAD = { l: 34, r: 12, t: 14, b: 24 };
  const x = (i) => PAD.l + ((W - PAD.l - PAD.r) * (ranks.length === 1 ? 0.5 : i / (ranks.length - 1)));
  const y = (r) => PAD.t + (H - PAD.t - PAD.b) * ((r - 1) / (teams - 1));
  const points = ranks.map((r, i) => `${x(i)},${y(r)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Your conference rank after each week">
      {[1, 5, 6, teams].map(r => (
        <g key={r}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(r)} y2={y(r)} stroke="var(--border)" strokeWidth="1" strokeDasharray={r === 5 || r === 6 ? '4 3' : undefined} />
          <text x={PAD.l - 5} y={y(r) + 3} textAnchor="end" fontSize="9" fill="var(--muted)">{r}</text>
        </g>
      ))}
      <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
      {ranks.map((r, i) => (
        <g key={i} onClick={() => onPick(i + 1)} style={{ cursor: 'pointer' }}>
          <title>{`After Week ${i + 1}: ${ordinal(r)} in the conference. Click for that week's matchup.`}</title>
          <circle cx={x(i)} cy={y(r)} r="9" fill="transparent" />
          <circle cx={x(i)} cy={y(r)} r="4" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
          <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="9" fill="var(--muted)">{i + 1}</text>
        </g>
      ))}
    </svg>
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

// A ranked list of players with a proportional bar; names open the player card.
function PlayerList({ title, hint, rows, empty, valueKey = 'points', unit = 'pts', sub, tone = 'var(--accent)' }) {
  const max = Math.max(1, ...rows.map(r => r[valueKey]));
  return (
    <div className={CARD}>
      <div className={KICKER}>{title}</div>
      {hint && <p className="mt-0.5 text-[11px] text-[var(--muted)]">{hint}</p>}
      {rows.length === 0 ? <p className="mt-3 text-xs text-[var(--muted)]">{empty}</p> : (
        <ol className="mt-2 space-y-2">
          {rows.map((p, i) => (
            <li key={p.id}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="min-w-0 truncate">
                  <span className="mr-1.5 text-xs font-bold tabular-nums text-[var(--muted)]">{i + 1}</span>
                  <PlayerNameButton playerId={p.id} name={p.name} position={p.pos} className="font-semibold text-[var(--text)]" />
                  {p.pos && <span className="ml-1 text-[10px] font-semibold text-[var(--muted)]">{p.pos}</span>}
                </span>
                <span className="shrink-0 font-bold tabular-nums text-[var(--text)]">{p[valueKey].toFixed(1)} <span className="text-[10px] font-semibold text-[var(--muted)]">{unit}</span></span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]">
                <div className="h-full rounded-full" style={{ width: `${(p[valueKey] / max) * 100}%`, background: tone }} />
              </div>
              {sub && <div className="mt-0.5 text-[11px] text-[var(--muted)]">{sub(p)}</div>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default function MySeasonTab({
  team, onPickTeam, afcManagers, nfcManagers, latestCompletedWeek, seasonWeeks,
  afcSeason, nfcSeason, schedule, standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama,
  standingsHistory, playersDB, draft, afcTransactions, nfcTransactions, afcRosterIdMap, nfcRosterIdMap
}) {
  const { openPreview } = useMatchupPreview();
  const conf = afcManagers.includes(team) ? 'AFC' : nfcManagers.includes(team) ? 'NFC' : null;
  const report = useMemo(() => (conf ? buildSeasonReport({
    manager: team, conf, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek,
    standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama, standingsHistory, playersDB, draft,
    transactions: conf === 'AFC' ? afcTransactions : nfcTransactions,
    rosterIdMap: conf === 'AFC' ? afcRosterIdMap : nfcRosterIdMap, seasonWeeks
  }) : null), [team, conf, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek, standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama, standingsHistory, playersDB, draft, afcTransactions, nfcTransactions, afcRosterIdMap, nfcRosterIdMap, seasonWeeks]);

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

  const { row, weeks, best, worst, bigWin, bigLoss, closest } = report;
  const pickWeek = (week) => openPreview(team, conf, week);
  const prizeList = report.prizes ? Object.entries(report.prizes).filter(([, n]) => n > 0) : [];
  const closeGames = report.games.filter(g => Math.abs(g.margin) < report.closeMargin);

  const tiles = [
    row && { label: 'Points for', value: row.pf.toFixed(0), caption: `${ordinal(report.pfRank)} of ${report.leagueSize} teams · ${(weeks.length ? row.pf / weeks.length : 0).toFixed(1)} a week` },
    report.allPlay && { label: 'All-play record', value: fmtRecord(report.allPlay), caption: `Your weekly scores against all ${report.leagueSize - 1} other teams, every week. The record with zero schedule luck.` },
    report.luck && { label: 'Luck', value: signed(report.luck.luck), tone: report.luck.luck >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]', caption: `${STANDINGS_PTS.short} ${report.luck.luck >= 0 ? 'above' : 'below'} what playing everyone each week would have earned (${report.luck.wins.toFixed(1)} vs ${report.luck.expected.toFixed(1)} expected).` },
    report.mean != null && report.spread != null && { label: 'Consistency', value: `±${report.spread.toFixed(1)}`, caption: `How far you swing around your ${report.mean.toFixed(1)} average. Lower means steadier.` },
    report.boomBust && { label: 'Hot & cold weeks', value: `${report.boomBust.boom} / ${report.boomBust.bust}`, caption: 'Weeks in the league’s top 25% vs. its bottom 25%.' },
    { label: 'Weeks above average', value: `${report.aboveAvg} of ${weeks.length}`, caption: `Scored above that week's league average${report.aboveBest > 1 ? `; longest run ${report.aboveBest} weeks` : ''}.` },
    report.winStreak > 0 && { label: 'Longest win streak', value: report.winStreak, caption: `Games in a row, counting both of each week's games.${report.lossStreak > 1 ? ` Longest losing streak: ${report.lossStreak}.` : ''}` },
    { label: 'Close games', value: fmtRecord(report.closeRecord), caption: `Record in games decided by under ${report.closeMargin} points.`,
      detail: closeGames.length ? (
        <ul className="space-y-1">
          {closeGames.map(g => (
            <li key={`${g.week}-${g.opp}`} className="flex justify-between gap-2">
              <button type="button" onClick={() => pickWeek(g.week)} className="text-left hover:underline">Week {g.week} vs <b>{g.opp}</b></button>
              <span className={`font-bold tabular-nums ${g.margin > 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>{g.margin > 0 ? 'W' : 'L'} {Math.abs(g.margin).toFixed(1)}</span>
            </li>
          ))}
        </ul>
      ) : null },
    { label: 'In-conference / cross', value: `${fmtRecord(report.inConfRecord)} · ${fmtRecord(report.crossRecord)}`, caption: `Your record in ${conf} games, then against the ${conf === 'AFC' ? 'NFC' : 'AFC'}.` },
    report.projection && { label: 'Vs. projections', value: signed(report.projection.total, 0), tone: report.projection.total >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]', caption: `Points beyond your starters' pregame projections. You beat them in ${report.projection.beat} of ${report.projection.weeks} weeks.` },
    report.sitStart && { label: 'Bench points', value: report.sitStart.left.toFixed(0), caption: `Left on the bench vs. your best possible lineup. You started ${report.sitStart.pct.toFixed(1)}% of it${report.sitStart.worst ? `; worst was Week ${report.sitStart.worst.week} (${report.sitStart.worst.left.toFixed(1)})` : ''}.` },
    { label: 'Waiver moves', value: report.moves, caption: `${report.moves === 1 ? 'Add or drop' : 'Adds and drops'} on the waiver wire and free agency${report.faabTotal ? `, with $${report.faabTotal} of FAAB bid on pickups` : ''}.`,
      detail: report.faabByWeek.length ? (
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">FAAB by week</div>
          {report.faabByWeek.map(w => {
            const maxSpent = Math.max(1, ...report.faabByWeek.map(x => x.spent));
            return (
              <div key={w.week}>
                <div className="flex justify-between gap-2"><span>Week {w.week}</span><span className="font-bold tabular-nums text-[var(--text)]">${w.spent}</span></div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]"><div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(w.spent / maxSpent) * 100}%` }} /></div>
                {w.adds.length > 0 && <div className="mt-0.5 text-[11px] text-[var(--muted)]">Added {w.adds.join(', ')}</div>}
              </div>
            );
          })}
        </div>
      ) : null },
    report.waiver && { label: 'Waiver payoff', value: signed(report.waiver.net, 0), tone: report.waiver.net >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]', caption: `Points over replacement from ${report.waiver.pickups} pickup${report.waiver.pickups === 1 ? '' : 's'}${report.waiver.best ? `. Best: ${report.waiver.best.name} (${signed(report.waiver.best.value, 0)})` : ''}.` },
    report.trades && { label: 'Trades', value: `${report.trades.won}-${report.trades.lost}`, caption: `${report.trades.trades} trade${report.trades.trades === 1 ? '' : 's'}${report.trades.early ? `, ${report.trades.early} too early to grade` : ''}. Lineup points won or lost: ${signed(report.trades.net, 0)}. Full breakdown below.` },
    report.bestGame && { label: 'Best player game', value: report.bestGame.best.points.toFixed(1), caption: <>{<PlayerNameButton playerId={report.bestGame.id} name={report.bestGame.name} position={report.bestGame.pos} className="font-semibold" />}{report.bestGame.pos ? ` (${report.bestGame.pos})` : ''} in Week {report.bestGame.best.week}, in your lineup.</> },
    report.draftBest && { label: 'Best draft pick', value: report.draftBest.name, caption: `Round ${report.draftBest.round}, pick ${report.draftBest.pickNo}. ${signed(report.draftBest.value, 0)} points over what that slot usually returns.` },
    report.drama && { label: 'Drama', value: report.drama.score, caption: `Most dramatic player: ${report.drama.top.player} (+${report.drama.top.points}). Details below.` }
  ].filter(Boolean);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <div className="flex min-w-0 items-center gap-4">
          <TeamMiniLogo manager={team} size={56} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${CONF_STYLES[conf].badge}`}>{conf}</span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">My Season</span>
            </div>
            <h1 className="truncate font-display text-3xl font-black text-[var(--text)]">{team}</h1>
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
          <Section title="Highlights" hint="Tap one to open that week's matchup">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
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
              <GameCard title="Toughest loss" game={bigLoss} team={team} conf={conf} tone="text-[var(--neg)]">by {bigLoss ? Math.abs(bigLoss.margin).toFixed(1) : ''}</GameCard>
              {closest && closest !== bigWin && closest !== bigLoss && (
                <GameCard title="Closest game" game={closest} team={team} conf={conf} tone="text-[var(--text2)]">
                  {closest.margin > 0 ? 'Won' : closest.margin < 0 ? 'Lost' : 'Tied'} by {Math.abs(closest.margin).toFixed(1)}
                </GameCard>
              )}
            </div>
          </Section>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={CARD}>
              <div className={KICKER}>Your score each week</div>
              <p className="mb-2 mt-0.5 text-[11px] text-[var(--muted)]">Green beat the league average that week (dashed line), red didn't. Click a bar for the matchup.</p>
              <WeeklyScoresChart weeks={weeks} onPick={pickWeek} />
            </div>
            {report.ranks && (
              <div className={CARD}>
                <div className={KICKER}>Your rank, week by week</div>
                <p className="mb-2 mt-0.5 text-[11px] text-[var(--muted)]">Best: {ordinal(report.ranks.best)} · Worst: {ordinal(report.ranks.worst)} · Now: {ordinal(report.ranks.now)}. Dashed lines mark the 5th and 6th spots.</p>
                <RankJourney ranks={report.ranks.list} teams={(conf === 'AFC' ? afcManagers : nfcManagers).length} onPick={pickWeek} />
              </div>
            )}
          </div>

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
                sub={p => `${p.starts} start${p.starts === 1 ? '' : 's'} · best game ${p.best.points.toFixed(1)} (Wk ${p.best.week})`} tone="var(--pos)" />
              <PlayerList title="Scored on your bench" hint="Points you left on the bench" rows={report.topBench} empty="Nothing notable sat on your bench."
                sub={p => `${p.weeks} week${p.weeks === 1 ? '' : 's'} on the bench · best ${p.best.points.toFixed(1)} (Wk ${p.best.week})`} tone="var(--neg)" />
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
            </div>
          </Section>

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

          <Section title="Waiver wire & drops" hint="Every add and drop, newest first. Points count in the weeks the player was in a starting lineup.">
            <div className={CARD}>
              {report.moveLog.length === 0 ? <p className="text-xs text-[var(--muted)]">No waiver or free-agent moves yet.</p> : (
                <ul className="divide-y divide-[var(--border)]/70">
                  {report.moveLog.map(m => (
                    <li key={m.id} className="grid gap-x-6 gap-y-1 py-2.5 text-xs sm:grid-cols-[7rem_1fr_1fr]">
                      <div>
                        <div className="font-bold text-[var(--text)]">Week {m.week}</div>
                        <div className="text-[var(--muted)]">{m.type === 'waiver' ? (m.bid > 0 ? `Waiver · $${m.bid} FAAB` : 'Waiver · $0') : 'Free agent'}</div>
                      </div>
                      <div>
                        {m.adds.map(p => (
                          <div key={p.id}>
                            <span className="font-bold text-[var(--pos)]">Added </span>
                            <PlayerNameButton playerId={p.id} name={p.name} position={p.pos} className="font-semibold text-[var(--text)]" />{p.pos ? ` ${p.pos}` : ''}
                            <span className="block text-[11px] text-[var(--muted)]">{p.starts ? `${p.points.toFixed(1)} pts in ${p.starts} start${p.starts === 1 ? '' : 's'} for you` : 'Never started for you'}</span>
                          </div>
                        ))}
                      </div>
                      <div>
                        {m.drops.map(p => (
                          <div key={p.id}>
                            <span className="font-bold text-[var(--neg)]">Dropped </span>
                            <PlayerNameButton playerId={p.id} name={p.name} position={p.pos} className="font-semibold text-[var(--text)]" />{p.pos ? ` ${p.pos}` : ''}
                            <span className="block text-[11px] text-[var(--muted)]">{p.starts ? `${p.points.toFixed(1)} pts in ${p.starts} start${p.starts === 1 ? '' : 's'} for other teams since` : 'Not started by anyone since'}</span>
                          </div>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Section>

          <Section title="Your nemeses" hint="Players on your opponents' lineups who scored the most against you">
            <div className="grid gap-4 lg:grid-cols-2">
              <PlayerList title="Scored the most against you" rows={report.topAgainst} empty="No opposing lineup data yet." tone="var(--neg)"
                sub={p => `${p.games} game${p.games === 1 ? '' : 's'} against you · best ${p.best.points.toFixed(1)} (Wk ${p.best.week}, for ${p.best.opp})`} />
              {report.dramaPlayers.length > 0 && (
                <div className={CARD}>
                  <div className={KICKER}>Drama on your roster</div>
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">Real-life headlines around your players. Tap a source to read it.</p>
                  <ul className="mt-2 space-y-2.5 text-xs">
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
              )}
            </div>
          </Section>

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
                      <td><TeamName manager={o.manager} conf={o.conf} className="font-semibold" /></td>
                      <td className="font-bold tabular-nums">{fmtRecord(o)}</td>
                      <td className={`text-right tabular-nums font-semibold ${o.margin >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>{signed(o.margin / o.games)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>

          <details className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-bold">
              Week by week
              <span className="text-xs font-semibold text-[var(--muted)] group-open:hidden">Show</span>
              <span className="hidden text-xs font-semibold text-[var(--muted)] group-open:inline">Hide</span>
            </summary>
            <div className="overflow-x-auto border-t border-[var(--border)]">
              <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
                <thead className="bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)]">
                  <tr><th>Wk</th><th>Score</th><th>League rank</th><th>In-conference</th><th>Cross-conference</th><th className="text-right">Bench left</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/70">
                  {weeks.map(w => (
                    <tr key={w.week} onClick={() => pickWeek(w.week)} className="cursor-pointer hover:bg-[var(--surface2)]/50" title="Open this week's matchup">
                      <td className="font-bold text-[var(--text2)]">{w.week}</td>
                      <td className="font-bold tabular-nums">{w.score.toFixed(1)}</td>
                      <td className="tabular-nums text-[var(--text2)]">{ordinal(w.leagueRank)} of {w.leagueTeams}</td>
                      {[[w.intraResult, w.intraOpp, w.intraOppScore, conf], [w.crossResult, w.crossOpp, w.crossOppScore, conf === 'AFC' ? 'NFC' : 'AFC']].map(([res, opp, oppScore, oppConf], i) => (
                        <td key={i}>
                          {opp ? (
                            <span className="flex items-center gap-1.5">
                              <span className={`w-4 font-extrabold ${RESULT_STYLE[res] || ''}`}>{res}</span>
                              <TeamName manager={opp} conf={oppConf} showLogo={false} className="text-xs" />
                              {oppScore != null && <span className="text-xs tabular-nums text-[var(--muted)]">{oppScore.toFixed(1)}</span>}
                            </span>
                          ) : <span className="text-[var(--muted)]">—</span>}
                        </td>
                      ))}
                      <td className="text-right tabular-nums text-[var(--text2)]">{w.benchLeft != null ? w.benchLeft.toFixed(1) : '—'}</td>
                    </tr>
                  ))}
                  {report.upcoming.map(u => (
                    <tr key={`up-${u.week}`} onClick={() => pickWeek(u.week)} className="cursor-pointer bg-[var(--surface2)]/30 hover:bg-[var(--surface2)]/60" title="Open this week's matchup">
                      <td className="font-bold text-[var(--muted)]">{u.week}</td>
                      <td className="text-xs font-semibold text-[var(--muted)]">{u.week === latestCompletedWeek + 1 ? 'This week' : 'Upcoming'}</td>
                      <td className="text-[var(--muted)]">—</td>
                      {[[u.intraOpp, conf], [u.crossOpp, conf === 'AFC' ? 'NFC' : 'AFC']].map(([opp, oppConf], i) => (
                        <td key={i}>{opp ? <TeamName manager={opp} conf={oppConf} showLogo={false} className="text-xs" /> : <span className="text-[var(--muted)]">—</span>}</td>
                      ))}
                      <td className="text-right text-[var(--muted)]">—</td>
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
