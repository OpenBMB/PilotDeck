import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const indexPath = join(base, 'reviews/remaining-disposition-3720.jsonl'), index = rows(indexPath);
const clauses = rows(join(base, 'clauses.jsonl')), runs = rows(join(base, 'runs.jsonl'));
assert.equal(runs.length, 662); assert.equal(clauses.length, 531);
const goal = 'src/goal/runtime/NativeGoalRuntime.ts', projection = 'src/goal/projection/GoalProjection.ts';
const spec = {
  MAN: ['Native session GoalPort declares forSession, borrowed transcript.recordSessionEvent and projections.snapshot;1830 validates missing methods before append. SessionGoalBundle passes original session storage and observation.', 'Instance-local host-structural-1 checks occur during construction;full pre-factory graph,implementation selection and rollback validation remain shared assembly ownership.', [[goal, 'this.moduleAssembly = domainModuleAssembly'], ['src/cli/SessionGoalBundle.ts', 'goalManager: createNativeGoalRuntime']]],
  CALL: ['Native create/edit/pause/resume/complete/block/clear/recreate and stale CAS are covered by local-ag;local-as proves pending failed commit releases only queued successor.3970 adds native invalid block and closed original writer refusal with unchanged durable bytes/snapshot/observations.', 'Typed GoalPort has no independent cancellation or retry protocol. No external replacement/disconnect matrix;commands queue per runtime and session owner controls admission.', [[goal, 'private async update('], [goal, 'private enqueue<Result>']]],
  LIFE: ['One stable session handle,serialized mutationTail,borrowed writer/projections,no Goal-owned timer or dispose.3970 calls two commands after original native writer close;both refuse and original cold paused snapshot remains unchanged.', 'Runtime has no stop/dispose admission gate or public drain handle;actual session replacement must stop tool admission and await admitted work through session owner. No physical provider cleanup inferred.', [[goal, 'private mutationTail:'], [goal, 'return this.handle;']]],
  ENTITY: ['Original goal ID/session scope and revisions are retained across native events and snapshots.1610 reconstructs original blocked state in two child processes;1970 shares one sink and exact producer sequence across four domains.', 'goal.changed observation contains before/after goal revision but no durable transcript sequence/commit receipt/event reference. No default durable goal EntitySource,retention or complete historical query proof.', [[goal, 'entityChange: { entity:'], [projection, 'if (entry.revision !== state.revision + 1)']]],
  PERSIST: ['recordSessionEvent is awaited before observation.1610 native cold-process replay and1780 v1 checkpoint/version fallback/invalid-state refusal are concrete;3970 invalid projection and closed writer cannot alter native log or observation.', 'Projection version1 is independent of transcript format and external wire versions. No crash/fsync,power-loss,ACK-loss or cross-runtime atomic CAS guarantee;native session persistence remains W1 authority.', [[goal, 'await this.options.transcript.recordSessionEvent'], [projection, 'version: 1,']]],
  TYPES: ['Native GoalPhase/GoalUpdate,GoalConflictError and Goal projection v1 are separate from host-structural-1.1780 rejects malformed checkpoints/replay;local-ag covers supported operations and stale revision.', 'No proof of complete Module2.0/Gateway/ACP version/error mapping or malformed external command matrix. TypeScript action union alone is not a runtime transport validator.', [['src/goal/protocol/types.ts', 'export type GoalUpdate'], ['src/goal/protocol/errors.ts', 'export class GoalConflictError']]],
  PROJECTION: ['Goal state derives from goal_changed;1780 verifies checkpoint fallback and invalid replay leaves admitted projection.1970 proves source snapshot read-only and fresh sink lacks old goal history;local-ba actual Gateway exposes this gap.', 'Snapshot recovery is not durable entity-history recovery. No default goal source watermarks,retention/completeness or cross-domain causal ordering;live observation query must retain process_local/unavailable limits.', [[projection, 'reduce(state, entry)'], [goal, 'this.options.projections.snapshot([GOAL_PROJECTION_NAME])']]],
  CONF: ['Actual SessionGoalBundle passes shared native writer/projections;local-ba actual stdio AgentLoop goal tool reaches Gateway live query.1610 two fresh children and1780 native JSONL/checkpoint fixtures exercise real local storage.', 'Deterministic model and explicit reconstruction do not establish all production profiles,external Module implementations,full createSession replacement or real provider failure behavior. Windows excluded.', [['src/cli/SessionGoalBundle.ts', 'transcript: this.options.storage.transcript'], [goal, 'export function createNativeGoalRuntime']]],
  RUNTIME: ['Goal writes only goal_changed through borrowed transcript and reads shared projection;local-as pending refusal remains invisible;3970 native validation/closed writer failure leaves committed state stable and queue usable before closure.', 'Goal itself does not own Context,Request,model execution or session completion barrier. No invented Goal transaction spans those owners;full session lifetime/commit receipt propagation remains shared owner work.', [[goal, 'private async append('], [goal, 'this.mutationTail = run.then']]],
  EXT: ['Native session extension uses typed GoalPort;SessionGoalBundle injects original storage/observation without acquiring provider resources.1830 borrowed dependencies remain usable and missing methods refuse.', 'External module replacement,tool invocation admission and session lifecycle belong injecting owners;frontend excluded. This source inspection does not certify every backend or full extension graph.', [['src/cli/SessionGoalBundle.ts', 'compose(): SessionGoalBundleResult'], [goal, 'forSession(sessionId: string)']]],
  CODE: ['Scoped TS uses typed domain snapshots,one enqueue helper and explicit awaited commit before copied observation. Native projection validation and checkpoint codec are reused rather than shadow storage;3970 focused strict noEmit is0/1336.', 'Scoped semantic read and focused compiler do not sign off repository style/build. Unknown transport actions need original protocol validator;do not infer runtime validation from type unions.', [[goal, 'private enqueue<Result>'], [projection, 'checkpoint: {']]],
  'UNI-01': ['Session GoalPort owns command sequencing;shared transcript owns durable facts and SessionProjectionDriver owns derived goal state.1610/1780/1970 distinguish native recovery from process-local observations.', 'No independent Goal history authority or default durable source is introduced. Session storage and shared query contracts retain original owners.', [[goal, 'state: [{ entity: "goal"'], [projection, 'name: GOAL_PROJECTION_NAME']]],
  'UNI-02': ['Original RuntimeObservation child carries session/turn,goal ID,before/after revision.1970 shares one trace and contiguous live producer sequence;local-ba actual tool/Gateway path queries same live sink.', 'Producer ordering is process-local,not business causality or durable watermark. No observation-to-original transcript event/receipt linkage or complete historical producer lifecycle acceptance.', [[goal, '(RuntimeObservation.current() ?? this.options.observation)'], [goal, 'action: goal?.phase']]],
  'UNI-03': ['One append boundary awaits original transcript before emitting observation;local-n/local-as reject before commit with no visible mutation.3970 native invalid event and closed writer refusal preserve source bytes/mtime.', 'mutationTail is per runtime,not cross-owner transaction. Crash/ACK-loss and distributed CAS are untested;no arbitrary retry after uncertain original commit.', [[goal, 'await this.options.transcript.recordSessionEvent'], [goal, 'const run = this.mutationTail.then']]],
  'UNI-04': ['1830 exact native manifest/session scope/providers and missing consumed methods before append;local-ak actual SessionGoalBundle composes original shared storage.', 'Full pre-factory graph and alternate implementation activation/replacement are not established by per-instance construction records.', [[goal, 'constructor(private readonly options'], ['src/cli/SessionGoalBundle.ts', 'sessionId: this.options.sessionKey']]],
  'UNI-05': ['local-ag exact revisions1..9 and preserved identity across clear;1610 cold goal ID/revision/block reason/max rounds;1970 exact shared live entity identities without replay.', 'Observation has before/after revision but no durable event sequence/receipt or explicit operation attempt. Caller correlation is not a substitute for persisted causal relation.', [[goal, 'beforeRevision: previous.revision, afterRevision: revision'], [projection, 'Goal snapshot revision must match']]],
  'UNI-06': ['1780 current checkpoint version fallback;local-ba Gateway runtime-live pagination/foreign scope refusal and cold unavailable domain history;1610 read-only cold reconstruction and1970 fresh-sink gap.', 'Durable session.entry visibility is not complete goal history. No default goal EntitySource or full external protocol compatibility matrix;query owner must retain source-specific incompleteness.', [[projection, 'decode: (value) => parseGoalStateSnapshot'], [goal, 'private snapshot()']]],
  'UNI-07': ['Only per-runtime mutationTail and stable handle are local authority;getSnapshot reads shared projection.3970 queued successor survives invalid block;closed original writer causes two explicit refusals,no hidden copy authority.', 'No runtime-global CAS or admission fence claimed. Runtime does not own writer/projection disposal;session owner must enforce actual lifetime.', [[goal, 'private readonly handle: GoalSessionPort'], [goal, 'private mutationTail:']]],
  'UNI-08': ['Named original local-ag/as/ak/ba/n,1610,1780,1830 and1970 evidence maps to exact requirements;3970 adds one missing native lifecycle/validation assertion instead of rerunning prior suites.', 'Bounded source correspondence excludes changed shared dependencies;no whole clause or parent acceptance. Other-domain parents and actual environment/owner obligations remain open.', [[goal, 'export class NativeGoalRuntime'], [projection, 'export function createGoalProjectionDefinition']]],
};
const roots = ['r0503-local-ag', 'r0503-local-as', 'r0503-local-ak', 'r0503-local-ba', 'r0503-local-n',
  'r0503-goal-checkpoint-boundary-a', 'r0503-session-domain-cold-process-a', 'r0503-task-goal-manifest-b', 'r0503-domain-shared-sink-d'];
const comparisons = roots.map(name => {
  const root = join(artifacts, name), manifest = JSON.parse(read(join(root, 'candidate.json')));
  const files = manifest.files.filter(f => f.startsWith('src/goal/') || f === 'src/cli/SessionGoalBundle.ts');
  assert.ok(files.length);
  for (const file of files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), name + ':' + file);
  return { candidate: root, equal_selected_sources: files, whole_dependency_closure_accepted: false };
});
const runRoot = join(artifacts, 'r3300-goal-native-refusal-3970-a'), run = JSON.parse(read(join(runRoot, 'receipt.json')));
assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 1); assert.deepEqual(run.drift, []);
for (const line of run.passing) assert.ok(read(run.artifact).split('\n').includes(line));
const types = JSON.parse(read(join(runRoot, 'focused-types-3810.json'))); assert.equal(types.diagnostics, 0);
const report = 'reviews/goal-disposition-3980.md', structured = 'reviews/goal-disposition-3980.jsonl';
const output = Object.entries(spec).map(([key, [covered, remaining, locations]]) => {
  const id = 'goal/' + key, parent = index.find(r => r.parent_id === id); assert.ok(parent);
  const anchors = locations.map(([path, text]) => { const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0, text); return { path, line: line + 1, text }; });
  const evidence = parent.subrequirements.flatMap(r => r.existing_evidence).filter(r => r.names.length).map(r => {
    assert.ok(existsSync(r.artifact));
    for (const n of r.names) assert.ok(read(r.artifact).includes(n.name));
    return { run_id: r.run_id, artifact: r.artifact, names: r.names, clause_pointer: r.clause_pointer, interpretation: 'Named original historical assertion,not new execution/current full dependency closure' };
  });
  return { id: 'W5-3980-' + id, parent_id: id, exact_requirements: parent.subrequirements.map(r => ({ id: r.id, requirement: r.requirement })),
    bounded_coverage: covered, remaining_requirement: remaining, source_anchors: anchors, evidence,
    supplement: { run_id: run.run_id, artifact: run.artifact, assertions: run.passing, scope: 'Native invalid block commit/queued successor/closed writer/cold snapshot only' },
    source_correspondence: comparisons, windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false, local_exhaustion_claimed: false };
});
assert.equal(output.length, 19);
// Receive the concrete independent declaration receipt without rerunning its case.
const peerPath = join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/workflow-surface-review-2216.json');
const peer = JSON.parse(read(peerPath)); assert.equal(peer.status, 'INDEPENDENTLY_VERIFIED_BOUNDED_DECLARATION_REPAIR');
assert.equal(peer.run.exit_code, 0); assert.equal(peer.run.counts.pass, 1); assert.deepEqual(peer.run.captured_drift, []);
let preservationCount = 0;
for (const p of [...peer.run.preservation, ...peer.behavior_source_preservation]) {
  assert.ok(readFileSync(p.source).equals(readFileSync(p.copy))); assert.equal(statSync(p.source).mtimeMs, p.mtime_ms); preservationCount++;
}
for (const a of peer.run.passing_anchors) assert.equal(read(peer.run.log).split('\n')[a.line - 1], a.text);
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), output.map(JSON.stringify).join('\n'));
add(join(base, report), `# W5 Goal Requirement Reconciliation3980

All19 Goal parents/57 exact texts are matched to concrete source anchors and named original assertions. Nine historical candidates have byte-equal captured Goal sources (and SessionGoalBundle where captured);this does not imply equality of shared transcript/projection/Gateway dependencies.1610 proves explicit reconstruction in two fresh child processes;1780 proves native checkpoint fallback/replay refusal;1970 is actual four-domain shared-sink evidence. These are reused without rerun. Local-ba is actual stdio AgentLoop/Gateway query evidence,not merely an interface check.

New3970 native JSONL test passes1/1,drift[],focused strict0/1336. Invalid blocked-goal projection admission does not change committed bytes/mtime,snapshot or observation. A queued valid pause survives another invalid block and commits exactly revision2. After borrowed native writer close,two queued original commands explicitly reject;no goal mutation/observation/log rewrite occurs. Cold native reconstruction retains the original paused goal. No injected append stub,no new retry or owner repair,no production changes. This fills a specific lifecycle/validation assertion;it is not fsync/crash/ACK-loss or full session teardown proof.

Goal mutationTail is per instance,writer/projection are borrowed,and session owner gates actual admission/drain. Observation after commit carries goal ID,before/after revision and caller correlation,but no durable transcript sequence/original commit receipt. Fresh entity sink cannot reconstruct prior Goal observations;durable session.entry is not complete Goal EntitySource. Full assembly graph,alternate implementations/protocol mappings and actual replacement profiles remain original-owner obligations. Windows USER_EXCLUDED_NOT_TESTED.

W4 R49-3810 independently confirms only the exact six-method declaration repair. Its actual1/1 receipt,TAP anchor and${preservationCount} byte/mtime preservation records are checked without rerun. Later current WorkflowRun WF03 delta is explicitly excluded by the peer report;WF03 remains pending independent review. The historical pause case invokes start again,not resume directly;source alias correspondence is preserved without inventing an independent resume execution.

663 unique W5 run records/531 clauses/177 parents;76 parents detailed and101 other-domain parents remain. Selected W5 green names351,W6 repaired groups63,provider sends10. No parent/global acceptance or local-exhaustion claim;goal ACTIVE.
`);
add(join(base, 'reviews/workflow-surface-received-3980.json'), JSON.stringify({ id: 'W5-3980-RECEIVE-R49', peer: peerPath,
  status: peer.status, run: peer.run.id, log: peer.run.log, counts: peer.run.counts, preservation_entries_checked: preservationCount,
  source_scope: 'Frozen3810 declaration only;current WF03 delta excluded', WF03_accepted: false, production_edits: [], new_execution: false, whole_clause_pass: false }, null, 2));
for (const before of read(indexPath).trimEnd().split('\n')) {
  const row = JSON.parse(before), item = output.find(r => r.parent_id === row.parent_id); if (!item) continue;
  row.goal_reconciliation_3980 = { report, structured, coverage: item.bounded_coverage, remaining: item.remaining_requirement, whole_clause_pass: false };
  replace(indexPath, before, JSON.stringify(row));
}
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!row.subrequirement_id.startsWith('goal/')) continue;
  const item = output.find(r => row.subrequirement_id.startsWith(r.parent_id + '/')); assert.ok(item);
  row.goal_reconciliation_3980 = { report, structured, covered: item.bounded_coverage, remaining: item.remaining_requirement,
    native_refusal_run: run.run_id, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
append(join(base, 'runs.jsonl'), [{ ...run, receipt: join(runRoot, 'receipt.json'), review_report: report, focused_types: types, independent_disposition: 'AUTHOR_EXECUTED_PENDING_W4' }]);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: 'W5-3980-GOAL-NATIVE-REFUSAL', owner: 'W4', status: 'AUTHOR_EVIDENCE_READY_PENDING_INDEPENDENT_REVIEW', run_id: run.run_id, report,
    request: 'Review native invalid projection/queued successor/closed original writer/cold snapshot scope;no full Goal or session-lifetime acceptance', cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: 'W5-3980-RECEIVE-R49', status: peer.status, report: 'reviews/workflow-surface-received-3980.json',
    supersedes: 'W5-3830-WORKFLOW-SURFACE-REPAIR', historical_request_retained: true, WF03_accepted: false, cross_chat_message_sent: false, whole_clause_pass: false },
]);
append(join(base, 'changes.jsonl'), [{ id: 'W5-3980-GOAL-RECONCILIATION', production: [], new_runs: [run.run_id],
  parents: 19, exact_requirements: 57, detailed_parents: 76, remaining_parent_reconciliation: 101, w5_runs: 663,
  selected_w5_green_names: 351, bounded_w6_repaired_groups: 63, provider_sends: 10, queue_rows: 178, report, whole_clause_pass: false }]);
const update = 'Checkpoint3980:19 Goal parents/57 texts matched;captured Goal sources equal nine historical candidates,shared dependencies not accepted. New3970 native invalid-block/queued successor/closed writer/cold snapshot1/1,strict0/1336,no production edit. W4 R49 frozen3810 declaration1/1 consumed with exact TAP/preservation;WF03 remains separate pending.663 runs/531 clauses/178 queue,351 W5 names/63 W6 repaired groups/provider10;76 detailed/101 other parents remain,goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ parents: output.length, exact_requirements: 57, new_run: run.run_id, preservation_entries_checked: preservationCount, w5_runs: 663, goal: 'ACTIVE' }));
