// Playoff format for the league being viewed. LENZONE: seeds 1-5 by League Points (LP), seed 6 is a
// Points For (PF) wild card, seeds 1-2 get a bye. Someone viewing their own Sleeper league usually has
// no wild card: the top N by record make it (N = that league's playoff_teams), with the wild card
// as an opt-in. Set once per render by App, before anything seeds or simulates.
const LENZONE = { lpSpots: 5, wildcard: true, byes: 2, toiletBowl: true };
let format = LENZONE;

export function setPlayoffFormat(next) { format = next || LENZONE; }

// Byes in a single-elimination bracket: enough to bring the field down to a power of two
// (6 teams -> 2 byes, 4 or 8 -> none).
export function byesFor(playoffTeams) {
  const n = Math.max(1, playoffTeams | 0);
  let p = 1;
  while (p < n) p *= 2;
  return p === n ? 0 : p - n;
}

// The format for a league with `playoffTeams` spots, with or without the PF wild card for the last one.
export function formatFor(playoffTeams, wildcard) {
  const n = Math.max(1, playoffTeams | 0);
  return { lpSpots: wildcard ? Math.max(0, n - 1) : n, wildcard: !!wildcard && n > 1, byes: byesFor(n), toiletBowl: false };
}

export const LENZONE_FORMAT = LENZONE;
// Seeds decided by LP (then PF as the tiebreak).
export const lpSpots = () => format.lpSpots;
// Whether the last playoff seed is the PF wild card.
export const hasWildcard = () => format.wildcard;
// Total playoff seeds, wild card included.
export const playoffSpots = () => format.lpSpots + (format.wildcard ? 1 : 0);
// Seeds that skip the first round.
export const byeSpots = () => format.byes;
// "top 5", for text.
export const topText = () => `top ${format.lpSpots}`;
export const formatKey = () => `${format.lpSpots}|${format.wildcard}|${format.byes}|${format.toiletBowl}`;
// Teams outside the playoffs: LENZONE's Toilet Bowl, or simply "Out" in other leagues.
export const toiletLabel = () => (format.toiletBowl ? 'Toilet Bowl' : 'Out');
// LENZONE ranks by League Points (2 per in-conference win, 1 per cross-conference win); any other
// league is shown by plain record (LP is still used underneath: 2 per win, 1 per tie).
export const usesLp = () => !!format.toiletBowl;
