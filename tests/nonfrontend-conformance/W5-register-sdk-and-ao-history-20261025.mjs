import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const groups = [
  { name: 'w6-sdk-mcp-handler-drain-independent-20261025', folder: 'private-sdk-mcp-handler-drain-independent-20261025', count: 3,
    status: 'INDEPENDENTLY_VERIFIED_BOUNDED_ORIGINAL_HANDLER_DRAIN_REPAIR',
    covered: 'Exact red-green16-input comparison changes only packages/sdk/src/mcp-server.ts;original3 fixture unchanged. Independently3/3 success/rejection/actual20ms timeout via native localhost HTTP tools/call. Handler remains held after abort/timeout response;concurrent repeated close waits original handler finally,then native listener unreachable,config undefined,calls1. Handler settlement tracking outlives timeout/controller response lifetime;close promise publishes before abort callback and closing admission guard exists.',
    remaining: 'No actionable blocking finding in supplied3 schedules. Abort-ignoring handler can hold close indefinitely;no forced cancellation/remote compensation or all reentry/start/network schedules. Close waits failures without rethrowing tool failures under existing MCP response/log policy.51 controls and strict0/311 are provenance only,not rerun. Behavior manifest16 inputs;author Markdown14 refers to type-input manifest and must not be used as behavior count. Generated JS retained,borrowed dependencies unfrozen,no installed-package/generator/type/full-lifecycle authority. All16 current-equal at independent execution;red/author sources,test,manifests,logs,receipts and controls/types provenance preserved.' },
  { name: 'w6-sdk-dynamic-mcp-close-independent-20261025', folder: 'private-sdk-dynamic-mcp-close-independent-20261025', count: 4,
    status: 'INDEPENDENTLY_VERIFIED_BOUNDED_DYNAMIC_MCP_CONFIGURATION_CLOSE',
    covered: 'Four unchanged frozen initialized Query schedules independently4/4:second owned endpoint held before/after native listen,or set_mcp_servers success/refusal acknowledgement held. Shared repeated asyncDispose waits admitted configuration. Late acquisition rolls back second then first with dispatch0;held acknowledgements dispatch1 and both owned endpoints close once concurrently. Late success maps transport_error after stop;late refusal preserves exact Error.8 owned native listeners unreachable across4 schedules,borrowed listeners406/close0,transport close1,initial submit1,postclose configuration refused.',
    remaining: 'No actionable blocking finding for supplied4 schedules.16 frozen inputs;current mcp-server.ts differs by later independently reviewed handler-drain repair,so this is frozen-only opinion. No actual remote Gateway application/cancel/compensation,arbitrary overlapping configuration,reentry/hostile cleanup refusal,OS crash,installed package or full SDK lifecycle/MAN/type authority. Author bytes+mtime preserved,no source edit/build/install or other controls rerun.' },
  { name: 'ao-native-history-consumer-20261025', folder: 'r3300-ao-native-history-consumer-20261025-a', count: 2,
    status: 'AUTHOR_EXECUTED_NATIVE_HISTORY_PRODUCER_LEGACY_READER_AND_PARTIAL_ACK_CHARACTERIZATION',
    covered: 'Actual public started Runtime/original Scheduler/Fire with controlled no-plan Gateway terminal persists native schema1/outcome no_plan/history-1. Public AlwaysOnRunHistoryService reading exact same native projectDir returns runs[] and detail NOT_FOUND without log read or byte/mtime rewrite. Compatible kind/status/sourceId event appended via service becomes list/detail visible while original native prefix stays. Separate actual public append writes unterminated prefix then throws exact EIO;fresh service successfully acknowledges next record whose bytes concatenate with prefix. Cold list omits acknowledged-next/detail NOT_FOUND;later valid line readable,original retained,no recovery/replay.2/2 strict0/1370.',
    remaining: 'Native Runtime producer and exported service consumer only;no ui/apps route execution,full Gateway startup/provider/channel effect. Service requires kind/status/sourceId and native Fire emits outcome shape;owner must reconcile intended source/format authority before assigning canonical defect or repair. Controlled destination I/O fault,not real disk-full/crash/fsync. No durable-query completeness/retention/watermark or all format compatibility claim. No production edit,new canonical defect or self-independent acceptance;existing AO phase-event loss and Cron damaged-history obligations remain separate.' },
].map(group => { const receipt = join(artifacts, group.folder, 'receipt.json'), run = json(receipt);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: group.count, pass: group.count, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(run.drift, []);
  const types = group.count === 2 ? json(join(artifacts, group.folder, 'focused-types-3810.json')) : undefined;
  if (types) assert.equal(types.diagnostics, 0); else assert.deepEqual(run.author_changed, []);
  return { ...group, receipt, run, types, report: 'reviews/' + group.name + '.md', whole_clause_pass: false, parent_acceptance: 0 };
});
assert.deepEqual(groups[0].run.current_drift, []); assert.deepEqual(groups[1].run.current_drift, ['packages/sdk/src/mcp-server.ts']);
assert.equal(rows('runs.jsonl').length, 947); assert.equal(rows('coordination-requests.jsonl').length, 435);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
for (const group of groups) {
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === group.run.run_id).length, 0);
  add(join(base, group.report.replace('.md', '.json')), JSON.stringify(group, null, 2));
  add(join(base, group.report), `# W5 ${group.name}\n\n${group.status}.\n\n${group.covered}\n\n${group.remaining}\n\nReceipt:${group.receipt}.\n\n950 runs/438 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.\n`);
}
append('runs.jsonl', groups.map(group => ({ ...group.run, receipt: group.receipt, focused_types: group.types, review_report: group.report })));
append('coordination-requests.jsonl', groups.map(group => ({ request_id: group.run.run_id, report: group.report, receipt: group.receipt,
  status: group.status, whole_clause_pass: false, cross_chat_message_sent: false })));
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['always-on/ENTITY/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/PROJECTION/BOUNDARY', 'always-on/UNI-06/BOUNDARY'].includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_native_history_consumer_20261025, undefined); links++;
  row.ao_native_history_consumer_20261025 = { report: groups[2].report, receipt: groups[2].receipt,
    status: groups[2].status, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 SDK original handler-drain repair independently3/3,current16 equal;dynamic MCP config-close independently4/4,frozen prior mcp-server excluded.AO native Fire outcome history invisible to legacy reader,and partial append hides acknowledged successor2/2 strict0.Owner format/gap policy pending.950 runs/438 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
