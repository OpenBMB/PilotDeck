import assert from 'node:assert/strict';
import fs, { existsSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import type { DiscoveryScheduler } from '../../src/always-on/runtime/DiscoveryScheduler.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { AlwaysOnRunHistoryService } from '../../src/always-on/web/AlwaysOnRunHistoryService.js';

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-native-history-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  let logReads = 0;
  const service = () => new AlwaysOnRunHistoryService({ paths: { getAlwaysOnRoot(input) { assert.equal(input, projectKey); return paths.projectDir; } },
    logs: { async getAlwaysOnRunLog() { logReads++; return { content: '', truncated: false, size: 0 }; } } });
  const event = (runId: string) => ({ runId, kind: 'plan', sourceId: 'original-plan', title: 'Original', status: 'completed',
    timestamp: '2026-10-25T00:00:01Z', startedAt: '2026-10-25T00:00:00Z', output: 'Original result', metadata: { original: true } });
  return { home, projectKey, paths, service, event, logReads: () => logReads };
}

test('W5 original AO Runtime native history is preserved but absent from public legacy run history reader', async t => {
  const f = await fixture(), now = new Date('2026-10-25T00:00:00Z');
  const config = defaultAlwaysOnConfig(); config.projects[f.projectKey] = { enabled: true }; config.trigger.tickIntervalMinutes = 60;
  let ids = 0, submits = 0, closes = 0;
  const runtime = createAlwaysOnRuntime({ pilotHome: f.home, projectKey: f.projectKey, config, now: () => now,
    uuid: () => 'history-' + ++ids, logger: { info() {}, warn() {} },
    sessionCatalog: { async list() { return []; } }, sessionTranscriptReader: {
      async read() { assert.fail('Empty catalog'); }, async readUserPromptDigest() { assert.fail('Empty catalog'); } } });
  runtime.bindAgentGateway({ async *submitTurn() { submits++; yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
    async abortTurn() { assert.fail('No abort'); }, async closeSession() { closes++; } });
  try {
    await runtime.start();
    const scheduler = (runtime as unknown as { scheduler: DiscoveryScheduler }).scheduler;
    assert.deepEqual(await scheduler.runTickOnce(), { outcome: 'fired' }); await runtime.stop();
    const native = await readFile(f.paths.runHistoryFile, 'utf8'), before = (await stat(f.paths.runHistoryFile)).mtimeMs;
    const row = JSON.parse(native); assert.equal(row.runId, 'history-1'); assert.equal(row.outcome, 'no_plan'); assert.equal(row.schemaVersion, 1);
    const service = f.service(); assert.deepEqual(await service.getRunHistory(f.projectKey), { runs: [] });
    await assert.rejects(service.getRunHistoryDetail(f.projectKey, row.runId), { code: 'NOT_FOUND' });
    assert.equal(f.logReads(), 0); assert.equal(await readFile(f.paths.runHistoryFile, 'utf8'), native);
    assert.equal((await stat(f.paths.runHistoryFile)).mtimeMs, before);
    const ack = await service.appendRunEvent(f.projectKey, f.event('legacy-compatible')); assert.equal(ack?.runId, 'legacy-compatible');
    const mixed = await readFile(f.paths.runHistoryFile, 'utf8'), mixedMtime = (await stat(f.paths.runHistoryFile)).mtimeMs;
    assert.ok(mixed.startsWith(native));
    assert.deepEqual((await f.service().getRunHistory(f.projectKey)).runs.map(run => run.runId), ['legacy-compatible']);
    assert.equal((await f.service().getRunHistoryDetail(f.projectKey, 'legacy-compatible')).outputLog, 'Original result');
    assert.equal(await readFile(f.paths.runHistoryFile, 'utf8'), mixed); assert.equal((await stat(f.paths.runHistoryFile)).mtimeMs, mixedMtime);
    assert.equal(submits, 1); assert.equal(closes, 1); assert.equal(existsSync(f.paths.discoveryLockFile), false);
    t.diagnostic(JSON.stringify({ nativeProducer: 'original Runtime/Fire', nativeOutcome: 'no_plan', nativeRows: 1,
      legacyReaderNativeVisible: false, compatibleRowVisible: true, queryRewrite: false, submits, closes, providerCalls: 0 }));
  } finally { await runtime.stop(); }
});

test('W5 AO public history append acknowledges successor hidden after actual partial append refusal', async t => {
  const f = await fixture(), service = f.service();
  await service.appendRunEvent(f.projectKey, f.event('original'));
  const original = await readFile(f.paths.runHistoryFile, 'utf8');
  const append = fs.promises.appendFile, prefix = '{"runId":"partial';
  const refusal = Object.assign(new Error('original partial AO run history append refusal'), { code: 'EIO' }); let attempts = 0;
  fs.promises.appendFile = (async (...args: Parameters<typeof fs.promises.appendFile>) => {
    if (String(args[0]) === f.paths.runHistoryFile) { attempts++; await append(f.paths.runHistoryFile, prefix); throw refusal; }
    return append(...args);
  }) as typeof fs.promises.appendFile;
  syncBuiltinESMExports();
  try { await assert.rejects(service.appendRunEvent(f.projectKey, f.event('failed')), error => error === refusal); }
  finally { fs.promises.appendFile = append; syncBuiltinESMExports(); }
  const acknowledged = await f.service().appendRunEvent(f.projectKey, f.event('acknowledged-next')); assert.equal(acknowledged?.runId, 'acknowledged-next');
  const raw = await readFile(f.paths.runHistoryFile, 'utf8'); assert.equal(raw, original + prefix + JSON.stringify(acknowledged) + '\n');
  const before = (await stat(f.paths.runHistoryFile)).mtimeMs;
  assert.deepEqual((await f.service().getRunHistory(f.projectKey)).runs.map(run => run.runId), ['original']);
  await assert.rejects(f.service().getRunHistoryDetail(f.projectKey, 'acknowledged-next'), { code: 'NOT_FOUND' });
  assert.equal(await readFile(f.paths.runHistoryFile, 'utf8'), raw); assert.equal((await stat(f.paths.runHistoryFile)).mtimeMs, before);
  await f.service().appendRunEvent(f.projectKey, { ...f.event('later'), startedAt: '2026-10-25T00:00:02Z' });
  assert.deepEqual((await f.service().getRunHistory(f.projectKey)).runs.map(run => run.runId), ['later', 'original']);
  assert.equal(attempts, 1); assert.equal(f.logReads(), 0);
  t.diagnostic(JSON.stringify({ actualPartialDiskAppend: true, exactEio: true, acknowledgedSuccessor: true,
    acknowledgedReadable: false, laterLineReadable: true, automaticRecovery: false, effects: 0 }));
});
