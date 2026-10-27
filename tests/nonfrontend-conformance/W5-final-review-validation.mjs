import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const startedAt = new Date().toISOString();
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const report = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifactRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/remediation';
const runId = 'W5-final-review-consistency-20261023';
const output = join(artifactRoot, runId);
assert.ok(!existsSync(output), 'Refuse to overwrite an existing validation receipt');
const jsonl = path => readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse);
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const files = path => readdirSync(path, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? files(join(path, entry.name)) : [join(path, entry.name)]);
const reportFiles = files(report);
for (const path of reportFiles) {
  if (path.endsWith('.jsonl')) jsonl(path);
  else if (path.endsWith('.json')) json(path);
}
const clauses = jsonl(join(report, 'clauses.jsonl'));
assert.equal(clauses.length, 531);
assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531);
assert.equal(new Set(clauses.map(row => row.clause_id)).size, 177);
const domainRows = clauses.filter(row => /^(cron|always-on)\//.test(row.clause_id));
const coveredIds = ['always-on/CALL/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR'];
assert.equal(domainRows.length, 114);
assert.deepEqual(domainRows.filter(row => row.verified_evidence.coverage_status === 'PARTIAL_SUBBEHAVIOR_ONLY')
  .map(row => row.subrequirement_id).sort(), coveredIds);
for (const row of domainRows) {
  const evidence = row.verified_evidence;
  assert.ok(evidence.uncovered_requirements.length > 0);
  assert.ok(evidence.row_specific_requirement && evidence.remaining_owner);
  assert.equal(row.whole_clause_pass, false);
  assert.equal(evidence.whole_clause_pass, false);
  if (!coveredIds.includes(row.subrequirement_id)) {
    assert.equal(evidence.coverage_status, 'NOT_COVERED_BY_NAMED_ASSERTIONS');
    assert.deepEqual(evidence.assertions, []);
  } else {
    assert.ok(readFileSync(evidence.artifact, 'utf8').includes(evidence.named_test));
    const [path, line] = evidence.source_anchor.split(':');
    assert.ok(readFileSync(join(cwd, path), 'utf8').split('\n')[Number(line) - 1].includes(evidence.named_test));
  }
}
const mapping = jsonl(join(report, 'reviews/W6/support-product-executable-map.jsonl'));
const coverage = jsonl(join(cwd, 'docs/plan/nonfrontend-conformance/W5/coverage.jsonl'));
const notes = jsonl(join(cwd, 'docs/plan/nonfrontend-conformance/W5/executable-reviews.jsonl'));
const support = coverage.filter(row => row.primary_owner === 'support-product');
assert.equal(mapping.length, 162);
assert.equal(new Set(mapping.map(row => row.path)).size, 162);
assert.deepEqual(mapping.map(row => row.path).sort(), support.map(row => row.path).sort());
const executable = mapping.filter(row => row.classification === 'EXECUTABLE_SOURCE_NOTE_BOUND');
assert.equal(executable.length, 53);
for (const row of executable) {
  assert.equal(row.path, row.source_note_path);
  assert.equal(notes.filter(note => note.path === row.path).length, 1);
}
const nonExecutable = mapping.filter(row => row.classification === 'N/A_NON_EXECUTABLE');
assert.equal(nonExecutable.length, 109);
for (const row of nonExecutable) {
  assert.equal(row.applicability_status, 'STATIC_APPLICABILITY_REVIEWED_SEMANTIC_GAPS_OPEN');
  assert.notEqual(row.applicability_review.syntax, 'PARSE_ERROR');
  assert.ok(row.applicability_review.remaining.length && row.applicability_review.applicable_rules.length);
  const lines = readFileSync(join(cwd, row.path), 'utf8').split('\n');
  for (const anchor of row.applicability_review.source_anchors) {
    assert.equal(lines[anchor.line - 1].trim().slice(0, 160), anchor.text);
  }
}
const preserved = json(join(artifactRoot, 'W5-preserved-original-evidence-20261023/receipt.json'));
for (const entry of preserved.copies) {
  assert.ok(readFileSync(entry.path).equals(readFileSync(entry.copy)));
  assert.equal(statSync(entry.path).mtime.toISOString(), entry.original_mtime);
}
const candidateRoot = join(artifactRoot, 'W5-W6-gw03-cli01-owned-candidate-20261023');
const candidate = json(join(candidateRoot, 'candidate.json'));
const candidateReceipt = json(join(candidateRoot, 'receipt.json'));
assert.equal(candidateReceipt.exit_code, 0);
assert.deepEqual(candidateReceipt.changed_during_run, []);
for (const path of ['src/gateway/server/websocket.ts', 'src/cli/ProjectSessionRuntimeBundle.ts',
  'tests/nonfrontend-conformance/W6-remediation-websocket-fragments.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-ordinary-rollback.spec.mjs']) {
  const saved = join(candidateRoot, path.startsWith('src/') ? 'source' : '', path);
  assert.ok(readFileSync(join(cwd, path)).equals(readFileSync(saved)), path);
}
const closureDrift = candidate.files.filter(path =>
  !readFileSync(join(cwd, path)).equals(readFileSync(join(candidateRoot, 'source', path))));
const attribution = json(join(report, 'reviews/W6/artifact-attribution.json'));
assert.equal(attribution.author, 'W5');
for (const entry of attribution.artifacts) assert.ok(entry.author === 'W5' && existsSync(entry.path));
for (const path of Object.values(candidateReceipt.env_overrides).filter(value => value.startsWith('/'))) {
  assert.ok(path.startsWith(artifactRoot + '/'));
}
const runsPath = join(report, 'runs.jsonl');
const runs = jsonl(runsPath);
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length);
for (const row of runs) if (row.artifact) assert.ok(existsSync(row.artifact), row.artifact);
for (const id of ['W5-W6-review-gw03-cli01', 'W5-E04-E05-boundary-correction']) {
  const row = runs.find(entry => entry.run_id === id);
  assert.ok(row.timestamp_correction && !row.started_at && !row.finished_at);
}
const checkedFiles = [...reportFiles, join(cwd, 'docs/plan/nonfrontend-conformance/W5/status.md'),
  join(cwd, 'docs/plan/nonfrontend-conformance/W5/handoff.md'),
  ...['W5-final-review-validation.mjs', 'W5-review-boundary-correction.mjs', 'W5-evidence-scope-correction.mjs']
    .map(path => join(cwd, 'tests/nonfrontend-conformance', path))];
for (const path of checkedFiles) assert.ok(!/[\t ]+$/m.test(readFileSync(path, 'utf8')), path);
mkdirSync(output);
const receipt = { run_id: runId, author: 'W5', started_at: startedAt, finished_at: new Date().toISOString(),
  cwd, command: [process.execPath, 'tests/nonfrontend-conformance/W5-final-review-validation.mjs'], exit_code: 0,
  classification: 'LOCAL_REPORT_CONSISTENCY_VALIDATION', artifact: join(output, 'receipt.json'),
  result: { clause_rows: 531, unique_clauses: 177, support_paths: 162, executable_bindings: 53,
    static_applicability_rows: 109, direct_behavior_rows: coveredIds, no_direct_assertion_rows: 111,
    preserved_first_reds: preserved.copies.length, candidate_closure_files: candidate.files.length,
    current_closure_drift: closureDrift, named_sources_and_original_tests_equal: true,
    semantic_gaps_open: true, whole_clause_acceptance: false, behavioral_tests_rerun: false } };
writeFileSync(receipt.artifact, JSON.stringify(receipt, null, 2) + '\n');
runs.push(receipt);
writeFileSync(runsPath, runs.map(row => JSON.stringify(row)).join('\n') + '\n');
console.log(JSON.stringify(receipt));
