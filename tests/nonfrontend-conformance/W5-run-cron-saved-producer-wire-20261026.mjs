import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const producer = path.join(artifacts, 'cron-producer-event-query-20261026');
const frozen = path.join(artifacts, 'ao-producer-durable-wire-20261026');
const out = path.join(artifacts, 'cron-saved-producer-wire-20261026');
assert.equal(fs.existsSync(out), false);
assert.ok(fs.statfsSync(root).bavail * fs.statfsSync(root).bsize >= 10 * 1024 ** 3);
const manifest = JSON.parse(fs.readFileSync(path.join(frozen, 'candidate.json')));
function snap(file) { return { file, bytes: fs.readFileSync(file), mtime: fs.statSync(file, { bigint: true }).mtimeNs }; }
function files(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(path.join(dir, e.name)) : e.isFile() ? [path.join(dir, e.name)] : []); }
const savedHome = path.join(producer, 'storage', 'cron-event-producer-nX1QSO');
const preservation = [...files(savedHome), ...['candidate.json', 'receipt.json', 'test.log'].map(f => path.join(producer, f)),
  ...manifest.inputs.map(row => path.join(manifest.candidate, row.file))].map(snap);
for (const f of ['src/cron/storage/CronEntitySource.ts', 'src/cron/storage/CronTaskStore.ts', 'src/cron/runtime/CronFire.ts'])
  assert.ok(fs.readFileSync(path.join(producer, 'candidate', f)).equals(fs.readFileSync(path.join(manifest.candidate, f))));
fs.mkdirSync(out);
const candidate = path.join(out, 'candidate'), home = path.join(out, 'saved-home');
execFileSync('cp', ['-cR', manifest.candidate, candidate]);
execFileSync('cp', ['-cR', savedHome, home]);
const testFile = 'tests/nonfrontend-conformance/W5-cron-saved-producer-wire-20261026.spec.ts';
fs.copyFileSync(path.join(root, testFile), path.join(candidate, testFile), fs.constants.COPYFILE_EXCL);
const before = [...manifest.inputs.map(row => path.join(candidate, row.file)), path.join(candidate, testFile)].map(snap);
const env = { ...process.env, TSX_DISABLE_CACHE: '1', NO_COLOR: '1', PILOTDECK_TELEMETRY_ENABLED: '0',
  W5_CRON_SAVED_HOME: home, W5_CRON_WIRE_OBSERVATIONS: path.join(out, 'wire-observations.json') };
for (const [key, dir] of [['HOME', 'private-home'], ['PILOT_HOME', 'pilot-home'], ['TMPDIR', 'tmp']]) {
  env[key] = path.join(out, dir); fs.mkdirSync(env[key]);
}
delete env.NODE_OPTIONS;
const inputs = { candidate, author_frozen: frozen, producer_receipt: path.join(producer, 'receipt.json'),
  source_inputs: before.length, test: testFile, saved_home: home, original_native_home: savedHome,
  boundary: 'Exact previous frozen819 inputs plus one new W5 test;private copy of saved native producer directory without identity rewrite;source project absolute path retained',
  dependencies: manifest.dependencies, dependency_boundary: manifest.dependency_boundary };
fs.writeFileSync(path.join(out, 'candidate.json'), JSON.stringify(inputs, null, 2) + '\n', { flag: 'wx' });
fs.copyFileSync(new URL(import.meta.url), path.join(out, 'runner.mjs'));
const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', testFile];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? '');
fs.writeFileSync(path.join(out, 'test.log'), log, { flag: 'wx' });
const counts = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped'].map(k => [k, Number(log.match(new RegExp('^# ' + k + ' (\\d+)$', 'm'))?.[1] ?? 0)]));
const changed = rows => rows.filter(row => !row.bytes.equals(fs.readFileSync(row.file)) || row.mtime !== fs.statSync(row.file, { bigint: true }).mtimeNs).map(row => row.file);
const receipt = { run_id: 'W5-CRON-SAVED-PRODUCER-WIRE-20261026', ...inputs, command: [process.execPath, ...args],
  started_at, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal, error: result.error?.message,
  natural_exit: result.status !== null && result.signal === null, counts, drift: changed(before), preservation_drift: changed(preservation),
  observations: fs.existsSync(env.W5_CRON_WIRE_OBSERVATIONS) ? JSON.parse(fs.readFileSync(env.W5_CRON_WIRE_OBSERVATIONS)) : null,
  producer_rerun: false, production_edits: [], independent_acceptance: false, whole_clause_pass: false, parent_acceptance: 0 };
fs.writeFileSync(path.join(out, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
console.log(log); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.equal(result.signal, null);
assert.deepEqual(counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(receipt.drift, []); assert.deepEqual(receipt.preservation_drift, []);

