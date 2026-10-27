import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtemp, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths, runEventsPath } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { DiscoveryReportStore } from '../../src/always-on/storage/DiscoveryReportStore.js';
import type { AlwaysOnPhaseEvent, DiscoveryRunHistoryEvent } from '../../src/always-on/protocol/types.js';

function gate() { let resolve!: () => void; return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() }; }

test('W5 AO native phase history and per-run append serialize caller changes after held directory admission', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-append-input-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const phase: AlwaysOnPhaseEvent = { schemaVersion: 1, eventId: 'original-event', runId: 'original-parent', projectKey,
    timestamp: '2026-10-25T03:00:00Z', phase: 'run_failed', error: { code: 'original', message: 'Original' } };
  const history: DiscoveryRunHistoryEvent = { schemaVersion: 1, runId: 'original-parent',
    startedAt: '2026-10-25T03:00:00Z', outcome: 'failed', error: { code: 'original', message: 'Original' } };
  const payload = { runId: 'original-parent', data: { message: 'Original' } };
  const cases = [
    { label: 'phase', file: paths.eventsFile, input: phase,
      append: () => new AlwaysOnEventStore(paths).appendEvent(phase),
      mutate: () => { phase.eventId = 'late-event'; phase.runId = 'late-parent'; phase.projectKey = join(home, 'other-project'); phase.error!.message = 'Late phase'; },
      check: (saved: Record<string, unknown>) => { assert.equal(saved.eventId, 'late-event'); assert.equal(saved.runId, 'late-parent'); assert.equal(saved.projectKey, join(home, 'other-project')); } },
    { label: 'history', file: paths.runHistoryFile, input: history,
      append: () => new DiscoveryReportStore(paths).appendHistory(history),
      mutate: () => { history.runId = 'late-parent'; history.outcome = 'executed'; history.error!.message = 'Late history'; },
      check: (saved: Record<string, unknown>) => { assert.equal(saved.runId, 'late-parent'); assert.equal(saved.outcome, 'executed'); } },
    { label: 'run-event', file: runEventsPath(paths, 'original-parent'), input: payload,
      append: () => new DiscoveryReportStore(paths).appendRunEvent('original-parent', payload),
      mutate: () => { payload.runId = 'late-parent'; payload.data.message = 'Late run event'; },
      check: (saved: Record<string, unknown>) => { assert.equal(saved.runId, 'late-parent'); } },
  ];
  const results: Array<Record<string, unknown>> = [];
  for (const scene of cases) {
    const entered = gate(), release = gate(), nativeMkdir = fs.promises.mkdir;
    let held = 0;
    fs.promises.mkdir = (async (...args: Parameters<typeof fs.promises.mkdir>) => {
      if (String(args[0]) === dirname(scene.file)) { held++; entered.resolve(); await release.promise; }
      return nativeMkdir(...args);
    }) as typeof fs.promises.mkdir;
    syncBuiltinESMExports();
    const original = structuredClone(scene.input), pending = scene.append(), observed = Promise.allSettled([pending]);
    try {
      await entered.promise; scene.mutate(); release.resolve(); await pending;
      const raw = await readFile(scene.file, 'utf8'), lines = raw.trimEnd().split('\n'); assert.equal(lines.length, 1);
      const saved = JSON.parse(lines[0]) as Record<string, unknown>; scene.check(saved);
      assert.deepEqual(saved, scene.input); assert.notDeepEqual(saved, original); assert.equal(held, 1);
      results.push({ label: scene.label, heldDirectoryCalls: held, savedRunId: saved.runId, destination: scene.file,
        callerMutationRetained: true, originalSnapshotPersisted: false });
    } finally { release.resolve(); await observed; fs.promises.mkdir = nativeMkdir; syncBuiltinESMExports(); }
  }
  assert.deepEqual((await new AlwaysOnEventStore(paths).readEvents()).map(e => ({ eventId: e.eventId, projectKey: e.projectKey })),
    [{ eventId: 'late-event', projectKey: join(home, 'other-project') }]);
  t.diagnostic(JSON.stringify({ results, coldPhaseReadAcceptsLateForeignProject: true,
    boundary: 'Concrete public native append methods with original mkdir paused;destination paths already captured. No Runtime retained-event mutation,foreign authorization bypass,independent process or new input snapshot policy inferred' }));
});
