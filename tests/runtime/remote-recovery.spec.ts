import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createTaskCreateTool, createTaskOutputTool, createTaskWaitTool } from '../../src/tool/builtin/taskTools.js';
import { bindRemoteTools } from '../../src/runtime/workspace/remoteTools.js';
import { RemoteOperationError, SshConnection, SshWorkspace } from '../../src/runtime/workspace/SshWorkspace.js';
import { createBuiltinRegistry } from '../../src/tool/registry/createBuiltinRegistry.js';
import { PersistentTerminalRuntime } from '../../src/runtime/terminal/PersistentTerminalRuntime.js';
import { createTerminalTool } from '../../src/tool/builtin/terminal.js';

test('cancelling while a remote terminal starts closes that terminal after its ID arrives', async t => {
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const registry = createBuiltinRegistry({ agent: false });
  const terminals = new PersistentTerminalRuntime(); registry.register(createTerminalTool(terminals));
  const controller = new AbortController();
  let finishSpawn!: (value: { processId: string }) => void;
  workspace.spawn = () => new Promise(resolve => { finishSpawn = resolve; });
  const closed: string[] = [];
  workspace.close = async (_owner, id) => { closed.push(id); };
  workspace.observe = async (_owner, id) => ({ status: closed.includes(id) ? 'exited' : 'running', exitCode: -1,
    stdout: { data: '', nextOffset: 0 }, stderr: { data: '', nextOffset: 0 } }) as any;
  workspace.call = async () => ({ processes: [] }) as any;
  const dispose = bindRemoteTools(registry, workspace, '/synthetic');
  t.after(() => { dispose(); terminals.dispose(); connection.dispose(); });
  const pending = registry.get('terminal')!.execute({ command: 'synthetic command', wait_ms: 0 }, {
    sessionId: 'synthetic', abortSignal: controller.signal,
  } as any);
  controller.abort();
  finishSpawn({ processId: 'cancelled-start' });
  await assert.rejects(pending, { code: "tool_aborted" });
  assert.deepEqual(closed, ['cancelled-start']);
  assert.equal(dispose.activeCount(), 0);
});

test('Stop during edit preparation prevents directory creation and file writes', async t => {
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const registry = createBuiltinRegistry({ agent: false });
  const dispose = bindRemoteTools(registry, workspace, '/synthetic');
  t.after(() => { dispose(); connection.dispose(); });
  workspace.read = async () => { throw new Error('No such file or directory'); };
  const requests: string[] = [];
  for (const stage of ['backup', 'mkdir']) {
    const controller = new AbortController();
    workspace.mkdir = async () => { requests.push('mkdir'); controller.abort(); return '.'; };
    workspace.write = async () => { requests.push('write'); return { version: 'new' }; };
    await assert.rejects(registry.get('write_file')!.execute({ file_path: 'nested/test.txt', content: 'test' }, {
      sessionId: 'synthetic', abortSignal: controller.signal,
      fileHistory: { trackEdit: async () => { if (stage === 'backup') controller.abort(); } },
    } as any), { code: 'tool_aborted' });
  }
  assert.deepEqual(requests, ['mkdir']);
});

test('cancelling while a remote finite command acquires its lease skips dispatch and releases once', async t => {
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const registry = createBuiltinRegistry({ agent: false });
  const terminals = new PersistentTerminalRuntime();
  registry.register(createTerminalTool(terminals));
  const dispose = bindRemoteTools(registry, workspace, '/synthetic');
  t.after(() => { dispose(); terminals.dispose(); connection.dispose(); });
  let starts = 0, releases = 0;
  workspace.spawn = async () => { starts++; throw new Error('unexpected spawn'); };
  for (const tool of ['bash', 'terminal']) {
    const controller = new AbortController();
    const input = tool === 'terminal' ? { command: 'echo marker', lifecycle: 'finite' } : { command: 'echo marker' };
    const result = registry.get(tool)!.execute(input, {
      sessionId: 'synthetic', abortSignal: controller.signal,
      fileHistory: { trackCommand: async () => {
        controller.abort();
        return async () => { releases++; };
      } },
    } as any);
    await assert.rejects(result, { code: 'tool_aborted' });
  }
  assert.equal(starts, 0);
  assert.equal(releases, 2);
});

test('an interrupted remote terminal read preserves its unread output for the next observation', async t => {
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const registry = createBuiltinRegistry({ agent: false });
  const terminals = new PersistentTerminalRuntime();
  registry.register(createTerminalTool(terminals));
  const dispose = bindRemoteTools(registry, workspace, '/synthetic');
  t.after(() => { dispose(); terminals.dispose(); connection.dispose(); });
  const controller = new AbortController();
  const offsets: number[] = [];
  workspace.close = async () => {};
  workspace.observe = async (_owner, processId, offset = 0) => {
    offsets.push(offset);
    controller.abort();
    const bytes = Buffer.from('final line');
    return { processId, status: 'exited', exitCode: 0,
      stdout: { data: bytes.subarray(offset).toString('base64'), nextOffset: bytes.length, hasMore: false, truncated: false },
      stderr: { data: '', nextOffset: 0, hasMore: false, truncated: false } };
  };
  const read = (signal?: AbortSignal) => registry.get('terminal')!.execute(
    { command: '', terminal_id: 'existing', wait_ms: 0 }, { sessionId: 'synthetic', abortSignal: signal } as any,
  );
  await assert.rejects(read(controller.signal), { code: 'tool_aborted' });
  const resumed = (await read()).data as { output: string };
  assert.equal(resumed.output, 'final line');
  assert.deepEqual(offsets, [0, 0]);
});

test('network failure keeps a writer lease, but an authoritative missing process releases it without replay', async t => {
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const registry = createBuiltinRegistry({ agent: false, webSearch: false, webFetch: false });
  const terminals = new PersistentTerminalRuntime(); registry.register(createTerminalTool(terminals));
  let disconnected = true, releases = 0, attempts = 0, starts = 0;
  workspace.spawn = async () => { starts++; return { processId: 'existing' }; };
  workspace.observe = async () => ({ status: 'running', exitCode: null, stdout: { data: '', nextOffset: 0 }, stderr: { data: '', nextOffset: 0 } }) as any;
  workspace.call = async () => { attempts++; if (disconnected) throw new Error('SSH connection interrupted'); return { processes: [] } as any; };
  const dispose = bindRemoteTools(registry, workspace, '/synthetic');
  t.after(() => { dispose(); terminals.dispose(); connection.dispose(); });
  await registry.get('terminal')!.execute({ command: 'synthetic command', lifecycle: 'finite', wait_ms: 0 }, {
    sessionId: 'synthetic', fileHistory: { trackCommand: async () => async () => { releases++; } },
  } as any);
  await delay(2100);
  assert.ok(attempts > 0); assert.equal(releases, 0); assert.equal(dispose.activeCount(), 1);
  disconnected = false;
  await delay(2100);
  assert.equal(releases, 1); assert.equal(dispose.activeCount(), 0); assert.equal(starts, 1);
});

test('observing PROCESS_GONE settles a finite writer immediately', async t => {
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const registry = createBuiltinRegistry({ agent: false });
  const terminals = new PersistentTerminalRuntime(); registry.register(createTerminalTool(terminals));
  workspace.spawn = async () => ({ processId: 'missing' });
  workspace.observe = async () => { throw new Error('PROCESS_GONE: no longer exists'); };
  let releases = 0;
  const dispose = bindRemoteTools(registry, workspace, '/synthetic');
  t.after(() => { dispose(); terminals.dispose(); connection.dispose(); });
  await assert.rejects(registry.get('terminal')!.execute({ command: 'synthetic command', lifecycle: 'finite', wait_ms: 0 }, {
    sessionId: 'synthetic', fileHistory: { trackCommand: async () => async () => { releases++; } },
  } as any), /PROCESS_GONE/);
  assert.equal(releases, 1); assert.equal(dispose.activeCount(), 0);
});


test('foreground bash keeps its checkpoint lease across lost observations until authoritative exit', async t => {
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const registry = createBuiltinRegistry({ agent: false });
  let releases = 0, disconnected = true, starts = 0;
  const controller = new AbortController();
  const stops: string[] = [];
  workspace.close = async (_owner, id) => { stops.push(id); if (disconnected) throw new Error('SSH disconnected'); };
  workspace.spawn = async () => { starts++; return { processId: 'foreground' }; };
  workspace.observe = async () => { throw new Error('SSH disconnected'); };
  workspace.call = async () => { if (disconnected) throw new Error('SSH disconnected'); return { processes: [{ id: 'foreground', status: 'exited' }] } as any; };
  const dispose = bindRemoteTools(registry, workspace, '/synthetic');
  t.after(() => { dispose(); connection.dispose(); });
  await assert.rejects(registry.get('bash')!.execute({ command: 'synthetic command' }, {
    sessionId: 'synthetic', abortSignal: controller.signal,
    fileHistory: { trackCommand: async () => async () => { releases++; } },
  } as any), /SSH disconnected/);
  controller.abort();
  assert.deepEqual(stops, ['foreground']);
  await delay(2100);
  assert.equal(releases, 0); assert.equal(dispose.activeCount(), 1);
  disconnected = false;
  await delay(2100);
  assert.ok(stops.length >= 2 && stops.every(id => id === 'foreground'));
  assert.equal(releases, 1); assert.equal(dispose.activeCount(), 0); assert.equal(starts, 1);
});

test('task_wait waits through output and bounded RPC windows, and supports deadline and cancellation', async t => {
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const registry = createBuiltinRegistry({ agent: false });
  registry.register(createTaskWaitTool());
  const dispose = bindRemoteTools(registry, workspace, '/synthetic');
  t.after(() => { dispose(); connection.dispose(); });
  let calls = 0, status = 'running';
  workspace.observeOutput = async (_owner, _id, offset, maxBytes, wait) => {
    calls++;
    if (calls > 1) { await delay(Math.min(wait ?? 0, 60)); if (calls === 3) status = 'exited'; }
    const bytes = Buffer.from(status === 'exited' ? 'startfinished' : 'start');
    const end = Math.min(offset + maxBytes, bytes.length);
    return { processId: _id, status, exitCode: status === 'exited' ? 0 : null,
      output: { data: bytes.subarray(offset, end).toString('base64'), nextOffset: end, totalBytes: bytes.length,
        hasMore: end < bytes.length, truncated: false } } as any;
  };
  const invoke = (input: unknown, signal?: AbortSignal) => registry.get('task_wait')!.execute(input, { sessionId: 'synthetic', abortSignal: signal } as any);
  const completed = (await invoke({ taskId: 'job', timeoutMs: 50_000 })).data as any;
  assert.equal(completed.status, 'completed'); assert.equal(completed.timedOut, false); assert.equal(completed.content, 'startfinished'); assert.ok(completed.waitedMs >= 100);
  calls = 10; status = 'running';
  const timeout = (await invoke({ taskId: 'job', timeoutMs: 30 })).data as any;
  assert.equal(timeout.status, 'running'); assert.equal(timeout.timedOut, true);
  const cancelledWait = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20);
    try {
      await assert.rejects(invoke({ taskId: 'job', timeoutMs: 5000 }, controller.signal), (error: any) => error.code === 'tool_aborted');
    } finally { clearTimeout(timer); }
  };
  await cancelledWait();
  workspace.observeOutput = async (_owner, _id, _offset, _limit, _wait, _exit, signal) => {
    await delay(5000, undefined, { signal });
    throw new Error('the observation was not cancelled');
  };
  await cancelledWait();
});

test('remote terminal reads preserve split UTF-8 across polls and discard fragments across an output gap', async t => {
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const registry = createBuiltinRegistry({ agent: false });
  const terminals = new PersistentTerminalRuntime();
  registry.register(createTerminalTool(terminals));
  const page = (bytes: number[], nextOffset: number, truncated = false, hasMore = false) =>
    ({ data: Buffer.from(bytes).toString('base64'), nextOffset, hasMore, truncated });
  const pages = [
    { stdout: page([0x41, 0xf0, 0x9f], 3), stderr: page([0xe4, 0xb8], 2) },
    { stdout: page([0x98, 0x80, 0xe4], 6, false, true), stderr: page([0xad], 3) },
    { stdout: page([0x42, 0xe4], 12, true), stderr: page([], 3) },
  ];
  const requests: number[][] = [];
  workspace.observe = async (_owner, processId, out = 0, err = 0) => {
    requests.push([out, err]);
    const item = pages.shift()!;
    const exited = pages.length === 0;
    return { ...item, processId, status: exited ? 'exited' : 'running', exitCode: exited ? 0 : null };
  };
  const dispose = bindRemoteTools(registry, workspace, '/synthetic');
  t.after(() => { dispose(); terminals.dispose(); connection.dispose(); });
  const read = async (offset?: number) => (await registry.get('terminal')!.execute(
    { command: '', terminal_id: 'existing', wait_ms: 0, offset }, { sessionId: 'synthetic' } as any,
  )).data as { output: string; nextOffset: number; truncated: boolean };
  const first = await read();
  assert.equal(first.output, 'A'); assert.equal(first.nextOffset, 1);
  const second = await read(first.nextOffset);
  assert.equal(second.output, '😀中'); assert.equal(second.nextOffset, 5);
  const last = await read();
  assert.equal(last.output, 'B�'); assert.equal(last.nextOffset, 12); assert.equal(last.truncated, true);
  assert.deepEqual(requests, [[0, 0], [3, 2], [6, 3]]);
});

test('lost spawn acknowledgement keeps the writer lease until the original process exits', async t => {
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const registry = createBuiltinRegistry({ agent: false });
  const dispose = bindRemoteTools(registry, workspace, '/synthetic');
  t.after(() => { dispose(); connection.dispose(); });
  let starts = 0, released = 0, exited = false;
  const reconciled: unknown[] = [];
  workspace.spawn = async () => { starts++; throw new RemoteOperationError('lost reply', 'op1', 'process.spawn'); };
  workspace.call = async (method, params) => {
    if (method === 'process.reconcileSpawn') {
      reconciled.push(params);
      return { processId: 'original' } as any;
    }
    return { processes: [{ id: 'original', status: exited ? 'exited' : 'running' }] } as any;
  };
  await assert.rejects(registry.get('bash')!.execute({ command: 'synthetic write' }, {
    sessionId: 'session', fileHistory: { trackCommand: async () => async () => { released++; } },
  } as any), /lost reply/);
  assert.equal(released, 0);
  await delay(2200);
  assert.deepEqual(reconciled, [{ owner: '/synthetic:session', operationId: 'op1' }]);
  assert.equal(released, 0);
  exited = true;
  await delay(2200);
  assert.equal(released, 1);
  assert.equal(starts, 1);
});

test('reading a retained task after reattachment resumes owner polling until exit', async t => {
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  const workspace = new SshWorkspace(connection, '/srv/synthetic');
  const registry = createBuiltinRegistry({ agent: false });
  registry.register(createTaskOutputTool());
  const polls: unknown[] = [];
  workspace.observeOutput = async () => ({ processId: 'existing', status: 'running', exitCode: null,
    output: { data: '', nextOffset: 0, totalBytes: 0, truncated: false, hasMore: false } });
  workspace.call = async (method, params) => {
    polls.push([method, params?.owner]);
    return { processes: [{ id: 'existing', status: 'exited' }] } as any;
  };
  const dispose = bindRemoteTools(registry, workspace, '/synthetic');
  t.after(() => { dispose(); connection.dispose(); });
  await registry.get('task_output')!.execute({ taskId: 'existing' }, { sessionId: 'session' } as any);
  assert.equal(dispose.activeCount(), 1);
  await delay(2200);
  assert.deepEqual(polls, [['process.list', '/synthetic:session']]);
  assert.equal(dispose.activeCount(), 0);
});
