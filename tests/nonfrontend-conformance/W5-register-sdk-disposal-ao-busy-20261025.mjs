import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const sdkReceipt = join(artifacts, 'private-sdk-normal-mcp-disposal-independent-20261025/receipt.json'), sdk = json(sdkReceipt);
const aoReceipts = ['a', 'b'].map(suffix => join(artifacts, 'r3300-ao-runtime-late-busy-20261025-' + suffix, 'receipt.json'));
const ao = aoReceipts.map(json), types = json(join(artifacts, 'r3300-ao-runtime-late-busy-20261025-b/focused-types-3810.json'));
assert.deepEqual(sdk.counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
for (const key of ['drift', 'current_drift', 'author_changed']) assert.deepEqual(sdk[key], []);
assert.deepEqual(ao.map(run => [run.exit_code, run.counts.pass, run.counts.fail]), [[1, 0, 1], [0, 1, 0]]);
assert.equal(types.diagnostics, 0); for (const run of ao) assert.deepEqual(run.drift, []);
assert.equal(rows('runs.jsonl').length, 942); assert.equal(rows('coordination-requests.jsonl').length, 431);
const sdkResult = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_NORMAL_CONCURRENT_MCP_DISPOSAL', receipt: sdkReceipt, run: sdk,
  covered: 'Three original frozen normal-disposal schedules independently3/3. All3 owned native MCP closes start while first/second held;shared concurrent and repeated asyncDispose stays pending until release. Success releases3 listeners. Sync third close refusal retains live third listener until fixture final cleanup;other2 release. Async postclose refusal releases3 yet rejects. Refusals aggregate exact endpoint then transport Error identities,shared across repeated disposal;all close attempts once. Borrowed native listener406/close0,late setMcpServers refuses,initial submit1.',
  remaining: 'No actionable blocking finding in supplied3 schedules. Normal close is concurrent;initialization reverse rollback is a distinct contract. Synchronous refusal is not physical release or automatic retry. Injected transport close refusal gives no physical transport evidence. No arbitrary callback schedules,installed package,generator/source/type authority,OS crash or whole SDK lifecycle/MAN acceptance. Initial author0/3 fixture failure retained;only test differs before author3/3.16 selected inputs current-equal and author source/test/manifest/receipts/logs bytes+mtime preserved. Borrowed node_modules unfrozen;no build/install or author controls rerun.',
  whole_clause_pass: false, parent_acceptance: 0 };
const aoResult = { status: 'AUTHOR_EXECUTED_RUNTIME_ORIGINAL_FIRE_LATE_BUSY_CHARACTERIZATION', receipts: aoReceipts, runs: ao, types,
  covered: 'Public createAlwaysOnRuntime/bindAgentGateway/start with native provider and original DiscoveryScheduler/DiscoveryFire. Single manual tick reaches second active-cycle lookup after locked gate evaluation;native discovery lock held,busy callback called2. Live busy flips true while lookup held. Resume submits one actual discovery prompt to controlled Gateway facade with admitted parent/child/session/project identity,unattended override/context and existing workspace. Success without plan persists count1/no_plan/dormant and original cycle pointer/history1. Next tick blocks dormant_no_signal;stop drains events,timer/watcher,contexts/override/session/lock. No provider or business effect.',
  remaining: 'This supplements direct Scheduler post-evaluation busy evidence with actual Runtime/Fire wiring;tick is original private scheduler exposed structurally for test,not full Gateway startup or actual competing user session. Owner admission linearization/freshness policy still needed before assigning canonical defect/repair. Existing R61 AO31/AO32 bounded acceptance remains valid;no production edit or new canonical defect. a0/1 expected agent_busy next,but real Fire writes dormant and gate prioritizes dormant_no_signal;retained fixture-only failure.b changes only next-tick expectation/diagnostic,1/1 strict0. No new outside-lock budget writer proof.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
const reports = ['reviews/w6-sdk-normal-mcp-disposal-independent-20261025.md', 'reviews/ao-runtime-late-busy-20261025.md'];
for (const [index, result] of [sdkResult, aoResult].entries()) {
  add(join(base, reports[index].replace('.md', '.json')), JSON.stringify(result, null, 2));
  add(join(base, reports[index]), `# W5 ${index === 0 ? 'SDK Normal MCP Disposal Independent Review' : 'AO Runtime Late Busy'}\n\n${result.status}.\n\n${result.covered}\n\n${result.remaining}\n\nEvidence:${index === 0 ? sdkReceipt : aoReceipts.join(',')}.\n\n945 runs/433 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.\n`);
}
const runs = [sdk, ...ao];
for (const run of runs) assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', runs.map((run, index) => ({ ...run, receipt: index === 0 ? sdkReceipt : aoReceipts[index - 1],
  review_report: reports[index === 0 ? 0 : 1], focused_types: index === 2 ? types : undefined })));
append('coordination-requests.jsonl', [
  { request_id: sdk.run_id, report: reports[0], receipt: sdkReceipt, status: sdkResult.status, whole_clause_pass: false },
  { request_id: 'W5-AO-RUNTIME-LATE-BUSY-20261025', report: reports[1], receipts: aoReceipts, status: aoResult.status,
    request: 'Owner decision on admission linearization/live busy freshness after asynchronous capacity lookup;actual Runtime/Fire controlled submit characterized,no canonical defect or production repair.', whole_clause_pass: false },
]);
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['always-on/CALL/BOUNDARY', 'always-on/LIFE/BOUNDARY', 'always-on/CONF/BOUNDARY', 'always-on/UNI-07/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_runtime_late_busy_20261025, undefined); links++;
  row.ao_runtime_late_busy_20261025 = { report: reports[1], receipt: aoReceipts[1], status: aoResult.status,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 SDK normal multi-MCP disposal independently3/3,16 frozen current-equal inputs;AO public Runtime/original Fire late busy submits1 then persists no_plan/dormant,b1/1 strict0,a fixture-priority failure retained.Owner admission policy pending.945 runs/433 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
