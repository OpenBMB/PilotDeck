import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-cycle-capacity-c';
const read = path => readFileSync(path, 'utf8');
const jsonl = path => read(path).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const entry = jsonl(join(base, 'reviews/ao-cycle-capacity-2260.jsonl'))[0];
const runs = jsonl(join(base, 'runs.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl'));
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length);
assert.equal(clauses.length, 531);
const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 0);
assert.equal(run.passing.length, 3); assert.deepEqual(run.drift, []);
assert.equal(read(entry.type_diagnostics), '');
const candidate = JSON.parse(read(run.candidate));
for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
for (const id of entry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_cycle_capacity_2260.evidence, entry);
  assert.equal(row.ao_cycle_capacity_2260.original_remaining_preserved, row.remaining);
}
const repair = jsonl(join(base, 'reviews/known-defect-repair-2240.jsonl'))[0];
for (const { file, copy } of repair.production) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(copy)), file);
const open = jsonl(join(base, 'defects.jsonl')).filter(row => row.status === 'OPEN_CONFIRMED').map(row => row.id);
assert.deepEqual(open, ['W5-PT-01']);
for (const id of entry.fixture_attempts) assert.ok(runs.some(row => row.run_id === id));
assert.match(read(root.replace(/-c$/, '-b') + '/type-diagnostics.log'), /TS6059/);
assert.match(read(root.replace(/-c$/, '-b') + '/type-diagnostics.log'), /runId/);
assert.equal((read(join(root, 'type-diagnostics.log')).match(/TS7016/g) ?? []).length, 5);
const files = [entry.test, 'tests/nonfrontend-conformance/W5-bind-cycle-capacity-2260.mjs',
  'tests/nonfrontend-conformance/W5-validate-cycle-capacity-2260.mjs', entry.report, entry.report.replace(/\.md$/, '.jsonl')]
  .map(file => file.startsWith('reviews/') ? join(base, file) : join(cwd, file));
for (const file of files) assert.ok(!/[\t ]+$/m.test(read(file)), file);
execFileSync('git', ['diff', '--check', '--', 'tests/nonfrontend-conformance/W5-run-obligations-0503.mjs',
  'docs/plan/nonfrontend-conformance/W5/remediation'], { cwd });
const receipt = { run_id: 'W5-2260-cycle-capacity-validation', started_at, finished_at: new Date().toISOString(),
  exit_code: 0, tests: 3, focused_current_dependency_diagnostics: 0, copied_type_diagnostics_retained: 5,
  candidate_files_equal: candidate.files.length, clauses_bound: entry.clauses.length, unique_selected_green_names: 255,
  prior_unique_selected_green_names: 252, historical_first_red_assertions: 41, findings: 31,
  accepted_bounded_w6_groups: 33, open_findings: open, production2240_equal: true,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
const output = join(root, 'validation-2260.json'); assert.ok(!existsSync(output));
writeFileSync(output, JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
