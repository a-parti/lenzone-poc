import React, { useMemo, useState, useEffect } from 'react';
import { PositionBadge, InjuryBadge, NflTeamTag, SkeletonRows } from './shared';
import TeamName from './TeamName';
import { playerLabel, buildOwnerMap, buildAcquisitionHistory } from '../lib/players';
import PlayerNameButton from './PlayerNameButton';
import { CardHeader, Segmented, ShowMore } from './ui';

const PAGE = 25;
const POSITION_OPTIONS = ["ALL", "QB", "RB", "WR", "TE", "FLEX", "K", "DEF"].map(p => ({ value: p, label: p === 'ALL' ? 'All' : p }));
const CONF_OPTIONS = [{ value: 'ALL', label: 'Both' }, { value: 'AFC', label: 'AFC' }, { value: 'NFC', label: 'NFC' }];
const STATUS_OPTIONS = [{ value: 'rostered', label: 'Rostered' }, { value: 'available', label: 'Available' }, { value: 'all', label: 'Everyone' }];
const SELECT_CLS = "min-h-10 bg-[var(--bg)] border border-[var(--border)]/80 text-sm rounded-lg px-2 text-[var(--text)] min-w-0 flex-1 sm:flex-none sm:max-w-[10rem]";

const SORT_ACCESSORS = {
  name: r => r.name.toLowerCase(),
  position: r => r.position || '',
  afcOwner: r => (r.afcOwner || '').toLowerCase(),
  afcAcquired: r => r.afcHistory?.length ? r.afcHistory[0].sortValue : Infinity,
  nfcOwner: r => (r.nfcOwner || '').toLowerCase(),
  nfcAcquired: r => r.nfcHistory?.length ? r.nfcHistory[0].sortValue : Infinity
};

function SortHeader({ label, sortKey, activeKey, dir, onClick }) {
  const active = sortKey === activeKey;
  return (
    <th className="py-2.5 px-3 sm:px-4 whitespace-nowrap cursor-pointer select-none hover:text-[var(--text)] transition-colors duration-150" onClick={() => onClick(sortKey)}>
      <span className="inline-flex items-center gap-1">
        {label}
        <span className={`text-[11px] ${active ? "text-[var(--text2)]" : "text-[var(--muted)]"}`}>{active && dir === 'desc' ? "▼" : "▲"}</span>
      </span>
    </th>
  );
}

const FANTASY_POSITIONS = ["QB", "RB", "WR", "TE", "K", "DEF"];
const FLEX_POSITIONS = ["RB", "WR", "TE"];

export default function PlayersTab({ afcData, nfcData, afcDraft, nfcDraft, afcTransactions, nfcTransactions, afcManagers, nfcManagers, playersDB, playersLoading, focusManager, focusConf }) {
  const [search, setSearch] = useState('');
  const [position, setPosition] = useState('ALL');
  const [confFilter, setConfFilter] = useState(focusConf || 'ALL');
  const [teamFilter, setTeamFilter] = useState(focusManager || 'ALL');
  const [nflTeamFilter, setNflTeamFilter] = useState('ALL');
  // rostered = anyone who has been on a roster this season; available = nobody owns them now;
  // all = every fantasy-position player in the NFL database.
  const [status, setStatus] = useState('rostered');
  const [sortKey, setSortKey] = useState('afcAcquired');
  const [sortDir, setSortDir] = useState('asc');
  const [shown, setShown] = useState(PAGE);
  const rosteredOnly = status === 'rostered';

  useEffect(() => {
    if (focusManager && focusConf) {
      setConfFilter(focusConf);
      setTeamFilter(focusManager);
    }
  }, [focusManager, focusConf]);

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

  const rows = useMemo(() => {
    const buildRow = (id) => {
      const { name, position, team, number, injuryStatus, depthChart } = playerLabel(playersDB, id);
      return {
        id,
        name: playersDB[id] ? name : `Player ${id}`,
        position,
        nflTeam: team,
        number,
        injuryStatus,
        depthChart,
        afcOwner: afcOwners[id] || null,
        nfcOwner: nfcOwners[id] || null,
        afcHistory: afcHistory[id] || null,
        nfcHistory: nfcHistory[id] || null
      };
    };

    if (rosteredOnly) {
      const ids = new Set([
        ...Object.keys(afcOwners), ...Object.keys(nfcOwners),
        ...Object.keys(afcHistory), ...Object.keys(nfcHistory)
      ]);
      return [...ids].map(buildRow);
    }

    // Full NFL player universe, limited to fantasy-relevant positions to keep the list meaningful
    return Object.keys(playersDB)
      .filter(id => FANTASY_POSITIONS.includes(playersDB[id]?.position))
      .map(buildRow);
  }, [afcOwners, nfcOwners, afcHistory, nfcHistory, playersDB, rosteredOnly]);

  const nflTeamOptions = useMemo(
    () => [...new Set(rows.map(r => r.nflTeam).filter(Boolean))].sort(),
    [rows]
  );
  const fantasyTeamOptions = confFilter === 'NFC' ? nfcManagers : confFilter === 'AFC' ? afcManagers : [...afcManagers, ...nfcManagers];

  const handleSort = (key) => {
    if (key === sortKey) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const q = search.trim().toLowerCase();
  const sorted = useMemo(() => {
    const filtered = rows
    .filter(r => status !== 'available' || (!r.afcOwner && !r.nfcOwner))
    .filter(r => position === 'ALL' || (position === 'FLEX' ? FLEX_POSITIONS.includes(r.position) : r.position === position))
    .filter(r => nflTeamFilter === 'ALL' || r.nflTeam === nflTeamFilter)
    .filter(r => !q || r.name.toLowerCase().includes(q))
    .filter(r => {
      if (confFilter === 'AFC') return !!r.afcOwner || !!r.afcHistory;
      if (confFilter === 'NFC') return !!r.nfcOwner || !!r.nfcHistory;
      return true;
    })
    .filter(r => teamFilter === 'ALL' || r.afcOwner === teamFilter || r.nfcOwner === teamFilter);

    return [...filtered].sort((a, b) => {
      const av = SORT_ACCESSORS[sortKey](a);
      const bv = SORT_ACCESSORS[sortKey](b);
      const cmp = typeof av === 'string' ? av.localeCompare(bv) : av - bv;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, status, position, nflTeamFilter, q, confFilter, teamFilter, sortKey, sortDir]);

  // Any filter change goes back to the first page.
  const reset = (setter) => (v) => { setter(v); setShown(PAGE); };
  const browsing = !q && position === 'ALL' && nflTeamFilter === 'ALL' && confFilter === 'ALL' && teamFilter === 'ALL';

  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-sm overflow-hidden">
      <CardHeader title="Player Search" meta={playersLoading ? null : `${sorted.length.toLocaleString()} ${sorted.length === 1 ? 'player' : 'players'}`}>
        <input
          type="search" value={search} onChange={(e) => reset(setSearch)(e.target.value)}
          placeholder="Search by name" aria-label="Search by player name"
          className="min-h-10 w-full min-w-0 sm:w-44 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
        />
        <Segmented size="sm" ariaLabel="Rostered or available" options={STATUS_OPTIONS} value={status} onChange={reset(setStatus)} />
      </CardHeader>
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-3 py-2 sm:px-4">
        <div className="max-w-full overflow-x-auto"><Segmented size="sm" ariaLabel="Position" options={POSITION_OPTIONS} value={position} onChange={reset(setPosition)} /></div>
        <Segmented size="sm" ariaLabel="Conference" options={CONF_OPTIONS} value={confFilter} onChange={(v) => { reset(setConfFilter)(v); setTeamFilter('ALL'); }} />
        <select aria-label="Fantasy team" value={teamFilter} onChange={(e) => reset(setTeamFilter)(e.target.value)} className={SELECT_CLS}>
          <option value="ALL">All teams</option>
          {fantasyTeamOptions.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
        <select aria-label="NFL team" value={nflTeamFilter} onChange={(e) => reset(setNflTeamFilter)(e.target.value)} className={SELECT_CLS}>
          <option value="ALL">All NFL teams</option>
          {nflTeamOptions.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      {browsing && !playersLoading && (
        <p className="border-b border-[var(--border)] px-3 py-1.5 text-xs text-[var(--muted)] sm:px-4">
          Showing everyone, {PAGE} at a time. Search or filter to narrow it down.
        </p>
      )}

      {playersLoading && <div className="p-4"><SkeletonRows rows={4} /></div>}

      <div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-[var(--text2)]">
            <thead className="bg-[var(--bg)]/80 tracking-wider text-xs uppercase font-semibold text-[var(--text2)] border-b border-[var(--border)]/80">
              <tr>
                <SortHeader label="Player" sortKey="name" activeKey={sortKey} dir={sortDir} onClick={handleSort} />
                <SortHeader label="Pos" sortKey="position" activeKey={sortKey} dir={sortDir} onClick={handleSort} />
                <SortHeader label="AFC Owner" sortKey="afcOwner" activeKey={sortKey} dir={sortDir} onClick={handleSort} />
                <SortHeader label="AFC Acquired" sortKey="afcAcquired" activeKey={sortKey} dir={sortDir} onClick={handleSort} />
                <SortHeader label="NFC Owner" sortKey="nfcOwner" activeKey={sortKey} dir={sortDir} onClick={handleSort} />
                <SortHeader label="NFC Acquired" sortKey="nfcAcquired" activeKey={sortKey} dir={sortDir} onClick={handleSort} />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]/60">
              {sorted.slice(0, shown).map(r => (
                <tr key={r.id} className="hover:bg-[var(--surface2)]/30 transition-colors [&>td]:!py-2 [&>td]:!px-3 [&>td:first-child]:!pl-4 sm:[&>td:first-child]:!pl-4">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <PlayerNameButton playerId={r.id} name={r.name} position={r.position} className="font-bold text-[var(--text)]" />
                      <NflTeamTag team={r.nflTeam} number={r.number} />
                      <InjuryBadge status={r.injuryStatus} />
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      <PositionBadge position={r.position} />
                      {r.depthChart && (
                        <span className="text-[11px] font-mono text-[var(--muted)] bg-[var(--surface2)]/60 px-1.5 py-0.5 rounded">{r.depthChart}</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    {r.afcOwner ? <TeamName manager={r.afcOwner} conf="AFC" /> : <span className="text-[var(--muted)] italic">Unrostered</span>}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[var(--text2)]">
                    {r.afcHistory ? (
                      <div className="space-y-0.5">
                        {r.afcHistory.map((e, i) => <p key={i}>{e.label}</p>)}
                      </div>
                    ) : "Undrafted / FA"}
                  </td>
                  <td className="py-3 px-4">
                    {r.nfcOwner ? <TeamName manager={r.nfcOwner} conf="NFC" /> : <span className="text-[var(--muted)] italic">Unrostered</span>}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[var(--text2)]">
                    {r.nfcHistory ? (
                      <div className="space-y-0.5">
                        {r.nfcHistory.map((e, i) => <p key={i}>{e.label}</p>)}
                      </div>
                    ) : "Undrafted / FA"}
                  </td>
                </tr>
              ))}
              {sorted.length === 0 && (
                <tr><td colSpan={6} className="py-6 px-4 text-center text-[var(--muted)]">No players match. Try a shorter name or clear a filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <ShowMore shown={shown} total={sorted.length} step={PAGE} onMore={() => setShown(s => s + PAGE)} />
      </div>
    </div>
  );
}
