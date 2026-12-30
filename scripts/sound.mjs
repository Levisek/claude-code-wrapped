// Synthesised soundtrack (no samples, free to post anywhere). Tempo and scene times come from video/index.html.
//   node scripts/sound.mjs <en|cs>  -> out/soundtrack-<lang>.wav
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { VIDEO, OUT, VIDEO_JSON, fail } from './env.mjs';
const lang = process.argv[2] ?? 'en', D = JSON.parse(fs.readFileSync(VIDEO_JSON, 'utf8')), len = q => q ? (q[lang] ?? q.en ?? q).length + 2 : 0;
const src = fs.readFileSync(path.join(VIDEO, 'index.html'), 'utf8'), m = src.match(/const BPM=(\d+), BARS=\[([\d,]+)\]/), B = 60 / +m[1], BAR = 4 * B, S = m[2].split(',').map(x => x * BAR), END = S.pop();
const R = 48000, n = Math.round(END * R), L = new Float32Array(n), Q = new Float32Array(n), f = k => 440 * 2 ** ((k - 69) / 12);
let seed = 1; const noise = () => (seed = seed * 16807 % 2147483647) / 1073741824 - 1;
const ev = (t, d, g, fn, pan = 0) => { const a = Math.round(t * R), z = Math.min(n, a + d * R); for (let i = Math.max(0, a); i < z; i++) { const u = (i - a) / R, x = fn(u) * g * Math.min(1, u * 400) * Math.min(1, (d - u) * 60); L[i] += x * (1 - pan); Q[i] += x * (1 + pan); } };
const sin = (u, h) => Math.sin(6.28318 * h * u);
const kick = t => ev(t, .35, .55, u => Math.sin(6.28318 * (48 * u + 5.5 * (1 - Math.exp(-u * 28)))) * Math.exp(-u * 9));
const hat = (t, g = .06) => { let p = 0; ev(t, .07, g, u => { const x = noise(), y = x - p; p = x; return y * Math.exp(-u * 60); }, .25); };
const clap = t => { let p = 0; ev(t, .2, .16, u => { const x = noise(); p += (x - p) * .5; return (x - p) * Math.exp(-u * 22); }, -.1); };
const bass = (t, k, d = .22) => ev(t, d, .2, u => Math.tanh(2 * (sin(u, f(k)) + .3 * sin(u, 2 * f(k)))) * Math.exp(-u * 5));
const pluck = (t, k, g = .09, pan = 0) => { for (const [dt, a] of [[0, 1], [.75 * B, .35], [1.5 * B, .14]]) ev(t + dt, .45, g * a, u => (sin(u, f(k)) + .35 * sin(u, 2 * f(k)) * Math.exp(-u * 14) + .15 * sin(u, 3 * f(k)) * Math.exp(-u * 20)) * Math.exp(-u * 9), dt ? -pan : pan); };
const pad = (t, d, ks, g = .035) => ks.forEach((k, i) => ev(t, d, g, u => (sin(u, f(k)) + sin(u, f(k) * 1.004) + .25 * sin(u, 2 * f(k))) * Math.min(1, u * 1.5) * Math.min(1, (d - u) * 2), i % 2 ? .3 : -.3));
const click = t => ev(t, .025, .12, u => noise() * Math.exp(-u * 220) + .5 * sin(u, 1900) * Math.exp(-u * 160));
const rise = (t, d) => { let p = 0; ev(t, d, .13, u => { const k = u / d; p += (noise() - p) * (.02 + .5 * k * k); return p * k * k; }); };
const hit = t => { ev(t, 1.4, .3, u => sin(u, 55 - 10 * u) * Math.exp(-u * 3)); let p = 0; ev(t, .9, .1, u => { p += (noise() - p) * .4; return p * Math.exp(-u * 5); }); };
const CH = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 64, 67], [55, 59, 62, 69]], ARP = [0, 2, 1, 3, 2, 1, 3, 2];
const typing = (t, c) => { for (let i = 0; i < c; i++) if (i % 2 === 0) click(t + i / 30); };
// intro and the callback: just typing and a pad
pad(0, 3 * BAR + .5, CH[0]); pad(3 * BAR, S[1] - 3 * BAR, CH[1]); [.9, 3.3, 5.8].forEach((t, i) => typing(t, len(D.quotes[i]?.text))); rise(S[1] - 1.5, 1.5);
typing(S[6] + .7, len(D.callback ?? D.quotes[1]?.text ?? D.quotes[0]?.text)); pad(S[6], S[7] - S[6], CH[0], .02); rise(S[7] - 1, 1);
pad(S[4], S[5] - S[4], CH[3]); rise(S[4] + 1, S[5] - S[4] - 1); for (let b = S[4]; b < S[5] - .01; b += B) hat(b, .05);
// full sections
const groove = (a, b, full) => { for (let i = 0, t = a; t < b - .01; t = a + ++i * B / 2) { const c = CH[Math.floor(i / 8) % 4], bt = i % 2 === 0;
  if (full ? bt : i % 4 === 0) kick(t); if (full && !bt) hat(t); if (full && i % 4 === 2) clap(t); if (full ? !bt || i % 8 === 0 : i % 4 === 0) bass(t, c[0] - 12 - (c[0] > 55 ? 12 : 0));
  pluck(t, c[ARP[i % 8]] + 12, full ? .075 : .06, i % 2 ? .35 : -.35); if (i % 8 === 0) pad(t, Math.min(BAR + .1, b - t), c, .024); } };
groove(S[1], S[4], true); groove(S[5], S[6], true); groove(S[7], S[9], true); groove(S[9], S[10], false); groove(S[10], END - 2 * BAR, true);
S.slice(1).forEach(hit); hit(END - 2 * BAR); pad(END - 2 * BAR, 2 * BAR, CH[0], .05);
let mx = 0; for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i] * 1.3); Q[i] = Math.tanh(Q[i] * 1.3); mx = Math.max(mx, Math.abs(L[i]), Math.abs(Q[i])); }
const b = Buffer.alloc(44 + n * 4); b.write('RIFF'); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(L[i] / mx * 29000), 44 + i * 4); b.writeInt16LE(Math.round(Q[i] / mx * 29000), 46 + i * 4); }
const raw = path.join(OUT, `.raw-${lang}.wav`); fs.writeFileSync(raw, b);
const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', path.join(OUT, `soundtrack-${lang}.wav`)], { stdio: 'inherit' });
fs.unlinkSync(raw); if (ff.status) fail('ffmpeg could not write the soundtrack.');
