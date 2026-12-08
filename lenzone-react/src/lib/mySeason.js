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
  // `wins` is sorted biggest margin first and `losses` worst first, so the last of each is the closest.
  const closestWin = wins[wins.length - 1] || null;
  const closestLoss = losses[losses.length - 1] || null;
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

  // Lineup efficiency detail: each week's biggest sit/start miss (a benched player who outscored a
  // starter at his own position), and how many weeks were a perfect lineup.
  const lineupMisses = [];
  for (let w = 1; w <= latestCompletedWeek; w++) {
    const snap = season?.rosterSnapshotByWeek?.[w]?.[manager];
    if (!snap?.starters?.length || !snap.playersPoints) continue;
    const started = new Set(snap.starters);
    const pts = (id) => snap.playersPoints[id];
    let best = null;
    Object.keys(snap.playersPoints).filter(id => !started.has(id) && pts(id) > 0).forEach(benchId => {
      const pos = playersDB?.[benchId]?.position;
      snap.starters.filter(sid => sid && sid !== '0' && playersDB?.[sid]?.position === pos).forEach(sid => {
        const gain = pts(benchId) - (pts(sid) || 0);
        if (gain > 0 && (!best || gain > best.gain)) best = { week: w, gain, pos, started: { id: sid, name: nameOf(sid), points: pts(sid) || 0 }, benched: { id: benchId, name: nameOf(benchId), points: pts(benchId) } };
      });
    });
    if (best) lineupMisses.push(best);
  }
  lineupMisses.sort((a, b) => b.gain - a.gain);
  const perfectWeeks = weeks.filter(w => Number.isFinite(w.maxScore) && w.maxScore - w.score < 0.05).length;
  const effWeeks = weeks.filter(w => Number.isFinite(w.maxScore) && w.maxScore > 0);
  const avgLeft = effWeeks.length ? effWeeks.reduce((s, w) => s + (w.maxScore - w.score), 0) / effWeeks.length : null;

  // Players vs. projections, and availability. For every player on your roster each week:
  //   vs projection: in weeks YOU started him, points minus Sleeper's pregame projection for him.
  //   missed ("out"): on your roster, his NFL team played that week, and he did not play (Sleeper's
  //     games-played stat is missing for the week). That covers injuries, IR, suspensions and
  //     inactives -- not just a zero score. A team with no game that week is a bye, not a miss, and
  //     team defenses are skipped.
  //   limited: he played, but took under half of his own typical offensive snaps (median of his
  //     games, at least 15 snaps) -- a player who left a game hurt or lost his role. Sleeper keeps no
  //     per-week injury report, so this is a measured signal, not a labeled injury.
  // Without box-score stats loaded yet, "missed" falls back to a posted score of zero.
  const hasBye = (team, w) => Boolean(nflByTeamWeek && team && nflByTeamWeek[team] && !nflByTeamWeek[team][w]);
  const haveWeekStats = Boolean(weekStats && Object.keys(weekStats).length);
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
      const playable = pos !== 'DEF' && !bye;
      const st = weekStats?.[w]?.[id];
      const didPlay = haveWeekStats && weekStats[w] ? Boolean(st && st.gp > 0) : pts > 0;
      if (playable && !didPlay) {
        p.missed.push(w);
        if (started.has(id)) p.startedMissed += 1;
      } else if (playable && Number.isFinite(st?.off_snp)) {
        (p.snaps || (p.snaps = [])).push({ week: w, snaps: st.off_snp });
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
  rosterPlayers.forEach(p => {
    const counts = (p.snaps || []).map(s => s.snaps).sort((a, b) => a - b);
    const typical = counts.length >= 3 ? counts[Math.floor(counts.length / 2)] : null;
    p.limited = typical && typical >= 15 ? p.snaps.filter(s => s.snaps < typical * 0.5).map(s => s.week) : [];
    p.nowStatus = playersDB?.[p.id]?.injury_status || null;
  });
  const withDelta = rosterPlayers.filter(p => p.deltaStarts >= 2);
  const bustsVsProj = [...withDelta].sort((a, b) => a.deltaSum - b.deltaSum).filter(p => p.deltaSum < 0).slice(0, 5);
  const risersVsProj = [...withDelta].sort((a, b) => b.deltaSum - a.deltaSum).filter(p => p.deltaSum > 0).slice(0, 5);
  // Out / limited lists only make sense with the real games-played data; before it loads they stay empty.
  const mostMissed = !haveWeekStats ? [] : [...rosterPlayers].filter(p => p.missed.length > 0).sort((a, b) => b.missed.length - a.missed.length || b.weeksOnRoster - a.weeksOnRoster).slice(0, 5);
  const mostHurt = !haveWeekStats ? [] : [...rosterPlayers].map(p => ({ ...p, hurt: p.missed.length + p.limited.length })).filter(p => p.hurt > 0)
    .sort((a, b) => b.hurt - a.hurt || b.missed.length - a.missed.length).slice(0, 5);

  // Stat sheet: real box-score stats, counted ONLY in the weeks the player was in the starting
  // lineup. Built the same way for every team, so your numbers can be ranked against the league and
  // your conference. Per player (the grid) and rolled up like an NFL team stat sheet (team stats).
  // The league's own scoring (non-zero weights, from the Sleeper scoring settings) decides which stats
  // matter, so everything the league scores is summed, and the fantasy-point breakdown is built from it.
  const weights = {};
  Object.entries(confData?.scoringSettings || {}).forEach(([k, v]) => { if (Number.isFinite(Number(v)) && Number(v) !== 0) weights[k] = Number(v); });
  const PTS_ALLOW_KEYS = ['pts_allow_0', 'pts_allow_1_6', 'pts_allow_7_13', 'pts_allow_14_20', 'pts_allow_21_27', 'pts_allow_28_34', 'pts_allow_35p'];
  // Scoring categories: one or more feed stat keys rolled into a plain-English label. Any other stat the
  // league scores gets a category of its own so nothing is silently dropped.
  const CAT_DEFS = [
    { id: 'pass_yd', label: 'Passing yards', keys: ['pass_yd'] }, { id: 'pass_td', label: 'Passing TDs', keys: ['pass_td'] },
    { id: 'pass_int', label: 'Interceptions thrown', keys: ['pass_int'] },
    { id: 'rush_yd', label: 'Rushing yards', keys: ['rush_yd'] }, { id: 'rush_td', label: 'Rushing TDs', keys: ['rush_td'] },
    { id: 'rec', label: 'Receptions', keys: ['rec'] }, { id: 'rec_yd', label: 'Receiving yards', keys: ['rec_yd'] }, { id: 'rec_td', label: 'Receiving TDs', keys: ['rec_td'] },
    { id: 'two_pt', label: '2-point conversions', keys: ['pass_2pt', 'rush_2pt', 'rec_2pt'] },
    { id: 'fum_lost', label: 'Fumbles lost', keys: ['fum_lost'] }, { id: 'fum_rec_td', label: 'Fumble-recovery TDs', keys: ['fum_rec_td'] },
    { id: 'fgm_0_19', label: 'FG 0-19 yds', keys: ['fgm_0_19'] }, { id: 'fgm_20_29', label: 'FG 20-29 yds', keys: ['fgm_20_29'] }, { id: 'fgm_30_39', label: 'FG 30-39 yds', keys: ['fgm_30_39'] },
    { id: 'fgm_40_49', label: 'FG 40-49 yds', keys: ['fgm_40_49'] }, { id: 'fgm_50_59', label: 'FG 50-59 yds', keys: ['fgm_50_59'] }, { id: 'fgm_60p', label: 'FG 60+ yds', keys: ['fgm_60p'] },
    { id: 'fgmiss', label: 'Missed field goals', keys: ['fgmiss'] }, { id: 'xpm', label: 'Extra points made', keys: ['xpm'] }, { id: 'xpmiss', label: 'Missed extra points', keys: ['xpmiss'] },
    { id: 'sack', label: 'Defense sacks', keys: ['sack'] }, { id: 'int', label: 'Defense interceptions', keys: ['int'] },
    { id: 'ff', label: 'Forced fumbles', keys: ['ff', 'st_ff', 'def_st_ff'] }, { id: 'fum_rec', label: 'Fumble recoveries', keys: ['fum_rec', 'def_st_fum_rec', 'st_fum_rec'] },
    { id: 'def_td', label: 'Defense & special teams TDs', keys: ['def_td', 'def_st_td', 'st_td'] },
    { id: 'safe', label: 'Safeties', keys: ['safe'] }, { id: 'blk_kick', label: 'Blocked kicks', keys: ['blk_kick'] },
    { id: 'pts_allow', label: 'Defense points allowed', keys: PTS_ALLOW_KEYS }
  ];
  const usedKeys = new Set();
  const categories = CAT_DEFS.map(c => ({ ...c, keys: c.keys.filter(k => weights[k]) })).filter(c => c.keys.length);
  categories.forEach(c => c.keys.forEach(k => usedKeys.add(k)));
  Object.keys(weights).filter(k => !usedKeys.has(k)).forEach(k => categories.push({ id: k, label: k.replace(/_/g, ' '), keys: [k], other: true }));
  const KICK_BUCKETS = ['0_19', '20_29', '30_39', '40_49', '50_59', '60p'];
  const SUM_KEYS = [...new Set(['pass_att', 'pass_cmp', 'pass_yd', 'pass_td', 'pass_int', 'pass_sack', 'pass_fd', 'rush_att', 'rush_yd', 'rush_td', 'rush_fd',
    'rec_tgt', 'rec', 'rec_yd', 'rec_td', 'fum_lost', 'fgm', 'fga', 'xpm', 'xpa', 'sack', 'int', 'ff', 'fum_rec', 'def_td', 'def_st_td', 'safe', 'pts_allow', 'yds_allow',
    'fgmiss', 'xpmiss', ...KICK_BUCKETS.flatMap(b => [`fgm_${b}`, `fgmiss_${b}`]),
    ...Object.keys(weights)])];
  const MAX_KEYS = ['pass_lng', 'rush_lng', 'rec_lng', 'fgm_lng'];
  const hasStats = Boolean(weekStats && Object.keys(weekStats).length);
  const OFFENSE = new Set(['QB', 'RB', 'WR', 'TE']);
  const div = (a, b) => (b > 0 ? a / b : null);

  const sheetFor = (mgr, mgrSeason) => {
    const rows = {};
    let games = 0;
    for (let w = 1; w <= latestCompletedWeek; w++) {
      const snap = mgrSeason?.rosterSnapshotByWeek?.[w]?.[mgr];
      if (!snap?.starters?.length || !weekStats[w]) continue;
      games += 1;
      snap.starters.forEach(id => {
        if (!id || id === '0') return;
        const s = weekStats[w][id];
        const info = playersDB?.[id];
        const r = rows[id] || (rows[id] = { id, name: nameOf(id), pos: info?.position || null, team: info?.team || null, gs: 0, played: 0, points: 0, sums: {}, maxes: {}, log: [] });
        r.gs += 1;
        if (Number.isFinite(snap.playersPoints?.[id])) r.points += snap.playersPoints[id];
        if (!s) return;
        r.played += 1;
        r.log.push({ week: w, s });
        SUM_KEYS.forEach(k => { if (Number.isFinite(s[k])) r.sums[k] = (r.sums[k] || 0) + s[k]; });
        MAX_KEYS.forEach(k => { if (Number.isFinite(s[k])) r.maxes[k] = Math.max(r.maxes[k] || 0, s[k]); });
      });
    }
    const list = Object.values(rows);
    const sumOf = (l, k) => l.reduce((s, r) => s + (r.sums[k] || 0), 0);
    const maxOf = (l, k) => l.reduce((m, r) => Math.max(m, r.maxes[k] || 0), 0);
    const off = list.filter(r => OFFENSE.has(r.pos));
    const defs = list.filter(r => r.pos === 'DEF');
    const kicks = list.filter(r => r.pos === 'K');
    // Field goals by distance: made, missed and attempted (made + missed) per bucket, plus totals. Also a
    // check against the feed's own total attempts (`fga`); `gap` is nonzero if a miss had no distance bucket.
    kicks.forEach(r => {
      const bk = {};
      KICK_BUCKETS.forEach(b => {
        const made = r.sums[`fgm_${b}`] || 0, missed = r.sums[`fgmiss_${b}`] || 0;
        bk[b] = { made, missed, att: made + missed };
      });
      const f50 = { made: bk['50_59'].made + bk['60p'].made, missed: bk['50_59'].missed + bk['60p'].missed };
      f50.att = f50.made + f50.missed;
      const fgm = r.sums.fgm || 0, fga = r.sums.fga || 0, xpm = r.sums.xpm || 0, xpa = r.sums.xpa || 0;
      const bucketMade = KICK_BUCKETS.reduce((s, b) => s + bk[b].made, 0), bucketAtt = KICK_BUCKETS.reduce((s, b) => s + bk[b].att, 0);
      r.kick = {
        buckets: bk, f50, fgm, fga, fgPct: div(fgm * 100, fga), xpm, xpa, xpPct: div(xpm * 100, xpa), longFg: r.maxes.fgm_lng || 0,
        check: { bucketMade, bucketAtt, madeGap: fgm - bucketMade, attGap: fga - bucketAtt }
      };
    });
    const passYd = sumOf(off, 'pass_yd'), rushYd = sumOf(off, 'rush_yd'), recYd = sumOf(off, 'rec_yd');
    const passAtt = sumOf(off, 'pass_att'), rushAtt = sumOf(off, 'rush_att'), recs = sumOf(off, 'rec');
    const defGames = defs.reduce((s, r) => s + r.played, 0);
    // Where the fantasy points came from: each category's stat total x the league's weight, over every starter.
    const catPoints = {};
    categories.forEach(c => {
      const total = c.keys.reduce((s, k) => s + sumOf(list, k), 0);
      catPoints[c.id] = { total, points: c.keys.reduce((s, k) => s + sumOf(list, k) * weights[k], 0) };
    });
    const actual = list.reduce((s, r) => s + r.points, 0);
    const explained = Object.values(catPoints).reduce((s, c) => s + c.points, 0);
    const stats = games ? {
      games, breakdown: { cats: catPoints, actual, explained },
      // Fantasy points and starts by position, so "Compare with" can line up position totals.
      byPos: Object.fromEntries(['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map(pos => {
        const rs = list.filter(r => r.pos === pos);
        return [pos, { points: rs.reduce((s, r) => s + r.points, 0), starts: rs.reduce((s, r) => s + r.gs, 0),
          // Raw stat totals (s_<key>) so the starter grid can line up each column for a comparison.
          ...Object.fromEntries(SUM_KEYS.map(k => [`s_${k}`, sumOf(rs, k)])) }];
      })),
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
        takeaways: sumOf(defs, 'int') + sumOf(defs, 'fum_rec'),
        ptsAllowedPerGame: div(sumOf(defs, 'pts_allow'), defGames), ydsAllowedPerGame: div(sumOf(defs, 'yds_allow'), defGames)
      },
      kicking: {
        fgm: sumOf(kicks, 'fgm'), fga: sumOf(kicks, 'fga'), fgPct: div(sumOf(kicks, 'fgm') * 100, sumOf(kicks, 'fga')),
        longFg: maxOf(kicks, 'fgm_lng'), xpm: sumOf(kicks, 'xpm'), xpa: sumOf(kicks, 'xpa')
      }
    } : null;
    return { list, off, defs, kicks, stats };
  };

  const mine = hasStats ? sheetFor(manager, season) : { list: [], off: [], defs: [], kicks: [], stats: null };
  const teamStats = mine.stats;
  // Point sources: the same per-week stats x league weights, kept per player, per category and per week,
  // so the explorer's totals reconcile with the category bars above it.
  const pointSources = (() => {
    if (!hasStats) return null;
    const cats = categories.map(c => ({ id: c.id, label: c.label, points: 0, players: [] }));
    const catById = Object.fromEntries(cats.map(c => [c.id, c]));
    const players = [];
    mine.list.forEach(r => {
      const pl = { id: r.id, name: r.name, pos: r.pos, team: r.team, points: 0, starts: r.gs, categories: [], weeks: [] };
      const weekPts = {};
      categories.forEach(c => {
        const weeks = [];
        let statTotal = 0, points = 0;
        r.log.forEach(({ week, s }) => {
          const stat = c.keys.reduce((a, k) => a + (Number.isFinite(s[k]) ? s[k] : 0), 0);
          const pts = c.keys.reduce((a, k) => a + (Number.isFinite(s[k]) ? s[k] * weights[k] : 0), 0);
          if (Math.abs(pts) < 1e-9) return;
          weeks.push({ week, points: pts, stat });
          statTotal += stat; points += pts;
          weekPts[week] = (weekPts[week] || 0) + pts;
        });
        if (!weeks.length) return;
        weeks.sort((a, b) => a.week - b.week);
        pl.categories.push({ id: c.id, label: c.label, points, statTotal, weeks });
        pl.points += points;
        catById[c.id].points += points;
        catById[c.id].players.push({ id: r.id, name: r.name, pos: r.pos, team: r.team, points, statTotal, starts: r.gs, weeks });
      });
      if (!pl.categories.length) return;
      pl.categories.sort((a, b) => b.points - a.points);
      pl.weeks = Object.entries(weekPts).map(([week, points]) => ({ week: Number(week), points })).sort((a, b) => a.week - b.week);
      players.push(pl);
    });
    cats.forEach(c => c.players.sort((a, b) => b.points - a.points));
    players.sort((a, b) => b.points - a.points);
    return {
      categories: cats.filter(c => c.players.length).sort((a, b) => b.points - a.points),
      players,
      total: players.reduce((s, p) => s + p.points, 0)
    };
  })();
  // Rank each team stat among all 24 teams and within your conference. `low` marks stats where fewer is better.
  const STAT_RANKS = [
    ['offense', 'totalYards'], ['offense', 'passYd'], ['offense', 'rushYd'], ['offense', 'recYd'], ['offense', 'touchdowns'], ['offense', 'firstDowns'],
    ['offense', 'compPct'], ['offense', 'yPerAtt'], ['offense', 'yPerCarry'], ['offense', 'yPerRec'],
    ['offense', 'turnovers', 'low'], ['offense', 'sacksTaken', 'low'], ['offense', 'longPass'], ['offense', 'longRush'], ['offense', 'longRec'],
    ['defense', 'sacks'], ['defense', 'interceptions'], ['defense', 'forcedFumbles'], ['defense', 'fumbleRecoveries'], ['defense', 'takeaways'], ['defense', 'touchdowns'],
    ['defense', 'ptsAllowedPerGame', 'low'], ['defense', 'ydsAllowedPerGame', 'low'],
    ['kicking', 'fgm'], ['kicking', 'fgPct'], ['kicking', 'longFg'], ['kicking', 'xpm']
  ];
  const statRanks = {};
  // Every team's stat sheet plus league and per-conference averages, so "Compare with" reuses this
  // pass instead of rebuilding the sheets.
  let statCompare = null;
  if (teamStats) {
    const everyoneStats = [...afcManagers.map(m => [m, 'AFC', afcSeason]), ...nfcManagers.map(m => [m, 'NFC', nfcSeason])]
      .map(([m, c, s]) => ({ m, c, stats: m === manager ? teamStats : sheetFor(m, s).stats })).filter(x => x.stats);
    const avgOf = (list, g, k) => {
      const v = list.map(x => x.stats[g][k]).filter(Number.isFinite);
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    };
    const avg = { league: {}, AFC: {}, NFC: {} };
    STAT_RANKS.forEach(([g, k]) => {
      avg.league[`${g}.${k}`] = avgOf(everyoneStats, g, k);
      ['AFC', 'NFC'].forEach(c => { avg[c][`${g}.${k}`] = avgOf(everyoneStats.filter(x => x.c === c), g, k); });
    });
    // Category fantasy points and position totals averaged the same way (keys `cat.<id>`, `pos.<POS>.points|starts`).
    const meanBy = (list, fn) => avgOfList(list.map(fn));
    ['league', 'AFC', 'NFC'].forEach(k => {
      const pool = k === 'league' ? everyoneStats : everyoneStats.filter(x => x.c === k);
      categories.forEach(c => { avg[k][`cat.${c.id}`] = meanBy(pool, x => x.stats.breakdown.cats[c.id]?.points); });
      ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].forEach(pos => ['points', 'starts', ...SUM_KEYS.map(k => `s_${k}`)].forEach(f => { avg[k][`pos.${pos}.${f}`] = meanBy(pool, x => x.stats.byPos?.[pos]?.[f]); }));
    });
    statCompare = {
      sheets: Object.fromEntries(everyoneStats.map(x => [x.m, x.stats])), avg,
      low: STAT_RANKS.filter(s => s[2] === 'low').map(s => `${s[0]}.${s[1]}`)
    };
    STAT_RANKS.forEach(([group, key, dir]) => {
      const mineV = teamStats[group][key];
      if (mineV == null) return;
      const better = (v) => (dir === 'low' ? v < mineV : v > mineV);
      const pool = everyoneStats.filter(x => x.stats[group][key] != null);
      statRanks[`${group}.${key}`] = {
        overall: 1 + pool.filter(x => better(x.stats[group][key])).length, overallOf: pool.length,
        conf: 1 + pool.filter(x => x.c === conf && better(x.stats[group][key])).length, confOf: pool.filter(x => x.c === conf).length
      };
    });
    // The same ranking for each scoring category's fantasy points (more is better).
    categories.forEach(c => {
      const mineV = teamStats.breakdown.cats[c.id].points;
      const pool = everyoneStats;
      statRanks[`cat.${c.id}`] = {
        overall: 1 + pool.filter(x => x.stats.breakdown.cats[c.id].points > mineV + 1e-9).length, overallOf: pool.length,
        conf: 1 + pool.filter(x => x.c === conf && x.stats.breakdown.cats[c.id].points > mineV + 1e-9).length, confOf: pool.filter(x => x.c === conf).length
      };
    });
  }
  const POS_ORDER = ['QB', 'RB', 'WR', 'TE'];
  const statGrid = hasStats ? POS_ORDER.map(pos => ({
    pos, rows: mine.off.filter(r => r.pos === pos).sort((a, b) => b.points - a.points)
  })).filter(g => g.rows.length) : [];
  const kickerRows = [...mine.kicks].sort((a, b) => b.points - a.points);
  const defenseRows = [...mine.defs].sort((a, b) => b.points - a.points);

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
      forMePoints: forMe.points, forMeStarts: forMe.starts,
      // Games he was out (did not play) and games he was limited while on your roster, so a pick
      // hurt by injury is visible next to its grade.
      outWeeks: roster[p.playerId]?.missed || [], limitedWeeks: roster[p.playerId]?.limited || [],
      weeksOnRoster: roster[p.playerId]?.weeksOnRoster ?? 0,
      perStart: forMe.starts ? forMe.points / forMe.starts : null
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
  // Picks that left your roster: what they scored in other teams' lineups afterward.
  myPicks.forEach(p => { if (p.status !== 'kept') p.elsewhere = startedPoints(p.playerId, 1, false); });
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
    hasStats, teamStats, pointSources, statRanks, statCompare, statGrid, kickerRows, defenseRows, scoringWeights: weights, scoringCategories: categories,
    lineupMisses: lineupMisses.slice(0, 6), perfectWeeks, avgLeft,
    topStarters: topStarters.slice(0, 8), bestGame, byPosition, topBench: topBench.slice(0, 5), topAgainst: topAgainst.slice(0, 5),
    dramaPlayers: dramaRow ? dramaRow.players.slice(0, 5) : [],
    // Same deduped count as the standings (trades included), so the two pages always agree.
    moves: row?.moves ?? moveList.length, faabByWeek, faabTotal,
    // The same trade objects the Fleece meter renders, so the page can reuse its cards.
    tradeList: (fleece?.trades || []).filter(tr => tr.sides.some(s => s.manager === manager)),
    moveLog, upcoming,
    draftBest: (draft?.byTeam || []).find(t => t.manager === manager)?.best || null,
    best: byScore[0] || null, worst: byScore[byScore.length - 1] || null,
    bigWin: wins[0] || null, bigLoss: losses[0] || null, closestWin, closestLoss,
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

// "Compare with": the second team (or average) the My Season page can lay next to yours.
export const COMPARE_LEAGUE = 'league-average';
export const COMPARE_CONF = 'conference-average';
// "Draft twin": the team in the other conference's league that picked from the same draft slot.
export const COMPARE_TWIN = 'draft-twin';

const avgOfList = (list) => {
  const v = list.filter(Number.isFinite);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

// Builds one normalized object for any compare target:
//   a manager        -> their own season report (built without the box-score sheets, so it stays cheap)
//   league / conf avg -> per-week averages over every team in the pool, from the same posted scores
// Each week entry has score, projDelta (score minus projection), maxScore, effPct and, for managers,
// leagueRank and luck. Anything that can't be computed is null so the page skips it.
// `base` is the same input object buildSeasonReport takes, without manager / conf.
export function buildCompare({ target, conf, report, base }) {
  const { afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, latestCompletedWeek, standings, afcData, nfcData, projectionsByWeek, playersDB } = base;
  const effOf = (score, max) => (Number.isFinite(max) && max > 0 ? (score / max) * 100 : null);
  const { draft, fleece, waiver, drama } = base;
  // Fantasy points by position from each team's starters, the same sum the "Points by position" card uses.
  const posTotals = (mgr, seasonOf) => {
    const acc = {};
    for (let w = 1; w <= latestCompletedWeek; w++) {
      const snap = seasonOf?.rosterSnapshotByWeek?.[w]?.[mgr];
      (snap?.starters || []).forEach(id => {
        const pts = snap.playersPoints?.[id];
        const pos = playersDB?.[id]?.position;
        if (!id || id === '0' || !pos || !Number.isFinite(pts)) return;
        acc[pos] = (acc[pos] || 0) + pts;
      });
    }
    return acc;
  };
  const gm = (g) => (g ? { margin: g.margin, week: g.week } : null);
  if (target !== COMPARE_LEAGUE && target !== COMPARE_CONF) {
    const tConf = afcManagers.includes(target) ? 'AFC' : nfcManagers.includes(target) ? 'NFC' : null;
    if (!tConf) return null;
    const r = buildSeasonReport({ ...base, manager: target, conf: tConf, weekStats: null, transactions: [], rosterIdMap: {} });
    const weeks = {};
    r.weeks.forEach(w => {
      weeks[w.week] = {
        score: w.score, leagueRank: w.leagueRank, maxScore: w.maxScore, effPct: effOf(w.score, w.maxScore),
        projDelta: Number.isFinite(w.projected) ? w.score - w.projected : null, luck: w.lpEarned - w.lpExpected
      };
    });
    return {
      kind: 'manager', manager: target, conf: tConf, weeks,
      ranks: r.ranks?.list || null, overallRanks: r.overallRanks?.list || null,
      pf: r.row?.pf ?? null, moves: r.row?.moves ?? null, mean: r.mean, spread: r.spread,
      allPlay: r.allPlay, winStreak: r.winStreak, closeRecord: r.closeRecord, closeMargin: r.closeMargin,
      bestGame: r.bestGame ? { points: r.bestGame.best.points, week: r.bestGame.best.week, name: r.bestGame.name } : null,
      bigWin: gm(r.bigWin), bigLoss: gm(r.bigLoss), closestWin: gm(r.closestWin), closestLoss: gm(r.closestLoss),
      byPos: posTotals(target, tConf === 'AFC' ? afcSeason : nfcSeason),
      players: {
        top: r.topStarters.slice(0, 5), bench: r.topBench.slice(0, 3), busts: r.bustsVsProj.slice(0, 3), risers: r.risersVsProj.slice(0, 3)
      },
      draft: r.draftSummary, trades: r.trades, waiver: r.waiver,
      dramaScore: (drama || []).find(d => d.manager === target && d.conf === tConf)?.score ?? null
    };
  }
  const isConf = target === COMPARE_CONF;
  const poolStandings = standings.filter(s => !isConf || s.conf === conf);
  const weeks = {};
  for (let w = 1; w <= latestCompletedWeek; w++) {
    const rows = weekTeamResults(w, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers);
    const pool = isConf ? rows.filter(r => r.conf === conf) : rows;
    if (!pool.length) continue;
    const maxMap = computeMaxScoresByManager(afcData, nfcData, afcSeason, nfcSeason, w, playersDB) || {};
    const deltas = [], maxes = [], effs = [];
    pool.forEach(r => {
      const seasonOf = r.conf === 'AFC' ? afcSeason : nfcSeason;
      const confData = r.conf === 'AFC' ? afcData : nfcData;
      const snap = seasonOf?.rosterSnapshotByWeek?.[w]?.[r.manager];
      if (snap?.starters?.length && projectionsByWeek?.[w]) {
        const field = scoringFieldFor(confData?.receptionPoints);
        let sum = 0, counted = 0;
        snap.starters.forEach(id => {
          if (!id || id === '0') return;
          const p = projectedPoints(projectionsByWeek[w], id, confData?.scoringSettings, field);
          if (Number.isFinite(p)) { sum += p; counted += 1; }
        });
        if (counted) deltas.push(r.score - sum);
      }
      const mx = maxMap[r.manager];
      if (Number.isFinite(mx)) {
        const m = Math.max(mx, r.score);
        maxes.push(m);
        const e = effOf(r.score, m);
        if (e != null) effs.push(e);
      }
    });
    weeks[w] = { score: avgOfList(pool.map(r => r.score)), leagueRank: null, maxScore: avgOfList(maxes), effPct: avgOfList(effs), projDelta: avgOfList(deltas), luck: null };
  }
  const scoreList = Object.values(weeks).map(x => x.score);
  // Averages over every team in the pool (a team with no trade or pickup row counts as zero).
  const poolTeams = [...afcManagers.map(m => [m, 'AFC']), ...nfcManagers.map(m => [m, 'NFC'])].filter(([, c]) => !isConf || c === conf);
  const rowsOf = (list) => poolTeams.map(([m, c]) => (list || []).find(t => t.manager === m && t.conf === c) || null);
  const meanField = (list, f) => avgOfList(rowsOf(list).map(t => (t ? t[f] : 0)));
  const posAcc = {};
  poolTeams.forEach(([m, c]) => {
    Object.entries(posTotals(m, c === 'AFC' ? afcSeason : nfcSeason)).forEach(([pos, v]) => { (posAcc[pos] || (posAcc[pos] = [])).push(v); });
  });
  const draftRows = (draft?.byTeam || []).filter(t => poolTeams.some(([m, c]) => m === t.manager && c === t.conf));
  return {
    kind: isConf ? 'conf' : 'league', manager: null, conf: isConf ? conf : null, weeks,
    ranks: null, overallRanks: null,
    pf: avgOfList(poolStandings.map(s => s.pf)), moves: avgOfList(poolStandings.map(s => s.moves || 0)),
    mean: avgOfList(scoreList), spread: null, allPlay: null, winStreak: null, closeRecord: null, bestGame: null,
    bigWin: null, bigLoss: null, closestWin: null, closestLoss: null,
    byPos: Object.fromEntries(Object.entries(posAcc).map(([pos, v]) => [pos, v.reduce((a, b) => a + b, 0) / poolTeams.length])),
    players: null,
    draft: draftRows.length ? { net: avgOfList(draftRows.map(t => t.net)), rank: null, teams: draftRows.length } : null,
    trades: fleece?.byTeam ? { trades: meanField(fleece.byTeam, 'trades'), won: meanField(fleece.byTeam, 'won'), lost: meanField(fleece.byTeam, 'lost'), net: meanField(fleece.byTeam, 'net') } : null,
    waiver: waiver?.length ? { pickups: meanField(waiver, 'pickups'), net: meanField(waiver, 'net') } : null,
    dramaScore: drama?.length ? meanField(drama, 'score') : null
  };
}
