import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.ts';
import { ProjectRuntimeRegistry } from '../../src/cli/ProjectRuntimeRegistry.ts';
import { PluginContributionAuthority } from '../../src/cli/PluginContributionAuthority.ts';
import { createNativePluginDeletionCoverage } from '../../src/cli/NativePluginDeletionCoverage.ts';
import { recordPluginDeletionParticipant, recordPluginDeletionParticipantStage,
  readPluginDeletionParticipant } from '../../src/cli/PluginDeletionParticipant.ts';

const tick = () => new Promise(done => setImmediate(done));
async function fixture() {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'w6-native-coverage-')));
  const managedRoot = join(root, 'plugins'); const pluginPath = join(managedRoot, 'held');
  await mkdir(pluginPath, { recursive: true });
  await writeFile(join(pluginPath, 'manifest.json'), JSON.stringify({ name: 'held' }));
  await writeFile(join(root, 'plugins.json'), JSON.stringify({ held: { enabled: true } }));
  const participantDatabase = join(root, 'web.sqlite'); const database = new DatabaseSync(participantDatabase);
  database.exec('CREATE TABLE owner(id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
  const identities = createRequire(import.meta.url)('../../ui/server/utils/processIdentity.cjs');
  database.prepare('INSERT INTO owner VALUES(1,?)').run(JSON.stringify({ token: 'original-web', state: 'active',
    identity: identities.getProcessIdentity(process.pid) })); database.close();
  const authority = new PluginContributionAuthority(join(root, 'authority.sqlite'));
  authority.claimDirectory(managedRoot);
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: {}, now: () => new Date(),
    pluginContributionAuthority: authority,
    pluginDeletionCoverage: createNativePluginDeletionCoverage({ pilotHome: root, authority, participantDatabase }) });
  let pluginDisposals = 0;
  let releaseOwner;
  const resourcesBundle = { async dispose() { await pluginRuntime.dispose(); releaseOwner(); } };
  const pluginRuntime = new PluginRuntime({ projectRoot: root, pilotHome: root,
    contributionOwner: { assertAdmission(input) { authority.assertRuntimeAdmission({ ...input, owner: resourcesBundle, directories: [managedRoot] }); } }, builtinPlugins: [
    { name: 'held', path: pluginPath, source: 'builtin', manifest: { name: 'held', version: '1' }, async dispose() { pluginDisposals++; } },
  ] });
  releaseOwner = authority.retainOwner(resourcesBundle);
  await pluginRuntime.refresh();
  const runtime = { projectRoot: root, runtimeState: 'active', pluginRuntime, generationId: 'project-1', sessionLeases: 0,
    backgroundSubagents: { async shutdown() {} }, resourcesBundle,
    memoryMaintenanceAbort: new AbortController(), publicModelAbort: new AbortController() };
  registry.retainedRuntimes.add(runtime); registry.runtimes.set(root, runtime);
  const original = lstatSync(pluginPath, { bigint: true });
  const record = { version: 1, operationId: 'op', pluginName: 'held', pluginPath, managedRoot,
    device: String(original.dev), inode: String(original.ino), ownerToken: 'original-web', phase: 'prepared' };
  return { root, registry, authority, runtime, record, participantDatabase, pluginDisposals: () => pluginDisposals,
    async cleanup() { await pluginRuntime.dispose().catch(() => {}); await rm(root, { recursive: true, force: true }); } };
}

for (const outcome of ['deleted', 'cancelled']) test(`W6 native coverage grants after actual owner and SDK drain, then ${outcome}`, async () => {
  const f = await fixture(); const caller = { scope: {} }; let sdkDisposals = 0; let releaseSdk;
  const sdkDrain = new Promise(done => { releaseSdk = done; });
  f.registry.ownedSdkPlugins.add({ async dispose() { sdkDisposals++; await sdkDrain; } });
  const lease = f.runtime.pluginRuntime.acquireCommandCatalog();
  try {
    const sdkPath = join(f.root, 'sdk'); await mkdir(sdkPath);
    await writeFile(join(sdkPath, 'plugin.json'), JSON.stringify({ name: 'sdk', version: '1' }));
    const sdkOriginal = { name: 'sdk', path: sdkPath, source: 'project', manifest: { name: 'sdk', version: '1' } };
    f.registry.ownedSdkPlugins.add(sdkOriginal); f.registry.sdkSessionPlugins.set('session', [sdkOriginal]);
    f.registry.sdkSessionConfigs.set('session', { plugins: [sdkPath] });
    recordPluginDeletionParticipant(f.participantDatabase, f.record);
    const state = new DatabaseSync(f.participantDatabase, { readOnly: true });
    try {
      assert.equal(state.prepare("SELECT name FROM sqlite_master WHERE name='deletion_participants'").get(), undefined);
      const owner = JSON.parse(state.prepare('SELECT value FROM owner WHERE id=1').get().value);
      assert.equal(owner.deletion.managedRoot, f.record.managedRoot);
      assert.equal(owner.deletion.version, 1);
    } finally { state.close(); }
    assert.throws(() => recordPluginDeletionParticipantStage(f.participantDatabase, 'original-web', f.record, 'released'), /stage conflicts/);
    let permitted = false;
    const pending = f.registry.beginPluginDeletion({ version: 1, operationId: 'op', pluginName: 'held', pluginPath: f.record.pluginPath }, caller);
    pending.then(result => { permitted = result.status === 'permitted'; });
    await tick(); assert.equal(permitted, false);
    assert.throws(() => f.registry.resolve(f.root), /fenced/);
    assert.throws(() => f.authority.releaseAfterDrain(), { code: 'result_unknown' });
    await lease.release(); await tick(); assert.equal(permitted, false);
    releaseSdk(); const permit = await pending;
    assert.equal(permit.status, 'permitted'); assert.equal(sdkDisposals, 1); assert.equal(f.pluginDisposals(), 1);
    assert.throws(() => recordPluginDeletionParticipant(f.participantDatabase,
      { ...f.record, ownerToken: 'foreign', phase: 'completed', outcome, subprocessStopped: true }), /owner is unavailable/);
    if (outcome === 'deleted') {
      await rm(f.record.pluginPath, { recursive: true }); await writeFile(join(f.root, 'plugins.json'), '{}');
    }
    recordPluginDeletionParticipant(f.participantDatabase, { ...f.record, phase: 'completed', outcome, subprocessStopped: true });
    const finish = { version: 1, operationId: 'op', permitId: permit.permitId, outcome };
    assert.equal((await f.registry.finishPluginDeletion(finish, caller)).status, 'released');
    const sdkFresh = f.registry.sdkSessionPlugins.get('session')[0];
    assert.notEqual(sdkFresh, sdkOriginal); assert.equal(sdkFresh.name, 'sdk');
    assert.equal((await f.registry.finishPluginDeletion(finish, caller)).status, 'released');
    assert.throws(() => readPluginDeletionParticipant(f.participantDatabase, 'op'), /not observable/);
    recordPluginDeletionParticipantStage(f.participantDatabase, 'original-web', f.record, 'released');
    const releasedDatabase = new DatabaseSync(f.participantDatabase, { readOnly: true });
    try { assert.equal(JSON.parse(releasedDatabase.prepare('SELECT value FROM owner WHERE id=1').get().value).deletion.stage, 'released'); }
    finally { releasedDatabase.close(); }
    await f.registry.drainSdkPlugins(); assert.equal(sdkDisposals, 1);
    f.authority.releaseAfterDrain();
  } finally { releaseSdk(); await lease.release(); await f.cleanup(); }
});

test('W6 participant enrollment rejects a foreign managed root and stale unversioned owner row', async () => {
  const f = await fixture();
  try {
    assert.throws(() => recordPluginDeletionParticipantStage(f.participantDatabase, 'original-web',
      { ...f.record, managedRoot: f.root }, 'prepared'), /enrollment differs/);
    const database = new DatabaseSync(f.participantDatabase);
    const row = JSON.parse(database.prepare('SELECT value FROM owner WHERE id=1').get().value);
    database.prepare('UPDATE owner SET value=? WHERE id=1').run(JSON.stringify({ ...row, deletion: {
      operationId: 'op', pluginName: 'held', pluginPath: f.record.pluginPath, managedRoot: f.record.managedRoot, stage: 'prepared',
    } })); database.close();
    const result = await f.registry.beginPluginDeletion({ version: 1, operationId: 'op', pluginName: 'held', pluginPath: f.record.pluginPath }, { scope: {} });
    assert.equal(result.status, 'result_unknown');
  } finally { await f.cleanup(); }
});

test('W6 native coverage refuses missing participant and retains failed original SDK cleanup', async () => {
  const f = await fixture(); let attempts = 0;
  try {
    const result = await f.registry.beginPluginDeletion({ version: 1, operationId: 'missing', pluginName: 'held', pluginPath: f.record.pluginPath }, { scope: {} });
    assert.equal(result.status, 'result_unknown');
    f.registry.ownedSdkPlugins.add({ async dispose() { attempts++; throw false; } });
    await assert.rejects(f.registry.drainSdkPlugins(), /cleanup is unconfirmed/);
    await assert.rejects(f.registry.drainSdkPlugins(), /cleanup is unconfirmed/);
    assert.equal(attempts, 1);
  } finally { await f.cleanup(); }
});
