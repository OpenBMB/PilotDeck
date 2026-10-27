import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { WebSocketServer } from 'ws';
import { GatewayWsConnection } from '../../src/gateway/server/GatewayWsConnection.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

const root = process.env.W8_DISCOVERY_ARTIFACT!;
assert.ok(root && process.env.HOME!.startsWith(root) && process.env.PILOT_HOME!.startsWith(root));
const pilotHome = process.env.PILOT_HOME!;
const cases = new Map<string, { mode: string; calls: number; token?: string; release: () => void; entered: Promise<void> }>();
const receipts: unknown[] = [];
let web: import('node:http').Server;
let wire: WebSocketServer;
const barrier = () => { let release!: () => void; const promise = new Promise<void>(r => { release = r; }); return { promise, release }; };
const snapshot = (file: string) => ({ bytes: fs.readFileSync(file), mtimeNs: fs.statSync(file, { bigint: true }).mtimeNs });

before(async () => {
  wire = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  wire.on('connection', socket => new GatewayWsConnection({
    onMessage: handler => socket.on('message', data => handler(data.toString())),
    onClose: handler => socket.on('close', handler), sendText: text => socket.send(text), close: (code, reason) => socket.close(code, reason),
  }, { token: 'private-w8-discovery', serverVersion: 'source', gateway: {
    async describeServer() { return { serverVersion: 'source-controlled-apply', capabilities: [] }; },
    // The RPC boundary is controlled; no model, apply agent, or session is created.
    async alwaysOnApply(input: { projectKey: string; workCycleId: string }) {
      const scene = cases.get(input.projectKey)!; assert.ok(scene); scene.calls++;
      const paths = resolveAlwaysOnPaths({ pilotHome, projectKey: input.projectKey });
      const cycle = await new WorkCycleStore(paths).getRecord(input.workCycleId);
      assert.equal(cycle?.status, 'applying'); assert.ok(cycle?.executionToken);
      scene.token = cycle.executionToken;
      scene.release(); await scene.entered;
      if (scene.mode === 'throw') throw Error('Controlled Gateway apply rejection');
      if (scene.mode === 'error') return { sessionKey: '', error: { code: 'controlled_apply_error', message: 'Controlled owner error' } };
      return { sessionKey: 'receipt-only-no-session-created' };
    },
  } as never }));
  await new Promise<void>(resolve => wire.once('listening', resolve));
  process.env.PILOTDECK_GATEWAY_URL = `ws://127.0.0.1:${(wire.address() as { port: number }).port}`;
  process.env.PILOTDECK_GATEWAY_TOKEN_PATH = path.join(root, 'gateway-token');
  fs.writeFileSync(process.env.PILOTDECK_GATEWAY_TOKEN_PATH, 'private-w8-discovery');
  const express = createRequire(new URL('../../ui/package.json', import.meta.url))('express');
  const app = express();
  const projectsModule: unknown = await import(new URL('../../ui/server/routes/projects.js', import.meta.url).href);
  assert.ok(projectsModule && typeof projectsModule === 'object' && 'default' in projectsModule);
  assert.equal(typeof projectsModule.default, 'function');
  app.use('/projects', projectsModule.default);
  web = app.listen(0, '127.0.0.1'); await new Promise<void>(r => web.once('listening', r));
  // Fail once at setup if the controlled Gateway does not complete real hello.
  const bridgeModule: unknown = await import(new URL('../../ui/server/pilotdeck-bridge.js', import.meta.url).href);
  assert.ok(bridgeModule && typeof bridgeModule === 'object' && 'getPilotDeckGateway' in bridgeModule);
  assert.ok(typeof bridgeModule.getPilotDeckGateway === 'function');
  await bridgeModule.getPilotDeckGateway();
});

after(async () => {
  if (web) await new Promise<void>(resolve => web.close(() => resolve()));
  for (const socket of wire?.clients ?? []) socket.terminate();
  if (wire) await new Promise<void>(resolve => wire.close(() => resolve()));
  fs.writeFileSync(path.join(root, 'web-receipts.json'), JSON.stringify({ receipts, actualWebCallback: true,
    nativeStores: true, physicalSnapshotWorkspaceCleanup: true, controlledGatewayApply: true,
    modelRequests: 0, sessionsCreated: 0, wholeFacetPass: false }, null, 2));
});

async function fixture(mode: string, selected: string) {
  const sceneRoot = path.join(root, `${mode}-${selected}`), projectKey = path.join(sceneRoot, 'project');
  fs.mkdirSync(projectKey, { recursive: true });
  const paths = resolveAlwaysOnPaths({ pilotHome, projectKey });
  const cycles = new WorkCycleStore(paths), plans = new DiscoveryPlanStore(paths), state = new DiscoveryStateStore(paths);
  const now = new Date();
  for (const id of ['target', 'other']) {
    const cwd = path.join(sceneRoot, `${id}-workspace`); fs.mkdirSync(cwd);
    fs.writeFileSync(path.join(cwd, 'owned-marker'), id);
    await cycles.create({ runId: `${id}-run`, strategy: 'snapshot-copy', cwd, projectKey, metadata: {} }, `${id}-run`, id, now);
    await cycles.addPlan(id, `${id}-plan`);
    await plans.upsert({ id: `${id}-plan`, title: id, status: 'completed', createdAt: now.toISOString(),
      summary: '', rationale: '', dedupeKey: id, sourceRunId: `${id}-run`, planFilePath: `plans/${id}-plan.md`, workCycleId: id });
  }
  await state.write({ ...defaultDiscoveryState(now), todayRunCount: 4, consecutiveFailures: 2, lastRunId: 'unrelated-run',
    dormant: { since: now.toISOString(), lastBaselineAt: now.toISOString() },
    ...(selected === 'none' ? {} : { activeWorkCycleId: selected }) });
  const beforeState = await state.read(now), stateFile = snapshot(paths.stateFile);
  const otherCycle = await cycles.getRecord('other'), otherPlan = await plans.getRecord('other-plan');
  return { sceneRoot, projectKey, paths, cycles, plans, state, now, beforeState, stateFile, otherCycle, otherPlan };
}

function url(projectKey: string, operation: string) {
  return `http://127.0.0.1:${(web.address() as { port: number }).port}/projects/${encodeURIComponent(projectKey)}/work-cycles/target/${operation}`;
}

for (const mode of ['success', 'error', 'throw', 'archive']) for (const selected of ['target', 'other', 'none']) {
  test(`real projects HTTP ${mode} retains ${selected} pointer scope and admitted token`, async () => {
    const f = await fixture(mode, selected);
    const entered = barrier(), resume = barrier();
    const scene = { mode, calls: 0, release: entered.release, entered: resume.promise, token: undefined as string | undefined };
    if (mode !== 'archive') cases.set(f.projectKey, scene);
    const pending = fetch(url(f.projectKey, mode === 'archive' ? 'archive' : 'apply'), { method: 'POST', signal: AbortSignal.timeout(20000) });
    pending.catch(() => {});
    if (mode !== 'archive') {
      await Promise.race([entered.promise, pending.then(async response => {
        if (scene.calls === 0) throw Error(`Route returned before original RPC: ${response.status} ${await response.clone().text()}`);
      })]);
      try {
        const files = [f.paths.cycleIndexFile, f.paths.planIndexFile, f.paths.stateFile];
        const before = files.map(snapshot);
        // The new attempt must reject omitted tokens before any native effect.
        // Only the rejection probe uses injected unreachable dependencies; Web callback above is untouched.
        const rejectProbe = new DiscoveryPlanService({ pilotHome,
          resolveProjectId: () => f.paths.projectId, paths: { async extractProjectDirectory() { return f.projectKey; } },
          sessions: { async getSessions() { assert.fail('No session query expected'); } },
          activity: { isSessionActive() { assert.fail('No activity query expected'); } },
          events: { async appendRunEvent() { assert.fail('No event write expected'); }, async appendRunLog() { assert.fail(); },
            async appendRunLogEvent() { assert.fail(); }, formatLogLine() { assert.fail(); } },
          workspace: { async applyWorktreeChanges() { assert.fail('No apply expected'); }, async disposeWorkspace() { assert.fail('No cleanup expected'); } },
          state: { async clearActiveWorkCycleId() { assert.fail('Tokenless must refuse before callback'); } },
        });
        for (const status of ['completed', 'failed']) {
          await assert.rejects(rejectProbe.updateCycleExecution(f.projectKey, 'target', { status }), { code: 'INVALID_STATE' });
          assert.deepEqual(files.map(snapshot), before);
        }
      } finally { resume.release(); }
    }
    const response = await pending; const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    if (mode === 'success') assert.equal(body.sessionKey, 'receipt-only-no-session-created');
    if (mode === 'error') assert.equal(body.error.code, 'controlled_apply_error');
    if (mode === 'throw') assert.equal(body.error.code, 'apply_error');
    if (mode === 'archive') assert.deepEqual(body, { archived: true });
    const terminal = mode === 'success' || mode === 'archive';
    const coldCycle = await new WorkCycleStore(f.paths).getRecord('target');
    assert.equal(coldCycle?.status, mode === 'success' ? 'applied' : mode === 'archive' ? 'archived' : 'active');
    if (mode !== 'archive') { assert.ok(scene.token); assert.equal(coldCycle?.executionToken, scene.token); assert.equal(scene.calls, 1); }
    const coldState = await new DiscoveryStateStore(f.paths).read(f.now);
    assert.deepEqual(coldState, terminal && selected === 'target' ? { ...f.beforeState, activeWorkCycleId: undefined } : f.beforeState);
    if (!terminal || selected !== 'target') assert.deepEqual(snapshot(f.paths.stateFile), f.stateFile);
    assert.deepEqual(await new WorkCycleStore(f.paths).getRecord('other'), f.otherCycle);
    assert.deepEqual(await new DiscoveryPlanStore(f.paths).getRecord('other-plan'), f.otherPlan);
    assert.equal(fs.readFileSync(path.join(f.sceneRoot, 'other-workspace/owned-marker'), 'utf8'), 'other');
    assert.equal(fs.existsSync(path.join(f.sceneRoot, 'target-workspace')), !terminal);
    assert.equal((await new DiscoveryPlanStore(f.paths).getRecord('target-plan'))?.status, terminal ? 'archived' : 'completed');
    receipts.push({ mode, selected, http: response.status, token: scene.token ?? null, gatewayCalls: scene.calls,
      coldStatus: coldCycle?.status, activePointer: coldState.activeWorkCycleId ?? null,
      pointerOutsideTargetBytesAndNsMtimeUnchanged: selected !== 'target' || !terminal,
      tokenlessCompletedAndFailedRejectedBeforeMutation: mode !== 'archive', otherCyclePlanWorkspacePreserved: true,
      targetWorkspacePhysicallyAbsent: terminal });
  });
}
