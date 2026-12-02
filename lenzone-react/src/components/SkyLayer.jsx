import React, { useEffect, useMemo, useState } from 'react';
import { skyState, loadWeather, readOverrides, weatherFor, CACHE_MS } from '../lib/sky';
import '../sky.css';

// A live sky behind the page: sun or moon, stars, clouds, rain and fog for Solana Beach right now.
// Everything is decoration (aria-hidden, pointer-events none, behind the cards). Motion is CSS
// transform/opacity only; sky.css switches it all off for prefers-reduced-motion.

// Fixed cloud recipes so the sky does not reshuffle on every refresh. top is % of the viewport
// height, w is vw, f is how far along its drift the cloud starts (0..1), layer 0 is far and slow.
const CLOUDS = [
  { shape: 'cumulus', top: 12, w: 34, op: 0.9, f: 0.18, layer: 1 },
  { shape: 'stratus', top: 30, w: 46, op: 0.7, f: 0.62, layer: 0 },
  { shape: 'puff', top: 20, w: 22, op: 0.85, f: 0.85, layer: 2 },
  { shape: 'cumulus', top: 40, w: 30, op: 0.8, f: 0.4, layer: 0 },
  { shape: 'stratus', top: 6, w: 52, op: 0.65, f: 0.05, layer: 0 },
  { shape: 'puff', top: 34, w: 24, op: 0.8, f: 0.72, layer: 2 },
  { shape: 'cumulus', top: 24, w: 38, op: 0.85, f: 0.9, layer: 1 },
  { shape: 'stratus', top: 46, w: 44, op: 0.6, f: 0.28, layer: 1 }
];
const COUNT_BY_LEVEL = [0, 2, 4, 7, 0];
const DRIFT_S = [420, 280, 190]; // seconds to cross the screen per layer (far, mid, near)

function cloudList(w) {
  if (w.clouds === 4 || w.marine) {
    return [CLOUDS[1], CLOUDS[4], CLOUDS[7]].map(c => ({ ...c, shape: 'stratus', op: 0.9 }));
  }
  return CLOUDS.slice(0, COUNT_BY_LEVEL[w.clouds] || 0);
}

function MoonDisc({ phase, illumination }) {
  const r = 28, cx = 32, cy = 32;
  const t = Math.cos(2 * Math.PI * phase);
  const rx = Math.abs(t) * r;
  const crescent = t > 0;
  const lit = `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${crescent ? 0 : 1} ${cx} ${cy - r} Z`;
  return (
    <svg className="sky-moon-disc" viewBox="0 0 64 64" width="56" height="56" style={{ transform: phase < 0.5 ? 'none' : 'scaleX(-1)' }}>
      <circle cx={cx} cy={cy} r={r} fill="rgba(120,135,170,0.22)" />
      <path d={lit} fill="#FFF4D6" opacity={0.55 + 0.4 * illumination} />
    </svg>
  );
}

export default function SkyLayer() {
  const overrides = useMemo(() => readOverrides(), []);
  const [sky, setSky] = useState(() => skyState(new Date(), overrides.sky));
  const [live, setLive] = useState(null);

  // Re-evaluate the sun every minute while the tab is visible; refresh weather when the cache goes stale.
  useEffect(() => {
    let alive = true;
    let lastWeather = 0;
    const tick = () => {
      if (document.hidden) return;
      setSky(skyState(new Date(), overrides.sky));
      if (!overrides.weather && Date.now() - lastWeather > CACHE_MS) {
        lastWeather = Date.now();
        loadWeather().then(w => { if (alive) setLive(w); });
      }
    };
    tick();
    const id = setInterval(tick, 60000);
    const onVis = () => {
      document.documentElement.toggleAttribute('data-sky-paused', document.hidden);
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => { alive = false; clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [overrides]);

  const w = useMemo(() => weatherFor(live, overrides), [live, overrides]);

  // Tell the stylesheet which phase and scenery variant is showing (it swaps the -day/-night scene art).
  useEffect(() => {
    const el = document.documentElement;
    el.setAttribute('data-sky', sky.phase);
    el.setAttribute('data-sky-scene', sky.scene);
    return () => { el.removeAttribute('data-sky'); el.removeAttribute('data-sky-scene'); };
  }, [sky.phase, sky.scene]);

  const clouds = cloudList(w);
  const windK = w.wind === 2 ? 0.35 : w.wind === 1 ? 0.6 : 1;
  const night = sky.scene === 'night';
  const starOpacity = night ? Math.max(0, 1 - w.clouds * 0.22 - (w.rain ? 0.4 : 0) - (w.fog ? 0.5 : 0)) : 0;
  const rainClass = w.rain ? `sky-rain-${w.rain}` : '';
  const dim = w.clouds >= 4 ? 'is-dim' : '';

  return (
    <div className={`sky-layer sky-${sky.phase} ${dim}`} aria-hidden="true"
      data-clouds={w.clouds} data-rain={w.rain} data-fog={w.fog} data-marine={w.marine ? 1 : 0}
      data-storm={w.storm ? 1 : 0} data-haze={w.haze ? 1 : 0}>
      <div className="sky-tint" />
      {starOpacity > 0.02 && (
        <div className="sky-stars" style={{ '--star-o': starOpacity.toFixed(2) }}>
          <i className="sky-stars-a" /><i className="sky-stars-b" />
        </div>
      )}
      {sky.sun.visible && (
        <div className="sky-sun" style={{ left: `${sky.sun.x}%`, top: `${sky.sun.y}%` }}>
          <i className="sky-sun-glow" /><i className="sky-sun-core" />
        </div>
      )}
      {sky.moon.visible && night && (
        <div className="sky-moon" style={{ left: `${sky.moon.x}%`, top: `${sky.moon.y}%` }}>
          <i className="sky-moon-glow" /><MoonDisc phase={sky.moon.phase} illumination={sky.moon.illumination} />
        </div>
      )}
      {w.haze && <div className="sky-haze" />}
      {(w.clouds === 4 || w.marine) && <div className={`sky-deck${w.marine ? ' is-marine' : ''}`}><i /><i /></div>}
      {w.cirrus && <div className="sky-cirrus"><i /><i /><i /></div>}
      {clouds.length > 0 && (
        <div className="sky-clouds">
          {clouds.map((c, i) => {
            const dur = DRIFT_S[c.layer] * windK;
            return (
              <i key={i} className={`sky-cloud sky-cloud-${c.shape}`}
                style={{ top: `${c.top}%`, width: `${c.w}vw`, '--o': c.op, '--dur': `${dur}s`, '--delay': `${-(c.f * dur).toFixed(1)}s`, '--x': `${(c.f * 160 - 50).toFixed(1)}vw` }} />
            );
          })}
        </div>
      )}
      {w.wind > 0 && w.clouds < 3 && (
        <div className="sky-wisps" style={{ '--dur': `${w.wind === 2 ? 26 : 45}s` }}><i /><i /><i /></div>
      )}
      {(w.fog > 0 || w.marine) && <div className="sky-fog"><i /><i /></div>}
      {w.rain > 0 && (
        <div className={`sky-rain ${rainClass}`}>
          <i className="sky-rain-l1" />
          {w.rain >= 2 && <i className="sky-rain-l2" />}
          {w.rain >= 4 && <i className="sky-rain-l3" />}
        </div>
      )}
      {w.storm && <div className="sky-flash" />}
    </div>
  );
}
