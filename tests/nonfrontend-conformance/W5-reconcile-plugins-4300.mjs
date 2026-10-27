import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 691); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 194);
const indexPath = join(base, 'reviews/remaining-disposition-3720.jsonl'), index = rows(indexPath);
const parents = index.filter(r => r.parent_id.startsWith('plugins/')); assert.equal(parents.length, 20);
const runtime = 'src/extension/plugins/runtime/PluginRuntime.ts', registry = 'src/extension/plugins/runtime/PluginRegistry.ts';
const project = 'src/cli/ProjectRuntimeResourcesBundle.ts', session = 'src/cli/ProjectSessionRuntimeBundle.ts';
const resolver = 'src/context/extension/PluginRuntimeExtensionResolver.ts';
const common = {
  lifecycle: '4290 new PL04:public dispose seals refresh/style but while original full refresh waits native manifest read,all three contribution acquire methods still accept generation1 leases and extend disposal. Registry remains active until refresh finishes.0/1 strict0/1336,no production repair.',
  protocol: 'No complete remote plugin/MCP/LSP/Module v2/Gateway/ACP effective-resource manifest or compatibility acceptance. Local contribution publication/registration is not remote activation or business effect receipt.',
  observation: 'Registry generation/leases/retirement are process-local;shared sink is best-effort owner-fact copy,not durable activation journal,retained EntitySource watermark or cold completeness.',
};
const spec = {
  MAN: ['1840 validates duplicate exact plugin identity before publication/disposal;package version remains metadata. Project resources inject paths/builtins/observation;1790 production project-session composition acquires exact contribution lease and awaits rollback release.', common.protocol, [[project, 'const pluginRuntime = new PluginRuntime'], [registry, 'validateModuleAssembly(plugins.map']]],
  CALL: ['1730 native disk reload keeps session/catalog old bodies and copy isolation;1590/1680 native style reload and drain;1790 rollback release/cause;1840 duplicate admission. Existing named command precedence and style preservation reused.', common.lifecycle + ' ' + common.protocol, [[runtime, 'acquireSessionContributions('], [runtime, 'async refreshWithReport()']]],
  LIFE: ['1730 disposal waits both original leases and rejects acquisition after Registry draining.1590/1680 style stop seals later reload and drains both admitted reads,including caught first read refusal. W4 independent3/3 and1/1 reused.', common.lifecycle + ' Failed retired disposer stays retained/draining without replay(PL01 separate original evidence);no physical external-resource release proof.', [[runtime, 'const pendingRefresh = this.refreshPromise;'], [runtime, 'await this.registry.dispose();']]],
  ENTITY: ['1840 separate name/source identity,optional manifest package version and process-local generation. local-aa original sink publish1/2 and exact object lease-delayed retirement;1730 consumer generation retained across native reload.', common.observation + ' Hook identity/TCP suite is historical evidence only;not rerun or adopted as full current transport closure.', [[registry, 'instanceId: `${plugin.name}@${plugin.source}`'], [registry, 'const generation = ++this.generation;']]],
  PERSIST: ['1840 assembly validation precedes map replacement;malformed active disk staging retains old generation. local-aa lease prevents original disposer until release. Loader reads disk;there is no second durable activation ledger.', common.observation + ' Current registry state is live authority;restart reloading disk does not recreate historical activation/disposal receipts.', [[runtime, 'if (stagedFailures.some'], [registry, 'persistenceOwner: "Plugin files; registry holds no durable activation history"']]],
  TYPES: ['Registry/public consumer APIs and snapshot semantics anchored;1840 version/identity distinction.1730 native resolver retains command/skill body;1980 actual SDK session prompt/read_skill consume same body. W4 style receipt remains bounded.', common.protocol + ' ' + common.lifecycle, [[runtime, 'export type PluginSessionContributionSnapshot'], [runtime, 'export type PluginCommandCatalogSnapshot']]],
  ACTIVATION: ['Original named native command precedence and style preservation;1730 native disk refresh advances new generation while old lease body remains;1980 actual session prompt/read_skill same retained skill body. Failed staging keeps publication.', 'Original bundle metadata/loading success does not validate every bundled instruction body or remote capability activation. Hook3930 actual example stdin audit and3800 SOP paths have separate bounded support evidence. ' + common.protocol, [[runtime, 'const replacement = this.registry.replaceAll(plugins);'], [runtime, 'return renderSkillContent(skill.content, skill.path);']]],
  PROJECTION: ['local-aa same original RuntimeEntityStore sees publish1/2 and no confirmed retirement before exact lease release;registry.list query adds no event.1840 duplicate rejection preserves original sink.1730 command copy mutation cannot alter resolver.', common.observation + ' No query-driven reverse commit or durable source reload demonstrated.', [[registry, 'private observe('], [registry, 'list(): PilotDeckLoadedPlugin[]']]],
  CONF: ['1790 actual ProjectSessionRuntimeBundle with native PluginRuntime gates failed composition on release;1730 native loader/resolver;1980 actual SDK session prompt/read_skill.1590/1680 W4 independent source-captured native read cases.', 'Injected builtin callbacks and local deterministic session paths are bounded;no complete actual Gateway external plugin graph. Shared session/tool/SDK sources may drift and are explicitly listed below. ' + common.protocol, [[session, 'runtime.pluginRuntime.acquireSessionContributions'], [project, 'this.resources.pluginRuntime = pluginRuntime;']]],
  RUNTIME: ['Project session resources retain plugin contribution lease;1790 release waits original gate and preserves router error plus cleanup(false) as result_unknown aggregate while other owners drain.1730 disposal waits both retained consumer generations.', 'Callback result,lease release,registry disposal and Transcript/Request commits are distinct. Full live tool/hook/MCP session end-to-end completion ledger unproven. ' + common.lifecycle, [[session, 'resources.add("plugin contribution lease", extensionLease.release);'], [registry, 'const results = await Promise.allSettled(pending)']]],
  EXT: ['Original extension registration handle revokes only own tool and retains borrowed project registry. Existing production factory activation rollback retains old generation;1790 native project lease rollback;1730 resolver snapshot/copy semantics.', common.protocol + ' Raw createView/snapshot are not resource leases. No UI/frontend or every alternate extension lifecycle assurance.', [[runtime, 'createView(additional:'], [runtime, 'release: () => lease.release(),']]],
  CODE: ['Scoped Registry/Runtime sources inspected for publication,exact object leases,drain and retained failed owner.4290 strict sole-root0/1336 and six historical selected source closures equal. Existing tests reused instead of full suite.', 'No whole-repository style/build acceptance or full dependency closure acceptance. No production edit in this supplement;new red remains actionable.', [[registry, 'export class PluginRegistry'], [runtime, 'export class PluginRuntime']]],
  'UNI-01': ['Project Runtime stages disk manifests/contributions;Registry owns exact instances/generation/lease counts;executor owns callback effects.1730 native consumers retain old body;1840 separates package metadata and live registry identity.', common.protocol + ' Contribution snapshot does not acquire independent remote runtime authority.', [[registry, 'private readonly pluginLeaseCounts'], [runtime, 'private async performRefreshWithReport()']]],
  'UNI-02': ['local-aa shared sink ties publish revisions and exact old-object retirement;1840 rejected duplicate changes neither sink nor disposer. Source observation has trusted project scope and process-local generation.', common.observation, [[registry, 'name/source'], [registry, '"plugin.generation"']]],
  'UNI-03': ['1840 only validates/publishes generation once per replacement;1730 session/catalog releases are cached and original resources drain after both. Failed retired owner promises retained;no replay on later total dispose.', 'Generation commit is volatile map publication,not durable transaction. Refresh may publish before retirement error returns;do not interpret rejection as rollback after publication. ' + common.observation, [[registry, 'this.plugins.clear();'], [registry, 'this.pendingDisposals.set(plugin, disposal);']]],
  'UNI-04': ['ProjectRuntimeResourcesBundle constructs PluginRuntime from builtin paths/project/observation;ProjectSessionRuntimeBundle refreshes then acquires exact lease.1790 actual production composition verifies rollback ordering;1980 actual session contribution body.', common.protocol + ' Full current assembly closure not implied by selected plugin-source equality;shared drift listed.', [[project, 'const pluginRuntime = new PluginRuntime'], [session, 'await runtime.pluginRuntime.refresh();']]],
  'UNI-05': ['1840 package version999-future/0-local remains metadata while same name different source coexist at generation1.1730 generation pin survives native disk refresh. local-aa disposal refers to exact old object rather than equal name.', 'Generation resets per process;no durable operation/parent execution ledger. Hook scope/operation transport identity has historical local TCP evidence only. ' + common.observation, [[registry, 'const retired = previous.filter'], [registry, 'const activePlugin = this.plugins.get']]],
  'UNI-06': ['1730 resolver command copies and original skill/catalog bodies survive reload;1840 list/currentGeneration remain unchanged on invalid assembly;local-aa list is observation-free. Existing native precedence selected names retained.', common.observation + ' Legacy snapshot includes broader resource metadata than consumer-specific snapshots;not full remote capability inventory or ACL/pagination protocol.', [[runtime, 'snapshotSessionContributions():'], [runtime, 'snapshotCommandCatalog():']]],
  'UNI-07': ['Registry live active/retired/lease/pending-disposal state is owned locally. Failed disposal retains original rejected promise;1730 release/dispose stable;1680 tracks both admitted style operations before disposal.', common.lifecycle + ' No cross-process coordinator or persisted activation/disposal state.', [[registry, 'private readonly pendingDisposals'], [runtime, 'private readonly pendingStyleReloads']]],
  'UNI-08': ['All20 plugin parents/60 exact requirement texts map to current anchors and named existing assertions. Six focused candidates equal selected plugin sources;local-aa registry equal with Runtime drift explicitly excluded. W4 independent3/3+1/1 reused;only missing full-refresh shutdown assertion executed.', 'No parent/global PASS or local exhaustion. PL04 needs independent review and explicit repair authorization. Original style/fixture/registry reds retained;no suites rerun or external calls.', [[registry, 'export class PluginRegistry'], [runtime, 'export class PluginRuntime']]],
};
// Use the concrete identity anchor, without treating package metadata as causal identity.
spec['UNI-02'][2][0] = [registry, 'const id = `${plugin.name}@${plugin.source}`;'];
assert.equal(Object.keys(spec).length, 20);
const roots = ['plugin-style-lifecycle-c', 'plugin-style-lifecycle-d', 'plugin-consumer-lease-b', 'plugin-composition-rollback-b', 'plugin-assembly-admission-b', 'plugin-skill-session-c', 'local-aa'];
const comparisons = roots.map(name => {
  const root = join(artifacts, 'r0503-' + name), manifest = JSON.parse(read(join(root, 'candidate.json')));
  const selected = manifest.files.filter(f => f.startsWith('src/extension/plugins/') || f === resolver);
  const changed = selected.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
  assert.deepEqual(changed, name === 'local-aa' ? [runtime] : []);
  const shared = ['src/cli/ProjectSessionRuntimeBundle.ts', 'src/cli/SessionToolCompositionBundle.ts', 'src/cli/createLocalGateway.ts', 'packages/sdk/src/embedded.ts'].filter(f => manifest.files.includes(f));
  return { candidate: root, equal_selected_sources: selected.filter(f => !changed.includes(f)), changed_selected_sources: changed,
    drift_disposition: name === 'local-aa' ? 'Only original Registry observation assertion reused;captured Runtime predates style repair' : 'Selected plugin/resolver source equality only',
    shared_sources: shared.map(file => ({ file, equal: readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))) })), whole_dependency_closure_accepted: false };
});
const peerPath = join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/plugin-style-lifecycle-review-1104.json'), peer = JSON.parse(read(peerPath));
assert.equal(peer.disposition, 'INDEPENDENTLY_VERIFIED_BOUNDED'); assert.deepEqual(peer.blocking_findings, []);
for (const r of peer.independent_runs) {
  assert.equal(r.exit_code, 0); assert.equal(r.counts.fail, 0); assert.ok(read(r.log).includes('# pass ' + r.counts.pass));
  for (const file of [runtime, 'src/extension/plugins/loading/PluginLoader.ts', 'src/extension/plugins/loading/PluginCommandLoader.ts']) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(r.snapshot, file))), file);
}
const runRoot = join(artifacts, 'r3300-plugin-refresh-admission-4290-a'), run = JSON.parse(read(join(runRoot, 'receipt.json'))), types = JSON.parse(read(join(runRoot, 'focused-types-3810.json')));
assert.equal(run.exit_code, 1); assert.equal(run.counts.fail, 1); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const file of JSON.parse(read(run.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(runRoot, file))), file);
const log = read(run.artifact); assert.ok(log.includes('"stateDuringDrain":"active"'));
for (const method of ['acquireSessionContributions', 'acquireCommandCatalog', 'acquireContributionSnapshot']) assert.ok(log.includes(`"method":"${method}","accepted":true,"generation":1`));
assert.ok(log.includes('"disposedBeforeLateRelease":false,"finalState":"disposed","reads":1'));
function anchor(path, text) { const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0, path + ':' + text); return { path, line: line + 1, text }; }
const report = 'reviews/plugins-disposition-4300.md', structured = 'reviews/plugins-disposition-4300.jsonl';
const defect = { id: 'W5-PL-04', canonical_id: 'W5-PL-04', status: 'OPEN_AUTHOR_COUNTEREXAMPLE', owner: 'W5 plugin;coordinator repair delegation/W4 review pending', source: runtime,
  summary: 'Public dispose accepts new contribution leases while draining an admitted full refresh', first_red: run.run_id, report,
  proven: common.lifecycle, remaining: 'Native exact manifest read gate and three direct public acquire methods;not actual external plugin or Gateway ingress. Existing Registry drain is correct once entered. No automatic retry or production repair.',
  source_anchors: [anchor(runtime, 'this.disposalRequested = true;'), anchor(runtime, 'await pendingRefresh?.catch'), anchor(runtime, 'const lease = this.registry.acquire();'), anchor('docs/architecture/module-entity-contract.zh.md', 'ready 之前不接单；stop_accepting 后拒绝新工作')],
  production_repair: false, repair_authorized: false, original_global_findings_denominator_unchanged: true, whole_clause_pass: false };
const output = parents.map(parent => {
  const [covered, remaining, locations] = spec[parent.parent_id.slice(8)];
  const evidence = parent.subrequirements.flatMap(r => r.existing_evidence).filter(r => r.names.length).map(r => {
    assert.ok(existsSync(r.artifact)); for (const n of r.names) assert.ok(read(r.artifact).includes(n.name), n.name);
    return { run_id: r.run_id, artifact: r.artifact, names: r.names, interpretation: 'Historical named original assertion rechecked;not current full closure or new execution' };
  });
  return { id: 'W5-4300-' + parent.parent_id, parent_id: parent.parent_id, exact_requirements: parent.subrequirements.map(r => ({ id: r.id, requirement: r.requirement })),
    bounded_coverage: covered, remaining_requirement: remaining, source_anchors: locations.map(([p,t]) => anchor(p,t)), evidence, source_correspondence: comparisons,
    peer: { report: peerPath, disposition: peer.disposition, runs: peer.independent_runs.map(r => ({ id: r.id, counts: r.counts, log: r.log })), limits: peer.limits },
    supplement: { defect, run: { ...run, receipt: join(runRoot, 'receipt.json') }, focused_types: types },
    residual_disposition: { local_action: 'PL04 minimum direct boundary first-red captured;fix requires new authorization. Full refresh/style winner and additional native failure interleavings remain local unexecuted,not environment blocked.',
      shared_owner: 'W3 Tool/Session registration and W4 Session/Context;W6 wire/remote adapters independent review', environment: 'No remote plugin/provider/channel calls;Windows USER_EXCLUDED_NOT_TESTED' },
    whole_clause_pass: false, local_exhaustion_claimed: false };
});
assert.equal(output.flatMap(r => r.exact_requirements).length, 60);
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), output.map(JSON.stringify).join('\n'));
add(join(base, report), `# W5 Plugin Reconciliation4300

All20 plugin parents/60 exact texts mapped to current owner/source anchors and named historical evidence.136 detailed parents now156;21 remain(skills20,support-product1).177 parents/531 subrequirements unchanged. No parent/global PASS or local exhaustion.

PL04 OPEN_AUTHOR_COUNTEREXAMPLE.4290-a0/1 strict0/1336,drift[]. Actual native plugin manifest read held during admitted full refresh. Public dispose sets disposalRequested and correctly rejects new refresh/style requests,while Registry remains active pending that original refresh. Session,catalog and deprecated snapshot acquisition all admit generation1 leases after shutdown starts. Disposal waits until those new leases are explicitly released,then finishes disposed. One manifest read;all handles safely released in final cleanup. This is a stop-accepting gap,not a physical external-resource leak assertion. New red/candidate/log/types retained;no production edit or repair authorization.

1730 native disk loader/resolver keeps old consumer command/skill body across refresh and waits both leases.1790 production project-session rollback waits native lease release,preserves original admission error and cleanup false as result_unknown aggregate,drains remaining owners.1840 duplicate identity rejects before publication/disposal and package version remains metadata.1590/1680 style drain has separate independent W4 captured runs3/3 and1/1;source Runtime/Loader/CommandLoader still equal. New PL04 does not invalidate those narrow style results.

Six focused plugin candidates retain equal selected plugin/resolver files. local-aa has equal Registry but old Runtime predates style repair;only its direct Registry observation assertion reused. Shared Session/Tool/Gateway/SDK source equality or drift recorded separately;no whole closure. Original82-case current plugin log located but not rerun or adopted as full current acceptance. Original1600 selected precedence/style names remain historical;its old Runtime correspondence does not silently upgrade after repair. Original PL01 disposed-on-failure/failed-retired-owner evidence remains separate;PL02/PL03 W4 bounded review is retained even though older root status fields say pending.

Generation,exact plugin object leases and retirement map are live-only. Observations are best-effort owner-fact copies,not durable activation journal or source watermark. Local manifest/body loading and session registration are not full remote plugin/MCP/LSP activation or business receipts. Full-refresh/style publication winner and more local failure interleavings remain unexecuted;not declared environmental blockers. W3/W4 session/tool cleanup and W6 wire acceptance remain separate owners. Windows USER_EXCLUDED_NOT_TESTED.

692 unique W5 runs/372 selected W5 green names/195 coordination rows;156 detailed/21 remaining.65 W6 repaired groups/provider10/original67 findings and1096 parents unchanged. AO23/TASK01 repairs pending W4 exact review. Goal ACTIVE.
`);
for (const before of read(indexPath).trimEnd().split('\n')) { const row = JSON.parse(before), item = output.find(r => r.parent_id === row.parent_id); if (!item) continue;
  row.plugins_reconciliation_4300 = { report, structured, coverage: item.bounded_coverage, remaining: item.remaining_requirement, whole_clause_pass: false }; replace(indexPath,before,JSON.stringify(row)); }
for (const before of read(join(base,'clauses.jsonl')).trimEnd().split('\n')) { const row = JSON.parse(before); if (!row.subrequirement_id.startsWith('plugins/')) continue;
  const item = output.find(r => row.subrequirement_id.startsWith(r.parent_id+'/')); assert.ok(item);
  row.plugins_reconciliation_4300 = { report, structured, covered: item.bounded_coverage, remaining: item.remaining_requirement, whole_clause_pass: false }; replace(join(base,'clauses.jsonl'),before,JSON.stringify(row)); }
append(join(base,'runs.jsonl'), [{ ...run, receipt: join(runRoot,'receipt.json'), focused_types: types, review_report: report }]);
append(join(base,'defects.jsonl'), [defect]);
append(join(base,'coordination-requests.jsonl'), [{ request_id: 'W5-4300-PL04-REFRESH-ADMISSION', owner: 'Coordinator/W4', status: defect.status, defect_id: defect.id, report,
  request: 'Review new public shutdown admission first-red4290:three lease methods accept while original native full refresh drains. No production repair authorized. Plugin20 exact reconciliation and W4 style bounded receipts reused;no full remote graph acceptance.', cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base,'changes.jsonl'), [{ id: 'W5-4300-PLUGIN-RECONCILIATION', production: [], new_runs: [run.run_id], w5_runs: 692, detailed_parents: 156, remaining_parent_reconciliation: 21,
  selected_w5_green_names: 372, bounded_w6_repaired_groups: 65, queue_rows: 195, whole_clause_pass: false }]);
const update = 'Checkpoint4300:Plugin20 parents/60 exact texts reconciled;6 selected plugin candidates equal,local-aa Registry-only reuse retains Runtime drift;W4 style3/3+1/1 reused. New PL04 full-refresh shutdown late lease admission4290-a0/1 strict0/1336;all3 acquire methods accept generation1 and extend drain,no production repair.692 runs/372 W5 names/65 W6 groups/195 queue;156 detailed/21 remain,goal ACTIVE.';
for (const name of ['status.md','handoff.md']) { const path = join(base,name), heading = read(path).split('\n')[0]; replace(path,heading,heading+'\n\n'+update); }
execFileSync('apply_patch',[],{ input: patch+'*** End Patch\n',encoding:'utf8',maxBuffer:2*1024*1024 });
console.log(JSON.stringify({ runs:692, detailed_parents:156, remaining:21, plugin_parents:20, queue:195, new_defect:defect.id, goal:'ACTIVE' }));
