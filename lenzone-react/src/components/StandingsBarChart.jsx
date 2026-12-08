import React, { useState } from 'react';
import { useRosterModal } from '../context/RosterModalContext';
import { buildPostseasonSeeds } from '../lib/statsMath';
import { lpSpots } from '../lib/playoffFormat';
import { readThemeTokens } from '../lib/themeTokens';
import { STANDINGS_PTS } from '../lib/terms';
import { useNameDisplay } from '../context/NameDisplayContext';
import lenzoneLogoRing from '../assets/lenzone-logo-ring.png';
import lenzoneLogoBall from '../assets/lenzone-logo-ball.png';
import ExportControls from './ExportControls';
import { CardHeader } from './ui';
import Abbr from './Abbr';
import ScrollCue, { useNarrowScreen } from './ScrollCue';
import useModuleExportTheme from '../hooks/useModuleExportTheme';

// HEIGHT and the bottom margin leave room for a horizontal rank plus the rotated team-name block
// without clipping the longest labels against the bottom edge.
const HEIGHT = 420;
// Bottom carries the horizontal rank row and the rotated team/manager names. Left is sized for
// the FIRST bar's rotated name swinging up-and-left off its own anchor point
// (textAnchor="end" + a negative rotation), same reasoning as WeeklyScoresBarChart's own left
// margin -- 56px was only ever enough for the y-axis ticks/label, nowhere near enough room for the
// league's longest team name (e.g. "Justhereforthegroupchat") to swing left without clipping.
const MARGIN_BASE = { top: 64, right: 30, bottom: 190, left: 185 };
// On a phone the 185px left gutter would eat most of the visible width, so it shrinks there.
const MARGIN_NARROW_LEFT = 120;
// PF owns the horizontal footprint: higher PF average literally gets a wider bar and a larger
// x-axis slot. Each bar still has enough minimum width for a clear team badge.
const BAR_GAP = 12;
const PF_BAR_MIN_W = 54;
const PF_BAR_MAX_W = 98;
const GROUP_GAP = 30;
const LOGO_MIN_SIZE = 18;
const LOGO_MAX_SIZE = 68;
const AFC_COLOR = "var(--afc)";
const NFC_COLOR = "var(--nfc)";
const WILDCARD_COLOR = "var(--live)";
// League Points (LP, from lib/terms.js: 2 per in-conference win, 1 per cross-conference win) -- spelled
// out instead of the old "SP" shorthand.
const PTS_LABEL = STANDINGS_PTS.long;
const formatTick = (t) => (Number.isInteger(t) ? String(t) : t.toFixed(1));
// Same serif/sans split as WeeklyScoresBarChart -- a name is a label (serif), a number is data
// (bold geometric sans) -- so the two chart types read as one consistent visual system.
const DATA_FONT = "'DM Sans', ui-sans-serif, sans-serif";
const SERIF_FONT = "'Lora', Georgia, serif";

function niceStep(max, targetCount = 5) {
  const rawStep = max / targetCount || 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const residual = rawStep / magnitude;
  const step = residual > 5 ? 10 : residual > 2 ? 5 : residual > 1 ? 2 : 1;
  return step * magnitude;
}
function niceTicks(max, targetCount = 5) {
  const step = niceStep(max, targetCount);
  const domainMax = max * 1.08;
  const ticks = [];
  for (let v = 0; v <= domainMax; v += step) ticks.push(v);
  return { ticks, domainMax };
}

// One variable-width bar per team, ranked left to right. Height is standings points, width is
// PF average (also printed above the bar) -- the same figures the Standings table above computes
// (rankConference/buildConferenceList in statsMath.js). Two modes:
// - "segregated" (default): each conference is ranked against just its own 12. Two separated,
//   labeled groups appear when both conferences are showing.
// - "combined": one merged 1-24 ranking across both conferences at once (tie-broken by the
//   displayed PF average) -- a genuine "where do I stand among literally everyone" view, which
//   the segregated chart can't answer since its "#1" is only ever relative to a 12-team half.
//   Only meaningfully different from segregated when both conferences are showing; the parent
//   only renders this mode for the ALL filter for exactly that reason.
export default function StandingsBarChart({ afcStandings, nfcStandings, confFilter, logoMap, mode = "segregated", headerExtra = null }) {
  const [hovered, setHovered] = useState(null);
  const narrow = useNarrowScreen();
  // The left gutter is re-fitted below to what the first rotated team names really need.
  let MARGIN = narrow ? { ...MARGIN_BASE, left: MARGIN_NARROW_LEFT } : MARGIN_BASE;
  let axisLabelX = MARGIN.left - 35;
  const { mode: nameMode, displayName, managerName } = useNameDisplay();
  const graphName = (manager, conf) => {
    const primary = displayName(manager, conf);
    const secondary = nameMode === 'teams' ? managerName(manager, conf) : null;
    return secondary ? `${primary} (${secondary})` : primary;
  };
  const { openRoster } = useRosterModal();
  const [exporting, setExporting] = useState(false);
  const [copyState, setCopyState] = useState("idle");
  const [downloadState, setDownloadState] = useState("idle");
  const { theme: exportTheme, setTheme: setExportTheme, scheme: exportScheme } = useModuleExportTheme();

  // Keep the visual ordering honest: standings points decide rank, and PF resolves a tie.
  const compareStandings = (a, b) => b.totalPts - a.totalPts || b.pfAvg - a.pfAvg;
  const groups = [];
  if (mode === "combined") {
    const merged = [...(afcStandings || []), ...(nfcStandings || [])]
      .sort(compareStandings)
      .map((row, i) => ({ ...row, rank: i + 1 }));
    if (merged.length) groups.push({ conf: null, rows: merged });
  } else {
    if (confFilter !== "NFC" && afcStandings?.length) groups.push({ conf: "AFC", rows: [...afcStandings].sort(compareStandings).map((row, i) => ({ ...row, rank: i + 1 })) });
    if (confFilter !== "AFC" && nfcStandings?.length) groups.push({ conf: "NFC", rows: [...nfcStandings].sort(compareStandings).map((row, i) => ({ ...row, rank: i + 1 })) });
  }

  if (groups.length === 0 || groups.every(g => g.rows.length === 0)) return null;

  const pfValues = groups.flatMap(group => group.rows.map(row => row.pfAvg || 0));
  const minPf = Math.min(...pfValues);
  const maxPf = Math.max(...pfValues);
  const pfBarWidthFor = (pf) => {
    if (maxPf === minPf) return (PF_BAR_MIN_W + PF_BAR_MAX_W) / 2;
    const ratio = ((pf || 0) - minPf) / (maxPf - minPf);
    return PF_BAR_MIN_W + ratio * (PF_BAR_MAX_W - PF_BAR_MIN_W);
  };

  let x = MARGIN.left;
  const bars = [];
  // Tracks each group's own x-span so a conference label/divider can be drawn once per group,
  // above its bars -- color alone (plus a fairly subtle 30px gap) wasn't a strong enough cue that
  // you'd crossed from one conference into the other in the combined ALL view.
  const groupSpans = [];
  groups.forEach((group, gi) => {
    if (gi > 0) x += GROUP_GAP;
    const startX = x;
    group.rows.forEach(row => {
      // group.conf is null in combined mode (one merged group, not per-conference) -- fall back
      // to the row's OWN real conf (already set by rankConference) so each bar still colors by
      // its actual conference instead of every bar losing its color to that null marker.
      const barWidth = pfBarWidthFor(row.pfAvg || 0);
      bars.push({ ...row, conf: group.conf ?? row.conf, x, barWidth });
      x += barWidth + BAR_GAP;
    });
    groupSpans.push({ conf: group.conf, startX, endX: x - BAR_GAP });
  });

  // Fit the left gutter to the longest rotated name that swings out past the first bars (about
  // 7.4px per character at 14px, tilted 40 degrees), instead of always reserving the worst case --
  // a roomier plot means the chart fits a laptop without scrolling more often.
  {
    let need = 0;
    bars.forEach(b => {
      const primary = displayName(b.manager, b.conf).length * 7.4;
      const secondary = nameMode === 'teams' ? (managerName(b.manager, b.conf) || '').length * 5.8 : 0;
      need = Math.max(need, Math.max(primary, secondary) * 0.766 - (b.x - MARGIN.left + b.barWidth / 2));
    });
    const left = Math.round(Math.max(narrow ? 64 : 76, Math.min(MARGIN.left, need + 14)));
    const shift = left - MARGIN.left;
    if (shift !== 0) {
      bars.forEach(b => { b.x += shift; });
      groupSpans.forEach(g => { g.startX += shift; g.endX += shift; });
      x += shift;
      MARGIN = { ...MARGIN, left };
      axisLabelX = left - 35;
    }
  }

  const plotW = x - BAR_GAP - MARGIN.left;
  const width = MARGIN.left + MARGIN.right + plotW;
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;

  // The top five in each conference are guaranteed playoff spots. This divider only belongs on
  // the AFC/NFC chart: an overall merged ranking has no conference-specific qualification line.
  const playoffCutoffs = mode === "segregated"
    ? groups.map(group => {
        const fifth = bars.find(b => b.conf === group.conf && b.rank === lpSpots());
        const sixth = bars.find(b => b.conf === group.conf && b.rank === lpSpots() + 1);
        return fifth && sixth ? { conf: group.conf, x: (fifth.x + fifth.barWidth + sixth.x) / 2 } : null;
      }).filter(Boolean)
    : [];
  const playoffCutoffLabelY = groupSpans.length > 1 ? MARGIN.top - 52 : MARGIN.top - 40;
  // The 6th playoff spot goes to the highest-PF team outside the top 5 (same rule as the bracket),
  // so it can sit anywhere right of the TOP 5 line -- mark that bar explicitly.
  const wildcardManagers = new Set(
    mode === "segregated"
      ? groups.flatMap(group => buildPostseasonSeeds(group.rows, group.conf).filter(t => t.status === 'WILDCARD').map(t => t.manager))
      : []
  );

  // Height uses the standings-points scale. PF has no competing y-axis: it determines each
  // bar's real width and therefore its own x-axis footprint. ~8 ticks so values read off easily.
  const maxStandingsPts = Math.max(1, ...bars.map(b => b.totalPts || 0));
  const { ticks: standingsTicks, domainMax: standingsDomainMax } = niceTicks(maxStandingsPts, 10);
  const yForStandings = (v) => MARGIN.top + plotH - (v / standingsDomainMax) * plotH;
  const logoSizeFor = (barWidth, standingsHeight) => {
    // A short bar gets a deliberately tiny badge even if its PF made it wide. The bar's relative
    // y-axis height is the stronger multiplier, so leaders visually loom while 1-point teams
    // retain a clean, recognizable logo instead of an oversized one.
    const heightRatio = Math.max(0, Math.min(1, standingsHeight / plotH));
    const widthSize = Math.min(LOGO_MAX_SIZE, barWidth * 0.7);
    return Math.max(LOGO_MIN_SIZE, widthSize * (0.2 + 0.8 * heightRatio));
  };
  const rankLabelY = MARGIN.top + plotH + 22;
  const labelStartY = MARGIN.top + plotH + 48;
  const titleSuffix = mode === "combined" ? " (Overall)" : confFilter === "AFC" ? " (AFC)" : confFilter === "NFC" ? " (NFC)" : "";
  const chartTitle = `Standings${titleSuffix}`;

  // ---- Export (PNG download / copy-to-clipboard / deep link) -- same approach as
  // WeeklyScoresBarChart: a deliberately separate, self-built SVG (not a clone of the live one) so
  // the export never depends on the viewer's own theme, webfonts, or hover state; team logos are
  // pre-fetched as base64 data URIs since an isolated SVG rasterization can't load external images.
  // Export colors come from the live theme tokens (lib/themeTokens.js), loaded when an export runs.
  let EXPORT = null;
  const loadExportPalette = () => {
    const t = readThemeTokens(exportTheme);
    EXPORT = { bg: t.bg, bgFrom: t.surface, bgTo: t.surface2, text: t.text, muted: t.muted, border: t.border2, afc: t.afc, nfc: t.nfc, wildcard: t.live };
  };
  const exportConfColor = (conf) => (conf === "AFC" ? EXPORT.afc : conf === "NFC" ? EXPORT.nfc : EXPORT.text);
  const EXPORT_SANS = "Arial, Helvetica, sans-serif";
  const EXPORT_SERIF = "Georgia, 'Times New Roman', serif";
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fetchViaFetchApi = async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) throw new Error('not an image');
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };
  const fetchViaCanvasImg = (url) => new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || 64;
        c.height = img.naturalHeight || 64;
        c.getContext('2d').drawImage(img, 0, 0);
        resolve(c.toDataURL('image/png'));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('image failed to load'));
    img.src = url + (url.includes('?') ? '&' : '?') + '_cors=1';
  });
  const fetchLogoDataUrl = async (url) => {
    for (const attempt of [fetchViaFetchApi, fetchViaCanvasImg]) {
      try {
        const dataUrl = await attempt(url);
        if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) return dataUrl;
      } catch {
        // try the next technique
      }
    }
    return null;
  };

  const buildExportSvg = async (includeLogos) => {
    loadExportPalette();
    let logoData = {};
    if (includeLogos) {
      const uniqueManagers = [...new Set(bars.filter(b => logoMap?.[b.manager]).map(b => b.manager))];
      const entries = await Promise.all(uniqueManagers.map(async m => [m, await fetchLogoDataUrl(logoMap[m])]));
      logoData = Object.fromEntries(entries.filter(([, data]) => data));
    }
    const [brandRing, brandBall] = await Promise.all([fetchLogoDataUrl(lenzoneLogoRing), fetchLogoDataUrl(lenzoneLogoBall)]);
    const titleH = 56;
    const legendH = 44;
    const exportW = width;
    const exportH = titleH + HEIGHT + legendH;

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${exportW}" height="${exportH}" viewBox="0 0 ${exportW} ${exportH}">`);
    parts.push(`<defs><linearGradient id="export-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${EXPORT.bgFrom}"/><stop offset="55%" stop-color="${EXPORT.bg}"/><stop offset="100%" stop-color="${EXPORT.bgTo}"/></linearGradient><pattern id="export-texture" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M-4 14L14 -4M3 17L17 3" stroke="${EXPORT.text}" stroke-opacity="${exportTheme === 'dark' ? 0.03 : 0.02}" stroke-width="0.7"/></pattern></defs>`);
    parts.push(`<rect x="0" y="0" width="${exportW}" height="${exportH}" fill="url(#export-bg)"/>`);
    parts.push(`<rect x="0" y="0" width="${exportW}" height="${exportH}" fill="url(#export-texture)"/>`);
    parts.push(`<text x="${exportW / 2}" y="36" text-anchor="middle" font-family="${EXPORT_SERIF}" font-size="24" font-weight="700" fill="${EXPORT.text}">${esc(chartTitle)}</text>`);
    if (brandRing && brandBall) {
      const logoSize = 32, logoX = 16, logoY = 12;
      parts.push(`<image href="${brandRing}" x="${logoX}" y="${logoY}" width="${logoSize}" height="${logoSize}"/>`);
      parts.push(`<image href="${brandBall}" x="${logoX}" y="${logoY}" width="${logoSize}" height="${logoSize}"/>`);
    }

    parts.push(`<g transform="translate(0 ${titleH})">`);
    standingsTicks.forEach(t => {
      const ty = yForStandings(t);
      parts.push(`<line x1="${MARGIN.left}" x2="${width - MARGIN.right}" y1="${ty}" y2="${ty}" stroke="${EXPORT.border}" stroke-opacity="0.5" stroke-width="1"/>`);
      parts.push(`<line x1="${MARGIN.left - 5}" x2="${MARGIN.left}" y1="${ty}" y2="${ty}" stroke="${EXPORT.border}" stroke-width="1"/>`);
      parts.push(`<text x="${MARGIN.left - 10}" y="${ty}" text-anchor="end" dominant-baseline="middle" font-family="${EXPORT_SANS}" font-size="13" fill="${EXPORT.muted}">${formatTick(t)}</text>`);
    });
    parts.push(`<text x="${axisLabelX}" y="${MARGIN.top + plotH / 2}" text-anchor="middle" font-family="${EXPORT_SANS}" font-size="13" font-weight="700" fill="${EXPORT.muted}" transform="rotate(-90 ${axisLabelX} ${MARGIN.top + plotH / 2})">${PTS_LABEL}</text>`);

    if (groupSpans.length > 1) {
      groupSpans.forEach(g => {
        parts.push(`<text x="${(g.startX + g.endX) / 2}" y="${MARGIN.top - 40}" text-anchor="middle" font-family="${EXPORT_SANS}" font-size="13" font-weight="800" letter-spacing="1" fill="${exportConfColor(g.conf)}">${g.conf}</text>`);
      });
      const dividerX = groupSpans[0].endX + GROUP_GAP / 2;
      parts.push(`<line x1="${dividerX}" x2="${dividerX}" y1="${MARGIN.top - 8}" y2="${MARGIN.top + plotH}" stroke="${EXPORT.border}" stroke-width="1.5" stroke-dasharray="3 4"/>`);
    }
    playoffCutoffs.forEach(cutoff => {
      parts.push(`<line x1="${cutoff.x}" x2="${cutoff.x}" y1="${MARGIN.top - 5}" y2="${MARGIN.top + plotH}" stroke="${EXPORT.muted}" stroke-width="2" stroke-dasharray="6 5" opacity="0.9"/>`);
      parts.push(`<text x="${cutoff.x}" y="${playoffCutoffLabelY}" text-anchor="middle" font-family="${EXPORT_SANS}" font-size="10" font-weight="800" letter-spacing="0.6" fill="${EXPORT.muted}">TOP ${lpSpots()}</text>`);
    });

    bars.forEach(b => {
      const standingsY = yForStandings(b.totalPts || 0);
      const standingsHeight = MARGIN.top + plotH - standingsY;
      const color = exportConfColor(b.conf);
      const barWidth = b.barWidth;
      const barX = b.x;
      const cx = barX + barWidth / 2;
      const isWildcard = wildcardManagers.has(b.manager);
      parts.push(`<rect x="${barX}" y="${standingsY}" width="${barWidth}" height="${standingsHeight}" rx="6" fill="${color}" fill-opacity="0.82" stroke="${isWildcard ? EXPORT.wildcard : color}" stroke-width="${isWildcard ? 3 : 2}"${isWildcard ? ' stroke-dasharray="6 4"' : ''}/>`);
      if (isWildcard) parts.push(`<text x="${cx}" y="${standingsY - 36}" text-anchor="middle" font-family="${EXPORT_SANS}" font-size="10" font-weight="900" letter-spacing="0.6" fill="${EXPORT.wildcard}">WILD CARD</text>`);
      const logoUrl = logoData[b.manager];
      const logoSize = logoSizeFor(barWidth, standingsHeight);
      if (logoUrl && standingsHeight >= logoSize + 32) {
        const logoCy = standingsY + Math.max(logoSize / 2 + 8, (standingsHeight - 26) / 2);
        const clipId = `export-logo-${b.manager.replace(/[^a-zA-Z0-9]/g, '')}`;
        parts.push(`<defs><clipPath id="${clipId}"><circle cx="${cx}" cy="${logoCy}" r="${logoSize / 2}"/></clipPath></defs>`);
        parts.push(`<image href="${logoUrl}" x="${cx - logoSize / 2}" y="${logoCy - logoSize / 2}" width="${logoSize}" height="${logoSize}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice"/>`);
        parts.push(`<circle cx="${cx}" cy="${logoCy}" r="${logoSize / 2}" fill="none" stroke="${EXPORT.bg}" stroke-width="2"/>`);
      }
      parts.push(`<text x="${cx}" y="${standingsY - 20}" text-anchor="middle" font-family="${EXPORT_SANS}" font-size="12" font-weight="800" fill="${EXPORT.text}">${formatTick(b.totalPts || 0)} ${STANDINGS_PTS.short}</text>`);
      parts.push(`<text x="${cx}" y="${standingsY - 6}" text-anchor="middle" font-family="${EXPORT_SANS}" font-size="11" font-weight="700" fill="${EXPORT.muted}">PF ${b.pfAvg.toFixed(1)}</text>`);
      const labelY = labelStartY;
      const visibleName = displayName(b.manager, b.conf);
      const secondaryName = nameMode === 'teams' ? managerName(b.manager, b.conf) : null;
      parts.push(`<text x="${cx}" y="${rankLabelY}" text-anchor="middle" font-family="${EXPORT_SANS}" font-size="16" font-weight="800" fill="${color}">#${b.rank}</text>`);
      parts.push(`<text font-family="${EXPORT_SERIF}" font-weight="700" fill="${color}" text-anchor="end" transform="rotate(-40 ${cx} ${labelY})">` +
        `<tspan x="${cx}" y="${labelY}" font-size="14" font-weight="600" fill="${EXPORT.muted}">${esc(visibleName)}</tspan>` +
        (secondaryName ? `<tspan x="${cx}" y="${labelY + 14}" font-size="11" font-weight="600" fill="${EXPORT.muted}">(${esc(secondaryName)})</tspan>` : '') +
        `</text>`);
    });
    parts.push(`</g>`);

    let ly = titleH + HEIGHT + 28;
    const legendItems = [{ color: EXPORT.afc, label: 'AFC' }, { color: EXPORT.nfc, label: 'NFC' }];
    let lx = exportW / 2 - 260;
    parts.push(`<rect x="${lx}" y="${ly - 11}" width="14" height="14" rx="3" fill="${EXPORT.text}"/>`);
    parts.push(`<text x="${lx + 20}" y="${ly}" font-family="${EXPORT_SANS}" font-size="14" font-weight="600" fill="${EXPORT.text}">Height: ${PTS_LABEL}</text>`);
    lx += 160;
    parts.push(`<rect x="${lx}" y="${ly - 8}" width="24" height="8" rx="3" fill="${EXPORT.text}"/>`);
    parts.push(`<text x="${lx + 30}" y="${ly}" font-family="${EXPORT_SANS}" font-size="14" font-weight="600" fill="${EXPORT.text}">Width + top label: PF Avg</text>`);
    lx += 132;
    legendItems.forEach(item => {
      parts.push(`<rect x="${lx}" y="${ly - 11}" width="14" height="14" rx="3" fill="${item.color}"/>`);
      parts.push(`<text x="${lx + 20}" y="${ly}" font-family="${EXPORT_SANS}" font-size="14" font-weight="600" fill="${EXPORT.text}">${item.label}</text>`);
      lx += 80;
    });
    if (playoffCutoffs.length) {
      parts.push(`<line x1="${lx}" x2="${lx + 18}" y1="${ly - 5}" y2="${ly - 5}" stroke="${EXPORT.muted}" stroke-width="2" stroke-dasharray="5 4"/>`);
      parts.push(`<text x="${lx + 24}" y="${ly}" font-family="${EXPORT_SANS}" font-size="14" font-weight="600" fill="${EXPORT.text}">Top 5 guaranteed</text>`);
      lx += 150;
    }
    if (wildcardManagers.size) {
      parts.push(`<rect x="${lx}" y="${ly - 11}" width="14" height="14" rx="3" fill="none" stroke="${EXPORT.wildcard}" stroke-width="2.5" stroke-dasharray="4 3"/>`);
      parts.push(`<text x="${lx + 20}" y="${ly}" font-family="${EXPORT_SANS}" font-size="14" font-weight="600" fill="${EXPORT.text}">Wild card (6th seed: best PF outside top 5)</text>`);
    }

    parts.push(`</svg>`);
    return { svgText: parts.join(''), exportW, exportH };
  };

  const rasterize = async (svgText, exportW, exportH) => {
    const scale = 2;
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = exportW * scale;
      canvas.height = exportH * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = EXPORT.bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas;
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const renderExportCanvas = async () => {
    const withLogos = await buildExportSvg(true);
    try {
      return await rasterize(withLogos.svgText, withLogos.exportW, withLogos.exportH);
    } catch (err) {
      console.warn('Export with logos failed to render, retrying without logos:', err);
      const withoutLogos = await buildExportSvg(false);
      return await rasterize(withoutLogos.svgText, withoutLogos.exportW, withoutLogos.exportH);
    }
  };

  const downloadPng = async () => {
    setExporting(true);
    try {
      const canvas = await renderExportCanvas();
      const link = document.createElement('a');
      link.download = `standings${mode === 'combined' ? '-overall' : confFilter ? `-${confFilter.toLowerCase()}` : ''}-${exportTheme}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('PNG export failed:', err);
      setDownloadState("error");
      setTimeout(() => setDownloadState("idle"), 2500);
    } finally {
      setExporting(false);
    }
  };
  const copyPng = async () => {
    setExporting(true);
    setCopyState("copying");
    try {
      const canvas = await renderExportCanvas();
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 2000);
    } catch {
      setCopyState("error");
      setTimeout(() => setCopyState("idle"), 2000);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div data-mode={exportTheme} data-scheme={exportScheme} className="material-surface bg-[var(--surface)]/60 backdrop-blur-md border border-[var(--border)]/80 rounded-xl overflow-hidden">
      <CardHeader title={mode === "combined" ? "League Points chart" : `${confFilter} League Points chart`}>
        {headerExtra}
        <ExportControls
          theme={exportTheme}
          onThemeChange={setExportTheme}
          onCopy={copyPng}
          onDownload={downloadPng}
          exporting={exporting}
          copyState={copyState}
          downloadState={downloadState}
        />
      </CardHeader>
      <div className="p-3 sm:p-4">
      <p className="text-xs text-[var(--text2)] mb-1">
        Height = <Abbr term="LP" /> · width and small number = <Abbr term="PF" /> per game · tap a bar for the roster
      </p>
      <ScrollCue fadeVar="--surface">
        <svg
          viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={`Standings ranked by ${PTS_LABEL}, with bar width showing PF average`}
          style={{ width, height: HEIGHT, fontFamily: DATA_FONT }}
        >
          {standingsTicks.map((t, i) => (
            <g key={`standings-${i}`}>
              <line x1={MARGIN.left} x2={width - MARGIN.right} y1={yForStandings(t)} y2={yForStandings(t)} stroke="var(--border)" strokeOpacity={0.5} strokeWidth={1} />
              <line x1={MARGIN.left - 5} x2={MARGIN.left} y1={yForStandings(t)} y2={yForStandings(t)} stroke="var(--border2)" strokeWidth={1} />
              <text x={MARGIN.left - 10} y={yForStandings(t)} textAnchor="end" dominantBaseline="middle" fontSize={12} fill="var(--muted)">
                {formatTick(t)}
              </text>
            </g>
          ))}
          <text
            x={axisLabelX} y={MARGIN.top + plotH / 2} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--muted)"
            transform={`rotate(-90 ${axisLabelX} ${MARGIN.top + plotH / 2})`}
          >
            {PTS_LABEL}
          </text>

          {/* Conference labels + a divider, only when both are showing at once (segregated ALL
              filter) -- a single-conference filter, or combined mode, already says so in the
              title above, so labeling here too would just be redundant. */}
          {groupSpans.length > 1 && groupSpans.map(g => (
            <text
              key={g.conf} x={(g.startX + g.endX) / 2} y={MARGIN.top - 40} textAnchor="middle"
              fontSize={13} fontWeight={800} letterSpacing={1} fill={g.conf === "AFC" ? AFC_COLOR : NFC_COLOR}
            >
              {g.conf}
            </text>
          ))}
          {groupSpans.length > 1 && (
            <line
              x1={groupSpans[0].endX + GROUP_GAP / 2} x2={groupSpans[0].endX + GROUP_GAP / 2}
              y1={MARGIN.top - 8} y2={MARGIN.top + plotH} stroke="var(--border)" strokeWidth={1.5} strokeDasharray="3 4"
            />
          )}
          {playoffCutoffs.map(cutoff => (
            <g key={`playoff-cutoff-${cutoff.conf}`}>
              <line
                x1={cutoff.x} x2={cutoff.x} y1={MARGIN.top - 5} y2={MARGIN.top + plotH}
                stroke="var(--muted)" strokeWidth={2} strokeDasharray="6 5" opacity={0.9}
              />
              <text x={cutoff.x} y={playoffCutoffLabelY} textAnchor="middle" fontSize={11} fontWeight={800} letterSpacing="0.06em" fill="var(--muted)">
                TOP {lpSpots()}
              </text>
            </g>
          ))}

          <defs>
            <linearGradient id="sbc-bar-sheen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity={0.4} />
              <stop offset="55%" stopColor="#ffffff" stopOpacity={0} />
            </linearGradient>
          </defs>

          {bars.map(b => {
            const isHovered = hovered === b.manager;
            const isDimmed = hovered && !isHovered;
            const color = b.conf === "AFC" ? AFC_COLOR : b.conf === "NFC" ? NFC_COLOR : "var(--accent)";
            const standingsY = yForStandings(b.totalPts || 0);
            const standingsHeight = MARGIN.top + plotH - standingsY;
            const logoUrl = logoMap?.[b.manager];
            const barWidth = b.barWidth;
            const barX = b.x;
            const cx = barX + barWidth / 2;
            const logoSize = logoSizeFor(barWidth, standingsHeight);
            const logoCy = standingsY + Math.max(logoSize / 2 + 8, (standingsHeight - 26) / 2);
            const showLogo = logoUrl && standingsHeight >= logoSize + 32;
            // mode included -- when both this chart and the other StandingsBarChart instance
            // (segregated + combined) are mounted at once, the same manager produces the same
            // clip id in both unless distinguished, and SVG ids must be unique document-wide, not
            // just per-<svg>: a collision makes url(#id) resolve to whichever chart defined it
            // first, silently clipping the OTHER chart's logo into the wrong shape/position.
            const clipId = `sbc-logo-${mode}-${b.conf}-${b.manager.replace(/[^a-zA-Z0-9]/g, '')}`;
            const visibleName = displayName(b.manager, b.conf);
            const secondaryName = nameMode === 'teams' ? managerName(b.manager, b.conf) : null;
            const isWildcard = wildcardManagers.has(b.manager);
            return (
              <g
                key={`${b.conf}-${b.manager}`}
                opacity={isDimmed ? 0.4 : 1}
                onMouseEnter={() => setHovered(b.manager)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => openRoster(b.manager, b.conf || (afcStandings?.some(r => r.manager === b.manager) ? "AFC" : "NFC"))}
                style={{
                  cursor: 'pointer',
                  filter: isHovered ? `drop-shadow(0 0 8px ${color})` : `drop-shadow(0 2px 3px rgba(0,0,0,0.2))`,
                  transform: isHovered ? 'translateY(-3px)' : 'translateY(0)',
                  transformBox: 'fill-box', transformOrigin: 'bottom center',
                  transition: 'filter 0.2s ease, transform 0.2s ease, opacity 0.2s ease'
                }}
              >
                <rect
                  x={barX} y={standingsY} width={barWidth} height={standingsHeight} rx={6} fill={color} fillOpacity={isHovered ? 0.95 : 0.8}
                  stroke={isWildcard ? WILDCARD_COLOR : color} strokeWidth={isWildcard ? 3 : 2} strokeDasharray={isWildcard ? "6 4" : undefined}
                />
                <rect x={barX} y={standingsY} width={barWidth} height={standingsHeight} rx={6} fill="url(#sbc-bar-sheen)" pointerEvents="none" />
                {showLogo && (
                  <>
                    <defs>
                      <clipPath id={clipId}><circle cx={cx} cy={logoCy} r={logoSize / 2} /></clipPath>
                    </defs>
                    <image
                      href={logoUrl} x={cx - logoSize / 2} y={logoCy - logoSize / 2}
                      width={logoSize} height={logoSize} clipPath={`url(#${clipId})`} preserveAspectRatio="xMidYMid slice"
                    />
                    <circle cx={cx} cy={logoCy} r={logoSize / 2} fill="none" stroke="var(--surface)" strokeWidth={2} />
                  </>
                )}
                {isWildcard && (
                  <text x={cx} y={standingsY - 36} textAnchor="middle" fontSize={11} fontWeight={900} letterSpacing="0.05em" fill={WILDCARD_COLOR}>
                    WILD CARD
                  </text>
                )}
                <text x={cx} y={standingsY - 20} textAnchor="middle" fontSize={12} fontWeight={800} fill="var(--text)">
                  {formatTick(b.totalPts || 0)} {STANDINGS_PTS.short}
                </text>
                <text x={cx} y={standingsY - 6} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--muted)">
                  PF {(b.pfAvg || 0).toFixed(1)}
                </text>
                <text
                  x={cx} y={rankLabelY} textAnchor="middle" fontFamily={DATA_FONT}
                  fontSize={16} fontWeight={800} fill={color === "var(--accent)" ? "var(--text)" : color}
                >
                  #{b.rank}
                </text>
                <text
                  x={cx} y={labelStartY} fontWeight={700} fontFamily={SERIF_FONT}
                  fill={color === "var(--accent)" ? "var(--text)" : color} textAnchor="end" transform={`rotate(-40 ${cx} ${labelStartY})`}
                >
                  <tspan x={cx} fontSize={14} fontWeight={600} fill="var(--text2)">{visibleName}</tspan>
                  {secondaryName && <tspan x={cx} dy="14" fontSize={11} fontWeight={600} fill="var(--muted)">({secondaryName})</tspan>}
                </text>
                <title>#{b.rank} {graphName(b.manager, b.conf)}{b.conf ? ` (${b.conf})` : ''} -- {formatTick(b.totalPts || 0)} {PTS_LABEL}, {(b.pfAvg || 0).toFixed(1)} Points For (PF) per game{isWildcard ? ' -- wild card' : ''}</title>
              </g>
            );
          })}

        </svg>
      </ScrollCue>
      <div className="flex items-center flex-wrap gap-x-4 gap-y-1 mt-1 text-xs font-semibold">
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ backgroundColor: AFC_COLOR }} /> AFC</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ backgroundColor: NFC_COLOR }} /> NFC</span>
        {playoffCutoffs.length > 0 && <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-[var(--muted)]" /> Top {lpSpots()} make the playoffs</span>}
        {wildcardManagers.size > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm border-2 border-dashed" style={{ borderColor: WILDCARD_COLOR }} /> Wild card (best <Abbr term="PF" /> outside top {lpSpots()})
          </span>
        )}
      </div>
      </div>
    </div>
  );
}
