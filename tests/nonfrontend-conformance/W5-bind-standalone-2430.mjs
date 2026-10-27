import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-standalone-original-a';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 2); assert.deepEqual(run.drift, []);
assert.deepEqual(candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file)))), []);
const assertions = run.passing.map(line => line.replace(/^ok \d+ - /, ''));
const historical = new Set(jsonl(join(base, 'runs.jsonl')).filter(row => row.run_id !== run.run_id)
  .flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.ok(assertions.every(name => !historical.has(name)));
const typecheck = join(root, 'typecheck-2430.json'); assert.equal(JSON.parse(read(typecheck)).diagnostics, 0);
const entry = { id: 'W5-2430-ao-standalone-original', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/MAN/BOUNDARY', 'always-on/CONF/BOUNDARY', 'always-on/RUNTIME/BOUNDARY'],
  source: ['src/always-on/runtime/createApplyHandler.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts'],
  test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, assertions,
  covered: 'Two unchanged original selected tests execute public native standalone control with controlled Gateway. Native missing-cycle apply returns exact cycle_not_found; standalone rerun/abort return exact not_configured messages and original requested session key. Separate selected storage provider receives exact pilotHome/projectKey once for runtime and once for standalone, cycle getRecord returns absent, unrelated store methods throw if invoked. Both runtime and standalone preserve exact missing-cycle result; runtime stopped after assertion.',
  remaining: 'Missing-cycle branch only; no successful standalone apply, active abort/drain, external git merge or process-lifetime guarantee. Gateway is injected and unused in selected refusal branches. No complete storage provider semantics or full manager assembly. Original fixture temporary files resolve under W5-only TMPDIR; no cross-owner output.',
  typecheck, focused_current_dependency_diagnostics: 0, captured_files: candidate.files.length, current_drift: [],
  report: 'reviews/ao-standalone-original-2430.md', independent_review: 'W4 pending', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 Original Standalone Control 2430\n\nAUTHOR_EXECUTED_BOUNDED2/2/types0; only two selected unchanged original names.\n\n' + entry.covered + '\n\n' + entry.remaining
  + '\n\nAll' + candidate.files.length + ' captured files equal current at binding. Two distinct selected names292 to294; historical41 first reds/31 findings/38 bounded W6 groups retained. No production edit or original full-suite rerun. Goal active.\n');
const clausesPath = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.ao_standalone_2430); count++;
  row.ao_standalone_2430 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row));
}
assert.equal(count, entry.clauses.length);
const changes = join(base, 'changes.jsonl'), last = read(changes).trimEnd().split('\n').at(-1);
replace(changes, last, last + '\n' + JSON.stringify({ id: entry.id, production: [], report: entry.report,
  run_id: run.run_id, unique_selected_green_names: 294, whole_clause_pass: false }));
add(join(root, 'validation-2430.json'), JSON.stringify({ run_id: 'W5-2430-standalone-validation', exit_code: 0,
  tests: 2, captured_files: candidate.files.length, current_drift: [], clause_attachments: count, type_diagnostics: 0,
  unique_selected_green_names: 294, historical_first_red_assertions: 41, findings: 31, accepted_bounded_w6_groups: 38,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false }, null, 2) + '\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ captured_files: candidate.files.length, clause_attachments: count, selected_names: 294 }));
