import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString(), runs = jsonl(join(base, 'runs.jsonl'));
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length);
const clauses = jsonl(join(base, 'clauses.jsonl')); assert.equal(clauses.length, 531);
const defects = jsonl(join(base, 'defects.jsonl'));
assert.deepEqual(defects.filter(row => row.status === 'OPEN_CONFIRMED'), []);
const pt01 = defects.find(row => row.id === 'W5-PT-01'); assert.equal(pt01.status, 'FIXED_PENDING_REVIEW');
assert.equal(pt01.evidence.status, 'OPEN_CONFIRMED');
for (const id of ['W5-CR-14', 'W5-WF-02', 'W5-AO-16', 'W5-AO-17', 'W5-AO-18', 'W5-AO-19', 'W5-AO-20', 'W5-AO-21']) {
  assert.equal(defects.find(row => row.id === id).status, 'FIXED_PENDING_REVIEW');
}
const names = new Set(), captureRelations = []; let attachments = 0;
for (const [report, key, counts] of [
  ['ao-catalog-consumers-2320', 'ao_catalog_2320', [3, 4]],
  ['ao-history-projection-2330', 'ao_history_2330', [3]],
  ['ao-read-side-original-2340', 'read_side_2340', [3]],
  ['ao-config-boundaries-2350', 'ao_config_2350', [3]],
]) {
  const entry = jsonl(join(base, 'reviews/' + report + '.jsonl'))[0];
  assert.equal(JSON.parse(read(entry.typecheck)).diagnostics, 0);
  const ids = entry.runs?.map(run => run.run_id) ?? [entry.run_id];
  assert.deepEqual(ids.map(id => runs.find(run => run.run_id === id).passing.length), counts);
  for (const id of ids) {
    const run = runs.find(row => row.run_id === id); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
    const candidate = JSON.parse(read(run.candidate));
    captureRelations.push({ run_id: id, files: candidate.files.length,
      current_drift: candidate.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file)))) });
  }
  for (const name of entry.assertions) { assert.ok(!names.has(name)); names.add(name); }
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id); assert.deepEqual(row[key].evidence, entry);
    assert.equal(row[key].original_remaining_preserved, row.remaining); attachments++;
  }
}
assert.equal(names.size, 16); assert.equal(attachments, 15);
for (const group of ['575', '578']) {
  const entry = jsonl(join(base, 'reviews/w6-frozen-' + group + '-2310.jsonl'))[0];
  const run = runs.find(row => row.run_id === entry.run_ids[0]); assert.equal(run.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const item of run.preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
  }
}
const pt = jsonl(join(base, 'reviews/pt01-repair-2300.jsonl'))[0];
for (const item of pt.preserved) {
  assert.ok(readFileSync(item.original).equals(readFileSync(item.copy))); assert.equal(statSync(item.original).mtimeMs, item.mtime);
}
const repair2240 = jsonl(join(base, 'reviews/known-defect-repair-2240.jsonl'))[0];
for (const { file, copy } of repair2240.production) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(copy)), file);
for (const run of pt.runs) for (const file of pt.production) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
const files = ['W5-validate-pt01-repair-2300.mjs', 'W5-review-frozen-1710.mjs', 'W5-bind-frozen-2310.mjs',
  'W5-bind-catalog-2320.mjs', 'W5-bind-history-2330.mjs', 'W5-bind-read-side-2340.mjs', 'W5-bind-config-2350.mjs',
  'W5-run-obligations-0503.mjs', 'W5-validate-checkpoint-2360.mjs'];
for (const file of files) execFileSync(process.execPath, ['--check', 'tests/nonfrontend-conformance/' + file]);
execFileSync('git', ['diff', '--check', '--', 'src/agent/modules/capability/hostPlanTodoPort.ts',
  'docs/plan/nonfrontend-conformance/W5/remediation', ...files.map(file => 'tests/nonfrontend-conformance/' + file)], { cwd });
const result = { run_id: 'W5-2360-checkpoint-validation', started_at, finished_at: new Date().toISOString(), exit_code: 0,
  newly_bound_names_since2300: names.size, clause_attachments: attachments, counts: [[3, 4], [3], [3], [3]],
  unique_selected_green_names: 280, prior2300_names: 264, historical_first_red_assertions: 41, findings: 31,
  accepted_bounded_w6_groups: 35, independent_w6_counts: [[12, 22], [6, 2]], original_skips: [8, 7],
  frozen_original_reds_preserved: true, repairs2240_pt01_current_equal: true,
  pending_independent_review: 9, capture_relations: captureRelations, syntax_scripts: files.length,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
const output = join(artifacts, 'r0503-ao-config-boundaries-c/validation-2360.json'); assert.ok(!existsSync(output));
writeFileSync(output, JSON.stringify(result, null, 2) + '\n'); console.log(JSON.stringify(result));
