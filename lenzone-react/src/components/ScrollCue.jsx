import React, { useCallback, useEffect, useRef, useState } from 'react';

// True on phone-sized screens, so charts can trim their left margin there.
export function useNarrowScreen(maxWidth = 640) {
  const query = `(max-width: ${maxWidth}px)`;
  const [narrow, setNarrow] = useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false));
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(query);
    const onChange = () => setNarrow(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return narrow;
}

// A horizontally scrolling box that tells you it scrolls: a soft fade on whichever edge still has
// more to see, plus an optional one-line caption underneath. The scroll happens inside this box, so
// a wide chart or table never makes the whole page scroll sideways.
export default function ScrollCue({
  children,
  className = '',
  scrollerClassName = 'scroll-thin',
  fadeVar = '--surface',
  hint = 'Swipe or scroll sideways for more',
  showHint = true,
  fadeLeft = true,
  scrollerRef = null,
  scrollerProps = {}
}) {
  const innerRef = useRef(null);
  const [edges, setEdges] = useState({ left: false, right: false, scrolled: false });

  const setRefs = useCallback((node) => {
    innerRef.current = node;
    if (typeof scrollerRef === 'function') scrollerRef(node);
    else if (scrollerRef) scrollerRef.current = node;
  }, [scrollerRef]);

  const update = useCallback(() => {
    const el = innerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const left = el.scrollLeft > 4;
    const right = max > 4 && el.scrollLeft < max - 4;
    setEdges(prev => (prev.left === left && prev.right === right && prev.scrolled === (prev.scrolled || left)
      ? prev
      : { left, right, scrolled: prev.scrolled || left }));
  }, []);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return undefined;
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (ro) {
      ro.observe(el);
      if (el.firstElementChild) ro.observe(el.firstElementChild);
    }
    window.addEventListener('resize', update);
    return () => { if (ro) ro.disconnect(); window.removeEventListener('resize', update); };
  }, [update]);

  const fade = (side) => ({
    position: 'absolute', top: 0, bottom: 0, [side]: 0, width: 28, pointerEvents: 'none', zIndex: 3,
    background: `linear-gradient(to ${side === 'right' ? 'left' : 'right'}, var(${fadeVar}), transparent)`
  });

  return (
    <div className={className}>
      <div style={{ position: 'relative' }}>
        <div ref={setRefs} onScroll={update} className={`overflow-x-auto ${scrollerClassName}`} {...scrollerProps}>
          {children}
        </div>
        {fadeLeft && edges.left && <div aria-hidden="true" style={fade('left')} />}
        {edges.right && <div aria-hidden="true" style={fade('right')} />}
      </div>
      {showHint && (edges.right || edges.left) && !edges.scrolled && (
        <p className="mt-1.5 text-center text-[11px] font-semibold text-[var(--muted)]">{hint} &rsaquo;</p>
      )}
    </div>
  );
}
