import React, { useState } from 'react';
import { ChevronRight, ChevronLeft, ChevronDown } from 'lucide-react';
import { PositionBadge, InjuryBadge, NflTeamTag, SkeletonRows } from './shared';
import TeamName from './TeamName';
import PlayerNameButton from './PlayerNameButton';
import PlayerAvatar from './PlayerAvatar';
import { useTeamColor } from '../context/TeamColorContext';
import { playerLabel } from '../lib/players';
import { CardHeader, Segmented } from './ui';

const DRAFT_POSITIONS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
const FLEX_POSITIONS = ['RB', 'WR', 'TE'];
const SELECT_CLS = 'min-h-8 rounded-lg border border-[var(--border)]/80 bg-[var(--bg)] px-2 text-xs text-[var(--text)]';

function DraftPickCard({ p, rosterIdMap, playersDB, teamsPerRound, highlight = null, seasonPoints = null, seasonPointsThrough = 0 }) {
  const manager = rosterIdMap[p.roster_id] || `Roster ${p.roster_id}`;
  const color = useTeamColor(manager);
  const playerName = `${p.metadata?.first_name || ''} ${p.metadata?.last_name || ''}`.trim();
  // Current injury status/team/number (not the draft-day metadata snapshot) -- reflects the
  // player's real, present-day info.
  const live = playersDB ? playerLabel(playersDB, p.player_id) : null;
  return (
    <div className={`h-full min-w-0 rounded-lg border ${color.border} p-1.5 transition-[opacity,transform,filter,background-color,box-shadow] duration-300 ease-out motion-reduce:transition-none ${highlight === 'on' ? 'bg-[var(--accent)]/12 ring-2 ring-[var(--accent)]' : 'bg-[var(--surface)]/60'} ${highlight === 'dim' ? 'scale-[0.96] opacity-25 grayscale' : 'scale-100'}`}>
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
        <div className="mt-1 w-fit rounded bg-[var(--surface2)] px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums text-[var(--text)]" title={`Total fantasy points this season through week ${seasonPointsThrough}, league scoring, started or not`}>
          {(seasonPoints[p.player_id] || 0).toFixed(1)}<span className="ml-0.5 font-semibold text-[var(--muted)]">pts</span>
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

  // Where the next pick sits relative to this one: right/left within a round, down at the turn.
  const pickByNo = {};
  (draft?.picks || []).forEach(p => { pickByNo[p.pick_no] = p; });
  const flowOf = p => {
    const next = pickByNo[p.pick_no + 1];
    if (!next) return null;
    if (next.round !== p.round) return slotOf(next) === slotOf(p) ? 'down' : null;
    return slotOf(next) > slotOf(p) ? 'right' : 'left';
  };
  const FLOW_POS = {
    right: 'right-0 top-1/2 translate-x-[calc(50%+0.25rem)] -translate-y-1/2',
    left: 'left-0 top-1/2 -translate-x-[calc(50%+0.25rem)] -translate-y-1/2',
    down: 'bottom-0 left-1/2 -translate-x-1/2 translate-y-[calc(50%+0.25rem)]',
  };
  const FLOW_ICON = { right: ChevronRight, left: ChevronLeft, down: ChevronDown };

  const [scrolled, setScrolled] = useState(false);
  // Highlight one team's picks: hover a pick or a column header (desktop), or tap a header to pin it
  // (phones); tap again, or the Clear button, to unpin.
  const [hoverTeam, setHoverTeam] = useState(null);
  const [pinnedTeam, setPinnedTeam] = useState(null);
  const focusTeam = hoverTeam || pinnedTeam;
  // Position / NFL team filters: picks that don't match are dimmed, so the board keeps its shape.
  const [posFilter, setPosFilter] = useState('ALL');
  const [nflFilter, setNflFilter] = useState('ALL');
  const nflTeamOf = p => (playersDB ? playerLabel(playersDB, p.player_id)?.team : null) || p.metadata?.team || null;
  const matchesFilter = p => (posFilter === 'ALL' || (posFilter === 'FLEX' ? FLEX_POSITIONS.includes(p.metadata?.position) : p.metadata?.position === posFilter))
    && (nflFilter === 'ALL' || nflTeamOf(p) === nflFilter);
  const filterOn = posFilter !== 'ALL' || nflFilter !== 'ALL';
  const nflTeams = [...new Set((draft?.picks || []).map(nflTeamOf).filter(Boolean))].sort();
  const matchCount = filterOn ? (draft?.picks || []).filter(matchesFilter).length : null;
  const highlightFor = (m, p) => {
    if (filterOn && !matchesFilter(p)) return 'dim';
    return !focusTeam ? null : m === focusTeam ? 'on' : 'dim';
  };

  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-sm overflow-hidden">
      <CardHeader title="Draft Board" meta={rounds.length ? `${rounds.length} rounds, ${(draft?.picks || []).length} picks` : null}>
        <Segmented size="sm" ariaLabel="Conference" options={[{ value: 'AFC', label: 'AFC' }, { value: 'NFC', label: 'NFC' }]} value={conf} onChange={(v) => { setConf(v); setPinnedTeam(null); }} />
        <select aria-label="Position" value={posFilter} onChange={(e) => setPosFilter(e.target.value)} className={SELECT_CLS}>
          <option value="ALL">All positions</option>
          {[...DRAFT_POSITIONS, 'FLEX'].map(pos => <option key={pos} value={pos}>{pos === 'FLEX' ? 'FLEX (RB/WR/TE)' : pos}</option>)}
        </select>
        <select aria-label="NFL team" value={nflFilter} onChange={(e) => setNflFilter(e.target.value)} className={SELECT_CLS}>
          <option value="ALL">All NFL teams</option>
          {nflTeams.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        {filterOn && (
          <>
            <span className="text-[11px] font-semibold text-[var(--text2)]">{matchCount} {matchCount === 1 ? 'pick' : 'picks'}</span>
            <button type="button" onClick={() => { setPosFilter('ALL'); setNflFilter('ALL'); }} className="ctl-action">Clear filters</button>
          </>
        )}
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
            <div className="grid min-w-[64rem] gap-2 lg:min-w-0" style={{ gridTemplateColumns: `1.75rem repeat(${teamsPerRound}, minmax(0, 1fr))` }}>
              <div />
              {Array.from({ length: teamsPerRound }, (_, i) => (
                // A div acting as a button: the team name inside is itself a button (opens the roster),
                // and a button can't contain another button.
                <div key={i} role="button" tabIndex={0} style={{ gridColumn: i + 2, gridRow: 1 }}
                  onMouseEnter={() => setHoverTeam(slotTeam[i + 1] || null)} onMouseLeave={() => setHoverTeam(null)}
                  onClick={() => setPinnedTeam(t => (t === slotTeam[i + 1] ? null : slotTeam[i + 1] || null))}
                  onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setPinnedTeam(t => (t === slotTeam[i + 1] ? null : slotTeam[i + 1] || null)); } }}
                  aria-pressed={pinnedTeam != null && pinnedTeam === slotTeam[i + 1]}
                  className={`min-w-0 cursor-pointer rounded-md px-0.5 py-0.5 text-center text-[10px] font-semibold uppercase tracking-wide transition-colors ${focusTeam && focusTeam === slotTeam[i + 1] ? 'bg-[var(--accent)]/15 text-[var(--accent)]' : 'text-[var(--muted)] hover:bg-[var(--surface2)]'}`}>
                  <span className="block leading-tight">Pick #{i + 1}</span>
                  {slotTeam[i + 1] && <TeamName manager={slotTeam[i + 1]} conf={conf} showLogo={false} wrap className="max-w-full justify-center text-[11px] normal-case tracking-normal text-[var(--text2)]" />}
                </div>
              ))}
              {rounds.map((round, ri) => (
                <React.Fragment key={round}>
                  <div style={{ gridColumn: 1, gridRow: ri + 2 }} className="flex flex-col items-center justify-center text-xs font-extrabold text-[var(--text2)]" title={Number(round) % 2 === 1 ? 'Picks run left to right' : 'Picks run right to left (snake)'}>
                    R{round}<span className="text-[13px] text-[var(--muted)]" aria-hidden="true">{Number(round) % 2 === 1 ? '→' : '←'}</span>
                  </div>
                  {picksByRound[round].map(p => {
                    const owner = rosterIdMap[p.roster_id] || null;
                    const flow = flowOf(p);
                    const FlowIcon = flow && FLOW_ICON[flow];
                    return (
                      <div key={p.pick_no} style={{ gridColumn: slotOf(p) + 1, gridRow: ri + 2 }} className="relative min-w-0"
                        onMouseEnter={() => setHoverTeam(owner)} onMouseLeave={() => setHoverTeam(null)}>
                        <DraftPickCard p={p} rosterIdMap={rosterIdMap} playersDB={playersDB} teamsPerRound={teamsPerRound} highlight={highlightFor(owner, p)} seasonPoints={seasonPoints} seasonPointsThrough={seasonPointsThrough} />
                        {/* Arrow in the gap pointing to the next pick, so the snake order reads at a glance. */}
                        {FlowIcon && (
                          <span aria-hidden="true" className={`pointer-events-none absolute z-10 flex h-4 w-4 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--accent)] shadow-sm transition-opacity ${FLOW_POS[flow]} ${focusTeam ? 'opacity-30' : ''}`}>
                            <FlowIcon size={12} strokeWidth={3} />
                          </span>
                        )}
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
