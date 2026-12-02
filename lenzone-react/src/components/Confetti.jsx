import React, { useMemo, useState, useEffect } from 'react';

// A short confetti burst when a team is picked. Pure CSS transforms/opacity (see the
// .confetti-piece keyframes in index.css), cycling through the palette's accent colors.
// `burst` is { nonce }: a new nonce replays the burst.
const CONFETTI_COLORS = ['var(--accent)', 'var(--coral)', 'var(--live)', 'var(--proj)'];

export default function ConfettiBurst({ burst }) {
  const pieces = useMemo(() => {
    if (!burst) return [];
    const count = 24;
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * 2 * Math.PI + Math.random() * 0.4;
      const distance = 90 + Math.random() * 90;
      return {
        id: i,
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance - 40,
        rotate: Math.random() * 720 - 360,
        delay: Math.random() * 0.12,
        size: 6 + Math.random() * 6,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]
      };
    });
  }, [burst?.nonce]);

  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!burst) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 1100);
    return () => clearTimeout(t);
  }, [burst?.nonce]);

  if (!burst || !visible) return null;

  return (
    <div className="pointer-events-none absolute inset-0 flex items-start justify-center overflow-visible" aria-hidden="true">
      {pieces.map(p => (
        <span
          key={p.id}
          className="absolute confetti-piece rounded-sm"
          style={{
            top: 40, width: p.size, height: p.size,
            backgroundColor: p.color,
            animationDelay: `${p.delay}s`,
            '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--rot': `${p.rotate}deg`
          }}
        />
      ))}
    </div>
  );
}
