import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, statfs, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.js';

const execute = promisify(execFile);
test('W6 installed public SDK types and exports consume a real Gateway with explicit capability refusal', { timeout: 90000 }, async () => {
  const candidate = process.cwd();
  const sdk = resolve('packages/sdk');
  // Sibling consumer cannot inherit the candidate's borrowed node_modules.
  const consumer = candidate + '-consumer';
  const project = await mkdtemp(join(tmpdir(), 'w6-sdk-public-'));
  const commands = [];
  const run = async (command, args, cwd) => {
    const disk = await statfs(candidate);
    assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3, 'Below 10 GiB; do not start');
    try {
      const result = await execute(command, args, { cwd, timeout: 60000, maxBuffer: 2000000,
        env: { ...process.env, NODE_OPTIONS: '', npm_config_cache: join(consumer, '.npm-cache') } });
      commands.push({ command, args, cwd, exit: 0, ...result });
      return result.stdout;
    } catch (error) {
      commands.push({ command, args, cwd, exit: error.code, stdout: error.stdout, stderr: error.stderr });
      throw error;
    }
  };
  await mkdir(consumer);
  await mkdir(join(consumer, 'packs'));
  await writeFile(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  let local, server;
  const requests = [];
  try {
    await run('npm', ['run', 'build'], sdk);
    const pack = JSON.parse(await run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', join(consumer, 'packs')], sdk))[0];
    await run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock=false',
      join(consumer, 'packs', pack.filename)], consumer);
    const metadata = JSON.parse(await readFile(join(consumer, 'node_modules/@pilotdeck/sdk/package.json'), 'utf8'));
    assert.deepEqual(Object.keys(metadata.exports), ['.', './embedded', './a2a']);
    assert.ok(!Object.keys(metadata.dependencies).some(name => name.startsWith('@pilotdeck/')));
    await writeFile(join(project, 'pilotdeck.yaml'), `schemaVersion: 1
agent: { model: test/test }
router: { enabled: false }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models: { test: {} }
`);
    local = createLocalGateway({ projectRoot: project, pilotHome: project, permissionMode: 'bypassPermissions',
      sessionTitleProviderFactory: () => ({ providerId: 'test', generate: async () => null }),
      __testModelFactory: () => ({
        async *stream(request) {
          requests.push(request);
          yield { type: 'request_started', provider: request.provider, model: request.model };
          yield { type: 'message_start', role: 'assistant' };
          yield { type: 'text_delta', text: 'installed-public-sdk-938' };
          yield { type: 'message_end', finishReason: 'stop' };
        },
        async complete() { return { role: 'assistant', content: [], finishReason: 'stop' }; },
        getCapabilities() { return DEFAULT_MODEL_CAPABILITIES; },
        getMultimodal() { return { input: ['text'] }; },
        getProviderProtocol() { return 'openai'; }, getProviderBaseUrl() { return undefined; },
      }),
    });
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'local-sdk-public-938' });
    await writeFile(join(consumer, 'consumer.ts'), `import assert from 'node:assert/strict';
import * as sdk from '@pilotdeck/sdk';
import * as embedded from '@pilotdeck/sdk/embedded';
import * as a2a from '@pilotdeck/sdk/a2a';
import type { PilotDeckOptions, PilotDeckEntityQuery } from '@pilotdeck/sdk';
import type { PilotDeckEmbeddedConnectionOptions } from '@pilotdeck/sdk/embedded';
import type { PilotDeckA2AClient } from '@pilotdeck/sdk/a2a';
const options: PilotDeckOptions = { gatewayUrl: ${JSON.stringify(server.wsUrl)}, authToken: 'local-sdk-public-938',
  projectKey: ${JSON.stringify(project)}, permissionMode: 'bypassPermissions', tools: [] };
const input: PilotDeckEntityQuery = { projectId: 'p', sessionId: 's' };
const embeddedType = (_value: PilotDeckEmbeddedConnectionOptions) => undefined;
const a2aType = (_value: PilotDeckA2AClient) => undefined;
void embeddedType; void a2aType;
for (const name of ['query', 'createPilotDeckClient', 'queryForkOperation', 'experimentalEntities',
  'experimentalExecutionEntities', 'createSdkMcpServer', 'createA2AClient'] as const) assert.equal(typeof sdk[name], 'function');
assert.equal(typeof embedded.createEmbeddedQuery, 'function');
assert.equal(a2a.createA2AClient, sdk.createA2AClient);
assert.equal(a2a.A2ARequestError, sdk.A2ARequestError);
assert.equal('createEmbeddedQuery' in sdk, false);
let unsupportedRequests = 0;
const unsupported = { async connect() { return { mode: 'remote' as const, capabilities: ['entities_query'] }; },
  async request() { unsupportedRequests++; throw new Error('unexpected request'); } };
await assert.rejects(sdk.experimentalEntities(unsupported).query(input), { code: 'CAPABILITY_UNAVAILABLE' });
await assert.rejects(sdk.experimentalExecutionEntities(unsupported).query('s'), { code: 'CAPABILITY_UNAVAILABLE' });
assert.equal(unsupportedRequests, 0);
const transport = new sdk.GatewayTransport({ url: options.gatewayUrl!, token: options.authToken! });
try {
  const info = await transport.connect();
  assert.equal(info.mode, 'in_process');
  assert.ok(Array.isArray(info.capabilities));
  await assert.rejects(transport.request('w6_unknown_method', {}), error => error instanceof sdk.PilotDeckError
    && error.code === 'gateway_request_failed' && error.message === 'Unknown gateway method w6_unknown_method.');
  const q = sdk.query({ prompt: 'Return the unique installed response.', options });
  try {
    const events = []; for await (const event of q) events.push(event);
    const result = await q.result();
    assert.equal(events.filter(event => event.type === 'result').length, 1);
    assert.equal(events.at(-1)?.type, 'result');
    assert.equal(result.status, 'completed');
    assert.equal(result.output, 'installed-public-sdk-938');
    console.log(JSON.stringify({ result, events: events.map(event => event.type), serverInfo: info,
      unsupportedRequests, exports: ['@pilotdeck/sdk', '@pilotdeck/sdk/embedded', '@pilotdeck/sdk/a2a'] }));
  } finally { await q.close(); }
} finally { transport.close(); }
`);
    const compiler = join(candidate, 'node_modules/typescript/bin/tsc');
    // Only Node declarations are borrowed; SDK types and runtime come from npm installation.
    await run(process.execPath, [compiler, '--strict', '--skipLibCheck', '--target', 'ES2022', '--module', 'NodeNext',
      '--moduleResolution', 'NodeNext', '--types', 'node', '--typeRoots', join(candidate, 'node_modules/@types'),
      '--outDir', 'compiled', 'consumer.ts'], consumer);
    const result = JSON.parse(await run(process.execPath, ['compiled/consumer.js'], consumer));
    assert.equal(requests.length, 1);
    assert.deepEqual(requests[0].tools ?? [], []);
    assert.ok(requests[0].messages.some(message => message.content.some(block => block.type === 'text'
      && block.text.includes('Return the unique installed response.'))));
    await writeFile(join(consumer, 'acceptance.json'), JSON.stringify({ candidate, consumer, metadata, result,
      modelRequests: requests.length, limits: 'Controlled model; local Gateway only. Embedded/A2A imports, not their execution. No CLI executable installation or complete SDK SOP acceptance.' }, null, 2));
    console.log(JSON.stringify({ consumer, modelRequests: requests.length, exports: result.exports }));
  } finally {
    await server?.close();
    await local?.dispose();
    await rm(project, { recursive: true, force: true });
    await writeFile(join(consumer, 'commands.json'), JSON.stringify(commands, null, 2));
  }
});
