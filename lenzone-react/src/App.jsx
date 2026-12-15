import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { Trophy, Swords, Megaphone, RefreshCw, X, Users, Calendar, Search, GitBranch, Copy, Check, Info, Sparkles, ChartColumn } from 'lucide-react';
import AnimatedLogo from './components/AnimatedLogo';
import { CONF_STYLES } from './lib/theme';
import {
  fetchSleeperLeague, fetchFullSeasonData, fetchWeekMatchups, fetchPlayersDB, fetchSeasonTransactions, fetchWeekTransactions, fetchDraftPicks, fetchAllWeekProjections, fetchWeekProjections, fetchNflState, fetchNflSchedule, fetchSeasonStats
} from './lib/sleeperApi';
import { fetchWeekKickoffInfo, fetchNflHeadlines, fetchNflPlayerNotes, filterPlayerNotesForPlayers, filterHeadlinesForPlayers } from './lib/espnApi';
import {
  computeStats, buildHistory, simulateCombinedPlayoffOdds, computeCrossRecords, computeCrossWeekRecord,
  computeWeeklyAwards, buildConferenceList, rankConference, winProbability, roughWinProbability, computePointsAgainst, computeInConfRecord,
  computeCrossPointsAgainst, computeIntraGamesPlayed, computeInterGamesPlayed, buildStandingsHistory,
  buildWeeklyPfPaHistory,
  buildPostseasonSeeds, computeRecentForm, computeOpponentsForWeek, computePrizeBadges, simulateRootingGuide
} from './lib/statsMath';
import { computePlayoffScenarios, summarizeScenario, computeStakes } from './lib/playoffScenarios';
import { HIGH_SCORE_PRIZES } from './lib/highScorePrizes';
const RosterTab = lazy(() => import('./components/RosterTab'));
const ActivityTab = lazy(() => import('./components/ActivityTab'));
const DraftBoardTab = lazy(() => import('./components/DraftBoardTab'));
const PlayersTab = lazy(() => import('./components/PlayersTab'));
import RosterModal from './components/RosterModal';
import TeamDepthChartModal from './components/TeamDepthChartModal';
import { TeamDepthChartProvider } from './context/TeamDepthChartContext';
import TeamName from './components/TeamName';
const SeasonGridTab = lazy(() => import('./components/SeasonGridTab'));
import PlayoffsTab, { PLAYOFF_WEEKS, playoffWeekGames, ROUND_NAMES } from './components/PlayoffsTab';
import PlayoffWeekGames from './components/PlayoffWeekGames';
import TradeDeadlineBanner from './components/TradeDeadlineBanner';
import ConfettiBurst from './components/Confetti';
import WeeklyScoresBarChart from './components/WeeklyScoresBarChart';
import CurrentWeekView from './components/CurrentWeekView';
import CommandPalette from './components/CommandPalette';
import SkyLayer from './components/SkyLayer';
import WeekGames from './components/WeekGames';
import GrabbableFootball from './components/GrabbableFootball';
import DancingStickmen from './components/DancingStickmen';
import SettingsMenu, { ModeToggle, LeagueSwitcher } from './components/SettingsMenu';
import TeamMiniLogo from './components/TeamMiniLogo';
import { weekTeamResults, allPlayLuck, seasonHeat, sitStartAccuracy, teamBoomBust, seasonVsProjection, weeklyBenchPoints, tradeFleece, LAST_PROJECTED_WEEK, waiverWire, draftValue } from './lib/funStats';
import { RosterModalProvider } from './context/RosterModalContext';
import { MatchupPreviewProvider } from './context/MatchupPreviewContext';
import MatchupPreviewModal from './components/MatchupPreviewModal';
import { PlayerModalProvider } from './context/PlayerModalContext';
import PlayerModal from './components/PlayerModal';
import { TeamColorProvider } from './context/TeamColorContext';
import { MyTeamProvider, useMyTeam } from './context/MyTeamContext';
import { resolveEasterEggSoundUrl } from './lib/genericSounds';
import { ImageLightboxProvider } from './context/ImageLightboxContext';
import { TeamLogoProvider } from './context/TeamLogoContext';
import { PlayerPhotoProvider } from './context/PlayerPhotoContext';
import { NameDisplayProvider, useNameDisplay } from './context/NameDisplayContext';
import { buildConferenceColorMap, buildConferenceHexColorMap, getDraftSlotMap } from './lib/teamColors';
const GraphsTab = lazy(() => import('./components/GraphsTab'));
const WeekHighlights = lazy(() => import('./components/GraphsTab').then(m => ({ default: m.WeekHighlights })));
const MySeasonTab = lazy(() => import('./components/MySeasonTab'));
const SeasonSummaryTab = lazy(() => import('./components/SeasonSummaryTab'));
const BroadcastGraphs = lazy(() => import('./components/BroadcastGraphs'));
import { getRealName } from './lib/realNames';
import { scoringFieldFor, computeRosterProjection, computeBlendedRosterScore, buildOwnerMap, buildAcquisitionHistory, computeMoveCounts, playerLabel, projectedPoints, computeCustomProjectedPoints, computeWaiverWireMvp, computePlayerHighlights } from './lib/players';
import { Button, TeamPicker, useEscapeKey, SkeletonRows } from './components/shared';
import ExportControls from './components/ExportControls';
import { CardHeader, Segmented, WeekStepper, useWeekSwipe, JumpBar } from './components/ui';
import { setPlayoffFormat, formatFor, LENZONE_FORMAT, formatKey, lpSpots, hasWildcard, byeSpots, playoffSpots, toiletLabel, usesLp } from './lib/playoffFormat';
import useElementPngExport from './hooks/useElementPngExport';
import { copyTextToClipboard } from './lib/clipboard';
import { defaultBrowseWeek, sleeperCurrentWeek, effectiveNflWeek } from './lib/weekSelection';
import { startPolling } from './lib/polling';
import { STANDINGS_PTS } from './lib/terms';
import Abbr from './components/Abbr';
import { buildWeeklyRecapForWeek } from './lib/recapText';

// LENZONE 2026 is a fixed dual-conference league. These IDs should not change season to season.
const AFC_LEAGUE_ID = "1394069274644979712";
const NFC_LEAGUE_ID = "1394062614505463808";
const SEASON_WEEKS = 14;
// Weeks 15-17 are real, selectable weeks on Scoreboard and Match (the bracket games), not regular-season weeks.
const LAST_WEEK = Math.max(SEASON_WEEKS, ...PLAYOFF_WEEKS);
const SEASON_YEAR = "2026";
// Stands in for the second league when someone views a single Sleeper league of their own.
const EMPTY_SECOND_LEAGUE = { name: "", rosters: [], rosterIdMap: {} };
const EMPTY_OBJECT = Object.freeze({});

// Fallback rosters, only used if the Sleeper API is unreachable
const AFC_DEFAULT = ["Kenny", "Grant", "Rob", "Tim", "Ted", "Nikko", "Dan", "Maggie", "Arjun", "Mina", "Mike", "Jaime + Kelsee"];
const NFC_DEFAULT = ["Mario", "Melissa", "Melody", "David C.", "Sam", "Jeremy", "Eric", "Kris + Mahtab", "Chris C.", "Clay", "Kruti", "Ahmad"];

const DEFAULT_CHARTER = `Standings
In-Conference Win = 2.0 League Points (LP) | Cross-Conference Win = 1.0 LP | Ties = 50% value.
Tiebreaker: Points For (PF) -- whoever has scored more total points wins the tiebreak.

Playoff Qualification (Per Conference)
Each 12-team conference sends 6 teams to the playoffs. Seeds 1-5 are locked by total League Points (LP), in-conference plus cross-conference. Seed 6 (the Wildcard) goes to whichever of the remaining 7 teams in that same conference has the highest Points For (PF). AFC and NFC seed independently of each other.

Prizes
Conference Champion (AFC and NFC): $300 each
Overall Champion: +$150 on top of their conference prize
Weekly High Score: $15/week x 14 weeks
Trophy Budget: $40
Toilet Bowl: TBD

Season Calendar
Regular season: Weeks 1-14. Playoffs begin Week 15.
Trade deadline: Week 11.

Waivers
FAAB budget: $100 per team for the season.`;

const ADMIN_PASSWORD = import.meta.env.VITE_ADMIN_PASSWORD;

function AdminLoginModal({ onClose, onSuccess }) {
  const [passwordInput, setPasswordInput] = useState("");
  const [error, setError] = useState("");
  useEscapeKey(onClose);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!ADMIN_PASSWORD) {
      setError("No admin password configured for this build.");
      return;
    }
    if (passwordInput === ADMIN_PASSWORD) {
      onSuccess();
    } else {
      setError("Incorrect password.");
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-[var(--bg)]/80 backdrop-blur-sm flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="bg-[var(--surface)]/95 border border-[var(--border)]/80 rounded-xl p-6 w-full max-w-xs shadow-2xl relative" role="dialog" aria-modal="true" aria-label="Admin Login">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 text-[var(--muted)] hover:text-[var(--text)]">
          <X className="w-4 h-4" />
        </button>
        <h2 className="text-sm font-bold text-[var(--text)] mb-1">Admin Login</h2>
        <p className="text-xs text-[var(--muted)] mb-4">Unlocks charter editing, broadcast fields, and league ID overrides.</p>
        <input
          type="password"
          autoFocus
          value={passwordInput}
          onChange={(e) => setPasswordInput(e.target.value)}
          placeholder="Password"
          className="w-full bg-[var(--bg)] border border-[var(--border)]/80 text-sm px-3 py-2 rounded-lg focus:outline-none focus:border-[var(--accent)] mb-2"
        />
        {error && <p className="text-xs text-[var(--neg)] mb-2">{error}</p>}
        <button type="submit" className="w-full bg-[var(--accent)] hover:bg-[var(--accent-ink)] text-[var(--accent-text)] text-sm font-semibold px-3 py-2 rounded-lg transition-all duration-200">
          Unlock
        </button>
      </form>
    </div>
  );
}

function parseRecordWins(record) {
  const n = parseInt(record, 10);
  return isNaN(n) ? 0 : n;
}
function parseFaab(faab) {
  const n = parseInt(String(faab).replace('$', ''), 10);
  return isNaN(n) ? 0 : n;
}

// The standings show the playoff-odds label; the exact % lives in its tooltip. Exact 100 / 0 only
// arrive when a result is mathematically settled (see settlePlayoffOdds), so those two read as
// Clinched / Eliminated. A still-alive team at the bottom stays "Long Shot", never red.
// `short` is the narrow-screen wording for the compact mobile standings.
function playoffPulse(pct) {
  if (pct == null) return { label: 'Waiting', short: '—', color: 'text-[var(--muted)]' };
  if (pct >= 100) return { label: 'Clinched', short: 'Clinched', color: 'text-[var(--pos)]' };
  if (pct <= 0) return { label: 'Eliminated', short: 'Out', color: 'text-[var(--muted)]' };
  if (pct >= 85) return { label: 'Strong Favorite', short: 'Favorite', color: 'text-[var(--pos)]' };
  if (pct >= 65) return { label: 'Good Shape', short: 'Good', color: 'text-[var(--pos)]' };
  if (pct >= 40) return { label: 'On the Bubble', short: 'Bubble', color: 'text-[var(--live)]' };
  if (pct >= 15) return { label: 'Underdog', short: 'Underdog', color: 'text-[var(--live)]' };
  return { label: 'Long Shot', short: 'Long Shot', color: 'text-[var(--muted)]' };
}

function formatPlayoffPct(pct) {
  if (pct == null) return '—';
  if (pct >= 100) return '100%';
  if (pct <= 0) return '0%';
  const rounded = Math.round(pct);
  if (rounded < 1) return '<1%';
  return rounded >= 100 ? '>99%' : `${rounded}%`;
}

// Hover note for the odds column, so anyone can see how the number is made.
const PLAYOFF_ODDS_METHOD = [
  'How this is calculated:',
  '• The rest of the regular season is played out 10,000 times using the real schedule.',
  '• Each team\'s weekly score is drawn from its real scoring so far, blended with the league average',
  '  (weekly fantasy scores swing a lot, and this blend tested as the most accurate on Weeks 5–10).',
  '• One weekly score decides both games: in-conference win = 2 League Points (LP), cross-conference win = 1 LP.',
  '• Seeds 1–5 by LP, seed 6 = highest Points For (PF) of the rest (the wildcard), same as the real rules.',
  '• 100% only once a spot is mathematically clinched. Nobody hits 0% while games remain,',
  '  because the PF wildcard has no ceiling.',
  '• Updates once each week is final, not during live games.'
].join('\n');

// Bye = a top-2 seed. Only mentioned for teams with a real shot, in words like the playoff label.
function byeOutlook(pct) {
  if (pct == null || pct < 10) return null;
  if (pct >= 100) return 'Bye clinched';
  if (pct >= 65) return 'Bye likely';
  if (pct >= 25) return 'Bye in reach';
  return 'Bye possible';
}

// Playoff odds as a percentage, the change since last week (shown at 1+ point), and a small
// outlook label (bye outlook when it applies). The hover explains the method.
function PlayoffOddsCell({ item, compact = false }) {
  const pulse = playoffPulse(item.playoffPct);
  const change = item.playoffPct != null && item.prevPlayoffPct != null ? item.playoffPct - item.prevPlayoffPct : null;
  const shownChange = change != null && Math.abs(change) >= 1 ? Math.round(change) : null;
  const bye = byeOutlook(item.byePct);
  const title = [
    `${bye || pulse.label}`,
    `Playoff odds: ${formatPlayoffPct(item.playoffPct)}`,
    item.prevPlayoffPct != null ? `Last week: ${formatPlayoffPct(item.prevPlayoffPct)}` : null,
    item.byePct != null ? `Bye odds: ${formatPlayoffPct(item.byePct)}` : null,
    '',
    PLAYOFF_ODDS_METHOD
  ].filter(v => v != null).join('\n');
  const changeEl = shownChange != null && shownChange !== 0 && (
    <span className={`ml-1 text-[11px] font-bold tabular-nums ${shownChange > 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
      {shownChange > 0 ? '▲' : '▼'}{Math.abs(shownChange)}
    </span>
  );
  return (
    <div title={title} className={`cursor-help ${compact ? 'text-right' : ''}`}>
      <div className={`font-extrabold whitespace-nowrap tabular-nums ${pulse.color} ${compact ? 'text-[13px] leading-tight' : 'text-base'}`}>
        {formatPlayoffPct(item.playoffPct)}{changeEl}
      </div>
      {!compact && item.byePct != null && (
        <div className="text-[11px] font-normal leading-tight text-[var(--muted)]">Bye {formatPlayoffPct(item.byePct)}</div>
      )}
    </div>
  );
}

// Shared column template for the compact standings (phones, and the side-by-side conference view):
// one line per team -- rank, team, record (from sm up), LP, odds.
const MOBILE_STANDINGS_GRID = 'grid grid-cols-[1.25rem_minmax(0,1fr)_2.75rem_5.25rem] sm:grid-cols-[1.25rem_minmax(0,1fr)_3.5rem_3rem_6.25rem] items-center gap-x-2 px-3';

// Last 4 weeks as one record counting both weekly games (so up to 8-0), green when winning and red
// when losing, 🔥 for the conference's best recent record. Week-by-week detail is in the tooltip.
function RecentForm({ form }) {
  if (!form) return <span className="text-[var(--muted)]">—</span>;
  const { recent, wins, losses, ties, recentAvg, seasonAvg, hot } = form;
  const color = wins > losses ? 'text-[var(--pos)]' : losses > wins ? 'text-[var(--neg)]' : 'text-[var(--text2)]';
  const title = [
    `Last ${recent.length} weeks, both games each week (in-conference / cross-conference):`,
    ...recent.map(r => `Wk ${r.week}: ${r.intra || '–'} / ${r.cross || '–'} · ${r.score.toFixed(1)} pts`),
    `${recentAvg.toFixed(1)} pts/gm vs ${seasonAvg.toFixed(1)} season avg`,
    hot ? '🔥 Best recent record in the conference' : null
  ].filter(Boolean).join('\n');
  return (
    <div title={title} className="whitespace-nowrap">
      <span className={`font-extrabold tabular-nums ${color}`}>{wins}-{losses}{ties ? `-${ties}` : ''}</span>
      {hot && <span className="ml-1" aria-label="Hottest team in the conference">🔥</span>}
      <div className="text-[11px] font-normal leading-tight text-[var(--muted)]">
        {recentAvg.toFixed(1)} a game <span className={recentAvg >= seasonAvg ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}>{recentAvg >= seasonAvg ? '▲' : '▼'}</span>
      </div>
    </div>
  );
}

// Season trophy case under a team's name: weekly high-score prizes (wine or cash), then the fun
// ones from real scores (see computePrizeBadges). Nothing renders for a team with no badges.
// One list drives the badges, their hover/tap text, the key under the tables and "How it works".
const PRIZE_BADGES = [
  { key: 'wine', emoji: '🍷', name: 'High score (wine)', short: 'high score (wine)', rule: "Highest score of the week across both conferences; took the bottle of wine." },
  { key: 'cash', emoji: '💰', name: 'High score ($15)', short: 'high score ($15)', rule: 'Highest score of the week across both conferences; took the $15.' },
  { key: 'perfect', emoji: '🎯', name: 'Perfect lineup', short: 'perfect lineup', rule: 'Started the best possible lineup from their roster that week.' },
  { key: 'heartbreak', emoji: '💔', name: 'Heartbreak', short: 'heartbreak loss', rule: "Scored in the league's top 25% that week and still lost the in-conference game." },
  { key: 'lucky', emoji: '🍀', name: 'Lucky win', short: 'lucky win', rule: "Scored in the league's bottom 25% that week and still won the in-conference game." },
  { key: 'bench', emoji: '🪑', name: 'Bench blunder', short: 'bench blunder', rule: 'Left the most points on the bench of all 24 teams that week.' },
  { key: 'low', emoji: '🪦', name: 'Lowest score', short: 'lowest score', rule: 'Lowest score of the week across both conferences. Just for fun, not a prize.' }
];
const badgeText = (b, n) => `${b.name}${n > 1 ? ` ×${n}` : ''}: ${b.rule}`;

// Tapping a badge (phones have no hover) shows its explanation right under the row of badges.
// `inline` sits the badges next to the team name (the parent must be `flex flex-wrap`): at most `max`
// show, then a "+n" button reveals the rest; a tapped badge's explanation wraps onto its own line.
function PrizeBadges({ prizes, className = '', inline = false, max = 3, aligned = false }) {
  const [open, setOpen] = useState(null);
  const [all, setAll] = useState(false);
  const shown = prizes ? PRIZE_BADGES.filter(b => prizes[b.key] > 0) : [];
  if (shown.length === 0) return null;
  const openBadge = shown.find(b => b.key === open);
  const visible = inline && !all ? shown.slice(0, max) : shown;
  const hidden = shown.length - visible.length;
  const list = (
      <span className={`inline-flex items-center gap-x-1.5 text-[11px] leading-tight text-[var(--text2)] ${aligned ? 'flex-nowrap justify-start w-[6.5rem]' : 'flex-wrap'}`}>
        {visible.map(b => (
          <button key={b.key} type="button" title={badgeText(b, prizes[b.key])} aria-label={badgeText(b, prizes[b.key])}
            aria-expanded={open === b.key}
            onClick={(e) => { e.stopPropagation(); setOpen(o => (o === b.key ? null : b.key)); }}
            className={`whitespace-nowrap rounded ${open === b.key ? 'bg-[var(--surface2)] ring-1 ring-[var(--border2)]' : ''}`}>
            {b.emoji}{prizes[b.key] > 1 && <span className="font-bold tabular-nums">×{prizes[b.key]}</span>}
          </button>
        ))}
        {hidden > 0 && (
          <button type="button" onClick={(e) => { e.stopPropagation(); setAll(true); }} title={`${hidden} more badge${hidden > 1 ? 's' : ''}`}
            className="rounded px-0.5 font-bold text-[var(--muted)] hover:text-[var(--text)]">+{hidden}</button>
        )}
      </span>
  );
  const detail = openBadge && (
    <p className={`${inline ? 'basis-full' : 'max-w-[16rem]'} mt-0.5 text-[11px] leading-snug font-normal text-[var(--muted)] whitespace-normal`}>{badgeText(openBadge, prizes[openBadge.key])}</p>
  );
  if (inline) return <>{list}{detail}</>;
  return <div className={className}>{list}{detail}</div>;
}

// One-line key under the standings tables.
function BadgeKey() {
  return (
    <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--muted)] px-1">
      <span className="font-semibold text-[var(--text2)]">Badges: </span>
      {PRIZE_BADGES.map((b, i) => (
        <React.Fragment key={b.key}>{i > 0 && ' · '}<span className="whitespace-nowrap">{b.emoji} {b.short}</span></React.Fragment>
      ))}
      {' · '}<span className="whitespace-nowrap">tap one for details</span>
    </p>
  );
}

// League is one nav tab and one scrolling page (sections in this order, ids league-<key>), with a
// sticky jump bar. Each section keeps its own link (#standings, #matchups, #stats, #players).
const LEAGUE_PAGES = [['standings', 'Standings'], ['matchups', 'Scoreboard'], ['stats', 'Stats'], ['players', 'Rosters & Moves']];
// Rosters & Moves sub-sections (ids lg-<key>) for its in-section link row.
const LEAGUE_SECTIONS = [['activity', 'Activity'], ['search', 'Player Search'], ['rosters', 'Rosters'], ['draft', 'Draft Board']];
// Room for the sticky League bar (main row + sub-section row) when jumping to a section.
const SECTION_SCROLL = 'scroll-mt-[calc(var(--sticky-top,0px)+6.5rem)]';
const SUB_SCROLL = 'scroll-mt-[calc(var(--sticky-top,0px)+6.5rem)]';
// Stats groups (kept in step with GROUPS in GraphsTab.jsx, which is lazy-loaded).
const STATS_SECTIONS = [['luckform', 'Luck & Form'], ['trades', 'Trades'], ['waivers', 'Waivers'], ['trends', 'Season Trends']];

const STANDINGS_SORT_ACCESSORS = {
  rank: item => item.rank,
  manager: item => item.manager.toLowerCase(),
  totalPts: item => item.totalPts,
  overall: item => item.overallWins ?? 0,
  inConfRecord: item => parseRecordWins(item.inConfRecord),
  interConfRecord: item => parseRecordWins(item.interConfRecord),
  pf: item => item.pfAvg,
  pa: item => item.paAvg,
  pfTotal: item => item.pf,
  paTotal: item => item.paWeighted ?? item.pa,
  conf: item => item.conf,
  draft: item => item.draft ?? 99,
  playoffPct: item => item.playoffPct ?? -1,
  form: item => item.form ? (item.form.wins - item.form.losses) * 1000 + item.form.recentAvg : -1e9,
  faab: item => parseFaab(item.faab),
  moves: item => item.moves
};

function SortHeader({ label, sortKey, activeKey, dir, onClick, title }) {
  const active = sortKey === activeKey;
  return (
    <th className="py-2 px-2 whitespace-nowrap" aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button
        type="button"
        onClick={() => onClick(sortKey)}
        title={title}
        className="inline-flex items-center gap-1 whitespace-nowrap font-semibold hover:text-[var(--text)] transition-colors duration-150"
      >
        {label}
        <span className={`text-[11px] ${active ? "text-[var(--text2)]" : "text-[var(--muted)]"}`}>{active && dir === 'desc' ? "▼" : "▲"}</span>
      </button>
    </th>
  );
}

const SEED_PILL = {
  BYE: { label: 'Bye', className: 'bg-[var(--pos)]/12 text-[var(--pos)] border-[var(--pos)]/30' },
  PLAYOFF: { label: 'Playoff', className: 'bg-[var(--accent)]/12 text-[var(--accent)] border-[var(--accent)]/30' },
  WILDCARD: { label: 'Wild Card', className: 'bg-[var(--live)]/15 text-[var(--live)] border-[var(--live)] border-dashed' },
  TOILET_BOWL: { label: 'Toilet Bowl', className: 'bg-[var(--surface2)] text-[var(--muted)] border-[var(--border)]' }
};

// The standings table folds the seed into the rank cell: a colored bar plus a tiny tag. The full
// label ("#2 Bye", "#6 Wild Card") is the cell's tooltip.
const SEED_TAG = {
  BYE: { tag: 'BYE', bar: 'bg-[var(--pos)]', text: 'text-[var(--pos)]' },
  PLAYOFF: { tag: 'PO', bar: 'bg-[var(--accent)]', text: 'text-[var(--accent)]' },
  WILDCARD: { tag: 'WC', bar: 'bg-[var(--live)]', text: 'text-[var(--live)]' },
  TOILET_BOWL: { tag: 'TB', bar: 'bg-[var(--border2)]', text: 'text-[var(--muted)]' }
};

function SeedPill({ postseason, conf }) {
  if (!postseason) return null;
  const pill = SEED_PILL[postseason.status] || SEED_PILL.TOILET_BOWL;
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold ${pill.className}`}
      title={postseason.status === 'WILDCARD' ? `Wild card: seed ${playoffSpots()} goes to the highest-PF team outside the top ${lpSpots()}` : undefined}
    >
      {conf ? `${conf} ` : ''}#{postseason.seed} {postseason.status === 'TOILET_BOWL' ? toiletLabel() : pill.label}
    </span>
  );
}

// Playoffs page: each conference in seed order (or any column you sort by), with playoff and bye odds,
// the best and worst seed each team can still finish at, and a "path" panel that spells out which
// results get a team in and at what seed (see playoffScenarios.js, exact math, no simulation).
// One card per conference. A cut line sits after seed 6 while sorted by seed, and the two "last spots"
// races show inline on the rows they concern:
//   Seed 5 is the last spot won on LP: the 5th and 6th teams by LP, plus anyone within one week's best
//   swing (3 LP) of the 5th spot, show their LP gap to it.
//   Seed 6 (wild card) goes to the most PF among everyone outside the top 5: the top four of those show
//   who holds it and how far the rest trail.
const LAST_SPOT_LP_RANGE = 3;
const SCENARIO_TONE = { pos: 'text-[var(--pos)]', live: 'text-[var(--live)]', muted: 'text-[var(--muted)]' };
// Seed plus what it means: #1-#2 get a bye, #3-#5 are in, beyond that it's the PF wild card or out.
// Outside the top 5 the seed is 6 (the PF wild card) or 7-12 (Toilet Bowl, in LP order). The worst seed
// is the team's LP position (never 6, since that is the wild card). If a team ranked below it were to take
// the wild card on PF it would slide one more spot; that is rare and not counted, but the footnote says so.
const worstSeed = r => (r <= lpSpots() || !hasWildcard() ? r : Math.max(lpSpots() + 2, r));
const seedChip = (r, worst) => {
  if (r == null) return { main: '—', sub: '', tone: 'text-[var(--muted)]' };
  if (r <= byeSpots()) return { main: `#${r}`, sub: 'Bye', tone: 'text-[var(--pos)]' };
  if (r <= lpSpots()) return { main: `#${r}`, sub: 'In', tone: 'text-[var(--accent)]' };
  if (worst || !hasWildcard()) return { main: `#${worstSeed(r)}`, sub: toiletLabel(), tone: 'text-[var(--muted)]' };
  return { main: 'WC', sub: 'via PF', tone: 'text-[var(--live)]' };
};
const bestLabel = r => { const c = seedChip(r, false); return c.sub ? `${c.main} ${c.sub}` : c.main; };
const worstLabel = r => { const c = seedChip(r, true); return c.sub ? `${c.main} ${c.sub}` : c.main; };
const SeedChip = ({ rank, worst }) => {
  const c = seedChip(rank, worst);
  return <span className={`hidden sm:block w-[4.25rem] shrink-0 text-right leading-tight ${c.tone}`}><b className="block text-sm tabular-nums">{c.main}</b><span className="block text-[10px] font-semibold uppercase">{c.sub}</span></span>;
};
// Numbers sort high-to-low the first time; seed, best, worst and name sort low-to-high.
const RACE_COLUMNS = {
  seed: 'asc', team: 'asc', lp: 'desc', pf: 'desc', best: 'asc', worst: 'asc', playoffPct: 'desc', byePct: 'desc'
};

function PlayoffRace({ rows, conf, latestCompletedWeek, scenarios }) {
  const [sort, setSort] = useState({ key: 'seed', dir: 'asc' });
  const [openTeam, setOpenTeam] = useState(null);
  const seeds = buildPostseasonSeeds(rows, conf);
  const byManager = new Map(rows.map(r => [r.manager, r]));
  const sc = scenarios || EMPTY_OBJECT;
  const otherConf = conf === 'AFC' ? 'NFC' : 'AFC';
  const final = latestCompletedWeek >= SEASON_WEEKS;
  const lp = n => (Number.isInteger(n) ? n : n.toFixed(1));
  const notes = new Map();
  const addNote = (manager, text, tone) => notes.set(manager, [...(notes.get(manager) || []), { text, tone }]);
  const sortedByLp = [...rows].sort((a, b) => b.totalPts - a.totalPts || b.pf - a.pf);
  // The last LP seed (5th in LENZONE) and, with a wild card, the PF race behind it.
  const L = lpSpots();
  const nth = n => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
  const lastSpot = `${nth(L)} spot`;
  if (L > 0 && sortedByLp.length > L + 1) {
    const fifth = sortedByLp[L - 1];
    sortedByLp.forEach((t, i) => {
      const rank = i + 1;
      if (rank !== L && rank !== L + 1 && Math.abs(t.totalPts - fifth.totalPts) > LAST_SPOT_LP_RANGE) return;
      const diff = t.totalPts - fifth.totalPts;
      const inSpot = rank <= L;
      // LENZONE counts the gap in LP; other leagues in games (2 LP = 1 win).
      const gap = d => (usesLp() ? <>{lp(d)} <Abbr term="LP" /></> : <>{lp(d / 2)} {d === 2 ? 'game' : 'games'}</>);
      const on = usesLp() ? <>on <Abbr term="LP" /></> : 'by record';
      const text = rank === L ? <>Holds the {lastSpot} {on}</>
        : inSpot ? <>{gap(diff)} ahead of the {lastSpot}</>
        : diff === 0 ? <>Tied with the {lastSpot} {on}</> : <>{gap(-diff)} behind the {lastSpot}</>;
      addNote(t.manager, text, inSpot ? 'text-[var(--live)]' : 'text-[var(--muted)]');
    });
    const outside = !hasWildcard() ? [] : sortedByLp.slice(L).sort((a, b) => b.pf - a.pf || b.totalPts - a.totalPts).slice(0, 4);
    outside.forEach((t, i) => addNote(t.manager,
      i === 0 ? <>{final ? 'Won' : 'Holds'} the wild card on <Abbr term="PF" /></> : <>{(outside[0].pf - t.pf).toFixed(1)} <Abbr term="PF" /> behind the wild card</>,
      i === 0 ? 'text-[var(--live)]' : 'text-[var(--muted)]'));
  }

  const accessors = {
    seed: t => t.seed ?? 99,
    team: t => t.manager.toLowerCase(),
    lp: t => byManager.get(t.manager)?.totalPts ?? 0,
    pf: t => byManager.get(t.manager)?.pf ?? 0,
    best: t => sc[t.manager]?.bestRank ?? 99,
    worst: t => sc[t.manager]?.worstRank ?? 99,
    playoffPct: t => byManager.get(t.manager)?.playoffPct ?? -1,
    byePct: t => byManager.get(t.manager)?.byePct ?? -1
  };
  const bySeed = sort.key === 'seed' && sort.dir === 'asc';
  const shown = bySeed ? seeds : [...seeds].sort((a, b) => {
    const x = accessors[sort.key](a);
    const y = accessors[sort.key](b);
    const cmp = x < y ? -1 : x > y ? 1 : 0;
    return (sort.dir === 'asc' ? cmp : -cmp) || a.seed - b.seed;
  });
  const clickSort = key => setSort(s => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: RACE_COLUMNS[key] }));
  const head = (key, label, className = '', title) => {
    const active = sort.key === key;
    return (
      <button type="button" onClick={() => clickSort(key)} title={title} aria-pressed={active}
        className={`inline-flex items-center justify-end gap-0.5 whitespace-nowrap font-semibold uppercase hover:text-[var(--text)] ${active ? 'text-[var(--text2)]' : ''} ${className}`}>
        {label}<span className="text-[9px]">{active ? (sort.dir === 'desc' ? '▼' : '▲') : ''}</span>
      </button>
    );
  };
  const stat = 'hidden sm:block w-14 shrink-0 text-right tabular-nums text-sm text-[var(--text2)]';
  
  const gameName = (g) => (
    <>{g.winner} <span className="text-[var(--muted)]">over</span> {g.loser} <span className="text-[var(--muted)]">(wk {g.week})</span></>
  );
  const comboLabel = (c, s) => {
    if (!s.crossOpponent) return c.winIntra ? `Beat ${s.opponent}` : `Lose to ${s.opponent}`;
    if (c.winIntra && c.winCross) return 'Win both games';
    if (!c.winIntra && !c.winCross) return 'Lose both games';
    return c.winIntra ? `Win the ${conf} game, lose the ${otherConf} game` : `Lose the ${conf} game, win the ${otherConf} game`;
  };
  const comboResult = c => {
    if (c.maxRank <= L) return { text: `in, ${c.minRank === c.maxRank ? `seed #${c.minRank}` : `seed #${c.minRank} to #${c.maxRank}`}`, tone: 'pos' };
    if (c.minRank <= L) return { text: `needs help: seed #${c.minRank} at best, seed #${worstSeed(c.maxRank)} (${toiletLabel()}) at worst`, tone: 'live' };
    const outRange = `seed #${worstSeed(c.minRank)}${worstSeed(c.minRank) === worstSeed(c.maxRank) ? '' : ` to #${worstSeed(c.maxRank)}`} (${toiletLabel()})`;
    return { text: hasWildcard() ? `wild card on PF, otherwise ${outRange}` : `out: ${outRange}`, tone: 'muted' };
  };

  const N = ({ m, c = conf }) => <TeamName manager={m} conf={c} showLogo={false} className="inline font-semibold text-[var(--text)]" />;
  const fmtLp = n => (Number.isInteger(n) ? n : n.toFixed(1));
  // An LP total as LENZONE shows it ("16 LP"), or as wins in other leagues ("8 wins").
  const amt = n => (usesLp() ? <>{fmtLp(n)} <Abbr term="LP" /></> : <>{fmtLp(n / 2)} {n === 2 ? 'win' : 'wins'}</>);
  const fmtPf = n => Math.abs(n).toFixed(1);
  // Words for "which of a rival's own results" make something happen. A rival plays one in-conference
  // game (unless it's against you, then it's already decided) and one cross-conference game.
  const condWords = (set, t) => {
    const key = set.map(o => `${+o.winIntra}${+o.winCross}`).sort().join(',');
    const opp = t.intraOpp ? <N m={t.intraOpp} /> : null;
    const xg = `their ${otherConf} game`;
    if (t.intraOpp && t.crossOpp) {
      const phrases = {
        '11': <>they beat {opp} and win {xg}</>,
        '10,11': <>they beat {opp}</>,
        '01,11': <>they win {xg}</>,
        '01,10,11': <>they win either game</>,
        '10': <>they beat {opp} but lose {xg}</>,
        '01': <>they lose to {opp} but win {xg}</>,
        '01,10': <>they win exactly one of their two games</>,
        '00,01,10,11': <>no matter what</>
      };
      return phrases[key] || <>certain results</>;
    }
    if (t.intraOpp) return key.startsWith('1') ? <>they beat {opp}</> : <>they lose to {opp}</>;
    if (t.crossOpp) return set.length === 2 ? <>no matter what</> : set[0].winCross ? <>they win {xg}</> : <>they lose {xg}</>;
    return <>no matter what</>;
  };
  const pfTie = gap => (gap >= 0
    ? <>PF decides it; you lead them by {fmtPf(gap)} now</>
    : <>PF decides it; they lead you by {fmtPf(gap)} now</>);
  const threatLine = t => {
    const pass = t.outcomes.filter(o => o.cmp > 0);
    const tie = t.outcomes.filter(o => o.cmp === 0);
    return (
      <li key={t.manager}>
        <N m={t.manager} /> <span className="text-[var(--muted)]">({amt(t.lp)}{t.vsTeam ? ', your opponent' : ''})</span>:{' '}
        {pass.length > 0 && <>passes you if {condWords(pass, t)}</>}
        {pass.length > 0 && tie.length > 0 && '; '}
        {tie.length > 0 && <>{pass.length ? 'ties you' : 'can only tie you'} if {condWords(tie, t)} ({pfTie(t.pfGap)})</>}.
      </li>
    );
  };
  // Two threats who both need to beat each other can't both get there.
  const headToHead = threats => {
    const needsWin = t => t.intraOpp && t.outcomes.filter(o => o.cmp >= 0).every(o => o.winIntra);
    const pairs = [];
    threats.forEach(a => {
      const b = threats.find(x => x.manager === a.intraOpp);
      if (b && a.manager < b.manager && needsWin(a) && needsWin(b)) pairs.push([a.manager, b.manager]);
    });
    return pairs;
  };
  // Seed 6: the most season PF among every team outside the top 5. `pool` = the teams that can still end
  // up out there (always, or only if results go against them), shown by PF today with the gap to you.
  const wildCardPool = (me, pool, meAlways) => {
    const mine = byManager.get(me);
    const list = [...pool.map(p => ({ ...p, self: false })), { manager: me, pf: mine.pf, always: meAlways, self: true }]
      .sort((a, b) => b.pf - a.pf);
    const myPos = list.findIndex(p => p.self);
    return (
      <div className="mt-0.5 space-y-1">
        <div>
          If you finish outside the top 5, seed 6 goes to whoever has the most season <Abbr term="PF" /> among the teams outside it.{' '}
          {myPos === 0
            ? <>You have the most <Abbr term="PF" /> of everyone who could be out there{list[1] ? <>, {fmtPf(mine.pf - list[1].pf)} ahead of <N m={list[1].manager} /></> : null}, so it&apos;s yours unless someone out-scores you by more than that this week.</>
            : <>You&apos;d need more <Abbr term="PF" /> after this week than every team above you here <i>that also ends up outside the top 5</i>.</>}
        </div>
        <ol className="space-y-0.5 pl-1">
          {list.map((p, i) => (
            <li key={p.manager} className={p.self ? 'font-semibold text-[var(--text)]' : ''}>
              <span className="tabular-nums text-[var(--muted)]">{i + 1}.</span> {p.self ? <>You (<N m={p.manager} />)</> : <N m={p.manager} />}{' '}
              <span className="tabular-nums">{p.pf.toFixed(1)} <Abbr term="PF" /></span>
              {!p.self && <span className="tabular-nums text-[var(--muted)]"> · {p.pf >= mine.pf ? `${fmtPf(p.pf - mine.pf)} ahead of you` : `${fmtPf(mine.pf - p.pf)} behind you`}</span>}
              <span className="text-[var(--muted)]"> · {p.always ? 'outside the top 5 for sure' : p.self ? 'only if you drop out of the top 5' : 'only if they drop out of the top 5'}</span>
            </li>
          ))}
        </ol>
      </div>
    );
  };

  const scenarioBody = (team, s, c) => {
    const pairs = headToHead(c.threats);
    const oppLp = c.winIntra ? s.opponentLp : s.opponentLp + 2;
    return (
      <div className="mt-1.5 space-y-2 border-t border-[var(--border)]/60 pt-1.5">
        <div>
          You finish at <b className="text-[var(--text)]">{amt(c.myLp)}</b> (now {usesLp() ? fmtLp(s.lp) : fmtLp(s.lp / 2)}).{' '}
          <N m={s.opponent} /> {c.winIntra ? 'stays at' : 'goes to'} {amt(oppLp)}
          {s.crossOpponent ? <>, plus 1 if they win their {otherConf} game</> : null}.
          {s.crossOpponent && <> Your {otherConf} game vs <N m={s.crossOpponent} c={otherConf} /> only moves your own <Abbr term="LP" />.</>}
        </div>
        {c.above.length > 0 && (
          <div><b className="text-[var(--text)]">Finish above you no matter what:</b> {c.above.map((a, i) => <span key={a.manager}>{i > 0 && ', '}<N m={a.manager} /> <span className="text-[var(--muted)]">({fmtLp(a.lp)})</span></span>)}.</div>
        )}
        {c.threats.length > 0 ? (
          <div>
            <b className="text-[var(--text)]">Can pass or tie you:</b>
            <ul className="mt-0.5 list-disc space-y-0.5 pl-4">{c.threats.map(threatLine)}</ul>
            {pairs.map(([a, b]) => <div key={a + b} className="mt-0.5 text-[var(--muted)]"><N m={a} /> and <N m={b} /> play each other, so only one of them can.</div>)}
          </div>
        ) : <div><b className="text-[var(--text)]">Nobody else can pass you</b>, so the seed is set.</div>}
        <div className={`font-semibold ${SCENARIO_TONE[comboResult(c).tone]}`}>
          {c.minRank === c.maxRank
            ? <>Result: seed #{worstSeed(c.minRank)}{c.minRank > L ? ` (${toiletLabel()})${hasWildcard() ? ' unless you win the wild card' : ''}` : ''}.</>
            : <>Result: seed #{worstSeed(c.minRank)} if none of them get past you, down to #{worstSeed(c.maxRank)}{c.maxRank > L ? ` (${toiletLabel()})` : ''} if as many as possible do{c.maxRank > L && hasWildcard() ? ', unless you win the wild card' : ''}.</>}
        </div>
        {c.below.length > 0 && (
          <div className="text-[var(--muted)]">Can&apos;t catch you: {c.below.map((a, i) => <span key={a.manager}>{i > 0 && ', '}<N m={a.manager} /></span>)}.</div>
        )}
        {c.maxRank > L && hasWildcard() && (
          <div>
            <b className="text-[var(--live)]">Wild card race in this scenario:</b>
            {wildCardPool(team.manager, c.pool, c.minRank > L)}
          </div>
        )}
      </div>
    );
  };

  // Overall wild card pool (any result): teams whose worst finish is outside the top 5.
  const overallPool = me => Object.entries(sc)
    .filter(([m, x]) => m !== me && x.worstRank > L)
    .map(([m, x]) => ({ manager: m, pf: byManager.get(m)?.pf ?? 0, always: x.bestRank > L }));

  const detail = (team, s) => (
    <li className="space-y-2 border-b border-[var(--border)]/60 bg-[var(--surface2)]/60 px-3 py-3 text-xs leading-relaxed text-[var(--text2)] sm:px-4">
      {s.grid ? (
        <div>
          <div className="mb-1 font-bold uppercase tracking-wide text-[var(--muted)]">Week {latestCompletedWeek + 1}: every result of your games <span className="font-normal normal-case">(tap one to see who can pass you)</span></div>
          <ul className="space-y-1">
            {s.grid.map((c, i) => {
              const r = comboResult(c);
              return (
                <li key={i}>
                  <details className="group rounded-lg border border-[var(--border)]/70 bg-[var(--surface)] px-2.5 py-1.5">
                    <summary className="cursor-pointer list-none">
                      <b className="text-[var(--text)]">{comboLabel(c, s)}</b> <span className={`font-semibold ${SCENARIO_TONE[r.tone]}`}>→ {r.text}</span>
                      <span className="ml-1 text-[var(--muted)] group-open:hidden">▾</span><span className="ml-1 hidden text-[var(--muted)] group-open:inline">▴</span>
                    </summary>
                    {scenarioBody(team, s, c)}
                  </details>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <>
          <div>
            <b className="text-[var(--text)]">Best finish: {s.bestRank <= L ? `seed #${s.bestRank}` : hasWildcard() ? 'wild card (PF)' : `seed #${s.bestRank} (out)`}.</b>{' '}
            Win every remaining game
            {s.bestNeeded.length > 0 && <>, and: {s.bestNeeded.map((g, i) => <span key={i}>{i > 0 && '; '}{gameName(g)}</span>)}</>}.
          </div>
          <div>
            <b className="text-[var(--text)]">Worst finish: seed #{worstSeed(s.worstRank)}{s.worstRank > L ? ` (${toiletLabel()})` : ''}.</b>{' '}
            {s.worstRank <= L ? 'Even if you lose' : 'If you lose'} every remaining game
            {s.worstNeeded.length > 0 && <>, and: {s.worstNeeded.map((g, i) => <span key={i}>{i > 0 && '; '}{gameName(g)}</span>)}</>}.
          </div>
        </>
      )}
      {s.worstRank > L && hasWildcard() && (
        <div>
          <b className="text-[var(--live)]">Wild card (seed {L + 1}), any result:</b>
          {wildCardPool(team.manager, overallPool(team.manager), s.bestRank > L)}
        </div>
      )}
      <div className="text-[11px] text-[var(--muted)]">{hasWildcard()
        ? <>Seeds 1-{L} are by <Abbr term="LP" />. An <Abbr term="LP" /> tie goes to whoever has more season <Abbr term="PF" /> after this week, so the PF gaps shown are as of now. Seed {L + 1} is the <Abbr term="PF" /> wild card. Seeds {L + 2} and below follow <Abbr term="LP" />; if a team below you took the wild card, you&apos;d slide down one more spot.</>
        : <>Seeds 1-{L} go by record. A tie in record goes to whoever has more season <Abbr term="PF" /> after this week, so the PF gaps shown are as of now.</>}</div>
    </li>
  );

  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-sm overflow-hidden">
      <CardHeader title={<><span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${CONF_STYLES[conf].badge}`}>{conf}</span>Playoff race</>} />
      <div className="flex items-center gap-2 border-b border-[var(--border)]/60 px-3 py-1 text-[11px] text-[var(--muted)] sm:px-4">
        <span className="flex flex-1 items-center justify-start gap-2">
          {head('seed', 'Seed', 'justify-start')}<span>·</span>{head('team', 'Team', 'justify-start')}
        </span>
        <span className="hidden sm:block w-14 text-right">{head('lp', usesLp() ? 'LP' : 'Record', 'w-full')}</span>
        <span className="hidden sm:block w-14 text-right">{head('pf', 'PF', 'w-full')}</span>
        <span className="hidden sm:block w-[4.25rem] text-right">{head('best', 'Best', 'w-full', 'Best seed still possible')}</span>
        <span className="hidden sm:block w-[4.25rem] text-right">{head('worst', 'Worst', 'w-full', 'Worst seed still possible')}</span>
        <span className="grid grid-cols-[3.25rem_3.25rem] gap-1 text-right" title={PLAYOFF_ODDS_METHOD}>{head('playoffPct', 'Playoffs', 'w-full')}{head('byePct', 'Bye', 'w-full')}</span>
      </div>
      <ol>
        {shown.map(team => {
          const row = byManager.get(team.manager) || team;
          const s = sc[team.manager];
          const summary = summarizeScenario(s);
          const clinched = row.playoffPct >= 100;
          const byeClinched = row.byePct >= 100;
          const rowNotes = notes.get(team.manager) || [];
          const isOpen = openTeam === team.manager;
          return (
            <React.Fragment key={team.manager}>
              <li className="flex min-h-[3.25rem] items-center gap-2 border-b border-[var(--border)]/60 px-3 py-1 text-sm sm:px-4">
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  {/* Fixed-width seed column so every team name starts at the same left edge. */}
                  <span className="hidden sm:block w-[6.5rem] shrink-0"><SeedPill postseason={team} /></span>
                  <span className="block min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2">
                      <span className="sm:hidden"><SeedPill postseason={team} /></span>
                      <TeamName manager={team.manager} conf={conf} className="max-w-full font-semibold" />
                      {byeClinched ? <b className="text-[11px] text-[var(--pos)]">Bye clinched</b> : clinched ? <b className="text-[11px] text-[var(--pos)]">Clinched</b> : null}
                    </span>
                    <span className="block text-[11px] tabular-nums text-[var(--muted)] sm:hidden">
                      {usesLp() ? <>{row.totalPts.toFixed(1)} <Abbr term="LP" /></> : row.overallRecord} · {row.pf.toFixed(1)} <Abbr term="PF" />
                      {s && <> · {bestLabel(s.bestRank)} best, {worstLabel(s.worstRank)} worst</>}
                    </span>
                    {rowNotes.length > 0 && (
                      <span className="block text-[11px] font-bold leading-snug">
                        {rowNotes.map((n, i) => <span key={i} className={n.tone}>{i > 0 ? ' · ' : ''}{n.text}</span>)}
                      </span>
                    )}
                    {summary && (
                      <button type="button" aria-expanded={isOpen} onClick={() => setOpenTeam(isOpen ? null : team.manager)}
                        className={`mt-0.5 block text-left text-[11px] font-bold leading-snug hover:underline ${SCENARIO_TONE[summary.tone]}`}>
                        {summary.text} <span className="font-normal text-[var(--muted)]">· {isOpen ? 'hide path' : 'see path'} {isOpen ? '▴' : '▾'}</span>
                      </button>
                    )}
                  </span>
                </span>
                <span className={stat}>{usesLp() ? row.totalPts.toFixed(1) : row.overallRecord}</span>
                <span className={stat}>{row.pf.toFixed(1)}</span>
                <SeedChip rank={s?.bestRank} />
                <SeedChip rank={s?.worstRank} worst />
                <span className="shrink-0 grid grid-cols-[3.25rem_3.25rem] gap-1 text-right tabular-nums" title={PLAYOFF_ODDS_METHOD}>
                  <span className={`font-extrabold ${playoffPulse(row.playoffPct).color}`}>{formatPlayoffPct(row.playoffPct)}</span>
                  <span className="font-semibold text-[var(--text2)]">{formatPlayoffPct(row.byePct)}</span>
                </span>
              </li>
              {isOpen && s && detail(team, s)}
              {bySeed && team.seed === playoffSpots() && (
                <li className="flex items-center gap-2 border-b border-[var(--border)]/60 bg-[var(--surface2)] px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[var(--muted)] sm:px-4" aria-label="Playoff cut line">
                  <span className="h-0.5 flex-1 bg-[var(--border2)]" />Cut line<span className="h-0.5 flex-1 bg-[var(--border2)]" />
                </li>
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </div>
  );
}

// "Who to Root For": next week's games a manager is NOT in, ranked by how much each result moves
// their odds (see simulateRootingGuide). Pick a team to see its list.
function WhoToRootFor({ guide, week, team, onPickTeam, afcManagers, nfcManagers }) {
  const confOf = m => (afcManagers.includes(m) ? 'AFC' : 'NFC');
  const entry = team ? guide?.[team] : null;
  const picks = (entry?.picks || []).filter(p => p.swing >= 1).slice(0, 4);
  const metricLabel = entry?.metric === 'bye' ? 'bye' : 'playoff';
  const pct = n => `${n < 10 ? n.toFixed(1) : Math.round(n)}%`;
  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-sm overflow-hidden">
      <CardHeader title="Who to Root For" meta={`Week ${week}`}>
        <TeamPicker afcManagers={afcManagers} nfcManagers={nfcManagers} value={team} onChange={onPickTeam} prefix={null} />
      </CardHeader>
      <div className="px-3 py-2 sm:px-4">
      <p className="text-xs text-[var(--muted)]">Games you're not in, ranked by how much they move your {metricLabel} odds. Completed weeks only.</p>
      {!team ? (
        <p className="mt-2 text-sm text-[var(--text2)]">Pick your team to see who to cheer for.</p>
      ) : !entry ? (
        <p className="mt-2 text-sm text-[var(--text2)]">No games left to root on.</p>
      ) : picks.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--text2)]">No other game moves your {metricLabel} odds by a point or more. It's down to your own games.</p>
      ) : (
        <ul className="mt-1 divide-y divide-[var(--border)]/60">
          {picks.map(p => (
            <li key={p.key} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[var(--muted)] text-xs">Root for</span>
                  <TeamName manager={p.winner} conf={confOf(p.winner)} className="font-semibold" />
                  <span className="text-[var(--muted)] text-xs">over</span>
                  <TeamName manager={p.loser} conf={confOf(p.loser)} showLogo={false} className="text-xs text-[var(--text2)]" />
                </span>
                <span className="mt-0.5 block text-[11px] text-[var(--muted)]">{p.kind === 'cross' ? 'Cross-conference game' : `${confOf(p.winner)} game`}</span>
              </span>
              <span className="text-right tabular-nums leading-tight">
                <span className="block text-xs font-extrabold text-[var(--pos)]">+{p.swing.toFixed(0)}% odds</span>
                <span className="block text-[11px] text-[var(--muted)]">{pct(p.ifLose)} → {pct(p.ifWin)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      </div>
    </div>
  );
}

// Plain-language rules for the standings page, opened from the toolbar's "How it works" button.
// Every rule here mirrors the code that computes it (LP in buildConferenceList, seeding in
// buildPostseasonSeeds, odds in simulateCombinedPlayoffOdds) and the league charter.
function StandingsRules() {
  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 shadow-sm">
      <ul className="space-y-2 text-sm text-[var(--text2)] list-disc pl-5">
        <li><b className="text-[var(--text)]">Every week your one score plays two games:</b> one against a team in your conference (a win is worth 2 League Points, or <Abbr term="LP" />) and one against a team in the other conference (a win is worth 1 <Abbr term="LP" />). Ties are worth half.</li>
        {toiletLabel() === 'Toilet Bowl' ? (
          // LENZONE's own rules.
          <>
          <li><b className="text-[var(--text)]">6 of 12 teams in each conference make the playoffs.</b> Seeds 1–5 go to the most <Abbr term="LP" /> (total points, or <Abbr term="PF" />, breaks ties). Seed 6, the wild card, goes to whoever has scored the most total points among everyone else.</li>
          <li><b className="text-[var(--text)]">Seeds 1 and 2 get a first-round bye.</b> Everyone outside the top 6 plays in the Toilet Bowl. In the full table, the tag under each rank shows the seed if the season ended today: BYE, PO (playoff), WC (wild card) or TB (toilet bowl).</li>
          </>
        ) : (
          // Someone else's league, viewed with its own playoff size.
          <li><b className="text-[var(--text)]">The top {playoffSpots()} make the playoffs.</b> {hasWildcard()
            ? <>Seeds 1–{lpSpots()} go to the best record (<Abbr term="PF" /> breaks ties). Seed {lpSpots() + 1}, the wild card, goes to whoever has scored the most total points among everyone else.</>
            : <>Seeds go by record, with <Abbr term="PF" /> breaking ties.</>}
            {byeSpots() > 0 ? <> Seeds 1–{byeSpots()} get a first-round bye.</> : null}</li>
        )}
        <li><b className="text-[var(--text)]">Playoff odds</b> play out the rest of the season 10,000 times using each team's scoring so far, shown as a percentage with the change since last week. 100% means clinched. On a computer, hover the number to see how it's calculated. Hover (or press and hold) an <Abbr term="LP" />, <Abbr term="PF" />, <Abbr term="PA" /> or <Abbr term="wPA" /> anywhere on the site to see what it means.</li>
        <li>
          <b className="text-[var(--text)]">Badges under team names</b> count how many times each has happened this season (×2 = twice). Tap a badge on a team to see what it means.
          <ul className="mt-1.5 space-y-1 list-none pl-0">
            {PRIZE_BADGES.map(b => (
              <li key={b.key}><span className="mr-1.5">{b.emoji}</span><b className="text-[var(--text)]">{b.name}:</b> {b.rule}</li>
            ))}
          </ul>
        </li>
      </ul>
    </div>
  );
}

// Same Segmented control for every standings toggle; `options` stay [[key, text], ...].
function PillToggle({ label, options, value, onChange, className = "" }) {
  return (
    <div className={className}>
      <Segmented ariaLabel={label} size="sm" value={value} onChange={onChange}
        options={options.map(([v, text]) => ({ value: v, label: text }))} />
    </div>
  );
}

function StandingsScopeToggle({ scope, onChange, target }) {
  return (
    <PillToggle label="Standings view" options={[["conference", "By conference"], ["league", "Whole league"]]}
      value={scope} onChange={(key) => onChange(key, target)} />
  );
}

// `compact` shows the one-line-per-team layout at every width (the side-by-side AFC/NFC view);
// otherwise desktop gets the full stat table and phones the compact rows.

function StandingsTable({ conf, rows: standingRows, afcData, nfcData, latestCompletedWeek, headerExtra = null, compact = false, hideWeek = false, prizeBadges = null, draftSlots = null }) {
  const rows = standingRows.map(r => ({
    ...r,
    draft: draftSlots?.get(`${r.conf}:${r.manager}`) ?? null
  }));
  const whole = conf == null;
  const exportRef = useRef(null);
  const imageExport = useElementPngExport(exportRef, `lenzone-standings-table-${whole ? 'league' : conf.toLowerCase()}`, { minWidth: compact ? 560 : 1100 });
  const styleFor = (item) => CONF_STYLES[item.conf] || CONF_STYLES[conf];
  // Whole-league rank is by LP, then PF; seeds still come from each team's own conference.
  const { mode: nameDisplayMode, displayName } = useNameDisplay();
  // Your own row is marked with a soft tint instead of a bigger pill, so every row stays the same height.
  const myTeam = useMyTeam();
  const [sortKey, setSortKey] = useState('rank');
  const [sortDir, setSortDir] = useState('asc');
  // Weighted PA only means something with cross-conference games; a single league shows plain PA.
  const hasCrossGames = rows.some(r => r.interConfRecord && r.interConfRecord !== '0-0');
  const postseasonByManager = new Map((whole ? ['AFC', 'NFC'] : [conf]).flatMap(c =>
    buildPostseasonSeeds(rows.filter(r => !whole || r.conf === c), c)).map(team => [team.manager, team]));
  const secondaryName = (manager, rowConf) => (nameDisplayMode === 'teams' ? getRealName(afcData, nfcData, manager, rowConf) : manager);

  // "Manager · " in front of the moves line when the row shows a team name and the manager differs.
  const compactSecondary = (manager, rowConf) => {
    const name = secondaryName(manager, rowConf);
    return name && name !== displayName(manager, rowConf) ? `${name} · ` : '';
  };

  const handleSort = (key) => {
    if (key === sortKey) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir(key === 'rank' || key === 'manager' ? 'asc' : 'desc');
    }
  };

  const sortedRows = [...rows].sort((a, b) => {
    const av = STANDINGS_SORT_ACCESSORS[sortKey](a);
    const bv = STANDINGS_SORT_ACCESSORS[sortKey](b);
    const cmp = typeof av === 'string' ? av.localeCompare(bv) : av - bv;
    return sortDir === 'asc' ? cmp : -cmp;
  });

  return (
    <div ref={exportRef} data-mode={imageExport.exportTheme} data-scheme={imageExport.scheme} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden shadow-sm">
      <CardHeader
        title={<>
          {!whole && <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${CONF_STYLES[conf].badge}`}>{conf}</span>}
          {whole ? 'League Standings' : 'Standings'}
        </>}
        meta={hideWeek ? null : latestCompletedWeek >= 14 ? 'Final regular season' : `Through Week ${latestCompletedWeek}`}
      >
        {headerExtra}
        <ExportControls
          theme={imageExport.exportTheme}
          onThemeChange={imageExport.setExportTheme}
          onCopy={imageExport.copyPng}
          onDownload={imageExport.downloadPng}
          exporting={imageExport.exporting}
          copyState={imageExport.copyState}
          downloadState={imageExport.downloadState}
        />
      </CardHeader>

      {!compact && <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-sm font-medium text-[var(--text)] [&_th]:px-3 [&_td]:px-3 [&_td]:py-1.5">
          <thead className="bg-[var(--surface2)] text-[11px] text-[var(--text2)] border-b border-[var(--border)]">
            <tr>
              <SortHeader label="#" sortKey="rank" activeKey={sortKey} dir={sortDir} onClick={handleSort} title={`Rank. The tag under it is each team's seed ${latestCompletedWeek >= 14 ? 'in the postseason' : 'if the season ended today'}: BYE (seeds 1-2), PO (playoff), WC (wild card), TB (toilet bowl).`} />
              <SortHeader label={nameDisplayMode === 'teams' ? 'Team' : 'Manager'} sortKey="manager" activeKey={sortKey} dir={sortDir} onClick={handleSort} />
              {whole && <SortHeader label="Conf" sortKey="conf" activeKey={sortKey} dir={sortDir} onClick={handleSort} title="Conference" />}
              {usesLp() && <SortHeader label={<Abbr term="LP" />} sortKey="totalPts" activeKey={sortKey} dir={sortDir} onClick={handleSort} title={`${STANDINGS_PTS.long} (LP): 2 per in-conference win, 1 per cross-conference win.`} />}
              <SortHeader label={<Abbr term="PF" />} sortKey="pfTotal" activeKey={sortKey} dir={sortDir} onClick={handleSort} title="Points For: all the points you've scored, with the weekly average underneath. The tiebreaker and the wild card race." />
              <SortHeader label={hasCrossGames ? <Abbr term="wPA" /> : <Abbr term="PA" />} sortKey="paTotal" activeKey={sortKey} dir={sortDir} onClick={handleSort} title={hasCrossGames ? "Weighted Points Against, weighted like the scoring: each week counts two-thirds your in-conference opponent's score and one-third your cross-conference opponent's. Weekly average underneath." : 'Points Against: the total your opponents scored, with the weekly average underneath.'} />
              <SortHeader label="Record" sortKey="overall" activeKey={sortKey} dir={sortDir} onClick={handleSort} title="Overall W-L-T, with in-conference and cross-conference records underneath" />
              <SortHeader label="Playoff odds" sortKey="playoffPct" activeKey={sortKey} dir={sortDir} onClick={handleSort} title={PLAYOFF_ODDS_METHOD} />
              <SortHeader label="Last 4" sortKey="form" activeKey={sortKey} dir={sortDir} onClick={handleSort} title="Record over the last 4 weeks, counting both games each week. Hover a team for week-by-week results." />
              <SortHeader label="Draft" sortKey="draft" activeKey={sortKey} dir={sortDir} onClick={handleSort} title="Draft position: where this team picked in its conference draft" />
              <SortHeader label="Moves" sortKey="moves" activeKey={sortKey} dir={sortDir} onClick={handleSort} title="Roster moves this season: waiver claims, free-agent adds, drops and trades. A drop and an add in the same week count as one move" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]/70">
            {sortedRows.map((item) => {
              const postseason = postseasonByManager.get(item.manager);
              const rawOther = secondaryName(item.manager, item.conf);
              const other = rawOther && rawOther !== displayName(item.manager, item.conf) ? rawOther : null;
              const style = styleFor(item);
              const seedTag = postseason ? (SEED_TAG[postseason.status] || SEED_TAG.TOILET_BOWL) : null;
              const seedLabel = postseason ? `#${postseason.seed} ${postseason.status === 'TOILET_BOWL' || !SEED_PILL[postseason.status] ? toiletLabel() : SEED_PILL[postseason.status].label}` : undefined;
              return (
              <tr key={item.manager} data-my-team={item.manager === myTeam ? 'true' : undefined} className={`hover:bg-[var(--surface2)]/50 transition-colors duration-150 ${item.manager === myTeam ? 'bg-[var(--accent)]/10' : ''} ${postseason?.seed <= playoffSpots() ? 'standings-playoff-team' : ''}`}>
                <td className="relative !pl-4 !pr-1 w-14 font-bold text-[var(--text2)]" title={seedLabel}>
                  {seedTag && <span aria-hidden="true" className={`absolute inset-y-1 left-0 w-1 rounded-r ${seedTag.bar}`} />}
                  <div className="leading-tight">{item.rank}</div>
                  {seedTag && <div className={`text-[11px] font-bold leading-tight ${seedTag.text}`}><span className="sr-only">{seedLabel}</span><span aria-hidden="true">{seedTag === SEED_TAG.TOILET_BOWL && toiletLabel() === 'Out' ? 'OUT' : seedTag.tag}</span></div>}
                </td>
                <td className="py-2 px-2">
                  <div className="flex items-center gap-x-2 min-w-0">
                    <TeamName manager={item.manager} conf={item.conf} highlightMe={false} className={`min-w-0 ${item.manager === myTeam ? 'font-extrabold' : 'font-semibold'}`} />
                    <span className="ml-auto shrink-0"><PrizeBadges inline aligned prizes={prizeBadges?.[`${item.conf}:${item.manager}`]} /></span>
                  </div>
                  {other && <div className="text-[11px] font-normal leading-tight text-[var(--muted)]">{other}</div>}
                </td>
                {whole && <td className="py-2 px-2"><span className={`inline-block w-11 text-center text-[11px] font-bold py-0.5 rounded-full ${style.badge}`}>{item.conf}</span></td>}
                {usesLp() && <td className={`py-2 px-2 whitespace-nowrap font-bold tabular-nums ${style.text}`}>{item.totalPts.toFixed(1)}</td>}
                {[['pf', item.pf, item.pfAvg], ['pa', item.paWeighted ?? item.pa, item.paWeightedAvg ?? null]].map(([key, total, avg]) => (
                  <td key={key} className="py-2 px-2 whitespace-nowrap tabular-nums">
                    <div className="font-semibold">{total.toFixed(1)}</div>
                    <div className="text-[11px] text-[var(--muted)]">{avg != null ? `${avg.toFixed(1)} a week` : '—'}</div>
                  </td>
                ))}
                <td className="py-2 px-2 whitespace-nowrap font-semibold tabular-nums" title={`In-conference ${item.inConfRecord} · Cross-conference ${item.interConfRecord}`}>
                  <div className={`leading-tight ${usesLp() ? '' : `font-bold ${style.text}`}`}>{item.overallRecord}</div>
                  {usesLp() && <div className="text-[11px] font-normal leading-tight text-[var(--muted)]">In {item.inConfRecord} · X {item.interConfRecord}</div>}
                </td>
                <td className="py-2 px-2"><PlayoffOddsCell item={item} /></td>
                <td className="py-2 px-2"><RecentForm form={item.form} /></td>
                <td className="py-2 px-2 tabular-nums text-[var(--text2)]" title="Where this team picked in its conference draft">{item.draft != null ? `#${item.draft}` : '—'}</td>
                <td className="py-2 px-2 tabular-nums font-semibold" title="Roster moves this season: waiver claims, free-agent adds, drops and trades. A drop and an add in the same week count as one move">{item.moves ?? 0}</td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>}

      {/* Compact standings: one short row per team so the whole conference fits on screen.
          Tap a team for its roster; the full stat columns stay on the desktop table. */}
      <div className={`${compact ? '' : 'md:hidden'} text-sm`}>
        <div className={`${MOBILE_STANDINGS_GRID} bg-[var(--surface2)] border-b border-[var(--border)] py-2 text-[11px] uppercase font-semibold text-[var(--text2)]`}>
          {[['#', 'rank'], [nameDisplayMode === 'teams' ? 'Team' : 'Manager', 'manager'], ...(usesLp() ? [['Record', 'overall', 'hidden sm:block'], [<Abbr term="LP" />, 'totalPts']] : [[<Abbr term="PF" />, 'pfTotal', 'hidden sm:block'], ['Record', 'overall']]), ['Playoff odds', 'playoffPct']].map(([label, key, extra = ''], i) => (
            <button key={key} type="button" onClick={() => handleSort(key)} className={`font-semibold uppercase ${extra} ${i >= 2 ? 'text-right' : 'text-left'} ${sortKey === key ? 'text-[var(--text)]' : ''}`}>
              {label}{sortKey === key && <span className="ml-0.5">{sortDir === 'desc' ? '▼' : '▲'}</span>}
            </button>
          ))}
        </div>
        <div className="divide-y divide-[var(--border)]/70">
        {sortedRows.map((item) => {
          const postseason = postseasonByManager.get(item.manager);
          const style = styleFor(item);
          return (
          <div key={item.manager} data-my-team={item.manager === myTeam ? 'true' : undefined} className={`${MOBILE_STANDINGS_GRID} py-2 border-l-2 ${style.border} ${item.manager === myTeam ? 'bg-[var(--accent)]/10' : ''} ${postseason?.seed <= playoffSpots() ? 'standings-playoff-team' : ''}`}
            title={postseason ? `#${postseason.seed} seed today` : undefined}>
            <span className="font-bold text-[var(--text2)] tabular-nums">{item.rank}</span>
            <div className="min-w-0">
              <div className="flex items-center gap-x-1.5 min-w-0">
                <TeamName manager={item.manager} conf={item.conf} highlightMe={false} className={`min-w-0 text-[13px] ${item.manager === myTeam ? 'font-extrabold' : 'font-semibold'}`} />
                {whole && <span className={`shrink-0 text-center text-[11px] font-bold px-1.5 rounded-full ${style.badge}`}>{item.conf}</span>}
              </div>
              <div className="flex items-center justify-between gap-x-1.5 min-w-0">
                <span className="truncate text-[11px] leading-tight text-[var(--muted)]">
                  {compactSecondary(item.manager, item.conf)}
                  <span title="Roster moves this season">{item.moves ?? 0} moves</span>
                </span>
                <span className="shrink-0"><PrizeBadges inline prizes={prizeBadges?.[`${item.conf}:${item.manager}`]} /></span>
              </div>
            </div>
            <span className="hidden sm:block text-right tabular-nums font-semibold text-[var(--text2)]">{usesLp() ? item.overallRecord : item.pf.toFixed(0)}</span>
            <span className={`text-right font-extrabold tabular-nums ${style.text}`}>{usesLp() ? item.totalPts.toFixed(1) : item.overallRecord}</span>
            <PlayoffOddsCell item={item} compact />
          </div>
          );
        })}
        </div>
      </div>
    </div>
  );
}

// Shared logic for both intra/cross-conference matchup info: figures out the Final/Live/Projected
// state for a matchup and (when live/projected) blends real per-player stats with projections.
function buildMatchupInfo({
  manager, opponent, week, latestCompletedWeek,
  myConfSeason, oppConfSeason, myConfData, oppConfData, myStats, oppStats, weekProjections,
  playersDB, byTeamWeek
}) {
  const realMy = myConfSeason.scoreByWeek[week]?.[manager] || 0;
  const realOpp = oppConfSeason.scoreByWeek[week]?.[opponent] || 0;
  const isFinal = week <= latestCompletedWeek;
  const isLive = !isFinal && (realMy > 0 || realOpp > 0);
  const myHasData = !!(myStats && myStats.gamesPlayed > 0);
  const oppHasData = !!(oppStats && oppStats.gamesPlayed > 0);
  const myFallbackField = scoringFieldFor(myConfData.receptionPoints || 0);
  const oppFallbackField = scoringFieldFor(oppConfData.receptionPoints || 0);
  const mySnapshot = myConfSeason.rosterSnapshotByWeek[week]?.[manager];
  const oppSnapshot = oppConfSeason.rosterSnapshotByWeek[week]?.[opponent];

  const myRoster = myConfData.rosters.find(r => r.manager === manager);
  const oppRoster = oppConfData.rosters.find(r => r.manager === opponent);
  const gameContext = { playersDB, byTeamWeek, week };
  const myBlended = computeBlendedRosterScore(mySnapshot, weekProjections, myConfData.scoringSettings, myFallbackField, gameContext);
  const oppBlended = computeBlendedRosterScore(oppSnapshot, weekProjections, oppConfData.scoringSettings, oppFallbackField, gameContext);
  const myProjected = myBlended?.total ?? computeRosterProjection(myRoster, weekProjections, myConfData.scoringSettings, myFallbackField);
  const oppProjected = oppBlended?.total ?? computeRosterProjection(oppRoster, weekProjections, oppConfData.scoringSettings, oppFallbackField);
  // Bench/IR player ids for the expanded roster comparison view -- sourced from each manager's
  // CURRENT roster (Sleeper's per-week matchup payload only ever includes starters, not bench), so
  // this is an approximation of "who was benched/on IR" for past weeks rather than a historical
  // fact, same caveat as elsewhere in the app that leans on the live roster for weekly context.
  const myIrIds = myRoster?.reserve || [];
  const oppIrIds = oppRoster?.reserve || [];
  const myBenchIds = (myRoster?.players || []).filter(id => !(mySnapshot?.starters || []).includes(id) && !myIrIds.includes(id));
  const oppBenchIds = (oppRoster?.players || []).filter(id => !(oppSnapshot?.starters || []).includes(id) && !oppIrIds.includes(id));

  let myFinalScore, oppFinalScore, myWinPct, winPctIsRough;
  if (isFinal) {
    myFinalScore = realMy;
    oppFinalScore = realOpp;
    myWinPct = null;
    winPctIsRough = false;
  } else if (isLive) {
    // Live: show the blended projected-final, and shrink win-prob variance by how much of each
    // roster's points are already "locked in" real stats -- our own approximation, not Sleeper's
    // (undisclosed/unverifiable) formula.
    myFinalScore = myProjected;
    oppFinalScore = oppProjected;
    const myLocked = myBlended?.lockedFraction ?? 0;
    const oppLocked = oppBlended?.lockedFraction ?? 0;
    if (myHasData && oppHasData) {
      const myStd = myStats.std * Math.sqrt(Math.max(1 - myLocked, 0.05));
      const oppStd = oppStats.std * Math.sqrt(Math.max(1 - oppLocked, 0.05));
      myWinPct = winProbability(myFinalScore ?? myStats.mean, myStd, oppFinalScore ?? oppStats.mean, oppStd);
      winPctIsRough = true;
    } else {
      myWinPct = roughWinProbability(myFinalScore, oppFinalScore);
      winPctIsRough = true;
    }
  } else {
    // Pregame team projections must stay anchored to Sleeper's weekly player projection feed.
    // Historical scoring averages are useful context for variance/odds, but substituting them as
    // the displayed "Proj" total made Matchups disagree with the canonical This Week total.
    myFinalScore = myProjected;
    oppFinalScore = oppProjected;
    myWinPct = roughWinProbability(myProjected, oppProjected);
    winPctIsRough = myWinPct !== null;
  }

  return {
    opponent,
    myScore: myFinalScore,
    oppScore: oppFinalScore,
    myLiveScore: isLive ? realMy : null,
    oppLiveScore: isLive ? realOpp : null,
    isFinal,
    isLive,
    myWinPct,
    winPctIsRough,
    myHasData: myHasData || myProjected != null, oppHasData: oppHasData || oppProjected != null,
    myProjected, oppProjected,
    mySnapshot, oppSnapshot,
    myBenchIds, oppBenchIds, myIrIds, oppIrIds,
    myScoringSettings: myConfData.scoringSettings, myFallbackField,
    oppScoringSettings: oppConfData.scoringSettings, oppFallbackField
  };
}

function getIntraInfo(manager, season, stats, week, confData, weekProjections, latestCompletedWeek, playersDB, byTeamWeek) {
  const pair = (season.scheduleByWeek[week] || []).find(([a, b]) => a === manager || b === manager);
  if (!pair) return null;
  const opponent = pair[0] === manager ? pair[1] : pair[0];
  return buildMatchupInfo({
    manager, opponent, week, latestCompletedWeek,
    myConfSeason: season, oppConfSeason: season, myConfData: confData, oppConfData: confData,
    myStats: stats[manager], oppStats: stats[opponent], weekProjections, playersDB, byTeamWeek
  });
}

function getInterInfo(manager, myConf, weekCrossPairs, afcSeason, nfcSeason, allStats, week, afcData, nfcData, weekProjections, latestCompletedWeek, playersDB, byTeamWeek) {
  const pair = weekCrossPairs.find(m => m.afcTeam === manager || m.nfcTeam === manager);
  if (!pair) return null;
  const opponent = pair.afcTeam === manager ? pair.nfcTeam : pair.afcTeam;
  const oppConf = myConf === "AFC" ? "NFC" : "AFC";
  const myConfSeason = myConf === "AFC" ? afcSeason : nfcSeason;
  const oppConfSeason = oppConf === "AFC" ? afcSeason : nfcSeason;
  const myConfData = myConf === "AFC" ? afcData : nfcData;
  const oppConfData = oppConf === "AFC" ? afcData : nfcData;
  return {
    oppConf,
    ...buildMatchupInfo({
      manager, opponent, week, latestCompletedWeek,
      myConfSeason, oppConfSeason, myConfData, oppConfData,
      myStats: allStats[manager], oppStats: allStats[opponent], weekProjections, playersDB, byTeamWeek
    })
  };
}

// Best known score for a team this week -- uses the SAME per-player blended real+projected total
// as the matchup pills (computeBlendedRosterScore), so the "Week Total Points" figure here always
// matches what the individual matchup cards add up to. The separate pregame value remains the
// league-scored starter total before real game results factor in, for the weekly chart's baseline.
function estimateTeamScore(manager, confData, season, week, weekProjections, latestCompletedWeek, playersDB, byTeamWeek, frozenPlayerProjections = null) {
  const isFinal = week <= latestCompletedWeek;
  const fallbackField = scoringFieldFor(confData.receptionPoints || 0);
  const snapshot = season.rosterSnapshotByWeek[week]?.[manager];
  const roster = confData.rosters.find(r => r.manager === manager);
  // Prefer that week's actual starter snapshot whenever it exists. That preserves the lineup
  // that generated the live/final score instead of substituting today's roster for a past week.
  const pregame = computeRosterProjection(snapshot || roster, weekProjections, confData.scoringSettings, fallbackField, frozenPlayerProjections);
  if (isFinal) return { value: season.scoreByWeek[week]?.[manager] || 0, pregame, isFinal: true };
  const blended = computeBlendedRosterScore(
    snapshot, weekProjections, confData.scoringSettings, fallbackField,
    { playersDB, byTeamWeek, week }
  );
  if (blended) return { value: blended.total, pregame, isFinal: false };
  return { value: pregame, pregame, isFinal: false };
}

// Merge one freshly fetched Sleeper matchup week into the existing season object. This lets the
// live refresh update real team/player points without re-downloading all 14 weeks every minute.
function mergeMatchupWeek(previous, week, pairs) {
  if (!Array.isArray(pairs) || pairs.length === 0) return previous;
  const scores = {};
  const schedule = [];
  const snapshots = {};
  pairs.forEach(([a, b]) => {
    scores[a.manager] = a.points;
    scores[b.manager] = b.points;
    schedule.push([a.manager, b.manager]);
    snapshots[a.manager] = { starters: a.starters, startersPoints: a.startersPoints, playersPoints: a.playersPoints };
    snapshots[b.manager] = { starters: b.starters, startersPoints: b.startersPoints, playersPoints: b.playersPoints };
  });
  return {
    ...previous,
    scoreByWeek: { ...previous.scoreByWeek, [week]: scores },
    scheduleByWeek: { ...previous.scheduleByWeek, [week]: schedule },
    rosterSnapshotByWeek: { ...previous.rosterSnapshotByWeek, [week]: snapshots }
  };
}

const VALID_TABS = new Set(["currentWeek", "standings", "matchups", "stats", "playoffs", "myseason", "summary", "players", "teams", "charter"]);
// Old bookmarked hashes keep landing somewhere sensible after the navigation consolidation.
const LEGACY_TAB_PARENTS = {
  // The old "who are you?" landing page is gone; the header picker replaced it.
  home: "standings",
  // Graphs and trends live on the League's Stats page.
  graphs: "stats",
  trends: "stats",
  grid: "matchups",
  season: "matchups",
  league: "players",
  activity: "players",
  news: "currentWeek"
};

// The hash can carry a "?week=N" suffix (e.g. "#matchups?week=3") so a shared link -- see
// WeeklyScoresBarChart's "Copy Link" -- lands directly on the right week, not just the right tab.
function tabFromHash() {
  const id = window.location.hash.slice(1).split('?')[0];
  return VALID_TABS.has(id) ? id : (LEGACY_TAB_PARENTS[id] || null);
}
function rawTabFromHash() {
  return window.location.hash.slice(1).split('?')[0];
}
function weekFromHash() {
  const query = window.location.hash.slice(1).split('?')[1];
  const week = query ? Number(new URLSearchParams(query).get('week')) : null;
  return Number.isInteger(week) && week >= 1 && week <= LAST_WEEK ? week : null;
}

export default function App() {
  const [afcLeagueId, setAfcLeagueId] = useState(() => localStorage.getItem('lenzone_afc_league_id') || AFC_LEAGUE_ID);
  const [nfcLeagueId, setNfcLeagueId] = useState(() => localStorage.getItem('lenzone_nfc_league_id') ?? NFC_LEAGUE_ID);
  // Someone viewing their own Sleeper league(s) instead of LENZONE's. With only one league there is no
  // second conference: no cross-conference games, and everything runs off the first league alone.
  const customLeague = afcLeagueId.trim() !== AFC_LEAGUE_ID || nfcLeagueId.trim() !== NFC_LEAGUE_ID;
  const singleLeague = !nfcLeagueId.trim();
  // Deep-linkable: the current tab lives in the URL hash (shareable/bookmarkable, and survives a
  // reload) rather than only in memory. A bare visit to the root URL (no hash at all) always opens
  // Playoffs; Home (the team picker) is one tap away on the header logo.
  const [activeTab, setActiveTabState] = useState(() => tabFromHash() || "playoffs");
  // Standings, Scoreboard, Stats and Rosters & Moves are one scrolling League page; each keeps its
  // own link (#standings, #matchups, #stats, #players), which scrolls to that section.
  const isLeaguePage = LEAGUE_PAGES.some(([id]) => id === activeTab);
  const setActiveTab = (id) => {
    setActiveTabState(id);
    window.history.pushState(null, '', `#${id}`);
  };
  // Switching tabs always lands at the top of the new page, never wherever the previous tab
  // happened to be scrolled to.
  useEffect(() => { window.scrollTo(0, 0); }, [activeTab]);
  // Playoffs is its own tab (#playoffs); League (#players) is reached from Standings.
  const [standingsScope, setStandingsScope] = useState(() => {
    try { return localStorage.getItem('lenzone_standings_scope') === 'league' ? 'league' : 'conference'; } catch { return 'conference'; }
  });
  const pendingStandingsScroll = useRef(null);
  useEffect(() => {
    const target = pendingStandingsScroll.current;
    if (!target) return;
    pendingStandingsScroll.current = null;
    document.querySelector(`[data-standings-anchor="${target}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [standingsScope]);
  const chooseStandingsScope = (scope, target) => {
    if (scope === standingsScope) return;
    pendingStandingsScroll.current = target;
    setStandingsScope(scope);
    try { localStorage.setItem('lenzone_standings_scope', scope); } catch { /* per-viewer convenience only */ }
  };
  // By-conference standings: AFC and NFC side by side as compact tables, or the full stat tables.
  const [standingsDetail, setStandingsDetail] = useState(() => {
    try { return localStorage.getItem('lenzone_standings_detail') === 'full' ? 'full' : 'compact'; } catch { return 'compact'; }
  });
  const chooseStandingsDetail = (detail) => {
    setStandingsDetail(detail);
    try { localStorage.setItem('lenzone_standings_detail', detail); } catch { /* per-viewer convenience only */ }
  };
  // Below lg only one conference shows at a time; null means "your conference" (AFC if none).
  const [standingsConfPick, setStandingsConfPick] = useState(null);
  const [showStandingsRules, setShowStandingsRules] = useState(false);
  // Back/forward browser navigation updates the page.
  useEffect(() => {
    const handler = () => {
      const id = tabFromHash();
      if (id) setActiveTabState(id);
    };
    window.addEventListener('popstate', handler);
    return () => window.removeEventListener('popstate', handler);
  }, []);
  // Deliberately resets to fantasy-team names on every fresh page load. The toggle is a viewing
  // preference for the current visit, not a sticky setting that can surprise someone next time.
  const [nameDisplayMode, setNameDisplayMode] = useState('teams');
  const [selectedWeek, setSelectedWeek] = useState(() => weekFromHash() || 1);
  // Week stepper pick: also keeps "?week=N" in the hash on the weekly pages so the link stays shareable.
  const chooseWeek = (w) => {
    setSelectedWeek(w);
    const id = rawTabFromHash();
    if (id === 'matchups' || id === 'currentWeek') window.history.replaceState(null, '', `#${id}?week=${w}`);
  };
  const weekSwipe = useWeekSwipe(
    () => selectedWeek > 1 && chooseWeek(selectedWeek - 1),
    () => selectedWeek < LAST_WEEK && chooseWeek(selectedWeek + 1)
  );
  // Per-week, per-conference player projections. Unstarted players keep refreshing with Sleeper;
  // their individual number locks once their own NFL game has begun.
  const [pregamePlayerSnapshots, setPregamePlayerSnapshots] = useState({});
  // A shared "Copy Link" URL (see WeeklyScoresBarChart) carries the week in the hash too --
  // back/forward navigation should honor it the same way it already does for the tab.
  useEffect(() => {
    const handler = () => {
      const w = weekFromHash();
      if (w) setSelectedWeek(w);
    };
    window.addEventListener('popstate', handler);
    return () => window.removeEventListener('popstate', handler);
  }, []);
  const [myTeamManager, setMyTeamManager] = useState(() => localStorage.getItem('lenzone_my_team') || null);
  // Starts true (not false) -- the very first render happens BEFORE loadData's effect has even
  // fired, so a reload landing directly on a deep tab (via a bookmarked #hash URL) would otherwise
  // render that tab's real content against still-empty afcData/nfcData for one frame. Tracked
  // separately from the general `loading` flag below (which also flips true on every later
  // re-fetch) via hasLoadedOnce -- only the FIRST load should gate the page; a background refresh
  // afterward shouldn't blank an already-showing tab.
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

  const [isAdmin, setIsAdmin] = useState(() => localStorage.getItem('lenzone_admin') === 'true');
  // A deep link to the admin-only broadcast tab from a non-admin session lands on Standings instead of a blank page.
  useEffect(() => { if ((activeTab === "teams" && !isAdmin)) setActiveTab("standings"); }, [activeTab, isAdmin]);
  // Keeps the URL in sync even on first load (so the address bar always reflects real state,
  // ready to copy/share/bookmark).
  useEffect(() => {
    if (!window.location.hash) window.history.replaceState(null, '', `#${activeTab}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [showLoginModal, setShowLoginModal] = useState(false);

  const [charterText, setCharterText] = useState(() => localStorage.getItem('lenzone_charter') || DEFAULT_CHARTER);
  const [charterDraft, setCharterDraft] = useState(charterText);

  const [broadcastCopyState, setBroadcastCopyState] = useState('idle');

  const [afcData, setAfcData] = useState({ name: "AFC Conference", rosters: [], rosterIdMap: {} });
  const [nfcData, setNfcData] = useState({ name: "NFC Conference", rosters: [], rosterIdMap: {} });
  // Playoff format: LENZONE's (top 5 by LP + PF wild card) for LENZONE; for someone's own league, its
  // own number of playoff teams by record, with the PF wild card off unless they turn it on.
  const [customWildcard, setCustomWildcard] = useState(() => localStorage.getItem('lenzone_custom_wildcard') === 'true');
  const toggleCustomWildcard = () => setCustomWildcard(v => { localStorage.setItem('lenzone_custom_wildcard', String(!v)); return !v; });
  // Playoff spots: the league's own Sleeper setting unless the viewer picks another number (saved
  // per league on this device).
  const playoffSpotsKey = `lenzone_custom_playoff_teams:${afcLeagueId.trim()}`;
  const [playoffSpotsPick, setPlayoffSpotsPick] = useState(() => Number(localStorage.getItem(playoffSpotsKey)) || null);
  useEffect(() => { setPlayoffSpotsPick(Number(localStorage.getItem(playoffSpotsKey)) || null); }, [playoffSpotsKey]);
  const choosePlayoffSpots = n => {
    setPlayoffSpotsPick(n);
    if (n) localStorage.setItem(playoffSpotsKey, String(n)); else localStorage.removeItem(playoffSpotsKey);
  };
  const leagueTeamCount = afcData.rosters.length || 12;
  const sleeperPlayoffTeams = afcData.playoffTeams || 6;
  const customPlayoffTeams = Math.min(leagueTeamCount, playoffSpotsPick || sleeperPlayoffTeams);
  setPlayoffFormat(customLeague ? formatFor(customPlayoffTeams, customWildcard) : LENZONE_FORMAT);
  const playoffFormatKey = formatKey();

  // Easter egg: picking ANY team plays a random clip from the shared public/sounds/generic/ pool,
  // plus a confetti burst.
  const [teamBurst, setTeamBurst] = useState(null);
  // Sounds and fun animations are both off unless someone turns them on in settings.
  const [soundMuted, setSoundMuted] = useState(() => { try { return localStorage.getItem('lenzone_sound_muted') !== 'false'; } catch { return true; } });
  // "Fun animations" (dancing stickmen + grabbable football). On by default; settings menu toggle.
  const [funEnabled, setFunEnabled] = useState(() => {
    try { return localStorage.getItem('lenzone_fun_enabled') === 'true'; } catch { return false; }
  });
  const toggleFunEnabled = () => {
    setFunEnabled(prev => {
      const next = !prev;
      try { localStorage.setItem('lenzone_fun_enabled', String(next)); } catch {}
      return next;
    });
  };
  const toggleSoundMuted = () => {
    setSoundMuted(prev => {
      const next = !prev;
      localStorage.setItem('lenzone_sound_muted', String(next));
      // Muting only used to block FUTURE plays -- anything already mid-playback when you hit mute
      // just kept going to the end of its clip. Stop those immediately too.
      if (next) activeAudiosRef.current.forEach(a => a.pause());
      return next;
    });
  };
  // Holds every currently-playing easter-egg Audio element -- doubles as (a) what keeps each one
  // alive against GC (a bare `new Audio(url).play()` with no reference anywhere can get reclaimed
  // mid-load before playback starts, silently dropping the sound) and (b) the list rebalanceVolumes
  // ducks when more than one clip overlaps, so picking teams in quick succession doesn't stack their
  // volumes on top of each other.
  const activeAudiosRef = useRef([]);
  const headerRowRef = useRef(null);
  const BASE_SOUND_VOLUME = 0.6; // 40% quieter than the source clip -- a light touch, not a jump-scare
  const rebalanceVolumes = () => {
    const n = activeAudiosRef.current.length;
    const level = n > 0 ? BASE_SOUND_VOLUME / n : BASE_SOUND_VOLUME;
    activeAudiosRef.current.forEach(a => { a.volume = level; });
  };
  // Resolving is async (a HEAD check for that manager's exclusive file) -- fine to fire and forget,
  // it just plays whenever the check resolves a moment later.
  const playTeamSound = (manager) => {
    if (soundMuted) return;
    resolveEasterEggSoundUrl(manager).then((soundUrl) => {
      if (!soundUrl || soundMuted) return;
      try {
        const audio = new Audio(soundUrl);
        activeAudiosRef.current.push(audio);
        rebalanceVolumes();
        audio.addEventListener('ended', () => {
          activeAudiosRef.current = activeAudiosRef.current.filter(a => a !== audio);
          rebalanceVolumes();
        });
        audio.play().catch(() => {});
      } catch {}
    });
  };
  const triggerTeamEasterEgg = (manager) => {
    setTeamBurst({ nonce: Date.now() });
    playTeamSound(manager);
  };
  const [afcSeason, setAfcSeason] = useState({ scoreByWeek: {}, scheduleByWeek: {}, rosterSnapshotByWeek: {}, latestCompletedWeek: 0 });
  const [nfcSeason, setNfcSeason] = useState({ scoreByWeek: {}, scheduleByWeek: {}, rosterSnapshotByWeek: {}, latestCompletedWeek: 0 });
  const [afcPostseason, setAfcPostseason] = useState({});
  const [nfcPostseason, setNfcPostseason] = useState({});

  const [playersDB, setPlayersDB] = useState({});
  const [playersLoading, setPlayersLoading] = useState(true);

  const [afcTransactions, setAfcTransactions] = useState([]);
  const [nfcTransactions, setNfcTransactions] = useState([]);
  const [transactionsLoading, setTransactionsLoading] = useState(true);

  const [afcDraft, setAfcDraft] = useState({ picks: [], rounds: 0 });
  const [nfcDraft, setNfcDraft] = useState({ picks: [], rounds: 0 });
  const [draftLoading, setDraftLoading] = useState(true);

  const [weekProjectionsByWeek, setWeekProjectionsByWeek] = useState({});

  // Sleeper's own current-week signal: it only advances once a week's games are fully done, so
  // (week - 1) is the latest FULLY COMPLETED week -- the freeze point for standings/records/odds.
  const [rawNflState, setNflState] = useState({ week: 1, seasonType: null });
  // The real NFL schedule, refreshed every few minutes so the week can roll over the moment the last
  // game ends (Monday night) instead of waiting for Sleeper to advance its week on Tuesday.
  const [nflSchedule, setNflSchedule] = useState({ byTeamWeek: {}, games: [] });
  useEffect(() => {
    let cancelled = false;
    const refresh = () => fetchNflSchedule(SEASON_YEAR).then(res => { if (!cancelled) setNflSchedule(res); });
    refresh();
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, 5 * 60 * 1000);
    return () => { cancelled = true; clearInterval(timer); };
  }, []);
  const effectiveWeek = effectiveNflWeek(rawNflState.week, nflSchedule.games, LAST_WEEK);
  const weekAdvancedEarly = effectiveWeek > (rawNflState.week || 1);
  const nflState = useMemo(() => ({ ...rawNflState, week: effectiveWeek }), [rawNflState, effectiveWeek]);
  const latestCompletedWeek = Math.max(0, Math.min(SEASON_WEEKS, (nflState.week || 1) - 1));
  const currentSleeperWeek = sleeperCurrentWeek(nflState.week, LAST_WEEK);
  const defaultSelectedWeek = defaultBrowseWeek(nflState.week, LAST_WEEK, new Date(), weekAdvancedEarly);
  const isPlayoffWeek = selectedWeek > SEASON_WEEKS;

  // The weekly pages are actions, not just tab labels: they reset to the useful default
  // week instead of preserving an older week the viewer browsed. On Tuesdays that is the just-
  // completed week; Sleeper's newer week remains the official current-week ID everywhere else.
  const navigateToTab = (id) => {
    if (LEGACY_TAB_PARENTS[id]) id = LEGACY_TAB_PARENTS[id];
    if (id === 'currentWeek' || id === 'matchups' || id === 'teams') {
      setSelectedWeek(defaultSelectedWeek);
      setActiveTabState(id);
      window.history.pushState(null, '', `#${id}?week=${defaultSelectedWeek}`);
      return;
    }
    setActiveTab(id);
  };

  // The weekly views default to Sleeper's current week, except on Tuesday when recap work defaults
  // to the just-completed week. Only does this ONCE (the ref guard), so it
  // doesn't yank the viewer back to the current week if they've already navigated to a different
  // one and this effect re-fires from an unrelated nflState update (e.g. a background refresh).
  // A week deep-linked via the URL hash (see weekFromHash/"Copy Link") wins over the "default to
  // the normal day-aware behavior below -- seeding the guard ref as already-fired skips it
  // entirely instead of yanking a shared link back to whatever week it happens to be right now.
  const didSetInitialWeek = useRef(weekFromHash() != null);
  // Waits for the first real load -- the initial placeholder nflState ({ week: 1 }) used to lock
  // the guard on Week 1 before Sleeper's actual current week arrived.
  useEffect(() => {
    if (didSetInitialWeek.current || !hasLoadedOnce || !nflState.week) return;
    didSetInitialWeek.current = true;
    setSelectedWeek(defaultBrowseWeek(nflState.week, LAST_WEEK, new Date(), weekAdvancedEarly));
  }, [nflState.week, hasLoadedOnce, weekAdvancedEarly]);
  // Only Scoreboard and Match have playoff weeks; every other page that shares the week stays in the regular season.
  useEffect(() => {
    if (selectedWeek > SEASON_WEEKS && !isLeaguePage && activeTab !== 'currentWeek') setSelectedWeek(SEASON_WEEKS);
  }, [selectedWeek, activeTab, isLeaguePage]);
  // Opening one of the League links scrolls to its section (Standings is the top of the page).
  useEffect(() => {
    if (!isLeaguePage) return;
    requestAnimationFrame(() => {
      if (activeTab === 'standings') window.scrollTo({ top: 0 });
      else document.getElementById(`league-${activeTab}`)?.scrollIntoView({ block: 'start' });
    });
  }, [activeTab, isLeaguePage]);

  // Sleeper failures used to be swallowed silently (empty tabs, no explanation). Track them so a
  // visible banner can say so and offer a retry, plus a "last updated" time.
  const [loadError, setLoadError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const loadData = async () => {
    setLoading(true);
    const [afcRes, nfcRes, stateRes] = await Promise.all([
      fetchSleeperLeague(afcLeagueId),
      fetchSleeperLeague(nfcLeagueId),
      fetchNflState()
    ]);
    if (afcRes) setAfcData(afcRes);
    if (nfcRes) setNfcData(nfcRes);
    else if (singleLeague) setNfcData(EMPTY_SECOND_LEAGUE);
    setNflState(stateRes);
    setLoadError(!afcRes || (!singleLeague && !nfcRes));
    if (afcRes && (nfcRes || singleLeague)) setLastUpdated(new Date());
    setLoading(false);
    setHasLoadedOnce(true);
  };

  useEffect(() => {
    loadData();
  }, [afcLeagueId, nfcLeagueId]);

  // Gated on a populated rosterIdMap so we never fetch (and briefly render) placeholder "Roster N"
  // names before fetchSleeperLeague has resolved -- each league's season data loads independently.
  useEffect(() => {
    if (Object.keys(afcData.rosterIdMap).length === 0) return;
    fetchFullSeasonData(afcLeagueId, afcData.rosterIdMap, SEASON_WEEKS).then(setAfcSeason);
  }, [afcLeagueId, afcData.rosterIdMap, effectiveWeek]);

  useEffect(() => {
    if (Object.keys(nfcData.rosterIdMap).length === 0) return;
    fetchFullSeasonData(nfcLeagueId, nfcData.rosterIdMap, SEASON_WEEKS).then(setNfcSeason);
  }, [nfcLeagueId, nfcData.rosterIdMap, effectiveWeek]);

  // LENZONE's custom standings decide the playoff field, then the commissioners manually enter
  // those pairings in Sleeper. While the bracket view is open inside Standings, pull Weeks 15-17 so it becomes a
  // live scoreboard after that handoff without mixing postseason scores into regular-season PF.
  // The Scoreboard and Match pull the same Weeks 15-17 while a playoff week is selected.
  useEffect(() => {
    if (activeTab !== 'playoffs' && !(isPlayoffWeek && (isLeaguePage || activeTab === 'currentWeek'))) return;
    const hasAfcMap = Object.keys(afcData.rosterIdMap).length > 0;
    const hasNfcMap = Object.keys(nfcData.rosterIdMap).length > 0;
    if (!hasAfcMap || !hasNfcMap) return;
    let cancelled = false;
    const refreshPostseason = async () => {
      const [afcWeeks, nfcWeeks] = await Promise.all([
        Promise.all(PLAYOFF_WEEKS.map(async week => [week, await fetchWeekMatchups(afcLeagueId, week, afcData.rosterIdMap)])),
        Promise.all(PLAYOFF_WEEKS.map(async week => [week, await fetchWeekMatchups(nfcLeagueId, week, nfcData.rosterIdMap)]))
      ]);
      if (cancelled) return;
      setAfcPostseason(Object.fromEntries(afcWeeks));
      setNfcPostseason(Object.fromEntries(nfcWeeks));
    };
    const stopPolling = startPolling(refreshPostseason, 60 * 1000);
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [activeTab, isLeaguePage, isPlayoffWeek, afcLeagueId, nfcLeagueId, afcData.rosterIdMap, nfcData.rosterIdMap]);

  useEffect(() => {
    fetchPlayersDB().then(db => { setPlayersDB(db); setPlayersLoading(false); });
  }, []);

  useEffect(() => {
    setTransactionsLoading(true);
    Promise.all([
      fetchSeasonTransactions(afcLeagueId, 18),
      fetchSeasonTransactions(nfcLeagueId, 18)
    ]).then(([afcT, nfcT]) => {
      setAfcTransactions(afcT);
      setNfcTransactions(nfcT);
      setTransactionsLoading(false);
    });
  }, [afcLeagueId, nfcLeagueId]);

  // Keep the activity crawl current without repeatedly downloading every week of transaction
  // history. The full season loads once above; only Sleeper's current week is refreshed here.
  useEffect(() => {
    const currentWeek = Math.min(18, Math.max(1, nflState.week || 1));
    let cancelled = false;
    const mergeTransactions = (previous, latest) => {
      const merged = new Map((previous || []).map(transaction => [transaction.transaction_id, transaction]));
      (latest || []).forEach(transaction => merged.set(transaction.transaction_id, transaction));
      return [...merged.values()];
    };
    const refreshCurrentActivity = async () => {
      const [afcLatest, nfcLatest] = await Promise.all([
        fetchWeekTransactions(afcLeagueId, currentWeek),
        fetchWeekTransactions(nfcLeagueId, currentWeek)
      ]);
      if (cancelled) return;
      setAfcTransactions(previous => mergeTransactions(previous, afcLatest));
      setNfcTransactions(previous => mergeTransactions(previous, nfcLatest));
    };
    const stopPolling = startPolling(refreshCurrentActivity, 2 * 60 * 1000);
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [afcLeagueId, nfcLeagueId, nflState.week]);

  useEffect(() => {
    setDraftLoading(true);
    Promise.all([
      fetchDraftPicks(afcLeagueId),
      fetchDraftPicks(nfcLeagueId)
    ]).then(([afcD, nfcD]) => {
      setAfcDraft(afcD);
      setNfcDraft(nfcD);
      setDraftLoading(false);
    });
  }, [afcLeagueId, nfcLeagueId]);

  // Real per-week fantasy projections (RotoWire, via Sleeper) for the WHOLE season -- powers the
  // matchup/roster views and the player modal's full-season weekly table.
  useEffect(() => {
    fetchAllWeekProjections(SEASON_YEAR, LAST_PROJECTED_WEEK).then(setWeekProjectionsByWeek); // through the fantasy playoffs, for trade grades
  }, []);
  // Sleeper can revise projections and live scores throughout the week. Refresh the selected
  // week's projection feed AND both leagues' matchup payloads together so every player/team Proj
  // surface is rebuilt from the same current Sleeper snapshot.
  useEffect(() => {
    let cancelled = false;
    const refreshSelectedWeek = async () => {
      const hasAfcMap = Object.keys(afcData.rosterIdMap).length > 0;
      const hasNfcMap = Object.keys(nfcData.rosterIdMap).length > 0;
      // Postseason matchups are kept apart (afcPostseason/nfcPostseason) so they never reach regular-season PF or standings.
      const [latestProjections, afcPairs, nfcPairs] = await Promise.all([
        fetchWeekProjections(SEASON_YEAR, selectedWeek),
        hasAfcMap && selectedWeek <= SEASON_WEEKS ? fetchWeekMatchups(afcLeagueId, selectedWeek, afcData.rosterIdMap) : Promise.resolve(null),
        hasNfcMap && selectedWeek <= SEASON_WEEKS ? fetchWeekMatchups(nfcLeagueId, selectedWeek, nfcData.rosterIdMap) : Promise.resolve(null)
      ]);
      if (cancelled) return;
      if (Object.keys(latestProjections).length > 0) {
        setWeekProjectionsByWeek(previous => ({ ...previous, [selectedWeek]: latestProjections }));
      }
      if (afcPairs?.length) setAfcSeason(previous => mergeMatchupWeek(previous, selectedWeek, afcPairs));
      if (nfcPairs?.length) setNfcSeason(previous => mergeMatchupWeek(previous, selectedWeek, nfcPairs));
    };
    const stopPolling = startPolling(refreshSelectedWeek, 60 * 1000);
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [selectedWeek, afcLeagueId, nfcLeagueId, afcData.rosterIdMap, nfcData.rosterIdMap]);
  const weekProjections = weekProjectionsByWeek[selectedWeek] || EMPTY_OBJECT;

  // Real NFL schedule (which teams play, the date, and real game status) -- powers the "game day"
  // indicator on rosters/players and the Home tab's This Week's Games panel.
  // Real weekly box-score stats for the My Season stat grid. Large, so only fetched once someone
  // opens that tab, and again only when another week completes.
  const [seasonStats, setSeasonStats] = useState({ throughWeek: 0, byWeek: {}, keySig: '' });
  // The stat keys the league actually scores (non-zero weights), so every scored stat is kept.
  const scoredStatKeys = [...new Set([afcData?.scoringSettings, nfcData?.scoringSettings]
    .flatMap(s => Object.entries(s || {}).filter(([, v]) => Number(v) !== 0).map(([k]) => k)))].sort();
  const scoredKeySig = scoredStatKeys.join(',');
  useEffect(() => {
    // Also needed by the League page's draft board (season points per pick).
    if ((activeTab !== 'myseason' && !isLeaguePage) || latestCompletedWeek < 1 || !scoredKeySig || (seasonStats.throughWeek === latestCompletedWeek && seasonStats.keySig === scoredKeySig)) return;
    let cancelled = false;
    fetchSeasonStats(SEASON_YEAR, latestCompletedWeek, scoredKeySig.split(',')).then(byWeek => { if (!cancelled) setSeasonStats({ throughWeek: latestCompletedWeek, byWeek, keySig: scoredKeySig }); });
    return () => { cancelled = true; };
  }, [activeTab, isLeaguePage, latestCompletedWeek, seasonStats.throughWeek, seasonStats.keySig, scoredKeySig]);
  // Each player's total fantasy points this season under the league's own scoring (every game he
  // played, whether started, benched or unrostered), from Sleeper's weekly stats.
  const seasonStatsLoaded = seasonStats.throughWeek === latestCompletedWeek && seasonStats.keySig === scoredKeySig;
  const seasonPointsById = useMemo(() => {
    const scoring = afcData?.scoringSettings || nfcData?.scoringSettings;
    if (!seasonStatsLoaded || !scoring) return null;
    const totals = {};
    Object.values(seasonStats.byWeek).forEach(week => {
      Object.entries(week || {}).forEach(([id, stats]) => {
        const pts = computeCustomProjectedPoints(stats, scoring);
        if (pts != null) totals[id] = (totals[id] || 0) + pts;
      });
    });
    return totals;
  }, [seasonStatsLoaded, seasonStats.byWeek, afcData?.scoringSettings, nfcData?.scoringSettings]);

  // Real kickoff time + live status/clock for the currently viewed week, from ESPN's public
  // scoreboard (Sleeper's own schedule feed has no game clock). During games, refresh it on the
  // same one-minute cadence as Sleeper stats so the Sleeper-matched live projection curve moves.
  const [weekKickoffInfo, setWeekKickoffInfo] = useState({});
  useEffect(() => {
    let cancelled = false;
    const refreshKickoffInfo = async () => {
      const latest = await fetchWeekKickoffInfo(selectedWeek, SEASON_YEAR);
      if (!cancelled) setWeekKickoffInfo(latest);
    };
    const stopPolling = startPolling(refreshKickoffInfo, 60 * 1000);
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [selectedWeek]);

  // Real, live current NFL headlines (ESPN's own public news feed), refetched every 10 minutes.
  // "Your Player News" on My Week cross-references this against your roster, so a wider pull
  // gives that a real chance of finding a match.
  const [nflHeadlines, setNflHeadlines] = useState([]);
  const refreshHeadlines = () => fetchNflHeadlines(30).then(setNflHeadlines);
  useEffect(() => startPolling(refreshHeadlines, 10 * 60 * 1000), []);

  // Real per-player fantasy notes, league-wide, one request (see lib/espnApi.js
  // fetchNflPlayerNotes) -- cross-referenced against whichever roster is currently selected to
  // build "Your Player News" below.
  const [nflPlayerNotes, setNflPlayerNotes] = useState({});
  const refreshPlayerNotes = () => fetchNflPlayerNotes().then(setNflPlayerNotes);
  useEffect(() => startPolling(refreshPlayerNotes, 10 * 60 * 1000), []);

  const handleLeagueIdChange = (conf, value) => {
    if (conf === "AFC") {
      setAfcLeagueId(value);
      localStorage.setItem('lenzone_afc_league_id', value);
    } else {
      setNfcLeagueId(value);
      localStorage.setItem('lenzone_nfc_league_id', value);
    }
  };

  // Settings menu: view your own Sleeper league(s), or go back to LENZONE's. Clears the picked
  // "I am" team, since it belongs to the previous league.
  const applyLeagueIds = (first, second) => {
    setAfcLeagueId(first);
    setNfcLeagueId(second);
    localStorage.setItem('lenzone_afc_league_id', first);
    localStorage.setItem('lenzone_nfc_league_id', second);
    setActiveTab('standings');
  };
  const resetLeagueIds = () => {
    setAfcLeagueId(AFC_LEAGUE_ID);
    setNfcLeagueId(NFC_LEAGUE_ID);
    localStorage.removeItem('lenzone_afc_league_id');
    localStorage.removeItem('lenzone_nfc_league_id');
    setActiveTab('standings');
  };

  const handleLogout = () => {
    setIsAdmin(false);
    localStorage.removeItem('lenzone_admin');
  };

  const handleLoginSuccess = () => {
    setIsAdmin(true);
    localStorage.setItem('lenzone_admin', 'true');
    setShowLoginModal(false);
  };

  const saveCharter = () => {
    setCharterText(charterDraft);
    localStorage.setItem('lenzone_charter', charterDraft);
  };

  // LENZONE's own names stand in while its leagues load; someone else's league has no stand-ins, and a
  // single-league view has no second conference at all.
  const afcManagers = afcData.rosters.length > 0 ? afcData.rosters.map(r => r.manager) : (customLeague ? [] : AFC_DEFAULT);
  const nfcManagers = nfcData.rosters.length > 0 ? nfcData.rosters.map(r => r.manager) : (customLeague ? [] : NFC_DEFAULT);
  const myTeamConf = myTeamManager && afcManagers.includes(myTeamManager) ? "AFC" : myTeamManager && nfcManagers.includes(myTeamManager) ? "NFC" : null;
  const resolvedMyTeamManager = myTeamConf ? myTeamManager : null;
  const standingsConf = standingsConfPick || myTeamConf || "AFC";
  // Playoff mode: once the regular season is over, your conference's color becomes the site accent
  // (see the end of index.css).
  const inPlayoffs = latestCompletedWeek >= SEASON_WEEKS;
  useEffect(() => {
    if (inPlayoffs && myTeamConf) document.documentElement.setAttribute('data-playoffs', myTeamConf.toLowerCase());
    else document.documentElement.removeAttribute('data-playoffs');
  }, [inPlayoffs, myTeamConf]);

  // Sleeper team names can change while an older name remains in localStorage. Once both real
  // league rosters have loaded, discard a selection that no longer resolves instead of passing a
  // truthy manager with a null conference into matchup cards (which expect a valid CONF_STYLES
  // entry). The viewer can then choose the team's current name from the picker.
  useEffect(() => {
    const hasRealRosters = afcData.rosters.length > 0 && nfcData.rosters.length > 0;
    if (!hasRealRosters || !myTeamManager || myTeamConf) return;
    setMyTeamManager(null);
    localStorage.removeItem('lenzone_my_team');
  }, [afcData.rosters.length, nfcData.rosters.length, myTeamManager, myTeamConf]);

  // Jumping to a specific manager's matchup (e.g. from Home) must clear the conference filter to
  // ALL first -- otherwise, if that manager is in the conference NOT currently filtered to (a
  // cross-conference opponent while your own conference is selected), their matchup card is
  // filtered out of view entirely and the tab appears to do nothing.
  const goToMatchup = (manager, week) => {
    // Your own matchup is always pinned at the top of the Matchups tab now, so jumping to your
    // OWN card (e.g. "Full Matchups Tab ->" from Home/This Week) shouldn't also filter the full
    // list down to just you -- that filter is only useful when the click was actually pointing at
    // someone else (a trophy card, a grid cell, a matchup preview) that isn't shown up top already.
    if (week != null) setSelectedWeek(week);
    setActiveTab("matchups");
  };

  // "Just browsing": remember not to ask again on this device.
  const [isGuest, setIsGuest] = useState(() => { try { return localStorage.getItem('lenzone_guest') === '1'; } catch { return false; } });
  const continueAsGuest = () => {
    try { localStorage.setItem('lenzone_guest', '1'); } catch { /* per-viewer convenience only */ }
    setIsGuest(true);
  };
  const chooseMyTeam = (manager) => {
    setIsGuest(false);
    setMyTeamManager(manager);
    if (manager) localStorage.setItem('lenzone_my_team', manager);
    else localStorage.removeItem('lenzone_my_team');
    if (manager) triggerTeamEasterEgg(manager);
    try { localStorage.removeItem('lenzone_guest'); } catch { /* per-viewer convenience only */ }
    // Only the conference filter focuses on your own side -- the Matchups "Filter Manager" dropdown
    // resets to "All Managers" (never to your own team) every time "I am" changes, so a manual
    // filter pick from a PREVIOUS identity doesn't linger and quietly scope the matchup list to
    // someone you're no longer looking at things as.
    // Players > Player Search keeps its own internal filter state and doesn't otherwise know "I am"
    // changed -- remounting it (via a key tied to myTeamManager, see the Players tab render) is what
    // actually resets it back to All/All instead of leaving a stale manager/position filter behind.
  };

  // Standings/Matchups conference filter defaults to "ALL" and stays there regardless of which
  // "I am" team is picked -- it used to auto-narrow to your own conference the moment a team was
  // remembered, which meant the Matchups tab silently hid the other conference's matchups without
  // ever being asked to. The Matchups tab instead just orders your own conference's section first
  // (see myTeamConf-based ordering below) -- everyone's still shown unless the viewer manually
  // picks a conference from the filter themselves.

  const myTeamConfData = myTeamConf === "AFC" ? afcData : myTeamConf === "NFC" ? nfcData : null;
  const myTeamSeason = myTeamConf === "AFC" ? afcSeason : myTeamConf === "NFC" ? nfcSeason : null;
  const myTeamRoster = myTeamConfData?.rosters.find(r => r.manager === myTeamManager) || null;
  const myTeamFallbackField = myTeamConfData ? scoringFieldFor(myTeamConfData.receptionPoints || 0) : null;
  const myTeamPlayersPoints = myTeamSeason?.rosterSnapshotByWeek?.[selectedWeek]?.[myTeamManager]?.playersPoints;
  const myTeamNflTeams = useMemo(() => {
    if (!myTeamRoster) return new Set();
    const teams = new Set();
    (myTeamRoster.players || []).forEach(pid => {
      const team = playersDB[pid]?.team;
      if (team) teams.add(team);
    });
    return teams;
  }, [myTeamRoster, playersDB]);
  // Real names of every player on the currently-selected ("I am") roster -- used to cross-reference
  // the real ESPN player-notes/headlines feeds above into "Your Player News", scoped to whichever
  // team is picked. Real Sleeper player data via playerLabel, never guessed.
  const myTeamPlayerNames = useMemo(
    () => (myTeamRoster?.players || []).map(pid => playerLabel(playersDB, pid).name).filter(Boolean),
    [myTeamRoster, playersDB]
  );
  // Real Sleeper team-abbreviation/position/jersey-number for each of "my" players, keyed by name
  // so it can be merged onto the ESPN-sourced notes below (ESPN's own note only carries a full
  // team NAME, not the short "CIN #5 RB"-style tag the rest of this app already uses everywhere
  // else -- Sleeper's roster data already has that, just needs attaching here).
  const myTeamPlayerInfoByName = useMemo(() => {
    const map = {};
    (myTeamRoster?.players || []).forEach(pid => {
      const p = playerLabel(playersDB, pid);
      if (p?.name) map[p.name] = { nflTeam: p.team, position: p.position, number: p.number };
    });
    return map;
  }, [myTeamRoster, playersDB]);
  const myPlayerNotes = useMemo(
    () => filterPlayerNotesForPlayers(nflPlayerNotes, myTeamPlayerNames)
      .map(n => ({ ...n, ...myTeamPlayerInfoByName[n.player] })),
    [nflPlayerNotes, myTeamPlayerNames, myTeamPlayerInfoByName]
  );
  const myPlayerHeadlines = useMemo(
    () => filterHeadlinesForPlayers(nflHeadlines, myTeamPlayerNames),
    [nflHeadlines, myTeamPlayerNames]
  );

  // Real per-team kickoff time + live status (from ESPN) merged onto the currently viewed week's
  // entry only -- everything else passes through Sleeper's own schedule data untouched.
  const enrichedByTeamWeek = useMemo(() => {
    const merged = {};
    Object.keys(nflSchedule.byTeamWeek).forEach(team => {
      merged[team] = { ...nflSchedule.byTeamWeek[team] };
      const info = weekKickoffInfo[team];
      if (info && merged[team][selectedWeek]) {
        merged[team][selectedWeek] = { ...merged[team][selectedWeek], ...info };
      }
    });
    return merged;
  }, [nflSchedule.byTeamWeek, weekKickoffInfo, selectedWeek]);

  // Real calendar span of each NFL week (first to last game date), from Sleeper's schedule --
  // shown under each week in the schedule grid. Weeks with no schedule data simply show no date.
  const weekDateLabels = useMemo(() => {
    const byWeek = {};
    (nflSchedule.games || []).forEach(g => {
      if (!g.week || !g.date) return;
      const d = new Date(`${g.date}T12:00:00`);
      if (Number.isNaN(d.getTime())) return;
      const span = byWeek[g.week] || (byWeek[g.week] = { start: d, end: d });
      if (d < span.start) span.start = d;
      if (d > span.end) span.end = d;
    });
    const fmt = (d, withMonth) => d.toLocaleDateString(undefined, withMonth ? { month: 'short', day: 'numeric' } : { day: 'numeric' });
    const labels = {};
    Object.entries(byWeek).forEach(([week, { start, end }]) => {
      labels[week] = start.getTime() === end.getTime()
        ? fmt(start, true)
        : `${fmt(start, true)}–${fmt(end, start.getMonth() !== end.getMonth())}`;
    });
    return labels;
  }, [nflSchedule.games]);

  const enrichedNflGames = useMemo(() => {
    return (nflSchedule.games || []).map(g => {
      const info = weekKickoffInfo[g.home] || weekKickoffInfo[g.away];
      return info ? { ...g, ...info } : g;
    });
  }, [nflSchedule.games, weekKickoffInfo]);

  // Live games are always highlighted on the Matchups tab too, even with nothing manually
  // selected -- a game actually in progress right now is worth calling out on its own.
  const afcDraftSlots = getDraftSlotMap(afcDraft, afcData.rosterIdMap);
  const nfcDraftSlots = getDraftSlotMap(nfcDraft, nfcData.rosterIdMap);
  // Draft position by team ("AFC:manager" -> slot) for the standings table's Draft column.
  const draftSlotByTeam = new Map([
    ...Object.entries(afcDraftSlots || {}).map(([m, slot]) => [`AFC:${m}`, slot]),
    ...Object.entries(nfcDraftSlots || {}).map(([m, slot]) => [`NFC:${m}`, slot])
  ]);

  // Ordered by real draft position (falls back to roster order pre-draft) so Week 1 pairs each
  // team against its draft-position counterpart in the other conference, per the league's design.
  const afcByDraft = useMemo(
    () => [...afcManagers].sort((a, b) => (afcDraftSlots[a] || 99) - (afcDraftSlots[b] || 99)),
    [afcManagers.join('|'), JSON.stringify(afcDraftSlots)]
  );
  const nfcByDraft = useMemo(
    () => [...nfcManagers].sort((a, b) => (nfcDraftSlots[a] || 99) - (nfcDraftSlots[b] || 99)),
    [nfcManagers.join('|'), JSON.stringify(nfcDraftSlots)]
  );

  // 14-Week Inter-Conference Schedule Generator (this app's own bracket, not a real Sleeper schedule)
  const schedule = useMemo(() => {
    const s = [];
    if (singleLeague) return s;
    for (let week = 1; week <= SEASON_WEEKS; week++) {
      const shift = (week - 1) % 12;
      const shiftedNfc = [...nfcByDraft.slice(shift), ...nfcByDraft.slice(0, shift)];
      for (let i = 0; i < 12; i++) {
        s.push({ week, afcTeam: afcByDraft[i] || `AFC Team ${i + 1}`, nfcTeam: shiftedNfc[i] || `NFC Team ${i + 1}` });
      }
    }
    return s;
  }, [afcByDraft.join('|'), nfcByDraft.join('|'), singleLeague]);

  // Do not publish a temporary odds table while the league shells have loaded but their full
  // season schedules have not. That transient state otherwise seeds simulations with no games
  // and can briefly show arbitrary manager-order-based odds before the real standings arrive.
  const hasStandingsData = afcData.rosters.length > 0 && (singleLeague || nfcData.rosters.length > 0)
    && Object.keys(afcSeason.scheduleByWeek).length > 0
    && (singleLeague || Object.keys(nfcSeason.scheduleByWeek).length > 0);

  const { afcStandings, nfcStandings, allStats } = useMemo(() => {
    const crossRecords = computeCrossRecords(schedule, afcSeason, nfcSeason, latestCompletedWeek);
    const afcPA = computePointsAgainst(afcManagers, afcSeason, latestCompletedWeek);
    const nfcPA = computePointsAgainst(nfcManagers, nfcSeason, latestCompletedWeek);
    const afcInConf = computeInConfRecord(afcManagers, afcSeason, latestCompletedWeek);
    const nfcInConf = computeInConfRecord(nfcManagers, nfcSeason, latestCompletedWeek);
    const afcCrossPA = computeCrossPointsAgainst(afcManagers, schedule, afcSeason, nfcSeason, latestCompletedWeek);
    const nfcCrossPA = computeCrossPointsAgainst(nfcManagers, schedule, afcSeason, nfcSeason, latestCompletedWeek);
    const afcIntraGames = {}; afcManagers.forEach(m => { afcIntraGames[m] = computeIntraGamesPlayed(m, afcSeason, latestCompletedWeek); });
    const nfcIntraGames = {}; nfcManagers.forEach(m => { nfcIntraGames[m] = computeIntraGamesPlayed(m, nfcSeason, latestCompletedWeek); });
    const afcInterGames = {}; afcManagers.forEach(m => { afcInterGames[m] = computeInterGamesPlayed(m, schedule, afcSeason, nfcSeason, latestCompletedWeek); });
    const nfcInterGames = {}; nfcManagers.forEach(m => { nfcInterGames[m] = computeInterGamesPlayed(m, schedule, afcSeason, nfcSeason, latestCompletedWeek); });
    const afcBaseList = buildConferenceList(afcManagers, afcData, crossRecords, afcPA, afcInConf, afcCrossPA, afcIntraGames, afcInterGames);
    const nfcBaseList = buildConferenceList(nfcManagers, nfcData, crossRecords, nfcPA, nfcInConf, nfcCrossPA, nfcIntraGames, nfcInterGames);

    const afcStats = computeStats(buildHistory(afcSeason.scoreByWeek, latestCompletedWeek), afcManagers);
    const nfcStats = computeStats(buildHistory(nfcSeason.scoreByWeek, latestCompletedWeek), nfcManagers);

    const { afcOdds, nfcOdds, afcByeOdds, nfcByeOdds } = hasStandingsData
      ? simulateCombinedPlayoffOdds(
          afcManagers, nfcManagers, afcBaseList, nfcBaseList, afcStats, nfcStats,
          afcSeason.scheduleByWeek, nfcSeason.scheduleByWeek, schedule, latestCompletedWeek, SEASON_WEEKS
        )
      : { afcOdds: null, nfcOdds: null, afcByeOdds: null, nfcByeOdds: null };

    // Same simulation as of one week earlier (its own standings, scoring history and seed), so the
    // table can show how each team's playoff outlook moved with the latest completed week.
    const prevWeek = latestCompletedWeek - 1;
    let prevOdds = {};
    if (hasStandingsData && prevWeek >= 1) {
      const prevCross = computeCrossRecords(schedule, afcSeason, nfcSeason, prevWeek);
      const prevAfcBase = buildConferenceList(afcManagers, afcData, prevCross, {}, computeInConfRecord(afcManagers, afcSeason, prevWeek));
      const prevNfcBase = buildConferenceList(nfcManagers, nfcData, prevCross, {}, computeInConfRecord(nfcManagers, nfcSeason, prevWeek));
      const prev = simulateCombinedPlayoffOdds(
        afcManagers, nfcManagers, prevAfcBase, prevNfcBase,
        computeStats(buildHistory(afcSeason.scoreByWeek, prevWeek), afcManagers),
        computeStats(buildHistory(nfcSeason.scoreByWeek, prevWeek), nfcManagers),
        afcSeason.scheduleByWeek, nfcSeason.scheduleByWeek, schedule, prevWeek, SEASON_WEEKS
      );
      prevOdds = { ...prev.afcOdds, ...prev.nfcOdds };
    }

    const afcMoveCounts = computeMoveCounts(afcTransactions, afcData.rosterIdMap);
    const nfcMoveCounts = computeMoveCounts(nfcTransactions, nfcData.rosterIdMap);
    const afcForm = computeRecentForm(afcManagers, afcSeason, latestCompletedWeek, 4, { crossSchedule: schedule, oppSeason: nfcSeason, isAfc: true });
    const nfcForm = computeRecentForm(nfcManagers, nfcSeason, latestCompletedWeek, 4, { crossSchedule: schedule, oppSeason: afcSeason, isAfc: false });
    const nextOpponents = latestCompletedWeek < SEASON_WEEKS
      ? computeOpponentsForWeek(afcManagers, nfcManagers, afcSeason, nfcSeason, schedule, latestCompletedWeek + 1)
      : {};
    const byeOdds = { ...(afcByeOdds || {}), ...(nfcByeOdds || {}) };
    const decorate = (list, moveCounts, form) => list.map(t => ({
      ...t,
      moves: moveCounts[t.manager] || 0,
      form: form[t.manager] || null,
      byePct: byeOdds[t.manager] ?? null,
      prevPlayoffPct: prevOdds[t.manager] ?? null,
      next: nextOpponents[t.manager] || null
    }));

    return {
      afcStandings: decorate(rankConference(afcBaseList, "AFC", afcOdds), afcMoveCounts, afcForm),
      nfcStandings: decorate(rankConference(nfcBaseList, "NFC", nfcOdds), nfcMoveCounts, nfcForm),
      allStats: { ...afcStats, ...nfcStats }
    };
  }, [afcData, nfcData, afcSeason, nfcSeason, schedule, latestCompletedWeek, afcTransactions, nfcTransactions, hasStandingsData, afcManagers, nfcManagers, playoffFormatKey]);

  // Playoffs page: exact best/worst seed and the results that decide it, per conference.
  const playoffScenarios = useMemo(() => {
    if (!hasStandingsData || latestCompletedWeek >= SEASON_WEEKS) return { AFC: null, NFC: null };
    return {
      AFC: computePlayoffScenarios(afcStandings, afcSeason.scheduleByWeek, schedule, latestCompletedWeek, SEASON_WEEKS),
      NFC: computePlayoffScenarios(nfcStandings, nfcSeason.scheduleByWeek, schedule, latestCompletedWeek, SEASON_WEEKS)
    };
  }, [hasStandingsData, latestCompletedWeek, afcStandings, nfcStandings, afcSeason, nfcSeason, schedule, playoffFormatKey]);

  // Scoreboard: what's on the line this week (tags per team) and the wild card pool (teams that can
  // finish outside the top 5), only for the final unplayed regular-season week.
  const scoreboardStakes = useMemo(() => {
    const nextWeek = latestCompletedWeek + 1;
    if (!playoffScenarios.AFC || !playoffScenarios.NFC || nextWeek > SEASON_WEEKS) return null;
    const pool = (scen, rows) => (!hasWildcard() ? [] : rows
      .filter(r => scen[r.manager] && scen[r.manager].worstRank > lpSpots())
      .map(r => ({ manager: r.manager, pf: r.pf, rank: r.rank, sure: scen[r.manager].bestRank > lpSpots() })));
    return {
      week: nextWeek,
      tags: { ...computeStakes(playoffScenarios.AFC), ...computeStakes(playoffScenarios.NFC) },
      grids: Object.fromEntries([...Object.entries(playoffScenarios.AFC), ...Object.entries(playoffScenarios.NFC)].map(([m, x]) => [m, x.grid])),
      pools: { AFC: pool(playoffScenarios.AFC, afcStandings), NFC: pool(playoffScenarios.NFC, nfcStandings) }
    };
  }, [playoffScenarios, latestCompletedWeek, afcStandings, nfcStandings, playoffFormatKey]);

  // Playoffs page "Who to Root For": one seeded simulation, only run while that tab is open.
  const rootingGuide = useMemo(() => {
    if (activeTab !== 'playoffs' || !hasStandingsData || latestCompletedWeek >= SEASON_WEEKS) return null;
    return simulateRootingGuide(
      afcManagers, nfcManagers, afcStandings, nfcStandings, allStats, allStats,
      afcSeason.scheduleByWeek, nfcSeason.scheduleByWeek, schedule, latestCompletedWeek, SEASON_WEEKS
    );
  }, [activeTab, hasStandingsData, latestCompletedWeek, afcManagers, nfcManagers, afcStandings, nfcStandings, allStats, afcSeason, nfcSeason, schedule, playoffFormatKey]);

  // Record and conference rank per team, for the My Week scoreboards.
  const standingByManager = useMemo(
    () => (hasStandingsData ? new Map([...afcStandings, ...nfcStandings].map(row => [row.manager, row])) : null),
    [hasStandingsData, afcStandings, nfcStandings]
  );

  // Weeks 15-17 are final once Sleeper's week has moved past them (latestCompletedWeek stops at 14).
  const weekDoneThrough = (week) => (week > SEASON_WEEKS ? Math.max(0, (nflState.week || 1) - 1) : latestCompletedWeek);
  const isSelectedWeekFinal = selectedWeek <= weekDoneThrough(selectedWeek);
  const weekCrossPairs = schedule.filter(m => m.week === selectedWeek);

  // Playoff weeks: the bracket games come from PlayoffsTab's buildConferenceBracket (projected seeds
  // until Week 14 is done). Scores and lineups are Sleeper's postseason matchups, never the regular season's.
  const playoffContext = { afcStandings, nfcStandings, afcPostseason, nfcPostseason, currentWeek: nflState.week || 1 };
  const playoffWeek = useMemo(
    () => (isPlayoffWeek ? playoffWeekGames(selectedWeek, playoffContext) : null),
    [isPlayoffWeek, selectedWeek, afcStandings, nfcStandings, afcPostseason, nfcPostseason, nflState.week]
  );
  // One manager's bracket game that week as the same info object getIntraInfo builds for a regular
  // game (so My Week and the lineup preview reuse their cards), or why there is none.
  const playoffMatchFor = (manager, conf, week) => {
    const data = playoffWeekGames(week, playoffContext);
    const entry = data.games.find(g => g.conf === conf && (g.game.teamA?.manager === manager || g.game.teamB?.manager === manager));
    const bye = data.byes.some(b => b.team.manager === manager);
    const none = { intra: null, playoff: { label: null, empty: bye ? 'First-round bye this week' : 'Not in the playoffs this week' } };
    if (!entry) {
      // Still alive but this week's pairing waits on last week's result.
      const pending = week > 15 && playoffWeekGames(week - 1, playoffContext).games.some(g => !g.game.advancing && (g.game.teamA?.manager === manager || g.game.teamB?.manager === manager));
      return pending ? { intra: null, playoff: { label: null, empty: `Your Week ${week} game is set once Week ${week - 1} is decided` } } : none;
    }
    const label = `${conf} ${entry.round} · ${entry.toilet ? 'Toilet Bowl' : 'Winners bracket'}`;
    const { teamA, teamB } = entry.game;
    if (!teamA?.manager || !teamB?.manager) return { intra: null, playoff: { label, empty: `${label}: opponent is decided by the earlier round` } };
    const view = { scoreByWeek: { [week]: {} }, scheduleByWeek: { [week]: [[teamA.manager, teamB.manager]] }, rosterSnapshotByWeek: { [week]: {} } };
    const pair = ((conf === "AFC" ? afcPostseason : nfcPostseason)?.[week] || []).find(p => p.some(t => t.manager === teamA.manager) && p.some(t => t.manager === teamB.manager));
    (pair || []).forEach(t => {
      view.scoreByWeek[week][t.manager] = t.points;
      view.rosterSnapshotByWeek[week][t.manager] = { starters: t.starters, startersPoints: t.startersPoints, playersPoints: t.playersPoints };
    });
    const intra = getIntraInfo(
      manager, view, allStats, week, conf === "AFC" ? afcData : nfcData,
      weekProjectionsByWeek[week] || weekProjections, weekDoneThrough(week), playersDB, enrichedByTeamWeek
    );
    return { intra, playoff: { label, empty: null } };
  };
  const myTeamPlayoffMatch = isPlayoffWeek && myTeamManager && myTeamConf ? playoffMatchFor(myTeamManager, myTeamConf, selectedWeek) : null;

  // My team's own matchups this week (same buildMatchupInfo pipeline as the Matchups tab cards),
  // used to power the "Playing ___" section on Home.
  const myTeamIntra = myTeamPlayoffMatch
    ? myTeamPlayoffMatch.intra
    : myTeamManager && myTeamConf
    ? getIntraInfo(myTeamManager, myTeamConf === "AFC" ? afcSeason : nfcSeason, allStats, selectedWeek, myTeamConfData, weekProjections, latestCompletedWeek, playersDB, enrichedByTeamWeek)
    : null;
  const myTeamInter = myTeamPlayoffMatch ? null : myTeamManager && myTeamConf
    ? getInterInfo(myTeamManager, myTeamConf, weekCrossPairs, afcSeason, nfcSeason, allStats, selectedWeek, afcData, nfcData, weekProjections, latestCompletedWeek, playersDB, enrichedByTeamWeek)
    : null;

  // Best projected finish per manager for this week. A live roster snapshot yields the blended
  // real+projected finish; a future week without a snapshot falls back to that manager's current
  // starters and the selected week's projections. Pregame totals use player-level freezes, so a
  // Monday starter can still receive an updated forecast after the Sunday games are underway.
  const frozenPregamePlayers = pregamePlayerSnapshots[selectedWeek] || { AFC: {}, NFC: {} };
  const projectedScoreByManager = {};
  const pregameScoreByManager = {};
  const collectTeamScores = (managers, confData, season, frozenPlayerProjections) => {
    managers.forEach(m => {
      const estimate = estimateTeamScore(m, confData, season, selectedWeek, weekProjections, latestCompletedWeek, playersDB, enrichedByTeamWeek, frozenPlayerProjections);
      if (!isSelectedWeekFinal && estimate.value != null) projectedScoreByManager[m] = estimate.value;
      if (estimate.pregame != null) pregameScoreByManager[m] = estimate.pregame;
    });
  };

  collectTeamScores(afcManagers, afcData, afcSeason, frozenPregamePlayers.AFC);
  collectTeamScores(nfcManagers, nfcData, nfcSeason, frozenPregamePlayers.NFC);
  const pregameSnapshotKey = `lenzone_pregame_player_projections_${SEASON_YEAR}_${selectedWeek}`;
  // Track the real current slate at the player level. While a player's NFL game is still pregame,
  // refresh their number (and honor any lineup change). When their game is in/post, retain the
  // last value we observed; first visits mid-game fall back to Sleeper's then-current baseline.
  useEffect(() => {
    let stored = null;
    try {
      const raw = localStorage.getItem(pregameSnapshotKey);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') stored = parsed;
    } catch {}
    const next = { AFC: { ...(stored?.AFC || {}) }, NFC: { ...(stored?.NFC || {}) } };
    const shouldTrackLivePlayers = !isSelectedWeekFinal && selectedWeek === nflState.week;
    let changed = false;
    if (shouldTrackLivePlayers) {
      const collectPlayers = (conf, managers, confData, season) => {
        const fallbackField = scoringFieldFor(confData.receptionPoints || 0);
        managers.forEach(manager => {
          const snapshot = season.rosterSnapshotByWeek[selectedWeek]?.[manager];
          const roster = confData.rosters.find(r => r.manager === manager);
          (snapshot?.starters || roster?.starters || []).forEach(id => {
            if (!id || id === '0') return;
            const projection = projectedPoints(weekProjections, id, confData.scoringSettings, fallbackField);
            if (!Number.isFinite(projection)) return;
            const nflTeam = playersDB?.[id]?.team;
            const game = nflTeam ? enrichedByTeamWeek?.[nflTeam]?.[selectedWeek] : null;
            const hasStarted = game?.state === 'in' || game?.state === 'post';
            // Refresh before kickoff; at/after kickoff only seed a missing value as a graceful
            // fallback for someone who first opens the site while that game is already underway.
            if (!hasStarted || !Number.isFinite(next[conf][id])) {
              if (next[conf][id] !== projection) { next[conf][id] = projection; changed = true; }
            }
          });
        });
      };
      collectPlayers('AFC', afcManagers, afcData, afcSeason);
      collectPlayers('NFC', nfcManagers, nfcData, nfcSeason);
    }
    const nextFingerprint = JSON.stringify(next);
    if (changed) {
      try { localStorage.setItem(pregameSnapshotKey, nextFingerprint); } catch {}
    }
    if (Object.keys(next.AFC).length || Object.keys(next.NFC).length) {
      setPregamePlayerSnapshots(previous => (
        JSON.stringify(previous[selectedWeek] || {}) === nextFingerprint
          ? previous
          : { ...previous, [selectedWeek]: next }
      ));
    }
  }, [pregameSnapshotKey, selectedWeek, isSelectedWeekFinal, nflState.week, weekProjections, playersDB, enrichedByTeamWeek, afcManagers, nfcManagers, afcData, nfcData, afcSeason, nfcSeason]);
  const weeklyAwards = computeWeeklyAwards(afcSeason, nfcSeason, selectedWeek, isSelectedWeekFinal ? null : projectedScoreByManager);
  // Real league-wide "Waiver Wire MVP" -- whoever's waiver/FA pickup (still on the roster that
  // added them) scored the most this week. See lib/players.js computeWaiverWireMvp.
  const waiverWireMvp = useMemo(
    () => computeWaiverWireMvp(afcData, nfcData, afcSeason, nfcSeason, afcTransactions, nfcTransactions, selectedWeek),
    [afcData, nfcData, afcSeason, nfcSeason, afcTransactions, nfcTransactions, selectedWeek]
  );
  // Both conferences' Sleeper transactions tagged with their conference, for the recap's trade list.
  const recapTransactions = useMemo(() => [
    ...afcTransactions.map(tx => ({ tx, conf: 'AFC', rosterIdMap: afcData.rosterIdMap })),
    ...nfcTransactions.map(tx => ({ tx, conf: 'NFC', rosterIdMap: nfcData.rosterIdMap }))
  ], [afcTransactions, nfcTransactions, afcData.rosterIdMap, nfcData.rosterIdMap]);
  const broadcastText = activeTab === 'teams' ? buildWeeklyRecapForWeek({
    week: selectedWeek,
    weeklyAwards,
    afcData,
    nfcData,
    afcSeason,
    nfcSeason,
    weekProjections,
    playersDB,
    waiverWireMvp,
    transactions: recapTransactions
  }) : '';
  const copyBroadcast = async () => {
    setBroadcastCopyState('copying');
    try {
      await copyTextToClipboard(broadcastText);
      setBroadcastCopyState('copied');
    } catch {
      setBroadcastCopyState('error');
    }
    setTimeout(() => setBroadcastCopyState('idle'), 2200);
  };
  const weekRecord = isSelectedWeekFinal
    ? computeCrossWeekRecord(weekCrossPairs, afcSeason.scoreByWeek[selectedWeek] || {}, nfcSeason.scoreByWeek[selectedWeek] || {})
    : { afcWins: 0, nfcWins: 0, ties: 0, counted: 0 };
  const crossRecordsForSeason = computeCrossRecords(schedule, afcSeason, nfcSeason, latestCompletedWeek);
  const seasonRecord = {
    afcWins: afcManagers.reduce((sum, m) => sum + (crossRecordsForSeason[m]?.wins || 0), 0),
    nfcWins: nfcManagers.reduce((sum, m) => sum + (crossRecordsForSeason[m]?.wins || 0), 0),
    ties: afcManagers.reduce((sum, m) => sum + (crossRecordsForSeason[m]?.ties || 0), 0)
  };
  const teamColorMap = useMemo(
    () => ({
      ...buildConferenceColorMap(afcManagers, afcDraft, afcData.rosterIdMap),
      ...buildConferenceColorMap(nfcManagers, nfcDraft, nfcData.rosterIdMap)
    }),
    [afcManagers.join('|'), nfcManagers.join('|'), afcDraft, nfcDraft, afcData.rosterIdMap, nfcData.rosterIdMap]
  );

  const teamLogoMap = useMemo(
    () => ({ ...(afcData.logoMap || {}), ...(nfcData.logoMap || {}) }),
    [afcData.logoMap, nfcData.logoMap]
  );

  // Hex twin of teamColorMap -- same colors, same order, just usable as an SVG stroke (the
  // Standings Trends chart's lines) instead of a Tailwind text-color class.
  const teamHexColorMap = useMemo(
    () => ({
      ...buildConferenceHexColorMap(afcManagers, afcDraft, afcData.rosterIdMap),
      ...buildConferenceHexColorMap(nfcManagers, nfcDraft, nfcData.rosterIdMap)
    }),
    [afcManagers.join('|'), nfcManagers.join('|'), afcDraft, nfcDraft, afcData.rosterIdMap, nfcData.rosterIdMap]
  );

  // Data for the fun visuals (lib/funStats.js): this week's results, all-play luck, season heat.
  const funWeekRows = useMemo(
    () => weekTeamResults(selectedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers),
    [selectedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers]
  );
  const funLuck = useMemo(
    () => allPlayLuck(latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers),
    [latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers]
  );
  const funHeat = useMemo(
    () => seasonHeat(latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers),
    [latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers]
  );
  const completedWeeks = useMemo(() => Array.from({ length: latestCompletedWeek }, (_, i) => i + 1), [latestCompletedWeek]);
  const funSitStart = useMemo(
    () => sitStartAccuracy(latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, playersDB),
    [latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, playersDB]
  );
  const funBoomBust = useMemo(
    () => teamBoomBust(latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers),
    [latestCompletedWeek, afcSeason, nfcSeason, schedule, afcManagers, nfcManagers]
  );
  // Per-week bench points, for the 🎯 perfect lineup / 🪑 bench blunder badges.
  const funBenchByWeek = useMemo(
    () => weeklyBenchPoints(latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, playersDB),
    [latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, playersDB]
  );
  // Standings trophy case, keyed "<CONF>:<manager>" (kept out of the standings memo so player data
  // loading later doesn't re-run the playoff simulation).
  const prizeBadges = useMemo(
    () => computePrizeBadges(afcManagers, nfcManagers, afcSeason, nfcSeason, afcData, nfcData, latestCompletedWeek, HIGH_SCORE_PRIZES, { heat: funHeat, benchByWeek: funBenchByWeek }),
    [afcManagers, nfcManagers, afcSeason, nfcSeason, afcData, nfcData, latestCompletedWeek, funHeat, funBenchByWeek]
  );
  const funWaiver = useMemo(
    () => waiverWire(latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, afcTransactions, nfcTransactions, playersDB),
    [latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, afcTransactions, nfcTransactions, playersDB]
  );
  const funDraft = useMemo(
    () => draftValue(latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, afcDraft, nfcDraft, playersDB),
    [latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, afcDraft, nfcDraft, playersDB]
  );
  const funFleece = useMemo(
    () => tradeFleece(latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, afcTransactions, nfcTransactions, playersDB, weekProjectionsByWeek, nflSchedule.byTeamWeek),
    [latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, afcTransactions, nfcTransactions, playersDB, weekProjectionsByWeek, nflSchedule.byTeamWeek]
  );
  // The weekly Boom or Bust card, added up over the season.
  const funSeasonBoom = useMemo(
    () => seasonVsProjection(latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, weekProjectionsByWeek),
    [latestCompletedWeek, afcData, nfcData, afcSeason, nfcSeason, weekProjectionsByWeek]
  );

  const standingsHistory = useMemo(
    () => buildStandingsHistory(afcManagers, nfcManagers, afcData, nfcData, afcSeason, nfcSeason, schedule, latestCompletedWeek),
    [afcManagers, nfcManagers, afcData, nfcData, afcSeason, nfcSeason, schedule, latestCompletedWeek]
  );

  const weeklyPfPaHistory = useMemo(
    () => buildWeeklyPfPaHistory(afcManagers, nfcManagers, afcData, nfcData, afcSeason, nfcSeason, schedule, latestCompletedWeek),
    [afcManagers, nfcManagers, afcData, nfcData, afcSeason, nfcSeason, schedule, latestCompletedWeek]
  );

  const afcOwners = useMemo(() => buildOwnerMap(afcData.rosters), [afcData.rosters]);
  const nfcOwners = useMemo(() => buildOwnerMap(nfcData.rosters), [nfcData.rosters]);
  const afcHistory = useMemo(
    () => buildAcquisitionHistory(afcDraft, afcTransactions, afcData.rosterIdMap),
    [afcDraft, afcTransactions, afcData.rosterIdMap]
  );
  const nfcHistory = useMemo(
    () => buildAcquisitionHistory(nfcDraft, nfcTransactions, nfcData.rosterIdMap),
    [nfcDraft, nfcTransactions, nfcData.rosterIdMap]
  );

  // Rosters & Moves is one scrolling page; Activity is first, so old #activity links land on it.
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  // Home isn't listed as a nav tab -- the header logo links there, and the header's team picker
  // covers what Home is for.
  const tabs = [
    // League covers Standings, Scoreboard (id "matchups"), Stats and Rosters & Moves (id "players");
    // see LEAGUE_PAGES. Match is your own matchup for the week.
    { id: "standings", label: "League", shortLabel: "League", icon: Trophy, keywords: "standings table odds scoreboard matchups rosters activity draft" },
    { id: "currentWeek", label: "Match", shortLabel: "Match", icon: Calendar, keywords: "my week matchup" },
    { id: "playoffs", label: "Playoffs", shortLabel: "Playoffs", icon: GitBranch },
    { id: "summary", label: "Season Summary", shortLabel: "Summary", icon: ChartColumn, keywords: "season summary graphs charts luck close games bench rank race draft moves" },
    { id: "myseason", label: "My Season", shortLabel: "My Season", icon: Sparkles, keywords: "season review wrapped stats highlights" },
    ...(isAdmin ? [{ id: "teams", label: "MS Teams Broadcast", shortLabel: "Broadcast", icon: Megaphone }] : [])
  ];
  // The League tab stays highlighted on all three of its pages.
  const isNavActive = (id) => activeTab === id || (id === "standings" && (activeTab === "players" || activeTab === "matchups" || activeTab === "stats"));

  const settingsMenu = (
    <SettingsMenu
      soundMuted={soundMuted} onToggleSoundMuted={toggleSoundMuted}
      funEnabled={funEnabled} onToggleFun={toggleFunEnabled}
      afcLeagueId={afcLeagueId} nfcLeagueId={nfcLeagueId}
      onOpenCharter={() => setActiveTab("charter")}
      isAdmin={isAdmin} onAdminClick={() => (isAdmin ? handleLogout() : setShowLoginModal(true))}
      onRefresh={loadData} refreshing={loading} lastUpdated={lastUpdated}
    />
  );

  return (
    <ImageLightboxProvider>
    <MyTeamProvider manager={resolvedMyTeamManager}>
    <NameDisplayProvider mode={nameDisplayMode} onModeChange={setNameDisplayMode} afcData={afcData} nfcData={nfcData}>
    <TeamColorProvider colorMap={teamColorMap}>
    <TeamLogoProvider logoMap={teamLogoMap}>
    <PlayerPhotoProvider>
    <PlayerModalProvider>
    <RosterModalProvider onOpen={playTeamSound}>
    <TeamDepthChartProvider>
    <MatchupPreviewProvider>
    <div className="min-h-screen sand-bg text-[var(--text)] p-4 md:p-8 pb-[calc(7rem+env(safe-area-inset-bottom))] md:pb-24">
      <SkyLayer />
      {/* Confetti when anyone picks their team, wherever the picker is. */}
      <div className="pointer-events-none fixed left-1/2 top-24 z-[70] h-0 w-0" aria-hidden="true"><ConfettiBurst burst={teamBurst} /></div>
      {showLoginModal && (
        <AdminLoginModal onClose={() => setShowLoginModal(false)} onSuccess={handleLoginSuccess} />
      )}
      <CommandPalette
        tabs={[...tabs, { id: "matchups", label: "Scoreboard", shortLabel: "Scoreboard", icon: Swords, keywords: "matchups week games scores" }, { id: "stats", label: "Stats", shortLabel: "Stats", icon: ChartColumn, keywords: "graphs luck trends charts" }, { id: "players", label: "Rosters & Moves", shortLabel: "Rosters", icon: Users, keywords: "league activity trades waivers rosters draft player search" }]} onSelect={navigateToTab} open={commandPaletteOpen} setOpen={setCommandPaletteOpen}
        playersDB={playersDB} afcManagers={afcManagers} nfcManagers={nfcManagers}
      />
      <RosterModal
        afcData={afcData} nfcData={nfcData} afcSeason={afcSeason} nfcSeason={nfcSeason} playersDB={playersDB}
        weekProjections={weekProjections} selectedWeek={selectedWeek} byTeamWeek={enrichedByTeamWeek}
      />
      <PlayerModal
        playersDB={playersDB} afcOwners={afcOwners} nfcOwners={nfcOwners} afcHistory={afcHistory} nfcHistory={nfcHistory}
        selectedWeek={selectedWeek} weekProjectionsByWeek={weekProjectionsByWeek} seasonWeeks={SEASON_WEEKS} latestCompletedWeek={latestCompletedWeek}
        afcSeason={afcSeason} nfcSeason={nfcSeason} afcData={afcData} nfcData={nfcData} byTeamWeek={enrichedByTeamWeek}
      />
      <TeamDepthChartModal
        playersDB={playersDB} afcOwners={afcOwners} nfcOwners={nfcOwners}
        weekProjections={weekProjections} selectedWeek={selectedWeek}
      />
      <MatchupPreviewModal
        computeIntra={(manager, conf, week) => (week > SEASON_WEEKS ? playoffMatchFor(manager, conf, week).intra : getIntraInfo(
          manager, conf === "AFC" ? afcSeason : nfcSeason, allStats, week,
          conf === "AFC" ? afcData : nfcData, weekProjections, latestCompletedWeek, playersDB, enrichedByTeamWeek
        ))}
        playoffFor={(manager, conf, week) => (week > SEASON_WEEKS ? playoffMatchFor(manager, conf, week).playoff : null)}
        computeInter={(manager, conf, week) => getInterInfo(
          manager, conf, schedule.filter(m => m.week === week), afcSeason, nfcSeason, allStats, week,
          afcData, nfcData, weekProjections, latestCompletedWeek, playersDB, enrichedByTeamWeek
        )}
        afcSlots={afcData.startingSlots || []} nfcSlots={nfcData.startingSlots || []} standings={standingByManager}
        playersDB={playersDB} weekProjections={weekProjections} byTeamWeek={enrichedByTeamWeek}
        onOpenFullMatchup={goToMatchup}
      />

      {/* Header Banner -- hidden on Home, which is deliberately just the "I am" picker + radial menu */}
      {activeTab !== "home" && (
        <header className="relative z-40 max-w-7xl mx-auto bg-[var(--surface)]/60 backdrop-blur-md border border-[var(--border)]/80 rounded-2xl px-3 sm:px-4 py-1.5 sm:py-2 mb-3 sm:mb-4 shadow-xl">
          <div ref={headerRowRef} className="flex items-center gap-x-3 sm:gap-x-4">
            <div className="group flex items-center gap-2 sm:gap-2.5 shrink-0">
              <AnimatedLogo sizeClass="w-9 h-9 sm:w-12 sm:h-12" onClick={() => navigateToTab("standings")} />
              <button type="button" onClick={() => navigateToTab("standings")} className="text-left">
                <h1 className="lenzone-title font-display text-base min-[400px]:text-lg sm:text-2xl font-extrabold tracking-tight bg-clip-text text-transparent">
                  LENZONE 2026
                </h1>
              </button>
            </div>
            {isAdmin && (
              <span className="hidden sm:inline text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent)]/10 text-[var(--accent)] border border-[var(--accent)]/25 uppercase tracking-wider shrink-0">
                Admin
              </span>
            )}

            {/* Header is just: logo, "I am" picker, search, settings -- one row, phones included.
                On a phone the picker is your team's logo: tapping it opens the same team list (an
                invisible select laid over it). Light/dark lives in the settings menu there. */}
            <div className="flex items-center gap-1.5 sm:gap-2 ml-auto min-w-0">
              {resolvedMyTeamManager && <span className="hidden sm:inline-flex"><TeamMiniLogo manager={resolvedMyTeamManager} size={36} ringColor="var(--accent)" /></span>}
              <div className="hidden sm:block min-w-0">
                <TeamPicker afcManagers={afcManagers} nfcManagers={nfcManagers} value={myTeamManager} onChange={chooseMyTeam} />
              </div>
              <div className="sm:hidden relative w-10 h-10 shrink-0 grid place-items-center" title="Pick your team">
                {resolvedMyTeamManager
                  ? <TeamMiniLogo manager={resolvedMyTeamManager} size={34} ringColor="var(--accent)" />
                  : <span className="grid place-items-center w-10 h-10 rounded-lg bg-[var(--surface2)] text-[var(--text2)]"><Users className="w-5 h-5" /></span>}
                <div className="absolute inset-0 opacity-0 [&>div]:w-full [&>div]:h-full [&_select]:w-full [&_select]:h-full [&_select]:max-w-none">
                  <TeamPicker afcManagers={afcManagers} nfcManagers={nfcManagers} value={myTeamManager} onChange={chooseMyTeam} prefix={null} />
                </div>
              </div>
              <button
                type="button" onClick={() => setCommandPaletteOpen(true)}
                aria-label="Search pages, teams, and players" title="Search"
                className="grid place-items-center w-10 h-10 rounded-lg bg-[var(--surface2)] text-[var(--text2)] hover:text-[var(--text)] transition-colors duration-150 shrink-0"
              >
                <Search className="w-5 h-5" />
              </button>
              <LeagueSwitcher afcLeagueId={afcLeagueId} nfcLeagueId={nfcLeagueId} defaultLeagueIds={[AFC_LEAGUE_ID, NFC_LEAGUE_ID]} season={SEASON_YEAR}
                onApply={applyLeagueIds} onReset={resetLeagueIds}
                leagueName={customLeague ? [afcData.name, singleLeague ? null : nfcData.name].filter(Boolean).join(' + ') : null} />
              <div className="hidden sm:block"><ModeToggle /></div>
              {settingsMenu}
            </div>
          </div>
        </header>
      )}
      <GrabbableFootball targetRef={headerRowRef} enabled={funEnabled && activeTab !== "home"} />
      <DancingStickmen enabled={funEnabled && activeTab !== "home"} />

      {activeTab !== "home" && (
        <TradeDeadlineBanner
          deadlineWeek={afcData.tradeDeadlineWeek ?? nfcData.tradeDeadlineWeek}
          nflWeek={nflState.week} seasonYear={SEASON_YEAR} sleeperGames={nflSchedule.games}
        />
      )}

      {activeTab !== "home" && (weekAdvancedEarly || ([2, 3].includes(new Date().getDay()) && rawNflState.seasonType === 'regular')) && latestCompletedWeek >= 1 && (
        <div className="max-w-7xl mx-auto mb-6 rounded-xl border border-[var(--live)]/40 bg-[var(--live)]/10 px-4 py-2.5 text-xs text-[var(--text2)]">
          <b className="text-[var(--text)]">Week {latestCompletedWeek} is final.</b> Standings and odds are updated, but scores can shift slightly until the NFL stat corrections post (usually by Wednesday).
        </div>
      )}

      {customLeague && (
        <div className="max-w-7xl mx-auto mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-2.5 text-xs text-[var(--text2)]">
          <span>
            <b className="text-[var(--text)]">Viewing your own Sleeper league{singleLeague ? '' : 's'}: {[afcData.name, singleLeague ? null : nfcData.name].filter(Boolean).join(' + ')}.</b>{' '}
            {leagueTeamCount}-team league · {SEASON_WEEKS}-week regular season{singleLeague ? '' : ' · LENZONE cross-conference scoring'}.
            {afcData.regularSeasonWeeks && afcData.regularSeasonWeeks !== SEASON_WEEKS && <b className="text-[var(--live)]"> This league's regular season is {afcData.regularSeasonWeeks} weeks on Sleeper; this site always uses {SEASON_WEEKS}.</b>}
          </span>
          {/* Playoff settings in one group: spots, the optional PF wild card, and a one-tap copy of the
              league's own Sleeper settings (its playoff team count, no wild card). */}
          <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)]/70 px-2.5 py-1.5">
            <legend className="sr-only">Playoff settings</legend>
            <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">Playoffs</span>
            <label className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
              Top
              <select aria-label="Playoff spots" value={customPlayoffTeams} onChange={(e) => { const n = Number(e.target.value); choosePlayoffSpots(n === sleeperPlayoffTeams ? null : n); }}
                className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 text-xs font-bold text-[var(--text)]">
                {Array.from({ length: Math.max(1, leagueTeamCount - 1) }, (_, i) => i + 2).map(n => (
                  <option key={n} value={n}>{n}{n === sleeperPlayoffTeams ? ' (Sleeper)' : ''}</option>
                ))}
              </select>
              make it
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[var(--text)]">
              <input type="checkbox" checked={customWildcard} onChange={toggleCustomWildcard} className="h-4 w-4 accent-[var(--accent)]" />
              Last spot is a <Abbr term="PF" /> wild card
            </label>
            {(customPlayoffTeams !== sleeperPlayoffTeams || customWildcard) ? (
              <button type="button" onClick={() => { choosePlayoffSpots(null); if (customWildcard) toggleCustomWildcard(); }}
                className="rounded-md border border-[var(--border)] px-2 py-0.5 text-xs font-bold text-[var(--accent)] hover:border-[var(--accent)]">
                Match Sleeper
              </button>
            ) : <span className="text-[11px] text-[var(--muted)]">Matches Sleeper</span>}
          </fieldset>
          <button type="button" onClick={resetLeagueIds}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)]">
            Reset to LENZONE
          </button>
        </div>
      )}

      {loadError && activeTab !== "home" && (
        <div role="alert" className="max-w-7xl mx-auto mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--neg)]/40 bg-[var(--neg)]/10 px-4 py-3 text-sm">
          <span className="font-semibold text-[var(--text)]">
            Couldn't reach Sleeper.{lastUpdated ? ` Showing data from ${lastUpdated.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.` : ''}
          </span>
          <button
            type="button" onClick={loadData} disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Retry
          </button>
        </div>
      )}

      <main className="max-w-7xl mx-auto [--sticky-top:0px] md:[--sticky-top:3rem]">
        {/* Desktop Navigation Tabs, sticky; phones use the fixed bottom bar. Page jump bars stack under this. */}
        {activeTab !== "home" && (
          <div className="hidden md:flex flex-wrap sticky top-0 z-40 bg-[var(--surface)]/80 backdrop-blur-md border-b border-[var(--border)]/80 rounded-t-xl px-2 mb-4 gap-1">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => navigateToTab(tab.id)}
                aria-label={tab.ariaLabel}
                aria-current={isNavActive(tab.id) ? "page" : undefined}
                className={`flex items-center gap-2 px-5 min-h-12 font-bold text-[15px] tracking-tight border-b-[3px] -mb-px transition-colors duration-200 ${
                  isNavActive(tab.id) ? "border-[var(--accent)] text-[var(--accent)]" : "border-transparent text-[var(--text2)] hover:text-[var(--text)] hover:border-[var(--border2)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* First visit: the old "who are you?" landing page is a slim prompt instead. Picking a team
            (here or in the header) plays the confetti; "Just browsing" hides it for good. */}
        {hasLoadedOnce && !resolvedMyTeamManager && !isGuest && activeTab !== 'myseason' && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-3 py-2 sm:px-4">
            <p className="text-sm text-[var(--text2)]"><span className="font-display text-base font-extrabold text-[var(--text)]">Who are you?</span> Pick your team to personalize Match and My Season.</p>
            <div className="flex w-full items-center gap-3 sm:w-auto [&>div]:min-w-0 [&>div]:flex-1 sm:[&>div]:flex-none">
              <TeamPicker afcManagers={afcManagers} nfcManagers={nfcManagers} value={myTeamManager} onChange={chooseMyTeam} prefix={null} />
              <button type="button" onClick={continueAsGuest} className="min-h-10 px-1 text-xs font-semibold text-[var(--text2)] underline decoration-dotted underline-offset-2 hover:text-[var(--text)]">Just browsing</button>
            </div>
          </div>
        )}

        {/* A deep-linked reload would otherwise try to render a tab's real content against the
            still-empty afcData/nfcData that exist for the one render before loadData's effect has
            even fired -- gate everything behind having loaded at least once. */}
        {!hasLoadedOnce ? (
          <div className="space-y-4" aria-busy="true">
            <p className="text-sm text-[var(--muted)]">Loading league data&hellip;</p>
            <SkeletonRows rows={5} />
          </div>
        ) : (
        <Suspense fallback={<SkeletonRows rows={5} />}>
        {/* TAB: CURRENT WEEK */}
        {activeTab === "currentWeek" && (
          <CurrentWeekView
            onGoToMatchup={goToMatchup} selectedWeek={selectedWeek} onSelectWeek={chooseWeek}
            currentNflWeek={currentSleeperWeek} seasonWeeks={SEASON_WEEKS} isWeekFinal={isSelectedWeekFinal}
            playoffWeeks={PLAYOFF_WEEKS} playoff={myTeamPlayoffMatch?.playoff || null}
            weeklyAwards={weeklyAwards} nflGames={enrichedNflGames}
            myTeamNflTeams={myTeamNflTeams} myTeamManager={resolvedMyTeamManager}
            myTeamIntra={myTeamIntra} myTeamInter={myTeamInter} myTeamConf={myTeamConf}
            myTeamRoster={myTeamRoster} myTeamConfData={myTeamConfData} myTeamFallbackField={myTeamFallbackField}
            myTeamPlayersPoints={myTeamPlayersPoints} playersDB={playersDB} weekProjections={weekProjections}
            byTeamWeek={enrichedByTeamWeek}
            afcSlots={afcData.startingSlots || []} nfcSlots={nfcData.startingSlots || []}
            afcData={afcData} nfcData={nfcData} afcSeason={afcSeason} nfcSeason={nfcSeason}
            standingByManager={standingByManager}
            myPlayerNotes={myPlayerNotes} myPlayerHeadlines={myPlayerHeadlines}
            onRefreshPlayerNews={() => Promise.all([refreshHeadlines(), refreshPlayerNotes()])}
          />
        )}
        {/* The whole league's scoreboard for the same week, under your own matchup (same view as the
            Scoreboard page, including playoff stakes in the final regular-season week). */}
        {activeTab === "currentWeek" && (
          <section aria-label={`Week ${selectedWeek} league scoreboard`} className="max-w-7xl mx-auto w-full mt-8 space-y-2">
            <h2 className="font-display text-xl font-extrabold text-[var(--text)]">Around the league · Week {selectedWeek}</h2>
            {playoffWeek ? (
              <PlayoffWeekGames
                week={selectedWeek} data={playoffWeek} projected={projectedScoreByManager}
                seedsLocked={latestCompletedWeek >= SEASON_WEEKS} myTeam={resolvedMyTeamManager}
              />
            ) : (
              <WeekGames
                week={selectedWeek} afcSeason={afcSeason} nfcSeason={nfcSeason} crossPairs={weekCrossPairs}
                projected={projectedScoreByManager} isFinal={isSelectedWeekFinal}
                myTeam={resolvedMyTeamManager}
                stakes={scoreboardStakes && scoreboardStakes.week === selectedWeek ? scoreboardStakes : null}
              />
            )}
          </section>
        )}

        {/* TAB: STANDINGS -- one toolbar row, then the table(s). */}
        {isLeaguePage && (
          <JumpBar prefix="league-" label="League sections" items={LEAGUE_PAGES} subItems={{
            matchups: { prefix: 'sb-', items: isPlayoffWeek ? [['games', 'Games'], ['grid', 'Season grid']] : [['games', 'Games'], ['scores', 'Scores chart'], ['highlights', 'Week highlights'], ['grid', 'Season grid']] },
            stats: { prefix: 'st-', items: STATS_SECTIONS, onJump: (id) => window.dispatchEvent(new CustomEvent('st-open', { detail: id })) },
            players: { prefix: 'lg-', items: LEAGUE_SECTIONS },
          }} />
        )}
        {isLeaguePage && (
          <div id="league-standings" className={`space-y-4 mt-3 ${SECTION_SCROLL}`}>
            <h2 className="font-display text-2xl font-extrabold text-[var(--text)]">Standings</h2>
              <>
                {/* One toolbar row: the League pages, scope, table detail (wider screens), which
                    conference (narrower screens, one at a time), the season series and the rules.
                    Then the table. */}
                <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-2">
                  <StandingsScopeToggle scope={standingsScope} onChange={chooseStandingsScope} target="table" />
                  {standingsScope === "conference" && (
                    <>
                      <PillToggle label="Conference" className="lg:hidden" value={standingsConf} onChange={setStandingsConfPick}
                        options={[["AFC", "AFC"], ["NFC", "NFC"]]} />
                      <PillToggle label="Table detail" className="hidden md:inline-flex" value={standingsDetail} onChange={chooseStandingsDetail}
                        options={[["compact", "Compact"], ["full", "Full table"]]} />
                    </>
                  )}
                  <div className="ml-auto flex items-center gap-2">
                    <p className="text-xs font-semibold text-[var(--muted)]" title="AFC vs. NFC season series">
                      Season series{' '}
                      <span className={CONF_STYLES.AFC.text}>AFC {seasonRecord.afcWins}</span>
                      <span className="mx-1">-</span>
                      <span className={CONF_STYLES.NFC.text}>{seasonRecord.nfcWins} NFC</span>
                      {seasonRecord.ties > 0 && <span className="ml-1">({seasonRecord.ties} tie{seasonRecord.ties > 1 ? "s" : ""})</span>}
                      {standingsScope === "conference" && <span className="hidden sm:inline">{latestCompletedWeek >= 14 ? ' · Final regular season' : ` · Through Week ${latestCompletedWeek}`}</span>}
                    </p>
                    <button
                      type="button" onClick={() => setShowStandingsRules(v => !v)} aria-expanded={showStandingsRules}
                      aria-label="How standings work" title="How standings work"
                      className={`grid h-10 w-10 place-items-center rounded-lg transition-colors hover:text-[var(--text)] ${showStandingsRules ? 'bg-[var(--surface2)] text-[var(--text)]' : 'text-[var(--text2)]'}`}
                    >
                      <Info className="w-5 h-5" />
                    </button>
                  </div>
                </div>
                {showStandingsRules && <StandingsRules />}
                {standingsScope === "league" ? (
                  <div data-standings-anchor="table" className="scroll-mt-24">
                    <StandingsTable conf={null}
                      rows={[...afcStandings, ...nfcStandings].sort((a, b) => b.totalPts - a.totalPts || b.pfAvg - a.pfAvg).map((row, i) => ({ ...row, rank: i + 1 }))}
                      afcData={afcData} nfcData={nfcData} latestCompletedWeek={latestCompletedWeek} prizeBadges={prizeBadges} draftSlots={draftSlotByTeam} />
                    <BadgeKey />
                  </div>
                ) : (
                  <div>
                    <div data-standings-anchor="table" className={`scroll-mt-24 grid gap-4 ${standingsDetail === "compact" ? "lg:grid-cols-2" : ""}`}>
                      {["AFC", "NFC"].map(conf => (
                        <div key={conf} className={`min-w-0 ${conf === standingsConf ? "" : "hidden lg:block"}`}>
                          <StandingsTable conf={conf} compact={standingsDetail === "compact"} hideWeek rows={conf === "AFC" ? afcStandings : nfcStandings}
                            afcData={afcData} nfcData={nfcData} latestCompletedWeek={latestCompletedWeek} prizeBadges={prizeBadges} draftSlots={draftSlotByTeam} />
                        </div>
                      ))}
                    </div>
                    <BadgeKey />
                  </div>
                )}
              </>
          </div>
        )}

        {/* TAB: PLAYOFFS -- one view at a time (Bracket | Race | Toilet Bowl); the Race view is the children below. */}
        {activeTab === "playoffs" && (
          <div className="max-w-7xl mx-auto w-full space-y-6">
            {!hasStandingsData ? (
              <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
                <RefreshCw className="w-7 h-7 animate-spin text-[var(--accent)]" />
                <p className="text-sm text-[var(--muted)]">Building the bracket from LENZONE standings&hellip;</p>
              </div>
            ) : (
              <>
                {/* PlayoffsTab owns the switcher and the brackets; the race view is passed in as children. */}
                <PlayoffsTab
                  afcStandings={afcStandings} nfcStandings={nfcStandings}
                  afcPostseason={afcPostseason} nfcPostseason={nfcPostseason}
                  currentWeek={nflState.week || 1} latestCompletedWeek={latestCompletedWeek}
                >
                  <div className="space-y-6">
                    <p className="-mt-3 text-xs text-[var(--muted)]">{hasWildcard() ? <>Seeds 1–{lpSpots()} go to the most <Abbr term="LP" />; seed {lpSpots() + 1} is the wild card, the most <Abbr term="PF" /> outside the top {lpSpots()}.</> : <>The top {lpSpots()} by record make the playoffs{byeSpots() ? <>; seeds 1–{byeSpots()} get a bye</> : null}. <Abbr term="PF" /> breaks ties.</>} Notes under a team show its gap to those spots. Tap a team’s “see path” line to see which results get it in, and at what seed. Click any column to sort.</p>
                    {/* One conference per row: side by side, the team column (name, notes, path) was squeezed
                        into a sliver with wide empty stat columns next to it. */}
                    <div className="grid grid-cols-1 gap-6">
                      <PlayoffRace rows={nfcStandings} conf="NFC" latestCompletedWeek={latestCompletedWeek} scenarios={playoffScenarios.NFC} />
                      <PlayoffRace rows={afcStandings} conf="AFC" latestCompletedWeek={latestCompletedWeek} scenarios={playoffScenarios.AFC} />
                    </div>
                    {rootingGuide && (
                      <WhoToRootFor
                        guide={rootingGuide} week={latestCompletedWeek + 1} team={resolvedMyTeamManager} onPickTeam={chooseMyTeam}
                        afcManagers={afcManagers} nfcManagers={nfcManagers}
                      />
                    )}
                  </div>
                </PlayoffsTab>
              </>
            )}
          </div>
        )}

        {/* TAB: SEASON SUMMARY -- six league-wide season graphs. */}
        {activeTab === "summary" && (
          <Suspense fallback={<SkeletonRows rows={5} />}>
            <SeasonSummaryTab
              standings={[...afcStandings, ...nfcStandings].map(r => ({ ...r, draft: draftSlotByTeam.get(`${r.conf}:${r.manager}`) ?? null }))}
              afcSeason={afcSeason} nfcSeason={nfcSeason} schedule={schedule}
              afcManagers={afcManagers} nfcManagers={nfcManagers}
              latestCompletedWeek={latestCompletedWeek} benchByWeek={funBenchByWeek}
              standingsHistory={standingsHistory} highlight={resolvedMyTeamManager}
              hexColorMap={teamHexColorMap} luck={funLuck} seasonBoom={funSeasonBoom} waiver={funWaiver} fleece={funFleece} draft={funDraft}
              afcData={afcData} nfcData={nfcData}
            />
          </Suspense>
        )}

        {/* TAB: MY SEASON -- one team's season so far: highlights, quick hits, week-by-week detail. */}
        {activeTab === "myseason" && (
          <Suspense fallback={<SkeletonRows rows={5} />}>
            <MySeasonTab
              hexColorMap={teamHexColorMap}
              team={resolvedMyTeamManager} onPickTeam={chooseMyTeam}
              afcManagers={afcManagers} nfcManagers={nfcManagers}
              latestCompletedWeek={latestCompletedWeek} seasonWeeks={SEASON_WEEKS}
              afcSeason={afcSeason} nfcSeason={nfcSeason} schedule={schedule}
              standings={[...afcStandings, ...nfcStandings]}
              luck={funLuck} boomBust={funBoomBust} seasonBoom={funSeasonBoom} sitStart={funSitStart}
              waiver={funWaiver} fleece={funFleece} prizes={prizeBadges} benchByWeek={funBenchByWeek}
              standingsHistory={standingsHistory} playersDB={playersDB} draft={funDraft}
              afcTransactions={afcTransactions} nfcTransactions={nfcTransactions}
              afcRosterIdMap={afcData.rosterIdMap} nfcRosterIdMap={nfcData.rosterIdMap}
              afcData={afcData} nfcData={nfcData} projectionsByWeek={weekProjectionsByWeek} nflByTeamWeek={nflSchedule.byTeamWeek}
              weekStats={seasonStats.byWeek} statsLoaded={seasonStats.throughWeek === latestCompletedWeek && seasonStats.keySig === scoredKeySig}
              draftSlots={draftSlotByTeam}
            />
          </Suspense>
        )}

        {/* TAB: MATCHUPS -- the week's games (tap one for both lineups), the scores chart, then the
            full-season schedule grid, one per conference. */}
        {isLeaguePage && (
          <div id="league-matchups" className={`space-y-6 max-w-7xl mx-auto w-full mt-12 ${SECTION_SCROLL}`} {...weekSwipe}>
            <h2 className="font-display text-2xl font-extrabold text-[var(--text)]">Scoreboard</h2>
            <div id="sb-games" className={`space-y-3 ${SUB_SCROLL}`}>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <WeekStepper week={selectedWeek} weeks={SEASON_WEEKS} onChange={chooseWeek} current={currentSleeperWeek} ariaLabel="Week" playoffWeeks={PLAYOFF_WEEKS} />
              {!isPlayoffWeek && isSelectedWeekFinal && weekRecord.counted > 0 && (
                <p className="text-base font-extrabold" title={`Week ${selectedWeek} AFC vs NFC`}>
                  <span className={CONF_STYLES.AFC.text}>AFC {weekRecord.afcWins}</span>
                  <span className="text-[var(--muted)] mx-2">-</span>
                  <span className={CONF_STYLES.NFC.text}>{weekRecord.nfcWins} NFC</span>
                  {weekRecord.ties > 0 && <span className="text-[var(--muted)] text-xs ml-2">({weekRecord.ties} tie{weekRecord.ties > 1 ? "s" : ""})</span>}
                </p>
              )}
            </div>

            {playoffWeek ? (
              <PlayoffWeekGames
                week={selectedWeek} data={playoffWeek} projected={projectedScoreByManager}
                seedsLocked={latestCompletedWeek >= SEASON_WEEKS} myTeam={resolvedMyTeamManager}
              />
            ) : (
            <WeekGames
              week={selectedWeek} afcSeason={afcSeason} nfcSeason={nfcSeason} crossPairs={weekCrossPairs}
              projected={projectedScoreByManager} isFinal={isSelectedWeekFinal}
              myTeam={resolvedMyTeamManager}
              stakes={scoreboardStakes && scoreboardStakes.week === selectedWeek ? scoreboardStakes : null}
            />
            )}
            </div>

            {isPlayoffWeek ? (
              <p className="text-xs text-[var(--muted)] italic">The scores chart and week highlights cover the 14-game regular season, so they are hidden for playoff weeks. The season grid below is the regular-season schedule.</p>
            ) : (
            <>
            <div id="sb-scores" className={SUB_SCROLL}>
            <WeeklyScoresBarChart
              afcManagers={afcManagers} nfcManagers={nfcManagers} afcSeason={afcSeason} nfcSeason={nfcSeason}
              afcData={afcData} nfcData={nfcData} playersDB={playersDB}
              schedule={schedule} week={selectedWeek} logoMap={teamLogoMap}
              projectedScores={projectedScoreByManager} pregameScores={pregameScoreByManager} isWeekFinal={isSelectedWeekFinal}
            />
            </div>

            <div id="sb-highlights" className={SUB_SCROLL}>
            <Suspense fallback={<SkeletonRows rows={3} />}>
              <WeekHighlights week={selectedWeek} isWeekFinal={isSelectedWeekFinal} rows={funWeekRows} logoMap={teamLogoMap} pregameScores={pregameScoreByManager} />
            </Suspense>
            </div>
            </>
            )}

            <div id="sb-grid" className={`space-y-6 ${SUB_SCROLL}`}>
            {["AFC", "NFC"].map(conf => (
              <SeasonGridTab
                key={conf}
                conference={conf}
                afcSeason={afcSeason} nfcSeason={nfcSeason} crossSchedule={schedule}
                afcManagers={afcManagers} nfcManagers={nfcManagers}
                seasonWeeks={SEASON_WEEKS} currentWeek={nflState.week}
                latestCompletedWeek={latestCompletedWeek}
                logoMap={teamLogoMap} weekDateLabels={weekDateLabels} focusWeek={isPlayoffWeek ? null : selectedWeek}
              />
            ))}
            </div>
          </div>
        )}

        {/* TAB: STATS -- the League Points chart, then the meters, trends and weekly charts. */}
        {isLeaguePage && (
          <div id="league-stats" className={`space-y-4 mt-12 ${SECTION_SCROLL}`}>
            <h2 className="font-display text-2xl font-extrabold text-[var(--text)]">Stats</h2>
            <GraphsTab
              afcStandings={afcStandings} nfcStandings={nfcStandings}
              scope={standingsScope} onScopeChange={(scope) => chooseStandingsScope(scope, null)}
              confPick={standingsConf} onConfPick={setStandingsConfPick}
              luck={funLuck} heat={funHeat} completedWeeks={completedWeeks}
              fleece={funFleece} sitStart={funSitStart} boomBust={funBoomBust} seasonBoom={funSeasonBoom} waiver={funWaiver} draft={funDraft} playersLoading={playersLoading}
              standingsHistory={standingsHistory} weeklyPfPaHistory={weeklyPfPaHistory}
              afcManagers={afcManagers} nfcManagers={nfcManagers}
              hexColorMap={teamHexColorMap} latestCompletedWeek={latestCompletedWeek}
              logoMap={teamLogoMap} showJumpBar={false}
            />
          </div>
        )}

        {/* TAB: LEAGUE (id "players") -- league activity, player search, rosters and the draft board. */}
        {isLeaguePage && (
          <div id="league-players" className={`space-y-4 mt-12 ${SECTION_SCROLL}`}>
            <h2 className="font-display text-2xl font-extrabold text-[var(--text)]">Rosters &amp; Moves</h2>
              {/* One scrolling page (like Scoreboard, Stats and Playoffs): every section stacked, with a
                  sticky jump bar that follows the scroll. */}
              <div className="space-y-8">

                <section id="lg-activity" className={SECTION_SCROLL}>
                  <ActivityTab
                    afcTransactions={afcTransactions} nfcTransactions={nfcTransactions}
                    afcRosterIdMap={afcData.rosterIdMap} nfcRosterIdMap={nfcData.rosterIdMap}
                    playersDB={playersDB} loading={transactionsLoading}
                  />
                </section>
                <section id="lg-search" className={SECTION_SCROLL}>
                  <Suspense fallback={<SkeletonRows rows={4} />}>
                  <PlayersTab
                    key={resolvedMyTeamManager}
                    afcData={afcData} nfcData={nfcData}
                    afcDraft={afcDraft} nfcDraft={nfcDraft}
                    afcTransactions={afcTransactions} nfcTransactions={nfcTransactions}
                    afcManagers={afcManagers} nfcManagers={nfcManagers}
                    playersDB={playersDB} playersLoading={playersLoading}
                    focusManager={null} focusConf={null}
                  />
                  </Suspense>
                </section>
                <section id="lg-rosters" className={SECTION_SCROLL}>
                  <Suspense fallback={<SkeletonRows rows={4} />}>
                  <RosterTab
                    afcData={afcData} nfcData={nfcData} afcSeason={afcSeason} nfcSeason={nfcSeason} playersDB={playersDB} playersLoading={playersLoading}
                    weekProjections={weekProjections} selectedWeek={selectedWeek} setSelectedWeek={setSelectedWeek} seasonWeeks={SEASON_WEEKS}
                    byTeamWeek={enrichedByTeamWeek}
                  />
                  </Suspense>
                </section>
                <section id="lg-draft" className={SECTION_SCROLL}>
                  <Suspense fallback={<SkeletonRows rows={4} />}>
                  <DraftBoardTab
                    afcDraft={afcDraft} nfcDraft={nfcDraft}
                    afcRosterIdMap={afcData.rosterIdMap} nfcRosterIdMap={nfcData.rosterIdMap}
                    loading={draftLoading} playersDB={playersDB} focusConf={myTeamConf}
                    seasonPoints={seasonPointsById} seasonPointsThrough={latestCompletedWeek}
                  />
                  </Suspense>
                </section>
              </div>
          </div>
        )}

        {/* TAB: MS TEAMS RECAP (admin only) */}
        {activeTab === "teams" && isAdmin && (
          <div className="space-y-6">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-sm p-3 sm:p-4 flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="afc-league-id" className="block text-xs uppercase tracking-wider font-semibold text-[var(--muted)] mb-1">AFC Sleeper league ID</label>
              <input
                id="afc-league-id" type="text" value={afcLeagueId}
                onChange={(e) => handleLeagueIdChange("AFC", e.target.value)}
                className="bg-[var(--bg)] border border-[var(--border)] text-sm px-3 py-2 rounded-lg focus:outline-none focus:border-[var(--accent)] w-56"
              />
            </div>
            <div>
              <label htmlFor="nfc-league-id" className="block text-xs uppercase tracking-wider font-semibold text-[var(--muted)] mb-1">NFC Sleeper league ID</label>
              <input
                id="nfc-league-id" type="text" value={nfcLeagueId}
                onChange={(e) => handleLeagueIdChange("NFC", e.target.value)}
                className="bg-[var(--bg)] border border-[var(--border)] text-sm px-3 py-2 rounded-lg focus:outline-none focus:border-[var(--accent)] w-56"
              />
            </div>
          </div>
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-sm overflow-hidden">
            <div className="flex flex-col items-start gap-x-3 gap-y-2 border-b border-[var(--border)] px-3 py-2 sm:px-4">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                <h2 className="font-display text-lg font-bold leading-tight text-[var(--text)]">Teams recap</h2>
                <span className="text-xs font-semibold text-[var(--muted)]">Awards, top players, trophies and trades for the week</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Recap week"
                  value={selectedWeek}
                  onChange={(event) => setSelectedWeek(Number(event.target.value))}
                  className="min-h-10 bg-[var(--bg)] border border-[var(--border)] text-sm font-bold rounded-lg px-2 text-[var(--text)]"
                >
                  {Array.from({ length: SEASON_WEEKS }, (_, index) => index + 1).map(week => (
                    <option key={week} value={week}>Week {week}{week === currentSleeperWeek ? " (current)" : ""}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={copyBroadcast}
                  disabled={broadcastCopyState === 'copying'}
                  className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold px-3 rounded-lg border border-[var(--border)] bg-[var(--surface2)] text-[var(--text2)] hover:text-[var(--text)] hover:border-[var(--border2)] transition-colors disabled:opacity-60"
                >
                  {broadcastCopyState === 'copied' ? <Check className="w-3.5 h-3.5 text-[var(--pos)]" /> : broadcastCopyState === 'error' ? <X className="w-3.5 h-3.5 text-[var(--neg)]" /> : <Copy className="w-3.5 h-3.5" />}
                  {broadcastCopyState === 'copying' ? 'Copying…' : broadcastCopyState === 'copied' ? 'Copied!' : broadcastCopyState === 'error' ? "Couldn't copy" : 'Copy for MS Teams'}
                </button>
              </div>
            </div>
            <div className="space-y-4 p-3 sm:p-4">
            <pre className="bg-[var(--bg)] p-3 rounded-lg text-xs font-mono text-[var(--text)] whitespace-pre-wrap select-all">{broadcastText}</pre>

            <Suspense fallback={<SkeletonRows rows={5} />}>
              <BroadcastGraphs
                weeklyScoresProps={{
                  afcManagers, nfcManagers, afcSeason, nfcSeason, afcData, nfcData, playersDB, schedule,
                  week: selectedWeek, logoMap: teamLogoMap, projectedScores: projectedScoreByManager,
                  pregameScores: pregameScoreByManager, isWeekFinal: isSelectedWeekFinal
                }}
                afcStandings={afcStandings} nfcStandings={nfcStandings} logoMap={teamLogoMap}
                week={selectedWeek} isWeekFinal={isSelectedWeekFinal} weekRows={funWeekRows} pregameScores={pregameScoreByManager}
                luck={funLuck} heat={funHeat} completedWeeks={completedWeeks}
                fleece={funFleece} sitStart={funSitStart} boomBust={funBoomBust} seasonBoom={funSeasonBoom} waiver={funWaiver} draft={funDraft}
              />
            </Suspense>
            </div>
          </div>
          </div>
        )}

        {/* TAB: CHARTER */}
        {activeTab === "charter" && (
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-sm overflow-hidden text-[var(--text2)] text-sm">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-3 py-2 sm:px-4">
              <h2 className="font-display text-lg font-bold leading-tight text-[var(--text)]">Official LENZONE 2026 Charter</h2>
              {isAdmin && (
                <Button onClick={saveCharter}>Save</Button>
              )}
            </div>

            <div className="p-3 sm:p-4">
            {isAdmin ? (
              <textarea
                value={charterDraft}
                onChange={(e) => setCharterDraft(e.target.value)}
                rows={10}
                className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg p-3 text-sm text-[var(--text2)] focus:outline-none focus:border-[var(--accent)]"
              />
            ) : (
              <div className="whitespace-pre-wrap">
                {charterText}
              </div>
            )}
            </div>
          </div>
        )}
        </Suspense>
        )}
      </main>

      {/* Mobile Sticky Bottom Navigation Bar -- hidden on Home too. The header logo goes Home. */}
      {activeTab !== "home" && (
      <nav data-bottom-chrome className="fixed bottom-0 left-0 right-0 z-50 md:hidden bg-[var(--surface)]/95 backdrop-blur-md border-t border-[var(--border)] flex justify-around pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] overflow-x-auto">
        {tabs.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigateToTab(tab.id)}
              aria-current={isNavActive(tab.id) ? "page" : undefined}
              aria-label={tab.ariaLabel}
              className={`flex flex-col items-center gap-0.5 min-w-[3.25rem] text-[11px] font-semibold transition-colors duration-200 shrink-0 px-1.5 py-1 ${
                isNavActive(tab.id) ? "text-[var(--accent)]" : "text-[var(--text2)]"
              }`}
            >
              {Icon ? <><Icon className="w-5 h-5" />{tab.shortLabel}</> : <span className="text-xl leading-6">{tab.shortLabel}</span>}
            </button>
          );
        })}
      </nav>
      )}
    </div>
    </MatchupPreviewProvider>
    </TeamDepthChartProvider>
    </RosterModalProvider>
    </PlayerModalProvider>
    </PlayerPhotoProvider>
    </TeamLogoProvider>
    </TeamColorProvider>
    </NameDisplayProvider>
    </MyTeamProvider>
    </ImageLightboxProvider>
  );
}
