import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createRequire } from "node:module";

const base = "/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022";
const target = process.argv[2] ?? "08";
const candidate = `full-protocol-20261022-E-candidate-${target}`;
const output = join(base, "D");
const command = "env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test --test-concurrency=1 --test-timeout=60000";
const evidence = {
  STATE: ["05", "candidate-05-state-lsp.log", "D-state-matrix.spec.ts D-lsp.spec.ts", 7, 0],
  RECEIPT: ["05", "candidate-05-receipt-consumers.log", "../tool/D-phase1-tool-receipt-projection.spec.ts ../tool/D-phase1-gateway-import-drain.spec.ts", 10, 0],
  GATEWAY: ["05", "candidate-05-gateway-query-lsp.log", "D-gateway-query.spec.ts", 1, 0],
  DURABLE: ["05", "candidate-05-durable-corrected.log", "D-persistence-matrix.spec.ts", 4, 0],
  ENTITIES: ["05", "candidate-05-durable-entities.log", "../tool/session-execution-entities.spec.ts", 6, 1],
  HTTP: ["05", "candidate-05-mcp-http.log", "D-mcp-http.spec.ts", 2, 0],
  FILE: ["05", "candidate-05-installed-boundaries.log", "D-installed.spec.ts D-boundaries.spec.ts", 3, 0],
  CONSUMERS: ["05", "candidate-05-final-consumers.log", "D-final-consumers.spec.ts", 17, 1],
  OWNER: ["03", "candidate-03-owner-conformance-first.log", "D-owner-conformance.spec.ts", 129, 0],
  LOCAL: ["02", "candidate-02-conformance-skip-legacy.log", "D-conformance.spec.ts", 64, 0],
  KM: ["04", "candidate-04-km.log", "D-km-restart.spec.ts", 2, 1],
  KMAUTH: ["04", "candidate-04-km-auth-corrected.log", "--test-name-pattern='bearer identity' D-km-restart.spec.ts", 1, 0],
  LINUX: ["05", "candidate-05-linux.log", "D-linux.spec.js", 1, 0],
  COMPOSITION: ["06", "candidate-06-composition-lsp.log", "D-composition.spec.ts D-lsp.spec.ts", 12, 0],
  COLD: ["06", "candidate-06-cold-supported-source.log", "--test-name-pattern='D-C12/C14 question and permission cold public source' D-interaction-cold.spec.ts", 1, 0],
  FORMAT: ["06", "candidate-06-km-format.log", "--test-name-pattern='future database schema' D-km-restart.spec.ts", 1, 0],
  METHODS: ["06", "candidate-06-method-contracts.log", "D-method-contracts.spec.ts", 23, 1],
  EVICTION: ["06", "candidate-06-eviction.log", "--test-name-pattern='D-C12 eviction' D-method-contracts.spec.ts", 1, 0],
  PROFILES: ["06", "candidate-06-cold-corrected.log", "D-interaction-cold.spec.ts ../pilot/config/agent-interaction-profile.spec.ts", 3, 1],
  FINAL: ["08", "candidate-08-type-fixtures.log", "D-final-profile.spec.ts D-gateway-query.spec.ts D-interaction-cold.spec.ts D-persistence-matrix.spec.ts", 9, 0],
  GATEWAY08: ["08", "candidate-08-gateway-query.log", "D-gateway-query.spec.ts", 1, 0],
  DISCOVERY: ["08", "candidate-08-discovery-network.log", "D-discovery-network.spec.ts", 15, 0],
  JSONSTATUS: ["08", "candidate-08-network-json-status.log", "--test-name-pattern='D-X10 original helpers' D-discovery-network.spec.ts", 1, 0],
  HTTPCANCEL: ["08", "candidate-08-mcp-http-cancel-replacement.log", "D-mcp-http.spec.ts", 2, 0],
  STORAGE: ["08", "candidate-08-storage-capabilities.log", "D-storage-capabilities.spec.ts", 2, 0],
  LINUXGATEWAY: ["08", "candidate-08-linux-gateway.log", "../cli/session-sandbox-cancellation.spec.js", 1, 0],
};
const runs = {};
for (const [id, [version, file, tests, pass, exit]] of Object.entries(evidence)) {
  const log = await readFile(join(output, file), "utf8");
  runs[id] = { candidate: `full-protocol-20261022-E-candidate-${version}`, artifact: join(output, file),
    commandKind: "Reproduction command with same selected entry/assertions; raw run log is authoritative for result. Wrapper file imports recorded at run time, not all later additions.",
    command: id === "LINUX" ? "ssh jinan40 /home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node /tmp/pd-D-full05-20261022-2UG0cN/run.cjs"
      : id === "LINUXGATEWAY" ? "ssh jinan40 /home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node /tmp/pd-D-gateway08-20261022-JVpb97/run.cjs 08 gateway"
      : id === "LOCAL" ? `${command} --test-skip-pattern='node execution-world bundle confines write_file in read-only mode' tests/full-protocol-acceptance/D-conformance.spec.ts`
      : `${command} ${tests.replace(/(?<![\w/])(D-[\w.-]+\.spec\.ts)/g, "tests/full-protocol-acceptance/$1").replaceAll("../tool/", "tests/tool/").replaceAll("../pilot/", "tests/pilot/")}`,
    pass, actualExit: exit, logPresent: log.length > 0, wholeRunPass: exit === 0,
    selection: id === "ENTITIES" ? "Only original six entity tests passed; three unrelated first-fixture failures remain in this log."
      : id === "CONSUMERS" ? "17 passed; legacy Gateway LSP after-hook removed files before dispose. Replacement GATEWAY has actual native LSP and correct cleanup."
      : id === "KM" ? "Restart and future-schema tests passed; auth fixture expected writer create-space, corrected separately by KMAUTH."
      : id === "LOCAL" ? "Explicit --test-skip-pattern excludes legacy synchronous assert.throws for async FsPort; FILE supplies awaited negative cases. Two platform skips remain."
      : id === "OWNER" ? "One Linux hot-update platform skip; Linux final run is separate."
      : id === "METHODS" ? "23 passed; original buffer loss test expected sequence_gap for two received events. EVICTION proves buffer_overflow without inventing a transport gap."
      : id === "PROFILES" ? "Only three original profile-config tests passed; cold fixture failed its unsupported completeness expectation, corrected by COLD."
      : id === "COMPOSITION" ? "Original eleven composition tests plus earlier four-operation LSP test. Later added config import was not part of this run. Exact wire assertions are independently checked by C07."
      : id === "DISCOVERY" ? "Original strict discovery4 + logging4 + network7. Later JSONSTATUS appended test was selected separately; no claim that it was in this15 run."
      : null };
}
const independent = {
  gateway06: { artifact: join(base, "E/C-independent-D-Gateway-06.log"), actualExit: 0, pass: 1,
    scope: "Original Gateway four sources -> shared sink -> WebSocket SDK query, not installed SDK/full D signoff." },
  coldLsp07: { artifact: join(base, "E/C-independent-D-cold-lsp-07.log"), actualExit: 0, pass: 2,
    scope: "Original transcript cold question/permission IDs/receipts/pagination/authorization/bytes; runtime-live unavailable reasons; four real LSP operations and seven PIDs ESRCH." },
  clone08: { artifact: join(base, "E/C-independent-D-clone-08.log"), actualExit: 0, pass: 4,
    scope: "R4-D04 clone hidden/alias/visibility plus actual SessionMcp composition; session-bound native LSP mapping/wrong workspace/PID close; aggregate cleanup and same Promise. Actual TAP4, not7." },
};
const joint = {
  installed07: { artifact: join(base, "E/installed07-final.log"), pass: 5, actualExit: 0,
    scope: "Installed SDK, original native HTTP model3 POST -> write/read_file -> settlement3 -> shared query tool.execution/model.attempt/session.commit; fresh Node durable settlement3 and runtime-live0/incomplete. External provider calls:0." },
  request1: { artifact: join(base, "B/request-08.log"), pass: 1, actualExit: 0,
    scope: "B actual08 original PNG read/ToolRegistry.list -> production canonical -> actual localhost bytes; four POST plus one proven-unsent ECONNREFUSED; old v1 retained, next requestv2, frozen retry and503 unknown. No external provider." },
  installed08: { artifact: join(base, "E/installed08-final.log"), commandRecord: join(base, "E/installed08-final-exit.json"), pass: 6, actualExit: 0,
    independentArtifact: join(base, "E/C-independent-E-installed-08.log"),
    scope: "Actual08 installed SDK original native HTTP->Tool->settlement/query/cold, child, replacement, SOP/KM, public read transport and skill cases. Whole6 pass does not imply every E module/transport accepted." },
  web08: { artifact: join(base, "E/web-km08-final.log"), commandRecord: join(base, "E/web-km08-final-exit.json"), actualExit: 0,
    scope: "E-owned actual original Web server/managed original KM/Chromium desktop+mobile/restart+CLI; D cites KM composition only, no independent D browser signoff." },
  parity08: { artifact: join(base, "E/final08-parity.json"),
    scope: "Production2891/build3301/SDK57/bundled57/prepared3629 direct bytes equal; acceptance script copy finalized separately. No commit/push/deployment." },
  sidecar: { artifacts: ["E/C-independent-A-sidecar-06.log", "E/C-independent-AB-bounded-07.log", "E/C-independent-A-sidecar-compact-07.log", "E/C-independent-A-bundle-compact-08.log"].map(path => join(base, path)),
    scope: "A original persistence normal/append ackloss, Handle actual pull/finalizer cancel drain/lock release and fresh child PID/moduleInstanceId/generation; cold host+child only handshake0execute/model/persist; compaction original snapshot/receipt save-before-model and ackloss unknown0model.06/07 storage/wire paths use empty registry/no clone, exact08 equivalence A-confirmed; actual08 Gateway/Tool consumers separately rerun." },
};
const families = {
  C01: ["domain identity", "implementation identity", "domain version distinct from wire", "scope binding", "public methods"],
  C02: ["required methods/capabilities", "version rejection", "conflict/cycle/duplicate owner", "rejection before creation", "no safety fallback"],
  C03: ["admission before ready", "initialization failure", "reverse rollback", "primary and cleanup failure preserved"],
  C04: ["stop admission", "receiver cancellation", "accepted work drain", "parent/child release", "release failure visible", "coalesced dispose"],
  C05: ["missing", "disconnect", "unload", "replacement", "old generation retained", "late result fenced"],
  C06: ["method semantics", "readonly input/snapshot", "concurrency granularity", "ordering/short circuit", "error propagation"],
  C07: ["original deadline", "preabort no dispatch", "postdispatch unknown", "single retry owner", "logical identity retained"],
  C08: ["unique authority and write sites", "cache origin/invalidation", "method confirmation distinct from durable receipt", "drain distinct from cancel request"],
  C09: ["before-save failure", "write acknowledgement loss", "projection failure", "partial success retained", "no replay/no global transaction"],
  C10: ["entity owner/scope", "operation/parent/call identity", "attempt when applicable", "duplicate terminal prevention", "late terminal fencing"],
  C11: ["UNI02 original producer", "UNI04 production injection", "UNI06 same-source public query", "UNI08 two real sources", "observation failure isolation"],
  C12: ["actor negative", "project negative", "session negative", "pagination/dedup/copy", "retention gap", "restart durability honesty"],
  C13: ["single domain type", "wire DTO mapping", "missing required", "unknown enum", "old version", "new optional field"],
  C14: ["cold process", "old format", "future format", "failed reopen", "no effect replay", "projection invalidation/fork identity"],
  C15: ["frozen source/build/installed", "actual public consumer", "selected implementations", "OS resource postcondition", "first red retained", "independent signoff"],
};
const boundaries = {
  D01: ["ToolRegistry", "register/registerOrReplace/replace/unregister/get/has/list/listAll/hide/reveal/isHidden/markUnavailable/getUnavailable/listUnavailable/listUnavailableEntries/toCanonicalSchemas/clone/createScopedView/dispose", "maps/aliases/hidden/registration handles; domain catalogue, not execution history", "OWNER,CONSUMERS,FINAL", "R4-D04 fixed08 and independently C4/4; original clone consumer retained deferred definitions/aliases/independent visibility. No pending production failure."],
  D02: ["ToolRuntime", "execute", "raw effect owned by tool; permission by PermissionRuntime; messages/receipts by original Transcript/B projection", "STATE,RECEIPT,GATEWAY,CONSUMERS,METHODS,COLD", "Runtime tool.execution is process-local; COLD proves unavailable cold runtime history. Original durable effect/receipt restores through FILE/RECEIPT; no durable tool ledger is required or claimed."],
  D03: ["PermissionDecisionPort/durable audit", "decide/recordPermissionStarted/recordPermission/recordPermissionFailed/recordTool/unwrap", "permission rules/decision original runtime; lifecycle facts original session transcript", "LOCAL,RECEIPT,DURABLE,CONSUMERS,COLD", "COLD closes original durable permission source; completion-write failure and owner-close/timeout denial are named tests, not every possible I/O fault permutation."],
  D04: ["ElicitationChannel/durable adapter", "askUser/dispose", "pending/controller are transport resources; question lifecycle original transcript; no answer history replica", "STATE,LOCAL,DURABLE,CONSUMERS,COLD", "COLD closes original durable question source; LOCAL duplicate bus IDs/reconnect exact binding plus STATE receiver drain are bounded by their actual interfaces."],
  D05: ["InteractionPolicy", "decide", "pure policy; permission/question owners hold decisions and resources", "LOCAL,CONSUMERS", "No independent OS resource or durable entity; unsupported input enum boundary validation belongs to profile resolver."],
  D06: ["InteractionDeadlinePolicy", "resolve", "immutable normalized timeoutByKind; receivers own timer/cancel/drain", "LOCAL,CONSUMERS", "Original profile consumer wiring and invalid/omitted budget normalized. Pure policy owns no pending I/O or peer wire."],
  D07: ["ExecutionWorldBundle", "fs/process/shell/detachedShell/attachment/planStorage/workspace/codeRuntime/transport/contextStorage/network/tasks/dispose", "active Promise sets/child handles owned world; BackgroundTask snapshots owned B; FileHistory owned A", "LOCAL,OWNER,FILE,RECEIPT,LINUX,LINUXGATEWAY", "All43 declared methods +8sync captured bindings/active drain; optional present/missing tested once. No arbitrary optional-combination requirement; F1 deferred."],
  D08: ["Provider/Host/Lease", "probe/createSession/getForkCapabilities/forkSession/deleteSessionStorage/replace/acquire/release/dispose", "host selected binding/active ownership; provider OS; generation storage original owner", "LOCAL,OWNER,ENTITIES,LINUX,LINUXGATEWAY,STORAGE", "Actual cgroup quota enforcement unavailable without existing delegated root. Native controlled fork algorithm and actualLinux app abort/resume separate evidence. Supported/rejected storage capability paths tested."],
  D09: ["McpRuntimePort/client/leases", "start/stop/listAllTools/discoverTools/getServerInfo/callTool/acquire/dispose", "client connection/discovery cache/retired release; server effect owner, no mutation replay", "STATE,OWNER,HTTP,GATEWAY,FILE,CONSUMERS,HTTPCANCEL,DISCOVERY", "Three SDK transports actual handshake/discovery/call, unknown no resend; HTTP/SSE explicit posteffect cancel and replacement08 covered. SDK-advertised negotiated wire only, no invented old version fixture."],
  D10: ["LspService/provider", "registerProvider/query/bindSession/dispose", "extension map/service ownership; per-query process/pending IDs; short-lived document buffer", "LOCAL,STATE,GATEWAY,CONSUMERS,COMPOSITION,FINAL", "C07 four operations/exact wire/7PIDs independently signed; C08 bound guest-host mapping/foreign beforeprepare/cleanup aggregation independently signed. No successor pending."],
  D11: ["Network helper", "networkFetch/networkFetchJson/networkPostJson", "single operation controller/deadline across attempts; caller declared retry; raw Response hands body to caller", "STATE,HTTP,GATEWAY,CONSUMERS,DISCOVERY,JSONSTATUS", "Raw Response deadline covers acquisition; JSON body within original budget.08localhost redirect/malformed JSON/status/header/body mappings covered; acquisition confirmation never durable effect commit."],
  D12: ["KnowledgeModulePort/operations", "capabilities and explicit knowledge operation table", "adapter maps caller scope/capability and runtime observation; original KM owns job/document/revision", "OWNER,KM,KMAUTH,METHODS", "All declared operation mappings/scope/version adapter tests; real originalKM create/import/query/update/jobs+2PIDs and EWeb/SDK mainchain. No everyendpoint-by-fault requirement or external model claim."],
  D13: ["Managed KM launcher/original KM", "start/readiness/stop and original API/SQLite schema", "launcher owns only child/lock; original Python kernel owns database; external service not adopted", "OWNER,KM,KMAUTH,FORMAT", "Original schema1 only:0/999 refuse unchanged bytes, restore1 reopens. Real disk-full injection unexecuted specific residual; no implicit migration advertised or required."],
};
const proofs = {};
function prove(ids, family, checks, refs, assertion) {
  for (const id of ids.split(",")) {
    const key = `${id}.${family}`;
    proofs[key] ??= [];
    proofs[key].push({ checks: checks.split("|"), evidence: refs.split(","), assertion });
  }
}
prove("D01", "C02", "conflict/cycle/duplicate owner|rejection before creation", "OWNER,CONSUMERS", "Exact registration handle, alias conflicts leave previous registry unchanged; common assembly rejects before create.");
prove("D02,D03", "C07", "preabort no dispatch|postdispatch unknown|single retry owner", "LOCAL,RECEIPT,STATE", "Late allow cannot revive cancellation; real file effect retains original success; MCP unknown is not replayed.");
prove("D04", "C04", "stop admission|receiver cancellation|accepted work drain|coalesced dispose", "STATE", "Same dispose Promise; receiver signal aborted; accepted receiver gate must settle; late answer cancelled.");
prove("D04", "C07", "preabort no dispatch|single retry owner", "STATE", "Precancel invokes answerer zero times; accepted answerer dispatched once.");
prove("D03,D04", "C09", "before-save failure|no replay/no global transaction", "DURABLE", "Started write failure prevents answer dispatch; completion failure has no confirmed record; double failure aggregates original errors.");
prove("D02", "C09", "write acknowledgement loss|projection failure|partial success retained|no replay/no global transaction", "RECEIPT", "Real saved effect only reprojects B; lost acknowledgement remains unknown until original writer query, never reruns tool.");
prove("D02,D09", "C10", "entity owner/scope|operation/parent/call identity|duplicate terminal prevention", "STATE", "Tool and MCP started/result_unknown share original call/operation and one mutation effect across new stdio process.");
prove("D04", "C10", "operation/parent/call identity", "CONSUMERS", "Original transcript preserves distinct parent turn and actual toolCallId; missing parent turn refuses write.");
prove("D02,D09,D10,D11", "C11", "UNI02 original producer|UNI04 production injection|UNI06 same-source public query|UNI08 two real sources", "GATEWAY", "Actual createLocalGateway -> AgentLoop -> ToolRuntime -> file/HTTP/MCP/native LSP -> shared sink -> Gateway WebSocket -> SDK; no replacement business owner.");
prove("D02", "C11", "observation failure isolation", "CONSUMERS", "Throwing original sink increments dropped record count but preserves tool success.");
prove("D02,D09,D10,D11", "C12", "project negative|session negative|pagination/dedup/copy|restart durability honesty", "GATEWAY", "Foreign project rejected, foreign session empty; repeat query returns identical event IDs; process_local/memory explicitly asserted. Copy/pagination portion separately ENTITIES/E owner.");
prove("D08", "C12", "pagination/dedup/copy|retention gap|restart durability honesty", "ENTITIES", "Original tracking/source SDK query, dedup/gap and unknown preserve errors; no claim of complete history.");
prove("D07,D08", "C04", "stop admission|accepted work drain|parent/child release|release failure visible|coalesced dispose", "OWNER,LINUX", "All accepted world Port matrix drains; actual foreground/detached/task child exit; failed release retained; Host/lease shared drain.");
prove("D07,D08", "C05", "replacement|old generation retained|late result fenced", "OWNER,LINUX", "Old captured methods retain old binding; stale generation refused; sibling active; replacement generation2 retains file but no old task.");
prove("D09", "C05", "missing|disconnect|unload|replacement|old generation retained", "OWNER,STATE,HTTP", "Missing port rejected before dispatch; old leased shared runtime survives replacement; all supported transports unknown after lost mutation response; cleanup errors stay visible.");
prove("D10", "C04", "stop admission|accepted work drain|parent/child release|coalesced dispose", "STATE,CONSUMERS", "Concurrent success PIDs, stall cancellation, malformed peer all ESRCH; gated prepare drains and never spawns after close.");
prove("D11", "C07", "original deadline|preabort no dispatch|postdispatch unknown|single retry owner", "STATE", "Two 70ms attempts share original110ms budget; partial POST body times out once; preabort sends zero extra requests.");
prove("D09", "C07", "preabort no dispatch|postdispatch unknown|single retry owner", "HTTP,STATE", "Three supported transport peers: marker success, preabort zero server calls, one mutation effect after lost reply; unknown no resend.");
prove("D09", "C14", "cold process|no effect replay", "STATE", "New stdio runtime/process marker does not replay existing mutation file; old PID ESRCH.");
prove("D08", "C14", "cold process|no effect replay", "LINUX", "New execution generation retains accepted file and starts with no old task.");
prove("D12,D13", "C14", "cold process|future format|failed reopen|no effect replay", "KM,KMAUTH", "Original launcher/CLI/SQLite two PIDs retain document/revision/job, future schema999 refuses before modifying bytes; restore1 reopens.");
prove("D05", "C06", "method semantics|readonly input/snapshot|error propagation", "LOCAL,CONSUMERS", "Actual interactive/headless/disabled profiles, no-answerer fail closed; policy owns no interaction state.");
prove("D06", "C06", "method semantics|readonly input/snapshot", "LOCAL", "Independent permission/question values normalized once; invalid/omitted disabled.");
prove("D01,D03,D04,D05,D06,D07,D08,D09,D10", "C01", "domain identity|implementation identity|domain version distinct from wire|scope binding|public methods", "OWNER,LOCAL,CONSUMERS,COMPOSITION", "Original ModuleAssembly records enumerate host contract1 and selected implementation/scope/methods: SessionToolCompositionBundle44, SessionInteractionBundle415, ProjectExecutionWorldBundle154, ProjectRuntimeResourcesBundle539, SessionExecutionModule, McpRuntime214/231, LspService97/114. Read source and actual composition tests; domain version is not peer protocol negotiation.");
prove("D01,D03,D04,D05,D06,D07,D08,D09,D10", "C02", "required methods/capabilities|version rejection|conflict/cycle/duplicate owner|rejection before creation|no safety fallback", "OWNER,LOCAL,COMPOSITION", "Original assembly rejects each invalid identity/version/method/capability/cycle/owner before create; actual composition guards selected world, MCP and LSP callable ports; pure policy profile invalid values emit diagnostic/default rather than old-wire negotiation.");
prove("D01,D07,D08,D09,D10", "C03", "admission before ready|initialization failure|reverse rollback|primary and cleanup failure preserved", "OWNER,LOCAL,COMPOSITION", "Original assembly reverse rollback retains primary+cleanup; Host late acquire/fork cleanup, MCP rejected cleanup and transient tool registration rollback explicitly tested. Selected business owner methods retain individual evidence scopes; this is composition lifecycle, not every possible external peer failure.");
prove("D03,D04,D05,D06", "C03", "admission before ready|initialization failure|reverse rollback|primary and cleanup failure preserved", "CONSUMERS,LOCAL", "Synchronous policy construction has no asynchronous ready phase; actual SessionInteractionBundle failed scope attachment rolls callback/shared bus/hook runtimes back. Pure strategies do not own callback resources.");
prove("D03,D04", "C05", "missing|disconnect|unload|replacement|old generation retained|late result fenced", "LOCAL,RECEIPT", "Exact interaction reconnect binding required, old binding replies rejected, duplicate request IDs rejected; owner close persists one denial and clears pending interactions; new turns cannot replace a disconnected binding without reconnecting.");
prove("D03,D04", "C12", "actor negative|project negative|session negative|pagination/dedup/copy|restart durability honesty", "COLD", "New child process reads original SessionEntitySource authorized durable question/permission pages with original IDs/operation/turn/call and receipts. Foreign actor/project/session rejected; read leaves bytes unchanged; runtime-live explicitly unavailable with actual reasons, no synthetic durable ledger.");
prove("D03,D04", "C14", "cold process|no effect replay", "COLD", "Original Transcript cold source returns original lifecycle facts and receipts; query-only child does not answer or decide again and original file bytes stay identical.");
prove("D02,D07,D08,D09,D10,D11", "C12", "restart durability honesty", "COLD", "RuntimeEntityStore has no durable history owner. Cold runtime-live is unavailable with memory_history_process_local/entity_history_unavailable reasons, never durable-complete empty.");
prove("D10", "C06", "method semantics|concurrency granularity|error propagation", "COMPOSITION", "Four actual native peer operations hover/definition/references/implementation, exact method/URI/position and includeDeclaration flag, location results; two concurrent hovers distinct processes; stall and malformed peer errors propagated. C07 independently verified exact updated assertions.");
prove("D01", "C06", "method semantics|readonly input/snapshot|concurrency granularity|ordering/short circuit|error propagation", "OWNER,CONSUMERS,METHODS,FINAL", "Exact registration handles, inherited scoped views/local shadowing, alias conflict atomic rejection, policy-before-availability and unavailable aliases; R4-D04 clone hidden preservation independently signed08, old07 first-red retained.");
prove("D05,D06", "C13", "single domain type|missing required|unknown enum|new optional field", "LOCAL,PROFILES", "Original InteractionProfile/Policy/Deadline types and resolver. Declared interactive/headless/disabled consumers and invalid profile diagnostic/default; invalid or omitted deadlines disabled and independently normalized. These TS policy Ports have no old peer wire version.");
prove("D12,D13", "C14", "old format|future format|failed reopen", "FORMAT", "Original kernel supports schema1 only. Both0/999 are explicitly unsupported and refused before modifying DB bytes; each failed launch releases lock; restoring1 reopens unchanged data. No nonexistent automatic migration requirement.");
prove("D08", "C11", "UNI02 original producer|UNI04 production injection|UNI06 same-source public query|observation failure isolation", "METHODS,ENTITIES", "Original SessionExecutionTracking trusted host root/resolver, actual shared store and compatibility source preserve unknown outcomes, original errors, independent copies, missing sequences, conflicts and sink emit/flush failures.");
prove("D08", "C12", "pagination/dedup/copy|retention gap", "METHODS,EVICTION", "Eviction is buffer_overflow only when both records arrived; missing sequence is a separate transport gap. Legacy and generic query preserve exact reasons; unknown provider create called once.");
prove("D02,D12", "C07", "preabort no dispatch|postdispatch unknown|single retry owner", "METHODS", "Original ToolRuntime KM disconnect/body/timeout/abort retain result_unknown through canonical projection; invalid/preabort do not dispatch mutation; normal errors remain ordinary errors.");
prove("D01", "C06", "method semantics|readonly input/snapshot|error propagation", "FINAL", "R4-D04 successor08 clone listAll preserves hidden definition and aliases, original independent visibility and exact registration ownership. Actual SessionMcpRuntimeBundle.compose consumer, C08 independent4/4 signoff; old07 first-red retained.");
prove("D09", "C05", "disconnect|replacement|old generation retained|late result fenced", "HTTPCANCEL", "HTTP/SSE each: normal marker, preabort no dispatch; effect then explicit abort unknown once; separate lost-reply mutation unknown once; stop then replacement marker with effects unchanged2, calls4. Shared lease ownership replacement remains OWNER/COMPOSITION.");
prove("D09", "C06", "method semantics|readonly input/snapshot|concurrency granularity|ordering/short circuit|error propagation", "DISCOVERY,HTTP,HTTPCANCEL,OWNER", "Strict discovery distinguishes ready-empty from missing/not-ready/failed; validates unique IDs/preabort, in-flight cancellation delivers signal and never seeds cache; returned specs/caller selection snapshotted; old no-arg cache remains valid. Three actual SDK transports have handshake/list/call and original no-resend behavior.");
prove("D10", "C04", "release failure visible|coalesced dispose", "FINAL", "Original service releases both providers, AggregateError retains both original failures, repeats same rejected dispose Promise and exactly one release each. Bound native query guest location maps to actual host workspace, foreign workspace rejected before prepare; PID ESRCH.");
prove("D10", "C06", "readonly input/snapshot|ordering/short circuit", "FINAL", "Actual bindSession clones provider into exact session execution; original NodeFsPort reads canonical source; wire URI file:///workspace/source.ts maps back original host URI; wrong workspace rejected with prepare count unchanged.");
prove("D11", "C06", "method semantics|readonly input/snapshot|ordering/short circuit|error propagation", "DISCOVERY,JSONSTATUS,STATE", "Original localhost302->JSON normalizes body, malformed JSON gives network_fetch_failed; networkPostJson preserves original JSON/header and configured retry0 emits one503 then network_server_error. Raw Response confirms acquisition/headers only; body after return is caller-owned. JSON helper's body remains inside original request deadline; JSON validation occurs after acquisition and is not a durable effect receipt.");
prove("D08", "C06", "method semantics|readonly input/snapshot|error propagation", "STORAGE,OWNER", "Declared fork current storage/workspace-home-spill-artifact only; historicalFiles/executionState false. Original fork copy/commit/rollback/partial failures from OWNER, real owned delete idempotent, external symlink unchanged; Host unsupported fork/delete explicitly provider_unavailable, never empty-success.");
prove("D07,D08", "C07", "preabort no dispatch|postdispatch unknown|single retry owner|logical identity retained", "LINUXGATEWAY,OWNER", "Actual Gateway08 -> original stdio sidecar -> ToolRuntime/bash -> nsjail observes A counter1, abort/close then generation2 resume reports RECOVERED_ONCE/counter1; B original session completes unaffected. Original Transcript stage artifacts preserve effect and cancellation association; no cgroup actual-quota claim.");
const na = {
  D01: { C07: "Synchronous catalogue has no network dispatch/retry budget.", C09: "No external effect or durable commit owner.", C10: "No independent catalogue entity history; execution identity is D02.", C11: "No independent history producer; actual registry consumer remains X05/X15.", C12: "No independent catalogue-history query.", C14: "Process catalogue rebuilt by composition; no persisted catalogue format." },
  D05: { C04: "Pure synchronous decide has no resource to drain.", C05: "No bound process/provider generation; consumer selection remains X04.", C09: "No durable effects.", C10: "No independent entity.", C11: "No independent history producer; consumer tracing stays applicable.", C12: "No history query.", C14: "No persisted state." },
  D06: { C04: "Pure synchronous resolve owns no timer/resource.", C05: "No provider generation; consumer timers stay applicable.", C09: "No durable effects.", C10: "No independent entity.", C11: "No independent history producer; receivers remain applicable.", C12: "No history query.", C14: "No persisted state." },
  D11: { C01: "Helper is not a registered independently replaceable module; operation scope follows caller.", C02: "No independent module manifest; caller capability admission remains applicable.", C05: "Helper has no persisted generation or module unload; controller cancellation remains C07.", C14: "No persisted helper format; caller no-replay remains C07/X10." },
};
const pendingByFamily = {
  C01: "Match declared host identity/scope/methods to this boundary's original manifest/source; helper-only roles have explicit N/A.",
  C02: "Match this selected implementation's actual admission checks to the assembly guard and callable-Port cases; do not demand nonexistent wire capabilities.",
  C03: "Map the actual ready and failed acquisition/rollback transitions to original lifecycle owner; pure synchronous methods have no asynchronous ready wait.",
  C04: "Map accepted work to this owner drain/dispose/release promises and failure propagation; pure policy has no resource cleanup method.",
  C05: "Map only supported missing/disconnect/unload/replacement paths; captured old generation binding is distinct from remote business persistence.",
  C06: "Map named method input/result/error/concurrency assertions; R4-D04 clone remains FAIL until successor candidate review, no arbitrary payload Cartesian product.",
  C07: "Map only I/O methods with signal/deadline/retry capability to preabort/unknown/original budget; synchronous decide/resolve have no dispatch retry.",
  C08: "Record actual authority fields/write sites and derived cache invalidation below; method completion/observation is not a durable effect receipt.",
  C09: "Map existing durable/effect owner failure boundary; no new durable ledger or global transaction is required for ephemeral resources.",
  C10: "Map existing owner/scope/operation/call fields and transition or revision; parent/run/attempt only when original producer declares them.",
  C11: "Trace original producer -> shared injection -> authorized public query using GATEWAY/installed07; catalogues/pure policies own no history source.",
  C12: "Map supported query authorization/copy/gaps/profile. COLD closes question/permission and truthful unavailable runtime-live; no durable runtime ledger is missing.",
  C13: "Review actual declared domain/transport boundary validation. Pure TS Ports have no old peer wire version; unsupported peers must refuse explicitly.",
  C14: "Map actual persistence profile and cold/reopen/no replay. Schema1 is only supported KM format;0/999 are rejected, no implied migration.",
  C15: "Bind named assertion to actual frozen version/dependency equivalence and independent C result. Linux cgroup limits remain environment missing; no blanket D signoff.",
};
const methodLedger = {
  D01: { source: "src/tool/registry/ToolRegistry.ts; src/cli/SessionMcpRuntimeBundle.ts:68", evidence: ["OWNER", "CONSUMERS", "METHODS", "FINAL"],
    input: "Definitions intentionally shared by reference; clone maps/handles/visibility independent. register/replace validate alias conflicts before writes; registerOrReplace shadows only local name.",
    state: "toolsByName/aliases/unavailable/hidden/registrations written only by register/replace/removeLocalTool/hide/reveal/markUnavailable/dispose; transition is registration handle active->inactive, no durable revision.",
    lifecycle: "Synchronous active/disposed catalogue; old exact handle cannot remove new registration; scope policy delegates original parent and local disposal leaves parent active.",
    types: "PilotDeckToolDefinition/CanonicalToolSchema local TS types; model request schema conversion belongs B/C REQUEST1; no independently negotiated registry wire.",
    persistence: "No durable catalogue. Public list is current capability snapshot, not business history; actual execution query belongs D02." },
  D02: { source: "src/tool/execution/ToolRuntime.ts:39,237,273,399,498", evidence: ["STATE", "RECEIPT", "FILE", "FINAL", "METHODS", "GATEWAY08"],
    input: "execute validates/normalizes before dispatch, resolves original registry and permission; raw tool result retained after post-execution failure. Actual file, MCP unknown, rejected validation/unavailable named tests.",
    state: "fileChangedNotifiers WeakSet installs notifier once; context.readFileState/writeSnapshots are A-derived file snapshots, not receipts; tool provider owns effects and recorder owns durable message.",
    lifecycle: "Admission/drain owned by Agent scope and world; execute owns one accepted call/permission/tool dispatch, cannot certify durable completion from return value.",
    types: "Original PilotDeckToolCall/result/error/canonical projection; validation pairs error without execute; result_unknown retained through KM/MCP canonical consumers.",
    persistence: "RECEIPT original saved effect recovers B projection only; ack-loss unknown until original writer query; FILE original FileHistory cold rewind; cold runtime-live unavailable truthfully." },
  D03: { source: "src/permission/PermissionDecisionPort.ts; src/agent/modules/permission/durablePermissionAudit.ts:18,44", evidence: ["LOCAL", "RECEIPT", "DURABLE", "FINAL", "COLD"],
    input: "decide original permission rules/profile; late allow after cancellation cannot execute. recordPermissionStarted/recordPermission/recordPermissionFailed await original recorder before observation/delegate; recordTool delegates only; unwrap follows original symbol chain with cycle set.",
    state: "PermissionRuntime rule/decision owner; durable adapter options bind exact session. Wrong-session record not appended; lifecycle operationId or original call identity, original turn/call remain distinct.",
    lifecycle: "Permission callback registration owned SessionInteractionBundle; failed attach rolls back; owner-close/timeout/reconnect cancellation prevents orphan pending approval.",
    types: "Original PermissionDecision/ToolAuditRecord; Gateway reconnect DTO excludes live signal; pure local decision Port has no independent old-peer wire.",
    persistence: "Original Transcript permission facts durable; rejected completed write emits no confirmed/delegate result; cold authorized source original IDs/pages/bytes unchanged." },
  D04: { source: "src/tool/elicitation/PilotDeckElicitationChannel.ts; src/agent/modules/interaction/durableElicitationChannel.ts:25", evidence: ["STATE", "LOCAL", "DURABLE", "FINAL", "COLD", "CONSUMERS"],
    input: "askUser forwards original request, requires original parent turn before durable start; answer payload not persisted. Multiple calls distinct operation/call; bus rejects duplicate request identity and stale reconnect replies.",
    state: "pending requests/controllers/disposePromise own transport resources only; original Transcript recorder owns lifecycle transitions, no answer history replica.",
    lifecycle: "Preabort zero receiver calls; parent/dispose forwards abort; actual accepted receiver must settle, late answer suppressed; repeated dispose same Promise; durable wrapper awaits delegate.",
    types: "Original question/answer discriminants and transport-safe reconnect projection; no standalone question wire version beyond original Gateway adapter.",
    persistence: "Start persistence rejection prevents answer; failed completion never claims confirmed; answer+failure receipt rejection AggregateError; original durable cold source does not answer again." },
  D05: { source: "src/interaction/InteractionPolicy.ts; src/cli/SessionInteractionBundle.ts:415", evidence: ["LOCAL", "CONSUMERS", "PROFILES"],
    input: "decide reads kind/mode/hasAnswerer/canPrompt synchronously. disabled/no-answerer/prompt-disabled gives permission deny or question cancel; deterministic headless admitted only with answerer.",
    state: "No mutable business state or queued work; actual session profile binding declared in assembly record.", lifecycle: "Pure function has no ready wait, cancellation receiver, retry, resource drain, or disposal; actual Gateway/permission consumer owns those.",
    types: "InteractionPolicy input/decision single TS definitions; config invalid profile diagnostic/default is tested. No peer negotiation or old wire exists.", persistence: "No effect, receipt, entity history or persistent schema; consumer permissions/questions keep original owners." },
  D06: { source: "src/interaction/InteractionDeadlinePolicy.ts; src/cli/SessionInteractionBundle.ts:415", evidence: ["LOCAL", "CONSUMERS", "PROFILES"],
    input: "resolve selects immutable per-kind normalized integer timeout; missing/nonfinite/negative disabled. Permission and question consumers share original profile budget.",
    state: "timeoutByKind created once, private immutable normalized snapshot; no timer here.", lifecycle: "Pure resolve no I/O/admission/drain/retry; original Gateway channel owns controller/timer, original cancellation semantics tested in LOCAL/STATE.",
    types: "InteractionRequestKind/DeadlinePolicy local TS, no independent peer wire; invalid budget handling explicit rather than capability fallback.", persistence: "No durable entity or format. Runtime timer is a resource, not history." },
  D07: { source: "src/tool/execution-world/ExecutionWorldBundle.ts:120; src/cli/ProjectExecutionWorldBundle.ts:154", evidence: ["LOCAL", "OWNER", "FILE", "LINUX", "LINUXGATEWAY", "COMPOSITION"],
    input: "43 actual public method calls across fs/subprocess/shell/detached/attachment/plan/workspace/code/transport/context/network/tasks; eight synchronous methods fenced. Optional present and missing capability cases each tested, no arbitrary combination requirement.",
    state: "closed/disposePromise/active sets and detached handles are resources; wrapped methods bind original parts/generation. FileHistory owned A; task snapshots original B.",
    lifecycle: "Stop admission synchronously; await all accepted calls plus owner dispose concurrently so task waiters unblock; late workspace creation cleanup and detached starts drain; exact failure propagation. Real Linux foreground/detached/task exited.",
    types: "Original sub-Port types and optional capabilities; public wrapper preserves async rejection/sync query semantics and method receiver binding.", persistence: "World owns no independent durable schema; original file/task owners preserve confirmed effects, generation2 file retained with no old task revival; public Gateway abort/resume does not replay counter." },
  D08: { source: "src/sandbox/SessionExecutionModule.ts; SessionExecutionProviderHost.ts; SessionExecutionLease.ts; nsjail/NsjailProvider.ts", evidence: ["LOCAL", "OWNER", "ENTITIES", "METHODS", "EVICTION", "STORAGE", "LINUX", "LINUXGATEWAY"],
    input: "probe/createSession/replace snapshot selected binding/policy; one active/fork key; acquire coalesces. fork current-storage capability only, historicalFiles/executionState false; unsupported fork/delete explicit rejection, owned deletion real bytes plus symlink refusal.",
    state: "Host current/providers/owners/active/pending/handles/forks, Lease acquire/release/handle, provider generations/storage own resources. Tracking uses trusted host mapping; ambient correlation cannot override authority.",
    lifecycle: "Pending creation/fork rollback and all handles drain before providers; failed release retains reserved key; dispose coalesces and aggregates failures. Linux08 original app creates sidecar/nsjail, abort/close/resume sibling unaffected.",
    types: "contractVersion1 and required probe/create/dispose checked; optional fork/delete only if declared. Legacy query copies/gaps preserve original unknown, missing/sequence/conflict not fabricated fields.",
    persistence: "Generation storage original owner, fork copy/commit/rollback partial failure tested with original filesystem algorithm and controlled handle creation; Linux actual isolation separately proven. Actual cgroup quota enforcement remains environment missing." },
  D09: { source: "src/mcp/runtime/McpRuntime.ts; src/mcp/client/McpClient.ts; ProjectMcpRuntimeProvider.ts; SessionMcpRuntimeRegistry.ts", evidence: ["OWNER", "LOCAL", "STATE", "HTTP", "HTTPCANCEL", "DISCOVERY", "FINAL", "GATEWAY08"],
    input: "start bounded connection workers; listAllTools best-effort diagnostic vs discoverTools explicit ready/error, immutable server IDs/spec copies; getServerInfo snapshot. callTool one dispatch never reconnect-replay; discovery read reconnect owner separate.",
    state: "clients/connectionPromise/list-tools cache/retired cleanup belong transport; cache cleared reconnect; original shared runtime generation retained by leases, per-session exact registration cannot close replacement.",
    lifecycle: "SDK handshake before ready; three actual transports, stdio process replacement/release; HTTP/SSE abort-after-effect unknown and lost-reply unknown, replacement marker effects unchanged; cleanup failures remain visible, all client stops settled.",
    types: "McpRuntimePort required callable methods plus optional discoverTools guard; actual MCP SDK handshake negotiates peer protocol independently host version1. No inferred old version number beyond declared SDK support.",
    persistence: "Server owns mutation effects; local runtime observation/process cache ephemeral; restart never replays old mutation; runtime-live cold unavailable/incomplete is supported profile." },
  D10: { source: "src/lsp/runtime/LspService.ts; src/lsp/provider/NodeStdioLspProvider.ts", evidence: ["LOCAL", "CONSUMERS", "COMPOSITION", "FINAL", "GATEWAY08"],
    input: "registerProvider validates callable/extension/id conflict before publish; query four actual operations, exact URI/position/refs context; concurrent2hover distinct processes. bindSession reads original Fs, maps guest results back host and rejects foreign workspace before prepare.",
    state: "Provider/extension maps are capability authority; per-query pending/process/decoder/document ephemeral, one short process per query. Original operation records shared sink, no source history reconstruction.",
    lifecycle: "Gated prepare drains and no late spawn; normal5+stall1+malformed1 PIDs ESRCH. dispose synchronously seals, awaits provider release; multiple cleanup failures preserved and repeated same Promise, exact registration release once.",
    types: "LspOperation/LspQueryResult single domain definitions, actual initialize plus method/result decoding; malformed peer fails. Session provider supports binding explicitly; missing bind rejects.",
    persistence: "No persistent provider index/history; cold restarts fresh queries without replay; runtime-live incomplete/unavailable correctly reported." },
  D11: { source: "src/network/fetch.ts", evidence: ["STATE", "DISCOVERY", "JSONSTATUS", "GATEWAY08"],
    input: "networkFetch response acquisition; Json consumes body inside original deadline then validates status/JSON; PostJson owns JSON header/body mapping. Caller retry options explicit, SAFE reads or explicit retryOnPost; one deadline across attempt/body/backoff.",
    state: "Per-call controller/timer/detach/dispatched and loop index only; no durable receipt or helper generation/cache.", lifecycle: "Preabort no dispatch; parent abort reason preserved; finally clears timer/listener. Raw body after Response handoff belongs caller. Slow JSON body rejects without resend, redirect normal and malformed/status errors explicit.",
    types: "Original NetworkFetchError codes normalized; headers acquisition confirmed does not certify body validation, remote business commit or durable receipt. Caller Ports retain their own wire versions.", persistence: "No persisted helper state or business history; observation reflects named acquisition operation only, shared query truthfulness separately covered." },
  D12: { source: "src/composition/domainPorts.ts; src/composition/knowledgeCoreOperations.mjs; HttpModuleClient.ts", evidence: ["OWNER", "METHODS", "KM", "KMAUTH", "FINAL"],
    input: "Explicit original operation table all adapter mappings exercised; rejects unknown operation, scope/identity override, missing expected version and disabled capability before dispatch. Actual original KM create/import/query/update/job and version conflict tested.",
    state: "Adapter holds binding/capability/HTTP metadata only; original KM owns document/job/revision. Original SOP capability authority provides caller scope, no second fact ledger.",
    lifecycle: "HTTP deadline/disconnect/abort predispatch and afterdispatch unknown common owner; no write replay. Actual KM two PID restart plus E Web/SDK composed main chain; no endpoint×failure Cartesian requirement.",
    types: "knowledge-core/v1 and operation descriptor DTO mapping separate from module-http-v2 transport. Principal/space/version checks original API plus adapter admission; optional unsupported methods refuse explicitly.",
    persistence: "Original Python SQLite only durable owner; original confirmed document revision/job survives process restart, rejected version conflict leaves original facts, query never redoes import." },
  D13: { source: "src/composition/localKnowledgeRuntime.mjs; original knowledge_core/kernel/schema.py", evidence: ["OWNER", "KM", "KMAUTH", "FORMAT"],
    input: "start/readiness/stop validates owned local runtime only; disabled/external create no child, occupied port leaves existing listener alive; original API owns data.",
    state: "child/log/lock/stopPromise/closing/exitPromise are launcher resources. Lock PID validates live owner, startup failures remove owned lock; DB schema/document/job/revision owned original kernel.",
    lifecycle: "Failed/cancelled startup releases child+lock; repeated stop same boundary, TERM then bounded KILL waits actual close. Two real PIDs restart with persisted facts; no adoption/stopping external process.",
    types: "knowledge-core/v1 binding; configured Python/cwd/credentials declared. Original core schema1 only,0/999 explicit reject unchanged bytes and lock release, restore1 reopens.",
    persistence: "Original KM existing transaction owner; no new migration or durable ledger. Real disk-full fault was not injected; this concrete unverified environment case does not mandate filling host disk or block named restart profile." },
};
const profileReason = (id, family, obligation) => {
  const item = methodLedger[id];
  const category = ["C01", "C02", "C13"].includes(family) ? "types"
    : ["C03", "C04", "C05", "C15"].includes(family) ? "lifecycle"
    : ["C08", "C10", "C11", "C12"].includes(family) ? "state"
    : ["C09", "C14"].includes(family) ? "persistence" : "input";
  return `${obligation}: ${item[category]} Source: ${item.source}. Evidence: ${item.evidence.join(",")}. This is a supported-profile mapping, not an assertion that every method exercised this sub-obligation.`;
};
const rows = [];
for (const [id, [name, methods, localState, refs, remaining]] of Object.entries(boundaries)) {
  for (const [family, obligations] of Object.entries(families)) {
    const matches = proofs[`${id}.${family}`] ?? [];
    const sub = obligations.map(obligation => {
      const applicable = matches.filter(item => item.checks.includes(obligation));
      const cloneFailure = Number(target) < 8 && id === "D01" && family === "C06" && obligation === "method semantics";
      return { obligation, status: na[id]?.[family] ? "N/A" : cloneFailure ? "FAIL/R4-D04-pending-successor" : applicable.length ? "bounded-pass" : "source-profile-mapped",
        reason: na[id]?.[family] ?? (cloneFailure ? remaining : applicable.length ? applicable.map(item => item.assertion).join(" ") : profileReason(id, family, obligation)),
        evidence: applicable.length ? [...new Set(applicable.flatMap(item => item.evidence))] : methodLedger[id].evidence };
    });
    rows.push({ id: `${id}.${family}`, boundary: id, name, methods: methods.split("/"), family,
      status: na[id]?.[family] ? "N/A" : sub.some(item => item.status.startsWith("FAIL")) ? "FAIL/R4-D04-pending-successor" : sub.every(item => item.status === "bounded-pass") ? "bounded-pass" : "source-profile-mapped",
      localState, candidate, evidenceCandidates: refs.split(","), subObligations: sub });
  }
}
const uni = [
  ["UNI01", "Original authority/Port/production composition recorded in D R0; per-method write sites and all branches remain individually reviewable."],
  ["UNI02", "RuntimeObservation.record sites: ToolRuntime399, durablePermission55, durableElicitation44, ExecutionWorld133, SessionExecutionTracking117, McpRuntime122, NodeStdioLspProvider118, networkFetch77; facts remain original owners."],
  ["UNI03", "Registry exact handles; permission runtime decision; question recorder lifecycle; tool/provider effects; original A transcript receipts; KM SQLite. RECEIPT/DURABLE/STATE prove no replay for named failure cases."],
  ["UNI04", "createLocalGateway shared store -> ProjectRuntimeResourcesBundle -> session composition injects same observation. GATEWAY proves four actual sources; D tests explicit store only at declared harness composition root."],
  ["UNI05", "STATE original logicalCallId/operation brackets; CONSUMERS question turn vs call; GATEWAY retains eventId on repeat wire reads. COLD independently retains original persisted question/permission IDs. E installed07 native HTTP->original Tool->settlement->SDK proves original operation/receipt association; arbitrary injected provider lineage not inferred."],
  ["UNI06", "GATEWAY SDK reads original sink; ENTITIES execution projection same store; COLD original Transcript source durable with authorization/page/copy. E installed07 fresh query retains settlement3, runtime-live0/incomplete; no invented durable tool history."],
  ["UNI07", "Registry maps catalogue; ToolRuntime readFileState/writeSnapshots derived snapshots; question pending/controllers are drain resources; world active sets and B task snapshots; Host binding/lease ownership; MCP tool cache invalidated reconnect; LSP request/process buffers; network controller; launcher child/lock. No local state may independently certify durable success."],
  ["UNI08", "GATEWAY actual file/HTTP/MCP/LSP through shared source and SDK; CONSUMERS sink throw isolation; STATE one effect after unknown and new peer; FILE/RECEIPT actual owner receipt/cold restore. Named paths only."],
];
const reuse = {
  target: candidate,
  actual05: ["STATE", "RECEIPT", "GATEWAY", "DURABLE", "ENTITIES", "HTTP", "FILE", "CONSUMERS", "LINUX"],
  KM04: "Original direct launcher/port/API test dependencies compared below, including HttpModuleClient/protocol/registry/sop authority/assembly. Original Python knowledge_core clean HEAD34ab3e0dff812d0c289726499613a055ffeed319 remains external data owner. Factory/FileHistory/Web/Discovery changes do not execute in that direct profile.",
  OWNER03: "Registry/assembly/Host/lease/fork tests selected owners unchanged 03->05; full runtime public receipt/import consumers invalidated by Factory/FileHistory and rerun05 RECEIPT, FILE, GATEWAY. OWNER aggregate is not wholesale final05 green.",
  LOCAL02: "Pure policy/deadline, world/provider, reconnect and service tests selected owners unchanged; network/MCP runtime consumers invalidated02->03 and covered STATE/HTTP/GATEWAY05; answerer channel fixed02 and retestedSTATE05. Legacy Fs async assertion remains excluded and replacedFILE05.",
  successor: "R4-D04 clone/actual SessionMcp composition independently signed08; composed Gateway rerun08 GATEWAY08/FINAL/LINUXGATEWAY and E installed08. C independent Gateway06/cold+LSP07 remain separate actual results; no unchanged-test wholesale reuse.",
};
const compare = async (version, paths) => {
  const differences = [];
  for (const path of paths) {
    const [a, b] = await Promise.all([readFile(join(base, "E", `candidate-${version}`, path)), readFile(join(base, "E", `candidate-${target}`, path))]);
    if (!a.equals(b)) differences.push(path);
  }
  return { from: version, to: target, paths, byteDifferences: differences };
};
reuse.checkedFiles = await Promise.all([
  compare("04", ["src/composition/localKnowledgeRuntime.mjs", "src/composition/knowledgeCoreOperations.mjs", "src/composition/domainPorts.ts", "src/composition/HttpModuleClient.ts", "src/composition/registry.ts", "src/composition/sopCapabilityAuthority.ts", "src/composition/moduleAssembly.ts", "src/composition/catchLogging.ts", "src/agent/modules/protocol.ts", "src/composition/types.ts", "src/composition/entityQuery.ts", "src/agent/runtime/observation/RuntimeObservation.ts", "src/agent/runtime/observation/EntityTracking.ts"]),
  compare("03", ["src/tool/registry/ToolRegistry.ts", "src/sandbox/SessionExecutionProviderHost.ts", "src/sandbox/SessionExecutionLease.ts", "src/sandbox/SessionExecutionForks.ts", "src/tool/execution-world/ExecutionWorldBundle.ts"]),
]);
const require = createRequire(import.meta.url);
const ts = require("typescript");
const emittedRoot = join(base, "E/candidate-05/dist-linux");
const emitted = new Map();
async function visitEmitted(relative) {
  if (emitted.has(relative)) return;
  const content = await readFile(join(emittedRoot, relative), "utf8");
  const tree = ts.createSourceFile(relative, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const dependencies = [];
  emitted.set(relative, dependencies);
  for (const statement of tree.statements) {
    const specifier = statement.moduleSpecifier?.text;
    if (typeof specifier !== "string" || !specifier.startsWith(".")) continue;
    const absolute = resolve(join(emittedRoot, relative, ".."), specifier);
    const child = absolute.slice(emittedRoot.length + 1);
    dependencies.push(child);
    await visitEmitted(child);
  }
}
await visitEmitted("tests/full-protocol-acceptance/D-linux.spec.js");
const changes = [];
for (let version = 6; version <= Number(target); version++) {
  const manifest = JSON.parse(await readFile(join(base, `E/candidate-${String(version).padStart(2, "0")}-version.json`), "utf8"));
  changes.push(...manifest.differences);
}
reuse.linux05toTarget = { graphSource: "candidate05/dist-linux actual emitted static imports; type-only imports already erased",
  files: [...emitted.keys()].sort(), changes: [...new Set(changes)],
  intersection: [...new Set(changes)].filter(path => emitted.has(path.replace(/\.tsx?$/, ".js"))),
  dynamicImports: "No inferred runtime branch equivalence. Non-static optional dynamic resolution needs source review if a changed path is reached." };
await mkdir(output, { recursive: true });
const document = { schemaVersion: 1, candidate, createdAt: new Date().toISOString(),
  warning: "195 is a family index only, never atomic coverage or a PASS denominator. bounded-pass is limited to listed assertions; any missing sub-obligation keeps family incomplete. Independent review not self-signed.",
  runs, independent, joint, families, boundaries, methodLedger, rows, uni: Object.fromEntries(uni), reuse,
  excluded: { userDeferred: ["F1 cumulative tree budget", "Windows", "old sidecar"], environmentMissing: ["delegated cgroup limit profile"],
    externalOwned: ["provider cumulative cost unknown: E only", "real channel send authorization/accounts: E"] } };
await writeFile(join(output, "D-evidence.json"), JSON.stringify(document, null, 2) + "\n");
const table = rows.map(row => `| ${row.id} | ${row.status} | ${row.subObligations.filter(item => item.status === "bounded-pass").map(item => item.obligation).join("; ") || row.subObligations[0].reason} | ${[...new Set(row.subObligations.flatMap(item => item.evidence))].join(",")} |`).join("\n");
await writeFile(join(output, "D-evidence.md"), `# D clause index ${candidate}\n\n${document.warning}\n\nFull sub-obligations, method groups, actual commands/artifacts and reuse are in D-evidence.json.\n\n| Row | Status | Bounded assertions or reason | Evidence IDs |\n| --- | --- | --- | --- |\n${table}\n\n## UNI gates\n\n${uni.map(([id, reason]) => `- ${id}: ${reason}`).join("\n")}\n`);
console.log(JSON.stringify({ candidate, rows: rows.length, artifacts: [resolve(output, "D-evidence.json"), resolve(output, "D-evidence.md")], compared: reuse.checkedFiles }));
