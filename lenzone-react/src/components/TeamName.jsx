import React, { useState } from 'react';
import { useRosterModal } from '../context/RosterModalContext';
import { useTeamColor } from '../context/TeamColorContext';
import { useTeamLogo } from '../context/TeamLogoContext';
import { useIsMyTeam } from '../context/MyTeamContext';
import { useNameDisplay } from '../context/NameDisplayContext';

// `highlightMe={false}` keeps your own team the same size as everyone else's (just bolder): tables
// use it so the highlighted row doesn't come out taller and push its columns out of line.
// `wrap` lets a long name break onto a second line instead of being cut off with an ellipsis.
export default function TeamName({ manager, conf, className = "", showLogo = true, label, highlightMe = true, wrap = false }) {
  const { openRoster } = useRosterModal();
  const color = useTeamColor(manager);
  const logoUrl = useTeamLogo(manager);
  const isMe = useIsMyTeam(manager) && highlightMe;
  const { displayName } = useNameDisplay();
  const [logoFailed, setLogoFailed] = useState(false);
  const visibleLabel = label ?? displayName(manager, conf);

  return (
    <button
      type="button"
      onClick={() => openRoster(manager, conf)}
      className={`inline-flex items-center gap-1.5 min-w-0 hover:underline decoration-dotted underline-offset-2 text-left cursor-pointer ${color.text} ${className} ${
        isMe ? "font-extrabold bg-[var(--accent)]/15 rounded px-1 -mx-1" : ""
      }`}
    >
      {showLogo && logoUrl && !logoFailed && (
        <img
          src={logoUrl}
          alt=""
          data-manager={manager}
          className={`rounded-full object-cover shrink-0 w-6 h-6`}
          onError={() => setLogoFailed(true)}
        />
      )}
      <span className={wrap ? "min-w-0 [overflow-wrap:anywhere] leading-tight" : "truncate min-w-0"}>{visibleLabel}</span>
    </button>
  );
}
