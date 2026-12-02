import React, { useState } from 'react';
import { CONF_STYLES } from '../lib/theme';
import { SkeletonRows } from './shared';
import { CardHeader, Segmented } from './ui';
import RosterList from './RosterList';
import TeamName from './TeamName';
import { scoringFieldFor, computeTeamWeeklyTotals } from '../lib/players';
import { useNameDisplay } from '../context/NameDisplayContext';

const CONF_OPTIONS = [{ value: 'ALL', label: 'Both' }, { value: 'AFC', label: 'AFC' }, { value: 'NFC', label: 'NFC' }];

const SORT_OPTIONS = {
  DEFAULT: { label: "Default", accessor: null },
  PROJECTED_DESC: { label: "Projected Total (High to Low)", accessor: r => r.teamTotals.projectedAll, dir: -1 },
  ACTUAL_DESC: { label: "Actual Total (High to Low)", accessor: r => r.teamTotals.actualPosted, dir: -1 }
};

// Always opens on every roster in both conferences -- no filter pre-applied from "I am".
export default function RosterTab({ afcData, nfcData, afcSeason, nfcSeason, playersDB, playersLoading, weekProjections, selectedWeek, setSelectedWeek, seasonWeeks, byTeamWeek }) {
  const { mode, displayName, managerName } = useNameDisplay();
  const [conf, setConf] = useState('ALL');
  const [team, setTeam] = useState('ALL');
  const [sortKey, setSortKey] = useState('DEFAULT');
  const [open, setOpen] = useState(() => new Set());

  const afcFallbackField = scoringFieldFor(afcData.receptionPoints || 0);
  const nfcFallbackField = scoringFieldFor(nfcData.receptionPoints || 0);

  const pool = [
    ...(conf !== 'NFC' ? afcData.rosters.map(r => ({
      ...r, conf: 'AFC', startingSlots: afcData.startingSlots || [], irSlotCount: afcData.irSlotCount || 0,
      scoringSettings: afcData.scoringSettings, fallbackField: afcFallbackField,
      playersPoints: afcSeason?.rosterSnapshotByWeek?.[selectedWeek]?.[r.manager]?.playersPoints
    })) : []),
    ...(conf !== 'AFC' ? nfcData.rosters.map(r => ({
      ...r, conf: 'NFC', startingSlots: nfcData.startingSlots || [], irSlotCount: nfcData.irSlotCount || 0,
      scoringSettings: nfcData.scoringSettings, fallbackField: nfcFallbackField,
      playersPoints: nfcSeason?.rosterSnapshotByWeek?.[selectedWeek]?.[r.manager]?.playersPoints
    })) : [])
  ].map(r => ({
    ...r,
    teamTotals: computeTeamWeeklyTotals(
      r.starters, weekProjections, r.scoringSettings, r.fallbackField, r.playersPoints,
      { playersDB, byTeamWeek, week: selectedWeek }
    )
  }));
  const visible = team === 'ALL' ? pool : pool.filter(r => r.manager === team);
  const sortDef = SORT_OPTIONS[sortKey];
  const sorted = sortDef.accessor
    ? [...visible].sort((a, b) => {
        const av = sortDef.accessor(a), bv = sortDef.accessor(b);
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        return (av - bv) * sortDef.dir;
      })
    : visible;

  const rowKey = (r) => `${r.conf}-${r.manager}`;
  // A lone team (picked from the Team menu) opens on its own; otherwise teams stay folded until tapped.
  const isOpen = (r) => visible.length === 1 || open.has(rowKey(r));
  const allOpen = visible.length > 0 && visible.every(isOpen);
  const toggle = (r) => setOpen(prev => {
    const next = new Set(prev);
    if (next.has(rowKey(r))) next.delete(rowKey(r)); else next.add(rowKey(r));
    return next;
  });
  const toggleAll = () => setOpen(allOpen ? new Set() : new Set(visible.map(rowKey)));
  const SELECT_CLS = "min-h-10 bg-[var(--bg)] border border-[var(--border)]/80 text-sm rounded-lg px-2 text-[var(--text)] max-w-[10rem]";

  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-sm overflow-hidden">
      <CardHeader title="Rosters" meta={`${visible.length} ${visible.length === 1 ? 'team' : 'teams'}, Week ${selectedWeek}`}>
        <Segmented size="sm" ariaLabel="Conference" options={CONF_OPTIONS} value={conf} onChange={(v) => { setConf(v); setTeam('ALL'); }} />
        <select aria-label="Team" value={team} onChange={(e) => setTeam(e.target.value)} className={SELECT_CLS}>
          <option value="ALL">All teams</option>
          {pool.map(r => <option key={rowKey(r)} value={r.manager}>{displayName(r.manager, r.conf)}</option>)}
        </select>
        <select aria-label="Week" value={selectedWeek} onChange={(e) => setSelectedWeek(Number(e.target.value))} className={SELECT_CLS}>
          {Array.from({ length: seasonWeeks }, (_, i) => i + 1).map(w => (
            <option key={w} value={w}>Week {w}</option>
          ))}
        </select>
        <select aria-label="Sort teams by" value={sortKey} onChange={(e) => setSortKey(e.target.value)} className={SELECT_CLS}>
          {Object.entries(SORT_OPTIONS).map(([key, opt]) => (
            <option key={key} value={key}>{opt.label}</option>
          ))}
        </select>
        {visible.length > 1 && (
          <button
            type="button" onClick={toggleAll}
            className="min-h-10 rounded-full border border-[var(--border2)] bg-[var(--surface)] px-4 text-sm font-bold text-[var(--accent)] transition-colors hover:bg-[var(--surface2)]"
          >
            {allOpen ? 'Collapse all' : 'Expand all'}
          </button>
        )}
      </CardHeader>

      {playersLoading && <div className="p-4"><SkeletonRows rows={4} /></div>}
      {!playersLoading && pool.length === 0 && (
        <div className="p-4 text-sm text-[var(--muted)]">Rosters aren't available yet. Try again in a minute.</div>
      )}

      {['AFC', 'NFC'].map(c => {
        const rows = sorted.filter(r => r.conf === c);
        if (!rows.length) return null;
        return (
          <section key={c} className={`border-t-2 first:border-t-0 ${CONF_STYLES[c].border}`}>
            <div className="grid grid-cols-1 items-start md:grid-cols-2 gap-x-4 px-3 sm:px-4">
              {rows.map(r => {
                const real = managerName(r.manager, r.conf);
                const secondary = mode === 'managers' ? (real ? r.manager : null) : real;
                const opened = isOpen(r);
                const total = r.teamTotals?.actualPosted ?? r.teamTotals?.projectedAll;
                return (
                  <div key={rowKey(r)} className="border-b border-[var(--border)]/60 py-1">
                    <div className="flex min-h-11 items-center gap-2">
                      <button
                        type="button" onClick={() => toggle(r)} aria-expanded={opened} aria-label={`${opened ? 'Hide' : 'Show'} roster`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text2)] hover:bg-[var(--surface2)]"
                      >
                        <span className={`inline-block text-xs transition-transform ${opened ? 'rotate-90' : ''}`}>▶</span>
                      </button>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${CONF_STYLES[r.conf].badge}`}>{r.conf}</span>
                      <div className="min-w-0 flex-1 overflow-hidden leading-tight">
                        <TeamName manager={r.manager} conf={r.conf} className="font-bold" />
                        {secondary && <div className="truncate text-xs font-medium text-[var(--muted)]">{secondary}</div>}
                      </div>
                      {total != null && (
                        <span className="shrink-0 font-mono text-sm font-bold text-[var(--text2)]" title={r.teamTotals.actualPosted != null ? 'Points posted this week' : 'Projected points this week'}>
                          {total.toFixed(2)}
                        </span>
                      )}
                    </div>
                    {opened && (
                      <div className="pb-2 pt-1">
                        <RosterList
                          roster={r} startingSlots={r.startingSlots} irSlotCount={r.irSlotCount} playersDB={playersDB}
                          weekProjections={weekProjections} scoringSettings={r.scoringSettings} fallbackField={r.fallbackField}
                          playersPoints={r.playersPoints} byTeamWeek={byTeamWeek} week={selectedWeek}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
