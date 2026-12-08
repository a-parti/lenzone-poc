import React, { useMemo, useState } from 'react';
import { CONF_STYLES } from '../lib/theme';
import { PositionBadge, InjuryBadge, NflTeamTag, SkeletonRows } from './shared';
import { CardHeader, Segmented, ShowMore } from './ui';
import { playerLabel } from '../lib/players';
import TeamName from './TeamName';
import PlayerNameButton from './PlayerNameButton';

function normalize(txns, rosterIdMap, confLabel, types) {
  return txns
    .filter(t => t.status === 'complete' && types.includes(t.type))
    .map(t => {
      const byManager = {};
      const bump = (rosterId) => {
        const manager = rosterIdMap[rosterId] || `Roster ${rosterId}`;
        if (!byManager[manager]) byManager[manager] = { manager, adds: [], drops: [] };
        return byManager[manager];
      };
      if (t.adds) Object.entries(t.adds).forEach(([playerId, rosterId]) => bump(rosterId).adds.push(playerId));
      if (t.drops) Object.entries(t.drops).forEach(([playerId, rosterId]) => bump(rosterId).drops.push(playerId));
      // FAAB spent -- only meaningful for waiver claims (Sleeper's own field, verified live against
      // both leagues: a FAAB-bidding league puts the real dollar amount here, e.g. waiver_bid: 2). A
      // free agent add always costs nothing, and a priority-based (non-FAAB) waiver league still has
      // no bid to show -- both read as a plain $0 rather than omitting the figure, so "did this cost
      // anything" is always visible at a glance instead of only sometimes.
      if (t.type === 'waiver' || t.type === 'free_agent') {
        Object.values(byManager).forEach(team => { team.faab = t.type === 'waiver' ? (t.settings?.waiver_bid || 0) : 0; });
      }

      // Trades can include FAAB too (Sleeper's waiver_budget: who sent how many dollars to whom).
      if (t.type === 'trade') {
        (t.waiver_budget || []).forEach(b => {
          bump(b.receiver).faabNet = (bump(b.receiver).faabNet || 0) + b.amount;
          bump(b.sender).faabNet = (bump(b.sender).faabNet || 0) - b.amount;
        });
      }

      return {
        id: t.transaction_id,
        conf: confLabel,
        type: t.type,
        created: t.created,
        week: t.leg || null,
        teams: Object.values(byManager)
      };
    })
    .filter(t => t.teams.length > 0);
}

const TYPE_FILTERS = {
  ALL: ['waiver', 'free_agent', 'trade'],
  TRADES: ['trade'],
  WAIVERS: ['waiver'],
  ADDS: ['free_agent']
};
const TYPE_OPTIONS = [
  { value: 'ALL', label: 'All' }, { value: 'TRADES', label: 'Trades' },
  { value: 'WAIVERS', label: 'Waivers' }, { value: 'ADDS', label: 'Adds/Drops' }
];
const CONF_OPTIONS = [{ value: 'ALL', label: 'Both' }, { value: 'AFC', label: 'AFC' }, { value: 'NFC', label: 'NFC' }];
const EMPTY_LABELS = {
  ALL: "No moves yet this season.", TRADES: "No trades yet this season.",
  WAIVERS: "No waiver claims yet this season.", ADDS: "No free agent adds yet this season."
};
const PAGE = 30;

// One added or dropped player as an inline chip: +/-, name, position / NFL team / injury tags.
function MovePlayer({ playerId, sign, playersDB }) {
  const { name, position, team: nflTeam, number, injuryStatus } = playerLabel(playersDB, playerId);
  const tone = sign === '+' ? 'text-[var(--pos)]' : 'text-[var(--neg)]';
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-1 text-sm">
      <span className={`${tone} font-bold shrink-0`}>{sign}</span>
      <PlayerNameButton playerId={playerId} name={name} position={position} className={`${tone} font-bold whitespace-nowrap`} />
      <PositionBadge position={position} />
      <NflTeamTag team={nflTeam} number={number} />
      <InjuryBadge status={injuryStatus} />
    </span>
  );
}

// One column of players, one per line, so every row lines up: added (+) or dropped (-).
function PlayerColumn({ ids, sign, playersDB }) {
  return (
    <span className="flex min-w-0 flex-col gap-y-0.5">
      {ids.map(id => <MovePlayer key={`${sign}-${id}`} playerId={id} sign={sign} playersDB={playersDB} />)}
    </span>
  );
}

// FAAB column: a waiver bid (or $0 for a free pickup), or dollars a trade side received / sent.
function FaabCell({ team, type }) {
  if (type === 'waiver' || type === 'free_agent') {
    const amt = team.faab || 0;
    return <span className={`font-mono text-xs font-bold tabular-nums ${amt > 0 ? 'text-[var(--live)]' : 'text-[var(--muted)]'}`}>${amt}</span>;
  }
  if (team.faabNet > 0) return <span className="font-mono text-xs font-bold tabular-nums text-[var(--pos)]">+${team.faabNet}</span>;
  if (team.faabNet < 0) return <span className="font-mono text-xs font-bold tabular-nums text-[var(--neg)]">-${-team.faabNet}</span>;
  return <span className="text-xs text-[var(--muted)]">—</span>;
}

function FaabTags({ team }) {
  return (
    <>
      {team.faab > 0 && (
        <span className="text-[11px] font-bold font-mono px-1.5 py-0.5 rounded shrink-0 bg-[var(--live)]/15 text-[var(--live)]">${team.faab} FAAB</span>
      )}
      {team.faabNet > 0 && (
        <span className="text-[11px] font-bold font-mono px-1.5 py-0.5 rounded shrink-0 bg-[var(--pos)]/15 text-[var(--pos)]">+${team.faabNet} FAAB</span>
      )}
      {team.faabNet < 0 && (
        <span className="text-[11px] font-bold font-mono px-1.5 py-0.5 rounded shrink-0 bg-[var(--neg)]/15 text-[var(--neg)]">-${-team.faabNet} FAAB</span>
      )}
    </>
  );
}

const TYPE_LABEL = { trade: 'Trade', waiver: 'Waiver', free_agent: 'Add/Drop' };

// One row per move, in fixed columns so every row lines up: conference, team, players added (+),
// players dropped (-), then type and time. A trade has a line per side, each listing what that side
// got (the other side's "-" would just repeat it). Phones stack the team above its players.
const MOVE_GRID = 'grid grid-cols-1 gap-x-3 gap-y-0.5 sm:grid-cols-[9.5rem_minmax(0,1fr)_minmax(0,1fr)_3.5rem] sm:items-start';
function MoveItem({ t, playersDB }) {
  const trade = t.type === 'trade' && t.teams.length > 1;
  return (
    <div data-move className="flex min-h-11 items-start gap-x-2 px-3 py-1.5 sm:px-4">
      <span className={`mt-0.5 w-9 shrink-0 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold ${CONF_STYLES[t.conf].badge}`}>{t.conf}</span>
      <div className="min-w-0 flex-1 space-y-1">
        {t.teams.map(team => (
          <div key={team.manager} className={`${MOVE_GRID} text-sm`}>
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
              <TeamName manager={team.manager} conf={t.conf} showLogo={false} className="min-w-0 truncate font-bold" />
              {trade && <span className="text-xs text-[var(--muted)]">gets</span>}
              <span className="sm:hidden"><FaabTags team={team} /></span>
            </span>
            <PlayerColumn ids={team.adds} sign="+" playersDB={playersDB} />
            {trade ? <span className="hidden sm:block" /> : <PlayerColumn ids={team.drops} sign="-" playersDB={playersDB} />}
            <span className="hidden sm:block sm:text-right"><FaabCell team={team} type={t.type} /></span>
          </div>
        ))}
      </div>
      <span className="w-16 shrink-0 text-right text-[11px] leading-tight text-[var(--muted)]">
        <span className="block font-semibold uppercase tracking-wide">{TYPE_LABEL[t.type]}</span>
        {t.created && <span className="block">{relativeTime(t.created)}</span>}
      </span>
    </div>
  );
}

// NFL week of a move (Sleeper's `leg`), else a dated bucket.
function groupLabel(t) {
  return t.week ? `Week ${t.week}` : 'Earlier';
}

// "2h ago" for recent moves, "Tue, Oct 1" after a week.
function relativeTime(ms) {
  const mins = Math.floor((Date.now() - ms) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function ActivityTab({ afcTransactions, nfcTransactions, afcRosterIdMap, nfcRosterIdMap, playersDB, loading }) {
  const [conf, setConf] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const [shown, setShown] = useState(PAGE);
  const types = TYPE_FILTERS[typeFilter];

  const combined = useMemo(() => [
    ...(conf !== 'NFC' ? normalize(afcTransactions, afcRosterIdMap, 'AFC', types) : []),
    ...(conf !== 'AFC' ? normalize(nfcTransactions, nfcRosterIdMap, 'NFC', types) : [])
  ].sort((a, b) => (b.created || 0) - (a.created || 0)), [afcTransactions, nfcTransactions, afcRosterIdMap, nfcRosterIdMap, conf, types]);

  const changeConf = (v) => { setConf(v); setShown(PAGE); };
  const changeType = (v) => { setTypeFilter(v); setShown(PAGE); };

  // Group the visible moves by week (newest first); a header row per group, dividers between rows.
  const visible = combined.slice(0, shown);
  const groups = [];
  visible.forEach(t => {
    const label = groupLabel(t);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(t);
    else groups.push({ label, items: [t] });
  });

  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-sm overflow-hidden">
      <CardHeader title="Activity" meta={loading ? null : `${combined.length.toLocaleString()} ${combined.length === 1 ? 'move' : 'moves'}, newest first`}>
        <Segmented size="sm" ariaLabel="Type of move" options={TYPE_OPTIONS} value={typeFilter} onChange={changeType} />
        <Segmented size="sm" ariaLabel="Conference" options={CONF_OPTIONS} value={conf} onChange={changeConf} />
      </CardHeader>

      {!loading && combined.length > 0 && (
        <div className="hidden items-center gap-x-2 border-b border-[var(--border)]/60 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[var(--muted)] sm:flex sm:px-4">
          <span className="w-9 shrink-0" />
          <span className={`${MOVE_GRID} min-w-0 flex-1`}><span>Team</span><span className="text-[var(--pos)]">+ Added</span><span className="text-[var(--neg)]">- Dropped</span><span className="text-right">FAAB</span></span>
          <span className="w-16 shrink-0 text-right">Type</span>
        </div>
      )}
      {loading && <div className="p-3"><SkeletonRows rows={4} /></div>}
      {!loading && combined.length === 0 && <div className="p-3 text-sm text-[var(--muted)]">{EMPTY_LABELS[typeFilter]}</div>}

      {groups.map(g => (
        <section key={g.label} aria-label={g.label}>
          <h4 className="sticky top-0 z-10 flex items-baseline justify-between border-b border-[var(--border)]/60 bg-[var(--surface2)] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[var(--text2)] sm:px-4">
            {g.label}
            <span className="font-semibold normal-case tracking-normal text-[var(--muted)]">{g.items.length} {g.items.length === 1 ? 'move' : 'moves'}</span>
          </h4>
          <div className="divide-y divide-[var(--border)]/50">
            {g.items.map(t => <MoveItem key={`${t.conf}-${t.id}`} t={t} playersDB={playersDB} />)}
          </div>
        </section>
      ))}
      <ShowMore shown={shown} total={combined.length} step={PAGE} onMore={() => setShown(s => s + PAGE)} />
    </div>
  );
}
