import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-config-boundaries-c';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 3); assert.deepEqual(run.drift, []);
for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const typecheck = join(root, 'typecheck-2350.json'); assert.equal(JSON.parse(read(typecheck)).diagnostics, 0);
const assertions = run.passing.map(line => line.replace(/^ok \d+ - /, ''));
const runs = jsonl(join(base, 'runs.jsonl'));
const first = runs.find(row => row.run_id === 'W5-0503-ao-config-boundaries-a'); assert.equal(first.exit_code, 1);
assert.equal(first.passing.length, 2);
const historical = new Set(runs.filter(row => !/^W5-0503-ao-config-boundaries-/.test(row.run_id))
  .flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.equal(new Set(assertions).size, 3); assert.ok(assertions.every(name => !historical.has(name)));
const entry = { id: 'W5-2350-ao-config-boundaries', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['always-on/CONF/BEHAVIOR', 'always-on/CONF/BOUNDARY', 'always-on/TYPES/BOUNDARY'],
  source: ['src/always-on/config/parseAlwaysOnConfig.ts'], test: candidate.tests[0], run_id: run.run_id,
  candidate: run.candidate, artifact: run.artifact, assertions,
  covered: 'Absent config returns undefined without diagnostics; malformed top-level values return undefined with fatal diagnostic, malformed trigger/projects preserve default result plus fatal diagnostics. Thirty finite/zero/fraction/negative/nonfinite/string numeric cases verify field-specific fallback and exact warning path/recoverability. Positive timing permits fractions; dailyBudget requires nonnegative integer; cooldown/recent-message accept zero. Nonempty channel preserved byte-for-byte, empty falls back. Removed/unknown top/project fields diagnostic, invalid enablement defaults false, normalized duplicate project key last entry wins, blank root omitted, input not mutated and default objects independent.',
  remaining: 'Parser contract only: callers must honor fatal diagnostics, relative project roots are existing resolve semantics, and channel whitespace remains literal. No live configuration reload, all loader/caller fatal propagation, runtime timer/provider/public Gateway acceptance or platform path normalization claim. Existing0503 defaults/gates and selected scheduler config behaviors retained without rerun.',
  fixture_attempts: [first.run_id, 'W5-0503-ao-config-boundaries-b'], fixture_limits: 'a2/3 wrongly expected nonempty preferChannel trim; source preserves raw nonempty string. b3/3 type TS2339 follows assert.deepEqual narrowing diagnostics to never[] before mutation. c uses a separate invalid-channel diagnostic array,3/3/types0. Binder stopped before writes on b type count1. Logs/candidates/type receipt retained, no product defect counted.',
  typecheck, focused_current_dependency_diagnostics: 0, captured_file_comparisons: candidate.files.length,
  independent_review: 'W4 pending', report: 'reviews/ao-config-boundaries-2350.md',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 Config Boundaries 2350\n\nAUTHOR_EXECUTED_BOUNDED final c3/3 and current test/imported-dependency type diagnostics0.\n\n'
  + entry.covered + '\n\n' + entry.remaining + '\n\n' + entry.fixture_limits
  + '\n\nThree new unique names277 to280; historical41 first-red assertions/31 findings and35 bounded W6 groups retained. Nine known repairs remain pending W4. No production edit or full-clause/goal acceptance. Goal active.\n');
const clausesPath = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.ao_config_2350); count++;
  row.ao_config_2350 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row));
}
assert.equal(count, entry.clauses.length);
const update = 'Checkpoint2350: finite Always-On parser boundary c3/3/types0, malformed fatal sections/default retention,30 numeric cases, removed/unknown fields, normalized duplicate roots, literal nonempty channel and independent defaults. a2/3 wrong trim and b3/3 TS2339 diagnostic-array narrowing fixtures preserved/excluded; binder stopped before writes until corrected c. Three unique names277 to280; historical41 first reds/31 findings/35 bounded W6 groups retained. Current goal active; PT01 plus eight2240 repairs pending W4, no self acceptance. Latest new W6 dialog583 request exists but is outside dispatched575/578 review; no active-source chase. Next local work must reuse existing config-loader/public assembly evidence before adding a concrete missing branch; physical native/cross-owner residuals remain explicit.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
const changes = join(base, 'changes.jsonl'), last = read(changes).trimEnd().split('\n').at(-1);
replace(changes, last, last + '\n' + JSON.stringify({ id: entry.id, author: 'W5', production: [], report: entry.report,
  run_id: run.run_id, unique_selected_green_names: 280, whole_clause_pass: false }));
const validation = { run_id: 'W5-2350-config-validation', started_at, finished_at: new Date().toISOString(), exit_code: 0,
  tests: 3, numeric_cases: 30, captured_file_comparisons: candidate.files.length, clause_attachments: count, type_diagnostics: 0,
  original_fixture_failure_retained: true, new_names: assertions, unique_selected_green_names: 280,
  historical_first_red_assertions: 41, findings: 31, accepted_bounded_w6_groups: 35,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
add(join(root, 'validation-2350.json'), JSON.stringify(validation, null, 2) + '\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
