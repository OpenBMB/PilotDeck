import assert from 'node:assert/strict';
import {mkdtemp, readFile, stat, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {RuntimeEntityStore} from '../../src/agent/runtime/observation/EntityTracking.js';
import {createStoredRuntimeObservation, createRuntimeTraceEntitySource}
  from '../../src/agent/runtime/observation/TraceStore.js';
import {RuntimeObservation} from '../../src/agent/runtime/observation/RuntimeObservation.js';
import {createEntityQuery} from '../../src/composition/entityQuery.js';
import {BackgroundTaskRuntime} from '../../src/task/runtime/BackgroundTaskRuntime.js';
import {JsonFileBackgroundTaskSnapshotStore} from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

const capture = async file => ({file, bytes: await readFile(file), mtime: (await stat(file, {bigint: true})).mtimeNs});
const unchanged = async snapshot => {
  assert.deepEqual(await readFile(snapshot.file), snapshot.bytes);
  assert.equal((await stat(snapshot.file, {bigint: true})).mtimeNs, snapshot.mtime);
};

test('W5 native task live pages and retained trace preserve original identities and explicit cold boundaries', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'task-entity-'));
  const scope = {projectId: home, sessionId: 'original-session'};
  const config = {root: join(home, 'trace')}, workspaceId = 'original-workspace', turnId = 'original-turn';
  const live = new RuntimeEntityStore();
  const observation = createStoredRuntimeObservation(config, {workspaceId, sessionId: scope.sessionId, turnId},
    {projectId: home, operationId: 'original-operation'}, 'correlation', live);
  let starts = 0, completions = 0, resolveExit;
  const exit = new Promise(resolve => { resolveExit = resolve; });
  const filePath = join(home, 'tasks.json'), diskSpillDir = join(home, 'output');
  const runtime = new BackgroundTaskRuntime({projectId: home, observation, diskSpillDir,
    snapshotStore: new JsonFileBackgroundTaskSnapshotStore({filePath}),
    shell: {async start(input) { starts++; input.onStdout('original-output');
      return {pid: 4242, exit, terminate() { assert.fail('Completed child must not be terminated'); }}; }},
    onCompletion() { completions++; }});
  let cold;
  try {
    const task = await runtime.start({command: 'injected-only', cwd: home, sessionId: scope.sessionId, agentId: 'original-agent'});
    resolveExit({exitCode: 0, exitSignal: null});
    assert.equal((await runtime.wait(task.taskId)).outcome, 'completed');
    await runtime.dispose(); await observation.flush();
    const tracePath = join(config.root, 'workspaces', workspaceId, 'sessions', scope.sessionId, 'runtime', `${turnId}.jsonl`);
    const snapshots = await Promise.all([filePath, join(diskSpillDir, `${task.taskId}.log`), tracePath].map(capture));
    const filter = {...scope, entityType: 'task', entityId: task.taskId, operationId: 'original-operation', limit: 1};
    const originals = live.query(filter).records;
    assert.deepEqual(originals.map(record => record.data.entityChange.action), ['admitted', 'running', 'completed']);
    assert.ok(originals.every(record => record.data.entityChange.entity.owner === 'background-task'
      && record.data.entityChange.receiptId === undefined && record.data.entityChange.afterRevision === undefined));
    let authorizations = 0, resolutions = 0, deny = false;
    const query = createEntityQuery({authorize: async input => {
      authorizations++; assert.equal(input.projectId, home); assert.equal(input.sessionId, scope.sessionId);
      if (deny) throw new Error('original page authorization denied'); return scope;
    }, resolve: async () => { resolutions++; return [live.source(scope),
      createRuntimeTraceEntitySource({scope, config, workspaceId})]; }});
    const ambiguous = await query(filter);
    assert.deepEqual(ambiguous.reasons, ['entity_source_required']);
    assert.deepEqual(ambiguous.sources, ['runtime-live', 'runtime-trace']);
    const first = await query({...filter, sourceId: 'runtime-live'});
    assert.ok(first.nextCursor);
    const secondInput = {...filter, sourceId: 'runtime-live', cursor: first.nextCursor};
    const second = await query(secondInput), repeated = await query(secondInput);
    assert.deepEqual(repeated.records, second.records);
    assert.equal(second.completeness, 'process_local');
    const beforeDeny = {authorizations, resolutions}; deny = true;
    await assert.rejects(query(secondInput), /original page authorization denied/); deny = false;
    assert.equal(authorizations, beforeDeny.authorizations + 1); assert.equal(resolutions, beforeDeny.resolutions);
    const third = await query({...filter, sourceId: 'runtime-live', cursor: second.nextCursor});
    assert.equal(third.nextCursor, undefined);
    const pages = [first, second, third];
    assert.deepEqual(pages.flatMap(page => page.records.map(record => record.eventId)), originals.map(record => record.eventId));
    assert.ok(pages.every(page => page.durability === 'memory' && page.completeness === 'process_local'
      && page.reasons.includes('memory_history_process_local')));
    const freshLive = new RuntimeEntityStore();
    let coldResolutions = 0;
    const coldQuery = createEntityQuery({authorize: async () => scope, resolve: async () => {
      coldResolutions++; return [freshLive.source(scope), createRuntimeTraceEntitySource({scope, config, workspaceId})];
    }});
    await assert.rejects(coldQuery(secondInput), error => error.code === 'ENTITY_CURSOR_UNAVAILABLE');
    assert.equal(coldResolutions, 0);
    const empty = await coldQuery({...filter, sourceId: 'runtime-live'});
    assert.equal(empty.completeness, 'unavailable'); assert.deepEqual(empty.records, []);
    assert.ok(empty.reasons.includes('entity_history_unavailable'));
    const retained = [];
    let cursor;
    do {
      const page = await coldQuery({...filter, sourceId: 'runtime-trace', cursor});
      assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'incomplete');
      assert.ok(page.reasons.includes('runtime_entity_producer_coverage_unavailable'));
      retained.push(...page.records); cursor = page.nextCursor;
    } while (cursor);
    assert.deepEqual(retained.map(record => record.eventId), originals.map(record => record.eventId));
    assert.deepEqual(retained.map(record => record.producerSequence), originals.map(record => record.producerSequence));
    let coldWrites = 0, coldStarts = 0, coldCompletions = 0;
    const store = new JsonFileBackgroundTaskSnapshotStore({filePath}), originalWrite = store.write.bind(store);
    store.write = async value => { coldWrites++; return originalWrite(value); };
    cold = new BackgroundTaskRuntime({projectId: home, observation: new RuntimeObservation(scope, freshLive),
      diskSpillDir, snapshotStore: store, shell: {async start() { coldStarts++; assert.fail('No cold process replay'); }},
      onCompletion() { coldCompletions++; }});
    assert.equal(cold.get(task.taskId).agentId, 'original-agent');
    assert.equal(cold.get(task.taskId).outputBytes, 15);
    assert.equal((await cold.wait(task.taskId)).outcome, 'completed');
    const restored = await coldQuery({...scope, entityType: 'task', entityId: task.taskId, sourceId: 'runtime-live', limit: 10});
    assert.deepEqual(restored.records.map(record => record.data.entityChange.action), ['restored']);
    assert.equal(restored.completeness, 'process_local');
    assert.ok(!originals.some(record => record.eventId === restored.records[0].eventId));
    await cold.dispose();
    assert.deepEqual({starts, completions, coldStarts, coldWrites, coldCompletions},
      {starts: 1, completions: 1, coldStarts: 0, coldWrites: 0, coldCompletions: 0});
    await Promise.all(snapshots.map(unchanged));
    await writeFile(join(home, 'observation.json'), JSON.stringify({taskId: task.taskId, scope,
      snapshots: snapshots.map(({file, mtime}) => ({file, mtime: String(mtime)})),
      originalEventIds: originals.map(record => record.eventId), livePages: pages, retained,
      restored, authorizations, resolutions, coldResolutions, coldStarts, coldWrites, coldCompletions,
      starts, completions, repeatedPageEqual: true, pageDeniedBeforeResolution: true,
      coldCursorDeniedBeforeResolution: true, originalBytesAndMtimePreserved: true}, null, 2));
  } finally { resolveExit({exitCode: 0, exitSignal: null}); await runtime.dispose(); await cold?.dispose(); }
});

test('W5 native task sink refusal preserves owner settlement and exposes incomplete live query', async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'task-entity-refusal-'));
  const scope = {projectId: home, sessionId: 'original-session'}, refusal = new Error('original sink refusal');
  let refused = 0, starts = 0, completions = 0, resolveExit;
  const live = new RuntimeEntityStore(1024, {emit() { refused++; throw refusal; }});
  const observation = new RuntimeObservation(scope, live);
  const exit = new Promise(resolve => { resolveExit = resolve; });
  const filePath = join(home, 'tasks.json');
  const runtime = new BackgroundTaskRuntime({projectId: home, observation, diskSpillDir: join(home, 'output'),
    snapshotStore: new JsonFileBackgroundTaskSnapshotStore({filePath}),
    shell: {async start() { starts++; return {pid: 4343, exit, terminate() { assert.fail('Completed child'); }}; }},
    onCompletion() { completions++; }});
  try {
    const task = await runtime.start({command: 'injected-only', cwd: home, sessionId: scope.sessionId});
    resolveExit({exitCode: 0, exitSignal: null}); await runtime.wait(task.taskId); await runtime.dispose();
    const before = await capture(filePath);
    const query = createEntityQuery({authorize: async () => scope, resolve: async () => [live.source(scope)]});
    const page = await query({...scope, entityType: 'task', entityId: task.taskId, limit: 10});
    assert.equal(page.completeness, 'incomplete'); assert.equal(page.durability, 'memory');
    assert.ok(page.reasons.includes('downstream_failed'));
    assert.deepEqual(page.records.map(record => record.data.entityChange.action), ['admitted', 'running', 'completed']);
    assert.deepEqual({refused, starts, completions}, {refused: 3, starts: 1, completions: 1});
    assert.equal(new JsonFileBackgroundTaskSnapshotStore({filePath}).load()[0].task.status, 'completed');
    await unchanged(before);
    await writeFile(join(home, 'observation.json'), JSON.stringify({filePath, taskId: task.taskId,
      refused, starts, completions, page, snapshotBytesAndMtimePreserved: true}, null, 2));
  } finally { resolveExit({exitCode: 0, exitSignal: null}); await runtime.dispose(); }
});
