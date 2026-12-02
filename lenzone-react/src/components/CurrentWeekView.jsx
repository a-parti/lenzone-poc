import React from 'react';
import { useTeamLogo } from '../context/TeamLogoContext';
import { Zoomable } from '../context/ImageLightboxContext';
import MyMatchups from './MyMatchups';
import YourPlayerNews from './YourPlayerNews';
import Abbr from './Abbr';
import { WeekStepper, useWeekSwipe } from './ui';

// "Won both · +3 LP" once both of your games are final; nothing while either is still to be decided.
// An in-conference game is worth 2 LP, a cross-conference game 1 (half for a tie).
function summarizeWeek(intra, inter) {
  const games = [[intra, 2], [inter, 1]].filter(([g]) => g);
  if (!games.length || games.some(([g]) => !g.isFinal || g.myScore == null || g.oppScore == null)) return null;
  let wins = 0, losses = 0, lp = 0;
  games.forEach(([g, worth]) => {
    if (g.myScore > g.oppScore) { wins++; lp += worth; }
    else if (g.myScore < g.oppScore) losses++;
    else lp += worth / 2;
  });
  const both = games.length === 2;
  const record = both && wins === 2 ? "Won both" : both && losses === 2 ? "Lost both" : `${wins}-${losses}${wins + losses < games.length ? "-1" : ""}`;
  return <>{record} · +{lp} <Abbr term="LP" /></>;
}

// My Week is just you: your two games (scoreboards and head-to-head lineups), with news on your
// players folded away underneath. League-wide awards and charts live on Matchups and Standings.
export default function CurrentWeekView({
  onGoToMatchup, selectedWeek, onSelectWeek, currentNflWeek, seasonWeeks, playoffWeeks = null, playoff = null,
  myTeamManager, myTeamIntra, myTeamInter, myTeamConf,
  playersDB, weekProjections, byTeamWeek, afcSlots, nfcSlots, standingByManager,
  myPlayerNotes, myPlayerHeadlines, onRefreshPlayerNews
}) {
  const logoUrl = useTeamLogo(myTeamManager);
  // Playoff weeks have no LP: `playoff` is { label, empty } for the team's one bracket game this week.
  const weekResult = playoff ? null : summarizeWeek(myTeamIntra, myTeamInter);
  const lastWeek = playoffWeeks?.length ? Math.max(seasonWeeks, ...playoffWeeks) : seasonWeeks;
  const swipe = useWeekSwipe(
    () => selectedWeek > 1 && onSelectWeek(selectedWeek - 1),
    () => selectedWeek < lastWeek && onSelectWeek(selectedWeek + 1)
  );

  return (
    <div className="space-y-4 max-w-7xl mx-auto w-full" {...swipe}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0" style={{ perspective: '500px' }}>
          {myTeamManager && logoUrl && (
            <Zoomable key={myTeamManager} src={logoUrl} alt={myTeamManager} className="coin-flip w-8 h-8 rounded-full object-cover border border-[var(--accent)]/60 shrink-0" />
          )}
          <div className="min-w-0">
            <h2 className="sr-only">Your matchups</h2>
            {weekResult
              ? <p className="text-sm font-bold text-[var(--text)] whitespace-nowrap">{weekResult}</p>
              : myTeamManager && <p className="hidden sm:block text-sm font-semibold text-[var(--text2)] whitespace-nowrap">{playoff ? 'Your playoff game' : 'Your two games'}</p>}
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
        {myTeamManager && (
          <button
            type="button"
            onClick={() => onGoToMatchup(myTeamManager)}
            className="hidden sm:block text-sm font-semibold text-[var(--accent)] hover:text-[var(--accent-ink)] min-h-[40px] px-1"
          >
            All matchups &rarr;
          </button>
        )}
        <WeekStepper week={selectedWeek} weeks={seasonWeeks} onChange={onSelectWeek} current={currentNflWeek} ariaLabel="Week" playoffWeeks={playoffWeeks} />
        </div>
      </div>

      {myTeamManager ? (
        <>
          <MyMatchups
            manager={myTeamManager} conf={myTeamConf} intra={myTeamIntra} inter={myTeamInter}
            afcSlots={afcSlots} nfcSlots={nfcSlots} standings={standingByManager} playersDB={playersDB}
            weekProjections={weekProjections} byTeamWeek={byTeamWeek} week={selectedWeek} playoff={playoff}
          />
          <details className="group">
            <summary className="cursor-pointer list-none flex items-center justify-between gap-2 bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-sm font-bold shadow-sm min-h-[44px]">
              News on your players
              <span className="text-xs font-semibold text-[var(--muted)] group-open:hidden">Show</span>
              <span className="text-xs font-semibold text-[var(--muted)] hidden group-open:inline">Hide</span>
            </summary>
            <div className="mt-3">
              <YourPlayerNews
                manager={myTeamManager} notes={myPlayerNotes} headlines={myPlayerHeadlines} onRefresh={onRefreshPlayerNews}
              />
            </div>
          </details>
          <button
            type="button"
            onClick={() => onGoToMatchup(myTeamManager)}
            className="sm:hidden w-full text-sm font-semibold text-[var(--accent)] hover:text-[var(--accent-ink)] min-h-[40px]"
          >
            See every matchup &rarr;
          </button>
        </>
      ) : (
        <div className="bg-[var(--surface)]/60 border border-[var(--border)] rounded-xl p-4 text-sm text-[var(--text2)]">
          Pick your team at the top of the page to see your matchups here.
        </div>
      )}
    </div>
  );
}
