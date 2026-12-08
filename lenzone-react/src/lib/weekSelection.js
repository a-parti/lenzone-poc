export function sleeperCurrentWeek(week, seasonWeeks) {
  return Math.min(seasonWeeks, Math.max(1, Number(week) || 1));
}

// Sleeper only advances its current week early Tuesday, but the last game of a week is Monday night.
// Once every NFL game in Sleeper's current week is complete (or canceled), treat that week as done
// and move to the next one. The result is provisional: the NFL can still issue stat corrections
// until about Wednesday, and Sleeper's own week catches up on Tuesday, at which point this returns
// the same number Sleeper does. Falls back to Sleeper's week whenever the schedule is missing or has
// no games for it, so a bad or empty schedule response never advances anything.
export function effectiveNflWeek(sleeperWeek, games, seasonWeeks) {
  const week = Number(sleeperWeek) || 1;
  if (!Array.isArray(games) || week >= seasonWeeks) return week;
  const thisWeek = games.filter(g => g.week === week);
  if (thisWeek.length === 0) return week;
  return thisWeek.every(g => g.status === 'complete' || g.status === 'canceled') ? week + 1 : week;
}

// Tuesday is recap day: Sleeper has already advanced its official current-week ID, while the
// useful default view is still the week that just finished. Keep those two concepts separate so
// Week 3 remains marked "current" even though Tuesday opens Week 2. `recap` forces the same
// behavior when the week was advanced early (Monday night, after the last game finished).
export function defaultBrowseWeek(week, seasonWeeks, date = new Date(), recap = false) {
  const currentWeek = sleeperCurrentWeek(week, seasonWeeks);
  return date.getDay() === 2 || recap ? Math.max(1, currentWeek - 1) : currentWeek;
}
