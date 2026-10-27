import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const space = statfsSync(cwd); assert.ok(space.bavail * space.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'), rows = f => read(f).trimEnd().split('\n').map(JSON.parse);
let patch = '*** Begin Patch\n';
function replace(f, a, b) { assert.ok(read(f).includes(a)); patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, s) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + s.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, values) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
const ledger = rows(join(base, 'runs.jsonl')); assert.equal(ledger.length, 642);
const root = join(artifacts, 'r3300-native-flush-refusal-3730-a');
const receipt = join(root, 'receipt.json'), run = JSON.parse(read(receipt)), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.ok(!ledger.some(r => r.run_id === run.run_id));
for (const f of candidate.files) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))), f);
for (const line of run.passing) assert.ok(read(run.artifact).split('\n').includes(line));
for (const kind of ['Error', 'undefined']) assert.ok(read(run.artifact).includes('"rejection":"' + kind + '"'));
const entry = { id: 'W5-3740-NATIVE-FLUSH-REFUSAL', run_id: run.run_id, receipt, artifact: run.artifact, candidate: run.candidate,
  assertions: run.passing.map(p => p.replace(/^ok \d+ - /, '')), captured_files: candidate.files.length, current_drift: [],
  focused_types: { diagnostics: 0, sources: 1380, session: '6079 terminal exit0' },
  covered: 'Actual native Cron create and standalone AO apply emit successfully to downstream. Held original flush keeps flush promise pending without a premature gap;Error and undefined refusal then mark each original live query incomplete/downstream_failed. Confirmed records,native bytes/mtimes and original business outcomes remain stable;one submit/close,no retry/replay.',
  remaining: 'Controlled synchronous downstream emit/flush only;not async emit,durable backend,wire authentication,phase-event append receipt or full lifecycle acceptance. W4 independent review pending.',
  report: 'reviews/native-flush-refusal-3740.md', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
append(join(base, 'runs.jsonl'), [{ ...run, receipt, review_report: entry.report, independent_disposition: 'AUTHOR_BOUNDED_FLUSH_ONLY_EVIDENCE_PENDING_REVIEW' }]);
add(join(base, 'reviews/native-flush-refusal-3740.jsonl'), JSON.stringify(entry));
add(join(base, entry.report), `# W5 Native Flush-Only Refusal3740

3730 exact1/1 exit0,fail/cancel/skip0,execution drift0;all${candidate.files.length} captured inputs equal current at registration. Sole-root workspace strict noEmit0/1380(session6079 terminal exit0). One named scene has Error and undefined refusal variants. Single serial sparse runner,pre-run space23584641024 bytes above10GiB. No production change/provider send.

${entry.covered}

Before flush and while its original promise is held,each actual producer has one memory/process_local confirmed query record and no downstream_failed. Once refused flush settles,the same records remain confirmed but completeness becomes incomplete with downstream_failed and memory_history_process_local. Repeated query does not re-emit/reflush/submit. Native Cron task,AO cycle and both phase-event files retain bytes/mtime;cycle active,override/lock absent. Flush itself resolves under the original isolation policy;warnings retained.3590/R47 emit+flush refusal and3620 native append refusal are reused separately,this discriminator does not rerun those scenes.

${entry.remaining} Windows USER_EXCLUDED_NOT_TESTED. W5 selected names341 to342,W6 bounded groups61/provider10 unchanged;goal ACTIVE.
`);
add(join(root, 'typecheck-3740.json'), JSON.stringify(entry.focused_types, null, 2));

const sourcePath = 'src/workflow/runtime/WorkflowRun.ts', typePath = 'src/workflow/protocol/types.ts';
const source = ts.createSourceFile(sourcePath, read(join(cwd, sourcePath)), ts.ScriptTarget.Latest, true);
const types = ts.createSourceFile(typePath, read(join(cwd, typePath)), ts.ScriptTarget.Latest, true);
const cls = source.statements.find(n => ts.isClassDeclaration(n) && n.name?.text === 'WorkflowRun'); assert.ok(cls);
const handle = types.statements.find(n => ts.isTypeAliasDeclaration(n) && n.name.text === 'WorkflowRunHandle');
assert.ok(handle && ts.isTypeLiteralNode(handle.type));
const publicMethods = handle.type.members.filter(ts.isMethodSignature).map(n => n.name.getText(types));
let methodsNode;
function visit(n) {
  if (ts.isCallExpression(n) && n.expression.getText(source) === 'domainModuleAssembly') {
    const object = n.arguments[0]; assert.ok(object && ts.isObjectLiteralExpression(object));
    methodsNode = object.properties.find(n => ts.isPropertyAssignment(n) && n.name.getText(source) === 'methods')?.initializer;
  }
  ts.forEachChild(n, visit);
}
visit(cls); assert.ok(methodsNode && ts.isArrayLiteralExpression(methodsNode));
const declaredMethods = methodsNode.elements.map(n => { assert.ok(ts.isStringLiteral(n)); return n.text; });
const missing = publicMethods.filter(m => !declaredMethods.includes(m)); assert.deepEqual(missing, ['pause', 'resume']);
const anchors = [methodsNode, ...cls.members.filter(n => ts.isMethodDeclaration(n) && missing.includes(n.name.getText(source)))].map(n => ({
  path: sourcePath, line: source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1, text: n.getText(source).split('\n')[0] }));
const regressionRoot = join(artifacts, 'r0503-workflow-dispose-regression-a');
const regression = JSON.parse(read(join(regressionRoot, 'receipt.json'))), manifest = JSON.parse(read(regression.candidate));
assert.equal(regression.exit_code, 0);
const originalName = 'ok 4 - pause requested during a step stops at the step boundary and resumes';
assert.ok(read(regression.artifact).split('\n').includes(originalName));
const reusedFiles = manifest.files.filter(f => f.startsWith('src/workflow/'));
for (const f of reusedFiles) assert.ok(readFileSync(join(regressionRoot, f)).equals(readFileSync(join(cwd, f))), f);
const workflow = { id: 'W5-3740-WORKFLOW-MANIFEST-SURFACE', status: 'SOURCE_CONFIRMED_DECLARATION_GAP_PENDING_OWNER',
  public_methods: publicMethods, declared_methods: declaredMethods, omitted_public_methods: missing, anchors,
  authority: 'docs/architecture/module-entity-contract.zh.md:159-174',
  existing_behavior: { run_id: regression.run_id, artifact: regression.artifact, assertion: originalName, current_equal_workflow_files: reusedFiles },
  original1930_limit: 'Four declared methods verified only;current WorkflowRun differs from old1930 capture. Current-equal later regression proves selected pause/resume behavior,not whole manifest.',
  next_action: 'Unique native Workflow owner to reconcile provided structural Port declaration with actual public pause/resume. No production repair or newly invented remote endpoint in this continuation.',
  report: 'reviews/workflow-manifest-surface-3740.md', whole_clause_pass: false };
add(join(base, 'reviews/workflow-manifest-surface-3740.jsonl'), JSON.stringify(workflow));
add(join(base, workflow.report), `# W5 Workflow Manifest Surface3740

Current AST reconciliation,not a new behavior run. WorkflowRunHandle publicly declares getSnapshot/start/pause/resume/cancel/dispose. WorkflowRun constructor74 still passes only start/getSnapshot/cancel/dispose to domainModuleAssembly;helper maps those exact methods into provides. Class172/178 implements pause/resume;WorkflowComposition26/27 and WorkflowControl18/22 delegate those controls. Therefore pause/resume are actual public controls omitted from the structural provided-method declaration. This is a concrete declaration gap under authority159-174,not a claim that calls fail.

Reuse ${regression.run_id},exact '${originalName}',exit0;all${reusedFiles.length} captured src/workflow files equal current. No pause/resume rerun needed. Old1930 correctly bounded its four-method assertion and its WorkflowRun capture now differs;it cannot certify the complete current public surface. DomainModuleAssembly still supplies host-structural-1,not Module/Gateway/ACP wire endpoints.

${workflow.next_action} Original WF01 input repair and WF02/disposal history remain separate;no new unconditional business defect or acceptance. Independent owner/reviewer disposition pending. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
const cfile = join(base, 'clauses.jsonl'); let links = 0;
for (const before of read(cfile).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (['cron/PROJECTION/BEHAVIOR', 'cron/UNI-06/BEHAVIOR', 'cron/UNI-08/BEHAVIOR', 'always-on/PROJECTION/BEHAVIOR', 'always-on/UNI-06/BEHAVIOR', 'always-on/UNI-08/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.flush_only_3740 = { report: entry.report, run_id: entry.run_id, covered: entry.covered, remaining: entry.remaining, whole_clause_pass: false }; links++;
  } else if (['workflow/MAN/BEHAVIOR', 'workflow/TYPES/BEHAVIOR', 'workflow/UNI-04/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.manifest_surface_3740 = workflow; links++;
  } else continue;
  replace(cfile, before, JSON.stringify(row));
}
assert.equal(links, 9);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: entry.id, status: 'AUTHOR_BOUNDED_FLUSH_ONLY_EVIDENCE_PENDING_REVIEW',
  report: entry.report, receipt, cross_chat_message_sent: false, whole_clause_pass: false },
{ request_id: workflow.id, status: workflow.status, report: workflow.report, required_owner_action: workflow.next_action, cross_chat_message_sent: false, whole_clause_pass: false }]);
const dispositionFile = join(base, 'reviews/remaining-disposition-3720.jsonl'); let indexed = 0;
for (const before of read(dispositionFile).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (row.residual_group_ids.includes('AUTOMATION-FLUSH-ONLY')) {
    row.local_followup_3740 = { report: entry.report, status: 'EXECUTED_EXACT_AUTHOR_EVIDENCE_PENDING_INDEPENDENT_REVIEW', remaining: entry.remaining }; indexed++;
  } else if (row.residual_group_ids.includes('WORKFLOW-MANIFEST-SURFACE')) {
    row.local_followup_3740 = { report: workflow.report, status: workflow.status, next_action: workflow.next_action }; indexed++;
  } else continue;
  replace(dispositionFile, before, JSON.stringify(row));
}
append(join(base, 'changes.jsonl'), [{ id: 'W5-3740-CONVERGENCE', production: [], runs: [run.run_id],
  requirement_index: 'reviews/remaining-disposition-3720.jsonl', source_reconciliation: workflow.report,
  selected_w5_green_names: 342, bounded_w6_groups: 61, provider_sends: 10, whole_clause_pass: false }]);
const update = 'Checkpoint3740:177 assigned parents/531 exact requirement texts indexed3720 against original1096/67;no parent acceptance/local exhaustion claim.3730 flush-only native producer refusal1/1/types0/1380 fills explicit R47 discriminator;workflow public pause/resume versus four-method declaration source-confirmed and queued without rerun/production change.643 unique W5 runs/531 clauses/160 queue;W5 names342/W6 groups61/provider10.3700 and3730 independent review pending;durable-query/event-loss/writer/recovery/physical-release obligations remain. Goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ runs: 643, clauses: 531, queue: 160, links, indexed, selected_names: 342 }));
