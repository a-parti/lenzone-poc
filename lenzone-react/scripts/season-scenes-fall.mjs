// Generates the FALL seasonal scenes with a Solana Beach / North County San Diego setting:
// halloween, harvest, salute and thanksgiving (day + night SVG each). Run from lenzone-react/:
//   node scripts/season-scenes-fall.mjs
// Writes public/seasons/<season>-night.svg and -day.svg (1600x360, anchored to the bottom edge,
// same format as scripts/season-scenes.mjs; the sun/moon and stars come from CSS). No text,
// no logos: just coastal bluffs, palms, lifeguard towers, the Coaster train and fall decor.
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = process.argv[2] || 'public/seasons';
const W = 1600, H = 360;

let seed = 1;
const reseed = n => { seed = n; };
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (a, b) => a + rand() * (b - a);
const pick = list => list[Math.floor(rand() * list.length)];
const f = n => Math.round(n * 10) / 10;

// ---- Geometry helpers -----------------------------------------------------------------------

// Smooth closed area under a height function (or point list) across the whole width.
function smoothPts(pts) {
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[i + 1];
    d += ` Q${f(x)} ${f(y)} ${f((x + nx) / 2)} ${f((y + ny) / 2)}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L${f(last[0])} ${f(last[1])}`;
}
function under(at, dy = 0) {
  const pts = [];
  for (let x = -40; x <= W + 40; x += 40) pts.push([x, at(x) + dy]);
  return smoothPts(pts) + ` L${W + 40} ${H + 10} L-40 ${H + 10} Z`;
}
const edge = (at, dy = 0) => {
  const pts = [];
  for (let x = -40; x <= W + 40; x += 40) pts.push([x, at(x) + dy]);
  return smoothPts(pts);
};
// A landform from a list of [x, y] points, filled down to the bottom edge.
const landform = pts => smoothPts(pts) + ` L${pts[pts.length - 1][0]} ${H + 10} L${pts[0][0]} ${H + 10} Z`;
const atPts = (pts, x) => {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    if (x >= x0 && x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[x < pts[0][0] ? 0 : pts.length - 1][1];
};
const fill = (d, color, extra = '') => `<path fill="${color}" ${extra} d="${d}"/>`;
const grad = (id, stops, dir = 'v') => `<linearGradient id="${id}" x1="0" y1="0" x2="${dir === 'v' ? 0 : 1}" y2="${dir === 'v' ? 1 : 0}">${stops.map(([o, col, op = 1]) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${op}"/>`).join('')}</linearGradient>`;
const radial = (id, color, opacity) => `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;

// ---- Sea, sand and shoreline ----------------------------------------------------------------

function seaDefs(c) {
  return grad('sea', c.sea) + grad('haze', [[0, c.haze, 0], [1, c.haze, c.hazeOp]]) + grad('fog', [[0, c.fog, 0], [0.5, c.fog, c.fogOp], [1, c.fog, 0]]);
}
function seaLayer(c, hz, glintX, x0 = -40) {
  const hh = c.hazeH || 80;
  let s = `<rect x="${x0}" y="${hz - hh}" width="${W + 80 - x0 - 40}" height="${hh}" fill="url(#haze)"/>`;
  s += `<rect x="${x0}" y="${hz}" width="${W + 40 - x0}" height="${H - hz + 10}" fill="url(#sea)"/>`;
  s += `<g fill="${c.glint}" opacity="${c.glintOp}">`;
  for (let i = 0; i < 9; i++) {
    const w = 78 - i * 6 + rand() * 16;
    s += `<rect x="${f(glintX + rand() * 30 - 15 - w / 2)}" y="${hz + 6 + i * 8.5}" width="${f(w)}" height="2.6" rx="1.3"/>`;
  }
  s += '</g>';
  s += `<g stroke="${c.wave}" stroke-width="2" stroke-linecap="round" opacity="0.5" fill="none">`;
  for (let i = 0; i < 16; i++) { const x = between(Math.max(x0, 0), W), y = between(hz + 10, hz + 56); s += `<path d="M${f(x)} ${f(y)} h${f(between(26, 90))}"/>`; }
  return s + '</g>';
}
// Wet sand, dry sand, foam line and a darker foreground berm.
function sandLayer(c, at) {
  let s = fill(under(at, -6), c.wet) + fill(under(at, 4), c.sand);
  s += `<path fill="none" stroke="${c.foam}" stroke-width="3" stroke-linecap="round" stroke-dasharray="36 12 18 14" opacity="0.65" d="${edge(at, -7)}"/>`;
  s += `<path fill="none" stroke="${c.foam}" stroke-width="2" stroke-linecap="round" stroke-dasharray="14 22" opacity="0.4" d="${edge(at, -15)}"/>`;
  s += fill(under(x => at(x) + 30 + 4 * Math.sin(x / 140)), c.sandFore);
  return s;
}
const fogBand = (y, h, op = 1) => `<rect x="-40" y="${y}" width="1680" height="${h}" fill="url(#fog)" opacity="${op}"/>`;

// ---- Shapes ---------------------------------------------------------------------------------

function palm(x, base, h, lean, c) {
  const tx = x + lean, ty = base - h, cx = x + lean * 0.15, cy = base - h * 0.55;
  let s = `<path fill="${c.palm}" d="M${f(x - 5)} ${f(base)} Q${f(cx - 3)} ${f(cy)} ${f(tx - 2)} ${f(ty)} L${f(tx + 2)} ${f(ty)} Q${f(cx + 4)} ${f(cy)} ${f(x + 5)} ${f(base)} Z"/>`;
  const L = Math.max(44, h * 0.36);
  [196, 222, 250, 276, 302, 330, 352, 164, 138, 42].forEach((a, i) => {
    const r = (a * Math.PI) / 180, dx = Math.cos(r), dy = Math.sin(r);
    const ex = tx + dx * L, ey = ty + dy * L * 0.35 + L * 0.42;
    const mx = tx + dx * L * 0.5, my = ty + dy * L * 0.5 - L * 0.16;
    const nx = -(my - ty), ny = mx - tx, nl = Math.hypot(nx, ny) || 1, w = L * 0.13;
    s += `<path fill="${i % 2 ? c.palm2 : c.palm}" d="M${f(tx)} ${f(ty)} Q${f(mx + (nx / nl) * w)} ${f(my + (ny / nl) * w)} ${f(ex)} ${f(ey)} Q${f(mx - (nx / nl) * w)} ${f(my - (ny / nl) * w)} ${f(tx)} ${f(ty)} Z"/>`;
  });
  return s + `<circle cx="${f(tx - 3)}" cy="${f(ty + 5)}" r="3.5" fill="${c.palm}"/><circle cx="${f(tx + 3)}" cy="${f(ty + 6)}" r="3.5" fill="${c.palm}"/>`;
}

// Torrey pine: gnarled leaning trunk with flat tufts of needles.
function torrey(x, base, h, c, flip = 1) {
  const p = n => x + n * flip;
  let s = `<path fill="none" stroke="${c.pine}" stroke-linecap="round" stroke-width="${f(h * 0.045 + 2)}" d="M${f(p(0))} ${f(base)} C${f(p(-8))} ${f(base - h * 0.35)} ${f(p(10))} ${f(base - h * 0.6)} ${f(p(2))} ${f(base - h)}"/>`;
  const tuft = (tx, ty, rx) => `<ellipse cx="${f(tx)}" cy="${f(ty)}" rx="${f(rx)}" ry="${f(rx * 0.3)}" fill="${c.pine}"/><ellipse cx="${f(tx - rx * 0.35)}" cy="${f(ty - rx * 0.16)}" rx="${f(rx * 0.55)}" ry="${f(rx * 0.22)}" fill="${c.pine2}"/>`;
  [[-0.1, 0.52, -26, -0.04], [0.1, 0.7, 30, 0.02], [-0.04, 0.86, -22, 0.02]].forEach(([, t, dx]) => {
    const by = base - h * t;
    s += `<path fill="none" stroke="${c.pine}" stroke-width="${f(h * 0.022 + 1)}" stroke-linecap="round" d="M${f(p(dx > 0 ? 4 : -4))} ${f(by + 8)} Q${f(p(dx * 0.6))} ${f(by - 4)} ${f(p(dx))} ${f(by - 8)}"/>`;
    s += tuft(p(dx), by - 10, h * 0.2);
  });
  return s + tuft(p(2), base - h - 4, h * 0.24);
}

const bat = (x, y, s, rot = 0) =>
  `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" d="M-20 0 C-15 -8 -9 -7 -6 -2 C-4 -5 -2 -6 -1 -4 L0 -6 L1 -4 C2 -6 4 -5 6 -2 C9 -7 15 -8 20 0 C15 -3 11 -1 9 4 C6 1 3 2 0 5 C-3 2 -6 1 -9 4 C-11 -1 -15 -3 -20 0 Z"/>`;

const jackOLantern = (x, base, r, c) => `
  <g transform="translate(${x} ${f(base - r * 0.8)})">
    <circle r="${f(r * 2.6)}" fill="url(#glow)"/>
    <ellipse cx="${f(-r * 0.45)}" rx="${f(r * 0.62)}" ry="${f(r * 0.8)}" fill="${c.pumpkinDark}"/>
    <ellipse cx="${f(r * 0.45)}" rx="${f(r * 0.62)}" ry="${f(r * 0.8)}" fill="${c.pumpkinDark}"/>
    <ellipse rx="${f(r * 0.6)}" ry="${f(r * 0.82)}" fill="${c.pumpkin}"/>
    <rect x="-2" y="${f(-r * 1.05)}" width="4" height="${f(r * 0.35)}" rx="1.5" fill="${c.stem}"/>
    <path fill="${c.face}" d="M${f(-r * 0.5)} ${f(-r * 0.15)} l${f(r * 0.18)} ${f(-r * 0.28)} l${f(r * 0.18)} ${f(r * 0.28)} Z M${f(r * 0.14)} ${f(-r * 0.15)} l${f(r * 0.18)} ${f(-r * 0.28)} l${f(r * 0.18)} ${f(r * 0.28)} Z M${f(-r * 0.55)} ${f(r * 0.18)} q${f(r * 0.55)} ${f(r * 0.5)} ${f(r * 1.1)} 0 l${f(-r * 0.2)} ${f(r * 0.08)} l${f(-r * 0.12)} ${f(-r * 0.1)} l${f(-r * 0.14)} ${f(r * 0.12)} l${f(-r * 0.14)} ${f(-r * 0.12)} l${f(-r * 0.12)} ${f(r * 0.1)} Z"/>
  </g>`;

const pumpkin = (x, base, r, body, dark, stem) => `<g transform="translate(${x} ${f(base - r * 0.8)})">
    <ellipse cx="${f(-r * 0.45)}" rx="${f(r * 0.62)}" ry="${f(r * 0.8)}" fill="${dark}"/>
    <ellipse cx="${f(r * 0.45)}" rx="${f(r * 0.62)}" ry="${f(r * 0.8)}" fill="${dark}"/>
    <ellipse rx="${f(r * 0.6)}" ry="${f(r * 0.82)}" fill="${body}"/>
    <rect x="-2" y="${f(-r * 1.05)}" width="4" height="${f(r * 0.35)}" rx="1.5" fill="${stem}"/>
  </g>`;

const haybale = (x, base, r, body, ring) =>
  `<g><rect x="${f(x - r * 1.1)}" y="${f(base - r * 2)}" width="${f(r * 1.6)}" height="${f(r * 2)}" rx="${f(r * 0.3)}" fill="${body}"/>
    <circle cx="${f(x + r * 0.5)}" cy="${f(base - r)}" r="${r}" fill="${body}"/>
    <circle cx="${f(x + r * 0.5)}" cy="${f(base - r)}" r="${f(r * 0.62)}" fill="none" stroke="${ring}" stroke-width="2"/>
    <circle cx="${f(x + r * 0.5)}" cy="${f(base - r)}" r="${f(r * 0.28)}" fill="none" stroke="${ring}" stroke-width="2"/></g>`;

const leaf = (x, y, r, rot, fillc) =>
  `<path transform="translate(${f(x)} ${f(y)}) rotate(${Math.round(rot)})" fill="${fillc}" d="M0 ${-r} C${f(r * 0.8)} ${f(-r * 0.4)} ${f(r * 0.8)} ${f(r * 0.4)} 0 ${r} C${f(-r * 0.8)} ${f(r * 0.4)} ${f(-r * 0.8)} ${f(-r * 0.4)} 0 ${-r} Z"/>`;

const starShape = (x, y, r, color) => {
  let d = '';
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.42 : r; d += `${i ? 'L' : 'M'}${f(x + rr * Math.cos(a))} ${f(y + rr * Math.sin(a))} `; }
  return `<path fill="${color}" d="${d}Z"/>`;
};

// Lifeguard tower on stilts: platform, cabin, pitched roof, flag. `face` makes it a haunted one.
function lifeguard(x, base, k, c, o = {}) {
  let s = `<g transform="translate(${x} ${base}) scale(${k})${o.tilt ? ` rotate(${o.tilt})` : ''}">`;
  if (o.glow) s += `<circle cx="0" cy="-42" r="60" fill="url(#window)"/>`;
  s += `<g fill="${c.tower}">
    <path d="M-20 0 L-15 -26 L-12 -26 L-16 0 Z M20 0 L15 -26 L12 -26 L16 0 Z M-8 0 L-6 -26 L-3 -26 L-4 0 Z M8 0 L6 -26 L3 -26 L4 0 Z"/>
    <rect x="-22" y="-30" width="44" height="5" rx="1"/>
    <rect x="-16" y="-56" width="32" height="26"/>
    <path d="M-22 -56 L-18 -66 L18 -66 L22 -56 Z"/>
    <path d="M-26 -30 L-44 0 L-39 0 L-22 -30 Z"/>
    <rect x="-1" y="-96" width="2.4" height="30"/>
  </g>`;
  s += `<path fill="${c.towerFlag}" d="M1.4 -96 q9 3 18 0 v9 q-9 3 -18 0 Z"/>`;
  s += `<rect x="-22" y="-28.5" width="44" height="2" fill="${c.towerBand}"/><rect x="-16" y="-44" width="32" height="3" fill="${c.towerBand}"/>`;
  if (o.face) {
    s += `<g fill="${c.window}"><path d="M-11 -52 l4 -7 l4 7 Z M3 -52 l4 -7 l4 7 Z"/><path d="M-9 -41 l3 3 l3 -3 l3 3 l3 -3 l3 3 l3 -3 v6 h-18 Z" opacity="0.95"/></g>`;
  } else if (o.window) {
    s += `<rect x="-9" y="-52" width="18" height="12" fill="${c.window}" opacity="0.9"/>`;
  } else {
    s += `<rect x="-9" y="-52" width="18" height="12" fill="${c.towerWin}"/>`;
  }
  return s + '</g>';
}

// Beach-access staircase down a bluff face: zigzag steps and a handrail on posts.
function stairs(x0, y0, x1, y1, c) {
  const n = 13, dx = (x1 - x0) / n, dy = (y1 - y0) / n;
  let d = `M${f(x0)} ${f(y0)}`;
  for (let i = 0; i < n; i++) d += ` h${f(dx)} v${f(dy)}`;
  let s = `<path fill="none" stroke="${c.rail}" stroke-width="3.2" stroke-linejoin="round" d="${d}"/>`;
  s += `<path fill="none" stroke="${c.rail}" stroke-width="2.2" d="M${f(x0)} ${f(y0 - 17)} L${f(x1)} ${f(y1 - 17)}"/>`;
  s += `<g stroke="${c.rail}" stroke-width="2">`;
  for (let i = 0; i <= n; i += 2) s += `<path d="M${f(x0 + dx * i)} ${f(y0 + dy * i)} v-17"/>`;
  return s + '</g>';
}
// Bluff-top railing with posts.
function railing(x0, x1, at, c) {
  let s = `<g stroke="${c.rail}" stroke-width="2">`;
  for (let x = x0; x <= x1; x += 22) s += `<path d="M${x} ${f(at(x))} v-18"/>`;
  s += `</g><path fill="none" stroke="${c.rail}" stroke-width="2.4" d="M${x0} ${f(at(x0) - 18)}`;
  for (let x = x0; x <= x1; x += 22) s += ` L${x} ${f(at(x) - 18)}`;
  return s + '"/>';
}
// Strata lines and a scrubby (ice plant) top on a bluff.
function bluffDetail(pts, x0, x1, c) {
  let s = `<g fill="none" stroke="${c.cliffLine}" stroke-width="2" stroke-linecap="round" opacity="0.55">`;
  for (const off of [26, 52, 78]) { let d = ''; for (let x = x0; x <= x1; x += 30) { const y = atPts(pts, x) + off + 3 * Math.sin(x / 40 + off); d += `${d ? 'L' : 'M'}${x} ${f(y)} `; } s += `<path d="${d}"/>`; }
  s += '</g>';
  s += `<g fill="${c.scrub}">`;
  for (let x = x0; x <= x1; x += between(14, 26)) s += `<ellipse cx="${f(x)}" cy="${f(atPts(pts, x) + 1)}" rx="${f(between(8, 15))}" ry="${f(between(3.5, 5.5))}"/>`;
  return s + '</g>';
}
function rocks(x, base, k, c) {
  const blob = (dx, w, h) => `<path fill="${c.rock}" d="M${f(x + dx - w)} ${f(base)} Q${f(x + dx - w * 0.8)} ${f(base - h)} ${f(x + dx - w * 0.2)} ${f(base - h * 0.9)} Q${f(x + dx + w * 0.4)} ${f(base - h * 1.1)} ${f(x + dx + w)} ${f(base)} Z"/>`;
  return `<ellipse cx="${f(x + 8 * k)}" cy="${f(base + 4)}" rx="${f(30 * k)}" ry="4" fill="${c.pool}" opacity="0.6"/>` + blob(-18 * k, 16 * k, 14 * k) + blob(6 * k, 20 * k, 20 * k) + blob(30 * k, 12 * k, 10 * k);
}
function bonfire(x, base, c, lit = true) {
  let s = '';
  if (lit) s += `<circle cx="${x}" cy="${base - 14}" r="62" fill="url(#fire)"/>`;
  s += `<path fill="${c.log}" d="M${x - 20} ${base - 2} L${x + 14} ${base - 12} L${x + 17} ${base - 8} L${x - 16} ${base + 2} Z M${x + 20} ${base - 2} L${x - 14} ${base - 12} L${x - 17} ${base - 8} L${x + 16} ${base + 2} Z"/>`;
  if (lit) s += `<path fill="${c.flame}" d="M${x} ${base - 46} C${x + 12} ${base - 30} ${x + 18} ${base - 20} ${x + 11} ${base - 8} L${x - 11} ${base - 8} C${x - 18} ${base - 20} ${x - 8} ${base - 30} ${x} ${base - 46} Z"/><path fill="${c.flame2}" d="M${x} ${base - 28} C${x + 6} ${base - 20} ${x + 8} ${base - 14} ${x + 5} ${base - 8} L${x - 5} ${base - 8} C${x - 8} ${base - 14} ${x - 4} ${base - 20} ${x} ${base - 28} Z"/>`;
  s += `<g fill="${c.ring}">`;
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; s += `<ellipse cx="${f(x + Math.cos(a) * 28)}" cy="${f(base + 1 + Math.sin(a) * 6)}" rx="6.5" ry="4.5"/>`; }
  return s + '</g>';
}
// Small surfer standing on a board.
function surfer(x, y, k, c) {
  return `<g transform="translate(${x} ${y}) scale(${k})" fill="${c.surfer}"><path d="M-22 0 Q-8 -4 24 -1 Q8 3 -22 0 Z"/><circle cx="2" cy="-23" r="3.2"/><path d="M0 -19 L5 -19 L6 -9 L9 -2 L5 -2 L2 -8 L-2 -2 L-6 -2 L-1 -10 Z"/><path d="M-4 -18 L-12 -13 M8 -18 L14 -22" stroke="${c.surfer}" stroke-width="2" fill="none"/></g>`;
}
// Coaster-style commuter train, seen from the side, running along a bluff-top track.
function train(x, rail, cars, c) {
  let s = `<rect x="${x - 10}" y="${rail}" width="${cars * 50 + 70}" height="2.4" fill="${c.rail}"/>`;
  s += `<g fill="none" stroke="${c.rail}" stroke-width="1.4" opacity="0.7">`;
  for (let tx = x - 10; tx < x + cars * 50 + 60; tx += 7) s += `<path d="M${tx} ${rail + 2} v3"/>`;
  s += '</g>';
  // locomotive (left) and cab car (right) with passenger cars between
  s += `<path fill="${c.train}" d="M${x} ${rail} L${x} ${rail - 15} L${x + 12} ${rail - 20} L${x + 36} ${rail - 20} L${x + 36} ${rail} Z"/>`;
  s += `<rect x="${x + 6}" y="${rail - 16}" width="10" height="5" fill="${c.trainWin}"/>`;
  for (let i = 0; i < cars; i++) {
    const cx = x + 38 + i * 50;
    s += `<rect x="${cx}" y="${rail - 20}" width="47" height="19" rx="2.5" fill="${c.train}"/><rect x="${cx}" y="${rail - 9}" width="47" height="2.5" fill="${c.trainStripe}"/>`;
    for (let w = 0; w < 5; w++) s += `<rect x="${cx + 5 + w * 8.6}" y="${rail - 17}" width="5.6" height="5.6" rx="1" fill="${c.trainWin}"/>`;
  }
  return s;
}
// Del Mar-style racetrack grandstand silhouette (a long low roof with pennants).
function grandstand(x, base, w, c) {
  let s = `<g fill="${c.stand}"><rect x="${x}" y="${base - 22}" width="${w}" height="22"/><path d="M${x - 6} ${base - 22} L${x + 10} ${base - 36} L${x + w - 10} ${base - 36} L${x + w + 6} ${base - 22} Z"/><rect x="${x + w * 0.4}" y="${base - 48}" width="${w * 0.2}" height="14"/><path d="M${x + w * 0.38} ${base - 48} L${x + w * 0.5} ${base - 60} L${x + w * 0.62} ${base - 48} Z"/></g>`;
  s += `<g stroke="${c.stand}" stroke-width="1.5">`;
  for (let i = 0; i < 5; i++) s += `<path d="M${x + 14 + i * (w - 28) / 4} ${base - 36} v-14"/>`;
  s += `</g><g fill="${c.pennant}">`;
  for (let i = 0; i < 5; i++) s += `<path d="M${x + 14 + i * (w - 28) / 4} ${base - 56} l9 3 l-9 3 Z"/>`;
  return s + '</g>';
}
function ship(x, y, k, c) {
  return `<g transform="translate(${x} ${y}) scale(${k})" fill="${c.ship}"><path d="M-46 0 L40 0 L46 -5 L-50 -5 Z"/><rect x="-30" y="-12" width="44" height="7"/><rect x="-14" y="-20" width="22" height="8"/><rect x="-1" y="-34" width="2" height="14"/><path d="M-44 -5 L-20 -7 L-20 -5 Z"/><circle cx="-6" cy="-16" r="1.6" fill="${c.shipLight}"/></g>`;
}
function swag(x0, y0, x1, y1, sag, n, colors, c) {
  let d = '', s = '';
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)]); }
  d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join(' ');
  s += `<path d="${d}" fill="none" stroke="${c.wire}" stroke-width="1.5"/>`;
  pts.forEach(([x, y], i) => {
    const col = colors[i % colors.length];
    s += `<circle cx="${f(x)}" cy="${f(y + 4)}" r="8" fill="${col}" opacity="${c.bulbGlow}"/><circle cx="${f(x)}" cy="${f(y + 4)}" r="2.8" fill="${col}"/>`;
  });
  return s;
}

// Flag on a tall pole, waving to the right. Pole base at `base`.
function flag(px, top, base, w, h, c) {
  const n = 7, sh = h / n;
  const dy = x => 6 * Math.sin((x / w) * Math.PI * 2.2) * (x / w);
  const band = (x0, x1, y0, y1) => {
    let d = '';
    for (let x = x0; x <= x1; x += 6) d += `${d ? 'L' : 'M'}${f(px + x)} ${f(top + y0 + dy(x))} `;
    for (let x = x1; x >= x0; x -= 6) d += `L${f(px + x)} ${f(top + y1 + dy(x))} `;
    return d + 'Z';
  };
  let s = `<rect x="${px - 2.5}" y="${top - 6}" width="4.5" height="${base - top + 6}" fill="${c.pole}"/><circle cx="${px - 0.3}" cy="${top - 9}" r="4.2" fill="${c.gold}"/>`;
  for (let i = 0; i < n; i++) s += `<path fill="${i % 2 ? c.flagWhite : c.flagRed}" d="${band(0, w, i * sh, (i + 1) * sh + 0.5)}"/>`;
  const cw = w * 0.42, ch = sh * 4;
  s += `<path fill="${c.flagBlue}" d="${band(0, cw, 0, ch)}"/>`;
  for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) {
    const sx = cw * (0.16 + col * 0.23), sy = ch * (0.2 + row * 0.3);
    s += `<circle cx="${f(px + sx)}" cy="${f(top + sy + dy(sx))}" r="1.9" fill="${c.flagWhite}"/>`;
  }
  return s;
}

function house(x, base, w, h, c) {
  const roofTop = base - h - w * 0.34;
  let s = `<g fill="${c.house}">
    <rect x="${x}" y="${base - h}" width="${w}" height="${h}"/>
    <path d="M${x - 8} ${base - h + 2} L${x + w / 2} ${roofTop} L${x + w + 8} ${base - h + 2} Z"/>
    <rect x="${x + w * 0.72}" y="${roofTop + 4}" width="11" height="${w * 0.28}" transform="rotate(4 ${x + w * 0.72} ${roofTop})"/>
    <rect x="${x - 10}" y="${base - h * 0.45}" width="${w + 20}" height="4"/>
    <path d="M${x - 10} ${base - h * 0.45} v${h * 0.45} M${x + w + 10} ${base - h * 0.45} v${h * 0.45}" stroke="${c.house}" stroke-width="3"/>
  </g>
  <circle cx="${x + w / 2}" cy="${base - h * 0.6}" r="${w * 0.5}" fill="url(#window)"/>
  <g fill="${c.window}">
    <rect x="${x + w * 0.12}" y="${base - h * 0.85}" width="${w * 0.17}" height="${h * 0.3}"/>
    <rect x="${x + w * 0.7}" y="${base - h * 0.85}" width="${w * 0.17}" height="${h * 0.3}" opacity="0.7"/>
    <path d="M${x + w / 2 - 7} ${roofTop + (base - h - roofTop) * 0.8} v-9 a7 7 0 0 1 14 0 v9 Z" opacity="0.9"/>
    <rect x="${x + w * 0.4}" y="${base - h * 0.3}" width="${w * 0.2}" height="${h * 0.3}" opacity="0.6"/>
  </g>`;
  return s;
}

// ---- Halloween: spooky bluff and beach -------------------------------------------------------

function halloween(c) {
  reseed(101);
  const hz = 236;
  const bluff = [[-40, 198], [60, 192], [200, 190], [330, 194], [400, 214], [450, 252], [500, 284], [560, 306], [640, 330]];
  const at = x => 304 + 6 * Math.sin(x / 210) + 3 * Math.sin(x / 70);
  let s = seaLayer(c, hz, 1330);
  s += fogBand(hz - 26, 70, 0.9);
  s += `<g fill="${c.bat}" opacity="${c.batOpacity}">${bat(640, 78, 1, -8)}${bat(716, 52, 0.75, 8)}${bat(1000, 70, 1.1, -6)}${bat(1075, 40, 0.8, 8)}${bat(1380, 96, 0.9, -4)}${bat(300, 70, 0.7, 6)}${bat(236, 104, 0.55, -8)}</g>`;
  s += fill(landform(bluff), c.cliff);
  s += bluffDetail(bluff, 0, 330, c);
  s += house(70, 194, 118, 60, c);
  s += railing(214, 332, x => atPts(bluff, x), c);
  s += stairs(346, atPts(bluff, 346) - 2, 500, atPts(bluff, 500) - 2, c);
  s += torrey(36, 196, 78, c);
  s += fogBand(hz + 6, 56, 0.8);
  // ghost on a surfboard riding a swell
  const gx = 800, gy = 270;
  s += `<path fill="${c.swell}" d="M${gx - 120} ${gy + 20} C${gx - 80} ${gy + 18} ${gx - 56} ${gy - 28} ${gx - 6} ${gy - 24} C${gx + 26} ${gy - 20} ${gx + 40} ${gy - 2} ${gx + 70} ${gy + 6} L${gx + 120} ${gy + 20} Z"/>`;
  s += `<path fill="none" stroke="${c.foam}" stroke-width="3.5" stroke-linecap="round" opacity="0.75" d="M${gx - 56} ${gy - 20} C${gx - 36} ${gy - 30} ${gx - 6} ${gy - 28} ${gx + 18} ${gy - 16}"/>`;
  s += `<g transform="translate(${gx - 4} ${gy - 12}) rotate(-12)"><path fill="${c.board}" d="M-48 0 Q-20 -6 52 -1 Q20 6 -48 0 Z"/><path fill="${c.boardStripe}" d="M-30 -0.6 Q0 -3.4 36 -0.8 Q0 2.4 -30 -0.6 Z"/>
    <g transform="translate(2 -3)"><circle cy="-26" r="44" fill="url(#ghostglow)"/>
    <path fill="${c.ghost}" d="M-14 0 L-14 -30 C-14 -52 14 -52 14 -30 L14 0 Q10 -7 7 0 Q3.5 -7 0 0 Q-3.5 -7 -7 0 Q-10 -7 -14 0 Z M-13 -27 Q-30 -34 -35 -45 Q-26 -41 -12 -35 Z M13 -27 Q30 -34 35 -45 Q26 -41 12 -35 Z"/>
    <ellipse cx="-5" cy="-34" rx="2.6" ry="4" fill="${c.ghostEye}"/><ellipse cx="5" cy="-34" rx="2.6" ry="4" fill="${c.ghostEye}"/><ellipse cy="-25" rx="3" ry="4.2" fill="${c.ghostEye}"/></g></g>`;
  s += lifeguard(1000, at(1000) + 6, 1.5, c, { face: true, glow: true, tilt: -2 });
  s += sandLayer(c, at);
  s += rocks(574, at(574) + 12, 1, c);
  [[600, 150, -22], [1075, 138, 26], [1470, 160, -16]].forEach(([x, h, l]) => { s += palm(x, at(x) + 12, h, l, c); });
  s += `<g fill="${c.bat}" opacity="${c.batOpacity}">${bat(1105, 150, 0.7, 10)}</g>`;
  [[690, 322, 15], [728, 326, 10], [886, 322, 16], [1215, 324, 12], [1420, 328, 13], [180, 330, 12]].forEach(([x, b, r]) => { s += jackOLantern(x, b, r, c); });
  return { defs: seaDefs(c) + radial('glow', c.glow, c.glowOpacity) + radial('window', c.window, 0.5) + radial('ghostglow', c.ghostGlow, 0.35), body: s };
}

// ---- Harvest: Carlsbad-style flower fields and citrus on the hills toward the coast ----------

function balloon(x, y, r, cols, c) {
  const env = k => `M${x} ${f(y - r)} C${f(x + r * 1.3 * k)} ${f(y - r)} ${f(x + r * 1.0 * k)} ${f(y + r * 0.5)} ${f(x + r * 0.3 * k)} ${f(y + r * 1.1)} L${f(x - r * 0.3 * k)} ${f(y + r * 1.1)} C${f(x - r * 1.0 * k)} ${f(y + r * 0.5)} ${f(x - r * 1.3 * k)} ${f(y - r)} ${x} ${f(y - r)} Z`;
  let s = `<circle cx="${x}" cy="${y}" r="${f(r * 2)}" fill="url(#bglow)"/>`;
  s += fill(env(1), cols[0]) + fill(env(0.68), cols[1]) + fill(env(0.34), cols[2]);
  s += `<path stroke="${c.rope}" stroke-width="1.2" d="M${f(x - r * 0.3)} ${f(y + r * 1.1)} L${f(x - 6)} ${f(y + r * 1.1 + 14)} M${f(x + r * 0.3)} ${f(y + r * 1.1)} L${f(x + 6)} ${f(y + r * 1.1 + 14)}"/>`;
  s += `<rect x="${x - 7}" y="${f(y + r * 1.1 + 14)}" width="14" height="9" rx="1.5" fill="${c.basket}"/>`;
  return s;
}
function citrus(x, base, h, c) {
  let s = `<rect x="${f(x - 1.5)}" y="${f(base - h * 0.4)}" width="3" height="${f(h * 0.4)}" fill="${c.trunk}"/>`;
  [[0, 0.62, 0.33], [-0.2, 0.5, 0.24], [0.2, 0.5, 0.24]].forEach(([dx, dy, rr]) => { s += `<circle cx="${f(x + dx * h)}" cy="${f(base - dy * h)}" r="${f(rr * h)}" fill="${c.leaf}"/>`; });
  for (let i = 0; i < 5; i++) s += `<circle cx="${f(x + between(-0.3, 0.3) * h)}" cy="${f(base - between(0.4, 0.8) * h)}" r="${f(Math.max(1.8, h * 0.07))}" fill="${c.orange}"/>`;
  return s;
}
function avocado(x, base, h, c) {
  let s = `<rect x="${f(x - 1.5)}" y="${f(base - h * 0.35)}" width="3" height="${f(h * 0.35)}" fill="${c.trunk}"/>`;
  s += `<ellipse cx="${x}" cy="${f(base - h * 0.62)}" rx="${f(h * 0.34)}" ry="${f(h * 0.4)}" fill="${c.avoLeaf}"/><ellipse cx="${f(x - h * 0.12)}" cy="${f(base - h * 0.7)}" rx="${f(h * 0.2)}" ry="${f(h * 0.26)}" fill="${c.avoLeaf2}"/>`;
  for (let i = 0; i < 3; i++) s += `<ellipse cx="${f(x + between(-0.2, 0.2) * h)}" cy="${f(base - between(0.4, 0.8) * h)}" rx="1.6" ry="2.4" fill="${c.avo}"/>`;
  return s;
}

function harvest(c) {
  reseed(11);
  const hz = 240;
  const far = x => 226 + 10 * Math.sin(x / 260 + 0.5) + Math.max(0, x - 1100) * 0.11;
  const mid = x => 266 + 12 * Math.sin(x / 220 + 1.4) + Math.max(0, x - 1250) * 0.12;
  const near = x => 312 + 6 * Math.sin(x / 190 + 0.4);
  let s = seaLayer(c, hz, 1500, 1100);
  s += grandstand(1010, far(1050) + 4, 96, c);
  s += fill(under(far), c.far);
  for (let x = 20; x < 700; x += between(22, 30)) s += citrus(x, far(x) + 6, between(22, 30), c);
  s += fill(under(mid), c.fieldBase);
  // flower-field rows follow the contour of the hill
  const rowCols = c.rows;
  for (let k = 0; k < 7; k++) s += `<path fill="none" stroke="${rowCols[k % rowCols.length]}" stroke-width="5.5" opacity="${c.rowOp}" d="${edge(mid, 8 + k * 6.6)}"/>`;
  s += torrey(1110, mid(1110) + 6, 90, c);
  [[190, 124, 14], [1235, 110, -12]].forEach(([x, h, l]) => { s += palm(x, mid(x) + 4, h, l, c); });
  for (let x = 60; x < 640; x += between(46, 62)) s += x % 2 ? citrus(x, mid(x) + 24, between(34, 44), c) : avocado(x, mid(x) + 24, between(38, 48), c);
  s += balloon(330, 102, 38, c.b1, c) + balloon(1010, 82, 32, c.b2, c) + balloon(770, 138, 24, c.b3, c);
  s += fill(under(near), c.near);
  for (const [x, r] of [[640, 15], [694, 12], [736, 17]]) s += haybale(x, near(x) + 6, r, c.hay, c.hayRing);
  for (const [x, r, k] of [[800, 15, 0], [832, 10, 1], [855, 12, 0], [884, 8, 1], [905, 13, 0]]) s += pumpkin(x, near(x) + 8, r, k ? c.gourd : c.pumpkin, k ? c.gourdDark : c.pumpkinDark, c.stem);
  for (let i = 0; i < 22; i++) s += leaf(between(0, W), between(40, 230), between(3.5, 6), between(0, 360), pick(c.leaves));
  return { defs: seaDefs(c) + radial('bglow', c.window, 0.35), body: s };
}

// ---- Salute: bluff-top flagpole at golden hour, navy ships on the horizon ---------------------

function salute(c) {
  reseed(23);
  const hz = 236;
  const head = [[470, 322], [560, 286], [650, 252], [740, 238], [820, 234], [920, 238], [1010, 254], [1100, 286], [1190, 322]];
  const at = x => 308 + 5 * Math.sin(x / 200 + 1) + 3 * Math.sin(x / 80);
  let s = seaLayer(c, hz, 1260);
  s += fogBand(hz - 12, 50, 0.5);
  [[250, 3, 0.8], [360, 0, 0.65], [1290, 2, 0.9], [1410, 1, 0.7]].forEach(([x, dy, k]) => { s += ship(x, hz + 3 + dy, k, c); });
  s += torrey(1500, at(1500) + 6, 80, c);
  s += fill(landform(head), c.cliff);
  s += bluffDetail(head, 540, 1120, c);
  // low stone plinth and the flag
  s += `<rect x="786" y="${224}" width="64" height="14" fill="${c.cliffLine}"/><rect x="796" y="216" width="44" height="9" fill="${c.cliffLine}"/>`;
  s += `<circle cx="822" cy="150" r="130" fill="url(#flagglow)"/>`;
  s += flag(820, 98, 218, 150, 90, c);
  s += railing(668, 780, x => atPts(head, x) + 1, c);
  s += railing(858, 960, x => atPts(head, x) + 1, c);
  s += stairs(986, atPts(head, 986) - 1, 1112, atPts(head, 1112) - 1, c);
  s += lifeguard(1250, at(1250) + 4, 1.3, c, { window: true });
  s += sandLayer(c, at);
  s += rocks(1040, at(1040) + 12, 0.9, c);
  [[420, 140, -18], [610, 120, 14], [1360, 150, 20]].forEach(([x, h, l]) => { s += palm(x, at(x) + 12, h, l, c); });
  return { defs: seaDefs(c) + radial('flagglow', c.flagGlow, c.flagGlowOp) + radial('window', c.window, 0.5), body: s };
}

// ---- Thanksgiving: turkey on a surfboard, cornucopia, Coaster train, sunset --------------------

function turkey(x, y, k, c) {
  let s = `<g transform="translate(${x} ${y}) scale(${k})">`;
  c.feathers.forEach((col, i) => {
    const a = -58 + i * 17;
    s += `<g transform="translate(-6 -30) rotate(${a - 18})"><ellipse cy="-24" rx="7.5" ry="25" fill="${col}"/><ellipse cy="-30" rx="3.6" ry="14" fill="${c.featherTip}" opacity="0.55"/></g>`;
  });
  s += `<ellipse cx="0" cy="-26" rx="19" ry="15" fill="${c.turkey}"/><ellipse cx="4" cy="-23" rx="11" ry="9" fill="${c.turkeyLight}"/>`;
  s += `<path fill="${c.turkey}" d="M10 -32 Q20 -40 18 -52 L24 -52 Q27 -38 16 -26 Z"/><circle cx="21" cy="-54" r="6.5" fill="${c.turkey}"/>`;
  s += `<path fill="${c.beak}" d="M26 -54 L35 -51 L26 -49 Z"/><path fill="${c.wattle}" d="M24 -49 q1 8 -3 9 q-3 -4 -1 -9 Z"/><circle cx="23" cy="-56" r="1.4" fill="${c.eye}"/>`;
  s += `<path stroke="${c.beak}" stroke-width="2.4" stroke-linecap="round" fill="none" d="M-3 -12 L-8 -2 M6 -12 L12 -2"/>`;
  return s + '</g>';
}
function cornucopia(x, base, k, c) {
  let s = `<g transform="translate(${x} ${base}) scale(${k})">`;
  s += `<circle cx="52" cy="-8" r="9" fill="${c.apple}"/><circle cx="64" cy="-5" r="7" fill="${c.orange}"/><ellipse cx="46" cy="-5" rx="11" ry="4.2" fill="${c.corn}" transform="rotate(-14 46 -5)"/>`;
  s += `<g fill="${c.grape}"><circle cx="38" cy="-4" r="3.4"/><circle cx="44" cy="-1" r="3.4"/><circle cx="33" cy="-1" r="3.4"/></g>`;
  s += `<path fill="${c.horn}" d="M-34 -34 C-32 -16 -22 -2 0 -1 L40 -3 L44 -32 C24 -28 4 -24 -8 -20 C-18 -18 -26 -22 -34 -34 Z"/>`;
  s += `<path fill="none" stroke="${c.hornLine}" stroke-width="2" d="M-24 -26 L-14 -8 M-6 -22 L-2 -3 M14 -24 L16 -3 M30 -29 L31 -3"/>`;
  s += `<ellipse cx="42" cy="-17" rx="5" ry="15" fill="${c.hornDark}"/><circle cx="38" cy="-26" r="7.5" fill="${c.apple}"/><circle cx="40" cy="-12" r="7" fill="${c.orange}"/><ellipse cx="44" cy="-20" rx="9" ry="3.6" fill="${c.corn}" transform="rotate(20 44 -20)"/>`;
  return s + '</g>';
}
// Fish-taco stand: striped awning, counter and a row of tacos (no signage).
function tacoStand(x, base, c) {
  let s = `<g fill="${c.stand}"><rect x="${x}" y="${base - 64}" width="3.5" height="64"/><rect x="${x + 96}" y="${base - 64}" width="3.5" height="64"/><rect x="${x - 2}" y="${base - 26}" width="104" height="26"/></g>`;
  for (let i = 0; i < 8; i++) s += `<path fill="${i % 2 ? c.awning2 : c.awning1}" d="M${x - 8 + i * 14.5} ${base - 66} h14.5 l${i < 4 ? -2 : 2} 12 h-14.5 Z"/>`;
  s += `<rect x="${x + 6}" y="${base - 36}" width="88" height="5" fill="${c.counter}"/>`;
  for (let i = 0; i < 6; i++) {
    const tx = x + 14 + i * 14;
    s += `<path fill="${c.taco}" d="M${tx - 6} ${base - 36} A6 6 0 0 1 ${tx + 6} ${base - 36} Z"/><circle cx="${tx - 2}" cy="${base - 41}" r="1.6" fill="${c.lettuce}"/><circle cx="${tx + 2}" cy="${base - 41.5}" r="1.5" fill="${c.salsa}"/>`;
  }
  s += `<rect x="${x + 70}" y="${base - 54}" width="20" height="14" fill="${c.window}" opacity="0.85"/>`;
  return s;
}

function thanksgiving(c) {
  reseed(37);
  const hz = 238;
  const at = x => 306 + 5 * Math.sin(x / 230 + 0.2) + 3 * Math.sin(x / 75);
  const farL = [[-40, 228], [100, 220], [260, 218], [380, 228], [470, 244], [560, 270], [640, 312]];
  const farR = [[880, 312], [960, 276], [1000, 252], [1100, 232], [1250, 222], [1400, 218], [1560, 216], [1640, 216]];
  let s = `<circle cx="1230" cy="${hz}" r="320" fill="url(#sunset)"/>`;
  s += seaLayer(c, hz, 1230);
  s += fill(landform(farL), c.far) + fill(landform(farR), c.far);
  s += train(1180, atPts(farR, 1180) - 1, 5, c);
  s += torrey(1460, atPts(farR, 1460) + 2, 40, { pine: c.far, pine2: c.far });
  s += fogBand(hz - 10, 40, 0.5);
  // turkey surfing a swell
  const gx = 800, gy = 270;
  s += `<path fill="${c.swell}" d="M${gx - 120} ${gy + 20} C${gx - 80} ${gy + 18} ${gx - 56} ${gy - 28} ${gx - 6} ${gy - 24} C${gx + 26} ${gy - 20} ${gx + 40} ${gy - 2} ${gx + 70} ${gy + 6} L${gx + 120} ${gy + 20} Z"/>`;
  s += `<path fill="none" stroke="${c.foam}" stroke-width="3.5" stroke-linecap="round" opacity="0.8" d="M${gx - 56} ${gy - 20} C${gx - 36} ${gy - 30} ${gx - 6} ${gy - 28} ${gx + 18} ${gy - 16}"/>`;
  s += `<g transform="translate(${gx - 4} ${gy - 12}) rotate(-12)"><path fill="${c.board}" d="M-52 0 Q-20 -6 58 -1 Q22 6 -52 0 Z"/><path fill="${c.boardStripe}" d="M-34 -0.6 Q0 -3.4 40 -0.8 Q0 2.4 -34 -0.6 Z"/>${turkey(0, -2, 1, c).replace('<g transform="translate(0 -2) scale(1)">', '<g transform="translate(0 -2) scale(1)">')}</g>`;
  s += surfer(470, 262, 0.8, c) + surfer(1090, 258, 0.6, c);
  s += sandLayer(c, at);
  s += rocks(330, at(330) + 12, 1, c);
  [[560, 150, -20], [900, 140, 16], [1360, 156, -14], [1500, 128, 18]].forEach(([x, h, l]) => { s += palm(x, at(x) + 12, h, l, c); });
  s += swag(561, 190, 903, 184, 26, 14, c.bulbs, c) + swag(903, 184, 1358, 196, 34, 18, c.bulbs, c);
  s += tacoStand(970, at(1000) + 14, c);
  s += bonfire(1230, at(1230) + 20, c, true);
  s += cornucopia(630, at(650) + 16, 0.95, c);
  [[724, 17], [760, 10], [706, 9]].forEach(([x, r], i) => { s += pumpkin(x, at(x) + 14, r, i === 1 ? c.gourd : c.pumpkin, i === 1 ? c.gourdDark : c.pumpkinDark, c.stem); });
  for (let i = 0; i < 12; i++) s += leaf(between(560, 1100), between(60, 200), between(3.5, 5.5), between(0, 360), pick(c.leaves));
  return { defs: seaDefs(c) + radial('sunset', c.sunset, c.sunsetOp) + radial('window', c.window, 0.5) + radial('fire', c.flame, 0.5), body: s };
}

// ---- Palettes --------------------------------------------------------------------------------

const SCENES = {
  halloween: {
    draw: halloween,
    night: { sea: [[0, '#1B2C52'], [1, '#0B1428']], haze: '#7A4AB0', hazeOp: 0.5, hazeH: 170, fog: '#8E7BC8', fogOp: 0.18, glint: '#FFE9B8', glintOp: 0.5, wave: '#3C5E86',
      wet: '#2A2548', sand: '#1E1936', sandFore: '#120D22', foam: '#C3BDF0', cliff: '#150E26', cliffLine: '#2B2048', scrub: '#0F0A1C', rail: '#0A0614', house: '#0A0614',
      window: '#FFB547', glow: '#FF8C2B', glowOpacity: 0.45, palm: '#080512', palm2: '#130B22', pine: '#080512', pine2: '#120B20', bat: '#05030A', batOpacity: 0.9,
      pumpkin: '#FF8C2B', pumpkinDark: '#D9650F', stem: '#3D5A2A', face: '#FFE08A', ghost: '#E8E2FF', ghostGlow: '#B9A8FF', ghostEye: '#1A1030', swell: '#27406A', board: '#FF8C2B', boardStripe: '#FFE08A',
      tower: '#0A0614', towerBand: '#1D1436', towerFlag: '#3A2A66', towerWin: '#1D1436', rock: '#0C0818', pool: '#4A5FA0' },
    day: { sea: [[0, '#F2A263'], [0.25, '#C57E8E'], [1, '#6A4A88']], haze: '#FFB070', hazeOp: 0.55, fog: '#F4D8D0', fogOp: 0.6, glint: '#FFD9A0', glintOp: 0.55, wave: '#B88AA8',
      wet: '#A07890', sand: '#8A6482', sandFore: '#5C3C62', foam: '#FFF0E6', cliff: '#52325A', cliffLine: '#6E4A74', scrub: '#3E2646', rail: '#2E1A38', house: '#2E1A38',
      window: '#FFC15A', glow: '#FF9A3D', glowOpacity: 0.3, palm: '#32203C', palm2: '#46294E', pine: '#32203C', pine2: '#46294E', bat: '#3A2240', batOpacity: 0.85,
      pumpkin: '#F07B1C', pumpkinDark: '#C85E0E', stem: '#4E6A2E', face: '#FFE6A3', ghost: '#FFFFFF', ghostGlow: '#FFFFFF', ghostEye: '#4A2C4E', swell: '#9A6C9C', board: '#F07B1C', boardStripe: '#FFE6A3',
      tower: '#33203F', towerBand: '#5A3C66', towerFlag: '#E8A060', towerWin: '#5A3C66', rock: '#3A2444', pool: '#E8A8B8' }
  },
  harvest: {
    draw: harvest,
    night: { sea: [[0, '#2A2236'], [1, '#150F1C']], haze: '#C27A3A', hazeOp: 0.3, fog: '#B07A5A', fogOp: 0.1, glint: '#FFD9A0', glintOp: 0.4, wave: '#4A3C58',
      far: '#2A1C18', fieldBase: '#1F150E', near: '#120C08', rows: ['#7A2A1C', '#8A4A18', '#8A7A1E', '#7A3A5A', '#5E2A2A'], rowOp: 0.85,
      leaf: '#14200E', orange: '#B5601A', avoLeaf: '#0F1A0C', avoLeaf2: '#1A2A12', avo: '#2A1A2E', trunk: '#2A1C10',
      pine: '#0E0A08', pine2: '#1A130E', palm: '#0C0806', palm2: '#1A120C', stand: '#241812', pennant: '#6A3A22',
      window: '#FFB547', rope: '#4A3A2A', basket: '#4A3418', b1: ['#8A3A1A', '#C27A2A', '#7A2A3A'], b2: ['#2A6A6A', '#C9A23A', '#8A3A1A'], b3: ['#7A2A3A', '#C27A2A', '#3A5A7A'],
      hay: '#4A3618', hayRing: '#2E2010', pumpkin: '#D9651A', pumpkinDark: '#A84A10', gourd: '#C9A23A', gourdDark: '#9A7A22', stem: '#3D5A2A',
      leaves: ['#B5531A', '#C98A1E', '#8A3A14', '#9A7A22'] },
    day: { sea: [[0, '#BFE0E0'], [1, '#4EA3B0']], haze: '#FFE2B0', hazeOp: 0.6, fog: '#FFF0D0', fogOp: 0.3, glint: '#FFFFFF', glintOp: 0.5, wave: '#8CC6CC',
      far: '#C9B49A', fieldBase: '#C9A15A', near: '#7A5A2E', rows: ['#E04A3A', '#F28A1E', '#F5C833', '#E8689A', '#F2E8C8'], rowOp: 0.95,
      leaf: '#4C6B2A', orange: '#F08A1E', avoLeaf: '#2F5A2A', avoLeaf2: '#3F7034', avo: '#3A2038', trunk: '#5A4020',
      pine: '#3A4A22', pine2: '#516830', palm: '#4A5A24', palm2: '#5E7230', stand: '#8A6A48', pennant: '#C2573A',
      window: '#FFD27A', rope: '#7A5A3A', basket: '#8A5A2A', b1: ['#D2481E', '#F5C833', '#2E7A8A'], b2: ['#2E7A8A', '#F28A1E', '#E8689A'], b3: ['#E8689A', '#F5C833', '#D2481E'],
      hay: '#D9AE5A', hayRing: '#A87E34', pumpkin: '#E87A1E', pumpkinDark: '#C25E10', gourd: '#E8C25B', gourdDark: '#C49A2E', stem: '#4E6A2E',
      leaves: ['#D2691E', '#E0A93B', '#B5421A', '#A8A23A'] }
  },
  salute: {
    draw: salute,
    night: { sea: [[0, '#1B2A4C'], [1, '#09101F']], haze: '#C9A24A', hazeOp: 0.28, fog: '#7A8FBF', fogOp: 0.12, glint: '#F0D48A', glintOp: 0.45, wave: '#33507C',
      wet: '#22304E', sand: '#192440', sandFore: '#0E1628', foam: '#B8C8EC', cliff: '#111A2E', cliffLine: '#24324F', scrub: '#0B1222', rail: '#0A1020',
      palm: '#070C18', palm2: '#101A2E', pine: '#070C18', pine2: '#101A2E', pole: '#C9D0DE', gold: '#E0B86A',
      flagRed: '#A8323E', flagWhite: '#E6E9F0', flagBlue: '#2A3F78', flagGlow: '#F0D48A', flagGlowOp: 0.3,
      ship: '#0B1220', shipLight: '#F0D48A', window: '#F0C46A', tower: '#0A1020', towerBand: '#24324F', towerFlag: '#A8323E', towerWin: '#24324F', rock: '#0A1020', pool: '#4A6090' },
    day: { sea: [[0, '#F5CC72'], [0.22, '#C89A7A'], [1, '#2A4A7A']], haze: '#FFD68A', hazeOp: 0.6, fog: '#FFE9C0', fogOp: 0.35, glint: '#FFF0B8', glintOp: 0.6, wave: '#6A86B0',
      wet: '#B8987A', sand: '#A8896A', sandFore: '#6E5A48', foam: '#FFF8E8', cliff: '#4A4E56', cliffLine: '#6A6E74', scrub: '#3A4A3A', rail: '#243046',
      palm: '#2A3A36', palm2: '#3A4E48', pine: '#2A3A36', pine2: '#3A4E48', pole: '#F2F2F2', gold: '#D9A21A',
      flagRed: '#B22234', flagWhite: '#FFFFFF', flagBlue: '#2B3F7A', flagGlow: '#FFE7A8', flagGlowOp: 0.35,
      ship: '#4A5A7A', shipLight: '#FFE7A8', window: '#FFD27A', tower: '#2E3A52', towerBand: '#B22234', towerFlag: '#B22234', towerWin: '#5A6A88', rock: '#3A3E48', pool: '#8AB0D0' }
  },
  thanksgiving: {
    draw: thanksgiving,
    night: { sea: [[0, '#4A2A48'], [0.2, '#2A2444'], [1, '#0D1226']], haze: '#E07A3A', hazeOp: 0.35, fog: '#B07890', fogOp: 0.12, glint: '#FFC27A', glintOp: 0.45, wave: '#40507A',
      wet: '#2E2440', sand: '#221A34', sandFore: '#140E22', foam: '#D8C8E8', far: '#1E1630', rail: '#0E0A18', train: '#2A3A5A', trainStripe: '#3FB8B0', trainWin: '#FFD27A',
      palm: '#0A0712', palm2: '#17102A', pine: '#0A0712', pine2: '#17102A', swell: '#35335A', board: '#2FB8B0', boardStripe: '#FFE0A0',
      feathers: ['#A8283F', '#C2601E', '#D9A21E', '#8A3A14', '#B5531A', '#D9A21E', '#A8283F', '#C2601E'], featherTip: '#FFE0A0', turkey: '#6A3A24', turkeyLight: '#8A5A38', beak: '#E8B04B', wattle: '#D63B3B', eye: '#140A08',
      horn: '#8A5A2A', hornDark: '#3A2410', hornLine: '#5A3A18', apple: '#C2333E', orange: '#E87A1E', corn: '#E0B83A', grape: '#7A4AA0',
      pumpkin: '#D9651A', pumpkinDark: '#A84A10', gourd: '#C9A23A', gourdDark: '#9A7A22', stem: '#3D5A2A',
      stand: '#1A1220', awning1: '#C2601E', awning2: '#E8D8B0', counter: '#3A2A3A', taco: '#E0B060', lettuce: '#7EC47E', salsa: '#D63B3B', window: '#FFB547',
      rock: '#0C0818', pool: '#6A5A9A', surfer: '#0A0712', wire: '#1A1226', bulbs: ['#FF9A3D', '#FFD166', '#E8574A', '#FFC27A'], bulbGlow: 0.35, sunset: '#FF8A3D', sunsetOp: 0.35,
      log: '#1A0F0A', flame: '#FF8C2B', flame2: '#FFE08A', ring: '#241A30', leaves: ['#A8283F', '#C98A1E', '#8A3A14'], tower: '#0A0712' },
    day: { sea: [[0, '#FFC48A'], [0.2, '#E8908A'], [1, '#5A6A9E']], haze: '#FFB070', hazeOp: 0.6, fog: '#FFE0C8', fogOp: 0.5, glint: '#FFE6B0', glintOp: 0.65, wave: '#C49AA8',
      wet: '#C8A08C', sand: '#D8B48C', sandFore: '#A8806A', foam: '#FFFFFF', far: '#C9A0A0', rail: '#6E4450', train: '#5A6A8E', trainStripe: '#2FB8B0', trainWin: '#FFE7A8',
      palm: '#4A4A38', palm2: '#5E6444', pine: '#4A4A38', pine2: '#5E6444', swell: '#D88C90', board: '#2FB8B0', boardStripe: '#FFF0C0',
      feathers: ['#C2334D', '#E8731E', '#E8B02E', '#B5531A', '#D9701E', '#E8B02E', '#C2334D', '#E8731E'], featherTip: '#FFF0C0', turkey: '#7A4A2E', turkeyLight: '#9A6A44', beak: '#E8B04B', wattle: '#D63B3B', eye: '#2A1410',
      horn: '#B5803A', hornDark: '#6A4018', hornLine: '#8A5A22', apple: '#C2333E', orange: '#F08A1E', corn: '#F0C83A', grape: '#7A4AA0',
      pumpkin: '#E87A1E', pumpkinDark: '#C25E10', gourd: '#E8C25B', gourdDark: '#C49A2E', stem: '#4E6A2E',
      stand: '#6E4450', awning1: '#E0602E', awning2: '#FFF4DC', counter: '#F2E4C8', taco: '#E0B060', lettuce: '#5AA85A', salsa: '#D63B3B', window: '#FFD27A',
      rock: '#5A3A48', pool: '#FFC8B0', surfer: '#4A3040', wire: '#6E4450', bulbs: ['#FF9A3D', '#FFD166', '#E8574A', '#FFB070'], bulbGlow: 0.3, sunset: '#FFA050', sunsetOp: 0.35,
      log: '#4A2E20', flame: '#FF8C2B', flame2: '#FFE08A', ring: '#8A6A5A', leaves: ['#C2334D', '#E0A93B', '#B5531A'], tower: '#4A3040' }
  }
};
// Fill in shared keys that are the same in both variants.
for (const sc of Object.values(SCENES)) for (const v of ['night', 'day']) {
  const c = sc[v];
  c.pole ||= '#DDD'; c.gold ||= '#E0B86A';
}

mkdirSync(OUT, { recursive: true });
for (const [name, scene] of Object.entries(SCENES)) {
  for (const variant of ['night', 'day']) {
    const c = scene[variant];
    const { defs, body } = scene.draw(c);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice">
  <!-- LENZONE ${name} scene (${variant}): Solana Beach / North County coast. Stylized and decorative. Generated by scripts/season-scenes-fall.mjs. -->
  <defs>${defs}</defs>
  ${body}
</svg>
`;
    writeFileSync(`${OUT}/${name}-${variant}.svg`, svg);
  }
}
console.log(`wrote ${Object.keys(SCENES).length * 2} scenes to ${OUT}`);
