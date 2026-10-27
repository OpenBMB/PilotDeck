import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const author = join(workspace, 'docs/plan/nonfrontend-conformance/W6/remediation');
const read = file => readFileSync(file, 'utf8');
const lines = file => read(file).trimEnd().split('\n').map(JSON.parse);
const input = 'finite-requirement-reconciliation-20261025';
const parents = lines(join(author, input + '.jsonl'));
const original = new Map(lines(join(author, 'clauses.jsonl')).map(row => [row.id, row]));
const reconciliation = JSON.parse(read(join(author, input + '.json')));
assert.equal(parents.length, 185);
assert.equal(parents.flatMap(p => p.facets).length, 494);
assert.equal(reconciliation.historical_queue_dispositions.length, 295);
for (const parent of parents) {
  assert.equal(parent.original_required, original.get(parent.id).required);
  assert.equal(parent.authority, original.get(parent.id).authority);
}

const id = 'W5-LOCAL03-SEMANTIC-DOCUMENTARY-20261025';
const report = 'reviews/w6-local03-semantic-20261025.md';
const rules = {
  MAN: 'Actual identity/scope/provides/requires and pre-acquisition admission must be evidenced. String anchors prove declaration text only;local structural validation does not prove a combined remote graph or readiness.',
  CALL: 'Only named method/input/order/error/cancel/retry scenes are covered. A successful turn or operation inventory alone does not prove all public methods;transport correlation is not business idempotency.',
  LIFE: 'Keep startup,disconnect,unload,replacement and drain distinct. Controlled gates prove executed ordering;cleanup refusal cannot become successful release. No arbitrary schedule or forced physical release task follows automatically.',
  ENTITY: 'Preserve owner and original identity;separate memory runtime-live and durable session sources. Named scope/page/retention cases do not imply another source has durable history. Query must not write facts.',
  PERSIST: 'Supported-format refusal/restore and source anchors are bounded to the original owner. Explicit format upgrade/failure evidence exists in cli-host and is reusable where the same native owner is selected;do not demand separate migrations in every adapter.',
  TYPES: 'Sample compatibility and official codec conversion do not establish all independent schema/version/validator/handler/SDK authority. The five exact owner handoffs remain;four historical Module mismatch samples are already reconciled.',
  PROJECTION: 'Source identity,watermark,invalidation and no reverse writes are separate conditions. Native saved results remain authority;source-specific gaps remain visible. No complete message reconstruction inferred from IDs alone.',
  CONF: 'Actual local root/default sidecar/native storage/installed consumer scenes are meaningful bounded evidence. Controlled provider limits do not erase those results or establish deployed peer/editor/sandbox profiles.',
  RUNTIME: 'Transcript/Context/Request,owner receipts and completion barriers stay separate. Saved/canonical/provider-body equality is useful but does not resolve the18 retained source-mapping reasons or prove full reconstruction.',
  EXT: 'Backend EXT/IN/STATE/SESSION/RESOURCE duties remain applicable;visual exclusion is exact. Existing binding/fork/partial-cut/refusal evidence is bounded. File restoration is an explicit capability,not automatic rollback;unavailable full restoration stays with original owners.',
  CODE: 'Source/design review only,not behavior or whole-source style approval. Existing current-code-review and exact independent deltas may be reused;large files and arbitrary schedule limits are not standalone runner requests.',
  'UNI-01': 'Named owner/Port behavior and source anchors are bounded evidence;complete mechanism/write inventory is a documentary review obligation,not inferred from one lifecycle result.',
  'UNI-02': 'Shared native sink and retained original identity are covered only for named producers;telemetry delivery does not become authoritative Session history.',
  'UNI-03': 'Native receipt/source and mirror isolation demonstrate selected single-owner behavior;no global exactly-once or cross-owner transaction inferred.',
  'UNI-04': 'Selected production roots and explicit borrowed/owned instances are bounded;multiple scoped instances are allowed. Generic validation does not establish every adapter graph.',
  'UNI-05': 'Original event/producer/sequence and operation/attempt must retain meaning. Transport message IDs are not business receipt or idempotency identities.',
  'UNI-06': 'Named SDK/Gateway/CLI readers preserve same-source gaps;compatible projections do not create another authority. Cold query LOCAL02 is already independently delivered.',
  'UNI-07': 'Caches,queues,leases and projection maps are permitted with declared source/lifetime. Named isolation/drain does not replace full inventory;no new heap/timer census inferred.',
  'UNI-08': 'Real local roots/native effects and negative scenes count only for their selected profile. Interface/text presence does not replace behavior;external exclusions do not negate local evidence.',
  A2A: 'Keep local task identity/remote task/context,capability discovery,acceptance and terminal separate. Existing lost-ACK/query/no-replay and same-context multi-task sources prevent inventing those as new missing tests.',
  WAIT: 'Accept/consume,duplicate/conflict,expiry/cancel and declared recovery are distinct. Ordered LOCAL01 is already reviewed. Same-content original-confirmation target conflicts with current delivered:false duplicate behavior and needs protocol disposition.',
  CHANNEL: 'Platform registration,acceptance/delivery/unknown,inbound identity/retention and drain are distinct. Generic Gateway socket delivery or CLI input cleanup cannot establish platform deduplication.',
  ACP: 'ACP stable-v1 mapping/refusal/permission/MCP and terminal need ACP-specific evidence. Dynamic SDK MCP lifetime alone is not editor mapping. Real editor binding remains external;source applicability can be reviewed locally.',
  SDK: 'Installed public imports and executed native chains/subpaths are already supplied. Older installed output remains its frozen build;no repetitive rebuild is needed for arbitrary drift. Full released version authority remains separate.',
  TELEMETRY: 'At-least-once sender retries retain eventId;receiver owns durable deduplication. Local Set and2xx do not establish deployed atomic effect-plus-dedup across restart/concurrent duplicates.',
};

const sourceOnlyManifest = parents.flatMap(p => p.facets).filter(f => f.named_assertions.length
  && f.named_assertions.every(e => e.run === 'manifest-assembly-1638')).map(f => f.id);
assert.equal(sourceOnlyManifest.length, 27);
const findings = [
  { id: 'LOCAL03-WAIT-CONFIRMATION', facets: ['gateway/WAIT/required/1'], kind: 'OWNER_PROTOCOL_DISPOSITION',
    original: 'module-entity-contract.zh.md:462 requires identical reply identity/content to return original confirmation;conflicts must refuse.',
    evidence: ['W6-remediation-gateway-native-question.spec.ts:124-126', 'W6-gateway-question-decision-race.spec.ts:124-133', 'GatewayInteractionCoordinator.ts:112-140', 'extension-session-contract.zh.md:108'],
    assessment: 'Current native tests explicitly expect first delivered:true then identical duplicate delivered:false;implementation consumes/removes pending entry and returns false when absent. Duplicate side effects are prevented,but original-confirmation target is not established. Dedicated dialog policy also says duplicate/expired responses refuse. No registered document decision resolving these scopes was found in DOC01-03.',
    action: 'Original protocol owner must identify accepted-vs-terminal and elicitation-vs-dialog scope/version,then retain explicit contract gap or define compatible confirmation semantics. Existing tests already expose the behavior;no rerun or unsolicited API repair.' },
  { id: 'LOCAL03-MAN-SOURCE-ONLY', facets: sourceOnlyManifest, kind: 'LOCAL_DOCUMENTARY_AND_MINIMAL_BEHAVIOR_GAP',
    original: 'authority-manifest requires actual stable module/implementation identity,scope and dependency admission;authority-conformance forbids interface/mock-only substitution.',
    evidence: ['W6-remediation-manifest-assembly.spec.mjs:5-24', 'portAssembly.ts:34-49', 'AcpGatewayAdapter.ts:88-95', 'A2AServer.ts:45-51', 'registration.ts:19-48', 'TelemetryObserverRegistry.ts:178-183', 'publicHostRuntimeAdapter.ts:96-108'],
    assessment: 'All27 links execute only source.includes. ACP/A2A/telemetry/public-host discard validatePortAssembly returned singleton metadata;channelRegistration returns its registration,not the validated module record. Actual startup/invalid-channel/observer/public-method tests provide related behavior,but do not assert exact resulting manifest identities/scopes or a combined graph.',
    action: 'Reuse existing admission/rollback evidence,inspect actual validator arguments/results at original entry boundaries for the selected identities/scope only. Missing full provider graph/capability/ready contract remains owner work;do not generate27 runners.' },
  { id: 'LOCAL03-SDK-ACP-APPLICABILITY', facets: ['sdk/ACP/required/0'], kind: 'LOCAL_DOCUMENTARY_APPLICABILITY',
    original: 'ACP authority concerns editor session/content/permission/MCP and terminal mapping.',
    evidence: ['cli-query-1158:SDK closing during a dynamic MCP request drains it while retaining a borrowed endpoint', 'acp-integration-contract.zh.md:16-26'],
    assessment: 'The sole linked SDK MCP resource test establishes ownership/drain,not ACP mapping. ACP actual CLI/official-client/native tests are elsewhere;this row needs correct cross-domain references or justified unsupported/not-applicable scope.',
    action: 'Reconcile public SDK ACP surface against ACP-owned entries;attach existing evidence or explicit scope reason. Do not invent SDK editor support or a new editor runner.' },
  { id: 'LOCAL03-CLI-CHANNEL-APPLICABILITY', facets: ['cli-host/CHANNEL/required/3'], kind: 'LOCAL_DOCUMENTARY_APPLICABILITY',
    original: 'Channel authority requires declared platform inbound identity,retention/restart dedup and adapter semantics.',
    evidence: ['cli-controls189:CLI failed interactive instance releases borrowed input before a new instance starts', 'module-entity-contract.zh.md:656'],
    assessment: 'Borrowed readline listener release is lifecycle isolation,not inbound platform duplicate suppression. Channel owner has explicit per-platform limitations and host delivery evidence;CLI consumer should reference them or narrow applicability.',
    action: 'Correct evidence applicability using original Channel sources;durable platform identity/admission policy remains the existing owner handoff,not a new local dedup implementation.' },
];
const localRemaining = [
  { id: 'LOCAL03-L01', kind: 'MINIMAL_LOCAL_EXECUTION_CANDIDATE_NOT_STARTED', facets: sourceOnlyManifest,
    missing: 'Actual selected manifest identity/scope record assertions,currently represented only by text anchors.',
    minimum: 'One serial focused group at the five original entry boundaries capturing original validatePortAssembly/validateModuleAssembly arguments/results;assert stable domain vs implementation,selected scope and methods. Reuse existing channel/observer/public-host/A2A capability negatives and rollback receipts. No full graph,remote peer or new manifest API.',
    gate: 'Documentary-only instruction forbids execution now;first check existing exact original assertion/receipt,then execute only an absent selected assertion.' },
  { id: 'LOCAL03-L02', kind: 'MINIMAL_LOCAL_EXECUTION_CANDIDATE_NOT_STARTED', facets: ['acp/MAN/required/5', 'acp/LIFE/required/0'],
    missing: 'Constructor admission refusal for each selected Gateway newSession/submitTurn/closeSession missing/noncallable before any allocation;current MAN link is text-only and LIFE startup argument tests concern CLI/root input.',
    minimum: 'Invoke original AcpGatewayAdapter with each required selected method absent/noncallable;assert original structural refusal and zero newSession/submitTurn/closeSession side effects;complete selected Gateway control remains usable. Existing prep/load rollback tests are reused,not rerun.',
    gate: 'No external editor needed. Current documentary-only instruction forbids execution;source review is not a new passing receipt.' },
  ...findings.filter(f => f.kind === 'LOCAL_DOCUMENTARY_APPLICABILITY').map(f => ({ id: f.id, kind: f.kind, facets: f.facets, missing: f.assessment, minimum: f.action })),
];
const owner = [
  { id: 'EXISTING-EIGHT-OWNER-INPUTS', facets: ['channels/PERSIST/required/0', 'channels/PERSIST/required/1', 'channels/RUNTIME/required/2', 'telemetry/ENTITY/required/3', 'telemetry/PERSIST/required/0', 'telemetry/PERSIST/required/2', 'telemetry/PERSIST/required/3', 'telemetry/TYPES/required/1'], input: 'Released saved versions/samples;platform durable inbound identity/cursor-to-commit policy;platform ACK joined to four already-existing native receipts;receiver authorized durable query/retention;sender crash/fsync/multiwriter/orphan/automatic-retry policy;durable receiver atomic dedup/effect receipts and released error schema.' },
  { id: 'EXISTING-FIVE-TYPE-AUTHORITIES', facets: ['module-http/TYPES/required/0', 'a2a/TYPES/required/0', 'channels/TYPES/required/0', 'telemetry/TYPES/required/0', 'public-host/TYPES/required/0'], input: 'Independent supported released schemas/versions,legal/illegal/error fixtures and maintained schema-to-TS/validator/handler/SDK correspondence. Existing official codec and Module8 samples reused;not whole authority.' },
  { id: 'EXISTING-REMOTE-MANIFEST-READY', input: 'Remote dependency/capability/readiness and Knowledge catalog authority;selected local instance edges already delivered. Do not require an unexposed combined graph from transport-only adapters.' },
  { id: 'EXISTING-PLUGIN-GENERATION', input: 'Public bound session/catalog scope,registry lifetime identity,per-retired durable completion/failure and atomic display-style freshness. R65 dispose-admission repair already independently reviewed.' },
  { id: 'EXISTING-FORK-RESTORATION', input: 'W2/W4/plugin/execution same-source-cut plugin/files/world snapshots or explicit capability-unavailable policy. History/partial-tool-cut/fork-input fixes already have evidence;file/external-effect rollback is not implied.' },
  { id: 'EXISTING-TRACE-PROVENANCE', input: 'Original Context/tool/provider serializable provenance for18 named incompleteness reasons.148 records/two localhost HTTP audits prove correlation and actual bytes,not exact source reconstruction.' },
  findings[0],
];
const domainNotes = {
  'module-http': 'Actual selected HTTP/default-sidecar/native receipt,unknown,query,format and fork evidence is meaningful. Latest envelope/snapshot/body guards are already independently reviewed. Local-only factory graphs and remote business lifecycle are not interchangeable.',
  gateway: 'Actual host/native commit,query/epochs,question3 barriers and ordered decisions count. LOCAL01/02 and dialog process slice already delivered;duplicate confirmation target remains separate. RQ053 store evidence does not recover old AgentLoop Promise.',
  acp: 'Actual OS stdio/native CLI/official stable client,load/EOF/permission/history/update drain cover named stable-v1 subset. Missing selected constructor-port negative is local;real editor profile is external. Text MAN is not complete assembly proof.',
  a2a: 'Actual HTTP/native facts/sidecar completion,cold query,lost ACK,cancellation/wait and extension bindings are covered. Original C-F4-server and E-remediation-continuation already contain distinct tasks in the same context;no invented same-context rerun.',
  channels: 'Original host registration/hot replacement,QQ/BlueBubbles native response/socket drain,Weixin/WeCom error isolation and mapper restore count. Saved native receipts already exist. Platform durable dedup/ACK/schema remain exact owner inputs.',
  telemetry: 'Native FIFO/retry/HTTP timeout,observer failure isolation,atomic persistence/retry and cleanup refusal count. Shutdown-only persistence and at-least-once duplicates are declared;receiver authority and orphan/crash policy remain open.',
  sdk: 'Actual source/installed native tool,reconnect,receipts,final barriers and embedded/a2a subpaths supersede earlier import-only limits. Latest MCP/hook/store deltas independently reviewed. Mirror is not native authority;ACP mapping row needs applicability correction.',
  'public-host': 'Actual mounted-operation refusals,native accounting/query,authenticated SOP receipt and selected-provider drain count. Selected method/profile snapshots independently reviewed. Approval/accounting does not prove every generic entity/operation/schema.',
  'cli-host': 'Actual native write/commit/settle/delivery,selected graph,MCP process generations and extension rollback/native-turn evidence count. Full original R03 permission input/all schedules not established by bounded U02 suffix. Readline cleanup is not platform dedup.',
};
const facets = parents.flatMap(parent => parent.facets.map(facet => {
  const topic = parent.id.split('/')[1], domain = parent.id.split('/')[0];
  assert.ok(rules[topic]);
  return {
    id: facet.id, parent: parent.id, original_requirement: facet.original_requirement,
    authority: parent.authority, original_parent_required_equal: true,
    author_category: facet.category,
    review_level: 'DOCUMENTARY_SEMANTIC_DISPOSITION_NOT_INDEPENDENT_RUNTIME_ACCEPTANCE',
    named_assertions: facet.named_assertions,
    assessment: facet.category === 'EXACT_SCOPE_EXCLUSION' ? 'Exact visual exclusion retained;backend duties remain.' : rules[topic],
    domain_assessment: domainNotes[domain],
    findings: findings.filter(f => f.facets.includes(facet.id)).map(f => f.id),
    local_remaining: localRemaining.filter(f => f.facets.includes(facet.id)).map(f => f.id),
    owner_groups: owner.filter(o => o.facets?.includes(facet.id)).map(o => o.id),
    source_only_manifest: sourceOnlyManifest.includes(facet.id),
    author_remaining_retained_in: input + '.jsonl#' + facet.id,
    whole_facet_complete: false, independent_runtime_acceptance: false,
  };
}));
assert.equal(new Set(facets.map(f => f.id)).size, 494);
const queue = reconciliation.historical_queue_dispositions.map(row => ({
  id: row.id, parent: row.parent, original_disposition: row.disposition,
  assessment: row.disposition === 'EXACT_NAMED_ASSERTIONS_LINKED_NOT_FULL_ACCEPTANCE'
    ? 'Named link is evidence index only;apply facet semantic assessment,including source-only MAN and applicability findings.'
    : row.disposition === 'CURRENT_NAMED_OWNER_CONTRACT_OPEN'
      ? 'Preserve owner input;seven queue rows are not the full eight-owner inventory.'
      : row.disposition === 'CURRENT_BOUNDED_SOURCE_REVIEW_PENDING_INDEPENDENT'
        ? 'Source-review obligation only;reuse current-code-review/exact independent deltas without behavior or whole-style PASS.'
        : row.disposition === 'EXACT_EXCLUSION_PRESERVED'
          ? 'Exact visual exclusion;not backend exclusion or PASS.'
          : row.disposition === 'TRANSFERRED_W8_NOT_LOCAL_QUEUE'
            ? 'W8 allocation only;not a W6 local task or acceptance.'
            : 'Per-row owner/environment applicability remains to be matched;identical current boilerplate does not provide a source-specific execution prerequisite or discharge this row.',
  local_execution_inferred: false, parent_acceptance: 0,
}));
const evidence = {
  id, status: 'DOCUMENTARY_SEMANTIC_REVIEW_WITH_CONCRETE_REMAINDERS',
  scope: { parents: 185, facets: 494, historical_queue_rows: 295, source_only_manifest_facets: 27 },
  review_boundary: 'All185 original parent required/authority values matched against clauses.jsonl;all494 facet IDs and named assertion indexes dispositioned against authority topics. Targeted original tests/production paths read for findings. Not an independent execution/re-read of every historical log or proof of full semantic completeness;no parent or facet accepted.',
  findings, local_remaining: localRemaining, owner_protocol: owner,
  environment: [
    'Real provider historical615 successful send is retained;tool/cancel/unknown needs selected capability and expected owner receipt. KM/SOP/WebSearch/MCP concrete service bindings are missing;no credentials read or provider call.',
    'Linux nsjail needs selected executable,compatible rootfs and delegated cgroup. Finite historical probes do not prove global absence;Node availability already resolved.',
    'ACP real editor implementation/version/start binding is missing. Official SDK/PassThrough/OS stdio is useful bounded evidence,not editor proof.',
  ],
  exclusions: ['Windows USER_EXCLUDED_NOT_TESTED', 'Installed Electron/Web/Desktop transferred W8', 'Nine exact visual facets excluded;backend duties retained'],
  already_delivered_do_not_rerun: ['LOCAL01 native question ordered2/2', 'LOCAL02 independent Gateway cold SDK query1/1', 'Dialog native process store1/1', 'Latest HTTP/public-host independent reviews', 'SDK latest drains/hook/store reviews', 'Telemetry cleanup-refusal2/2', 'R65 dispose admission', 'U02 controlled native removal', 'E04/E05 accounting and prior named suites'],
  cron_user_reconfirmation: 'Independent Gateway/process writers sharing pilotHome/project are required;expectedRevision must fence across processes. Existing cron-writer-current-requirement/R57/R58/R59 and public process evidence retained;obsolete3550 not rerun. Cron scope is not converted into telemetry multiwriter policy.',
  ledger_after: { runs: 1111, coordination: 554, raw_defects: 73, subrequirements: 531, changes: 220 },
  new_behavior_runs: 0, new_builds: 0, new_typechecks: 0,
  production_edits: [], w6_edits: [], cross_chat_message_sent: false,
  parent_acceptance: 0, whole_clause_pass: false, local_exhaustion_proven: false, goal_mutated: false,
};
const markdown = `# W5 LOCAL03 Documentary Semantic Review

185 original parents/494 facets/295 historical queue rows reviewed at documentary disposition level. Original parent required/authority fields match clauses.jsonl. The companion494-row matrix retains each exact facet and named assertion index. This is not independent runtime acceptance or an assertion that every original condition is satisfied;no parent accepted.

## Findings

1. WAIT identical-reply confirmation remains a protocol issue. Native question tests explicitly assert first delivered:true then identical duplicate:false while original suspension target requires the original confirmation. Dedicated dialog policy also says duplicate/expired response refuses. Existing tests already show behavior;resolve exact scope/version with protocol owner before any API change. No rerun needed.
2.27 MAN facets in ACP/A2A/channels/telemetry/public-host link only the source.includes fixture. It does not invoke the original adapter or assert actual manifest identity/scope. Existing runtime admission/drain/rollback evidence is reused;it does not transform this text-only link into complete assembly evidence.
3.sdk/ACP/required/0 links only dynamic SDK MCP drain. This proves ownership,not editor session/content/permission/terminal mapping. Reconcile applicability and reuse ACP-owned evidence.
4.cli-host/CHANNEL/required/3 links readline cleanup,which does not establish platform inbound dedup. Reconcile consumer applicability with Channel-owned evidence and exact durable-input owner handoff.

## Concrete Local Remainders

- LOCAL03-L01:one focused selected-entry manifest identity/scope assertion group across the five original boundaries;capture original validator inputs/results. Reuse existing capability/refusal/rollback receipts. Do not invent27 runners,a new public manifest API or full remote graph.
- LOCAL03-L02:ACP constructor refuses each missing/noncallable newSession/submitTurn/closeSession before any allocation. Existing CLI bad-argv and source anchors do not prove these specific dependency negatives. Reuse existing prep/load rollback evidence.
- Two documentary mapping corrections above:sdk/ACP and cli-host/CHANNEL. These do not authorize behavior execution.

No runner started:latest instruction is documentary-only. These are concrete absent original assertions in the reviewed evidence,not a claim no other original gap can exist. Existing exact assertions must be reused before any later execution.

## Owner And Environment

Eight original platform/storage/receiver inputs and five type authorities remain,plus remote manifest/ready/Knowledge,plugin bound-scope/lifetime/durable retirement,source-cut fork restoration and18 trace-provenance reasons. WAIT confirmation joins protocol disposition,not an invented new behavior requirement. Four native Channel receipts already exist;platform ACK needs linkage,not receipt regeneration. Complete format/fork capabilities must be assessed at their native owner;do not add a migration to every transport.

Real provider615 success retained;new tool/cancel/unknown and service profiles need concrete binding/expected receipt. Linux nsjail executable/rootfs/cgroup and real ACP editor/version/start remain environment inputs. Windows is USER_EXCLUDED_NOT_TESTED;installed Web/Desktop/Electron belongs to W8. Nine visual exclusions do not exclude backend behavior.

## Existing Evidence Preserved

LOCAL01 ordered2/2,LOCAL02 cold query1/1,dialog process1/1,latest HTTP/public-host,SDK/telemetry and R65/U02 exact independent scopes are already delivered. Do not turn their arbitrary scheduling,hostile getter,fsync,remote or full-restoration limitations into automatic new runners. A2A original sources already assert distinct tasks sharing one context. Older installed/import-only statements are superseded only by their named later native/subpath evidence;no rebuild requested.

295-row queue dispositions remain an index:54 named links,27 bounded source,9 exact exclusions,7 owner,105 W8,56 environment/owner and37 protocol groups. The latter93 rows share generic current boilerplate;that text alone does not settle each original condition. No accounting rerun or reallocation was performed.

Cron user reconfirmation remains mandatory:multiple independent Gateways/processes share pilotHome/project and expectedRevision fences across processes. Existing R57/R58/R59/public-process evidence is retained;3550 remains historical. This does not decide telemetry multiwriter policy.

## Scope And Receipts

Semantic matrix: w6-local03-semantic-20261025.facets.jsonl. Queue review: w6-local03-semantic-20261025.queue.jsonl. Structured findings/remaining list: w6-local03-semantic-20261025.json. Topic rules and domain notes express bounded documentary assessment,not494 independently rerun assertions.

Prior AO public partial fixture0/1 is retained separately:uncaught generator EIO becomes result_unknown;fixture expected workspace_prepare_failed. Fresh rerun branch not reached,no product defect established.

1111 historical runs/554 coordination/73 raw defects/531 subrequirements/220 changes. This review adds0 behavior/build/type executions. W5-only writes;production/W6/UI/Desktop unchanged by this review;no provider,subagent,cross-chat send,goal mutation or completion claim. Parent acceptance0;whole_clause_pass=false.
`;
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; };
const append = (name, value, count) => {
  const file = join(base, name + '.jsonl'), rows = read(file).trimEnd().split('\n');
  assert.equal(rows.length, count); assert.equal(rows.some(r => r.includes(id)), false);
  const last = rows.at(-1);
  patch += '*** Update File: ' + file + '\n@@\n-' + last + '\n+' + last + '\n+' + JSON.stringify(value) + '\n';
};
add(join(base, report), markdown);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report.replace('.md', '.facets.jsonl')), facets.map(f => JSON.stringify(f)).join('\n'));
add(join(base, report.replace('.md', '.queue.jsonl')), queue.map(r => JSON.stringify(r)).join('\n'));
append('coordination-requests', { request_id: id, status: evidence.status, report, parents: 185, facets: 494, queue_rows: 295, local_execution_candidates: 2, new_runs: 0, whole_clause_pass: false, cross_chat_message_sent: false }, 553);
append('changes', { id, report, production: [], runs: 1111, coordination: 554, whole_clause_pass: false }, 219);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  patch += '*** Update File: ' + file + '\n@@\n-' + first + '\n+2026-10-25 LOCAL03 documentary185/494/295:WAIT confirmation protocol issue,27 text-only MAN links,two applicability mismatches;two bounded local assertion candidates deferred,no test/build.1111 runs/554 queue/73 defects/531 subrequirements;goal unchanged;whole_clause_pass=false.\n+\n+' + first + '\n';
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 }));
