// Fun season awards. Every award is computed from the real data the site already loads (posted
// weekly scores, the standings, the luck / waiver / trade meters, the bench-points log); nothing is
// estimated or invented. An award with too little data behind it is simply left out.
//
// computeAwards() returns one entry per award:
//   { id, emoji, title, blurb, ranking: [{ manager, conf, value, display }] }
// `ranking` lists every eligible team, best first (the "winner" is ranking[0]; a tie at the top is
// reported through `tied`). Callers filter `ranking` by conference to get a conference winner.
import { weekTeamResults } from './funStats';
import { COMMISSIONER_AWARDS } from './commissionerAwards';
import { buildPostseasonSeeds } from './statsMath';

export const CLOSE_MARGIN = 10;
const MIN_WEEKS = 6; // consistency / trend awards need a real sample

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const stdev = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length); };
const longestRun = (items, pred) => { let best = 0, run = 0; items.forEach(g => { run = pred(g) ? run + 1 : 0; if (run > best) best = run; }); return best; };

// Per-team raw facts from the weekly results.
export function collectTeamFacts({ latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, benchByWeek }) {
  const teams = {};
  const get = (r) => {
    const key = `${r.conf}:${r.manager}`;
    return teams[key] || (teams[key] = { key, manager: r.manager, conf: r.conf, weeks: [], games: [], highWeeks: 0, lowWeeks: 0, bench: 0, benchWeeks: 0, perfect: 0 });
  };
  for (let w = 1; w <= latestCompletedWeek; w++) {
    const rows = weekTeamResults(w, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers);
    if (!rows.length) continue;
    const scoresSorted = rows.map(r => r.score).sort((a, b) => a - b);
    const q = (p) => scoresSorted[Math.floor(p * (scoresSorted.length - 1))];
    const q75 = q(0.75), q25 = q(0.25), med = q(0.5);
    const top = scoresSorted[scoresSorted.length - 1], bottom = scoresSorted[0];
    rows.forEach(r => {
      const t = get(r);
      t.weeks.push({ week: w, score: r.score, boom: r.score >= q75, bust: r.score <= q25 });
      if (r.score === top) t.highWeeks += 1;
      if (r.score === bottom) t.lowWeeks += 1;
      const left = benchByWeek?.[w]?.[`${r.conf}:${r.manager}`];
      const other = r.conf === 'AFC' ? 'NFC' : 'AFC';
      [[r.intraOpp, r.intraOppScore, r.conf], [r.crossOpp, r.crossOppScore, other]].forEach(([opp, oppScore, oppConf]) => {
        if (oppScore != null) t.games.push({ week: w, margin: r.score - oppScore, left: Number.isFinite(left) ? left : null, opp, oppConf, aboveMedian: r.score > med });
      });
      if (Number.isFinite(left)) { t.bench += left; t.benchWeeks += 1; if (left < 0.005) t.perfect += 1; }
    });
  }
  return teams;
}

const f1 = (v) => v.toFixed(1);
const signed = (v, d = 1) => `${v > 0 ? '+' : ''}${v.toFixed(d)}`;

export function computeAwards({
  latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers,
  standings = [], luck = null, seasonBoom = null, waiver = null, fleece = null, benchByWeek = null, standingsHistory = null,
  ownerIdMaps = null, draft = null
}) {
  const facts = collectTeamFacts({ latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers, benchByWeek });
  const teams = Object.values(facts);
  const stRow = new Map(standings.map(r => [`${r.conf}:${r.manager}`, r]));
  const awards = [];
  // add(): build one award. `value(t)` returns a number or null (not eligible); `best` is 'max' or 'min'.
  const add = ({ id, emoji, title, blurb, best = 'max', value, display, pool = teams, single = false }) => {
    const ranking = pool.map(t => ({ t, v: value(t) })).filter(x => Number.isFinite(x.v))
      .sort((a, b) => (best === 'max' ? b.v - a.v : a.v - b.v) || a.t.manager.localeCompare(b.t.manager))
      .map(({ t, v }) => ({ manager: t.manager, conf: t.conf, value: v, display: display(v, t) }));
    if (ranking.length < (single ? 1 : 2)) return;
    // "tied" counts teams sharing the top displayed value, so a shared record is shown honestly.
    const tied = ranking.filter(r => r.display === ranking[0].display).length;
    awards.push({ id, emoji, title, blurb, ranking, tied, single });
  };

  // ---- Single-week and single-game extremes
  add({ id: 'rocket', emoji: '🚀', title: 'The Rocket', blurb: 'Highest single-week score of the season.',
    value: t => (t.weeks.length ? Math.max(...t.weeks.map(w => w.score)) : null), display: (v, t) => `${f1(v)} · Wk ${t.weeks.find(w => w.score === v)?.week}` });
  add({ id: 'rockbottom', emoji: '🪨', title: 'Rock Bottom', blurb: 'Lowest single-week score of the season.', best: 'min',
    value: t => (t.weeks.length ? Math.min(...t.weeks.map(w => w.score)) : null), display: (v, t) => `${f1(v)} · Wk ${t.weeks.find(w => w.score === v)?.week}` });
  add({ id: 'blowout', emoji: '🔨', title: 'Blowout Artist', blurb: 'Biggest margin of victory in any game.',
    value: t => (t.games.length ? Math.max(...t.games.map(g => g.margin)) : null), display: (v, t) => `+${f1(v)} · Wk ${t.games.find(g => g.margin === v)?.week}` });
  add({ id: 'punchingbag', emoji: '🥊', title: 'Punching Bag', blurb: 'Biggest margin of defeat in any game.', best: 'min',
    value: t => (t.games.length ? Math.min(...t.games.map(g => g.margin)) : null), display: (v, t) => `${f1(v)} · Wk ${t.games.find(g => g.margin === v)?.week}` });
  add({ id: 'photofinish', emoji: '📸', title: 'Photo Finish', blurb: 'Closest win of the season.', best: 'min',
    value: t => { const w = t.games.filter(g => g.margin > 0).map(g => g.margin); return w.length ? Math.min(...w) : null; },
    display: (v, t) => `+${v.toFixed(2)} · Wk ${t.games.find(g => g.margin === v)?.week}` });
  add({ id: 'sohonest', emoji: '😭', title: 'So Close', blurb: 'Closest loss of the season.', best: 'min',
    value: t => { const l = t.games.filter(g => g.margin < 0).map(g => -g.margin); return l.length ? Math.min(...l) : null; },
    display: (v, t) => `-${v.toFixed(2)} · Wk ${t.games.find(g => -g.margin === v)?.week}` });

  // ---- Weekly high / low score counts
  add({ id: 'weeklychamp', emoji: '🏆', title: 'Weekly Champ', blurb: 'Most weeks with the highest score in the league.',
    value: t => (t.highWeeks > 0 ? t.highWeeks : null), display: v => `${v} week${v === 1 ? '' : 's'}` });
  add({ id: 'weeklydud', emoji: '😬', title: 'Weekly Dud', blurb: 'Most weeks with the lowest score in the league.',
    value: t => (t.lowWeeks > 0 ? t.lowWeeks : null), display: v => `${v} week${v === 1 ? '' : 's'}` });

  // ---- Consistency
  add({ id: 'consistent', emoji: '🧘', title: 'Mr. Consistent', blurb: 'Smallest swings from week to week.', best: 'min',
    value: t => (t.weeks.length >= MIN_WEEKS ? stdev(t.weeks.map(w => w.score)) : null), display: v => `±${f1(v)} pts` });
  add({ id: 'rollercoaster', emoji: '🎢', title: 'The Rollercoaster', blurb: 'Biggest swings from week to week.',
    value: t => (t.weeks.length >= MIN_WEEKS ? stdev(t.weeks.map(w => w.score)) : null), display: v => `±${f1(v)} pts` });

  // ---- Close games and streaks
  const closeNet = (t) => { const c = t.games.filter(g => g.margin !== 0 && Math.abs(g.margin) < CLOSE_MARGIN); return c.length ? c.filter(g => g.margin > 0).length - c.filter(g => g.margin < 0).length : null; };
  const closeRec = (t) => { const c = t.games.filter(g => g.margin !== 0 && Math.abs(g.margin) < CLOSE_MARGIN); return `${c.filter(g => g.margin > 0).length}-${c.filter(g => g.margin < 0).length}`; };
  add({ id: 'ice', emoji: '🧊', title: 'Ice in the Veins', blurb: `Best record in games decided by under ${CLOSE_MARGIN} points.`,
    value: closeNet, display: (v, t) => `${closeRec(t)} in close games` });
  add({ id: 'heartbreak', emoji: '💔', title: 'Heartbreak Hotel', blurb: `Worst record in games decided by under ${CLOSE_MARGIN} points.`, best: 'min',
    value: closeNet, display: (v, t) => `${closeRec(t)} in close games` });
  add({ id: 'hotstreak', emoji: '🔥', title: 'Hot Streak', blurb: 'Longest winning streak (each week has two games).',
    value: t => (t.games.length ? longestRun(t.games, g => g.margin > 0) : null), display: v => `${v} straight wins` });
  add({ id: 'coldsnap', emoji: '🥶', title: 'Cold Snap', blurb: 'Longest losing streak (each week has two games).',
    value: t => (t.games.length ? longestRun(t.games, g => g.margin < 0) : null), display: v => `${v} straight losses` });

  // ---- Trend: second half of the season vs. the first
  const halves = (t) => { const n = t.weeks.length; if (n < MIN_WEEKS) return null; const h = Math.floor(n / 2); return mean(t.weeks.slice(n - h).map(w => w.score)) - mean(t.weeks.slice(0, h).map(w => w.score)); };
  add({ id: 'latebloomer', emoji: '🌱', title: 'Late Bloomer', blurb: 'Biggest jump in average score, second half vs. first half.',
    value: halves, display: v => `${signed(v)} pts a week` });
  add({ id: 'cliff', emoji: '📉', title: 'Fell Off a Cliff', blurb: 'Biggest drop in average score, second half vs. first half.', best: 'min',
    value: halves, display: v => `${signed(v)} pts a week` });

  // ---- Lineups
  add({ id: 'benchwarmer', emoji: '🪑', title: 'Benchwarmer of the Year', blurb: 'Most points left on the bench over the season.',
    value: t => (t.benchWeeks >= MIN_WEEKS ? t.bench : null), display: v => `${f1(v)} pts left` });
  add({ id: 'genius', emoji: '🎯', title: 'Lineup Genius', blurb: 'Fewest points left on the bench over the season.', best: 'min',
    value: t => (t.benchWeeks >= MIN_WEEKS ? t.bench : null), display: v => `${f1(v)} pts left` });

  // ---- Perfect lineups, close-game counts, and "a better lineup would have won"
  add({ id: 'perfect', emoji: '💎', title: 'Mr. Perfect', blurb: 'Most weeks with a perfect lineup (nothing better on the bench).',
    value: t => (t.benchWeeks >= MIN_WEEKS && t.perfect > 0 ? t.perfect : null), display: v => `${v} perfect week${v === 1 ? '' : 's'}` });
  const closeWins = (t) => { const n = t.games.filter(g => g.margin > 0 && g.margin < CLOSE_MARGIN).length; return n > 0 ? n : null; };
  const closeLosses = (t) => { const n = t.games.filter(g => g.margin < 0 && -g.margin < CLOSE_MARGIN).length; return n > 0 ? n : null; };
  add({ id: 'nailbiter', emoji: '😅', title: 'Nail-Biter King', blurb: `Most wins decided by under ${CLOSE_MARGIN} points.`,
    value: closeWins, display: v => `${v} close win${v === 1 ? '' : 's'}` });
  add({ id: 'closelosses', emoji: '😩', title: 'So Many Heartbreaks', blurb: `Most losses decided by under ${CLOSE_MARGIN} points.`,
    value: closeLosses, display: v => `${v} close loss${v === 1 ? '' : 'es'}` });
  // A loss where the best lineup that was on the roster would have outscored the opponent.
  const couldaWon = (t) => {
    if (t.benchWeeks < MIN_WEEKS) return null;
    const n = t.games.filter(g => g.margin < 0 && g.left != null && g.margin + g.left > 0).length;
    return n > 0 ? n : null;
  };
  add({ id: 'coulda', emoji: '🤦', title: 'Coulda, Woulda, Shoulda', blurb: 'Most losses a better lineup from the same roster would have turned into wins.',
    value: couldaWon, display: v => `${v} loss${v === 1 ? '' : 'es'} that should\'ve been wins` });

  // ---- Strength of schedule results, hot/cold weeks, starts, sweeps
  const rankOf = new Map(standings.map(r => [`${r.conf}:${r.manager}`, r.rank]));
  const confSize = standings.reduce((m, r) => ({ ...m, [r.conf]: (m[r.conf] || 0) + 1 }), {});
  const oppRank = (g) => rankOf.get(`${g.oppConf}:${g.opp}`);
  const winsVs = (pred) => (t) => { const n = t.games.filter(g => g.margin > 0 && g.opp && pred(oppRank(g), confSize[g.oppConf] || 12)).length; return n > 0 ? n : null; };
  if (standings.length) {
    add({ id: 'giantkiller', emoji: '🗡️', title: 'Giant Killer', blurb: 'Most wins over teams that finished in the top 3 of their conference.',
      value: winsVs(r => r != null && r <= 3), display: v => `${v} win${v === 1 ? '' : 's'} over top-3 teams` });
    add({ id: 'bully', emoji: '😈', title: 'Bully', blurb: 'Most wins over teams that finished in the bottom 3 of their conference.',
      value: winsVs((r, n) => r != null && r > n - 3), display: v => `${v} win${v === 1 ? '' : 's'} over bottom-3 teams` });
  }
  // Lost the first meeting with an opponent, won the rematch.
  add({ id: 'revenge', emoji: '🔁', title: 'Revenge Tour', blurb: 'Most rematches won after losing the first meeting.',
    value: t => {
      const byOpp = {};
      t.games.forEach(g => { if (g.opp) (byOpp[`${g.oppConf}:${g.opp}`] ||= []).push(g); });
      const n = Object.values(byOpp).filter(gs => gs.length >= 2 && gs[0].margin < 0 && gs[1].margin > 0).length;
      return n > 0 ? n : null;
    }, display: v => `${v} revenge win${v === 1 ? '' : 's'}` });
  add({ id: 'boombust', emoji: '🎰', title: 'Boom-or-Bust Merchant', blurb: 'Most weeks in the league\'s top or bottom quarter. Never boring.',
    value: t => (t.weeks.length >= MIN_WEEKS ? t.weeks.filter(w => w.boom || w.bust).length : null),
    display: (v, t) => `${t.weeks.filter(w => w.boom).length} boom · ${t.weeks.filter(w => w.bust).length} bust` });
  const early = (t) => t.games.filter(g => g.week <= 4);
  add({ id: 'faststart', emoji: '🏁', title: 'Fast Starter', blurb: 'Most wins in the first four weeks.',
    value: t => (early(t).length >= 6 ? early(t).filter(g => g.margin > 0).length : null), display: (v, t) => `${v}-${early(t).filter(g => g.margin < 0).length} through Week 4` });
  add({ id: 'slowstart', emoji: '🐌', title: 'Slow Starter', blurb: 'Fewest wins in the first four weeks.', best: 'min',
    value: t => (early(t).length >= 6 ? early(t).filter(g => g.margin > 0).length : null), display: (v, t) => `${v}-${early(t).filter(g => g.margin < 0).length} through Week 4` });
  add({ id: 'sweep', emoji: '🧹', title: 'Sweep Artist', blurb: 'Most weeks winning both games.',
    value: t => { const by = {}; t.games.forEach(g => { (by[g.week] ||= []).push(g.margin); }); const n = Object.values(by).filter(m => m.length === 2 && m.every(x => x > 0)).length; return n > 0 ? n : null; },
    display: v => `${v} clean sweep${v === 1 ? '' : 's'}` });
  add({ id: 'robbed', emoji: '🥷', title: 'Robbed by the Schedule', blurb: 'Most losses in weeks you outscored the league median.',
    value: t => { const n = t.games.filter(g => g.margin < 0 && g.aboveMedian).length; return n > 0 ? n : null; },
    display: v => `${v} loss${v === 1 ? '' : 'es'} with an above-median score` });

  // ---- Started bad, finished great (and the reverse), by record in each half of the season
  const halfRecord = (t) => {
    const weeks = [...new Set(t.games.map(g => g.week))].sort((a, b) => a - b);
    if (weeks.length < MIN_WEEKS) return null;
    const h = Math.floor(weeks.length / 2);
    const first = new Set(weeks.slice(0, h)), last = new Set(weeks.slice(weeks.length - h));
    const rec = (set) => { const gs = t.games.filter(g => set.has(g.week)); const w = gs.filter(g => g.margin > 0).length, l = gs.filter(g => g.margin < 0).length; return { w, l, pct: gs.length ? w / gs.length : 0 }; };
    return { a: rec(first), b: rec(last) };
  };
  add({ id: 'comebackkid', emoji: '💪', title: 'Comeback Kid', blurb: 'Started the season badly (a losing first half) and finished strong. Biggest swing in win rate.',
    value: t => { const r = halfRecord(t); return r && r.a.pct < 0.5 ? r.b.pct - r.a.pct : null; },
    display: (v, t) => { const r = halfRecord(t); return `${r.a.w}-${r.a.l} → ${r.b.w}-${r.b.l}`; } });
  add({ id: 'flashpan', emoji: '⚡', title: 'Flash in the Pan', blurb: 'Started the season well (a winning first half) and faded. Biggest drop in win rate.', best: 'min',
    value: t => { const r = halfRecord(t); return r && r.a.pct > 0.5 ? r.b.pct - r.a.pct : null; },
    display: (v, t) => { const r = halfRecord(t); return `${r.a.w}-${r.a.l} → ${r.b.w}-${r.b.l}`; } });

  // ---- Draft value
  const draftBy = new Map(((draft && draft.byTeam) || []).map(r => [`${r.conf}:${r.manager}`, r.net]));
  add({ id: 'drafthero', emoji: '🎓', title: 'Draft Day Hero', blurb: 'Most points over replacement from draft picks.',
    value: t => draftBy.get(t.key) ?? null, display: v => `${signed(v, 0)} pts` });
  add({ id: 'draftbust', emoji: '🧨', title: 'Draft Day Bust', blurb: 'Fewest points over replacement from draft picks.', best: 'min',
    value: t => draftBy.get(t.key) ?? null, display: v => `${signed(v, 0)} pts` });

  // ---- Playoff heartbreak: the closest miss for each conference's wild card, in points for
  const misses = [];
  ['AFC', 'NFC'].forEach(conf => {
    const seeds = buildPostseasonSeeds(standings.filter(r => r.conf === conf), conf);
    const wc = seeds.find(x => x.status === 'WILDCARD');
    const rest = seeds.filter(x => x.status === 'TOILET_BOWL').sort((a, b) => b.pf - a.pf)[0];
    if (wc && rest) misses.push({ key: `${conf}:${rest.manager}`, manager: rest.manager, conf, gap: wc.pf - rest.pf, wc: wc.manager });
  });
  if (misses.length) {
    const missBy = new Map(misses.map(m => [m.key, m]));
    add({ id: 'heartbreak2', emoji: '🚪', title: 'Missed It by That Much', blurb: 'Closest miss on the wild card (highest points for among the teams left out). One per conference.', best: 'min', single: true,
      value: t => missBy.get(t.key)?.gap ?? null, display: v => `${f1(v)} PF short` });
  }

  // ---- Luck, projections
  const luckBy = new Map((luck || []).map(l => [`${l.conf}:${l.manager}`, l.luck]));
  add({ id: 'lucky', emoji: '🍀', title: 'Lucky Charm', blurb: 'Most League Points beyond what the scoring deserved.',
    value: t => luckBy.get(t.key) ?? null, display: v => `${signed(v)} LP` });
  add({ id: 'cursed', emoji: '🌧️', title: 'Cursed', blurb: 'Fewest League Points relative to what the scoring deserved.', best: 'min',
    value: t => luckBy.get(t.key) ?? null, display: v => `${signed(v)} LP` });
  const projBy = new Map((seasonBoom || []).map(r => [`${r.conf}:${r.manager}`, r.total]));
  add({ id: 'overachiever', emoji: '📈', title: 'Beat the Projections', blurb: 'Most points above the pregame projections, all season.',
    value: t => projBy.get(t.key) ?? null, display: v => `${signed(v, 0)} pts` });
  add({ id: 'underachiever', emoji: '🫠', title: 'Missed the Projections', blurb: 'Most points below the pregame projections, all season.', best: 'min',
    value: t => projBy.get(t.key) ?? null, display: v => `${signed(v, 0)} pts` });

  // ---- Scoring and defence (from the standings)
  add({ id: 'machine', emoji: '🏹', title: 'Points Machine', blurb: 'Most points scored over the season.',
    value: t => stRow.get(t.key)?.pf ?? null, display: v => `${f1(v)} PF` });
  add({ id: 'wall', emoji: '🛡️', title: 'Brick Wall', blurb: 'Fewest points allowed, weighted like the scoring.', best: 'min',
    value: t => { const r = stRow.get(t.key); return r ? (r.paWeighted ?? r.pa) : null; }, display: v => `${f1(v)} PA` });

  // ---- Roster management
  add({ id: 'busy', emoji: '🤹', title: 'Busiest GM', blurb: 'Most roster moves (adds, drops, claims and trades).',
    value: t => stRow.get(t.key)?.moves ?? null, display: v => `${v} moves` });
  add({ id: 'idle', emoji: '🛋️', title: 'Set It and Forget It', blurb: 'Fewest roster moves.', best: 'min',
    value: t => stRow.get(t.key)?.moves ?? null, display: v => `${v} moves` });
  const waiverBy = new Map((waiver || []).filter(r => r.pickups > 0).map(r => [`${r.conf}:${r.manager}`, r.net]));
  add({ id: 'wizard', emoji: '🧙', title: 'Waiver Wizard', blurb: 'Most points over replacement from waiver and free-agent pickups.',
    value: t => waiverBy.get(t.key) ?? null, display: v => `${signed(v, 0)} pts` });
  const fleeceBy = new Map(((fleece && fleece.byTeam) || []).filter(r => r.trades > r.early).map(r => [`${r.conf}:${r.manager}`, r.net]));
  add({ id: 'shark', emoji: '🦈', title: 'Trade Shark', blurb: 'Most points over replacement won in graded trades.',
    value: t => fleeceBy.get(t.key) ?? null, display: v => `${signed(v, 0)} pts` });
  add({ id: 'fleeced', emoji: '🐟', title: 'Fleeced', blurb: 'Most points over replacement lost in graded trades.', best: 'min',
    value: t => fleeceBy.get(t.key) ?? null, display: v => `${signed(v, 0)} pts` });

  // ---- Rank journey (conference rank after each week)
  const rankSeries = (t) => standingsHistory?.[t.conf.toLowerCase()]?.[t.manager]?.filter(p => p.week >= 1) || [];
  add({ id: 'king', emoji: '👑', title: 'King of the Hill', blurb: 'Most weeks sitting #1 in the conference.',
    value: t => { const n = rankSeries(t).filter(p => p.rank === 1).length; return n > 0 ? n : null; }, display: v => `${v} week${v === 1 ? '' : 's'} on top` });
  add({ id: 'climber', emoji: '🧗', title: 'The Climber', blurb: 'Biggest climb in conference rank from its low point to the finish.',
    value: t => { const s = rankSeries(t); if (s.length < MIN_WEEKS) return null; const worst = Math.max(...s.map(p => p.rank)); const fin = s[s.length - 1].rank; return worst - fin; },
    display: v => `up ${v} spots` });
  add({ id: 'faller', emoji: '🪂', title: 'The Faller', blurb: 'Biggest drop in conference rank from its peak to the finish.', best: 'min',
    value: t => { const s = rankSeries(t); if (s.length < MIN_WEEKS) return null; const peak = Math.min(...s.map(p => p.rank)); const fin = s[s.length - 1].rank; return peak - fin; },
    display: v => `down ${-v} spots` });

  // Commissioner-assigned awards: resolved to a team through its owner id, shown with no number.
  const managerOf = (key) => {
    const [conf, ...rest] = key.split(':');
    const id = rest.join(':');
    const map = ownerIdMaps?.[conf] || {};
    return Object.keys(map).find(m => String(map[m]) === id) || null;
  };
  const manual = COMMISSIONER_AWARDS.map(c => {
    const manager = managerOf(c.owner);
    if (!manager) return null;
    const conf = c.owner.split(':')[0];
    return { id: c.id, emoji: c.emoji, title: c.title, blurb: c.blurb, manual: true, tied: 1,
      ranking: [{ manager, conf, value: null, display: "Commissioner's pick" }] };
  }).filter(Boolean);
  return [...awards.filter(a => a.ranking.length >= 2), ...manual];
}

// Awards a team holds (or places in) -- for "your awards" and the medal table. A team that shares the
// top displayed value with others is a (co-)winner, not second.
export function awardsForTeam(awards, manager, conf, scope = 'ALL') {
  const out = [];
  awards.forEach(a => {
    const ranking = scope === 'ALL' ? a.ranking : a.ranking.filter(r => r.conf === scope);
    const i = ranking.findIndex(r => r.manager === manager && r.conf === conf);
    if (i < 0) return;
    const entry = ranking[i];
    const place = ranking.findIndex(r => r.display === entry.display) + 1;
    const sharing = ranking.filter(r => r.display === entry.display).length;
    out.push({ award: a, place, of: ranking.length, entry, sharing });
  });
  return out;
}
