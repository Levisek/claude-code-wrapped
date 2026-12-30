// Shared paths. Inside a clone everything lands in the repo (data/ and out/ are git-ignored);
// when started through npx it goes to ./claude-code-wrapped in the current folder.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const inNpx = ROOT.split(path.sep).includes('node_modules');
export const WORK = process.env.WRAPPED_DIR ?? (inNpx ? path.resolve('claude-code-wrapped') : ROOT);
export const DATA = path.join(WORK, 'data'), OUT = path.join(WORK, 'out'), MACHINES = path.join(DATA, 'machines');
export const CONFIG = path.join(WORK, 'wrapped.config.json'), VIDEO = path.join(ROOT, 'video');
export const DEMO = !!process.env.WRAPPED_DEMO;
export const VIDEO_JSON = DEMO ? path.join(ROOT, 'demo', 'video.json') : path.join(DATA, 'video.json');
export const SUFFIX = DEMO ? '-demo' : '';
for (const d of [MACHINES, OUT]) fs.mkdirSync(d, { recursive: true });
export const fail = m => { console.error('\n✖ ' + m + '\n'); process.exit(1); };
export const localDay = t => { const d = new Date(t); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
