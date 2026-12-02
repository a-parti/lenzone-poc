import React, { useEffect, useState } from 'react';
import { X, ExternalLink } from 'lucide-react';
import { useMatchupPreview } from '../context/MatchupPreviewContext';
import { useEscapeKey } from './shared';
import { nextModalZ } from '../lib/modalStack';
import MyMatchups from './MyMatchups';
import TeamName from './TeamName';

// Global "quick look" at one team's week, opened from the Matchups tab's games list, the scores
// chart, the season grid and trophy cards -- the same scoreboard cards and head-to-head lineups as
// My Week (MyMatchups), with a button to jump to the Matchups tab for that week.
// computeIntra/computeInter (functions of (manager, conf, week)): small wrapper closures built in
// App.jsx around the existing getIntraInfo/getInterInfo builders, which already need afcSeason/
// nfcSeason/allStats/etc in scope -- this component stays a plain, focused presentational modal.
export default function MatchupPreviewModal({ computeIntra, computeInter, playoffFor = null, afcSlots, nfcSlots, standings, playersDB, weekProjections, byTeamWeek, onOpenFullMatchup }) {
  const { target, closePreview } = useMatchupPreview();
  useEscapeKey(closePreview);
  const [z, setZ] = useState(60);
  useEffect(() => { if (target) setZ(nextModalZ()); }, [target]);
  if (!target) return null;

  const { manager, conf, week } = target;
  const intra = computeIntra(manager, conf, week);
  const inter = computeInter(manager, conf, week);

  return (
    <div className="fixed inset-0 bg-[var(--bg)]/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" style={{ zIndex: z }} onClick={closePreview}>
      <div
        className="bg-[var(--surface)] border border-[var(--border)] rounded-t-xl sm:rounded-xl w-full sm:max-w-3xl shadow-2xl max-h-[92vh] sm:max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${manager} -- Week ${week} matchup preview`}
      >
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2 sm:px-4 shrink-0">
          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            <TeamName manager={manager} conf={conf} showLogo={false} className="font-display text-lg font-extrabold min-w-0" />
            <span className="whitespace-nowrap text-xs font-semibold text-[var(--muted)]">{conf} · Week {week}</span>
          </div>
          <button
            type="button"
            onClick={() => { onOpenFullMatchup(manager, week); closePreview(); }}
            className="hidden sm:inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--surface2)]"
          >
            Open Scoreboard <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button onClick={closePreview} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface2)]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto scroll-thin p-3 sm:p-4 space-y-3">
          <MyMatchups
            key={`${manager}-${week}`} manager={manager} conf={conf} intra={intra} inter={inter}
            afcSlots={afcSlots} nfcSlots={nfcSlots} standings={standings} playersDB={playersDB}
            weekProjections={weekProjections} byTeamWeek={byTeamWeek} week={week}
            playoff={playoffFor ? playoffFor(manager, conf, week) : null}
          />
          <button
            type="button"
            onClick={() => { onOpenFullMatchup(manager, week); closePreview(); }}
            className="sm:hidden w-full flex min-h-10 items-center justify-center gap-2 text-sm font-bold rounded-lg bg-[var(--accent)] text-[var(--accent-text)]"
          >
            Open Scoreboard <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
