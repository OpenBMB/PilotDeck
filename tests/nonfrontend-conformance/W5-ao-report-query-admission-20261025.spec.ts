import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { DiscoveryPlanService } from '../../src/always-on/web/DiscoveryPlanService.js';

async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file, { bigint: true })).mtimeNs }; }
async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-report-query-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  let effects = 0;
  const service = new DiscoveryPlanService({ pilotHome: home, resolveProjectId: () => paths.projectId,
    paths: { async extractProjectDirectory(name) { assert.equal(name, 'project'); return projectKey; } },
    sessions: { async getSessions() { effects++; return { sessions: [] }; } }, activity: { isSessionActive() { effects++; return false; } },
    events: { async appendRunEvent() { effects++; }, async appendRunLog() { effects++; }, async appendRunLogEvent() { effects++; }, formatLogLine() { effects++; return ''; } } });
  await mkdir(paths.reportsDir, { recursive: true }); await mkdir(join(paths.projectDir, 'plans'), { recursive: true });
  const report = join(paths.reportsDir, 'original.md'); await writeFile(report, '# Original report\n');
  return { service, paths, report, effects: () => effects };
}

test('W5 AO public report query bypasses native future schema and status admission while preserving original report and index', async t => {
  const f = await fixture(), results: string[] = [];
  const original = { id: 'plan', status: 'ready', reportFilePath: 'reports/original.md' };
  for (const [label, index] of [
    ['future-schema', { schemaVersion: 999, plans: [original] }],
    ['future-status', { schemaVersion: 1, plans: [{ ...original, status: 'future-status' }] }],
    ['missing-status', { schemaVersion: 1, plans: [{ id: 'plan', reportFilePath: 'reports/original.md' }] }],
  ] as const) {
    await writeFile(f.paths.planIndexFile, JSON.stringify(index));
    const before = await Promise.all([snapshot(f.paths.planIndexFile), snapshot(f.report)]);
    await assert.rejects(new DiscoveryPlanStore(f.paths).readIndex(), /Unsupported|Invalid/);
    assert.deepEqual(await f.service.readReport('project', 'plan'), { content: '# Original report\n' });
    assert.deepEqual(await Promise.all([snapshot(f.paths.planIndexFile), snapshot(f.report)]), before);
    results.push(label);
  }
  assert.equal(f.effects(), 0);
  t.diagnostic(JSON.stringify({ nativeRefusedPublicReportReturned: results, nativeAndReportRewrite: false, effects: 0,
    boundary: 'Existing future/missing-status overview evidence reused separately;this is actual readReport path only,not a future-schema compatibility policy or wire-authority acceptance' }));
});

test('W5 AO public report query preserves exact nullish refusal from index and body then recovers without rewrite', async t => {
  const f = await fixture();
  await writeFile(f.paths.planIndexFile, JSON.stringify({ schemaVersion: 1, plans: [{ id: 'plan', status: 'ready', reportFilePath: 'reports/original.md' }] }));
  const original = await Promise.all([snapshot(f.paths.planIndexFile), snapshot(f.report)]), nativeRead = fs.promises.readFile;
  const observations: Array<Record<string, unknown>> = [];
  try {
    for (const file of [f.paths.planIndexFile, f.report]) {
      for (const reason of [undefined, null]) {
        let attempts = 0;
        fs.promises.readFile = (async (...args: Parameters<typeof fs.promises.readFile>) => {
          if (String(args[0]) === file) { attempts++; throw reason; }
          return nativeRead(...args);
        }) as typeof fs.promises.readFile;
        const result = await f.service.readReport('project', 'plan').then(
          () => ({ rejected: false, reason: new Error('unexpected fulfillment') as unknown }), reason => ({ rejected: true, reason }));
        assert.equal(result.rejected, true); assert.equal(result.reason, reason); assert.equal(attempts, 1);
        observations.push({ stage: file === f.report ? 'body' : 'index', nullishReason: reason === null ? 'null' : 'undefined', attempts });
      }
    }
  } finally { fs.promises.readFile = nativeRead; }
  assert.deepEqual(await f.service.readReport('project', 'plan'), { content: '# Original report\n' });
  assert.deepEqual(await Promise.all([snapshot(f.paths.planIndexFile), snapshot(f.report)]), original);
  assert.equal(f.effects(), 0);
  t.diagnostic(JSON.stringify({ observations, exactNullishReasonsRetained: true, explicitRetry: true, bytesAndNsMtimeStable: true, effects: 0 }));
});
