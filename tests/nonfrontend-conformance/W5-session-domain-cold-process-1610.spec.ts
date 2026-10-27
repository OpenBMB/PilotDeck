import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createNativeGoalRuntime } from '../../src/goal/runtime/NativeGoalRuntime.js';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1610 fresh child processes reconstruct original goal and todo from committed native transcript without mutation', async () => {
  const home = await mkdtemp(join(root!, 'domain-cold-process-')), path = join(home, 'session.jsonl');
  const sessionId = 'original-session', turnId = 'original-turn';
  const events = new JsonlSessionEventStore({ path });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const writer = new JsonlTranscriptWriter({ path, eventStore: events });
  const goal = createNativeGoalRuntime({ sessionId, transcript: writer, projections }).forSession(sessionId);
  const todo = createNativePlanTodoRuntime({ sessionId, transcript: writer, projections }).forSession(sessionId);
  let expected: unknown;
  try {
    await events.append(sessionId, turnId, { type: 'turn_started' });
    await goal.create('Original cold goal', { id: 'original-goal', maxGoalRounds: 7, turnId });
    await goal.update({ action: 'block', blockedReason: 'Original dependency', expectedRevision: 1, turnId });
    await todo.markPlanApproved('# Original durable plan', { turnId });
    await todo.writeTodos([{ id: 'first', content: 'Original first', status: 'completed' },
      { id: 'second', content: 'Original second', status: 'in_progress' }], { turnId, markdown: '- Original markdown' });
    await todo.markToolProgressChanged('write_file', { turnId });
    expected = { goal: goal.getSnapshot(), todo: todo.getSnapshot() };
    assert.equal(goal.getSnapshot().revision, 2); assert.equal(todo.getSnapshot().toolCallsSinceLastTodoWrite, 1);
  } finally { projections.dispose(); await writer.close(); await events.close(); }
  const before = await readFile(path, 'utf8'), mtime = (await stat(path)).mtimeMs;
  const modules = [
    '../../src/goal/runtime/NativeGoalRuntime.ts', '../../src/plan-todo/runtime/NativePlanTodoRuntime.ts',
    '../../src/session/events/JsonlSessionEventStore.ts', '../../src/session/projection/BuiltinSessionProjections.ts',
    '../../src/session/projection/SessionProjectionDriver.ts', '../../src/session/transcript/JsonlTranscriptWriter.ts',
  ].map(file => new URL(file, import.meta.url).href);
  const code = `const [{createNativeGoalRuntime},{createNativePlanTodoRuntime},{JsonlSessionEventStore},
    {createDefaultSessionProjectionRegistry},{SessionProjectionDriver},{JsonlTranscriptWriter}]=await Promise.all(${JSON.stringify(modules)}.map(p=>import(p)));
    const path=process.env.W5_COLD_PATH, sessionId='original-session';
    const events=new JsonlSessionEventStore({path});const history=await events.read();
    const projections=new SessionProjectionDriver({registry:createDefaultSessionProjectionRegistry(),entries:history.entries});
    const writer=new JsonlTranscriptWriter({path,eventStore:events});
    const goal=createNativeGoalRuntime({sessionId,transcript:writer,projections}).forSession(sessionId);
    const todo=createNativePlanTodoRuntime({sessionId,transcript:writer,projections}).forSession(sessionId);
    const first={goal:goal.getSnapshot(),todo:todo.getSnapshot()};
    const second={goal:goal.getSnapshot(),todo:todo.getSnapshot()};
    if(JSON.stringify(first)!==JSON.stringify(second))throw Error('Query changed snapshot');
    let foreign=false;try{createNativeGoalRuntime({sessionId,transcript:writer,projections}).forSession('foreign')}catch{foreign=true}
    console.log('W5_COLD_RESULT='+JSON.stringify({pid:process.pid,first,foreign,entries:history.entries.map(e=>e.type)}));
    projections.dispose();await writer.close();await events.close();`;
  const pids: number[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], {
      env: { ...process.env, W5_COLD_PATH: path }, encoding: 'utf8', timeout: 8000,
    });
    await writeFile(join(home, `child-${attempt}.log`), result.stdout + result.stderr);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const line = result.stdout.split('\n').find(value => value.startsWith('W5_COLD_RESULT=')); assert.ok(line);
    const observed = JSON.parse(line.slice('W5_COLD_RESULT='.length));
    assert.deepEqual(observed.first, expected); assert.equal(observed.foreign, true);
    assert.deepEqual(observed.entries, ['turn_started', 'goal_changed', 'goal_changed', 'plan_todo_plan_changed', 'plan_todo_written', 'plan_todo_progressed']);
    assert.notEqual(observed.pid, process.pid); pids.push(observed.pid);
    assert.equal(await readFile(path, 'utf8'), before); assert.equal((await stat(path)).mtimeMs, mtime);
  }
  assert.notEqual(pids[0], pids[1]);
});
