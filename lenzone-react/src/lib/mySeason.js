import { weekTeamResults } from './funStats';
import { computeMaxScoresByManager, projectedPoints, scoringFieldFor } from './players';

// "My Season": one team's season so far, assembled from stats the app already computes (real posted
// Sleeper scores and the fun-stat meters). Anything with no data yet is left null so the page can
// skip that tile instead of showing a made-up number.

const result = (mine, theirs) => (theirs == null ? null : mine > theirs ? 'W' : mine < theirs ? 'L' : 'T');

export function buildSeasonReport({
  manager, conf, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek,
  standings, luck, boomBust, seasonBoom, sitStart, waiver, fleece, prizes, benchByWeek, drama,
  standingsHistory, playersDB, draft, transactions, rosterIdMap, seasonWeeks,
  afcData, nfcData, projectionsByWeek, nflByTeamWeek, weekStats
}) {
  const otherConf = conf === 'AFC' ? 'NFC' : 'AFC';
  const season = conf === 'AFC' ? afcSeason : nfcSeason;
  const confData = conf === 'AFC' ? afcData : nfcData;
  const fallbackField = scoringFieldFor(confData?.receptionPoints);
  const median = (arr) => {
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  };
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
    // Expected LP this week = share of each pool you'd beat, weighted 2 (in-conference) / 1 (cross).
    const shareBeaten = (pool) => (pool.length ? pool.reduce((s, o) => s + (mine.score > o.score ? 1 : mine.score === o.score ? 0.5 : 0), 0) / pool.length : null);
    const inShare = shareBeaten(rows.filter(o => o.conf === conf && o.manager !== manager));
    const crossShare = shareBeaten(rows.filter(o => o.conf !== conf));
    const lpOf = (res, weight) => (res === 'W' ? weight : res === 'T' ? weight / 2 : 0);
    const intraResult = result(mine.score, mine.intraOppScore);
    const crossResult = result(mine.score, mine.crossOppScore);
    const snap = season?.rosterSnapshotByWeek?.[w]?.[manager];
    let projected = null;
    if (snap?.starters?.length && projectionsByWeek?.[w]) {
      let sum = 0, counted = 0;
      snap.starters.forEach(id => {
        if (!id || id === '0') return;
        const p = projectedPoints(projectionsByWeek[w], id, confData?.scoringSettings, fallbackField);
        if (Number.isFinite(p)) { sum += p; counted += 1; }
      });
      if (counted) projected = sum;
    }
    const maxScore = computeMaxScoresByManager(afcData, nfcData, afcSeason, nfcSeason, w, playersDB)?.[manager];
    const wins = (intraResult === 'W' ? 1 : 0) + (crossResult === 'W' ? 1 : 0);
    weeks.push({
      week: w, score: mine.score,
      leagueRank: 1 + scores.filter(s => s > mine.score).length,
      leagueTeams: scores.length,
      leagueAvg: scores.reduce((a, b) => a + b, 0) / scores.length,
      leagueMedian: median(scores),
      leagueHigh: Math.max(...scores),
      isHighScore: mine.score >= Math.max(...scores),
      category: wins === 2 ? 'both' : intraResult === 'W' ? 'inconf' : crossResult === 'W' ? 'cross' : 'none',
      maxScore: Number.isFinite(maxScore) ? Math.max(maxScore, mine.score) : null,
      projected,
      lpEarned: lpOf(intraResult, 2) + lpOf(crossResult, 1),
      lpExpected: (inShare ?? 0) * 2 + (crossShare ?? 0),
      intraOpp: mine.intraOpp, intraOppScore: mine.intraOppScore, intraResult,
      crossOpp: mine.crossOpp, crossOppScore: mine.crossOppScore, crossResult,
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

  // Rank journey: conference rank after each completed week (week 0 is the synthetic starting line),
  // and overall rank among all 24 teams by the same LP-then-PF order.
  const history = (standingsHistory?.[conf === 'AFC' ? 'afc' : 'nfc']?.[manager] || []).filter(h => h.week >= 1);
  const ranks = history.map(h => h.rank);
  const everyone = [...Object.entries(standingsHistory?.afc || {}), ...Object.entries(standingsHistory?.nfc || {})];
  const overallRanks = history.map(h => {
    const atWeek = everyone.map(([m, list]) => ({ m, e: list.find(x => x.week === h.week) })).filter(x => x.e);
    atWeek.sort((a, b) => b.e.pts - a.e.pts || b.e.pf - a.e.pf);
    return 1 + atWeek.findIndex(x => x.m === manager);
  });

  // Players: points each started player scored in the weeks YOU started him, and his best single game.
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
      const b = bench[id] || (bench[id] = { id, name: nameOf(id), pos: playersDB?.[id]?.position || null, team: playersDB?.[id]?.team || null, points: 0, weeks: 0, best: null });
      b.points += pts;
      b.weeks += 1;
      (b.log || (b.log = [])).push({ week: w, points: pts });
      if (!b.best || pts > b.best.points) b.best = { week: w, points: pts };
    });
    snap.starters.forEach(id => {
      const pts = snap.playersPoints?.[id];
      if (!id || id === '0' || !Number.isFinite(pts)) return;
      const p = players[id] || (players[id] = { id, name: nameOf(id), pos: playersDB?.[id]?.position || null, team: playersDB?.[id]?.team || null, points: 0, starts: 0, best: null });
      p.points += pts;
      p.starts += 1;
      (p.log || (p.log = [])).push({ week: w, points: pts });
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
        const p = against[id] || (against[id] = { id, name: nameOf(id), pos: playersDB?.[id]?.position || null, team: playersDB?.[id]?.team || null, points: 0, games: 0, best: null });
        p.points += pts;
        p.games += 1;
        (p.log || (p.log = [])).push({ week: w.week, points: pts, opp, kind: oppSeason === season ? 'In-conference' : 'Cross-conference', youScored: w.score, theyScored: oppSeason === season ? w.intraOppScore : w.crossOppScore });
        if (!p.best || pts > p.best.points) p.best = { week: w.week, points: pts, opp };
      });
    });
  });
  const topAgainst = Object.values(against).sort((a, b) => b.points - a.points);
  const bestGame = Object.values(players).filter(p => p.best).sort((a, b) => b.best.points - a.best.points)[0] || null;

  // Players vs. projections, and availability. For every player on your roster each week:
  //   vs projection: in weeks YOU started him, points minus Sleeper's pregame projection for him.
  //   missed: on your roster, his NFL team played, and he posted no points (kickers and defenses
  //     excluded, since 0 is a normal score there). A team with no game that week is a bye, not a miss.
  //   limited: a player projected for 6+ who scored under a quarter of it -- a hint of an in-game
  //     injury or a role change. Sleeper doesn't keep per-week injury history, so this is a signal,
  //     not a confirmed injury.
  const hasBye = (team, w) => Boolean(nflByTeamWeek && team && nflByTeamWeek[team] && !nflByTeamWeek[team][w]);
  const roster = {};
  for (let w = 1; w <= latestCompletedWeek; w++) {
    const snap = season?.rosterSnapshotByWeek?.[w]?.[manager];
    if (!snap?.playersPoints) continue;
    const started = new Set(snap.starters || []);
    Object.entries(snap.playersPoints).forEach(([id, pts]) => {
      const info = playersDB?.[id];
      if (!info) return;
      const pos = info.position || null;
      const p = roster[id] || (roster[id] = { id, name: nameOf(id), pos, team: info.team || null, weeksOnRoster: 0, missed: [], limited: [], startedMissed: 0, deltaSum: 0, deltaStarts: 0, bestDelta: null, worstDelta: null });
      p.weeksOnRoster += 1;
      const proj = projectionsByWeek?.[w] ? projectedPoints(projectionsByWeek[w], id, confData?.scoringSettings, fallbackField) : null;
      const bye = hasBye(info.team, w);
      const playable = pos !== 'K' && pos !== 'DEF' && !bye;
      if (playable && !(pts > 0)) {
        p.missed.push(w);
        if (started.has(id)) p.startedMissed += 1;
      } else if (playable && Number.isFinite(proj) && proj >= 6 && pts < proj * 0.25) {
        p.limited.push(w);
      }
      if (started.has(id) && Number.isFinite(pts) && Number.isFinite(proj)) {
        const delta = pts - proj;
        p.deltaSum += delta;
        p.deltaStarts += 1;
        (p.deltaLog || (p.deltaLog = [])).push({ week: w, points: pts, projected: proj, delta });
        if (!p.bestDelta || delta > p.bestDelta.delta) p.bestDelta = { week: w, delta, points: pts, projected: proj };
        if (!p.worstDelta || delta < p.worstDelta.delta) p.worstDelta = { week: w, delta, points: pts, projected: proj };
      }
    });
  }
  const rosterPlayers = Object.values(roster);
  const withDelta = rosterPlayers.filter(p => p.deltaStarts >= 2);
  const bustsVsProj = [...withDelta].sort((a, b) => a.deltaSum - b.deltaSum).filter(p => p.deltaSum < 0).slice(0, 5);
  const risersVsProj = [...withDelta].sort((a, b) => b.deltaSum - a.deltaSum).filter(p => p.deltaSum > 0).slice(0, 5);
  const mostMissed = [...rosterPlayers].filter(p => p.missed.length > 0).sort((a, b) => b.missed.length - a.missed.length || b.weeksOnRoster - a.weeksOnRoster).slice(0, 5);
  const mostHurt = [...rosterPlayers].map(p => ({ ...p, hurt: p.missed.length + p.limited.length })).filter(p => p.hurt > 0)
    .sort((a, b) => b.hurt - a.hurt || b.missed.length - a.missed.length).slice(0, 5);

  // Stat sheet: real box-score stats, counted ONLY in the weeks the player was in your starting
  // lineup. Per player (the grid) and rolled up the way an NFL team's stat sheet is (team stats).
  const SUM_KEYS = ['pass_att', 'pass_cmp', 'pass_yd', 'pass_td', 'pass_int', 'pass_sack', 'pass_fd', 'rush_att', 'rush_yd', 'rush_td', 'rush_fd',
    'rec_tgt', 'rec', 'rec_yd', 'rec_td', 'fum_lost', 'fgm', 'fga', 'xpm', 'xpa', 'sack', 'int', 'ff', 'fum_rec', 'def_td', 'def_st_td', 'safe', 'pts_allow', 'yds_allow'];
  const MAX_KEYS = ['pass_lng', 'rush_lng', 'rec_lng', 'fgm_lng'];
  const statRows = {};
  let statGames = 0;
  const hasStats = Boolean(weekStats && Object.keys(weekStats).length);
  if (hasStats) {
    for (let w = 1; w <= latestCompletedWeek; w++) {
      const snap = season?.rosterSnapshotByWeek?.[w]?.[manager];
      if (!snap?.starters?.length || !weekStats[w]) continue;
      statGames += 1;
      snap.starters.forEach(id => {
        if (!id || id === '0') return;
        const s = weekStats[w][id];
        const info = playersDB?.[id];
        const r = statRows[id] || (statRows[id] = { id, name: nameOf(id), pos: info?.position || null, team: info?.team || null, gs: 0, played: 0, points: players[id]?.points ?? 0, sums: {}, maxes: {} });
        r.gs += 1;
        if (!s) return;
        r.played += 1;
        SUM_KEYS.forEach(k => { if (Number.isFinite(s[k])) r.sums[k] = (r.sums[k] || 0) + s[k]; });
        MAX_KEYS.forEach(k => { if (Number.isFinite(s[k])) r.maxes[k] = Math.max(r.maxes[k] || 0, s[k]); });
      });
    }
  }
  const statList = Object.values(statRows);
  const OFFENSE = new Set(['QB', 'RB', 'WR', 'TE']);
  const sumOf = (list, k) => list.reduce((s, r) => s + (r.sums[k] || 0), 0);
  const maxOf = (list, k) => list.reduce((m, r) => Math.max(m, r.maxes[k] || 0), 0);
  const off = statList.filter(r => OFFENSE.has(r.pos));
  const defs = statList.filter(r => r.pos === 'DEF');
  const kicks = statList.filter(r => r.pos === 'K');
  const div = (a, b) => (b > 0 ? a / b : null);
  const passYd = sumOf(off, 'pass_yd'), rushYd = sumOf(off, 'rush_yd'), recYd = sumOf(off, 'rec_yd');
  const passAtt = sumOf(off, 'pass_att'), rushAtt = sumOf(off, 'rush_att'), recs = sumOf(off, 'rec');
  const defGames = defs.reduce((s, r) => s + r.played, 0);
  const teamStats = hasStats && statGames ? {
    games: statGames,
    offense: {
      totalYards: passYd + rushYd, passYd, rushYd, recYd,
      passTd: sumOf(off, 'pass_td'), rushTd: sumOf(off, 'rush_td'), recTd: sumOf(off, 'rec_td'),
      touchdowns: sumOf(off, 'rush_td') + sumOf(off, 'rec_td'),
      cmp: sumOf(off, 'pass_cmp'), passAtt, compPct: div(sumOf(off, 'pass_cmp') * 100, passAtt), yPerAtt: div(passYd, passAtt),
      rushAtt, yPerCarry: div(rushYd, rushAtt), recs, targets: sumOf(off, 'rec_tgt'), yPerRec: div(recYd, recs),
      interceptions: sumOf(off, 'pass_int'), fumblesLost: sumOf(off, 'fum_lost'), turnovers: sumOf(off, 'pass_int') + sumOf(off, 'fum_lost'),
      sacksTaken: sumOf(off, 'pass_sack'), firstDowns: sumOf(off, 'pass_fd') + sumOf(off, 'rush_fd'),
      longPass: maxOf(off, 'pass_lng'), longRush: maxOf(off, 'rush_lng'), longRec: maxOf(off, 'rec_lng')
    },
    defense: {
      games: defGames, sacks: sumOf(defs, 'sack'), interceptions: sumOf(defs, 'int'), forcedFumbles: sumOf(defs, 'ff'),
      fumbleRecoveries: sumOf(defs, 'fum_rec'), touchdowns: sumOf(defs, 'def_td') + sumOf(defs, 'def_st_td'), safeties: sumOf(defs, 'safe'),
      ptsAllowedPerGame: div(sumOf(defs, 'pts_allow'), defGames), ydsAllowedPerGame: div(sumOf(defs, 'yds_allow'), defGames)
    },
    kicking: {
      fgm: sumOf(kicks, 'fgm'), fga: sumOf(kicks, 'fga'), fgPct: div(sumOf(kicks, 'fgm') * 100, sumOf(kicks, 'fga')),
      longFg: maxOf(kicks, 'fgm_lng'), xpm: sumOf(kicks, 'xpm'), xpa: sumOf(kicks, 'xpa')
    }
  } : null;
  const POS_ORDER = ['QB', 'RB', 'WR', 'TE'];
  const statGrid = hasStats ? POS_ORDER.map(pos => ({
    pos, rows: off.filter(r => r.pos === pos).sort((a, b) => b.points - a.points)
  })).filter(g => g.rows.length) : [];
  const specialRows = [...defs, ...kicks].sort((a, b) => b.points - a.points);

  // Draft review: each of your picks, how it graded against its draft slot (the Draft Value meter's
  // number), where the player is now, and the points he gave you in the weeks you started him.
  const rostersNow = (confData?.rosters || []);
  const allPicks = draft?.picks || [];
  const draftRank = (value) => 1 + allPicks.filter(p => p.value > value).length;
  const verdictFor = (value) => {
    if (!allPicks.length) return null;
    const share = (draftRank(value) - 1) / allPicks.length;
    return share <= 0.1 ? 'Steal' : share <= 0.3 ? 'Hit' : share <= 0.7 ? 'As expected' : share <= 0.9 ? 'Miss' : 'Bust';
  };
  const myPicks = allPicks.filter(p => p.manager === manager && p.conf === conf).map(p => {
    const holder = rostersNow.find(r => (r.players || []).includes(p.playerId));
    const forMe = (() => {
      let points = 0, starts = 0;
      for (let w = 1; w <= latestCompletedWeek; w++) {
        const snap = season?.rosterSnapshotByWeek?.[w]?.[manager];
        if (snap?.starters?.includes(p.playerId) && Number.isFinite(snap.playersPoints?.[p.playerId])) { points += snap.playersPoints[p.playerId]; starts += 1; }
      }
      return { points, starts };
    })();
    return {
      ...p, verdict: verdictFor(p.value),
      now: holder ? (holder.manager === manager ? 'Your roster' : holder.manager) : 'Free agent',
      status: holder ? (holder.manager === manager ? 'kept' : 'moved') : 'dropped',
      forMePoints: forMe.points, forMeStarts: forMe.starts
    };
  }).sort((a, b) => a.pickNo - b.pickNo);
  const myDraftRow = (draft?.byTeam || []).find(t => t.manager === manager) || null;
  const draftSummary = myDraftRow ? {
    net: myDraftRow.net, picks: myDraftRow.picks,
    rank: 1 + (draft.byTeam || []).filter(t => t.net > myDraftRow.net).length, teams: (draft.byTeam || []).length
  } : null;

  // Waiver wire activity: completed waiver and free-agent moves that involve your roster, and the
  // FAAB you bid on the pickups, by the week each one processed.
  const myRosterId = Object.entries(rosterIdMap || {}).find(([, m]) => m === manager)?.[0];
  const moveList = (transactions || []).filter(t => (t.type === 'waiver' || t.type === 'free_agent') && t.status === 'complete'
    && myRosterId != null && (Object.values(t.adds || {}).some(rid => String(rid) === String(myRosterId))
      || Object.values(t.drops || {}).some(rid => String(rid) === String(myRosterId))));
  const faabWeeks = {};
  moveList.forEach(t => {
    const week = t.leg || 1;
    const bid = t.settings?.waiver_bid || 0;
    const adds = Object.entries(t.adds || {}).filter(([, rid]) => String(rid) === String(myRosterId))
      .map(([id]) => ({ id, name: nameOf(id), pos: playersDB?.[id]?.position || null, team: playersDB?.[id]?.team || null, bid }));
    const w = faabWeeks[week] || (faabWeeks[week] = { week, spent: 0, adds: [] });
    w.spent += bid;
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
      adds: mine(t.adds).map(id => ({ id, name: nameOf(id), pos: playersDB?.[id]?.position || null, team: playersDB?.[id]?.team || null, bid: t.settings?.waiver_bid || 0, ...startedPoints(id, week, true) })),
      drops: mine(t.drops).map(id => ({ id, name: nameOf(id), pos: playersDB?.[id]?.position || null, team: playersDB?.[id]?.team || null, ...startedPoints(id, week, false) }))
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
  // Roster moves (the standings number), ranked most to fewest in the whole league and in your conference.
  const movesRank = row ? {
    overall: 1 + standings.filter(r => (r.moves || 0) > (row.moves || 0)).length,
    conf: 1 + standings.filter(r => r.conf === conf && (r.moves || 0) > (row.moves || 0)).length,
    confTeams: standings.filter(r => r.conf === conf).length,
    most: Math.max(...standings.map(r => r.moves || 0)),
    avg: standings.reduce((s, r) => s + (r.moves || 0), 0) / standings.length
  } : null;
  const key = `${conf}:${manager}`;
  const myFleece = (fleece?.byTeam || []).find(t => t.manager === manager) || null;
  const dramaRow = (drama || []).find(r => r.manager === manager && r.conf === conf) || null;

  return {
    row, pfRank, movesRank, leagueSize: standings.length,
    weeks, games, mean, spread,
    allPlay: weeks.length ? allPlay : null,
    winStreak: longestRun(g => g.margin > 0), lossStreak: longestRun(g => g.margin < 0),
    closeRecord: record(games.filter(g => Math.abs(g.margin) < CLOSE_MARGIN)), closeMargin: CLOSE_MARGIN,
    inConfRecord: record(games.filter(g => g.kind === 'In-conference')), crossRecord: record(games.filter(g => g.kind === 'Cross-conference')),
    aboveAvg, aboveBest,
    headToHead: Object.values(opponents).sort((a, b) => b.games - a.games || b.margin - a.margin),
    ranks: ranks.length ? { list: ranks, best: Math.min(...ranks), worst: Math.max(...ranks), now: ranks[ranks.length - 1] } : null,
    overallRanks: overallRanks.length ? { list: overallRanks, best: Math.min(...overallRanks), worst: Math.max(...overallRanks), now: overallRanks[overallRanks.length - 1] } : null,
    bustsVsProj, risersVsProj, mostMissed, mostHurt, myPicks, draftSummary,
    teamStats, statGrid, specialRows,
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
