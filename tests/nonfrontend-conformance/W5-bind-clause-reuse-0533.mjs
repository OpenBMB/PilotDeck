import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const rows = path => readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse);
const entries = rows(base + '/reviews/local-obligations-0503.jsonl');
const runs = rows(base + '/runs.jsonl');
const evidence = (id, suffix, sources, limit) => {
  const entry = entries.find(row => row.id === id); assert.ok(entry, id);
  const run = runs.find(row => row.run_id === 'W5-0503-local-' + suffix); assert.ok(run);
  for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)), name);
  const comparisons = sources.map(file => {
    const copy = join(run.cwd, file); assert.ok(existsSync(copy), copy);
    assert.ok(readFileSync(file).equals(readFileSync(copy)), file);
    return { file, copy, equal: true };
  });
  return { entry_id: id, run_id: run.run_id, assertions: entry.assertions, artifact: run.artifact,
    candidate: run.candidate, comparisons, claim_limit: limit, whole_clause_pass: false };
};
const c = {
  owner: evidence('W5-0503-cron-native-controls', 'f', ['src/cron/runtime/CronRuntime.ts'],
    'Native runtime control/session ownership only; candidate CronTaskStore predates enum repair. No current complete closure or real Gateway drain claim.'),
  rollback: evidence('W5-0503-cron-admission-rollback', 'f', ['src/cron/runtime/CronRuntime.ts'],
    'Injected store admission failure and exact override rollback; older storage dependency and no cleanup-failure proof.'),
  commit: evidence('W5-0503-cron-terminal-failure', 'h', ['src/cron/runtime/CronFire.ts', 'src/cron/runtime/CronRuntime.ts'],
    'Failed terminal append and unknown/no replay on reconstructed runtime; storage dependency predates enum repair, no fsync/power-loss claim.'),
  stop: evidence('W5-0503-cron-shutdown', 'a', ['src/cron/runtime/CronRuntime.ts'],
    'Injected original iterator and exact abort/drain only; old storage dependency, no physical provider resource proof.'),
  sink: evidence('W5-0503-cron-observation', 'a', ['src/cron/runtime/CronRuntime.ts', 'src/agent/runtime/observation/EntityTracking.ts'],
    'One create fact and identity/revision in the shared memory sink; no durable domain source, cursor, watermark or all-entity completeness.'),
  actual: evidence('W5-0533-cron-actual-gateway-loop', 'ay', ['src/cli/ProjectAutomationBundle.ts', 'src/cron/runtime/CronManager.ts',
    'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronFire.ts', 'src/cron/storage/CronTaskStore.ts', 'src/cli/createLocalGateway.ts'],
    'Actual automation/Gateway/stdio AgentLoop and cold original run identity, deterministic local model. pilotdeck.ts entry wiring is a separate current-source inspection; no external delivery.'),
};
const a = {
  phases: evidence('W5-0503-ao-four-phase', 'x', ['src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/runtime/DiscoveryScheduler.ts',
    'src/always-on/storage/WorkCycleStore.ts', 'src/always-on/storage/DiscoveryPlanStore.ts', 'src/always-on/workspace/SnapshotCopyProvider.ts'],
    'Actual snapshot/tools and exact four phase identities, one parent history/cycle/cooldown; Gateway is injected, no native worktree/business patch.'),
  sink: evidence('W5-0503-ao-composed-rerun', 't', ['src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/tool/AlwaysOnReportTool.ts'],
    'Exact execute/report and same memory sink query; WorkCycleStore dependency predates final linkage-owner repair. No current whole closure or durable completeness.'),
  claim: evidence('W5-0503-ao-claim-failure', 'x', ['src/always-on/runtime/DiscoveryFire.ts'],
    'Repaired original execution claim failure clears context/override and preserves error before dispatch; independent W4 disposition remains pending.'),
  killed: evidence('W5-0503-ao-killed-process', 'x', ['src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/DiscoveryFire.ts'],
    'Actual killed original executing plan refuses cold replay; not automatic reconciliation or process-wide recovery completeness.'),
  prelude: evidence('W5-0503-ao-prelude-failure', 'x', ['src/always-on/runtime/DiscoveryFire.ts'],
    'Repaired original catalog-prelude error clears exact registration/override before Gateway effect; no cleanup failure injection.'),
  query: evidence('W5-0503-ao-state-query', 'a', ['src/always-on/storage/DiscoveryStateStore.ts', 'src/always-on/storage/AlwaysOnEventStore.ts'],
    'Cold original state/history, day budget and since/limit only; no complete Gateway domain source, cursor or retention contract.'),
  watcher: evidence('W5-0503-ao-watcher', 'f', ['src/always-on/runtime/SignalWatcher.ts'],
    'Injected original watcher handle debounce/cancel/close; no native recursive/Linux watcher claim.'),
  lease: evidence('W5-0503-ao-leases', 'h', ['src/always-on/runtime/ChannelLeaseRegistry.ts'],
    'Local project/channel/writer scope and expiry only; not a distributed or durable lease.'),
  actual: evidence('W5-0533-ao-actual-gateway-loop', 'az', ['src/cli/ProjectAutomationBundle.ts', 'src/always-on/runtime/AlwaysOnManager.ts',
    'src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/tool/AlwaysOnReportTool.ts', 'src/always-on/storage/WorkCycleStore.ts', 'src/cli/createLocalGateway.ts'],
    'Actual seeded-cycle rerun via Gateway/stdio AgentLoop/report callback, original parent linkage and cleanup; local model, no discovery or external effect in this case.'),
};
const mappings = [];
const add = (module, clause, selected, covered, remaining, anchors) => mappings.push({
  subrequirement_id: module + '/' + clause + '/BEHAVIOR', classification: 'EXISTING_EVIDENCE', covered, remaining,
  evidence: selected, anchors, report: 'reviews/clause-reuse-0533.md', owner: 'W5; independent review W4', whole_clause_pass: false,
});
const ca = ['src/cron/runtime/CronManager.ts:196', 'src/cron/runtime/CronManager.ts:205', 'src/cron/runtime/CronManager.ts:222'];
const cf = ['src/cron/runtime/CronFire.ts:145', 'src/cron/runtime/CronFire.ts:201', 'src/cron/runtime/CronFire.ts:211'];
const af = ['src/always-on/runtime/DiscoveryFire.ts:474', 'src/always-on/runtime/DiscoveryFire.ts:480',
  'src/always-on/runtime/DiscoveryFire.ts:542', 'src/always-on/runtime/DiscoveryFire.ts:581', 'src/always-on/runtime/DiscoveryFire.ts:583'];
add('cron', 'UNI-01', [c.owner, c.actual], 'Project runtime admission/control and formal automation owner to actual Gateway execution.', 'Other transport/profile owners and failure teardown remain separate.', ca);
add('cron', 'UNI-03', [c.commit, c.actual], 'Started/terminal persistence, failed terminal append unknown boundary, one cold original history without redispatch.', 'Older failure candidate storage dependency; rename failure needs current-source rerun, fsync and platform branches unproven.', cf);
add('cron', 'UNI-04', [c.actual], 'Production automation bundle selects native manager/runtime/storage with registered project and actual Gateway.', 'Entry source pilotdeck.ts is inspected separately; alternate injected providers/profiles unproven.', [...ca, 'src/cli/pilotdeck.ts:113', 'src/cli/pilotdeck.ts:162']);
for (const clause of ['ENTITY', 'UNI-05']) add('cron', clause, [c.owner, c.sink, c.actual], 'Original scheduled task retained, independent run-now child/history identity and selected fact revision.', 'No exhaustive scheduleComputationVersion/schema field matrix or all channel identity combinations.', ca);
add('cron', 'UNI-07', [c.stop, c.rollback, c.actual], 'Exact admitted run/session, stop drain, admission rollback and cold no replay in selected compositions.', 'Injected drain receipt uses old storage dependency; physical resource failure and all scheduler races remain separate.', cf);
for (const clause of ['PROJECTION', 'UNI-02', 'UNI-06']) add('cron', clause, [c.sink], 'One production mutation publishes exact original identity/revision into the same queryable memory sink.', 'Durable cold domain facts, full authorization/pagination/watermarks/retention and every entity family remain open.', ['src/cron/runtime/CronRuntime.ts', 'src/agent/runtime/observation/EntityTracking.ts']);
add('cron', 'UNI-08', [c.actual, c.sink], 'Actual local automation execution plus selected producer/query causality are separately evidenced.', 'These distinct cases do not prove a complete durable cross-entity observation chain.', ca);
add('always-on', 'UNI-01', [a.phases, a.actual], 'Native phase/store/workspace owner and real Gateway turn owner in selected compositions.', 'Alternate provider and external workspace business behavior remain separate.', af);
add('always-on', 'UNI-03', [a.phases, a.claim, a.killed], 'Claim-before-effect, original one-parent history/linkage, failed-claim cleanup and killed executing-plan no replay.', 'Web index writer races use separate existing repair evidence; multi-file transaction/power loss and reconciliation unproven.', af);
add('always-on', 'UNI-04', [a.actual, a.prelude], 'Formal bundle/native manager plus exact report callback and original context/override cleanup; prelude error cleanup.', 'Alternate storage providers and cleanup failures remain open.', af);
for (const clause of ['ENTITY', 'UNI-05']) add('always-on', clause, [a.phases, a.actual], 'Exact discovery/workspace/execute/report child IDs, original plan/cycle/report/history and project identity.', 'Apply identity has separate bounded receipt; not all combinations or external effect identities.', af);
add('always-on', 'UNI-07', [a.phases, a.claim, a.killed, a.watcher, a.lease], 'Selected lock/cooldown, context/override cleanup, no replay, local watcher and writer-lease resource scopes.', 'Native platform watchers, all cleanup failure paths and distributed resources remain open.', af);
for (const clause of ['PROJECTION', 'UNI-02']) add('always-on', clause, [a.sink], 'Selected execute/report facts queried by original phase IDs in the same memory sink.', 'Older cycle-store dependency explicitly bounded; no current full closure or durable source completeness.', af);
add('always-on', 'UNI-06', [a.query, a.sink], 'Native cold event since/limit and separately selected same-memory phase queries.', 'These distinct query paths do not establish Gateway durable domain completeness, cursor/watermark/retention semantics.', af);
add('always-on', 'UNI-08', [a.phases, a.actual, a.sink], 'Separate actual snapshot chain, actual AgentLoop rerun and selected observation causality.', 'No single case proves every effect and durable cross-entity source end to end.', af);

assert.equal(mappings.length, 20);
const patches = [];
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const mapping = mappings.find(value => value.subrequirement_id === row.subrequirement_id);
  if (!mapping) continue;
  assert.equal(row.whole_clause_pass, false); assert.equal(row.reuse_0533, undefined);
  row.reuse_0533 = { ...mapping, original_remaining_preserved: row.remaining };
  patches.push('@@\n-' + line + '\n+' + JSON.stringify(row));
}
assert.equal(patches.length, mappings.length);
console.log('*** Begin Patch\n*** Update File: ' + join(cwd, base, 'clauses.jsonl') + '\n' + patches.join('\n') + '\n*** End Patch');
