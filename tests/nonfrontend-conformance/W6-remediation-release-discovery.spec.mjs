import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync('ui/server/services/releaseService.js', 'utf8');
const ast = ts.createSourceFile('releaseService.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const compiled = ast.statements.filter(node => !ts.isImportDeclaration(node))
  .map(node => node.getText(ast).replace(/^export /, '')).join('\n');
function fixture() {
  const controllers = [], durations = [];
  const api = vm.runInNewContext(compiled + '\n({getLatestRelease,releaseVersion,compareVersions,normalizeRepository});', {
    logUiServerCatch() {}, AbortSignal: { timeout(ms) {
      const controller = new AbortController(); controllers.push(controller); durations.push(ms); return controller.signal;
    } },
  });
  return { ...api, controllers, durations };
}
// Fixed published metadata placeholders only; no digest computation or installer IO.
const asset = () => ({ name: 'PilotDeck-mac-arm64.zip', platform: 'darwin', arch: 'arm64', size: 42,
  sha256: 'a'.repeat(64), sha512: 'A'.repeat(86) + '==' });
const manifest = () => ({ schemaVersion: 1, tag: 'v2026.09.07-r10', sourceSha: 'a'.repeat(40),
  repository: 'OpenBMB/PilotDeck', version: '2026.907.9', date: '2026-09-07', assets: [asset()] });
const discover = (api, data) => api.getLatestRelease({ fetchImpl: async () => ({ ok: true, json: async () => data }) });

test('Original release discovery retains selected repository tag and valid metadata projection', async () => {
  const f = fixture(), data = manifest(); let calls = 0;
  const result = await f.getLatestRelease({ repository: 'https://github.com/OpenBMB/PilotDeck.git', fetchImpl: async (url, options) => {
    calls++; assert.equal(url, 'https://github.com/OpenBMB/PilotDeck/releases/latest/download/release.json');
    assert.equal(options.headers.Authorization, undefined);
    return { ok: true, json: async () => data };
  } });
  assert.equal(calls, 1); assert.equal(result.version, '2026.907.9');
  assert.equal(result.assets[0].downloadUrl, 'https://github.com/OpenBMB/PilotDeck/releases/download/v2026.09.07-r10/PilotDeck-mac-arm64.zip');
  assert.equal(f.releaseVersion('v2026.02.28'), '2026.228.0');
  assert.equal(f.compareVersions('2026.907.9', '2026.907.10'), -1);
});

test('Release asset names reject nonstring primitives and containers before projection', async () => {
  const f = fixture();
  for (const name of [123, true, ['installer.zip'], { toString: () => 'installer.zip' }]) {
    const data = manifest(); data.assets[0].name = name;
    await assert.rejects(discover(f, data), /Invalid installer manifest/);
  }
});

test('Release source identity rejects a coercible array instead of returning it', async () => {
  const data = manifest(); data.sourceSha = [data.sourceSha];
  await assert.rejects(discover(fixture(), data), /does not match/);
});

test('Release fixed digest metadata rejects nonstrings with original manifest error', async () => {
  for (const field of ['sha256', 'sha512']) {
    const data = manifest(); data.assets[0][field] = [data.assets[0][field]];
    await assert.rejects(discover(fixture(), data), /Invalid installer manifest/);
  }
});

test('Release version rejects coercible nonstring tags with original tag error', () => {
  for (const tag of [['v2026.09.07-r10'], new String('v2026.09.07-r10')]) {
    assert.throws(() => fixture().releaseVersion(tag), /Invalid release tag/);
  }
});

test('Release malformed asset records fail with original manifest error', async () => {
  for (const item of [null, false, 'installer.zip', []]) {
    const data = manifest(); data.assets = [item];
    await assert.rejects(discover(fixture(), data), /Invalid installer manifest/);
  }
});

test('Release fetch and body failures retain exact cause without replay', async () => {
  for (const stage of ['fetch', 'body']) {
    const f = fixture(), failure = new Error(stage); let calls = 0;
    await assert.rejects(f.getLatestRelease({ fetchImpl: async () => {
      calls++; if (stage === 'fetch') throw failure;
      return { ok: true, json: async () => { throw failure; } };
    } }), error => error === failure);
    assert.equal(calls, 1);
  }
});

test('Original invalid manifest fields and duplicate assets still refuse', async () => {
  for (const patch of [null, [], { schemaVersion: '1' }, { tag: 'v2026.02.30' }, { repository: 'other/PilotDeck' },
    { version: '2026.907.0' }, { date: '2026-09-08' }, { assets: [] }]) {
    const data = patch === null || Array.isArray(patch) ? patch : { ...manifest(), ...patch };
    await assert.rejects(discover(fixture(), data), /does not match/);
  }
  for (const patch of [{ name: '../installer.zip' }, { size: 0 }, { size: '42' }, { platform: null }, { arch: 1 }]) {
    const data = manifest(); Object.assign(data.assets[0], patch);
    await assert.rejects(discover(fixture(), data), /Invalid installer manifest/);
  }
  const data = manifest(); data.assets.push({ ...data.assets[0] });
  await assert.rejects(discover(fixture(), data), /Invalid installer manifest/);
});

test('Original release HTTP refusal never consumes response body or retries', async () => {
  let calls = 0;
  await assert.rejects(fixture().getLatestRelease({ fetchImpl: async () => {
    calls++; return { ok: false, status: 404, json() { assert.fail('refused body'); } };
  } }), /Release request failed \(404\)/);
  assert.equal(calls, 1);
});

for (const stage of ['headers', 'body']) {
  test(`Original release deadline signal covers held ${stage} read`, async () => {
    const f = fixture(); let entered;
    const ready = new Promise(resolve => { entered = resolve; });
    const failure = new Error('controlled deadline'); let calls = 0;
    const pending = f.getLatestRelease({ fetchImpl: async (_url, { signal }) => {
      calls++;
      const hold = () => { entered(); return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })); };
      return stage === 'headers' ? hold() : { ok: true, json: hold };
    } });
    await ready; assert.deepEqual(f.durations, [15000]);
    f.controllers[0].abort(failure);
    await assert.rejects(pending, error => error === failure);
    assert.equal(calls, 1);
  });
}
