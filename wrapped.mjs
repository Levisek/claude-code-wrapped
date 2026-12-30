#!/usr/bin/env node
// One command: collect -> build -> soundtrack -> render
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
const argv = process.argv.slice(2), has = k => argv.includes(k), val = k => { const i = argv.indexOf(k); return i < 0 ? undefined : argv[i + 1]; }, all = k => argv.flatMap((a, i) => a === k ? [argv[i + 1]] : []);
const KNOWN = { '--lang': 1, '--year': 1, '--until': 1, '--claude-dir': 1, '--stills': 1, '--demo': 0, '--no-github': 0, '--no-collect': 0, '--preview': 0, '--fast': 0, '--help': 0, '-h': 0 };
const HELP = `
claude-code-wrapped: your year with Claude Code as a 3D video

  node wrapped.mjs [options]

  --demo              use the sample data in demo/, touch nothing of yours
  --preview           play it in the browser instead of rendering
  --fast              no motion blur, renders several times faster
  --lang <en,cs>      languages to render (default: en)
  --year <year>       default: this year (in January: last year)
  --until <date>      last day to include, YYYY-MM-DD
  --no-github         skip GitHub, build the city from prompts per day
  --claude-dir <dir>  Claude Code folder; repeatable (default: every ~/.claude*)
  --no-collect        only use what is already in data/machines/
  --stills <t1,t2>    render PNG frames at these seconds instead of the video
`;
if (has('--help') || has('-h')) { console.log(HELP); process.exit(0); }
for (let i = 0; i < argv.length; i++) { const n = KNOWN[argv[i]]; if (n === undefined || (n && (argv[i + 1] === undefined || argv[i + 1].startsWith('--')))) { console.error(`✖ ${n ? 'Missing value for' : 'Unknown option'} ${argv[i]}\n${HELP}`); process.exit(1); } i += n; }
if (+process.versions.node.split('.')[0] < 22) { console.error(`✖ Node 22 or newer is required (this is ${process.version}).`); process.exit(1); }
if (has('--demo')) process.env.WRAPPED_DEMO = '1';
const { ROOT, MACHINES, CONFIG, VIDEO_JSON, fail } = await import('./scripts/env.mjs');
const langs = (val('--lang') ?? 'en').split(','); if (langs.some(l => !['en', 'cs'].includes(l))) fail('--lang supports en and cs.');
const run = (f, ...a) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', f), ...a], { stdio: 'inherit' }); if (r.status) process.exit(r.status); };
// check the tools before the slow part
const { findChrome } = await import('./scripts/chrome.mjs');
if (!has('--preview')) { findChrome(); if (!has('--stills') && spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).error) fail('ffmpeg is missing. macOS: brew install ffmpeg · Windows: winget install ffmpeg · Linux: apt install ffmpeg'); }

if (!has('--demo')) {
  if (!has('--no-collect')) { console.log('Reading Claude Code history…'); run('collect.mjs', path.join(MACHINES, `${os.hostname().split('.')[0]}.json`), ...all('--claude-dir')); }
  console.log('Counting…'); run('build.mjs', ...['--year', '--until'].flatMap(k => val(k) ? [k, val(k)] : []), ...(has('--no-github') ? ['--no-github'] : []));
  const D = JSON.parse(fs.readFileSync(VIDEO_JSON, 'utf8'));
  console.log(`\nThese prompts will be shown in the video. Edit them in ${CONFIG}\n${D.quotes.map(q => '  “' + (q.text.en ?? q.text) + '”').join('\n') || '  (none)'}\n`);
}
if (has('--preview')) run('render.mjs', langs[0], '--preview');
else for (const l of langs) {
  if (has('--stills')) { run('render.mjs', l, '--stills', val('--stills')); continue; }
  run('sound.mjs', l); run('render.mjs', l, ...(has('--fast') ? ['--fast'] : []));
}
