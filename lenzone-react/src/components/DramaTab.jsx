import React, { useState } from 'react';
import TeamMiniLogo from './TeamMiniLogo';

// Drama Meter: real-life player drama (suspensions, fights, holdouts, feuds...) rolled up to each
// fantasy team. Scored from live ESPN/Sleeper feeds plus a sourced history file; every point links
// to the headline behind it. `board` comes from buildDramaBoard (lib/dramaMeter.js).
export default function DramaTab({ board }) {
  const [open, setOpen] = useState(null);
  const max = Math.max(1, ...board.map(r => r.score));
  const quiet = board.every(r => r.score === 0);

  return (
    <div className="mx-auto max-w-3xl rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
      <h2 className="text-lg font-black text-[var(--text)]">Drama Meter</h2>
      <p className="mb-3 text-xs text-[var(--text2)]">
        Real-life drama around each team's players: suspensions, fines, fights, holdouts, trade demands, feuds and legal trouble, from current ESPN headlines and notes plus a sourced list of notable moments. Every point links to its source.
      </p>
      {quiet && (
        <div className="mb-3 rounded-md border border-[var(--border)]/80 bg-[var(--surface2)] p-3 text-xs text-[var(--text2)]">
          All quiet. None of the current headlines or notes about any rostered player mention drama.
        </div>
      )}
      <ul className="space-y-1">
        {board.map(r => (
          <li key={`${r.conf}:${r.manager}`} className="rounded-md border border-[var(--border)]/60 bg-[var(--surface)]">
            <button type="button" disabled={!r.players.length} onClick={() => setOpen(open === r.manager ? null : r.manager)}
              className="flex w-full items-center gap-2 p-2 text-left">
              <TeamMiniLogo manager={r.manager} />
              <span className="w-32 shrink-0 truncate text-xs font-bold text-[var(--text)]">{r.manager}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface2)]">
                <span className="block h-full rounded-full bg-orange-500" style={{ width: `${(r.score / max) * 100}%` }} />
              </span>
              <span className="w-7 text-right text-xs font-black tabular-nums text-[var(--text)]">{r.score}</span>
            </button>
            {open === r.manager && (
              <ul className="space-y-2 border-t border-[var(--border)]/60 p-2 text-xs text-[var(--text2)]">
                {r.players.map(p => (
                  <li key={p.player}>
                    <div className="font-bold text-[var(--text)]">
                      {p.player} <span className="font-normal">{[p.position, p.nflTeam].filter(Boolean).join(' · ')}</span> +{p.points}
                    </div>
                    {p.evidence.map(e => (
                      <div key={`${e.tag}|${e.text}`}>
                        <span className="font-bold">{e.tag}</span> · {e.date ? `${e.date} · ` : ''}{e.text}{' '}
                        {e.link
                          ? <a href={e.link} target="_blank" rel="noreferrer" className="underline">({e.source})</a>
                          : <span>({e.source})</span>}
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
