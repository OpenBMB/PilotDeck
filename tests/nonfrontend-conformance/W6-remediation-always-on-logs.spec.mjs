import assert from 'node:assert/strict';
import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const artifactRoot = process.env.W6_ARTIFACT_ROOT;
assert.ok(artifactRoot, 'W6 snapshot runner required');
const file = 'ui/server/services/always-on-run-logs.js';
const source = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
function load(root, io = fs) {
  const exports = {};
  vm.runInNewContext(source, { exports, require(id) {
    if (id === 'node:fs') return { promises: io };
    if (id === 'node:path') return path;
    if (id === './always-on-paths.js') return { getAlwaysOnRoot: () => root };
    throw new Error('Unexpected dependency: ' + id);
  } }, { filename: file });
  return exports;
}
async function fixture(t) {
  const root = await fs.mkdtemp(path.join(artifactRoot, 'always-on-logs-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return { root, logs: load(root) };
}

test('Original run log concurrent native appends retain every admitted line and separate runs', async t => {
  const { root, logs } = await fixture(t);
  await Promise.all(Array.from({ length: 40 }, (_, i) => logs.appendAlwaysOnRunLog('/controlled-project', ' run:one ', [`line-${i}`, '', null])));
  await logs.appendAlwaysOnRunLog('/controlled-project', 'other', 'separate');
  const actual = (await fs.readFile(path.join(root, 'runs/run:one.log'), 'utf8')).trim().split('\n');
  assert.equal(actual.length, 40);
  assert.deepEqual(actual.sort(), Array.from({ length: 40 }, (_, i) => `line-${i}`).sort());
  assert.equal(await fs.readFile(path.join(root, 'runs/other.log'), 'utf8'), 'separate\n');
});

test('Original event concurrent native appends retain parseable records and selected run identity', async t => {
  const { root, logs } = await fixture(t);
  await Promise.all(Array.from({ length: 40 }, (_, index) => logs.appendAlwaysOnRunLogEvent('/controlled-project', '../event', {
    index, timestamp: 'fixture-time', runId: 'forged', text: 'a\nb',
  })));
  const rows = (await fs.readFile(path.join(root, 'runs/..-event.events.jsonl'), 'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(rows.length, 40);
  assert.deepEqual(rows.map(row => row.index).sort((a, b) => a - b), Array.from({ length: 40 }, (_, i) => i));
  for (const row of rows) assert.deepEqual({ runId: row.runId, timestamp: row.timestamp, text: row.text }, {
    runId: '../event', timestamp: 'fixture-time', text: 'a\nb',
  });
  assert.deepEqual(await fs.readdir(root), ['runs']);
});

test('Original empty log performs no IO and formatter keeps one line', async () => {
  const logs = load('/controlled-root', { mkdir() { assert.fail('empty log mkdir'); }, appendFile() { assert.fail('empty log append'); } });
  await logs.appendAlwaysOnRunLog('/project', 'run', ['', null, undefined]);
  assert.equal(logs.formatAlwaysOnPlanLogLine({ timestamp: 't', level: 'warn', runId: 'r', planId: 'p', phase: 'done', message: ' a\n b\t"c" ' }),
    '[AlwaysOnPlanRun] ts=t level=warn runId=r planId=p phase=done message="a b \\"c\\""');
});

test('Original mkdir and append failures retain exact cause without retry', async () => {
  for (const stage of ['mkdir', 'appendFile']) {
    for (const operation of ['appendAlwaysOnRunLog', 'appendAlwaysOnRunLogEvent']) {
      const failure = new Error(stage); const calls = [];
      const logs = load('/controlled-root', Object.fromEntries(['mkdir', 'appendFile'].map(name => [name, async () => {
        calls.push(name); if (name === stage) throw failure;
      }])));
      await assert.rejects(logs[operation]('/project', 'run', operation.endsWith('Event') ? { event: 1 } : 'line'), error => error === failure);
      assert.deepEqual(calls, stage === 'mkdir' ? ['mkdir'] : ['mkdir', 'appendFile']);
    }
  }
});
