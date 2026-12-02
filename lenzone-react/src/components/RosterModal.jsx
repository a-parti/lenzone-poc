import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useRosterModal } from '../context/RosterModalContext';
import { useTeamLogo } from '../context/TeamLogoContext';
import { Zoomable } from '../context/ImageLightboxContext';
import RosterList from './RosterList';
import { scoringFieldFor } from '../lib/players';
import { useEscapeKey } from './shared';
import { nextModalZ } from '../lib/modalStack';
import { getRealName } from '../lib/realNames';
import { useNameDisplay } from '../context/NameDisplayContext';

export default function RosterModal({ afcData, nfcData, afcSeason, nfcSeason, playersDB, weekProjections, selectedWeek, byTeamWeek }) {
  const { target, closeRoster } = useRosterModal();
  const { mode: nameDisplayMode, displayName } = useNameDisplay();
  useEscapeKey(closeRoster);
  // Claims a fresh top-of-stack z-index each time this opens, so it renders above whatever else
  // was already open (e.g. opened from inside a depth chart or player card) instead of the two
  // fighting over a shared fixed z-index by DOM order alone.
  const [z, setZ] = useState(60);
  useEffect(() => { if (target) setZ(nextModalZ()); }, [target]);
  // useTeamLogo must run on every render, target or not -- a hook called only on the renders
  // where target happens to be set (i.e. after an early return like the one below) changes how
  // many hooks this component calls from one render to the next, which breaks React's hook order
  // and throws in dev. Passing it undefined when there's no target yet is harmless.
  const logoUrl = useTeamLogo(target?.manager);
  if (!target) return null;
  const realName = getRealName(afcData, nfcData, target.manager, target.conf);

  const confData = target.conf === 'AFC' ? afcData : nfcData;
  const season = target.conf === 'AFC' ? afcSeason : nfcSeason;
  const roster = confData.rosters.find(r => r.manager === target.manager);
  const fallbackField = scoringFieldFor(confData.receptionPoints || 0);
  const playersPoints = season?.rosterSnapshotByWeek?.[selectedWeek]?.[target.manager]?.playersPoints;
  const primaryName = displayName(target.manager, target.conf);
  const secondaryName = nameDisplayMode === 'managers' ? target.manager : realName;

  return (
    <div className="fixed inset-0 bg-[var(--bg)]/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" style={{ zIndex: z }} onClick={closeRoster}>
      <div
        className="bg-[var(--surface)] border border-[var(--border)] rounded-t-xl sm:rounded-xl w-full sm:max-w-md shadow-2xl max-h-[88vh] sm:max-h-[80vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${primaryName} roster`}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-3 py-2 sm:px-4 shrink-0">
          {logoUrl && (
            <Zoomable src={logoUrl} alt={target.manager} className="w-10 h-10 shrink-0 rounded-full object-cover border border-[var(--border)]" />
          )}
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold leading-tight text-[var(--text)] truncate">{primaryName}</h2>
            <p className="text-xs text-[var(--muted)] truncate">{[target.conf, secondaryName, `Week ${selectedWeek}`].filter(Boolean).join(' · ')}</p>
          </div>
          <button onClick={closeRoster} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface2)]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto scroll-thin p-3 sm:p-4">
          {!roster && <p className="text-sm text-[var(--muted)]">No live roster data available for this team yet.</p>}
          {roster && (
            <RosterList
              roster={roster} startingSlots={confData.startingSlots || []} irSlotCount={confData.irSlotCount || 0} playersDB={playersDB}
              weekProjections={weekProjections} scoringSettings={confData.scoringSettings} fallbackField={fallbackField} playersPoints={playersPoints}
              byTeamWeek={byTeamWeek} week={selectedWeek}
            />
          )}
        </div>
      </div>
    </div>
  );
}
