import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, Download, Moon, Share2, Sun, X as XIcon } from 'lucide-react';

// One small "Export" button; it opens a popover with Light / Dark / Copy PNG / PNG. Props and export
// behaviour are unchanged from the old four-button toolbar, so every card that exports an image
// gets the compact header control. Escape or a click outside closes it.
export default function ExportControls({
  theme,
  onThemeChange,
  onCopy,
  onDownload,
  exporting = false,
  copyState = 'idle',
  downloadState = 'idle',
  label = 'Export'
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative" data-export-ignore="true">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls={open ? menuId : undefined}
        title="Save this card as an image (light or dark, copy or download)"
        className={`export-trigger ${open ? 'is-open' : ''}`}
      >
        <Share2 className="w-4 h-4" aria-hidden="true" />
        <span>{label}</span>
      </button>
      {open && (
        <div id={menuId} className="export-popover">
          <div className="export-control" role="group" aria-label={`${label} image`}>
            <button
              type="button"
              onClick={() => onThemeChange('light')}
              disabled={exporting}
              aria-pressed={theme === 'light'}
              title="Preview and export this module in light mode"
              className={theme === 'light' ? 'is-active' : ''}
            >
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => onThemeChange('dark')}
              disabled={exporting}
              aria-pressed={theme === 'dark'}
              title="Preview and export this module in dark mode"
              className={theme === 'dark' ? 'is-active' : ''}
            >
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dark</span>
            </button>
            <button
              type="button"
              onClick={onCopy}
              disabled={exporting}
              title="Copy PNG to the clipboard"
              aria-label="Copy PNG to clipboard"
            >
              {copyState === 'copied' ? <Check className="w-3.5 h-3.5 text-[var(--pos)]" /> : copyState === 'error' ? <XIcon className="w-3.5 h-3.5 text-[var(--neg)]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copyState === 'copied' ? 'Copied' : copyState === 'error' ? 'Retry' : 'Copy PNG'}</span>
            </button>
            <button
              type="button"
              onClick={onDownload}
              disabled={exporting}
              title="Download PNG"
              aria-label="Download PNG"
            >
              {downloadState === 'error' ? <XIcon className="w-3.5 h-3.5 text-[var(--neg)]" /> : <Download className="w-3.5 h-3.5" />}
              <span>{downloadState === 'error' ? 'Retry' : 'PNG'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
