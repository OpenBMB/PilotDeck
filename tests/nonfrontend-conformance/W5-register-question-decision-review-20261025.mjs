import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/question-decision-independent');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const receipt = join(root, 'receipt.json'), run = json(receipt), manifest = json(run.candidate);
assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, []); assert.deepEqual(run.author_changed, []);
assert.equal(run.source_files, 875);
const observations = readdirSync(join(root, 'runtime')).filter(name => name.startsWith('question-')).sort()
  .map(name => json(join(root, 'runtime', name, 'evidence.json')));
assert.deepEqual(observations.map(item => item.winner), ['answer', 'cancel']);
for (const item of observations) {
  assert.deepEqual(item.decisions, [{ delivered: true }, { delivered: false }]);
  assert.equal(item.modelCalls, 2); assert.equal(item.terminalCount, 1);
  assert.deepEqual(item.persistedCounts, { question_started: 1, question_completed: 1, tool_result: 1, turn_result: 1 });
  assert.equal(item.questionAckBlocksTool, true); assert.equal(item.toolAckBlocksModel, true); assert.equal(item.turnAckBlocksTerminal, true);
  assert.ok(item.toolReceipt.receiptId);
  const cold = read(item.originalHistoryPath).trimEnd().split('\n').map(JSON.parse).filter(row => row.turnId === 'original');
  for (const [type, count] of Object.entries(item.persistedCounts)) assert.equal(cold.filter(row => row.type === type).length, count);
  assert.equal(cold.find(row => row.type === 'question_completed').operationId, item.questionOperationId);
  assert.equal(cold.find(row => row.type === 'tool_result').runtimeCommit.receiptId, item.toolReceipt.receiptId);
}
const typeReceipt = join(artifacts, 'W6/remediation/gateway-question-decision-race-types2-20261025/types-receipt.json');
const types = json(typeReceipt); assert.deepEqual(types.diagnostics, []); assert.equal(types.sourceFiles, 1429);
const typeFiles = json(types.manifest).files;
assert.equal(typeFiles.length, 867);
const common = typeFiles.filter(file => manifest.files.includes(file));
const typeOnly = typeFiles.filter(file => !manifest.files.includes(file));
assert.equal(common.length, 863); assert.equal(typeOnly.length, 4);
assert.ok(common.every(file => readFileSync(join(types.candidate, file)).equals(readFileSync(join(manifest.candidate, file)))));
assert.ok(typeOnly.every(file => readFileSync(join(types.candidate, file)).equals(readFileSync(join(workspace, file)))));
const report = 'reviews/w6-question-decision-race-independent-20261025.md';
const evidence = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_NATIVE_QUESTION_DECISION_COMPETITION', receipt, run, observations,
  covered: 'Actual Gateway/WebSocket/default stdio sidecar/native JSONL independently2/2. Answer-first and host-cancel-first submit opposite decisions without awaiting first response. First delivered=true,second/repeated decisions=false while original question-completed acknowledgment is held. Answered/success or cancelled/error retains original operation and tool receipt. Held question ACK blocks tool result;held tool ACK blocks second model;held final ACK blocks terminal. Native history reread after Gateway disposal has exactly one started/completed/tool/turn record per original turn;two model calls and one successful terminal.',
  review: 'No blocking finding in these finite fixtures. Models are in-memory controlled ports;real local Gateway,WebSocket,default stdio sidecar and filesystem execute. Native append occurs before held acknowledgment,so assertions prove downstream acknowledgment ordering,not delayed physical append or fsync. Cold read is original saved.jsonl after disposal,not another OS process/Gateway reconstruction. Cancel path currently persists tool error code unsupported_tool;fixture verifies error and original reason only and does not establish semantic error-code policy.',
  source_comparison: { behavior_inputs: 875, current_drift: [], author_changed: [],
    strict_receipt: typeReceipt, strict_inputs: typeFiles.length, common_inputs: common.length, common_inputs_byte_equal: true,
    strict_only_inputs: typeOnly, strict_only_inputs_current_equal: true,
    strict_diagnostics: 0, strict_sources: 1429, strict_role: 'AUTHOR_RECEIPT_REUSED_NOT_INDEPENDENTLY_RERUN' },
  limits: 'Ordered decisions over one native socket only. No abort_turn-vs-answer,arbitrary simultaneous OS schedule,timer precision,crash/restart,external effect durability or whole WAIT/LIFE/ENTITY acceptance. No production delta or repair acceptance. Original fixture-only type diagnostic retained by author;final strict receipt associated without rerun. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entry) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(entry)); };
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1096);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 538);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Native Question Decision Independent Review\n\n' + [evidence.covered, evidence.review, evidence.limits,
  '875 behavior inputs current-equal;863 common author strict inputs byte-equal,4 strict-only inputs current-equal;strict0/1429 associated without rerun. Author bytes/mtime unchanged.1097 run rows/539 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;parent acceptance0.'].join('\n\n') + '\n');
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-W6-QUESTION-DECISION-RACE-INDEPENDENT-20261025', status: evidence.status, report,
  whole_clause_pass: false, cross_chat_message_sent: false });
append('changes.jsonl', { id: 'W5-W6-QUESTION-DECISION-RACE-INDEPENDENT-20261025', report, production: [], independent_runs: 1,
  runs: 1097, coordination: 539, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 native question ordered answer/cancel independently2/2,three original ACK barriers and unique cold facts,875 inputs current-equal;strict0/1429 associated.1097 runs/539 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1097, coordination: 539, independent_pass: 2, common_strict_inputs_equal: common.length, strict_only: typeOnly.length }));
