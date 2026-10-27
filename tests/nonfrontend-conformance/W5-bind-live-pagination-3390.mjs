import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const d = statfsSync(artifacts); assert.ok(d.bavail * d.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function add(f, v) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + v.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function replace(f, a, b) { patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const runs = [], captures = [], report = 'reviews/cron-live-pagination-3390.md';
const ledger = join(base, 'runs.jsonl'), existing = read(ledger).trimEnd().split('\n').map(JSON.parse);
for (const suffix of ['a', 'b']) {
  const root = join(artifacts, 'r3300-live-pagination-3380-' + suffix), receipt = join(root, 'receipt.json');
  const before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
  assert.ok(!existing.some(x => x.run_id === r.run_id)); assert.deepEqual(r.drift, []);
  assert.equal(r.exit_code, suffix === 'b' ? 0 : 1); assert.equal(r.counts.pass, suffix === 'b' ? 1 : 0);
  if (suffix === 'a') assert.ok(read(r.artifact).includes('assert.ok(authorizations >= 7)'));
  else assert.ok(read(r.artifact).split('\n').includes(r.passing[0]));
  for (const f of c.files.filter(f => !f.startsWith('tests/'))) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))), f);
  r.review_report = report; r.receipt = receipt; r.independent_disposition = suffix === 'b' ? 'AUTHOR_EXECUTED_BOUNDED' : 'PRESERVED_FIXTURE_EXPECTATION_FAILURE';
  replace(receipt, before, JSON.stringify(r, null, 2)); runs.push(r);
  captures.push({ run_id: r.run_id, receipt, candidate: r.candidate, artifact: r.artifact, counts: r.counts, files: c.files.length,
    test_equal_current: readFileSync(join(root, c.tests[0])).equals(readFileSync(join(cwd, c.tests[0]))), current_source_drift: [] });
}
append(ledger, runs);
const entry = { id: 'W5-3390-LIVE-PAGINATION', status: 'AUTHOR_EXECUTED_BOUNDED', report, captures,
  test: 'tests/nonfrontend-conformance/W5-cron-live-pagination-3380.spec.ts', assertion: runs[1].passing[0].replace(/^ok \d+ - /, ''),
  focused_type_diagnostics: 0, focused_type_sources: 1355,
  clauses: ['cron/UNI-06/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/UNI-08/BEHAVIOR'],
  selected_w5_green_names: 326, bounded_w6_groups: 60, new_green_names: 1, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
add(join(base, 'reviews/cron-live-pagination-3390.jsonl'), JSON.stringify(entry));
add(join(base, report), `# W5 Native Cron Live Query Pagination3390

AUTHOR_EXECUTED_BOUNDED3380 b1/1 exit0,fail/cancel/skip0,drift0;workspace sole-root strict noEmit0/1355. One new selected W5 name325 to326,W6 groups60/provider sends10 unchanged. Original a0/1 is a fixture authorization-count mistake after all domain/query assertions;only >=7 becomes exact6 in b. Both sources/TAP/receipts retained,no product red inferred from a.

Native CronRuntime creates and updates one future task through original native task store and emits cron.task RuntimeRecords into an explicitly shared RuntimeEntityStore(capacity4). No scheduler or turn is started. Original createEntityQuery uses a controlled host authorizer/resolver with that original sink.source;this is shared production query-layer evidence,not full Gateway/SDK/wire transport. Existing2890 supplies exact Gateway producer/foreign-scope/cold memory proof without rerun.

First page limit1 selects original revision0 with memory/process_local and memory_history_process_local. Second page selects revision1. A later native revision3 is appended after the original anchor revision2;replaying the same second cursor returns the same projected page and next third page ends at original revision2,excluding revision3. Public event IDs match original sink order. Changed limit with old cursor refuses ENTITY_CURSOR_UNAVAILABLE. Every one of six calls authorizes before resolving/reading. Native task bytes/mtime and sink records remain unchanged by these reads,no submit/abort effect.

Another native update exceeds capacity4 and evicts the first source record referenced by the old cursor. Query returns memory/incomplete,empty records,memory_cursor_history_lost plus buffer_overflow. It preserves original native task bytes/mtime. Thus eviction is an explicit query gap,not an empty complete history or repair write. All native runtime resources stop in finally.

Source review corrects a stale blanket absence claim:current EntityTracking.source and composition/entityQuery already implement anchored live cursors and query scope/limit binding;createLocalGateway installs that source beside native session/runtime trace/model stats sources. Native session transcript source supports its own entity families,not cron.task/cron.run/always-on.phase durable domain history. This test does not turn separate Cron control list history into a durable shared entity source. Contract document target/incomplete historical implementation wording must be reconciled by its owner,not rewritten as a new implementation guarantee here.

Remaining:full Gateway/SDK wire cursor propagation,AO producer pagination,source cross-process restart/key lifetime,all-source watermark consistency,durable domain entity query completeness,actor authorization policy and general retention SLA.2890 already proves foreign project/session isolation and cold unavailable for its exact profile.3340 history ordering red remains unrelated to live observation pagination. Whole clause/current full closure false;Windows USER_EXCLUDED_NOT_TESTED. W4 exact new b candidate pending,goal ACTIVE.
`);
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const r = JSON.parse(before); if (!entry.clauses.includes(r.subrequirement_id)) continue;
  r.cron_live_pagination_3390 = { evidence: entry, original_remaining_preserved: r.remaining, whole_clause_pass: false }; replace(clauses, before, JSON.stringify(r)); count++; }
assert.equal(count, 3);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: entry.id, status: 'STABLE_CANDIDATE_READY_FOR_W4', report,
  receipt: captures[1].receipt, candidate: captures[1].candidate, artifact: captures[1].artifact, selected_assertions: 1,
  limits: 'Native Cron producer/shared live source/original query layer;controlled authorizer,no Gateway/wire or durable domain source', cross_chat_message_sent: false }]);
append(join(base, 'changes.jsonl'), [{ id: entry.id, production: [], report, new_green_names: 1, selected_w5_green_names: 326,
  bounded_w6_groups: 60, original_historical_first_red_assertions: 41, original_historical_findings: 31,
  continuation_boundary_counterexamples: 3, continuation_new_findings: 2, whole_clause_pass: false }]);
add(join(artifacts, 'r3300-live-pagination-3380-b/typecheck-3390.json'), JSON.stringify({ diagnostics: 0, sources: 1355, root: entry.test, profile: 'Workspace strict/noEmit sole root;frozen behavior separate' }, null, 2));
const update = 'Checkpoint3390:3380 native Cron producer/shared live source/original query layer b1/1/types0/1355. Anchored repeat pages exclude later native revision,changed-limit cursor refuses,eviction reports memory_cursor_history_lost+buffer_overflow,no task/sink write or turn. a final authorization-count fixture retained. One W5 name325 to326,W6 groups60/provider10 unchanged;three attachments,new exact b W4 pending beside3300. Source shows live cursor exists;durable Cron/AO entity source/full Gateway transport remains unproved. Reds3330/3350 retained,goal ACTIVE.';
for (const n of ['status.md', 'handoff.md']) { const f = join(base, n), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
const handoff = join(base, 'reviews/remaining-handoff-3360.md'), heading = read(handoff).split('\n')[0];
replace(handoff, heading, heading + '\n\nUpdate3390:326 W5 names/60 W6 groups. New W4 pending3380 b exact root /Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-live-pagination-3380-b,report reviews/cron-live-pagination-3390.md,1/1/types0/1355. Current live query cursor/anchor exists and is now minimally executed;older blanket cursor-absent wording is historical,full wire/durable domain query remains open.3370 maps18 public control links to existing independent named chains without rerun.3300 still W4 pending;AO22/AO10 standalone/CR15 owner requests unchanged.');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
console.log(JSON.stringify({ run: runs[1].run_id, links: count, selected_w5_green_names: 326 }));
