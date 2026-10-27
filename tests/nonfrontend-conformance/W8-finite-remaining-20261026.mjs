import assert from 'node:assert/strict';
import fs from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../..', import.meta.url));
const reportDir = 'docs/plan/nonfrontend-conformance/W8/remediation';
const read = file => fs.readFileSync(path.join(source, file), 'utf8');
const json = file => JSON.parse(read(file));
const lines = file => read(file).trim().split('\n').map(JSON.parse);
const scope = json('docs/plan/nonfrontend-conformance/remediation/W8-scope.json');
const rows = lines(`${reportDir}/remaining-actions.jsonl`);
const original = lines('docs/plan/nonfrontend-conformance/W6/remediation/clauses.jsonl')
  .filter(row => scope.clause_ids.includes(row.id));
const artifactBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const w7 = 'docs/plan/nonfrontend-conformance/W7/remediation/reviews';
const w4 = 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5';
const review54 = json(`${w7}/W8-native-delete-54-2330-receipt.json`);
const review72 = json(`${w4}/r70-resource-b-review-2330.json`);
assert.equal(review54.execution.passed, 7);
assert.equal(review54.execution.exit, 0);
assert.deepEqual(review54.findings, []);
assert.equal(review72.independent_runs[0].pass, 8);
assert.equal(review72.contract_disposition, 'EVIDENCED_TIGHTENING_NOT_UNCONDITIONAL_BACKWARD_COMPATIBLE_SUCCESS');

const evidence = {
  R3: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-r3-desktop-0225.md`,
    receipt: `${w7}/W8-r3-desktop-0225-receipt.json`,
    candidate: `${artifactBase}/W8/remediation/stable-successor-20261025-r3/PilotDeck`,
    separate_desktop_candidate: `${artifactBase}/W8/remediation/desktop-types-compatibility-20261025/PilotDeck`,
    scope: 'Web Node11/11 + manifest1/1; separate desktop helper3/3. Helper/selected projection only.' },
  D24: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-dispatch24-0355.md`,
    receipt: `${w7}/W8-dispatch24-0355-receipt.json`,
    candidate: `${artifactBase}/W8/remediation/startup-residuals-20261025-fixed/PilotDeck`,
    scope: '11 selected injected cleanup/VM ready/Knowledge loopback assertions; no full graph.' },
  D26: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-dispatch26-0525.md`,
    receipt: `${w7}/W8-dispatch26-0525-receipt.json`,
    scope: '5/5 existing aggregate activation projection; no numeric plugin generation or bound scopes.' },
  D27: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-dispatch27-0625.md`,
    receipt: `${w7}/W8-dispatch27-0625-receipt.json`,
    candidate: `${artifactBase}/W7/remediation/W8-dispatch27-0625/candidate`,
    scope: '4/4 extracted activation callbacks return original receipt; not containing HTTP handlers.' },
  WEB38: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-real-web-node22-38-1325.md`,
    receipt: `${w7}/W8-real-web-node22-38-1325-receipt.json`,
    candidate: `${artifactBase}/W8/remediation/real-web-node22-20261025-r3/PilotDeck`,
    scope: 'macOS real backend private save/cold-read/malformed YAML/refusal/exit/listeners; ABI resolved.' },
  DESK42: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-desktop-startup-42-1430.md`,
    receipt: `${w7}/W8-desktop-startup-42-1430-receipt.json`,
    candidate: `${artifactBase}/W8/remediation/desktop-real-backend-20261025-startup-order-retry-regression/PilotDeck`,
    scope: 'Two real Electron/main/preload/Web/Gateway development backend scenes: startup config recovery and ordered retry. No installed UI.' },
  LINUX44: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-linux-web-44-1505.md`,
    receipt: `${w7}/W8-linux-web-44-1505-receipt.json`,
    candidate: `${artifactBase}/W8/remediation/linux-web-20261025-r3/PilotDeck`,
    scope: 'Linux private permission save/cold read/auth DB/malformed YAML400/exit0/ports.' },
  LINUX45: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-linux-supervisor-45-1525.md`,
    receipt: `${w7}/W8-linux-supervisor-45-1525-receipt.json`,
    candidate: `${artifactBase}/W8/remediation/linux-supervisor-20261025-r2/PilotDeck`,
    scope: 'Linux actual Gateway worker termination/retry/one replacement/drain; copied SDK dist.' },
  LINUX46: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-linux-critical-sdk-46-1525.md`,
    receipt: `${w7}/W8-linux-critical-sdk-46-1525-receipt.json`,
    candidate: `${artifactBase}/W8/remediation/linux-sdk-built-20261025/PilotDeck`,
    scope: 'Separate critical-Web scene and fresh private SDK generator+tsc then actual lifecycle; not same unified tree as54.' },
  CLEAN47: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-web-cleanup-47-1525.md`,
    receipt: `${w7}/W8-web-cleanup-47-1525-receipt.json`,
    scope: 'VM6/6 and Linux plugin late-start failure/normal stop; exact original cleanup outcomes.' },
  WS48: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-websocket-close-48-1555.md`,
    receipt: `${w7}/W8-websocket-close-48-1555-receipt.json`,
    candidate: `${artifactBase}/W8/remediation/linux-websocket-close-20261025-fixed/PilotDeck`,
    scope: 'Linux raw no-close-ACK peer; Web exit0 in5298ms/plugin once/ports rebound.' },
  DELETE54: { kind: 'INDEPENDENT_BOUNDED', report: `${w7}/W8-native-delete-54-2330.md`,
    receipt: `${w7}/W8-native-delete-54-2330-receipt.json`, candidate: review54.author_candidate,
    independent_candidate: `${review54.artifact}/PilotDeck`,
    scope: '7/7 separate macOS Web/Gateway/plugin processes: two permitted deletes and five explicit unknown paths; no business session/builtins.' },
  RESOURCE72: { kind: 'INDEPENDENT_BOUNDED_WITH_COMPATIBILITY_LIMIT', report: `${w4}/r70-resource-b-review-2330.md`,
    receipt: review72.receipt, candidate: review72.candidate,
    scope: 'New resources8/8; original no-factory cancellation0/1 and legacy0/1 remain red/result_unknown, independently reproduced and contract tightening accepted. Trusted factory/validator required.' },
  IPC: { kind: 'AUTHOR_ONLY', report: `${reportDir}/desktop-ipc-retry-0503.md`,
    candidate: `${artifactBase}/W8/remediation/desktop-ipc-persist-20261025`,
    scope: 'Real renderer/preload/main two-launch persistence, malformed IPC; native macOS cancel/select separate native-picker candidate; no independent replay for these suffixes.' },
  RELEASE: { kind: 'AUTHOR_ONLY', report: `${reportDir}/desktop-ipc-retry-0503.md`,
    candidate: `${artifactBase}/W8/remediation/release-retry-20261025`,
    scope: 'Retry30/30 injected API stubs plus retained release-support34/34; no real Actions/release/install.' },
};
// Candidate paths come from the reviewer receipts rather than similarly named directories.
for (const entry of Object.values(evidence)) {
  assert.ok(fs.existsSync(path.join(source, entry.report)), entry.report);
  if (entry.receipt) {
    const receiptPath = path.isAbsolute(entry.receipt) ? entry.receipt : path.join(source, entry.receipt);
    assert.ok(fs.existsSync(receiptPath), receiptPath);
    const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
    if (entry === evidence.D24) entry.candidate = receipt.candidate ?? entry.candidate;
    if (!entry.candidate) entry.candidate = receipt.candidate ?? receipt.artifact ?? receipt.evidence_root ?? null;
  }
  if (entry.candidate) {
    entry.candidate_location = entry.candidate.startsWith('/data2/') ? 'JINAN40_REMOTE_RECEIPT_NOT_REPOLLED' : 'LOCAL_PATH_PRESENT';
    if (entry.candidate_location === 'LOCAL_PATH_PRESENT') assert.ok(fs.existsSync(entry.candidate), entry.candidate);
  }
}

// Each legacy deferred facet gets a finite disposition, not another blanket prerequisite.
const finite = new Map();
function add(id, state, refs, local, conditional, excluded, owner) {
  finite.set(id, { id, state, evidence: refs, local_must: local, conditional_remaining: conditional,
    excluded, owner, whole_facet_pass: false });
}
add('web-host/MAN/target-contract', 'SELECTED_ASSEMBLY_INTEGRATION_REQUIRED', ['R3', 'D24', 'D27'],
  'Bind actual selected production factory records to Web activation/ready and reverse rollback; existing 2-case generic assembly does not cover complete graph. W8 startup guard is implemented; no demonstrated new W8 repair assigned.',
  'W1 composition/W6 factory records must name supported providers, capabilities, versions and required dependencies; only missing combinations on that declared graph are mandatory.',
  'Frontend manifest presentation', 'W1/W6 producers; W8 consumer; W7 review');
add('web-host/TYPES/target-contract', 'METHOD_MATRIX_AND_OWNER_SCHEMA_INTEGRATION_REQUIRED', ['R3', 'D24'],
  'Freeze actual consumed method/error/version matrix; map valid/invalid/unknown/cancelled results to receiving authority. Preserve independently verified Knowledge failure mapping; do not duplicate its five greens.',
  'W1 schema/W4 runtime stable files for selected peers; generated schema equivalence is not established by TypeScript.',
  'Unselected external peer/version not silently mandatory', 'W8 mapping; W1/W4 schema/runtime');
add('web-host/EXT/target-contract', 'NATIVE_DELETE_BOUNDED_VERIFIED_COVERAGE_MATRIX_REMAINS', ['D26', 'DELETE54', 'RESOURCE72'],
  'Record actual entry/config coverage and bind native owner files into unified candidate; no missing provider/helper/real-delete implementation remains for54. Preserve no-factory cancelled unknown; do not add a Web cancelled-success promise.',
  'Declare supported builtin factories/validators, SDK plugins, retained project runtimes and session/business resources. Target plugin numeric generation/bound scopes/per-contribution outcomes require W5/W6 protocol decision, not invented W8 fields.',
  'UI-only EXT display', 'W8 files/process/HTTP; W5 contributions; W6 Gateway/authority');
add('desktop/MAN/target-contract', 'DEVELOPMENT_WRAPPER_VERIFIED_UNIFIED_ASSEMBLY_PENDING', ['DESK42', 'R3'],
  'Include actual main/runtime/preload/resource records and dependency closure in unified candidate; already verified startup/retry scenes need no repeat absent delta.',
  'Full packaged assembly requires named existing app/runtime resources; W1/W6 selected assembly facts remain separate.',
  'Frontend composition/rendering', 'W8 wrapper; W1/W6 assembly');
add('desktop/TYPES/target-contract', 'IPC_AUTHOR_EVIDENCE_METHOD_MATRIX_REVIEW_REQUIRED', ['R3', 'DESK42', 'IPC'],
  'Produce complete existing IPC/command/picker matrix and independent disposition for already-executed IPC suffix; no preload write is needed without a defect. Include read-only preload bytes in candidate.',
  'Missing operations only after matrix identifies them; actual native options and serialization differ from helper types.',
  'Caption/menu visual layout', 'W8 main/payload; preload read-only mixed boundary; W7 review');
add('desktop/EXT/target-contract', 'SHARED_NATIVE_DELETE_VERIFIED_DESKTOP_INTEGRATION_LIMIT', ['D26', 'DESK42', 'DELETE54', 'RESOURCE72'],
  'Preserve shared Gateway aggregate deferred/next-runtime; no desktop registry. Bind desktop consumer and shared extension source bytes to one candidate.',
  'Desktop extension receipt/next-session owner coverage is not established by Web deletion7; real user session creation remains forbidden. Numeric generation/scope fields await W5/W6 contract.',
  'New session or real channel send; frontend display', 'W8 wrapper; W5/W6 original extension/session owners');

for (const area of ['web-host', 'desktop']) for (const clause of ['LIFE', 'PERSIST', 'CONF', 'RUNTIME', 'UNI-08']) {
  const id = `${area}/${clause}/external-profile`;
  if (area === 'web-host') {
    const refs = clause === 'PERSIST' ? ['WEB38', 'LINUX44'] : clause === 'CONF' ? ['WEB38', 'LINUX44', 'R3']
      : ['LINUX45', 'LINUX46', 'CLEAN47', 'WS48', 'DELETE54'];
    const local = clause === 'PERSIST'
      ? 'Private backend save/cold-read already independently verified; bind exact persisted authority/config paths and no-replay assertions to unified candidate. No missing generic restart prerequisite.'
      : clause === 'CONF' ? 'Backend valid/invalid config/profile is verified; enumerate native-dialog suffix separately rather than hold backend blocked.'
        : 'Reuse exact independently verified Linux lifecycle/cleanup and macOS deletion54; reconcile file deltas for unified candidate. No new generic Web/Gateway health/stop/delete prerequisite.';
    const conditional = clause === 'CONF'
      ? 'Native Linux choose/cancel needs named existing dialog binary and selected display session; no install. Browser workflow is outside nonfrontend scope unless coordinator names a backend-dependent requirement.'
      : clause === 'PERSIST' ? 'Broader migrations/source-watermark/business recovery only for named supported stores; original W1/domain store authority retained, no replay of external effects.'
        : 'Full installed/native/active business-resource profile requires named existing artifact and permitted workload; arbitrary descendants/custom hosts are not covered by54.';
    add(id, clause === 'CONF' ? 'BACKEND_VERIFIED_NATIVE_DIALOG_CONDITIONAL' : 'BACKEND_BOUNDED_VERIFIED_UNIFIED_BINDING_PENDING', refs,
      local, conditional, 'Windows USER_EXCLUDED_NOT_TESTED;frontend-only browser/UI;deployment/install/new session forbidden', 'W8 host;original business owners;W7 unified review');
  } else {
    const local = clause === 'PERSIST'
      ? 'Keep real private two-launch appearance persistence as author evidence; independent review/binding pending, not absent Electron/profile.'
      : clause === 'CONF' ? 'Keep actual IPC/native macOS cancel-select as author evidence; main validation and independent development startup recovery already verified. Independent suffix disposition pending.'
        : 'Development Electron/Web/Gateway startup-config/retry/quit already independently verified; bind exact main/preload/runtime files. Retain actual minimize red and minimal Electron reproduction, no unsupported PilotDeck repair.';
    const conditional = clause === 'PERSIST'
      ? 'Native selection memory and full installed product persistence need explicit selected existing app/profile; do not repeat two-launch appearance green.'
      : clause === 'CONF' ? 'Linux native picker/installed product options require named existing binary/display/app; no install.'
        : 'Full installed/Linux desktop runtime or update transaction requires named existing app/package/feed; development wrapper evidence cannot substitute. Minimize is environment-limited with retained red.';
    add(id, ['PERSIST', 'CONF'].includes(clause) ? 'DEVELOPMENT_AUTHOR_SUFFIX_REVIEW_PENDING' : 'DEVELOPMENT_BACKEND_VERIFIED_INSTALLED_PROFILE_CONDITIONAL',
      ['DESK42', 'IPC'], local, conditional,
      'Windows excluded;actual installation/update/publication/deployment forbidden;frontend UI out of scope', 'W8 desktop;W7 review;profile owner');
  }
}
const releaseActions = {
  PERSIST: 'Remote tag/release/asset linkage is not proven by temporary repo/GITHUB_OUTPUT; existing local34 preserved.',
  CONF: 'W8 detect-release productionPaths and W6 workflow consumers must agree on SDK/runtime/build inputs; local technical ownership decision still needed.',
  RUNTIME: 'Injected retry eligibility/live-state/one-rerun behavior30 is recorded; obtain independent review of those retained inputs, not a rerun of34.',
  CODE: 'Freeze W8 version/manifest/detect scripts and W6 workflow fields in one source list; no repository-wide style acceptance.',
  'UNI-01': 'Name version computation -> workflow -> asset/feed owner at each stage; no second version registry.',
  'UNI-03': 'Keep retry30 API stub behavior distinct from real Actions idempotency and publication; independent review pending.',
  'UNI-04': 'Bind local platform/architecture/manifest matrix to selected actual artifact list; no published multi-platform equivalence yet.',
  'UNI-06': 'Keep API error propagation/publication-failure no-rerun30 separate from real partial-upload recovery.',
  'UNI-08': 'Define selected install/update recovery evidence from package/feed/two versions; local updater fixtures are not an update transaction.',
};
for (const [clause, local] of Object.entries(releaseActions)) add(`desktop/${clause}/question/W6-RQ-002`,
  ['CONF', 'CODE', 'UNI-01'].includes(clause) ? 'LOCAL_RELEASE_CONTRACT_RECORD_REQUIRED' : 'LOCAL_RELEASE_EVIDENCE_EXTERNAL_EFFECT_EXCLUDED', ['RELEASE'], local,
  'W6 workflow owner and named package/feed/artifact inputs; no real publication/installation authorized. These are precise external suffixes, not a reason to block already-completed local checks.',
  'Real Actions dispatch/rerun,tag/release upload,install/update/deployment forbidden;Windows excluded', 'W8 scripts;W6 workflow/release authority;W7 review');
assert.equal(finite.size, 25);

const coverage = [
  { entry: 'Express DELETE /plugins/:name -> original bridge -> begin/finish RPC', configuration: 'Same host+HOME;original Web active owner;canonical immediate non-symlink <resolvePilotHome>/plugins child;manifest.name;matching Gateway pilotHome;v1 same operation/permit/connection.',
    evidence: ['DELETE54'], gap: 'Only seven named macOS source-loader scenes;no installed full Web server,remote user/host or arbitrary plugin tree. Unknown cannot auto-recover.' },
  { entry: 'createLocalGateway -> new PluginContributionAuthority + createNativePluginDeletionCoverage -> ProjectRuntimeRegistry', configuration: 'Native provider always wired here;host-user contribution sqlite,not PILOT_HOME. One authority rejects another/unconfirmed authority;no configuration boolean establishes completeness.',
    evidence: ['DELETE54'], gap: '54 runs one Gateway;native authority child refusal is W6/W5 bounded evidence,not real competing Gateway topology. Direct/custom registries without provider refuse deletion;legacy binaries/direct loaders bypassing authority are outside guaranteed coverage.' },
  { entry: 'ProjectRuntimeRegistry.buildRuntime / retainedRuntimes / wholeRegistryDrain', configuration: 'Claims global+project plugin roots and builtin paths;drains all retained non-disposed runtimes,reloadTail,original leases/disposers;no new runtime/public leases during fence.',
    evidence: ['DELETE54', 'RESOURCE72'], gap: '54 uses builtinPlugins:[] and one project/no business session. Native W6 fixtures establish retained/SDK controls separately;arbitrary active business resources/multiple selected roots need explicit owner inventory in unified acceptance.' },
  { entry: 'ProjectRuntimeRegistry direct SDK loading and finish reconstruction', configuration: 'Claims actual SDK plugin canonical path before loading;owns SDK maps;drains originals and loads fresh surviving plugin files before release.',
    evidence: [], gap: 'W6 alignment17 independently reviewed by W5 covers fixture/native SDK objects;54 does not create SDK contributions. Full configured SDK survivor matrix remains conditional,not missing provider implementation.' },
  { entry: 'PluginRuntime.createPluginDeletionOwner -> finish(cancelled)', configuration: 'Disk source rebuilt by loader;programmatic builtin must supply trusted rebuild returning fresh plugin+validate;identity/callback checks and validation before publication;missing/empty/failed factory -> result_unknown/fence retained.',
    evidence: ['RESOURCE72'], gap: 'Availability tightening:existing builtins without factory cannot promise cancellation success. Trusted validator correctness/shared external state not universally proven. No Web cancellation endpoint is added;54 only deleted/unknown. Cleanup-error execution not covered byR72.' },
];

const allFacets = rows.flatMap(row => [...row.covered_receipts, ...row.unlinked_local_actions, ...row.deferred_actions]);
assert.equal(allFacets.length, 105);
const byId = new Map(allFacets.map(f => [f.id, f]));
assert.equal(byId.size, 105);
const current = [];
function refsFor(parent) {
  const [area, clause] = parent.split('/');
  const refs = new Set(['R3']);
  if (area === 'web-host' && ['MAN', 'CALL', 'TYPES'].includes(clause)) refs.add('D24');
  if (area === 'web-host' && ['LIFE', 'PERSIST', 'CONF'].includes(clause)) refs.add('LINUX44');
  if (area === 'web-host' && ['LIFE', 'RUNTIME', 'EXT', 'UNI-08'].includes(clause)) refs.add('DELETE54');
  if (area === 'desktop' && ['MAN', 'LIFE', 'CONF', 'RUNTIME', 'UNI-08'].includes(clause)) refs.add('DESK42');
  const row = rows.find(row => row.clause === parent);
  for (const facet of row?.deferred_actions ?? []) for (const ref of finite.get(facet.id)?.evidence ?? []) refs.add(ref);
  return [...refs];
}
for (const row of rows) for (const facet of [...row.covered_receipts, ...row.unlinked_local_actions, ...row.deferred_actions]) {
  const detail = finite.get(facet.id);
  const value = detail ?? { id: facet.id,
    state: facet.classification === 'REUSABLE_SOURCE_REVIEW_RECEIPT' ? 'RETAINED_SOURCE_REVIEW_NOT_WHOLE_BEHAVIOR_PASS' : 'NAMED_CURRENT_RECEIPT_NOT_WHOLE_FACET_PASS',
    evidence: refsFor(row.clause), local_must: 'No new production defect assigned;retain exact assertion provenance and check unified-source delta only. Source-only coverage must not be upgraded to behavior by nearby review.',
    conditional_remaining: 'Original requirement breadth beyond named assertion remains subject to unified acceptance;see source_review.remaining and original requirement mapping.',
    excluded: 'Windows/frontend/forbidden external operations as applicable;no global acceptance', owner: facet.owner, whole_facet_pass: false };
  current.push({ ...value, parent: row.clause, historical_classification: facet.classification,
    evidence_association: detail ? 'Selected exact suffixes;scope limited by evidence catalogue' : 'Parent-level supporting evidence only;not proof every facet assertion ran',
    legacy_receipt: facet.receipt ?? null, legacy_review: facet.independent_review ?? facet.source_review ?? null });
  facet.finite_resolution_0001 = { report: `${reportDir}/finite-remaining-20261026.md`, state: value.state,
    evidence: value.evidence, local_must: value.local_must, conditional_remaining: value.conditional_remaining,
    excluded: value.excluded, whole_facet_pass: false };
  if (facet.native_delete_split_all_2323) {
    Object.assign(facet.native_delete_split_all_2323, { status: 'REVIEW_PASS_BOUNDED_NATIVE_DELETION_SEVEN_SCENES',
      independent_review: evidence.DELETE54.report, independent_receipt: evidence.DELETE54.receipt,
      remaining: 'Selected seven-scene chain independently verified;conditional owner matrix/unified file binding remains. R72 verified safe refusal/validated factory only;no universal builtin cancellation promise.' });
  }
}

const originals = original.flatMap(row => row.subrequirements.filter(f => f.id.startsWith(`${row.id}/required/`))
  .map(f => ({ id: f.id, parent: row.id, requirement: f.requirement, authority: row.authority })));
assert.equal(originals.length, 100);
function mapping(f) {
  if (byId.has(f.id)) return { ids: [f.id], relation: 'EXACT_ID_PRESERVED' };
  const [area, clause] = f.parent.split('/');
  const suffix = f.id.split('/').at(-1);
  const candidates = [];
  const addIf = id => { if (byId.has(id)) candidates.push(id); };
  if (['MAN', 'TYPES', 'EXT'].includes(clause)) addIf(`${f.parent}/target-contract`);
  if (['LIFE', 'CONF', 'RUNTIME', 'UNI-08', 'PERSIST'].includes(clause)) addIf(`${f.parent}/external-profile`);
  if (clause === 'CALL' && area === 'web-host') addIf(`${f.parent}/required/0`);
  if (clause === 'CALL' && area === 'desktop') addIf(`${f.parent}/question/W6-RQ-004`);
  if (clause === 'PROJECTION') for (const index of [1, 2]) addIf(`${f.parent}/required/${index}`);
  if (clause.startsWith('UNI-')) for (const id of [`${f.parent}/question/W6-RQ-101`, `${f.parent}/question/W6-RQ-002`, `${f.parent}/question/W6-RQ-004`]) addIf(id);
  return { ids: candidates, relation: candidates.length ? 'SPLIT_OR_RELATED_NOT_SEMANTIC_EQUIVALENCE' : 'NO_CURRENT_FACET_EQUIVALENT_SOURCE_REQUIREMENT_RETAINED',
    mapping_limit: `Original ${clause}/${suffix} is not discharged by a narrower question/profile;reconcile exact requirement in unified acceptance.` };
}
const originalGap = {
  MAN: 'Actual selected provides/requires/version graph and pre-acquisition rejection/reverse rollback must be bound to production factories;manifest projection alone is insufficient.',
  CALL: 'List actual command/query/observation/event methods with input/output/order/short-circuit/error/cancel/retry owner. Picker-only question or aggregate call facet does not discharge all seven original dimensions.',
  LIFE: 'Match named startup/disconnect/delete/replace/drain assertions to selected host.54 closes native deletion scenes;42/45/47/48 close their named lifecycle scenes only;installed/native/other resources conditional.',
  ENTITY: 'Retain original entity owner/type/ID/scope/revision/causal source and sink/query authority records;selected identity helper is not full permission/pagination/retention proof.',
  PERSIST: 'Identify persisted authority and source watermark/migration/no-external-replay assertions. Permission cold-read and appearance persistence cover only their selected stores.',
  TYPES: 'Map actual consumed methods and errors to distinct domain/Module/Gateway/ACP authority;named compatibility helpers and IPC are partial,not generated-schema equivalence.',
  PROJECTION: 'Bind source/watermark/invalidation/prohibition of reverse commit to actual producer-consumer fields;do not treat an omitted source facet as discharged.',
  CONF: 'Bind actual production entry/profile/config to evidence;source-loader and development backend are declared profiles,not installed product equivalents.',
  RUNTIME: 'Identify original context/transcript/request/commit/completion owner;54 proves deletion completion only and42 startup/retry only;no business-session completion claim.',
  EXT: '54 + R72 settle named deletion/refusal/resource rebuild boundaries;conditional scope/generation/session/resource owner matrix and existing wire limitations remain explicit.',
  CODE: 'Source-language/style review only for named files;no whole-repository engineering-style or behavioral acceptance.',
  'UNI-01': 'Name original mechanism authority at each host boundary;release question is narrower than general mechanism ownership.',
  'UNI-02': 'Retain original trace/causality chain source review;no new instrumentation required absent a specific missing owner event.',
  'UNI-03': 'Map original writer/commit receipt;injected single-commit/retry controls do not establish external publication atomicity.',
  'UNI-04': 'Bind actual assembly/instance identity to selected source and resource scope;different historical candidates are not one unified instance.',
  'UNI-05': 'Identity/causality across original operation and owner remains required;release metadata question alone is not equivalent.',
  'UNI-06': 'Enumerate query/compatibility authority;picker/release-specific questions do not cover every host query.',
  'UNI-07': 'Classify each cache/queue/lock/process registration as local mechanism or original business fact;do not infer absence of duplicate authority from a missing current facet.',
  'UNI-08': 'Named behavioral receipts with exact inputs/exits only;bind union into selected supported configuration without extrapolating installed/native/provider acceptance.',
};
const restored = {
  'web-host/UNI-07/required/0': { original_text: '对缓存、投影、outbox、传输缓冲逐项登记来源、作用域、保留/失效、重放去重、缺口与释放规则',
    local: 'Reconcile actual Gateway cache,active-turn replay,input queue+version2 pending-inputs outbox,title/query/tool/subprompt caches,watcher generations,plugin subprocess/participant maps and per-response collectors. Bind source/scope/invalidation/dedup/gap/release to original owner;HTTP drain is partial only.',
    existing: ['W6 boundaries03', 'bridge-original500/561b', 'bridge-title-cache561', 'config-controls170', 'web-collector14', 'W5 web-http854 bounded24', 'W7 native54'],
    actual_gap: 'Outbox completeness/watermark/dedup/release and full named-cache inventory remain;truncated replay/query cache/source lifetime not certified by deletion54.' },
  'desktop/UNI-05/required/0': { original_text: '既有事件跨进程转发保留eventId/producer/sequence；新子操作关联父操作，重试保留逻辑身份和attempt',
    local: 'Classify actual main->Web/Gateway/readiness/configuration/retry IPC,quit window generation,update task/recovery and renderer/menu/picker boundaries as new commands or forwarded domain events. Map original sender/operation,parent/attempt and sole terminal owner;execute missing retired-child/late callback assertion only after exact method table.',
    existing: ['W6 node-download524 binary/cause only', 'update-recovery550 coalescing only', 'desktop-file807 original document only', 'W7 desktop42 development startup/retry'],
    actual_gap: 'No exact forwarded-event/sender/parent/attempt matrix;status phase/message/logPath and private generation/PID are not proof of domain event identity. Installed update not authorized.' },
};
const crosswalk = originals.map(f => ({ ...f, current_mapping: mapping(f), supporting_evidence: refsFor(f.parent),
  finite_local_obligation: restored[f.id]?.local ?? originalGap[f.parent.split('/')[1]],
  ...(restored[f.id] ? { exact_original_reconciliation: { ...restored[f.id], report: `${reportDir}/original-required-0031.md`, whole_requirement_pass: false } } : {}),
  status: 'BOUNDED_EVIDENCE_ONLY_OR_FINITE_REMAINDER', whole_requirement_pass: false }));
const direct = crosswalk.filter(f => f.current_mapping.relation === 'EXACT_ID_PRESERVED').length;
assert.equal(direct, 61);
const clauseTable = rows.map(row => {
  const required = crosswalk.filter(f => f.parent === row.clause);
  const facets = current.filter(f => f.parent === row.clause);
  return { clause: row.clause, original_required_count: required.length, current_facet_count: facets.length,
    original_required_ids: required.map(f => f.id), current_facet_ids: facets.map(f => f.id),
    finite_remainders: facets.filter(f => finite.has(f.id)).map(f => f.id), evidence: refsFor(row.clause),
    unmapped_original_ids: required.filter(f => !f.current_mapping.ids.length).map(f => f.id), parent_acceptance: 0 };
});
assert.equal(clauseTable.length, 38);

// Prepare a stable list, not a new candidate or a behavior execution.
const candidate = review54.author_candidate;
const manifest = JSON.parse(fs.readFileSync(path.join(path.dirname(candidate), 'inputs.json'), 'utf8'));
const roots = {
  W8_HTTP: ['ui/server/routes/plugins.js', 'ui/server/utils/plugin-loader.js', 'ui/server/utils/plugin-process-manager.js',
    'ui/server/utils/plugin-runtime-owner.js', 'ui/server/utils/plugin-deletion-participant.js', 'ui/server/pilotdeck-bridge.js',
    'ui/server/utils/processIdentity.cjs', 'ui/server/utils/pilotPaths.js'],
  W6_GATEWAY: ['src/cli/createLocalGateway.ts', 'src/cli/ProjectRuntimeRegistry.ts', 'src/cli/NativePluginDeletionCoverage.ts',
    'src/cli/PluginContributionAuthority.ts', 'src/cli/PluginDeletionParticipant.ts', 'src/cli/PluginDeletionBarrier.ts',
    'src/gateway/protocol/types.ts', 'src/gateway/protocol/frames.ts', 'src/gateway/client/InProcessGateway.ts',
    'src/gateway/client/RemoteGateway.ts', 'src/gateway/server/GatewayWsConnection.ts'],
  W5_OWNER: ['src/extension/plugins/runtime/PluginRuntime.ts', 'src/extension/plugins/runtime/PluginRegistry.ts', 'src/extension/plugins/protocol/plugin.ts'],
  W8_HOST: ['ui/server/index.js', 'ui/server/webRuntimeSupervisor.js', 'ui/server/services/pilotdeckConfigWatcher.js',
    'ui/server/services/runtimeCoordination.js', 'ui/server/routes/modules.js', 'ui/server/routes/projects.js',
    'ui/server/projects.js', 'ui/server/staffdeck-publish-runtime.mjs'],
  W8_DESKTOP: ['apps/desktop/src/main.ts', 'apps/desktop/src/filePicker.ts', 'apps/desktop/src/updates.ts',
    'apps/desktop/src/desktopCommands.ts', 'apps/desktop/src/appearanceStorage.ts', 'ui/shared/desktopCommands.d.ts'],
  READ_ONLY_PRELOAD: ['apps/desktop/src/preload.ts', 'apps/desktop/src/preloadChrome.ts'],
  READ_ONLY_ASSEMBLY_METADATA: ['src/composition/moduleAssembly.ts', 'src/composition/portAssembly.ts',
    'src/composition/types.ts', 'package.json', 'ui/package.json', 'apps/desktop/package.json',
    'tsconfig.json', 'apps/desktop/tsconfig.json'],
  READ_ONLY_W6_WORKFLOW: ['.github/workflows/release.yml', '.github/workflows/release-retry.yml',
    '.github/workflows/desktop-build.yml', '.github/workflows/desktop-linux.yml', '.github/workflows/desktop-macos.yml'],
  W8_RELEASE: ['apps/desktop/scripts/detect-release.mjs', 'apps/desktop/scripts/release-version.mjs',
    'apps/desktop/scripts/create-release-manifest.mjs', 'apps/desktop/scripts/retry-release-build.cjs',
    'apps/desktop/scripts/set-ci-version.mjs', 'ui/server/services/releaseService.js'],
  W8_ORACLES: ['tests/nonfrontend-conformance/W8-freeze-native-delete.mjs',
    'tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs', 'tests/nonfrontend-conformance/W8-native-delete-split-worker.mjs',
    'tests/nonfrontend-conformance/W8-native-delete-gateway-worker.mjs', 'tests/sdk/E-phase2-chain-fixture.ts'],
};
const stableFiles = Object.entries(roots).flatMap(([owner, files]) => files.map(file => {
  const selected = path.join(source, file); assert.ok(fs.existsSync(selected), file);
  const captured = path.join(candidate, file), stat = fs.statSync(selected);
  return { owner, file, source: selected, bytes: stat.size, source_mtime_ms: stat.mtimeMs,
    request54_path: fs.existsSync(captured) ? captured : null,
    request54_bytes_equal: fs.existsSync(captured) ? fs.readFileSync(selected).equals(fs.readFileSync(captured)) : null,
    capture_required: 'Freeze this exact file plus imported closure and metadata;no write ownership transfer' };
}));
const stable = { status: 'PREPARATION_LIST_NOT_NEW_UNIFIED_ACCEPTANCE', base_candidate: candidate,
  base_regular_files: manifest.files, base_regular_count: manifest.files.length,
  base_source_differences: manifest.files.filter(f => !fs.readFileSync(path.join(source, f)).equals(fs.readFileSync(path.join(candidate, f)))),
  named_files: stableFiles,
  required_metadata: ['source/copy path,bytes,source+copy mtimes;complete import closure and build-entry choice',
    'Node executable/version/ABI;better-sqlite3 version/native ABI and real construction receipt;TSX/Electron/SDK versions',
    'dependency link targets and actual resolution;external mutable dependency limitation;do not claim standalone closure',
    'package.json/ui/package.json/desktop package+tsconfig;selected config/profile/ports/private homes;argv/cwd/env',
    'frozen exact tests/assertions and raw command exits;W7/W4 nonauthor receipts and original reds;one serial runner only'],
  additional_owner_inputs: ['W1 actual selected assembly/schema closure;W4 runtime method matrix',
    'W6 workflow/release field consumers (read-only,allocation required for edits)',
    'W5 R72 exact repair oracle plus old cancellation reds from its frozen candidate,not rewritten expectations',
    'Desktop full source/resources/preload and selected existing runtime closure from42;54 does not contain desktop app'],
  exact_preserved_review_inputs: [
    { owner: 'W5/W4_READ_ONLY', candidate: review72.candidate,
      manifest: path.join(path.dirname(review72.candidate), 'candidate.json'),
      tests: ['tests/nonfrontend-conformance/W5-plugin-r70-resource-repair-20261025.spec.ts',
        'tests/nonfrontend-conformance/W5-plugin-deletion-owner-20261025.spec.ts',
        'docs/plan/nonfrontend-conformance/W4/remediation/plugin-deletion-owner-controls-1525.spec.ts',
        'tests/nonfrontend-conformance/W5-plugin-r70-successor-controls-20261025.spec.ts'],
      receipt: review72.receipt,
      limit: 'Keep original no-factory failures/result_unknown;do not edit expectations or reissue their unaffected greens.' },
    { owner: 'W7_READ_ONLY', candidate: evidence.DELETE54.independent_candidate,
      receipt: evidence.DELETE54.receipt,
      input_binding: `${review54.artifact}/inputs.json`,
      limit: 'Use actual retained reviewer input file if named differently by receipt;do not manufacture historical dependency closure.' },
  ],
  acceptance_next: 'Coordinator selects one unified supported configuration and freezes union before scheduling only missing/delta assertions. This turn runs no behavior;old candidate greens are not reissued.' };

const document = { id: 'W8_FINITE_REMAINING_20261026_0001', authority: 'Coordinator00:01;no added scenes/no old green reruns',
  counts: { clauses: 38, transferred_required: 100, current_facets: 105, exact_required_ids_preserved: direct,
    required_related_or_unmapped: 100 - direct, other_current_ids: 105 - direct, legacy_deferred_split_individually: 25 },
  counting_limit: '100 required and105 current are different sets;61 exact IDs+39 related/unmapped original requirements;105=61+44 questions/targets/profiles. No five-item additive shortcut.',
  consumed: ['DELETE54', 'RESOURCE72'], removed_generic_prerequisites: ['native coverage provider absent', 'participant stage interface missing',
    'real permitted HTTP/WS/subprocess deletion not executed', 'separate Gateway OS-process proof absent',
    'W4 stable input intake missing', 'resource01 unsafe shallow builtin readmission awaits B disposition', 'W7 request54 pending'],
  compatibility_limit: 'Unrebuildable builtin cancelled returns result_unknown and retains fence;no unconditional backwards-compatible success. Old no-factory tests remain red.',
  evidence, clause_table: clauseTable, original_required_crosswalk: crosswalk, current_facets: current,
  original_requirements_without_current_equivalent: crosswalk.filter(f => !f.current_mapping.ids.length),
  finite_remainders: [...finite.values()], conditional_owner_coverage: coverage, stable_input_list: stable,
  acceptance: { global_pass: false, parent_acceptance: 0, all_facets_pass: false,
    legacy_25_count_is_not_current_blanket_blocker: true, new_behavior_runs: 0, production_edits: 0 } };
const write = (file, value) => fs.writeFileSync(path.join(source, reportDir, file), value);
write('finite-remaining-20261026.json', `${JSON.stringify(document, null, 2)}\n`);
write('unified-stable-files-20261026.json', `${JSON.stringify(stable, null, 2)}\n`);
const escape = text => String(text ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ');
const table = (headers, body) => [headers.join(' | '), headers.map(() => '---').join(' | '),
  ...body.map(row => row.map(escape).join(' | '))].map(line => `| ${line} |`).join('\n');
const md = [
  '# W8 有限剩余表（2026-10-26 00:01 协调）',
  '本次只消费精确独立复核和整理验收输入，未新增场景、重跑旧绿或修改生产代码。此表取代旧“25整组deferred”的行动描述；旧25计数与历史分类保留为来源，不是当前统一阻塞结论。没有全PASS或parent验收。',
  'W7 request54：独立7/7、findings[]、自然exit0。W4 R72：新资源控制8/8；无factory的原取消1例和legacy资源1例仍各exit1/result_unknown，作为已接受的安全收紧保留。无法可信重建builtin时取消必须unknown并保留fence，不承诺向后兼容成功。',
  '## 计数与映射', document.counting_limit,
  '38条款来自W8-scope；原100逐项取自W6 clauses的required；当前105来自remaining-actions。61个原required ID直接保留，39个原required为拆分/相关/无直接对应，另44个当前项为question/target/profile。下列对应不表示语义覆盖；无对应原required继续保留，不能丢弃。',
  table(['条款', '原required', '当前facet', '有界证据索引', '有限剩余/未映射'], clauseTable.map(r => [r.clause, r.original_required_count, r.current_facet_count,
    r.evidence.join(','), [...r.finite_remainders, ...r.unmapped_original_ids].join(';') || '无新缺陷分配；原source/命名断言仍须统一候选对应，不等于整条PASS'])),
  '## 精确证据', table(['索引/性质', '候选', '非作者回执/范围'], Object.entries(evidence).map(([id, e]) => [
    `${id}/${e.kind}`, e.candidate ?? '见精确回执', `${e.receipt ?? '无非作者回执；作者证据'}; ${e.report}; ${e.scope}`])),
  '## 原25项逐项剩余', table(['facet/状态', '证据', '本地必须实现或必测/核定', '条件环境/owner与排除'], [...finite.values()].map(f => [
    `${f.id}: ${f.state}`, f.evidence.join(','), f.local_must, `${f.conditional_remaining} Owner:${f.owner}. 排除:${f.excluded}`])),
  '这些本地动作是有限的记录、源绑定、缺口矩阵或独立验收义务；未确认新生产缺陷时不预设必须改代码。需要新业务session/真实发布的项明确受当前禁令约束，不用窄fixture冒充。',
  '## 条件 Owner Coverage', table(['入口', '实际配置/范围', '证据及剩余缺口'], coverage.map(c => [c.entry, c.configuration, `${c.evidence.join(',') || 'W6/W5 native17独立范围，见说明'};${c.gap}`])),
  '删除54已解决真实provider/原participant/同host跨进程原子进程/HTTP文件配置/finish ACK顺序前置。它未关闭通用request41范围表。第二Gateway保守拒绝、无provider拒绝、远端不同user/home不受本地owner覆盖，是配置边界，不能用进程枚举声称完整owner。',
  '## 统一候选稳定文件',
  '`unified-stable-files-20261026.json`枚举request54全部1615输入，以及跨W8/W5/W6/main/preload/release的命名文件、当前字节长度/mtime和与54的对应。桌面/assembly/workflow额外闭包必须另冻结；准备清单不等于新的完整候选。既有54/W4/W7候选不改。',
  table(['唯一owner/只读边界', '文件', '54对应'], stableFiles.map(f => [f.owner, f.file,
    f.request54_path ? (f.request54_bytes_equal ? '字节相同' : '当前有差异；统一冻结需归因') : '54未包含，统一冻结另纳入'])),
  ...stable.required_metadata.map(x => `- ${x}`),
  '协调选定支持配置并冻结上述union后，只验新增缺口/有因差异；旧绿不重跑充数。跨owner文件列入验收输入不转移写权限。',
  '## 原100逐项对应', table(['原required/要求', '当前105对应', '关系/本地义务'], crosswalk.map(f => [
    `${f.id}: ${f.requirement}`, f.current_mapping.ids.join(';') || '无直接等价项，保留原要求', `${f.current_mapping.relation};${f.finite_local_obligation}`])),
  '## 00:31 原要求恢复',
  '`original-required-0031.md`恢复web-host/UNI-07/required/0与desktop/UNI-05/required/0原文、真实源码状态表、原证据实际边界及具体缺口。两项仍属原100，无当前105等价项，不新增到105，不因缺失映射消失，不标PASS。机器crosswalk保存exact_original_reconciliation。',
  '## 当前105逐项状态', table(['当前facet', '状态', '有界证据关联（非整项PASS）'], current.map(f => [
    f.id, f.state, `${f.evidence.join(',')};${f.evidence_association}`])),
  '机器表保留每项legacy receipt/source-review/remaining、原authority和精确候选索引。source review不升级为行为；question专项不替代完整原required。Windows明确USER_EXCLUDED_NOT_TESTED；前端展示排除；禁止部署/安装/发布/commit/push/真实发送/新session/chat/跨chat消息。parent_acceptance=0。',
];
write('finite-remaining-20261026.md', `${md.join('\n\n')}\n`);
fs.writeFileSync(path.join(source, reportDir, 'remaining-actions.jsonl'), `${rows.map(r => JSON.stringify(r)).join('\n')}\n`);
console.log(JSON.stringify({ ...document.counts, states: [...finite.values()].reduce((out, f) => {
  out[f.state] = (out[f.state] ?? 0) + 1; return out;
}, {}), stable_named_files: stableFiles.length, request54_drift: stable.base_source_differences,
  new_behavior_runs: 0, reports: ['finite-remaining-20261026.md', 'finite-remaining-20261026.json', 'unified-stable-files-20261026.json'] }));
