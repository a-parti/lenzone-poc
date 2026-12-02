import React, { useState } from 'react';
import { PositionBadge, InjuryBadge, NflTeamTag, SkeletonRows } from './shared';
import TeamName from './TeamName';
import PlayerAvatar from './PlayerAvatar';
import PlayerNameButton from './PlayerNameButton';
import { useTeamColor } from '../context/TeamColorContext';
import { playerLabel } from '../lib/players';
import { CardHeader, Segmented } from './ui';

function DraftPickCard({ p, conf, rosterIdMap, playersDB, teamsPerRound }) {
  const manager = rosterIdMap[p.roster_id] || `Roster ${p.roster_id}`;
  const color = useTeamColor(manager);
  const playerName = `${p.metadata?.first_name || ''} ${p.metadata?.last_name || ''}`.trim();
  // Current injury status/team/number (not the draft-day metadata snapshot) -- reflects the
  // player's real, present-day info.
  const live = playersDB ? playerLabel(playersDB, p.player_id) : null;
  return (
    <div className={`h-full min-w-0 rounded-lg border ${color.border} bg-[var(--surface)]/60 p-2`}>
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-extrabold text-[var(--muted)]">#{p.pick_no}</span>
        <PlayerAvatar playerId={p.player_id} position={p.metadata?.position} className="w-6 h-6" />
        <PositionBadge position={p.metadata?.position} />
      </div>
      <div className="mt-1 min-w-0">
        <PlayerNameButton playerId={p.player_id} name={playerName} position={p.metadata?.position} className="block max-w-full truncate text-left text-xs font-bold leading-tight text-[var(--text)]" />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <NflTeamTag team={live?.team || p.metadata?.team} number={live?.number} />
        <InjuryBadge status={live?.injuryStatus} />
      </div>
      <TeamName manager={manager} conf={conf} showLogo={false} className="mt-1 block max-w-full truncate text-[11px] font-semibold" />
    </div>
  );
}

export default function DraftBoardTab({ afcDraft, nfcDraft, afcRosterIdMap, nfcRosterIdMap, loading, playersDB, focusConf }) {
  // Opens on the viewer's own conference when they've picked a team.
  const [conf, setConf] = useState(focusConf || 'AFC');

  const draft = conf === 'NFC' ? nfcDraft : afcDraft;
  const rosterIdMap = conf === 'NFC' ? nfcRosterIdMap : afcRosterIdMap;

  const picksByRound = {};
  (draft?.picks || []).forEach(p => {
    if (!picksByRound[p.round]) picksByRound[p.round] = [];
    picksByRound[p.round].push(p);
  });
  Object.values(picksByRound).forEach(list => list.sort((a, b) => a.pick_no - b.pick_no));
  const rounds = Object.keys(picksByRound).sort((a, b) => Number(a) - Number(b));
  // Picks per round from the draft itself rather than assuming 12 teams.
  const teamsPerRound = picksByRound[rounds[0]]?.length || 12;

  const [scrolled, setScrolled] = useState(false);

  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-sm overflow-hidden">
      <CardHeader title="Draft Board" meta={rounds.length ? `${rounds.length} rounds, ${(draft?.picks || []).length} picks` : null}>
        <Segmented size="sm" ariaLabel="Conference" options={[{ value: 'AFC', label: 'AFC' }, { value: 'NFC', label: 'NFC' }]} value={conf} onChange={setConf} />
      </CardHeader>

      {loading && <div className="p-4"><SkeletonRows rows={4} /></div>}
      {!loading && rounds.length === 0 && (
        <div className="p-4 text-sm text-[var(--muted)]">No completed {conf} draft found yet.</div>
      )}

      {rounds.length > 0 && (
        <>
          <p className={`px-3 pt-2 text-xs font-semibold text-[var(--muted)] sm:hidden ${scrolled ? 'invisible' : ''}`}>Swipe sideways to see every pick.</p>
          <div className="overflow-x-auto p-3 sm:p-4" onScroll={() => !scrolled && setScrolled(true)}>
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `2.25rem repeat(${teamsPerRound}, minmax(5.75rem, 1fr))`, minWidth: `${2.25 + teamsPerRound * 5.75}rem` }}>
              <div />
              {Array.from({ length: teamsPerRound }, (_, i) => (
                <div key={i} className="px-1 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Pick {i + 1}</div>
              ))}
              {rounds.map(round => (
                <React.Fragment key={round}>
                  <div className="flex items-center justify-center text-xs font-extrabold text-[var(--text2)]">R{round}</div>
                  {picksByRound[round].map(p => (
                    <DraftPickCard key={p.pick_no} p={p} conf={conf} rosterIdMap={rosterIdMap} playersDB={playersDB} teamsPerRound={teamsPerRound} />
                  ))}
                  {Array.from({ length: Math.max(0, teamsPerRound - picksByRound[round].length) }, (_, i) => <div key={`gap-${i}`} />)}
                </React.Fragment>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
