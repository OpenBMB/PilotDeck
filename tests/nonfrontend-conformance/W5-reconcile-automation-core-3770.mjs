import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'), rows = f => read(f).trimEnd().split('\n').map(JSON.parse);
const clauses = rows(join(base, 'clauses.jsonl')), index = rows(join(base, 'reviews/remaining-disposition-3720.jsonl'));
const configs = {
  'cron/MAN': { fields: ['automation_provider_2420', 'native_manifest_values_3430', 'authorized_repair_3490', 'w4_authorized_repairs_3640'],
    covered: 'Native manager/runtime/provider identities,canonical project scope,borrowed storage and narrow Gateway binding;actual manager/runtime declarations include all six Cron controls after3490/R46.',
    residual: ['FULL-ASSEMBLY-GRAPH'], source: [['src/cli/ProjectAutomationBundle.ts', 'this.makeCron = options.createCronManager ?? createCronManager;'], ['src/cron/runtime/CronRuntime.ts', 'methods: ["createTask", "listTasks", "updateTask", "deleteTask", "stopTask", "runTaskNow", "start", "stop"]']] },
  'always-on/MAN': { fields: ['automation_provider_2420', 'native_manifest_values_3430'],
    covered: 'Native manager/runtime storage selection,canonical project identity and three control declarations;manager shares original run-context registry with tools/runtime and exact session unregister is explicit in producer finally paths.',
    residual: ['FULL-ASSEMBLY-GRAPH'], source: [['src/cli/ProjectAutomationBundle.ts', 'this.makeAlwaysOn = options.createAlwaysOnManager ?? createAlwaysOnManager;'], ['src/always-on/runtime/AlwaysOnManager.ts', 'private readonly runContexts = new AlwaysOnRunContextRegistry();'], ['src/always-on/runtime/DiscoveryFire.ts', 'this.deps.runContexts.unregister(executionSessionKey);']] },
  'cron/CALL': { fields: ['cron_gateway_controls_2920', 'cron_mutation_observation_1220', 'cron_active_control_1200', 'cron_scheduler_tick_0955', 'storage_boundaries_3300', 'delete_close_3690'],
    covered: '3370 maps18 runtime/manager control links to named2920/2950/2890 original chains;Cron2920 covers create/list/update/delete/stop/run-now native Gateway ownership.1220 adds held update/child creation refusal;0955 scheduler tick,1200 active controls and3680 actual delete-close supply distinct bounded branches.',
    residual: ['PHYSICAL-RELEASE', 'PROVIDER-INDEPENDENT-REVIEW'], source: [['src/cron/runtime/CronRuntime.ts', 'runTickOnce(): Promise<void>'], ['src/cron/runtime/CronRuntime.ts', 'getTools(): PilotDeckToolDefinition[]']] },
  'always-on/CALL': { fields: ['ao_gateway_controls_2950', 'ao_apply_prelude_1230', 'ao_apply_settlement_1320', 'ao_rerun_prelude_1410', 'ao_catalog_2320', 'ao_history_2330', 'storage_boundaries_3300'],
    covered: '2950 actual Gateway apply/abort,2890 rerun producer/query and earlier plan/report/workspace public tool/native storage assertions have named evidence. Claim/refusal/settlement cases are separate from actual scheduler startup3700 and direct native state3300;neither substitutes for the other.',
    residual: ['NATIVE-EVENT-LOSS', 'AO-DEAD-OWNER-LOCK', 'PHYSICAL-RELEASE', 'PROVIDER-INDEPENDENT-REVIEW'], source: [['src/always-on/runtime/AlwaysOnRuntime.ts', 'async applyCycle('], ['src/always-on/runtime/AlwaysOnRuntime.ts', 'async rerunPlan('], ['src/always-on/runtime/AlwaysOnRuntime.ts', 'async abortRun(']] },
  'cron/LIFE': { fields: ['cron_acquisition_0830', 'cron_manager_stop_0845', 'cron_runtime_start_0940', 'cron_mutation_drain_1100', 'automation_crash_recovery_3060', 'delete_close_3690'],
    covered: 'Startup/admission/held mutation and active-run drain are separately named;3060 actual killed process followed by separate native Cron process recovers original running identity as result_unknown without resend.3680/R47 proves delete and cached stop join actual original Gateway close,with dispose_failed and original-key refusal retained.',
    residual: ['CRON-WRITER-TOPOLOGY', 'PHYSICAL-RELEASE'], source: [['src/cron/runtime/CronRuntime.ts', 'stop(): Promise<void>'], ['src/cron/runtime/CronRuntime.ts', 'outcome: "result_unknown",']] },
  'always-on/LIFE': { fields: ['scheduler_tick_0835', 'ao_abort_drain_1150', 'automation_crash_recovery_3060', 'authorized_repair_3490', 'application_shutdown_3610', 'event_refusal_3630', 'residual_lock_3710'],
    covered: 'Original scheduler/watcher/admitted-control/context/override ownership has selected gates;3060 cold apply refuses unknown original cycle.3490/R46 native stop-drain and3600/R47 application order are bounded repairs/composition.3700 native startup/ticks now prove residual dead-owner lock_busy without mutation/replay,explicitly superseding3060 scheduler-not-exercised limitation only.',
    residual: ['AO-DEAD-OWNER-LOCK', 'PHYSICAL-RELEASE', 'NATIVE-EVENT-LOSS'], source: [['src/always-on/runtime/AlwaysOnRuntime.ts', 'await this.scheduler?.stop();'], ['src/always-on/runtime/DiscoveryFire.ts', 'this.deps.runContexts.unregister(reportSessionKey);']] },
  'cron/ENTITY': { fields: ['cron_mutation_observation_1220', 'cron_gateway_controls_2920', 'automation_gateway_observation_2890', 'cron_live_pagination_3390', 'entity_wire_pagination_3450', 'process_writers_3550'],
    covered: 'Task/session/project/run identity,revision and successful owner mutations have selected cold native and live producer/query receipts.3380/3440 anchored pages/eviction and3570/R47 page reauthorization are actual evidence;old no-cursor wording is stale.3730 adds flush-only explicit live gap,not durable source coverage.',
    residual: ['DURABLE-AUTOMATION-QUERY', 'CRON-WRITER-TOPOLOGY'], source: [['src/cron/runtime/CronRuntime.ts', 'entity: { type: "cron.task", id: task.taskId, owner: "cron", scope: "project" }']] },
  'always-on/ENTITY': { fields: ['automation_gateway_observation_2890', 'ao_gateway_controls_2950', 'entity_wire_pagination_3450', 'ao_migration_owner_2120'],
    covered: 'Original parent/phase child/session/project and plan/cycle identities are represented in actual native public/control/query evidence. AO live producer is settled-only;natural single-page3440 is not invented multipage coverage. Native durable cycle/events and process-local phase observations retain different authorities.',
    residual: ['DURABLE-AUTOMATION-QUERY', 'NATIVE-EVENT-LOSS'], source: [['src/always-on/runtime/DiscoveryFire.ts', 'private async drainTurn(']] },
  'cron/PERSIST': { fields: ['cron_write_queue_1350', 'cron_schedule_migration_2100', 'cron_terminal_recovery_2220', 'cron_recovery_refusal_2230', 'linux_cron_recovery_2480', 'automation_crash_recovery_3060', 'process_writers_3550', 'delete_close_3690'],
    covered: 'CR01 original future/malformed protection independently bounded;native same-process queued writes,versions/migration,started-before-send and terminal recovery/history have selected evidence.3060 is actual process interruption/recovery.3550 demonstrates independent-process overwrite,so same-process CAS cannot certify distributed CAS or a deployment exclusion.',
    residual: ['CRON-WRITER-TOPOLOGY', 'DURABLE-AUTOMATION-QUERY', 'PHYSICAL-RELEASE'], source: [['src/cron/runtime/CronFire.ts', 'await this.deps.store.appendRunEvent(runId, event);'], ['src/cron/runtime/CronRuntime.ts', 'await this.store.appendRun({']] },
  'always-on/PERSIST': { fields: ['ao_migration_owner_2120', 'ao_apply_settlement_1320', 'ao_terminal_public_drain_1420', 'known_defect_repair_2240', 'automation_crash_recovery_3060', 'event_refusal_3630', 'residual_lock_3710'],
    covered: 'Original AO01 bounded owner/concurrent-write repair and corrective R03 native migration evidence retained;2120 proves same-path queue only.2240/R36 missing claim/settlement/refusal repairs preserve unknown outcomes.3060 cold unknown apply no-replay and3620/R47 actual native phase loss are distinct observed boundaries. Old duplicate-Web-owner prose is historical,not an instruction to rerun AO01.',
    residual: ['NATIVE-EVENT-LOSS', 'DURABLE-AUTOMATION-QUERY', 'AO-DEAD-OWNER-LOCK'], source: [['src/always-on/runtime/DiscoveryFire.ts', '.appendRunEvent(input.runId, event as unknown as Record<string, unknown>)']] },
  'cron/CONF': { fields: ['cron_config_2400', 'automation_native_reload_2690', 'automation_active_reload_2750', 'automation_reload_refusal_2770', 'automation_config_watch_3110'],
    covered: '2400 parser/whole loader/store VM fatal-warning semantics and exact snapshot retention;3110 native owned YAML/fs.watch plus original six CLI subscriber statements/default native manager replacement,migration barrier and timezone consumer.2690/2750/2770 supply replacement/active drain/refusal separately.',
    residual: ['FULL-ASSEMBLY-GRAPH', 'EXTERNAL-PROFILES'], source: [['src/cli/ProjectAutomationBundle.ts', 'cronStorageProvider: this.options.cronStorageProvider,'], ['src/cli/ProjectAutomationBundle.ts', 'if (changes.cronChanged && generation.cron) await generation.cron.start();']] },
  'always-on/CONF': { fields: ['ao_config_2350', 'ao_loader_2370', 'automation_native_reload_2690', 'automation_active_reload_2750', 'automation_ao_restore_2850', 'ao_config_watch_3180'],
    covered: '2350 parser fields/defaults/fatal diagnostics;2370 loader/store VM fatal snapshot retention;3180 actual owned YAML/fs.watch and original CLI subscription/default AO manager enable-disable,held scheduler startup and exact retired control refusal. Native budget/workspace selectors and active reload have separate named consumers.',
    residual: ['FULL-ASSEMBLY-GRAPH', 'EXTERNAL-PROFILES'], source: [['src/cli/ProjectAutomationBundle.ts', 'if (!config || !Object.values(config.projects).some((project) => project.enabled)) return undefined;'], ['src/cli/ProjectAutomationBundle.ts', 'alwaysOnStorageProvider: this.options.alwaysOnStorageProvider,']] },
};
const output = [];
function references(value, out = []) {
  if (!value || typeof value !== 'object') return out;
  if (value.run_id && value.artifact) out.push({ run_id: value.run_id, artifact: value.artifact,
    assertions: value.assertions ?? value.passing ?? [], report: value.report, remaining: value.remaining });
  for (const v of Object.values(value)) if (v && typeof v === 'object') references(v, out);
  return out;
}
for (const [id, spec] of Object.entries(configs)) {
  const parent = index.find(r => r.parent_id === id); assert.ok(parent);
  const behavior = clauses.find(r => r.subrequirement_id === id + '/BEHAVIOR'); assert.ok(behavior);
  const evidence = [];
  for (const field of spec.fields) {
    assert.ok(behavior[field], id + ':' + field);
    evidence.push({ clause_pointer: behavior.subrequirement_id + '/' + field, references: references(behavior[field]),
      report: behavior[field].report ?? behavior[field].evidence?.report, interpretation: 'Existing bounded evidence only;historical dependency/profile limits retained.' });
  }
  for (const e of evidence) for (const r of e.references) {
    assert.ok(existsSync(r.artifact), r.artifact);
    const text = read(r.artifact);
    for (const name of r.assertions) if (typeof name === 'string') assert.ok(text.includes(name), name);
  }
  const anchors = spec.source.map(([path, text]) => {
    const lines = read(join(cwd, path)).split('\n'), n = lines.findIndex(l => l.includes(text)); assert.ok(n >= 0, path + ':' + text);
    return { path, line: n + 1, text };
  });
  output.push({ id: 'W5-3770-' + id, parent_id: id, exact_requirements: parent.subrequirements.map(r => ({ id: r.id, requirement: r.requirement })),
    current_source_anchors: anchors, bounded_coverage: spec.covered, evidence,
    remaining_group_ids: spec.residual, residual_common: 'No full current dependency closure,all-branch/all-field matrix,power-loss/fsync or every external profile acceptance. Windows USER_EXCLUDED_NOT_TESTED;frontend excluded.',
    next_local_action: 'Inspect the named field/assertion only when a concrete missing branch is identified;do not rerun broad91/8 or increase greens as a proxy for clause closure.',
    disposition: 'EXACT_CORE_REQUIREMENTS_RECONCILED_TO_BOUNDED_EVIDENCE_AND_NAMED_REMAINDER', whole_clause_pass: false });
}
let patch = '*** Begin Patch\n';
function add(f, s) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + s.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function replace(f, before, after) { assert.ok(read(f).includes(before)); patch += '*** Update File: ' + f + '\n@@\n-' + before + '\n+' + after + '\n'; }
add(join(base, 'reviews/automation-core-disposition-3770.jsonl'), output.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/automation-core-disposition-3770.md'), `# W5 Automation Core Requirement Reconciliation3770

Twelve original Cron/Always-On MAN/CALL/LIFE/ENTITY/PERSIST/CONF parents,36 exact subrequirement texts,are reconciled in the companion JSONL. Current source anchors are located afresh;selected existing field references and named log assertions are checked. No behavior rerun or new green. This refines3720's index for the priority automation core only;remaining165 assigned parents are not thereby exhausted or accepted.

Public native control mapping is already present3370/2920/2950/2890;selected refusal,startup,drain and persistence branches are attached individually. Six Cron manifest omissions are repaired3490/R46;full graph remains W1. Current live cursor exists;authorization3570/R47 and anchored pages3380/3440 do not provide durable Cron/AO sources,retention or multi-source watermarks.3730 fills R47 flush-only discriminator but still requires independent review.

3060's AO scheduler-start limitation is now specifically supplemented3700;the observed residual dead-owner lock_busy needs recovery policy,not another no-replay test.3620/R47 establishes native event loss after append refusal and missing receipt/query-gap semantics.3680/R47 deletion and disposal failure distinguish removed task from physical descriptor release.3550's two-process overwrite keeps writer topology pending. These are concrete protocol/owner obligations rather than absent local green counts.

Configuration is traced separately:2350/2370 and2400 parser/loader/store evidence;3110 native Cron watcher consumer;3180 AO enabled/disabled watcher consumer;2690/2750/2770/2850 native replacement/active drain/restore. Original CLI statements execute in VM,so full OS CLI/native signals/all fields/platform guarantees remain outside these assertions. Provider2540/2570 independent review remains separate,without resend. Actual profile is recorded instead of treating mock/interface existence as production proof.

Original CR01/AO01 and R01/R02/R03 bounded repair review authority is reused;stale historical remaining text does not reopen them. Migration queue2120 remains same-process/multi-file non-atomic evidence. No durable commit,resource success or whole clause is inferred from green characterization. Windows USER_EXCLUDED_NOT_TESTED. Goal ACTIVE with exact remaining owner/environment requirements and other local semantic reconciliation still pending.
`);
const file = join(base, 'reviews/remaining-disposition-3720.jsonl');
for (const before of read(file).trimEnd().split('\n')) {
  const row = JSON.parse(before), item = output.find(r => r.parent_id === row.parent_id); if (!item) continue;
  row.automation_core_3770 = { report: 'reviews/automation-core-disposition-3770.md', structured: 'reviews/automation-core-disposition-3770.jsonl',
    coverage: item.bounded_coverage, remaining_group_ids: item.remaining_group_ids, whole_clause_pass: false };
  replace(file, before, JSON.stringify(row));
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ parents: output.length, exact_subrequirements: 36, anchors: output.reduce((n, r) => n + r.current_source_anchors.length, 0), new_runs: 0 }));
