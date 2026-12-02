// Generates the Solana Beach / North County San Diego seasonal scenes (one night + one day version
// per season) that index.css shows along the bottom of the page. Run from lenzone-react/:
//   node scripts/season-scenes.mjs
// Writes public/seasons/<season>-night.svg and <season>-day.svg for: frost, snowgame, sdpalms,
// sdparade, newyear. Every scene is a 1600x360 flat illustration anchored to the bottom edge;
// the sun/moon, stars and snowfall come from CSS. The fall scenes live in season-scenes-fall.mjs.
// Twinkling lights and drifting fog use tiny CSS animations inside the SVG and stop for
// prefers-reduced-motion.
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = process.argv[2] || 'public/seasons';
const W = 1600, H = 360;

// Deterministic randomness so re-running the script gives identical files.
let seed = 1;
const reseed = n => { seed = n; };
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (a, b) => a + rand() * (b - a);
const r1 = n => Math.round(n * 10) / 10;

const glowDefs = (id, color, opacity) => `<radialGradient id="${id}">
      <stop offset="0" stop-color="${color}" stop-opacity="${opacity}"/>
      <stop offset="1" stop-color="${color}" stop-opacity="0"/>
    </radialGradient>`;

// ---- Geometry helpers ----------------------------------------------------------------------

// The bluff-top profile (x, y). Tall on the left, sloping down to the beach in the middle.
const BLUFF = [[-40, 198], [100, 194], [260, 200], [420, 222], [540, 250], [640, 280], [720, 306], [800, 324], [900, 330]];
const bluffAt = x => {
  for (let i = 1; i < BLUFF.length; i++) if (x <= BLUFF[i][0]) { const [x0, y0] = BLUFF[i - 1], [x1, y1] = BLUFF[i]; return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); }
  return 330;
};
const smoothLine = pts => {
  let d = `M${pts[0][0]} ${r1(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) d += ` Q${pts[i][0]} ${r1(pts[i][1])} ${r1((pts[i][0] + pts[i + 1][0]) / 2)} ${r1((pts[i][1] + pts[i + 1][1]) / 2)}`;
  return d + ` L${pts[pts.length - 1][0]} ${r1(pts[pts.length - 1][1])}`;
};

const starShape = (x, y, r, fill) => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.42 : r;
    d += `${i ? 'L' : 'M'}${r1(x + rr * Math.cos(a))} ${r1(y + rr * Math.sin(a))} `;
  }
  return `<path fill="${fill}" d="${d}Z"/>`;
};

const santaHat = (x, y, s, rot, c) => `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${rot}) scale(${s})">
    <path fill="${c.hat}" d="M-9 0 Q-9 -15 3 -21 Q10 -24 15 -17 Q9 -15 9 0 Z"/>
    <rect x="-11" y="-3" width="22" height="4.6" rx="2.3" fill="${c.fur}"/>
    <circle cx="15" cy="-17" r="3.4" fill="${c.fur}"/>
  </g>`;

// Twinkling bulbs: a soft halo (the subtle CSS twinkle lives on the halo) plus a bright core.
let bulbCount = 0;
const bulb = (x, y, color, c, r = 2.3) =>
  `<circle class="tw t${bulbCount++ % 4}" cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 2.5)}" fill="${color}" opacity="${c.bulbGlow}"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r}" fill="${color}"/>`;

const sparkle = (x, y, r, c, i) =>
  `<path class="tw t${i % 4}" fill="${c.gold}" opacity="${c.sparkle}" d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z"/>`;

// ---- Props ---------------------------------------------------------------------------------

// Slender palm on a gentle lean: tapered trunk, fronds, optional string lights, hat or snow.
function palm(bx, by, h, lean, c, opts = {}) {
  const cx = bx + lean, cy = by - h, kx = bx + lean * 0.1, ky = by - h * 0.55;
  const at = t => [(1 - t) ** 2 * bx + 2 * (1 - t) * t * kx + t * t * cx, (1 - t) ** 2 * by + 2 * (1 - t) * t * ky + t * t * cy];
  const tan = t => { const dx = 2 * (1 - t) * (kx - bx) + 2 * t * (cx - kx), dy = 2 * (1 - t) * (ky - by) + 2 * t * (cy - ky), l = Math.hypot(dx, dy); return [dx / l, dy / l]; };
  const wBase = h * 0.04 + 2.5, wTop = h * 0.02 + 1.5, L = [], R = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, [px, py] = at(t), [tx, ty] = tan(t), w = (wBase + (wTop - wBase) * t) / 2;
    L.push([px + ty * w, py - tx * w]); R.push([px - ty * w, py + tx * w]);
  }
  let s = `<path fill="${c.trunk}" d="M${L.map(p => p.map(r1).join(' ')).join(' L')} L${R.reverse().map(p => p.map(r1).join(' ')).join(' L')} Z"/>`;
  const fl = h * 0.34;
  [[-172, 0.8, 0], [-148, 1, 1], [-118, 0.9, 0], [-88, 0.55, 1], [-60, 0.9, 0], [-32, 1, 1], [-8, 0.8, 0], [18, 0.62, 1], [162, 0.62, 1]].forEach(([deg, k, alt]) => {
    const a = (deg * Math.PI) / 180, len = fl * k;
    const tx = cx + len * Math.cos(a), ty = cy + len * Math.sin(a) + len * 0.38 * Math.abs(Math.cos(a));
    const mx = cx + len * 0.5 * Math.cos(a), my = cy + len * 0.5 * Math.sin(a) - len * 0.22;
    s += `<path fill="${alt ? c.palmDark : c.palm}" d="M${r1(cx)} ${r1(cy)} Q${r1(mx)} ${r1(my)} ${r1(tx)} ${r1(ty)} Q${r1(mx + 2)} ${r1(my + len * 0.2)} ${r1(cx)} ${r1(cy + 2)} Z"/>`;
    if (opts.snow && k > 0.7) s += `<ellipse cx="${r1(mx)}" cy="${r1(my - 1)}" rx="${r1(len * 0.26)}" ry="3.2" fill="${c.snow}" transform="rotate(${Math.round(deg / 6)} ${r1(mx)} ${r1(my)})"/>`;
    if (opts.lights && k > 0.85) s += bulb(mx * 0.35 + tx * 0.65, my * 0.2 + ty * 0.8 + 1, c.bulbs[(Math.abs(deg) / 10 | 0) % c.bulbs.length], c, 2);
  });
  s += `<circle cx="${r1(cx - 2)}" cy="${r1(cy + 4)}" r="3.2" fill="${c.trunk}"/><circle cx="${r1(cx + 3)}" cy="${r1(cy + 5)}" r="2.6" fill="${c.trunk}"/>`;
  if (opts.lights) {
    const n = Math.round(h / 19);
    for (let i = 1; i < n; i++) { const t = i / n, [px, py] = at(t); s += bulb(px + (i % 2 ? 4.5 : -4.5) * (1 - t * 0.4), py, c.bulbs[i % c.bulbs.length], c, 1.7); }
  }
  if (opts.hat) s += santaHat(cx + 1, cy - 3, opts.hat, -8, c);
  if (opts.star) s += starShape(cx, cy - h * 0.2, 8, c.gold);
  return s;
}

// A flat-topped, wind-bent Torrey pine.
const torreyPine = (x, base, h, c, snow) => {
  let s = `<path fill="${c.trunk}" d="M${x - 3} ${base} Q${x - 8} ${base - h * 0.5} ${x + 4} ${base - h * 0.78} L${x + 8} ${base - h * 0.78} Q${x + 1} ${base - h * 0.5} ${x + 4} ${base} Z"/>`;
  [[0, 0.8, 30, 9], [-26, 0.7, 24, 8], [30, 0.74, 24, 8], [10, 0.95, 20, 7]].forEach(([dx, ty, rx, ry]) => {
    s += `<ellipse cx="${x + dx + 6}" cy="${r1(base - h * ty)}" rx="${rx}" ry="${ry}" fill="${c.pineTree}"/>`;
    if (snow) s += `<ellipse cx="${x + dx + 6}" cy="${r1(base - h * ty - ry * 0.55)}" rx="${r1(rx * 0.8)}" ry="${r1(ry * 0.45)}" fill="${c.snow}"/>`;
  });
  return s;
};

const lighthouse = (x, base, h, c, lit) => `<g>
    <path fill="${c.towerBody}" d="M${x - 11} ${base} L${x - 7} ${base - h} L${x + 7} ${base - h} L${x + 11} ${base} Z"/>
    <rect x="${x - 12}" y="${base - h - 4}" width="24" height="5" fill="${c.rail}"/>
    <rect x="${x - 6}" y="${base - h - 17}" width="12" height="13" fill="${c.window}" opacity="${lit ? 1 : 0.55}"/>
    <path fill="${c.towerRoof}" d="M${x - 9} ${base - h - 17} L${x} ${base - h - 27} L${x + 9} ${base - h - 17} Z"/>
    <rect x="${x - 6}" y="${base - h * 0.55}" width="12" height="5" fill="${c.towerRoof}" opacity="0.8"/>
  </g>`;

// Lifeguard tower on stilts with a lookout window and a small flag.
const lifeguard = (x, base, c, o = {}) => {
  let s = `<g stroke="${c.rail}" stroke-width="3"><path d="M${x - 17} ${base} L${x - 14} ${base - 18}"/><path d="M${x + 17} ${base} L${x + 14} ${base - 18}"/><path d="M${x - 16} ${base - 6} L${x + 14} ${base - 18}"/></g>
    <rect x="${x - 21}" y="${base - 22}" width="42" height="4" fill="${c.rail}"/>
    <rect x="${x - 15}" y="${base - 46}" width="30" height="24" fill="${c.towerBody}"/>
    <rect x="${x - 10}" y="${base - 41}" width="20" height="9" fill="${c.window}"/>
    <rect x="${x - 15}" y="${base - 27}" width="30" height="3.4" fill="${c.towerRoof}"/>
    <path fill="${c.towerRoof}" d="M${x - 20} ${base - 46} L${x + 20} ${base - 46} L${x + 14} ${base - 53} L${x - 14} ${base - 53} Z"/>
    <rect x="${x + 11}" y="${base - 70}" width="1.8" height="18" fill="${c.rail}"/><path fill="${c.towerRoof}" d="M${x + 12.8} ${base - 70} l10 3 l-10 4 Z"/>`;
  if (o.snow) s += `<path fill="${c.snow}" d="M${x - 21} ${base - 46} L${x + 21} ${base - 46} L${x + 14} ${base - 53} L${x - 14} ${base - 53} Z"/><rect x="${x - 21}" y="${base - 23}" width="42" height="3" fill="${c.snow}"/>`;
  if (o.lights) for (let i = 0; i <= 7; i++) s += bulb(x - 21 + i * 6, base - 46 + Math.sin(i * 1.5) * 1.5 + 2, c.bulbs[i % c.bulbs.length], c, 1.9);
  if (o.wreath) s += `<circle cx="${x}" cy="${base - 12}" r="0" fill="none"/>`;
  return s;
};

// The Coaster-style commuter train running along the bluff-top tracks.
function train(x0, x1, c, lit) {
  const y0 = bluffAt(x0) - 2, slope = (Math.atan2(bluffAt(x1) - y0, x1 - x0) * 180) / Math.PI;
  let s = `<g transform="translate(${x0} ${r1(y0)}) rotate(${r1(slope)})"><rect x="-4" y="0" width="${x1 - x0 + 8}" height="2.4" fill="${c.rail}"/>`;
  for (let car = 0, x = 0; x + 58 <= x1 - x0; car++, x += 62) {
    s += `<rect x="${x}" y="-17" width="58" height="16" rx="4" fill="${c.trainBody}"/><rect x="${x}" y="-6" width="58" height="3" fill="${c.trainStripe}"/>`;
    for (let w = 0; w < 6; w++) s += `<rect x="${x + 5 + w * 9}" y="-14" width="6" height="6" rx="1" fill="${c.trainWin}" opacity="${lit ? 1 : 0.8}"/>`;
    if (lit) s += `<ellipse cx="${x + 29}" cy="-9" rx="34" ry="12" fill="${c.window}" opacity="0.1"/>`;
    s += `<circle cx="${x + 12}" cy="0" r="2.6" fill="${c.rail}"/><circle cx="${x + 46}" cy="0" r="2.6" fill="${c.rail}"/>`;
  }
  return s + '</g>';
}

// Beach-access staircase down the bluff with a railing.
function stairs(x0, x1, c, snow) {
  const n = 10, dx = (x1 - x0) / n;
  let tread = '', rail = '';
  for (let i = 0; i <= n; i++) {
    const x = x0 + i * dx, y = bluffAt(x) - 3;
    tread += `${i ? 'L' : 'M'}${r1(x)} ${r1(y)} ` + (i < n ? `L${r1(x + dx)} ${r1(y)} ` : '');
    rail += `<path d="M${r1(x)} ${r1(y)} L${r1(x)} ${r1(y - 15)}"/>`;
  }
  return `<g fill="none" stroke="${c.rail}" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="3" d="${tread}"/><g stroke-width="1.8">${rail}</g>
    <path stroke-width="2" d="M${x0} ${r1(bluffAt(x0) - 18)} L${x1} ${r1(bluffAt(x1) - 18)}"/></g>${snow ? `<path fill="none" stroke="${c.snow}" stroke-width="2" d="M${x0} ${r1(bluffAt(x0) - 19)} L${x1} ${r1(bluffAt(x1) - 19)}"/>` : ''}`;
}

const sailboat = (x, y, s, sail, c, lit) => {
  let b = `<g transform="translate(${x} ${y}) scale(${s})">
    <path fill="${sail}" d="M-2 -58 L-2 -6 L-26 -6 Q-14 -28 -2 -58 Z"/>
    <path fill="${sail}" opacity="0.82" d="M3 -50 L3 -6 L22 -6 Q16 -28 3 -50 Z"/>
    <rect x="-3" y="-60" width="2" height="56" fill="${c.hull}"/>
    <path fill="${c.hull}" d="M-30 -4 L28 -4 L22 6 L-22 6 Z"/>`;
  if (lit) {
    for (let i = 0; i <= 4; i++) { const t = i / 4; b += bulb(-2 + 28 * t, -58 + 56 * t + Math.sin(t * Math.PI) * 4, c.bulbs[i % c.bulbs.length], c, 1.5); }
    for (let i = 0; i <= 4; i++) { const t = i / 4; b += bulb(-2 - 30 * t, -58 + 54 * t + Math.sin(t * Math.PI) * 4, c.bulbs[(i + 2) % c.bulbs.length], c, 1.5); }
  }
  return b + '</g>';
};

// A boat-parade boat: hull, cabin, mast with strings of lights and a star on top.
function paradeBoat(x, y, s, c) {
  let b = `<g transform="translate(${x} ${y}) scale(${s})">
    <circle cx="0" cy="-26" r="70" fill="url(#bg)" opacity="${c.paradeGlow}"/>
    <path fill="${c.hull}" d="M-44 -4 L44 -4 L50 -12 L52 -4 L38 8 L-34 8 Z"/>
    <rect x="-20" y="-20" width="32" height="17" rx="2" fill="${c.towerBody}"/>
    <rect x="-14" y="-16" width="6" height="7" fill="${c.window}"/><rect x="-4" y="-16" width="6" height="7" fill="${c.window}"/>
    <rect x="-1.5" y="-62" width="3" height="42" fill="${c.hull}"/>`;
  const strand = (x0, y0, x1, y1, n, sag, off) => { for (let i = 0; i <= n; i++) { const t = i / n; b += bulb(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag, c.bulbs[(i + off) % c.bulbs.length], c, 1.8); } };
  strand(0, -60, 50, -10, 5, 5, 0); strand(0, -60, -44, -6, 5, 5, 2); strand(0, -44, 36, -8, 3, 3, 1); strand(0, -44, -32, -6, 3, 3, 3);
  return b + starShape(0, -66, 6.5, c.gold) + '</g>';
}

// Soft colored streaks on the water under a lit boat.
const reflection = (x, y, w, c) => `<g stroke-linecap="round" stroke-width="2.4" opacity="${c.reflect}">${[0, 1, 2, 3].map(i => `<path stroke="${c.bulbs[i % c.bulbs.length]}" d="M${r1(x - w / 2 + i * 7)} ${y + 6 + i * 5} h${r1(w * (0.6 - i * 0.1))}"/>`).join('')}</g>`;

function seaLion(x, y, s, c) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path fill="${c.seaLion}" d="M-28 0 C-30 -8 -22 -14 -14 -20 C-8 -26 -4 -34 0 -40 C2 -44 8 -46 12 -44 C16 -43 22 -42 26 -40 C27 -38 24 -37 20 -37 C14 -36 12 -32 12 -26 C14 -14 12 -6 10 0 Z"/>
    <path fill="${c.seaLionDark}" d="M-2 -22 C6 -18 12 -10 10 -3 C4 -8 -2 -14 -6 -18 Z"/>
    <circle cx="15" cy="-41" r="1.3" fill="${c.hull}"/>
  </g>${santaHat(x + 6 * s, y - 45 * s, s * 0.95, -4, c)}`;
}

const rock = (x, base, w, h, c) => `<path fill="${c.rock}" d="M${x - w / 2} ${base} C${x - w / 2 + 4} ${base - h * 0.6} ${x - w * 0.2} ${base - h} ${x} ${base - h} C${x + w * 0.25} ${base - h} ${x + w / 2 - 4} ${base - h * 0.6} ${x + w / 2} ${base} Z"/>`;

function giftBox(x, base, w, h, fill, c) {
  return `<rect x="${x - w / 2}" y="${base - h}" width="${w}" height="${h}" rx="2" fill="${fill}"/><rect x="${x - 2}" y="${base - h}" width="4" height="${h}" fill="${c.ribbon}"/><rect x="${x - w / 2}" y="${base - h * 0.55}" width="${w}" height="3.4" fill="${c.ribbon}"/>
    <path fill="${c.ribbon}" d="M${x} ${base - h} q-9 -9 -9 -2 q0 4 9 2 q9 2 9 -2 q0 -7 -9 2 Z"/>`;
}

// Surfboard stuck in the sand, optionally wearing a wreath.
const surfboard = (x, base, c, wreath) => `<g transform="translate(${x} ${base}) rotate(-9)">
    <path fill="${c.board}" d="M0 6 C-14 -10 -15 -48 0 -84 C15 -48 14 -10 0 6 Z"/>
    <rect x="-1.4" y="-80" width="2.8" height="84" fill="${c.boardStripe}" opacity="0.9"/>
    ${wreath ? `<circle cx="0" cy="-38" r="11" fill="none" stroke="${c.palm}" stroke-width="5"/>
    <circle cx="-8" cy="-42" r="1.9" fill="${c.bulbs[0]}"/><circle cx="7" cy="-33" r="1.9" fill="${c.bulbs[1]}"/><circle cx="5" cy="-46" r="1.9" fill="${c.bulbs[0]}"/>
    <path fill="${c.bulbs[0]}" d="M0 -27 l-6 7 l4 -1 l2 4 l2 -4 l4 1 Z"/>` : ''}
  </g><path fill="${c.sandDark}" d="M${x - 22} ${base + 4} Q${x} ${base - 8} ${x + 24} ${base + 4} Z"/>`;

// A surfer standing with a board, wearing a beanie.
const surfer = (x, base, c, beanie, boardFill) => `<g>
    <ellipse cx="${x + 13}" cy="${base - 22}" rx="5.5" ry="24" fill="${boardFill}" transform="rotate(8 ${x + 13} ${base - 22})"/>
    <rect x="${x - 4}" y="${base - 16}" width="3.6" height="16" fill="${c.hull}"/><rect x="${x + 1}" y="${base - 16}" width="3.6" height="16" fill="${c.hull}"/>
    <rect x="${x - 5}" y="${base - 33}" width="10" height="18" rx="3" fill="${c.hull}"/>
    <circle cx="${x}" cy="${base - 39}" r="5" fill="${c.skin}"/>
    <path fill="${beanie}" d="M${x - 5.4} ${base - 40} Q${x} ${base - 50} ${x + 5.4} ${base - 40} Z"/><circle cx="${x}" cy="${base - 48}" r="2" fill="${c.fur}"/>
  </g>`;

// A sand-castle snowman: three stacked bucket-shaped towers with crenellated tops.
function castleSnowman(x, base, c) {
  let s = '';
  [[18, 15, 22], [13, 11, 19], [9, 8, 16]].forEach(([wb, wt, h], i) => {
    const y = base - [0, 21, 38][i], tw = [20, 15, 11][i];
    s += `<path fill="${c.castle}" d="M${x - wb} ${y} L${x - wt} ${y - h} L${x + wt} ${y - h} L${x + wb} ${y} Z"/>`;
    for (let k = -1; k <= 1; k++) s += `<rect x="${x + k * wt * 0.62 - 2.2}" y="${y - h - 4}" width="4.4" height="4.5" fill="${c.castle}"/>`;
    s += `<rect x="${x - tw / 2}" y="${y - h * 0.6}" width="${tw}" height="2" fill="${c.sandDark}" opacity="0.6"/>`;
  });
  const hy = base - 38 - 16;
  return s + `<circle cx="${x - 3}" cy="${hy + 6}" r="1.4" fill="${c.hull}"/><circle cx="${x + 3}" cy="${hy + 6}" r="1.4" fill="${c.hull}"/>
    <path fill="${c.bulbs[3]}" d="M${x} ${hy + 8} l10 2 l-10 2 Z"/>
    <path fill="${c.hat}" d="M${x - 9} ${hy - 4} Q${x} ${hy - 15} ${x + 9} ${hy - 4} Z"/><circle cx="${x}" cy="${hy - 14}" r="2.4" fill="${c.fur}"/>
    <circle cx="${x}" cy="${base - 28}" r="1.3" fill="${c.hull}"/><circle cx="${x}" cy="${base - 21}" r="1.3" fill="${c.hull}"/>`;
}

const goalpost = (x, base, h, color) => `<g fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round">
    <path d="M${x} ${base} L${x} ${base - h * 0.45}"/>
    <path d="M${x - 24} ${base - h * 0.45} L${x + 24} ${base - h * 0.45}"/>
    <path d="M${x - 24} ${base - h * 0.45} L${x - 24} ${base - h}"/>
    <path d="M${x + 24} ${base - h * 0.45} L${x + 24} ${base - h}"/>
  </g>`;

// Fire ring on the beach with a small flame.
const fireRing = (x, base, c, lit) => `<ellipse cx="${x}" cy="${base}" rx="17" ry="5" fill="${c.rail}"/><ellipse cx="${x}" cy="${base - 1.5}" rx="13" ry="3.4" fill="${c.sandDark}"/>
  ${lit ? `<circle cx="${x}" cy="${base - 9}" r="22" fill="url(#bg)" opacity="0.5"/><path fill="${c.fire}" d="M${x - 7} ${base - 2} Q${x - 8} ${base - 12} ${x - 1} ${base - 18} Q${x} ${base - 10} ${x + 3} ${base - 14} Q${x + 8} ${base - 8} ${x + 7} ${base - 2} Z"/><path fill="${c.gold}" d="M${x - 3} ${base - 2} Q${x - 3} ${base - 8} ${x} ${base - 11} Q${x + 3} ${base - 7} ${x + 3} ${base - 2} Z"/>` : ''}`;

// Pier on pilings with lamp posts.
function pier(x0, x1, deckY, c, lit) {
  let s = `<g fill="${c.rail}">`;
  for (let x = x0; x <= x1; x += 16) s += `<rect x="${x}" y="${deckY}" width="3" height="${330 - deckY}"/>`;
  s += `<rect x="${x0 - 4}" y="${deckY - 3}" width="${x1 - x0 + 8}" height="5"/></g>`;
  for (let x = x0 + 12; x <= x1; x += 44) { s += `<rect x="${x}" y="${deckY - 20}" width="2" height="17" fill="${c.rail}"/>`; s += lit ? bulb(x + 1, deckY - 22, c.bulbs[1], c, 2.6) : `<circle cx="${x + 1}" cy="${deckY - 22}" r="2.4" fill="${c.window}"/>`; }
  if (lit) for (let x = x0 + 13; x < x1; x += 44) for (let i = 1; i < 4; i++) s += bulb(x + i * 11, deckY - 20 + Math.sin(i / 4 * Math.PI) * 5 - 1, c.bulbs[(i + 2) % c.bulbs.length], c, 1.6);
  return s;
}

const firework = (x, y, r, color) => {
  let s = `<g stroke="${color}" stroke-linecap="round" fill="${color}">`;
  const n = 20;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x1 = x + Math.cos(a) * r * 0.3, y1 = y + Math.sin(a) * r * 0.3;
    const x2 = x + Math.cos(a) * r, y2 = y + Math.sin(a) * r * 0.95 + r * 0.06;
    s += `<path stroke-width="2" opacity="0.85" d="M${r1(x1)} ${r1(y1)} L${r1(x2)} ${r1(y2)}"/><circle cx="${r1(x2)}" cy="${r1(y2)}" r="2.4" stroke="none"/>`;
  }
  return s + `<circle cx="${x}" cy="${y}" r="${r1(r * 0.12)}" stroke="none" opacity="0.9"/></g>`;
};

const confetti = (n, colors, yMax) => {
  let s = '<g opacity="0.85">';
  for (let i = 0; i < n; i++) {
    const x = r1(between(0, W)), y = r1(between(60, yMax));
    s += `<rect x="${x - 3.5}" y="${y - 1.5}" width="7" height="3" rx="1" fill="${colors[i % colors.length]}" transform="rotate(${Math.round(between(0, 180))} ${x} ${y})"/>`;
  }
  return s + '</g>';
};

// ---- Shared layers ---------------------------------------------------------------------------

const HORIZON = 240;

// Ocean, distant headland with a racetrack grandstand silhouette, and glints on the water.
function backdrop(c) {
  let s = `<path fill="${c.far}" d="M1040 ${HORIZON + 2} C1120 ${HORIZON - 6} 1200 ${HORIZON - 16} 1300 ${HORIZON - 16} C1420 ${HORIZON - 16} 1520 ${HORIZON - 10} 1640 ${HORIZON - 4} L1640 ${HORIZON + 2} Z"/>
    <g fill="${c.far}"><rect x="1330" y="${HORIZON - 30}" width="120" height="14"/><path d="M1326 ${HORIZON - 30} L1454 ${HORIZON - 30} L1440 ${HORIZON - 38} L1340 ${HORIZON - 38} Z"/><rect x="1380" y="${HORIZON - 52}" width="14" height="16"/><path d="M1378 ${HORIZON - 52} L1387 ${HORIZON - 60} L1396 ${HORIZON - 52} Z"/></g>`;
  s += `<rect x="0" y="${HORIZON}" width="${W}" height="${H - HORIZON}" fill="${c.water}"/><rect x="0" y="${HORIZON + 34}" width="${W}" height="${H}" fill="${c.water2}" opacity="0.5"/>`;
  s += `<g stroke="${c.glint}" stroke-width="2" stroke-linecap="round" opacity="0.5">`;
  for (let i = 0; i < 40; i++) { const gx = between(620, 1600), gy = between(HORIZON + 6, 322), gl = between(10, 38); s += `<path d="M${r1(gx)} ${r1(gy)} h${r1(gl)}"/>`; }
  return s + '</g>';
}

// The bluff with sandstone strata, ice plant on top, the stairs, and the foreground beach.
function bluffAndBeach(c, o = {}) {
  let s = `<path fill="${c.bluff}" d="${smoothLine(BLUFF)} L900 360 L-40 360 Z"/>`;
  s += `<g fill="none" stroke="${c.bluffDark}" stroke-width="2.4" opacity="0.5">`;
  for (const k of [26, 52, 78]) { let d = ''; for (let x = -40; x <= 800; x += 20) { const y = bluffAt(x) + k + 3 * Math.sin(x / 30 + k); if (y < 326) d += `${d ? 'L' : 'M'}${x} ${r1(y)} `; } if (d) s += `<path d="${d}"/>`; }
  s += '</g>';
  s += `<path fill="none" stroke="${c.plant}" stroke-width="6" stroke-linecap="round" d="${smoothLine(BLUFF.slice(0, 7))}"/>`;
  if (o.snowCap) s += `<path fill="none" stroke="${c.snow}" stroke-width="7" stroke-linecap="round" d="${smoothLine(BLUFF.slice(0, 8))}" transform="translate(0 -2)"/>`;
  return s;
}

function beach(c) {
  let s = `<path fill="${c.sand}" d="M-40 360 L-40 334 C300 328 600 330 900 330 C1200 330 1450 334 1640 332 L1640 360 Z"/>`;
  s += `<path fill="none" stroke="${c.foam}" stroke-width="3" stroke-linecap="round" opacity="0.65" d="M880 328 C960 324 1040 330 1120 326 C1200 322 1280 330 1360 326 C1440 322 1520 328 1640 325"/>`;
  s += `<path fill="${c.sandDark}" d="M-40 360 L-40 351 Q400 344 800 352 T1640 348 L1640 360 Z"/>`;
  return s;
}

const sceneStyle = (extra = '') => `<style>
    .tw{animation:lz-tw 3.6s ease-in-out infinite}.t1{animation-duration:4.4s;animation-delay:-1.2s}.t2{animation-duration:3.1s;animation-delay:-2.1s}.t3{animation-duration:5.2s;animation-delay:-3s}
    @keyframes lz-tw{0%,100%{opacity:.35}50%{opacity:1}}
    ${extra}
    @media (prefers-reduced-motion: reduce){.tw,.fog{animation:none}}
  </style>`;

const defsFor = (c, extra = '') => glowDefs('bg', c.glowLight, 1) + extra;

// ---- Scenes ----------------------------------------------------------------------------------

// Sunny San Diego Christmas: lit palms with Santa hats, sea lion on a rock, surfboard wreath, presents.
function sdpalms(c) {
  reseed(97); bulbCount = 0;
  let s = backdrop(c);
  s += sailboat(780, 292, 0.8, c.sail, c, false) + sailboat(1130, 288, 0.6, c.sail2, c, false);
  s += bluffAndBeach(c) + train(30, 400, c, false);
  s += torreyPine(330, bluffAt(330) + 2, 70, c) + stairs(440, 700, c);
  s += palm(60, bluffAt(60) + 4, 150, 14, c, { lights: true }) + palm(150, bluffAt(150) + 4, 120, -10, c, { lights: true, hat: 1 });
  s += beach(c);
  s += surfboard(690, 340, c, true);
  s += lifeguard(860, 340, c, { lights: true });
  s += rock(1010, 342, 70, 22, c) + seaLion(1010, 322, 1, c);
  s += giftBox(1150, 346, 26, 22, c.gifts.red, c) + giftBox(1184, 348, 20, 17, c.gifts.green, c) + giftBox(1210, 349, 18, 14, c.gifts.gold, c);
  s += palm(1262, 340, 90, 6, c, { star: true });
  [[1248, 304, 'red'], [1264, 300, 'gold'], [1278, 305, 'green'], [1257, 314, 'gold'], [1272, 314, 'red']].forEach(([ox, oy, k]) => { s += `<circle cx="${ox}" cy="${oy}" r="3.2" fill="${c.gifts[k]}"/>`; });
  s += palm(1420, 338, 225, -20, c, { lights: true }) + palm(1500, 338, 260, 20, c, { lights: true, hat: 1.15 }) + palm(1572, 340, 180, -14, c, { lights: true });
  [[420, 128, 7], [1010, 96, 6], [1390, 120, 5], [660, 170, 5]].forEach(([x, y, r], i) => { s += sparkle(x, y, r, c, i); });
  return { defs: defsFor(c) + sceneStyle(), body: s };
}

// Harbor parade of lights: lit boats with glowing reflections, a lit pier, the Coaster glowing on the bluff.
function sdparade(c) {
  reseed(131); bulbCount = 0;
  let s = backdrop(c);
  s += paradeBoat(850, 316, 1.1, c) + paradeBoat(1140, 306, 0.85, c);
  s += sailboat(1330, 300, 0.75, c.sail, c, true) + sailboat(700, 298, 0.7, c.sail2, c, true);
  s += reflection(850, 322, 80, c) + reflection(1140, 312, 62, c) + reflection(1330, 304, 44, c);
  s += pier(1400, 1600, 300, c, true);
  s += bluffAndBeach(c) + train(30, 400, c, true);
  s += torreyPine(330, bluffAt(330) + 2, 70, c) + stairs(440, 700, c);
  s += palm(60, bluffAt(60) + 4, 150, 14, c, { lights: true }) + palm(150, bluffAt(150) + 4, 120, -10, c, { lights: true });
  s += beach(c);
  s += lifeguard(620, 340, c, { lights: true });
  s += fireRing(1010, 342, c, true);
  s += palm(1060, 340, 200, 18, c, { lights: true }) + palm(1230, 340, 230, -18, c, { lights: true, hat: 1.1 });
  s += surfboard(1340, 340, c, true);
  s += palm(1560, 338, 200, -16, c, { lights: true });
  [[420, 110, 7], [1010, 86, 6], [660, 160, 5], [1480, 130, 5]].forEach(([x, y, r], i) => { s += sparkle(x, y, r, c, i); });
  return { defs: defsFor(c) + sceneStyle(), body: s };
}

// Marine layer: soft fog over the bluff and beach, a lighthouse, a lifeguard tower, muted palms.
function frost(c) {
  reseed(41); bulbCount = 0;
  let s = backdrop(c);
  s += sailboat(900, 292, 0.7, c.sail, c, false) + sailboat(1180, 288, 0.55, c.sail2, c, false);
  s += bluffAndBeach(c) + train(30, 400, c, false);
  s += lighthouse(500, bluffAt(500) + 4, 78, c, false) + torreyPine(300, bluffAt(300) + 2, 66, c) + stairs(560, 760, c);
  s += palm(60, bluffAt(60) + 4, 150, 14, c, {}) + palm(150, bluffAt(150) + 4, 120, -10, c, {});
  s += beach(c);
  s += lifeguard(900, 340, c) + surfboard(780, 340, c, false);
  s += palm(1400, 338, 215, -18, c, {}) + palm(1500, 338, 250, 18, c, {}) + palm(1570, 340, 170, -12, c, {});
  const fog = (y, h, o, cls) => `<g class="fog ${cls}"><rect x="-200" y="${y}" width="2000" height="${h}" fill="url(#fogg)" opacity="${o}"/></g>`;
  s += fog(150, 70, c.fogOp * 0.8, 'f1') + fog(215, 60, c.fogOp, 'f2') + fog(272, 60, c.fogOp * 0.9, 'f1');
  const fogDefs = `<linearGradient id="fogg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.fog}" stop-opacity="0"/><stop offset="0.5" stop-color="${c.fog}" stop-opacity="1"/><stop offset="1" stop-color="${c.fog}" stop-opacity="0"/></linearGradient>`;
  return { defs: defsFor(c, fogDefs) + sceneStyle('.fog{animation:lz-fog 46s ease-in-out infinite alternate}.f2{animation-duration:62s;animation-direction:alternate-reverse}@keyframes lz-fog{from{transform:translateX(-40px)}to{transform:translateX(40px)}}'), body: s };
}

// A snow day at the beach: snow on the bluff, palms, tower and sand; beanie surfers; a sand-castle snowman.
function snowgame(c) {
  reseed(53); bulbCount = 0;
  let s = backdrop(c);
  s += sailboat(900, 292, 0.7, c.sail, c, false);
  s += bluffAndBeach(c, { snowCap: true }) + train(30, 400, c, false);
  s += torreyPine(330, bluffAt(330) + 2, 70, c, true) + stairs(440, 700, c, true);
  s += palm(60, bluffAt(60) + 4, 150, 14, c, { snow: true }) + palm(150, bluffAt(150) + 4, 120, -10, c, { snow: true });
  s += beach(c);
  s += lifeguard(860, 340, c, { snow: true });
  s += surfer(740, 344, c, c.hat, c.board) + surfer(780, 346, c, c.bulbs[1], c.sail2);
  s += castleSnowman(1010, 346, c);
  s += goalpost(1180, 346, 96, c.gold) + `<ellipse cx="1240" cy="344" rx="8" ry="5" fill="${c.trunk}" transform="rotate(-18 1240 344)"/>`;
  s += palm(1420, 338, 225, -20, c, { snow: true }) + palm(1500, 338, 255, 20, c, { snow: true }) + palm(1572, 340, 180, -14, c, { snow: true });
  return { defs: defsFor(c), body: s };
}

// New Year's: fireworks over the ocean, a lit pier, the Coaster on the bluff, champagne-gold on navy.
function newyear(c) {
  reseed(79); bulbCount = 0;
  let s = '';
  [[240, 122, 46, 0], [520, 104, 36, 1], [900, 118, 50, 2], [1180, 100, 38, 0], [1420, 124, 44, 1], [700, 156, 28, 2]]
    .forEach(([x, y, r, k]) => { s += `<circle cx="${x}" cy="${y}" r="${r * 1.2}" fill="${c.fw[k]}" opacity="0.06"/>` + firework(x, y, r, c.fw[k]); });
  s += confetti(34, c.fw, 220);
  s += backdrop(c);
  s += `<g stroke="${c.fw[0]}" stroke-width="2" stroke-linecap="round" opacity="0.3"><path d="M840 262 h60"/><path d="M1180 258 h50"/><path d="M520 270 h40"/></g>`;
  s += sailboat(760, 296, 0.7, c.sail, c, true) + sailboat(1160, 292, 0.6, c.sail2, c, true);
  s += pier(1360, 1600, 304, c, true);
  s += bluffAndBeach(c) + train(30, 400, c, true);
  s += torreyPine(330, bluffAt(330) + 2, 70, c) + stairs(440, 700, c);
  s += palm(60, bluffAt(60) + 4, 150, 14, c, { lights: true }) + palm(150, bluffAt(150) + 4, 120, -10, c, { lights: true });
  s += beach(c);
  s += lifeguard(880, 340, c, { lights: true }) + fireRing(1010, 342, c, true);
  s += palm(1250, 340, 215, -18, c, { lights: true }) + palm(1560, 338, 200, -16, c, { lights: true });
  return { defs: defsFor(c) + sceneStyle(), body: s };
}

// ---- Palettes --------------------------------------------------------------------------------

const BASE_DAY = {
  far: '#9CCBD0', bluff: '#D9B98A', bluffDark: '#C29A68', plant: '#6FA06A', water: '#5DB4C0', water2: '#3E9AAE', glint: '#E8FAFB', foam: '#FFFFFF',
  sand: '#F0DDB0', sandDark: '#DEC58F', palm: '#2A8A5E', palmDark: '#1C6F4C', trunk: '#8A6A4A', hull: '#2C4A5C', sail: '#FFF8EA', sail2: '#F0C8A0',
  hat: '#D2343F', fur: '#FFFDF6', bulbs: ['#E0343F', '#F5B52E', '#2FA066', '#FFE6A0'], bulbGlow: 0.28, gold: '#F2B632', glowLight: '#FFD27A',
  rock: '#8F8C86', seaLion: '#7A5A48', seaLionDark: '#5E4436', board: '#FFF3D6', boardStripe: '#D2343F',
  gifts: { red: '#C8323C', gold: '#E2A92E', green: '#1F7A4F' }, ribbon: '#FFF8EA', towerBody: '#F4EAD4', towerRoof: '#C8323C',
  trainBody: '#E9EEF0', trainStripe: '#2E7FA0', trainWin: '#8FC7D8', rail: '#6A5A48', pineTree: '#3F7A52', window: '#FFD27A',
  fog: '#FFFFFF', fogOp: 0, snow: '#FFFFFF', paradeGlow: 0.18, reflect: 0.3, sparkle: 0.7, skin: '#D9A47E', castle: '#F0DDB0', fire: '#F08A2E', fw: ['#C9A23A', '#7A8496', '#D4607A']
};
const BASE_NIGHT = {
  far: '#16405A', bluff: '#3A4A52', bluffDark: '#2A383F', plant: '#1F4A42', water: '#0C3550', water2: '#0A2A44', glint: '#7FB6D6', foam: '#9FD0E6',
  sand: '#4A5A5A', sandDark: '#364448', palm: '#0F4A3E', palmDark: '#0A382F', trunk: '#1E2A2E', hull: '#0A1C28', sail: '#CFE0E6', sail2: '#E8B8A0',
  hat: '#E24A52', fur: '#F4F0E6', bulbs: ['#FF5A63', '#FFD36B', '#52D69A', '#FFF0C0'], bulbGlow: 0.4, gold: '#FFD36B', glowLight: '#FFD36B',
  rock: '#3E4A52', seaLion: '#6A5448', seaLionDark: '#4E3E36', board: '#E8E0C8', boardStripe: '#E24A52',
  gifts: { red: '#D8434B', gold: '#E8B84A', green: '#2FA070' }, ribbon: '#F2E6C8', towerBody: '#8A99A0', towerRoof: '#D8434B',
  trainBody: '#6E8590', trainStripe: '#3AA0C8', trainWin: '#FFD36B', rail: '#2A363C', pineTree: '#154035', window: '#FFD36B',
  fog: '#9FB6C8', fogOp: 0, snow: '#DCE8F0', paradeGlow: 0.35, reflect: 0.45, sparkle: 0.8, skin: '#9A7A62', castle: '#8A8E86', fire: '#FF9A3D', fw: ['#E6C46A', '#D8DEE8', '#F28CA0']
};

const SCENES = {
  sdpalms: { draw: sdpalms, night: { ...BASE_NIGHT, far: '#27456A', water: '#16405E', water2: '#102F4C', bluff: '#46505A', sand: '#55605E' }, day: { ...BASE_DAY } },
  sdparade: {
    draw: sdparade,
    night: { ...BASE_NIGHT, far: '#102A4A', water: '#08243E', water2: '#061B31', bluff: '#2A3A48', bluffDark: '#1E2B36', sand: '#3A4650', sandDark: '#2A343C', paradeGlow: 0.45, reflect: 0.6 },
    day: { ...BASE_DAY, far: '#C79A8A', water: '#E8A878', water2: '#C9806A', glint: '#FFE3B0', bluff: '#C98A60', bluffDark: '#A96C48', sand: '#EBC893', sandDark: '#D6AE78', sail: '#FFEBD0', sail2: '#FFC9A0', palm: '#2B6E58', palmDark: '#1F5744', glowLight: '#FFB347', reflect: 0.5, paradeGlow: 0.3, trunk: '#6E4E3C' }
  },
  frost: {
    draw: frost,
    night: { ...BASE_NIGHT, far: '#1E2F40', water: '#16303F', water2: '#12283A', bluff: '#2E3D49', bluffDark: '#223039', plant: '#22443F', sand: '#46545C', sandDark: '#364249', palm: '#1C4A44', palmDark: '#143A36', fog: '#8FA6BA', fogOp: 0.34, glint: '#6E90A8' },
    day: { ...BASE_DAY, far: '#B8C8D0', water: '#9FB8C2', water2: '#8CA8B6', glint: '#E6EEF2', bluff: '#BDBFB8', bluffDark: '#9DA29E', plant: '#7E9A8C', sand: '#DEDACE', sandDark: '#CAC8BC', palm: '#4E7A70', palmDark: '#3C6660', trunk: '#6E6A62', pineTree: '#5E8678', fog: '#F2F6F8', fogOp: 0.62, towerBody: '#EDEAE0', towerRoof: '#B85A55', trainBody: '#DCE2E4' }
  },
  snowgame: {
    draw: snowgame,
    night: { ...BASE_NIGHT, far: '#22364C', water: '#12334A', water2: '#0E2A3E', bluff: '#4A5E70', bluffDark: '#364858', sand: '#8EA4B8', sandDark: '#7A91A6', foam: '#DCE8F0', castle: '#B7C6D6', hat: '#E24A52', plant: '#6A8A92' },
    day: { ...BASE_DAY, far: '#C3D6E0', water: '#6FB0C0', water2: '#5498AE', bluff: '#C9D4DA', bluffDark: '#A8B6BE', plant: '#9DB8B0', sand: '#F6FAFC', sandDark: '#E0EAF0', castle: '#EBE2CC', pineTree: '#4E8466', towerBody: '#FFFFFF' }
  },
  newyear: {
    draw: newyear,
    night: { ...BASE_NIGHT, far: '#17274F', water: '#0B1A3C', water2: '#081330', glint: '#9FB4E0', bluff: '#1E2A4A', bluffDark: '#151F3A', plant: '#1C3A44', sand: '#2E3858', sandDark: '#222B48', bulbs: ['#E6C46A', '#FFF1C9', '#C9A23A', '#F5D98A'], gold: '#E6C46A', glowLight: '#E6C46A', hat: '#D8434B', rock: '#2E3858', trunk: '#161C30', palm: '#10384A', palmDark: '#0B2C3A', reflect: 0.55, rail: '#1A2038' },
    day: { ...BASE_DAY, far: '#A9B4CC', water: '#6C86B4', water2: '#566FA0', glint: '#E8EEFA', bluff: '#BDAE8E', bluffDark: '#9E8F70', sand: '#E8D9B4', sandDark: '#D2C29A', bulbs: ['#C9A23A', '#F5E3A8', '#A8801A', '#E6C46A'], gold: '#C9A23A', glowLight: '#F5D27A', reflect: 0.4, palm: '#2F6A5A', palmDark: '#22574A', fw: ['#C9A23A', '#7A8496', '#D4607A'] }
  }
};

mkdirSync(OUT, { recursive: true });
for (const [name, scene] of Object.entries(SCENES)) {
  for (const variant of ['night', 'day']) {
    const { defs, body } = scene.draw(scene[variant]);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice">
  <!-- LENZONE ${name} scene (${variant}): Solana Beach / North County San Diego. Stylized and decorative. Generated by scripts/season-scenes.mjs. -->
  <defs>${defs}</defs>
  ${body}
</svg>
`;
    writeFileSync(`${OUT}/${name}-${variant}.svg`, svg);
  }
}
console.log(`wrote ${Object.keys(SCENES).length * 2} scenes to ${OUT}`);
