import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3750-acp-load-735-a';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8');
const receipt = join(root, 'receipt.json'), r = JSON.parse(read(receipt)), c = JSON.parse(read(r.candidate));
assert.equal(r.exit_code, 0); assert.deepEqual(r.counts, { tests: 7, pass: 7, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(r.drift, []);
for (const p of r.passing) assert.ok(read(r.artifact).split('\n').includes(p));
for (const f of c.files) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(c.source, f))), f);
for (const p of r.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
let patch = '*** Begin Patch\n';
function replace(f, a, b) { assert.ok(read(f).includes(a)); patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, s) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + s.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, values) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
const ledger = read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse); assert.equal(ledger.length, 643); assert.ok(!ledger.some(x => x.run_id === r.run_id));
const currentDrift = c.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(cwd, f)).equals(readFileSync(join(root, f))));
const entry = { ...r, receipt, independent_disposition: 'ACCEPTED_BOUNDED_FROZEN735_IDENTITY_AND_ADMISSION',
  current_drift_at_registration: currentDrift, captured_files: c.files.length, review_report: 'reviews/w6-acp-load-3760.md' };
append(join(base, 'runs.jsonl'), [entry]);
const review = { id: 'W5-3760-W6-ACP-LOAD', source_requests: ['W6-ACP-LOAD-IDENTITY-REVIEW-732', 'W6-ACP-LOAD-ADMISSION-REVIEW-738'],
  superseded_candidate: 'acp-load-identity-730', accepted_candidate: 'acp-load-admission-735', evidence: entry,
  new_bounded_w6_groups: 2, bounded_w6_groups: 63, selected_w5_green_names: 342, provider_sends: 10,
  repaired_scenes: ['Two identity mutation originals726', 'Two duplicate admission originals734'],
  characterization_only: 'Dispose-during-load original734 scene already passed before admission repair;not an additional repaired defect.',
  typecheck: 'W6 author7360/1338 is read-only provenance;W5 did not execute a typecheck for this frozen review. Original E-F2-load missing-usage diagnostic remains separate.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
add(join(base, 'reviews/w6-acp-load-3760.jsonl'), JSON.stringify(review));
add(join(base, entry.review_report), `# W5 Independent ACP Load3760

Frozen735 original seven selected load scenes independently7/7 exit0,fail/cancel/skip0,11 sparse inputs equal frozen source;registration current drift${JSON.stringify(currentDrift)}. Private W5 home/tmp/output,read-only borrowed dependencies,single runner,pre-run23582269440 bytes. Author735 receipt/log/manifest plus original726/734 receipts/logs retain exact bytes and mtimes. No original red rerun or mutation. Two newly bounded W6 repair groups61 to63;W5 names342/provider10 unchanged.

Source inspection confirms sessionId/cwd snapshot and parseServers copy before deferred owner entry,connection-local loadingSessions reservation before Promise work,and finally release. Two726 mutation scenes now preserve admitted saved/project/MCP identity and historical updates. Explicit later prompt uses admitted cwd;redirected identity refuses. Held delivery failure closes saved once and retains exact ordered delivery/cleanup causes under result_unknown,with no binding/submission or blind cleanup retry.

Two734 admission originals now refuse immediate and held-owner same-session overlap with SESSION_BUSY while an independent session loads. Owner rejection retains its exact Error and releases reservation for a later explicit retry;failed history/effects are not replayed. Already-passing734 disposal characterization is retained separately:cached disposal seals admission,waits original load and held rollback close(success/refusal),emits no history,retains nested original errors and closes once. Successful close settlement is not physical resource certification. Two unchanged E-F2-load controls retain saved-history-before-binding and delivery-failure refusal/no resubmission.

Accepted only exact frozen735 adapter/load scope requested by738,which explicitly supersedes732's730 candidate. Old704/723 opinions remain historical and are not promoted to this adapter revision;host720/3660 remains a separate closure. Controlled direct adapter/owner,no real editor,physical Session/MCP/tool/model effect,cross-connection ownership or current EOF scene acceptance. W6 author7360/1338 type receipt is context only;original E-F2-load missing-usage diagnostic remains and no W5 typecheck is claimed. Windows USER_EXCLUDED_NOT_TESTED. Full ACP/W6 clauses and goal remain unaccepted;goal ACTIVE.
`);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: review.id, status: entry.independent_disposition,
  report: entry.review_report, receipt, source_requests: review.source_requests, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: 'W5-3760-ACP-LOAD-REVIEW', production: [], runs: [r.run_id], bounded_w6_groups: 63,
  selected_w5_green_names: 342, provider_sends: 10, whole_clause_pass: false }]);
const update = 'Checkpoint3760:frozen735 ACP load identity/admission independently7/7;two repaired groups separately bounded(61 to63),original726/734 retained and disposal scene characterization only.11 inputs/frozen byte-equal,author receipts/logs/manifest+reds preserved;current EOF not accepted.644 unique W5 runs/531 clauses/161 queue,W5 names342/provider10.3720 requirement convergence continues;no production change or full acceptance;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ runs: 644, clauses: 531, queue: 161, bounded_w6_groups: 63, currentDrift }));
