import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const d = statfsSync(artifacts); assert.ok(d.bavail * d.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function replace(f, a, b) { patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, value) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const ledger = join(base, 'runs.jsonl'), old = read(ledger).trimEnd().split('\n').map(JSON.parse), captures = [], runs = [], report = 'reviews/entity-wire-pagination-3450.md';
for (const suffix of ['a', 'b', 'c']) {
  const root = join(artifacts, 'r3300-entity-wire-3440-' + suffix), receipt = join(root, 'receipt.json'), before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
  assert.ok(!old.some(x => x.run_id === r.run_id)); assert.equal(r.exit_code, suffix === 'c' ? 0 : 1); assert.deepEqual(r.drift, []);
  assert.deepEqual(r.counts, { tests: 1, pass: suffix === 'c' ? 1 : 0, fail: suffix === 'c' ? 0 : 1, cancelled: 0, skipped: 0 });
  if (suffix === 'a') assert.ok(read(r.artifact).includes('remote.entitiesQueryV2 is not a function'));
  else if (suffix === 'b') assert.ok(read(r.artifact).includes("code: 'PROJECT_NOT_FOUND'"));
  else assert.ok(read(r.artifact).split('\n').includes(r.passing[0]));
  const sourceDrift = c.files.filter(f => !f.startsWith('tests/') && !readFileSync(join(root, f)).equals(readFileSync(join(cwd, f)))); assert.deepEqual(sourceDrift, []);
  r.review_report = report; r.receipt = receipt; r.independent_disposition = suffix === 'c' ? 'AUTHOR_EXECUTED_BOUNDED' : 'PRESERVED_FIXTURE_FAILURE';
  replace(receipt, before, JSON.stringify(r, null, 2)); runs.push(r);
  captures.push({ run_id: r.run_id, receipt, candidate: r.candidate, artifact: r.artifact, counts: r.counts, files: c.files.length,
    test_equal_current: readFileSync(join(root, c.tests[0])).equals(readFileSync(join(cwd, c.tests[0]))), current_source_drift: sourceDrift });
}
append(ledger, runs);
const entry = { id: 'W5-3450-ENTITY-WIRE', status: 'AUTHOR_EXECUTED_BOUNDED', report, captures,
  assertion: runs[2].passing[0].replace(/^ok \d+ - /, ''), test: 'tests/nonfrontend-conformance/W5-entity-wire-pagination-3440.spec.ts',
  focused_type_diagnostics: 0, focused_type_sources: 1489, selected_w5_green_names: 328, bounded_w6_groups: 60, new_green_names: 1,
  clauses: ['cron/UNI-06/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'always-on/UNI-06/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR'],
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
add(join(base, 'reviews/entity-wire-pagination-3450.jsonl'), JSON.stringify(entry));
add(join(base, report), `# W5 Native Entity Query Wire Pagination3450

AUTHOR_EXECUTED_BOUNDED3440 c1/1 exit0,fail/cancel/skip0,drift0;strict sole-root noEmit0/1489. One selected W5 name327 to328,W6 groups60/provider10 unchanged. a lacks a RemoteGateway convenience method;b omitted native project .cwd registration. Both original receipts/source/TAP retained as fixture failures,no new product red claimed. RemoteGateway has no entitiesQueryV2 convenience method despite optional Gateway declaration;actual public GatewayWsClient.request(entities_query_v2,input) and server dispatch exist and are the tested boundary. SDK convenience parity remains owner reconciliation,not accepted by this run.

Original ProjectAutomationBundle/native Cron manager/store creates revisions0,1,2. Real loopback WebSocket/GatewayWsClient.request/GatewayWsConnection/native createLocalGateway/entity query returns limit1 pages with unchanged public event identities and exact revisions. Native revision3 after the first anchor stays outside the original chain;repeated second page matches excluding regenerated encrypted nextCursor bytes. Source runtime-live,memory/process_local and memory_history_process_local survive wire serialization. Changed-limit cursor refuses ENTITY_CURSOR_UNAVAILABLE through native GatewayRequestError. Existing3380 eviction proof is reused,not repeated.

Original enabled AO native apply produces one always-on.phase confirmed record for original .apply/session identity. Wire page matches original sink event ID,has no nextCursor and redacts project/run correlation. Source inspection of DiscoveryFire.drainTurn shows one settled record per natural phase/session;manufacturing repeated run IDs to force AO multi-page output would be an invalid fixture. This run proves its natural one-page end marker,not arbitrary AO multi-page completeness.

Fresh createLocalGateway query instance refuses the old Cron cursor because cursor keys belong to that query instance,even in the same OS process. Fresh AO live source returns unavailable/empty. This is instance lifetime evidence,not actual process restart or cross-process durable cursor support. Original Cron task/AO cycle bytes and mtimes plus original sink records are unchanged by query/cold disposal;one controlled successful AO turn only,no query-triggered submission. Owned clients/sockets/server/bundle/local resources close in finally.

WebSocket uses the established ws-to-text adapter;native GatewayServer HTTP upgrade/framing,SDK convenience API,reconnect mid-query,all-source watermark consistency,durable Cron/AO domain query source and actor policy remain open.0705/1430 advisory close refusal does not prove physical release. Exact c candidate ready for independent W4 review;whole clause/current closure false,Windows USER_EXCLUDED_NOT_TESTED,goal ACTIVE.
`);
let links = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const r = JSON.parse(before); if (!entry.clauses.includes(r.subrequirement_id)) continue;
  r.entity_wire_pagination_3450 = { evidence: entry, original_remaining_preserved: r.remaining, whole_clause_pass: false }; replace(clauses, before, JSON.stringify(r)); links++; }
assert.equal(links, 4);
add(join(artifacts, 'r3300-entity-wire-3440-c/typecheck-3450.json'), JSON.stringify({ diagnostics: 0, sources: 1489, root: entry.test, profile: 'Workspace strict/noEmit sole root;98492 terminal exit0;frozen behavior separate' }, null, 2));
append(join(base, 'coordination-requests.jsonl'), [{ request_id: entry.id, status: 'STABLE_CANDIDATE_READY_FOR_W4', report, ...captures[2], selected_assertions: 1,
  limits: 'Native domain producers/GatewayWsClient public request/real loopback ws text adapter;no GatewayServer HTTP upgrade or SDK convenience/cross-process durable cursor proof', cross_chat_message_sent: false }]);
append(join(base, 'changes.jsonl'), [{ id: entry.id, production: [], report, new_green_names: 1, selected_w5_green_names: 328, bounded_w6_groups: 60,
  continuation_boundary_counterexamples: 3, continuation_new_findings: 2, whole_clause_pass: false }]);
const update = 'Checkpoint3450:3440 c1/1/types0/1489 native Cron anchored pages and AO natural single settled page survive public GatewayWsClient.request/entities_query_v2 over real loopback ws. Changed limit refuses;fresh query instance refuses old cursor,AO cold live unavailable;native task/cycle bytes+mtime/sink unchanged,no query effects. a missing Remote convenience and b missing .cwd fixture retained. One W5 name327 to328;four attachments/exact c W4 pending. SDK convenience/native HTTP upgrade/durable domain source/physical close refusal remain open. W6 groups60/provider10 unchanged;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ links, runs: captures.map(x => x.run_id), selected_w5_green_names: 328 }));
