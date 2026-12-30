// Regenerates demo/video.json: invented numbers from a seeded generator, nobody's real data.
import fs from 'node:fs'; import path from 'node:path'; import { ROOT, localDay } from './env.mjs';
let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
const days = []; for (const d = new Date('2026-02-02T12:00'); localDay(d) <= '2026-12-20'; d.setDate(d.getDate() + 1)) {
  const n = days.length, busy = n > 120 && n < 143, off = !busy && rnd() < ([0, 6].includes(d.getDay()) ? .55 : .16);
  days.push({ d: localDay(d), c: off ? 0 : Math.ceil(2 + 60 * rnd() ** 3 * (.5 + n / 320)) }); }
days[251].c = 97;
let streak = { len: 0 }, run = 0; days.forEach((x, i) => { run = x.c ? run + 1 : 0; if (run > streak.len) streak = { len: run, from: i - run + 1, to: i }; });
const hours = [310, 122, 41, 9, 3, 6, 38, 120, 344, 520, 611, 540, 402, 488, 590, 571, 430, 330, 352, 498, 702, 811, 906, 640];
fs.writeFileSync(path.join(ROOT, 'demo', 'video.json'), JSON.stringify({ year: 2026, started: true, firstPrompt: Date.parse('2026-02-02T21:14:00'), source: 'github', days,
  total: days.reduce((a, x) => a + x.c, 0), active: days.filter(x => x.c).length, record: 251, streak, repos: 19, langs: [['TypeScript', 7], ['Python', 5], ['Go', 3], ['Rust', 2], ['Shell', 1], ['other', 1]], tools: ['Bash', 'Edit', 'Read', 'Grep'],
  prompts: hours.reduce((a, b) => a + b), hours, tokens: 846209377, cachePct: 94, tokensFrom: '2026-02-02T21:14:00',
  quotes: [{ at: '2026-02-02T21:14:00', text: 'hi, can you fix one small bug?' }, { at: '2026-02-02T21:19:00', text: 'ok now rewrite everything' }, { at: '2026-02-02T23:02:00', text: 'why is it 11 pm' }],
  callback: null, projects: null, archetype: null, outro: null }));
