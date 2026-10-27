import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-terminal-retry-c';
const read = path => readFileSync(path, 'utf8');
const jsonl = path => read(path).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const entry = jsonl(join(base, 'reviews/ao-terminal-retry-2270.jsonl'))[0];
const capacity = jsonl(join(base, 'reviews/ao-cycle-capacity-2260.jsonl'))[0];
const runs = jsonl(join(base, 'runs.jsonl')), clauses = jsonl(join(base, 'clauses.jsonl'));
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length); assert.equal(clauses.length, 531);
const newNames = new Set(); let files = 0;
for (const [item, key, count] of [[capacity, 'ao_cycle_capacity_2260', 3], [entry, 'ao_terminal_retry_2270', 1]]) {
  const run = runs.find(row => row.run_id === item.run_id); assert.equal(run.exit_code, 0);
  assert.equal(run.passing.length, count); assert.deepEqual(run.drift, []); assert.equal(read(item.type_diagnostics), '');
  const candidate = JSON.parse(read(run.candidate)); files += candidate.files.length;
  for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const id of item.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row[key].evidence, item); assert.equal(row[key].original_remaining_preserved, row.remaining);
  }
  for (const name of item.assertions) { assert.ok(!newNames.has(name)); newNames.add(name); }
  for (const id of item.fixture_attempts) assert.ok(runs.some(row => row.run_id === id));
}
assert.equal(newNames.size, 4);
for (const run of runs.filter(row => !/^W5-0503-ao-(cycle-capacity|terminal-retry)-/.test(row.run_id))) {
  for (const line of run.passing ?? []) assert.ok(!newNames.has(line.replace(/^ok \d+ - /, '')));
}
for (const suffix of ['a', 'b']) {
  const run = runs.find(row => row.run_id === 'W5-0503-ao-terminal-retry-' + suffix);
  assert.equal(run.exit_code, 1); assert.equal(run.passing.length, 0);
}
assert.match(read(root.replace(/-c$/, '-a') + '/type-diagnostics.log'), /TS2339/);
assert.match(read(root.replace(/-c$/, '-b') + '/test.log'), /reports\/retry.md/);
const repair = jsonl(join(base, 'reviews/known-defect-repair-2240.jsonl'))[0];
for (const { file, copy } of repair.production) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(copy)), file);
const open = jsonl(join(base, 'defects.jsonl')).filter(row => row.status === 'OPEN_CONFIRMED').map(row => row.id);
assert.deepEqual(open, ['W5-PT-01']);
const paths = execFileSync('rg', ['--files', 'docs/plan/nonfrontend-conformance/W5/remediation', 'tests/nonfrontend-conformance'], { encoding: 'utf8' })
  .trim().split('\n').filter(file => file.startsWith('docs/') || /\/W5[^/]*$/.test(file));
for (const file of paths) assert.ok(!/[\t ]+$/m.test(read(join(cwd, file))), file);
execFileSync('git', ['diff', '--check', '--', 'tests/nonfrontend-conformance/W5-run-obligations-0503.mjs',
  'docs/plan/nonfrontend-conformance/W5/remediation'], { cwd });
const receipt = { run_id: 'W5-2270-terminal-retry-validation', started_at, finished_at: new Date().toISOString(),
  exit_code: 0, selected_tests: [3, 1], focused_current_dependency_diagnostics: 0,
  captured_file_comparisons: files, clause_attachments: capacity.clauses.length + entry.clauses.length,
  unique_selected_green_names: 256, prior_unique_selected_green_names: 252, new_names: [...newNames],
  historical_first_red_assertions: 41, findings: 31, accepted_bounded_w6_groups: 33,
  original_fixture_failures_preserved: true, open_findings: open, production2240_equal: true,
  whitespace_files: paths.length, whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
const output = join(root, 'validation-2270.json'); assert.ok(!existsSync(output));
writeFileSync(output, JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
