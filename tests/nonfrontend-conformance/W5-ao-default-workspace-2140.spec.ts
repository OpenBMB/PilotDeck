import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { DEFAULT_SNAPSHOT_MAX_BYTES, parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

test('W5 2140 parsed removed workspace knobs cannot override native default runtime snapshot selection budget or ignores', async () => {
  const home = await mkdtemp(join(root, 'ao-default-workspace-')), projectKey = join(home, 'project');
  await mkdir(projectKey); const source = join(projectKey, 'original.txt'); await writeFile(source, 'original default registry project\n');
  const sourceMtime = (await stat(source)).mtimeMs;
  for (const name of ['.git', 'node_modules', 'dist', '.pilotdeck', '.pilotdeck-always-on']) {
    await mkdir(join(projectKey, name)); await writeFile(join(projectKey, name, 'ignored.txt'), 'original ignored input\n');
  }
  const diagnostics: PilotConfigDiagnostic[] = [];
  const config = parseAlwaysOnConfig({ workspace: { strategy: 'git-worktree', maxBytes: 1, ignorePaths: ['original.txt'] },
    projects: { [projectKey]: { enabled: true, workspace: { strategy: 'unavailable-provider', maxBytes: 1, ignorePaths: [] } } } }, diagnostics);
  assert.ok(config); assert.equal(DEFAULT_SNAPSHOT_MAX_BYTES, 1024 * 1024 * 1024);
  assert.deepEqual(Object.keys(config).sort(), ['projects', 'trigger']);
  assert.deepEqual(config.projects[projectKey], { enabled: true });
  assert.deepEqual(diagnostics.map(row => ({ code: row.code, severity: row.severity, path: row.path, recoverable: row.recoverable })), [
    { code: 'ALWAYS_ON_FIELD_REMOVED', severity: 'warning', path: 'alwaysOn.workspace', recoverable: true },
    { code: 'ALWAYS_ON_FIELD_REMOVED', severity: 'warning', path: `alwaysOn.projects.${projectKey}.workspace`, recoverable: true },
  ]);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original default workspace plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Default', status: 'ready', createdAt: now.toISOString(),
    summary: 'Local', rationale: 'Local', dedupeKey: 'default', sourceRunId: 'original', planFilePath });
  const contexts = new AlwaysOnRunContextRegistry(), overrides = new SessionConfigOverrides();
  const submits: string[] = [], closes: string[] = []; let ids = 0, workspace = '';
  const runtime = createAlwaysOnRuntime({ config, pilotHome: home, projectKey,
    now: () => now, uuid: () => ++ids === 1 ? 'default-parent' : 'default-cycle',
    runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submits.push(input.runId!);
    if (input.runId === 'default-parent.workspace') assert.equal(contexts.get(input.sessionKey)?.kind, 'workspace');
    else {
      workspace = overrides.get(input.sessionKey)!.cwd!; assert.equal(workspace, join(storage.paths.snapshotsDir, 'default-parent'));
      assert.deepEqual(await readdir(workspace), ['original.txt']);
      assert.equal(await readFile(join(workspace, 'original.txt'), 'utf8'), 'original default registry project\n');
      assert.ok(['default-parent.execute', 'default-parent.report'].includes(input.runId!));
    }
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  try { assert.equal((await runtime.rerunPlan({ projectKey, planId: 'plan' })).error, undefined); } finally { await runtime.stop(); }
  assert.deepEqual(submits, ['default-parent.workspace', 'default-parent.execute', 'default-parent.report']);
  assert.equal(closes.length, 3); assert.deepEqual(contexts.list(), []); assert.ok(closes.every(key => overrides.get(key) === undefined));
  const cycle = await new WorkCycleStore(storage.paths).getRecord('default-cycle'); assert.ok(cycle);
  assert.equal(cycle.workspace.strategy, 'snapshot-copy'); assert.equal(cycle.workspace.cwd, workspace);
  assert.ok(Number(cycle.workspace.metadata.baseSize) > 1); assert.deepEqual(cycle.planIds, ['plan']);
  assert.equal(cycle.createdByRunId, 'default-parent');
  assert.equal((await new DiscoveryStateStore(storage.paths).read(now)).activeWorkCycleId, cycle.id);
  const plan = await new DiscoveryPlanStore(storage.paths).getRecord('plan');
  assert.equal(plan?.workCycleId, cycle.id); assert.equal(plan?.status, 'completed_no_report');
  const history = JSON.parse((await readFile(storage.paths.runHistoryFile, 'utf8')).trim());
  assert.equal(history.runId, 'default-parent'); assert.equal(history.workCycleId, cycle.id); assert.equal(history.workspace.handle, workspace);
  assert.equal(await readFile(source, 'utf8'), 'original default registry project\n'); assert.equal((await stat(source)).mtimeMs, sourceMtime);
  assert.equal(existsSync(storage.paths.worktreesDir), false); assert.equal(await readFile(planFilePath, 'utf8'), '# Original default workspace plan');
});
