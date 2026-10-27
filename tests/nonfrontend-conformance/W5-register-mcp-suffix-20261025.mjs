import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8');
const rows = file => read(file).trimEnd().split('\n').map(JSON.parse);
const root = join(artifacts, 'W5/private-mcp-suffix-20261025');
const retry = join(artifacts, 'W5/private-mcp-suffix-20261025-gateway-b');
const receiptPaths = [join(root, 'router/receipt.json'), join(retry, 'gateway/receipt.json')];
const receipts = receiptPaths.map((path, index) => {
  const row = JSON.parse(read(path));
  assert.equal(row.exit_code, 0); assert.equal(row.signal, null);
  assert.deepEqual(row.counts, { tests: index === 0 ? 2 : 1, pass: index === 0 ? 2 : 1, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(row.drift, []); assert.deepEqual(row.author_changed, []);
  assert.ok(row.free_bytes_before >= 10 * 1024 ** 3);
  const manifest = JSON.parse(read(row.candidate));
  for (const file of manifest.files) assert.ok(readFileSync(join(row.author_candidate, file)).equals(readFileSync(join(row.cwd, file))), file);
  for (const evidence of row.evidence) for (const pid of evidence.pids) {
    assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
  }
  const currentDifferences = manifest.files.filter(file => !existsSync(join(cwd, file))
    || !readFileSync(join(cwd, file)).equals(readFileSync(join(row.cwd, file))));
  assert.ok(currentDifferences.every(file => file.startsWith('tests/nonfrontend-conformance/')));
  return { ...row, receipt: path, current_comparison: { checked_at: new Date().toISOString(), differences: currentDifferences,
    production_equal: true, whole_current_closure_equal: currentDifferences.length === 0 } };
});
const firstGateway = join(root, 'gateway');
const initialLog = read(join(firstGateway, 'test.log'));
assert.ok(initialLog.includes('# tests 1\n')); assert.ok(initialLog.includes('# pass 1\n'));
assert.equal(existsSync(join(firstGateway, 'receipt.json')), false);
const initialEvidence = JSON.parse(read(join(firstGateway, 'runtime/native-gateway-turn/evidence.json')));
for (const pid of initialEvidence.pids) assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
const walk = path => readdirSync(path, { withFileTypes: true }).flatMap(entry => entry.isDirectory()
  ? walk(join(path, entry.name)) : [join(path, entry.name)]);
const transcript = walk(join(retry, 'gateway/runtime/native-gateway-turn/projects')).find(file => file.endsWith('/chats/native-gateway-mcp.jsonl'));
assert.ok(transcript);
const beforeTranscript = { bytes: readFileSync(transcript), mtime: statSync(transcript).mtimeMs };
const entries = rows(transcript), tools = entries.filter(entry => entry.type === 'tool_result');
assert.equal(entries.filter(entry => entry.type === 'accepted_input').length, 2);
assert.equal(entries.filter(entry => entry.type === 'turn_result').length, 2);
assert.equal(tools.length, 2);
for (const tool of tools) {
  const { transcriptFormatVersion, ...projected } = tool;
  assert.equal(transcriptFormatVersion, 1);
  assert.deepEqual(projected, receipts[1].evidence[0].toolResults.find(row => row.entryId === tool.entryId));
}
assert.ok(readFileSync(transcript).equals(beforeTranscript.bytes));
assert.equal(statSync(transcript).mtimeMs, beforeTranscript.mtime);
const authorRoot = join(artifacts, 'W6/remediation');
const old = join(authorRoot, 'mcp-native-gateway-turn-20261025/PilotDeck');
const closure2 = receipts[1].author_candidate;
const oldFiles = JSON.parse(read(join(old, 'candidate-manifest.json'))).files;
const newFiles = JSON.parse(read(join(closure2, 'candidate-manifest.json'))).files;
const delta = { added: newFiles.filter(file => !oldFiles.includes(file)), removed: oldFiles.filter(file => !newFiles.includes(file)),
  changed: oldFiles.filter(file => newFiles.includes(file) && !readFileSync(join(old, file)).equals(readFileSync(join(closure2, file)))) };
assert.deepEqual(delta.added, ['src/cli/pilotdeck-agent-loop-default-factory.ts', 'src/cli/pilotdeck-agent-loop-sidecar.ts']);
assert.deepEqual(delta.removed, []);
assert.deepEqual(delta.changed, ['tests/nonfrontend-conformance/W6-mcp-native-gateway-turn.spec.mjs']);
const frozenTest = read(join(closure2, delta.changed[0]));
assert.equal(read(join(old, delta.changed[0])).replaceAll("event.type === 'turn_completed'", "event.type === 'turn_completed' && event.resultType === 'success'"), frozenTest);
const oldAuthorReceipt = JSON.parse(read(join(authorRoot, 'mcp-native-gateway-turn-20261025/receipt.json')));
assert.equal(oldAuthorReceipt.exit, 1); assert.equal(oldAuthorReceipt.passed, 0);
const priorNative = join(artifacts, 'W5/private-retained-native-20261024-b/receipt.json');
assert.equal(JSON.parse(read(priorNative)).exit_code, 0);
const semantic = join(base, 'reviews/w6-retained-native-independent-20261024.json');
const semanticData = JSON.parse(read(semantic));
assert.equal(semanticData.source_delta_files, 7); assert.equal(semanticData.source_delta_pairs, 12);
const report = 'reviews/w6-mcp-native-suffix-independent-20261025.md';
const structured = 'reviews/w6-mcp-native-suffix-independent-20261025.json';
const data = { status: 'INDEPENDENTLY_VERIFIED_TWO_SEPARATE_BOUNDED_SUFFIXES', authority: 'Coordinator00:25 explicit frozen suffix review',
  receipts, first_author_closure_failure: { receipt: join(authorRoot, 'mcp-native-gateway-turn-20261025/receipt.json'), delta },
  first_private_collector_failure: { artifact: join(firstGateway, 'test.log'), evidence: join(firstGateway, 'runtime/native-gateway-turn/evidence.json'),
    counts: { tests: 1, pass: 1, fail: 0 }, child_exit_code: null, classification: 'TAP_PASS_BUT_COLLECTOR_JSON_PARSE_FAILED_NO_CHILD_EXIT_RECEIPT',
    successor_reason: 'TAP escapes backslashes;read native evidence.json and save execution metadata before collecting' },
  cold_native_transcript: { path: transcript, accepted: 2, tool_results: 2, turn_results: 2, tool_records_equal_evidence: true, read_preserves_bytes_mtime: true },
  prior_typed_native_receipt: priorNative, prior_semantic_delta_report: 'reviews/w6-retained-native-independent-20261024.md',
  prior_semantic_delta_files: 7, prior_semantic_delta_pairs: 12, prior_runs_repeated: false,
  production_writes: 0, w6_writes: 0, cross_chat_message_sent: false, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(file, value) { const path = join(base, file); assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, values) { const path = join(base, file), last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(structured, JSON.stringify(data, null, 2));
add(report, `# Independent Native MCP Suffix Review

INDEPENDENTLY_VERIFIED_TWO_SEPARATE_BOUNDED_SUFFIXES. Coordinator00:25 selected frozen Router reload and Gateway turn closure2 only. No blocking issue found in these exact assertions. Author fixture/current active-tool extensions are outside this review. Exact original tests and frozen source closure copied to private W5 candidates;single serial runner,cache disabled,all home/tmp/output/XDG/test writes under W5,shared dependencies borrowed without installation. No production/W6 writes.

Router:2/2 exit0,fail/cancel/skip0,867 captured files drift0,author bytes/mtime unchanged. Receipt:${receiptPaths[0]}. Native old EOF gate retains original draining Handle/directory/cache and old lease1/new0;replacement process/setup cannot start before release. Successful path publishes exact replacement and closes it. Refused setup path keeps unpublished candidate draining until native exit,then preserves exact original Error,empties cache/directory,leases0;explicit retry publishes a third child. Five native children absent after completion and checked independently. Source ordering in SessionRouter,AgentFactoryProvider and ProjectSessionFactory agrees:release previous before prepare;setup before register;rollback awaits disposal;remove closed cached owner after failure. This is an explicitly wired Router using original registry/factory callbacks,not the private Router inside createLocalGateway.

Gateway closure2:1/1 exit0,fail/cancel/skip0,869 captured files drift0,author bytes/mtime unchanged. Receipt:${receiptPaths[1]}. Uses actual built-in Gateway/private Router/default Session/default stdio AgentLoop sidecar and native MCP. First successful turn commits one identity tool result. reloadExtensions occurs between completed turns. Second turn stays pending during old child EOF,with model requests2,old lease1/new0,no replacement ready. Release admits replacement PID and successful second turn,requests4. Exactly2 accepted_input,2 tool_result,2 turn_result;first tool record retained and receipt IDs distinct. closeSession awaits replacement child exit;both leases0 and children absent. Independent post-execution native JSONL read matched both tool entries exactly after removing storage-format version marker and preserved file bytes/mtime. This proves selected durable transcript records,not complete Context/request equivalence or real provider effect.

Every pre-run disk gate exceeded10GiB:Router${receipts[0].free_bytes_before},Gateway-b${receipts[1].free_bytes_before} bytes. MacOS arm64 Node22.23.3 only. Cooperative worker is a real MCP SDK stdio server retaining EOF until explicit release;PID absence is direct child evidence,not hostile SIGKILL/descendant-tree behavior.

First author closure0/1 remains at ${join(authorRoot, 'mcp-native-gateway-turn-20261025/receipt.json')}. Direct frozen comparison finds exactly two added dynamic entries:pilotdeck-agent-loop-default-factory.ts andpilotdeck-agent-loop-sidecar.ts;only common-file difference is two terminal assertions strengthened to resultType success. No production fix. W5 initial Gateway TAP passed1/1,but the post-run collector parsed TAP-escaped JSON and threw before saving child exit metadata. That complete raw test log/evidence is retained under ${firstGateway};it is not assigned invented exit0. Gateway-only successor reads native evidence.json and saves execution metadata before collection. Router was not rerun.

Current comparison at registration:all captured production files still equal frozen candidates. Router current worker differs;Gateway current test and worker differ due later active-tool scenes. Thus no whole-current-tree equality is asserted. New active-tool generation3 evidence is observed but not reviewed under this two-suffix request. Router setup-refusal rollback does not establish private Gateway rollback;the private Gateway scene has successful between-turn reload only. No executing-turn dirty,real model provider/external mutation,cleanup refusal,OS crash/restart,cross-OS or whole-clause acceptance. All7 W6 owner contracts remain open;author states unchanged.

Previously delivered typed native suffix is ${priorNative}:1/1,actual wx lock acquire/unlink -> recovery settled -> Gateway disposal -> rm,not original ENOTEMPTY replay. Semantic delta is reviews/w6-retained-native-independent-20261024.md/.json:7 source files/12 exact old-new pairs,source review only. Existing three retained deltas separately in w6-retained-three-deltas-independent-20261024.md. These receipts are reused,not rerun.

856 runs/358 coordination rows/71 raw defect rows/531 clauses;original67/1096 unchanged. No subagents,external action or cross-chat sends. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
const initialPrivate = { run_id: 'W5-W6-MCP-NATIVE-GATEWAY-20261025-COLLECTOR-A',
  artifact: join(firstGateway, 'test.log'), candidate: join(firstGateway, 'candidate.json'),
  counts: { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 }, exit_code: null,
  classification: data.first_private_collector_failure.classification, review_report: report, whole_clause_pass: false };
append('runs.jsonl', [{ ...receipts[0], review_report: report }, initialPrivate, { ...receipts[1], review_report: report }]);
append('coordination-requests.jsonl', [
  { request_id: 'W5-W6-MCP-NATIVE-ROUTER-RELOAD-20261025', source_request: 'W6-MCP-NATIVE-ROUTER-RELOAD-20261025', report,
    status: 'INDEPENDENTLY_VERIFIED_FROZEN_ROUTER_SUFFIX_2_OF_2', receipt: receiptPaths[0], whole_clause_pass: false, cross_chat_message_sent: false },
  { request_id: 'W5-W6-MCP-NATIVE-GATEWAY-TURN-20261025', source_request: 'W6-MCP-NATIVE-GATEWAY-TURN-20261025', report,
    status: 'INDEPENDENTLY_VERIFIED_FROZEN_GATEWAY_CLOSURE2_1_OF_1', receipt: receiptPaths[1],
    first_author_closure_preserved: true, initial_private_collector_preserved: true, private_gateway_rollback_accepted: false,
    active_turn_dirty_accepted: false, whole_clause_pass: false, cross_chat_message_sent: false },
]);
assert.equal(rows(join(base, 'runs.jsonl')).length, 853);
assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 356);
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 MCP suffix checkpoint:Coordinator00:25 exact frozen Router2/2 and private Gateway closure2 1/1 independently passed;867/869 files drift0,author unchanged,disk>=10GiB,all native MCP children absent. Author closure0/1 and W5 initial TAP1/1 collector-no-exit attempt retained. Current production equal but newer active-tool fixtures differ;no active-dirty/private-Gateway rollback/provider acceptance. Prior typed native1/1 and7-file12-pair semantic delta exact receipts reused.856 runs/358 queue/71 raw defects/531 clauses;original67/1096;CR13current0/2 and AO native event gap remain;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
