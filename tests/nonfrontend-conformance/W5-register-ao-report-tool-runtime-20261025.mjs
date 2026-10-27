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
const captures = ['a', 'b'].map(suffix => { const artifact = join(artifacts, 'r3300-ao-report-tool-runtime-20261025-' + suffix);
  const receipt = join(artifact, 'receipt.json'), run = json(receipt);
  return { artifact, receipt, run, manifest: json(run.candidate) }; });
assert.deepEqual(captures[0].run.counts, { tests: 2, pass: 1, fail: 1, cancelled: 0, skipped: 0 });
assert.equal(captures[0].run.exit_code, 1);
assert.deepEqual(captures[1].run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(captures[1].run.exit_code, 0);
for (const capture of captures) { assert.deepEqual(capture.run.drift, []); assert.equal(json(join(capture.artifact, 'focused-types-3810.json')).diagnostics, 0); }
for (const file of captures[1].manifest.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(captures[1].artifact, file))), file);
assert.deepEqual(captures[0].manifest.files.filter(file => !readFileSync(join(captures[0].artifact, file)).equals(readFileSync(join(captures[1].artifact, file)))),
  ['tests/nonfrontend-conformance/W5-ao-report-tool-runtime-20261025.spec.ts']);
const report = 'reviews/ao-report-tool-runtime-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_ACTUAL_REPORT_TOOL_RUNTIME', captures,
  assertions: [...captures[0].run.passing, ...captures[1].run.passing].map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/CALL/BOUNDARY', 'always-on/LIFE/BOUNDARY', 'always-on/PERSIST/BOUNDARY'],
  covered: 'Actual ToolRegistry/ToolRuntime/controlled permission -> original AO report tool/native store. Numeric content refuses schema before permission/count/write;AlwaysOnReport alias resolves canonical always_on_report. Permission-selected report is parsed before held native write,so later caller/selection mutation and context retirement cannot change admitted body. Exact original run/plan metadata,fallback,finishedAt and cold markdown;next retired call wraps refusal without additional write or bytes/mtime change. Separately Error and undefined prewrite refusals wrap tool_execution_failed with exact normalized messages and no cause;last committed context/file unchanged. Explicit native retry writes same path,replaces context report,and preserves original identity;report count4,no automatic retry.',
  remaining: 'Controlled PermissionDecisionPort,not default authorization,hooks,AgentLoop,wire or native task terminal receipt. Only prewrite storage refusal here;4370 partial-destination exposure remains separate and is not repaired.4150 native persistence/retirement and prior2570 real-provider consumer receipts retained,not rerun or recounted. No concurrent report calls,post-write lost acknowledgment or whole authority inference.',
  fixture_correction: 'Initial a1/2:Error mapped code/message correctly but fixture incorrectly expected original Error as public cause. ToolRuntime passes normalized code/message/details to createErrorResult and does not propagate cause. One assertion changed to undefined;selected b reruns only error/undefined/refusal/retry case1/1. Passing alias/selection case not rerun. Both first-failed/final sources/logs and strict0 receipts retained;no product defect.',
  unique_assertions: 2, whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Report Actual ToolRuntime

AUTHOR_EXECUTED_BOUNDED two unique names:initial a1/2 and selected error-case b1/1. Frozen inputs${captures[1].manifest.files.length},drift0,current sole-root strict0/1350 for each capture. Receipts:${captures.map(c => c.receipt).join(', ')}.

${result.covered}

${result.remaining}

${result.fixture_correction} No production/W6/cross-chat/external writes or subagents. Original67/1096 and71 raw defects preserved;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 independent review pending.
`);
assert.equal(rows('runs.jsonl').length, 882); assert.equal(rows('coordination-requests.jsonl').length, 383);
for (const capture of captures) assert.equal(rows('runs.jsonl').filter(row => row.run_id === capture.run.run_id).length, 0);
append('runs.jsonl', captures.map(capture => ({ ...capture.run, receipt: capture.receipt, review_report: report,
  focused_types: json(join(capture.artifact, 'focused-types-3810.json')), fixture_correction: result.fixture_correction })));
append('coordination-requests.jsonl', [{ request_id: 'W5-AO-REPORT-ACTUAL-TOOL-RUNTIME-20261025', report, status: result.status,
  receipts: captures.map(c => c.receipt), unique_assertions: 2, whole_clause_pass: false }]);
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_report_tool_runtime_20261025, undefined); links++;
  row.ao_report_tool_runtime_20261025 = { report, receipts: captures.map(c => c.receipt), assertions: result.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO report tool checkpoint:actual alias/schema/permission-selected native report1/1 and selected Error/undefined/refusal/retry1/1,strict0/1350,drift0. Initial public-cause fixture failure preserved;no rerun of passing selection case.884 runs/384 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
