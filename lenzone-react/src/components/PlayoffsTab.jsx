import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRosterModal } from '../context/RosterModalContext';
import { useMatchupPreview } from '../context/MatchupPreviewContext';
import { ChevronDown, Crown, Minus, Plus, Presentation, RotateCcw, Shirt, Trophy, Utensils, Wine } from 'lucide-react';
import { useNameDisplay } from '../context/NameDisplayContext';
import { useTeamLogo } from '../context/TeamLogoContext';
import { buildPostseasonSeeds } from '../lib/statsMath';
import ExportControls from './ExportControls';
import { CardHeader, Segmented, JumpBar } from './ui';
import useElementPngExport from '../hooks/useElementPngExport';
import { HIGH_SCORE_PRIZES } from '../lib/highScorePrizes';

const PLAYOFF_WEEKS = [15, 16, 17];
const WEEKLY_PRIZE = 15;
const WEEKLY_PRIZE_WEEKS = 14;
const BASE_OVERALL_PRIZE = 150;

// One scrolling page: bracket, race, Toilet Bowl, with a jump bar. A link's ?view= scrolls to its section.
const VIEWS = ['bracket', 'race', 'toilet'];
const JUMP_ITEMS = [['bracket', 'Bracket'], ['toilet', 'Toilet Bowl'], ['race', 'Race']];
function viewFromHash() {
  const query = window.location.hash.slice(1).split('?')[1];
  const v = query ? new URLSearchParams(query).get('view') : null;
  return VIEWS.includes(v) ? v : null;
}

const TOILET_CONSEQUENCES = [
  { title: 'Costume Day', icon: Shirt },
  { title: 'Lunch Service', icon: Utensils },
  { title: 'The Presentation', icon: Presentation }
];

function seededTeams(standings) {
  return new Map(buildPostseasonSeeds(standings, standings[0]?.conf).map(team => [team.seed, team]));
}

// Each team is scored on its own points for the week, NOT by whether Sleeper's /matchups happens
// to pair these two teams: manually entered playoff brackets live in Sleeper's bracket data, while
// /matchups keeps the default schedule. `pairs` is the week's [[teamA, teamB], ...] list.
function findSleeperMatchup(pairs, teamA, teamB) {
  if (!teamA?.manager || !teamB?.manager) return null;
  const entries = (pairs || []).flat();
  const a = entries.find(e => e.manager === teamA.manager);
  const b = entries.find(e => e.manager === teamB.manager);
  if (!a || !b) return null;
  return { [teamA.manager]: Number(a.points) || 0, [teamB.manager]: Number(b.points) || 0 };
}

function resolveMatchup(teamA, teamB, week, postseasonByWeek, currentWeek, lowerAdvances = false) {
  const scores = findSleeperMatchup(postseasonByWeek?.[week], teamA, teamB);
  const hasBothTeams = Boolean(teamA?.manager && teamB?.manager);
  const isFinal = hasBothTeams && currentWeek > week;
  const hasStarted = Boolean(scores && Object.values(scores).some(score => score > 0));
  const isLive = hasBothTeams && currentWeek === week && hasStarted;
  let advancing = null;

  if (isFinal && scores) {
    const scoreA = scores[teamA.manager];
    const scoreB = scores[teamB.manager];
    if (scoreA !== scoreB) {
      const aAdvances = lowerAdvances ? scoreA < scoreB : scoreA > scoreB;
      advancing = aAdvances ? teamA : teamB;
    }
  }

  return {
    teamA,
    teamB,
    week,
    scores,
    advancing,
    status: isFinal
      ? (scores ? 'final' : 'missing')
      : isLive
        ? 'live'
        : hasBothTeams && currentWeek >= week && !scores
          ? 'missing'
          : 'upcoming'
  };
}

function buildConferenceBracket(standings, postseasonByWeek, currentWeek, toilet = false) {
  const seeds = seededTeams(standings);
  const first = toilet
    ? [
        resolveMatchup(seeds.get(7), seeds.get(9), 15, postseasonByWeek, currentWeek, true),
        resolveMatchup(seeds.get(8), seeds.get(10), 15, postseasonByWeek, currentWeek, true)
      ]
    : [
        resolveMatchup(seeds.get(4), seeds.get(5), 15, postseasonByWeek, currentWeek),
        resolveMatchup(seeds.get(3), seeds.get(6), 15, postseasonByWeek, currentWeek)
      ];
  const byes = toilet ? [seeds.get(12), seeds.get(11)] : [seeds.get(1), seeds.get(2)];
  const second = [
    resolveMatchup(byes[0], first[0].advancing, 16, postseasonByWeek, currentWeek, toilet),
    resolveMatchup(byes[1], first[1].advancing, 16, postseasonByWeek, currentWeek, toilet)
  ];
  const final = resolveMatchup(second[0].advancing, second[1].advancing, 17, postseasonByWeek, currentWeek, toilet);
  return { seeds, byes, first, second, final, champion: final.advancing };
}

const ROUND_NAMES = { 15: 'Quarterfinal', 16: 'Semifinal', 17: 'Final' };

// The overall champion is decided by the two conference champions' Week 17 scores (higher wins; the
// Toilet Bowl takes the lower). Resolves only once Week 17 is over, as the bracket does.
function overallChampion(nfc, afc, toilet, currentWeek) {
  const nfcTeam = nfc.champion;
  const afcTeam = afc.champion;
  const nfcScore = nfc.final.scores?.[nfcTeam?.manager];
  const afcScore = afc.final.scores?.[afcTeam?.manager];
  const resolved = currentWeek > 17 && nfcTeam && afcTeam && nfcScore !== afcScore;
  const champion = resolved
    ? (toilet ? (nfcScore < afcScore ? nfcTeam : afcTeam) : (nfcScore > afcScore ? nfcTeam : afcTeam))
    : null;
  return { nfcTeam, afcTeam, nfcScore, afcScore, champion };
}

// One playoff week for the Scoreboard and Match: every bracket game of both conferences and both
// brackets (winners + Toilet Bowl), taken from the same buildConferenceBracket the Playoffs tab draws
// so the two always agree. Empty slots carry a placeholder ("Winner of #4/#5") instead of a team.
function playoffWeekGames(week, { afcStandings, nfcStandings, afcPostseason, nfcPostseason, currentWeek }) {
  const games = [];
  const byes = [];
  const brackets = {};
  [['AFC', afcStandings, afcPostseason], ['NFC', nfcStandings, nfcPostseason]].forEach(([conf, standings, postseason]) => {
    [false, true].forEach(toilet => {
      const bracket = buildConferenceBracket(standings || [], postseason, currentWeek, toilet);
      brackets[`${conf}:${toilet ? 'toilet' : 'winners'}`] = bracket;
      const word = toilet ? 'Loser' : 'Winner';
      const feeder = i => `${word} of #${bracket.first[i].teamA?.rank ?? bracket.first[i].teamA?.seed ?? '—'}/#${bracket.first[i].teamB?.rank ?? bracket.first[i].teamB?.seed ?? '—'}`;
      const list = week === 15 ? bracket.first : week === 16 ? bracket.second : [bracket.final];
      list.forEach((game, i) => {
        const placeholders = week === 16
          ? [`Seed ${bracket.byes[i]?.seed ?? '—'}`, feeder(i)]
          : week === 17 ? ['Semifinal winner', 'Semifinal winner'].map(t => (toilet ? t.replace('winner', 'loser') : t)) : ['TBD', 'TBD'];
        games.push({ conf, toilet, round: ROUND_NAMES[week], game, placeholders });
      });
      if (week === 15) bracket.byes.forEach(team => team && byes.push({ conf, toilet, team }));
    });
  });
  const overall = week === 17
    ? { winners: overallChampion(brackets['NFC:winners'], brackets['AFC:winners'], false, currentWeek), toilet: overallChampion(brackets['NFC:toilet'], brackets['AFC:toilet'], true, currentWeek) }
    : null;
  return { games, byes, overall };
}

function BracketLogo({ manager }) {
  const logoUrl = useTeamLogo(manager);
  const [failed, setFailed] = useState(false);
  return logoUrl && !failed
    ? <img src={logoUrl} alt="" className="playoff-team-logo" onError={() => setFailed(true)} />
    : <span className="playoff-team-logo-fallback" />;
}

// Cards are a fixed size, and the PNG export re-flows text instead of clipping it, so very long names
// are shortened here (the full name is in the tooltip and the click popup) to keep both layouts identical.
const clip = (text, max) => (text && text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
// One line per name: about as many characters as fit between the logo and the score.
const NAME_MAX = 15;
const SUBTEXT_MAX = 15;

function TeamRow({ team, score, placeholder, conf, activeManager, onHover, onSelect, winner, loser }) {
  const { mode, displayName, managerName } = useNameDisplay();
  if (!team?.manager) {
    return (
      <div className="playoff-team-row playoff-team-placeholder">
        <span className="playoff-seed">—</span>
        <span className="min-w-0 leading-tight">{placeholder || 'TBD'}</span>
      </div>
    );
  }

  const primary = displayName(team.manager, conf);
  const secondary = mode === 'teams' ? managerName(team.manager, conf) : team.manager;
  const teamKey = `${conf}:${team.manager}`;
  const isActive = activeManager === teamKey;
  const isDimmed = activeManager && !isActive;
  const isPfWildcard = team.status === 'WILDCARD';
  const displayRank = team.rank ?? team.seed;

  return (
    <button
      type="button"
      className={`playoff-team-row ${isActive ? 'is-highlighted' : ''} ${isDimmed ? 'is-dimmed' : ''} ${winner ? 'is-winner' : ''} ${loser ? 'is-loser' : ''}`}
      onMouseEnter={() => onHover(teamKey)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(teamKey)}
      onBlur={() => onHover(null)}
      onClick={() => onSelect(teamKey)}
      title={`${primary}${secondary && secondary !== primary ? ` (${secondary})` : ''} · tap for details`}
    >
      <span className={`playoff-seed ${isPfWildcard ? 'is-pf-wildcard' : ''}`} title={isPfWildcard ? `Conference rank #${displayRank}; enters as the highest-PF wildcard` : `Conference rank #${displayRank}`}>
        #{displayRank}
      </span>
      <BracketLogo key={team.manager} manager={team.manager} />
      <span className="min-w-0 flex-1 text-left">
        <span className="playoff-team-name">{clip(primary, NAME_MAX)}</span>
        {secondary && secondary !== primary && <span className="playoff-team-secondary">{clip(secondary, SUBTEXT_MAX)}</span>}
      </span>
      {winner && <Crown className="w-3.5 h-3.5 text-[var(--live)] shrink-0" aria-label="Advances" />}
      {score != null && <span className="playoff-score">{score.toFixed(1)}</span>}
    </button>
  );
}

function MatchupCard({ game, conf, accent, activeManager, onHover, onSelect, placeholders = [], payouts = false }) {
  const statusLabel = game.status === 'final'
    ? 'Final'
    : game.status === 'live'
      ? 'Live'
      : game.status === 'missing'
        ? 'Needs Sleeper update'
        : `Week ${game.week}`;
  const decided = Boolean(game.advancing);
  return (
    <div className={`playoff-matchup-card ${game.status === 'live' ? 'is-live' : ''} ${game.status === 'final' ? 'is-final' : ''}`} style={{ '--conf': accent }}>
      <TeamRow
        team={game.teamA}
        score={game.scores?.[game.teamA?.manager]}
        placeholder={placeholders[0]}
        conf={conf}
        activeManager={activeManager}
        onHover={onHover}
        onSelect={onSelect}
        winner={game.advancing?.manager === game.teamA?.manager}
        loser={decided && game.advancing?.manager !== game.teamA?.manager && Boolean(game.teamA?.manager)}
      />
      <div className="playoff-matchup-divider" />
      <TeamRow
        team={game.teamB}
        score={game.scores?.[game.teamB?.manager]}
        placeholder={placeholders[1]}
        conf={conf}
        activeManager={activeManager}
        onHover={onHover}
        onSelect={onSelect}
        winner={game.advancing?.manager === game.teamB?.manager}
        loser={decided && game.advancing?.manager !== game.teamB?.manager && Boolean(game.teamB?.manager)}
      />
      <span className={`playoff-matchup-status status-${game.status}`}>{statusLabel}</span>
      {payouts && (
        <div className="playoff-matchup-prizes">
          <span><strong>$300</strong> Champion</span>
          <span><strong>$100</strong> Runner-up</span>
        </div>
      )}
    </div>
  );
}

function ByeCard({ team, conf, accent, activeManager, onHover, onSelect }) {
  return (
    <div className="playoff-bye-card" style={{ '--conf': accent }}>
      <TeamRow team={team} conf={conf} activeManager={activeManager} onHover={onHover} onSelect={onSelect} />
      <span className="playoff-bye-label">First-round bye</span>
    </div>
  );
}

function ConnectorLines({ mirrored, accent, highlighted }) {
  return (
    <svg className={`playoff-connectors ${highlighted ? 'is-highlighted' : ''}`} viewBox="0 0 544 496" preserveAspectRatio="none" aria-hidden="true" style={{ '--conf': accent, transform: mirrored ? 'scaleX(-1)' : undefined }}>
      <path d="M172 51 H179 V104.5 H186 M172 156.5 H179 V104.5 H186" />
      <path d="M172 316 H179 V368.5 H186 M172 421.5 H179 V368.5 H186" />
      <path d="M358 104.5 H365 V236.5 H372 M358 368.5 H365 V236.5 H372" />
      <path d="M544 236.5 H560" />
    </svg>
  );
}

function ConferenceTree({ conf, bracket, mirrored, toilet, activeManager, onHover, onSelect }) {
  const accent = conf === 'NFC' ? 'var(--playoff-nfc)' : 'var(--playoff-afc)';
  const isHighlightedConference = activeManager?.startsWith(`${conf}:`);
  const positions = mirrored
    ? { opening: '372px', second: '186px', final: '0px' }
    : { opening: '0px', second: '186px', final: '372px' };
  const advanceWord = toilet ? 'Loser' : 'Winner';
  const stages = [
    ['opening', `${conf} Quarterfinals`, 'Week 15'],
    ['second', `${conf} Semifinals`, 'Week 16'],
    ['final', `${conf} Final`, 'Week 17'],
  ];

  return (
    <section className="playoff-conference-tree" style={{ '--conf': accent }}>
      <div className="playoff-stage-headings">
        {(mirrored ? [...stages].reverse() : stages).map(([key, title, week]) => (
          <div key={key}>
            <strong>{title}</strong>
            <span>{week}</span>
          </div>
        ))}
      </div>
      <div className="playoff-tree-canvas">
        <ConnectorLines mirrored={mirrored} accent={accent} highlighted={isHighlightedConference} />
        <div className="playoff-stage" style={{ left: positions.opening }}>
          <div className="absolute inset-x-0" style={{ top: 18 }}>
            <ByeCard team={bracket.byes[0]} conf={conf} accent={accent} activeManager={activeManager} onHover={onHover} onSelect={onSelect} />
          </div>
          <div className="absolute inset-x-0" style={{ top: 101 }}>
            <MatchupCard game={bracket.first[0]} conf={conf} accent={accent} activeManager={activeManager} onHover={onHover} onSelect={onSelect} />
          </div>
          <div className="absolute inset-x-0" style={{ top: 283 }}>
            <ByeCard team={bracket.byes[1]} conf={conf} accent={accent} activeManager={activeManager} onHover={onHover} onSelect={onSelect} />
          </div>
          <div className="absolute inset-x-0" style={{ top: 366 }}>
            <MatchupCard game={bracket.first[1]} conf={conf} accent={accent} activeManager={activeManager} onHover={onHover} onSelect={onSelect} />
          </div>
        </div>
        <div className="playoff-stage" style={{ left: positions.second }}>
          <div className="absolute inset-x-0" style={{ top: 49 }}>
            <MatchupCard game={bracket.second[0]} conf={conf} accent={accent} activeManager={activeManager} onHover={onHover} onSelect={onSelect} placeholders={[`Seed ${bracket.byes[0]?.seed || '—'}`, `${advanceWord} ${bracket.first[0].teamA?.seed || '—'}/${bracket.first[0].teamB?.seed || '—'}`]} />
          </div>
          <div className="absolute inset-x-0" style={{ top: 313 }}>
            <MatchupCard game={bracket.second[1]} conf={conf} accent={accent} activeManager={activeManager} onHover={onHover} onSelect={onSelect} placeholders={[`Seed ${bracket.byes[1]?.seed || '—'}`, `${advanceWord} ${bracket.first[1].teamA?.seed || '—'}/${bracket.first[1].teamB?.seed || '—'}`]} />
          </div>
        </div>
        <div className="playoff-stage" style={{ left: positions.final }}>
          <div className="absolute inset-x-0" style={{ top: toilet ? 181 : 161 }}>
            <MatchupCard game={bracket.final} conf={conf} accent={accent} activeManager={activeManager} onHover={onHover} onSelect={onSelect} placeholders={[`${advanceWord} semifinal`, `${advanceWord} semifinal`]} payouts={!toilet} />
          </div>
        </div>
      </div>
    </section>
  );
}

function OverallChampion({ nfc, afc, toilet, currentWeek, activeManager, onHover, onSelect, overallPrize }) {
  const { nfcTeam, afcTeam, nfcScore, afcScore, champion } = overallChampion(nfc, afc, toilet, currentWeek);

  return (
    <div className="playoff-overall-col">
      {/* Continues the round headings (Quarterfinals W15, Semifinals W16, Final W17): the overall
          champion is decided by the same Week 17 scores, not an extra game. */}
      <div className="playoff-overall-heading">
        <strong>Overall</strong>
        <span>Week 17 · same scores</span>
      </div>
    <div className="playoff-overall-card">
      <div className="playoff-overall-icon">{toilet ? '🚽' : <Trophy className="w-6 h-6" />}</div>
      <span className="playoff-overall-kicker">Overall</span>
      <h3>{toilet ? 'Toilet Bowl Champion' : 'LENZONE Champion'}</h3>
      <div className="w-full space-y-2 mt-3">
        <TeamRow team={nfcTeam} score={nfcScore} placeholder="NFC Champion" conf="NFC" activeManager={activeManager} onHover={onHover} onSelect={onSelect} winner={champion?.manager === nfcTeam?.manager} />
        <TeamRow team={afcTeam} score={afcScore} placeholder="AFC Champion" conf="AFC" activeManager={activeManager} onHover={onHover} onSelect={onSelect} winner={champion?.manager === afcTeam?.manager} />
      </div>
      {toilet ? (
        <div className="toilet-consequences">
          <span>Champion picks two</span>
          {TOILET_CONSEQUENCES.map(({ title, icon: Icon }) => (
            <small key={title}><Icon className="w-3 h-3" /> {title}</small>
          ))}
        </div>
      ) : (
        <div className="playoff-overall-prize">
          <strong>${overallPrize}</strong>
          <span>Champion prize</span>
          <small><Trophy className="w-3 h-3" /> $40 trophy budget</small>
        </div>
      )}
      <p>{toilet ? 'Lower Week 17 score takes the throne.' : 'Higher Week 17 score wins it all.'}</p>
    </div>
    </div>
  );
}

// One slim line under the winners bracket. Tapping it opens the wine-choices stepper right below it
// (the champion prize grows $15 for every weekly high-score winner who picks wine over cash).
function PrizeLine({ wineWeeks, knownWineChoices, onChange, overallPrize, weeklyCash, isFinal }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="wine-slim" data-export-ignore="true">
      <button type="button" className="wine-line" aria-expanded={open && !isFinal} onClick={() => !isFinal && setOpen(o => !o)}>
        <Wine className="w-4 h-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <span className="min-w-0 flex-1 text-left">
          <b>Champion prize ${overallPrize}</b> · weekly high score: {wineWeeks} wine pick{wineWeeks === 1 ? '' : 's'} · {isFinal ? <span className="text-[var(--accent)]">final</span> : <span className="text-[var(--accent)]">tap to adjust</span>}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && !isFinal && (
        <div className="wine-panel">
          <p>Weekly high score: ${WEEKLY_PRIZE} or wine, {WEEKLY_PRIZE_WEEKS} weeks. Each wine pick adds ${WEEKLY_PRIZE} to the champion prize.</p>
          <div className="wine-stepper" aria-label="Wine choices calculator">
            <button type="button" onClick={() => onChange(Math.max(knownWineChoices, wineWeeks - 1))} disabled={wineWeeks === knownWineChoices} aria-label="Remove one preview wine choice"><Minus className="w-4 h-4" /></button>
            <div>
              <strong>{wineWeeks}</strong>
              <span>wine choice{wineWeeks === 1 ? '' : 's'}</span>
            </div>
            <button type="button" onClick={() => onChange(Math.min(WEEKLY_PRIZE_WEEKS, wineWeeks + 1))} disabled={wineWeeks === WEEKLY_PRIZE_WEEKS} aria-label="Add one wine choice"><Plus className="w-4 h-4" /></button>
          </div>
          <div className="wine-results">
            <div><span>Weekly cash paid</span><strong>${weeklyCash}</strong></div>
            <div><span>Overall champion</span><strong>${overallPrize}</strong></div>
          </div>
        </div>
      )}
    </div>
  );
}

function MobileRound({ title, week, accent, children }) {
  return (
    <div className="space-y-2">
      <div className="playoff-mobile-round" style={{ '--conf': accent }}>
        <strong>{title}</strong><span>{week}</span>
      </div>
      {children}
    </div>
  );
}

// Phone layout: one conference at a time, rounds stacked top to bottom with full-width cards, so
// nothing needs sideways scrolling. The full bracket stays one tap away (it scrolls sideways).
function MobileBracket({ afc, nfc, toilet, currentWeek, activeManager, onHover, onSelect, overallPrize }) {
  const [conf, setConf] = useState('NFC');
  const bracket = conf === 'NFC' ? nfc : afc;
  const accent = conf === 'NFC' ? 'var(--playoff-nfc)' : 'var(--playoff-afc)';
  const advanceWord = toilet ? 'Loser' : 'Winner';
  const cardProps = { conf, accent, activeManager, onHover, onSelect };
  return (
    <div className="playoff-mobile lg:hidden space-y-4 px-3 pb-3 pt-3" data-export-ignore="true">
      <div className="flex justify-center">
        <Segmented ariaLabel="Conference" value={conf} onChange={setConf} options={[{ value: 'NFC', label: 'NFC' }, { value: 'AFC', label: 'AFC' }]} />
      </div>
      <MobileRound accent={accent} title={toilet ? 'Byes (worst two)' : 'First-round byes'} week="Week 15">
        <ByeCard team={bracket.byes[0]} {...cardProps} />
        <ByeCard team={bracket.byes[1]} {...cardProps} />
      </MobileRound>
      <MobileRound accent={accent} title={`${conf} Quarterfinals`} week="Week 15">
        <MatchupCard game={bracket.first[0]} {...cardProps} />
        <MatchupCard game={bracket.first[1]} {...cardProps} />
      </MobileRound>
      <MobileRound accent={accent} title={`${conf} Semifinals`} week="Week 16">
        <MatchupCard game={bracket.second[0]} {...cardProps} placeholders={[`Seed ${bracket.byes[0]?.seed || '—'}`, `${advanceWord} ${bracket.first[0].teamA?.seed || '—'}/${bracket.first[0].teamB?.seed || '—'}`]} />
        <MatchupCard game={bracket.second[1]} {...cardProps} placeholders={[`Seed ${bracket.byes[1]?.seed || '—'}`, `${advanceWord} ${bracket.first[1].teamA?.seed || '—'}/${bracket.first[1].teamB?.seed || '—'}`]} />
      </MobileRound>
      <MobileRound accent={accent} title={`${conf} Final`} week="Week 17">
        <MatchupCard game={bracket.final} {...cardProps} placeholders={[`${advanceWord} semifinal`, `${advanceWord} semifinal`]} payouts={!toilet} />
      </MobileRound>
      <OverallChampion nfc={nfc} afc={afc} toilet={toilet} currentWeek={currentWeek} activeManager={activeManager} onHover={onHover} onSelect={onSelect} overallPrize={overallPrize} />
    </div>
  );
}

// What a team has ahead of it: its next unfinished game (or last game, once it's out or has won),
// described from the bracket itself, so nothing here is estimated.
function pathFor(bracket, manager) {
  const games = [...bracket.first, ...bracket.second, bracket.final];
  const mine = games.filter(g => g.teamA?.manager === manager || g.teamB?.manager === manager);
  const hasBye = bracket.byes.some(t => t?.manager === manager);
  const game = mine.find(g => g.status !== 'final') || mine[mine.length - 1] || null;
  if (hasBye && !mine.some(g => g.week === 16)) {
    const slot = bracket.byes.findIndex(t => t?.manager === manager);
    const feeder = bracket.first[slot];
    return { game: null, text: `First-round bye. Week 16 vs the winner of #${feeder.teamA?.seed ?? '—'} / #${feeder.teamB?.seed ?? '—'}.` };
  }
  if (!game) return { game: null, text: 'Not in a bracket game yet.' };
  const opp = game.teamA?.manager === manager ? game.teamB : game.teamA;
  const scores = game.scores;
  const label = game.week === 15 ? 'Quarterfinal' : game.week === 16 ? 'Semifinal' : 'Final';
  if (!opp?.manager) return { game, text: `Week ${game.week} ${label}: opponent decided by the earlier round.` };
  const scoreText = scores ? ` · ${scores[manager]?.toFixed(2)} to ${scores[opp.manager]?.toFixed(2)}` : '';
  return { game, text: `Week ${game.week} ${label} vs #${opp.rank ?? opp.seed} ${opp.manager}${game.status === 'final' ? ' (final)' : game.status === 'live' ? ' (live)' : ''}${scoreText}` };
}

function TeamPopup({ teamKey, afc, nfc, onClose }) {
  const { displayName } = useNameDisplay();
  const { openRoster } = useRosterModal();
  const { openPreview } = useMatchupPreview();
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const [conf, manager] = [teamKey.split(':')[0], teamKey.slice(teamKey.indexOf(':') + 1)];
  const bracket = conf === 'NFC' ? nfc : afc;
  const team = [...bracket.seeds.values()].find(t => t.manager === manager);
  if (!team) return null;
  const { game, text } = pathFor(bracket, manager);
  const canPreview = game?.teamA?.manager && game?.teamB?.manager;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" data-export-ignore="true" onClick={onClose}>
      <div role="dialog" aria-label={`${displayName(manager, conf)} bracket details`} onClick={e => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-display text-lg font-extrabold text-[var(--text)]">{displayName(manager, conf)}</div>
            <div className="text-xs font-semibold text-[var(--text2)]">{conf} #{team.rank ?? team.seed} · {team.overallRecord}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg px-2 py-1 text-sm font-bold text-[var(--muted)] hover:text-[var(--text)]">✕</button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-lg bg-[var(--surface2)] py-2"><div className="text-base font-black tabular-nums">{team.totalPts.toFixed(1)}</div><div className="text-[10px] font-semibold uppercase text-[var(--muted)]">LP</div></div>
          <div className="rounded-lg bg-[var(--surface2)] py-2"><div className="text-base font-black tabular-nums">{team.pf.toFixed(1)}</div><div className="text-[10px] font-semibold uppercase text-[var(--muted)]">Points for</div></div>
        </div>
        <p className="mt-3 text-sm text-[var(--text2)]">{text}</p>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => { onClose(); openRoster(manager, conf); }}
            className="flex-1 rounded-lg border border-[var(--border2)] bg-[var(--surface2)] py-2 text-sm font-bold text-[var(--text)]">View roster</button>
          {canPreview && (
            <button type="button" onClick={() => { onClose(); openPreview(manager, conf, game.week); }}
              className="flex-1 rounded-lg bg-[var(--accent)] py-2 text-sm font-bold text-[var(--accent-text)]">Matchup preview</button>
          )}
        </div>
      </div>
    </div>
  );
}

function BracketSection({ toilet, afc, nfc, currentWeek, activeManager, onHover, onSelect: toggleHighlight, overallPrize, footer = null }) {
  const exportRef = useRef(null);
  const [popup, setPopup] = useState(null);
  // A click still highlights the team's path, and now also opens its details.
  const onSelect = (teamKey) => { toggleHighlight(teamKey); setPopup(teamKey); };
  const imageExport = useElementPngExport(exportRef, toilet ? 'lenzone-toilet-bowl' : 'lenzone-playoff-bracket', { minWidth: 1550 });
  const [showFull, setShowFull] = useState(false);

  return (
    <section ref={exportRef} data-mode={imageExport.exportTheme} data-scheme={imageExport.scheme}>
      <div className="playoff-board-shell">
        <CardHeader title={toilet ? 'Toilet Bowl' : 'Winners bracket'} meta={toilet ? 'Lower score advances' : 'Conference ranks shown'}>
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
        <MobileBracket afc={afc} nfc={nfc} toilet={toilet} currentWeek={currentWeek} activeManager={activeManager} onHover={onHover} onSelect={onSelect} overallPrize={overallPrize} />
        <button type="button" data-export-ignore="true" onClick={() => setShowFull(v => !v)}
          className="lg:hidden mx-3 mb-3 w-[calc(100%-1.5rem)] min-h-[40px] rounded-lg border border-[var(--border)] bg-[var(--surface2)] py-2 text-xs font-bold text-[var(--text2)]">
          {showFull ? 'Hide full bracket' : 'Show full bracket (scrolls sideways)'}
        </button>
        <div className={`playoff-board-scroll ${showFull ? '' : 'hidden'} lg:block`}>
          <div className="playoff-board">
            <ConferenceTree conf="NFC" bracket={nfc} toilet={toilet} activeManager={activeManager} onHover={onHover} onSelect={onSelect} />
            <OverallChampion nfc={nfc} afc={afc} toilet={toilet} currentWeek={currentWeek} activeManager={activeManager} onHover={onHover} onSelect={onSelect} overallPrize={overallPrize} />
            <ConferenceTree conf="AFC" bracket={afc} mirrored toilet={toilet} activeManager={activeManager} onHover={onHover} onSelect={onSelect} />
          </div>
        </div>
        {popup && <TeamPopup teamKey={popup} afc={afc} nfc={nfc} onClose={() => setPopup(null)} />}
        {footer}
      </div>
    </section>
  );
}

// `children` (the race cards) render right under the winners bracket, ahead of the prize calculator
// and the Toilet Bowl, so the bracket leads the tab.
export default function PlayoffsTab({ afcStandings, nfcStandings, afcPostseason, nfcPostseason, currentWeek, latestCompletedWeek, children }) {
  const [hoveredManager, setHoveredManager] = useState(null);
  const [selectedManager, setSelectedManager] = useState(null);
  const knownWineChoices = Object.values(HIGH_SCORE_PRIZES).filter(prize => prize.choice === 'wine').length;
  const [wineWeeks, setWineWeeks] = useState(knownWineChoices);
  const overallPrize = BASE_OVERALL_PRIZE + wineWeeks * WEEKLY_PRIZE;
  const weeklyCash = (WEEKLY_PRIZE_WEEKS - wineWeeks) * WEEKLY_PRIZE;
  const activeManager = hoveredManager || selectedManager;
  const winnersAfc = useMemo(() => buildConferenceBracket(afcStandings, afcPostseason, currentWeek, false), [afcStandings, afcPostseason, currentWeek]);
  const winnersNfc = useMemo(() => buildConferenceBracket(nfcStandings, nfcPostseason, currentWeek, false), [nfcStandings, nfcPostseason, currentWeek]);
  const toiletAfc = useMemo(() => buildConferenceBracket(afcStandings, afcPostseason, currentWeek, true), [afcStandings, afcPostseason, currentWeek]);
  const toiletNfc = useMemo(() => buildConferenceBracket(nfcStandings, nfcPostseason, currentWeek, true), [nfcStandings, nfcPostseason, currentWeek]);
  const seedsLocked = latestCompletedWeek >= 14;

  const selectManager = manager => setSelectedManager(current => current === manager ? null : manager);

  // A pasted link with ?view= scrolls to that section.
  useEffect(() => {
    const v = viewFromHash();
    if (v && v !== 'bracket') requestAnimationFrame(() => document.getElementById(`po-${v}`)?.scrollIntoView({ block: 'start' }));
  }, []);
  const status = seedsLocked ? 'Official seeds' : `Projected seeds through Week ${latestCompletedWeek}`;
  const bracketProps = { currentWeek, activeManager, onHover: setHoveredManager, onSelect: selectManager };
  const jump = 'scroll-mt-[calc(var(--sticky-top,0px)+3rem)]';

  return (
    <div className="space-y-6 animate-fade-in">
      <JumpBar prefix="po-" label="Jump to a playoffs section" items={JUMP_ITEMS} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-semibold text-[var(--muted)]" title={seedsLocked ? undefined : 'Seeds lock after Week 14'}>{status}</span>
        {selectedManager && (
          <button type="button" className="ctl-action" onClick={() => setSelectedManager(null)}><RotateCcw className="w-4 h-4" /> Clear highlight</button>
        )}
      </div>

      <div id="po-bracket" className={jump}>
        <BracketSection
          afc={winnersAfc} nfc={winnersNfc} {...bracketProps} overallPrize={overallPrize}
          footer={<PrizeLine wineWeeks={wineWeeks} knownWineChoices={knownWineChoices} onChange={setWineWeeks} overallPrize={overallPrize} weeklyCash={weeklyCash} isFinal={Object.keys(HIGH_SCORE_PRIZES).length >= WEEKLY_PRIZE_WEEKS} />}
        />
      </div>
      <div id="po-toilet" className={jump}>
        <BracketSection toilet afc={toiletAfc} nfc={toiletNfc} {...bracketProps} />
      </div>
      <div id="po-race" className={jump}>{children}</div>
    </div>
  );
}

export { PLAYOFF_WEEKS, playoffWeekGames, ROUND_NAMES };
