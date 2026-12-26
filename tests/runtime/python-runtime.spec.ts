import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { PythonRuntimeManager, withPythonMcpEnvironment, pythonRuntimeContext, needsArmv8Blas } from '../../src/runtime/pythonRuntime.js';
import type { PilotDeckMcpServerSpec } from '../../src/mcp/protocol/types.js';

async function fixture(t: test.TestContext) {
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-python-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const root = join(home, '应用 with spaces');
  await mkdir(root);
  const manifest = { schemaVersion: 1, id: 'a'.repeat(64), version: '3.12.16', platform: process.platform, arch: process.arch,
    python: 'python', uv: 'uv', packages: { requests: '2.0' }, modules: ['requests'] };
  await writeFile(join(root, 'manifest.json'), JSON.stringify(manifest));
  await writeFile(join(root, 'python'), 'fixture'); await writeFile(join(root, 'uv'), 'fixture');
  const calls: { command: string; args: string[] }[] = [];
  const run = async (command: string, args: string[]) => {
    calls.push({ command, args });
    if (args.includes('venv')) {
      const target = join(args.at(-1)!, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
      await mkdir(dirname(target), { recursive: true }); await writeFile(target, 'venv fixture');
      await new Promise(done => setTimeout(done, 30));
      return '';
    }
    return JSON.stringify({ version: manifest.version, prefix: dirname(dirname(command)) });
  };
  const env = { Path: '/host/bin', PILOTDECK_PYTHON_ROOT: root, PYTHONHOME: '/wrong', PYTHONPATH: '/wrong', SECRET: 'never-publish' };
  return { home, root, manifest, env, calls, run, manager: new PythonRuntimeManager({ pilotHome: home, env, run }) };
}

test('default-on initialization is coalesced, isolated, immutable and retained when disabled', async t => {
  const f = await fixture(t);
  const [on, same] = await Promise.all([f.manager.resolve(), f.manager.resolve(true)]);
  assert.equal(on, same); assert.equal(on.status.state, 'ready');
  assert.equal(f.calls.filter(call => call.args.includes('venv')).length, 1);
  assert.equal(on.env.PYTHONHOME, undefined); assert.equal(on.env.PYTHONPATH, undefined);
  assert.equal(on.env.Path, undefined); assert.ok(on.env.PATH!.startsWith(dirname(on.status.executable!)));
  assert.equal(on.env.UV_PYTHON, on.status.executable);
  assert.equal(f.env.Path, '/host/bin'); assert.equal(f.env.PYTHONHOME, '/wrong');
  assert.ok(Object.isFrozen(on.env)); assert.ok(Object.isFrozen(on.status));
  const off = await f.manager.resolve(false);
  assert.equal(off.status.state, 'disabled'); assert.deepEqual(off.env, f.env);
  assert.equal(await readFile(on.status.executable!, 'utf8'), 'venv fixture');
  assert.equal(await f.manager.resolve(true), on);
  assert.ok(!JSON.stringify(on.status).includes('never-publish'));
});

test('settings inspection reads installed metadata without creating or probing an environment', async t => {
  const f = await fixture(t);
  assert.equal((await f.manager.inspect()).state, 'available');
  assert.equal((await f.manager.inspect()).version, f.manifest.version);
  assert.equal(f.calls.length, 0);
  assert.equal((await f.manager.inspect(false)).state, 'disabled');
  const prepared = await f.manager.resolve();
  const calls = f.calls.length;
  assert.equal(await f.manager.inspect(), prepared.status);
  assert.equal(f.calls.length, calls);
  await rm(prepared.status.executable!);
  assert.equal((await f.manager.inspect()).state, 'unavailable');
  assert.equal(f.calls.length, calls);
});

test('cold initialization imports libraries once and still verifies the published interpreter', async t => {
  const f = await fixture(t);
  const ready = await f.manager.resolve();
  assert.equal(ready.status.state, 'ready');
  const probes = f.calls.filter(call => call.args.includes('-c'));
  assert.equal(probes.length, 2);
  assert.equal(probes.filter(call => call.args.at(-1)!.includes('importlib.import_module')).length, 1);
  assert.equal(probes[1].command, ready.status.executable);
  // A different Gateway must validate imports in an existing environment.
  f.calls.length = 0;
  const other = new PythonRuntimeManager({ pilotHome: f.home, env: f.env, run: f.run });
  assert.equal((await other.resolve()).status.state, 'ready');
  assert.equal(f.calls.length, 1);
  assert.match(f.calls[0].args.at(-1)!, /importlib\.import_module/);
});

test('a relocation identity failure is not reported as a ready environment', async t => {
  const f = await fixture(t);
  const manager = new PythonRuntimeManager({ pilotHome: f.home, env: f.env, run: async (command, args) => {
    if (args.includes('-c') && !args.at(-1)!.includes('importlib.import_module')) {
      return JSON.stringify({ version: '0.0.0', prefix: dirname(dirname(command)) });
    }
    return f.run(command, args);
  } });
  assert.equal((await manager.resolve()).status.state, 'unavailable');
});

test('settings reports initialization in progress without waiting or starting another probe', async t => {
  const f = await fixture(t);
  let release!: () => void, entered!: () => void;
  const waiting = new Promise<void>(done => { release = done; });
  const started = new Promise<void>(done => { entered = done; });
  const manager = new PythonRuntimeManager({ pilotHome: f.home, env: f.env, run: async (...args) => {
    if (args[1].includes('venv')) { entered(); await waiting; }
    return f.run(args[0], args[1]);
  } });
  const preparing = manager.resolve();
  await started;
  try { assert.equal((await manager.inspect()).state, 'initializing'); }
  finally { release(); await preparing; }
  assert.equal((await manager.inspect()).state, 'ready');
});

test('concurrent Gateway instances share one completed virtual environment', async t => {
  const f = await fixture(t);
  const other = new PythonRuntimeManager({ pilotHome: f.home, env: f.env, run: f.run });
  const [a, b] = await Promise.all([f.manager.resolve(), other.resolve()]);
  assert.equal(a.status.state, 'ready'); assert.equal(b.status.state, 'ready');
  assert.equal(a.status.executable, b.status.executable);
  assert.equal(f.calls.filter(call => call.args.includes('venv')).length, 2);
  assert.equal(await readFile(a.status.executable!, 'utf8'), 'venv fixture');
});

test('missing, disabled and explicitly activated environments never launch bundled Python', async () => {
  const run = async () => { throw new Error('Unexpected launch'); };
  const manager = new PythonRuntimeManager({ pilotHome: '/unused', env: {}, run });
  assert.deepEqual((await manager.resolve()).status, { enabled: true, state: 'unavailable', reason: 'not-installed' });
  assert.equal((await manager.resolve(false)).status.state, 'disabled');
  const external = new PythonRuntimeManager({ pilotHome: '/unused', env: { VIRTUAL_ENV: '/project/.venv' }, run });
  assert.equal((await external.resolve()).status.state, 'external');
});

test('invalid manifests fail closed, and a repaired installation can be retried', async t => {
  const f = await fixture(t);
  for (const patch of [{ version: '3.13.1' }, { python: '../escape' }, { arch: 'ia32' }]) {
    await writeFile(join(f.root, 'manifest.json'), JSON.stringify({ ...f.manifest, ...patch }));
    assert.equal((await f.manager.resolve()).status.state, 'unavailable');
    assert.equal(f.calls.length, 0);
  }
  await writeFile(join(f.root, 'manifest.json'), JSON.stringify(f.manifest));
  assert.equal((await f.manager.resolve()).status.state, 'ready');
});

test('background Python failures back off, resume after the deadline and allow immediate manual repair', async t => {
  const f = await fixture(t);
  let now = 1000, attempts = 0;
  t.mock.method(Date, 'now', () => now);
  const manager = new PythonRuntimeManager({ pilotHome: f.home, env: f.env, run: async (command, args) => {
    if (args.includes('venv') && ++attempts <= 2) throw new Error('missing runtime');
    return f.run(command, args);
  } });
  const start = () => manager.resolve(true, { wait: false });
  assert.equal((await manager.resolve()).status.state, 'unavailable');
  now += 59999;
  assert.equal((await start()).status.state, 'unavailable');
  assert.equal((await manager.inspect()).state, 'unavailable');
  assert.equal(attempts, 1);
  now++;
  assert.equal((await start()).status.state, 'initializing');
  assert.equal((await manager.resolve()).status.state, 'unavailable');
  assert.equal(attempts, 2);
  assert.equal((await manager.resolve()).status.state, 'ready');
  assert.equal((await start()).status.state, 'ready');
  assert.equal(attempts, 3);
});

test('only generic Arm guests with SME but without SVE require the BLAS workaround', () => {
  const cpu = 'Features\t: fp asimd sme sme2\nCPU implementer\t: 0x41\nCPU part\t: 0x000\n';
  assert.equal(needsArmv8Blas(cpu), true);
  for (const other of ['', cpu.replace('sme ', ''), cpu.replace('sme2', 'sve sme2'),
    cpu.replace('0x41', '0x61'), cpu.replace('0x000', '0xd49')]) {
    assert.equal(needsArmv8Blas(other), false);
  }
});

test('MCP receives only the capability variables and preserves explicit overrides', async t => {
  const f = await fixture(t), runtime = await f.manager.resolve();
  const bare = { id: 'fixture', transport: 'stdio' as const, command: 'python', env: { CUSTOM: 'value' } };
  const patched = withPythonMcpEnvironment(bare, runtime);
  assert.equal(patched.transport, 'stdio');
  if (patched.transport !== 'stdio') throw new Error('wrong transport');
  assert.equal(patched.env?.UV_PYTHON, runtime.status.executable);
  assert.equal(patched.env?.CUSTOM, 'value'); assert.equal(patched.env?.SECRET, undefined);
  const arm = { ...runtime, env: { ...runtime.env, OPENBLAS_CORETYPE: 'ARMV8' } };
  const inherited = withPythonMcpEnvironment(bare, arm);
  const overridden = withPythonMcpEnvironment({ ...bare, env: { OPENBLAS_CORETYPE: 'custom' } }, arm);
  assert.ok(inherited.transport === 'stdio' && overridden.transport === 'stdio');
  assert.equal(inherited.env?.OPENBLAS_CORETYPE, 'ARMV8');
  assert.equal(overridden.env?.OPENBLAS_CORETYPE, 'custom');
  const explicit: PilotDeckMcpServerSpec[] = [{ ...bare, command: join(f.home, 'project-python') }, { ...bare, command: './.venv/bin/python' },
    { ...bare, env: { Path: '/custom' } }, { ...bare, env: { UV_PYTHON: '/custom/python' } },
    { id: 'http', transport: 'streamable_http' as const, url: 'https://example.test' }];
  for (const spec of explicit) {
    assert.equal(withPythonMcpEnvironment(spec, runtime), spec);
  }
  assert.equal(withPythonMcpEnvironment(bare, await f.manager.resolve(false)), bare);
  assert.match(pythonRuntimeContext(runtime.status), /requests==2.0/);
  assert.ok(!pythonRuntimeContext(runtime.status).includes('never-publish'));
});

test('a timed out import retries in the same staging environment before publication', async t => {
  const f = await fixture(t);
  const budgets: number[] = [], diagnostics: string[] = [];
  const firstImport = new AbortController();
  t.mock.method(AbortSignal, 'timeout', (ms: number) => {
    budgets.push(ms);
    return budgets.length === 2 ? firstImport.signal : new AbortController().signal;
  });
  const manager: PythonRuntimeManager = new PythonRuntimeManager({
    pilotHome: f.home, env: f.env, onDiagnostic: line => diagnostics.push(line),
    run: async (command, args, _env, signal) => {
      const result = await f.run(command, args);
      if (signal === firstImport.signal) {
        firstImport.abort();
        signal.throwIfAborted();
      }
      if (args.at(-1)?.includes('importlib.import_module')) {
        assert.equal((await manager.inspect()).state, 'initializing');
        assert.equal((await manager.resolve(true, { wait: false })).status.state, 'initializing');
        await assert.rejects(readFile(join(dirname(dirname(command)), '.pilotdeck-ready')), { code: 'ENOENT' });
      }
      return result;
    },
  });
  const [ready, joined] = await Promise.all([manager.resolve(), manager.resolve()]);
  assert.equal(ready, joined);
  assert.equal(ready.status.state, 'ready');
  assert.deepEqual(budgets, [60_000, process.platform === 'win32' ? 180_000 : 60_000, 60_000, 60_000]);
  assert.equal(f.calls[1].command, f.calls[2].command);
  assert.equal(f.calls[3].command, ready.status.executable);
  assert.deepEqual(diagnostics.map(line => {
    const { phase, attempt, timedOut, retry } = JSON.parse(line);
    return [phase, attempt, !!timedOut, !!retry];
  }), [['create', 1, false, false], ['imports', 1, true, true], ['imports', 2, false, false], ['identity', 1, false, false]]);
});

test('timeouts are bounded and ordinary process failures never trigger an import retry', async t => {
  for (const failure of ['create', 'imports', 'identity', 'dll', 'signal']) await t.test(failure, async t => {
    const f = await fixture(t);
    const logs: string[] = [];
    let deadline: AbortController, attempts = 0;
    t.mock.method(AbortSignal, 'timeout', () => (deadline = new AbortController()).signal);
    const manager = new PythonRuntimeManager({
      pilotHome: f.home, env: f.env, onDiagnostic: line => logs.push(line),
      onError: error => logs.push((error as Error).message),
      run: async (command, args, _env, signal) => {
        const phase = args.includes('venv') ? 'create' : args.at(-1)?.includes('importlib.import_module') ? 'imports' : 'identity';
        if (phase !== (['dll', 'signal'].includes(failure) ? 'imports' : failure)) return f.run(command, args);
        attempts++;
        if (failure === 'dll') throw Object.assign(new Error(command), { code: 1, stderr: 'ImportError: DLL load failed never-publish' });
        if (failure === 'signal') throw Object.assign(new Error(command), { signal: 'SIGTERM', killed: true });
        deadline.abort();
        signal.throwIfAborted();
        throw new Error('Expected an aborted signal');
      },
    });
    assert.equal((await manager.resolve()).status.state, 'unavailable');
    assert.equal(attempts, failure === 'imports' ? 2 : 1);
    const last = JSON.parse(logs.at(-1)!);
    assert.equal(last.retry, false);
    assert.equal(last.timedOut, !['dll', 'signal'].includes(failure));
    if (failure === 'dll') assert.equal(last.category, 'DLL load failed');
    if (failure === 'signal') assert.equal(last.signal, 'SIGTERM');
    assert.doesNotMatch(logs.join(''), /never-publish|pilotdeck-python-/);
  });
});
