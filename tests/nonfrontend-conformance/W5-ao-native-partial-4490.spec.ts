import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { DiscoveryPlanStore } from '../../src/always-on/storage/DiscoveryPlanStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import type { AlwaysOnPhaseEvent, DiscoveryPlanRecord } from '../../src/always-on/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
test('W5 4490 native AO partial index write rejects exact reason and queued successor refuses damaged cold state', async () => {
  const home = await mkdtemp(join(root!, 'ao-index-')), projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }), store = new DiscoveryPlanStore(paths);
  const record: DiscoveryPlanRecord = { id: 'original', title: 'Original', createdAt: '2026-10-24T00:00:00Z', status: 'ready',
    summary: 'Original summary', rationale: 'Original rationale', dedupeKey: 'original', sourceRunId: 'run', planFilePath: 'plans/original.md' };
  await store.upsert(record); const original = await readFile(paths.planIndexFile);
  const next = { ...record, id: 'successor', dedupeKey: 'successor' };
  const nativeWrite = fs.promises.writeFile, entered = deferred(), release = deferred();
  const refusal = Object.assign(new Error('original partial index refusal'), { code: 'EIO' });
  const prefix = '{"schemaVersion":1,"plans":['; let writes = 0;
  fs.promises.writeFile = (async (...args: Parameters<typeof fs.promises.writeFile>) => {
    if (String(args[0]) === paths.planIndexFile) {
      writes++; await nativeWrite(paths.planIndexFile, prefix); entered.resolve(); await release.promise; throw refusal;
    }
    return nativeWrite(...args);
  }) as typeof fs.promises.writeFile;
  syncBuiltinESMExports();
  const first = store.updateStatus('original', { status: 'completed' });
  const firstRejected = assert.rejects(first, error => error === refusal);
  let second: Promise<unknown> | undefined;
  try {
    await entered.promise;
    second = new DiscoveryPlanStore(paths).upsert(next);
    const secondRejected = assert.rejects(second, error => error instanceof Error && /Invalid Always-On plan index JSON/.test(error.message) && error.cause instanceof SyntaxError);
    release.resolve(); await firstRejected; await secondRejected;
    assert.equal(writes, 1); assert.equal(await readFile(paths.planIndexFile, 'utf8'), prefix);
    const damagedMtime = (await stat(paths.planIndexFile)).mtimeMs;
    await assert.rejects(new DiscoveryPlanStore(paths).readIndex(), /recovery is required/);
    assert.equal((await stat(paths.planIndexFile)).mtimeMs, damagedMtime);
    fs.promises.writeFile = nativeWrite; syncBuiltinESMExports();
    await assert.rejects(store.upsert(next), /Invalid Always-On plan index JSON/);
    assert.equal(await readFile(paths.planIndexFile, 'utf8'), prefix);
    // Explicit fixture restoration is external recovery, not an automatic store repair.
    await writeFile(paths.planIndexFile, original);
    assert.equal((await store.upsert(next)).id, 'successor');
    assert.deepEqual((await new DiscoveryPlanStore(paths).readIndex()).plans.map(p => [p.id, p.status]), [['original', 'ready'], ['successor', 'ready']]);
    console.log(JSON.stringify({ exactReason: true, writes, queuedSuccessor: 'cold-parse-refusal', nativeRetry: 'refuses-until-external-restoration', noFalseCompletedStatus: true }));
  } finally { release.resolve(); await Promise.allSettled([first, ...(second ? [second] : [])]); fs.promises.writeFile = nativeWrite; syncBuiltinESMExports(); }
});

test('W5 4490 native AO unterminated partial event append hides the next acknowledged event until a fresh line', async () => {
  const home = await mkdtemp(join(root!, 'ao-events-')), projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }), store = new AlwaysOnEventStore(paths);
  const event = (eventId: string, phase: AlwaysOnPhaseEvent['phase']): AlwaysOnPhaseEvent => ({
    schemaVersion: 1, eventId, runId: 'run', projectKey, phase, timestamp: '2026-10-24T00:00:00Z' });
  const original = event('original', 'discovery_started'), failed = event('failed', 'plan_produced');
  const next = event('acknowledged-next', 'execution_started'), later = event('later', 'run_completed');
  await store.appendEvent(original);
  const nativeAppend = fs.promises.appendFile, refusal = Object.assign(new Error('original partial append refusal'), { code: 'EIO' });
  const prefix = '{"schemaVersion":1,"eventId":"partial'; let attempts = 0;
  fs.promises.appendFile = (async (...args: Parameters<typeof fs.promises.appendFile>) => {
    if (String(args[0]) === paths.eventsFile) { attempts++; await nativeAppend(paths.eventsFile, prefix); throw refusal; }
    return nativeAppend(...args);
  }) as typeof fs.promises.appendFile;
  syncBuiltinESMExports();
  try { await assert.rejects(store.appendEvent(failed), error => error === refusal); }
  finally { fs.promises.appendFile = nativeAppend; syncBuiltinESMExports(); }
  assert.equal(attempts, 1);
  await store.appendEvent(next);
  const cold = new AlwaysOnEventStore(paths), raw = await readFile(paths.eventsFile, 'utf8'), mtime = (await stat(paths.eventsFile)).mtimeMs;
  assert.equal(raw, JSON.stringify(original) + '\n' + prefix + JSON.stringify(next) + '\n');
  assert.deepEqual((await cold.readEvents()).map(e => e.eventId), ['original']);
  assert.equal((await stat(paths.eventsFile)).mtimeMs, mtime); assert.equal(await readFile(paths.eventsFile, 'utf8'), raw);
  await store.appendEvent(later);
  assert.deepEqual(new Set((await new AlwaysOnEventStore(paths).readEvents()).map(e => e.eventId)), new Set(['original', 'later']));
  assert.ok((await readFile(paths.eventsFile, 'utf8')).includes(JSON.stringify(next)));
  console.log(JSON.stringify({ attempts, exactReason: true, acknowledgedNextBytesPresent: true, acknowledgedNextReadable: false, laterFreshLineReadable: true, readDoesNotRepair: true }));
});
