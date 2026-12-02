import { weekTeamResults } from './funStats';

// "My Season": one team's season so far, assembled from stats the app already computes (real posted
// Sleeper scores and the fun-stat meters). Anything with no data yet is left null so the page can
// skip that tile instead of showing a made-up number.

const result = (mine, theirs) => (theirs == null ? null : mine > theirs ? 'W' : mine < theirs ? 'L' : 'T');

export function buildSeasonReport({
  manager, conf, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek,
  standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama,
  standingsHistory, playersDB, draft, transactions, rosterIdMap, seasonWeeks
}) {
  const otherConf = conf === 'AFC' ? 'NFC' : 'AFC';
  const weeks = [];
  const allPlay = { w: 0, l: 0, t: 0 };
  for (let w = 1; w <= latestCompletedWeek; w++) {
    const rows = weekTeamResults(w, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers);
    const mine = rows.find(r => r.manager === manager);
    if (!mine) continue;
    const scores = rows.map(r => r.score);
    rows.forEach(r => {
      if (r.manager === manager) return;
      if (mine.score > r.score) allPlay.w += 1; else if (mine.score < r.score) allPlay.l += 1; else allPlay.t += 1;
    });
    weeks.push({
      week: w, score: mine.score,
      leagueRank: 1 + scores.filter(s => s > mine.score).length,
      leagueTeams: scores.length,
      leagueAvg: scores.reduce((a, b) => a + b, 0) / scores.length,
      intraOpp: mine.intraOpp, intraOppScore: mine.intraOppScore, intraResult: result(mine.score, mine.intraOppScore),
      crossOpp: mine.crossOpp, crossOppScore: mine.crossOppScore, crossResult: result(mine.score, mine.crossOppScore),
      benchLeft: benchByWeek?.[w]?.[`${conf}:${manager}`] ?? null
    });
  }

  const games = weeks.flatMap(w => [
    w.intraOpp && w.intraOppScore != null && { week: w.week, kind: 'In-conference', opp: w.intraOpp, oppConf: conf, mine: w.score, theirs: w.intraOppScore },
    w.crossOpp && w.crossOppScore != null && { week: w.week, kind: 'Cross-conference', opp: w.crossOpp, oppConf: otherConf, mine: w.score, theirs: w.crossOppScore }
  ].filter(Boolean)).map(g => ({ ...g, margin: g.mine - g.theirs }));

  const byScore = [...weeks].sort((a, b) => b.score - a.score);
  const wins = games.filter(g => g.margin > 0).sort((a, b) => b.margin - a.margin);
  const losses = games.filter(g => g.margin < 0).sort((a, b) => a.margin - b.margin);
  const closest = [...games].sort((a, b) => Math.abs(a.margin) - Math.abs(b.margin))[0] || null;
  const scores = weeks.map(w => w.score);
  const mean = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  const spread = scores.length > 1 ? Math.sqrt(scores.reduce((s, x) => s + (x - mean) ** 2, 0) / (scores.length - 1)) : null;

  // Longest runs, counting both of a week's games in order.
  const longestRun = (pred) => {
    let best = 0, run = 0;
    games.forEach(g => { run = pred(g) ? run + 1 : 0; best = Math.max(best, run); });
    return best;
  };
  const record = (list) => ({
    w: list.filter(g => g.margin > 0).length, l: list.filter(g => g.margin < 0).length, t: list.filter(g => g.margin === 0).length
  });
  const CLOSE_MARGIN = 10;
  const aboveAvg = weeks.filter(w => w.score > w.leagueAvg).length;
  let aboveRun = 0, aboveBest = 0;
  weeks.forEach(w => { aboveRun = w.score > w.leagueAvg ? aboveRun + 1 : 0; aboveBest = Math.max(aboveBest, aboveRun); });

  // Head to head: every opponent faced (in either game), with the record and average margin.
  const opponents = {};
  games.forEach(g => {
    const o = opponents[g.opp] || (opponents[g.opp] = { manager: g.opp, conf: g.oppConf, w: 0, l: 0, t: 0, margin: 0, games: 0 });
    if (g.margin > 0) o.w += 1; else if (g.margin < 0) o.l += 1; else o.t += 1;
    o.margin += g.margin;
    o.games += 1;
  });

  // Rank journey: conference rank after each completed week (week 0 is the synthetic starting line).
  const history = (standingsHistory?.[conf === 'AFC' ? 'afc' : 'nfc']?.[manager] || []).filter(h => h.week >= 1);
  const ranks = history.map(h => h.rank);

  // Players: points each started player scored in the weeks YOU started him, and his best single game.
  const season = conf === 'AFC' ? afcSeason : nfcSeason;
  const nameOf = (id) => {
    const p = playersDB?.[id];
    return p ? `${p.first_name || ''} ${p.last_name || ''}`.trim() || id : id;
  };
  const players = {};
  const bench = {};
  for (let w = 1; w <= latestCompletedWeek; w++) {
    const snap = season?.rosterSnapshotByWeek?.[w]?.[manager];
    if (!snap?.starters) continue;
    // Points scored by players sitting on your bench that week (what a different lineup could have had).
    const started = new Set(snap.starters);
    Object.entries(snap.playersPoints || {}).forEach(([id, pts]) => {
      if (started.has(id) || !(pts > 0)) return;
      const b = bench[id] || (bench[id] = { id, name: nameOf(id), pos: playersDB?.[id]?.position || null, points: 0, weeks: 0, best: null });
      b.points += pts;
      b.weeks += 1;
      if (!b.best || pts > b.best.points) b.best = { week: w, points: pts };
    });
    snap.starters.forEach(id => {
      const pts = snap.playersPoints?.[id];
      if (!id || id === '0' || !Number.isFinite(pts)) return;
      const p = players[id] || (players[id] = { id, name: nameOf(id), pos: playersDB?.[id]?.position || null, points: 0, starts: 0, best: null });
      p.points += pts;
      p.starts += 1;
      if (!p.best || pts > p.best.points) p.best = { week: w, points: pts };
    });
  }
  const topStarters = Object.values(players).sort((a, b) => b.points - a.points);
  const startedTotal = topStarters.reduce((s, p) => s + p.points, 0);
  const byPosition = Object.entries(topStarters.reduce((acc, p) => {
    if (p.pos) acc[p.pos] = (acc[p.pos] || 0) + p.points;
    return acc;
  }, {})).map(([pos, points]) => ({ pos, points, share: startedTotal ? points / startedTotal : 0 })).sort((a, b) => b.points - a.points);
  const topBench = Object.values(bench).sort((a, b) => b.points - a.points);

  // Players who scored against you: the starters on your in-conference and cross-conference
  // opponent's lineup each week, added up by player.
  const otherSeason = conf === 'AFC' ? nfcSeason : afcSeason;
  const against = {};
  weeks.forEach(w => {
    [[w.intraOpp, season], [w.crossOpp, otherSeason]].forEach(([opp, oppSeason]) => {
      const snap = opp ? oppSeason?.rosterSnapshotByWeek?.[w.week]?.[opp] : null;
      if (!snap?.starters) return;
      snap.starters.forEach(id => {
        const pts = snap.playersPoints?.[id];
        if (!id || id === '0' || !Number.isFinite(pts)) return;
        const p = against[id] || (against[id] = { id, name: nameOf(id), pos: playersDB?.[id]?.position || null, points: 0, games: 0, best: null });
        p.points += pts;
        p.games += 1;
        if (!p.best || pts > p.best.points) p.best = { week: w.week, points: pts, opp };
      });
    });
  });
  const topAgainst = Object.values(against).sort((a, b) => b.points - a.points);
  const bestGame = Object.values(players).filter(p => p.best).sort((a, b) => b.best.points - a.best.points)[0] || null;

  // Waiver wire activity: completed waiver and free-agent moves that involve your roster, and the
  // FAAB you bid on the pickups, by the week each one processed.
  const myRosterId = Object.entries(rosterIdMap || {}).find(([, m]) => m === manager)?.[0];
  const moveList = (transactions || []).filter(t => (t.type === 'waiver' || t.type === 'free_agent') && t.status === 'complete'
    && myRosterId != null && (Object.values(t.adds || {}).some(rid => String(rid) === String(myRosterId))
      || Object.values(t.drops || {}).some(rid => String(rid) === String(myRosterId))));
  const faabWeeks = {};
  moveList.forEach(t => {
    const week = t.leg || 1;
    const adds = Object.entries(t.adds || {}).filter(([, rid]) => String(rid) === String(myRosterId)).map(([id]) => nameOf(id));
    const w = faabWeeks[week] || (faabWeeks[week] = { week, spent: 0, adds: [] });
    w.spent += t.settings?.waiver_bid || 0;
    w.adds.push(...adds);
  });
  // Points a player scored in the weeks he was in a starting lineup, from `fromWeek` on. `mineOnly`
  // counts only your lineup (for pickups); otherwise every other team's (what a dropped player did for them).
  const startedPoints = (id, fromWeek, mineOnly) => {
    let points = 0, starts = 0;
    for (let w = fromWeek; w <= latestCompletedWeek; w++) {
      Object.entries(season?.rosterSnapshotByWeek?.[w] || {}).forEach(([m, snap]) => {
        if ((m === manager) !== mineOnly || !snap.starters?.includes(id)) return;
        const pts = snap.playersPoints?.[id];
        if (Number.isFinite(pts)) { points += pts; starts += 1; }
      });
    }
    return { points, starts };
  };
  const moveLog = moveList.map(t => {
    const week = t.leg || 1;
    const mine = (obj) => Object.entries(obj || {}).filter(([, rid]) => String(rid) === String(myRosterId)).map(([id]) => id);
    return {
      id: t.transaction_id, week, created: t.created || 0, type: t.type, bid: t.settings?.waiver_bid || 0,
      adds: mine(t.adds).map(id => ({ id, name: nameOf(id), pos: playersDB?.[id]?.position || null, ...startedPoints(id, week, true) })),
      drops: mine(t.drops).map(id => ({ id, name: nameOf(id), pos: playersDB?.[id]?.position || null, ...startedPoints(id, week, false) }))
    };
  }).sort((a, b) => b.created - a.created);
  const faabByWeek = Object.values(faabWeeks).sort((a, b) => a.week - b.week);

  // The weeks still to come, with this week's real opponents (no scores yet).
  const upcoming = [];
  for (let w = latestCompletedWeek + 1; w <= (seasonWeeks || latestCompletedWeek); w++) {
    const pair = (season?.scheduleByWeek?.[w] || []).find(([a, b]) => a === manager || b === manager);
    const cross = (schedule || []).find(m => m.week === w && (conf === 'AFC' ? m.afcTeam === manager : m.nfcTeam === manager));
    upcoming.push({
      week: w,
      intraOpp: pair ? (pair[0] === manager ? pair[1] : pair[0]) : null,
      crossOpp: cross ? (conf === 'AFC' ? cross.nfcTeam : cross.afcTeam) : null
    });
  }
  const faabTotal = faabByWeek.reduce((s, w) => s + w.spent, 0);

  const row = standings.find(r => r.manager === manager && r.conf === conf) || null;
  const pfRank = row ? 1 + standings.filter(r => r.pf > row.pf).length : null;
  const key = `${conf}:${manager}`;
  const myFleece = (fleece?.byTeam || []).find(t => t.manager === manager) || null;
  const dramaRow = (drama || []).find(r => r.manager === manager && r.conf === conf) || null;

  return {
    row, pfRank, leagueSize: standings.length,
    weeks, games, mean, spread,
    allPlay: weeks.length ? allPlay : null,
    winStreak: longestRun(g => g.margin > 0), lossStreak: longestRun(g => g.margin < 0),
    closeRecord: record(games.filter(g => Math.abs(g.margin) < CLOSE_MARGIN)), closeMargin: CLOSE_MARGIN,
    inConfRecord: record(games.filter(g => g.kind === 'In-conference')), crossRecord: record(games.filter(g => g.kind === 'Cross-conference')),
    aboveAvg, aboveBest,
    headToHead: Object.values(opponents).sort((a, b) => b.games - a.games || b.margin - a.margin),
    ranks: ranks.length ? { list: ranks, best: Math.min(...ranks), worst: Math.max(...ranks), now: ranks[ranks.length - 1] } : null,
    topStarters: topStarters.slice(0, 8), bestGame, byPosition, topBench: topBench.slice(0, 5), topAgainst: topAgainst.slice(0, 5),
    dramaPlayers: dramaRow ? dramaRow.players.slice(0, 5) : [],
    moves: moveList.length, faabByWeek, faabTotal,
    // The same trade objects the Fleece meter renders, so the page can reuse its cards.
    tradeList: (fleece?.trades || []).filter(tr => tr.sides.some(s => s.manager === manager)),
    moveLog, upcoming,
    draftBest: (draft?.byTeam || []).find(t => t.manager === manager)?.best || null,
    best: byScore[0] || null, worst: byScore[byScore.length - 1] || null,
    bigWin: wins[0] || null, bigLoss: losses[0] || null, closest,
    luck: (luck || []).find(t => t.manager === manager) || null,
    boomBust: (boomBust || []).find(t => t.manager === manager) || null,
    projection: (seasonBoom || []).find(t => t.manager === manager) || null,
    sitStart: (sitStart || []).find(t => t.manager === manager) || null,
    waiver: (waiver || []).find(t => t.manager === manager) || null,
    trades: myFleece,
    prizes: prizes?.[key] || null,
    drama: dramaRow && dramaRow.players.length ? { score: dramaRow.score, top: dramaRow.players[0] } : null
  };
}
