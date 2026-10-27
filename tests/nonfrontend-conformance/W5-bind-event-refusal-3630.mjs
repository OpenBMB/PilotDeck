import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-fallback-event-refusal-3620-a';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function replace(f, a, b) { assert.ok(read(f).includes(a)); patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, v) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + v.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const receipt = join(root, 'receipt.json'), before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
const existing = read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse); assert.equal(existing.length, 636); assert.ok(!existing.some(x => x.run_id === r.run_id));
assert.equal(r.exit_code, 0); assert.deepEqual(r.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(r.drift, []);
for (const f of c.files) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))), f);
assert.ok(read(r.artifact).split('\n').includes(r.passing[0]));
r.receipt = receipt; r.review_report = 'reviews/fallback-event-refusal-3630.md'; r.independent_disposition = 'AUTHOR_EXECUTED_BOUNDARY_CHARACTERIZATION_PENDING_REVIEW';
replace(receipt, before, JSON.stringify(r, null, 2)); append(join(base, 'runs.jsonl'), [r]);
const entry = { id: 'W5-3630-FALLBACK-EVENT-REFUSAL', evidence: r, focused_type_diagnostics: 0, focused_type_sources: 1363,
  new_w5_names: 1, selected_w5_green_names: 339, bounded_w6_groups: 61, provider_sends: 10, new_product_findings: 0,
  refused_event_persisted: false, business_retry: false, drain_equals_durable_receipt: false, independent_acceptance: false, whole_clause_pass: false };
add(join(base, 'reviews/fallback-event-refusal-3630.jsonl'), JSON.stringify(entry));
add(join(base, r.review_report), `# W5 Fallback Event Refusal3630

3620 exact1/1 exit0,fail/cancel/skip0,drift0;strict sole-root noEmit0/1363. One assertion executes Error and undefined original rejection variants. W5 selected names338 to339,W6 independent groups61/provider sends10 unchanged. Characterization only,no new unconditional defect or production repair. W4 independent review pending because native provider3490 is W5-authored.

Original native fallback applies an existing cycle once through a controlled successful turn facade and original close. Selected eventStore.appendEvent holds apply_started then rejects exact reason;apply_completed delegates actual native append and is already durable. With started append still held,both original apply and cached stop are pending,while one submit/close completed,lock/override removed and native event read contains only apply_completed. Release refusal;DiscoveryFire's original catch logs/swallow retains successful apply and stop resolves. No retry,exactly two append attempts,one business submit and one close;cycle restored active.

Cold native event reader still contains only apply_completed. Same live observation source has one confirmed always-on.phase record and memory/process_local with memory_history_process_local;it does not gain downstream_failed from this separate native event-store refusal.3590's downstream observer error does explicitly mark that live sink incomplete,which is a different owner/channel. These cannot be collapsed into one completeness guarantee.

Result:stop/drain proves admitted append promises have settled,not that every intended event persisted. The current original API treats event append failure as logged advisory failure and has no per-append durable receipt in apply result or query page.3460 API promises waiting/no automatic retry,not successful append certification;this characterization does not invent rollback or business replay. If authority intends native event history completeness propagation,its owner must define the error/receipt/gap contract before a repair is assigned. Full persistence/query clauses remain open. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
add(join(root, 'typecheck-3630.json'), JSON.stringify({ diagnostics: 0, sources: 1363, session: '35299 terminal exit0' }, null, 2));
let links = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before);
  if (!['always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-03/BEHAVIOR', 'always-on/UNI-06/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.event_refusal_3630 = { evidence: entry, original_remaining_preserved: row.remaining }; replace(clauses, before, JSON.stringify(row)); links++;
} assert.equal(links, 4);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: entry.id, status: 'STABLE_CHARACTERIZATION_READY_FOR_W4_AND_CONTRACT_REVIEW', report: r.review_report, receipt,
  request: 'Review original native append-refusal boundary:drain settles but does not certify durable event append;determine whether intended completeness contract requires explicit event gap. No retry/rollback or production repair inferred.',
  independent_acceptance: false, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ ...entry, production: [] }]);
const update = 'Checkpoint3630:3620 native fallback held/refused apply_started append Error/undefined1/1/types0/1363;apply/stop wait settlement but still succeed,only original apply_completed persists,no retry. Live phase remains process_local,so event durability not certified by drain or observation. Characterization/no new unconditional finding,W4 pending.637 unique runs/531 clauses/153 queue rows;W5 names339/W6 groups61/provider10. Writer support-topology choice pending,goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ runs: 1, links, names: 339, groups: 61 }));
