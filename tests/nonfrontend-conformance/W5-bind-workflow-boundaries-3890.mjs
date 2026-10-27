import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const clauses = rows(join(base, 'clauses.jsonl')), index = rows(join(base, 'reviews/remaining-disposition-3720.jsonl'));
const runs = rows(join(base, 'runs.jsonl')); assert.equal(runs.length, 651);
const root = join(artifacts, 'r3300-workflow-output-boundary-3880-red');
const receipt = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
assert.equal(receipt.exit_code, 1); assert.deepEqual(receipt.counts, { tests: 1, pass: 0, fail: 1, cancelled: 0, skipped: 0 });
assert.deepEqual(receipt.drift, []); assert.equal(types.diagnostics, 0);
assert.ok(read(receipt.artifact).includes('Completed live state must retain the originally committed output'));
for (const file of JSON.parse(read(receipt.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const source = read(join(cwd, 'src/workflow/runtime/WorkflowRun.ts'));
const outputAnchors = ['stepState.output = result.output;', 'output: structuredClone(output)', 'step.output = structuredClone(event.output);'].map(text => {
  const line = source.split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0); return { path: 'src/workflow/runtime/WorkflowRun.ts', line: line + 1, text };
});
const defect = { id: 'W5-WF-03', canonical_id: 'W5-WF-03', status: 'AUTHOR_REPRODUCED_OPEN_PENDING_INDEPENDENT_REVIEW',
  before: 'Adapter retains its completed output object;mutation after completed/dispose changes live snapshot but native JSONL cold restore keeps original output.',
  after: 'No production repair authorized or made. Original 3880 red preserved.',
  evidence: { ...receipt, focused_types: types, source_anchors: outputAnchors },
  authority: 'module-entity-contract.zh.md UNI-03/UNI-07;Workflow moduleAssembly state declares projection of committed EventStore events',
  proven: 'Cold restored snapshot equals original pre-mutation snapshot;one adapter call;original durable bytes/mtime unchanged;only live completed snapshot changes.',
  minimum_repair: 'Workflow owner should detach adapter result at admission and use that admitted value consistently for live step state and durable append;independent W4 review required. No automatic retry or external effect.',
  limits: 'Native JSONL,one local run,controlled adapter;no wire/physical release/multiwriter acceptance. Definition references are a separate unexecuted boundary.',
  report: 'reviews/workflow-boundaries-3890.md', whole_clause_pass: false };
const specs = {
  TYPES: [['domain_exact_reuse_1650', 'plan_workflow_source_1950', 'authorized_surface_repair_3830'],
    'Domain run/control/EventStore/adapter types are the public library source;3810 adds pause/resume to host-structural-1 declaration. Current strict3880 sole-root dependency check is0/208.',
    'No declared Workflow Module-v2/Gateway/ACP wire mapping/version negotiation. definition.version is caller metadata,not persistence format-version. W4 declaration review pending.',
    ['src/workflow/protocol/types.ts', 'export type WorkflowExecutionAdapter = {']],
  PROJECTION: [['continuation_0503', 'domain_shared_sink_1970'],
    '1970 executes native Workflow/Goal/PlanTodo/Task into one sink:11 original live records with exact identities and one trace;fresh cold sink explicitly lacks old Workflow records while durable snapshots restore without replay.',
    'Shared sink is memory/process_local;producerSequence is not durable Workflow event sequence. No durable Workflow entity history/source watermark or retention completeness.3880 live output can diverge from committed facts.',
    ['src/workflow/runtime/WorkflowRun.ts', 'private notify(event: WorkflowEvent)']],
  RUNTIME: [['domain_exact_reuse_1650'],
    'composeWorkflow returns original run/control;run owns start/cancel/execution/eventTail/abort and awaits EventStore before advisory notify.3860 later WF02 regression supplies original execution drain.',
    'No ambient Context/Transcript/Request ownership is assigned by this library. External execution adapter owns actual effects;3880 shows result-alias state authority leak.',
    ['src/workflow/runtime/WorkflowRun.ts', 'private eventTail: Promise<void>']],
  EXT: [['historical_cases_1660', 'workflow_observer_1940'],
    'Injected EventStore/adapter are borrowed;eventObserver receives committed clone and its throw/reject/undefined does not rewrite durable facts. Caller run owns cancellation/deadline/disposal.',
    'Observer async completion is advisory1940,not drained. Required adapter disconnect/physical release/replacement needs injecting owner profile.3880 output alias remains open.',
    ['src/workflow/protocol/types.ts', 'export type WorkflowEventObserver']],
  CODE: [['plan_workflow_source_1950'],
    'Scoped source shows per-run async gates,EventStore append before copied advisory notify,one delegated control handle.3860 supersedes1950 stale WF02 disposal analysis with2240 later original regression.',
    'No full style/build signoff;3880 concrete alias defect pending. readonly TypeScript declarations do not establish runtime object isolation.',
    ['src/workflow/runtime/WorkflowRun.ts', 'private executionContext(): WorkflowExecutionContext']],
  'UNI-01': [['domain_exact_reuse_1650'],
    'Caller operation owns WorkflowRun;EventStore owns sequenced facts;adapter owns effect;RuntimeObservation maps committed facts and observer cannot confirm a business effect.',
    'Execution adapter physical authority remains explicit injecting owner duty;3880 shows output alias bypassing declared state source.',
    ['src/workflow/runtime/WorkflowComposition.ts', 'export async function composeWorkflow']],
  'UNI-02': [['domain_shared_sink_1970'],
    'Concrete1970 shared sink has Workflow run/step plus other native entity records;one trace and producer ordering,without duplicate cold Workflow emits.',
    'notify mapping omits durable sequence/revision/operation/attempt receipts. Current live chain cannot certify durable cross-domain history.',
    ['src/workflow/runtime/WorkflowRun.ts', 'entity: { type: event.stepId']],
  'UNI-03': [['historical_cases_1660', 'workflow_observer_1940', 'domain_exact_reuse_1650'],
    'One EventStore append path and eventTail;observer receives clone after commit. Native settled restore never reexecutes adapter.',
    '3880 adapter retained output mutates completed live projection outside EventStore append. No repair/self-acceptance;distributed lease not promised by native store.',
    ['src/workflow/runtime/WorkflowRun.ts', 'stepState.output = result.output;']],
  'UNI-04': [['domain_exact_reuse_1650', 'authorized_surface_repair_3830'],
    'Actual caller-selected composeWorkflow creates one run and forwards controls;store/adapter structural dependency checks occur before durable create. Six-method declaration3810 now explicit.',
    'No invented Gateway selector. Global dependency graph validation is shared assembly owner scope;W4 declaration review pending.',
    ['src/workflow/runtime/WorkflowComposition.ts', 'return { run: handle, control: new WorkflowControl(handle) };']],
  'UNI-05': [['domain_exact_reuse_1650', 'historical_cases_1660'],
    'Native runId/ownerId/step IDs and contiguous per-run sequence are authoritative;duplicate create/wrong owner/malformed JSON/noncontiguous/unknown event refusal have named historical passing cases.',
    'Cross-process event forwarding/parent operation/attempt/revision receipt mapping is not established. Native schema has no format-version chain;definition.version is separate.',
    ['src/workflow/storage/JsonlWorkflowEventStore.ts', 'function validateSequence(']],
  'UNI-06': [['domain_shared_sink_1970', 'domain_exact_reuse_1650'],
    'Original store restore and control query share run facts without effects.1970 memory source explicitly returns unavailable for cold Workflow history and preserves original durable files.',
    'No default durable Workflow entity source or SDK/CLI compatibility history receipt.3880 live/cold snapshots disagree after adapter mutation.',
    ['src/workflow/runtime/WorkflowRun.ts', 'const events = await options.eventStore.read(options.runId);']],
  'UNI-07': [['domain_exact_reuse_1650', 'known_defect_repair_2240'],
    'Run-local eventTail/promises/abort and admitted definition/input;interrupted running effects become unknown. Current WF02 drain evidence comes from later refusal-c/regression-a,as reconciled3860.',
    '3880 live result retains adapter-owned mutable object;definition reference in executionContext is an additional unexecuted boundary. Multiwriter lease and physical adapter cleanup remain separate.',
    ['src/workflow/runtime/WorkflowRun.ts', 'workflow: this.definition,']],
  'UNI-08': [['domain_shared_sink_1970', 'domain_exact_reuse_1650'],
    'Named1970 real native four-domain shared-sink/query/cold no-replay proof exists;1650 real composition/control forwarding and3860 native refusal/regression evidence retained.',
    'No complete wire/full integration/current whole closure;3880 is an actual new red and cannot count as repaired/green. Cold durable history and external physical effects remain open.',
    ['src/workflow/runtime/WorkflowRun.ts', 'this.notify(committed);']],
};
function references(value, out = []) {
  if (!value || typeof value !== 'object') return out;
  if (value.run_id && value.artifact) out.push({ run_id: value.run_id, artifact: value.artifact, assertions: value.assertions ?? value.passing ?? [] });
  if (value.source_run && value.original && value.assertions) out.push({ run_id: value.source_run, artifact: value.original, assertions: value.assertions, original_summary: value.original_summary });
  for (const v of Object.values(value)) if (v && typeof v === 'object') references(v, out);
  return out;
}
const sinkRoot = join(artifacts, 'r0503-domain-shared-sink-d');
const captured = read(join(sinkRoot, 'src/workflow/runtime/WorkflowRun.ts'));
function dispose(s) {
  const ast = ts.createSourceFile('WorkflowRun.ts', s, ts.ScriptTarget.Latest, true);
  const cls = ast.statements.find(n => ts.isClassDeclaration(n) && n.name?.text === 'WorkflowRun');
  const m = cls.members.find(n => ts.isMethodDeclaration(n) && n.name.getText(ast) === 'dispose');
  return { text: m.getText(ast), start: m.getStart(ast), end: m.end };
}
let normalized = source.replace('["start", "getSnapshot", "cancel", "dispose", "pause", "resume"]', '["start", "getSnapshot", "cancel", "dispose"]');
const previous = dispose(captured), current = dispose(normalized);
normalized = normalized.slice(0, current.start) + previous.text + normalized.slice(current.end);
assert.equal(normalized, captured);
const sinkCorrespondence = { candidate: sinkRoot, path: 'src/workflow/runtime/WorkflowRun.ts',
  differences_only: ['3810 provided methods declaration', '2240 WF02 dispose repair'],
  interpretation: 'Selected Workflow append/notify/restore/getSnapshot members equal;1970 is historical four-domain integration,not current equality of other domain dependencies or current disposal acceptance.' };
const output = Object.entries(specs).map(([key, [fields, covered, remaining, [path, text]]]) => {
  const parentId = 'workflow/' + key, parent = index.find(r => r.parent_id === parentId), behavior = clauses.find(r => r.subrequirement_id === parentId + '/BEHAVIOR'); assert.ok(parent && behavior);
  const evidence = fields.map(field => {
    assert.ok(behavior[field], parentId + '/' + field); const refs = references(behavior[field]);
    for (const ref of refs) { assert.ok(existsSync(ref.artifact)); for (const name of ref.assertions) if (typeof name === 'string') assert.ok(read(ref.artifact).includes(name), name); }
    return { clause_field: field, references: refs };
  });
  const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0);
  return { id: 'W5-3890-' + parentId, parent_id: parentId, exact_requirements: parent.subrequirements.map(r => ({ id: r.id, requirement: r.requirement })),
    bounded_coverage: covered, remaining_requirement: remaining, evidence, source_anchors: [{ path, line: line + 1, text }],
    historical_correspondence: sinkCorrespondence, current_core_supplement: 'reviews/workflow-core-disposition-3860.jsonl',
    new_counterexample: defect.id, windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false };
});
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function replace(file, a, b) { assert.ok(read(file).includes(a)); patch += '*** Update File: ' + file + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, 'reviews/workflow-boundaries-3890.jsonl'), output.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/workflow-boundaries-3890.md'), `# W5 Workflow Boundaries3890

Thirteen remaining Workflow parents/39 exact requirement texts are now matched to specific named evidence,source anchors and remaining obligations. Together with3860 and3770,this is31 detailed parents,146 remain;no clause closure or local exhaustion is claimed.

New W5-WF-03:adapter execute returns an object retained in stepState.output without detaching it. After start completes and dispose returns,adapter mutation rewrites completed live snapshot. The native JSONL restored snapshot still equals the original output;one adapter call,unchanged durable bytes/mtime and no cold replay are checked before the final failing assertion.3880 original red0/1 is preserved with drift[];sole-root strict check0/208 is separate current-workspace evidence. Production source remains unchanged. Minimum owner repair is to admit a detached result once and use it for live state and committed event;independent review remains W4. Caller input repairWF01 does not close this output boundary. Definition references are a separate unexecuted boundary,not an extra finding.

1970 is reused rather than rerun:four native domains feed one original live sink,11 records/exact identities/one trace;fresh cold sink explicitly lacks old Workflow history. Current WorkflowRun matches that capture after substituting only the known WF02 dispose repair and3810 declaration extension. Selected append/notify/restore/getSnapshot behavior is unchanged;no current-equal claim is made for other domain dependencies or old disposal.3860 later refusal/regression supplies current drain evidence.1950 old WF02/four-method notes remain historical,superseded only by2240/3810 in their exact scopes.

Remaining boundaries stay explicit:format-version/migration chain,missing durable Workflow source/watermark/receipt linkage,full assembly graph,external execution/physical cleanup and constrained-platform profiles. host-structural-1 is not Module-v2/Gateway/ACP wire negotiation. Memory producer sequence does not replace durable event sequence. Observer copies remain advisory and intentionally do not drain async work. Windows USER_EXCLUDED_NOT_TESTED;no provider/channel sends,production edits,global finding recount or broad suite rerun.
`);
append(join(base, 'runs.jsonl'), { ...receipt, receipt: join(root, 'receipt.json'), focused_types: types, review_report: defect.report, independent_disposition: 'AUTHOR_REPRODUCED_OPEN_NOT_REPAIR' });
append(join(base, 'defects.jsonl'), defect);
append(join(base, 'coordination-requests.jsonl'), { request_id: 'W5-3890-WF03-OUTPUT-ALIAS', target_owner: 'W5 Workflow;W4 independent reviewer', status: 'OPEN_AUTHOR_RED_NO_PRODUCTION_REPAIR_AUTHORIZATION', defect: defect.id, report: defect.report,
  next_action: defect.minimum_repair, cross_chat_message_sent: false, whole_clause_pass: false });
for (const before of read(join(base, 'reviews/remaining-disposition-3720.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before), item = output.find(r => r.parent_id === row.parent_id);
  if (item) row.workflow_boundaries_3890 = { report: defect.report, structured: 'reviews/workflow-boundaries-3890.jsonl', coverage: item.bounded_coverage, remaining: item.remaining_requirement, whole_clause_pass: false };
  if (row.parent_id.startsWith('workflow/') && ['PERSIST', 'ENTITY', 'CALL', 'LIFE'].includes(row.parent_id.split('/')[1])) row.output_alias_3890 = { defect: defect.id, report: defect.report, status: defect.status, whole_clause_pass: false };
  if (item || row.output_alias_3890) replace(join(base, 'reviews/remaining-disposition-3720.jsonl'), before, JSON.stringify(row));
}
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!/^workflow\/(PERSIST|RUNTIME|PROJECTION|UNI-03|UNI-06|UNI-07|UNI-08)\/BEHAVIOR$/.test(row.subrequirement_id)) continue;
  row.output_alias_3890 = { defect: defect.id, report: defect.report, run_id: receipt.run_id, artifact: receipt.artifact, status: defect.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
append(join(base, 'changes.jsonl'), { id: 'W5-3890-WORKFLOW-BOUNDARIES', production: [], new_runs: [receipt.run_id], parents: 13, exact_requirements: 39,
  detail_reconciled_parents: 31, parents_remaining: 146, w5_runs: 652, selected_w5_green_names: 345, bounded_w6_repair_groups: 63,
  new_author_red: defect.id, report: defect.report, whole_clause_pass: false });
const update = 'Checkpoint3890:Workflow remaining13 parents/39 texts mapped to concrete1970/1950/1650 evidence and current anchors;31 detailed/146 remain. New WF03 output-alias red0/1,drift[],strict0/208:completed live snapshot changes after adapter mutation while cold JSONL result/bytes/mtime remain original,no replay. No production repair;W4 local queue.652 unique runs/531 clauses/169 queue,345 green W5 names/63 repairedW6 groups/provider10 unchanged. Goal ACTIVE.';
for (const [name, header] of [['status.md', '# W5 Remediation Status'], ['handoff.md', '# W5 Remediation Handoff']]) replace(join(base, name), header, header + '\n\n' + update);
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ parents: output.length, exact_requirements: 39, runs: 652, new_red: defect.id, production: [] }));
