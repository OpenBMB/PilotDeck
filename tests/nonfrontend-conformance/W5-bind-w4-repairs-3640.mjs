import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), source = join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/authorized-repairs-review-2046.json');
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'), review = JSON.parse(read(source));
assert.equal(review.verdict, 'INDEPENDENTLY_VERIFIED_BOUNDED'); assert.deepEqual(review.blocking_findings, []); assert.equal(review.results.length, 8);
let compared = 0; const captures = [];
for (const r of review.results) {
  assert.equal(r.exit_code, 0); assert.equal(r.counts.fail, 0); assert.equal(r.counts.cancelled, 0); assert.equal(r.counts.skipped, 0);
  assert.deepEqual(r.captured_drift, []);
  const original = JSON.parse(read(join(r.author_root, 'candidate.json')));
  for (const file of original.files) { assert.ok(readFileSync(join(r.author_root, file)).equals(readFileSync(join(r.snapshot, file))), r.id + ':' + file); compared++; }
  const log = read(r.log).split('\n');
  for (const anchor of r.passing_anchors) assert.equal(log[anchor.line - 1], anchor.text);
  for (const [name, value] of Object.entries(r.counts)) assert.ok(log.includes('# ' + name + ' ' + value));
  captures.push({ id: r.id, author_run: r.author_run, snapshot: r.snapshot, log: r.log, counts: r.counts,
    exact_author_files_compared: original.files.length, passing: r.passing, current_drift: r.final_current_drift,
    disposition: 'INDEPENDENTLY_VERIFIED_BOUNDED' });
}
for (const h of review.original_history) {
  assert.equal(statSync(h.log).size, h.bytes); assert.equal(statSync(h.log).mtimeMs, h.mtime_ms);
  const receipt = JSON.parse(read(h.receipt)); assert.equal(receipt.exit_code, h.exit_code); assert.deepEqual(receipt.counts, h.counts);
}
let patch = '*** Begin Patch\n';
function replace(f, a, b) { assert.ok(read(f).includes(a)); patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, v) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + v.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const entry = { id: 'W5-3640-W4-R46', source, status: review.verdict, captures, compared_files: compared,
  original_history: review.original_history, production_repairs_reviewed: true, full_manifest_accepted: false, full_physical_resource_release_accepted: false,
  w6_consumer_owner_accepted_by_w4: false, new_w5_names: 0, new_w6_groups: 0, new_behavior_runs_by_w5: 0, whole_clause_pass: false };
add(join(base, 'reviews/w4-authorized-repairs-3640.jsonl'), JSON.stringify(entry));
add(join(base, 'reviews/w4-authorized-repairs-3640.md'), `# W5 Receipt Of W4 R46 Independent Review3640

Consumed exact W4 authorized-repairs-review-2046.md/json,Coordinator20:46 dispatch. No new W5 behavior run or coverage increment. Eight separate bounded W4 results verified through all frozen author manifest files (${compared} entries),raw TAP exact line anchors/counts and seven original-history receipt/log size+mtime checks. Source comparisons use bytes,no checksums. Original3320a/b,3340,3420,3470a and3440a/b retained.

Independent production portions:3470 Cron repair2/2,3480 native provider3/3,unchanged3340 repaired1/1,exact0715 control1/1. W4 additional probe1/1 proves three pre-stop admissions all joined despite reverse completion,original Error/false ordered rejections and cached stop refusal. These are exact captured native provider/Cron portions;all whole manifests and whole lifecycle/persistence clauses remain false.

Separately3440 wire1/1 and3500 physical-close characterization1/1 accepted bounded.713 only unchanged3320b original submit/close/event bodies2/2 is composite supplement,W4 explicitly does not accept W6 consumer owner. W5's frozen713 seven cases and717 distinct generation supplement retain their own independent opinions;no new W6 group.

Supersedes historical3490/3440/3500 W4-pending labels for these captures only. Current R46 production/native-close captured drifts empty;3440 five historical dependency differences and713 unused test drift retained in structured result. Later3570 authorization,3590 observer refusal,3600 actual application shutdown and3620 event refusal remain independently pending.2540/2570 actual-provider review is not included. No current full dependency closure,full native physical cleanup,whole query or global1096 acceptance. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
const defects = join(base, 'defects.jsonl');
for (const id of ['W5-CR-15', 'W5-AO-22']) {
  const before = read(defects).trimEnd().split('\n').find(line => JSON.parse(line).id === id); assert.ok(before, id);
  const row = JSON.parse(before); row.w4_r46_3640 = { report: 'reviews/w4-authorized-repairs-3640.md', source,
    disposition: 'INDEPENDENTLY_VERIFIED_BOUNDED', provider_portion_accepted: true, w6_consumer_review: id === 'W5-AO-22' ? 'W5-3550 seven;W5-3580 native717 supplement' : undefined,
    original_first_red_preserved: true, whole_clause_pass: false };
  if (id === 'W5-CR-15') { row.status = 'INDEPENDENTLY_VERIFIED_BOUNDED'; row.independent_acceptance = true; }
  replace(defects, before, JSON.stringify(row));
}
let links = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before);
  if (!row.authorized_repair_3490 && !row.entity_wire_pagination_3450 && !row.native_close_refusal_3510) continue;
  row.w4_authorized_repairs_3640 = { evidence: entry, original_remaining_preserved: row.remaining }; replace(clauses, before, JSON.stringify(row)); links++;
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: entry.id, status: entry.status, report: 'reviews/w4-authorized-repairs-3640.md',
  resolves_captured_requests: review.requests, production_repairs_reviewed: true, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: entry.id, production: [], new_behavior_runs: 0, selected_w5_green_names: 339, bounded_w6_groups: 61, whole_clause_pass: false }]);
const update = 'Checkpoint3640:W4 R46 exact eight independent runs consumed by raw TAP/all author captured bytes and original seven history checks.3490 Cron/provider repair portions,3440 wire and3500 close characterization now independently bounded accepted;W4 extra three-operation falsy-error drain1/1 and713 unchanged originals2/2 separate. No W5 rerun/new counts. Later3570/3590/3600/3620 and2540/2570 remain pending;full manifest/physical/global acceptance false.637 runs/531 clauses/154 queue rows,W5 names339/W6 groups61/provider10;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
const handoff = join(base, 'reviews/remaining-handoff-3360.md'), lines = read(handoff).split('\n');
for (const prefix of ['This section supersedes', 'W4 R45 acceptance covers']) {
  const line = lines.find(line => line.startsWith(prefix)); assert.ok(line);
  replace(handoff, line, prefix === 'This section supersedes'
    ? 'This section supersedes stale historical pending labels. No production change in this continuation. Coordinator20:16 authorized repairs completed3490 now have W4 R46 bounded provider/Cron acceptance3640;original reds retained. W6 consumer713 accepted3550 and native717 supplement3580;ACP704 five originals accepted3580. No cross-chat sends or goal mutation.'
    : 'W4 R45 covers3300/3380/3420;R46 now separately accepts3490 repair portions,3440 wire and3500 characterization at exact frozen scopes. Full manifest completeness/physical resource certification remain false. Later3570/3590/3600/3620 and2540/2570 actual providers are not included;do not inherit acceptance.');
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ captures: captures.length, compared, links, new_runs: 0 }));
