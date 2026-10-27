import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/projects.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = ['toLegacySession', 'searchConversations'];
const selected = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(selected.length, names.length);
const source = selected.map(node => node.getText(ast)).join('\n');
const presentationFile = 'src/web/server/legacySessionPresentation.ts';
const presentation = ts.transpileModule(readFileSync(presentationFile, 'utf8').replace(/^export /gm, ''), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
const session = (id, summary = 'no match') => ({ sessionId: id, summary, lastModified: 1 });
function fixture({ pages = {}, signal, projectList, listFailure } = {}) {
  const calls = [], frames = [];
  const projects = projectList ?? [{ name: 'selected', fullPath: '/controlled/project',
    sessions: Array.from({ length: 5 }, (_, index) => ({ id: `preview-${index}`, title: 'no match' })) }];
  const gateway = { async listSessions(input) {
    calls.push(input);
    if (listFailure) throw listFailure;
    return typeof pages === 'function' ? pages(input) : pages[input.cursor ?? 'first'] ?? { sessions: [] };
  } };
  const search = vm.runInNewContext(presentation + '\n' + source + '\nsearchConversations;', {
    Date, Set, Error,
    getProjects: async () => projects,
    withPilotDeckGatewayReadRetry: operation => operation(gateway),
    applyCustomSessionNames(rows) { for (const row of rows) if (row.id === 'custom') row.customTitle = 'needle custom'; },
    logUiServerCatch() {},
  });
  return { calls, frames, run: (limit = 50, callback = frame => frames.push(frame)) => search('needle', limit, callback, signal),
    search };
}

test('Project search finds a matching session beyond the five-item sidebar preview', async () => {
  const f = fixture({ pages: { first: { sessions: [session('first')], nextCursor: 'next' },
    next: { sessions: [session('sixth', 'needle beyond preview')] } } });
  assert.equal((await f.run()).totalMatches, 1);
  assert.equal(f.frames[0].projectResult.matches[0].id, 'sixth');
  assert.deepEqual(f.calls.map(call => call.cursor), [undefined, 'next']);
  assert.equal(f.calls.every(call => call.projectKey === '/controlled/project'), true);
});

test('Project search enforces its match limit and deduplicates repeated page entries', async () => {
  const f = fixture({ pages: { first: { sessions: [session('same', 'needle one')], nextCursor: 'next' },
    next: { sessions: [session('same', 'needle duplicate'), session('two', 'needle two'), session('three', 'needle three')], nextCursor: 'unused' } } });
  assert.equal((await f.run(2)).totalMatches, 2);
  assert.deepEqual(Array.from(f.frames[0].projectResult.matches, row => row.id), ['same', 'two']);
  assert.equal(f.calls.length, 2);
});

test('Project search cannot publish a page that completes after caller cancellation', async () => {
  const controller = new AbortController();
  const f = fixture({ signal: controller.signal, pages() { controller.abort(); return { sessions: [session('late', 'needle late')] }; },
    projectList: [{ name: 'selected', fullPath: '/controlled/project', sessions: [{ id: 'old', title: 'needle preview' }] }] });
  assert.equal((await f.run()).totalMatches, 0); assert.equal(f.frames.length, 0);
});

test('Project search rejects cyclic pagination rather than reporting incomplete success', async () => {
  const f = fixture({ pages: { first: { sessions: [], nextCursor: 'same' }, same: { sessions: [], nextCursor: 'same' } } });
  await assert.rejects(f.run(), /pagination/i); assert.equal(f.calls.length, 2);
});

test('Project search retains custom titles, project order and exact Gateway failure', async () => {
  const f = fixture({ pages: { first: { sessions: [session('custom')] } } });
  assert.equal((await f.run()).totalMatches, 1);
  assert.equal(f.frames[0].projectResult.matches[0].customTitle, 'needle custom');
  const failure = new Error('catalog failed'), failed = fixture({ listFailure: failure });
  await assert.rejects(failed.run(), error => error === failure);
  assert.equal(failed.frames.length, 0);
});

test('Project search empty query and preabort acquire no pages or publish frames', async () => {
  const controller = new AbortController(); controller.abort();
  const f = fixture({ signal: controller.signal });
  assert.equal((await f.run()).totalMatches, 0); assert.equal(f.calls.length, 0); assert.equal(f.frames.length, 0);
  assert.equal((await f.search(' ', 50, () => assert.fail('no result expected'))).totalMatches, 0);
});

test('Project search preserves project order and stops before querying another project at limit', async () => {
  const f = fixture({ projectList: [
    { name: 'first', fullPath: '/controlled/first', sessions: [] },
    { name: 'second', fullPath: '/controlled/second', sessions: [] },
  ], pages: () => ({ sessions: [session('match', 'needle')] }) });
  assert.equal((await f.run(1)).totalMatches, 1);
  assert.equal(f.calls.length, 1); assert.equal(f.calls[0].projectKey, '/controlled/first');
  assert.equal(f.frames[0].projectResult.project.name, 'first');
});
