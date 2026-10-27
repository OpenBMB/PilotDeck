import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from './W5-archive-child-process-20261026.mjs';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-run-event-projection-repair-20261026-c';
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-producer-process-cold-wire-20261026-b';
const candidate = path.join(out, 'candidate');
const manifest = JSON.parse(fs.readFileSync(path.join(author, 'candidate.json')));
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
function snapshot(file) { return { file, bytes: fs.readFileSync(file), mtime: fs.statSync(file, { bigint: true }).mtimeNs }; }
function changed(rows) { return rows.filter(row => !row.bytes.equals(fs.readFileSync(row.file))
  || row.mtime !== fs.statSync(row.file, { bigint: true }).mtimeNs).map(row => row.file); }
assert.ok(fs.statfsSync(workspace).bavail * fs.statfsSync(workspace).bsize >= 10 * 1024 ** 3);
assert.equal(fs.existsSync(out), false);
const preserved = [...manifest.inputs.map(row => path.join(manifest.candidate, row.file)),
  ...['candidate.json', 'receipt.json', 'test.log'].map(file => path.join(author, file))].map(snapshot);
fs.mkdirSync(out);
execFileSync('cp', ['-cR', manifest.candidate, candidate]);
const before = manifest.inputs.map(row => snapshot(path.join(candidate, row.file)));
assert.ok(before.every((row, index) => row.bytes.equals(preserved[index].bytes)));
const runtime = path.join(out, 'runtime');
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', NO_COLOR: '1' };
for (const [key, directory] of [['HOME', 'home'], ['PILOT_HOME', 'pilot-home'], ['TMPDIR', 'tmp'], ['W5_ARTIFACT_ROOT', 'storage']]) {
  env[key] = path.join(runtime, directory); fs.mkdirSync(env[key], { recursive: true });
}
delete env.NODE_OPTIONS;
const inputs = { author, candidate, source_inputs: manifest.inputs.length, dependencies: manifest.dependencies,
  dependency_boundary: manifest.dependency_boundary, source_boundary: 'Exact frozen prior producer-wire input bytes;not current combined workspace acceptance',
  original_test: 'tests/nonfrontend-conformance/W5-cron-producer-event-query-20261026.spec.ts',
  reader_test: 'tests/nonfrontend-conformance/W5-cron-run-event-wire-repair-20261026.spec.ts',
  no_native_copy_or_identity_rewrite: true, no_production_edits: true };
fs.writeFileSync(path.join(out, 'candidate.json'), JSON.stringify(inputs, null, 2) + '\n', { flag: 'wx' });
fs.copyFileSync(new URL(import.meta.url), path.join(out, 'runner.mjs'), fs.constants.COPYFILE_EXCL);
const stages = [];
for (const [name, extra, file] of [
  ['producer', [], inputs.original_test],
  ['reader', ['--test-name-pattern=original CronFire run events retain native sequence'], inputs.reader_test],
]) {
  const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', ...extra, file];
  const started_at = new Date().toISOString();
  const result = spawnSync(node, args, { cwd: candidate, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 ** 2 });
  const log = (result.stdout ?? '') + (result.stderr ?? '');
  fs.writeFileSync(path.join(out, name + '.log'), log, { flag: 'wx' });
  const counts = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped'].map(key =>
    [key, Number(log.match(new RegExp('^# ' + key + ' (\\d+)$', 'm'))?.[1] ?? 0)]));
  const receipt = { name, pid: result.pid, command: [node, ...args], cwd: candidate, started_at, finished_at: new Date().toISOString(),
    exit_code: result.status, signal: result.signal, error: result.error?.message,
    natural_exit: result.status !== null && result.signal === null, counts };
  stages.push(receipt);
  fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
  if (result.status !== 0 || result.signal || counts.pass !== 1 || counts.fail || counts.cancelled) break;
}
const homes = fs.readdirSync(env.W5_ARTIFACT_ROOT).filter(name => name.startsWith('cron-event-producer-'));
const observations = homes.map(name => {
  const home = path.join(env.W5_ARTIFACT_ROOT, name), original = JSON.parse(fs.readFileSync(path.join(home, 'event-query-observations.json')));
  const file = path.join(home, 'event-wire-observations.json');
  const reader = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : null;
  return { runId: original.runId, producer_dispatches: original.dispatches, producer_releases: original.releases,
    originalNative: original.native, originalPage: original.page, readerPage: reader?.page,
    reader_model_requests: reader?.modelRequests, invalidWireCursorRefused: reader?.invalidWireCursorRefused };
});
const drift = changed(before), author_changed = changed(preserved);
const receipt = { run_id: 'W5-CRON-PRODUCER-PROCESS-COLD-WIRE-20261026', ...inputs, stages, observations, drift, author_changed,
  processes: stages.map(row => row.pid), production_edits: [], independent_acceptance: false, author_evidence_only: true,
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
fs.writeFileSync(path.join(out, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(receipt));
assert.equal(stages.length, 2);
assert.notEqual(stages[0].pid, stages[1].pid);
assert.ok(stages.every(row => row.exit_code === 0 && row.natural_exit && row.counts.pass === 1 && !row.counts.fail && !row.counts.cancelled));
assert.equal(observations.length, 1);
assert.deepEqual(observations[0].originalPage.records.map(row => row.eventId), observations[0].readerPage.records.map(row => row.eventId));
assert.equal(observations[0].readerPage.records.length, 2);
assert.equal(observations[0].readerPage.completeness, 'complete');
assert.equal(observations[0].reader_model_requests, 0); assert.equal(observations[0].invalidWireCursorRefused, true);
assert.deepEqual(drift, []); assert.deepEqual(author_changed, []);
