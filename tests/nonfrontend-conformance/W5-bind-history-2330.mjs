import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-history-projection-c';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 3); assert.deepEqual(run.drift, []);
for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const typecheck = join(root, 'typecheck-2330.json'); assert.equal(JSON.parse(read(typecheck)).diagnostics, 0);
const runs = jsonl(join(base, 'runs.jsonl'));
const attempts = ['a', 'b'].map(suffix => runs.find(row => row.run_id === 'W5-0503-ao-history-projection-' + suffix));
assert.equal(attempts[0].exit_code, 1); assert.equal(attempts[0].passing.length, 2); assert.equal(attempts[1].exit_code, 0);
const assertions = run.passing.map(line => line.replace(/^ok \d+ - /, ''));
const historical = new Set(runs.filter(row => !/^W5-0503-ao-history-projection-/.test(row.run_id))
  .flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.equal(new Set(assertions).size, 3); assert.ok(assertions.every(name => !historical.has(name)));
const entry = { id: 'W5-2330-ao-history-projection', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BOUNDARY', 'always-on/PROJECTION/BEHAVIOR'],
  source: ['src/always-on/tool/AlwaysOnChatHistoryTool.ts', 'src/session/transcript/TranscriptReplay.ts',
    'src/session/projection/AgentTranscriptProjections.ts'],
  test: candidate.tests[0], run_id: run.run_id, candidate: run.candidate, artifact: run.artifact, assertions,
  covered: 'Original replay/metadata projection selects title then aiTitle then catalog summary then real ID with nullish semantics (empty manual title retained); catalog still called for metadata-title case. Completed native transcript facts project full trimmed user text and joined blocks, assistant300 unchanged/301 truncated with ellipsis, tool-only/blank assistant omitted, original entry bytes unchanged. Held read admitted before context unregister completes using captured real alias/project/home/run identity; next call refuses before another reader/catalog call.',
  remaining: 'Characterization only: context retirement is admission-only and does not cancel admitted reader/catalog I/O. Injected durable reader/catalog with real replay, no physical storage, provider, actual shutdown/drain, crash or cross-process completeness. Empty createdAt is existing history projection; no invented timestamp guarantee. No production edit or product defect.',
  fixture_attempts: attempts.map(row => row.run_id),
  fixture_limits: 'a2pass/1fixture failure omitted turn_result so replay correctly skipped incomplete assistant facts; a type diagnostic TS2322 used tool_use instead of canonical tool_call. b3/3 added terminal fact but used unused arguments field; c3/3 corrects canonical input and is final typed capture. a/b frozen logs/candidates preserved; no additional unique name recount.',
  typecheck, focused_current_dependency_diagnostics: 0, captured_file_comparisons: candidate.files.length,
  independent_review: 'W4 pending', report: 'reviews/ao-history-projection-2330.md',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 History Projection 2330\n\nAUTHOR_EXECUTED_BOUNDED final c3/3, current test/imported-dependency diagnostics0. All784 captured files equal current at binding; this is not a repository/full-closure acceptance.\n\n'
  + entry.covered + '\n\n' + entry.remaining + '\n\n' + entry.fixture_limits
  + '\n\nThree new distinct names271 to274, historical41 first-red assertions/31 findings and35 bounded W6 groups retained. Nine known repairs await W4; author evidence only, goal active.\n');
const clausesPath = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.ao_history_2330); count++;
  row.ao_history_2330 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row));
}
assert.equal(count, entry.clauses.length);
const update = 'Checkpoint2330: final history projection c3/3/types0,784 captured comparisons equal at binding. Native replay metadata title precedence (including empty manual title), completed assistant300/301 and full user text, blank/tool-only omission/input unchanged, admitted held read completes after context retirement while next call refuses. This characterizes admission-only context checks; no cancellation/shutdown/durable completeness guarantee. a2/3 incomplete-turn and invalid content-block fixture retained; b3/3 unused arguments corrected to canonical input in c. Three new unique names271 to274; historical41 first reds/31 findings/35 bounded W6 groups retained. Nine repairs await W4; goal active, no production edit or whole clause/current complete closure acceptance.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
const changes = join(base, 'changes.jsonl'), last = read(changes).trimEnd().split('\n').at(-1);
replace(changes, last, last + '\n' + JSON.stringify({ id: entry.id, author: 'W5', production: [], report: entry.report,
  run_id: run.run_id, unique_selected_green_names: 274, whole_clause_pass: false }));
const validation = { run_id: 'W5-2330-history-validation', started_at, finished_at: new Date().toISOString(), exit_code: 0,
  tests: 3, captured_file_comparisons: candidate.files.length, clause_attachments: count, type_diagnostics: 0,
  original_fixture_failures_retained: true, new_names: assertions, unique_selected_green_names: 274,
  historical_first_red_assertions: 41, findings: 31, accepted_bounded_w6_groups: 35,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
add(join(root, 'validation-2330.json'), JSON.stringify(validation, null, 2) + '\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
