import React, { useState, useEffect, lazy, Suspense } from 'react';
import ScrollCue from './ScrollCue';
import { LuckOfTheWeek, BoomOrBust, LuckMeter, FleeceMeter, SeasonBoomOrBustMeter, WaiverWireMeter } from './FunVisuals';
import { SkeletonRows } from './shared';
import { Segmented, JumpBar } from './ui';

const StandingsTrendChart = lazy(() => import('./StandingsTrendChart'));

// Four chips, no sub-tabs: each chip shows its graph(s) on one page. The old Weekly chip's charts
// now sit on the Scoreboard under "Week highlights".
const GROUPS = [
  { key: 'luckform', label: 'Luck & Form', aliases: ['luck', 'heat', 'boombust', 'standings', 'chart', 'lineups', 'sitstart'] },
  { key: 'trades', label: 'Trades', aliases: ['moves', 'fleece'] },
  { key: 'waivers', label: 'Waivers', aliases: ['waiver'] },
  { key: 'trends', label: 'Season Trends', aliases: [] }
];

function viewFromHash() {
  const [id, query] = window.location.hash.slice(1).split('?');
  return id === 'trends' ? 'trends' : (query ? new URLSearchParams(query).get('view') : null);
}
function groupFromHash() {
  const view = viewFromHash();
  return GROUPS.find(g => g.key === view || g.aliases.includes(view))?.key || 'luckform';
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
  luck, heat, completedWeeks, fleece, sitStart, boomBust, seasonBoom, waiver, draft, playersLoading,
  standingsHistory, weeklyPfPaHistory, afcManagers, nfcManagers, hexColorMap, latestCompletedWeek, logoMap,
  showJumpBar = true
}) {
  // One scrolling page: every group is a section with a sticky jump bar above. Sections start
  // collapsed (Luck & Form open) and only render their charts once opened.
  const initial = groupFromHash();
  const [open, setOpen] = useState(() => new Set(GROUPS.map(g => g.key)));
  const openGroup = (key) => setOpen(s => (s.has(key) ? s : new Set(s).add(key)));
  // The League page's sticky sub-row asks for a group to be opened before scrolling to it.
  useEffect(() => {
    const onOpen = (e) => openGroup(e.detail);
    window.addEventListener('st-open', onOpen);
    return () => window.removeEventListener('st-open', onOpen);
  }, []);
  const toggle = (key) => setOpen(s => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const loading = playersLoading ? <SkeletonRows rows={5} /> : null;
  // Old "Weekly" links now live on the Scoreboard; old ?view= links open and scroll to their section.
  useEffect(() => {
    const view = viewFromHash();
    if (view === 'weekly' || view === 'week') { window.location.hash = '#matchups'; return; }
    if (view && initial !== 'luckform') requestAnimationFrame(() => document.getElementById(`st-${initial}`)?.scrollIntoView({ block: 'start' }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const body = {
    luckform: () => (
      <div className="space-y-6">
        <LuckMeter luck={luck} />
        <SeasonBoomOrBustMeter rows={seasonBoom} />
      </div>
    ),
    trades: () => loading || <FleeceMeter data={fleece} />,
    waivers: () => loading || <WaiverWireMeter rows={waiver} />,
    trends: () => (
      <Suspense fallback={<SkeletonRows rows={5} />}>
        <StandingsTrendChart
          history={standingsHistory} weeklyHistory={weeklyPfPaHistory}
          afcManagers={afcManagers} nfcManagers={nfcManagers}
          hexColorMap={hexColorMap} latestCompletedWeek={latestCompletedWeek}
        />
      </Suspense>
    )
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 sm:space-y-6">
      {showJumpBar && <JumpBar prefix="st-" label="Jump to a stats section" items={GROUPS.map(g => [g.key, g.label])} onJump={openGroup} sticky={false} />}
      {GROUPS.map(g => (
        <section key={g.key} id={`st-${g.key}`} className="scroll-mt-[calc(var(--sticky-top,0px)+6.5rem)]">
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
