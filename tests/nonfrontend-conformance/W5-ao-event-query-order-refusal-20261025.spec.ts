import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdir, mkdtemp, readFile, rename, rmdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';

async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file, { bigint: true })).mtimeNs }; }
async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-event-query-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const store = new AlwaysOnEventStore(paths);
  const event = { schemaVersion: 1 as const, eventId: 'original', runId: 'parent', projectKey,
    phase: 'run_completed' as const, timestamp: '2026-10-25T03:00:00Z' };
  return { paths, store, event };
}

test('W5 AO native event query sorts timestamp strings before limit while since uses actual instants and duplicate ids remain', async t => {
  const f = await fixture();
  const older = { ...f.event, eventId: 'older-offset', timestamp: '2026-10-25T12:00:00+09:00' };
  const newer = { ...f.event, eventId: 'newer-utc', timestamp: '2026-10-25T04:00:00Z' };
  assert.ok(Date.parse(older.timestamp) < Date.parse(newer.timestamp));
  await f.store.appendEvent(older); await f.store.appendEvent(newer); await f.store.appendEvent(newer);
  const original = await snapshot(f.paths.eventsFile), cold = new AlwaysOnEventStore(f.paths);
  assert.deepEqual((await cold.readEvents()).map(e => e.eventId), ['older-offset', 'newer-utc', 'newer-utc']);
  assert.deepEqual((await cold.readEvents({ limit: 1 })).map(e => e.eventId), ['older-offset']);
  assert.deepEqual((await cold.readEvents({ since: '2026-10-25T03:30:00Z', limit: 1 })).map(e => e.eventId), ['newer-utc']);
  assert.deepEqual((await cold.readEvents({ since: '2026-10-25T04:00:00Z' })).map(e => e.eventId), ['newer-utc', 'newer-utc']);
  assert.deepEqual(await snapshot(f.paths.eventsFile), original);
  t.diagnostic(JSON.stringify({ durableLines: 3, duplicatedEventIdRetained: true, lexicographicLimitSelectsOlderInstant: true,
    sinceFiltersActualInstantsInclusively: true, queryRewrite: false,
    boundary: 'Native concrete event store only;Runtime producers use ISO UTC. No production readEvents caller established,real transport reordering or event dedup policy inferred' }));
});

test('W5 AO native event query preserves EISDIR and object refusal but replaces nullish refusal with TypeError then explicitly recovers', async t => {
  const f = await fixture(); await f.store.appendEvent(f.event);
  const original = await snapshot(f.paths.eventsFile), backup = f.paths.eventsFile + '.fixture-backup';
  await rename(f.paths.eventsFile, backup); await mkdir(f.paths.eventsFile);
  try {
    await assert.rejects(new AlwaysOnEventStore(f.paths).readEvents(), { code: 'EISDIR' });
    assert.deepEqual(await snapshot(backup), original);
  } finally { await rmdir(f.paths.eventsFile); await rename(backup, f.paths.eventsFile); }
  const nativeRead = fs.promises.readFile, refusal = new Error('original event read refusal');
  let attempts = 0;
  try {
    for (const reason of [refusal, undefined, null]) {
      fs.promises.readFile = (async (...args: Parameters<typeof fs.promises.readFile>) => {
        if (String(args[0]) === f.paths.eventsFile) { attempts++; throw reason; }
        return nativeRead(...args);
      }) as typeof fs.promises.readFile;
      syncBuiltinESMExports();
      const outcome = await new AlwaysOnEventStore(f.paths).readEvents().then(
        () => ({ rejected: false, reason: undefined as unknown }), reason => ({ rejected: true, reason }));
      assert.equal(outcome.rejected, true);
      if (reason === refusal) assert.equal(outcome.reason, refusal);
      else { assert.ok(outcome.reason instanceof TypeError); assert.match(outcome.reason.message, /code/); }
    }
  } finally { fs.promises.readFile = nativeRead; syncBuiltinESMExports(); }
  assert.equal(attempts, 3); assert.deepEqual(await snapshot(f.paths.eventsFile), original);
  assert.deepEqual(await new AlwaysOnEventStore(f.paths).readEvents(), [f.event]);
  assert.deepEqual(await snapshot(f.paths.eventsFile), original);
  t.diagnostic(JSON.stringify({ nativeEisdirPreserved: true, originalErrorPreserved: true, nullishReasonsReplaced: 2,
    refusedReads: attempts, explicitColdRetry: true, originalBytesAndNsMtimeRetained: true,
    boundary: 'Native directory obstruction plus controlled readFile refusal;no OS nullish rejection or public Runtime/Gateway event-query path claimed' }));
});
