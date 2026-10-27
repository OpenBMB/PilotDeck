import assert from 'node:assert/strict';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join, relative, resolve } from 'node:path';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const gateway = process.argv[2] === 'gateway';
const phase = process.argv[2] === 'phase';
const wire = process.argv[2] === 'wire';
const mapping = process.argv[2] === 'mapping';
const producerWire = process.argv[2] === 'producer-wire';
const cronEvents = process.argv[2] === 'cron-events';
const cronRepair = process.argv[2] === 'cron-repair';
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/'
  + (cronRepair ? 'cron-run-event-projection-repair-20261026' + (process.argv[3] ?? '')
    : cronEvents ? 'cron-producer-event-query-20261026' + (process.argv[3] ?? '')
    : producerWire ? 'ao-producer-durable-wire-20261026' + (process.argv[3] ?? '')
    : mapping ? 'ao-durable-phase-session-repair-20261026' + (process.argv[3] ?? '')
    : wire ? 'gateway-durable-wire-query-20261026' + (process.argv[3] ?? '')
    : phase ? 'gateway-ao-phase-cold-identity-20261026' + (process.argv[3] ?? '')
    : gateway ? 'gateway-durable-automation-query-20261026' + (process.argv[3] ?? '') : 'entity-source-r77-repair-20261026');
const candidate = join(out, 'candidate');
const ts = createRequire(import.meta.url)('typescript');
const tests = cronRepair ? ['tests/nonfrontend-conformance/W5-cron-run-event-wire-repair-20261026.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-run-event-projection-20261026.spec.ts']
  : cronEvents ? ['tests/nonfrontend-conformance/W5-cron-producer-event-query-20261026.spec.ts']
  : producerWire ? ['tests/nonfrontend-conformance/W5-ao-producer-durable-wire-20261026.spec.ts']
  : mapping ? ['tests/nonfrontend-conformance/W5-gateway-ao-phase-cold-identity-20261026.spec.ts',
  'tests/nonfrontend-conformance/W5-ao-phase-session-mapping-20261026.spec.ts',
  'tests/nonfrontend-conformance/W5-cron-ao-entity-source-20261026.spec.ts']
  : wire ? ['tests/nonfrontend-conformance/W5-gateway-durable-wire-query-20261026.spec.ts']
  : phase ? ['tests/nonfrontend-conformance/W5-gateway-ao-phase-cold-identity-20261026.spec.ts']
  : gateway ? ['tests/nonfrontend-conformance/W5-gateway-durable-automation-query-20261026.spec.ts']
  : ['tests/nonfrontend-conformance/W5-cron-ao-entity-source-20261026.spec.ts',
  'docs/plan/nonfrontend-conformance/W4/remediation/entity-source-review-0829.spec.ts'];
const phaseRed = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/gateway-ao-phase-cold-identity-20261026';
if (mapping) assert.ok(readFileSync(join(source, tests[0])).equals(readFileSync(join(phaseRed, 'candidate', tests[0]))));
if (cronRepair) assert.ok(readFileSync(join(source, 'tests/nonfrontend-conformance/W5-cron-producer-event-query-20261026.spec.ts'))
  .equals(readFileSync('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-producer-event-query-20261026/candidate/tests/nonfrontend-conformance/W5-cron-producer-event-query-20261026.spec.ts')));
mkdirSync(out);
const inputs = new Map();
function capture(file) {
  if (inputs.has(file)) return;
  const path = join(source, file), bytes = readFileSync(path), info = statSync(path);
  mkdirSync(dirname(join(candidate, file)), { recursive: true });
  writeFileSync(join(candidate, file), bytes, { flag: 'wx' });
  inputs.set(file, { file, bytes: bytes.length, source_mtime_ms: info.mtimeMs });
  if (!/\.[cm]?[jt]s$/.test(file)) return;
  const emitted = ts.transpileModule(bytes.toString('utf8'), { fileName: file,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const imports = [...ts.preProcessFile(emitted, true, true).importedFiles.map(item => item.fileName),
    ...[...emitted.matchAll(/createRequire\(import\.meta\.url\)\(\s*['"]([^'"]+)['"]/g)].map(item => item[1]),
    ...[...emitted.matchAll(/(?:[A-Za-z_$][\w$]*[Rr]equire|require|import)\(\s*['"]([^'"]+)['"]/g)].map(item => item[1])];
  for (const imported of imports) {
    if (!imported.startsWith('.')) continue;
    const raw = resolve(dirname(path), imported);
    const importedPath = [raw, raw.replace(/\.js$/, '.ts'), raw.replace(/\.mjs$/, '.mts')].find(value => {
      try { return statSync(value).isFile(); } catch { return false; }
    });
    assert.ok(importedPath, `Missing runtime import ${file}:${imported}`);
    capture(relative(source, importedPath));
  }
}
for (const file of ['package.json', ...tests, 'tests/nonfrontend-conformance/W5-run-entity-source-r77-repair-20261026.mjs']) capture(file);
if (mapping) for (const file of ['src/always-on/protocol/types.ts',
  'src/agent/runtime/observation/EntityTracking.ts', 'src/agent/runtime/observation/RuntimeObservation.ts',
  'src/always-on/storage/AlwaysOnPaths.ts']) capture(file);
const dependencies = join(source, 'node_modules');
symlinkSync(dependencies, join(candidate, 'node_modules'));
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', NO_COLOR: '1' };
for (const [key, directory] of [['HOME', 'home'], ['PILOT_HOME', 'pilot-home'], ['TMPDIR', 'tmp'], ['W4_ENTITY_OUTPUT', 'output'], ['W5_ARTIFACT_ROOT', 'storage']]) {
  env[key] = join(out, directory);
  mkdirSync(env[key]);
}
delete env.NODE_OPTIONS;
const manifest = { source, candidate, inputs: [...inputs.values()], tests, dependencies,
  dependency_boundary: 'node_modules reused read-only; dependency bytes not frozen',
  historical_candidate_binding: false, author_evidence_only: true, independent_acceptance: false };
writeFileSync(join(out, 'candidate.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', ...tests];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? '');
writeFileSync(join(out, 'test.log'), log, { flag: 'wx' });
const counts = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped'].map(key =>
  [key, Number(log.match(new RegExp(`^# ${key} (\\d+)$`, 'm'))?.[1] ?? 0)]));
const drift = [...inputs.values()].filter(row => statSync(join(source, row.file)).mtimeMs !== row.source_mtime_ms
  || !readFileSync(join(source, row.file)).equals(readFileSync(join(candidate, row.file)))).map(row => row.file);
const phaseObservations = mapping ? readdirSync(env.W5_ARTIFACT_ROOT).filter(name => name.startsWith('ao-phase-cold-')).map(name => {
  const value = JSON.parse(readFileSync(join(env.W5_ARTIFACT_ROOT, name, 'identity-observations.json')));
  assert.equal(value.pages.length, 2);
  assert.equal(value.dispatches, 2);
  for (const { input, page } of value.pages) {
    assert.equal(page.durability, 'durable'); assert.equal(page.completeness, 'complete'); assert.deepEqual(page.reasons, []);
    assert.equal(page.records.length, value.native.length);
    for (const row of page.records) {
      assert.equal(row.data.entityChange.entity.id, value.parent);
      assert.equal(row.correlation.operationId, value.parent);
      assert.equal(row.correlation.sessionId, input.sessionKey.replaceAll(value.native[0].projectKey, '[project]'));
      assert.equal(row.correlation.projectId, undefined);
      assert.ok(value.native.some(event => row.eventId.endsWith(':phase:' + event.eventId)));
    }
  }
  return { parent: value.parent, pages: value.pages.map(({ input, page }) => ({ session: input.sessionKey,
    records: page.records.length, completeness: page.completeness })), exact_native_identity: true };
}) : undefined;
const receipt = { run_id: cronRepair ? 'W5-CRON-RUN-EVENT-PROJECTION-REPAIR-20261026' : cronEvents ? 'W5-CRON-PRODUCER-EVENT-QUERY-20261026'
  : producerWire ? 'W5-AO-PRODUCER-DURABLE-WIRE-20261026'
  : mapping ? 'W5-AO-DURABLE-PHASE-SESSION-REPAIR-20261026'
  : wire ? 'W5-GATEWAY-DURABLE-WIRE-QUERY-20261026'
  : phase ? 'W5-GATEWAY-AO-PHASE-COLD-IDENTITY-20261026'
  : gateway ? 'W5-GATEWAY-DURABLE-AUTOMATION-QUERY-20261026' : 'W5-ENTITY-SOURCE-R77-REPAIR-20261026', command: [process.execPath, ...args],
  cwd: candidate, started_at, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal,
  error: result.error?.message, natural_exit: result.status !== null && result.signal === null, force_exit: false,
  counts, drift, candidate: join(out, 'candidate.json'), artifact: join(out, 'test.log'),
  production_edits: cronRepair ? ['src/cron/storage/CronEntitySource.ts', 'src/cron/storage/CronTaskStore.ts', 'src/cron/storage/JsonlSource.ts']
    : mapping ? ['src/always-on/storage/AlwaysOnEntitySource.ts', 'src/always-on/protocol/phaseSessionKey.ts',
    'src/always-on/runtime/DiscoveryFire.ts'] : gateway || phase || wire || producerWire || cronEvents ? [] : ['src/cron/storage/CronEntitySource.ts', 'src/always-on/storage/AlwaysOnEntitySource.ts'],
  historical_candidate_binding: false, phaseObservations,
  original_red: cronRepair ? '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-producer-event-query-20261026/receipt.json'
    : mapping ? join(phaseRed, 'receipt.json') : '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W4/remediation/R77-entity-source-0829/receipt.json',
  author_evidence_only: true, independent_acceptance: false, W6_gateway_integration_accepted: false,
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(out, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
console.log(log);
console.log(JSON.stringify(receipt));
assert.equal(result.status, 0);
assert.equal(result.signal, null);
assert.deepEqual(drift, []);
const expected = cronRepair ? 3 : producerWire ? 2 : mapping ? 3 : gateway || phase || wire || cronEvents ? 1 : 7;
assert.deepEqual(counts, { tests: expected, pass: expected, fail: 0, cancelled: 0, skipped: 0 });
