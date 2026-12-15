import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadPilotConfig } from '../../src/pilot/config/loadPilotConfig.js';
import { diffConfigSnapshots, classifyConfigChanges } from '../../src/pilot/config/classifyChanges.js';
import { SessionRouter } from '../../src/gateway/SessionRouter.js';
import { AgentSession } from '../../src/agent/session/AgentSession.js';

test('Python defaults on, validates booleans, and participates in runtime reload hashes', async t => {
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-python-config-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const path = join(home, 'pilotdeck.yaml');
  const base = 'agent: { model: test/model }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: https://example.test/v1\n      apiKey: fixture\n      models: { model: {} }\n';
  const read = () => loadPilotConfig({ configPath: path, env: { PILOT_HOME: home } });
  await writeFile(path, base);
  const on = read(); assert.equal(on.config.runtime?.python.enabled, true);
  await writeFile(path, base + 'runtime: { python: { enabled: false } }\n');
  const off = read(); assert.equal(off.config.runtime?.python.enabled, false);
  assert.notEqual(on.contentHash, off.contentHash);
  const paths = diffConfigSnapshots(on, off);
  assert.deepEqual(paths, ['runtime.python.enabled']);
  assert.deepEqual(classifyConfigChanges(paths), ['next-runtime']);
  for (const value of ['"false"', 'null', '1']) {
    await writeFile(path, base + `runtime: { python: { enabled: ${value} } }\n`);
    assert.throws(read, /runtime.python.enabled|Invalid PilotDeck config/);
  }
});

test('a preference changed during initialization recreates the next turn without disposing the initializing session', async t => {
  let finish!: (session: AgentSession) => void;
  let disposals = 0, recreations = 0;
  const old = { dispose: async () => { disposals++; } } as unknown as AgentSession;
  const replacement = { dispose: async () => {} } as unknown as AgentSession;
  const router = new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: () => new Promise(done => { finish = done; }),
    recreateSession: async () => { recreations++; return replacement; },
  });
  t.after(() => router.shutdown());
  const context = { sessionKey: 'python', projectKey: '/synthetic', channelKey: 'web' };
  const pending = router.getOrCreate(context);
  router.markAllDirty('config_changed');
  assert.equal(disposals, 0); finish(old);
  assert.equal(await pending, old);
  assert.equal(disposals, 0);
  assert.equal(await router.getOrCreate(context), replacement);
  assert.equal(disposals, 1); assert.equal(recreations, 1);
});

test('runtime session leases are released exactly once after asynchronous disposal', async () => {
  let finish!: () => void;
  const drained = new Promise<void>(done => { finish = done; });
  let releases = 0;
  const session = new AgentSession({ sessionId: 'python', turnRunner: { dispose: () => drained } as never, releaseSessionResources: () => { releases++; } });
  const a = session.dispose(), b = session.dispose();
  assert.equal(releases, 0); finish(); await Promise.all([a, b]);
  assert.equal(releases, 1);
});

test('resuming a dirty session never disposes a running turn; the next owning turn refreshes it', async t => {
  let disposed = 0;
  const old = { dispose: async () => { disposed++; } } as unknown as AgentSession;
  const next = { dispose: async () => {} } as unknown as AgentSession;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => old, recreateSession: () => next });
  t.after(() => router.shutdown());
  const context = { sessionKey: 'python-active', channelKey: 'web' };
  await router.getOrCreate(context);
  router.beginTurn(context.sessionKey, 'old-turn');
  router.markAllDirty('config_changed');
  assert.equal(await router.getOrCreate(context), old);
  assert.equal(disposed, 0);
  router.endTurn(context.sessionKey, 'old-turn');
  router.beginTurn(context.sessionKey, 'new-turn');
  assert.equal(await router.getOrCreate(context, 'new-turn'), next);
  assert.equal(disposed, 1);
});

test('retrying an unavailable Python installation keeps sessions until the environment changes', async t => {
  const { createLocalGateway } = await import('../../src/cli/createLocalGateway.js');
  const { PythonRuntimeManager } = await import('../../src/runtime/pythonRuntime.js');
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-python-retry-'));
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, 'agent: { model: test/model }\nmodel: { providers: { test: { protocol: openai, url: "https://example.test/v1", apiKey: fixture, models: { model: {} } } } }\ntelemetry: { enabled: false }\n');
  const env = { PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_PYTHON_ROOT: home };
  let repaired = false;
  t.mock.method(PythonRuntimeManager.prototype as unknown as { prepare(): Promise<unknown> }, 'prepare', async () => {
    if (!repaired) throw new Error('fixture installation unavailable');
    return { env, status: { enabled: true, state: 'ready', executable: process.execPath } };
  });
  const local = createLocalGateway({ pilotHome: home, projectRoot: home, env });
  t.after(async () => { local.dispose(); await rm(home, { recursive: true, force: true }); });
  const runtime = local.registry.resolve(home);
  runtime.python = (await local.registry.refreshPython(true)).snapshot;
  assert.equal(runtime.python.status.state, 'unavailable');
  assert.equal((await local.registry.refreshPython(true, false)).snapshot.status.state, 'unavailable');
  const afterBackoff = Date.now() + 60_000;
  t.mock.method(Date, 'now', () => afterBackoff);
  assert.equal((await local.registry.refreshPython(true, false)).snapshot.status.state, 'initializing');
  assert.equal(local.registry.resolve(home) === runtime, true, 'retry alone must not evict a project');
  await local.registry.refreshPython(true);
  repaired = true;
  assert.equal((await local.registry.refreshPython(true)).changed, true);
  assert.notEqual(local.registry.resolve(home), runtime);
});

test('cold Python verification never holds a chat turn and a command joins the same verification', { timeout: 20000 }, async t => {
  const { PythonRuntimeManager } = await import('../../src/runtime/pythonRuntime.js');
  const { NodeShellCommandRunner } = await import('../../src/tool/builtin/bash/commandRunner.js');
  const { createLocalGateway } = await import('../../src/cli/createLocalGateway.js');
  const { createModelRuntime } = await import('../../src/model/index.js');
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-python-cold-'));
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, `schemaVersion: 1
agent: { model: test/model }
model:
  providers:
    test:
      protocol: openai
      url: https://example.test/v1
      apiKey: fixture
      models: { model: {} }
extension:
  builtinPluginsEnabled: { windows-skills: false, browser-use: false, funasr: false }
telemetry: { enabled: false }
`);
  const env = { PATH: process.env.PATH, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_PYTHON_ROOT: home };
  let release!: () => void, launched!: () => void;
  const ready = new Promise<void>(resolve => { release = resolve; });
  const waiting = new Promise<void>(resolve => { launched = resolve; });
  const verify = t.mock.method(PythonRuntimeManager.prototype as unknown as { prepare(): Promise<unknown> }, 'prepare', async () => {
    await ready;
    return { env: { ...env, UV_PYTHON: process.execPath }, status: { enabled: true, state: 'ready', version: '3.12.16', executable: process.execPath } };
  });
  const run = t.mock.method(NodeShellCommandRunner.prototype, 'run', async () => ({
    stdout: 'verified', stderr: '', exitCode: 0, durationMs: 1, timedOut: false,
  }));
  const prompts: string[] = [];
  const local = createLocalGateway({ pilotHome: home, projectRoot: home, builtinSkillsRoot: join(home, 'skills'),
    permissionMode: 'bypassPermissions', env,
    __testModelFactory(snapshot) {
      return { ...createModelRuntime(snapshot.config.model),
        async *stream(request): AsyncIterable<import('../../src/model/index.js').CanonicalModelEvent> {
          prompts.push(request.systemPrompt!);
          yield { type: 'message_start', role: 'assistant' };
          if (prompts.length === 2) {
            const call = { id: 'command', name: 'bash', input: { command: 'pwd' } };
            yield { type: 'tool_call_start', id: call.id, name: call.name };
            yield { type: 'tool_call_end', toolCall: call };
            yield { type: 'message_end', finishReason: 'tool_call' };
            launched();
          } else {
            yield { type: 'text_delta', text: 'Done' };
            yield { type: 'message_end', finishReason: 'stop' };
          }
        },
        async complete() { return { role: 'assistant' as const, content: [{ type: 'text' as const, text: '{"title":"Test"}' }], finishReason: 'stop' as const }; },
      };
    },
  });
  t.after(async () => { release(); local.dispose(); await rm(home, { recursive: true, force: true, maxRetries: 5 }); });
  const submit = async (sessionKey: string) => {
    const events = [];
    for await (const event of local.gateway.submitTurn({ projectKey: home, sessionKey, channelKey: 'web', message: 'Hello' })) events.push(event);
    assert.deepEqual(events.filter(event => event.type === 'error'), []);
    assert.ok(events.some(event => event.type === 'turn_completed' && event.finishReason === 'completed'));
  };
  await submit('web:cold');
  assert.match(prompts[0]!, /being verified/);
  const command = submit('web:other');
  await Promise.race([waiting, command]);
  assert.equal(run.mock.callCount(), 0);
  release();
  await command;
  assert.equal(verify.mock.callCount(), 1);
  assert.equal(run.mock.calls[0]!.arguments[1]!.env?.UV_PYTHON, process.execPath);
  assert.match(prompts.at(-1)!, /3\.12\.16 is ready/);
});
