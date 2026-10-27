import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025';
const authorBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 977); assert.equal(rows('coordination-requests.jsonl').length, 461);
const names = ['root-red', 'root-fixed', 'retention-red', 'retention-fixed', 'dispatch', 'turn', 'cold',
  'project-between', 'project-active', 'project-between-env2', 'project-active-env2', 'barriers'];
const runs = names.map(name => {
  const receipt = join(artifact, name, 'receipt.json'), run = json(receipt);
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
  for (const item of run.preserved) { const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms); }
  const fixture = ['project-between', 'project-active'].includes(name);
  assert.equal(run.exit_code, name.endsWith('-red') || fixture ? 1 : 0);
  return { ...run, receipt, evidence_classification: fixture ? 'EXCLUDED_W5_REVIEW_RUNNER_MODE_ENV_FAILURE' : run.evidence_classification };
});
const byName = Object.fromEntries(runs.map(run => [run.name, run]));
const delta = (left, right) => {
  const a = json(byName[left].candidate), b = json(byName[right].candidate);
  assert.deepEqual(a.files, b.files);
  return a.files.filter(file => !readFileSync(join(a.candidate, file)).equals(readFileSync(join(b.candidate, file))));
};
const rootDelta = delta('root-red', 'root-fixed'); assert.deepEqual(rootDelta, ['src/agent/session/AgentSessionRuntimeBundle.ts']);
const retentionDelta = delta('retention-red', 'retention-fixed');
assert.deepEqual(retentionDelta, ['src/cli/GatewayRuntimeRefreshBundle.ts', 'src/cli/ProjectRuntimeRegistry.ts', 'src/cli/createLocalGateway.ts']);
const lineage = [];
for (const [left, right] of [['root-fixed', 'dispatch'], ['dispatch', 'turn'], ['turn', 'cold']]) {
  const a = json(byName[left].candidate), b = json(byName[right].candidate);
  const commonDelta = a.files.filter(file => b.files.includes(file) && !readFileSync(join(a.candidate, file)).equals(readFileSync(join(b.candidate, file))));
  assert.deepEqual(commonDelta, right === 'cold' ? ['tests/nonfrontend-conformance/W6-session-selected-native-turn.spec.mjs'] : []);
  assert.deepEqual(a.files.filter(file => !b.files.includes(file)), []);
  lineage.push({ from: left, to: right, common_delta: commonDelta, added: b.files.filter(file => !a.files.includes(file)),
    repeated_prefix_new_coverage: 0, production_delta: [] });
}
const controls = ['selected-root-dependencies', 'extension-stage-retention'].map(stem => {
  const receipt = join(authorBase, stem + '-controls-20261025/receipt.json'), value = json(receipt);
  const types = json(join(authorBase, stem + '-types-20261025/types-receipt.json'));
  assert.equal(value.failed, 0); assert.deepEqual(types.diagnostics, []);
  return { receipt, passed: value.passed, types, author_provenance_only: true, independently_rerun: false };
});
const recovery = json(join(artifact, 'cold/runtime/selected-native-turn/recovery-evidence.json'));
assert.notEqual(recovery.parentPid, recovery.resumedPid); assert.equal(recovery.resumedProcessExited, true);
assert.equal(recovery.originalEntries, 30); assert.equal(recovery.originalPrefixUnchanged, true);
assert.deepEqual([recovery.acceptedInputs, recovery.toolResults, recovery.modelRequests, recovery.turnResults], [2, 1, 3, 2]);
for (const name of ['project-between-env2', 'project-active-env2']) {
  const value = json(join(artifact, name, 'runtime/native-gateway-turn/evidence.json'));
  assert.deepEqual(value.final, { oldLeases: 0, newLeases: 0, live: [false, false] });
  assert.deepEqual(value.counts, { accepted: 2, toolResults: 2, turnResults: 2 });
}
const groups = [
  { key: 'selected-root-dependencies', names: ['root-red', 'root-fixed'], status: 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR',
    finding: 'Exact consumer fixture reproduces missing Session dependency record0/1;fixed consumer plus actual Gateway root4/4. Sole production delta adds consumer dependencies on exact selected Port IDs/versions/methods before validation. No capabilities or reverse edges invented. Original selected Registry receiver/five methods and exact EntityStore query execute;default sidecar/local model turn saves completed run. Recovery success/refusal both hold shutdown before provider disposal. Existing ready resolves before selected recovery and is not aggregate provider-ready.',
    limits: '871 frozen files;fixed current-equal. Original11/11 controls and strict0/1335 are author provenance only. Root graph remains projection/reader subset,process-local EntityStore and borrowed selected Registry;no remote graph/capability/readiness or whole MAN acceptance.' },
  { key: 'extension-stage-retention', names: ['retention-red', 'retention-fixed'], status: 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR',
    finding: 'Exact actual Gateway fixture reproduces red0/2 then fixed2/2 across three production files. Red first case asserts management settled before held rollback;red second ultimately reports rollback AggregateError from cleanup,not a separately preserved second assertion failure. Fixed management waits rollback,keeps old active binding/abort signal and unrelated project,retains exact cleanup Error on refusal,permits old local model lease and explicit selected-project retry/publication.',
    limits: '902 frozen files. Fixed differs from current only AgentSessionRuntimeBundle and unrelated activation fixture;historical exact repair scope. Author42/42 controls and strict0/1428 reused as provenance only. Cleanup refusal is reported;no forced release,leak-free recovery or plugin contribution generation contract inferred.' },
  { key: 'session-selected-native-dispatch', names: ['dispatch'], status: 'INDEPENDENTLY_VERIFIED_BOUNDED_SUFFIX',
    finding: 'Exact fixture5 native HTTP dispatch2/2. Selected model/tools/context wrappers use original identities and payloads,three discovery/four POST calls and no fallback. Foreign manifests prevent all POSTs;explicit retry rediscovers. Tool mapping remains tool_execution_failed/result_unknown/unsafe despite no business POST. Direct recorder brackets are explicit fixture preconditions,not actual AgentLoop facts.',
    limits: '872 frozen files current-equal;no production delta. Prefix dependency declaration already reviewed at root,zero extra coverage credit. Controlled local peers only;no full turn,remote capability or effect authority.' },
  { key: 'session-selected-native-turn', names: ['turn'], status: 'INDEPENDENTLY_VERIFIED_BOUNDED_SUFFIX',
    finding: 'Exact fixture3 full original Session/Handle/default stdio sidecar selected HTTP turn1/1. Actual AgentLoop obtains canonical context prompt,calls one read-only tool,applies original result and completes second model stream. Native reader sees1 accepted_input,1 tool_result,2 model_request,1 success turn_result and distinct original commit receipt IDs;no manual recorder facts or fallback.',
    limits: '873 frozen files;only native-turn test differs from current. No production delta. Composition/dispatch prefix is reused,not recounted. Same-process read-after-graceful-close only;no Gateway,remote durability or crash acceptance.' },
  { key: 'session-selected-cold-resume', names: ['cold'], status: 'INDEPENDENTLY_VERIFIED_BOUNDED_SUFFIX',
    finding: 'Exact fixture2 cross-Node resume1/1:normal closed original30-entry prefix remains exact,formal requireExisting scope restores actual tool result,followup default sidecar finishes with new terminal receipt and distinct selected instances. Final counts2 accepted/1 tool/3 model requests/2 success turns. Parent peers observe only context/model prepare/stream in followup;completed tool not called again in this schedule. Resumed PID differs and exits0.',
    limits: '874 frozen files;only native-turn fixture differs from current. First full turn is shared prefix with prior turn review,zero duplicate coverage. Graceful cross-Node recovery with controlled peers alive in parent;not crash,power-loss,remote durable idempotency or unresolved-effect replay proof.' },
  { key: 'extension-project-native-turn', names: ['project-between', 'project-active', 'project-between-env2', 'project-active-env2'], status: 'INDEPENDENTLY_VERIFIED_BOUNDED_SUFFIX',
    finding: 'Exact fixture3 project-bound native Gateway between/active modes1/1 each. Old native MCP PID/lease remains through original call,competing submit is busy;dirty Router replacement waits cooperative EOF and physical old exit before new model/child. Two original tool/turn receipts persist,all four MCP children exit and leases0. Actual activation/session/current generation IDs are recorded separately under real watcher invalidation.',
    limits: '869 frozen files each;only Session bundle differs from current. Initial two W5 attempts omitted author mode env and failed;excluded review-runner errors,not product reds. Corrected runner restores W6_MCP_PROJECT_BINDING and ACTIVE_TOOL_RELOAD;author files unchanged. No hostile process tree,plugin numeric generation or external provider effect acceptance.' },
  { key: 'session-selected-commit-barriers', names: ['barriers'], status: 'INDEPENDENTLY_VERIFIED_BOUNDED_SUFFIX',
    finding: 'Exact two native after-append acknowledgment schedules2/2. Tool commit confirmation gates Context apply/second model stream. Final commit confirmation gates turn_completed,Handle drain and writer close/lock release. Refused confirmation retains exact original cause and AGENT_LOOP_RESULT_UNKNOWN with no completion event despite saved success entry;each tool/turn appended once and writer closes once.',
    limits: '875 frozen files;only unrelated native-turn fixture differs from current. Actual saved attribution before acknowledgment is not caller-confirmed success. No crash/fsync,remote effect,automatic replay or resolution API acceptance;repeated selected turn prefixes receive zero extra coverage.' },
];
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
const queue = [];
for (const group of groups) {
  group.report = 'reviews/w6-' + group.key + '-independent-20261025.md';
  const executions = runs.filter(run => group.names.includes(run.name));
  const result = { ...group, executions, root_delta: group.key === 'selected-root-dependencies' ? rootDelta : undefined,
    retention_delta: group.key === 'extension-stage-retention' ? retentionDelta : undefined,
    controls_author_provenance_only: controls, lineage, whole_clause_pass: false, parent_acceptance: 0 };
  add(join(base, group.report.replace('.md', '.json')), JSON.stringify(result, null, 2));
  add(join(base, group.report), '# W5 Independent ' + group.key + '\n\n' + [group.status, group.finding, group.limits,
    'Exact frozen tests/candidates copied read-only into W5;author source/log/receipt sizes and mtimes preserved. No production/W6 edit,external provider/channel/account effects,build/install,subagent or cross-chat send. Windows USER_EXCLUDED_NOT_TESTED.',
    '989 run rows/468 coordination/73 raw defects/531 clauses;goal ACTIVE;whole_clause_pass=false;parent_acceptance0;local exhaustion not proven.'].join('\n\n') + '\n');
  queue.push({ request_id: 'W5-W6-' + group.key.toUpperCase() + '-INDEPENDENT-20261025', status: group.status,
    report: group.report, receipts: executions.map(run => run.receipt), repeated_prefix_coverage_credit: 0,
    cross_chat_message_sent: false, whole_clause_pass: false });
  for (const run of executions) run.review_report = group.report;
}
append('runs.jsonl', runs); append('coordination-requests.jsonl', queue);
const audit = { completed_this_batch: groups.map(group => group.key), production_repairs_prioritized: ['selected-root-dependencies', 'extension-stage-retention'],
  already_reviewed_not_rerun: ['sdk-mcp-reverse-rollback', 'sdk-mcp-handler-drain', 'retired-runtime-failure', 'extension-reload-scope', 'extension-rollback-shutdown'],
  residual_standalone_queue: [
    { id: 'W6-PROJECT-LIFECYCLE-FIXTURE-20261025', status: 'AUTHOR_CONTROL_PROVENANCE_ONLY_NOT_SEPARATELY_INDEPENDENT', note: 'Included author42-control lineage;exact standalone fixture review not performed by this batch.' },
    { id: 'W6-EXTENSION-PROJECT-ACTIVATION-20261025', status: 'HISTORICAL_PREDECESSOR_NOT_SEPARATELY_ACCEPTED', note: 'Construction-order defect superseded by exact retention repair;earlier complete fixture standalone review remains separate.' },
    { id: 'W6-SDK-MCP-DRAIN-INTEGRATION-20261025', status: 'NO_EXACT_STANDALONE_W5_RECEIPT_FOUND', note: 'Handler drain/native consumers separately reviewed;do not automatically count integration as accepted.' },
  ], repeated_stage_prefixes_new_coverage: 0, lineage, runs: 989, coordination: 468, defects: 73, clauses: 531,
  no_new_characterization_during_repair_review: true, whole_clause_pass: false, local_exhaustion_proven: false };
add(join(base, 'reviews/w6-dispatched-queue-audit-20261025-0510.json'), JSON.stringify(audit, null, 2));
add(join(base, 'reviews/w6-dispatched-queue-audit-20261025-0510.md'), '# W5 Dispatched Queue Audit\n\nCompleted exact root dependency repair red0/1->fixed4/4 and extension retention red0/2->fixed2/2 first,then native dispatch2/2,turn1/1,cold resume fixture2 1/1,project native between/active1/1 each,and commit barriers2/2. Three selected stages share unchanged production inputs;common prefix zero extra coverage. Cold resume is graceful cross-Node with controlled parent peers,not crash/remote durable idempotency.\n\nRemaining standalone review entries:W6-PROJECT-LIFECYCLE-FIXTURE-20261025(author controls provenance only),W6-EXTENSION-PROJECT-ACTIVATION-20261025(historical construction-order predecessor superseded by retention;complete standalone fixture not separately accepted),W6-SDK-MCP-DRAIN-INTEGRATION-20261025(no exact standalone W5 receipt found;component reviews do not accept it). Already reviewed SDK reverse rollback/handler drain,retired-runtime failure,reload scope and rollback shutdown are not rerun. No claim that all historical W6 queue entries have been exhausted.\n\n989 run rows/468 coordination/73 raw defects/531 clauses. Original reds and two W5 mode-env failures retained. Only W5 tests/reports/ledger/artifacts changed;goal ACTIVE;whole_clause_pass=false;parent_acceptance0.\n');
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 dispatched repair closure:root0/1->4/4,extension retention0/2->2/2 independently;selected dispatch2/2,turn1/1,cold fixture2 1/1,project native1/1+1/1,commit barriers2/2.Prefixes deduplicated;three standalone older queue entries remain explicit.See w6-dispatched-queue-audit-20261025-0510.989 runs/468 queue/73 defects/531 clauses;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
const disk = statfsSync(root); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const syntax = spawnSync(process.execPath, ['--check', 'tests/nonfrontend-conformance/W5-review-selected-closure-20261025.mjs'], { encoding: 'utf8' }); assert.equal(syntax.status, 0);
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 }));
console.log(JSON.stringify(audit));
