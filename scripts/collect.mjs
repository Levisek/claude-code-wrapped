// Reads Claude Code transcripts (read-only) and stores metadata: timestamps, token counts, tool names.
// The only text kept is the first three prompts of each year, shortened and masked, for the opening scene.
// Self-contained on purpose: copy this one file to another computer and run it there.
//   node collect.mjs <output.json> [claude-folder ...]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import crypto from 'node:crypto';

const [out, ...given] = process.argv.slice(2);
if (!out) { console.error('node collect.mjs <output.json> [claude-folder ...]'); process.exit(1); }
const home = os.homedir(), has = d => fs.existsSync(path.join(d, 'projects')) || fs.existsSync(path.join(d, 'history.jsonl'));
// every ~/.claude* profile, plus CLAUDE_CONFIG_DIR and the XDG location
const auto = () => [process.env.CLAUDE_CONFIG_DIR, path.join(home, '.config', 'claude'), ...fs.readdirSync(home).filter(n => n.startsWith('.claude')).map(n => path.join(home, n))].filter(d => d && has(d));
const roots = [...new Set((given.length ? given : auto()).map(d => fs.existsSync(d) ? fs.realpathSync(d) : d))];
if (!roots.length) { console.error('No Claude Code folder found (looked for ~/.claude). Pass it with --claude-dir <folder>.'); process.exit(1); }

const h = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const msgs = new Map(), tools = new Map(), prompts = new Map(), projects = new Map(), errors = [], early = {};
let files = 0;

const norm = s => s.replace(/\s+/g, ' ').trim().slice(0, 200);
const clean = s => {
  s = s.replace(/\[(Pasted text|Image)[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/\S+@\S+|\b\w+:\/\/\S+|(?:[A-Za-z]:|~|\.{0,2})?[\\/][^\s\\/]+[\\/]\S*|[\w+/=-]{24,}/g, '•••');
  return s.length <= 40 ? s : s.slice(0, 40).replace(/\s+\S*$/, '') + '…';
};
const prompt = (t, text, project) => {
  const id = h(t + text); prompts.set(id, [t, text.length]);
  if (project) projects.set(h(project), Math.max(t, projects.get(h(project)) ?? 0));
  if (/^[/!#]/.test(text)) return; // slash commands and shell lines make poor quotes
  const y = new Date(t).getFullYear(), a = early[y] ??= [];
  if (a.length < 3 || t < a[2].t) { const text2 = clean(text); if (text2.length < 3 || a.some(q => q.t === t)) return; a.push({ t, text: text2 }); a.sort((x, z) => x.t - z.t); a.length = Math.min(3, a.length); }
};

function* walk(d) {
  let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { errors.push(e.code + ' ' + path.basename(d)); return; }
  for (const e of es) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile() && e.name.endsWith('.jsonl')) yield p;
  }
}

for (const root of roots) {
  // history.jsonl holds every prompt typed in the terminal and is not cleaned up like transcripts are
  const typed = [], seen = []; // prompts from history.jsonl / from transcripts
  try {
    for (const l of fs.readFileSync(path.join(root, 'history.jsonl'), 'utf8').split('\n')) {
      let j; try { j = JSON.parse(l); } catch { continue; }
      if (j.timestamp) { const t = +new Date(j.timestamp); prompt(t, j.display ?? '', j.project); typed.push([t, norm(j.display ?? ''), j.sessionId]); }
    }
  } catch (e) { if (e.code !== 'ENOENT') errors.push(e.code + ' history.jsonl'); }
  const queue = [...walk(path.join(root, 'projects'))];
  const worker = async () => { for (let f; (f = queue.pop());) {
    files++;
    try {
      for await (const line of readline.createInterface({ input: fs.createReadStream(f), crlfDelay: Infinity })) {
        let j; try { j = JSON.parse(line); } catch { continue; }
        if (!j.timestamp) continue;
        // the desktop app, IDEs and other front ends write prompts only to transcripts.
        // Skipped: tool results, compaction summaries, system notices, subagents, headless "claude -p" runs
        if (j.type === 'user' && !j.isMeta && !j.isSidechain && !j.isCompactSummary && j.promptSource !== 'system' && j.entrypoint !== 'sdk-cli') {
          const c = j.message?.content, text = typeof c === 'string' ? c : Array.isArray(c) && !c.some(x => x.type === 'tool_result') ? c.filter(x => x.type === 'text').map(x => x.text).join(' ') : '';
          if (text && !/^\s*<|^\[Request interrupted/.test(text)) seen.push([Date.parse(j.timestamp), text, j.sessionId, j.cwd]);
        }
        if (j.type !== 'assistant' || !j.message?.id || j.message.model === '<synthetic>') continue;
        const m = j.message, u = m.usage ?? {}, id = h(m.id);
        for (const c of Array.isArray(m.content) ? m.content : [])
          if (c.type === 'tool_use') tools.set(h(c.id), [j.timestamp, c.name.startsWith('mcp__') ? 'MCP' : c.name]);
        // one message spans several lines and its usage grows along the way, so keep the maximum
        const n = [u.input_tokens, u.output_tokens, u.cache_read_input_tokens, u.cache_creation_input_tokens].map(x => x ?? 0);
        const o = msgs.get(id);
        if (!o) msgs.set(id, [j.timestamp, m.model, ...n]);
        else n.forEach((x, i) => { o[i + 2] = Math.max(o[i + 2], x); });
      }
    } catch (e) { errors.push((e.code ?? e.message) + ' ' + path.basename(f)); }
  } };
  await Promise.all(Array.from({ length: 8 }, worker));
  // a terminal prompt is in both places: same text within a minute, or same session within 3 s (pasted text differs)
  typed.sort((a, b) => a[0] - b[0]);
  for (const [t, text, sid, cwd] of seen) {
    let lo = 0, hi = typed.length; while (lo < hi) { const mid = (lo + hi) >> 1; typed[mid][0] < t - 6e4 ? lo = mid + 1 : hi = mid; }
    let dup = false; for (const n = norm(text); lo < typed.length && typed[lo][0] <= t + 6e4 && !dup; lo++) dup = typed[lo][1] === n || (sid && typed[lo][2] === sid && Math.abs(typed[lo][0] - t) < 3000);
    if (!dup) prompt(t, text, cwd);
  }
}
fs.writeFileSync(out, JSON.stringify({ files, msgs: [...msgs], tools: [...tools], prompts: [...prompts], projects: [...projects], early, errors }));
console.log(`  ${roots.length} Claude folder(s), ${files} transcripts, ${prompts.size} prompts, ${msgs.size} replies${errors.length ? `, ${errors.length} unreadable` : ''}`);
