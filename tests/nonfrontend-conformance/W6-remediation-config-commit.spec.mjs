import assert from 'node:assert/strict';
import fs from 'node:fs';
import { promises as nativeFs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(path.resolve('ui/package.json'));
const { parse: parseYaml, parseDocument } = require('yaml');
const file = 'ui/server/services/pilotdeckConfig.js';
const ast = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = new Set(['withPilotDeckConfigWrite', 'configFileError', 'sleep', 'clone', 'isRecord',
  'readStablePilotDeckConfigFile', 'detectYamlIndent', 'valueAtPath', 'prepareYamlPathParents',
  'resolveConfigWritePath', 'atomicWritePilotDeckYaml', 'updatePilotDeckConfig']);
const selected = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.has(node.name?.text));
assert.equal(selected.length, names.size);
const compiled = 'let configWriteQueue = Promise.resolve();\nconst DEFAULT_CONFIG_SETTLE_MS = 250;\nconst DEFAULT_CONFIG_WRITE_ATTEMPTS = 3;\n'
  + selected.map(node => node.getText(ast).replace(/^export /, '')).join('\n');
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };

async function fixture(t, { renameFailure } = {}) {
  assert.ok(process.env.W6_ARTIFACT_ROOT, 'W6 snapshot runner required');
  const root = await nativeFs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'config-commit-'));
  t.after(() => nativeFs.rm(root, { recursive: true, force: true }));
  const configPath = path.join(root, 'pilotdeck.yaml');
  await nativeFs.writeFile(configPath, '# original\ncount: 0\nexternal: initial\n');
  const io = { ...fs, renameSync(...args) { if (renameFailure !== undefined) throw renameFailure; return fs.renameSync(...args); } };
  const logs = [];
  const api = vm.runInNewContext(compiled + '\n({updatePilotDeckConfig,withPilotDeckConfigWrite,atomicWritePilotDeckYaml});', {
    fs: io, fsPromises: nativeFs, path, randomUUID, process: { pid: process.pid }, setTimeout,
    parseYaml, parseDocument, Error, TypeError,
    logUiServerCatch(_operation, error) { logs.push(error); },
    getPilotDeckConfigPath: () => configPath,
    // Revision algorithm/domain schema are separate owners; opaque equality only.
    configRevision: raw => String(raw),
    readPilotDeckConfigFile() { const raw = fs.readFileSync(configPath, 'utf8'); const config = parseYaml(raw); return { exists: true, raw, rawYaml: config, config, configPath }; },
    validatePilotDeckConfig: config => ({ valid: true, config }),
  });
  return { api, root, configPath, logs, read: async () => parseYaml(await nativeFs.readFile(configPath, 'utf8')) };
}

test('Config committed callback conflict never retries the already-published mutation', async t => {
  const f = await fixture(t); let mutations = 0, commits = 0;
  const failure = Object.assign(new Error('commit observer conflict'), { code: 'CONFIG_CONFLICT' });
  await assert.rejects(f.api.updatePilotDeckConfig(next => { mutations++; next.count++; }, {
    paths: [['count']], settleMs: 0, onWriteCommitted() { commits++; throw failure; },
  }), error => error === failure);
  assert.equal(mutations, 1); assert.equal(commits, 1);
  assert.equal((await f.read()).count, 1);
  assert.deepEqual(await nativeFs.readdir(f.root), ['pilotdeck.yaml']);
});

test('Config precommit external conflict retries against the latest document exactly once', async t => {
  const f = await fixture(t); let mutations = 0, before = 0, commits = 0;
  await f.api.updatePilotDeckConfig(next => { mutations++; next.count++; }, {
    paths: [['count']], settleMs: 0,
    async beforeWrite() { if (++before === 1) await nativeFs.writeFile(f.configPath, '# external\ncount: 10\nexternal: retained\n'); },
    onWriteCommitted() { commits++; },
  });
  assert.equal(mutations, 2); assert.equal(commits, 1);
  assert.deepEqual(await f.read(), { count: 11, external: 'retained' });
  assert.match(await nativeFs.readFile(f.configPath, 'utf8'), /# external/);
  assert.deepEqual(await nativeFs.readdir(f.root), ['pilotdeck.yaml']);
});

test('Config postcommit exact falsy and ordinary callback failures retain published bytes', async t => {
  for (const cause of [false, null, undefined, new Error('observer failed')]) {
    const f = await fixture(t); let mutations = 0;
    await assert.rejects(f.api.updatePilotDeckConfig(next => { mutations++; next.count++; }, {
      paths: [['count']], settleMs: 0, onWriteCommitted() { throw cause; },
    }), error => Object.is(error, cause));
    assert.equal(mutations, 1); assert.equal((await f.read()).count, 1);
    assert.deepEqual(await nativeFs.readdir(f.root), ['pilotdeck.yaml']);
  }
});

test('Config rename failure preserves old bytes and never invokes commit observer', async t => {
  const failure = new Error('rename failed'), f = await fixture(t, { renameFailure: failure });
  const original = await nativeFs.readFile(f.configPath, 'utf8'); let commits = 0;
  await assert.rejects(f.api.updatePilotDeckConfig(next => { next.count++; }, {
    paths: [['count']], settleMs: 0, onWriteCommitted() { commits++; },
  }), error => error === failure);
  assert.equal(await nativeFs.readFile(f.configPath, 'utf8'), original); assert.equal(commits, 0);
  assert.deepEqual(await nativeFs.readdir(f.root), ['pilotdeck.yaml']);
});

test('Config original local queue serializes a failed operation and admits its successor once', async t => {
  const f = await fixture(t), gate = deferred(), order = [], failure = new Error('first failed');
  const first = f.api.withPilotDeckConfigWrite(async () => { order.push('first'); await gate.promise; throw failure; });
  const rejected = assert.rejects(first, error => error === failure);
  const second = f.api.withPilotDeckConfigWrite(() => { order.push('second'); return 'retained'; });
  await new Promise(resolve => setImmediate(resolve)); assert.deepEqual(order, ['first']);
  gate.resolve(); await rejected; assert.equal(await second, 'retained');
  assert.deepEqual(order, ['first', 'second']);
});

test('Config concurrent updates read inside the queue and preserve both committed changes', async t => {
  const f = await fixture(t), gate = deferred(), entered = deferred(), order = [];
  const first = f.api.updatePilotDeckConfig(next => { order.push('first'); next.count++; }, {
    paths: [['count']], settleMs: 0, beforeWrite: async () => { entered.resolve(); await gate.promise; },
  });
  await entered.promise;
  const second = f.api.updatePilotDeckConfig(next => { order.push('second'); next.external = 'second'; }, {
    paths: [['external']], settleMs: 0,
  });
  await new Promise(resolve => setImmediate(resolve)); assert.deepEqual(order, ['first']);
  gate.resolve(); await first; await second;
  assert.deepEqual(order, ['first', 'second']);
  assert.deepEqual(await f.read(), { count: 1, external: 'second' });
});

test('Config repeated precommit conflicts remain bounded and never invoke commit observer', async t => {
  const f = await fixture(t); let mutations = 0, before = 0, commits = 0;
  await assert.rejects(f.api.updatePilotDeckConfig(next => { mutations++; next.count++; }, {
    paths: [['count']], settleMs: 0, maxAttempts: 2,
    async beforeWrite() { await nativeFs.writeFile(f.configPath, `count: ${++before * 10}\nexternal: retained\n`); },
    onWriteCommitted() { commits++; },
  }), error => error.code === 'CONFIG_CONFLICT');
  assert.equal(mutations, 2); assert.equal(before, 2); assert.equal(commits, 0);
  assert.equal((await f.read()).count, 20);
  assert.deepEqual(await nativeFs.readdir(f.root), ['pilotdeck.yaml']);
});
