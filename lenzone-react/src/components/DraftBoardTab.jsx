import React, { useState } from 'react';
import { PositionBadge, InjuryBadge, NflTeamTag, SkeletonRows } from './shared';
import TeamName from './TeamName';
import PlayerNameButton from './PlayerNameButton';
import PlayerAvatar from './PlayerAvatar';
import { useTeamColor } from '../context/TeamColorContext';
import { playerLabel } from '../lib/players';
import { CardHeader, Segmented } from './ui';

function DraftPickCard({ p, rosterIdMap, playersDB, teamsPerRound, highlight = null, seasonPoints = null, seasonPointsThrough = 0 }) {
  const manager = rosterIdMap[p.roster_id] || `Roster ${p.roster_id}`;
  const color = useTeamColor(manager);
  const playerName = `${p.metadata?.first_name || ''} ${p.metadata?.last_name || ''}`.trim();
  // Current injury status/team/number (not the draft-day metadata snapshot) -- reflects the
  // player's real, present-day info.
  const live = playersDB ? playerLabel(playersDB, p.player_id) : null;
  return (
    <div className={`h-full min-w-0 rounded-lg border ${color.border} p-1.5 transition-opacity duration-150 ${highlight === 'on' ? 'bg-[var(--accent)]/12 ring-2 ring-[var(--accent)]' : 'bg-[var(--surface)]/60'} ${highlight === 'dim' ? 'opacity-30' : ''}`}>
      {/* Compact so a 12-team board fits a normal desktop width: pick numbers + position, then player. */}
      <div className="flex items-center gap-1">
        <PlayerAvatar playerId={p.player_id} position={p.metadata?.position} className="h-6 w-6" />
        <span className="shrink-0 whitespace-nowrap text-[11px] font-extrabold leading-tight text-[var(--muted)]" title={`Round ${p.round}, pick ${p.pick_no - (p.round - 1) * teamsPerRound} · overall pick ${p.pick_no}`}>
          #{p.pick_no}
        </span>
        <span className="ml-auto shrink-0"><PositionBadge position={p.metadata?.position} /></span>
      </div>
      {/* First name over last name so names fit the narrow column without being cut off; hover shows the full name. */}
      <div className="mt-1 min-w-0" title={`${playerName}${p.metadata?.position ? ` · ${p.metadata.position}` : ''}`}>
        <PlayerNameButton playerId={p.player_id} position={p.metadata?.position}
          className="block w-full min-w-0 text-left leading-tight text-[var(--text)]"
          name={<>
            <span className="block truncate text-[10px] font-semibold text-[var(--text2)]">{p.metadata?.first_name || ''}</span>
            <span className="block text-xs font-extrabold [overflow-wrap:anywhere]">{p.metadata?.last_name || playerName}</span>
          </>} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <NflTeamTag team={live?.team || p.metadata?.team} number={live?.number} />
        <InjuryBadge status={live?.injuryStatus} />
      </div>
      {seasonPoints && (
        <div className="mt-1 text-[11px] font-bold tabular-nums text-[var(--text2)]" title={`Total fantasy points this season through week ${seasonPointsThrough}, league scoring, started or not`}>
          {(seasonPoints[p.player_id] || 0).toFixed(1)} <span className="font-semibold text-[var(--muted)]">pts</span>
        </div>
      )}
    </div>
  );
}

export default function DraftBoardTab({ afcDraft, nfcDraft, afcRosterIdMap, nfcRosterIdMap, loading, playersDB, focusConf, seasonPoints = null, seasonPointsThrough = 0 }) {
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

  // Snake draft: each pick sits in its team's draft-position column, so odd rounds run left to right and
  // even rounds run right to left (2.1 is on the right, under the team that picked 1.12). Sleeper gives
  // the draft position (draft_slot) on each pick; without it, even rounds are simply reversed.
  const slotOf = p => p.draft_slot || (p.round % 2 === 1
    ? p.pick_no - (p.round - 1) * teamsPerRound
    : teamsPerRound + 1 - (p.pick_no - (p.round - 1) * teamsPerRound));
  // Column headers: the team that has each draft position (its round 1 pick).
  const slotTeam = {};
  (picksByRound[rounds[0]] || []).forEach(p => { slotTeam[slotOf(p)] = rosterIdMap[p.roster_id] || null; });

  const [scrolled, setScrolled] = useState(false);
  // Highlight one team's picks: hover a pick or a column header (desktop), or tap a header to pin it
  // (phones); tap again, or the Clear button, to unpin.
  const [hoverTeam, setHoverTeam] = useState(null);
  const [pinnedTeam, setPinnedTeam] = useState(null);
  const focusTeam = hoverTeam || pinnedTeam;
  const highlightFor = m => (!focusTeam ? null : m === focusTeam ? 'on' : 'dim');

  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-sm overflow-hidden">
      <CardHeader title="Draft Board" meta={rounds.length ? `${rounds.length} rounds, ${(draft?.picks || []).length} picks` : null}>
        <Segmented size="sm" ariaLabel="Conference" options={[{ value: 'AFC', label: 'AFC' }, { value: 'NFC', label: 'NFC' }]} value={conf} onChange={(v) => { setConf(v); setPinnedTeam(null); }} />
        {pinnedTeam ? (
          <button type="button" onClick={() => setPinnedTeam(null)} className="ctl-action">Clear highlight</button>
        ) : (
          <span className="text-[11px] text-[var(--muted)]">Hover a pick or tap a column to highlight a team</span>
        )}
      </CardHeader>

      {loading && <div className="p-4"><SkeletonRows rows={4} /></div>}
      {!loading && rounds.length === 0 && (
        <div className="p-4 text-sm text-[var(--muted)]">No completed {conf} draft found yet.</div>
      )}

      {rounds.length > 0 && (
        <>
          <p className={`px-3 pt-2 text-xs font-semibold text-[var(--muted)] sm:hidden ${scrolled ? 'invisible' : ''}`}>Swipe sideways to see every pick.</p>
          {/* Columns share the card's width on desktop; smaller screens keep a minimum width and scroll sideways. */}
          <div className="overflow-x-auto p-2 sm:p-3" onScroll={() => !scrolled && setScrolled(true)}>
            <div className="grid min-w-[64rem] gap-1 lg:min-w-0" style={{ gridTemplateColumns: `1.75rem repeat(${teamsPerRound}, minmax(0, 1fr))` }}>
              <div />
              {Array.from({ length: teamsPerRound }, (_, i) => (
                <button key={i} type="button" style={{ gridColumn: i + 2, gridRow: 1 }}
                  onMouseEnter={() => setHoverTeam(slotTeam[i + 1] || null)} onMouseLeave={() => setHoverTeam(null)}
                  onClick={() => setPinnedTeam(t => (t === slotTeam[i + 1] ? null : slotTeam[i + 1] || null))}
                  aria-pressed={pinnedTeam != null && pinnedTeam === slotTeam[i + 1]}
                  className={`min-w-0 rounded-md px-0.5 py-0.5 text-center text-[10px] font-semibold uppercase tracking-wide transition-colors ${focusTeam && focusTeam === slotTeam[i + 1] ? 'bg-[var(--accent)]/15 text-[var(--accent)]' : 'text-[var(--muted)] hover:bg-[var(--surface2)]'}`}>
                  <span className="block leading-tight">Pick #{i + 1}</span>
                  {slotTeam[i + 1] && <TeamName manager={slotTeam[i + 1]} conf={conf} showLogo={false} wrap className="max-w-full justify-center text-[11px] normal-case tracking-normal text-[var(--text2)]" />}
                </button>
              ))}
              {rounds.map((round, ri) => (
                <React.Fragment key={round}>
                  <div style={{ gridColumn: 1, gridRow: ri + 2 }} className="flex flex-col items-center justify-center text-xs font-extrabold text-[var(--text2)]" title={Number(round) % 2 === 1 ? 'Picks run left to right' : 'Picks run right to left (snake)'}>
                    R{round}<span className="text-[13px] text-[var(--muted)]" aria-hidden="true">{Number(round) % 2 === 1 ? '→' : '←'}</span>
                  </div>
                  {picksByRound[round].map(p => {
                    const owner = rosterIdMap[p.roster_id] || null;
                    return (
                      <div key={p.pick_no} style={{ gridColumn: slotOf(p) + 1, gridRow: ri + 2 }} className="min-w-0"
                        onMouseEnter={() => setHoverTeam(owner)} onMouseLeave={() => setHoverTeam(null)}>
                        <DraftPickCard p={p} rosterIdMap={rosterIdMap} playersDB={playersDB} teamsPerRound={teamsPerRound} highlight={highlightFor(owner)} seasonPoints={seasonPoints} seasonPointsThrough={seasonPointsThrough} />
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
