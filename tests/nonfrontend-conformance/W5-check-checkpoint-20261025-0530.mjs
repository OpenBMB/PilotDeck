import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const rows = name => readFileSync(join(base, name), 'utf8').trimEnd().split('\n').map(JSON.parse);
const runs = rows('runs.jsonl'), queue = rows('coordination-requests.jsonl'), clauses = rows('clauses.jsonl');
assert.equal(runs.length, 964); assert.equal(queue.length, 452); assert.equal(rows('defects.jsonl').length, 73);
assert.equal(clauses.length, 531);
const prior = json(join(base, 'reviews/local-checkpoint-20261025-0525.json'));
assert.equal(prior.runs, 963); assert.equal(prior.frozen_file_comparisons, 2354);
assert.equal(prior.whole_clause_pass, false);
const id = 'W5-W6-TELEMETRY-RETRY-INDEPENDENT-20261025';
const matches = runs.filter(run => run.run_id === id); assert.equal(matches.length, 1);
assert.equal(queue.filter(row => row.request_id === id).length, 1);
const run = matches[0], receipt = json(run.receipt), candidate = json(run.candidate);
assert.equal(receipt.run_id, id); assert.equal(receipt.exit_code, 0);
assert.deepEqual(receipt.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(receipt.drift, []); assert.deepEqual(receipt.current_drift, ['src/telemetry/sender.ts']);
assert.deepEqual(receipt.author_changed, []); assert.equal(receipt.preserved.length, 23);
const currentDrift = [];
for (const file of candidate.files) {
  const captured = readFileSync(join(run.cwd, file));
  assert.ok(captured.equals(readFileSync(join(candidate.author, file))), file);
  if (!captured.equals(readFileSync(join(root, file)))) currentDrift.push(file);
}
assert.deepEqual(currentDrift, receipt.current_drift);
for (const item of receipt.preserved) { const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms); }
assert.equal(json(join(base, run.review_report.replace('.md', '.json'))).whole_clause_pass, false);
assert.equal(clauses.filter(row => row.gateway_cas_trace_20261025).length, 7);
const env = { ...process.env }; delete env.NODE_OPTIONS;
for (const name of ['W5-review-telemetry-retry-20261025.mjs', 'W5-register-telemetry-retry-20261025.mjs', 'W5-check-checkpoint-20261025-0530.mjs']) {
  const result = spawnSync(process.execPath, ['--check', join(root, 'tests/nonfrontend-conformance', name)], { env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
}
const space = statfsSync(root); assert.ok(space.bavail * space.bsize >= 10 * 1024 ** 3);
const result = { runs: 964, coordination: 452, defects: 73, clauses: 531, new_id_each_once: id,
  counts: receipt.counts, syntax: 3, frozen_file_comparisons: candidate.files.length,
  historical_sender_delta_explicit: currentDrift, author_red_provenance_preserved_entries: 23,
  prior_963_checkpoint_reused_not_rerun: true, whole_clause_pass: false, local_exhaustion_proven: false };
writeFileSync(join(base, 'reviews/local-checkpoint-20261025-0530.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
