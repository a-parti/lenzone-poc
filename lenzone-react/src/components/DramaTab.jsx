import React, { useState } from 'react';
import TeamMiniLogo from './TeamMiniLogo';
import { FunCard, ConfTag, TeamNameStack, MeterScale } from './FunVisuals';
import { useNameDisplay } from '../context/NameDisplayContext';
import { useRosterModal } from '../context/RosterModalContext';

// Drama Meter: real-life player drama (suspensions, fights, holdouts, feuds...) rolled up to each
// fantasy team. Scored from live ESPN/Sleeper feeds plus a sourced history file; every point links
// to the headline behind it. `board` comes from buildDramaBoard (lib/dramaMeter.js).
export default function DramaTab({ board }) {
  const [open, setOpen] = useState(null);
  const { displayName } = useNameDisplay();
  const { openRoster } = useRosterModal();
  const max = Math.max(1, ...board.map(r => r.score));
  const quiet = board.every(r => r.score === 0);
  const rowKey = (r) => `${r.conf}:${r.manager}`;

  const shade = (r, color) => `color-mix(in srgb, ${color} ${Math.round(15 + 85 * (r.score / max))}%, var(--border2))`;
  const sorted = [...board].sort((a, b) => b.score - a.score);
  const groups = [
    { key: 'full', label: 'Full drama', color: 'var(--coral)', rows: sorted.filter(r => r.score > 0 && r.score >= max * 0.5) },
    { key: 'some', label: 'Some drama', color: 'var(--live)', rows: sorted.filter(r => r.score > 0 && r.score < max * 0.5) },
    { key: 'quiet', label: 'All quiet', color: 'var(--muted)', rows: sorted.filter(r => r.score === 0) }
  ].filter(g => g.rows.length);

  const renderRow = (r) => {
    const k = rowKey(r);
    const isOpen = open === k;
    const n = r.players.length;
    const color = r.score >= max * 0.5 ? 'var(--coral)' : 'var(--live)';
    return (
      <div key={k}>
        <button type="button" disabled={!n} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : k)}
          className="w-full min-h-10 grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,13rem)_1fr_minmax(7.5rem,11rem)] items-center gap-x-3 gap-y-1 py-1.5 text-left hover:bg-[var(--surface2)]/60 px-1 disabled:cursor-default disabled:hover:bg-transparent"
          title={`${displayName(r.manager, r.conf)}: drama score ${r.score} from ${n} player${n === 1 ? '' : 's'}`}>
          <span className="order-1 sm:order-none flex items-center gap-1.5 min-w-0">
            <TeamMiniLogo manager={r.manager} size={20} />
            <TeamNameStack manager={r.manager} conf={r.conf} />
            <ConfTag conf={r.conf} />
          </span>
          <span className="order-3 col-span-2 sm:order-none sm:col-span-1 relative h-4">
            <span className="absolute -inset-y-1.5 left-1/4 border-l border-dashed border-[var(--border)]" />
            <span className="absolute -inset-y-1.5 left-1/2 border-l border-dashed border-[var(--border)]" />
            <span className="absolute -inset-y-1.5 left-3/4 border-l border-dashed border-[var(--border)]" />
            {r.score > 0 && <span className="absolute top-0.5 bottom-0.5 left-0 rounded"
              style={{ width: `${(r.score / max) * 100}%`, background: `linear-gradient(90deg, color-mix(in srgb, ${color} 35%, transparent), ${color})`, boxShadow: `0 0 10px ${color}` }} />}
          </span>
          <span className="order-2 sm:order-none text-right leading-tight">
            <span className={`block text-xs font-black ${r.score === 0 ? 'text-[var(--muted)]' : ''}`} style={r.score ? { color } : undefined}>{r.score}</span>
            <span className="block whitespace-nowrap text-[11px] font-medium text-[var(--muted)]">{n} player{n === 1 ? '' : 's'}</span>
          </span>
        </button>
        {isOpen && (
          <div className="mb-2 ml-1 border-l-2 pl-3 sm:ml-7" style={{ borderColor: color }}>
            <ul className="divide-y divide-[var(--border)]/70 text-xs text-[var(--text2)]">
              {r.players.map(p => (
                <li key={p.player} className="py-2">
                  <div className="font-bold text-[var(--text)]">
                    {p.player} <span className="font-medium text-[var(--muted)]">{[p.position, p.nflTeam].filter(Boolean).join(' · ')}</span>
                    <span className="ml-1 font-black" style={{ color }}>+{p.points}</span>
                  </div>
                  {p.evidence.map(e => (
                    <div key={`${e.tag}|${e.text}`} className="mt-0.5 leading-snug">
                      <span className="font-bold text-[var(--text)]">{e.tag}</span> · {e.date ? `${e.date} · ` : ''}{e.text}{' '}
                      {e.link
                        ? <a href={e.link} target="_blank" rel="noreferrer" className="underline">({e.source})</a>
                        : <span>({e.source})</span>}
                    </div>
                  ))}
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => openRoster(r.manager, r.conf)}
              className="min-h-10 text-xs font-bold text-[var(--accent)] underline">Open roster</button>
          </div>
        )}
      </div>
    );
  };

  return (
    <FunCard
      chartId="drama-meter"
      title="Drama Meter"
      subtitle="Real-life headlines around each team's players. Tap a team to see why."
    >
      {quiet && (
        <p className="pb-2 text-center text-sm text-[var(--muted)]">
          All quiet. No current headlines or notes about any rostered player mention drama.
        </p>
      )}
      <div className="divide-y divide-[var(--border2)]">
        {!quiet && <MeterScale stops={[[0, '0'], [25, String(Math.round(max / 4))], [50, String(Math.round(max / 2))], [75, String(Math.round(max * 0.75))], [100, String(max)]]} />}
        {groups.map(g => (
          <div key={g.key} className="py-1.5">
            <div className="flex items-center gap-2 px-1 py-1">
              <span className="text-[11px] font-black uppercase tracking-[0.18em] whitespace-nowrap" style={{ color: g.color }}>{g.label}</span>
              <span className="h-[3px] flex-1 rounded-full"
                style={{ background: `linear-gradient(90deg, ${shade(g.rows[0], g.color)}, ${shade(g.rows[g.rows.length - 1], g.color)})` }} />
            </div>
            <div className="divide-y divide-[var(--border)]/70">
              {g.rows.map(renderRow)}
            </div>
          </div>
        ))}
      </div>
    </FunCard>
  );
}
