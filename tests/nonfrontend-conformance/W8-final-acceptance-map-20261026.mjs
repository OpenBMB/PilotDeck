import assert from 'node:assert/strict';
import fs from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const reportDir = 'docs/plan/nonfrontend-conformance/W8/remediation';
const inventoryDir = 'docs/plan/module-acceptance-inventory';
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const json = file => JSON.parse(read(file));
const lines = file => read(file).trim().split('\n').map(JSON.parse);
const finite = json(`${reportDir}/finite-remaining-20261026.json`);
const entryMatrix = json(`${reportDir}/unified-owner-entry-config-0140.json`);
const acceptance = new Map(lines(`${inventoryDir}/acceptance.jsonl`).map(row => [row.id, row]));
const modules = new Set(json(`${inventoryDir}/modules.json`).map(row => row.id));
const discoveryReview = 'docs/plan/nonfrontend-conformance/W7/remediation/reviews/W8-discovery-owner-59-0131-receipt.json';
const cleanupReview = 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/cleanup-process-review-0131.json';
const discovery = json(discoveryReview), cleanup = json(cleanupReview);
const w5ArchiveMapping = JSON.parse(fs.readFileSync('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/migration-20261026/candidate-mapping.json', 'utf8'));
const w5RuntimeArchive = w5ArchiveMapping.find(row => row.original_path.endsWith('/runtime-authority-fixed-d-20261026/candidate'));
assert.ok(w5RuntimeArchive?.archives.length, 'W5 complete archive mapping required');
assert.equal(discovery.execution.passed, 12);
assert.deepEqual(discovery.findings, []);
assert.equal(cleanup.independent_runs[0].pass, 1);
assert.equal(cleanup.independent_runs[1].pass, 12);

const entries = [
  ...entryMatrix.rows.map(row => ({ ...row, status: 'SOURCE_INVENTORY_NOT_EXECUTED_U1' })),
  { id: 'plugin-delete', entry: 'Express DELETE -> original participant -> authenticated begin/finish -> native coverage/Registry/ResourcesBundle/PluginRuntime',
    configuration: 'Original host/user authority, canonical managed roots, exact retained owner set; trusted reconstruction factory/validator; matching Web participant/config identity',
    owner: 'W8 original Web files/process owner; W6 authority/bundle; W5 Runtime',
    gap: 'u1 uses pre-C4 cleanup Runtime. final-d requires exact runtime-instance owner adapter, original claims and durable fence; W6 stable successor not supplied at02:16. No final chain acceptance.' },
  { id: 'discovery-apply', entry: 'Projects HTTP apply/archive -> original discovery-plans -> DiscoveryPlanService/native cycle/plan/state stores',
    configuration: 'Expected target cycle pointer and admitted executionToken; actual Web callback/native stores; controlled Gateway apply response',
    owner: 'W8 Web adapter; W5 Always-On service/storage; W6 Gateway apply producer',
    gap: 'Request59 independently bounded; full apply-agent/model/cross-host crash and source completeness remain outside this evidence.' },
  { id: 'web-local-state', entry: 'Original bridge replay/input outbox, Gateway connection/query/title caches, config watcher, subprocess/participant maps, response collectors',
    configuration: 'Project/session/operation scope; original source/retention/invalidation/dedup/gap/release for every local state',
    owner: 'Original Gateway/storage producer and W8 consumer/cache owner',
    gap: 'Outbox completeness/watermark/no-replay and full cache lifetime not certified by deletion/discovery; original Web UNI-07 has no current equivalent.' },
  { id: 'release-contract', entry: 'Desktop version/manifest/detect/retry scripts -> original W6 workflow -> selected package/feed/update owner',
    configuration: 'Named platform/architecture/version/runtime/SDK artifact list; actual publication/install/update requires separate authorization',
    owner: 'W8 local scripts/main; W6 workflow/release owner; selected package/feed owner',
    gap: 'Local fixtures do not prove Actions/remote release/installed transaction. Contract/file binding and independent retained suffix disposition remain; Windows excluded.' },
];
const entryIds = new Set(entries.map(row => row.id));
assert.equal(entryIds.size, entries.length);
const gateDefinitions = {
  MAN: ['assembly', 'gateway', 'public-host', 'config', 'Bind selected actual factory/implementation/version/provides/requires and reject missing dependencies before acquisition; prove ready publication and reverse rollback.'],
  CALL: ['gateway', 'public-host', 'module-http', 'session', 'Bind each command/query/event method, inputs/results/errors/cancellation/short-circuit and original retry owner; do not infer all methods from delete/apply.'],
  LIFE: ['gateway', 'plugins', 'session', 'config', 'Cover declared startup-missing/disconnect/unload/replacement and original stop-admission/drain/dispose/unknown; retained failure must remain owned.'],
  ENTITY: ['observation', 'session-read', 'session-storage', 'gateway', 'Bind entity type/ID/revision/scope/operation/causality from original producer through durable sink to query; prove permissions/cursor/retention/completeness.'],
  PERSIST: ['session-storage', 'transcript', 'always-on', 'config', 'Name durable source/schema migration/watermark and restore behavior; recovery must not replay external effects; local appearance state is not business fact authority.'],
  TYPES: ['gateway', 'module-http', 'public-host', 'sdk', 'Bind actual consumed domain/Module-v2/Gateway/ACP schema authorities, method/error/version matrix and compatibility refusals; TypeScript alone is insufficient.'],
  PROJECTION: ['observation', 'session-projection', 'gateway', 'Trace original source/watermark and invalidation through every projection; no reverse commit or substitution of readiness for effective receipt.'],
  CONF: ['assembly', 'gateway', 'config', 'Bind exact production factories, original owners and selected profile plus immutable inputs; fixture/interface presence is not complete deployed behavior.'],
  RUNTIME: ['context-state', 'transcript', 'session', 'gateway', 'Follow original Context/Transcript/Request, commit receipt and completion barrier; consumer response/process exit cannot confirm unclosed owner resources.'],
  EXT: ['plugins', 'skills', 'hooks', 'mcp', 'lsp', 'tools', 'router', 'Bind exact runtime-instance adapter and retained bundle owner/claims/fence; release after confirmed Runtime disposal; active resource/activation fields remain individually bounded.'],
  CODE: ['config', 'gateway', 'Apply language-specific code rules to named production diff only; no whole-repository style acceptance or behavior credit from source formatting.'],
  'UNI-01': ['assembly', 'gateway', 'Keep original mechanism/authority and resource owner; no duplicate registry/commit owner. Name workflow/version owner separately for release rows.'],
  'UNI-02': ['observation', 'gateway', 'Forward original trace/request/operation/receipt identities through actual entry and sink; local log labels alone are insufficient.'],
  'UNI-03': ['transcript', 'always-on', 'config', 'Bind original sole writer/native CAS and commit identity; failure/unknown must not trigger automatic duplicate external effects.'],
  'UNI-04': ['assembly', 'plugins', 'gateway', 'Bind selected original assembly and exact runtime instance/scope; same path or shared authority does not prove same enrolled resource owner.'],
  'UNI-05': ['observation', 'session', 'gateway', 'Prove forwarded eventId/producer/sequence and parent operation/retry identity+attempt; private generation/PID not business event identity.'],
  'UNI-06': ['session-read', 'observation', 'sdk', 'Prove actual query source, cursor/compatibility/refusal/retention and original owner; normalized projection does not prove historical completeness.'],
  'UNI-07': ['gateway', 'session-projection', 'config', 'Inventory every cache/projection/outbox/transport buffer with original source/scope/retention/invalidation/dedup/gap/release; keep original requirement even with no current facet.'],
  'UNI-08': ['assembly', 'gateway', 'Bind named assertion/profile/inputs and independent disposition to exact obligation; no sum of tests or different candidates into module acceptance.'],
};
const clauses = finite.clause_table.map(row => {
  const [moduleId, clause] = row.clause.split('/');
  const original = acceptance.get(row.clause);
  assert.ok(original, row.clause);
  const definition = gateDefinitions[clause];
  assert.ok(definition, clause);
  const relatedModules = [...new Set([moduleId, ...definition.slice(0, -1)])];
  relatedModules.forEach(id => assert.ok(modules.has(id), id));
  let selectedEntries;
  if (moduleId === 'desktop') selectedEntries = ['desktop-causality', 'plugin-delete', 'release-contract'];
  else if (['EXT', 'LIFE', 'RUNTIME', 'UNI-01', 'UNI-03', 'UNI-04'].includes(clause)) selectedEntries = ['plugin-delete', 'discovery-apply', 'module-host-call-callback', 'session-entity-query'];
  else if (['ENTITY', 'PROJECTION', 'PERSIST', 'UNI-02', 'UNI-05', 'UNI-06', 'UNI-07'].includes(clause)) selectedEntries = ['session-entity-query', 'knowledge', 'discovery-apply', 'web-local-state'];
  else selectedEntries = ['module-runtime', 'module-host-call-callback', 'knowledge', 'sop-health', 'public-sdk', 'agent-dispatch'];
  selectedEntries.forEach(id => assert.ok(entryIds.has(id), id));
  return { parent: row.clause, module_id: moduleId, inventory_checklist_id: original.id,
    inventory_checklist_file: `${inventoryDir}/acceptance.jsonl`, authority: original.authority,
    requirement_text: original.required_inventory, related_modules: relatedModules,
    original_required_ids: row.original_required_ids, current_facet_ids: row.current_facet_ids,
    entry_config_ids: selectedEntries, final_semantic_gate: definition.at(-1),
    independent_disposition_required: 'Exact assertion/profile/input coverage and original owner/entity chain; coordinator/W7 semantic acceptance, not author test count',
    whole_clause_pass: false, parent_acceptance: 0 };
});
const clauseMap = new Map(clauses.map(row => [row.parent, row]));
const link = row => {
  const clause = clauseMap.get(row.parent);
  assert.ok(clause, row.id);
  return { ...row, inventory_checklist_id: clause.inventory_checklist_id,
    entry_config_ids: clause.entry_config_ids, related_modules: clause.related_modules,
    final_semantic_gate: clause.final_semantic_gate, mapping_is_acceptance: false,
    scoped_evidence_is_full_requirement_proof: false, whole_requirement_pass: false };
};
const required = finite.original_required_crosswalk.map(link);
const current = finite.current_facets.map(row => ({ ...link(row),
  original_required_ids: required.filter(original => original.current_mapping.ids.includes(row.id)).map(original => original.id),
  inverse_link_limit: 'Exact/related association from finite crosswalk;not logical equivalence or proof of original requirement' }));
assert.equal(required.length, 100);
assert.equal(current.length, 105);
assert.equal(clauses.length, 38);
assert.equal(new Set(required.map(row => row.id)).size, 100);
assert.equal(new Set(current.map(row => row.id)).size, 105);
const requiredIds = new Set(required.map(row => row.id));
assert.equal(current.filter(row => requiredIds.has(row.id)).length, 61);
const missing = required.filter(row => row.current_mapping.ids.length === 0);
assert.deepEqual(missing.map(row => row.id).sort(), ['desktop/UNI-05/required/0', 'web-host/UNI-07/required/0']);

const chains = [
  { id: 'plugin-resource-owner', modules: ['web-host', 'desktop', 'plugins', 'gateway', 'mcp', 'lsp', 'tools', 'router'], entries: ['plugin-delete'], producer: 'Original plugin Runtime and original retained ResourcesBundle owner', sink: 'Original contribution authority/participant/fence and original disposal obligation', query: 'Native coverage exact owner set and owner-derived activation facts', gap: 'C4 final-d exact instance adapter missing from u1; raw parser data is not executable publication; active business suffixes/catalog nonempty projection separately bounded' },
  { id: 'cycle-plan-pointer', modules: ['web-host', 'always-on', 'gateway'], entries: ['discovery-apply'], producer: 'Original admitted cycle executionToken and apply/archive command', sink: 'Native cycle/plan/state stores and task-owned snapshot workspace', query: 'Cold native stores and original Web response', gap: 'Request59 independent bounded token/pointer integration; full business apply/source completeness/cross-host crash not inferred' },
  { id: 'session-message-query', modules: ['web-host', 'gateway', 'session-read', 'session-storage', 'transcript', 'session-fork'], entries: ['session-entity-query'], producer: 'Original session/turn/transcript event', sink: 'Original durable session/transcript storage and observation source', query: 'readSessionMessages/readSubagentMessages with lineage and cursor', gap: 'u1 does not execute this chain; source completeness/retention/permissions and fork causality need exact source assertion mapping' },
  { id: 'knowledge-entity', modules: ['web-host', 'knowledge', 'module-http', 'public-host'], entries: ['knowledge'], producer: 'Selected configured Knowledge owner under trusted tenant/actor/base scope', sink: 'Original Knowledge service persistence/commit', query: 'Query/citation/call through original Web binding', gap: 'Selected backend contract/method/version and complete entity query/page/retention evidence required; UI/module projection is not sink' },
  { id: 'sop-sdk-job', modules: ['web-host', 'sop', 'sdk', 'public-host'], entries: ['sop-health', 'public-sdk', 'module-host-call-callback'], producer: 'Original public SDK/SOP job or selected host operation', sink: 'Original formal service account and original publish/commit owner', query: 'Scoped call/events/file/get_job and owner result', gap: 'Health/operations/runtime headers not effective commit receipts; selected identity/stream cancel/release and completeness unexecuted in u1' },
  { id: 'cache-outbox-projection', modules: ['web-host', 'gateway', 'session-projection', 'config'], entries: ['web-local-state'], producer: 'Original source events/watermark and pending-input identity', sink: 'Original source/outbox; local cache is consumer state', query: 'Bridge replay/query/title/cache/collector view', gap: 'Original Web UNI-07 retained without current equivalent; every local state needs source/scope/invalidation/dedup/gap/release' },
  { id: 'desktop-event-operation', modules: ['desktop', 'web-host', 'gateway', 'config', 'observation'], entries: ['desktop-causality'], producer: 'Original IPC sender/child and operation/retry owner', sink: 'Original backend business owner or main local preference owner', query: 'Main/preload projected event/readiness/config/retry result', gap: 'Original Desktop UNI-05 retained without current equivalent; retired child/eventId/producer/sequence/parent+attempt not replaced by PID/generation' },
  { id: 'release-artifact', modules: ['desktop', 'config', 'support-delivery'], entries: ['release-contract'], producer: 'Original W8 version/manifest calculation and W6 workflow', sink: 'Named package/feed/release transaction owner', query: 'Local detect/retry or selected existing artifact/version', gap: 'Original workflow/artifact link and installed transaction remain conditional/forbidden operations; local fixture is not external success' },
].map(chain => {
  chain.modules.forEach(id => assert.ok(modules.has(id), id));
  chain.entries.forEach(id => assert.ok(entryIds.has(id), id));
  const matching = clauses.filter(row => chain.entries.some(id => row.entry_config_ids.includes(id)));
  return { ...chain, inventory_checklist_ids: matching.map(row => row.parent),
    original_required_ids: required.filter(row => matching.some(clause => clause.parent === row.parent)).map(row => row.id),
    entity_complete: false, whole_module_pass: false };
});
const result = {
  id: 'W8_FINAL_ENTITY_MODULE_ACCEPTANCE_MAP_20261026_0216',
  authority: 'Coordinator02:16;local W8 mapping only;original inventory read-only',
  counts: { original_clauses: 38, original_required: 100, current_facets: 105, exact_shared_ids: 61, original_related_or_unmapped: 39, other_current_ids: 44, original_no_current_equivalent: 2 },
  counting_limit: finite.counting_limit,
  consumed: {
    request59: { receipt: discoveryReview, status: discovery.status, boundary: discovery.controlled_boundary },
    W5_cleanup: { receipt: cleanupReview, status: 'R75_ORIGINAL1_PLUS_SUCCESSOR12_INDEPENDENT_BOUNDED', finding: cleanup.bounded_repaired_finding, limit: 'Does not certify final-d C4 or new unified Web chain' },
    request60: { status: 'W7_INDEPENDENT_DELTA_ASSIGNED_BY_COORDINATOR_0216', candidate: entryMatrix.candidate, final_unified_candidate: false },
  },
  next_integration: {
    state: 'WAIT_W6_EXACT_RUNTIME_OWNER_ADAPTER_STABLE_INPUT',
    W5: { candidate_archives: w5RuntimeArchive.archives, combined_restore_command: w5RuntimeArchive.combined_restore_command, dependency_environment: w5RuntimeArchive.dependencies, historical_path_lookup_only: w5RuntimeArchive.original_path, report: 'docs/plan/nonfrontend-conformance/W5/remediation/reviews/plugin-runtime-c4-repair-20261026.md', contract: 'docs/plan/nonfrontend-conformance/W5/remediation/reviews/plugin-runtime-c4-port-contract-20261026.md', port: 'assertAdmission({runtime,projectRoot,pilotHome})', production_files: ['src/extension/plugins/runtime/PluginRuntime.ts', 'src/extension/index.ts'] },
    W6: { candidate: null, state: 'PRECISE_ADAPTER_REPAIR_ASSIGNED_NOT_YET_BOUND', required: 'Exact runtime instance/original retained bundle owner/managed claims/durable fence;extra independent runtime enrolls own owner;release only after confirmed disposal' },
    declared_prior_W6: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/native-owner-20261026-unified4d-final/PilotDeck',
    prior_W6_limit: 'Prior active-resource evidence uses older W5 cleanup Runtime;not final-d adapter proof;catalog names empty remains explicit minimum nonempty projection gap',
    W8: { C5: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/c5-successor-20261026-a/PilotDeck', discovery59: discovery.author_candidate },
    rules: ['Only declared owner frozen inputs;no moving-workspace production copy', 'Do not overlay final-d alone onto u1;missing W6 adapter is real publication refusal', 'Preserve all prior candidates and reds', 'Select regressions by actual source/behavior delta, reuse unchanged exact evidence', 'No new model/session/channel/install/build/deploy/commit/push authorized', 'Final semantic acceptance requires original requirement and entity chain disposition,not aggregate test counts'],
    candidate_created: false,
  },
  entry_config: entries, clause_acceptance: clauses, original_required: required, current_facets: current,
  original_without_current_equivalent: missing, entity_chains: chains,
  inventory_files_modified: false, new_behavior_runs: 0, whole_clause_pass: false, whole_module_pass: false, parent_acceptance: 0,
};
const output = path.join(root, reportDir, 'final-entity-module-acceptance-0216');
fs.writeFileSync(`${output}.json`, JSON.stringify(result, null, 2));
const cell = text => String(text).replaceAll('|', '\\|').replaceAll('\n', ' ');
const md = [
  '# W8 Final Entity/Module Acceptance Map', '',
  'Coordinator02:16: u1/request60 is assigned to W7 for independent delta review and remains an intermediate candidate. Request59 independent12/12 and W4 R75 original cleanup1+successor12 are consumed only in their exact bounded scopes. No new behavior runs or production edits.', '',
  'C4 final-d requires assertAdmission({runtime,projectRoot,pilotHome}) bound to the exact original retained owner. W6 stable precise adapter input is still pending. Do not promote u1 or copy moving workspace. The next candidate is not created. Named sources and the exact integration gate are in the JSON companion.', '',
  'This W8-local overlay joins the read-only original module acceptance inventory to all38 W8 parent clauses,100 original required and105 current facets. Shared IDs61;original related/unmapped39;other current44. Net5 does not mean five added requirements. Every row retains its original text,exact/related mapping,entry/config references,original local obligation,evidence limits and false acceptance flag. The two originals without current equivalent remain explicit.', '',
  '## Entity Chains', '', '| Chain / Modules | Original Producer -> Sink -> Query | Exact Remaining Gate |', '| --- | --- | --- |',
  ...chains.map(row => `| ${cell(row.id)} / ${cell(row.modules.join(','))} | ${cell(`${row.producer} -> ${row.sink} -> ${row.query}`)} | ${cell(row.gap)} |`), '',
  '## Original Checklist Join', '', '| Original Checklist | Original/Current | Actual Entry/Config IDs | Final Semantic Gate |', '| --- | --- | --- | --- |',
  ...clauses.map(row => `| ${row.parent} | ${row.original_required_ids.length}/${row.current_facet_ids.length} | ${cell(row.entry_config_ids.join(','))} | ${cell(row.final_semantic_gate)} |`), '',
  '## Review And Input Boundary', '',
  `Request59: ${discoveryReview}. Cleanup: ${cleanupReview}. No rerun,combined acceptance or new final-d credit from those reviews. u1 report and frozen metadata retain their original checkpoint statuses;this successor supersedes only the named pending-review statements.`, '',
  'Entry/config details reuse unified-owner-entry-config-0140.json plus explicit original plugin/discovery/local-state/release entries in this JSON. Web references are to u1;Desktop is historical checkout inventory outside u1. These are source inventory,not actual selected producer execution. Entity/module chain associations are navigation links,not proof every adjacent clause is exercised.', '',
  'The original inventory entity cards include historical frontend/browser-local descriptions for web-host and no independent desktop card. They cannot substitute for an authenticated backend sink or IPC causal proof. This local overlay keeps the original cards/read-only inventory intact and asks original producers for exact entity authority/retention/page/causality evidence.', '',
  'Final acceptance must resolve each selected factory/method/profile and each original entity chain,including deliberate refusal/exclusion and remaining conditional work. Whole clause/module/parent acceptance remains0. No agents,chats,cross-chat sends,new sessions/model calls,shared dependency writes,install/build/deployment/commit/push;Windows USER_EXCLUDED_NOT_TESTED.', '',
].join('\n');
fs.writeFileSync(`${output}.md`, md);
console.log(JSON.stringify({ output: `${output}.json`, clauses: clauses.length, originalRequired: required.length, currentFacets: current.length, entries: entries.length, entityChains: chains.length, inventoryFilesModified: false, behaviorRuns: 0, nextCandidateCreated: false, parentAcceptance: 0 }));
