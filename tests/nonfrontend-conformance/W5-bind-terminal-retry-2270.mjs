import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-terminal-retry-c';
const read = path => readFileSync(path, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.deepEqual(run.drift, []);
assert.equal(read(join(root, 'type-diagnostics.log')), '');
for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const entry = { id: 'W5-2270-ao-terminal-retry', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-03/BEHAVIOR', 'always-on/UNI-05/BEHAVIOR'],
  source: ['src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/DiscoveryFire.ts',
    'src/always-on/storage/DiscoveryPlanStore.ts', 'src/always-on/storage/DiscoveryStateStore.ts', 'src/always-on/storage/DiscoveryReportStore.ts'],
  test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  covered: 'Public rerun original state/history refusal propagates exact Error after execution/report; native plan is completed_no_report and original fallback report retained, history absent. Cold native runtime explicit rerun executes original two phases again with distinct retry identities, closes four distinct sessions, retains first report bytes, publishes relative reports/retry.md and only retry history. Cold state lastRunId becomes retry. State refusal leaves no first state receipt; history refusal leaves first state receipt.',
  remaining: 'Characterizes explicit rerun rather than automatic reconciliation or at-most-once delivery. Final completed_no_report is accepted by existing rerun contract. Injected refusal/Gateway/fixed clock, native same-process cold owner; no actual crash/physical disk failure, automatic retry safety, cross-process atomicity or durable shared observation completeness.',
  fixture_attempts: ['W5-0503-ao-terminal-retry-a', 'W5-0503-ao-terminal-retry-b'],
  fixture_limits: 'a incorrectly expected outcome on public result (type TS2339); b expected absolute path although native plan serializes reportFilePath relative to project storage. Both failed logs/candidates and a/b type diagnostics retained; no product defect counted.',
  focused_current_dependency_diagnostics: 0, type_diagnostics: join(root, 'type-diagnostics.log'),
  report: 'reviews/ao-terminal-retry-2270.md', whole_clause_pass: false, current_whole_dependency_closure_accepted: false,
  independent_review: 'W4 pending' };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, 'reviews/ao-terminal-retry-2270.jsonl'), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 Cold Explicit Terminal Retry 2270\n\nAUTHOR_EXECUTED_BOUNDED c1/1, '
  + run.started_at + ' to ' + run.finished_at + ', exit0/drift0, current test/imported dependencies type diagnostics0.\n\n'
  + entry.covered + '\n\n' + entry.remaining + '\n\n' + entry.fixture_limits + '\n\n'
  + 'This supplies the previously unexecuted completed-plan retry characterization after partial terminal persistence. It does not repair or certify automatic recovery. One new selected name extends255 to256; historical41 first reds/31 findings and33 bounded W6 groups unchanged. Eight repairs pending W4 and PT01 owner request retained. Goal active, no production edit or whole-clause acceptance.\n');
const clauses = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.ao_terminal_retry_2270); count++;
  row.ao_terminal_retry_2270 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row));
}
assert.equal(count, entry.clauses.length);
const update = 'Checkpoint2270: public cold explicit rerun after original terminal state/history refusal1/1 in c, current test/imported-dependency diagnostics0. Original completed_no_report permits explicit re-execution; first report retained, only retry gets native history and latest plan report reference. No automatic reconciliation/at-most-once inference. a public-result field and b relative-path fixture failures retained/excluded. Unique selected names255 to256, historical41 first-red assertions/31 findings/33 bounded W6 groups unchanged.2260 remains native cycle capacity3/3. Eight repairs pending W4/PT01 owner request retained; no production edit/whole-clause/goal completion. Report reviews/ao-terminal-retry-2270.md.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
const file = join(base, 'changes.jsonl'), last = read(file).trimEnd().split('\n').at(-1);
replace(file, last, last + '\n' + JSON.stringify({ id: entry.id, author: 'W5', production: [], report: entry.report, run_id: run.run_id, unique_selected_green_names: 256, whole_clause_pass: false }));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
