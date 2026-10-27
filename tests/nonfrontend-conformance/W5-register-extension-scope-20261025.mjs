import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifacts, 'private-extension-reload-scope-independent-20261025/receipt.json'), run = json(receipt);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
assert.deepEqual(run.current_drift, ['src/cli/createLocalGateway.ts']);
assert.equal(rows('runs.jsonl').length, 952); assert.equal(rows('coordination-requests.jsonl').length, 440);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
const report = 'reviews/w6-extension-reload-scope-independent-20261025.md';
const mappingReport = 'reviews/plugin-generation-scope-mapping-20261025.md';
const anchor = (file, needle) => { const lines = read(join(root, file)).split('\n'), index = lines.findIndex(line => line.includes(needle));
  assert.ok(index >= 0, file + ':' + needle); return { file, line: index + 1, text: lines[index].trim() }; };
const runtime = 'src/extension/plugins/runtime/PluginRuntime.ts', registry = 'src/extension/plugins/runtime/PluginRegistry.ts';
const mapping = {
  status: 'OWNER_SOURCE_AND_EXISTING_BOUNDED_EVIDENCE_MAPPING_NO_WIRE_CHANGE',
  source_anchors: [anchor(runtime, 'get generation()'), anchor(runtime, 'acquireSessionContributions('),
    anchor(runtime, 'acquireCommandCatalog()'), anchor(runtime, 'if (stagedFailures.some'),
    anchor(runtime, 'if (replacement.retiringLeaseCount === 0)'), anchor(registry, 'const retired = previous.filter'),
    anchor(registry, 'const retiringLeaseCount = retired.reduce'), anchor(registry, 'while (this.isPluginReferenced(plugin))'),
    anchor(registry, 'catch (error) { this.observe(id, "retire", "result_unknown")'),
    anchor('src/cli/ProjectSessionRuntimeBundle.ts', 'const extensionLease = runtime.pluginRuntime.acquireSessionContributions'),
    anchor('src/gateway/protocol/types.ts', 'export type RuntimeActivationResult =')],
  domains: {
    project: 'ProjectRuntimeRegistry owns projectRoot/projectKey, string generationId, runtimeState and sessionLeases. invalidate retires selected project and removes it from new resolution; old handles may retain it.',
    plugin: 'PluginRegistry numeric generation starts0 and advances on replaceAll; scoped to one live registry instance, not globally unique or durable. Runtime.generation and returned lease.generation are readable. No publication follows failed active disk staging.',
    watcher: 'ExtensionWatchManager generation is a private watcher cancellation epoch, not either activation generation.',
  },
  reusable: [
    'Runtime.generation/currentGeneration: current numeric publication; lease.generation and immutable contributions: exact consumer binding. PluginRuntimeView.snapshotContributions uses synthetic generation0, not registry publication authority.',
    'refreshWithReport returns generation,previous,next,added,removed,stagedFailures. Existing-path staging failure retains previous publication and original callback; actual deletion may publish retirement.',
    'Registry replaceAll exposes retired exact objects and retiringLeaseCount internally. Count sums plugin reference counts across retired objects: one session retaining two retired plugins contributes2; catalog leases also contribute. It is not unique lease/session count, and Runtime refresh result does not expose it.',
    'Original release waits pending retirement for exact retained objects; repeated release shares promise. Same name/source can retire a replaced object even when removed[] is empty. Publication can finish while leased old callbacks remain usable.',
    'retire started follows last active/reference release;confirmed follows original disposer resolve;result_unknown records rejection. Failed retired owner/promise retained;total dispose remains draining/rejected without replay. Best-effort observations are not durable receipts.',
  ],
  genuine_gaps: [
    'RuntimeActivationResult only has status,generations[{projectKey,generationId}],restartRequired,deferredUntil. No numeric plugin generation,registry lifetime identity,plugin staging result,old binding scopes or retirement completion/failure field.',
    'No public PluginRuntime/Registry query enumerates still-bound session IDs or maps anonymous session/catalog leases to owner scope. Composition knows context.sessionKey at acquisition but does not publish a lease-binding catalogue.',
    'Plugin retire observations identify name@source and current numeric revision;they lack exact retired instance/generation/lease ID and can collide across same-name replacements. They cannot reconstruct unique old-session bindings or durable/cold completeness.',
  ],
  recommendation: 'Reuse existing project activation fields verbatim for project publication/deferred facts. Keep plugin numeric generation plus registry/project identity in separate owner-local evidence. Bind sessionKey+project runtime identity+actual returned plugin lease generation at composition only if a separately allocated contract requests it;record catalog scopes separately. A future public plugin activation/scope/retirement field requires protocol authority and explicit schema allocation. No new wire fields or inferred session list now.',
  reused_evidence: [
    { run_id: 'W5-E01-E03-runtime-staging-and-assembly', scope: 'Historical named native disk malformed active manifest staging assertion only;8/8 aggregate not rerun or adopted as current closure.' },
    { run_id: 'W5-0503-plugin-consumer-lease-b', report: 'reviews/plugin-consumer-lease-1730.md', scope: '1/1 native disk old resolver/catalog bodies across generation refresh;both original leases drain.' },
    { report: 'reviews/plugin-composition-rollback-1790.md', scope: 'Production composition rollback original lease/error ownership.' },
    { report: 'reviews/plugins-disposition-4300.md', scope: 'PL04 original shutdown acquisition counterexample remains open,no repair authorization.' },
  ],
  current_correspondence: [], whole_clause_pass: false, new_wire_fields: [], production_edits: [], cross_chat_message_sent: false,
};
for (const folder of ['r0503-plugin-consumer-lease-b']) {
  for (const file of [runtime, registry, 'src/context/extension/PluginRuntimeExtensionResolver.ts']) {
    const equal = readFileSync(join(root, file)).equals(readFileSync(join(artifacts, folder, file)));
    assert.equal(equal, true); mapping.current_correspondence.push({ folder, file, equal });
  }
}
const stagingCandidate = rows('runs.jsonl').find(row => row.run_id === 'W5-E01-E03-runtime-staging-and-assembly');
assert.ok(stagingCandidate); const stagingLog = read(stagingCandidate.artifact);
assert.ok(/^ok \d+ - W5 PluginRuntime staging keeps a loaded disk generation and its leased callback on invalid refresh$/m.test(stagingLog));
mapping.reused_evidence[0].artifact = stagingCandidate.artifact;
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify({ status: 'INDEPENDENTLY_VERIFIED_BOUNDED_EXTENSION_RELOAD_SCOPE_SUFFIX', receipt, run, whole_clause_pass: false }, null, 2));
add(join(base, report), `# W5 Extension Reload Scope Independent Suffix\n\nNo actionable blocking finding in supplied frozen suffix;independent1/1. Actual Gateway reloadExtensions returns deferred/next-runtime with no generation list. invalidate retires old project while active Handle/native MCP stays live. Direct recreateSession with original disposer waits old EOF:old project lease1,replacement0,one assembly,no replacement child. Releasing old child confirms physical exit,old runtime disposed/lease0 before replacement MCP;identity tool returns new PID. Final both PIDs absent,leases0,modelCalls0.\n\n868 frozen inputs unchanged;author sources/log/receipt/evidence bytes+mtime preserved. Previously reviewed active-tool prefix not rerun. Compared with that prefix,two fixture additions,three omitted files and five known protocol/HTTP/host/telemetry changes are explicitly recorded;no complete prefix equality claim. Current createLocalGateway.ts has a later project-binding-only branch returning published project generation. This frozen test does not enable that branch;new branch is excluded from independent acceptance.\n\nControlled non-executing model/loop and cooperative native EOF;direct registry recreate is not SessionRouter-driven replacement or active-turn proof. No plugin staging/retirement execution,provider effect,durable activation journal,hostile process tree,cross-OS or whole LIFE/EXT acceptance. Sparse fixture optional .git/skills/approval warnings are not accepted as business behavior.\n\nReceipt:${receipt}. Plugin owner mapping:${mappingReport}.\n\n953 runs/441 coordination/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.\n`);
add(join(base, mappingReport.replace('.md', '.json')), JSON.stringify(mapping, null, 2));
add(join(base, mappingReport), `# W5 Plugin Generation And Leased Scope Mapping\n\nExisting RuntimeActivationResult cannot fully express plugin activation or still-bound scopes. Its optional generations entries are only projectKey plus string project generationId. Keep those fields as exact project owner facts;do not stringify plugin numeric generation into generationId or equate published project runtime with plugin/session resource activation. No public schema or production change is made.\n\n| Owner fact | Existing readable source | Meaning and limit |\n| --- | --- | --- |\n| Project publication | ProjectRuntimeRegistry generationId/runtimeState/sessionLeases;Gateway activation | String identity of one project runtime;retirement can coexist with old active session lease. |\n| Plugin publication | PluginRuntime.generation;refreshWithReport.generation | Numeric revision local to one live registry;resets with new registry and is not globally durable. |\n| Exact consumer binding | acquireSessionContributions/acquireCommandCatalog returned generation+contributions | Immutable consumer view and release handle;catalog and session are separate scopes. createView generation0 is synthetic. |\n| Staging failure | refreshWithReport stagedFailures,previous,next | Existing active disk failure returns unchanged publication;historical named native test retains old callback. Not every new candidate failure aborts all publication. |\n| Retirement | Registry retired exact objects/disposeRemoved and original release promise | Same-name replacement retires old object even when removed[] empty. New publication can finish while old lease stays callable. |\n| Retirement observation | publish/retire started,confirmed,result_unknown | Process-local best-effort facts;retire rejection retains failed owner/promise,not physical release or durable journal. |\n\nretiringLeaseCount is internal replacement metadata and sums references per retired plugin object. One session holding two retired plugins counts2;command-catalog leases count too. It is neither unique session count nor public PluginRefreshResult field. Registry lifecycleState is total active/draining/disposed state,not per-generation retirement status. PL04 remains open:public dispose waiting admitted refresh may still admit leases before Registry draining.\n\nMinimum reuse now:pass existing project activation result unchanged to management projection. Read actual plugin lease.generation only in its own owner/project/registry context;1730 proves old resolver/catalog body binding across refresh and release. Composition knows context.sessionKey at lease acquisition,but no public owner query stores/enumerates those scope bindings. Missing fields are plugin registry lifetime identity/numeric generation,staging disposition,still-bound session/catalog scope list,and per-retired-instance release completion/failure. Current retire name@source observations cannot reconstruct them reliably.\n\nAny future public plugin result must receive protocol-owner field allocation separately from project generations. A proposed internal join is context.sessionKey + actual project runtime identity + returned plugin lease.generation;catalog scopes need their own kind/owner. This is a mapping recommendation only,not an implemented wire or evidence that a complete binding catalogue exists. Do not manufacture omitted fields,empty scope lists or retirement success.\n\nExisting evidence reused without behavior rerun:historical E01-E03 named malformed active disk staging case;1730 native disk resolver/catalog1/1 with current Runtime/Registry/Resolver source equality;1790 original composition rollback;4300 PL04/failed-retirement limitations. E01-E03 aggregate8/8 remains historical and is not current full dependency authority. Source anchors and exact scope are in companion JSON. No new run credited for this mapping.\n`);
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: run.run_id, report, mapping_report: mappingReport, receipt,
  status: 'INDEPENDENTLY_VERIFIED_BOUNDED_EXTENSION_RELOAD_SCOPE_SUFFIX_AND_OWNER_MAPPING', whole_clause_pass: false, cross_chat_message_sent: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['plugins/ACTIVATION/BOUNDARY', 'plugins/LIFE/BOUNDARY', 'plugins/PROJECTION/BOUNDARY', 'plugins/UNI-06/BOUNDARY'].includes(row.subrequirement_id)) continue;
  assert.equal(row.plugin_generation_scope_20261025, undefined); links++;
  row.plugin_generation_scope_20261025 = { report: mappingReport, suffix_review: report,
    original_remaining_preserved: row.remaining, whole_clause_pass: false, new_wire_fields: [] };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 extension reload scope suffix independently1/1,frozen868;later project-binding published branch excluded.Plugin numeric generation/anonymous leases/retirement mapped separately from project generationId;RuntimeActivationResult lacks plugin/scoped fields,no new wire.953 runs/441 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
