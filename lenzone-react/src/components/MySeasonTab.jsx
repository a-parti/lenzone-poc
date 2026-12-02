import React, { useMemo } from 'react';
import { buildSeasonReport } from '../lib/mySeason';
import { STANDINGS_PTS } from '../lib/terms';
import { CONF_STYLES } from '../lib/theme';
import TeamName from './TeamName';
import TeamMiniLogo from './TeamMiniLogo';
import { TeamPicker } from './shared';

const PRIZE_LABELS = {
  wine: 'High score (wine)', cash: 'High score ($15)', perfect: 'Perfect lineup', heartbreak: 'Heartbreak loss',
  lucky: 'Lucky win', bench: 'Bench blunder', low: 'Lowest score'
};

const signed = (n, digits = 1) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;
const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

function Tile({ label, value, caption, tone = 'text-[var(--text)]' }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--muted)]">{label}</div>
      <div className={`mt-1 font-display text-3xl font-black tabular-nums leading-none ${tone}`}>{value}</div>
      {caption && <div className="mt-2 text-xs leading-snug text-[var(--text2)]">{caption}</div>}
    </div>
  );
}

function GameCard({ title, game, children }) {
  if (!game) return null;
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--muted)]">{title}</div>
      <div className="mt-1 text-sm text-[var(--text2)]">Week {game.week} · {game.kind}</div>
      <div className="mt-1 font-display text-2xl font-black tabular-nums text-[var(--text)]">
        {game.mine.toFixed(1)} <span className="text-base font-semibold text-[var(--muted)]">to</span> {game.theirs.toFixed(1)}
      </div>
      <div className="mt-1 flex items-center gap-1 text-xs text-[var(--text2)]">
        vs <TeamName manager={game.opp} conf={game.oppConf} showLogo={false} className="font-semibold" />
      </div>
      {children}
    </div>
  );
}

const RESULT_STYLE = { W: 'text-[var(--pos)]', L: 'text-[var(--neg)]', T: 'text-[var(--text2)]' };

export default function MySeasonTab({
  team, onPickTeam, afcManagers, nfcManagers, latestCompletedWeek, seasonWeeks,
  afcSeason, nfcSeason, schedule, standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama
}) {
  const conf = afcManagers.includes(team) ? 'AFC' : nfcManagers.includes(team) ? 'NFC' : null;
  const report = useMemo(() => (conf ? buildSeasonReport({
    manager: team, conf, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek,
    standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama
  }) : null), [team, conf, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek, standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama]);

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
  const record = row?.overallRecord;
  const prizeList = report.prizes ? Object.entries(report.prizes).filter(([, n]) => n > 0) : [];
  const tiles = [
    report.row && { label: 'Points for', value: row.pf.toFixed(0), caption: `${ordinal(report.pfRank)} of ${report.leagueSize} teams · ${(weeks.length ? row.pf / weeks.length : 0).toFixed(1)} per week` },
    report.mean != null && report.spread != null && { label: 'Consistency', value: `±${report.spread.toFixed(1)}`, caption: `Typical swing around your ${report.mean.toFixed(1)} average. Lower is steadier.` },
    report.luck && { label: 'Luck', value: signed(report.luck.luck), tone: report.luck.luck >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]', caption: `${STANDINGS_PTS.short} ${report.luck.luck >= 0 ? 'above' : 'below'} what playing everyone each week would have earned (${report.luck.wins.toFixed(1)} vs ${report.luck.expected.toFixed(1)} expected).` },
    report.boomBust && { label: 'Hot & cold weeks', value: `${report.boomBust.boom} / ${report.boomBust.bust}`, caption: 'Top-25% weeks / bottom-25% weeks across the league.' },
    report.projection && { label: 'Vs. projections', value: signed(report.projection.total, 0), tone: report.projection.total >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]', caption: `Points beyond your starters' pregame projections. You beat them in ${report.projection.beat} of ${report.projection.weeks} weeks.` },
    report.sitStart && { label: 'Bench points', value: report.sitStart.left.toFixed(0), caption: `Left on the bench vs. your best possible lineup. You started ${report.sitStart.pct.toFixed(1)}% of it${report.sitStart.worst ? `; worst was Week ${report.sitStart.worst.week} (${report.sitStart.worst.left.toFixed(1)})` : ''}.` },
    report.waiver && { label: 'Waiver wire', value: signed(report.waiver.net, 0), tone: report.waiver.net >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]', caption: `Points over replacement from ${report.waiver.pickups} pickup${report.waiver.pickups === 1 ? '' : 's'}${report.waiver.best ? `. Best: ${report.waiver.best.name} (${signed(report.waiver.best.value, 0)})` : ''}.` },
    report.trades && { label: 'Trades', value: `${report.trades.won}-${report.trades.lost}`, caption: `${report.trades.trades} trade${report.trades.trades === 1 ? '' : 's'}${report.trades.early ? `, ${report.trades.early} too early to grade` : ''}. Lineup points won or lost: ${signed(report.trades.net, 0)}.` },
    report.drama && { label: 'Drama', value: report.drama.score, caption: `Most dramatic player: ${report.drama.top.player} (+${report.drama.top.points}).` }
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
              <div><div className="font-display text-3xl font-black tabular-nums">{record}</div><div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Record</div></div>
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
          <section>
            <h2 className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[var(--text2)]">Highlights</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {best && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--muted)]">Best week</div>
                  <div className="mt-1 font-display text-3xl font-black tabular-nums text-[var(--pos)]">{best.score.toFixed(1)}</div>
                  <div className="mt-1 text-xs text-[var(--text2)]">Week {best.week} · {ordinal(best.leagueRank)} of {best.leagueTeams} that week (league average {best.leagueAvg.toFixed(1)})</div>
                </div>
              )}
              {worst && worst !== best && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--muted)]">Worst week</div>
                  <div className="mt-1 font-display text-3xl font-black tabular-nums text-[var(--neg)]">{worst.score.toFixed(1)}</div>
                  <div className="mt-1 text-xs text-[var(--text2)]">Week {worst.week} · {ordinal(worst.leagueRank)} of {worst.leagueTeams} that week (league average {worst.leagueAvg.toFixed(1)})</div>
                </div>
              )}
              <GameCard title="Biggest win" game={bigWin}><div className="mt-1 text-xs font-bold text-[var(--pos)]">by {bigWin?.margin.toFixed(1)}</div></GameCard>
              <GameCard title="Toughest loss" game={bigLoss}><div className="mt-1 text-xs font-bold text-[var(--neg)]">by {bigLoss ? Math.abs(bigLoss.margin).toFixed(1) : ''}</div></GameCard>
              {closest && closest !== bigWin && closest !== bigLoss && (
                <GameCard title="Closest game" game={closest}>
                  <div className="mt-1 text-xs font-bold text-[var(--text2)]">{closest.margin > 0 ? 'Won' : closest.margin < 0 ? 'Lost' : 'Tied'} by {Math.abs(closest.margin).toFixed(1)}</div>
                </GameCard>
              )}
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[var(--text2)]">Quick hits</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {tiles.map(t => <Tile key={t.label} {...t} />)}
              {prizeList.length > 0 && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--muted)]">Trophy case</div>
                  <ul className="mt-2 space-y-1 text-sm text-[var(--text)]">
                    {prizeList.map(([k, n]) => <li key={k} className="flex justify-between gap-2"><span>{PRIZE_LABELS[k] || k}</span><span className="font-bold tabular-nums">{n}</span></li>)}
                  </ul>
                </div>
              )}
            </div>
          </section>

          <details className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-bold">
              Week by week
              <span className="text-xs font-semibold text-[var(--muted)] group-open:hidden">Show</span>
              <span className="hidden text-xs font-semibold text-[var(--muted)] group-open:inline">Hide</span>
            </summary>
            <div className="overflow-x-auto border-t border-[var(--border)]">
              <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
                <thead className="bg-[var(--surface2)] text-[11px] uppercase text-[var(--text2)]">
                  <tr>
                    <th>Wk</th><th>Score</th><th>League rank</th><th>In-conference</th><th>Cross-conference</th><th className="text-right">Bench left</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/70">
                  {weeks.map(w => (
                    <tr key={w.week}>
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
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
