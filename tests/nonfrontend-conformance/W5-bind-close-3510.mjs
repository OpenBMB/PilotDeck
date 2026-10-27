import assert from 'node:assert/strict';
import { readFileSync, existsSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const d = statfsSync(artifacts); assert.ok(d.bavail * d.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function replace(f, a, b) { patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, value) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const root = join(artifacts, 'r3300-native-close-3500-a'), receipt = join(root, 'receipt.json'), before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
assert.equal(r.exit_code, 0); assert.deepEqual(r.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(r.drift, []);
for (const f of c.files) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))), f);
assert.ok(read(r.artifact).split('\n').includes(r.passing[0]));
const report = 'reviews/native-close-refusal-3510.md'; r.receipt = receipt; r.review_report = report; r.independent_disposition = 'AUTHOR_CHARACTERIZATION_PENDING_NONAUTHOR_REVIEW';
replace(receipt, before, JSON.stringify(r, null, 2)); append(join(base, 'runs.jsonl'), [r]);
const entry = { id: 'W5-3510-NATIVE-CLOSE', status: r.independent_disposition, report, run_id: r.run_id, receipt, candidate: r.candidate, artifact: r.artifact,
  counts: r.counts, files: c.files.length, assertion: r.passing[0].replace(/^ok \d+ - /, ''), focused_type_diagnostics: 0, focused_type_sources: 1362,
  selected_w5_green_names: 334, bounded_w6_groups: 60, new_green_names: 1, whole_clause_pass: false, independent_acceptance: false };
add(join(base, 'reviews/native-close-refusal-3510.jsonl'), JSON.stringify(entry));
add(join(base, report), `# W5 Native Close Refusal Physical Boundary3510

3500 a1/1 exit0,fail/cancel/skip0,drift0;focused strict sole-root noEmit0/1362. One named assertion has two distinct resource outcomes and moves selected W5 author coverage333 to334. W6 groups60/provider10 unchanged. No new production edit or finding. Uses authored3490 fallback API,so independently accepted=false and nonauthor W4 review required.

Original standalone native apply reaches real SessionRouter/AgentHandle via a controlled successful turn facade. Original AgentHandle onDispose owns an actual open filesystem descriptor. Variant1 throws the exact original close error before closing that descriptor;variant2 closes the descriptor then throws the same error. Original Router.close/AgentFactory/Handle refuse in both variants. DiscoveryFire advisory close catch preserves successful apply result;new fallback.stop settles original run/event work. No model/tool business execution or full AgentSession resource graph is claimed.

In both variants,handle is dispose_failed,router cached session count0,local override gone and native discovery lock absent. Router retains rejected close promise and refuses getOrCreate for the exact original session with original aggregate error,no second factory/close call. Variant1 descriptor.stat succeeds until explicit test-owner finally closes it;variant2 descriptor.stat fails EBADF. Thus apply success/provider drain alone cannot establish physical resource reclamation,while native failed owner fencing is positively demonstrated. Test finally closes its original descriptor and settles Router shutdown,no leaked owned resource.

0705 immediate injected close and1430 held-close tests remain valid at their exact scopes. This adds actual native close consumer and observable OS descriptor evidence,not a guarantee that refusal always leaks or always releases. AgentSessionRuntimeBundle source independently allSettled-disposes storage/scope/projections then aggregates failure;arbitrary provider physical outcome remains owner-specific. No forced release,retry or production repair authorized for these cross-owner resources.

Remaining is concrete:W4 owner may certify physical resources only for its exact native storage/model/scope providers with their failure contracts. Do not equate dispose_failed with physically active or disposed. Multi-file terminal atomicity is already contradicted by0705/1420 partial commits;distributed writers need declared owner/contract before any whole persistence guarantee. Existing facts are not N/A or whole-clause pass. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
add(join(root, 'typecheck-3510.json'), JSON.stringify({ diagnostics: 0, sources: 1362, root: c.tests[0], profile: 'Workspace strict/noEmit sole root;70138 terminal exit0' }, null, 2));
let links = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before);
  if (!['always-on/LIFE/BEHAVIOR', 'always-on/UNI-08/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.native_close_refusal_3510 = { evidence: entry, original_remaining_preserved: row.remaining }; replace(clauses, before, JSON.stringify(row)); links++;
} assert.equal(links, 2);
const defects = join(base, 'defects.jsonl'), oldDefect = read(defects).trimEnd().split('\n').find(l => JSON.parse(l).id === 'W5-CR-15'), defect = JSON.parse(oldDefect);
defect.original_author_status = defect.status; defect.status = 'AUTHOR_FIXED_PENDING_NONAUTHOR_REVIEW'; defect.owner = 'W5 unique Cron owner;Coordinator20:16';
defect.production_repair = true; defect.repair_report = 'reviews/authorized-repairs-3490.md'; defect.original_first_red_preserved = true; defect.independent_acceptance = false;
replace(defects, oldDefect, JSON.stringify(defect));
append(join(base, 'coordination-requests.jsonl'), [{ request_id: entry.id, status: 'STABLE_CHARACTERIZATION_READY_FOR_W4', ...entry,
  request: 'Review native failed-close fencing and physical descriptor distinction;W5 fallback author cannot independently accept own source. Full native provider resource certification remains W4 owner-specific.', cross_chat_message_sent: false }]);
append(join(base, 'changes.jsonl'), [{ ...entry, production: [] }]);
const update = 'Checkpoint3510:3500 native fallback/Router/Handle refusal1/1/types0/1362 adds real descriptor observation. Both dispose_failed outcomes fence same-session reacquisition;descriptor can remain open or already be closed. Local override/lock/event drain complete but physical release not inferred. Characterization pending nonauthor W4 review,one W5 name333 to334,W6 groups60/provider10. CR15 status now author-fixed pending review;original red retained.624 prior runs/531 clauses/141 prior coordination rows;all goal requirements not complete,ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 * 1024 }));
console.log(JSON.stringify({ links, selected_w5_green_names: 334, independent_acceptance: false }));
