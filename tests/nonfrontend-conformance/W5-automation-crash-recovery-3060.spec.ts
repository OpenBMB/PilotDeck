import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import type { CronTask, CronRunRecord } from '../../src/cron/protocol/types.js';
import type { WorkCycleRecord } from '../../src/always-on/protocol/types.js';
import type * as CrashEntry from './W5-automation-crash-entry-3060.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const workspace = fileURLToPath(new URL('../../', import.meta.url));
type Message = { type: string; runId?: string; sessionKey?: string; task?: CronTask; run?: CronRunRecord;
  effects?: { runId: string; sessionKey: string }[]; cycle?: WorkCycleRecord; lock?: { pid: number; runId: string } };

test('W5 3060 actual killed automation process recovers original Cron unknown and refuses original apply without replay', async () => {
  const home = await mkdtemp(join(root!, 'automation-crash-'));
  const entry = join(dirname(fileURLToPath(import.meta.url)), 'W5-automation-crash-entry-3060.ts');
  const launch = (mode: string) => {
    const child = spawn(process.execPath, ['--import', 'tsx', entry, home, mode], { cwd: workspace,
      env: { ...process.env, PILOT_HOME: home, PILOTDECK_TELEMETRY_ENABLED: '0' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    assert.ok(child.stdout); assert.ok(child.stderr);
    let output = ''; child.stdout.on('data', bytes => { output += bytes; }); child.stderr.on('data', bytes => { output += bytes; });
    const messages: Message[] = []; let onMessage: (() => void) | undefined;
    child.on('message', row => { messages.push(row as Message); onMessage?.(); });
    const closed = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
      child.once('error', reject); child.once('close', (code, signal) => { resolve({ code, signal }); onMessage?.(); });
    });
    return { child, messages, closed, output: () => output,
      waitFor: (predicate: () => boolean) => new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Child evidence timeout: ' + output)), 7000);
        onMessage = () => { if (predicate()) { clearTimeout(timer); resolve(); } else if (child.exitCode !== null || child.signalCode !== null) { clearTimeout(timer); reject(new Error(output)); } };
        onMessage();
      }) };
  };
  const first = launch('crash'); let second: ReturnType<typeof launch> | undefined;
  try {
    await first.waitFor(() => first.messages.filter(row => row.type === 'entered').length === 2);
    const originalTask = first.messages.find(row => row.type === 'task')!.task!;
    const entered = first.messages.filter(row => row.type === 'entered');
    assert.deepEqual(entered.map(row => row.runId), ['original-crash-2', 'original-apply.apply']);
    const originalEffects = await readFile(join(home, 'effects.jsonl'));
    assert.ok(first.child.pid); const originalPid = first.child.pid;
    assert.equal(first.child.kill('SIGKILL'), true); assert.deepEqual(await first.closed, { code: null, signal: 'SIGKILL' });
    assert.throws(() => process.kill(originalPid, 0), error => (error as NodeJS.ErrnoException).code === 'ESRCH');
    second = launch('recover'); const outcome = await second.closed; assert.deepEqual(outcome, { code: 0, signal: null }, second.output());
    const recovered = second.messages.find(row => row.type === 'recovered'); assert.ok(recovered);
    assert.equal(recovered.task?.taskId, originalTask.taskId); assert.equal(recovered.task?.sessionKey, originalTask.sessionKey);
    assert.equal(recovered.task?.lastRunId, 'original-crash-2'); assert.equal(recovered.run?.taskId, originalTask.taskId);
    assert.equal(recovered.run?.sessionKey, originalTask.sessionKey); assert.equal(recovered.cycle?.id, 'cycle'); assert.equal(recovered.cycle?.status, 'result_unknown');
    assert.equal(recovered.lock?.pid, originalPid); assert.equal(recovered.lock?.runId, 'original-apply');
    assert.deepEqual(await readFile(join(home, 'effects.jsonl')), originalEffects);
  } finally {
    for (const owned of [first, ...(second ? [second] : [])]) { if (owned.child.exitCode === null && owned.child.signalCode === null) owned.child.kill('SIGKILL'); await owned.closed; }
  }
});
