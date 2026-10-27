import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const dir = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-append-input-window-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1035); assert.equal(rows('coordination-requests.jsonl').length, 499);
const receipt = join(dir, 'receipt.json'), run = json(receipt), types = json(join(dir, 'focused-types-3810.json')), files = json(join(dir, 'candidate.json')).files;
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0); assert.equal(files.length, 13);
for (const file of files) assert.ok(readFileSync(join(dir, file)).equals(readFileSync(join(root, file))), file);
const report = 'reviews/ao-append-input-window-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_NATIVE_APPEND_CALLER_INPUT_WINDOW_CHARACTERIZATION', run: { ...run, receipt }, focused_types: types, captured_inputs: files.length,
  covered: 'One named test has three serial original native append scenes. Pause original mkdir before it executes,mutate caller object,release,await original append. AlwaysOnEventStore.appendEvent saves late eventId/runId/projectKey/nested error;DiscoveryReportStore.appendHistory saves late runId/outcome/nested error;appendRunEvent(original-parent,payload) saves late payload runId/data at original-parent file. Each one durable line equals late caller object rather than original snapshot. Caller edits retained. Cold phase read accepts late foreign projectKey at original project path.',
  source: 'AlwaysOnEventStore.appendEvent and DiscoveryReportStore.appendHistory/appendRunEvent await mkdir before JSON.stringify. Per-run path is computed from primitive runId before wait,while payload is read after it. No method snapshots the input before first await. Existing Fire emitEvent creates a fresh internal object;this native public-method result does not establish a normal producer retaining/mutating that object.',
  distinction: 'Earlier command snapshot,history query option and SDK append-admission evidence concern separate public consumers. This covers actual AO native phase/history/per-run append payload timing only;three scenes are not counted as three named tests. No existing behavior rerun.',
  limits: 'Controlled in-process mkdir scheduling and typed mutable caller objects. No real Runtime event mutation,foreign authorization bypass,Gateway command,independent writer process,crash/power loss,durable receipt or event-id dedup acceptance. Owner input snapshot/ownership policy pending;no new canonical defect or production repair. Windows USER_EXCLUDED_NOT_TESTED;independent review not dispatched.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Native Append Input Window\n\n' + [result.status, result.covered, result.source, result.distinction, result.limits,
  '1/1 strict0/210;13 captured inputs current-equal.1036 runs/500 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/other-owner edit,cross-chat send or external effect.'
].join('\n\n') + '\n');
for (const [name, row] of [
  ['runs.jsonl', { ...run, receipt, focused_types: types, review_report: report }],
  ['coordination-requests.jsonl', { request_id: 'W5-AO-APPEND-INPUT-WINDOW-20261025', status: result.status, report,
    owner_disposition: 'NATIVE_APPEND_INPUT_SNAPSHOT_OWNERSHIP_POLICY_PENDING', independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }],
]) { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BOUNDARY', 'always-on/UNI-03/BEHAVIOR', 'always-on/UNI-05/BEHAVIOR', 'always-on/CODE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_append_input_window_20261025 = { report, receipt, status: result.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO native append1/1 strict0/210:three serial phase/history/per-run append scenes save late caller identity/nested payload after held original mkdir;destination remains original,caller edits retained.1036 runs/500 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1036, coordination: 500, captured_inputs: files.length, linked }));
