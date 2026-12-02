// Live sky for Solana Beach, CA: sun and moon from astronomy math (no API, no dependency) plus an
// optional current-weather reading from Open-Meteo. Pure logic only; SkyLayer.jsx draws it.

export const SOLANA_BEACH = { lat: 32.99, lon: -117.27, tz: 'America/Los_Angeles' };

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;

const toJulian = (date) => date.valueOf() / DAY_MS - 0.5 + J1970;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Solar position (SunCalc-style low-precision formulas, good to a fraction of a degree).
// elevation is in degrees above the horizon; hourAngle is in radians (negative = morning).
export function solarPosition(date, lat = SOLANA_BEACH.lat, lon = SOLANA_BEACH.lon) {
  const d = toJulian(date) - J2000;
  const M = RAD * (357.5291 + 0.98560028 * d);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI; // ecliptic longitude
  const e = RAD * 23.4397;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L));
  const lw = RAD * -lon;
  const theta = RAD * (280.16 + 360.9856235 * d) - lw; // sidereal time
  let H = theta - ra;
  H = Math.atan2(Math.sin(H), Math.cos(H)); // wrap to [-pi, pi]
  const phi = RAD * lat;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  // Half the day arc (hour angle at sunrise/sunset, -0.833 deg for refraction and the solar disc).
  const cosH0 = (Math.sin(-0.833 * RAD) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  const H0 = Math.acos(clamp(cosH0, -1, 1));
  return { elevation: alt / RAD, hourAngle: H, declination: dec / RAD, halfDayArc: H0 };
}

// Sunrise and sunset as Dates for the solar day containing `date` (approximate, to the minute or so).
export function sunTimes(date, lat = SOLANA_BEACH.lat, lon = SOLANA_BEACH.lon) {
  const { hourAngle, halfDayArc } = solarPosition(date, lat, lon);
  const msPerRad = DAY_MS / (2 * Math.PI);
  const noon = date.valueOf() - hourAngle * msPerRad;
  return { sunrise: new Date(noon - halfDayArc * msPerRad), solarNoon: new Date(noon), sunset: new Date(noon + halfDayArc * msPerRad) };
}

// Moon phase from the mean synodic month, counted from the new moon of 2000-01-06 18:14 UTC.
// phase: 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter.
const SYNODIC = 29.530588853;
const NEW_MOON_2000 = Date.UTC(2000, 0, 6, 18, 14);
export function moonPhase(date) {
  const age = (((date.valueOf() - NEW_MOON_2000) / DAY_MS) % SYNODIC + SYNODIC) % SYNODIC;
  const phase = age / SYNODIC;
  return { phase, ageDays: age, illumination: (1 - Math.cos(2 * Math.PI * phase)) / 2, waxing: phase < 0.5 };
}

export const PHASES = ['night', 'dawn', 'day', 'golden', 'dusk'];

// Sky phase from the sun's elevation and whether it is morning or evening.
export function phaseFromSun(elevation, morning) {
  if (elevation < -6) return 'night';
  if (morning) return elevation < 4 ? 'dawn' : 'day';
  if (elevation > 10) return 'day';
  if (elevation > 2) return 'golden';
  return 'dusk';
}

// Where the sun and moon sit on screen (percent of width and height) and how bright the glow is.
function bodies(elevation, hourAngle, halfDayArc, moon) {
  const sunUp = elevation > -4;
  const arc = Math.max(halfDayArc, 0.6);
  const sun = {
    visible: sunUp,
    x: 50 + 40 * clamp(hourAngle / arc, -1.05, 1.05),
    y: 76 - 64 * Math.sin(clamp(elevation, -4, 90) * RAD)
  };
  // The moon crosses the meridian later than the sun by (age / month) of a day, so its hour angle
  // is the sun's minus that lag. Declination is ignored; this is a sky decoration, not an almanac.
  let Hm = hourAngle - 2 * Math.PI * moon.phase;
  Hm = Math.atan2(Math.sin(Hm), Math.cos(Hm));
  const moonUp = Math.abs(Hm) < Math.PI / 2 * 0.92 && moon.illumination > 0.04;
  const moonPos = {
    visible: moonUp,
    x: 50 + 40 * clamp(Hm / (Math.PI / 2), -1, 1),
    y: 72 - 56 * Math.cos(Hm),
    ...moon
  };
  return { sun, moon: moonPos };
}

const SKY_PRESETS = {
  night: { elevation: -30, hourAngle: Math.PI * 0.97, morning: false },
  dawn: { elevation: -1.5, hourAngle: -1.5, morning: true },
  day: { elevation: 52, hourAngle: -0.3, morning: true },
  golden: { elevation: 6, hourAngle: 1.3, morning: false },
  dusk: { elevation: -3, hourAngle: 1.55, morning: false }
};

// Full sky state for a moment. `preset` (night|dawn|day|golden|dusk) overrides the real sun for previews.
export function skyState(date = new Date(), preset = null) {
  const real = solarPosition(date);
  const moon = moonPhase(date);
  let { elevation, hourAngle } = real;
  let morning = hourAngle < 0;
  if (preset && SKY_PRESETS[preset]) ({ elevation, hourAngle, morning } = SKY_PRESETS[preset]);
  const phase = phaseFromSun(elevation, morning);
  const { sun, moon: moonPos } = bodies(elevation, hourAngle, real.halfDayArc, moon);
  return {
    phase,
    elevation,
    // Which scenery variant (public/seasons/*-day.svg or -night.svg) matches this sky.
    scene: elevation < -3 ? 'night' : 'day',
    sun,
    moon: moonPos,
    preview: !!(preset && SKY_PRESETS[preset])
  };
}

// ---------------------------------------------------------------------------------------------
// Weather. Open-Meteo forecast API, `current` block (free for non-commercial use, CC-BY 4.0).
// ---------------------------------------------------------------------------------------------
export const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
export const WEATHER_FIELDS = ['cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'precipitation', 'weather_code', 'wind_speed_10m'];
const CACHE_KEY = 'lenzone_sky_weather_v1';
export const CACHE_MS = 30 * 60 * 1000;

export function weatherUrl() {
  const q = new URLSearchParams({
    latitude: String(SOLANA_BEACH.lat),
    longitude: String(SOLANA_BEACH.lon),
    current: WEATHER_FIELDS.join(','),
    timezone: SOLANA_BEACH.tz
  });
  return `${WEATHER_URL}?${q}`;
}

function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (c && typeof c.t === 'number' && c.data) return c;
  } catch { /* storage unavailable or corrupt */ }
  return null;
}
function writeCache(data) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), data })); } catch { /* ignore */ }
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Keep only fields we recognise, with wind converted to km/h using the units the API reports.
export function normalizeCurrent(json) {
  const c = json && json.current;
  if (!c || typeof c !== 'object') return null;
  const units = (json.current_units && json.current_units.wind_speed_10m) || 'km/h';
  const toKmh = units === 'mp/h' || units === 'mph' ? 1.609 : units === 'm/s' ? 3.6 : units === 'kn' ? 1.852 : 1;
  const wind = num(c.wind_speed_10m);
  const out = {
    cover: num(c.cloud_cover), low: num(c.cloud_cover_low), mid: num(c.cloud_cover_mid), high: num(c.cloud_cover_high),
    precip: num(c.precipitation), code: num(c.weather_code), windKmh: wind == null ? null : wind * toKmh
  };
  return out.cover == null && out.code == null && out.precip == null ? null : out;
}

// Cached for ~30 minutes. Resolves to a normalized reading, or null on any failure (sun/moon only).
export async function loadWeather() {
  const cached = readCache();
  if (cached && Date.now() - cached.t < CACHE_MS && cached.t <= Date.now()) return cached.data;
  try {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 8000) : null;
    const res = await fetch(weatherUrl(), ctl ? { signal: ctl.signal } : undefined);
    if (timer) clearTimeout(timer);
    if (!res.ok) throw new Error(String(res.status));
    const data = normalizeCurrent(await res.json());
    if (!data) throw new Error('no current block');
    writeCache(data);
    return data;
  } catch {
    // A stale reading beats none for a couple of hours; after that fall back to sun/moon only.
    if (cached && Date.now() - cached.t < 3 * 60 * 60 * 1000) return cached.data;
    return null;
  }
}

// Reduce a reading to what the sky draws.
//   clouds: 0 none, 1 few, 2 scattered, 3 broken, 4 overcast
//   rain: 0 none, 1 drizzle, 2 light rain, 3 steady rain, 4 heavy rain
//   fog: 0 none, 1 fog;  marine: low grey deck;  cirrus: high thin streaks
//   storm: thunderstorm;  haze: warm milky air;  wind: 0 calm, 1 breezy, 2 windy
export function describeWeather(w) {
  const d = { clouds: 0, rain: 0, fog: 0, marine: false, cirrus: false, storm: false, haze: false, wind: 0, snow: false };
  if (!w) return d;
  const code = w.code ?? -1;
  const cover = w.cover ?? (code >= 3 ? 90 : code === 2 ? 50 : code === 1 ? 15 : 0);
  const precip = w.precip ?? 0;
  d.clouds = cover < 10 ? 0 : cover < 30 ? 1 : cover < 55 ? 2 : cover < 85 ? 3 : 4;
  if (code === 3) d.clouds = Math.max(d.clouds, 4);
  if (code === 2) d.clouds = Math.max(d.clouds, 2);

  const drizzle = code >= 51 && code <= 57;
  const rainy = (code >= 61 && code <= 67) || (code >= 80 && code <= 82);
  d.storm = code >= 95 && code <= 99;
  if (d.storm) d.rain = 4;
  else if (drizzle) d.rain = 1;
  else if (rainy || precip > 0) {
    d.rain = precip >= 2.5 ? 4 : precip >= 0.5 ? 3 : 2;
    if (code === 65 || code === 82) d.rain = Math.max(d.rain, 4);
    else if (code === 63 || code === 81) d.rain = Math.max(d.rain, 3);
    if (!rainy && precip > 0 && precip < 0.2) d.rain = 1; // a trace
  }
  if (precip >= 2.5 && d.rain >= 1 && d.rain < 4) d.rain = 4;
  if (code === 45 || code === 48) d.fog = 1;
  d.snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  if (d.rain || d.fog || d.snow) d.clouds = 4;

  const low = w.low, high = w.high;
  if (!d.rain && !d.fog && low != null && low >= 70 && cover >= 70) d.marine = true;
  if (!d.rain && !d.marine && high != null && high >= 25 && (low == null || low < 40)) d.cirrus = true;
  if (w.windKmh != null) d.wind = w.windKmh >= 35 ? 2 : w.windKmh >= 20 ? 1 : 0;
  return d;
}

// Preview readings for ?weather=. These are test inputs, never shown as real data.
const WEATHER_PRESETS = {
  clear: { cover: 0, low: 0, mid: 0, high: 0, precip: 0, code: 0 },
  partly: { cover: 40, low: 25, mid: 15, high: 0, precip: 0, code: 2 },
  cloudy: { cover: 70, low: 20, mid: 55, high: 20, precip: 0, code: 3 },
  overcast: { cover: 100, low: 40, mid: 80, high: 40, precip: 0, code: 3 },
  marine: { cover: 95, low: 95, mid: 0, high: 0, precip: 0, code: 3 },
  fog: { cover: 100, low: 100, mid: 0, high: 0, precip: 0, code: 45 },
  haze: { cover: 10, low: 0, mid: 0, high: 10, precip: 0, code: 1, haze: true },
  windy: { cover: 5, low: 0, mid: 0, high: 5, precip: 0, code: 0, windKmh: 50 },
  drizzle: { cover: 90, low: 90, mid: 20, high: 0, precip: 0.1, code: 51 },
  lightrain: { cover: 95, low: 80, mid: 60, high: 0, precip: 0.3, code: 61 },
  rain: { cover: 100, low: 80, mid: 90, high: 20, precip: 1.2, code: 63 },
  heavyrain: { cover: 100, low: 90, mid: 100, high: 50, precip: 4, code: 65 },
  storm: { cover: 100, low: 100, mid: 100, high: 70, precip: 6, code: 95 }
};
export const WEATHER_PREVIEWS = Object.keys(WEATHER_PRESETS);
export const CLOUD_PREVIEWS = ['few', 'scattered', 'broken', 'overcast', 'cirrus'];

export function readOverrides(search) {
  try {
    const q = new URLSearchParams(search ?? window.location.search);
    const sky = q.get('sky');
    const weather = q.get('weather');
    const clouds = q.get('clouds');
    const aliases = { golden: 'golden', goldenhour: 'golden', sunrise: 'dawn', sunset: 'golden' };
    return {
      sky: PHASES.includes(sky) ? sky : aliases[sky] || null,
      weather: WEATHER_PRESETS[weather] ? weather : null,
      clouds: CLOUD_PREVIEWS.includes(clouds) ? clouds : null
    };
  } catch { return { sky: null, weather: null, clouds: null }; }
}

// Applies the ?weather= / ?clouds= previews on top of (or instead of) the live reading.
export function weatherFor(live, overrides) {
  const base = overrides.weather ? WEATHER_PRESETS[overrides.weather] : live;
  const d = describeWeather(base);
  if (base && base.haze) d.haze = true;
  if (overrides.clouds) {
    const lvl = { few: 1, scattered: 2, broken: 3, overcast: 4 }[overrides.clouds];
    if (lvl) { d.clouds = lvl; d.marine = false; } else d.cirrus = true;
    if (overrides.clouds === 'cirrus' && !d.clouds) d.clouds = 0;
  }
  return d;
}
