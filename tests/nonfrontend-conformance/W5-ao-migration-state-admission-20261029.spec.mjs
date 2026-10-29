import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {resolveAlwaysOnPaths} from '../../src/always-on/storage/AlwaysOnPaths.js';
import {WorkCycleStore} from '../../src/always-on/storage/WorkCycleStore.js';

for (const mode of ['missing', 'malformed', 'directory', 'valid']) {
  test(`W5 native AO migration distinguishes ${mode} state admission`, async () => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, `ao-migration-state-${mode}-`));
    const paths = resolveAlwaysOnPaths({pilotHome: home, projectKey: path.join(home, 'project')});
    const workspace = path.join(home, 'workspace');
    fs.mkdirSync(workspace);
    fs.writeFileSync(path.join(workspace, 'original.txt'), 'original workspace');
    fs.mkdirSync(paths.projectDir, {recursive: true});
    const state = {schemaVersion: 1, todayKey: '2026-10-29', todayRunCount: 4, consecutiveFailures: 0,
      currentWorkspace: {runId: 'legacy-parent', cwd: workspace, strategy: 'snapshot-copy', metadata: {original: true}}};
    if (mode === 'malformed') fs.writeFileSync(paths.stateFile, '{"schemaVersion":1,');
    if (mode === 'directory') fs.mkdirSync(paths.stateFile);
    if (mode === 'valid') fs.writeFileSync(paths.stateFile, JSON.stringify(state));
    const capture = file => !fs.existsSync(file) ? {exists: false} : {
      exists: true, directory: fs.statSync(file).isDirectory(), mtimeNs: String(fs.statSync(file, {bigint: true}).mtimeNs),
      bytes: fs.statSync(file).isFile() ? fs.readFileSync(file).toString('base64') : null,
    };
    const tracked = [paths.stateFile, paths.cycleIndexFile, paths.planIndexFile, path.join(workspace, 'original.txt')];
    const before = tracked.map(capture), attempts = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      let result, failure;
      try { result = await new WorkCycleStore(paths).migrateFromLegacy(); } catch (error) { failure = error; }
      const after = tracked.map(capture);
      attempts.push({attempt, result: result ?? null,
        error: failure ? {name: failure.name, message: failure.message, code: failure.code,
          causeName: failure.cause?.name} : null, before, after});
      fs.writeFileSync(path.join(home, 'observations.json'), JSON.stringify({mode, paths, attempts}, null, 2));
      if (mode === 'malformed') {
        assert.ok(failure, 'Malformed state must refuse migration rather than report no legacy state');
        assert.equal(failure.message, 'Invalid Always-On state JSON; recovery is required.');
        assert.ok(failure.cause instanceof SyntaxError);
      } else if (mode === 'directory') {
        assert.ok(failure, 'State read failure must refuse migration rather than report no legacy state');
        assert.equal(failure.code, 'EISDIR');
      } else {
        assert.equal(failure, undefined);
        if (mode === 'missing' || attempt === 1) assert.equal(result, undefined);
        else {
          assert.equal(result.createdByRunId, 'legacy-parent');
          assert.equal(result.workspace.cwd, workspace);
          assert.deepEqual(result.planIds, []);
          assert.deepEqual(result.workspace.metadata, {original: true});
        }
      }
      if (mode !== 'valid') assert.deepEqual(after, before);
      else {
        const index = JSON.parse(fs.readFileSync(paths.cycleIndexFile));
        const published = JSON.parse(fs.readFileSync(paths.stateFile));
        assert.equal(index.cycles.length, 1);
        assert.equal(published.activeWorkCycleId, index.cycles[0].id);
        assert.equal(published.currentWorkspace, undefined);
        assert.equal(published.todayRunCount, 4);
        assert.equal(published.todayKey, state.todayKey);
        assert.equal(fs.existsSync(paths.planIndexFile), false);
        assert.deepEqual(capture(path.join(workspace, 'original.txt')), before[3]);
        if (attempt === 1) assert.deepEqual(after, attempts[0].after);
      }
    }
  });
}
