import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = file => readFileSync(file, 'utf8'), rows = file => read(file).trimEnd().split('\n').map(JSON.parse);
let patch = '*** Begin Patch\n';
function replace(file, a, b) { assert.ok(read(file).includes(a)); patch += '*** Update File: ' + file + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
const names = ['r3300-support-command-3790-a', 'r3300-support-sop-path-3800-a', 'r3300-workflow-surface-3810-red',
  'r3300-workflow-surface-3810-a', 'r3820-acp-load-eof-740-a', 'r3820-http-body-isolation-745-a'];
const runs = names.map(name => { const root = join(artifacts, name), receipt = join(root, 'receipt.json'), r = JSON.parse(read(receipt));
  assert.deepEqual(r.drift, []); assert.equal(r.counts.tests, 1); assert.equal(r.counts.skipped, 0); assert.equal(r.counts.cancelled, 0);
  for (const line of [...r.passing, ...r.failing]) assert.ok(read(r.artifact).split('\n').includes(line));
  for (const p of r.preserved ?? []) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
  return { ...r, receipt, review_report: 'reviews/checkpoint-3830.md' };
});
assert.deepEqual(runs.map(r => r.exit_code), [1, 0, 1, 0, 0, 0]);
assert.ok(read(runs[0].artifact).includes('ENOTDIR')); assert.ok(read(runs[0].artifact).includes('0 !== 1'));
assert.ok(read(runs[2].artifact).includes("-   'pause'"));
const types = [0, 1, 3].map(i => JSON.parse(read(join(runs[i].cwd, 'focused-types-3810.json'))));
for (const result of types) assert.equal(result.diagnostics, 0);
const oldMethods = '["start", "getSnapshot", "cancel", "dispose"]';
const newMethods = '["start", "getSnapshot", "cancel", "dispose", "pause", "resume"]';
const workflowPath = 'src/workflow/runtime/WorkflowRun.ts', current = read(join(cwd, workflowPath));
assert.ok(current.includes(newMethods));
assert.equal(current.replace(newMethods, oldMethods), read(join(runs[2].cwd, workflowPath)));
const original = join(artifacts, 'r0503-workflow-dispose-regression-a');
const originalReceipt = JSON.parse(read(join(original, 'receipt.json'))), originalManifest = JSON.parse(read(originalReceipt.candidate));
const behaviorName = 'ok 4 - pause requested during a step stops at the step boundary and resumes';
assert.ok(read(originalReceipt.artifact).split('\n').includes(behaviorName));
const workflowFiles = originalManifest.files.filter(file => file.startsWith('src/workflow/'));
for (const file of workflowFiles) {
  const value = read(join(cwd, file));
  assert.equal(file === workflowPath ? value.replace(newMethods, oldMethods) : value, read(join(original, file)), file);
}
const ledger = rows(join(base, 'runs.jsonl')); assert.equal(ledger.length, 644);
for (const run of runs) assert.ok(!ledger.some(row => row.run_id === run.run_id));
for (const run of runs.slice(4)) {
  const manifest = JSON.parse(read(run.candidate));
  const drift = manifest.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))));
  assert.deepEqual(drift, []); run.current_drift_at_registration = drift;
  run.independent_disposition = 'ACCEPTED_EXACT_FROZEN_CHARACTERIZATION_ONLY';
}
append(join(base, 'runs.jsonl'), runs);
const workflow = { id: 'W5-3830-WORKFLOW-SURFACE-REPAIR', status: 'AUTHORIZED_BOUNDED_REPAIR_PENDING_W4',
  authorization: 'Coordinator21:46 delegation: WorkflowRun.ts unique W5;repair provided pause/resume only',
  production: [workflowPath], old_methods: JSON.parse(oldMethods), new_methods: JSON.parse(newMethods),
  old_gap: 'reviews/workflow-manifest-surface-3740.jsonl', red: runs[2].receipt, green: runs[3].receipt,
  focused_types: types[2], existing_behavior: { receipt: join(original, 'receipt.json'), artifact: originalReceipt.artifact, assertion: behaviorName,
    workflow_files: workflowFiles, comparison: 'All files equal except exact two-member declaration extension;executable behavior unchanged' },
  limit: 'host-structural-1 only;no wire endpoint or full graph acceptance. Historical1930 four-method assertion remains historical,not current complete-surface evidence.',
  whole_clause_pass: false };
const support = { id: 'W5-3830-SUPPORT-SEMANTICS', status: 'COMMAND_COUNTEREXAMPLE_AND_SOP_PATH_CHARACTERIZATION',
  command: { receipt: runs[0].receipt, focused_types: types[0], actual: 'Native example-compliance load produces zero commands;ENOTDIR on configured commands/audit-report.md',
    consumer: ['src/extension/plugins/loading/PluginLoader.ts:93', 'src/extension/plugins/loading/PluginCommandLoader.ts:84'],
    owner_action: 'Plugin loading owner reconcile configured file versus directory contract,or product example owner select supported directory. No repair authorized here.' },
  sop: { receipt: runs[1].receipt, focused_types: types[1], actual: 'Native parseModulesConfig resolves definitionsPath against pilotHome;export-composition resolves against profile directory. Explicit fixture loads approval read-only.',
    limit: 'Distinct entry path semantics;not automatic product/deployment defect. Other profile semantics remain local work.' }, whole_clause_pass: false };
const event = { id: 'W5-3830-NATIVE-EVENT-SEMANTICS', status: 'PROTOCOL_DECLARATION_AND_QUERY_GAP_IMPLEMENTATION_REQUIRED',
  authority: ['docs/architecture/module-entity-contract.zh.md:180-193', 'docs/architecture/module-entity-contract.zh.md:203',
    'docs/architecture/module-entity-contract.zh.md:221', 'docs/architecture/module-entity-contract.zh.md:313-316', 'docs/architecture/module-entity-contract.zh.md:342-346'],
  current: ['src/always-on/protocol/types.ts:169 defines phase payload without commit/advisory declaration,receipt or sequence',
    'src/always-on/runtime/AlwaysOnProjectStorageProvider.ts:58 labels append-only phase operation in durable storage family',
    'src/always-on/runtime/DiscoveryFire.ts:195 drains already-caught promises;253 catches original append refusal into diagnostic only',
    'src/always-on/runtime/DiscoveryFire.ts:1206 confirms live turn result independently of phase append',
    'src/always-on/storage/AlwaysOnEventStore.ts:15 returns bare events array without completeness/reasons;malformed lines skipped',
    'src/composition/entityQuery.ts:52 carries selected source completeness/reasons;default native Cron/AO durable entity source absent per3580'],
  evidence: ['reviews/fallback-event-refusal-3630.jsonl', 'reviews/w4-native-boundaries-receipt-3710.jsonl', 'reviews/automation-query-source-map-3580.md'],
  conclusion: 'Current operational behavior is best-effort advisory audit;authority does not establish these phase events as commit facts. Durable location or append-only name cannot supply missing semantic declaration. Both interpretations still leave a concrete obligation;logs do not close ENTITY/PERSIST.',
  advisory_path: { owner: 'W5 Always-On domain/storage owner plus shared RuntimeEntityStore/entity-query owner;coordinator resolves cross-owner contract',
    minimum: 'Declare advisory/no durable business receipt;retain each original append failure identity and source coverage;propagate incomplete/reason for affected history and shared query without changing confirmed business result or replaying side effects. Specify restart retention and absent-source semantics before durable query acceptance.' },
  commit_path: { owner: 'Always-On domain commit owner;shared query owner for projection mapping',
    minimum: 'If required commit fact is chosen,append must participate in declared commit barrier and expose original refusal/partial receipt;preserve already executed result and unknown semantics,no automatic resubmit;define ordered revision/watermark and source reconstruction.' },
  action: 'No production change authorized for event policy. Keep semantic choice and cross-owner mapping queued;3620 proves drain only,not durable receipt. Cross-process writer selection continues waiting for user.', whole_clause_pass: false };
const reviews = runs.slice(4).map((run, i) => ({ id: i ? 'W5-3830-W6-HTTP745' : 'W5-3830-W6-EOF740',
  source_request: i ? 'W6-HTTP-BODY-ISOLATION-REVIEW-747' : 'W6-ACP-LOAD-EOF-REVIEW-742',
  evidence: run, disposition: run.independent_disposition, new_production_repair_groups: 0,
  covered: i ? 'Native loopback held response bodies;cancelled mutation unknown/read-only no unknown;survivor correlation,retired signal,oneGET/twoPOST/no replay'
    : 'Actual stdio/adapter;EOF waits held history and rollback close success/refusal;cached stop/completed unknown retains original causes;one load/close,zero submit,no second history/load response',
  limit: i ? 'No remote commit,physical business drain,producer persistence,full factory graph;old26 reused by source correspondence only'
    : 'Controlled streams/owner;no physical editor/Session/MCP/business cleanup or cross-connection acceptance;739 fixture callback warning retained',
  typecheck: 'Author741/746 receipts are provenance only;no W5 frozen typecheck executed', whole_clause_pass: false }));
const objects = [workflow, support, event, ...reviews];
add(join(base, 'reviews/checkpoint-3830.jsonl'), objects.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/checkpoint-3830.md'), `# W5 Checkpoint3830

Six exact runs registered:3790 original command red0/1;3800 SOP path characterization1/1;3810 declaration red0/1 then green1/1;independent frozen740/745 each1/1. Execution drift0,all terminal. Strict sole-root current-workspace types:3790 0/${types[0].sources},3800 0/${types[1].sources},3810 0/${types[2].sources}. No build/shared dependency change. Pre-run space above10GiB.

Workflow repair authorized by coordinator21:46 changes only WorkflowRun.ts provided methods to append pause/resume while retaining the original four. Original3740 gap and3810 red remain. Reused exact0503 '${behaviorName}';all eight Workflow source files match except that literal declaration extension,so behavior is unchanged without a duplicate behavior run. New declaration test validates all six methods,borrowed dependencies,host version,immutable record and no execution. W4 local review requested;no wire endpoint.1930 old assertion remains historical.

3790 reproduces the example plugin's configured file being read as directory,ENOTDIR and zero commands. Product/Plugin loader owner must reconcile their supported input contract. Hook command itself was not run.3800 distinguishes native pilotHome-relative versus export profile-directory-relative SOP path,with explicit fixture read-only success;not deployment acceptance. Remaining support semantic files still require concrete consumer review;no E04/E05 accounting redo.

3620 contract conclusion:current code behaves as advisory audit,but neither payload nor Port explicitly chooses that semantic. Contract180-193 distinguishes required durable event commits from lossy observation;203/221/313-316/342-346 require failure/gap and receipt boundaries. DiscoveryFire catches append refusal;drain waits caught promises;live phase confirmation derives from Gateway turn,not phase commit. EventStore readEvents returns a bare array;default shared query has no durable AO source. Therefore logged refusal cannot close ENTITY/PERSIST. Advisory route needs explicit semantics and per-append source gap propagation while preserving business results;required-commit route needs a declared commit barrier and original failure/partial receipt without resubmission. Exact owners/paths/minimum work in JSONL. No event policy repair performed;cross-process topology still awaits user.

W6 nonauthor740/745 exact frozen reviews each1/1;all captured current files equal,complete relative runtime imports present,and author receipts/logs/manifests plus warning739/diagnostic744 retained by bytes/mtime. Both are characterization,zero new repaired-defect groups;63 repair groups remain. No rerun735/723. EOF close settlement is not physical release;HTTP cancellation is local transport,not remote commit/abort certification. Author types741/746 provenance only.

650 unique W5 runs;531 clauses/177 parents retained;selected W5 names344;provider sends10;global67/1096 unchanged,no parent acceptance. Windows USER_EXCLUDED_NOT_TESTED. Goal ACTIVE;remaining165 parent reconciliations and support semantics remain available local work.
`);
append(join(base, 'coordination-requests.jsonl'), objects.map(row => ({ request_id: row.id, status: row.status ?? row.disposition,
  report: 'reviews/checkpoint-3830.md', structured: 'reviews/checkpoint-3830.jsonl',
  required_owner_action: row === workflow ? 'W4 independently review exact3810 red/green declaration-only repair and reused0503 behavior' : row.action ?? row.limit ?? row.command?.owner_action,
  source_request: row.source_request, cross_chat_message_sent: false, whole_clause_pass: false })));
const clauseFile = join(base, 'clauses.jsonl'); let links = 0;
for (const before of read(clauseFile).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (['workflow/MAN/BEHAVIOR', 'workflow/TYPES/BEHAVIOR', 'workflow/UNI-04/BEHAVIOR'].includes(row.subrequirement_id)) row.authorized_surface_repair_3830 = workflow;
  else if (['always-on/CALL/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-06/BEHAVIOR', 'always-on/UNI-08/BEHAVIOR'].includes(row.subrequirement_id)) row.phase_semantics_3830 = event;
  else continue;
  replace(clauseFile, before, JSON.stringify(row)); links++;
}
const indexFile = join(base, 'reviews/remaining-disposition-3720.jsonl');
for (const before of read(indexFile).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (row.residual_group_ids.includes('WORKFLOW-MANIFEST-SURFACE')) row.local_followup_3830 = workflow;
  else if (row.residual_group_ids.includes('NATIVE-EVENT-LOSS')) row.local_followup_3830 = event;
  else continue;
  replace(indexFile, before, JSON.stringify(row));
}
append(join(base, 'changes.jsonl'), [{ id: 'W5-3830-CHECKPOINT', production: [workflowPath], authorization: workflow.authorization,
  runs: runs.map(r => r.run_id), w5_runs: 650, clauses: 531, selected_w5_green_names: 344, bounded_w6_repair_groups: 63,
  new_independent_characterizations: 2, provider_sends: 10, report: 'reviews/checkpoint-3830.md', whole_clause_pass: false }]);
const update = 'Checkpoint3830:authorized WorkflowRun declaration-only pause/resume repair red0/1->green1/1/types0/208,existing0503 behavior reused;W4 local review pending.3790 example command real red retained/types0/1335;3800 SOP path1/1/types0/1336.Independent frozenW6 EOF740/HTTP745 each1/1,characterization only,63 repaired groups unchanged.3620 semantic/receipt/query gap requirements and exact owners documented,ENTITY/PERSIST open;cross-process choice user-pending.650 unique runs/531 clauses,selectedW5 names344/provider10.165 parent/support local work remains;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const file = join(base, name), header = read(file).split('\n')[0]; replace(file, header, header + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ runs: 650, clauses: 531, queue_rows: rows(join(base, 'coordination-requests.jsonl')).length, links, selected_w5_names: 344 }));
