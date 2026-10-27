import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const captures = ['a', 'b'].map(suffix => { const artifact = join(artifacts, 'r3300-cron-tool-lifecycle-20261025-' + suffix);
  const receipt = join(artifact, 'receipt.json'), run = json(receipt);
  return { artifact, receipt, run, manifest: json(run.candidate) }; });
assert.deepEqual(captures[0].run.counts, { tests: 2, pass: 1, fail: 1, cancelled: 0, skipped: 0 });
assert.equal(captures[0].run.exit_code, 1);
assert.deepEqual(captures[1].run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(captures[1].run.exit_code, 0);
for (const capture of captures) { assert.deepEqual(capture.run.drift, []); assert.equal(json(join(capture.artifact, 'focused-types-3810.json')).diagnostics, 0); }
for (const file of captures[1].manifest.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(captures[1].artifact, file))), file);
assert.deepEqual(captures[0].manifest.files.filter(file => !readFileSync(join(captures[0].artifact, file)).equals(readFileSync(join(captures[1].artifact, file)))),
  ['tests/nonfrontend-conformance/W5-cron-tool-lifecycle-20261025.spec.ts']);
const report = 'reviews/cron-tool-lifecycle-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_ACTUAL_TOOL_LIFECYCLE', captures,
  assertions: [...captures[0].run.passing, ...captures[1].run.passing].map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['cron/CALL/BEHAVIOR', 'cron/CALL/BOUNDARY', 'cron/LIFE/BOUNDARY', 'cron/PERSIST/BOUNDARY'],
  covered: 'Actual ToolRegistry/ToolRuntime/controlled permission/native Cron run-now,stop,delete:one-time copy created at now while original recurring task stays equal;missing stop/run-now/delete remain successful tool results with false business payloads;content/data/call/tool identities exact;delete both tasks,cold empty tasks/history. No scheduler start or Gateway execution. After native runtime stop all three controls wrap tool_execution_failed without bytes/mtime change. Separately actual Manager create waits at permission;completed Manager.stop precedes late allow,which wraps exact Cron manager is draining error before storage create,project registration or UUID. Global stopped list empty and native project registry empty.',
  remaining: 'Controlled PermissionDecisionPort;not default auth,hooks,AgentLoop,network wire,physical cancellation or all active-task paths. No schedule execution:run-now started means one-time task was created. This lifecycle composition adds no new cross-process CAS claim;R57/R58/R59 retain the required multiwriter proof. Earlier4230 direct-six-tool and actual create/update/list results reused separately,not recounted.',
  fixture_correction: 'Initial a run1/2:Manager returned the correct Cron manager is draining. but fixture reused native Runtime regex draining or stopped. Only that assertion changed to exact Manager message;selected b reran only Manager case1/1. First run-now/stop/delete assertion was not rerun. Both original captures and zero-diagnostic strict receipts retained;no new product defect.',
  unique_assertions: 2, whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Cron Tool Lifecycle Composition

AUTHOR_EXECUTED_BOUNDED two unique names:initial a1/2 then selected Manager-only b1/1;no repeated control assertion. Frozen inputs${captures[1].manifest.files.length},drift0,current sole-root strict0/1358 for each capture. Receipts:${captures.map(c => c.receipt).join(', ')}.

${result.covered}

${result.remaining}

${result.fixture_correction} No production/W6/cross-chat/external writes or subagents. Original67/1096 and71 raw defects preserved;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 independent review pending.
`);
assert.equal(rows('runs.jsonl').length, 880); assert.equal(rows('coordination-requests.jsonl').length, 382);
for (const capture of captures) assert.equal(rows('runs.jsonl').filter(row => row.run_id === capture.run.run_id).length, 0);
append('runs.jsonl', captures.map(capture => ({ ...capture.run, receipt: capture.receipt, review_report: report,
  focused_types: json(join(capture.artifact, 'focused-types-3810.json')), fixture_correction: result.fixture_correction })));
append('coordination-requests.jsonl', [{ request_id: 'W5-CRON-TOOL-LIFECYCLE-20261025', report, status: result.status,
  receipts: captures.map(c => c.receipt), unique_assertions: 2, whole_clause_pass: false }]);
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.cron_tool_lifecycle_20261025, undefined); links++;
  row.cron_tool_lifecycle_20261025 = { report, receipts: captures.map(c => c.receipt), assertions: result.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Cron tool lifecycle checkpoint:actual run-now/stop/delete wrapper1/1 and selected Manager late-permission1/1,strict0/1358,frozen drift0. Initial Manager wording fixture failure preserved;no rerun of passing control.882 runs/383 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
