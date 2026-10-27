import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { promises as fs } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { isPathInsideOrEqual } from '../../ui/server/utils/pathSafety.js';

const express = createRequire(path.resolve('ui/package.json'))('express');
async function fixture(t, { linkedRoot = false } = {}) {
  const root = await fs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'command-route-path-'));
  const home = path.join(root, 'home'); const commands = path.join(home, 'commands'); const project = path.join(root, 'project');
  await fs.mkdir(home); await fs.mkdir(path.join(project, '.pilotdeck', 'commands'), { recursive: true });
  const stored = linkedRoot ? path.join(root, 'selected-command-root') : commands;
  await fs.mkdir(stored); if (linkedRoot) await fs.symlink(stored, commands);
  await fs.writeFile(path.join(stored, 'local.md'), 'local $1');
  await fs.writeFile(path.join(root, 'outside.md'), 'outside');
  await fs.symlink(path.join(root, 'outside.md'), path.join(stored, 'external.md'));
  await fs.symlink(path.join(stored, 'local.md'), path.join(stored, 'internal.md'));
  await fs.symlink(root, path.join(stored, 'external-dir'));
  await fs.writeFile(path.join(project, '.pilotdeck', 'commands', 'project.md'), 'project $1');
  const reads = [], source = readFileSync('ui/server/routes/commands.js', 'utf8');
  const start = source.indexOf("router.post('/execute',"); const end = source.indexOf('\nexport default', start);
  const router = express.Router();
  vm.runInNewContext(source.slice(start, end), { router, path, process: { env: {} },
    builtInHandlers: {}, BUNDLED_SKILL_STUBS: [], isPathInsideOrEqual,
    resolvePilotHome: () => home, logUiServerCatch() {}, console: { error() {} },
    fs: { ...fs, async readFile(file, encoding) { reads.push(file); return fs.readFile(file, encoding); } },
    parseFrontmatter: value => ({ data: {}, content: value }),
  });
  const app = express(); app.use(express.json()); app.use('/commands', router);
  const server = await new Promise(resolve => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  t.after(async () => { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); await fs.rm(root, { recursive: true, force: true }); });
  return { root, home, commands, project, reads, async run(file, context = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/commands/execute`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ commandName: '/custom', commandPath: file, args: ['argument'], context }) });
    return { status: response.status, body: await response.json() };
  } };
}

for (const relative of ['external.md', 'external-dir/outside.md']) test(`Custom command execute refuses external realpath ${relative}`, async t => {
  const f = await fixture(t); const response = await f.run(path.join(f.commands, relative));
  assert.equal(response.status, 403); assert.deepEqual(f.reads, []);
});

test('Custom command execute retains internal symlink and selected symlink root', async t => {
  for (const linkedRoot of [false, true]) {
    const f = await fixture(t, { linkedRoot });
    const response = await f.run(path.join(f.commands, 'internal.md'));
    assert.equal(response.status, 200); assert.equal(response.body.content, 'local argument');
  }
});

test('Custom command execute retains selected project and missing-file result', async t => {
  const f = await fixture(t);
  const selected = await f.run(path.join(f.project, '.pilotdeck', 'commands', 'project.md'), { projectPath: f.project });
  assert.equal(selected.status, 200); assert.equal(selected.body.content, 'project argument');
  f.reads.length = 0;
  const missing = await f.run(path.join(f.commands, 'missing.md'));
  assert.equal(missing.status, 404);
});

test('Custom command execute lexical prefix refusal acquires no file read', async t => {
  const f = await fixture(t); const response = await f.run(path.join(f.home, 'commands-other', 'file.md'));
  assert.equal(response.status, 403); assert.deepEqual(f.reads, []);
});
