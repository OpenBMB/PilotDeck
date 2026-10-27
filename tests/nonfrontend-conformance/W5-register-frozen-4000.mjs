import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows(join(base, 'runs.jsonl')).length, 663);
const specs = {
  'public-approval-773': { count: 3, request: 'W6-PUBLIC-APPROVAL-LIFETIME-REVIEW-775', status: 'ACCEPTED_EXACT_FROZEN_BOUNDED_RESOLVER_LIFETIME',
    covered: 'Actual PublicApprovalBridge with controlled authentication/resolver/owner callbacks. Held first same-scope resolver rejects exact original Error while independent second returns exact owner receipt once. Status/resume cancellation waits original resolver and admits no owner callback;exact signal/reason and authorization-derived identity retained.',
    remaining: 'Resolver callbacks and opaque receipt only;no locked SOP store,real authentication,HTTP acknowledgement,durable receipt or cancellation of already admitted business work. No caller-mutation-during-await scene or generic approval shutdown claim.',
    anchors: [['src/composition/publicApprovalBridge.ts', 'const session = await options.resolveSession'], ['src/composition/publicApprovalBridge.ts', 'signal?.throwIfAborted();']] },
  'cli-registry-778': { count: 2, request: 'W6-REGISTRY-RETRY-REVIEW-780', status: 'ACCEPTED_EXACT_FROZEN_BOUNDED_ROLLBACK_RETRY',
    covered: 'Actual Registry/resources/native LspService with controlled invalid LSP factory. Held failed-construction cleanup blocks another resolve/factory. Success releases reservation,explicit retry publishes one cached active generation;shared shutdown closes healthy LSP once. Failed cleanup retains reservation and exact primary/cleanup in cached shutdown AggregateError without cleanup replay.',
    remaining: 'Controlled LSP disposal,not physical server resources. No refresh overlap,all session/public-model generation leases,hidden partial-acquisition recovery or external provider lifecycle acceptance. Explicit retry follows confirmed cleanup;no automatic replay added.',
    anchors: [['src/cli/ProjectRuntimeRegistry.ts', 'if (this.failedBuildRollbacks.has(projectRoot))'], ['src/cli/ProjectRuntimeRegistry.ts', 'this.failedBuildRollbacks.set(projectRoot, rollback);']] },
};
const reviews = Object.entries(specs).map(([name, s]) => {
  const root = join(artifacts, 'r3990-' + name + '-a'), run = JSON.parse(read(join(root, 'receipt.json')));
  assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, s.count); assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, []);
  const manifest = JSON.parse(read(run.candidate));
  for (const f of manifest.files) { assert.ok(readFileSync(join(run.source, f)).equals(readFileSync(join(root, f)))); assert.ok(readFileSync(join(cwd, f)).equals(readFileSync(join(root, f)))); }
  for (const p of run.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
  const lines = read(run.artifact).split('\n');
  const tap = run.passing.map(text => { const line = lines.indexOf(text); assert.ok(line >= 0); return { line: line + 1, text }; });
  const anchors = s.anchors.map(([path, text]) => { const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0); return { path, line: line + 1, text }; });
  return { id: 'W5-4000-' + name, source_request: s.request, status: s.status, bounded_coverage: s.covered, remaining: s.remaining,
    source_anchors: anchors, tap_anchors: tap, run: { ...run, independent_disposition: s.status, receipt: join(root, 'receipt.json'), review_report: 'reviews/frozen-lifetimes-4000.md' },
    source_files_equal_at_review: manifest.files.length, author_types: 'Preserved provenance only;no W5 frozen typecheck', production_repair_group_increment: 0, whole_clause_pass: false };
});
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, value) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/frozen-lifetimes-4000.jsonl'), reviews.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/frozen-lifetimes-4000.md'), `# W5 Frozen Lifetime Reviews4000

Independent exact frozen773 passes3/3 and778 passes2/2 in separate serial W5-owned runners. All4/663 captured inputs equal author and current source respectively;14 author receipt/log/manifest/type/earlier fixture records retain bytes and original mtimes. Original expected errors and SQLite warning remain in778 log. Author774/779 type evidence is provenance only;W5 did not rerun types or a full suite.

773 accepts only PublicApprovalBridge resolver lifetime/independent same-scope request and preadmission cancellation. Exact original Error,caller AbortSignal reason,authenticated scope and controlled owner receipt are verified. No locked SOP authority,durable receipt,HTTP transport or already-admitted cancellation acceptance. Mutation of caller input during held resolver is not exercised.

778 accepts only construction rollback reservation and explicit retry after cleanup success/failure. Actual Registry/resources/native LspService are used;invalid factory cleanup is controlled. Successful cleanup permits one cached active generation;failure retains reservation and original primary+cleanup AggregateError through cached shutdown. No provider hidden-acquisition,physical cleanup,all generation leases or refresh overlap inference.

Both are bounded characterization evidence,no new production repairs;63 W6 repaired groups unchanged. W5 runs663+2=665,clauses531,parents177,queue178+2=180. Selected W5 names351/provider sends10 unchanged.76 detailed parents/101 remaining,goal ACTIVE. QQ/HTTP changing work not executed,no messages or other-owner writes.
`);
append(join(base, 'runs.jsonl'), reviews.map(r => r.run));
append(join(base, 'coordination-requests.jsonl'), reviews.map(r => ({ request_id: r.id, source_request: r.source_request, status: r.status,
  report: 'reviews/frozen-lifetimes-4000.md', cross_chat_message_sent: false, whole_clause_pass: false })));
append(join(base, 'changes.jsonl'), [{ id: 'W5-4000-FROZEN-LIFETIMES', production: [], new_runs: reviews.map(r => r.run.run_id),
  w5_runs: 665, selected_w5_green_names: 351, bounded_w6_repaired_groups: 63, provider_sends: 10, queue_rows: 180,
  report: 'reviews/frozen-lifetimes-4000.md', whole_clause_pass: false }]);
const update = 'Checkpoint4000:frozen PublicApproval7733/3 and Registry7782/2 independently accepted exact resolver/rollback scopes;4/663 author/current inputs equal,14 original preservation entries checked. No production repair/group increment or QQ/HTTP rerun.665 unique runs/531 clauses/180 queue,351 W5 names/63 repairedW6 groups/provider10;76 detailed/101 other parents remain,goal ACTIVE.';
for (const n of ['status.md', 'handoff.md']) { const file = join(base, n), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ runs: 665, reviewed: reviews.map(r => ({ id: r.id, status: r.status, counts: r.run.counts })), goal: 'ACTIVE' }));
