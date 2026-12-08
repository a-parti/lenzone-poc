import React, { useEffect, useState } from 'react';
import ExportControls from './ExportControls';
import ScrollCue from './ScrollCue';

// Shared layout pieces so every page's cards and toggles look and size the same.

// One-line card header: title on the left, optional muted meta ("Through Week 12") after it, and
// actions (toggles, Export) on the right. Wraps cleanly on phones. Sits at the top of a card that
// has no padding of its own; put the card body in a `p-4` (phones `p-3`) block below it.
export function CardHeader({ title, meta = null, children = null }) {
  // Export always sits top right on the title row; every other control goes left-aligned below it.
  const kids = React.Children.toArray(children).filter(Boolean);
  const exportBtn = kids.filter(k => k.type === ExportControls);
  const controls = kids.filter(k => k.type !== ExportControls);
  return (
    <div className="border-b border-[var(--border)] px-3 py-2.5 sm:px-4">
      <div className="flex items-center justify-between gap-x-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h3 className="flex items-center gap-2 font-display text-[1.0625rem] font-bold leading-snug text-[var(--text)] sm:text-lg">{title}</h3>
          {meta != null && meta !== false && <span className="whitespace-nowrap text-xs font-semibold text-[var(--muted)]">{meta}</span>}
        </div>
        {exportBtn.length > 0 && <div className="shrink-0">{exportBtn}</div>}
      </div>
      {controls.length > 0 && <div className="mt-2 flex flex-wrap items-center justify-start gap-2">{controls}</div>}
    </div>
  );
}

// Page and section tabs (TabBar, JumpBar) share one look so they read as navigation at a glance: a
// tinted rounded bar, and the active tab raised onto the page surface with accent text and a thick
// accent underline. The Segmented pill (accent fill) stays reserved for changing how one card displays.
const NAV_BAR = 'flex gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface2)] p-1';
const navTab = active => `inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-sm font-extrabold transition-colors ${
  active
    ? 'bg-[var(--surface)] text-[var(--accent)] shadow-[inset_0_-3px_0_var(--accent),0_1px_2px_rgb(0_0_0/0.12)]'
    : 'text-[var(--text2)] hover:bg-[var(--surface)]/60 hover:text-[var(--text)]'
}`;

// Sticky row of section links with scroll-spy: the section in view is highlighted (see navTab).
// Sections are elements with id `${prefix}${id}`.
// `onJump(id)` runs first (e.g. to expand a collapsed section) and the scroll follows a frame later.
// Which of a list of sections (ids `${prefix}${id}`) the reader is in: the last one whose top has
// passed a line a third of the way down the screen.
function useActiveSection(items, prefix) {
  const [active, setActive] = useState(items[0]?.[0] ?? null);
  useEffect(() => {
    if (!items.length) return undefined;
    const ids = items.map(([id]) => id);
    const update = () => {
      const line = window.innerHeight * 0.33;
      let cur = ids[0];
      for (const id of ids) {
        const el = document.getElementById(`${prefix}${id}`);
        if (el && el.getBoundingClientRect().top <= line) cur = id;
      }
      setActive(cur);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, [items, prefix]);
  return active;
}

// Second row of a JumpBar: the sub-sections of the section you're in (e.g. Scoreboard's Games,
// Scores chart...). Smaller chips so the two levels read as main / sub.
function SubJumpRow({ prefix, items, onJump, label }) {
  const active = useActiveSection(items, prefix);
  const go = (id) => {
    if (onJump) onJump(id);
    requestAnimationFrame(() => document.getElementById(`${prefix}${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  return (
    <ScrollCue showHint={false} fadeVar="--bg" scrollerClassName="scroll-thin">
      <div className="flex w-max min-w-full items-center gap-1 px-1 pt-1.5 pr-6">
        <span className="shrink-0 pl-1 pr-1 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">{label}</span>
        {items.map(([id, text]) => (
          <button key={id} type="button" onClick={() => go(id)} aria-current={active === id ? 'true' : undefined}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${active === id ? 'border-[var(--accent)]/50 bg-[var(--accent)]/12 text-[var(--accent)]' : 'border-[var(--border)] bg-[var(--surface)]/70 text-[var(--text2)] hover:text-[var(--text)]'}`}>{text}</button>
        ))}
      </div>
    </ScrollCue>
  );
}

// `subItems`: optional { [sectionId]: { prefix, items, onJump } } -- while you're in that section, a
// second row lists its own sub-sections.
export function JumpBar({ items, prefix = '', label = 'Jump to a section', onJump = null, sticky = true, subItems = null }) {
  const active = useActiveSection(items, prefix);
  const go = (id) => {
    if (onJump) onJump(id);
    requestAnimationFrame(() => document.getElementById(`${prefix}${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  return (
    <nav aria-label={label} className={sticky ? "sticky top-[var(--sticky-top,0px)] z-30 bg-[var(--bg)]/85 py-1.5 backdrop-blur-md" : "py-1"}>
      <ScrollCue showHint={false} fadeVar="--surface2" scrollerClassName="scroll-thin">
        <div className={`${NAV_BAR} w-max min-w-full items-center pr-6`}>
          <span className="shrink-0 pl-2 pr-1 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">On this page</span>
          {items.map(([id, text]) => (
            <button key={id} type="button" onClick={() => go(id)} aria-current={active === id ? 'true' : undefined}
              className={`${navTab(active === id)} !min-h-9 !px-3 !text-[13px]`}>{text}</button>
          ))}
        </div>
      </ScrollCue>
      {subItems?.[active] && (
        <SubJumpRow key={active} prefix={subItems[active].prefix} items={subItems[active].items} onJump={subItems[active].onJump}
          label={`In ${items.find(([id]) => id === active)?.[1] || ''}`} />
      )}
    </nav>
  );
}

// Underline tabs for moving between pages or views (League pages, Playoffs views, Rosters & Moves).
// Same look as JumpBar; the Segmented pill is only for changing how one card displays.
export function TabBar({ options, value, onChange, ariaLabel }) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={`${NAV_BAR} max-w-full flex-nowrap overflow-x-auto scroll-thin`}>
      {options.map(o => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={navTab(value === o.value)}>
          {o.icon ? <o.icon className="h-4 w-4" aria-hidden="true" /> : null}{o.label}
        </button>
      ))}
    </div>
  );
}

// "Showing 25 of 1,842" with a "Show 25 more" button, for long lists that render a page at a time.
// Renders nothing once everything is showing.
export function ShowMore({ shown, total, step = 25, onMore }) {
  if (total <= 0) return null;
  const left = total - shown;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] px-3 py-2 sm:px-4">
      <span className="text-xs font-semibold text-[var(--muted)]">Showing {Math.min(shown, total).toLocaleString()} of {total.toLocaleString()}</span>
      {left > 0 && (
        <button
          type="button" onClick={onMore}
          className="ctl-action"
        >
          Show {Math.min(step, left).toLocaleString()} more
        </button>
      )}
    </div>
  );
}

// The site's pill toggle (e.g. By conference | Whole league). Accent fill on the active option;
// at least 40px tall on phones.
export function Segmented({ options, value, onChange, ariaLabel, size = 'md' }) {
  const text = size === 'sm' ? 'text-xs sm:min-h-8' : 'text-xs sm:min-h-9 sm:text-sm';
  return (
    <div role="group" aria-label={ariaLabel} className="inline-flex max-w-full rounded-full p-0.5 ctl-seg">
      {options.map(o => (
        <button
          key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={`min-h-10 whitespace-nowrap rounded-full px-2.5 sm:px-3 font-bold transition-colors ${text} ${value === o.value ? 'bg-[var(--accent)] text-[var(--accent-text)] shadow-sm' : 'text-[var(--text)] hover:bg-[var(--accent)]/15'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ‹ Week 12 › stepper. The arrows step one week; the middle label is a native <select> laid
// invisibly over it, so phones get their own picker. Left/Right arrow keys work while focused.
const PLAYOFF_ROUNDS = { 15: 'Quarterfinals', 16: 'Semifinals', 17: 'Final' };
// `playoffWeeks` (e.g. [15, 16, 17]) adds a separate "Playoffs" group to the dropdown and extends the
// arrows past `weeks` (the regular season) through the last playoff week; they are ordinary weeks.
export function WeekStepper({ week, weeks, onChange, current = null, ariaLabel = 'Week', playoffWeeks = null }) {
  const list = Array.from({ length: weeks }, (_, i) => i + 1);
  const last = playoffWeeks?.length ? Math.max(weeks, ...playoffWeeks) : weeks;
  const go = (w) => { if (w >= 1 && w <= last && w !== week) onChange(w); };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(week - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(week + 1); }
  };
  const arrow = 'grid h-11 w-11 place-items-center rounded-full text-lg font-bold text-[var(--text)] transition-colors hover:bg-[var(--surface2)] disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <div role="group" aria-label={ariaLabel} onKeyDown={onKeyDown} data-no-swipe
      className="inline-flex items-center rounded-full border border-[var(--border2)] bg-[var(--surface)] p-0.5">
      <button type="button" className={arrow} disabled={week <= 1} onClick={() => go(week - 1)} aria-label="Previous week">&lsaquo;</button>
      <div className="relative mx-0.5 flex h-10 min-w-[9rem] items-center justify-center gap-1.5 rounded-full border border-[var(--accent)]/45 bg-[var(--surface2)] px-3 transition-colors hover:border-[var(--accent)]" title="Tap to pick any week from a list">
        <span className="whitespace-nowrap text-sm font-extrabold text-[var(--text)]">Week {week}{playoffWeeks?.includes(week) && PLAYOFF_ROUNDS[week] ? ` · ${PLAYOFF_ROUNDS[week]}` : ''}</span>
        {week === current && <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[var(--accent-text)]">current</span>}
        <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 shrink-0 text-[var(--accent)]"><path d="M2 4.5 6 8.5 10 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <select aria-label={`${ariaLabel}: pick a week`} value={week}
          onChange={(e) => go(Number(e.target.value))}
          style={{ colorScheme: 'light dark', background: 'var(--surface)', color: 'var(--text)' }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
          {(() => {
            const optStyle = { background: 'var(--surface)', color: 'var(--text)' };
            const regular = list.map(w => <option key={w} value={w} style={optStyle}>Week {w}{w === current ? ' (current)' : ''}</option>);
            if (!playoffWeeks?.length) return regular;
            return (
              <>
                <optgroup label="Regular season" style={optStyle}>{regular}</optgroup>
                <optgroup label="Playoffs" style={optStyle}>
                  {playoffWeeks.map(w => <option key={w} value={w} style={optStyle}>Week {w} · {PLAYOFF_ROUNDS[w] || 'Playoffs'}{w === current ? ' (current)' : ''}</option>)}
                </optgroup>
              </>
            );
          })()}
        </select>
      </div>
      <button type="button" className={arrow} disabled={week >= last} onClick={() => go(week + 1)} aria-label="Next week">&rsaquo;</button>
    </div>
  );
}

// Touch handlers for a horizontal swipe: left calls onNext, right calls onPrev. Ignores swipes that
// start inside a sideways-scrollable element or a [data-no-swipe] one, mostly-vertical drags, and
// short drags.
export function useWeekSwipe(onPrev, onNext) {
  const start = React.useRef(null);
  const blocked = (el, root) => {
    for (let n = el; n && n !== root; n = n.parentElement) {
      if (n.dataset && n.dataset.noSwipe !== undefined) return true;
      if (n.scrollWidth > n.clientWidth + 1) {
        const ox = getComputedStyle(n).overflowX;
        if (ox === 'auto' || ox === 'scroll') return true;
      }
    }
    return false;
  };
  return {
    onTouchStart: (e) => {
      const t = e.touches[0];
      start.current = e.touches.length === 1 && !blocked(e.target, e.currentTarget) ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd: (e) => {
      const s = start.current; start.current = null;
      if (!s) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - s.x, dy = t.clientY - s.y;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
      (dx < 0 ? onNext : onPrev)();
    },
    onTouchCancel: () => { start.current = null; }
  };
}
