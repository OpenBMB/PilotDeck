import assert from 'node:assert/strict';
import { readFileSync, promises as fs } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { isPathInsideOrEqual } from '../../ui/server/utils/pathSafety.js';

const express = createRequire(path.resolve('ui/package.json'))('express');
async function fixture(t, { linkedHome = false } = {}) {
  const root = await fs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'command-load-'));
  const home = path.join(root, 'home'), actualHome = linkedHome ? path.join(root, 'selected-home') : home;
  const projectCommands = path.join(root, 'project', '.pilotdeck', 'commands');
  await fs.mkdir(actualHome); if (linkedHome) await fs.symlink(actualHome, home);
  await fs.mkdir(projectCommands, { recursive: true });
  await fs.writeFile(path.join(actualHome, 'local.md'), 'home content');
  await fs.writeFile(path.join(root, 'outside.md'), 'outside content');
  await fs.writeFile(path.join(projectCommands, 'local.md'), 'project content');
  await fs.symlink(path.join(actualHome, 'local.md'), path.join(actualHome, 'internal.md'));
  await fs.symlink(path.join(root, 'outside.md'), path.join(actualHome, 'external.md'));
  await fs.symlink(path.join(root, 'outside.md'), path.join(projectCommands, 'external.md'));
  const sibling = path.join(root, 'home-other'); await fs.mkdir(sibling);
  await fs.writeFile(path.join(sibling, 'local.md'), 'sibling content');
  const falseCommands = path.join(root, 'other.pilotdeck', 'commands'); await fs.mkdir(falseCommands, { recursive: true });
  await fs.writeFile(path.join(falseCommands, 'local.md'), 'false segment');
  const source = readFileSync('ui/server/routes/commands.js', 'utf8');
  const start = source.indexOf("router.post('/load',"), end = source.indexOf("router.post('/execute',", start);
  const router = express.Router(), reads = [];
  vm.runInNewContext(source.slice(start, end), { router, path, os: { homedir: () => home }, isPathInsideOrEqual,
    logUiServerCatch() {}, console: { error() {} }, fs: { ...fs, async readFile(file, encoding) { reads.push(file); return fs.readFile(file, encoding); } },
    parseFrontmatter: value => ({ data: { original: true }, content: value }),
  });
  const app = express(); app.use(express.json()); app.use('/commands', router);
  const server = await new Promise(resolve => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  t.after(async () => { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); await fs.rm(root, { recursive: true, force: true }); });
  return { root, home, projectCommands, sibling, falseCommands, reads, async load(commandPath) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/commands/load`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ commandPath }) });
    return { status: response.status, body: await response.json() };
  } };
}

test('Command load refuses sibling home prefix before reading', async t => {
  const f = await fixture(t); assert.equal((await f.load(path.join(f.sibling, 'local.md'))).status, 403); assert.deepEqual(f.reads, []);
});
test('Command load requires actual pilotdeck directory segment', async t => {
  const f = await fixture(t); assert.equal((await f.load(path.join(f.falseCommands, 'local.md'))).status, 403); assert.deepEqual(f.reads, []);
});
for (const location of ['home', 'projectCommands']) test(`Command load refuses external symlink from ${location}`, async t => {
  const f = await fixture(t); assert.equal((await f.load(path.join(f[location], 'external.md'))).status, 403); assert.deepEqual(f.reads, []);
});
test('Command load retains original home compatibility and exact response identity', async t => {
  for (const linkedHome of [false, true]) {
    const f = await fixture(t, { linkedHome }); const file = path.join(f.home, 'internal.md'); const response = await f.load(file);
    assert.equal(response.status, 200); assert.equal(response.body.path, file); assert.equal(response.body.content, 'home content'); assert.deepEqual(response.body.metadata, { original: true });
  }
});
test('Command load retains project command directory and missing404/input400', async t => {
  const f = await fixture(t);
  assert.equal((await f.load(path.join(f.projectCommands, 'local.md'))).body.content, 'project content');
  assert.equal((await f.load(path.join(f.projectCommands, 'missing.md'))).status, 404);
  assert.equal((await f.load(undefined)).status, 400);
});
