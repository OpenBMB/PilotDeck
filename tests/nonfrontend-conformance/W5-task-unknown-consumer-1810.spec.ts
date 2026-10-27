import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime, BackgroundTaskStateUnknownError } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore, type PersistedBackgroundTask } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';
import { createTaskListTool, createTaskOutputTool, createTaskStopTool, createTaskWaitTool } from '../../src/tool/builtin/taskTools.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);

test('W5 1810 native cold pending running and unknown tasks expose original output without replay stop or completion', async () => {
  for (const status of ['pending', 'running', 'unknown'] as const) {
    const home: string = await mkdtemp(join(root!, 'task-unknown-'));
    const filePath = join(home, 'state.json'), output = join(home, 'output');
    await mkdir(output);
    const seed: PersistedBackgroundTask = { task: { taskId: 'original-task', sessionId: 'original-session', agentId: 'original-agent',
      type: 'local_bash', kind: 'bash', command: 'must-never-run', cwd: home, status, pid: 12345,
      completionStatusSentInAttachment: false, lastReportedTotalLines: 0, isBackgrounded: true, interrupted: false,
      startedAt: '2026-10-23T00:00:00.000Z', outputBytes: 0 }, output: { totalBytes: 0, persisted: false } };
    const store = new JsonFileBackgroundTaskSnapshotStore({ filePath }); await store.write(seed);
    let effects = 0;
    const runtime: BackgroundTaskRuntime = new BackgroundTaskRuntime({ projectId: home, snapshotStore: store, diskSpillDir: output,
      shell: { async start() { effects++; throw Error('No spawn or PID reuse'); } }, onCompletion() { effects++; } });
    const context = { sessionId: 'original-session', turnId: 'query-turn', cwd: home } as PilotDeckToolRuntimeContext;
    const foreign = { ...context, sessionId: 'foreign-session' };
    try {
      await store.flush();
      const bytes = await readFile(filePath), mtime = (await stat(filePath)).mtimeMs;
      const original = runtime.get('original-task')!;
      assert.equal(original.status, 'unknown'); assert.equal(original.taskId, seed.task.taskId);
      assert.equal(original.sessionId, seed.task.sessionId);
      if (status !== 'unknown') assert.equal(original.pid, undefined);
      assert.deepEqual((await createTaskListTool(runtime).execute({}, foreign)).data?.tasks, []);
      const listed = await createTaskListTool(runtime).execute({}, context);
      assert.equal(listed.data?.tasks[0]?.status, 'unknown');
      assert.match(listed.content.map(block => block.type === 'text' ? block.text : '').join(''), /inspect persisted output only/);
      const read = await createTaskOutputTool(runtime).execute({ taskId: 'original-task' }, context);
      assert.equal(read.data?.status, 'unknown'); assert.equal(read.data?.content, '');
      const waited = await createTaskWaitTool(runtime).execute({ taskId: 'original-task', timeoutMs: 1 }, context);
      assert.equal(waited.data?.status, 'unknown'); assert.equal(waited.data?.outcome, 'unknown');
      await assert.rejects(createTaskStopTool(runtime).execute({ taskId: 'original-task' }, context), error =>
        error instanceof Error && 'code' in error && error.code === 'invalid_tool_input' && /unknown restored state/.test(error.message));
      await assert.rejects(runtime.stop('original-task'), BackgroundTaskStateUnknownError);
      for (const tool of [createTaskOutputTool(runtime), createTaskWaitTool(runtime), createTaskStopTool(runtime)]) {
        await assert.rejects(tool.execute({ taskId: 'original-task' }, foreign), error =>
          error instanceof Error && 'code' in error && error.code === 'invalid_tool_input');
      }
      assert.deepEqual(runtime.get('original-task'), original); assert.equal(effects, 0);
      assert.ok((await readFile(filePath)).equals(bytes)); assert.equal((await stat(filePath)).mtimeMs, mtime);
      await runtime.dispose(); assert.equal(effects, 0);
      assert.ok((await readFile(filePath)).equals(bytes)); assert.equal((await stat(filePath)).mtimeMs, mtime);
    } finally { await runtime.dispose(); }
  }
});
