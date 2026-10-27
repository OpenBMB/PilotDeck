import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const root = process.env.W6_ARTIFACT_ROOT, candidate = process.env.W6_CANDIDATE_ROOT;
const load = file => import(pathToFileURL(path.join(candidate, 'dist/src', file)));
const {createLocalGateway} = await load('cli/createLocalGateway.js');
const {createAgentProjectSessionStorage} = await load('session/storage/ProjectSessionStorage.js');
const {InMemorySessionProjectionCheckpointStore} = await load('session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.js');
const {createProjectId} = await load('pilot/index.js');
const {DEFAULT_MODEL_CAPABILITIES} = await load('model/protocol/capabilities.js');
const project = path.join(root, 'project'), home = path.join(root, 'pilot-home');
await fs.mkdir(project); await fs.mkdir(home, {recursive: true});
const registration = path.join(home, 'projects', createProjectId(project));
await fs.mkdir(registration, {recursive: true}); await fs.writeFile(path.join(registration, '.cwd'), project);
const configPath = path.join(project, 'pilotdeck.yaml');
await fs.writeFile(configPath, 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
const sessionId = 'original-session';
const native = createAgentProjectSessionStorage({projectRoot: project, pilotHome: home, sessionId});
await native.restore();
await native.transcript.recordSessionMetadata(sessionId, 'shadow-native', {title: 'NATIVE_FALLBACK_MUST_NOT_BE_READ'});
await native.dispose();
const originalBytes = await fs.readFile(native.transcriptPath);
const primary = Object.assign(new Error('Original selected reader unavailable'), {code: 'ORIGINAL_READER_UNAVAILABLE'});
const cleanup = Object.assign(new Error('Original selected close refused'), {code: 'ORIGINAL_CLOSE_REFUSED'});
let mode = 'owned', providerCalls = 0;
const acquisitions = [];
const provider = {catalog: {async list() {return [{sessionId, summary: 'Selected source', lastModified: 0}];}}, create(input) {
  const row = {mode, sessionId: input.sessionId, loads: 0, closes: 0}; acquisitions.push(row);
  const persistence = Object.freeze({async append() {assert.fail('No read-side append');},
    async flush() {},
    async load() {
      assert.equal(this, persistence); row.loads++;
      if (row.mode !== 'diagnostics') throw primary;
      return {entries: [], diagnostics: [{code: 'original_reader_incomplete', severity: 'error', message: 'Original selected source is incomplete'}]};
    },
    async close() {assert.equal(this, persistence); row.closes++; throw cleanup;}});
  return {persistence, projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore(),
    persistenceOwnership: mode === 'owned' ? 'owned' : 'borrowed'};
}};
const model = {async *stream() {providerCalls++; assert.fail('No provider');},
  async complete() {providerCalls++; assert.fail('No provider');},
  getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({input: ['text']}),
  getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined};
const local = createLocalGateway({projectRoot: project, pilotHome: home,
  env: {...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath},
  storageProvider: provider, builtinPlugins: [], __testModelFactory: () => model});
try {
  await local.ready;
  const input = {sessionKey: sessionId, projectKey: project};
  const failure = await local.gateway.readSessionMessages(input).then(() => assert.fail('Owned read must refuse'), error => error);
  assert.ok(failure instanceof AggregateError); assert.deepEqual(failure.errors, [primary, cleanup]);
  assert.equal(failure.cause, primary); assert.equal(failure.errors[0], primary); assert.equal(failure.errors[1], cleanup);
  assert.deepEqual(acquisitions, [{mode: 'owned', sessionId, loads: 1, closes: 1}]);
  assert.deepEqual(await fs.readFile(native.transcriptPath), originalBytes);
  mode = 'borrowed';
  const borrowed = await local.gateway.readSessionMessages(input).then(() => assert.fail('Borrowed read must refuse'), error => error);
  assert.equal(borrowed, primary); assert.equal(acquisitions.at(-1).loads, 1); assert.equal(acquisitions.at(-1).closes, 0);
  mode = 'diagnostics';
  const diagnosticError = await local.gateway.readSessionMessages(input)
    .then(() => assert.fail('Diagnostic history must not become complete empty history'), error => error);
  assert.match(diagnosticError.message, /error diagnostics/);
  const page = await local.gateway.entitiesQuery({projectId: project, sessionId, entityType: 'session.entry',
    sourceId: 'session.entry+session.turn', limit: 10});
  assert.equal(page.completeness, 'incomplete'); assert.deepEqual(page.reasons, ['session_read_diagnostics']);
  assert.deepEqual(page.records, []);
  assert.equal(acquisitions.length, 4); assert.equal(acquisitions.slice(1).every(row => row.closes === 0), true);
  assert.deepEqual(await fs.readFile(native.transcriptPath), originalBytes);
  await assert.rejects(fs.access(native.transcriptPath + '.writer.lock'), {code: 'ENOENT'});
  await local.dispose();
  assert.equal(acquisitions.slice(1).every(row => row.closes === 0), true); assert.equal(providerCalls, 0);
  const evidence = {candidate: process.env.W6_CANDIDATE_COMMIT,
    owned: {aggregateError: true, originalPrimaryIdentity: true, originalCleanupIdentity: true,
      orderedCodes: failure.errors.map(error => error.code), causeIsPrimary: true, closes: 1, loads: 1},
    borrowed: {originalPrimaryIdentity: true, closes: 0, remainsUnclosedAfterGatewayDispose: true},
    incomplete: {historyRefused: true, historyError: diagnosticError.message, completeness: page.completeness,
      reasons: page.reasons, records: page.records.length}, acquisitions,
    nativeShadowBytesUnchanged: true, nativeFallback: false, writerAcquired: false,
    providerCalls, productionEdits: [], full35_8Accepted: false};
  await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log(JSON.stringify(evidence));
} finally {await local.dispose();}
