import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import ts from 'typescript';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { SopStateStore } from '../../src/sop/staffdeck/SopStateStore.ts';
import { ProjectMemoryBundle } from '../../src/cli/ProjectMemoryBundle.ts';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.ts';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.ts';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.ts';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.ts';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.ts';
import { JsonlRuntimeTraceSink } from '../../src/agent/runtime/observation/TraceStore.ts';
import { resolveProjectStorageId, createProjectId } from '../../src/pilot/paths.ts';

const art = process.env.W6_ARTIFACT_ROOT;
const save = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const tick = () => new Promise(done => setImmediate(done));
const rootFor = name => fs.mkdtempSync(join(art, name + '-'));
const config = extra => ({ schemaVersion: 1, agent: { model: 'local/test', interactionProfile: 'headless' },
  extension: { builtinPluginsEnabled: { funasr: false } }, modules: { skills: { enabled: false }, ...extra },
  router: { stats: { enabled: true } }, model: { providers: { local: { protocol: 'openai',
    url: 'http://127.0.0.1:1', apiKey: 'fixture-only', retry: { requestMaxRetries: 0, streamMaxRetries: 0 }, models: { test: {} } } } } });
const options = root => ({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root,
  env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1', DATABASE_PATH: join(root, 'auth.db'),
    PILOTDECK_STORAGE_ROOT: join(root, 'trace') } });
function cold(mode, input) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'tests/nonfrontend-conformance/W6-final-four-worker-20261027.mjs', mode, JSON.stringify(input)],
    { cwd: process.cwd(), env: process.env, encoding: 'utf8', timeout: 25000, maxBuffer: 4 * 1024 ** 2 });
  fs.writeFileSync(join(art, `${mode}-${input.stage ?? 'cold'}.stdout.log`), result.stdout ?? '');
  fs.writeFileSync(join(art, `${mode}-${input.stage ?? 'cold'}.stderr.log`), result.stderr ?? '');
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.equal(result.signal, null);
  const line = result.stdout.split('\n').find(line => line.startsWith('W6_FOUR:'));
  assert.ok(line, result.stdout); return JSON.parse(line.slice(8));
}
function jwt(userId) {
  const body = [ { alg: 'HS256', typ: 'JWT' }, { userId, exp: Math.floor(Date.now() / 1000) + 3600 } ]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.');
  return body + '.' + createHmac('sha256', 'local-fixture-secret').update(body).digest('base64url');
}

test('approval initialized native owner effect refusal survives cold Gateway restart', async () => {
  const root = rootFor('approval');
  const project = join(root, 'project'); fs.mkdirSync(project);
  const registered = join(root, 'projects', createProjectId(project)); fs.mkdirSync(registered, { recursive: true });
  fs.writeFileSync(join(registered, '.cwd'), project);
  const db = new DatabaseSync(join(root, 'auth.db'));
  db.exec(fs.readFileSync('ui/server/database/init.sql', 'utf8'));
  db.exec("INSERT INTO app_config (key,value) VALUES ('jwt_secret','local-fixture-secret'); INSERT INTO users (username,password_hash) VALUES ('owner','fixture')");
  db.close();
  let requests = 0;
  const server = createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    res.setHeader('content-type', 'application/json');
    if (req.method === 'GET') { res.statusCode = 404; res.end(JSON.stringify({ error: { code: 'SESSION_NOT_FOUND' } })); return; }
    const body = JSON.parse(Buffer.concat(chunks)); requests++;
    res.statusCode = 403;
    res.end(JSON.stringify({ protocolVersion: '3.0', requestId: body.requestId, ok: false,
      error: { code: 'ORIGINAL_APPROVAL_REFUSED', message: 'Original owner refuses approval effect' } }));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const sop = { enabled: true, hostAdapter: 'pilotdeck', implementationId: 'portable-sop', contract: 'sop.lifecycle/v3',
    transport: 'sop-http-v3', endpoint: `http://127.0.0.1:${server.address().port}`, definitionsPath: join(root, 'bundle.json'), defaultSopId: 'approval' };
  fs.writeFileSync(join(root, 'pilotdeck.yaml'), JSON.stringify(config({ sop })));
  const bundle = { sops: [{ id: 'approval', version: '1', content: { nodes: [{ node_id: 'approve', assignee_user_id: 'pilotdeck:owner' }] } }] };
  fs.writeFileSync(join(root, 'bundle.json'), JSON.stringify(bundle));
  let local = createLocalGateway({ ...options(root), projectRoot: project, fallbackProjectRoot: project });
  try {
    await local.ready;
    const session = await local.registry.createSession({ sessionKey: 'original', projectKey: project, channelKey: 'test' });
    await session.dispose?.();
    const admissionStorage = await local.registry.createPersistentSessionStorageAsync(project, 'original');
    await admissionStorage.restore();
    await admissionStorage.transcript.recordSessionMetadata('original', 'catalog-title', { title: 'Initialized approval session' });
    await admissionStorage.dispose();
    const profile = local.registry.resolve(project).snapshot.config.modules.sop;
    const storeRoot = join(profile.stateRoot, 'sessions');
    const store = new SopStateStore(storeRoot);
    await store.loadOrCreate('original', bundle, 'approval');
    await store.replace('original', bundle, { status: 'handoff', active_skill_id: 'approval', active_step_id: 'approve' });
    const snapshot = await store.status('original');
    const command = { sessionKey: 'original', projectKey: project, source: 'human', requestId: 'original-command',
      waitId: snapshot.wait.id, expectedRevision: snapshot.revision, message: 'Approved', approverAuthorization: 'Bearer ' + jwt('1') };
    await assert.rejects(local.gateway.resumeSop(command), { code: 'ORIGINAL_APPROVAL_REFUSED' });
    assert.equal(requests, 1);
    assert.deepEqual(await store.status('original'), snapshot);
    const file = join(storeRoot, Buffer.from('original').toString('base64url') + '.json');
    const afterRefusal = fs.readFileSync(file);
    assert.equal(JSON.parse(afterRefusal).resumeIntent, undefined);
    await local.dispose(); local = undefined;
    // Cold query uses the same initialized database, admission and original store.
    const result = await new Promise((done, reject) => {
      const child = import('node:child_process').then(({ spawn }) => {
        const p = spawn(process.execPath, ['--import', 'tsx', 'tests/nonfrontend-conformance/W6-final-four-worker-20261027.mjs', 'approval', JSON.stringify({ root, project, command })], { env: process.env });
        let out = '', err = ''; p.stdout.on('data', x => out += x); p.stderr.on('data', x => err += x);
        const timer = setTimeout(() => p.kill('SIGTERM'), 25000);
        p.once('close', (code, signal) => { clearTimeout(timer); fs.writeFileSync(join(art, 'approval-cold.stdout.log'), out); fs.writeFileSync(join(art, 'approval-cold.stderr.log'), err);
          if (code !== 0 || signal) reject(new Error(err + out)); else done(JSON.parse(out.split('\n').find(x => x.startsWith('W6_FOUR:')).slice(8))); });
      }); child.catch(reject);
    });
    assert.equal(result.snapshot.wait.id, snapshot.wait.id);
    assert.equal(result.snapshot.revision, snapshot.revision);
    assert.equal(requests, 1, 'restart/status cannot resend refused effect');
    assert.deepEqual(fs.readFileSync(file), afterRefusal);
    save(join(art, 'approval.json'), { initializedSchema: 'ui/server/database/init.sql', refusal: 'ORIGINAL_APPROVAL_REFUSED', requests, snapshot, cold: result, storeBytesUnchanged: true });
  } finally { await local?.dispose(); await new Promise(done => server.close(done)); }
});

test('memory native SQLite capture ACK loss retains original provider state across cold restart', async t => {
  const root = rootFor('memory');
  const memoryEntry = pathToFileURL(resolve('src/context/memory/edgeclaw-memory-core/lib/index.js')).href;
  const native = await import(memoryEntry);
  const core = await import(pathToFileURL(resolve('src/context/memory/edgeclaw-memory-core/lib/core/index.js')).href);
  const original = core.MemoryRepository.prototype.insertL0Session;
  let writes = 0, closes = 0;
  t.mock.method(core.MemoryRepository.prototype, 'insertL0Session', function(record) {
    original.call(this, record); writes++; throw new Error('ORIGINAL_MEMORY_ACK_LOST');
  });
  const close = native.EdgeClawMemoryService.prototype.close;
  t.mock.method(native.EdgeClawMemoryService.prototype, 'close', function() { closes++; return close.call(this); });
  const bundle = new ProjectMemoryBundle({ projectRoot: root, config: { enabled: true, provider: 'edgeclaw', rootDir: join(root, 'store'), captureStrategy: 'last_turn' } });
  const resources = bundle.stage();
  await resources.memory.captureTurn({ sessionId: 'original', projectRoot: root, errored: false,
    messages: [{ role: 'user', content: [{ type: 'text', text: 'Remember the original persisted fact.' }] }] });
  assert.equal(writes, 1);
  const disposing = bundle.dispose(); assert.equal(bundle.dispose(), disposing); await disposing;
  assert.equal(closes, 1);
  const first = cold('memory', { root, stage: 'first' }), second = cold('memory', { root, stage: 'second' });
  assert.notEqual(first.pid, second.pid);
  assert.equal(first.rows.length, 1); assert.deepEqual(second.rows, first.rows);
  assert.equal(first.rows[0].sessionKey, 'original');
  assert.match(first.rows[0].messages[0].content, /original persisted fact/);
  assert.equal(writes, 1); assert.equal(closes, 1);
  save(join(art, 'memory.json'), { writes, closes, originalProvider: true, refusedAt: 'MemoryRepository.insertL0Session after SQLite run', advisoryCaptureResolved: true, first, second });
});

test('tool artifact installed selected native backend drains through Gateway and original release owner', async () => {
  const root = rootFor('artifact'), packageRoot = join(root, 'node_modules/@pilotdeck/selected-artifact');
  const inputs = new Set();
  function compile(file) {
    if (inputs.has(file)) return; inputs.add(file);
    const source = fs.readFileSync(file, 'utf8');
    const target = join(packageRoot, file.replace(/\.tsx?$/, '.js'));
    fs.mkdirSync(dirname(target), { recursive: true });
    fs.writeFileSync(target, ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
    for (const imp of ts.preProcessFile(source, true, true).importedFiles) {
      if (!imp.fileName.startsWith('.')) continue;
      const targetFile = resolve(dirname(file), imp.fileName).replace(/\.js$/, '.ts');
      if (fs.existsSync(targetFile)) compile(targetFile.slice(process.cwd().length + 1));
    }
  }
  compile('src/gateway/client/GatewayToolResultArtifactStore.ts');
  compile('src/gateway/client/GatewayAgentEventProjector.ts');
  fs.writeFileSync(join(packageRoot, 'package.json'), JSON.stringify({ type: 'module', name: '@pilotdeck/selected-artifact' }));
  fs.symlinkSync(resolve('node_modules'), join(packageRoot, 'node_modules'));
  const { GatewayToolResultArtifactStore } = await import(pathToFileURL(join(packageRoot, 'src/gateway/client/GatewayToolResultArtifactStore.js')));
  const { GatewayAgentEventProjector } = await import(pathToFileURL(join(packageRoot, 'src/gateway/client/GatewayAgentEventProjector.js')));
  let release, entered;
  const gate = new Promise(done => release = done), began = new Promise(done => entered = done);
  let writes = 0, drains = 0, closes = 0;
  const store = new GatewayToolResultArtifactStore({ rootDir: join(root, 'spill'), thresholdBytes: 0,
    async writeText(file, text) { writes++; fs.writeFileSync(file, text); entered(); await gate; throw new Error('ORIGINAL_SPILL_ACK_LOST'); } });
  const drain = store.drain.bind(store), close = store.close.bind(store);
  store.drain = () => { drains++; return drain(); }; store.close = () => { closes++; return close(); };
  const projector = new GatewayAgentEventProjector({ toolResultArtifacts: store });
  fs.writeFileSync(join(root, 'pilotdeck.yaml'), JSON.stringify(config()));
  const local = createLocalGateway({ ...options(root), toolResultArtifactStore: store, agentEventProjector: projector });
  try {
    await local.ready;
    const frames = projector.project({ runId: 'run', event: { type: 'tool_result', sessionId: 'original', turnId: 'turn', result: {
      type: 'success', toolCallId: 'tool', toolName: 'bash', content: [{ type: 'text', text: 'original native spill'.repeat(500) }], startedAt: new Date().toISOString(), completedAt: new Date().toISOString() } } });
    await began; assert.equal(frames[0].ok, true);
    const shutting = local.dispose(); let settled = false; void shutting.then(() => settled = true);
    await tick(); assert.equal(settled, false); assert.equal(closes, 0);
    release(); await shutting;
    assert.equal(writes, 1); assert.equal(closes, 0, 'borrowed backend belongs to selecting owner');
    assert.equal(drains, 1);
    await store.close(); assert.equal(closes, 1);
    assert.equal(store.persist({ sessionId: 'late', turnId: 'late', toolCallId: 'late', text: 'late' }), undefined);
    assert.match(fs.readFileSync(frames[0].resultPath, 'utf8'), /original native spill/);
    save(join(art, 'artifact.json'), { installedPackage: packageRoot, compiledInputs: [...inputs], writes, drains, closes,
      originalToolSuccess: frames[0].ok, originalReleaseOwner: 'selecting host owns close; Gateway borrows and drains', durableReceiptClaimed: false });
  } finally { release(); await local.dispose(); }
});

test('observation named selected backend inventory preserves per-source completeness on cold Gateway', async () => {
  const root = rootFor('observation');
  fs.writeFileSync(join(root, 'pilotdeck.yaml'), JSON.stringify(config()));
  let local = createLocalGateway(options(root));
  try {
    await local.ready;
    const storage = await local.registry.createPersistentSessionStorageAsync(root, 'original');
    await storage.restore(); await storage.transcript.recordSessionEvent('original', 'turn', { type: 'turn_started' });
    await storage.transcript.recordSessionMetadata('original', 'turn', { title: 'Original history' });
    await storage.dispose();
    const now = new Date().toISOString();
    local.registry.resolve(root).router.stats.observe({ sessionId: 'original', projectPath: root, invocationId: 'invocation', attemptId: 'attempt',
      scenarioType: 'general', resolvedFrom: 'default', provider: 'local', model: 'test', usage: { inputTokens: 1, outputTokens: 1 }, startedAt: now, endedAt: now });
    const cronPaths = resolveCronPaths({ pilotHome: root, projectKey: root });
    const cron = new CronTaskStore(cronPaths);
    await cron.appendRun({ schemaVersion: 1, runId: 'cron-run', taskId: 'cron-task', sessionKey: 'original', projectKey: root, startedAt: now, finishedAt: now, outcome: 'success' });
    await cron.appendRunEvent('cron-run', { type: 'result', runId: 'cron-run' });
    const aoPaths = resolveAlwaysOnPaths({ pilotHome: root, projectKey: root });
    const ao = new AlwaysOnEventStore(aoPaths);
    await ao.appendEvent({ schemaVersion: 1, eventId: 'ao-event', runId: 'original', projectKey: root, timestamp: now, phase: 'run_completed' });
    const sink = new JsonlRuntimeTraceSink({ root: join(root, 'trace') }, { workspaceId: resolveProjectStorageId(root, root), sessionId: 'original', turnId: 'turn' });
    const observation = new RuntimeObservation({ projectId: root, workspaceId: resolveProjectStorageId(root, root), sessionId: 'original', turnId: 'turn' }, sink);
    observation.record('mutation', 'original.observation', { entityChange: { entity: { type: 'fixture.fact', id: 'original', owner: 'original-producer', scope: 'session' }, action: 'observe', phase: 'confirmed' } });
    observation.record('lifecycle', 'producer.ended'); await sink.flush();
    const sourceFiles = [storage.transcriptPath, cronPaths.runHistoryFile, aoPaths.eventsFile, sink.path,
      local.registry.resolve(root).router.stats.jsonlPath];
    const bytes = sourceFiles.map(file => fs.readFileSync(file));
    const first = await inventory(local, root);
    await local.dispose(); local = undefined;
    const second = cold('observation', { root });
    assert.deepEqual(second.inventory, first);
    sourceFiles.forEach((file, index) => assert.deepEqual(fs.readFileSync(file), bytes[index], file));
    save(join(art, 'observation.json'), { first, cold: second, selectedBackends: Object.keys(first), sourceFiles,
      originalSourceBytesUnchanged: true, completeWholeHistory: false });
  } finally { await local?.dispose(); }
});

export async function inventory(local, root) {
  const query = { projectId: root, sessionId: 'original' };
  const listing = await local.gateway.entitiesQuery(query);
  assert.deepEqual([...listing.sources].sort(), ['always-on.store', 'cron.store', 'model.attempt', 'runtime-live', 'runtime-trace', 'session.entry+session.turn'].sort());
  assert.equal(listing.completeness, 'unavailable'); assert.ok(listing.reasons.includes('entity_source_required'));
  const pages = {};
  for (const sourceId of listing.sources) {
    const page = await local.gateway.entitiesQuery({ ...query, sourceId });
    pages[sourceId] = { durability: page.durability, completeness: page.completeness, reasons: page.reasons, count: page.records.length };
  }
  assert.equal(pages['session.entry+session.turn'].completeness, 'complete');
  assert.equal(pages['session.entry+session.turn'].count, 2);
  assert.equal(pages['runtime-live'].completeness, 'unavailable');
  assert.ok(pages['runtime-live'].reasons.includes('memory_history_process_local'));
  assert.equal(pages['runtime-trace'].completeness, 'incomplete');
  assert.equal(pages['runtime-trace'].count, 1);
  assert.ok(pages['runtime-trace'].reasons.includes('runtime_entity_producer_coverage_unavailable'));
  assert.equal(pages['cron.store'].completeness, 'complete');
  assert.equal(pages['cron.store'].count, 2);
  assert.equal(pages['always-on.store'].completeness, 'incomplete');
  assert.ok(pages['always-on.store'].reasons.includes('always_on_phase_observed_records_only'));
  assert.equal(pages['always-on.store'].count, 1);
  assert.equal(pages['model.attempt'].completeness, 'incomplete');
  assert.equal(pages['model.attempt'].count, 1);
  assert.ok(pages['model.attempt'].reasons.includes('model_stats_not_invocation_history'));
  return pages;
}
