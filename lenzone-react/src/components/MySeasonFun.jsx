import React from 'react';
import TeamMiniLogo from './TeamMiniLogo';
import { awardsForTeam } from '../lib/seasonAwards';

// The fun layer of My Season: a row of highlight cards for the top of the page, and a medal list of
// every season award this team placed in. All numbers come from the season report / awards that are
// computed from real Sleeper results; a card with nothing real behind it is simply not shown.

const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`; };
const f1 = (v) => v.toFixed(1);
const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' };

function FunCard({ emoji, label, value, caption, tone = 'var(--accent)', opp = null, who }) {
  return (
    <div className="relative min-w-[13.5rem] shrink-0 snap-start overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-sm lg:min-w-0" style={{ borderTop: `3px solid ${tone}` }}>
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">{label}</div>
        <span aria-hidden="true" className="text-xl leading-none">{emoji}</span>
      </div>
      <div className="mt-1 font-display text-2xl font-black leading-none tabular-nums text-[var(--text)]">{value}</div>
      {opp && (
        <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
          <TeamMiniLogo manager={opp.manager} size={18} ringColor={opp.color} />
          <span className="min-w-0 truncate text-xs font-semibold text-[var(--text)]">{who(opp.manager, opp.conf)}</span>
        </div>
      )}
      {caption && <div className="mt-1 text-xs leading-snug text-[var(--text2)]">{caption}</div>}
    </div>
  );
}

export function FunHighlights({ report, awards, team, conf, who }) {
  const mine = awardsForTeam(awards || [], team, conf);
  const gold = mine.filter(m => m.place === 1).length, silver = mine.filter(m => m.place === 2).length, bronze = mine.filter(m => m.place === 3).length;
  const placeIn = (id) => { const m = mine.find(x => x.award.id === id); return m ? m : null; };
  const cards = [];

  if (gold + silver + bronze > 0) {
    cards.push({ key: 'medals', emoji: '🏅', label: 'Award case', tone: 'var(--live)',
      value: `${gold + silver + bronze} podium${gold + silver + bronze === 1 ? '' : 's'}`, caption: `${gold} gold · ${silver} silver · ${bronze} bronze, across ${(awards || []).length} season awards. Full list below.` });
  }
  if (report.best) {
    cards.push({ key: 'best', emoji: '🚀', label: 'Best week', tone: 'var(--pos)', value: f1(report.best.score),
      caption: `Week ${report.best.week} · ${ordinal(report.best.leagueRank)} of ${report.best.leagueTeams}${report.best.isHighScore ? ' · the week\'s high score' : ''}` });
  }
  if (report.bigWin) {
    cards.push({ key: 'bigwin', emoji: '💥', label: 'Biggest win', tone: 'var(--pos)', value: `+${f1(report.bigWin.margin)}`,
      opp: { manager: report.bigWin.opp, conf: report.bigWin.oppConf }, caption: `Week ${report.bigWin.week}` });
  }
  if (report.bigLoss) {
    cards.push({ key: 'bigloss', emoji: '😵', label: 'Roughest loss', tone: 'var(--neg)', value: f1(report.bigLoss.margin),
      opp: { manager: report.bigLoss.opp, conf: report.bigLoss.oppConf }, caption: `Week ${report.bigLoss.week}` });
  }
  // Nemesis: the opponent you lost to most (needs at least 2 losses to be a pattern); victim likewise.
  const h2h = report.headToHead || [];
  const nemesis = [...h2h].filter(o => o.l >= 2 || (o.l >= 1 && o.l > o.w && o.games >= 2)).sort((a, b) => (b.l - b.w) - (a.l - a.w) || a.margin - b.margin)[0];
  if (nemesis) {
    cards.push({ key: 'nemesis', emoji: '👹', label: 'Nemesis', tone: 'var(--neg)', value: `${nemesis.w}-${nemesis.l}${nemesis.t ? `-${nemesis.t}` : ''}`,
      opp: nemesis, caption: `Average margin ${nemesis.margin / nemesis.games > 0 ? '+' : ''}${f1(nemesis.margin / nemesis.games)} over ${nemesis.games} games` });
  }
  const victim = [...h2h].filter(o => o.w >= 2 || (o.w >= 1 && o.w > o.l && o.games >= 2)).sort((a, b) => (b.w - b.l) - (a.w - a.l) || b.margin - a.margin)[0];
  if (victim) {
    cards.push({ key: 'victim', emoji: '😈', label: 'Favourite victim', tone: 'var(--pos)', value: `${victim.w}-${victim.l}${victim.t ? `-${victim.t}` : ''}`,
      opp: victim, caption: `Average margin ${victim.margin / victim.games > 0 ? '+' : ''}${f1(victim.margin / victim.games)} over ${victim.games} games` });
  }
  if (report.winStreak > 0 || report.lossStreak > 0) {
    cards.push({ key: 'streak', emoji: report.winStreak >= report.lossStreak ? '🔥' : '🥶', label: 'Streaks', tone: 'var(--live)',
      value: `${report.winStreak}W · ${report.lossStreak}L`, caption: 'Longest winning and losing runs, counting both weekly games.' });
  }
  if (report.closeRecord && report.closeRecord.w + report.closeRecord.l > 0) {
    const net = report.closeRecord.w - report.closeRecord.l;
    cards.push({ key: 'close', emoji: net >= 0 ? '🧊' : '💔', label: 'Close games', tone: net >= 0 ? 'var(--pos)' : 'var(--neg)',
      value: `${report.closeRecord.w}-${report.closeRecord.l}`, caption: `Games decided by under ${report.closeMargin} points${report.closestWin ? ` · closest win +${report.closestWin.margin.toFixed(2)}` : ''}${report.closestLoss ? ` · closest loss ${report.closestLoss.margin.toFixed(2)}` : ''}` });
  }
  if (report.luck && Number.isFinite(report.luck.luck)) {
    const l = report.luck.luck;
    cards.push({ key: 'luck', emoji: l >= 0 ? '🍀' : '🌧️', label: l >= 0 ? 'Lucky' : 'Unlucky', tone: l >= 0 ? 'var(--pos)' : 'var(--neg)',
      value: `${l > 0 ? '+' : ''}${l.toFixed(1)} LP`, caption: `Earned ${report.luck.wins.toFixed(1)} League Points; your scoring deserved ${report.luck.expected.toFixed(1)}.` });
  }
  if (report.allPlay && report.allPlay.w + report.allPlay.l > 0) {
    const total = report.allPlay.w + report.allPlay.l + report.allPlay.t;
    cards.push({ key: 'allplay', emoji: '🌍', label: 'Play everyone', tone: 'var(--accent)', value: `${report.allPlay.w}-${report.allPlay.l}${report.allPlay.t ? `-${report.allPlay.t}` : ''}`,
      caption: `If you'd played every team every week you'd have won ${((report.allPlay.w / total) * 100).toFixed(0)}%.` });
  }
  if (Number.isFinite(report.avgLeft)) {
    cards.push({ key: 'lineup', emoji: '🎯', label: 'Lineup game', tone: 'var(--proj)', value: `${report.perfectWeeks} perfect`,
      caption: `Left ${f1(report.avgLeft)} points on the bench in an average week.` });
  }
  const cons = placeIn('consistent'), roller = placeIn('rollercoaster');
  if (Number.isFinite(report.spread)) {
    const swing = roller ? roller.of - roller.place + 1 : null; // 1 = steadiest
    cards.push({ key: 'spread', emoji: '🎢', label: 'Week to week', tone: 'var(--live)', value: `±${f1(report.spread)}`,
      caption: cons ? `${ordinal(cons.place)} steadiest of ${cons.of} teams.` : (swing ? `${ordinal(swing)} steadiest of ${roller.of} teams.` : 'Typical swing from your average score.') });
  }
  if (report.ranks && report.ranks.list?.length) {
    cards.push({ key: 'rank', emoji: '🧗', label: 'Rank journey', tone: 'var(--accent)', value: `${ordinal(report.ranks.best)} → ${ordinal(report.ranks.now)}`,
      caption: `Peak ${ordinal(report.ranks.best)}, low ${ordinal(report.ranks.worst)} in the ${conf}.` });
  }
  if (!cards.length) return null;
  return (
    <section aria-label="Season highlights" className="scroll-mt-14">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 style={{ fontFamily: 'var(--font-body)' }} className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--text2)]">Season highlights</h2>
        <span className="text-[11px] leading-snug text-[var(--muted)]">Swipe or scroll for more</span>
      </div>
      <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0 xl:grid-cols-6">
        {cards.map(({ key, ...c }) => <FunCard key={key} {...c} who={who} />)}
      </div>
    </section>
  );
}

// Every award this team placed in (top 3 across the league), with medals.
export function YourAwards({ awards, team, conf, scope = 'ALL' }) {
  const mine = awardsForTeam(awards || [], team, conf, scope).filter(m => m.place <= 3).sort((a, b) => a.place - b.place || a.award.title.localeCompare(b.award.title));
  return (
    <section className="scroll-mt-14">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 style={{ fontFamily: 'var(--font-body)' }} className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--text2)]">Your awards</h2>
        <span className="text-[11px] leading-snug text-[var(--muted)]">Top-3 finishes among all {(awards[0]?.ranking.length) || ''} teams. The full board is on Season Summary.</span>
      </div>
      {mine.length ? (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {mine.map(({ award, place, of, entry, sharing }) => (
            <li key={award.id} className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-sm">
              <span aria-hidden="true" className="text-2xl leading-none">{award.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-extrabold text-[var(--text)]">{award.title}</span>
                  <span className="shrink-0 text-base" title={`${ordinal(place)} of ${of}`}>{MEDAL[place]}</span>
                </span>
                <span className="block text-xs text-[var(--text2)]">{entry.display}{sharing > 1 ? ` · tied with ${sharing - 1} other${sharing > 2 ? 's' : ''}` : ''}</span>
                <span className="block text-[11px] leading-snug text-[var(--muted)]">{award.blurb}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--muted)]">No podium finishes in the season awards. Every award is on the Season Summary tab.</p>
      )}
    </section>
  );
}
