import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8');
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-query-schema-20261025/receipt.json';
const run = JSON.parse(read(receipt));
assert.equal(run.exit_code, 0); assert.equal(run.signal, null);
assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(run.source_files, 19);
assert.equal(run.focused_types.diagnostics, 0); assert.equal(run.focused_types.sources, 212);
assert.ok(run.free_bytes_before >= 10 * 1024 ** 3);
const manifest = JSON.parse(read(run.candidate));
const differences = manifest.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))));
assert.deepEqual(differences, []);
const report = 'reviews/ao-query-schema-20261025.md';
const bindings = ['always-on/PERSIST', 'always-on/ENTITY', 'always-on/TYPES', 'always-on/PROJECTION', 'always-on/CALL', 'always-on/UNI-06'];
const known = rows('clauses.jsonl');
for (const binding of bindings) assert.ok(known.some(row => row.clause_id === binding), binding);
const data = { status: 'BOUNDED_QUERY_READER_CHARACTERIZATION_OWNER_COMPATIBILITY_POLICY_REQUIRED',
  run: { ...run, receipt, review_report: report }, bindings,
  plan_inputs: [
    { input: 'schema999-ready', native: 'unsupported_schema', service_version: 999, service_status: 'ready' },
    { input: 'schema1-future-status', native: 'invalid_index_json', service_status: 'future-status' },
    { input: 'schema1-missing-status', native: 'invalid_index_json', service_status: 'ready' },
  ], cycle_inputs: ['schema999', 'schema1-future-status'],
  cycle_overview_uses_native_refusal: true, empty_plan_overview_reads_cycles: false,
  nonempty_plan_overview_reads_sessions_before_cycle_refusal: true,
  read_preserves_original_bytes_mtime: true, events_apply_dispose_state_clear: 0,
  compatibility_policy: 'OWNER_DECISION_NOT_INVENTED', new_canonical_defect: false,
  production_writes: 0, w6_writes: 0, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(name, value) {
  const path = join(base, name); assert.equal(existsSync(path), false);
  patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(path, before, after) {
  patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n'
    + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, value) {
  const path = join(base, name), last = read(path).trimEnd().split('\n').at(-1);
  replace(path, last, last + '\n' + JSON.stringify(value));
}
add('reviews/ao-query-schema-20261025.json', JSON.stringify(data, null, 2));
add(report, `# W5 AO Query Schema Boundary

BOUNDED_QUERY_READER_CHARACTERIZATION_OWNER_COMPATIBILITY_POLICY_REQUIRED. Actual DiscoveryPlanStore and WorkCycleStore are compared with public DiscoveryPlanService.readStore/getPlansOverview/getCyclesOverview. Frozen19 inputs,2/2 exit0,drift0,focused strict0 diagnostics/212 sources,pre-free${run.free_bytes_before} bytes. Receipt:${receipt}. No production or W6 changes;all fixture writes private W5. Tests characterize current behavior and do not accept a compatibility policy.

Plan index schema999 with a valid ready plan is refused by native readIndex as unsupported schema. Public readStore returns version999 and ready;getPlansOverview returns ready. Schema1/future-status is refused by native readIndex with wrapped invalid-index JSON error;the public methods preserve future-status. Schema1/missing-status is also refused by native readIndex;the public methods normalize it to ready. Each case leaves source bytes/mtime unchanged and emits no event,apply,workspace disposal or state clear. Missing plan body produces empty content under the existing body-read policy;that observation is not a new defect.

Cycle schema999 and schema1/future-status are refused by both native WorkCycleStore and public getCyclesOverview. With an empty plan list,getPlansOverview returns plans[] without listing sessions,checking activity or reading the corrupt cycle index. With a nonempty list,it lists sessions then propagates the native cycle refusal. Plan/cycle source bytes and mtime stay unchanged and effects remain0. This records a query short circuit,not a requirement that an empty plan query must read cycles.

The duplicate permissive plan reader in src/always-on/web/DiscoveryPlanService.ts and strict native plan reader have distinct schema/status boundaries. Earlier ao-migration-input-20261025.md separately leaves statusless legacy compatibility to its owner;this query evidence does not invent that migration policy or assign a new canonical finding. No mutation,wire adapter,provider,concurrency or whole-clause acceptance follows. Bindings:${bindings.join(', ')}. Existing evidence and reds remain intact.

857 runs/359 coordination rows/71 raw defects/531 clauses;original67 findings/1096 accounting unchanged. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false. Cross-process Cron expectedRevision protection remains a confirmed user requirement.
`);
assert.equal(rows('runs.jsonl').length, 856); assert.equal(rows('coordination-requests.jsonl').length, 358);
assert.ok(!rows('runs.jsonl').some(row => row.run_id === run.run_id));
append('runs.jsonl', data.run);
append('coordination-requests.jsonl', { request_id: 'W5-AO-QUERY-SCHEMA-20261025', report,
  status: data.status, bindings, receipt, new_canonical_defect: false, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 AO query checkpoint:public/native plan schema/status divergence characterized2/2,19 inputs drift0,strict0/212;cycle refusal and empty-plan short circuit bounded,source bytes/mtime unchanged,effects0. Compatibility owner decision,no new canonical finding.857 runs/359 queue/71 raw defects/531 clauses;original67/1096;CR13current0/2 and prior reds retained;Cron multiwriter cross-process expectedRevision required;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
