import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const root = process.env.W1_RUNTIME_ROOT;
const load = file => import(pathToFileURL(join(root, 'dist/src', file)));

test('one real provider attempt retains original audit and cold observational query identity', async t => {
  assert.equal(process.env.W1_REAL_PROVIDER, '1', 'Explicit real-provider profile required');
  const secrets = parseEnv(await fs.readFile('/Users/a1/Desktop/.env_test', 'utf8'));
  const key = secrets.PILOTDECK_MODEL_API_KEY ?? secrets.OPENAI_API_KEY;
  assert.ok(key, 'Required provider credential is absent');
  const { parse } = await import(pathToFileURL(join(root, 'node_modules/yaml/dist/index.js')));
  const hostConfig = parse(await fs.readFile('/Users/a1/.pilotdeck/pilotdeck.yaml', 'utf8'));
  const provider = 'provider2';
  const selected = hostConfig.model.providers[provider];
  assert.equal(selected.protocol, 'anthropic');
  const model = 'claude-sonnet-5';
  assert.ok(Object.hasOwn(selected.models, model));
  assert.ok(selected.apiKey === key, 'Existing route must match the authorized environment credential');
  const { RuntimeObservation } = await load('agent/runtime/observation/RuntimeObservation.js');
  const { JsonlRuntimeTraceSink, queryRuntimeTrace } = await load('agent/runtime/observation/TraceStore.js');
  const { JsonlInvocationLogSink } = await load('storage/invocationStorage.js');
  const { parseModelConfig } = await load('model/config/parseModelConfig.js');
  const { complete } = await load('model/streaming/streamModel.js');
  const directory = await fs.mkdtemp(join(process.env.TMPDIR, 'W1-real-provider-'));
  const scope = { workspaceId: 'W1-real-provider', sessionId: 's', turnId: 't', logicalCallId: 'call' };
  const sink = new JsonlRuntimeTraceSink({ root: directory }, scope, 'snapshot');
  const observation = new RuntimeObservation(scope, sink);
  const journal = new JsonlInvocationLogSink({ root: directory });
  const writes = [];
  const config = parseModelConfig({ providers: { [provider]: { ...selected, apiKey: key,
    models: { [model]: selected.models[model] }, timeoutMs: 40000,
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 } } } });
  const request = { provider, model, stream: false, maxOutputTokens: 16,
    messages: [{ role: 'user', content: [{ type: 'text', text: 'Reply with OK.' }] }] };
  let sends = 0, status, failure;
  const originalConsole = Object.fromEntries(['log', 'warn', 'error', 'debug', 'info'].map(name => [name, console[name]]));
  for (const name of Object.keys(originalConsole)) console[name] = () => {};
  try {
    await observation.run(async () => {
      observation.record('request', 'request.canonical', { request, sourceMapping: { status: 'unavailable' } });
      await complete(request, config, { signal: AbortSignal.timeout(45000),
        invocation: { context: { ...scope, runId: 'run', caller: 'agent', runtimeCorrelation: observation.correlation },
          sink: { stage: record => journal.stage(record), append: record => { const write = journal.append(record); writes.push(write); return write; } } },
        fetch: async (url, init) => {
          assert.equal(++sends, 1, 'This profile permits one HTTP send');
          const response = await fetch(url, init); status = response.status; return response;
        } });
    });
  } catch (error) {
    failure = { code: typeof error?.code === 'string' ? error.code : 'provider_call_failed', httpStatus: status ?? null };
  } finally {
    Object.assign(console, originalConsole);
    observation.record('lifecycle', 'producer.ended');
    await Promise.all(writes); await observation.flush(); await sink.flush();
  }
  const before = await fs.readFile(sink.path);
  const result = await queryRuntimeTrace({ root: directory }, scope);
  assert.deepEqual(await fs.readFile(sink.path), before);
  assert.equal(sends, 1);
  assert.equal(result.providerLogs.length, 1);
  const audit = result.providerLogs[0];
  assert.equal(audit.httpStatus, status);
  assert.equal(audit.logicalCallId, scope.logicalCallId);
  assert.equal(audit.attempt, 1);
  const encoding = result.records.find(row => row.data.transformation === 'provider-encoding');
  assert.ok(encoding);
  assert.deepEqual(encoding.data.request.output, JSON.parse(audit.requestBody));
  assert.equal(result.reconstructable, false);
  assert.ok(!result.reasons.includes('provider_encoding_attribution_unverified'));
  const cold = spawnSync(process.execPath, ['--input-type=module', '-e',
    'const {queryRuntimeTrace}=await import(process.argv[1]); const r=await queryRuntimeTrace({root:process.argv[2]},JSON.parse(process.argv[3])); console.log(JSON.stringify({ids:r.records.map(x=>x.eventId),auditIds:r.providerLogs.map(x=>x.requestLogId),reconstructable:r.reconstructable}));',
    pathToFileURL(join(root, 'dist/src/agent/runtime/observation/TraceStore.js')).href, directory, JSON.stringify(scope)],
    { encoding: 'utf8', env: { PATH: process.env.PATH }, timeout: 10000 });
  assert.equal(cold.status, 0);
  assert.deepEqual(JSON.parse(cold.stdout), { ids: result.records.map(row => row.eventId),
    auditIds: [audit.requestLogId], reconstructable: false });
  const persisted = [];
  async function inspect(dir) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) await inspect(file);
      else persisted.push(await fs.readFile(file, 'utf8'));
    }
  }
  await inspect(directory);
  for (const value of Object.values(secrets).filter(value => value.length >= 8)) {
    if (persisted.some(text => text.includes(value))) {
      await fs.rm(directory, { recursive: true, force: true });
      assert.fail('Credential detected in private artifact; artifact removed');
    }
  }
  const summary = { provider, model, protocol: selected.protocol, credentialMappingMatched: true,
    sends, httpStatus: status ?? null, failure: failure ?? null,
    outcome: audit.outcome, responseComplete: audit.responseComplete,
    originalIdsColdEqual: true, queryReadOnly: true, reconstructable: false,
    credentialsPersisted: false, directory };
  await fs.writeFile(join(directory, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  t.diagnostic(JSON.stringify(summary));
  assert.equal(failure, undefined, 'Real provider did not complete; see sanitized summary');
  assert.equal(audit.outcome, 'success');
  assert.equal(audit.responseComplete, true);
});
