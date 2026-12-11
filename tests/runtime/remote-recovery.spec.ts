import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { bindRemoteTools } from '../../src/runtime/workspace/remoteTools.js';
import { SshConnection, SshWorkspace } from '../../src/runtime/workspace/SshWorkspace.js';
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
  await pending;
  assert.deepEqual(closed, ['cancelled-start']);
  assert.equal(dispose.activeCount(), 0);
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
