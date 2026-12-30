import fs from 'node:fs'; import path from 'node:path';
import { fail } from './env.mjs';
export function findChrome() {
  const { env, platform } = process, c = [];
  if (env.CHROME_PATH) { if (!fs.existsSync(env.CHROME_PATH)) fail('CHROME_PATH points to a file that does not exist.'); return env.CHROME_PATH; }
  if (platform === 'darwin') for (const n of ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser']) for (const r of ['', env.HOME]) c.push(`${r}/Applications/${n}.app/Contents/MacOS/${n}`);
  else if (platform === 'win32') for (const r of [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean)) c.push(path.join(r, 'Google/Chrome/Application/chrome.exe'), path.join(r, 'Microsoft/Edge/Application/msedge.exe'));
  else for (const d of (env.PATH ?? '').split(':')) for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) c.push(path.join(d, n));
  return c.find(f => fs.existsSync(f)) ?? fail('Chrome, Chromium or Edge not found. Set CHROME_PATH to the browser executable.');
}
