import React, { useState, useEffect, lazy, Suspense } from 'react';
import ScrollCue from './ScrollCue';
import { LuckOfTheWeek, BoomOrBust, LuckMeter, SeasonHeatMap, FleeceMeter, SitStartMeter, PlayerBoomBustMeter, SeasonBoomOrBustMeter, WaiverWireMeter, DraftValueMeter } from './FunVisuals';
import { SkeletonRows } from './shared';
import DramaTab from './DramaTab';
import { Segmented, JumpBar } from './ui';
import StandingsBarChart from './StandingsBarChart';

const StandingsTrendChart = lazy(() => import('./StandingsTrendChart'));

// Eight chips, no sub-tabs: each chip shows its graph(s) on one page. The old Weekly chip's charts
// now sit on the Scoreboard under "Week highlights".
const GROUPS = [
  { key: 'points', label: 'League Points', aliases: ['standings', 'chart'] },
  { key: 'luckform', label: 'Luck & Form', aliases: ['luck', 'heat', 'boombust'] },
  { key: 'lineups', label: 'Lineups', aliases: ['sitstart'] },
  { key: 'trades', label: 'Trades', aliases: ['moves', 'fleece'] },
  { key: 'waivers', label: 'Waivers', aliases: ['waiver'] },
  { key: 'draft', label: 'Draft', aliases: [] },
  { key: 'trends', label: 'Season Trends', aliases: [] },
  { key: 'drama', label: 'Drama', aliases: [] }
];

function viewFromHash() {
  const [id, query] = window.location.hash.slice(1).split('?');
  return id === 'trends' ? 'trends' : (query ? new URLSearchParams(query).get('view') : null);
}
function groupFromHash() {
  const view = viewFromHash();
  return GROUPS.find(g => g.key === view || g.aliases.includes(view))?.key || 'points';
}

// The League Points chart: both conferences stacked (one at a time below lg), or the whole league.
// Its scope toggle (and, on narrower screens, the AFC | NFC pick) sit in the chart card's header.
function PointsChart({ afcStandings, nfcStandings, logoMap, scope, onScopeChange, confPick, onConfPick }) {
  const scopeToggle = (
    <Segmented ariaLabel="Standings view" size="sm" value={scope} onChange={onScopeChange}
      options={[{ value: 'conference', label: 'By conference' }, { value: 'league', label: 'Whole league' }]} />
  );
  if (scope === 'league') {
    return <StandingsBarChart afcStandings={afcStandings} nfcStandings={nfcStandings} logoMap={logoMap} mode="combined" headerExtra={scopeToggle} />;
  }
  const confToggle = (
    <div className="lg:hidden">
      <Segmented ariaLabel="Conference" size="sm" value={confPick} onChange={onConfPick}
        options={[{ value: 'AFC', label: 'AFC' }, { value: 'NFC', label: 'NFC' }]} />
    </div>
  );
  return (
    <div className="space-y-6">
      {['AFC', 'NFC'].map(conf => (
        <div key={conf} className={conf === confPick ? '' : 'hidden lg:block'}>
          <StandingsBarChart afcStandings={afcStandings} nfcStandings={nfcStandings} confFilter={conf} logoMap={logoMap} mode="segregated"
            headerExtra={<>{confToggle}{scopeToggle}</>} />
        </div>
      ))}
    </div>
  );
}

// "Week highlights" for the Scoreboard: Luck of the Week and Boom or Bust for the shown week,
// once that week is final.
export function WeekHighlights({ week, isWeekFinal, rows, logoMap, pregameScores }) {
  return (
    <section className="space-y-4" aria-label="Week highlights">
      <h2 className="font-display text-lg font-bold text-[var(--text)]">Week highlights</h2>
      {isWeekFinal ? (
        <div className="space-y-6">
          <LuckOfTheWeek week={week} rows={rows} logoMap={logoMap} />
          <BoomOrBust week={week} rows={rows} pregameScores={pregameScores} />
        </div>
      ) : (
        <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--muted)]">
          Highlights appear when the week is final.
        </p>
      )}
    </section>
  );
}

export default function GraphsTab({
  afcStandings, nfcStandings, scope, onScopeChange, confPick, onConfPick,
  luck, drama, heat, completedWeeks, fleece, sitStart, boomBust, seasonBoom, waiver, draft, playersLoading,
  standingsHistory, weeklyPfPaHistory, afcManagers, nfcManagers, hexColorMap, latestCompletedWeek, logoMap
}) {
  // One scrolling page: every group is a section with a sticky jump bar above. Sections start
  // collapsed (League Points open) and only render their charts once opened.
  const initial = groupFromHash();
  const [open, setOpen] = useState(() => new Set(['points', initial]));
  const openGroup = (key) => setOpen(s => (s.has(key) ? s : new Set(s).add(key)));
  const toggle = (key) => setOpen(s => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const loading = playersLoading ? <SkeletonRows rows={5} /> : null;
  // Old "Weekly" links now live on the Scoreboard; old ?view= links open and scroll to their section.
  useEffect(() => {
    const view = viewFromHash();
    if (view === 'weekly' || view === 'week') { window.location.hash = '#matchups'; return; }
    if (view && initial !== 'points') requestAnimationFrame(() => document.getElementById(`st-${initial}`)?.scrollIntoView({ block: 'start' }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const body = {
    points: () => <PointsChart afcStandings={afcStandings} nfcStandings={nfcStandings} logoMap={logoMap}
      scope={scope} onScopeChange={onScopeChange} confPick={confPick} onConfPick={onConfPick} />,
    luckform: () => (
      <div className="space-y-6">
        <LuckMeter luck={luck} />
        <SeasonHeatMap heat={heat} weeks={completedWeeks} />
        <PlayerBoomBustMeter rows={boomBust} />
      </div>
    ),
    lineups: () => (
      <div className="space-y-6">
        {loading || <SitStartMeter rows={sitStart} />}
        <SeasonBoomOrBustMeter rows={seasonBoom} />
      </div>
    ),
    trades: () => loading || <FleeceMeter data={fleece} />,
    waivers: () => loading || <WaiverWireMeter rows={waiver} />,
    draft: () => loading || <DraftValueMeter data={draft} />,
    trends: () => (
      <Suspense fallback={<SkeletonRows rows={5} />}>
        <StandingsTrendChart
          history={standingsHistory} weeklyHistory={weeklyPfPaHistory}
          afcManagers={afcManagers} nfcManagers={nfcManagers}
          hexColorMap={hexColorMap} latestCompletedWeek={latestCompletedWeek}
        />
      </Suspense>
    ),
    drama: () => <DramaTab board={drama} />
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 sm:space-y-6">
      <JumpBar prefix="st-" label="Jump to a stats section" items={GROUPS.map(g => [g.key, g.label])} onJump={openGroup} />
      {GROUPS.map(g => (
        <section key={g.key} id={`st-${g.key}`} className="scroll-mt-[calc(var(--sticky-top,0px)+3rem)]">
          <button type="button" aria-expanded={open.has(g.key)} onClick={() => toggle(g.key)}
            className="mb-2 flex min-h-10 w-full items-center justify-between gap-3 text-left">
            <h2 className="font-display text-lg font-bold text-[var(--text)]">{g.label}</h2>
            <span className="shrink-0 text-xs font-bold text-[var(--accent)]">{open.has(g.key) ? 'Hide' : 'Show'}</span>
          </button>
          {open.has(g.key) && body[g.key]()}
        </section>
      ))}
    </div>
  );
}
