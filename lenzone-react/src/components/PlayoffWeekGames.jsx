import React from 'react';
import { Crown, Trophy } from 'lucide-react';
import { useMatchupPreview } from '../context/MatchupPreviewContext';
import { useNameDisplay } from '../context/NameDisplayContext';
import { CONF_STYLES } from '../lib/theme';
import TeamMiniLogo from './TeamMiniLogo';

// Scoreboard for Weeks 15-17: that week's real bracket games (winners bracket and Toilet Bowl, both
// conferences), in the same row style as WeekGames. The games come from the Playoffs tab's bracket
// (playoffWeekGames). Scores are only ever Sleeper's: final or live from the matchup feed, otherwise
// the roster projection (labeled). Before the seeds lock (after Week 14) every matchup is labeled
// "Projected seeds". Tap a team for both lineups (the matchup preview).

function PlayoffTeamRow({ team, placeholder, game, conf, line, isMe, onOpen }) {
  const { displayName } = useNameDisplay();
  if (!team?.manager) {
    return (
      <div className="flex items-center gap-2.5 px-3 py-2 border-l-[3px] border-l-transparent">
        <span className="w-6 shrink-0 text-xs font-bold text-[var(--muted)]">—</span>
        <span className="flex-1 min-w-0 text-sm italic text-[var(--muted)] truncate">{placeholder || 'TBD'}</span>
      </div>
    );
  }
  const { manager } = team;
  const won = game.advancing?.manager === manager;
  const lost = Boolean(game.advancing) && !won;
  const scoreColor = line.state === 'final' ? 'text-[var(--text)]' : line.state === 'live' ? 'text-[var(--live)]' : 'text-[var(--proj)]';
  return (
    <button
      type="button" onClick={onOpen} disabled={!onOpen}
      className={`w-full text-left px-3 py-2 border-l-[3px] transition-colors duration-150 hover:bg-[var(--surface2)]/60 ${
        isMe ? 'border-l-[var(--accent)] bg-[var(--accent)]/10' : 'border-l-transparent'
      } ${lost ? 'opacity-70' : ''}`}
    >
      <div className="flex items-center gap-2.5">
        <span className="w-6 shrink-0 text-xs font-bold text-[var(--muted)] tabular-nums" title={`Conference rank #${team.rank ?? team.seed}`}>#{team.rank ?? team.seed}</span>
        <TeamMiniLogo manager={manager} size={32} />
        <span className="flex-1 min-w-0 font-bold text-sm sm:text-[15px] text-[var(--text)] truncate">{displayName(manager, conf)}</span>
        {won && <Crown className="w-3.5 h-3.5 shrink-0 text-[var(--live)]" aria-label="Advances" />}
        <span className="shrink-0 text-right leading-tight">
          <span className={`block font-mono text-lg sm:text-xl font-extrabold tabular-nums ${scoreColor}`}>{line.score != null ? line.score.toFixed(2) : '--'}</span>
          <span className={`block text-[11px] font-bold uppercase tracking-wide ${line.state === 'live' ? 'text-[var(--live)]' : line.state === 'proj' ? 'text-[var(--proj)]' : 'text-[var(--muted)]'}`}>
            {line.state === 'final' ? 'Final' : line.state === 'live' ? 'Live' : line.score != null ? 'Projected' : ''}
          </span>
        </span>
      </div>
    </button>
  );
}

function GameBlock({ entry, week, seedsLocked, projected, myTeam, openPreview }) {
  const { conf, toilet, round, game, placeholders } = entry;
  const bothSet = Boolean(game.teamA?.manager && game.teamB?.manager);
  // Scores come from the Sleeper matchup feed once the game is final or underway; before that, only the projection.
  const lineOf = (team) => {
    const m = team?.manager;
    if (game.status === 'final') return { score: game.scores?.[m] ?? null, state: 'final' };
    if (game.status === 'live') return { score: game.scores?.[m] ?? null, state: 'live' };
    if (game.status === 'missing') return { score: null, state: 'final' };
    return { score: projected?.[m] ?? null, state: 'proj' };
  };
  const status = !seedsLocked ? 'Projected seeds'
    : game.status === 'final' ? 'Final'
    : game.status === 'live' ? 'Live'
    : game.status === 'missing' ? 'Needs Sleeper update'
    : `Week ${week}`;
  const statusCls = !seedsLocked ? 'text-[var(--proj)]' : game.status === 'live' ? 'text-[var(--live)]' : 'text-[var(--muted)]';
  const open = (m) => (bothSet ? () => openPreview(m, conf, week) : null);
  return (
    <div className="border-t border-[var(--border)]/70">
      <div className="flex items-center justify-between gap-2 px-3 pt-2 text-[11px] font-bold uppercase tracking-wider">
        <span className="text-[var(--muted)]">{conf} {round} · {toilet ? 'Toilet Bowl' : 'Winners bracket'}</span>
        <span className={`shrink-0 ${statusCls}`}>{status}</span>
      </div>
      <div className="divide-y divide-[var(--border)]/50">
        <PlayoffTeamRow team={game.teamA} placeholder={placeholders[0]} game={game} conf={conf} line={lineOf(game.teamA)} isMe={game.teamA?.manager === myTeam} onOpen={open(game.teamA?.manager)} />
        <PlayoffTeamRow team={game.teamB} placeholder={placeholders[1]} game={game} conf={conf} line={lineOf(game.teamB)} isMe={game.teamB?.manager === myTeam} onOpen={open(game.teamB?.manager)} />
      </div>
    </div>
  );
}

function ByeLine({ entries, toilet }) {
  const { displayName } = useNameDisplay();
  if (!entries.length) return null;
  return (
    <p className="px-3 py-2 border-t border-[var(--border)]/70 text-xs text-[var(--muted)]">
      {toilet ? 'Toilet Bowl' : 'Winners bracket'} · first-round bye: {entries.map(({ team, conf }, i) => (
        <span key={team.manager}>{i > 0 ? ', ' : ''}<span className="font-semibold text-[var(--text2)]">#{team.rank ?? team.seed} {displayName(team.manager, conf)}</span></span>
      ))}
    </p>
  );
}

// Week 17: the two conference champions' Week 17 scores decide the overall champion (not an extra game).
function OverallCard({ title, result, toilet }) {
  const { displayName } = useNameDisplay();
  const rows = [['NFC', result.nfcTeam, result.nfcScore], ['AFC', result.afcTeam, result.afcScore]];
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[var(--surface2)] border-b border-[var(--border)]">
        <span className="flex items-center gap-1.5 text-sm font-extrabold text-[var(--text)]"><Trophy className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />{title}</span>
        <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--muted)]">Overall · Week 17 scores</span>
      </div>
      <div className="divide-y divide-[var(--border)]/50">
        {rows.map(([conf, team, score]) => (
          <div key={conf} className="flex items-center gap-2.5 px-3 py-2">
            <span className={`w-10 shrink-0 text-center text-[11px] font-bold px-1.5 py-0.5 rounded-full ${CONF_STYLES[conf].badge}`}>{conf}</span>
            {team ? <TeamMiniLogo manager={team.manager} size={24} /> : null}
            <span className={`flex-1 min-w-0 truncate text-sm ${team ? 'font-bold text-[var(--text)]' : 'italic text-[var(--muted)]'}`}>{team ? displayName(team.manager, conf) : `${conf} champion`}</span>
            {result.champion?.manager === team?.manager && team && <Crown className="w-3.5 h-3.5 shrink-0 text-[var(--live)]" aria-label="Overall champion" />}
            <span className="shrink-0 font-mono text-base font-extrabold tabular-nums text-[var(--text)]">{score != null ? score.toFixed(2) : '--'}</span>
          </div>
        ))}
      </div>
      <p className="px-3 py-2 border-t border-[var(--border)]/70 text-xs text-[var(--muted)]">
        {toilet ? 'Lower Week 17 score takes the throne.' : 'Higher Week 17 score wins it all.'}
        {!result.champion && ' Decided once both conference finals are final.'}
      </p>
    </div>
  );
}

export default function PlayoffWeekGames({ week, data, projected, seedsLocked, myTeam }) {
  const { openPreview } = useMatchupPreview();
  const confs = ['AFC', 'NFC'].map(conf => ({
    conf,
    sections: [false, true].map(toilet => ({
      toilet,
      games: data.games.filter(g => g.conf === conf && g.toilet === toilet),
      byes: data.byes.filter(b => b.conf === conf && b.toilet === toilet)
    }))
  }));
  return (
    <section className="space-y-3">
      <h2 className="sr-only">Week {week} playoff games</h2>
      <p className="text-xs text-[var(--muted)]">
        Playoffs: higher score advances in the winners bracket, the <span className="font-semibold text-[var(--text2)]">lower score advances in the Toilet Bowl</span>.
        {seedsLocked
          ? ' Seeds are official. Scores show once Sleeper has them; until then, projections. '
          : ' Seeds are set after Week 14, so these matchups use projected seeds. '}
        Tap a team for lineups.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {confs.map(({ conf, sections }) => (
          <div key={conf} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[var(--surface2)] border-b border-[var(--border)]">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${CONF_STYLES[conf].badge}`}>{conf}</span>
              <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--muted)]">{seedsLocked ? 'Official seeds' : 'Projected seeds'}</span>
            </div>
            {sections.map(({ toilet, games, byes }) => (
              <div key={String(toilet)}>
                {week === 15 && <ByeLine entries={byes} toilet={toilet} />}
                {games.map((entry, i) => (
                  <GameBlock key={i} entry={entry} week={week} seedsLocked={seedsLocked} projected={projected} myTeam={myTeam} openPreview={openPreview} />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
      {data.overall && (
        <div className="grid gap-4 lg:grid-cols-2">
          <OverallCard title="LENZONE champion" result={data.overall.winners} toilet={false} />
          <OverallCard title="Toilet Bowl champion" result={data.overall.toilet} toilet />
        </div>
      )}
    </section>
  );
}
