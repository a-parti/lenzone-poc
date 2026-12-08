import React from 'react';
import { useMatchupPreview } from '../context/MatchupPreviewContext';
import { useNameDisplay } from '../context/NameDisplayContext';
import { CONF_STYLES } from '../lib/theme';
import Abbr from './Abbr';
import TeamMiniLogo from './TeamMiniLogo';
import { lpSpots, hasWildcard } from '../lib/playoffFormat';

// The week at a glance, one row per team: its one score, and how that score did in both of its
// games (in-conference first, then cross-conference), so nobody has to switch views or tap to see
// both. Each conference is sorted by score. Before kickoff the scores are projections (labeled);
// while games are on, the score so far; once the week is final, filled W/L badges and the LP earned.
// Tap a team for both lineups (the matchup preview).

const BADGE = {
  W: 'bg-[var(--pos)] text-[var(--surface)]',
  L: 'bg-[var(--neg)] text-[var(--surface)]',
  T: 'bg-[var(--muted)] text-[var(--surface)]'
};

// Playoff-stakes tags (see computeStakes): color by what's on the line.
const STAKE_STYLE = {
  winIn: 'bg-[var(--pos)]/15 text-[var(--pos)] border-[var(--pos)]/40',
  mustWin: 'bg-[var(--live)]/15 text-[var(--live)] border-[var(--live)]/50',
  bye: 'bg-[var(--accent)]/12 text-[var(--accent)] border-[var(--accent)]/40'
};
const STAKE_BAR = { winIn: 'border-l-[var(--pos)]', mustWin: 'border-l-[var(--live)]', bye: 'border-l-[var(--accent)]' };

function StakeTag({ stake }) {
  if (!stake) return null;
  return <span className={`shrink-0 whitespace-nowrap rounded-full border px-1.5 py-px text-[10px] font-extrabold uppercase tracking-wide ${STAKE_STYLE[stake.kind]}`}>{stake.label}</span>;
}

function opponentIn(pairs, manager) {
  const pair = (pairs || []).find(([a, b]) => a === manager || b === manager);
  return pair ? (pair[0] === manager ? pair[1] : pair[0]) : null;
}

// One of a team's two games: result badge (or IN / X before it's final), opponent, and the
// opponent's score in the same state as the team's own (final, live so far, or projected). While
// live, the badge outline and the opponent's score show who's ahead right now.
function GameChip({ label, opponent, conf, result, myScore, opp }) {
  const { displayName } = useNameDisplay();
  const short = label === 'In-conference' ? 'In-conf' : 'Cross-conf';
  if (!opponent) return <span className="flex-1 min-w-0 text-xs text-[var(--muted)] italic">No {short} game</span>;
  const oppScore = opp?.score;
  const comparable = !result && myScore != null && oppScore != null && opp?.state !== 'proj';
  const lead = comparable ? (myScore > oppScore ? 'ahead' : myScore < oppScore ? 'behind' : 'tied') : null;
  const leadRing = lead === 'ahead' ? 'border-[var(--pos)] text-[var(--pos)]' : lead === 'behind' ? 'border-[var(--neg)] text-[var(--neg)]' : 'border-[var(--border2)] text-[var(--muted)]';
  const oppColor = opp?.state === 'proj' ? 'text-[var(--proj)]' : opp?.state === 'live' ? 'text-[var(--live)]' : 'text-[var(--text2)]';
  const scoreText = oppScore != null ? oppScore.toFixed(2) : null;
  return (
    <span className="flex-1 min-w-0 flex items-center gap-1.5 text-xs sm:text-[13px] text-[var(--text2)]"
      title={`${label}: vs ${displayName(opponent, conf)}${scoreText ? ` (${opp.state === 'proj' ? 'projected ' : opp.state === 'live' ? 'so far ' : ''}${scoreText})` : ''}${lead ? ` · ${lead === 'tied' ? 'tied' : `${lead} right now`}` : ''}`}>
      <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">
        {result && <span className={`px-1.5 rounded text-[11px] font-black ${BADGE[result]}`}>{result}</span>}
        <span className={`${!result && lead ? leadRing.split(' ')[1] : ''}`}>{short === 'In-conf' ? 'In' : 'Cross'}</span>
      </span>
      <span className="flex items-center gap-1.5 min-w-0">
        <TeamMiniLogo manager={opponent} size={16} />
        <span className="truncate min-w-0">{displayName(opponent, conf)}</span>
        {scoreText && <span className={`shrink-0 font-mono text-[11px] sm:text-xs font-bold tabular-nums ${oppColor}`}>{scoreText}</span>}
      </span>
    </span>
  );
}

function TeamRow({ team, rank, isMe, onOpen, stake }) {
  const { displayName } = useNameDisplay();
  const { manager, conf, score, state, proj, intra, cross, lp } = team;
  const scoreColor = state === 'final' ? 'text-[var(--text)]' : state === 'live' ? 'text-[var(--live)]' : 'text-[var(--proj)]';
  return (
    <button
      type="button" onClick={onOpen}
      className={`w-full text-left px-3 py-2 border-l-[3px] transition-colors duration-150 hover:bg-[var(--surface2)]/60 ${
        isMe ? 'border-l-[var(--accent)] bg-[var(--accent)]/10' : stake ? `${STAKE_BAR[stake.kind]} bg-[var(--surface2)]/40` : 'border-l-transparent'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <span className="w-5 shrink-0 text-xs font-bold text-[var(--muted)] tabular-nums">{rank}</span>
        <TeamMiniLogo manager={manager} size={32} />
        <span className="flex flex-1 min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="min-w-0 font-bold text-sm sm:text-[15px] text-[var(--text)] truncate">{displayName(manager, conf)}</span>
          <StakeTag stake={stake} />
        </span>
        <span className="shrink-0 text-right leading-tight">
          <span className={`block font-mono text-lg sm:text-xl font-extrabold tabular-nums ${scoreColor}`}>{score != null ? score.toFixed(2) : '--'}</span>
          <span className={`block text-[11px] font-bold uppercase tracking-wide ${state === 'live' ? 'text-[var(--live)]' : state === 'proj' ? 'text-[var(--proj)]' : 'text-[var(--muted)]'}`}>
            {state === 'final' ? 'Final' : state === 'live' ? (proj != null ? `Live · proj ${proj.toFixed(2)}` : 'Live') : 'Projected'}
          </span>
        </span>
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3 mt-0.5 sm:pl-[3.25rem]">
        <GameChip label="In-conference" opponent={intra.opponent} conf={conf} result={intra.result} myScore={score} opp={intra.opp} />
        <GameChip label="Cross-conference" opponent={cross.opponent} conf={cross.conf} result={cross.result} myScore={score} opp={cross.opp} />
        {lp != null && (
          <span className={`shrink-0 text-xs font-extrabold tabular-nums ${lp > 0 ? 'text-[var(--pos)]' : 'text-[var(--muted)]'}`}>+{lp} <Abbr term="LP" /></span>
        )}
      </div>
    </button>
  );
}

// "Playoff stakes" for the final regular-season week: every in-conference game where at least one side
// has something on the line. For each side: its tag, what a win and a loss mean (seed range, from the
// exact scenarios: "out" = outside the top 5, wild card still possible on PF), and the game's score so
// far (or projected) with who is on track right now. Below, each conference's wild card race: season
// PF with this week's points added as they come in, plus a projected finish while games are on.
// A seed range over every result of the other games: "#3", "#3–#5", "#5 to out", "out".
const rangeOf = (grid, winIntra) => {
  const set = (grid || []).filter(c => c.winIntra === winIntra);
  if (!set.length) return null;
  return { lo: Math.min(...set.map(c => c.minRank)), hi: Math.max(...set.map(c => c.maxRank)) };
};
const rangeText = r => {
  if (!r) return null;
  if (r.lo > lpSpots()) return 'out';
  if (r.hi > lpSpots()) return `#${r.lo} to out`;
  return r.lo === r.hi ? `#${r.lo}` : `#${r.lo}–#${r.hi}`;
};
const rangeTone = r => (!r ? '' : r.hi <= lpSpots() ? 'text-[var(--pos)]' : r.lo <= lpSpots() ? 'text-[var(--live)]' : 'text-[var(--muted)]');

function StakesPanel({ stakes, week, seasonOf, openPreview, projected, isFinal, crossPairs }) {
  const { displayName } = useNameDisplay();
  const otherConf = c => (c === 'AFC' ? 'NFC' : 'AFC');
  const crossOppOf = (m, conf) => {
    const pair = (crossPairs || []).find(p => p.afcTeam === m || p.nfcTeam === m);
    return pair ? (conf === 'AFC' ? pair.nfcTeam : pair.afcTeam) : null;
  };
  const status = (mine, theirs) => {
    if (mine.v == null || theirs.v == null) return null;
    if (mine.state === 'proj') return mine.v > theirs.v ? { text: 'favored', tone: 'text-[var(--muted)]' } : mine.v < theirs.v ? { text: 'underdog', tone: 'text-[var(--muted)]' } : null;
    const w = mine.v > theirs.v ? 1 : mine.v < theirs.v ? -1 : 0;
    const text = isFinal ? (w > 0 ? 'won' : w < 0 ? 'lost' : 'tied') : (w > 0 ? 'winning' : w < 0 ? 'losing' : 'tied');
    return { text, tone: w > 0 ? 'text-[var(--pos)]' : w < 0 ? 'text-[var(--neg)]' : 'text-[var(--muted)]' };
  };
  const scoreCls = st => `font-mono font-extrabold tabular-nums ${st === 'final' ? 'text-[var(--text)]' : st === 'live' ? 'text-[var(--live)]' : 'text-[var(--proj)]'}`;
  const actual = (m, conf) => seasonOf[conf]?.scoreByWeek?.[week]?.[m] || 0;
  // The score to show now: final, live so far, or projected before kickoff.
  const scoreNow = (m, conf) => {
    const a = actual(m, conf);
    if (isFinal) return { v: a, state: 'final' };
    if (a > 0) return { v: a, state: 'live' };
    return projected?.[m] != null ? { v: projected[m], state: 'proj' } : { v: null, state: 'proj' };
  };
  const games = [];
  ['AFC', 'NFC'].forEach(conf => (seasonOf[conf]?.scheduleByWeek?.[week] || []).forEach(([a, b]) => {
    const sa = stakes.tags[a];
    const sb = stakes.tags[b];
    if (sa || sb) games.push({ conf, a, b, sa, sb, rank: Math.min(sa?.rank ?? 9, sb?.rank ?? 9) });
  }));
  games.sort((x, y) => x.rank - y.rank);

  // One team in a stakes game: tag, its in-conference score and status, its cross-conference game
  // (opponent, score, status), and what each result means. When the cross game changes the outcome,
  // all four results are listed; otherwise just win / lose of the in-conference game.
  const sideBlock = (m, st, conf, mine, theirs) => {
    const grid = stakes.grids?.[m] || [];
    const win = rangeOf(grid, true);
    const lose = rangeOf(grid, false);
    const inConf = status(mine, theirs);
    const xOpp = crossOppOf(m, conf);
    const xMine = scoreNow(m, conf);
    const xTheirs = xOpp ? scoreNow(xOpp, otherConf(conf)) : null;
    const xStatus = xOpp ? status(xMine, xTheirs) : null;
    const combo = (wi, wc) => grid.find(c => c.winIntra === wi && c.winCross === wc);
    const crossMatters = Boolean(xOpp) && [true, false].some(wi => {
      const a = combo(wi, true), b = combo(wi, false);
      return a && b && (a.minRank !== b.minRank || a.maxRank !== b.maxRank);
    });
    const comboLine = (wi, wc, label) => {
      const c = combo(wi, wc);
      if (!c) return null;
      const r = { lo: c.minRank, hi: c.maxRank };
      return <span key={label} className="block">{label} → <b className={rangeTone(r)}>{rangeText(r)}</b></span>;
    };
    return (
      <div className="min-w-0 space-y-0.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <TeamMiniLogo manager={m} size={20} />
          <span className="truncate font-bold text-[var(--text)]">{displayName(m, conf)}</span>
          {st ? <StakeTag stake={st} /> : <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">Spoiler, nothing at stake</span>}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
          <span className={`${scoreCls(mine.state)} text-sm`}>{mine.v != null ? mine.v.toFixed(1) : '--'}</span>
          {inConf && <span className={`font-bold ${inConf.tone}`}>{inConf.text}</span>}
        </div>
        {xOpp && (
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[11px] text-[var(--text2)]">
            <span className="font-semibold text-[var(--muted)]">{otherConf(conf)} game:</span>
            <span>vs</span>
            <TeamMiniLogo manager={xOpp} size={14} />
            <span className="truncate">{displayName(xOpp, otherConf(conf))}</span>
            <span className={scoreCls(xTheirs.state)}>{xTheirs.v != null ? xTheirs.v.toFixed(1) : '--'}</span>
            {xStatus && <span className={`font-bold ${xStatus.tone}`}>{xStatus.text}</span>}
          </div>
        )}
        {st && (crossMatters ? (
          <div className="text-[11px] leading-snug text-[var(--text2)]">
            {comboLine(true, true, 'Win both')}
            {comboLine(true, false, `Win ${conf} game only`)}
            {comboLine(false, true, `Win ${otherConf(conf)} game only`)}
            {comboLine(false, false, 'Lose both')}
          </div>
        ) : (win || lose) && (
          <div className="text-[11px] leading-snug text-[var(--text2)]">
            {win && <>Win {conf} game → <b className={rangeTone(win)}>{rangeText(win)}</b></>}
            {win && lose && <span className="text-[var(--muted)]"> · </span>}
            {lose && <>Lose → <b className={rangeTone(lose)}>{rangeText(lose)}</b></>}
            {xOpp && <span className="block text-[var(--muted)]">{otherConf(conf)} game doesn&apos;t change it</span>}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-[var(--live)]/50 bg-[var(--surface)] overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface2)] px-3 py-2">
        <b className="font-display text-base font-extrabold text-[var(--text)]">Playoff stakes</b>
        <span className="text-[11px] text-[var(--muted)]">Week {week}, the last regular-season week · seed ranges cover every result of the other games · tap a game for lineups</span>
      </div>
      {games.length === 0 ? (
        <p className="px-3 py-2 text-sm text-[var(--muted)]">No in-conference game this week decides a playoff spot or a bye.</p>
      ) : (
        <ul className="divide-y divide-[var(--border)]/70">
          {games.map(g => {
            const sa = scoreNow(g.a, g.conf);
            const sb = scoreNow(g.b, g.conf);
            return (
              <li key={g.a + g.b}>
                <button type="button" onClick={() => openPreview(g.a, g.conf, week)}
                  className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 px-3 py-2.5 text-left text-sm hover:bg-[var(--surface2)]/60 sm:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
                  <span className={`mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${CONF_STYLES[g.conf].badge}`}>{g.conf}</span>
                  {sideBlock(g.a, g.sa, g.conf, sa, sb)}
                  <span className="hidden self-center text-xs font-bold text-[var(--muted)] sm:block">vs</span>
                  <span className="col-start-2 sm:col-start-auto">{sideBlock(g.b, g.sb, g.conf, sb, sa)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {/* Wild card race, one table per conference. Every team that can finish outside the top 5 is
          listed: teams already out of it for sure, and top-5 teams that could still drop into the race
          (with their seed today). Sorted by projected season PF (final PF once the week is done); the
          gap is to the best team that's in the race for sure. */}
      {hasWildcard() && (
      <div className="border-t border-[var(--border)] px-3 py-2">
        <div className="mb-1.5">
          <b className="font-display text-sm font-extrabold text-[var(--text)]">Wild card race (seed {lpSpots() + 1})</b>
          <p className="text-[11px] leading-snug text-[var(--muted)]">
            Seed {lpSpots() + 1} goes to the team with the most season <Abbr term="PF" /> among everyone who finishes outside the top {lpSpots()} on <Abbr term="LP" />.
            Teams marked <i>in the top {lpSpots()} now</i> only join the race if they drop out of it.
          </p>
        </div>
        <div className="grid gap-x-6 gap-y-3 lg:grid-cols-2">
          {['AFC', 'NFC'].map(conf => {
            const pool = (stakes.pools[conf] || [])
              .map(p => {
                const a = actual(p.manager, conf);
                const finish = isFinal ? a : (projected?.[p.manager] ?? a);
                return { ...p, now: p.pf + a, proj: p.pf + finish };
              })
              .sort((x, y) => (isFinal ? y.now - x.now : y.proj - x.proj));
            if (!pool.length) return null;
            const key = isFinal ? 'now' : 'proj';
            const holder = pool.find(p => p.sure) || pool[0];
            return (
              <div key={conf} className="min-w-0">
                <div className="grid grid-cols-[minmax(0,1fr)_4rem_4rem_3.75rem] items-baseline gap-x-2 border-b border-[var(--border)]/60 pb-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
                  <span><span className={`mr-1 rounded-full px-1.5 py-px ${CONF_STYLES[conf].badge}`}>{conf}</span>Team</span>
                  <span className="text-right">{isFinal ? 'Final PF' : 'PF now'}</span>
                  <span className="text-right">{isFinal ? '' : 'Proj. end'}</span>
                  <span className="text-right">Gap</span>
                </div>
                <ol className="divide-y divide-[var(--border)]/40 text-xs">
                  {pool.map(p => {
                    const isHolder = p === holder;
                    const gap = p[key] - holder[key];
                    return (
                      <li key={p.manager} className={`grid grid-cols-[minmax(0,1fr)_4rem_4rem_3.75rem] items-center gap-x-2 py-1 ${p.sure ? '' : 'opacity-80'}`}>
                        <span className="flex min-w-0 items-center gap-1.5">
                          <TeamMiniLogo manager={p.manager} size={16} />
                          <span className="min-w-0">
                            <span className={`block truncate ${isHolder ? 'font-bold text-[var(--text)]' : 'text-[var(--text2)]'}`}>{displayName(p.manager, conf)}</span>
                            <span className="block text-[10px] leading-tight text-[var(--muted)]">
                              {p.sure
                                ? (isHolder ? (isFinal ? 'won the wild card' : 'holds it now') : `outside the top ${lpSpots()}`)
                                : <>in the top {lpSpots()} now (#{p.rank}){gap > 0 ? ', would lead if they drop' : ''}</>}
                            </span>
                          </span>
                        </span>
                        <span className="text-right font-mono tabular-nums text-[var(--text2)]">{p.now.toFixed(1)}</span>
                        <span className="text-right font-mono tabular-nums text-[var(--proj)]">{isFinal ? '' : p.proj.toFixed(1)}</span>
                        <span className={`text-right font-mono tabular-nums ${isHolder ? 'text-[var(--live)] font-bold' : gap > 0 ? 'text-[var(--pos)]' : 'text-[var(--muted)]'}`}>
                          {isHolder ? 'leader' : `${gap > 0 ? '+' : ''}${gap.toFixed(1)}`}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </div>
      </div>
      )}
      <p className="border-t border-[var(--border)] px-3 py-1.5 text-[11px] text-[var(--muted)]">
        {hasWildcard()
          ? <>In the results above, &ldquo;out&rdquo; means outside the top {lpSpots()} on <Abbr term="LP" />; those teams are in the wild card race.</>
          : <>In the results above, &ldquo;out&rdquo; means outside the top {lpSpots()}: no playoffs.</>}
      </p>
    </div>
  );
}

export default function WeekGames({ week, afcSeason, nfcSeason, crossPairs, projected, isFinal, myTeam, stakes }) {
  const { openPreview } = useMatchupPreview();
  const seasonOf = { AFC: afcSeason, NFC: nfcSeason };
  const actualOf = (m, conf) => seasonOf[conf]?.scoreByWeek?.[week]?.[m];

  // A team's score line: final, live (score so far + projected final), or projected.
  const scoreOf = (m, conf) => {
    const actual = actualOf(m, conf);
    if (isFinal) return { score: actual ?? null, state: 'final', proj: null };
    if (actual > 0) return { score: actual, state: 'live', proj: projected?.[m] ?? null };
    return { score: projected?.[m] ?? null, state: 'proj', proj: null };
  };
  const resultOf = (mine, theirs) => {
    if (!isFinal || !(mine > 0 && theirs > 0)) return null;
    return mine > theirs ? 'W' : mine < theirs ? 'L' : 'T';
  };

  const buildConf = (conf) => {
    const otherConf = conf === 'AFC' ? 'NFC' : 'AFC';
    const managers = (seasonOf[conf]?.scheduleByWeek?.[week] || []).flat();
    return managers.map(m => {
      const line = scoreOf(m, conf);
      const intraOpp = opponentIn(seasonOf[conf]?.scheduleByWeek?.[week], m);
      const pair = crossPairs.find(p => p.afcTeam === m || p.nfcTeam === m);
      const crossOpp = pair ? (pair.afcTeam === m ? pair.nfcTeam : pair.afcTeam) : null;
      const intraResult = resultOf(actualOf(m, conf), actualOf(intraOpp, conf));
      const crossResult = resultOf(actualOf(m, conf), actualOf(crossOpp, otherConf));
      const worth = { W: 1, T: 0.5, L: 0 };
      const lp = isFinal && (intraResult || crossResult)
        ? (intraResult ? worth[intraResult] * 2 : 0) + (crossResult ? worth[crossResult] : 0)
        : null;
      return {
        manager: m, conf, ...line,
        intra: { opponent: intraOpp, result: intraResult, opp: intraOpp ? scoreOf(intraOpp, conf) : null },
        cross: { opponent: crossOpp, conf: otherConf, result: crossResult, opp: crossOpp ? scoreOf(crossOpp, otherConf) : null },
        lp
      };
    }).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  };
  const confs = ['AFC', 'NFC'].map(conf => ({ conf, teams: buildConf(conf) }));

  return (
    <section className="space-y-2">
      <h2 className="sr-only">Week {week} games</h2>
      <p className="text-xs text-[var(--muted)]">
        Each score plays two games: <span className="font-semibold text-[var(--text2)]">in-conf</span> (win = 2 <Abbr term="LP" />)
        and <span className="font-semibold text-[var(--text2)]">cross-conf</span> (win = 1). Tap a team for lineups.
      </p>
      {stakes && <StakesPanel stakes={stakes} week={week} seasonOf={seasonOf} openPreview={openPreview} projected={projected} isFinal={isFinal} crossPairs={crossPairs} />}
      {confs.every(c => c.teams.length === 0) ? (
        <p className="text-sm text-[var(--muted)] italic">No games scheduled for this week yet.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {confs.map(({ conf, teams }) => (
            <div key={conf} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[var(--surface2)] border-b border-[var(--border)]">
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${CONF_STYLES[conf].badge}`}>{conf}</span>
                <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--muted)]">Highest score first</span>
              </div>
              <div className="divide-y divide-[var(--border)]/70">
                {teams.map((team, i) => (
                  <TeamRow key={team.manager} team={team} rank={i + 1} isMe={team.manager === myTeam} stake={stakes?.tags?.[team.manager]} onOpen={() => openPreview(team.manager, conf, week)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
