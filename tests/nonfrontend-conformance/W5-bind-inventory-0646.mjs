import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const parse = path => readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse);
const rows = parse(base + '/clauses.jsonl'); const entries = parse(base + '/reviews/local-obligations-0503.jsonl');
const runs = parse(base + '/runs.jsonl');
const specifics = {
  MAN: ['module identity, implementation owner, normalized project scope, declared methods/dependencies and activation readiness', 'Selected structural refusal and actual formal bundle are evidenced; every declared capability/version and alternate provider rollback still require field-by-field checks.'],
  CALL: ['commands, queries, emitted facts, input/output, original errors, cancellation and exact retry/admission owner', 'Named controls/errors and actual composition only; every public argument/output/permutation and transport extension remains separate.'],
  LIFE: ['bind/start, missing dependency, stop-accepting, admitted original drain, exact resource release and unknown recovery', 'Selected timers/process kills/claims are evidenced; injected close is not physical teardown and arbitrary cleanup failures remain local gaps.'],
  ENTITY: ['entity type/ID/owner/project/session, revision and parent-child causality, producer/sink/query', 'Identity and selected memory/cold-native sources evidenced; full domain authorization/pagination/retention/watermarks/completeness remain local contract and implementation gaps.'],
  PERSIST: ['task/plan/cycle/event schema, ordered writes, original linkage, cold state, recovery and no external-effect replay', 'Selected migration/refusal/retry/killed-process cases only; multi-file atomicity, source watermarks, fsync/power loss and distributed writers remain unproved.'],
  TYPES: ['domain record and narrow control/Gateway facade compatibility; unsupported schema/status refusal and original errors', 'Domain versions and named structural refusal evidenced; exhaustive Module-v2/Gateway/ACP mapping belongs to specific adapters and needs local consumer checks, not an environmental excuse.'],
  PROJECTION: ['original authoritative producer, selected sink, source kind, invalidation and read-only query without redispatch', 'Selected process-memory query is evidenced; durable cold Gateway domain source and explicit watermarks/invalidation remain incomplete.'],
  CONF: ['parser values/diagnostics, actual selected consumer and formal production bundle/profile', 'Selected disabled/budget gate and local actual composition only; all parser options and alternate profile consumers remain locally reviewable.'],
  RUNTIME: ['original context/session/request, selected execution owner, durable completion receipt and drain barrier', 'Actual stdio AgentLoop with deterministic local model evidenced; complete automatic crash recovery and every transcript/request field remain unproved.'],
  EXT: ['backend tool/control/session/state/resource extension chain through original selected owners', 'Selected tool/control chains and actual Gateway are evidenced; all exported methods/adapters and provider cleanup variants remain open. UI-only presentation is excluded.'],
  CODE: ['selected TypeScript owner direction, explicit async completion, error identity and persistence/cleanup order', 'Source-contract-0646 is selected source inspection with named cases, not blanket Google TypeScript/Clean Code or whole-repository approval.'],
  'UNI-01': ['mechanism owner and transport delegation through original domain owner', 'Selected native project/runtime and actual Gateway composition only; every alternate transport/provider owner remains separate.'],
  'UNI-02': ['single causal producer into shared selected tracking sink with original identity', 'Selected same-memory fact causality only; cross-entity/durable Gateway completeness remains unproved.'],
  'UNI-03': ['single local mutation owner, durable claim before effect and confirmed/unconfirmed commit semantics', 'Selected original-store claims/history/linkage only; no atomic multi-file transaction, distributed writer or fsync assurance.'],
  'UNI-04': ['formal automation factory, manager project instances, selected storage and exact tool/context binding', 'Actual ProjectAutomationBundle/Gateway composition is evidenced; CLI launch is source-inspected and alternate runtime profiles remain open.'],
  'UNI-05': ['project/session/task or parent/child plan/cycle/run identities, revision and original causal link', 'Named identity assertions only; every schema/version/field/channel combination remains separate.'],
  'UNI-06': ['read-only query scope/source compatibility, explicit cold/source limitation and no reverse dispatch', 'Native cold state/events and selected memory queries are distinct; cursor/watermark/retention/authorization and complete domain history require local work.'],
  'UNI-07': ['bounded local maps/queues/locks/timers/leases/contexts/overrides and original admitted completion', 'Selected resources have exact assertions; arbitrary cleanup failure, all races, platform-native resources and foreign providers remain unproved.'],
  'UNI-08': ['exact named behavior and candidate correspondence, original first reds and independent reviewer distinction', 'No test-file/aggregate green implies whole clause; multiple compositions do not become a single complete durable end-to-end chain.'],
};
const source = {
  cron: {
    MAN: ['src/cron/runtime/CronRuntime.ts:100', 'src/cron/runtime/CronRuntime.ts:134', 'src/cron/runtime/CronManager.ts:196'],
    CALL: ['src/cron/runtime/CronRuntime.ts:249', 'src/cron/runtime/CronRuntime.ts:325', 'src/cron/runtime/CronRuntime.ts:390', 'src/cron/runtime/CronRuntime.ts:425'],
    LIFE: ['src/cron/runtime/CronRuntime.ts:200', 'src/cron/runtime/CronRuntime.ts:216', 'src/cron/runtime/CronRuntime.ts:224'],
    ENTITY: ['src/cron/runtime/CronRuntime.ts:460', 'src/cron/runtime/CronFire.ts:92'],
    PERSIST: ['src/cron/storage/CronTaskStore.ts:128', 'src/cron/storage/CronTaskStore.ts:149', 'src/cron/runtime/CronFire.ts:107', 'src/cron/runtime/CronFire.ts:201'],
    TYPES: ['src/cron/protocol/types.ts', 'src/cron/runtime/CronAgentGatewayPort.ts', 'src/cron/storage/CronTaskStore.ts:136'],
    PROJECTION: ['src/cron/runtime/CronRuntime.ts:460', 'src/agent/runtime/observation/EntityTracking.ts'],
    CONF: ['src/cron/config/parseCronConfig.ts', 'src/cli/ProjectAutomationBundle.ts:319'],
    RUNTIME: ['src/cron/runtime/CronFire.ts:107', 'src/cron/runtime/CronFire.ts:145', 'src/cron/runtime/CronFire.ts:201'],
    EXT: ['src/cron/runtime/CronRuntime.ts:134', 'src/cron/tool/createCronToolDefinitions.ts'],
    CODE: ['src/cron/storage/CronTaskStore.ts:174', 'src/cron/runtime/CronFire.ts:211', 'src/cron/runtime/CronRuntime.ts:224'],
  },
  'always-on': {
    MAN: ['src/always-on/runtime/AlwaysOnRuntime.ts:174', 'src/always-on/runtime/AlwaysOnRuntime.ts:248'],
    CALL: ['src/always-on/runtime/AlwaysOnRuntime.ts:337', 'src/always-on/runtime/DiscoveryFire.ts:396'],
    LIFE: ['src/always-on/runtime/AlwaysOnRuntime.ts:305', 'src/always-on/runtime/AlwaysOnRuntime.ts:314', 'src/always-on/runtime/DiscoveryFire.ts:473'],
    ENTITY: ['src/always-on/runtime/DiscoveryFire.ts:480', 'src/always-on/runtime/DiscoveryFire.ts:535', 'src/always-on/runtime/DiscoveryFire.ts:583'],
    PERSIST: ['src/always-on/storage/WorkCycleStore.ts:109', 'src/always-on/storage/WorkCycleStore.ts:177', 'src/always-on/runtime/DiscoveryFire.ts:581'],
    TYPES: ['src/always-on/protocol/types.ts', 'src/always-on/storage/DiscoveryPlanStore.ts:26', 'src/always-on/storage/WorkCycleStore.ts:118'],
    PROJECTION: ['src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/storage/AlwaysOnEventStore.ts'],
    CONF: ['src/always-on/config/parseAlwaysOnConfig.ts', 'src/cli/ProjectAutomationBundle.ts:301'],
    RUNTIME: ['src/always-on/runtime/DiscoveryFire.ts:474', 'src/always-on/runtime/DiscoveryFire.ts:535', 'src/always-on/runtime/DiscoveryFire.ts:583'],
    EXT: ['src/always-on/tool/AlwaysOnReportTool.ts', 'src/always-on/runtime/AlwaysOnRunContextRegistry.ts'],
    CODE: ['src/always-on/storage/WorkCycleStore.ts:204', 'src/always-on/storage/DiscoveryPlanStore.ts:105', 'src/always-on/web/DiscoveryPlanService.ts:417'],
  },
};
const uniSources = { 'UNI-01': 'MAN', 'UNI-02': 'PROJECTION', 'UNI-03': 'PERSIST', 'UNI-04': 'CONF',
  'UNI-05': 'ENTITY', 'UNI-06': 'PROJECTION', 'UNI-07': 'LIFE', 'UNI-08': 'RUNTIME' };
const hunks = [];
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const [module, clause, kind] = row.subrequirement_id.split('/');
  if (!source[module] || !['INVENTORY', 'BOUNDARY'].includes(kind)) continue;
  if (process.argv[2] && module !== process.argv[2]) continue;
  if (process.argv[3] && kind !== process.argv[3]) continue;
  const behavior = rows.find(value => value.subrequirement_id === module + '/' + clause + '/BEHAVIOR'); assert.ok(behavior);
  const ids = new Set([
    ...(behavior.continuation_0503?.evidence ?? []).map(value => value.id),
    ...(behavior.reuse_0533?.evidence ?? []).map(value => value.entry_id),
    ...(behavior.source_contract_0646?.entries ?? []).map(value => value.id),
  ]);
  const bindings = [...ids].map(id => {
    const entry = entries.find(value => value.id === id); assert.ok(entry, id);
    const receipt = entry.current_evidence_0533 ?? entry.repair_evidence ?? entry;
    const run = runs.find(value => value.run_id === receipt.run_id); assert.ok(run);
    for (const name of entry.assertions) assert.ok(run.passing.some(value => value.endsWith(name)), name);
    return { id, assertions: entry.assertions, run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
      scope: 'Selected named assertion only; exact candidate/dependency limits remain in behavior and entry records' };
  });
  assert.ok(bindings.length, row.subrequirement_id);
  const [fields, remaining] = specifics[clause]; assert.ok(fields && remaining);
  row.inventory_boundary_0646 = { classification: 'EXISTING_EVIDENCE', field_scope: fields,
    source_anchors: source[module][uniSources[clause] ?? clause], behavior_row: behavior.subrequirement_id,
    selected_evidence: bindings, result: kind === 'INVENTORY' ? 'Concrete local fields and selected named proof enumerated; unproved fields remain below.'
      : 'Selected profile limitation and residual obligation recorded; historical generic ENV_BLOCKED is not used to block local work.',
    remaining, remaining_disposition: 'LOCAL_TEST_OR_CONTRACT_REVIEW',
    environment_only: ['Linux/Windows native resource behavior requires that OS; local macOS process proof is separate',
      'External provider/channel effects require authorization/profile absent here; no local fixture claim substitutes'],
    historical_classification_preserved: row.classification, original_remaining_preserved: row.remaining,
    owner: 'W5 local fields; W4 independent review; W1 full assembly graph; original transport owners for adapter mappings',
    whole_clause_pass: false, report: 'reviews/inventory-boundary-0646.md' };
  hunks.push('@@\n-' + line + '\n+' + JSON.stringify(row));
}
assert.equal(hunks.length, process.argv[3] ? 19 : process.argv[2] ? 38 : 76);
console.log('*** Begin Patch\n*** Update File: ' + cwd + '/' + base + '/clauses.jsonl\n' + hunks.join('\n') + '\n*** End Patch');
