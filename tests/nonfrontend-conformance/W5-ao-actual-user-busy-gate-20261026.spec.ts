import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import type { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import { ChainModel, textResponse } from '../sdk/E-phase2-chain-fixture.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 native AO admission observes actual active user AgentLoop and permits original tick after user drain', { timeout: 30000 }, async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'ao-user-busy-')), projectKey = join(home, 'project');
  await mkdir(projectKey); await mkdir(join(home, 'projects/original'), { recursive: true });
  await writeFile(join(home, 'projects/original/.cwd'), projectKey);
  const configPath = join(home, 'pilotdeck.yaml');
  await writeFile(configPath, JSON.stringify({ schemaVersion: 1, agent: { model: 'test/test', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {
      capabilities: { supportsToolUse: true, maxContextTokens: 65536, maxOutputTokens: 4096 } } } } } } }));
  const entered = deferred(), release = deferred();
  const model = new ChainModel(async function* () { entered.resolve(); await release.promise; yield* textResponse('Local user finished.'); });
  const provider = Object.assign(model, { providerId: 'test' });
  const local = createLocalGateway({ projectRoot: projectKey, fallbackProjectRoot: projectKey, pilotHome: home,
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath, PILOTDECK_TELEMETRY_ENABLED: '0' },
    __testModelFactory: () => model, __testModelInvocationProviderFactory: () => [provider] as never,
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return 'Local user'; } }) });
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const now = new Date('2026-10-26T00:00:00Z');
  const config = parseAlwaysOnConfig({ trigger: { dailyBudget: 1, cooldownMinutes: 0, tickIntervalMinutes: 60 },
    projects: { [projectKey]: { enabled: true } } }, [])!;
  const busySamples: boolean[] = [], submits: unknown[] = [], closes: string[] = [];
  let ids = 0;
  const runtime = createAlwaysOnRuntime({ pilotHome: home, projectKey, config, now: () => now, uuid: () => 'actual-user-' + ++ids,
    alwaysOnStorageProvider: { create() { return storage; } }, logger: { info() {}, warn() {} },
    sessionCatalog: { async list() { return []; } } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    assert.equal(local.isProjectBusy(projectKey), false); submits.push({ runId: input.runId, sessionKey: input.sessionKey });
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('Original drain only'); }, async closeSession(input) { closes.push(input.sessionKey); } },
  { isSessionInFlight() { const value = local.isProjectBusy(projectKey); busySamples.push(value); return value; } });
  const userEvents: any[] = []; let user: Promise<void> | undefined;
  try {
    await local.ready; await runtime.start();
    assert.equal(local.isProjectBusy(projectKey), false);
    user = (async () => { for await (const event of local.gateway.submitTurn({ sessionKey: 'local:actual-user', projectKey,
      runId: 'actual-user-turn', channelKey: 'local', message: 'Return a local text response.', mode: 'bypassPermissions', canPrompt: false })) userEvents.push(event); })();
    await Promise.race([entered.promise, user.then(() => { throw new Error('User ended before held model: ' + JSON.stringify(userEvents)); })]);
    assert.equal(model.requests.length, 1); assert.equal(local.isProjectBusy(projectKey), true);
    const scheduler = (runtime as unknown as { scheduler: DiscoveryScheduler }).scheduler;
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'blocked', reason: 'agent_busy' });
    assert.equal(submits.length, 0); assert.deepEqual(busySamples, [true]);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false); assert.equal(existsSync(storage.paths.runHistoryFile), false);
    assert.equal((await storage.stateStore.read(now)).todayRunCount, 0);
    release.resolve(); await user;
    assert.equal(userEvents.filter(event => event.type === 'turn_completed').length, 1);
    assert.equal(local.isProjectBusy(projectKey), false);
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'fired' });
    await runtime.stop();
    assert.deepEqual(busySamples, [true, false, false]); assert.equal(submits.length, 1); assert.equal(closes.length, 1);
    assert.equal(model.requests.length, 1); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    const state = await storage.stateStore.read(now);
    assert.equal(state.todayRunCount, 1); assert.equal(state.lastFireOutcome, 'no_plan');
    const history = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(history.length, 1); assert.equal(history[0].outcome, 'no_plan');
    await writeFile(join(home, 'busy-observations.json'), JSON.stringify({ busySamples, submits, closes, state, history,
      actualUserModelRequests: model.requests.length, actualUserTerminalEvents: userEvents.filter(event => event.type === 'turn_completed'),
      boundary: 'Actual local Gateway/AgentLoop user turn;native isProjectBusy;started AO Runtime manual test tick;controlled AO dispatch;admission-point only,no late-user reservation or provider/network acceptance' }, null, 2));
  } finally { release.resolve(); await Promise.allSettled(user ? [user] : []); await runtime.stop(); await local.dispose(); }
});
