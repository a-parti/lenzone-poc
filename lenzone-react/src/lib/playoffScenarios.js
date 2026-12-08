// Exact playoff scenarios for one conference, no simulation.
// (LENZONE numbers below; the counts come from playoffFormat.js, and without a wild card every
// playoff seed is an LP seed and there is no PF race.)
import { lpSpots, hasWildcard, byeSpots } from './playoffFormat';
//
// Seeds 1-5 go to the most League Points (LP); seed 6 is a Points For (PF) wild card, and PF has no
// ceiling, so LP alone can never settle it. Ranks here are LP ranks only:
//   rank 1-5  = a guaranteed-by-LP seed
//   rank 6+   = outside the top 5 on LP (wild card race on PF, otherwise out)
// LP ties are broken by PF, which can't be known in advance, so "best" assumes every LP tie goes the
// team's way and "worst" assumes every tie goes against it.
//
// How it stays exact and cheap: for any one team, the best case is "it wins every remaining game, and
// every rival loses its cross-conference games" (a rival's cross win can only hurt this team), so the
// only unknowns left are the in-conference games between two OTHER teams (5 a week). The worst case is
// the mirror image. That is at most 2^(5 x weeks left) combinations per check.

const MAX_FREE_GAMES = 16;

export function computePlayoffScenarios(standings, scheduleByWeek, crossSchedule, latestCompletedWeek, seasonWeeks) {
  const weeks = [];
  for (let w = latestCompletedWeek + 1; w <= seasonWeeks; w++) weeks.push(w);
  if (weeks.length === 0 || !standings.length) return {};

  const names = standings.map(t => t.manager);
  const members = new Set(names);
  const idx = Object.fromEntries(names.map((m, i) => [m, i]));
  const base = standings.map(t => t.totalPts);

  const intra = [];
  weeks.forEach(week => (scheduleByWeek[week] || []).forEach(([a, b]) => {
    if (members.has(a) && members.has(b)) intra.push({ week, a, b });
  }));
  const cross = [];
  crossSchedule.filter(c => weeks.includes(c.week)).forEach(c => {
    if (members.has(c.afcTeam)) cross.push({ week: c.week, team: c.afcTeam, opp: c.nfcTeam });
    else if (members.has(c.nfcTeam)) cross.push({ week: c.week, team: c.nfcTeam, opp: c.afcTeam });
  });

  // One plan = which of the team's own games it wins, whether rivals win their cross games, and which
  // way LP ties go. Returns the best (lowest) or worst (highest) LP rank over every outcome of the
  // in-conference games the team isn't in, plus a way to read the rank of any single outcome.
  function evalPlan(team, winsIntra, winsCross, mode) {
    const best = mode === 'best';
    const gain = new Array(names.length).fill(0);
    const free = [];
    intra.forEach(g => {
      if (g.a === team || g.b === team) {
        const other = g.a === team ? g.b : g.a;
        gain[idx[winsIntra(g) ? team : other]] += 2;
      } else free.push(g);
    });
    cross.forEach(c => {
      if (c.team === team) { if (winsCross(c)) gain[idx[team]] += 1; }
      else if (!best) gain[idx[c.team]] += 1;
    });
    if (free.length > MAX_FREE_GAMES) return null;
    const t = idx[team];
    // `flip` = index of a rival whose cross-conference result is flipped (used to see which of them matter).
    const rankAt = (mask, flip = -1) => {
      const g2 = gain.slice();
      if (flip >= 0) g2[flip] += best ? 1 : -1;
      free.forEach((g, i) => { g2[idx[(mask >> i) & 1 ? g.a : g.b]] += 2; });
      const tp = base[t] + g2[t];
      let ahead = 0;
      for (let o = 0; o < names.length; o++) {
        if (o === t) continue;
        const op = base[o] + g2[o];
        if (best ? op > tp : op >= tp) ahead++;
      }
      return ahead + 1;
    };
    let pick = 0;
    let pickRank = rankAt(0);
    for (let m = 1; m < (1 << free.length); m++) {
      const r = rankAt(m);
      if (best ? r < pickRank : r > pickRank) { pickRank = r; pick = m; }
    }
    // Only the games that actually matter: flipping any of them would make the result worse for the
    // team (best case) or better for it (worst case).
    const needed = [];
    free.forEach((g, i) => {
      const r = rankAt(pick ^ (1 << i));
      if (best ? r > pickRank : r < pickRank) {
        const aWins = ((pick >> i) & 1) === 1;
        needed.push({ week: g.week, winner: aWins ? g.a : g.b, loser: aWins ? g.b : g.a });
      }
    });
    // Rivals whose cross-conference game matters: in the best case, a win by them would drop the team;
    // in the worst case, a loss by them would lift it. (Best case assumes they all lose, worst that they all win.)
    const crossMatters = [];
    cross.forEach(c => {
      if (c.team === team) return;
      const r = rankAt(pick, idx[c.team]);
      if (best ? r > pickRank : r < pickRank) crossMatters.push({ team: c.team, week: c.week, opp: c.opp });
    });
    return { rank: pickRank, needed, crossMatters };
  }

  // Best/worst LP rank for team `u` when some results are already decided: `fixedIntra` maps an intra
  // game to its winner, `fixedCross` maps a team to whether it wins its cross game. Everything else is
  // set the way that helps (best) or hurts (worst) `u`, and the remaining rival-vs-rival games are tried
  // every way. Used to see who can still end up outside the top 5 in a given scenario.
  function extremeRank(u, fixedIntra, fixedCross, mode) {
    const best = mode === 'best';
    const gain = new Array(names.length).fill(0);
    const free = [];
    intra.forEach(g => {
      if (fixedIntra.has(g)) gain[idx[fixedIntra.get(g)]] += 2;
      else if (g.a === u || g.b === u) gain[idx[best ? u : (g.a === u ? g.b : g.a)]] += 2;
      else free.push(g);
    });
    cross.forEach(c => {
      const win = fixedCross.has(c.team) ? fixedCross.get(c.team) : (c.team === u ? best : !best);
      if (win) gain[idx[c.team]] += 1;
    });
    if (free.length > MAX_FREE_GAMES) return null;
    const t = idx[u];
    let pick = best ? Infinity : -Infinity;
    for (let m = 0; m < (1 << free.length); m++) {
      const g2 = gain.slice();
      free.forEach((g, i) => { g2[idx[(m >> i) & 1 ? g.a : g.b]] += 2; });
      const tp = base[t] + g2[t];
      let ahead = 0;
      for (let o = 0; o < names.length; o++) if (o !== t && (best ? base[o] + g2[o] > tp : base[o] + g2[o] >= tp)) ahead++;
      pick = best ? Math.min(pick, ahead + 1) : Math.max(pick, ahead + 1);
    }
    return pick;
  }

  // For one result of the team's own games (one week left): where the team's LP lands, and how every
  // rival compares. Each rival's final LP depends only on its own two games, so each one is one of:
  //   above   - finishes above the team whatever happens
  //   below   - can't reach the team
  //   threat  - passes or ties the team for some of its own results (listed, with ties marked)
  // Plus the wild card pool for that scenario: every team that can still finish outside the top 5,
  // flagged as always outside or only outside if results go a certain way.
  function scenarioDetail(team, g, crossGame, wi, wc) {
    const myLp = base[idx[team]] + (wi ? 2 : 0) + (wc ? 1 : 0);
    const myPf = standings[idx[team]].pf;
    const above = [];
    const below = [];
    const threats = [];
    names.forEach(r => {
      if (r === team) return;
      const rg = intra.find(x => x.a === r || x.b === r) || null;
      const rc = cross.find(c => c.team === r) || null;
      const vsTeam = rg && (rg.a === team || rg.b === team);
      const intraOpts = !rg ? [false] : vsTeam ? [!wi] : [true, false];
      const crossOpts = rc ? [true, false] : [false];
      const outcomes = [];
      intraOpts.forEach(ri => crossOpts.forEach(rcw => {
        const lp = base[idx[r]] + (rg && ri ? 2 : 0) + (rcw ? 1 : 0);
        outcomes.push({ winIntra: ri, winCross: rcw, lp, cmp: lp > myLp ? 1 : lp === myLp ? 0 : -1 });
      }));
      const lpNow = base[idx[r]];
      const pfGap = myPf - standings[idx[r]].pf;
      if (outcomes.every(o => o.cmp > 0)) above.push({ manager: r, lp: lpNow });
      else if (outcomes.every(o => o.cmp < 0)) below.push({ manager: r, lp: lpNow });
      else threats.push({
        manager: r, lp: lpNow, pfGap,
        intraOpp: rg && !vsTeam ? (rg.a === r ? rg.b : rg.a) : null, vsTeam: !!vsTeam,
        crossOpp: rc ? rc.opp : null, outcomes
      });
    });
    const fixedIntra = new Map([[g, wi ? team : (g.a === team ? g.b : g.a)]]);
    const fixedCross = new Map(crossGame ? [[team, wc]] : []);
    const pool = [];
    if (hasWildcard()) names.forEach(u => {
      if (u === team) return;
      const worst = extremeRank(u, fixedIntra, fixedCross, 'worst');
      if (worst == null || worst <= lpSpots()) return;
      const bestR = extremeRank(u, fixedIntra, fixedCross, 'best');
      pool.push({ manager: u, pf: standings[idx[u]].pf, lp: base[idx[u]], always: bestR > lpSpots() });
    });
    return { myLp, above, below, threats, pool };
  }

  const all = () => true;
  const none = () => false;
  const result = {};
  names.forEach(team => {
    const mine = intra.filter(g => g.a === team || g.b === team);
    const myCross = cross.filter(c => c.team === team);
    const bestPlan = evalPlan(team, all, all, 'best');
    const worstPlan = evalPlan(team, none, none, 'worst');
    if (!bestPlan || !worstPlan) return;
    const entry = {
      weeksLeft: weeks.length,
      bestRank: bestPlan.rank, bestNeeded: bestPlan.needed, bestCross: bestPlan.crossMatters,
      worstRank: worstPlan.rank, worstNeeded: worstPlan.needed, worstCross: worstPlan.crossMatters,
      grid: null
    };
    // With one week left, show every result of the team's own two games.
    if (weeks.length === 1 && mine.length === 1) {
      const g = mine[0];
      const opponent = g.a === team ? g.b : g.a;
      const crossGame = myCross[0] || null;
      // No cross game that week: only the in-conference result varies.
      const combos = crossGame
        ? [[true, true], [true, false], [false, true], [false, false]]
        : [[true, false], [false, false]];
      entry.grid = combos.map(([wi, winCross]) => {
        const lo = evalPlan(team, () => wi, () => winCross, 'best');
        const hi = evalPlan(team, () => wi, () => winCross, 'worst');
        return lo && hi ? {
          winIntra: wi, winCross, minRank: lo.rank, maxRank: hi.rank,
          bestNeeded: lo.needed, bestCross: lo.crossMatters, worstNeeded: hi.needed, worstCross: hi.crossMatters,
          ...scenarioDetail(team, g, crossGame, wi, winCross)
        } : null;
      }).filter(Boolean);
      entry.opponent = opponent;
      entry.crossOpponent = crossGame ? crossGame.opp : null;
      entry.lp = base[idx[team]];
      entry.opponentLp = base[idx[opponent]];
      entry.pf = standings[idx[team]].pf;
    }
    result[team] = entry;
  });
  return result;
}

// What's on the line for each team in the final week, from its own results (scoreboard tags):
//   winIn   - some result of its own games guarantees a top-5 seed, and another result can leave it out
//   mustWin - it can still reach the top 5, but only with certain wins (and help)
//   bye     - already in, but a top-2 seed (the bye) is still being decided by its results
// Teams whose fate doesn't depend on their own result get nothing. Needs one week left (a grid).
export function computeStakes(scenarios) {
  const out = {};
  Object.entries(scenarios || {}).forEach(([m, s]) => {
    if (!s.grid) return;
    const g = s.grid;
    const wins = c => c.winIntra + c.winCross;
    const easiest = list => [...list].sort((a, b) => wins(a) - wins(b))[0];
    const L = lpSpots();
    const B = byeSpots();
    const needWords = c => (c.winIntra && c.winCross ? 'Win both' : c.winIntra ? (s.crossOpponent ? 'Win in-conf' : 'Win') : c.winCross ? 'Win cross' : 'Any result');
    if (s.worstRank <= L) {
      const byeAlive = g.filter(c => c.minRank <= B);
      if (byeAlive.length && g.some(c => c.minRank > B || c.maxRank > B) && !g.every(c => c.maxRank <= B)) {
        const lock = g.filter(c => c.maxRank <= B);
        out[m] = { kind: 'bye', label: lock.length ? `${needWords(easiest(lock))} & bye` : 'Bye on the line', rank: 3 };
      }
      return;
    }
    const safe = g.filter(c => c.maxRank <= L);
    const alive = g.filter(c => c.minRank <= L);
    if (safe.length) out[m] = { kind: 'winIn', label: `${needWords(easiest(safe))} & in`, rank: 1 };
    else if (alive.length && alive.length < g.length) out[m] = { kind: 'mustWin', label: `Must ${needWords(easiest(alive)).toLowerCase()}, needs help`, rank: 2 };
    else if (alive.length) out[m] = { kind: 'mustWin', label: 'Needs help', rank: 2 };
  });
  return out;
}

const ordinal = n => `#${n}`;
const seedLabel = rank => (rank <= lpSpots() ? ordinal(rank) : null);
// What being outside the LP seeds means: the PF wild card race (LENZONE), or simply out.
const outsideText = () => (hasWildcard() ? `Top ${lpSpots()} is out of reach: wild card on PF only` : 'Eliminated from the playoffs');

// "#2" / "#2-#4" / "#4 or out" style range for a result.
export function describeRange(minRank, maxRank) {
  const lo = seedLabel(minRank);
  const hi = seedLabel(maxRank);
  if (!lo) return hasWildcard() ? `Out of the top ${lpSpots()} (wild card on PF only)` : 'Out of the playoffs';
  if (minRank === maxRank) return `Seed ${lo}`;
  if (!hi) return hasWildcard() ? `Seed ${lo} at best, out of the top ${lpSpots()} at worst` : `Seed ${lo} at best, out at worst`;
  return `Seed ${lo} to ${hi}`;
}

// One plain-English line for the row, plus a tone for color.
export function summarizeScenario(s) {
  if (!s) return null;
  const L = lpSpots();
  if (s.worstRank <= byeSpots()) return { text: `Bye clinched: seed ${ordinal(s.bestRank)}${s.bestRank !== s.worstRank ? ` or ${ordinal(s.worstRank)}` : ''}`, tone: 'pos' };
  if (s.worstRank <= L) return { text: `In: seed ${ordinal(s.bestRank)} to ${ordinal(s.worstRank)}`, tone: 'pos' };
  if (s.grid) {
    const safe = s.grid.filter(c => c.maxRank <= L);
    if (safe.length) {
      // Prefer the easiest ask: fewest wins required.
      const need = safe.sort((a, b) => (a.winIntra + a.winCross) - (b.winIntra + b.winCross))[0];
      const wins = need.winIntra && need.winCross ? 'Win both games' : need.winIntra ? (s.crossOpponent ? 'Win your conference game' : 'Win your game') : 'Win your cross-conference game';
      return { text: `${wins} and you're in`, tone: 'pos' };
    }
    if (s.bestRank <= L) return { text: 'Needs help: can get in, but not by winning alone', tone: 'live' };
    return { text: outsideText(), tone: 'muted' };
  }
  if (s.bestRank <= L) return { text: `Can still finish as high as seed ${ordinal(s.bestRank)}`, tone: 'live' };
  return { text: outsideText(), tone: 'muted' };
}
