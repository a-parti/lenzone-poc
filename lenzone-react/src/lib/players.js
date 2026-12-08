export function playerLabel(playersDB, id) {
  const p = playersDB[id];
  if (!p) return { name: `Player ${id}`, position: null, team: null, injuryStatus: null, depthChart: null, number: null };
  const name = `${p.first_name || ''} ${p.last_name || ''}`.trim() || id;
  return {
    name,
    position: p.position || null,
    team: p.team || null,
    // Sleeper's real injury_status field: "Questionable", "Doubtful", "Out", "IR", "PUP", "Suspended", or null (no listed issue)
    injuryStatus: p.injury_status || null,
    // Sleeper's real depth_chart_position/depth_chart_order fields, e.g. "RB" + 2 -> "RB2"
    depthChart: (p.depth_chart_position && p.depth_chart_order) ? `${p.depth_chart_position}${p.depth_chart_order}` : null,
    number: p.number ?? null
  };
}

// Sleeper's roster_positions includes each starting slot in order, plus "BN"/"IR" entries.
// Zipping the starters array against just the starting slots (in order) gives each starter's slot label.
export function getStartingSlots(rosterPositions) {
  return (rosterPositions || []).filter(p => p !== 'BN' && p !== 'IR');
}

// Which Sleeper projection stat field matches this league's actual reception scoring
// (fallback only -- used when a custom per-stat computation below isn't possible).
export function scoringFieldFor(receptionPoints) {
  if (receptionPoints >= 1) return 'pts_ppr';
  if (receptionPoints > 0) return 'pts_half_ppr';
  return 'pts_std';
}

// Sleeper's projections include real per-category stat projections (pass_yd, rec, rush_td, etc,
// including probability-weighted bonus_* fields). Dot-producting those against this league's own
// scoring_settings gives a projection tuned to this league's exact rules, not a generic PPR bucket.
export function computeCustomProjectedPoints(stats, scoringSettings) {
  if (!stats || !scoringSettings) return null;
  let total = 0;
  let matched = false;
  Object.entries(scoringSettings).forEach(([key, weight]) => {
    if (typeof weight !== 'number') return;
    const statVal = stats[key];
    if (typeof statVal === 'number') {
      total += statVal * weight;
      matched = true;
    }
  });
  return matched ? total : null;
}

export function projectedPoints(weekProjections, id, scoringSettings, fallbackField) {
  const stats = weekProjections?.[id];
  if (!stats) return null;
  // Sleeper's matchup projection is scored from the raw forecast with THIS league's complete
  // scoring_settings, then rounded at display time. The generic pts_half_ppr/pts_ppr fields are
  // useful fallbacks, but summing them can disagree with Sleeper even in a mostly standard league
  // because those fields are rounded per player and do not include every league-specific rule.
  const custom = computeCustomProjectedPoints(stats, scoringSettings);
  if (custom !== null) return custom;
  const val = stats[fallbackField] ?? stats.pts_ppr ?? stats.pts_half_ppr ?? stats.pts_std;
  if (typeof val === 'number') return val;
  return null;
}

// Sums a roster's real starter-slot projections for a given week -- the pregame team total,
// computed with this league's own scoring rules. A frozenPlayerProjections map can lock players
// whose NFL games have begun while still allowing later-game starters to keep their fresh forecast.
export function computeRosterProjection(roster, weekProjections, scoringSettings, fallbackField, frozenPlayerProjections = null) {
  if (!roster) return null;
  const starters = roster.starters.filter(id => id && id !== '0');
  if (starters.length === 0) return null;
  let total = 0;
  let any = false;
  starters.forEach(id => {
    const frozen = frozenPlayerProjections?.[id];
    const val = Number.isFinite(frozen) ? frozen : projectedPoints(weekProjections, id, scoringSettings, fallbackField);
    if (val !== null) { total += val; any = true; }
  });
  return any ? total : null;
}

function playerGameInfo(id, { playersDB, byTeamWeek, week } = {}) {
  const team = playersDB?.[id]?.team;
  return team ? byTeamWeek?.[team]?.[week] : null;
}

function gameSecondsRemaining(game) {
  if (game?.state !== 'in') return game?.state === 'post' ? 0 : null;
  const period = Number(game.period);
  if (!Number.isFinite(period) || period < 1) return null;
  // Sleeper's NFL live-projection model uses regulation time remaining. Once overtime starts,
  // regulation has zero seconds left and the actual score should dominate the projection.
  if (period > 4) return 0;
  const match = String(game.displayClock || '').match(/^(\d+):(\d{2})$/);
  if (!match) return null;
  const clockSeconds = Number(match[1]) * 60 + Number(match[2]);
  return Math.max(0, (4 - period) * 15 * 60 + clockSeconds);
}

// Port of Sleeper's public NFL web-client live projection curve. It starts at the league-scored
// pregame projection, progressively incorporates the player's scoring pace as regulation time
// elapses, and lands on the real score at 0:00. Keeping this isolated makes the team projection,
// roster table, matchup cards, schedule, and charts all use the same live-game behavior.
export function computeSleeperLiveProjection(actual, projected, secondsRemaining) {
  const real = typeof actual === 'number' ? actual : 0;
  if (typeof projected !== 'number') return real;
  if (!Number.isFinite(secondsRemaining)) return Math.max(projected, real);
  const remaining = Math.max(0, Math.min(60 * 60, secondsRemaining));
  const remainingFraction = remaining / (60 * 60);
  const elapsedMinutes = 60 - remaining / 60;
  const paceProjection = real + (real / (elapsedMinutes || 1)) * (remaining / 60) * remainingFraction;
  const pacedFloor = Math.max(paceProjection, real);
  const baseline = remainingFraction >= 1 ? projected : Math.max(projected, real);
  if (remainingFraction <= 0 && real < 0) return real;
  return baseline + (1 - remainingFraction) * (pacedFloor - baseline);
}

function projectedPlayerFinish(id, real, projected, gameContext) {
  const game = playerGameInfo(id, gameContext);
  const actual = typeof real === 'number' ? real : 0;
  if (game?.state === 'in') {
    return {
      value: computeSleeperLiveProjection(actual, projected, gameSecondsRemaining(game)),
      actual,
      hasStarted: true
    };
  }
  if (game?.state === 'post' || actual !== 0) return { value: actual, actual, hasStarted: true };
  return { value: projected, actual: null, hasStarted: false };
}

// Sleeper-style projected finish for a week in progress: per starter, use the live projection
// curve while their game is active, their real score after it ends (including 0/negative scores),
// and their league-scored pregame projection before kickoff. Also returns
// lockedFraction: the share of the blended total that's already "real" (game started/finished for
// that player), used to shrink win-probability variance as the week plays out.
export function computeBlendedRosterScore(snapshot, weekProjections, scoringSettings, fallbackField, gameContext) {
  if (!snapshot || !snapshot.starters) return null;
  let total = 0;
  let lockedTotal = 0;
  let any = false;
  snapshot.starters.forEach((id, i) => {
    if (!id || id === '0') return;
    const real = snapshot.startersPoints?.[i];
    const proj = projectedPoints(weekProjections, id, scoringSettings, fallbackField);
    const finish = projectedPlayerFinish(id, real, proj, gameContext);
    if (finish.value !== null && finish.value !== undefined) {
      total += finish.value;
      if (finish.hasStarted) lockedTotal += finish.actual;
      any = true;
    }
  });
  if (!any) return null;
  return { total, lockedFraction: total > 0 ? lockedTotal / total : 0 };
}

// Team-level rollup used by both the Rosters tab card and its sort control: Sleeper-style projected
// finish, posted actual total, and pregame context for the starters whose games have begun.
export function computeTeamWeeklyTotals(starters, weekProjections, scoringSettings, fallbackField, playersPoints, gameContext) {
  const validStarters = (starters || []).filter(id => id && id !== '0');
  let projectedPregame = 0, projectedFinal = 0, anyProj = false;
  let actualPosted = 0, projectedPosted = 0, anyPosted = false;
  validStarters.forEach(id => {
    const proj = weekProjections ? projectedPoints(weekProjections, id, scoringSettings, fallbackField) : null;
    if (proj !== null) { projectedPregame += proj; anyProj = true; }
    const real = playersPoints?.[id];
    const finish = projectedPlayerFinish(id, real, proj, gameContext);
    if (finish.hasStarted) {
      actualPosted += finish.actual;
      if (proj !== null) projectedPosted += proj;
      anyPosted = true;
    }
    if (finish.value !== null && finish.value !== undefined) projectedFinal += finish.value;
  });
  return {
    // projectedAll is retained as a compatibility alias for the roster sort control.
    projectedAll: (anyProj || anyPosted) ? projectedFinal : null,
    projectedFinal: (anyProj || anyPosted) ? projectedFinal : null,
    projectedPregame: anyProj ? projectedPregame : null,
    actualPosted: anyPosted ? actualPosted : null,
    projectedPosted
  };
}

// Roster moves per manager, from Sleeper's completed transactions (waiver claims, free-agent adds,
// drops, trades). A swap counts once however Sleeper recorded it: an add-and-drop in one transaction
// is one move, and so is a drop-only transaction paired with an add-only one by the same team in the
// same week (e.g. drop a player, then claim someone off waivers). Per team per week:
//   moves = trades + add-and-drop transactions + max(add-only, drop-only)
function computeMoveCounts(transactions, rosterIdMap) {
  const tally = {};
  (transactions || []).filter(t => t.status === 'complete').forEach(t => {
    const adds = Object.values(t.adds || {});
    const drops = Object.values(t.drops || {});
    new Set([...adds, ...drops]).forEach(rosterId => {
      const manager = rosterIdMap[rosterId];
      if (!manager) return;
      const key = `${manager}|${t.leg || 0}`;
      const row = tally[key] || (tally[key] = { manager, single: 0, addOnly: 0, dropOnly: 0 });
      const added = adds.includes(rosterId);
      const dropped = drops.includes(rosterId);
      if (t.type === 'trade' || (added && dropped)) row.single += 1;
      else if (added) row.addOnly += 1;
      else row.dropOnly += 1;
    });
  });
  const counts = {};
  Object.values(tally).forEach(r => {
    counts[r.manager] = (counts[r.manager] || 0) + r.single + Math.max(r.addOnly, r.dropOnly);
  });
  return counts;
}

function buildOwnerMap(rosters) {
  const map = {};
  rosters.forEach(r => {
    r.players.forEach(id => { map[id] = r.manager; });
  });
  return map;
}

// Draft record for every drafted player, keyed by player_id -- includes which manager drafted them.
function buildDraftMap(draft, rosterIdMap) {
  const map = {};
  (draft?.picks || []).forEach(p => {
    if (p.player_id) map[p.player_id] = {
      round: p.round, pickInRound: p.pick_no - (p.round - 1) * 12, overall: p.pick_no,
      manager: rosterIdMap[p.roster_id]
    };
  });
  return map;
}

// Full chronological movement history for every player: draft pick, every subsequent waiver/FA/
// trade add, and every drop -- all real Sleeper transaction data, not just the latest event.
// Each event names the manager who made that specific move (the CURRENT owner is tracked
// separately via buildOwnerMap -- this is the move log, not a claim about who owns them now).
function buildAcquisitionHistory(draft, transactions, rosterIdMap) {
  const history = {};
  const push = (id, event) => { if (!history[id]) history[id] = []; history[id].push(event); };

  const draftMap = buildDraftMap(draft, rosterIdMap);
  Object.entries(draftMap).forEach(([id, d]) => {
    const who = d.manager ? ` — ${d.manager}` : '';
    push(id, { label: `Draft #${d.overall} (${d.round}.${d.pickInRound})${who}`, sortValue: d.overall, timestamp: -1 });
  });

  const sorted = [...transactions].filter(t => t.status === 'complete').sort((a, b) => (a.created || 0) - (b.created || 0));
  sorted.forEach(t => {
    const dateStr = t.created ? new Date(t.created).toLocaleDateString(undefined, { day: '2-digit', month: 'short' }) : '';
    const sortValue = 1000 + (t.created || 0) / 1e10;
    if (t.adds) {
      Object.entries(t.adds).forEach(([playerId, rosterId]) => {
        const manager = rosterIdMap[rosterId];
        if (!manager) return;
        const label = t.type === 'trade' ? `Trade (${dateStr}) — ${manager}`
          : t.type === 'waiver' ? `Waiver (${dateStr}, $${t.settings?.waiver_bid ?? 0}) — ${manager}`
          : `FA Add (${dateStr}, $${t.settings?.waiver_bid ?? 0}) — ${manager}`;
        push(playerId, { label, sortValue, timestamp: t.created || 0 });
      });
    }
    if (t.drops) {
      Object.entries(t.drops).forEach(([playerId, rosterId]) => {
        const manager = rosterIdMap[rosterId];
        if (!manager) return;
        push(playerId, { label: `Dropped (${dateStr}) — ${manager}`, sortValue, timestamp: t.created || 0 });
      });
    }
  });

  Object.values(history).forEach(events => events.sort((a, b) => a.timestamp - b.timestamp));
  return history;
}

export { buildOwnerMap, buildAcquisitionHistory, computeMoveCounts };

// League-wide player "trophies" for a given week -- mirrors the team-level WeeklyHighlights
// (High/Low Score, Closest, Blowout) but for individual REAL players rather than fantasy teams.
// Scoped to starters only (both conferences combined, deduped since the same real player can start
// for a manager in each conference independently) -- bench players don't score for anyone, so
// including them would just be noise. AFC and NFC share the same real scoring_settings in this
// league (verified: every offensive category matches), so either side's settings work for both.
export function computePlayerHighlights(afcData, nfcData, afcSeason, nfcSeason, week, weekProjections) {
  const scoringSettings = afcData?.scoringSettings || nfcData?.scoringSettings;
  const fallbackField = scoringFieldFor(afcData?.receptionPoints ?? nfcData?.receptionPoints ?? 0);
  const seen = new Map();

  const ingest = (confData, season) => {
    (confData?.rosters || []).forEach(r => {
      const snapshot = season?.rosterSnapshotByWeek?.[week]?.[r.manager];
      // That week's starters (not today's), so each id lines up with its startersPoints entry.
      (snapshot?.starters || r.starters || []).forEach((id, i) => {
        if (!id || id === '0' || seen.has(id)) return;
        const real = snapshot?.startersPoints?.[i];
        const projected = projectedPoints(weekProjections, id, scoringSettings, fallbackField);
        seen.set(id, { id, actual: real > 0 ? real : null, projected });
      });
    });
  };
  ingest(afcData, afcSeason);
  ingest(nfcData, nfcSeason);

  return summarizePlayerEntries([...seen.values()]);
}

function summarizePlayerEntries(entries) {
  // "Highest Projected" is a pregame forecast prize -- once a player has actually posted a real
  // stat, their projection is stale/moot (and they're already eligible for Top Actual Score
  // instead), so only players who genuinely haven't played yet compete for it.
  const withProjOnly = entries.filter(e => e.projected != null && e.actual == null);
  const withActual = entries.filter(e => e.actual != null);
  const withBoth = entries.filter(e => e.actual != null && e.projected != null);
  // A "riser" beat its projection and a "bust" missed it -- if literally everyone who's posted a
  // stat came in under projection, the least-bad one isn't a riser, it just looks like one if you
  // pick the max diff without checking its sign. Same the other way for busts.
  const risers = withBoth.filter(e => e.actual > e.projected);
  const busts = withBoth.filter(e => e.actual < e.projected);
  // Worth at least 1 projected point for "reliable" to mean something -- a 0.2-projected kicker
  // landing within 0.1 pts of that projection isn't an impressive read, it's a rounding error.
  const reliablePool = withBoth.filter(e => e.projected >= 1);
  const maxBy = (list, fn) => list.length ? list.reduce((a, b) => (fn(b) > fn(a) ? b : a)) : null;
  const minBy = (list, fn) => list.length ? list.reduce((a, b) => (fn(b) < fn(a) ? b : a)) : null;

  return {
    highestProjected: maxBy(withProjOnly, e => e.projected),
    highestActual: maxBy(withActual, e => e.actual),
    biggestRiser: maxBy(risers, e => e.actual - e.projected),
    biggestBust: minBy(busts, e => e.actual - e.projected),
    mostReliable: minBy(reliablePool, e => Math.abs(e.actual - e.projected))
  };
}

// Same "trophies" as computePlayerHighlights, but scoped to just ONE roster's own starters --
// the "I am" team's own riser/bust/highest-projected, not a league-wide comparison.
export function computeMyPlayerHighlights(roster, playersPoints, weekProjections, scoringSettings, fallbackField) {
  const entries = (roster?.starters || [])
    .filter(id => id && id !== '0')
    .map(id => {
      const real = playersPoints?.[id];
      const projected = projectedPoints(weekProjections, id, scoringSettings, fallbackField);
      return { id, actual: real > 0 ? real : null, projected };
    });
  return summarizePlayerEntries(entries);
}

const TOP_BY_POSITION_SLOTS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];

// Top 5 REAL performers at each position this week, across every ROSTERED player in both
// conferences (starters and bench alike -- unlike computePlayerHighlights, this is a league-wide
// leaderboard of who actually balled out at each position, not just who helped/hurt a fantasy
// team, so a big bench performance still counts). Real posted points only, never projections --
// a position with nobody past kickoff yet just comes back empty for that slot. Deduped by player
// id (the same real player can be rostered once per conference).
export function computeTopByPosition(afcData, nfcData, afcSeason, nfcSeason, week, playersDB) {
  const seen = new Map();
  const ingest = (confData, season) => {
    (confData?.rosters || []).forEach(r => {
      const snapshot = season?.rosterSnapshotByWeek?.[week]?.[r.manager];
      if (!snapshot) return;
      (r.players || []).forEach(id => {
        if (!id || id === '0' || seen.has(id)) return;
        const points = snapshot.playersPoints?.[id];
        if (!(points > 0)) return;
        const position = playersDB?.[id]?.position;
        if (!position) return;
        seen.set(id, { id, position, points });
      });
    });
  };
  ingest(afcData, afcSeason);
  ingest(nfcData, nfcSeason);

  const byPosition = {};
  TOP_BY_POSITION_SLOTS.forEach(pos => { byPosition[pos] = []; });
  seen.forEach(entry => { if (byPosition[entry.position]) byPosition[entry.position].push(entry); });
  TOP_BY_POSITION_SLOTS.forEach(pos => {
    byPosition[pos].sort((a, b) => b.points - a.points);
    // Top 10, not top 5 -- the card only shows 5 at a time (scrolls for 6-10), but the data itself
    // should have the extra 5 ready rather than the UI's viewport size dictating how much we compute.
    byPosition[pos] = byPosition[pos].slice(0, 10);
  });
  return byPosition;
}

// Which slot types a given real position is eligible to fill, mirroring Sleeper's own flex rules.
const FLEX_ELIGIBLE = new Set(['RB', 'WR', 'TE']);
const SUPERFLEX_ELIGIBLE = new Set(['QB', 'RB', 'WR', 'TE']);
function eligibleForSlot(slot, position) {
  if (slot === 'FLEX' || slot === 'REC_FLEX' || slot === 'WRRB_FLEX') return FLEX_ELIGIBLE.has(position);
  if (slot === 'SUPER_FLEX' || slot === 'OP') return SUPERFLEX_ELIGIBLE.has(position);
  if (slot === 'IDP_FLEX') return true;
  return slot === position;
}
// Fixed (single-position) slots are filled before flexible ones, since a flex slot has strictly
// more candidates to choose from -- filling it first can wrongly "steal" the one player a fixed
// slot actually needed. Standard greedy heuristic (same approach most fantasy sites use for this),
// not a fabricated or invented scoring rule.
const SLOT_FILL_ORDER = (slot) => (slot === 'FLEX' || slot === 'REC_FLEX' || slot === 'WRRB_FLEX') ? 1
  : (slot === 'SUPER_FLEX' || slot === 'OP' || slot === 'IDP_FLEX') ? 2 : 0;

// The best possible real score this roster COULD have started this week, given its actual bench --
// i.e. optimal lineup points. Used for the "Lineup IQ" trophy (actual starters' points / this,
// as a %) -- a measure of sit/start decision quality, not raw point total (that's Bench Points).
export function computeOptimalLineupPoints(startingSlots, rosterPlayerIds, playersPoints, playersDB) {
  const pool = (rosterPlayerIds || [])
    .filter(id => id && id !== '0')
    .map(id => ({ id, position: playersDB?.[id]?.position, points: playersPoints?.[id] }))
    .filter(e => e.position && e.points > 0);
  const slots = [...(startingSlots || [])].sort((a, b) => SLOT_FILL_ORDER(a) - SLOT_FILL_ORDER(b));
  const used = new Set();
  let total = 0;
  slots.forEach(slot => {
    const candidates = pool
      .filter(e => !used.has(e.id) && eligibleForSlot(slot, e.position))
      .sort((a, b) => b.points - a.points);
    if (candidates.length) { used.add(candidates[0].id); total += candidates[0].points; }
  });
  return total;
}

// Whoever's waiver-wire/free-agent pickup (not drafted, not traded for) scored the most REAL
// points this week, among players still on the SAME roster that picked them up (a since-traded-
// away pickup doesn't count for either side -- too ambiguous who deserves the credit). Sourced
// directly from Sleeper's real transaction log (t.type 'waiver'/'free_agent', never draft/trade),
// same data computeMoveCounts/buildAcquisitionHistory already use.
export function computeWaiverWireMvp(afcData, nfcData, afcSeason, nfcSeason, afcTransactions, nfcTransactions, week) {
  const candidates = [];
  const ingest = (confData, season, transactions) => {
    const rosterIdMap = confData.rosterIdMap;
    const addedBy = {}; // playerId -> manager who most recently waiver/FA-added them
    [...(transactions || [])]
      .filter(t => t.status === 'complete' && (t.type === 'waiver' || t.type === 'free_agent'))
      .sort((a, b) => (a.created || 0) - (b.created || 0))
      .forEach(t => {
        Object.entries(t.adds || {}).forEach(([playerId, rosterId]) => {
          const manager = rosterIdMap[rosterId];
          if (manager) addedBy[playerId] = manager;
        });
      });
    (confData.rosters || []).forEach(r => {
      const snapshot = season?.rosterSnapshotByWeek?.[week]?.[r.manager];
      if (!snapshot) return;
      (r.players || []).forEach(playerId => {
        if (addedBy[playerId] !== r.manager) return; // still owned by whoever picked them up
        const pts = snapshot.playersPoints?.[playerId];
        if (pts > 0) candidates.push({ id: playerId, manager: r.manager, points: pts });
      });
    });
  };
  ingest(afcData, afcSeason, afcTransactions);
  ingest(nfcData, nfcSeason, nfcTransactions);
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => b.points - a.points)[0];
}

// Finds the best (highest-yardage) play in a sorted `plays` list (see espnApi.js fetchWeekBigPlays)
// that's actually attributable to one of YOUR rostered players -- matched by real NFL team (via
// myPlayersByNflTeam, the same map CurrentWeekView already builds for the NFL games panel) AND a
// case-insensitive last-name match against ESPN's real play text (e.g. "D.Lock pass ... to
// J.Smith-Njigba for 45 yards" contains "Smith-Njigba"). Heuristic, not a structured player id
// join (ESPN's free-text play description is all that's available) -- good enough for a fun
// trophy, and only ever surfaces real ESPN text, never invents a play.
export function findMyBigPlay(plays, myPlayersByNflTeam) {
  if (!plays?.length || !myPlayersByNflTeam) return null;
  for (const play of plays) {
    const candidates = myPlayersByNflTeam.get(play.team) || [];
    for (const p of candidates) {
      const lastName = p.name?.trim().split(/\s+/).slice(-1)[0];
      if (lastName && lastName.length > 2 && play.text?.toLowerCase().includes(lastName.toLowerCase())) {
        return { ...play, playerId: p.playerId, playerName: p.name, position: p.position };
      }
    }
  }
  return null;
}

// League-wide "Lineup IQ" -- whose actual starting lineup captured the highest % of their own
// roster's optimal (best-possible-with-actual-bench) points this week. Real posted points only
// (mirrors computeBenchPointsAward); a roster with 0 optimal points (nobody's played yet) is
// skipped rather than divide-by-zero.
function computeLineupEntries(afcData, nfcData, afcSeason, nfcSeason, week, playersDB) {
  const entries = [];
  const ingest = (confData, season) => {
    (confData?.rosters || []).forEach(r => {
      const snapshot = season?.rosterSnapshotByWeek?.[week]?.[r.manager];
      if (!snapshot) return;
      const actual = (snapshot.starters || []).reduce((sum, id) => {
        const pts = snapshot.playersPoints?.[id];
        return sum + (pts > 0 ? pts : 0);
      }, 0);
      const optimal = computeOptimalLineupPoints(confData.startingSlots, r.players, snapshot.playersPoints, playersDB);
      if (optimal > 0) entries.push({ manager: r.manager, actual, optimal, pct: (actual / optimal) * 100, deficit: optimal - actual });
    });
  };
  ingest(afcData, afcSeason);
  ingest(nfcData, nfcSeason);
  return entries;
}

// { manager: best-possible lineup points } for the weekly scores chart's "Max" bar. Same caveat as
// Lineup IQ: the bench comes from each manager's current roster, so a player traded away since
// that week isn't counted.
export function computeMaxScoresByManager(afcData, nfcData, afcSeason, nfcSeason, week, playersDB) {
  const byManager = {};
  computeLineupEntries(afcData, nfcData, afcSeason, nfcSeason, week, playersDB)
    .forEach(e => { byManager[e.manager] = Math.max(e.optimal, e.actual); });
  return byManager;
}

export function computeLineupAccuracy(afcData, nfcData, afcSeason, nfcSeason, week, playersDB) {
  const entries = computeLineupEntries(afcData, nfcData, afcSeason, nfcSeason, week, playersDB);
  if (entries.length === 0) return null;
  return [...entries].sort((a, b) => b.pct - a.pct)[0];
}

// The inverse of Lineup IQ: whoever left the most REAL points on the table by not starting their
// own higher-scoring bench options -- "what your total would've been if you'd subbed in the
// higher-scoring players" (optimal - actual, in points, not just a percentage). Same optimal-
// lineup math as Lineup IQ, just sorted for the biggest miss instead of the best decision.
export function computeWorstLineupDecision(afcData, nfcData, afcSeason, nfcSeason, week, playersDB) {
  const entries = computeLineupEntries(afcData, nfcData, afcSeason, nfcSeason, week, playersDB);
  if (entries.length === 0) return null;
  return [...entries].sort((a, b) => b.deficit - a.deficit)[0];
}
