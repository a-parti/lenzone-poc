import { weekTeamResults } from './funStats';

// "My Season": one team's season so far, assembled from stats the app already computes (real posted
// Sleeper scores and the fun-stat meters). Anything with no data yet is left null so the page can
// skip that tile instead of showing a made-up number.

const result = (mine, theirs) => (theirs == null ? null : mine > theirs ? 'W' : mine < theirs ? 'L' : 'T');

export function buildSeasonReport({
  manager, conf, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek,
  standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama
}) {
  const otherConf = conf === 'AFC' ? 'NFC' : 'AFC';
  const weeks = [];
  for (let w = 1; w <= latestCompletedWeek; w++) {
    const rows = weekTeamResults(w, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers);
    const mine = rows.find(r => r.manager === manager);
    if (!mine) continue;
    const scores = rows.map(r => r.score);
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

  const row = standings.find(r => r.manager === manager && r.conf === conf) || null;
  const pfRank = row ? 1 + standings.filter(r => r.pf > row.pf).length : null;
  const key = `${conf}:${manager}`;
  const myFleece = (fleece?.byTeam || []).find(t => t.manager === manager) || null;
  const dramaRow = (drama || []).find(r => r.manager === manager && r.conf === conf) || null;

  return {
    row, pfRank, leagueSize: standings.length,
    weeks, games, mean, spread,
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
