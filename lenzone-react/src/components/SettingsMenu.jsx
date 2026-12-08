import React, { useEffect, useRef, useState } from 'react';
import { Settings, Sun, Moon, Volume2, VolumeX, Sparkles, ExternalLink, Scroll, Lock, Unlock, RefreshCw, Link2, RotateCcw } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import NameDisplayToggle from './NameDisplayToggle';

function Row({ icon: Icon, label, onClick, active, href }) {
  const className = "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface2)] transition-colors duration-150 text-left";
  const body = (
    <>
      <Icon className="w-4 h-4 text-[var(--text2)] shrink-0" />
      <span className="flex-1">{label}</span>
      {active != null && (
        <span className={`text-[11px] font-bold ${active ? 'text-[var(--accent)]' : 'text-[var(--muted)]'}`}>{active ? 'On' : 'Off'}</span>
      )}
    </>
  );
  if (href) return <a href={href} target="_blank" rel="noreferrer" className={className}>{body}</a>;
  return <button type="button" onClick={onClick} className={className}>{body}</button>;
}

// A Sleeper league ID is a long number; also accept a pasted league link (sleeper.com/leagues/<id>/...).
function parseLeagueId(text) {
  const match = String(text || '').match(/\d{15,}/);
  return match ? match[0] : '';
}

// Checks an ID against Sleeper before switching to it, so a typo can't leave the site empty.
async function lookUpLeague(id) {
  try {
    const res = await fetch(`https://api.sleeper.app/v1/league/${id}`);
    const league = res.ok ? await res.json() : null;
    return league && league.league_id ? league : null;
  } catch {
    return null;
  }
}

// "Use your own Sleeper league": one league (a single-conference league) or two, with a reset
// back to LENZONE's own leagues.
function LeagueIdForm({ afcLeagueId, nfcLeagueId, defaultLeagueIds, season, onApply, onReset, onDone }) {
  const isDefault = afcLeagueId === defaultLeagueIds[0] && nfcLeagueId === defaultLeagueIds[1];
  const [first, setFirst] = useState(isDefault ? '' : afcLeagueId);
  const [second, setSecond] = useState(isDefault ? '' : nfcLeagueId);
  const [status, setStatus] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const a = parseLeagueId(first);
    const b = parseLeagueId(second);
    if (!a) { setStatus({ error: 'Enter a Sleeper league ID or link for league 1.' }); return; }
    if (second.trim() && !b) { setStatus({ error: 'League 2 should be a Sleeper league ID or link (or leave it blank).' }); return; }
    if (a === b) { setStatus({ error: 'League 1 and league 2 are the same league.' }); return; }
    setStatus({ checking: true });
    const [la, lb] = await Promise.all([lookUpLeague(a), b ? lookUpLeague(b) : Promise.resolve(null)]);
    if (!la) { setStatus({ error: `Couldn't find league ${a} on Sleeper.` }); return; }
    if (b && !lb) { setStatus({ error: `Couldn't find league ${b} on Sleeper.` }); return; }
    const wrongSeason = [la, lb].filter(Boolean).find(l => String(l.season) !== String(season));
    if (wrongSeason) { setStatus({ error: `"${wrongSeason.name}" is a ${wrongSeason.season} league; this site shows the ${season} season.` }); return; }
    onApply(a, b);
    onDone();
  };

  const inputCls = "w-full bg-[var(--bg)] border border-[var(--border)] text-sm px-2.5 py-2 rounded-lg text-[var(--text)] focus:outline-none focus:border-[var(--accent)]";
  return (
    <form onSubmit={submit} className="space-y-2 px-3 pb-2 pt-1">
      <label className="block text-[11px] font-semibold text-[var(--muted)]">
        League 1 <span className="font-normal">(ID or Sleeper link)</span>
        <input value={first} onChange={(e) => setFirst(e.target.value)} inputMode="numeric" placeholder="e.g. 1234567890123456789" className={`mt-1 ${inputCls}`} />
      </label>
      <label className="block text-[11px] font-semibold text-[var(--muted)]">
        League 2 <span className="font-normal">(optional, for a two-conference league)</span>
        <input value={second} onChange={(e) => setSecond(e.target.value)} inputMode="numeric" placeholder="Leave blank for one league" className={`mt-1 ${inputCls}`} />
      </label>
      {status?.error && <p role="alert" className="text-xs font-semibold text-[var(--neg)]">{status.error}</p>}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button type="submit" disabled={status?.checking}
          className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60">
          {status?.checking ? 'Checking…' : 'Load league'}
        </button>
        {!isDefault && (
          <button type="button" onClick={() => { onReset(); onDone(); }}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)]">
            <RotateCcw className="h-3.5 w-3.5" /> Reset to LENZONE
          </button>
        )}
      </div>
      <p className="text-[11px] leading-snug text-[var(--muted)]">Saved on this device only. Fun stats work for any league; standings and playoff odds use LENZONE's rules.</p>
    </form>
  );
}

// Toolbar button: "Your league" opens the league form in a small popover. While someone else's
// league is showing, the button names it and the popover also offers the reset.
export function LeagueSwitcher({ afcLeagueId, nfcLeagueId, defaultLeagueIds, season, onApply, onReset, leagueName }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const isDefault = afcLeagueId === defaultLeagueIds[0] && nfcLeagueId === defaultLeagueIds[1];
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div ref={rootRef} className="relative shrink-0">
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="dialog" aria-expanded={open}
        title={isDefault ? 'View your own Sleeper league' : `Viewing ${leagueName || 'your league'}`}
        className={`flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold transition-colors duration-150 ${isDefault ? 'bg-[var(--surface2)] text-[var(--text2)] hover:text-[var(--text)]' : 'bg-[var(--accent)]/12 text-[var(--accent)] ring-1 ring-[var(--accent)]/40'}`}>
        <Link2 className="h-4 w-4 shrink-0" />
        <span className="hidden max-w-[9rem] truncate lg:inline">{isDefault ? 'Your league' : (leagueName || 'Your league')}</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Sleeper league" className="absolute right-0 top-12 z-[70] w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-2xl">
          <p className="px-3 pt-2 text-sm font-bold text-[var(--text)]">{isDefault ? 'View your own Sleeper league' : <>Viewing {leagueName || 'your league'}</>}</p>
          <LeagueIdForm afcLeagueId={afcLeagueId} nfcLeagueId={nfcLeagueId} defaultLeagueIds={defaultLeagueIds} season={season}
            onApply={onApply} onReset={onReset} onDone={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

// One-tap light/dark switch, shown next to the settings gear.
export function ModeToggle() {
  const { mode, setMode } = useTheme();
  const isDark = mode === 'dark';
  return (
    <button
      type="button"
      onClick={() => setMode(m => (m === 'dark' ? 'light' : 'dark'))}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="grid place-items-center w-10 h-10 rounded-lg bg-[var(--surface2)] text-[var(--text2)] hover:text-[var(--text)] transition-colors duration-150 shrink-0"
    >
      {isDark ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
    </button>
  );
}

// One gear button holding every viewing preference and secondary link, shared by the header and
// Home, so the header itself stays: logo, "I am" picker, search, settings.
export default function SettingsMenu({
  soundMuted, onToggleSoundMuted, funEnabled, onToggleFun,
  afcLeagueId, nfcLeagueId, onOpenCharter, isAdmin, onAdminClick,
  onRefresh, refreshing, lastUpdated
}) {
  const { mode, setMode } = useTheme();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const run = (fn) => () => { fn?.(); setOpen(false); };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Settings"
        title="Settings"
        className="grid place-items-center w-10 h-10 rounded-lg bg-[var(--surface2)] text-[var(--text2)] hover:text-[var(--text)] transition-colors duration-150"
      >
        <Settings className="w-5 h-5" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-[70] w-72 max-w-[calc(100vw-2rem)] bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-2xl p-2">
          <div className="px-3 pt-2 pb-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] mb-2">Show</p>
            <NameDisplayToggle />
          </div>
          <div className="border-t border-[var(--border)] pt-1">
            <Row
              icon={mode === 'dark' ? Moon : Sun}
              label={mode === 'dark' ? 'Dark mode' : 'Light mode'}
              onClick={() => setMode(m => (m === 'dark' ? 'light' : 'dark'))}
            />
            <Row icon={soundMuted ? VolumeX : Volume2} label="Team sounds" active={!soundMuted} onClick={onToggleSoundMuted} />
            {onToggleFun && <Row icon={Sparkles} label="Fun animations" active={funEnabled} onClick={onToggleFun} />}
          </div>
          {onRefresh && (
            <div className="border-t border-[var(--border)] pt-1 mt-1">
              <Row
                icon={RefreshCw}
                label={refreshing ? 'Refreshing…' : `Refresh data${lastUpdated ? ` (updated ${lastUpdated.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })})` : ''}`}
                onClick={onRefresh}
              />
            </div>
          )}
          <div className="border-t border-[var(--border)] pt-1 mt-1">
            {onOpenCharter &&<Row icon={Scroll} label="League charter" onClick={run(onOpenCharter)} />}
            {afcLeagueId && <Row icon={ExternalLink} label="AFC league on Sleeper" href={`https://sleeper.com/leagues/${afcLeagueId}/team`} />}
            {nfcLeagueId?.trim() && <Row icon={ExternalLink} label="NFC league on Sleeper" href={`https://sleeper.com/leagues/${nfcLeagueId}/team`} />}
          </div>
          {onAdminClick && (
            <div className="border-t border-[var(--border)] pt-1 mt-1">
              <Row icon={isAdmin ? Unlock : Lock} label={isAdmin ? 'Log out of admin' : 'Admin login'} onClick={run(onAdminClick)} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
