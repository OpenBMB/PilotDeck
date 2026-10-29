import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {createUpdateController} from '../../apps/desktop/src/updates.ts';

function deferred() {
  let resolve;
  const promise = new Promise(done => {resolve = done;});
  return {promise, resolve};
}

test('W8 original updater concurrent starts share preparation and thrown install recovers once', async () => {
  const preparation = deferred(), recovery = deferred(), admitted = deferred(), recovering = deferred();
  const calls = {latest: 0, check: 0, download: 0, verify: 0, prepare: 0, install: 0, recover: 0};
  const timeline = [];
  const asset = {name: 'PilotDeck-linux-arm64.deb', platform: 'linux', arch: 'arm64', size: 42,
    sha256: 'a'.repeat(64), sha512: `${'A'.repeat(86)}==`};
  const release = {version: '2.0.0', tagName: 'v2', assets: [asset, {...asset, name: 'latest-linux-arm64.yml'}]};
  const updater = Object.assign(new EventEmitter(), {
    setFeedURL(value) {timeline.push({type: 'feed-selected', value});},
    async checkForUpdates() {
      calls.check += 1;
      return {isUpdateAvailable: true, updateInfo: {version: release.version,
        files: [{url: asset.name, size: asset.size, sha512: asset.sha512}]}, cancellationToken: {cancel() {}}};
    },
    async downloadUpdate() {calls.download += 1; return ['/local-controlled-payload'];},
    quitAndInstall(...args) {
      calls.install += 1; timeline.push({type: 'install-thrown', args});
      throw new Error('local controlled install invocation failure');
    },
  });
  const controller = createUpdateController({updater, repository: 'local/controlled', platform: 'linux', arch: 'arm64',
    version: '1.0.0', packaged: true, latestRelease: async () => {calls.latest += 1; return release;},
    compareVersions: () => -1, verifyFile: async () => {calls.verify += 1;},
    prepareToInstall: async () => {calls.prepare += 1; admitted.resolve(); await preparation.promise;},
    recoverRuntime: async () => {calls.recover += 1; recovering.resolve(); await recovery.promise;}});
  controller.start(); controller.start();
  await admitted.promise;
  const joined = controller.wait();
  let settled = false;
  void joined.then(() => {settled = true;});
  assert.deepEqual(calls, {latest: 1, check: 1, download: 1, verify: 1, prepare: 1, install: 0, recover: 0});
  assert.equal(controller.status().state, 'installing');
  controller.start(); controller.cancel();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false); assert.equal(calls.prepare, 1); assert.equal(calls.install, 0);
  timeline.push({type: 'preparation-held', calls: {...calls}, status: controller.status(), settled});
  preparation.resolve();
  await recovering.promise;
  controller.start(); updater.emit('error', new Error('late duplicate local failure'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.install, 1); assert.equal(calls.recover, 1); assert.equal(settled, false);
  assert.equal(controller.status().state, 'recovering');
  timeline.push({type: 'recovery-held', calls: {...calls}, status: controller.status(), settled});
  recovery.resolve(); await joined;
  assert.equal(controller.status().state, 'failed'); assert.equal(controller.status().reason, 'installFailed');
  const finalCalls = {...calls};
  controller.start();
  const checked = await controller.check();
  assert.equal(checked.canDownload, false); assert.equal(checked.reason, 'installFailed');
  assert.equal(calls.latest, finalCalls.latest + 1);
  for (const name of ['check', 'download', 'verify', 'prepare', 'install', 'recover']) assert.equal(calls[name], finalCalls[name]);
  assert.equal(calls.install, 1); assert.equal(calls.recover, 1);
  timeline.push({type: 'complete', calls, status: controller.status(), checked});
  fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'updater-concurrent-failure.json'), JSON.stringify({timeline,
    scope: 'Original imported controller; local updater callbacks, metadata and verify stub. No real payload, install, feed request, Actions or publication. Controller has no caller-supplied operation identity.'}, null, 2));
});
