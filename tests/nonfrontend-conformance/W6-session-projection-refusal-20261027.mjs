import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const root = process.env.W6_ARTIFACT_ROOT, candidate = process.env.W6_CANDIDATE_ROOT;
const load = file => import(pathToFileURL(path.join(candidate, 'dist/src', file)));
const {createLocalGateway} = await load('cli/createLocalGateway.js');
const {createAgentProjectSessionStorage} = await load('session/storage/ProjectSessionStorage.js');
const {getPilotProjectChatDir, createProjectId} = await load('pilot/index.js');
const {DEFAULT_MODEL_CAPABILITIES} = await load('model/protocol/capabilities.js');
const project = path.join(root, 'project'), home = path.join(root, 'pilot-home');
await fs.mkdir(project); await fs.mkdir(home, {recursive: true});
const registration = path.join(home, 'projects', createProjectId(project));
await fs.mkdir(registration, {recursive: true}); await fs.writeFile(path.join(registration, '.cwd'), project);
const configPath = path.join(project, 'pilotdeck.yaml');
await fs.writeFile(configPath, 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
const env = {...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath};
let providerCalls = 0;
const model = {async *stream() {providerCalls++; assert.fail('No provider stream');},
  async complete() {providerCalls++; assert.fail('No provider complete');},
  getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({input: ['text']}),
  getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined};
const sourceId = 'original-session', foreignId = 'foreign-session';
const source = createAgentProjectSessionStorage({projectRoot: project, pilotHome: home, sessionId: sourceId});
await source.restore();
await source.transcript.recordSessionMetadata(sourceId, 'source-metadata', {title: 'ORIGINAL_SOURCE_FACT'});
await source.dispose();
const sourcePath = source.transcriptPath, originalBytes = await fs.readFile(sourcePath);
let mode = 'foreign', closes = 0, hydrations = 0, appends = 0;
const acquired = [];
const refusal = Object.assign(new Error('Original selected projection hydration refused'), {code: 'ORIGINAL_HYDRATION_REFUSED'});
const adapter = {getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
  createSessionStorage(input) {
    const storage = createAgentProjectSessionStorage(input);
    const loadOriginal = storage.persistence.load.bind(storage.persistence);
    const hydrateOriginal = storage.projections.hydrate.bind(storage.projections);
    const disposeOriginal = storage.dispose.bind(storage);
    const appendOriginal = storage.persistence.append.bind(storage.persistence);
    const record = {sessionId: input.sessionId, mode, closes: 0}; acquired.push(record);
    storage.persistence.load = async (...args) => {
      const result = await loadOriginal(...args);
      if (mode === 'unavailable') throw refusal;
      if (mode === 'foreign') return {...result, entries: result.entries.map(entry => ({...entry, sessionId: foreignId}))};
      return result;
    };
    storage.persistence.append = async (...args) => {appends++; return appendOriginal(...args);};
    storage.projections.hydrate = (...args) => {
      hydrations++;
      if (mode === 'hydrate') throw refusal;
      return hydrateOriginal(...args);
    };
    storage.dispose = async () => {record.closes++; closes++; await disposeOriginal();};
    return storage;
  }};
const local = createLocalGateway({projectRoot: project, pilotHome: home, env, builtinPlugins: [],
  nativeSessionStorage: adapter, __testModelFactory: () => model});
try {
  await local.ready;
  const input = {projectId: project, sessionId: sourceId, entityType: 'session.entry',
    sourceId: 'session.entry+session.turn', limit: 10};
  const foreign = await local.gateway.entitiesQuery(input).then(() => assert.fail('Foreign source must refuse'), error => error);
  assert.equal(foreign.code, 'ENTITY_SOURCE_UNAVAILABLE');
  assert.match(foreign.cause.message, /foreign scope/);
  assert.equal(acquired.length, 1); assert.equal(acquired[0].sessionId, sourceId);
  assert.equal(acquired[0].closes, 1); assert.equal(hydrations, 0); assert.equal(appends, 0);
  assert.deepEqual(await fs.readFile(sourcePath), originalBytes);
  const foreignEvidence = {requestedSessionId: sourceId, returnedSessionId: foreignId,
    sourceAlias: input.sourceId, errorCode: foreign.code, originalCause: foreign.cause.message,
    sourceIdentityRetained: true, returnedHistory: false, synthesizedHistory: false, ownedCloses: 1};

  mode = 'hydrate';
  const before = acquired.length;
  const failed = await local.registry.createSession({sessionKey: sourceId, projectKey: project, channelKey: 'api_server'})
    .then(() => assert.fail('Hydration must refuse before session publication'), error => error);
  const contains = error => error === refusal || error?.cause === refusal
    || (error instanceof AggregateError && error.errors.some(contains));
  assert.ok(contains(failed), 'Original hydration Error must be retained');
  assert.equal(hydrations, 1); assert.equal(acquired.length, before + 1);
  assert.equal(acquired.at(-1).closes, 1); assert.equal(appends, 0);
  assert.deepEqual(await fs.readFile(sourcePath), originalBytes);
  await assert.rejects(fs.access(sourcePath + '.writer.lock'), {code: 'ENOENT'});

  mode = 'unavailable';
  const unavailable = await local.gateway.entitiesQuery(input).then(() => assert.fail('Unavailable source must refuse'), error => error);
  assert.equal(unavailable.code, 'ENTITY_SOURCE_UNAVAILABLE'); assert.equal(unavailable.cause, refusal);
  assert.equal(acquired.at(-1).closes, 1); assert.equal(providerCalls, 0); assert.equal(appends, 0);
  assert.deepEqual(await fs.readFile(sourcePath), originalBytes);
  const evidence = {candidate: process.env.W6_CANDIDATE_COMMIT, foreign: foreignEvidence,
    hydration: {requestedSessionId: sourceId, originalErrorCode: refusal.code, originalErrorRetained: true,
      hydrationCalls: hydrations, ownedCloses: acquired[before].closes, preparationRefused: true,
      subsequentReadCode: unavailable.code, subsequentReadOriginalCause: unavailable.cause === refusal,
      syntheticHistory: false, sourceBytesUnchanged: true, writerReleased: true},
    acquisitions: acquired, closes, appends, providerCalls, productionEdits: [], full35_8Accepted: false};
  await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log(JSON.stringify(evidence));
} finally {await local.dispose();}
