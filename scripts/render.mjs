// node scripts/render.mjs <en|cs> [--fast] [--stills t1,t2,...] [--preview]   -> out/
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawn } from 'node:child_process';
import { VIDEO, OUT, VIDEO_JSON, SUFFIX, fail } from './env.mjs'; import { findChrome } from './chrome.mjs';
const lang = process.argv[2] ?? 'en', si = process.argv.indexOf('--stills'), stills = si > 0 ? process.argv[si + 1].split(',').map(Number) : null;
const FPS = 30, WORKERS = Math.min(4, Math.max(1, os.cpus().length >> 1)), SUB = process.argv.includes('--fast') ? 1 : 10, preview = process.argv.includes('--preview');
if (!fs.existsSync(VIDEO_JSON)) fail('No data yet. Run "node wrapped.mjs" first.');
const out = n => path.join(OUT, n), MIME = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname, f = p === '/data/video.json' ? VIDEO_JSON : path.join(VIDEO, p === '/' ? 'index.html' : decodeURIComponent(p));
  if (f !== VIDEO_JSON && !f.startsWith(VIDEO + path.sep)) { r.writeHead(403).end(); return; }
  fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream' }); r.end(b); });
}).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r));
if (preview) { console.log(`Preview: http://127.0.0.1:${srv.address().port}/?lang=${lang}   (Ctrl+C to stop)`); await new Promise(() => {}); }
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-chrome-'));
const ch = spawn(findChrome(), ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--hide-scrollbars', '--force-color-profile=srgb', '--enable-unsafe-swiftshader', ...(process.platform === 'linux' && process.getuid() === 0 ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const ws = await new Promise((ok, no) => { let s = ''; ch.stderr.on('data', d => { const m = (s += d).match(/ws:\/\/\S+/); if (m) ok(m[0]); }); ch.once('exit', () => no(new Error('Chrome exited: ' + s))); });
const sock = new WebSocket(ws); await new Promise(r => sock.onopen = r);
let id = 0; const wait = new Map();
sock.onmessage = e => { const m = JSON.parse(e.data), p = wait.get(m.id); if (m.method === 'Runtime.exceptionThrown') console.error('page error:', m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); if (p) { wait.delete(m.id); m.error ? p[1](new Error(m.error.message)) : p[0](m.result); } };
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { wait.set(++id, [ok, no]); sock.send(JSON.stringify({ id, method, params, sessionId })); });
const page = async () => { const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true }), { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false }, s);
  await send('Runtime.enable', {}, s);
  await send('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/?render=${SUB}&lang=${lang}` }, s);
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true }, s); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  for (let i = 0; !(await ev('window.READY===true')); i++) { if (i > 600) throw new Error('the page did not load'); await new Promise(r => setTimeout(r, 100)); }
  return { ev, shot: async (t, format) => { await ev(`seek(${t})`); return Buffer.from((await send('Page.captureScreenshot', { format, quality: format === 'jpeg' ? 95 : undefined }, s)).data, 'base64'); } }; };
const ff = (a, stdin) => { const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: [stdin ? 'pipe' : 'ignore', 'inherit', 'inherit'] }); p.done = new Promise((ok, no) => p.on('close', c => c ? no(new Error('ffmpeg ' + c)) : ok())); return p; };
try {
  const over = new Map(), check = async (p, t) => (await p.ev('overflow()')).forEach(([x, r]) => over.set(x, [t, r]));
  if (stills) { const p = await page(); for (const [i, t] of stills.entries()) { fs.writeFileSync(out(`still${SUFFIX}-${lang}-${String(i).padStart(2, '0')}.png`), await p.shot(t, 'png')); await check(p, t); } }
  else {
    const dur = await (await page()).ev('DURATION'), total = Math.round(dur * FPS), per = Math.ceil(total / WORKERS), t0 = Date.now(); let done = 0; console.log(`Rendering ${total} frames…`);
    const parts = await Promise.all(Array.from({ length: WORKERS }, async (_, w) => { const p = await page(), f = out(`.${lang}-${w}.mp4`);
      const e = ff(['-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', FPS, '-i', '-', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', f], true);
      for (let n = w * per; n < Math.min(total, (w + 1) * per); n++) { if (!e.stdin.write(await p.shot(n / FPS, 'jpeg'))) await new Promise(r => e.stdin.once('drain', r)); if (n % 5 === 0) await check(p, n / FPS); if (++done % 30 === 0 && process.stdout.isTTY) process.stdout.write(`\rRendering ${lang}: ${Math.round(100 * done / total)} %`); }
      e.stdin.end(); await e.done; return f; }));
    const list = out(`.${lang}.txt`), name = `claude-code-wrapped${SUFFIX}-${lang}`; fs.writeFileSync(list, parts.map(f => `file '${path.basename(f)}'`).join('\n'));
    await ff(['-f', 'concat', '-safe', '0', '-i', list, '-i', out(`soundtrack-${lang}.wav`), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', out(name + '.mp4')]).done;
    [...parts, list].forEach(f => fs.unlinkSync(f)); fs.writeFileSync(out(name + '-card.png'), await (await page()).shot(dur - 1, 'png'));
    process.stdout.write('\n'); console.log(`✔ ${out(name + '.mp4')}   (${((Date.now() - t0) / 1000).toFixed(0)} s)\n✔ ${out(name + '-card.png')}`);
  }
  if (process.env.WRAPPED_DEBUG) console.log('readability:', await (await page()).ev('readability()'));
  if (over.size) console.log('Text running past the safe area:', [...over]);
} finally { await send('Browser.close').catch(() => {}); srv.close(); srv.closeAllConnections(); if (ch.exitCode === null) await new Promise(r => ch.once('exit', r)); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); }
process.exit(0);
