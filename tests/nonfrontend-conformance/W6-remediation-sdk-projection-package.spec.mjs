import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.ts';

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 60000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}

test('standalone installed SDK carries reproducible original validator and refuses malformed WebSocket projections', async () => {
  const sdkRoot = resolve('packages/sdk');
  run('npm', ['run', 'build'], sdkRoot);
  const generated = join(sdkRoot, 'generated/tool-protocol');
  const files = await readdir(generated);
  const before = new Map(await Promise.all(files.map(async file => [file, await readFile(join(generated, file))])));
  run(process.execPath, ['scripts/generate-tool-protocol.mjs'], sdkRoot);
  for (const file of files) assert.ok(before.get(file).equals(await readFile(join(generated, file))), file);
  for (const file of ['errors', 'resultFields', 'projectedResult']) {
    const map = JSON.parse(await readFile(join(generated, file + '.js.map'), 'utf8'));
    assert.deepEqual(map.sourcesContent, [await readFile(resolve('src/tool/protocol', file + '.ts'), 'utf8')]);
  }
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'sdk-projection-package-'));
  const packs = join(root, 'packs'); const consumer = join(root, 'consumer');
  await mkdir(packs); await mkdir(consumer);
  await writeFile(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  const pack = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', packs], sdkRoot))[0];
  run('npm', ['install', '--ignore-scripts', '--offline', '--no-audit', '--no-fund', '--package-lock=false', join(packs, pack.filename)], consumer);
  const installed = join(consumer, 'node_modules/@pilotdeck/sdk');
  const metadata = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
  assert.ok(!Object.keys(metadata.dependencies).some(name => name.startsWith('@pilotdeck/')));
  for (const file of files) assert.ok((await readFile(join(generated, file))).equals(await readFile(join(installed, 'generated/tool-protocol', file))), file);
  const { query } = await import(pathToFileURL(join(installed, 'dist/index.js')).href);
  let payload; let turns = 0;
  const server = await startGatewayServer({ port: 0, token: 'local-package-only', gateway: {
    async describeServer() { return { mode: 'remote', capabilities: [] }; },
    async newSession() { return { sessionKey: 'session' }; },
    async *submitTurn() { turns++; yield payload; yield { type: 'turn_completed', resultType: 'success', finishReason: 'stop', usage: {} }; },
    async abortTurn() {},
  } });
  try {
    for (const fields of [{ ok: 'true' }, { errorCode: 'future-code', ok: false },
      { images: [{ mimeType: 'image/png', data: 'AA==', detail: 'future' }] }]) {
      payload = { type: 'tool_call_finished', toolCallId: 'original-call', ok: true, ...fields };
      const q = query({ prompt: 'local', options: { gatewayUrl: server.wsUrl, authToken: server.token } });
      try { await assert.rejects(q.next(), /Invalid tool result projection/); } finally { await q.close(); }
    }
    payload = { type: 'tool_call_finished', toolCallId: 'original-call', ok: false, errorCode: 'result_unknown', data: { original: true } };
    const q = query({ prompt: 'local', options: { gatewayUrl: server.wsUrl, authToken: server.token } });
    try {
      const events = []; for await (const event of q) events.push(event);
      const original = events.find(event => event.type === 'tool.failed');
      assert.equal(original.errorCode, 'result_unknown'); assert.equal(original.toolCallId, 'original-call');
      assert.deepEqual(original.data, { original: true });
    } finally { await q.close(); }
    assert.equal(turns, 4);
    console.log(JSON.stringify({ installed, generatorSources: ['errors.ts', 'resultFields.ts', 'projectedResult.ts'], turns, rootRuntimeDependency: false }));
  } finally { await server.close(); }
});
