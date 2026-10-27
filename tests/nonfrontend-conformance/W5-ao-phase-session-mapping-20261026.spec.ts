import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { createAlwaysOnEntitySource } from '../../src/always-on/storage/AlwaysOnEntitySource.js';

test('W5 phase mapping requires original project phase admission and preserves parent identity without query writes', async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'mapping-controls-'));
  const project = join(home, 'project:run=embedded'), parent = 'parent:run=original';
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: project });
  const store = new AlwaysOnEventStore(paths), timestamp = '2026-10-20T00:00:00.000Z';
  const event = { schemaVersion: 1 as const, eventId: 'original-admission', runId: parent, projectKey: project,
    phase: 'execution_started' as const, timestamp };
  await store.appendEvent(event);
  const read = (sessionId: string, operationId?: string) => {
    const scope = { projectId: project, sessionId };
    return createAlwaysOnEntitySource({ paths, scope }).read({ scope, limit: 10, operationId });
  };
  const before = await readFile(paths.eventsFile), mtime = (await stat(paths.eventsFile, { bigint: true })).mtimeNs;
  const sessionId = DiscoveryFire.deriveExecutionSessionKey(project, parent);
  const page = await read(sessionId, parent);
  assert.equal(page.completeness, 'complete'); assert.deepEqual(page.reasons, []);
  assert.equal(page.records.length, 1);
  assert.equal((page.records[0].data.entityChange as any).entity.id, parent);
  assert.equal(page.records[0].correlation.sessionId, sessionId);
  assert.equal(page.records[0].correlation.operationId, parent);
  assert.ok(page.records[0].eventId.endsWith(':phase:original-admission'));
  for (const missing of [DiscoveryFire.deriveReportSessionKey(project, parent),
    DiscoveryFire.deriveExecutionSessionKey(project, 'missing'),
    DiscoveryFire.deriveExecutionSessionKey(join(home, 'foreign'), parent), 'always-on/execute:malformed']) {
    const missingPage = await read(missing);
    assert.equal(missingPage.completeness, 'incomplete');
    assert.deepEqual(missingPage.reasons, ['always_on_session_mapping_incomplete']); assert.deepEqual(missingPage.records, []);
  }
  assert.deepEqual(await readFile(paths.eventsFile), before);
  assert.equal((await stat(paths.eventsFile, { bigint: true })).mtimeNs, mtime);
  // A foreign project event placed in this file cannot establish a local phase mapping.
  const foreign = join(home, 'foreign');
  await writeFile(paths.eventsFile, JSON.stringify({ ...event, projectKey: foreign }) + '\n');
  const deniedMapping = await read(DiscoveryFire.deriveExecutionSessionKey(foreign, parent));
  assert.equal(deniedMapping.completeness, 'incomplete'); assert.deepEqual(deniedMapping.records, []);
  assert.deepEqual((await read(parent)).records, []);
  const otherPaths = resolveAlwaysOnPaths({ pilotHome: home, projectKey: foreign });
  await mkdir(otherPaths.projectDir, { recursive: true });
  assert.throws(() => createAlwaysOnEntitySource({ paths: otherPaths, scope: { projectId: project, sessionId } }), /project scope mismatch/);
});
