import { playerLabel } from './players';
import history from '../data/drama/history.json';

// Drama Meter for the fantasy teams: real-life player drama rolled up to each roster. Evidence
// comes only from live feeds the app already polls (ESPN headlines ESPN itself tagged to a player,
// ESPN's per-player notes, Sleeper's own "Suspended" status) and the sourced history file below.
// Nothing is written from memory, and every scored item keeps its headline and link so it can be
// checked.
// Includes legal trouble (arrests, charges, lawsuits, court cases), so each of those shows its
// own headline and link rather than a bare label.

// First matching rule wins, so the biggest ones come first.
const RULES = [
  { tag: 'Legal', points: 6, re: /\b(arrest\w*|charged with|indict\w*|lawsuit|sued|sues|convicted|conviction|sentenced|pleaded (guilty|no contest)|pleads (guilty|no contest)|plea deal|arraign\w*|civil suit|court (case|date|appearance|hearing)|goes? to trial|on trial|probation)\b/i },
  { tag: 'Suspended', points: 5, re: /\bsuspen(d|ded|sion|sions)\b/i },
  // Everyday words ("a bit of", "punched in a score", "fight for touches") are not fights, so this
  // only matches phrases that describe an actual physical altercation.
  { tag: 'Fight', points: 5, re: /\b(brawl|altercation|scuffle|fistfight|spat on|got into a fight|in a fight|(?:fights?|fighting|fought) with|(?:threw|throws|throwing) a punch|punched (?:a|an|his|the|him|her) (?:player|teammate|opponent|coach|fan|photographer|man|woman|referee|official|him|her))\b/i },
  { tag: 'Ejected', points: 4, re: /\bejected|ejection\b/i },
  { tag: 'Holdout', points: 4, re: /\bhold-?outs?\b|\bholds? out\b|\bholding out\b/i },
  { tag: 'Trade demand', points: 4, re: /\btrade (request|demand)|\brequests? (a )?trade|\bwants? out\b|\bseeking a trade\b/i },
  { tag: 'Fined', points: 3, re: /\bfined\b/i },
  { tag: 'Feud', points: 3, re: /\b(feud|feuding|controvers\w*|calls? out|called out|criticiz\w*|unhappy with)\b/i },
  { tag: 'Benched', points: 2, re: /\b(benched|benching|demoted|scratched)\b/i }
];

// Historic, sourced incidents (src/data/drama/history.json): { "Player Name": [{ tag, date, summary,
// sourceName, sourceUrl }] }. An entry counts only with a known tag, a summary and a real link.
const TAG_POINTS = Object.fromEntries(RULES.map(r => [r.tag, r.points]));
const validHistory = e => Boolean(e && TAG_POINTS[e.tag] && e.summary && /^https?:\/\//.test(e.sourceUrl || ''));

// Most points one player can add to a roster, so one long saga doesn't swamp the board.
const PLAYER_CAP = 10;

export function classify(text) {
  const rule = RULES.find(r => r.re.test(text || ''));
  return rule ? { tag: rule.tag, points: rule.points, at: text.search(rule.re) } : null;
}

// A note's text often mentions teammates ("Dobbins is suspended... but Coleman has emerged"), so a
// sentence only counts for a player if his own name comes before the matched phrase.
const NAME_SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i;
function namesPlayerFirst(sentence, playerName, hit) {
  const last = playerName.split(' ').filter(t => !NAME_SUFFIX.test(t)).pop();
  const at = last ? sentence.toLowerCase().indexOf(last.toLowerCase()) : -1;
  return at !== -1 && at < hit.at;
}

// One row per fantasy team with its dramatic players, most drama first. Teams with none score 0.
export function buildDramaBoard({ rosters, playersDB, headlines, notes }) {
  const rows = (rosters || []).map(roster => {
    const perPlayer = [];
    (roster.players || []).forEach(pid => {
      const label = playerLabel(playersDB, pid);
      if (!label.name || label.name.startsWith('Player ')) return;
      const evidence = [];
      const seen = new Set();
      const add = (tag, points, text, link, source, date = null) => {
        const key = `${tag}|${text}`;
        if (seen.has(key)) return;
        seen.add(key);
        evidence.push({ tag, points, text, link, source, date });
      };

      if (/suspend/i.test(label.injuryStatus || '')) add('Suspended', 5, 'Listed as suspended on Sleeper', null, 'Sleeper');
      (headlines || [])
        .filter(h => (h.athletes || []).some(a => a.toLowerCase() === label.name.toLowerCase()))
        .forEach(h => { const c = classify(h.headline); if (c) add(c.tag, c.points, h.headline, h.link, 'ESPN'); });
      // A note is scored on the exact sentence that matched, and that sentence is what gets shown,
      // so the evidence on screen is always the evidence behind the points.
      const note = notes?.[label.name];
      const noteSentence = note && [note.headline, ...(note.text || '').split(/(?<=[.!?])\s+/)]
        .find(s => { const c = s && classify(s); return c && namesPlayerFirst(s, label.name, c); });
      if (noteSentence) { const c = classify(noteSentence); add(c.tag, c.points, noteSentence, note.link, note.source || 'ESPN'); }

      (history[label.name] || []).filter(validHistory)
        .forEach(h => add(h.tag, TAG_POINTS[h.tag], h.summary, h.sourceUrl, h.sourceName || 'source', h.date));

      if (!evidence.length) return;
      evidence.sort((a, b) => b.points - a.points);
      perPlayer.push({ player: label.name, nflTeam: label.team, position: label.position, points: Math.min(PLAYER_CAP, evidence.reduce((s, e) => s + e.points, 0)), evidence });
    });
    perPlayer.sort((a, b) => b.points - a.points);
    return { manager: roster.manager, conf: roster.conf, players: perPlayer, score: perPlayer.reduce((s, p) => s + p.points, 0) };
  });
  return rows.sort((a, b) => b.score - a.score || a.manager.localeCompare(b.manager));
}
