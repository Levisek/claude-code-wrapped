// data/machines/*.json + GitHub + wrapped.config.json -> data/video.json (aggregates only, no repo names)
//   node scripts/build.mjs [--year 2026] [--until 2026-12-29] [--no-github]
import fs from 'node:fs'; import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DATA, MACHINES, CONFIG, VIDEO_JSON, fail, localDay } from './env.mjs';
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const now = new Date(), year = +(arg('--year') ?? (now.getMonth() ? now.getFullYear() : now.getFullYear() - 1)); // in January you want last year
const until = [arg('--until') ?? localDay(now), `${year}-12-31`].sort()[0], inYear = t => { const d = localDay(t); return d >= `${year}-01-01` && d <= until; };

// merge machines; ids are hashes, so copied transcripts are not counted twice
const M = new Map(), T = new Map(), P = new Map(), J = new Map(), early = [];
for (const f of fs.readdirSync(MACHINES).filter(f => f.endsWith('.json'))) {
  const d = JSON.parse(fs.readFileSync(path.join(MACHINES, f), 'utf8'));
  for (const [k, v] of d.msgs) { const o = M.get(k); M.set(k, o ? v.map((x, i) => i > 1 ? Math.max(x, o[i]) : o[i]) : v); }
  for (const [k, v] of d.tools) T.set(k, v);
  for (const [k, v] of d.prompts ?? []) P.set(k, v);
  for (const [k, v] of d.projects ?? []) J.set(k, Math.max(v, J.get(k) ?? 0));
  early.push(...(d.early?.[year] ?? []));
}
const m = [...M.values()].filter(x => inYear(x[0])), p = [...P.values()].map(x => x[0]).filter(inYear).sort((a, b) => a - b);
if (!p.length) fail(`No Claude Code prompts found for ${year}. Try --year <year>, or --demo to see the video with sample data.`);
const cnt = a => a.reduce((o, k) => (o[k] = (o[k] ?? 0) + 1, o), {}), top = o => Object.entries(o).sort((a, b) => b[1] - a[1]), sum = i => m.reduce((s, x) => s + x[i], 0);
const hours = Array(24).fill(0); p.forEach(t => hours[new Date(t).getHours()]++);
const first = [...P.values()].reduce((a, x) => Math.min(a, x[0]), Infinity), started = inYear(first), start = started ? localDay(first) : `${year}-01-01`;

// GitHub is optional: without it the city is built from prompts per day
let gh = null;
if (!process.argv.includes('--no-github')) try {
  const q = `query{viewer{repositories(ownerAffiliations:OWNER,first:100){totalCount nodes{primaryLanguage{name}}} contributionsCollection(from:"${year}-01-01T00:00:00Z",to:"${year}-12-31T23:59:59Z"){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
  const v = JSON.parse(execFileSync('gh', ['api', 'graphql', '-f', 'query=' + q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })).data.viewer;
  const days = v.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays).filter(d => d.date >= start && d.date <= until).map(d => ({ d: d.date, c: d.contributionCount }));
  if (days.some(d => d.c)) gh = { days, repos: v.repositories.totalCount, langs: top(cnt(v.repositories.nodes.map(r => r.primaryLanguage?.name ?? 'other'))) };
  else console.log('  GitHub: no contributions in this period, using prompts per day instead');
} catch (e) { console.log('  GitHub skipped (' + (e.code === 'ENOENT' ? 'gh CLI not installed' : 'run "gh auth login"') + '), using prompts per day instead'); }

let days = gh?.days;
if (!days) { const pd = cnt(p.map(localDay)); days = []; for (const d = new Date(start + 'T12:00'); localDay(d) <= until; d.setDate(d.getDate() + 1)) days.push({ d: localDay(d), c: pd[localDay(d)] ?? 0 }); }
let streak = { len: 0 }, run = 0;
days.forEach((x, i) => { run = x.c ? run + 1 : 0; if (run > streak.len) streak = { len: run, from: i - run + 1, to: i }; });

// the config is created once and then belongs to the user
early.sort((a, b) => a.t - b.t);
if (!fs.existsSync(CONFIG)) fs.writeFileSync(CONFIG, JSON.stringify({ quotes: early.slice(0, 3).map(q => ({ at: new Date(q.t).toISOString(), text: q.text })), callback: null, projects: null, archetype: null, outro: null }, null, 2) + '\n');
let cfg; try { cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8')); } catch (e) { fail(`${CONFIG} is not valid JSON: ${e.message}`); }
const quotes = (cfg.quotes ?? []).slice(0, 3);
if (quotes.some(q => !q?.text || Number.isNaN(Date.parse(q.at)))) fail('Every quote in wrapped.config.json needs "at" (ISO date) and "text".');

const tokens = sum(2) + sum(3) + sum(4) + sum(5), tokensFrom = m.map(x => x[0]).sort()[0] ?? null;
const data = { year, started, firstPrompt: p[0], source: gh ? 'github' : 'claude', days, total: days.reduce((a, x) => a + x.c, 0), active: days.filter(x => x.c).length,
  record: days.reduce((b, x, i) => x.c > days[b].c ? i : b, 0), streak, repos: gh?.repos ?? [...J.values()].filter(inYear).length, langs: gh?.langs ?? [],
  tools: top(cnt([...T.values()].filter(x => inYear(x[0])).map(x => x[1]))).slice(0, 4).map(x => x[0]),
  prompts: p.length, hours, tokens, cachePct: tokens ? Math.round(100 * sum(4) / tokens) : 0, tokensFrom,
  quotes, callback: cfg.callback ?? null, projects: cfg.projects ?? null, archetype: cfg.archetype ?? null, outro: cfg.outro ?? null };
fs.writeFileSync(VIDEO_JSON, JSON.stringify(data));
const n = x => x.toLocaleString('en-US');
console.log(`  ${start} to ${until}: ${n(data.prompts)} prompts, ${n(tokens)} tokens, ${n(data.total)} ${gh ? 'contributions' : 'prompts in the city'}, streak ${streak.len}, ${data.repos} ${gh ? 'repos' : 'projects'}`);
