import { lpSpots, hasWildcard, byeSpots } from './playoffFormat';
// All numbers here are computed from real Sleeper scores. Where real data doesn't exist yet
// (a team with zero games logged), we fall back to a league-average prior for simulation
// purposes only -- never displayed as if it were a verified fact.

export const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
export const stdev = (arr, mean) => Math.sqrt(arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length);

function erf(x) {
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const t = 1 / (1 + p * x);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return sign * y;
}

// Probability team A (mean/std) outscores team B (mean/std), via normal approximation
export function winProbability(meanA, stdA, meanB, stdB) {
  const diffMean = meanA - meanB;
  const diffStd = Math.sqrt(stdA * stdA + stdB * stdB) || 1;
  const z = diffMean / (diffStd * Math.SQRT2);
  return 0.5 * (1 + erf(z));
}

// Pregame win % from that week's two projected totals alone, before any real scoring history
// exists to measure a team's actual variance. Sleeper/ESPN/etc model win% as P(TeamA > TeamB)
// from each team's projected mean *and* variance; we don't have a real variance figure from the
// RotoWire projection feed pre-season, so this assumes a fixed 25% coefficient of variation as a
// stand-in -- a reasonable rough estimate, not a precise or sourced number. Once real weekly
// scores exist, winProbability() above (using each team's own measured std) takes over instead.
const ROUGH_PROJECTION_CV = 0.25;
export function roughWinProbability(myProjected, oppProjected) {
  if (myProjected == null || oppProjected == null) return null;
  const myStd = Math.max(myProjected * ROUGH_PROJECTION_CV, 1);
  const oppStd = Math.max(oppProjected * ROUGH_PROJECTION_CV, 1);
  return winProbability(myProjected, myStd, oppProjected, oppStd);
}

// Seeded PRNG (mulberry32) so a given seed always reproduces the same simulated sequence --
// needed so playoff % is identical for every viewer and only changes when the seed (completed week) does.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianRandom(mean, std, rng = Math.random) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return Math.max(0, mean + z * std);
}

// maxWeek must be the latest FULLY COMPLETED week -- otherwise a manager's in-progress live score
// this week gets counted as a "finished game" whose mean equals that partial score, badly skewing
// every downstream stat (win %, Monte Carlo playoff odds baseline) toward whoever's ahead right now.
export function buildHistory(scoreByWeek, maxWeek) {
  const history = {};
  Object.entries(scoreByWeek).forEach(([week, weekMap]) => {
    if (Number(week) > maxWeek) return;
    Object.entries(weekMap).forEach(([mgr, pts]) => {
      if (pts > 0) {
        if (!history[mgr]) history[mgr] = [];
        history[mgr].push(pts);
      }
    });
  });
  return history;
}

// Early-season shrinkage: blend a manager's own mean toward the league mean, weighted as if the
// league mean were worth this many "phantom" games. With only 1-2 real games, a single fluky high
// or low week otherwise gets treated as that team's true talent level for the ENTIRE rest of a
// 17-week Monte Carlo simulation, producing wildly overconfident playoff-odds swings. This doesn't
// change the DISPLAYED score/PF anywhere -- it only tempers the simulation's assumed skill level
// until there's enough real data to trust it on its own; the weight matters less and less as
// `gamesPlayed` grows (self-correcting over the season), so this is a one-time tuning constant,
// not something that needs revisiting week to week.
//
// Value chosen by simulating against real Week-1 AFC data (12 teams, real scores) at several
// weights: 3 phantom games (the original pick) reproduced the actual reported bug -- a team could
// land at ~3-5% after a single game purely from one so-so week extrapolated over 13 more weeks at
// full confidence. 12 phantom games keeps the model still respecting real week-1 results (the
// eventual high-PF teams still lead, ~75% vs ~18%) without pinning anyone near the 0%/100%
// extremes a single week of data can't actually support this early.
const SHRINKAGE_PHANTOM_GAMES = 12;

// A displayed 100% / 0% must mean mathematically settled, not "every simulation happened to agree".
// Clinched = fewer than `lockedSpots` conference rivals can still reach this team's current LP (a rival
// that can only TIE on LP still counts, since the PF tiebreak could go either way): 5 for a playoff
// spot, 2 for a bye. Nobody is eliminated from the playoffs while games remain: the seed-6 wildcard is
// a PF race and PF has no ceiling. Every other team stays strictly inside (0, 100).
const UNSETTLED_ODDS_FLOOR = 0.1;
const UNSETTLED_ODDS_CEILING = 99.9;

// Without a wild card a team CAN be eliminated: when at least `lockedSpots` rivals already have more LP
// than it could possibly reach.
function settlePlayoffOdds(rawOdds, managers, state, maxGainByManager, gamesRemain, lockedSpots = lpSpots(), canEliminate = !hasWildcard()) {
  if (!gamesRemain) return rawOdds;
  const settled = {};
  managers.forEach(m => {
    const threats = managers.filter(o => o !== m && state[o].pts + (maxGainByManager[o] || 0) >= state[m].pts).length;
    const surelyAhead = managers.filter(o => o !== m && state[o].pts > state[m].pts + (maxGainByManager[m] || 0)).length;
    settled[m] = threats < lockedSpots
      ? 100
      : canEliminate && surelyAhead >= lockedSpots
        ? 0
        : Math.min(UNSETTLED_ODDS_CEILING, Math.max(UNSETTLED_ODDS_FLOOR, rawOdds[m]));
  });
  return settled;
}

export function computeStats(history, managers) {
  const allScores = Object.values(history).flat();
  const leagueMean = allScores.length ? avg(allScores) : 100;
  const leagueStd = allScores.length ? (stdev(allScores, leagueMean) || 20) : 20;
  const stats = {};
  managers.forEach(m => {
    const scores = history[m] || [];
    const gamesPlayed = scores.length;
    const rawMean = gamesPlayed > 0 ? avg(scores) : leagueMean;
    const mean = gamesPlayed > 0
      ? (gamesPlayed * rawMean + SHRINKAGE_PHANTOM_GAMES * leagueMean) / (gamesPlayed + SHRINKAGE_PHANTOM_GAMES)
      : leagueMean;
    // A team's own spread from only a few games is unreliable (three similar scores can give a
    // spread of ~1 point, which made live win odds absurdly confident). Pool it with the league's
    // spread the same way the mean is shrunk: SHRINKAGE_PHANTOM_GAMES worth of league variance.
    const ownVariance = gamesPlayed > 1 ? Math.pow(stdev(scores, rawMean) || leagueStd, 2) : leagueStd * leagueStd;
    const ownWeight = Math.max(0, gamesPlayed - 1);
    const std = Math.sqrt(
      (ownWeight * ownVariance + SHRINKAGE_PHANTOM_GAMES * leagueStd * leagueStd) / (ownWeight + SHRINKAGE_PHANTOM_GAMES)
    );
    stats[m] = { mean, std, gamesPlayed };
  });
  return stats;
}

// Locks seeds 1-5 by total Standings Pts, then awards seed 6 to the highest-PF team among the
// remaining 7 -- the same rule as seedConference()/rankConference(), applied to simulated end-states.
// Seeds 1-2 (the top two by Standings Pts) also count toward byeCounts, matching buildPostseasonSeeds.
function playoffTeams(managers, state) {
  const sorted = managers
    .map(m => ({ manager: m, pts: state[m].pts, pf: state[m].pf }))
    .sort((a, b) => b.pts - a.pts || b.pf - a.pf);
  const locked = sorted.slice(0, lpSpots());
  const remaining = sorted.slice(lpSpots());
  const wildcard = hasWildcard() ? [...remaining].sort((a, b) => b.pf - a.pf)[0] : null;
  return {
    playoff: [...locked, ...(wildcard ? [wildcard] : [])].map(t => t.manager),
    bye: sorted.slice(0, byeSpots()).map(t => t.manager)
  };
}

function tallyPlayoffTeams(managers, state, counts, byeCounts) {
  const { playoff, bye } = playoffTeams(managers, state);
  playoff.forEach(m => counts[m]++);
  bye.forEach(m => byeCounts[m]++);
}

// Plays one simulated week into `state`. `onGame(key, winner)` (optional) reports each game's
// winner -- key is "intra:A|B" or "cross:AFCTEAM|NFCTEAM" -- so callers can condition on outcomes.
function simulateWeek(state, { afcPairs, nfcPairs, crossPairs }, afcStats, nfcStats, rng, onGame) {
  const weekScores = {};
  const resolveIntra = (pairs, stats) => {
    pairs.forEach(([mA, mB]) => {
      if (!state[mA] || !state[mB]) return;
      const sA = stats[mA] || { mean: 100, std: 20 };
      const sB = stats[mB] || { mean: 100, std: 20 };
      const scoreA = gaussianRandom(sA.mean, sA.std, rng);
      const scoreB = gaussianRandom(sB.mean, sB.std, rng);
      weekScores[mA] = scoreA;
      weekScores[mB] = scoreB;
      state[mA].pf += scoreA;
      state[mB].pf += scoreB;
      if (scoreA > scoreB) state[mA].pts += 2.0;
      else if (scoreB > scoreA) state[mB].pts += 2.0;
      else { state[mA].pts += 1.0; state[mB].pts += 1.0; }
      if (onGame) onGame(`intra:${mA}|${mB}`, scoreA > scoreB ? mA : scoreB > scoreA ? mB : null);
    });
  };
  resolveIntra(afcPairs, afcStats);
  resolveIntra(nfcPairs, nfcStats);

  crossPairs.forEach(m => {
    const a = weekScores[m.afcTeam];
    const n = weekScores[m.nfcTeam];
    if (a == null || n == null || !state[m.afcTeam] || !state[m.nfcTeam]) return;
    if (a > n) state[m.afcTeam].pts += 1.0;
    else if (n > a) state[m.nfcTeam].pts += 1.0;
    else { state[m.afcTeam].pts += 0.5; state[m.nfcTeam].pts += 0.5; }
    if (onGame) onGame(`cross:${m.afcTeam}|${m.nfcTeam}`, a > n ? m.afcTeam : n > a ? m.nfcTeam : null);
  });
}

// Monte Carlo playoff odds for BOTH conferences at once. Each remaining week's intra-conference
// games AND that same week's interconference games are resolved from the SAME simulated weekly
// score per team (exactly like the real scoring: one real weekly score decides both matchups) --
// so a team's simulated interconference wins (+1.0 pt) are counted, not just intra wins (+2.0 pt).
export function simulateCombinedPlayoffOdds(
  afcManagers, nfcManagers, afcBaseList, nfcBaseList, afcStats, nfcStats,
  afcScheduleByWeek, nfcScheduleByWeek, crossSchedule, latestCompletedWeek, seasonWeeks, simulations = 10000
) {
  // Seeded on latestCompletedWeek alone -- identical for every viewer, and only moves when a week finishes.
  const rng = mulberry32(latestCompletedWeek + 1);
  const remainingWeeks = [];
  for (let w = latestCompletedWeek + 1; w <= seasonWeeks; w++) {
    remainingWeeks.push({
      afcPairs: afcScheduleByWeek[w] || [],
      nfcPairs: nfcScheduleByWeek[w] || [],
      crossPairs: crossSchedule.filter(m => m.week === w)
    });
  }

  const afcCounts = {}; afcManagers.forEach(m => afcCounts[m] = 0);
  const nfcCounts = {}; nfcManagers.forEach(m => nfcCounts[m] = 0);
  const afcByeCounts = {}; afcManagers.forEach(m => afcByeCounts[m] = 0);
  const nfcByeCounts = {}; nfcManagers.forEach(m => nfcByeCounts[m] = 0);

  for (let sim = 0; sim < simulations; sim++) {
    const state = {};
    afcBaseList.forEach(t => state[t.manager] = { pts: t.totalPts, pf: t.pf });
    nfcBaseList.forEach(t => state[t.manager] = { pts: t.totalPts, pf: t.pf });

    remainingWeeks.forEach(week => simulateWeek(state, week, afcStats, nfcStats, rng));

    tallyPlayoffTeams(afcManagers, state, afcCounts, afcByeCounts);
    tallyPlayoffTeams(nfcManagers, state, nfcCounts, nfcByeCounts);
  }

  // Most LP each team could still add: 2.0 per remaining intra game + 1.0 per remaining cross game.
  const maxGain = {};
  remainingWeeks.forEach(({ afcPairs, nfcPairs, crossPairs }) => {
    [...afcPairs, ...nfcPairs].flat().forEach(m => { maxGain[m] = (maxGain[m] || 0) + 2.0; });
    crossPairs.forEach(m => [m.afcTeam, m.nfcTeam].forEach(t => { maxGain[t] = (maxGain[t] || 0) + 1.0; }));
  });
  const current = {};
  [...afcBaseList, ...nfcBaseList].forEach(t => current[t.manager] = { pts: t.totalPts });
  const gamesRemain = remainingWeeks.some(w => w.afcPairs.length || w.nfcPairs.length || w.crossPairs.length);

  const pct = (managers, counts) => Object.fromEntries(managers.map(m => [m, (counts[m] / simulations) * 100]));
  return {
    afcOdds: settlePlayoffOdds(pct(afcManagers, afcCounts), afcManagers, current, maxGain, gamesRemain),
    nfcOdds: settlePlayoffOdds(pct(nfcManagers, nfcCounts), nfcManagers, current, maxGain, gamesRemain),
    afcByeOdds: settlePlayoffOdds(pct(afcManagers, afcByeCounts), afcManagers, current, maxGain, gamesRemain, byeSpots(), true),
    nfcByeOdds: settlePlayoffOdds(pct(nfcManagers, nfcByeCounts), nfcManagers, current, maxGain, gamesRemain, byeSpots(), true)
  };
}

// "Who to Root For": one Monte Carlo over the rest of the season where NEXT week's games are
// tracked individually. For every manager and every next-week game they are not in, it compares
// their odds when each side wins. Same completed-week-only inputs and seed as the playoff odds, so
// it never moves during live games. Odds are for a playoff spot, or for a bye once the spot is a
// near-lock. Returns { [manager]: { metric, base, picks: [{ key, kind, winner, loser, ifWin, ifLose, swing }] } }.
export function simulateRootingGuide(
  afcManagers, nfcManagers, afcBaseList, nfcBaseList, afcStats, nfcStats,
  afcScheduleByWeek, nfcScheduleByWeek, crossSchedule, latestCompletedWeek, seasonWeeks, simulations = 20000
) {
  const nextWeek = latestCompletedWeek + 1;
  if (nextWeek > seasonWeeks) return {};
  const rng = mulberry32(latestCompletedWeek + 1);
  const weeks = [];
  for (let w = nextWeek; w <= seasonWeeks; w++) {
    weeks.push({
      afcPairs: afcScheduleByWeek[w] || [],
      nfcPairs: nfcScheduleByWeek[w] || [],
      crossPairs: crossSchedule.filter(m => m.week === w)
    });
  }

  const everyone = [...afcManagers, ...nfcManagers];
  const afcSet = new Set(afcManagers);
  const nfcSet = new Set(nfcManagers);
  const base = {};
  // tally[manager][gameKey][winner] = { n, playoff, bye }
  const tally = {};
  everyone.forEach(m => { base[m] = { n: 0, playoff: 0, bye: 0 }; tally[m] = {}; });

  for (let sim = 0; sim < simulations; sim++) {
    const state = {};
    afcBaseList.forEach(t => state[t.manager] = { pts: t.totalPts, pf: t.pf });
    nfcBaseList.forEach(t => state[t.manager] = { pts: t.totalPts, pf: t.pf });

    const outcomes = [];
    weeks.forEach((week, i) => simulateWeek(state, week, afcStats, nfcStats, rng, i === 0 ? (key, winner) => outcomes.push([key, winner]) : undefined));

    const afc = playoffTeams(afcManagers, state);
    const nfc = playoffTeams(nfcManagers, state);
    const made = new Set([...afc.playoff, ...nfc.playoff]);
    const byes = new Set([...afc.bye, ...nfc.bye]);
    everyone.forEach(m => {
      base[m].n++;
      if (made.has(m)) base[m].playoff++;
      if (byes.has(m)) base[m].bye++;
    });
    outcomes.forEach(([key, winner]) => {
      if (!winner) return;
      const [a, b] = key.slice(key.indexOf(':') + 1).split('|');
      // An intra-conference game only matters to that conference; a cross game matters to both.
      const sameConf = key.startsWith('intra:') ? (afcSet.has(a) ? afcSet : nfcSet) : null;
      everyone.forEach(m => {
        if (m === a || m === b || (sameConf && !sameConf.has(m))) return;
        const cell = ((tally[m][key] ||= {})[winner] ||= { n: 0, playoff: 0, bye: 0 });
        cell.n++;
        if (made.has(m)) cell.playoff++;
        if (byes.has(m)) cell.bye++;
      });
    });
  }

  const MIN_SAMPLES = 300;
  const result = {};
  everyone.forEach(m => {
    const playoffPct = (base[m].playoff / base[m].n) * 100;
    const metric = playoffPct >= 99.5 ? 'bye' : 'playoff';
    const picks = [];
    Object.entries(tally[m]).forEach(([key, cells]) => {
      const sides = Object.entries(cells);
      if (sides.length < 2 || sides.some(([, c]) => c.n < MIN_SAMPLES)) return;
      const [[teamA, a], [teamB, b]] = sides;
      const pctA = (a[metric] / a.n) * 100;
      const pctB = (b[metric] / b.n) * 100;
      const [winner, ifWin, loser, ifLose] = pctA >= pctB ? [teamA, pctA, teamB, pctB] : [teamB, pctB, teamA, pctA];
      picks.push({ key, kind: key.startsWith('cross:') ? 'cross' : 'intra', winner, loser, ifWin, ifLose, swing: ifWin - ifLose });
    });
    picks.sort((x, y) => y.swing - x.swing);
    result[m] = { metric, base: metric === 'bye' ? (base[m].bye / base[m].n) * 100 : playoffPct, picks };
  });
  return result;
}

// Real cross-conference results: compares each pairing's actual weekly Sleeper scores.
// `maxWeek` should be the latest FULLY COMPLETED week (not seasonWeeks) wherever this feeds
// standings/records that must not move mid-week from live in-progress scores.
export function computeCrossRecords(schedule, afcSeason, nfcSeason, maxWeek) {
  const records = {};
  const bump = (m) => { if (!records[m]) records[m] = { wins: 0, losses: 0, ties: 0, pts: 0 }; return records[m]; };
  for (let w = 1; w <= maxWeek; w++) {
    const afcWeek = afcSeason.scoreByWeek[w] || {};
    const nfcWeek = nfcSeason.scoreByWeek[w] || {};
    schedule.filter(m => m.week === w).forEach(m => {
      const aScore = afcWeek[m.afcTeam];
      const nScore = nfcWeek[m.nfcTeam];
      if (!(aScore > 0 && nScore > 0)) return;
      const a = bump(m.afcTeam);
      const n = bump(m.nfcTeam);
      if (aScore > nScore) { a.wins++; a.pts += 1.0; n.losses++; }
      else if (nScore > aScore) { n.wins++; n.pts += 1.0; a.losses++; }
      else { a.ties++; n.ties++; a.pts += 0.5; n.pts += 0.5; }
    });
  }
  return records;
}

// Points Against: for each real intra-conference week played, sum the opponent's actual score.
// Sleeper's own roster settings don't reliably expose this field, so it's computed directly from
// the same real weekly matchup data used everywhere else. `maxWeek` caps this to fully-completed weeks.
export function computePointsAgainst(managers, season, maxWeek) {
  const pa = {};
  managers.forEach(m => pa[m] = 0);
  Object.entries(season.scheduleByWeek).forEach(([week, pairs]) => {
    if (Number(week) > maxWeek) return;
    pairs.forEach(([a, b]) => {
      const scoreA = season.scoreByWeek[week]?.[a] || 0;
      const scoreB = season.scoreByWeek[week]?.[b] || 0;
      if (pa[a] !== undefined) pa[a] += scoreB;
      if (pa[b] !== undefined) pa[b] += scoreA;
    });
  });
  return pa;
}

// Cross-conference Points Against: the same idea as computePointsAgainst, but for each manager's
// interconference opponent each week (the cross `schedule` array, not either conference's own
// intra schedule). Standings' PA needs BOTH -- a manager plays one intra AND one inter game most
// weeks, and only counting the intra one understates real points allowed.
export function computeCrossPointsAgainst(managers, schedule, afcSeason, nfcSeason, maxWeek) {
  const pa = {};
  managers.forEach(m => pa[m] = 0);
  schedule.forEach(({ week, afcTeam, nfcTeam }) => {
    if (week > maxWeek) return;
    const aScore = afcSeason.scoreByWeek[week]?.[afcTeam] || 0;
    const nScore = nfcSeason.scoreByWeek[week]?.[nfcTeam] || 0;
    if (!(aScore > 0 && nScore > 0)) return;
    if (pa[afcTeam] !== undefined) pa[afcTeam] += nScore;
    if (pa[nfcTeam] !== undefined) pa[nfcTeam] += aScore;
  });
  return pa;
}

// How many real intra-conference games a manager has actually played through maxWeek -- the
// denominator for PF/PA AVERAGES (not season totals). Counts real participation directly (both
// sides posted a real score) rather than assuming one game per week, in case of any schedule gaps.
export function computeIntraGamesPlayed(manager, season, maxWeek) {
  let count = 0;
  Object.entries(season.scheduleByWeek).forEach(([week, pairs]) => {
    if (Number(week) > maxWeek) return;
    pairs.forEach(([a, b]) => {
      if (a !== manager && b !== manager) return;
      const scoreA = season.scoreByWeek[week]?.[a] || 0;
      const scoreB = season.scoreByWeek[week]?.[b] || 0;
      if (scoreA > 0 && scoreB > 0) count++;
    });
  });
  return count;
}

// Same idea for cross-conference games, from the cross `schedule` array.
export function computeInterGamesPlayed(manager, schedule, afcSeason, nfcSeason, maxWeek) {
  let count = 0;
  schedule.forEach(({ week, afcTeam, nfcTeam }) => {
    if (week > maxWeek || (afcTeam !== manager && nfcTeam !== manager)) return;
    const aScore = afcSeason.scoreByWeek[week]?.[afcTeam] || 0;
    const nScore = nfcSeason.scoreByWeek[week]?.[nfcTeam] || 0;
    if (aScore > 0 && nScore > 0) count++;
  });
  return count;
}

// In-conference record/points/PF computed purely from real posted scores through maxWeek --
// replaces trusting Sleeper's live roster.settings.wins/losses/ties/fpts, which Sleeper updates
// live all week (the same live-mid-week problem this fix targets).
export function computeInConfRecord(managers, season, maxWeek) {
  const records = {};
  managers.forEach(m => { records[m] = { wins: 0, losses: 0, ties: 0, pf: 0 }; });
  for (let w = 1; w <= maxWeek; w++) {
    (season.scheduleByWeek[w] || []).forEach(([a, b]) => {
      const scoreA = season.scoreByWeek[w]?.[a] || 0;
      const scoreB = season.scoreByWeek[w]?.[b] || 0;
      if (!(scoreA > 0 && scoreB > 0)) return;
      if (records[a]) records[a].pf += scoreA;
      if (records[b]) records[b].pf += scoreB;
      if (scoreA > scoreB) { if (records[a]) records[a].wins++; if (records[b]) records[b].losses++; }
      else if (scoreB > scoreA) { if (records[b]) records[b].wins++; if (records[a]) records[a].losses++; }
      else { if (records[a]) records[a].ties++; if (records[b]) records[b].ties++; }
    });
  }
  return records;
}

export function computeCrossWeekRecord(pairsForWeek, afcWeek, nfcWeek) {
  let afcWins = 0, nfcWins = 0, ties = 0, counted = 0;
  pairsForWeek.forEach(m => {
    const aScore = afcWeek[m.afcTeam];
    const nScore = nfcWeek[m.nfcTeam];
    if (aScore > 0 && nScore > 0) {
      counted++;
      if (aScore > nScore) afcWins++;
      else if (nScore > aScore) nfcWins++;
      else ties++;
    }
  });
  return { afcWins, nfcWins, ties, counted };
}

// projectedScoreByManager (optional): { manager: blendedProjectedFinalTotal }, used to also surface
// a projected-final closest/blowout margin while the week is still live (not yet fully completed).
export function computeWeeklyAwards(afcSeason, nfcSeason, week, projectedScoreByManager = null) {
  const afcWeek = afcSeason.scoreByWeek[week] || {};
  const nfcWeek = nfcSeason.scoreByWeek[week] || {};
  const entries = [
    ...Object.entries(afcWeek).filter(([, pts]) => pts > 0).map(([manager, points]) => ({ manager, conf: "AFC", points })),
    ...Object.entries(nfcWeek).filter(([, pts]) => pts > 0).map(([manager, points]) => ({ manager, conf: "NFC", points }))
  ];
  if (entries.length === 0) return null;

  const highScore = [...entries].sort((a, b) => b.points - a.points)[0];
  const lowScore = [...entries].sort((a, b) => a.points - b.points)[0];

  const games = [
    ...(afcSeason.scheduleByWeek[week] || []).map(([a, b]) => ({ a, b, sa: afcWeek[a] || 0, sb: afcWeek[b] || 0 })),
    ...(nfcSeason.scheduleByWeek[week] || []).map(([a, b]) => ({ a, b, sa: nfcWeek[a] || 0, sb: nfcWeek[b] || 0 }))
  ].filter(g => g.sa > 0 && g.sb > 0).map(g => ({ ...g, margin: Math.abs(g.sa - g.sb) }));

  const closest = games.length ? [...games].sort((a, b) => a.margin - b.margin)[0] : null;
  const blowout = games.length ? [...games].sort((a, b) => b.margin - a.margin)[0] : null;

  let projectedClosest = null;
  let projectedBlowout = null;
  let projectedHighScore = null;
  let projectedLowScore = null;
  if (projectedScoreByManager) {
    const projGames = [
      ...(afcSeason.scheduleByWeek[week] || []),
      ...(nfcSeason.scheduleByWeek[week] || [])
    ]
      .map(([a, b]) => ({ a, b, sa: projectedScoreByManager[a], sb: projectedScoreByManager[b] }))
      .filter(g => g.sa != null && g.sb != null)
      .map(g => ({ ...g, margin: Math.abs(g.sa - g.sb) }));
    projectedClosest = projGames.length ? [...projGames].sort((a, b) => a.margin - b.margin)[0] : null;
    projectedBlowout = projGames.length ? [...projGames].sort((a, b) => b.margin - a.margin)[0] : null;

    const projEntries = [
      ...(afcSeason.scheduleByWeek[week] || []).flat(),
      ...(nfcSeason.scheduleByWeek[week] || []).flat()
    ]
      .filter((m, i, arr) => arr.indexOf(m) === i)
      .map(manager => ({ manager, points: projectedScoreByManager[manager] }))
      .filter(e => e.points != null);
    projectedHighScore = projEntries.length ? [...projEntries].sort((a, b) => b.points - a.points)[0] : null;
    projectedLowScore = projEntries.length ? [...projEntries].sort((a, b) => a.points - b.points)[0] : null;
  }

  return { highScore, lowScore, closest, blowout, projectedClosest, projectedBlowout, projectedHighScore, projectedLowScore };
}

// The classic fantasy-regret stat: whoever's benched (non-IR) players racked up the most REAL
// points this week that never counted for them. Real posted points only (no projections folded
// in, unlike the other awards) since the whole point is what already, definitely happened.
export function computeBenchPointsAward(afcData, nfcData, afcSeason, nfcSeason, week) {
  const entries = [];
  const ingest = (confData, season) => {
    (confData?.rosters || []).forEach(r => {
      const snapshot = season?.rosterSnapshotByWeek?.[week]?.[r.manager];
      if (!snapshot) return;
      const irIds = r.reserve || [];
      const benchIds = (r.players || []).filter(id => !(snapshot.starters || []).includes(id) && !irIds.includes(id));
      const points = benchIds.reduce((sum, id) => {
        const pts = snapshot.playersPoints?.[id];
        return sum + (pts > 0 ? pts : 0);
      }, 0);
      if (points > 0) entries.push({ manager: r.manager, points });
    });
  };
  ingest(afcData, afcSeason);
  ingest(nfcData, nfcSeason);
  if (entries.length === 0) return null;
  return [...entries].sort((a, b) => b.points - a.points)[0];
}

// "Trophies" = the cross-conference matchup wins tally for the week (real once final, blended
// live+projected otherwise -- pass whichever `matchupRecord` fits) PLUS the weekly award
// categories (High Score / Low Score / Closest Game / Biggest Blowout) shown as trophy/award
// cards on the Weekly Matchups tab, each attributed to its manager's conference. One function so
// the Home "This Week" card and the Weekly Matchups tab always show the identical number.
export function computeProjectedTrophies(awards, matchupRecord, afcManagers) {
  const afcSet = new Set(afcManagers);
  const tally = { afc: 0, nfc: 0 };
  if (matchupRecord) {
    tally.afc += matchupRecord.afcWins || 0;
    tally.nfc += matchupRecord.nfcWins || 0;
  }
  if (awards) {
    const high = awards.projectedHighScore || awards.highScore;
    const low = awards.projectedLowScore || awards.lowScore;
    const closest = awards.projectedClosest || awards.closest;
    const blowout = awards.projectedBlowout || awards.blowout;
    const award = (rec) => {
      if (!rec) return;
      if (afcSet.has(rec.manager)) tally.afc++; else tally.nfc++;
    };
    const gameWinner = (g) => {
      if (!g || g.sa == null || g.sb == null || g.sa === g.sb) return;
      const winner = g.sa > g.sb ? g.a : g.b;
      if (afcSet.has(winner)) tally.afc++; else tally.nfc++;
    };
    award(high);
    award(low);
    gameWinner(closest);
    gameWinner(blowout);
  }
  return tally;
}

// inConfRecordByManager: output of computeInConfRecord (real, frozen-to-completed-weeks record/PF) --
// replaces reading confData.rosters' live Sleeper wins/losses/ties/fpts.
// NOTE: `pf` here stays a SEASON TOTAL (not an average) -- simulateCombinedPlayoffOdds seeds its
// Monte Carlo state directly from this list's `pf` and then keeps adding raw simulated weekly
// scores on top of it, so it must remain additive. Display-only PF/PA AVERAGES are separate fields
// (`pfAvg`/`paAvg`) computed alongside, so the standings table can show a per-game average without
// corrupting the simulation's running total.
// crossPointsAgainstByManager/intraGamesByManager/interGamesByManager (optional): pass these to
// also get a `paAvg` that accounts for BOTH intra and inter opponents (a manager plays one of each
// most weeks) -- without them, `paAvg` falls back to intra-only, same as `pa`.
// "11-3", or "10-3-1" only when there's a tie.
export function formatRecord(wins, losses, ties) {
  return ties ? `${wins}-${losses}-${ties}` : `${wins}-${losses}`;
}

export function buildConferenceList(managers, confData, crossRecordByManager, pointsAgainstByManager = {}, inConfRecordByManager = {}, crossPointsAgainstByManager = null, intraGamesByManager = null, interGamesByManager = null) {
  return managers.map(mgr => {
    const r = confData.rosters.find(ros => ros.manager === mgr);
    const cross = crossRecordByManager[mgr] || { wins: 0, losses: 0, ties: 0, pts: 0 };
    const inConf = inConfRecordByManager[mgr] || { wins: 0, losses: 0, ties: 0, pf: 0 };
    const inConfPts = (inConf.wins * 2.0) + (inConf.ties * 1.0);
    const intraGames = intraGamesByManager ? (intraGamesByManager[mgr] || 0) : (inConf.wins + inConf.losses + inConf.ties);
    const interGames = interGamesByManager ? (interGamesByManager[mgr] || 0) : (cross.wins + cross.losses + cross.ties);
    const pa = pointsAgainstByManager[mgr] || 0;
    const totalPa = pa + (crossPointsAgainstByManager ? (crossPointsAgainstByManager[mgr] || 0) : 0);
    const paGames = crossPointsAgainstByManager ? (intraGames + interGames) : intraGames;
    // PA weighted like the scoring: an in-conference game is worth 2 LP and a cross-conference game 1,
    // so each week's opponent score counts 2/3 from the in-conference opponent and 1/3 from the
    // cross-conference one. Summed over the weeks, it sits on the same footing as PF (one score a week).
    const crossPa = crossPointsAgainstByManager ? (crossPointsAgainstByManager[mgr] || 0) : null;
    // With no cross-conference games (a single league), PA is simply the opponents' total.
    const paWeighted = crossPa != null && interGames > 0 ? (2 * pa + crossPa) / 3 : pa;
    return {
      manager: mgr,
      inConfRecord: formatRecord(inConf.wins, inConf.losses, inConf.ties),
      interConfRecord: formatRecord(cross.wins, cross.losses, cross.ties),
      // Overall = in-conference + cross-conference games combined.
      overallRecord: formatRecord(inConf.wins + cross.wins, inConf.losses + cross.losses, inConf.ties + cross.ties),
      overallWins: inConf.wins + cross.wins,
      totalPts: inConfPts + cross.pts,
      pf: inConf.pf,
      pa,
      pfAvg: intraGames > 0 ? inConf.pf / intraGames : 0,
      paAvg: paGames > 0 ? totalPa / paGames : 0,
      paWeighted,
      paWeightedAvg: intraGames > 0 ? paWeighted / intraGames : 0,
      faab: r ? `$${r.faabLeft}` : "$100"
    };
  });
}

// Locks seeds 1-5 by total Standings Pts, then awards seed 6 to the highest-PF team among the remaining 7
export function seedConference(list, confLabel, oddsByManager) {
  const sortedByPts = [...list].sort((a, b) => b.totalPts - a.totalPts || b.pf - a.pf);
  const lockedSeeds = sortedByPts.slice(0, lpSpots());
  const remaining = sortedByPts.slice(lpSpots());
  const remainingByPF = hasWildcard() ? [...remaining].sort((a, b) => b.pf - a.pf) : remaining;
  const wildcard = hasWildcard() ? remainingByPF[0] : null;
  const eliminated = hasWildcard() ? remainingByPF.slice(1) : remaining;

  const withMeta = (t, seed, status) => ({
    ...t, conf: confLabel, seed, status,
    playoffPct: oddsByManager ? oddsByManager[t.manager] : null
  });

  return [
    ...lockedSeeds.map((t, i) => withMeta(t, i + 1, null)),
    ...(wildcard ? [withMeta(wildcard, lpSpots() + 1, "WILDCARD")] : []),
    ...eliminated.map((t, i) => withMeta(t, null, i === eliminated.length - 1 ? "TOILET_BOWL" : null))
  ];
}

// The single bracket-order source of truth used by both the Playoffs tab and the Standings page.
// Seeds 1-5 follow Standings Pts (PF tiebreak), seed 6 is the highest-PF team left, and the other
// six retain their standings order as Toilet Bowl seeds 7-12.
export function buildPostseasonSeeds(list, confLabel = null) {
  const sorted = [...list].sort((a, b) => b.totalPts - a.totalPts || b.pf - a.pf);
  const topFive = sorted.slice(0, lpSpots());
  const remaining = sorted.slice(lpSpots());
  const wildcard = hasWildcard() ? [...remaining].sort((a, b) => b.pf - a.pf || b.totalPts - a.totalPts)[0] : null;
  const toiletTeams = remaining
    .filter(team => team.manager !== wildcard?.manager)
    .sort((a, b) => b.totalPts - a.totalPts || b.pf - a.pf);
  const withSeed = (team, seed, status) => ({ ...team, conf: confLabel || team.conf, seed, status });
  return [
    ...topFive.map((team, index) => withSeed(team, index + 1, index < byeSpots() ? 'BYE' : 'PLAYOFF')),
    ...(wildcard ? [withSeed(wildcard, lpSpots() + 1, 'WILDCARD')] : []),
    ...toiletTeams.map((team, index) => withSeed(team, index + topFive.length + (wildcard ? 2 : 1), 'TOILET_BOWL'))
  ];
}

// Per-week history of Standings Pts / PF / conference rank for every manager, "as of" each
// completed week -- reuses the exact same per-week-bounded functions the live Standings table
// already calls (computeInConfRecord/computeCrossRecords/buildConferenceList/rankConference),
// just called once per week instead of once for the latest week. Prepends a synthetic Week 0
// baseline (0 pts, 0 PF, and the middle rank for every manager -- "nobody's ahead yet") so the
// trend chart has a real starting point before any games exist.
export function buildStandingsHistory(afcManagers, nfcManagers, afcData, nfcData, afcSeason, nfcSeason, schedule, latestCompletedWeek) {
  const afc = {}; afcManagers.forEach(m => { afc[m] = []; });
  const nfc = {}; nfcManagers.forEach(m => { nfc[m] = []; });

  const week0Rank = (managers) => (managers.length + 1) / 2;
  afcManagers.forEach(m => afc[m].push({ week: 0, pts: 0, pf: 0, rank: week0Rank(afcManagers) }));
  nfcManagers.forEach(m => nfc[m].push({ week: 0, pts: 0, pf: 0, rank: week0Rank(nfcManagers) }));

  for (let w = 1; w <= latestCompletedWeek; w++) {
    const crossRecords = computeCrossRecords(schedule, afcSeason, nfcSeason, w);
    const afcInConf = computeInConfRecord(afcManagers, afcSeason, w);
    const nfcInConf = computeInConfRecord(nfcManagers, nfcSeason, w);
    const afcList = buildConferenceList(afcManagers, afcData, crossRecords, {}, afcInConf);
    const nfcList = buildConferenceList(nfcManagers, nfcData, crossRecords, {}, nfcInConf);
    const afcRanked = rankConference(afcList, "AFC");
    const nfcRanked = rankConference(nfcList, "NFC");
    afcRanked.forEach(t => afc[t.manager].push({ week: w, pts: t.totalPts, pf: t.pf, rank: t.rank }));
    nfcRanked.forEach(t => nfc[t.manager].push({ week: w, pts: t.totalPts, pf: t.pf, rank: t.rank }));
  }

  return { afc, nfc };
}

// Per-week (NOT cumulative) PF / PA history for every manager -- their own real score that week
// (weekly PF), their in-conference opponent's real score that week (weekly PA, intra), and their
// cross-conference opponent's real score that week (weekly PA, cross). A week a manager didn't
// play (bye-like gap) or an opponent side with no real score yet is left out entirely rather than
// plotted as a fabricated 0.
export function buildWeeklyPfPaHistory(afcManagers, nfcManagers, afcData, nfcData, afcSeason, nfcSeason, schedule, latestCompletedWeek) {
  const build = (managers, season, oppSeason, isAfc) => {
    const out = {}; managers.forEach(m => { out[m] = []; });
    for (let w = 1; w <= latestCompletedWeek; w++) {
      managers.forEach(m => {
        const pf = season.scoreByWeek[w]?.[m];
        if (!(pf > 0)) return;
        const intraPair = (season.scheduleByWeek[w] || []).find(([a, b]) => a === m || b === m);
        const intraOpp = intraPair ? (intraPair[0] === m ? intraPair[1] : intraPair[0]) : null;
        const paIntra = intraOpp != null ? (season.scoreByWeek[w]?.[intraOpp] || null) : null;
        const crossMatch = schedule.find(x => x.week === w && (isAfc ? x.afcTeam === m : x.nfcTeam === m));
        const crossOpp = crossMatch ? (isAfc ? crossMatch.nfcTeam : crossMatch.afcTeam) : null;
        const paCross = crossOpp != null ? (oppSeason.scoreByWeek[w]?.[crossOpp] || null) : null;
        out[m].push({ week: w, pf, paIntra, paCross });
      });
    }
    return out;
  };
  return {
    afc: build(afcManagers, afcSeason, nfcSeason, true),
    nfc: build(nfcManagers, nfcSeason, afcSeason, false)
  };
}

// Real in-conference W/L/T for every manager for a single week -- used only for the speech
// bubbles' "you're winning/losing right now" flavor line, so it only needs the intra-conference
// result (the more central "your own matchup" outcome), not a full blended intra+inter verdict.
// Real posted scores only; a manager with no score yet this week (bye-like gap, or before
// kickoff) gets null -- no result to riff on.
export function computeWeekResultByManager(afcManagers, nfcManagers, afcSeason, nfcSeason, week) {
  const result = {};
  const fill = (managers, season) => {
    managers.forEach(m => { result[m] = null; });
    (season.scheduleByWeek[week] || []).forEach(([a, b]) => {
      const scoreA = season.scoreByWeek[week]?.[a];
      const scoreB = season.scoreByWeek[week]?.[b];
      if (!(scoreA > 0 && scoreB > 0)) return;
      if (scoreA > scoreB) { result[a] = 'W'; result[b] = 'L'; }
      else if (scoreB > scoreA) { result[b] = 'W'; result[a] = 'L'; }
      else { result[a] = 'T'; result[b] = 'T'; }
    });
  };
  fill(afcManagers, afcSeason);
  fill(nfcManagers, nfcSeason);
  return result;
}

// Each manager's current active streak (W or L), 2+ games, from real week-by-week intra-conference
// results through latestCompletedWeek -- null if their last result broke a streak (or they have
// no completed games yet). Used for both the "Hot/Cold Streak" trophy and the speech bubbles'
// streak-aware flavor lines (a real 3-game skid reads very differently than just "lost this week").
export function computeManagerStreaks(afcManagers, nfcManagers, afcSeason, nfcSeason, latestCompletedWeek) {
  const streaks = {};
  const build = (managers, season) => {
    managers.forEach(m => {
      const results = [];
      for (let w = 1; w <= latestCompletedWeek; w++) {
        const pair = (season.scheduleByWeek[w] || []).find(([a, b]) => a === m || b === m);
        if (!pair) continue;
        const opp = pair[0] === m ? pair[1] : pair[0];
        const myScore = season.scoreByWeek[w]?.[m];
        const oppScore = season.scoreByWeek[w]?.[opp];
        if (!(myScore > 0 && oppScore > 0)) continue;
        results.push(myScore > oppScore ? 'W' : myScore < oppScore ? 'L' : 'T');
      }
      if (results.length === 0) { streaks[m] = null; return; }
      const last = results[results.length - 1];
      let count = 0;
      for (let i = results.length - 1; i >= 0; i--) {
        if (results[i] !== last) break;
        count++;
      }
      streaks[m] = (last !== 'T' && count >= 2) ? { type: last, count } : null;
    });
  };
  build(afcManagers, afcSeason);
  build(nfcManagers, nfcSeason);
  return streaks;
}

// Each manager's last `n` completed weeks as one record that counts BOTH weekly games (the
// in-conference matchup and the cross-conference one -- one score decides both), oldest week
// first, plus points per game over that stretch vs. the full-season average for the tooltip.
// `hot` marks the conference's best recent record (only when at most two teams share it).
// Display only -- the playoff simulation uses its own weighting (see computeStats).
export function computeRecentForm(managers, season, latestCompletedWeek, n = 4, { crossSchedule = [], oppSeason = null, isAfc = true } = {}) {
  const form = {};
  const outcome = (mine, theirs) => (theirs > 0 ? (mine > theirs ? 'W' : mine < theirs ? 'L' : 'T') : null);
  managers.forEach(m => {
    const weeks = [];
    for (let w = 1; w <= latestCompletedWeek; w++) {
      const score = season.scoreByWeek[w]?.[m];
      if (!(score > 0)) continue;
      const pair = (season.scheduleByWeek[w] || []).find(([a, b]) => a === m || b === m);
      const intra = pair ? outcome(score, season.scoreByWeek[w]?.[pair[0] === m ? pair[1] : pair[0]]) : null;
      const crossPair = crossSchedule.find(c => c.week === w && (isAfc ? c.afcTeam === m : c.nfcTeam === m));
      const crossOpp = crossPair ? (isAfc ? crossPair.nfcTeam : crossPair.afcTeam) : null;
      const cross = crossOpp ? outcome(score, oppSeason?.scoreByWeek[w]?.[crossOpp]) : null;
      weeks.push({ week: w, score, intra, cross });
    }
    if (weeks.length === 0) { form[m] = null; return; }
    const recent = weeks.slice(-n);
    const results = recent.flatMap(x => [x.intra, x.cross]).filter(Boolean);
    const wins = results.filter(r => r === 'W').length;
    const losses = results.filter(r => r === 'L').length;
    const ties = results.filter(r => r === 'T').length;
    const recentAvg = avg(recent.map(x => x.score));
    const seasonAvg = avg(weeks.map(x => x.score));
    form[m] = { recent, wins, losses, ties, recentAvg, seasonAvg, delta: recentAvg - seasonAvg, hot: false };
  });
  const scored = Object.values(form).filter(Boolean);
  const best = Math.max(...scored.map(f => f.wins + f.ties / 2));
  const leaders = scored.filter(f => f.wins + f.ties / 2 === best);
  if (best > 0 && leaders.length <= 2) leaders.forEach(f => { f.hot = true; });
  return form;
}

// Season "trophy case" per team, keyed "<CONF>:<manager>":
//   wine / cash -- weekly high-score prizes from the hand-kept prize log (matched by the stable
//                  "<CONF>:<owner_id>" key, so a team rename doesn't drop its badges)
//   low         -- weeks with the lowest real score across BOTH conferences (just for fun, not a
//                  prize), from posted Sleeper scores for completed weeks only; ties all count.
// Optional, from funStats (pass `heat` = seasonHeat(), `benchByWeek` = weeklyBenchPoints()):
//   heartbreak  -- lost the in-conference game with a top-25% score league-wide that week
//   lucky       -- won the in-conference game with a bottom-25% score league-wide that week
//   perfect     -- started the best possible lineup from that week's roster (under 0.05 pts benched)
//   bench       -- left the most points on the bench of all 24 teams that week; ties all count
export function computePrizeBadges(afcManagers, nfcManagers, afcSeason, nfcSeason, afcData, nfcData, latestCompletedWeek, prizeLog, { heat = null, benchByWeek = null } = {}) {
  const badges = {};
  const entry = key => badges[key] || (badges[key] = { wine: 0, cash: 0, low: 0, heartbreak: 0, lucky: 0, perfect: 0, bench: 0 });

  Object.values(heat || {}).forEach(t => {
    Object.entries(t.weeks || {}).forEach(([w, c]) => {
      if (Number(w) > latestCompletedWeek || c.intraWin == null) return;
      if (c.intraWin === 0 && c.pct >= 0.75) entry(`${t.conf}:${t.manager}`).heartbreak++;
      if (c.intraWin === 1 && c.pct <= 0.25) entry(`${t.conf}:${t.manager}`).lucky++;
    });
  });
  Object.entries(benchByWeek || {}).forEach(([w, byKey]) => {
    if (Number(w) > latestCompletedWeek) return;
    const values = Object.values(byKey);
    if (!values.length) return;
    const most = Math.max(...values);
    Object.entries(byKey).forEach(([key, left]) => {
      if (left < 0.05) entry(key).perfect++;
      if (most > 0 && left === most) entry(key).bench++;
    });
  });
  const ownerToKey = {};
  afcManagers.forEach(m => { if (afcData?.ownerIdMap?.[m] != null) ownerToKey[`AFC:${afcData.ownerIdMap[m]}`] = `AFC:${m}`; });
  nfcManagers.forEach(m => { if (nfcData?.ownerIdMap?.[m] != null) ownerToKey[`NFC:${nfcData.ownerIdMap[m]}`] = `NFC:${m}`; });

  Object.values(prizeLog || {}).forEach(p => {
    const key = ownerToKey[p.owner];
    if (key && (p.choice === 'wine' || p.choice === 'cash')) entry(key)[p.choice]++;
  });

  for (let w = 1; w <= latestCompletedWeek; w++) {
    const scores = [
      ...afcManagers.map(m => [`AFC:${m}`, afcSeason.scoreByWeek[w]?.[m]]),
      ...nfcManagers.map(m => [`NFC:${m}`, nfcSeason.scoreByWeek[w]?.[m]])
    ].filter(([, s]) => s > 0);
    if (scores.length === 0) continue;
    const min = Math.min(...scores.map(([, s]) => s));
    scores.filter(([, s]) => s === min).forEach(([key]) => entry(key).low++);
  }
  return badges;
}

// Each manager's real scheduled opponents for `week`: the in-conference matchup from Sleeper's
// schedule and the cross-conference pairing from the rotation. null when that week has no games.
export function computeOpponentsForWeek(afcManagers, nfcManagers, afcSeason, nfcSeason, crossSchedule, week) {
  const opponents = {};
  const fill = (managers, season, isAfc) => managers.forEach(m => {
    const pair = (season.scheduleByWeek[week] || []).find(([a, b]) => a === m || b === m);
    const crossPair = crossSchedule.find(c => c.week === week && (isAfc ? c.afcTeam === m : c.nfcTeam === m));
    const intra = pair ? (pair[0] === m ? pair[1] : pair[0]) : null;
    const cross = crossPair ? (isAfc ? crossPair.nfcTeam : crossPair.afcTeam) : null;
    opponents[m] = intra || cross ? { week, intra, cross } : null;
  });
  fill(afcManagers, afcSeason, true);
  fill(nfcManagers, nfcSeason, false);
  return opponents;
}

// Real "revenge game" detection: does this week's matchup (intra or cross) repeat an EARLIER
// meeting this season, and if so, who won that first one? With only ~11-12 possible opponents in
// a 14-week season, rematches are guaranteed to happen -- this just surfaces them with the real
// prior result, never invents a "rivalry" narrative beyond what actually already happened.
export function computeRevengeGames(afcSeason, nfcSeason, crossSchedule, week) {
  const games = [];
  const checkIntra = (season) => {
    (season.scheduleByWeek[week] || []).forEach(([a, b]) => {
      for (let w = 1; w < week; w++) {
        const prevPairs = season.scheduleByWeek[w] || [];
        if (!prevPairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) continue;
        const sa = season.scoreByWeek[w]?.[a], sb = season.scoreByWeek[w]?.[b];
        if (sa > 0 && sb > 0) {
          games.push({ a, b, priorWeek: w, winner: sa > sb ? a : sb > sa ? b : null, scoreA: sa, scoreB: sb });
        }
        break;
      }
    });
  };
  checkIntra(afcSeason);
  checkIntra(nfcSeason);

  (crossSchedule.filter(m => m.week === week)).forEach(m => {
    for (let w = 1; w < week; w++) {
      const found = crossSchedule.find(x => x.week === w && x.afcTeam === m.afcTeam && x.nfcTeam === m.nfcTeam);
      if (!found) continue;
      const sa = afcSeason.scoreByWeek[w]?.[m.afcTeam], sn = nfcSeason.scoreByWeek[w]?.[m.nfcTeam];
      if (sa > 0 && sn > 0) {
        games.push({ a: m.afcTeam, b: m.nfcTeam, priorWeek: w, winner: sa > sn ? m.afcTeam : sn > sa ? m.nfcTeam : null, scoreA: sa, scoreB: sn });
      }
      break;
    }
  });
  return games;
}

function median(arr) {
  if (!arr.length) return null;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Weekly (not cumulative) median real score across a whole conference, week by week -- the
// reference line for "how did this team's PF compare to a typical AFC/NFC score that week".
// Real posted scores only; a week with no real scores yet is simply left out.
export function computeWeeklyConferenceMedian(season, maxWeek) {
  const out = [];
  for (let w = 1; w <= maxWeek; w++) {
    const scores = Object.values(season.scoreByWeek[w] || {}).filter(v => v > 0);
    const m = median(scores);
    if (m != null) out.push({ week: w, value: m });
  }
  return out;
}

// Plain 1-12 rank by total Standings Pts -- no wildcard reseeding, no status tags. Used for the
// Standings tab display until the season is far enough along for the wildcard picture to be worth flagging.
export function rankConference(list, confLabel, oddsByManager) {
  const sorted = [...list].sort((a, b) => b.totalPts - a.totalPts || b.pf - a.pf);
  return sorted.map((t, i) => ({
    ...t, conf: confLabel, rank: i + 1,
    playoffPct: oddsByManager ? oddsByManager[t.manager] : null
  }));
}

// "Win & In": teams that clinch a playoff spot (top-5 by LP) or a bye (top 2) by winning BOTH
// of next week's games, no matter what else happens. Exact, no simulation: give the team its +3 LP,
// give every conference rival its maximum possible remaining LP (2 per in-conference game, 1 per
// cross-conference game) -- except the team's own in-conference opponent, which loses that game --
// and count how many rivals could still reach or tie it (a tie still counts, since PF could go
// either way). Fewer than 5 such rivals = playoff spot clinched; fewer than 2 = bye clinched.
// Teams that have already clinched are left out. The seed-6 wildcard is a PF race, so it can't be
// clinched this way.
export function computeWinAndIn(conferenceStandings, scheduleByWeek, crossSchedule, nextWeek, seasonWeeks) {
  if (!nextWeek || nextWeek > seasonWeeks) return [];
  const maxGain = {};
  for (let w = nextWeek; w <= seasonWeeks; w++) {
    (scheduleByWeek[w] || []).flat().forEach(m => { maxGain[m] = (maxGain[m] || 0) + 2; });
    crossSchedule.filter(c => c.week === w).forEach(c => [c.afcTeam, c.nfcTeam].forEach(t => { maxGain[t] = (maxGain[t] || 0) + 1; }));
  }
  const pts = Object.fromEntries(conferenceStandings.map(t => [t.manager, t.totalPts]));
  const threatsAt = (target, exclude, oppNextWeek) => conferenceStandings.filter(o => {
    if (o.manager === exclude) return false;
    const gain = (maxGain[o.manager] || 0) - (o.manager === oppNextWeek ? 2 : 0);
    return pts[o.manager] + gain >= target;
  }).length;
  const results = [];
  conferenceStandings.forEach(t => {
    const pair = (scheduleByWeek[nextWeek] || []).find(([a, b]) => a === t.manager || b === t.manager);
    if (!pair) return;
    const opp = pair[0] === t.manager ? pair[1] : pair[0];
    const cross = crossSchedule.find(c => c.week === nextWeek && (c.afcTeam === t.manager || c.nfcTeam === t.manager));
    const crossOpponent = cross ? (cross.afcTeam === t.manager ? cross.nfcTeam : cross.afcTeam) : null;
    const alreadyIn = threatsAt(t.totalPts, t.manager, null) < lpSpots();
    const alreadyBye = threatsAt(t.totalPts, t.manager, null) < 2;
    // Threats if this team wins the given games. Beating the in-conference opponent also takes 2 LP
    // away from that rival; the cross-conference game only adds this team's own +1 LP.
    const threatsIf = (winsIntra, winsCross) =>
      threatsAt(t.totalPts + (winsIntra ? 2 : 0) + (winsCross && cross ? 1 : 0), t.manager, winsIntra ? opp : null);
    const both = threatsIf(true, true);
    const bye = !alreadyBye && both < 2;
    const playoff = !alreadyIn && both < lpSpots();
    if (!bye && !playoff) return;
    // Which wins are actually needed for the best clinch on offer (bye, else playoff spot).
    const limit = bye ? 2 : lpSpots();
    const needs = threatsIf(true, false) < limit ? 'intra' : (cross && threatsIf(false, true) < limit ? 'cross' : 'both');
    results.push({ manager: t.manager, conf: t.conf, playoff, bye, opponent: opp, crossOpponent, needs });
  });
  return results;
}

