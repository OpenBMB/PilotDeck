import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const author = path.join(artifacts, 'W6/remediation/final-integration-successor-b-20261026/PilotDeck');
const parent = path.join(artifacts, 'W5/w6-metadata-observation-independent-20261026');
const candidate = path.join(parent, 'fixed/PilotDeck'), out = path.join(parent, 'c4-boundaries');
assert.equal(fs.existsSync(out), false);
const meta = JSON.parse(fs.readFileSync(path.join(parent, 'fixed/inputs.json')));
const capture = root => meta.inputs.map(file => ({ file, bytes: fs.readFileSync(path.join(root, file)),
  mtime: String(fs.statSync(path.join(root, file), { bigint: true }).mtimeNs) }));
const drift = (root, before) => before.filter(x => !fs.readFileSync(path.join(root, x.file)).equals(x.bytes)
  || String(fs.statSync(path.join(root, x.file), { bigint: true }).mtimeNs) !== x.mtime).map(x => x.file);
const sourceBefore = capture(author), candidateBefore = capture(candidate);
for (const x of sourceBefore) assert.ok(fs.readFileSync(path.join(candidate, x.file)).equals(x.bytes), x.file);
fs.mkdirSync(out);
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node', results = [];
for (const [id, file] of [['boundaries', 'W6-c4-cancelled-restoration.spec.mjs'], ['failure-expiry', 'W5-c4-current-integration-20261026.spec.mjs']]) {
  const stat = fs.statfsSync(artifacts), available = Number(stat.bavail) * Number(stat.bsize);
  assert.ok(available >= 10 * 1024 ** 3);
  const data = `/private/tmp/pd-w5-moc4-${id}-20261026`;
  assert.equal(fs.existsSync(data), false);
  for (const d of ['home', 'pilot-home', 'tmp', 'scenes']) fs.mkdirSync(path.join(data, d), { recursive: true });
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin`, HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'),
    TMPDIR: path.join(data, 'tmp'), W6_OWNER_ARTIFACT: path.join(data, 'scenes'), NODE_ENV: 'test', TZ: 'UTC',
    TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_DISABLED: '1' };
  const args = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=120000', `tests/nonfrontend-conformance/${file}`];
  const started = new Date().toISOString();
  const run = spawnSync(node, args, { cwd: candidate, env, encoding: 'utf8', timeout: 140000, maxBuffer: 6 * 1024 ** 2 });
  fs.writeFileSync(path.join(out, `${id}.log`), (run.stdout ?? '') + (run.stderr ?? ''));
  const counts = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped'].map(k => [k,
    Number((run.stdout ?? '').match(new RegExp(`^# ${k} (\\d+)$`, 'm'))?.[1] ?? -1)]));
  const receipt = { id, candidate, author, input_count: meta.inputs.length, executable: node, args, env,
    available_bytes: available, started, ended: new Date().toISOString(), exit_code: run.status, signal: run.signal,
    error: run.error?.message ?? null, counts, source_drift: drift(author, sourceBefore), candidate_drift: drift(candidate, candidateBefore),
    production_edits: [], whole_clause_pass: false, parent_acceptance: 0, final_union_accepted: false };
  fs.writeFileSync(path.join(out, `${id}.json`), JSON.stringify(receipt, null, 2)); results.push(receipt);
  assert.equal(run.status, 0); assert.equal(run.signal, null); assert.equal(counts.pass, 2); assert.equal(counts.fail, 0);
  assert.deepEqual(receipt.source_drift, []); assert.deepEqual(receipt.candidate_drift, []);
}
fs.writeFileSync(path.join(out, 'receipt.json'), JSON.stringify({ results, original_tests_unchanged: true, same_candidate_as_metadata_review: true,
  production_edits: [], whole_clause_pass: false, parent_acceptance: 0, final_union_accepted: false }, null, 2));
console.log(JSON.stringify(results.map(({ id, counts, source_drift, candidate_drift }) => ({ id, counts, source_drift, candidate_drift }))));
