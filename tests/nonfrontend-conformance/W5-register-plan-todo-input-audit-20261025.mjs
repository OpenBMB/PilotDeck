import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 953); assert.equal(rows('coordination-requests.jsonl').length, 441);
const receipts = ['a', 'b', 'c'].map(suffix => join(artifacts, 'r3300-plan-todo-queued-input-20261025-' + suffix, 'receipt.json'));
const runs = receipts.map(json), types = json(join(artifacts, 'r3300-plan-todo-queued-input-20261025-c/focused-types-3810.json'));
assert.equal(types.diagnostics, 0); assert.equal(types.sources, 1337);
for (const [index, run] of runs.entries()) {
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0); assert.deepEqual(run.drift, []);
  assert.deepEqual(run.counts, { tests: 1, pass: index === 2 ? 1 : 0, fail: index === 2 ? 0 : 1, cancelled: 0, skipped: 0 });
}
const report = 'reviews/plan-todo-queued-input-20261025.md';
const clauses = rows('clauses.jsonl'), index = rows('reviews/remaining-disposition-3720.jsonl');
const defects = rows('defects.jsonl');
const mappings = [
  'workflow-core-disposition-3860', 'workflow-boundaries-3890', 'goal-disposition-3980', 'plan-todo-disposition-4110',
  'task-disposition-4200', 'sop-disposition-4280', 'plugins-disposition-4300', 'skills-disposition-4320',
].flatMap(name => rows('reviews/' + name + '.jsonl').map(item => ({ ...item, mapping_file: 'reviews/' + name + '.jsonl' })));
mappings.push({ ...json(join(base, 'reviews/support-disposition-4330.json')), mapping_file: 'reviews/support-disposition-4330.json' });
const nonautomation = index.filter(item => !/^(cron|always-on)\//.test(item.parent_id));
assert.equal(nonautomation.length, 139); assert.equal(mappings.length, 139);
const supplements = [
  { parents: ['plugins/ACTIVATION', 'plugins/LIFE', 'plugins/PROJECTION', 'plugins/UNI-06', 'skills/ACTIVATION', 'skills/LIFE'],
    reports: ['plugin-generation-scope-mapping-20261025', 'w6-extension-reload-scope-independent-20261025'] },
  { domains: ['workflow'], reports: ['workflow-surface-received-3980', 'authorized-workflow-output-3920'] },
  { domains: ['task'], reports: ['owned-command-repairs-4253', 'remaining-successor-20261025'] },
  { domains: ['plan-todo'], reports: ['owned-command-repairs-4253', 'plan-todo-queued-input-20261025'] },
  { domains: ['support-product'], reports: ['support-doc-semantics-4460', 'profile-owner-semantics-3950'] },
];
const audit = nonautomation.map(parent => {
  const prior = mappings.filter(item => item.parent_id === parent.parent_id); assert.equal(prior.length, 1, parent.parent_id);
  const item = prior[0], exact = clauses.filter(row => row.clause_id === parent.parent_id);
  assert.equal(exact.length, 3); assert.equal(item.exact_requirements.length, 3);
  for (const r of item.exact_requirements) assert.equal(exact.find(x => x.subrequirement_id === r.id)?.requirement, r.requirement, r.id);
  const supplemental_reports = supplements.filter(s => s.parents?.includes(parent.parent_id) || s.domains?.includes(parent.parent_id.split('/')[0]))
    .flatMap(s => s.reports.map(name => 'reviews/' + name + (name === 'workflow-surface-received-3980' ? '.json'
      : name === 'profile-owner-semantics-3950' ? '.jsonl' : '.md')));
  const associatedDefects = defects.filter(d => {
    const prefix = ({ task: 'W5-TASK-', 'plan-todo': 'W5-PT-', workflow: 'W5-WF-', plugins: 'W5-PL-', skills: 'W5-SK-' })[parent.parent_id.split('/')[0]];
    return prefix && d.id.startsWith(prefix);
  }).map(d => ({ id: d.id, current_root_status: d.status, root_status_not_promoted: true }));
  const references = [];
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (typeof value.artifact === 'string' && value.artifact.startsWith('/')) {
      assert.ok(existsSync(value.artifact), value.artifact);
      references.push({ artifact: value.artifact, run_id: value.run_id ?? value.source_run ?? null });
    }
    for (const v of Object.values(value)) if (v && typeof v === 'object') visit(v);
  }
  visit(item.evidence); visit(item.supplement); visit(item.behavioral_receipts);
  return { parent_id: parent.parent_id, exact_requirements: exact.map(row => ({ id: row.subrequirement_id, requirement: row.requirement })),
    prior_mapping: item.mapping_file, bounded_coverage: item.bounded_coverage,
    preserved_remaining: item.remaining_requirement, historical_residual_groups_preserved: parent.residual_group_ids,
    existing_artifact_references: [...new Map(references.map(r => [JSON.stringify(r), r])).values()],
    supplemental_reports, associated_defects: associatedDefects,
    disposition: 'EXACT_TEXT_AND_EXISTING_BOUNDED_EVIDENCE_CORRESPONDENCE_ONLY',
    source_status: 'Prior method-specific captured/current correspondence retained;not refreshed full dependency closure',
    whole_clause_pass: false, local_exhaustion_proven: false };
});
assert.equal(new Set(audit.map(item => item.parent_id)).size, 139);
assert.equal(audit.reduce((n, item) => n + item.exact_requirements.length, 0), 417);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify({ status: 'AUTHOR_EXECUTED_NATIVE_QUEUED_CALLER_INPUT_CHARACTERIZATION', receipts,
  runs, types, fixture_failures: { a: 'Unstarted first-turn fails native active-turn validation;not production defect.',
    b: 'markPlanApproved resets todos;wrong retained-merge expectation. Also focused types2 in fixture writer shape/record field. Neither failure is production red.' },
  whole_clause_pass: false, new_canonical_defects: [], production_edits: [] }, null, 2));
add(join(base, report), `# W5 Native PlanTodo Queued Input\n\nFinal c1/1 strict0/1337. Actual native runtime serial queue held at borrowed writer forwarding to original native JSONL. Queued write receives caller todos/options;before execution caller changes todo id/content/status,turnId,merge,markdown,reason. Native write uses later values:merge retains original work and appends late completed item;event turn is later valid active seed-turn,metadata late. Live projection and cold native reconstruction match;three committed mutations produce three original observations. Separate merge=false control replaces all todos. No replay/provider or external effect.\n\nThis fills4110 explicitly unexecuted native input boundary. It is in-process caller mutation behind a controlled predecessor writer,not wire mutation,session authorization bypass or actual cross-turn injection. Intended input admission policy still needs owner disposition before canonical defect/repair. No production change,new canonical defect or self-independent acceptance.\n\nInitial a0/1 used unstarted first-turn and hit event_outside_turn before useful assertion. b0/1 corrected active turn but used plan approval as predecessor,which legitimately resets original todos;retained-merge expectation was invalid. b focused fixture diagnostics2(writer interface and RuntimeRecord field) retained. c uses original native write predecessor and typed writer proxy. All original captures/logs/receipts retained;only c is valid bounded behavior evidence.\n\nReceipts:${receipts.join(',')}.956 runs/444 coordination/73 raw defects/531 clauses;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.\n`);
for (const item of audit) for (const file of item.supplemental_reports) assert.ok(file === report || existsSync(join(base, file)), file);
add(join(base, 'reviews/nonautomation-exact-remainder-20261025.jsonl'), audit.map(item => JSON.stringify(item)).join('\n'));
add(join(base, 'reviews/nonautomation-exact-remainder-20261025.md'), `# W5 Nonautomation Exact Remainder Correspondence\n\n139 remaining nonautomation parents/417 exact texts match current531-clause ledger one-to-one. Combined with separate automation38/114,text correspondence covers177/531. Prior named bounded evidence paths still exist;historical method-specific source drift and remaining requirements are retained. This is an audit of text/evidence correspondence,not fresh execution or full current-source/whole-parent acceptance. Original67/1096 unchanged.\n\nTask21,Goal19,PlanTodo19,Workflow19,SOP20,Plugins20,Skills20,Support1. Current root defect statuses are recorded without silently replacing historical review status. Supplemental owned-command repairs replace neither original reds nor complete protocol/session approval. Workflow declaration R49 receipt is independently bounded;WF03 output repair has its separate pending review. Plugin scoped mapping confirms numeric generation/anonymous leases cannot fit project generationId or reconstruct still-bound session list.\n\nAudit found the explicit PlanTodo4110 input gap and executed only that missing native boundary(c1/1 strict0);caller objects are consumed after queue admission. Owner input policy remains distinct from proven mechanics. Existing plugin full-refresh/style publication interleavings,skills copy/partial-write recovery,and per-file support historical/embedded-language semantics remain locally executable work. They are not environmental blockers or local exhaustion. CR13/PL04 production repairs remain unauthorized. Durable domain source/retention/watermarks,full pre-factory graph,shared PlanTodo type authority,provider dual-failure and real peers remain specific owner/environment obligations.\n\nNo E04/E05 accounting,E01-E03/8/91 rerun,broad suite,external provider/channel,production/other-owner change or cross-chat send.956 runs/444 coordination/73 raw defects/531 clauses;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;local_exhaustion_proven=false.\n`);
append('runs.jsonl', runs.map((run, i) => ({ ...run, receipt: receipts[i], focused_types: i === 2 ? types : undefined,
  evidence_classification: i === 2 ? 'BOUNDED_CHARACTERIZATION' : 'EXCLUDED_FIXTURE_FAILURE_RETAINED', review_report: report })));
append('coordination-requests.jsonl', runs.map((run, i) => ({ request_id: run.run_id, report, receipt: receipts[i],
  status: i === 2 ? 'AUTHOR_NATIVE_QUEUED_INPUT_AND_EXACT_REMAINDER_READY' : 'EXCLUDED_FIXTURE_FAILURE_RETAINED',
  exact_audit: 'reviews/nonautomation-exact-remainder-20261025.jsonl', whole_clause_pass: false, cross_chat_message_sent: false })));
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['plan-todo/CALL/BOUNDARY', 'plan-todo/CODE/BOUNDARY', 'plan-todo/UNI-03/BOUNDARY'].includes(row.subrequirement_id)) continue;
  assert.equal(row.plan_todo_queued_input_20261025, undefined); links++;
  row.plan_todo_queued_input_20261025 = { report, receipt: receipts[2], status: 'AUTHOR_NATIVE_QUEUED_INPUT_CHARACTERIZATION',
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 nonautomation139/417 exact text/evidence correspondence audited;with automation38/114 covers177/531 text only.PlanTodo native queued caller values consumed c1/1 strict0,a/b fixture failures retained.956 runs/444 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
