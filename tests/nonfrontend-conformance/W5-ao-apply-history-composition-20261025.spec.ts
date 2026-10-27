import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { WorkCycleStore } from '../../src/always-on/storage/WorkCycleStore.js';
import { AlwaysOnRunHistoryService, type RunEvent } from '../../src/always-on/web/AlwaysOnRunHistoryService.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file, { bigint: true })).mtimeNs }; }

test('W5 AO actual plan queue and history service composition returns token after native sink rejects cycle-apply kind', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-apply-history-composition-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const plans = new DiscoveryPlanStore(paths), cycles = new WorkCycleStore(paths), now = new Date('2026-10-25T03:00:00Z');
  const workspace = { runId: 'original-run', strategy: 'snapshot-copy' as const, cwd: join(home, 'workspace'), projectKey, metadata: {} };
  await cycles.create(workspace, workspace.runId, 'original-cycle', now); await cycles.addPlan('original-cycle', 'original-plan');
  await plans.upsert({ id: 'original-plan', title: 'Original', status: 'completed', createdAt: now.toISOString(),
    summary: '', rationale: '', dedupeKey: 'original', sourceRunId: workspace.runId, planFilePath: 'plans/original-plan.md', workCycleId: 'original-cycle' });
  let logReads = 0;
  const makeHistory = () => new AlwaysOnRunHistoryService({ paths: { getAlwaysOnRoot(root) { assert.equal(root, projectKey); return paths.projectDir; } },
    logs: { async getAlwaysOnRunLog() { logReads++; return { content: '', truncated: false, size: 0 }; } } });
  const history = makeHistory();
  const accepted = await history.appendRunEvent(projectKey, { runId: 'existing-compatible', kind: 'plan', sourceId: 'original-plan',
    title: 'Original', status: 'completed', timestamp: now.toISOString(), metadata: {} });
  assert.equal(accepted?.runId, 'existing-compatible');
  const before = await snapshot(paths.runHistoryFile), planBefore = await snapshot(paths.planIndexFile);
  const offered: Record<string, unknown>[] = [], acknowledgments: Array<RunEvent | null> = [];
  const service = new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
    sessions: { async getSessions() { return { sessions: [] }; } }, activity: { isSessionActive: () => false },
    events: { async appendRunEvent(root, event) {
      offered.push(structuredClone(event)); const ack = await history.appendRunEvent(root, event); acknowledgments.push(ack); return ack;
    }, async appendRunLog() { assert.fail('No log append'); }, async appendRunLogEvent() { assert.fail('No log event'); }, formatLogLine() { return ''; } } });
  const queued = await service.queueCycleApply('project', 'original-cycle');
  assert.equal(queued.cycle.status, 'applying'); assert.equal(queued.projectRoot, projectKey);
  assert.equal(offered.length, 1); assert.equal(offered[0].kind, 'cycle-apply'); assert.equal(offered[0].status, 'queued');
  assert.equal(offered[0].sourceId, 'original-cycle'); assert.equal(offered[0].runId, queued.executionToken);
  assert.deepEqual(acknowledgments, [null]);
  assert.equal((await new WorkCycleStore(paths).getRecord('original-cycle'))?.status, 'applying');
  assert.deepEqual(await snapshot(paths.planIndexFile), planBefore);
  assert.deepEqual(await snapshot(paths.runHistoryFile), before);
  assert.deepEqual((await makeHistory().getRunHistory(projectKey)).runs.map(run => run.runId), ['existing-compatible']);
  await assert.rejects(makeHistory().getRunHistoryDetail(projectKey, queued.executionToken), { code: 'NOT_FOUND' });
  const afterQueue = await snapshot(paths.cycleIndexFile);
  await assert.rejects(service.queueCycleApply('project', 'original-cycle'), { code: 'INVALID_STATE' });
  assert.deepEqual(await snapshot(paths.cycleIndexFile), afterQueue);
  assert.equal(offered.length, 1); assert.equal(logReads, 0);
  assert.equal((await service.updateCycleExecution('project', 'original-cycle', { status: 'result_unknown', executionToken: queued.executionToken })).cycle.status, 'result_unknown');
  assert.deepEqual(await snapshot(paths.runHistoryFile), before);
  assert.equal(offered.length, 1); assert.equal((await new DiscoveryPlanStore(paths).getRecord('original-plan'))?.status, 'completed');
  t.diagnostic(JSON.stringify({ offeredKind: offered[0].kind, sinkAck: acknowledgments[0], publicTokenReturned: true,
    coldCycleAfterQueue: 'applying', coldHistoryTokenPresent: false, explicitRequeue: 'INVALID_STATE',
    finalCycle: 'result_unknown', finalHistoryUnchanged: true, logReads, gatewayApplyCalls: 0,
    boundary: 'Actual native service-to-service composition equivalent to inspected backend wrapper injection;not UI route execution,Gateway apply,provider effect or durable receipt requirement approval' }));
});
