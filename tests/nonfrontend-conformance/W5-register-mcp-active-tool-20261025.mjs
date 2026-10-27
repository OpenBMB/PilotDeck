import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-mcp-active-tool-independent-20261025/receipt.json';
const run = json(receipt);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(run.source_files, 869); assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
assert.deepEqual(run.current_drift, ['src/agent/modules/protocol.ts', 'src/composition/HttpModuleClient.ts',
  'src/composition/publicHostRuntimeAdapter.ts', 'src/telemetry/collector.ts', 'src/telemetry/sender.ts']);
assert.equal(rows('runs.jsonl').length, 945); assert.equal(rows('coordination-requests.jsonl').length, 433);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
const report = 'reviews/w6-mcp-active-tool-independent-20261025.md';
const result = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_NATIVE_GATEWAY_ACTIVE_TOOL_RELOAD', receipt, run,
  covered: 'One unchanged frozen native Gateway active-tool reload scenario independently1/1. Actual createLocalGateway built-in Router/default Session/stdio AgentLoop/native MCP with controlled ModelRuntime. Old identity tool held,reload deferred,competing input session_busy;old lease1/new0,no EOF/new child,accepted1/tool0/turn0. Original turn completes on old PID. Second turn waits old EOF/exit without model request or new child;then replacement distinct PID succeeds. Native durable history has2 accepted inputs,2 tools,2 turn results;first tool unchanged and commit receipts distinct. closeSession waits replacement exit;both leases0 and both PIDs absent.',
  remaining: 'No blocking finding for supplied cooperative schedule.869 frozen inputs captured/drift0;author source/test/manifest/receipt/log/evidence bytes+mtime preserved. Current5 files differ:protocol,HttpModuleClient,publicHostRuntimeAdapter,telemetry collector/sender;this review is frozen-only and does not certify later dependency changes. No real provider/external mutation,hostile process tree,cleanup refusal,OS crash,restart recovery,cross-OS,complete Context/request equality or whole MCP/Gateway assembly/lifecycle contract. Two author fixture failures retained,not product reds;no rerun or production change. Borrowed node_modules unfrozen,no build/install/type authority.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n-` + before + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Native MCP Active Tool Independent Review\n\n${result.status}.\n\n${result.covered}\n\n${result.remaining}\n\nReceipt:${receipt}.\n\n946 runs/434 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.\n`);
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: run.run_id, report, receipt, status: result.status, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 frozen native Gateway active MCP tool reload independently1/1,869 inputs/author preserved;current5 dependency deltas excluded.Old/new native children exit,exact two-turn transcript retained.946 runs/434 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
