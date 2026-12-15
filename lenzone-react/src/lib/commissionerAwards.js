// Hand-awarded season honours that no data feed can compute (trash talk, AI pictures, going AFK).
// Same pattern as highScorePrizes.js / realNames.js: a small file the commissioner edits and pushes.
// Each award names its winner by the stable "<CONF>:<sleeper owner_id>" key (see realNames.js), so it
// stays on the right team after a rename. There is deliberately NO number on these: they are the
// commissioner's picks, shown as such. Add or remove entries here; nothing else needs to change.
//
// Provided by the commissioner on 2026-12-15.
export const COMMISSIONER_AWARDS = [
  { id: 'trashtalk', emoji: '🗣️', title: 'Chief Trash Talker', blurb: 'The loudest mouth in the league.',
    owner: 'AFC:1268671474101649408', winnerName: 'Kenny' },
  { id: 'aipics', emoji: '🤖', title: 'AI Picture Champion', blurb: 'Most AI-generated pictures posted.',
    owner: 'AFC:1268671474101649408', winnerName: 'Kenny' },
  { id: 'afk', emoji: '😴', title: 'Most AFK', blurb: 'Last seen somewhere else entirely.',
    owner: 'NFC:1268635156139229184', winnerName: 'David C.' },
  { id: 'teamname', emoji: '✍️', title: 'Best Team Name', blurb: 'The best name in the league.',
    owner: 'AFC:1266918079959416832', winnerName: 'Grant' }
];
