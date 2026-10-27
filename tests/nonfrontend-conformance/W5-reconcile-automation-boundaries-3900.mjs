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
const common = {
  TYPES: ['automation_source_2090', 'automation_text_protocol_3000', 'automation_native_wire_3030'],
  PROJECTION: ['automation_shared_sink_1510', 'automation_gateway_observation_2890', 'flush_only_3740'],
  CODE: ['automation_source_2090', 'cli_automation_source_2880'],
  'UNI-01': ['continuation_0503'],
  'UNI-02': ['automation_shared_sink_1510', 'automation_exact_reuse_2970'],
  'UNI-04': ['continuation_0503'],
  'UNI-05': ['automation_exact_reuse_2970'],
  'UNI-06': ['automation_exact_reuse_2970', 'flush_only_3740'],
  'UNI-08': ['automation_exact_reuse_2970', 'flush_only_3740'],
};
const specs = {
  cron: {
    TYPES: ['Domain task/run schemaVersion1,schedule computation2/3 and host-structural-1 are independent.3000 original RemoteGateway/GatewayWsConnection maps seven operation inputs/results;3030 actual native client/socket reaches revision conflicts and AO uncertainty.', 'No complete malformed-frame/disconnect/ACP-module compatibility matrix.3030 HTTP upgrade is adapted rather than native GatewayServer.2090 old current-equal labels remain historical.', 'src/cron/protocol/types.ts', 'export type CronTask = {'],
    PROJECTION: ['1510 same original Cron/AO sink and native histories;2890 actual public query redacts/project-authorizes originals without native mutations.3380/3440/3570 separately add pagination/wire/page reauthorization;3730/R48 verifies flush-failure gaps.', 'Runtime-live is memory/process_local. No durable Cron task/run source completeness,retention watermark or recovery of old observations. A native history file alone is not shared query wiring.', 'src/agent/runtime/observation/EntityTracking.ts', 'return { id: "runtime-live"'],
    RUNTIME: ['Runtime owns activeRuns/pendingControls/fire/scheduler;Gateway narrow facade executes original turn.2220/2230 native terminal failure/recovery and2920 public control evidence are specific barriers;3770 core maps further startup/stop cases.', 'Full Context/Transcript/Request ownership lives behind Gateway/AgentLoop;controlled facade is not that proof. Physical release and writer topology remain open.', 'src/cron/runtime/CronRuntime.ts', 'await settle(() => this.fire?.drain());'],
    EXT: ['Actual real-provider2460/2540 evidence and source-contract0646 cover selected borrowed Gateway integration separately from native storage and scheduler. Callback observation is advisory;public operations delegate original runtime.', 'Provider2540 independent review and constrained Linux physical task evidence remain pending. Actual channel delivery/all provider/platform profiles are not certified;no new send authorized.', 'src/cron/runtime/CronFire.ts', 'onResultDelivery?: CronResultDeliveryHandler;'],
    CODE: ['Scoped runtime source orders migration/recovery/policy before scheduler;stop fences admission and collects original drain/release failures.2090 source analysis and2880 CLI owner mapping retained;later3470/3680 changes bounded separately.', 'Not repository style/build signoff. Store migration is multi-file,not crash-atomic;refused close does not certify physical cleanup. Same-process mutation tail cannot certify independent-process writers.', 'src/cron/runtime/CronRuntime.ts', 'await this.migrateLegacyTaskSessions();'],
    'UNI-01': ['CronRuntime owns project controls;CronScheduler admission and CronFire original turn;CronTaskStore owner commits task/run/events;Gateway facade owns execution;transport forwards.', 'Actual effect/cancel/release remains execution owner duty. Cross-process writer topology is an unresolved deployment contract,not automatic exclusion.', 'src/cron/runtime/CronRuntime.ts', 'this.fire = new CronFire({'],
    'UNI-02': ['1510 two native domains share one sink;2970 ties2890 public query to same original RuntimeRecords with authorized projection and explicit process-local cold limitation.', 'Cron task revision appears in mutation record;Cron run observation does not carry durable run receipt/sequence linkage. Cold durable history is not automatically an entity source.', 'src/cron/runtime/CronRuntime.ts', 'afterRevision: task.revision'],
    'UNI-03': ['1350 queued native mutations and2220/2230 terminal append/refusal/recovery separate effect from durable outcome. CronFire terminal observation follows appendRun;commit refusal emits commit_unconfirmed/result_unknown.', '3540 demonstrates two independent native writers can overwrite revision1;no distributed CAS or multi-file transaction proof. Existing migration/session-close refusal remains bounded2050.', 'src/cron/runtime/CronFire.ts', 'observe("commit_unconfirmed", "result_unknown")'],
    'UNI-04': ['ProjectAutomationBundle selects CronManager;manager injects project storage and narrow Gateway;3110 owned YAML watcher feeds native bundle replacement with original CLI subscriber statements.', 'Full pre-factory graph/capability conflict/cycle/version validation belongs shared assembly owner. VM subscriber plus owned watcher is not entire OS CLI lifecycle.', 'src/cli/ProjectAutomationBundle.ts', 'this.makeCron = options.createCronManager ?? createCronManager;'],
    'UNI-05': ['2920 original task/session/run-now-child/run identities and committed revision survive fresh native reads;2050 preserves normalized sessions;2100 version/schedule migration and2220 original unknown recovery have named controls.', 'Task revision is not cross-process fencing receipt. Live producer identity/order is not a durable business watermark;3540 topology and missing durable query linkage remain.', 'src/cron/runtime/CronRuntime.ts', 'revision: (current.revision ?? 0) + 1,'],
    'UNI-06': ['1470/3470 native global pre-limit history and3380/3440 anchored pages/eviction are actual evidence.3570/R47 reauthorizes pages;3590 and3730/R48 propagate downstream-failed gaps without changing business outcomes.', 'No default durable Cron query source or cold complete entity-history proof. SDK/legacy mapping is bounded to actual Gateway evidence,not full compatibility across all consumers.', 'src/cli/createLocalGateway.ts', 'return [source, entityStore.source(scope)'],
    'UNI-07': ['Runtime local active/control/start/stop promises have explicit fences and drains;queued same-path writes1350 and recovery3060/2220 preserve original identity/no replay;3110 watcher generation retains original owner until drain.', '3550 topology remains unresolved;active map is not durable lock. Physical close/refusal and multi-file migration receipts still need actual owner/profile handling.', 'src/cron/runtime/CronRuntime.ts', 'private readonly pendingControls = new Set<Promise<unknown>>();'],
    'UNI-08': ['Concrete1510 native two-domain sink plus2890 public query/2920 controls exist;3380 pagination,3680 real descriptor refusal and3730 flush failure are distinct tests and independent bounded receipts.', 'No broad closure inferred from green characterization. Missing durable query,writer topology,provider review and physical release remain named obligations.', 'src/cron/runtime/CronRuntime.ts', 'private observeTask(task: CronTask, action: string): void'],
  },
  'always-on': {
    TYPES: ['Domain control/storage ports are separate from host-structural-1 and Gateway JSON methods.3000/3030 preserve original apply/rerun/abort identities and uncertainty. WorkCycleStorePort omits migrateFromLegacy;provider create is not migration.', 'No full Module-v2/ACP/remote version/disconnect matrix. Phase event port lacks declared commit/advisory receipt semantics3830;schemaVersion1 alone does not settle that.', 'src/always-on/runtime/AlwaysOnProjectStorageProvider.ts', 'export type WorkCycleStorePort = Pick<'],
    PROJECTION: ['1510 original same sink/history;2890 public query preserves approved identity with redaction and foreign-scope boundaries. AO live phases are settled-only;3730/R48 flush failure yields explicit incomplete/downstream_failed.', '3620/3830 native phase append loss remains distinct and is not reported by live query. Default source has no durable AO coverage/reason receipt;no invented multipage settled-only producer coverage.', 'src/always-on/runtime/DiscoveryFire.ts', 'observation?.record("lifecycle", "always-on.phase.settled"'],
    RUNTIME: ['Public runtime apply/rerun/abort own activeControlRuns/contexts/overrides and share native stores.2070/2080/2110/2140/catalog2320/read2340 cover actual workspace/budget/read-side branches;3770 core maps admission/settlement.', 'Gateway/AgentLoop owns Context/Transcript/Request and physical effects.3620 drain waits append settlement but cannot certify commit. Recovery and event semantic policy remain open.', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'private readonly activeControlRuns = new Map<string, ActiveControlRun>();'],
    EXT: ['2080/2110/2140 native workspace/provider selectors and2500/2570 real-provider chains are distinct from read-only catalog2320/2340. Binding keeps original project provider/Gateway authority.', 'Provider2570 nonauthor review/constrained Linux physical proof pending. External workspace teardown/channel/OS watcher and full replacement profiles require owner evidence.', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'this.workspaceRegistry ='],
    CODE: ['2090 native ensureActiveWorkCycle fallback and original legacy workspace ownership,2880 CLI composition mapping;current source stops scheduler,joins controls/aborts,drains phase promises then clears exact project contexts/overrides.', '3620 catches append failures and only drains caught promises:semantic/query-gap defect obligation remains. No full style/build/multi-file atomicity claim;source findings do not replace execution proof.', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'await this.fire?.drainEvents();'],
    'UNI-01': ['Manager/runtime own project controls;DiscoveryFire phase sequencing;native project provider owns state/plan/cycle/report/events;Gateway owns turn and workspace registry selects handle owner.', 'Required phase-event semantics need coordinator alignment with shared query owner. Domain files/logs cannot become an independent completeness authority.', 'src/always-on/runtime/AlwaysOnProjectStorageProvider.ts', 'export function createNativeAlwaysOnProjectStorageProvider()'],
    'UNI-02': ['1510 same two-domain sink and2970 actual2890 native public query proof. AO settled identity derives original parent/phase/session and emits existing RuntimeRecord chain.', 'Live confirmed phase is Gateway outcome,not evidence phase event was durable. Missing durable source/receipt/gap propagation3830 remains;no all-phase started observation claim.', 'src/always-on/runtime/DiscoveryFire.ts', 'const observation = this.deps.entityObservationSink ?'],
    'UNI-03': ['Original AO01/R03 bounded owner repair supersedes old duplicate-Web-index prose.2120 same-path native migration serialization and2240 claim/settlement/no-replay controls retained;3620 refusal is explicit characterization.', 'Event append catches failure and live success may still publish. Commit/advisory declaration+failure receipt/query-gap policy must be resolved3830. Multi-file atomicity and recovery remain unproved.', 'src/always-on/runtime/DiscoveryFire.ts', '.then(() => this.deps.eventStore.appendEvent(event))'],
    'UNI-04': ['Actual ProjectAutomationBundle native AO manager injection shares original run-context registry with tools/runtime.3180 YAML enable/disable replacement;717/3580 exact native fallback generation identity independently bounded.', 'Full assembly graph is shared owner scope. No physical release/full OS watcher/cross-process profile inferred from successful native replacement.', 'src/always-on/runtime/AlwaysOnManager.ts', 'private readonly runContexts = new AlwaysOnRunContextRegistry();'],
    'UNI-05': ['2950 exact original parent/.apply/session and cold uncertain cycle no-replay;2970 reuse and2060/2120 migration identities,2270 terminal retry fences remain distinct named evidence.', 'Phase event eventId/schemaVersion1 lacks durable sequence/commit receipt and parent operation/attempt linkage in query. No transfer may invent event identity or turn uncertainty into success.', 'src/always-on/runtime/DiscoveryFire.ts', 'eventId: this.deps.uuid(),'],
    'UNI-06': ['2890 actual public same-source authorized projection/fresh unavailable;3440 natural single-page AO and3590/3730 gap behavior retained.3830 authority review distinguishes lossy observation from durable commit.', 'AlwaysOnEventStore.readEvents returns bare array and skips malformed lines without coverage/reason;default shared query lacks durable AO source. Live page cannot close native event-loss completeness.', 'src/always-on/storage/AlwaysOnEventStore.ts', 'async readEvents(opts?:'],
    'UNI-07': ['Scheduler/watcher/control promises/overrides/contexts remain project-local;2240 unknown claim fences replay;3060 cold original cycle refusal and3700 actual residual-lock startup/tick characterize original crash boundary.', 'Dead-owner residual lock stays lock_busy;no automatic recovery policy proven. drainEvents holds caught append promises,not durable receipt. Workspace/physical cleanup remain original owner duty.', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'await Promise.allSettled([...this.pendingAbortRequests]);'],
    'UNI-08': ['1510 native shared sink plus2890 public query,2950 native control chain,3500/3600 descriptor/application shutdown,3700 dead-lock refusal and3730 flush gaps supply distinct behavior and bounded nonauthor receipts.', 'Full physical release/recovery/durable history/event-loss semantic gaps remain;green refusal characterization does not mean repaired event delivery or resource success.', 'src/always-on/runtime/DiscoveryFire.ts', 'async drainEvents(): Promise<void>'],
  },
};
const extra = {
  'cron/RUNTIME': ['continuation_0503', 'cron_terminal_recovery_2220'],
  'always-on/RUNTIME': ['ao_workspace_budget_2070', 'ao_workspace_fallback_2080', 'ao_snapshot_controls_2110', 'ao_default_workspace_2140', 'ao_catalog_2320', 'read_side_2340'],
  'cron/EXT': ['source_contract_0646', 'real_provider_2460', 'cron_gateway_real_provider_2540'],
  'always-on/EXT': ['ao_workspace_fallback_2080', 'ao_snapshot_controls_2110', 'ao_default_workspace_2140', 'ao_catalog_2320', 'read_side_2340', 'ao_real_provider_2500', 'ao_gateway_real_provider_2570'],
  'cron/UNI-03': ['cron_session_migration_2050', 'cron_terminal_recovery_2220', 'cron_recovery_refusal_2230'],
  'always-on/UNI-03': ['ao_migration_owner_2120', 'known_defect_repair_2240', 'event_refusal_3630'],
  'cron/UNI-07': ['cron_mutation_drain_1100', 'cron_active_control_1200', 'cron_write_queue_1350', 'cron_terminal_recovery_2220', 'writer_contract_3580'],
  'always-on/UNI-07': ['ao_abort_drain_1150', 'known_defect_repair_2240', 'residual_lock_3710'],
  'cron/UNI-04': ['automation_config_watch_3110'], 'always-on/UNI-04': ['ao_config_watch_3180', 'native_generation_3580'],
  'cron/UNI-05': ['cron_session_migration_2050', 'cron_schedule_migration_2100', 'cron_terminal_recovery_2220'],
  'always-on/UNI-05': ['ao_legacy_workspace_2060', 'ao_migration_owner_2120', 'ao_terminal_retry_2270'],
  'cron/UNI-06': ['cron_manager_history_1470', 'cron_live_pagination_3390', 'entity_wire_pagination_3450', 'query_authorization_3580', 'observer_refusal_3610'],
  'always-on/UNI-06': ['entity_wire_pagination_3450', 'observer_refusal_3610', 'phase_semantics_3830'],
  'cron/UNI-08': ['cron_live_pagination_3390', 'delete_close_3690'],
  'always-on/UNI-08': ['application_shutdown_3610', 'native_close_refusal_3510', 'phase_semantics_3830'],
};
function refs(v, out = []) {
  if (!v || typeof v !== 'object') return out;
  if (v.run_id && v.artifact) out.push({ run_id: v.run_id, artifact: v.artifact, assertions: v.assertions ?? v.passing ?? [], historical_status: v.status });
  for (const x of Object.values(v)) if (x && typeof x === 'object') refs(x, out);
  return out;
}
const output = [];
for (const [domain, entries] of Object.entries(specs)) for (const [key, [covered, remaining, path, text]] of Object.entries(entries)) {
  const parentId = domain + '/' + key, parent = index.find(r => r.parent_id === parentId), behavior = clauses.find(r => r.subrequirement_id === parentId + '/BEHAVIOR'); assert.ok(parent && behavior);
  const evidence = [...(common[key] ?? []), ...(extra[parentId] ?? [])].map(field => {
    assert.ok(behavior[field], parentId + '/' + field); const references = refs(behavior[field]);
    for (const ref of references) { assert.ok(existsSync(ref.artifact)); for (const name of ref.assertions) if (typeof name === 'string') assert.ok(read(ref.artifact).includes(name), name); }
    return { clause_field: field, references, limits: 'Original frozen/source scope and independent-review status retained;not all references are new/current green acceptance.' };
  });
  const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0, path + ':' + text);
  output.push({ id: 'W5-3900-' + parentId, parent_id: parentId, exact_requirements: parent.subrequirements.map(r => ({ id: r.id, requirement: r.requirement })),
    bounded_coverage: covered, remaining_requirement: remaining, evidence, current_source_anchors: [{ path, line: line + 1, text }],
    core_report: 'reviews/automation-core-disposition-3770.jsonl', current_peer_supplement: 'reviews/receipt-validation-3870.json',
    next_action: 'Only add a test for a concrete missing assertion after reading these named cases. Semantic implementation/physical profile gaps remain original owner obligations;no broad rerun.',
    windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false });
}
assert.equal(output.length, 26);
// Compare only the selected transport mapping members, not an old whole dependency tree.
const transport = [];
function member(s, clsName, name) {
  const ast = ts.createSourceFile('file.ts', s, ts.ScriptTarget.Latest, true), cls = ast.statements.find(n => ts.isClassDeclaration(n) && n.name?.text === clsName); assert.ok(cls);
  const m = cls.members.find(n => ts.isMethodDeclaration(n) && n.name.getText(ast) === name); assert.ok(m); return m.getText(ast);
}
const wireRoot = join(artifacts, 'r0503-automation-native-wire-a');
for (const name of ['cronCreate', 'cronList', 'cronUpdate', 'cronDelete', 'cronStop', 'cronRunNow', 'alwaysOnApply', 'alwaysOnAbort', 'alwaysOnRerunPlan']) {
  const path = 'src/gateway/client/RemoteGateway.ts'; assert.equal(member(read(join(cwd, path)), 'RemoteGateway', name), member(read(join(wireRoot, path)), 'RemoteGateway', name));
  transport.push({ path, member: name, selected_member_ast_text_equal: true });
}
const dispatcher = 'src/gateway/server/GatewayWsConnection.ts';
const currentDispatch = member(read(join(cwd, dispatcher)), 'GatewayWsConnection', 'handleRequest');
const oldDispatch = member(read(join(wireRoot, dispatcher)), 'GatewayWsConnection', 'handleRequest');
transport.push({ path: dispatcher, member: 'handleRequest', selected_member_ast_text_equal: currentDispatch === oldDispatch,
  limit: 'Record comparison only;no current whole Gateway/HTTP acceptance and no adapted socket rerun.' });
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function replace(file, a, b) { assert.ok(read(file).includes(a)); patch += '*** Update File: ' + file + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, 'reviews/automation-boundaries-3900.jsonl'), output.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/automation-transport-correspondence-3900.json'), JSON.stringify({ historical_candidate: wireRoot, comparisons: transport, whole_dependency_closure_accepted: false }, null, 2));
add(join(base, 'reviews/automation-boundaries-3900.md'), `# W5 Automation Boundaries3900

Twenty-six remaining Cron/AO parents/78 exact texts now map to named evidence,current source anchors and precise remaining obligations. All38 Cron/AO parents are detailed together with3770;this is requirement reconciliation,not acceptance or proof every local branch has run. With19 Workflow parents,total detailed57/177;120 remain for other domains.

Actual named evidence is retained by level:1510 native two-domain shared sink;2890 actual public Gateway query with redaction and native owner;3000 original JSON dispatch mapping;3030 native client/loopback socket plus actual native domain persistence.3030 adapts WebSocket text to GatewayWsConnection rather than native GatewayServer HTTP upgrade,and controls turn execution. Nine selected RemoteGateway mapping members are compared with frozen3030;dispatcher handleRequest equality is recorded independently. No current-equal claim for the entire old dependency closure. No transport rerun or prior green recount.

Later evidence supersedes only exact stale gaps:3470 global history pre-limit repair;3380/3440 anchored pages/eviction and3570 reauthorization;3590 downstream emit and3730/R48 flush-gap evidence. AO live observations are settled-only,so no artificial multipage/started claim. Original CR01/AO01/R03 fixes remain bounded independent evidence,not reopened by old remaining prose. Current3830 event semantics and3870 refusal/flush receipt boundaries remain authoritative supplements.

Concrete open work remains:3540 independent-process revision overwrite and unresolved writer topology;3700 dead-owner lock refusal without recovery;3620 loss of phase append with no declared commit/advisory receipt or shared-query gap;no default durable Cron/AO entity sources;full pre-factory graph;provider2540/2570 independent review;actual physical release/constrained Linux profiles. Native event/history files,logs,stop success and green refusal characterization cannot close those requirements. Existing task/context/Transcript authority remains Gateway/AgentLoop,not transferred to automation. No provider sends,new tests,production edits,global findings recount or E04/E05 redo. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
for (const before of read(join(base, 'reviews/remaining-disposition-3720.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before), item = output.find(r => r.parent_id === row.parent_id); if (!item) continue;
  row.automation_boundaries_3900 = { report: 'reviews/automation-boundaries-3900.md', structured: 'reviews/automation-boundaries-3900.jsonl', coverage: item.bounded_coverage, remaining: item.remaining_requirement, whole_clause_pass: false };
  replace(join(base, 'reviews/remaining-disposition-3720.jsonl'), before, JSON.stringify(row));
}
append(join(base, 'changes.jsonl'), { id: 'W5-3900-AUTOMATION-BOUNDARIES', production: [], new_runs: [], parents: 26, exact_requirements: 78, detail_reconciled_parents: 57, parents_remaining: 120,
  report: 'reviews/automation-boundaries-3900.md', transport_correspondence: transport, whole_clause_pass: false });
const update = 'Checkpoint3900:26 remaining Cron/AO parents/78 texts matched to exact original evidence/current26 anchors;all38 automation parents detailed without closure. Combined Workflow19 gives57 detailed/120 other parents remain. Nine original RemoteGateway members equal3030;dispatcher equality separately recorded,whole closure false.652 runs/531 clauses/169 queue;WF03 red remains open,no new behavior run/send/production edit. Goal ACTIVE.';
for (const [name, header] of [['status.md', '# W5 Remediation Status'], ['handoff.md', '# W5 Remediation Handoff']]) replace(join(base, name), header, header + '\n\n' + update);
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ parents: output.length, exact_requirements: 78, transport, new_runs: 0 }));
