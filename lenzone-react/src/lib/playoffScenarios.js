// Exact playoff scenarios for one conference, no simulation.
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
          bestNeeded: lo.needed, bestCross: lo.crossMatters, worstNeeded: hi.needed, worstCross: hi.crossMatters
        } : null;
      }).filter(Boolean);
      entry.opponent = opponent;
      entry.crossOpponent = crossGame ? crossGame.opp : null;
    }
    result[team] = entry;
  });
  return result;
}

const ordinal = n => `#${n}`;
const seedLabel = rank => (rank <= 5 ? ordinal(rank) : null);

// "#2" / "#2-#4" / "#4 or out" style range for a result.
export function describeRange(minRank, maxRank) {
  const lo = seedLabel(minRank);
  const hi = seedLabel(maxRank);
  if (!lo) return 'Out of the top 5 (wild card on PF only)';
  if (minRank === maxRank) return `Seed ${lo}`;
  if (!hi) return `Seed ${lo} at best, out of the top 5 at worst`;
  return `Seed ${lo} to ${hi}`;
}

// One plain-English line for the row, plus a tone for color.
export function summarizeScenario(s) {
  if (!s) return null;
  if (s.worstRank <= 2) return { text: `Bye clinched: seed ${ordinal(s.bestRank)}${s.bestRank !== s.worstRank ? ` or ${ordinal(s.worstRank)}` : ''}`, tone: 'pos' };
  if (s.worstRank <= 5) return { text: `In: seed ${ordinal(s.bestRank)} to ${ordinal(s.worstRank)}`, tone: 'pos' };
  if (s.grid) {
    const safe = s.grid.filter(c => c.maxRank <= 5);
    if (safe.length) {
      // Prefer the easiest ask: fewest wins required.
      const need = safe.sort((a, b) => (a.winIntra + a.winCross) - (b.winIntra + b.winCross))[0];
      const wins = need.winIntra && need.winCross ? 'Win both games' : need.winIntra ? 'Win your conference game' : 'Win your cross-conference game';
      return { text: `${wins} and you're in`, tone: 'pos' };
    }
    if (s.bestRank <= 5) return { text: 'Needs help: can get in, but not by winning alone', tone: 'live' };
    return { text: 'Top 5 is out of reach: wild card on PF only', tone: 'muted' };
  }
  if (s.bestRank <= 5) return { text: `Can still finish as high as seed ${ordinal(s.bestRank)}`, tone: 'live' };
  return { text: 'Top 5 is out of reach: wild card on PF only', tone: 'muted' };
}
