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
const captures = ['a', 'b'].map(suffix => { const artifact = join(artifacts, 'r3300-cron-tool-runtime-20261025-' + suffix);
  const receipt = join(artifact, 'receipt.json'), run = json(receipt);
  return { artifact, receipt, run, manifest: json(run.candidate) }; });
assert.equal(captures[0].run.exit_code, 1); assert.equal(captures[0].run.counts.fail, 1);
assert.equal(captures[1].run.exit_code, 0); assert.deepEqual(captures[1].run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
const types = json(join(captures[1].artifact, 'focused-types-3810.json')); assert.equal(types.diagnostics, 0);
for (const capture of captures) assert.deepEqual(capture.run.drift, []);
for (const file of captures[1].manifest.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(captures[1].artifact, file))), file);
const delta = captures[0].manifest.files.filter(file => !readFileSync(join(captures[0].artifact, file)).equals(readFileSync(join(captures[1].artifact, file))));
assert.deepEqual(delta, ['tests/nonfrontend-conformance/W5-cron-tool-runtime-boundary-20261025.spec.ts']);
const report = 'reviews/cron-tool-runtime-boundary-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_ACTUAL_TOOL_RUNTIME', receipt: captures[1].receipt, captures, types,
  assertion: captures[1].run.passing[0].replace(/^ok \d+ - /, ''),
  clauses: ['cron/CALL/BEHAVIOR', 'cron/CALL/BOUNDARY', 'cron/LIFE/BOUNDARY', 'cron/PERSIST/BOUNDARY'],
  covered: 'Actual ToolRegistry/ToolRuntime/schema/controlled permission -> original Cron tool/native Runtime/store. Unknown projectKey tool input schema refuses before permission/UUID/put;deny likewise before native mutation. Create binds context.cwd/session/channel and normalized future schedule. Native update revision0->1;stale expectedRevision returns ToolRuntime success with data.updated=false/conflict and unchanged bytes. After Cron stop,update returns wrapped tool_execution_failed and list remains read-success;bytes/mtime stable,put1/update2/UUID1,no Gateway bound or runtime start.',
  remaining: 'Controlled PermissionDecisionPort,not default authorization/hook/AgentLoop/wire. Tests create/update/list consumer wrapper only,not all six tools or physical execution. One-process CAS projection does not replace required multi-process expectedRevision protection already bounded by R57/R58. Conflict no byte change does not imply unchanged mtime.',
  fixture_correction: 'Initial a0/1 reached final counter but incorrectly expected7 permission decisions;schema refusal correctly never calls permission,so six is exact. Final b1/1 changes only expected count7->6;original failed log/source retained as fixture failure,not product defect.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Cron Actual ToolRuntime Boundary

AUTHOR_EXECUTED_BOUNDED final b1/1 exit0,${captures[1].manifest.files.length} frozen runtime inputs drift0,current sole-root strict0/${types.sources}. Receipt:${result.receipt}.

${result.covered}

4230 directly executes six native tools;this test fills only the actual schema/permission/result wrapper consumer boundary. AO actual ToolRuntime2/2 remains a separate capture. ${result.remaining}

${result.fixture_correction} No production/W6/cross-chat/external writes,subagents or new defect. Original67/1096 and71 raw defects preserved;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 independent review pending.
`);
assert.equal(rows('runs.jsonl').length, 877); assert.equal(rows('coordination-requests.jsonl').length, 380);
append('runs.jsonl', captures.map(capture => ({ ...capture.run, receipt: capture.receipt, review_report: report,
  ...(capture === captures[1] ? { focused_types: types } : { fixture_failure: result.fixture_correction }) })));
append('coordination-requests.jsonl', [{ request_id: 'W5-CRON-ACTUAL-TOOL-RUNTIME-20261025', report,
  receipt: result.receipt, status: result.status, counts: captures[1].run.counts, whole_clause_pass: false }]);
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.cron_actual_tool_runtime_20261025, undefined); links++;
  row.cron_actual_tool_runtime_20261025 = { report, receipt: result.receipt, assertion: result.assertion,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Cron actual-tool checkpoint:actual ToolRuntime/schema/permission/native create-update-list1/1,strict0/1357,frozen drift0;schema/deny no mutation,CAS conflict stays business result,stopped update wraps error and stopped list reads. Initial final-counter fixture0/1 preserved. AO actual-tool2/2 remains separate.879 runs/381 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
