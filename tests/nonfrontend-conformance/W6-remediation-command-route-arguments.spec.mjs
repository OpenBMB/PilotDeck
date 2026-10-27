import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { isPathInsideOrEqual } from '../../ui/server/utils/pathSafety.js';

const express = createRequire(path.resolve('ui/package.json'))('express');
async function fixture(t, content) {
  const reads = []; const source = readFileSync('ui/server/routes/commands.js', 'utf8');
  const start = source.indexOf("router.post('/execute',"); const end = source.indexOf('\nexport default', start);
  assert.ok(start >= 0 && end > start);
  const router = express.Router();
  vm.runInNewContext(source.slice(start, end), { router, path, process: { env: {} },
    builtInHandlers: {}, BUNDLED_SKILL_STUBS: [], isPathInsideOrEqual,
    resolvePilotHome: () => '/fixture/home/.pilotdeck', logUiServerCatch() {}, console: { error() {} },
    fs: { async realpath(file) { return file; }, async readFile(file) { reads.push(file); return content; } }, parseFrontmatter: value => ({ data: {}, content: value }),
  });
  const app = express(); app.use(express.json()); app.use('/commands', router);
  const server = await new Promise(resolve => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  return { reads, async run(args, extra = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/commands/execute`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ commandName: '/custom', commandPath: '/fixture/home/.pilotdeck/commands/custom.md', args, ...extra }) });
    return { status: response.status, body: await response.json() };
  } };
}

test('Custom command route inserts replacement metacharacters literally', async t => {
  const f = await fixture(t, 'all=<$ARGUMENTS> first=<$1>'); const arg = "$& $$ $` $'";
  const response = await f.run([arg]);
  assert.equal(response.status, 200); assert.equal(response.body.content, `all=<${arg}> first=<${arg}>`);
  assert.equal(f.reads.length, 1);
});

test('Custom command route does not expand placeholders inserted by another argument', async t => {
  const f = await fixture(t, 'all=<$ARGUMENTS> first=<$1> second=<$2>');
  const response = await f.run(['literal $2 $ARGUMENTS', 'tail $1']);
  assert.equal(response.body.content, 'all=<literal $2 $ARGUMENTS tail $1> first=<literal $2 $ARGUMENTS> second=<tail $1>');
});

test('Custom command route preserves repeated, multidigit, absent and word-boundary behavior', async t => {
  const f = await fixture(t, '$1|$1|$10|$11|$1suffix|$ARGUMENTS');
  const args = Array.from({ length: 10 }, (_, index) => `v${index + 1}`);
  const response = await f.run(args);
  assert.equal(response.body.content, `v1|v1|v10|$11|$1suffix|${args.join(' ')}`);
});

test('Custom command route retains empty/default argument behavior and metadata flags', async t => {
  const f = await fixture(t, '$ARGUMENTS $1 @file !command');
  for (const args of [[], undefined]) {
    const response = await f.run(args); assert.equal(response.status, 200);
    assert.equal(response.body.content, ' $1 @file !command');
    assert.equal(response.body.hasFileIncludes, true); assert.equal(response.body.hasBashCommands, true);
  }
});

test('Custom command route refuses unselected path before any file read', async t => {
  const f = await fixture(t, 'content');
  const response = await f.run(['text'], { commandPath: '/fixture/unselected/custom.md' });
  assert.equal(response.status, 403); assert.deepEqual(f.reads, []);
});
