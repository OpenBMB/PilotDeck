import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/companionState.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const api = {};
new Function('exports', outputText)(api);

test('Pico is opt-in and ignores malformed coordinates', () => {
  assert.deepEqual(api.preferences({ enabled: 'yes', position: { x: NaN, y: 120 } }), { enabled: false, mini: false });
  const saved = { enabled: true, mini: true, position: { x: -100, y: 800 } };
  assert.deepEqual(api.preferences(saved), saved);
});

test('snap to a secondary display edge and fit panels after display removal', () => {
  const left = { x: -1440, y: 50, width: 1440, height: 850 };
  const dropped = api.droppedPosition(left, { x: -1430, y: 684, width: 176, height: 212 });
  assert.deepEqual(dropped, { x: -1352, y: 900 });
  assert.deepEqual(api.companionBounds(left, dropped, 'home', true), { x: -1440, y: 846, width: 176, height: 54 });
  assert.deepEqual(api.companionBounds(left, dropped, 'activity', false), { x: -1440, y: 596, width: 320, height: 304 });
  const primary = { x: 0, y: 25, width: 1024, height: 700 };
  assert.deepEqual(api.companionBounds(primary, dropped, 'compose', false), { x: 0, y: 531, width: 320, height: 194 });
});

test('only a bounded title, session identity and valid state reach the companion', () => {
  const task = { sessionId: 's1', title: 'a'.repeat(200), status: 'running', preview: 'private' };
  assert.deepEqual(api.normalizeActivity({ scope: 'test', connected: true, tasks: [task] }), {
    scope: 'test', connected: true, tasks: [{ sessionId: 's1', title: 'a'.repeat(80), status: 'running' }],
  });
  assert.throws(() => api.normalizeActivity({ scope: 'test', tasks: [{ ...task, status: 'unknown' }] }));
});

test('only unread results expose a read action', () => {
  const statuses = ['approval', 'question', 'running', 'completed', 'error'];
  const tasks = statuses.map(status => ({ sessionId: status, title: '', status, unreadId: 'event' }));
  const normalized = api.normalizeActivity({ scope: 'test', tasks });
  assert.deepEqual(normalized.tasks.filter(task => task.unreadId).map(task => task.status), ['completed', 'error']);
});

test('only active decisions and fresh failures interrupt pinned progress', () => {
  const a = { sessionId: 'a', status: 'running' };
  const b = { sessionId: 'b', status: 'running' };
  const failure = { sessionId: 'c', status: 'error' };
  const approval = { sessionId: 'd', status: 'approval' };
  const tasks = [a, b, failure];
  assert.equal(api.spotlight({ tasks: [a, failure] }), a);
  assert.equal(api.spotlight({ tasks }), undefined);
  assert.equal(api.spotlight({ tasks }, 'b'), b);
  assert.equal(api.spotlight({ tasks }, 'b', 'c'), failure);
  assert.equal(api.spotlight({ tasks: [...tasks, approval] }, 'b', 'c'), approval);
  assert.equal(api.spotlight({ tasks: [b, a] }, 'b', 'c'), b);
});

test('progress admits only known phases, ordered timestamps and bounded counts', () => {
  const progress = { phase: 'reading', startedAt: 1, updatedAt: 2 };
  const project = source => api.normalizeActivity({ scope: 'test', tasks: [
    { sessionId: 'a', title: '', status: 'running', progress: source },
  ] }).tasks[0].progress;
  assert.equal(project({ ...progress, phase: 'sensitive tool name' }), undefined);
  assert.equal(project({ ...progress, updatedAt: 0 }), undefined);
  assert.deepEqual(project({ ...progress, checklist: { done: 4, total: 3 } }), progress);
  assert.deepEqual(project({ ...progress, path: 'private', checklist: { done: 1, total: 3, text: 'private' } }),
    { ...progress, checklist: { done: 1, total: 3 } });
});
