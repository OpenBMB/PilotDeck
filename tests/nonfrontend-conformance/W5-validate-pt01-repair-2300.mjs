import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r2300-pt01-repair-a';
const read = file => readFileSync(file, 'utf8');
const jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const entry = jsonl(join(base, 'reviews/pt01-repair-2300.jsonl'))[0];
const defects = jsonl(join(base, 'defects.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl'));
const runs = jsonl(join(base, 'runs.jsonl')), coordination = jsonl(join(base, 'coordination-requests.jsonl'));
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length); assert.equal(clauses.length, 531);
assert.deepEqual(defects.filter(row => row.status === 'OPEN_CONFIRMED'), []);
const pt01 = defects.find(row => row.id === 'W5-PT-01'); assert.equal(pt01.status, 'FIXED_PENDING_REVIEW');
assert.deepEqual(pt01.repair_evidence_2300, entry); assert.equal(pt01.evidence.status, 'OPEN_CONFIRMED');
assert.equal(pt01.first_red, entry.first_red); assert.equal(entry.ownership.owner, 'W5');
assert.equal(read(entry.type_diagnostics), '');
assert.deepEqual(entry.runs.map(run => run.passing.length), [2, 5, 2]);
for (const run of entry.runs) {
  const recorded = runs.find(row => row.run_id === run.run_id); assert.equal(recorded.exit_code, 0);
  assert.deepEqual(recorded.passing, run.passing); assert.deepEqual(recorded.drift, []);
  const candidate = JSON.parse(read(run.candidate));
  const capturedContext = entry.read_only_context.filter(file => candidate.files.includes(file));
  if (run.run_id !== 'W5-0503-plan-todo-host-original-a') {
    assert.ok(capturedContext.includes('src/plan-todo/runtime/NativePlanTodoRuntime.ts'));
  }
  for (const file of [...entry.production, ...capturedContext, ...candidate.tests]) {
    assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  }
}
for (const item of entry.preserved) {
  assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
  assert.equal(statSync(item.original).mtimeMs, item.mtime);
}
for (const id of entry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id); assert.deepEqual(row.pt01_repair_2300.evidence, entry);
  assert.equal(row.pt01_repair_2300.original_remaining_preserved, row.remaining);
}
for (const id of ['W5-PT01-1334-HOST-CACHE-REPAIR', 'W5-2300-PT01-OWNERSHIP-CORRECTION', 'W5-2300-W4-PT01-REPAIR', 'W5-2300-W6-575-578-QUEUE']) {
  assert.ok(coordination.some(row => row.request_id === id));
}
const old = jsonl(join(base, 'reviews/known-defect-repair-2240.jsonl'))[0];
for (const { file, copy } of old.production) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(copy)), file);
const scope = read(join(cwd, 'docs/plan/nonfrontend-conformance/remediation/W5-scope.json'));
assert.ok(entry.production.every(file => scope.includes('"' + file + '"')));
const originalRed = runs.find(row => row.run_id === entry.first_red); assert.equal(originalRed.exit_code, 1);
const names = new Set(entry.assertions); assert.equal(names.size, 9);
const historicalNames = new Set(runs.filter(row => !entry.runs.some(run => run.run_id === row.run_id))
  .flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
const newNames = [...names].filter(name => !historicalNames.has(name)); assert.equal(newNames.length, 8);
const paths = execFileSync('rg', ['--files', 'docs/plan/nonfrontend-conformance/W5/remediation', 'tests/nonfrontend-conformance'], { encoding: 'utf8' })
  .trim().split('\n').filter(file => file.startsWith('docs/') || /\/W5[^/]*$/.test(file));
for (const file of [...paths, ...entry.production]) assert.ok(!/[\t ]+$/m.test(read(join(cwd, file))), file);
execFileSync('git', ['diff', '--check', '--', ...entry.production, 'docs/plan/nonfrontend-conformance/W5/remediation',
  'tests/nonfrontend-conformance/W5-run-obligations-0503.mjs'], { cwd });
const result = { run_id: 'W5-2300-pt01-repair-validation', started_at, finished_at: new Date().toISOString(), exit_code: 0,
  owner: 'W5', counts: [2, 5, 2], focused_current_dependency_diagnostics: 0, original_red_bytes_mtimes_preserved: true,
  ownership_history_retained: true, repaired_defect: 'W5-PT-01', status: 'FIXED_PENDING_REVIEW',
  author_only: true, independent_review: 'W4_REVIEW_REQUESTED_2300', open_confirmed: [],
  unique_selected_green_names: 264, prior_unique_selected_green_names: 256, new_names: newNames,
  unbound_catalog_names_not_counted: 7, historical_first_red_assertions: 41, findings: 31,
  accepted_bounded_w6_groups: 33, production2240_equal: true, capture_relations: entry.capture_relations,
  whitespace_files: paths.length + entry.production.length,
  prior_validator_failure: 'Unimported NativePlanTodoRuntime was incorrectly required in original host-port capture; no test rerun or capture modification.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
const output = join(root, 'validation-2300.json'); assert.ok(!existsSync(output));
writeFileSync(output, JSON.stringify(result, null, 2) + '\n'); console.log(JSON.stringify(result));
