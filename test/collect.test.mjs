// node --test
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..');
test('counts terminal and app prompts once, skips noise, masks quotes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-test-')), t = Date.parse('2026-05-04T10:00:00Z'), iso = s => new Date(t + s * 1000).toISOString();
  try {
    fs.mkdirSync(path.join(dir, 'c', 'projects', 'p'), { recursive: true });
    const J = a => a.map(x => JSON.stringify(x)).join('\n'), u = (s, content, o = {}) => ({ type: 'user', timestamp: iso(s), sessionId: 's1', cwd: '/x', message: { content }, ...o });
    const reply = (s, out) => ({ type: 'assistant', timestamp: iso(s), sessionId: 's1', message: { id: 'm1', model: 'x', content: [{ type: 'tool_use', id: 't1', name: 'Bash' }], usage: { input_tokens: 5, output_tokens: out, cache_read_input_tokens: 100 } } });
    fs.writeFileSync(path.join(dir, 'c', 'history.jsonl'), J([
      { timestamp: t, display: 'mail me@example.com the file /srv/secret/a.txt', sessionId: 's1' },
      { timestamp: t + 100e3, display: 'look [Pasted text #1]', sessionId: 's1' }, { timestamp: t + 200e3, display: '/clear', sessionId: 's1' }]));
    fs.writeFileSync(path.join(dir, 'c', 'projects', 'p', 'a.jsonl'), J([
      u(20, 'mail me@example.com the file /srv/secret/a.txt'), u(101, 'look at this long paste'), // both already in history
      u(300, 'typed in the desktop app', { entrypoint: 'sdk-ts', promptSource: 'sdk' }), // new
      u(301, [{ type: 'tool_result' }]), u(302, '<command-name>/x'), u(303, 'summary', { isCompactSummary: true }), u(304, 'notice', { promptSource: 'system' }), u(305, 'sub', { isSidechain: true }), u(306, 'script', { entrypoint: 'sdk-cli' }),
      reply(310, 1), reply(311, 40)]));
    execFileSync(process.execPath, [path.join(root, 'scripts', 'collect.mjs'), path.join(dir, 'o.json'), path.join(dir, 'c')]);
    const raw = fs.readFileSync(path.join(dir, 'o.json'), 'utf8'), d = JSON.parse(raw);
    assert.equal(d.prompts.length, 4);
    assert.equal(d.msgs.length, 1); assert.deepEqual(d.msgs[0][1].slice(2), [5, 40, 100, 0]); assert.equal(d.tools.length, 1);
    assert.equal(d.early[2026].length, 3); assert.equal(d.early[2026][2].text, 'typed in the desktop app');
    assert.ok(!/example\.com|secret/.test(raw));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
