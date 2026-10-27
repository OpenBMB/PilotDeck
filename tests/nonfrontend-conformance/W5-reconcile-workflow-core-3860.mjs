import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = file => readFileSync(file, 'utf8'), rows = file => read(file).trimEnd().split('\n').map(JSON.parse);
const clauses = rows(join(base, 'clauses.jsonl')), index = rows(join(base, 'reviews/remaining-disposition-3720.jsonl'));
const currentMethods = '["start", "getSnapshot", "cancel", "dispose", "pause", "resume"]', oldMethods = '["start", "getSnapshot", "cancel", "dispose"]';
function member(source, name) {
  const ast = ts.createSourceFile('WorkflowRun.ts', source, ts.ScriptTarget.Latest, true);
  const cls = ast.statements.find(n => ts.isClassDeclaration(n) && n.name?.text === 'WorkflowRun'); assert.ok(cls);
  const method = cls.members.find(n => ts.isMethodDeclaration(n) && n.name.getText(ast) === name); assert.ok(method);
  return { text: method.getText(ast), start: method.getStart(ast), end: method.end };
}
const closureComparisons = [];
for (const name of ['r0503-local-n', 'r0503-local-ai', 'r0503-local-ak', 'r0503-workflow-observer-a',
  'r0503-workflow-dispose-refusal-c', 'r0503-workflow-dispose-regression-a']) {
  const root = join(artifacts, name), manifest = JSON.parse(read(join(root, 'candidate.json')));
  const comparisons = manifest.files.filter(f => f.startsWith('src/workflow/')).map(file => {
    const captured = read(join(root, file)), current = read(join(cwd, file));
    if (file !== 'src/workflow/runtime/WorkflowRun.ts') { assert.equal(current, captured); return { file, exact_equal: true }; }
    let normalized = current.replace(currentMethods, oldMethods);
    const capturedDispose = member(captured, 'dispose'), currentDispose = member(normalized, 'dispose');
    const disposeChanged = capturedDispose.text !== currentDispose.text;
    if (disposeChanged) normalized = normalized.slice(0, currentDispose.start) + capturedDispose.text + normalized.slice(currentDispose.end);
    assert.equal(normalized, captured);
    return { file, exact_equal: false, differences: ['Authorized3810 provided-method declaration extension', ...(disposeChanged ? ['WF02 disposal drain repair2240;use later refusal-c and regression-a for current disposal'] : [])],
      all_other_executable_members_equal: true };
  });
  closureComparisons.push({ candidate: root, comparisons });
}
const spec = {
  MAN: { fields: ['continuation_0503', 'plan_workflow_manifest_1930', 'authorized_surface_repair_3830'],
    covered: 'Caller-selected composeWorkflow creates one WorkflowRun and thin run/control projections. Structural provided six methods now explicit3810;borrowed store create/append/read and adapter execute checked before durable create.1930 missing dependency cases prove no append/effect;old four-method positive assertion is historical.',
    residual: 'W4 review3810 pending;full pre-factory graph validation is shared assembly owner scope. Current per-instance record is built during run construction;no global Workflow registry/config selection is invented.',
    anchors: [['src/workflow/runtime/WorkflowComposition.ts', 'export async function composeWorkflow'], ['src/workflow/runtime/WorkflowRun.ts', 'this.moduleAssembly = domainModuleAssembly']] },
  CALL: { fields: ['continuation_0503', 'workflow_dispose_refusal_1570', 'known_defect_repair_2240'],
    covered: 'Named native JSONL create/restore/start/pause/resume/getSnapshot/cancel/dispose/control calls,held step boundary,cold owner refusal,no settled replay,shared disposal and original cancellation persistence Error/undefined. Current twelve-run regression supplies start/cancel ordering,deadline,interruption and durable input controls.',
    residual: 'Injected execution adapter proves owner sequencing,not actual remote effect/cancellation. No automatic retry contract beyond no duplicate admitted step. All external execution adapters need their own receipt/unknown mapping.',
    anchors: [['src/workflow/runtime/WorkflowRun.ts', 'pause(): Promise<void>'], ['src/workflow/runtime/WorkflowRun.ts', 'resume(): Promise<void>'], ['src/workflow/runtime/WorkflowControl.ts', 'return this.run.resume();']] },
  LIFE: { fields: ['continuation_0503', 'workflow_dispose_refusal_1570', 'known_defect_repair_2240'],
    covered: 'Synchronous disposed fence,cached dispose promise,abort then wait original execution/start even if cancel persistence refuses. Original run/definition/input survive cold restore;interrupted step/run become unknown without reexecution. Borrowed EventStore/adapter do not gain disposal ownership.',
    residual: 'Observer promises intentionally advisory and not drained1940;physical adapter cleanup/replacement and external disconnect must be declared by injecting owner. No new external provider or ambient hot replacement contract exists here.',
    anchors: [['src/workflow/runtime/WorkflowRun.ts', 'this.disposed = true;'], ['src/workflow/runtime/WorkflowRun.ts', 'await settle(() => this.execution);'], ['src/workflow/runtime/WorkflowRun.ts', 'private async recoverInterruptedExecution()']] },
  ENTITY: { fields: ['domain_exact_reuse_1650', 'historical_cases_1660'],
    covered: 'Run/owner/step IDs and contiguous per-run event sequence originate in native store;wrong append/restore owner refuses.0503 native run produces five original shared records;settled restore/query performs no effect or re-emission. Historical store tests precisely cover duplicate create,independent sequences,malformed JSON/gap/unknown event refusal.',
    residual: 'Workflow RuntimeRecord copy omits durable event sequence/revision/receipt and operation/attempt linkage. Caller-supplied RuntimeObservation defines authorized correlation;no default durable Workflow entity source/retention/cold completeness contract demonstrated. Shared source/query owner must map coverage and gaps;process-local sink cannot certify durable history.',
    anchors: [['src/workflow/runtime/WorkflowRun.ts', 'private notify(event: WorkflowEvent)'], ['src/workflow/storage/JsonlWorkflowEventStore.ts', 'function validateSequence(']] },
  PERSIST: { fields: ['continuation_0503', 'historical_cases_1660', 'workflow_observer_1940', 'known_defect_repair_2240'],
    covered: 'Append awaits original EventStore before notify;observer receives structured clone. Native JSONL owner/sequence validation,reopen,settled restore/no effect,paused resume remaining step only. Observer mutation/Error/undefined after disposal leaves durable bytes and snapshots stable. WF01 admitted input and WF02 refused cancellation drain repairs retained separately.',
    residual: 'WorkflowEvent has no persistence format-version/migration chain or durable query watermark contract. Per-instance serialization explicitly excludes distributed lease;no power-loss/fsync or multi-instance concurrency certification. Missing version/migration profile remains domain contract work,not waived by definition.version or contiguous sequence.',
    anchors: [['src/workflow/runtime/WorkflowRun.ts', 'const committed = await this.options.eventStore.append({'], ['src/workflow/runtime/WorkflowRun.ts', 'this.notify(committed);'], ['src/workflow/storage/JsonlWorkflowEventStore.ts', 'Cross-process coordination']] },
  CONF: { fields: ['continuation_0503'],
    covered: 'Actual public library composition uses caller-owned injected native JSONL store and adapter;control forwards to same admitted run. WF01 bound input repair and current declaration extend this exact supported library profile. No Gateway Workflow config selector is implied by this clause.',
    residual: 'Any application/module-wire execution profile,external adapter lifecycle,full assembly graph and shared durable query require actual injecting owner evidence. Existing caller-selected library path is valid evidence for that path only;remaining target contract fields are not all proven.',
    anchors: [['src/workflow/runtime/WorkflowComposition.ts', 'return { run: handle, control: new WorkflowControl(handle) };'], ['src/workflow/protocol/types.ts', 'Caller-held live handle;']] },
};
function references(value, out = []) {
  if (!value || typeof value !== 'object') return out;
  if (value.run_id && value.artifact) out.push({ run_id: value.run_id, artifact: value.artifact, assertions: value.assertions ?? value.passing ?? [] });
  if (value.source_run && value.original && value.assertions) out.push({ run_id: value.source_run, artifact: value.original, assertions: value.assertions, historical_run_status: value.original_summary });
  for (const v of Object.values(value)) if (v && typeof v === 'object') references(v, out);
  return out;
}
const regressionRoot = join(artifacts, 'r0503-workflow-dispose-regression-a'), regression = JSON.parse(read(join(regressionRoot, 'receipt.json')));
assert.equal(regression.exit_code, 0); assert.ok(regression.summary.includes('# pass 12'));
for (const line of regression.passing) assert.ok(read(regression.artifact).split('\n').includes(line));
const output = Object.entries(spec).map(([key, value]) => {
  const parentId = 'workflow/' + key, parent = index.find(r => r.parent_id === parentId), behavior = clauses.find(r => r.subrequirement_id === parentId + '/BEHAVIOR'); assert.ok(parent && behavior);
  const evidence = value.fields.map(field => { assert.ok(behavior[field], parentId + '/' + field);
    const refs = references(behavior[field]);
    for (const r of refs) { assert.ok(existsSync(r.artifact)); for (const name of r.assertions) if (typeof name === 'string') assert.ok(read(r.artifact).includes(name), name); }
    return { clause_field: field, references: refs, source: behavior[field].report ?? 'Original clause field retained' };
  });
  evidence.push({ clause_field: 'current_WF02_regression_reused', references: [{ run_id: regression.run_id, artifact: regression.artifact, assertions: regression.passing }], source: 'reviews/known-defect-repair-2240.md' });
  const anchors = value.anchors.map(([path, text]) => { const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0); return { path, line: line + 1, text }; });
  return { id: 'W5-3860-' + parentId, parent_id: parentId, exact_requirements: parent.subrequirements.map(r => ({ id: r.id, requirement: r.requirement })),
    bounded_coverage: value.covered, remaining_requirement: value.residual, source_anchors: anchors, evidence,
    source_correspondence: closureComparisons, historical_findings: 'WF01 original independent bounded repair remains accepted;WF02 use2240 later refusal/regression and independent R36 receipt from prior ledger,not stale initial OPEN text.',
    profile: 'Native local files,controlled adapter,captured prior tests;no rerun/no whole runtime closure acceptance',
    windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false };
});
const historical = join(artifacts, 'r1660-historical-cases-a');
for (const file of ['src/workflow/storage/JsonlWorkflowEventStore.ts', 'src/workflow/storage/InMemoryWorkflowEventStore.ts', 'tests/workflow/jsonl-workflow-event-store.spec.ts']) assert.ok(readFileSync(join(historical, file)).equals(readFileSync(join(cwd, file))), file);
let patch = '*** Begin Patch\n';
function replace(file, a, b) { assert.ok(read(file).includes(a)); patch += '*** Update File: ' + file + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/workflow-core-disposition-3860.jsonl'), output.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/workflow-core-disposition-3860.md'), `# W5 Workflow Core Requirement Reconciliation3860

Six original MAN/CALL/LIFE/ENTITY/PERSIST/CONF parents and18 exact requirement texts now map to concrete source anchors,named existing assertions and precise remaining work. No new behavior run. Together with3770 automation core,this is18 of177 parents reconciled at this detail;159 others not exhausted.

Source correspondence is explicit for six historical candidates. All captured Workflow files match current except known WorkflowRun changes:3810 provided-method extension and,for older0503/1940 candidates,WF02 disposal repair2240. AST extracts the original/current dispose member;substituting only that known member and method literal restores exact source equality. This does not promote old disposal evidence to current. Later refusal-c and regression-a have only the declaration change;their original two refusal assertions and twelve named regression controls supply current disposal behavior. Current declaration test3810 and strict0/208 remain separate,W4 pending. Old1930 four-method positive assertion is historical;dependency-negative assertions retain their specific scope.

Caller-selected composeWorkflow and WorkflowControl are actual public library paths. Existing0533 native JSONL consumer proves same run/control,pause at boundary,resume,one shared disposal,settled cold restore without effect. No Gateway registry/config selection is invented. Store tests from original failing91-run are reused only at four named passing assertions;both store sources/test remain byte-equal. Original86pass/2fail/3cancelled is retained,no synthetic green91.

Remaining contract gaps are concrete:WorkflowEvent lacks persistent format-version/migration chain;definition.version is not storage format. Native store explicitly serializes per instance without distributed lease. Shared RuntimeRecord lacks durable event sequence/revision/receipt and operation/attempt linkage;no default durable Workflow source/retention/completeness mapping is proven. Current observation is a copy after append,and observer async promises are intentionally not drained1940. Injecting execution owner retains actual remote effect/cancellation/physical cleanup obligations;full pre-factory graph is shared assembly scope. These requirements cannot close through local JSONL,logs or a successful disposal return.

Historical WF01 admitted-input repair stays separately bounded;WF02 refused cancellation drain uses later repair evidence. Windows USER_EXCLUDED_NOT_TESTED. No whole clause/parent acceptance,no provider send,no production change in3860.651 unique runs/531 clauses unchanged;goal ACTIVE with159 parent reconciliations and specific local missing assertions still to inspect.
`);
const file = join(base, 'reviews/remaining-disposition-3720.jsonl');
for (const before of read(file).trimEnd().split('\n')) { const row = JSON.parse(before), item = output.find(r => r.parent_id === row.parent_id); if (!item) continue;
  row.workflow_core_3860 = { report: 'reviews/workflow-core-disposition-3860.md', structured: 'reviews/workflow-core-disposition-3860.jsonl',
    coverage: item.bounded_coverage, remaining: item.remaining_requirement, whole_clause_pass: false }; replace(file, before, JSON.stringify(row)); }
append(join(base, 'changes.jsonl'), [{ id: 'W5-3860-WORKFLOW-CONVERGENCE', production: [], new_runs: [], parents: 6, exact_requirements: 18,
  report: 'reviews/workflow-core-disposition-3860.md', source_candidates_reconciled: 6, whole_clause_pass: false }]);
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ parents: 6, requirements: 18, anchors: output.reduce((n, r) => n + r.source_anchors.length, 0), new_runs: 0 }));
