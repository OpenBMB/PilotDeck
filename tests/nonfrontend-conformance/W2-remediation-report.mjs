import fs from "./W2-history-archive-fs.mjs";
import path from "node:path";
import ts from "typescript";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
const base = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation";
const report = "docs/plan/nonfrontend-conformance/W2/remediation";
if (process.cwd() !== root) throw new Error("Wrong W2 worktree");
const json = file => JSON.parse(fs.readFileSync(file, "utf8"));
const jsonl = file => fs.readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
const writeRows = (file, rows) => fs.writeFileSync(path.join(report, file), rows.map(row => JSON.stringify(row)).join("\n") + "\n");
const scope = json("docs/plan/nonfrontend-conformance/remediation/W2-scope.json");
const matrix = jsonl("docs/plan/nonfrontend-conformance/W2/matrix.jsonl");
const ledger = json("docs/plan/nonfrontend-conformance/W2/module-ledger.json");
const runs = jsonl(path.join(report, "runs.jsonl"));
const runById = new Map(runs.map(run => [run.id, run]));
const final = "final-combination06";

// Explicit behavioral selectors. Titles and assertion lines are captured from each run's test snapshot.
const selectors = {
  context: [final, "tests/context/default-context-runtime-contributions.spec.ts", "materializes contributions, memory"],
  contextCache: ["ports03", "tests/context/cache-runtime.spec.ts", "discarded budget candidates"],
  contextWire: ["ports03", "tests/agent/modules/context-host-runtime.spec.ts", "serializes input and preserves execution identity"],
  manifest: ["model-boundaries05", "tests/nonfrontend-conformance/W2-remediation-manifest.spec.ts", "production constructor validates"],
  manifestMissing: ["model-boundaries05", "tests/nonfrontend-conformance/W2-remediation-manifest.spec.ts", "missing required dependency"],
  contextState: [final, "tests/agent/runtime/context-store.spec.ts", "conflict, replay, invalid sources"],
  contextIdentity: [final, "tests/agent/runtime/context-store.spec.ts", "explicit sources preserve logical identity"],
  receipts: [final, "tests/agent/runtime/commit-receipt.spec.ts", "committed projection failure"],
  compactionReceipt: [final, "tests/agent/runtime/commit-receipt.spec.ts", "compaction recovery applies"],
  compaction: [final, "tests/context/compaction-engine.spec.ts", "summary failures preserve"],
  compactionScope: [final, "tests/context/compaction-engine.spec.ts", "forwards the original model execution"],
  compactionPort: [final, "tests/context/compaction-port.spec.ts", "consumes a compaction provider"],
  memory: [final, "tests/context/B-phase1-memory-model-call.spec.ts", "embedded retrieval delegates"],
  memoryMaintenance: [final, "tests/context/B-phase1-memory-maintenance.spec.ts", "scheduled heartbeat and dream"],
  memoryClose: [final, "tests/context/B-phase1-memory-stage-close.spec.ts", "performs no second database close"],
  memoryLate: [final, "tests/context/B-phase1-memory-model-call.spec.ts", "late successful resolver"],
  memoryPackage: ["package05", "tests/nonfrontend-conformance/W2-remediation-factory.spec.ts", "actual memory factory"],
  memoryMigration: ["evidence03", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "migration preserves"],
  memoryRollback: ["evidence03", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "failed migration rolls back"],
  memoryRoot: ["evidence03", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "memory root rejects"],
  memoryManifest: ["evidence03", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "only returns IDs actually offered"],
  plugins: ["plugins03", "tests/agent/loop/loop-plugins.spec.ts", "stage order is explicit"],
  pluginLife: ["plugins03", "tests/agent/loop/loop-plugins.spec.ts", "partial create failure"],
  pluginRestore: ["plugins03", "tests/agent/loop/loop-plugins.spec.ts", "independent state and versioned state"],
  pluginActivation: ["plugins03", "tests/agent/loop/loop-plugins.spec.ts", "installed ESM plugin is loaded"],
  pluginUnits: ["plugins03", "tests/agent/loop/loop-plugins.spec.ts", "unit inventory matches"],
  pluginEffect: [final, "tests/nonfrontend-conformance/W2-owner-boundaries.spec.ts", "W2-PLUGIN-01"],
  pluginEffectGenerator: ["evidence03", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "untyped plugin rejects"],
  hook: ["evidence03", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "async hook admission"],
  hookInput: ["evidence03", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "native lifecycle keeps"],
  hookLife: [final, "tests/extension/E-phase1-hook-lifecycle.spec.ts", "disposal rejects queued runs"],
  hookReplacement: [final, "tests/extension/E-phase1-hook-lifecycle.spec.ts", "old async registration preserves"],
  hookReentry: [final, "tests/extension/E-phase1-hook-lifecycle.spec.ts", "handler cannot reenter"],
  lifecycle: [final, "tests/agent/runtime/B-phase2-lifecycle-entity.spec.ts", "single-record deduplication"],
  lifecycleSink: [final, "tests/agent/runtime/B-phase2-lifecycle-entity.spec.ts", "throwing observation sink"],
  lifecycleWire: [final, "tests/agent/modules/host-lifecycle-runtime.spec.ts", ""],
  model: [final, "tests/model/providers/model-invocation-provider-registry.spec.ts", "replacement publishes a new provider generation"],
  modelDrain: [final, "tests/model/providers/model-invocation-provider-registry.spec.ts", "shutdown waits for a retired generation"],
  modelMissing: [final, "tests/model/providers/model-invocation-provider-registry.spec.ts", "unregister stops new invocations"],
  modelRequest: ["evidence03", "tests/model/streaming/C-phase2-provider-transform.spec.ts", "records canonical input, exact HTTP output"],
  modelRetry: ["evidence03", "tests/model/streaming/C-phase2-provider-transform.spec.ts", "proven-unsent retry retains"],
  provenance: ["evidence03", "tests/agent/runtime/E-phase2-trace-provenance.spec.ts", "real B preparation and C HTTP audit"],
  normalize: ["evidence03", "tests/agent/loop/B-phase2-request-provenance.spec.ts", "deterministic assistant normalization"],
  modelErrors: ["model-boundaries05", "tests/nonfrontend-conformance/W2-remediation-model-boundaries.spec.ts", "accounting preserves all original failures"],
  modelCapability: ["model-boundaries05", "tests/nonfrontend-conformance/W2-remediation-model-boundaries.spec.ts", "prepared copies keep their original port"],
  modelWire: ["ports03", "tests/agent/modules/host-model-module.spec.ts", "host routing lifecycle"],
  router: [final, "tests/router/C-phase1-router-facts.spec.ts", "prepared Router call rejects provider replacement"],
  routerDrain: ["model-boundaries05", "tests/nonfrontend-conformance/W2-remediation-router-cleanup.spec.ts", "stops admission then waits"],
  routerErrors: ["model-boundaries05", "tests/nonfrontend-conformance/W2-remediation-router-cleanup.spec.ts", "cleanup attempts every owner"],
  routerKeys: ["evidence03", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "router tuple delete"],
  routerNative: ["native-router03", "tests/full-protocol-acceptance/C-native.spec.ts", "actual Gateway Router health"],
  stats: [final, "tests/nonfrontend-conformance/W2-stats-query.spec.ts", "W2-STATS-01"],
  statsPersistence: [final, "tests/router/C-phase1-stats-persistence.spec.ts", "legacy migration publishes sorted"],
  statsAppend: [final, "tests/router/C-phase1-stats-persistence.spec.ts", "failed append is observable"],
  statsPages: [final, "tests/router/C-phase2-model-stats-entity-source.spec.ts", "original journal pages"],
  statsUnavailable: [final, "tests/router/C-phase2-model-stats-entity-source.spec.ts", "disabled, absent and lost"],
  budget: [final, "tests/context/token-accounting-runtime.spec.ts", "request budget reports additive"],
  budgetFailure: [final, "tests/context/token-accounting-runtime.spec.ts", "failed or unavailable provider counting"],
  spill: [final, "tests/nonfrontend-conformance/W2-tool-result-scope.spec.ts", "W2-BUDGET-01"],
  spillTuple: ["evidence03", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "spill tuple encoding"],
  shared: ["native02", "tests/full-protocol-acceptance/C-native.spec.ts", "two original Context and model stats producers"],
  native: ["native02", "tests/full-protocol-acceptance/C-native.spec.ts", "adapter and SDK use one local"],
  plan: ["plan-mode01", "tests/nonfrontend-conformance/W2-remediation-plan-mode.spec.ts", "native trusted boundary"],
  planData: ["plan-mode01", "tests/nonfrontend-conformance/W2-remediation-plan-mode.spec.ts", "ordinary data never requests"],
  planLoop: ["plan-integration02", "tests/nonfrontend-conformance/W4-trusted-plan-transition.spec.ts", "actual native Loop applies original enter exit"],
  tokenSaverFixture: ["token-saver-types01", "tests/router/tokenSaver.spec.ts", ""],
  telemetryCleanup: ["prepare-catch04", "tests/router/C-phase1-prepare-catch.spec.ts", ""],
  nativeContextProvenance: ["provenance-native04", "tests/nonfrontend-conformance/W2-remediation-native-provenance.spec.ts", "native Context captures"],
  nativeEncoderProvenance: ["provenance-native04", "tests/nonfrontend-conformance/W2-remediation-native-provenance.spec.ts", "encoder attributes actual attempt body"],
  hookAdmittedActive: ["hook03-ownership04", "tests/nonfrontend-conformance/W1-review-W2-async-registration.spec.mjs", "handle keeps admitted identity"],
  hookAdmittedDispose: ["hook03-ownership04", "tests/nonfrontend-conformance/W1-review-W2-async-registration.spec.mjs", "dispose revokes admitted identity"],
  hookAdmittedGeneration: ["hook03-ownership04", "tests/nonfrontend-conformance/W2-remediation-hook-registration.spec.ts", "admitted-id handle mutation"],
  hookQueryOwnership: ["hook03-ownership04", "tests/nonfrontend-conformance/W2-owner-boundaries.spec.ts", "W2-HOOK-01"],
  hookSameObject: ["hook03-ownership04", "tests/extension/E-phase1-hook-lifecycle.spec.ts", "same hook object"],
  encoderJsonPresence: ["encoder-presence-final01", "tests/nonfrontend-conformance/W2-remediation-encoder-presence.spec.ts", "encoder paths use persisted JSON presence"],
  encoderLoopPresence: ["encoder-presence-final01", "tests/nonfrontend-conformance/W2-remediation-encoder-presence.spec.ts", "actual Loop encoder JSON paths"],
  pluginToolPayload: ["tool-validator-final0233-02", "tests/nonfrontend-conformance/W2-remediation-tool-validator.spec.ts", "W2 plugin result boundary rejects malformed payloads"],
  pluginToolGuards: ["tool-validator-final0233-02", "tests/nonfrontend-conformance/W2-remediation-tool-validator.spec.ts", "W2 plugin result boundary retains identity"],
  toolOpaqueAuthority: ["tool-validator-final0233-02", "tests/nonfrontend-conformance/W2-remediation-tool-validator.spec.ts", "shared validator preserves opaque cyclic"],
  environmentProvider: ["environment-provider01", "tests/nonfrontend-conformance/W2-remediation-environment-provider.spec.ts", "authorized real provider"],
  linuxRouterErrors: ["environment-linux01", "tests/nonfrontend-conformance/W2-remediation-router-cleanup.spec.ts", "cleanup attempts every owner"],
  linuxRouterDrain: ["environment-linux01", "tests/nonfrontend-conformance/W2-remediation-router-cleanup.spec.ts", "stops admission then waits"],
  linuxHookIdentity: ["environment-linux01", "tests/nonfrontend-conformance/W2-remediation-hook-registration.spec.ts", "admitted-id handle mutation"],
  linuxMemoryMigration: ["environment-linux01", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "pipeline migration preserves"],
  linuxMemoryRollback: ["environment-linux01", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "failed migration rolls back"],
  linuxMemoryRoot: ["environment-linux01", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "memory root rejects"],
  linuxMemorySelector: ["environment-linux01", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "only returns IDs actually offered"],
  linuxRouterTuple: ["environment-linux01", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "router tuple delete"],
  linuxSpillTuple: ["environment-linux01", "tests/nonfrontend-conformance/W2-remediation-boundaries.spec.ts", "spill tuple encoding"],
};
for (const selector of Object.values(selectors)) {
  if (selector[0] === "native02" || selector[0] === "native-router03") selector[0] = "native04";
  if (selector[0] === "plugins03") selector[0] = "plugins04";
  if (["final-combination06", "ports03", "model-boundaries05", "package05", "evidence03", "plan-mode01"].includes(selector[0])) {
    const updated = runById.get("author-final08");
    if (updated?.exit === 0 && updated.command.includes(selector[1])) selector[0] = "author-final08";
  }
}
if (runById.get("package06")?.exit === 0) selectors.memoryPackage[0] = "package06";
for (const selector of Object.values(selectors)) {
  for (const id of ["author-continuation01", "provenance-native04"]) {
    const run = runById.get(id);
    if (run?.exit === 0 && run.command.includes(selector[1])) selector[0] = id;
  }
}

// This filtered run proves only the named hook assertions, not every test in its files.
for (const key of ["hook", "hookReplacement", "hookAdmittedActive", "hookAdmittedDispose", "hookAdmittedGeneration", "hookQueryOwnership", "hookSameObject"]) {
  selectors[key][0] = "hook03-ownership04";
}
// Environment selectors must retain the actual platform run, not a historical file match.
for (const key of Object.keys(selectors).filter(key => key.startsWith("linux"))) selectors[key][0] = "environment-linux01";

function evidence(key) {
  const [id, file, selector] = selectors[key];
  const run = runById.get(id);
  if (!run) throw new Error(`Missing ${id}`);
  if (id === "environment-linux01") {
    const receipt = json(path.join(base, id, "linux-receipt.json"));
    if (receipt.exit !== 0 || !receipt.summary.includes("# pass 11")) throw new Error("Linux selected profile unavailable");
    for (const entry of receipt.files) {
      const sent = fs.readFileSync(path.join(base, id, "linux-source", entry));
      if (!sent.equals(fs.readFileSync(path.join(base, id, "linux-returned", entry)))) throw new Error(`Linux transfer differs: ${entry}`);
      const frozen = path.join(run.candidate, entry);
      if (fs.existsSync(frozen) && !sent.equals(fs.readFileSync(frozen))) throw new Error(`Linux runner candidate differs: ${entry}`);
    }
  }
  const copy = path.join(run.candidate, file);
  const source = fs.readFileSync(copy, "utf8");
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const tests = [];
  const walk = node => {
    if (ts.isCallExpression(node) && node.expression.getText(ast) === "test") {
      const title = node.arguments[0]?.getText(ast) ?? "";
      if (title.includes(selector)) {
        const assertions = [];
        const visit = n => {
          if (ts.isCallExpression(n) && n.expression.getText(ast).startsWith("assert.")) assertions.push(ast.getLineAndCharacterOfPosition(n.getStart(ast)).line + 1);
          ts.forEachChild(n, visit);
        };
        visit(node);
        tests.push({ title, line: ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1, assertion_lines: [...new Set(assertions)] });
      }
    }
    ts.forEachChild(node, walk);
  };
  walk(ast);
  if (!tests.length) throw new Error(`Missing test ${key}: ${selector}`);
  const closure = new Set();
  const visit = file => {
    if (closure.has(file) || !fs.existsSync(path.join(run.candidate, file))) return;
    closure.add(file);
    const ast = ts.createSourceFile(file, fs.readFileSync(path.join(run.candidate, file), "utf8"), ts.ScriptTarget.Latest, true);
    const walk = node => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.startsWith(".")) {
        const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), node.moduleSpecifier.text));
        const target = [base, base.replace(/\.js$/, ".ts"), base.replace(/\.js$/, ".tsx"), `${base}.ts`, `${base}/index.ts`].find(candidate => fs.existsSync(path.join(run.candidate, candidate)));
        if (target) visit(target);
      }
      ts.forEachChild(node, walk);
    };
    walk(ast);
  };
  visit(file);
  const changed = [...closure].filter(file => !fs.existsSync(file) || !fs.readFileSync(file).equals(fs.readFileSync(path.join(run.candidate, file))));
  return { id: key, run: id, file, tests, log: id === "environment-linux01" ? path.join(base, id, "linux-output.log") : run.log, candidate: run.candidate, profile: run.profile,
    run_exit: run.exit, source_current_equal: fs.readFileSync(file).equals(fs.readFileSync(copy)),
    relative_import_closure_changed_since_run: changed, candidate_correspondence: changed.length ? "Exact recorded snapshot only; listed later changes do not inherit this evidence" : "Per-test static relative import closure equals current candidate; bare/dynamic package resolution separately stated",
    reachability: run.exit === 0 ? "Selected subtests pass; only the stated obligation is supported" : "Mixed run; selected subtest TAP must be checked, not file exit inherited",
    assertion_scope: "AST line index is navigation; obligation text and original TAP define claimed behavior" };
}

const modules = {
  "loop-plugins": {
    sources: ["src/agent/loop/plugins/LoopPluginRuntime.ts", "src/agent/loop/plugins/protocol.ts", "src/agent/loop/plugins/loader.ts", "src/agent/loop/plugins/createLoopComposition.ts"],
    methods: "initialize/dispatch/observe/finish/dispose, snapshot/restore/migrate, loadInstalledLoopPlugins",
    state: "run-scoped entries, JSON restored state, unit inventory, retry count, teardown deadline; Context effects go through loopContext",
    manifest: "API2 id/version/order checks and installed ESM selection; full host scope/capability assembly record absent",
    life: "create failure reverse cleanup, pending create cancellation/late disposal, bounded finish/dispose; full sidecar reload remains W4",
    entity: "lifecycle-unit events use shared RuntimeObservation; plugin-private state lacks durable unified source and history-position linkage",
    persist: "snapshot version/value is a candidate; host Session writer alone confirms persistence; matching snapshot to fork boundary is not guaranteed here",
    types: "StageAction API2 stage exclusions now enforced for untyped actions and generator effects before each application",
    projection: "frozen LoopSnapshot and cloned describeUnits; effects submit candidates, no independent Transcript history",
    runtime: "requestBuilt/requestRouted cannot append/replace/commit Context; plan-mode plain data control removed, W4 trusted native boundary and actual Loop enter/exit verified",
    ext: "installed ESM enabled/version checks and per-run restore; cross-sidecar snapshot/fork atomicity and selection receipts require W4/W6 allocation",
    request: "plugin request replacement snapshots retain before/after with unknown output attribution",
    keys: { MAN: ["pluginActivation", "pluginLife"], CALL: ["plugins", "pluginEffect", "planData", "planLoop"], LIFE: ["pluginLife"], ENTITY: ["pluginUnits"], PERSIST: ["pluginRestore"], TYPES: ["pluginEffectGenerator"], ACTIVATION: ["pluginActivation"], PROJECTION: ["plugins"], RUNTIME: ["pluginEffect", "plan", "planLoop"], UNIT: ["pluginUnits"], LOOPAPI: ["plugins", "pluginEffectGenerator"], EXT: ["pluginRestore", "pluginActivation"], CONF: ["pluginActivation", "planData", "planLoop"] },
    defect: ["W2-PLUGIN-01"], owner: "W4 execution/host owner; W2 plugin runtime", gaps: ["W2-COORD-05", "W2-COORD-08", "W2-COORD-09"],
  },
  "context-state": {
    sources: ["src/agent/runtime/context/ContextStore.ts", "src/agent/runtime/context/loopContext.ts"],
    methods: "apply/validate/reserve/snapshot; persistLoopMessage/commitContextCompaction/commitLoopSteer/recoverCommittedProjection",
    state: "turn-local Context revision, message refs/versions, operation receipts/reservations; unknown and failed projection WeakMaps",
    manifest: "ContextStore binding comes from original loop input/turn; no standalone negotiated provider assembly record",
    life: "no external handles in store; reservation released in finally; enclosing turn/sidecar stop/drain owned W4",
    entity: "context/context.message native producer uses original message refs/revision and shared sink; queries authorized by W1/W6",
    persist: "save receipt precedes projection; saved projection recovery reuses exact receipt and never resaves; durable writer remains W1",
    types: "ContextOperation/MutationReceipt/MessageRef owned ContextStore; CommitReceipt imported original host type",
    projection: "deep-owned values and revisions; stale/replayed/invalid source operations cannot mutate store",
    runtime: "Context candidate, host durable commit, observation and settled turn remain distinct; unknown save blocks blind repeat",
    ext: "fork messages need original entry identities; installed sidecar recovery and matched plugin fork state require W1/W4",
    request: "normalize records exact source groups; later context/policy/model transformations still lack canonical attribution",
    keys: { CALL: ["contextState", "receipts"], LIFE: ["receipts"], ENTITY: ["contextIdentity", "shared"], PERSIST: ["receipts", "compactionReceipt"], REQUEST: ["normalize", "provenance"], PROJECTION: ["contextState", "contextIdentity"], CONF: ["shared", "receipts"], RUNTIME: ["receipts", "contextState"], LOOPAPI: ["pluginEffect"], EXT: ["contextIdentity", "compactionReceipt"] },
    defect: [], owner: "W2 Context owner; W1 durable writer; W4/W6 transport/recovery", gaps: ["W2-COORD-05", "W2-COORD-08"],
  },
  context: {
    sources: ["src/context/DefaultContextRuntime.ts", "src/agent/modules/context/durableContextRuntime.ts", "src/agent/modules/context/hostContextRuntime.ts", "src/context/prompt/PromptContributionRegistry.ts"],
    methods: "prepareForModel/applyToolResults/captureTurn/tryAutoCompact/recoverFromModelError/dispose; register/snapshot/createPlan/reset/release",
    state: "session prompt-cache generation, prompt-date state, contribution bindings; message projection and memory candidates have no commit authority",
    manifest: "DefaultContextRuntime host-structural-1 validates required consumed dependency methods, freezes provides/requires and marks tracking incomplete",
    life: "dispose releases used prompt-cache sessions; memory awaits native late completion; host turn stops/drains calls before release",
    entity: "materialization and prompt diagnostics are not Context history; authoritative ContextStore emits original mutations",
    persist: "durable wrapper delegates original materialization recorder; compaction candidate requires original replacement receipt before completion",
    types: "ContextPrepareInput/ModelContext domain DTOs; host adapter serializes supported fields and preserves original run/operation identity",
    projection: "contribution snapshots and runtime_context materialization preserve source names/instruction paths; preview cache/date does not consume live generation",
    runtime: "prepare yields Request candidates and original materialization; provider/package recall verified separately; optional observation cannot rewrite business result",
    ext: "extension inputs feed prompt contributions/commands; inherited fork history and resource reload still owned by Session/extension roots",
    request: "Native Context now captures complete serializable input/ModelContext output, projection/prompt/config/contributions/instructions/memory/cache producer snapshots via internal companion evidence. Opaque upstream producers retain explicit unavailable reasons. W4 must consume original-result evidence and record full builder boundaries; W1 validates mapping coverage. This is executable owner integration, not a new product decision.",
    keys: { MAN: ["manifest", "manifestMissing"], CALL: ["context", "contextWire"], LIFE: ["memoryLate"], ENTITY: ["shared"], PERSIST: ["compactionReceipt"], REQUEST: ["provenance"], TYPES: ["contextWire"], PROJECTION: ["context", "contextCache"], MEMORY: ["memory", "memoryPackage"], CONF: ["manifest", "context", "provenance"], RUNTIME: ["context", "provenance"], LOOPAPI: ["pluginEffect"], EXT: ["context"], WIRE: ["contextWire"] },
    defect: ["W2-MEMORY-01"], owner: "W2 Context; W4 request builder; W1/W6 materialization/wire", gaps: ["W2-COORD-03", "W2-COORD-05", "W2-COORD-07"],
  },
  compaction: {
    sources: ["src/context/compaction/CompactionOrchestrator.ts", "src/context/compaction/CompactionEngine.ts", "src/context/compaction/NativeCompactionPort.ts", "src/agent/modules/llm/compactionModelInvokerAdapter.ts"],
    methods: "autoCompact/runCompaction/runEmergencyCompaction/run/summarize/buildPostCompactMessages/truncateHeadPreservingCheckpoint",
    state: "60-second summary failure cooldown, candidate compactionId, kept tail/boundary; engines never save Transcript",
    manifest: "CompactionPort selection is supplied through DefaultContextRuntime; consumed surface checked, original provider scope/optional dispose binding incomplete",
    life: "pure micro/snip own no handles; summary adapter drains iterator, settles and consumes original model; remote close confirmation belongs W4",
    entity: "PreCompact/PostCompact lifecycle observations are not replacement commits; no standalone compaction durable entity source",
    persist: "owner commits replacement then publishes receipt; saved candidate recovery never repeats replacement write",
    types: "CompactionPort/result/budget evaluator domain types, model execution imported original Port; no new wire version",
    projection: "rolling checkpoints, protected pairs/source anchors and latest user request are candidate projections; failed summary preserves original messages",
    runtime: "summary/model error cannot silently become committed replacement; provider truncation is failure; post-save projection recovery keeps receipt",
    ext: "fork/recovery must read selected durable compaction boundary; arbitrary plugin snapshot/fork state matching remains W1/W4",
    request: "summary forwards original model execution; exact persisted attribution across compaction-to-next-request is incomplete",
    keys: { MAN: ["compactionPort"], CALL: ["compaction", "compactionScope"], LIFE: ["modelErrors"], PERSIST: ["compactionReceipt"], REQUEST: ["compactionScope", "provenance"], PROJECTION: ["compaction"], CONF: ["compactionPort", "compactionReceipt"], RUNTIME: ["compactionReceipt", "compaction"], EXT: ["compactionReceipt"] },
    defect: [], owner: "W2 compaction; W1 save owner; W4 host generation/close", gaps: ["W2-COORD-05", "W2-COORD-08"],
  },
  memory: {
    sources: ["src/context/memory/createEdgeClawMemoryProviderFromConfig.ts", "src/context/memory/EdgeClawMemoryProvider.ts", "src/context/memory/edgeclaw-memory-core/src/core/storage/sqlite.ts", "src/context/memory/edgeclaw-memory-core/src/core/file-memory.ts", "src/context/memory/edgeclaw-memory-core/src/core/skills/llm-extraction.ts"],
    methods: "retrieve/captureTurn/flush/heartbeat/dream/close; repository get/set/import/clear; manifest selection and root-scoped record read",
    state: "original SQLite/file records, staged dream snapshot, recall cache invalidated on source change, per-session pending recall, bounded diagnostic case/index/dream traces",
    manifest: "package main/types lib reconciled to all30 isolated emits; actual factory uses isolated installed package; shared installation delivery still W1/W6/W7",
    life: "independent maintenance scope and parent abort/cleanup/settlement preserved; stage close idempotent; outer host owns service drain before synchronous close",
    entity: "memory traces remain private diagnostics without unified entity source, cursor or completeness contract; tracking=incomplete",
    persist: "legacy/both/current SQLite state preserved with locked transactional migration, failure rollback and retry; DB/files staged dream is not a proven global crash transaction",
    types: "MemoryModelExecution/operation scope imported domain types; package generated declarations from current source; runtime errors preserve unknown",
    projection: "retrieve returns Context candidate; IDs selected only from offered manifest and read cannot traverse outside declared root",
    runtime: "host delegate retains original identity and preabort zero calls; capture failure cannot undo turn; source recall/maintenance tests do not prove installed delivery",
    ext: "provider/project/session scopes separate; no generic persistent restore/fork position contract for private memory traces",
    request: "delegated recall/maintenance retains parent execution; query/history attribution to exact external model attempt depends host invoker",
    keys: { MAN: ["memoryPackage"], CALL: ["memoryRoot", "memoryManifest", "memory"], LIFE: ["memoryLate", "memoryClose", "memoryMaintenance"], PERSIST: ["memoryMigration", "memoryRollback"], REQUEST: ["memory", "memoryMaintenance"], TYPES: ["memoryPackage"], PROJECTION: ["memoryRoot", "memoryManifest"], MEMORY: ["memoryLate", "memoryMaintenance", "memoryPackage"], CONF: ["memoryPackage", "memoryMigration"], RUNTIME: ["memoryLate", "memoryMaintenance"], EXT: ["memoryMaintenance"] },
    defect: ["W2-MEMORY-01", "W2-MEMORY-02", "W2-MEMORY-03"], owner: "W2 repository/provider; W4 host lifetime; W1/W6/W7 package delivery", gaps: ["W2-COORD-03", "W2-COORD-08"],
  },
  lifecycle: {
    sources: ["src/lifecycle/runtime/LifecycleRuntime.ts", "src/lifecycle/runtime/LifecycleDispatcher.ts", "src/agent/modules/lifecycle/hostLifecycleRuntime.ts"],
    methods: "dispatch/dispose/completeAsyncHook/cancelAsyncHook/collectAsyncHookResponses/removeDeliveredAsyncHookResponses/subscribeHookExecutionEvents",
    state: "wrapper maps effects without business store; original HookRuntime owns active/pending execution; async response collection acknowledges delivery",
    manifest: "LifecycleRuntime structural assembly binds borrowed HookRuntime; host wrapper advertises dispatch methods; complete wire readiness owned W4",
    life: "dispose awaits original hooks; borrowed observer bus preserved; runtime reentry/queued cancellation tested on underlying owner; remote disconnect remains transport-specific",
    entity: "lifecycle invocation metadata preserves original event/span/terminal without treating cancelled/skipped as confirmed; shared observation failure isolated",
    persist: "execution events/pending descriptors volatile; durable effect commit belongs original Context/Session owner",
    types: "Lifecycle payload/effect event map domain-owned; host DTO keeps run/operation/idempotency identity and excludes ambient env",
    projection: "effects/messages are candidates; nested caller and next-callback input isolated by original HookRuntime admission copies",
    runtime: "one original dispatch produces one fact; sink failure does not cause a second terminal or affect decision",
    ext: "prompt/agent evaluator absent means unsupported; no synthetic model fallback or restart completion claim",
    request: "lifecycle Context candidates need original Context commit/source mapping; observations alone are insufficient",
    keys: { CALL: ["hookInput", "lifecycle"], LIFE: ["hookLife", "hookReplacement"], ENTITY: ["lifecycle", "lifecycleSink"], PROJECTION: ["hookInput"], CONF: ["lifecycle", "lifecycleWire"], RUNTIME: ["lifecycleSink"], UNIT: ["pluginUnits", "lifecycle"], EXT: ["hookInput"], WIRE: ["lifecycleWire"] },
    defect: ["W2-HOOK-02"], owner: "W2 lifecycle/hook owner; W4 transport; W1/W6 queries", gaps: ["W2-COORD-08"],
  },
  model: {
    sources: ["src/model/ModelRuntime.ts", "src/model/providers/ModelInvocationProviderRegistry.ts", "src/model/streaming/streamModel.ts", "src/agent/modules/llm/accountingModelInvokerPort.ts", "src/agent/modules/llm/hostModelInvokerPort.ts", "src/storage/invocationStorage.ts"],
    methods: "prepare/stream/complete/materializePreparedRequest/settleInvocation/queryInvocationAccounting/register/replace/unregister/shutdown",
    state: "provider generations/leases, prepared capability identity, per-invocation attempt facts and settlement Promise; assembler/checkpoint/buffers; original audit stage/terminal journal",
    manifest: "registry validates provider capabilities/usage modes; host module negotiates original methods; full selected host/provider manifest remains composition owner",
    life: "new generation published while accepted retired stream drains; unregister stops new work; iterator finally cleanup precedes settlement/release; repeated dispose shared",
    entity: "original invocation/attempt facts via RuntimeObservation; accounting original settlement distinct from model.stats projection; exact query reconstruction incomplete",
    persist: "audit stores actual staged request/terminal; settled accounting original owner; observation or audit success cannot manufacture Transcript receipt",
    types: "canonical domain request/event and accounting; host wire method/capability explicitly maps; prepared capability rejects cloned/foreign port before dispatch",
    projection: "frozen request snapshots and provider transforms preserve original canonical input; events aggregate only original attempt identity",
    runtime: "cleanup and settlement failures retained in AggregateError with primary cause; proven-unsent retry only, unknown send never blindly repeats",
    ext: "replacement only new scope; caller/parent deadline retained; no persistent lease/iterator restored by history/fork",
    request: "Each attempt now records native canonical/config field edges, final extraBody override and removed config/input paths against the same actual body/audit. W1 must validate nativeEncoding rather than trusting flags. Google evidence stops at SDK parameters; real wire and remote media remain explicit gaps.",
    keys: { MAN: ["modelCapability", "modelMissing"], CALL: ["modelErrors", "native"], LIFE: ["model", "modelDrain"], PERSIST: ["modelRequest"], REQUEST: ["modelRequest", "modelRetry", "provenance"], TYPES: ["modelCapability"], PROJECTION: ["modelRequest"], MEMORY: ["memory", "memoryMaintenance"], CONF: ["native", "modelWire", "provenance"], RUNTIME: ["modelErrors", "modelDrain"], EXT: ["model"], WIRE: ["modelWire", "modelCapability"] },
    defect: [], owner: "W2 native model; W1 audit/query; W4/W6 host/wire", gaps: ["W2-COORD-05", "W2-COORD-06", "W2-COORD-08"],
  },
  router: {
    sources: ["src/router/RouterRuntime.ts", "src/router/session/SessionRouterStore.ts", "src/router/health/RouterProviderHealthPort.ts", "src/agent/modules/llm/routerModelInvokerAdapter.ts"],
    methods: "decide/execute/stream/materializeRequest/invalidateSticky/observeUsage/observeModelAttempt/shutdown",
    state: "session-role tuple sticky LRU/TTL, generation health, route/judge transient state and accepted operation drain set; injected session state borrowed",
    manifest: "createRouterRuntime explicit dependency injection; no complete provider/version/alternative assembly record at router construction",
    life: "stop new admission, await consumed stream finally and accepted decisions, attempt all owned cleanup, aggregate failures/shared dispose; Gateway generations release separately",
    entity: "routing facts and usage observer reuse original attempt identity; no independent router durable query/history authority",
    persist: "sticky/health/cache volatile; actual invocation audit/settlement and stats journal owned corresponding existing modules",
    types: "RouterDecision/RequestMaterializer/Health ports domain-owned; explicit model rejection permits fallback, ambiguous server/network result remains unknown",
    projection: "materializer clones request and selected generation; generation replacement rejected before/after prepare and first consumption",
    runtime: "fallback not allowed after content/usage/unknown; accounting during accepted drain stays available; borrowed session state never cleared",
    ext: "runtime replacement stops new provider scope and drains old; cross-sidecar control remains W4",
    request: "router retains prepared generation and request snapshot; source attribution after opaque route transform remains unavailable",
    keys: { CALL: ["router", "routerErrors"], LIFE: ["routerDrain", "routerErrors", "routerNative"], REQUEST: ["router", "provenance"], PROJECTION: ["router", "routerKeys"], CONF: ["routerNative", "routerDrain"], RUNTIME: ["routerDrain", "routerErrors"], EXT: ["routerNative"] },
    defect: ["W2-ROUTER-01", "W2-ROUTER-02"], owner: "W2 Router; W4/W6 host generation", gaps: ["W2-COORD-05", "W2-COORD-08"],
  },
  "model-stats": {
    sources: ["src/router/stats/TokenStatsCollector.ts", "src/router/stats/ModelStatsEntitySource.ts", "src/router/usage/RouterUsageObserver.ts"],
    methods: "observe/flush/clear/dispose/snapshot/hourlySnapshots/sessionSnapshot/recent/readEntityJournal/ModelStatsEntitySource.read",
    state: "original stats.jsonl, hourly72/session200/recent500->250 aggregates, retention journal and source/cursor generation; session usage cache is projection",
    manifest: "Router injects one collector/observer/sink per original host scope; no complete runtime assembly record emitted by collector",
    life: "collector append synchronous/flush await; Router cleanup stops/drains usage before dispose; journal lock ownership explicit across processes",
    entity: "ModelStatsEntitySource reads original journal with project/session/entity/cursor binding and explicit incomplete operation/trace mapping",
    persist: "legacy migration/exclusive publish, failed append excludes live totals, retention failure preserves journal and retry, cold rebuild source unchanged",
    types: "RouterStatsRecord carries provider/estimated/unknown usage/cost provenance; entity source does not synthesize absent operation IDs",
    projection: "hourly/session/recent are deep copies; live query mutation cannot alter owner projection or persisted journal",
    runtime: "stats failure leaves original model settlement fact; unknown usage/cost counts separate known subtotal",
    ext: "clear/retention/restart invalidate cursor, consumers must not replay provider requests to repair stats",
    request: "stats carries attempts but is not request body/canonical reconstruction source",
    keys: { CALL: ["stats", "statsAppend"], LIFE: ["routerDrain"], ENTITY: ["statsPages", "statsUnavailable", "shared"], PERSIST: ["statsPersistence", "statsAppend"], TYPES: ["statsUnavailable"], PROJECTION: ["stats"], CONF: ["statsPages", "shared"], RUNTIME: ["statsAppend"], EXT: ["statsPages"] },
    defect: ["W2-STATS-01"], owner: "W2 collector/observer; W1/W6 query consumer", gaps: ["W2-COORD-08"],
  },
  budget: {
    sources: ["src/context/budget/TokenAccountingRuntime.ts", "src/context/budget/TokenBudgetManager.ts", "src/context/budget/ToolResultBudget.ts", "src/agent/modules/budget/hostModelBudgetPort.ts"],
    methods: "countRequestInput/evaluateRequestBudget/estimateRequest/applyToMessage/applyToSupplementalMessage/hydrateReferences",
    state: "provider count LRU256, route calibration and managed tool-result tuple references; original spillPort writes each artifact once",
    manifest: "host binds existing count/budget owner; provider count optional with declared calibration/local fallback; no standalone assembly capability record",
    life: "pure estimates have no handles; count deadline/listeners cleared by original operation; file calls one-shot; outer host close owned W4",
    entity: "budget snapshot is derived estimate; no durable budget entity/history source advertised, tracking=incomplete",
    persist: "estimate/cache non-durable; spill references durable artifacts via original writer, no atomic Transcript+artifact commit receipt",
    types: "Budget snapshot provenance exact/provider versus estimated; host DTO imports original Canonical request; identity tuple encoding lossless",
    projection: "local additive categories do not fake provider precision; calibration route matched and correction clamped; spill preview retains original call tuple",
    runtime: "provider-count failure falls back explicitly; pure query never dispatches model POST; repeat same tool tuple deduplicates artifact",
    ext: "hydrateReferences restores artifact projection from original blocks; file checkpoint/history/fork authority stays W3/W1",
    request: "count request is a separate explicit HTTP operation; estimates do not prove exact model request reconstruction",
    keys: { CALL: ["budget", "spill"], LIFE: ["budgetFailure"], PERSIST: ["spill", "spillTuple"], REQUEST: ["budget"], TYPES: ["spillTuple"], PROJECTION: ["budget", "spill"], CONF: ["budget", "spillTuple"], RUNTIME: ["budgetFailure", "spillTuple"], EXT: ["spillTuple"] },
    defect: ["W2-BUDGET-01"], owner: "W2 estimate/spill owner; W3 artifact/checkpoint; W4 host", gaps: ["W2-COORD-08"],
  },
  hooks: {
    sources: ["src/extension/hooks/execution/HookRuntime.ts", "src/extension/hooks/execution/AsyncHookRegistry.ts", "src/extension/hooks/execution/CallbackHookExecutor.ts", "src/extension/hooks/events/HookExecutionEventBus.ts"],
    methods: "run/dispose/register/unregister/execute/complete/cancel/list/describe/collectResponses/removeDelivered/subscribe",
    state: "serial tail/once set/in-flight operations, callback registration generations, pending async completion and delivery state; observation bus borrowed when injected",
    manifest: "hook type selects existing executor; persistent callback config rejected; prompt/agent evaluator missing returns unsupported rather than hidden model",
    life: "reentry rejected; stop admission, queued cancellation, active callback drain and late async declaration before disposal; admitted id survives caller mutation and replacement preserves new registration",
    entity: "hook execution facts through shared lifecycle observation; pending async registry is volatile command/delivery state, not durable history",
    persist: "async completions process-local only; no restart recovery contract; collectResponses marks delivered and cannot be called a pure history query",
    types: "HookInput/Output DTOs deep copied at admission/per-callback and completion/query output; execution identity separately copied/frozen",
    projection: "list/collect responses return deep copies; only complete/cancel commands may publish completion, caller/query mutations isolated",
    runtime: "serial decisive block short circuits, nonblocking errors continue, cancellation awaits active work, no duplicate completion after delivery/disposal",
    ext: "registration scope/generation and borrowed event bus release preserved; actual external HTTP/agent evaluator remains unavailable profile",
    request: "hook additional context is a candidate to original Context owner; exact attribution requires request source contract",
    keys: { CALL: ["hook", "hookInput", "hookReentry", "hookAdmittedActive", "hookAdmittedDispose"], LIFE: ["hookLife", "hookReplacement", "hookAdmittedGeneration", "hookSameObject"], TYPES: ["hook", "hookInput"], ACTIVATION: ["hookReplacement"], PROJECTION: ["hook", "hookQueryOwnership"], CONF: ["hookInput", "hookLife"], RUNTIME: ["hook", "hookLife", "hookAdmittedActive", "hookAdmittedDispose"], UNIT: ["hookLife"], EXT: ["hookReplacement", "hookReentry", "hookAdmittedGeneration"] },
    defect: ["W2-HOOK-01", "W2-HOOK-02"], owner: "W2 hook/lifecycle owner; W4 host; W1/W6 query", gaps: ["W2-COORD-08"],
  },
};

const topicField = { MAN: "manifest", CALL: "methods", LIFE: "life", ENTITY: "entity", PERSIST: "persist", REQUEST: "request", TYPES: "types", ACTIVATION: "manifest", PROJECTION: "projection", MEMORY: "runtime", CONF: "runtime", RUNTIME: "runtime", UNIT: "life", LOOPAPI: "runtime", EXT: "ext" };
const uniFields = { "UNI-01": "methods", "UNI-02": "entity", "UNI-03": "persist", "UNI-04": "manifest", "UNI-05": "state", "UNI-06": "projection", "UNI-07": "state", "UNI-08": "entity" };
const uniTopics = { "UNI-01": "CALL", "UNI-02": "ENTITY", "UNI-03": "PERSIST", "UNI-04": "MAN", "UNI-05": "CALL", "UNI-06": "PROJECTION", "UNI-07": "PROJECTION", "UNI-08": "ENTITY" };

// A lifecycle topic match does not establish every lifecycle scene.
const lifecycleScenes = {
  context: { "startup-missing": ["manifestMissing"] },
  memory: { unload: ["memoryClose"] },
  lifecycle: { unload: ["hookLife"], replace: ["hookReplacement"] },
  model: { unload: ["modelDrain"], replace: ["model"] },
  router: { unload: ["routerDrain", "routerErrors"] },
  hooks: { unload: ["hookLife"], replace: ["hookReplacement"] },
};

function remaining(moduleId, clause, m) {
  if (["REQUEST", "RUNTIME", "CONF"].includes(clause) && ["context-state", "context", "compaction", "model", "router"].includes(moduleId)) return { classification: "FIX_THEN_TEST", result: "NATIVE_PRODUCER_EVIDENCE_READY_CROSS_OWNER_CHAIN_PENDING", obligation: m.request + "; complete W4 builder/preparation boundary consumption and W1 original-source query validation under existing contract; new shared schema only if separately allocated", owner: "W4 builder/preparation; W1 query; W2 native producer", coordination: ["W2-COORD-05", "W2-COORD-12"] };
  if (clause === "MAN" || clause === "UNI-04") return { classification: "CONTRACT_DECISION", result: "STRUCTURAL_OR_PARTIAL_ASSEMBLY_ONLY", obligation: m.manifest + "; complete production scope, dependency graph/capability/version selection and rollback at composition root", owner: m.owner, coordination: m.gaps };
  if (clause === "ENTITY" || ["UNI-02", "UNI-06", "UNI-08"].includes(clause)) return { classification: "CONTRACT_DECISION", result: ["context-state", "model-stats", "lifecycle"].includes(moduleId) ? "LIMITED_PROCESS_LOCAL_OR_DURABLE_SOURCE_PROFILE" : "TRACKING_INCOMPLETE", obligation: m.entity + "; full restart/cross-process retention and SDK/CLI query scope requires selected original source contract", owner: m.owner, coordination: ["W2-COORD-08"] };
  if (clause === "WIRE" || clause === "TYPES") return { classification: "CONTRACT_DECISION", result: "LOCAL_DOMAIN_MAPPING_ONLY", obligation: "Run negotiated old/new-peer hello/capability/version, close/ack/resume and unknown-enum tests against actual W4/W6 selected transport; domain types alone do not prove wire", owner: "W4 transport; W6 Gateway/SDK", coordination: m.gaps };
  if (clause === "EXT" || clause === "ACTIVATION" || clause === "LOOPAPI") return { classification: "CONTRACT_DECISION", result: "LOCAL_BINDING_ONLY", obligation: m.ext + "; select restore-required/optional state, history boundary and activation receipt compatibility before adding public fields", owner: m.owner, coordination: m.gaps };
  if (clause === "PERSIST" || clause === "UNI-03") return { classification: "CONTRACT_DECISION", result: "OWNER_BOUNDARY_PROVED_LIMITED_PROFILE", obligation: m.persist + "; selected durable format/version, future-version rejection and cross-owner crash boundary must be declared by persistence owner", owner: m.owner, coordination: m.gaps };
  if (clause === "LIFE") return { classification: "CONTRACT_DECISION", result: "LOCAL_OWNER_LIFECYCLE_ONLY", obligation: m.life + "; separately installed sidecar disconnect/unload/replacement must use original transport/generation owner and confirmed drain", owner: m.owner, coordination: m.gaps };
  if (clause === "MEMORY" && ["memory", "context"].includes(moduleId)) return { classification: "ENV_BLOCKED", result: "ISOLATED_PACKAGE_ONLY", obligation: "Shared node_modules must not be modified in this wave; delivery owner must refresh the installed file dependency and repeat actual factory/scope tests in delivered candidate", owner: "W1/W6/W7 delivery", coordination: ["W2-COORD-03"] };
  return { classification: "EXISTING_EVIDENCE", result: "SCOPED_REVIEW_ONLY", obligation: "Independent review of the listed exact methods/state/assertions; no claim about all permutations or all installed profiles", owner: "W1 independent reviewer", coordination: [] };
}

const evidenceCatalog = Object.fromEntries(Object.keys(selectors).map(key => [key, evidence(key)]));
const environmentMapping = {};
const mapEnvironment = (ids, keys) => { for (const id of ids) environmentMapping[id] = [...(environmentMapping[id] ?? []), ...keys]; };
mapEnvironment(["model/CALL", "model/LIFE", "model/CONF", "model/RUNTIME", "router/CALL", "router/CONF", "router/RUNTIME", "model-stats/PERSIST", "model-stats/CONF"], ["environmentProvider"]);
mapEnvironment(["router/LIFE", "router/CONF"], ["linuxRouterErrors", "linuxRouterDrain"]);
mapEnvironment(["router/CALL", "router/RUNTIME"], ["linuxRouterTuple"]);
mapEnvironment(["hooks/LIFE", "hooks/CONF"], ["linuxHookIdentity"]);
mapEnvironment(["memory/PERSIST", "memory/CONF"], ["linuxMemoryMigration", "linuxMemoryRollback"]);
mapEnvironment(["memory/CALL", "memory/RUNTIME"], ["linuxMemoryRoot", "linuxMemorySelector"]);
mapEnvironment(["context/CALL", "context/CONF"], ["linuxSpillTuple"]);
const clauses = scope.clause_ids.map(id => {
  const [moduleId, clause] = id.split("/");
  const m = modules[moduleId];
  const previous = matrix.find(row => row.id === id);
  if (!m || !previous) throw new Error(id);
  const topic = uniTopics[clause] ?? clause;
  let keys = m.keys[topic] ?? [];
  if (["REQUEST", "CONF", "RUNTIME"].includes(clause) && moduleId === "context") keys = [...keys, "nativeContextProvenance"];
  if (["REQUEST", "CONF", "RUNTIME"].includes(clause) && moduleId === "model") keys = [...keys, "nativeEncoderProvenance", "encoderJsonPresence", "encoderLoopPresence"];
  if (clause === "UNI-08" && !["context-state", "model-stats"].includes(moduleId)) keys = [];
  const field = topicField[clause] ?? uniFields[clause];
  const subrequirements = [];
  if (clause === "CODE") {
    subrequirements.push({ id: `${id}#implementation`, classification: "EXISTING_EVIDENCE", method_state: m.methods,
      requirement: "Review scoped TypeScript changes for existing ownership/style, no unrelated edits and no new duplicate mechanism", source_paths: m.sources,
      assertion: "Source diff and initial file copies; strict05 prior helper closure and provenance-strict03 current Context/encoder focused closure", evidence: ["strict05", "provenance-strict03"], result: "FOCUSED_STRICT_PASS_RECORDED_CANDIDATES", remaining_obligation: "Independent code review; not a whole-repository style certification or later shared-candidate acceptance", followup_owner: "W1" });
  } else {
    subrequirements.push({ id: `${id}#owner-contract`, classification: "EXISTING_EVIDENCE", method_state: m.methods,
      requirement: m[field] ?? m.runtime, source_paths: m.sources,
      assertion: "Owner/method/state contract from original full-text coverage, updated by explicit repair diff; source existence alone does not establish behavior",
      evidence: ["docs/plan/nonfrontend-conformance/W2/coverage.jsonl", "mechanisms.jsonl", "changes.jsonl"], result: "SOURCE_CONTRACT_REVIEWED", remaining_obligation: "Independent reviewer verify stated ownership and selected binding", followup_owner: "W1" });
    if (keys.length) subrequirements.push({ id: `${id}#behavior`, classification: m.defect.length && ["CALL", "TYPES", "PROJECTION", "PERSIST", "CONF", "RUNTIME", "UNI-03", "UNI-05", "UNI-06", "UNI-07"].includes(clause) ? "FIX_THEN_TEST" : "LOCAL_TEST",
      method_state: m[field] ?? m.methods, requirement: "Only the selected assertion behavior under original owner and stated profile",
      source_paths: m.sources, assertion: keys.map(key => ({ evidence_id: key, tests: evidenceCatalog[key].tests })), evidence: keys,
      result: keys.some(key => evidenceCatalog[key].relative_import_closure_changed_since_run.length) ? "SELECTED_ASSERTIONS_PASS_RECORDED_CANDIDATE_ONLY" : "SELECTED_ASSERTIONS_PASS",
      remaining_obligation: "Use the exact candidate/run and changed-closure limits in evidence.jsonl; a mixed run's selected PASS is not its entire file PASS; later source drift does not inherit PASS", followup_owner: "W1 independent reviewer" });
    const rem = remaining(moduleId, clause, m);
    subrequirements.push({ id: `${id}#remaining-profile`, classification: rem.classification, method_state: m.state,
      requirement: rem.obligation, source_paths: m.sources, assertion: "No broader PASS or external profile inferred from source/local tests", evidence: rem.coordination,
      result: rem.result, remaining_obligation: rem.obligation, followup_owner: rem.owner });
    if (clause === "EXT") subrequirements.push({ id: `${id}#ui`, classification: "NOT_APPLICABLE_WITH_REASON", method_state: "renderer/UI", requirement: "UI presentation excluded from nonfrontend scope", source_paths: [], assertion: "W2 allocated backend EXT/IN/STATE/SESSION/RESOURCE only", evidence: [previous.authority], result: "OUT_OF_SCOPE", remaining_obligation: "UI acceptance belongs separate frontend scope", followup_owner: "scope coordinator" });
    if (clause === "LIFE") {
      for (const [scene, obligation] of [
        ["startup-missing", `Required dependencies fail before ready; optional absence uses declared base behavior: ${m.manifest}`],
        ["runtime-disconnect", `Accepted operation retains original identity, unknown effect and cleanup owner: ${m.runtime}`],
        ["unload", `Stop new admission, await accepted child work, preserve cleanup failures: ${m.life}`],
        ["replace", `Only new scope selects replacement; original generation/borrowed resources retained: ${m.life}`],
      ]) {
        const sceneKeys = lifecycleScenes[moduleId]?.[scene] ?? [];
        subrequirements.push({ id: `${id}#${scene}`, classification: sceneKeys.length ? "LOCAL_TEST" : "CONTRACT_DECISION", method_state: m.methods,
          requirement: obligation, source_paths: m.sources,
          assertion: sceneKeys.length ? sceneKeys.map(key => ({ evidence_id: key, tests: evidenceCatalog[key].tests })) : "No direct evidence for this scene; other lifecycle tests do not establish it",
          evidence: sceneKeys.length ? sceneKeys : m.gaps,
          result: sceneKeys.length ? "NAMED_LOCAL_SCENE_ONLY_HOST_PROFILE_PENDING" : "SELECTED_HOST_SCENE_CONTRACT_PENDING",
          remaining_obligation: `Verify ${scene} at the selected production host/sidecar scope with its original owner; named local assertions cover only their explicit profiles. ${m.life}`,
          followup_owner: m.owner });
      }
    }
    if (clause === "WIRE") {
      for (const feature of ["hello-capabilities-version", "run-operation-request-attempt-identity", "stream-close-ack-resume", "observation-versus-commit-receipt"]) {
        subrequirements.push({ id: `${id}#${feature}`, classification: "CONTRACT_DECISION", method_state: m.methods,
          requirement: `${feature}: ${m.types}`, source_paths: m.sources, assertion: "Domain-local port tests are listed above; actual transport must preserve original capability and completion meaning", evidence: keys,
          result: "TRANSPORT_OWNER_HANDOFF", remaining_obligation: `W4/W6 map and verify ${feature} with negotiated selected peers`, followup_owner: "W4/W6" });
      }
    }
  }
  if (environmentMapping[id]) subrequirements.push({ id: `${id}#environment-20261023`, classification: "LOCAL_TEST",
    method_state: m.methods, requirement: "Only named authorized provider/Linux selected assertions", source_paths: m.sources,
    assertion: environmentMapping[id].map(key => ({ evidence_id: key, tests: evidenceCatalog[key].tests })), evidence: environmentMapping[id],
    result: "SELECTED_ENVIRONMENT_ASSERTIONS_PASS_RECORDED_CANDIDATE_ONLY",
    remaining_obligation: "W1 independent review; no whole-clause, full Linux product, installed-package or other-provider acceptance. Remote provider computation termination unverified.",
    followup_owner: "W1 independent reviewer; original cross-owner obligations retained" });
  return { id, module_id: moduleId, clause, title: previous.title, authority: previous.authority, requirement: previous.requirement,
    status: "AUTHOR_EVIDENCE_READY_PENDING_REVIEW", whole_clause_pass: false, implementation_profile: "macOS Node22; native or explicit in-process/isolated package profile only",
    environment_profiles: { continuation: "continuation-environment.md", selected_evidence: environmentMapping[id] ?? [],
      linux: environmentMapping[id]?.some(key => key.startsWith("linux")) ? "NAMED_SOURCE_PROFILE_ONLY" : "NO_NEW_LINUX_EVIDENCE",
      windows: "USER_EXCLUDED_NOT_TESTED; original clause retained; neither PASS nor protocol-N/A" },
    subrequirements, independent_review: "PENDING_W1", original_matrix: "../matrix.jsonl", defects: m.defect };
});
writeRows("clauses.jsonl", clauses);
writeRows("evidence.jsonl", Object.values(evidenceCatalog));
writeRows("mechanisms.jsonl", Object.entries(modules).map(([moduleId, m]) => ({ module_id: moduleId, owner: ledger[moduleId].owner, methods: m.methods,
  state: m.state, write_authority: ledger[moduleId].writes, original_sink: ledger[moduleId].sink, original_assembly: ledger[moduleId].assembly,
  current_assembly: m.manifest, query_projection: m.projection, lifecycle: m.life, persistence: m.persist, tracking: m.entity,
  source_paths: m.sources, original_local_state_inventory: ledger[moduleId].localState, cross_owner_obligations: m.gaps, followup_owner: m.owner })));

const intentions = [
  ["src/extension/hooks/execution/AsyncHookRegistry.ts", ["W2-HOOK-01", "W1-REVIEW-W2-HOOK-03"], "Deep isolate DTOs and capture admitted id for handle active/dispose; preserve replacement generation identity and original errors"],
  ["src/extension/hooks/execution/CallbackHookExecutor.ts", ["W2-HOOK-02"], "Per-callback deep copied supported input DTO"],
  ["src/extension/hooks/execution/HookRuntime.ts", ["W2-HOOK-02"], "Snapshot hook input at queued admission"],
  ["src/agent/loop/plugins/LoopPluginRuntime.ts", ["W2-PLUGIN-01", "W4-C21"], "Validate stage/effect allowlist and use original shared Tool validator at plugin result reception; preserve lifecycle/permission/identity guards"],
  ["src/router/RouterRuntime.ts", ["W2-ROUTER-01"], "Stop admission, drain accepted operations, share shutdown and attempt every cleanup retaining errors"],
  ["src/router/session/SessionRouterStore.ts", ["W2-ROUTER-02"], "Unambiguous session-role JSON tuple identity"],
  ["src/router/stats/TokenStatsCollector.ts", ["W2-STATS-01"], "Deep copy compatibility query projections"],
  ["src/context/budget/ToolResultBudget.ts", ["W2-BUDGET-01"], "Lossless tuple artifact/map key without lossy sanitizer"],
  ["src/context/memory/edgeclaw-memory-core/src/core/storage/sqlite.ts", ["W2-MEMORY-02"], "Schema chosen under BEGIN IMMEDIATE; transactional migration rollback and constructor cleanup"],
  ["src/context/memory/edgeclaw-memory-core/src/core/file-memory.ts", ["W2-MEMORY-03"], "Normalize root containment; reject absolute/parent escape, accept valid dotted directory"],
  ["src/context/memory/edgeclaw-memory-core/src/core/skills/llm-extraction.ts", ["W2-MEMORY-03"], "Intersect model-selected IDs with actually offered manifest"],
  ["src/agent/loop/plugins/builtin/hostAdapters.ts", ["W3-F01-cross-owner"], "Remove ordinary-data permission control; trusted original-result one-shot boundary helper for W4"],
  ["tests/context/tool-result-spill-port.spec.ts", ["W2-BUDGET-01"], "Fixture expects reversible tuple filenames retaining body/alias assertions"],
  ...["router-fallback-policy", "router-provider-health-generation", "router-provider-health-port"].map(name => [`tests/router/${name}.spec.ts`, ["fixture-contract"], "Explicit model_not_found/404 rejection permits fallback; retain route/generation assertions"]),
  ["tests/router/router-token-meter.spec.ts", ["fixture-contract"], "Unknown provider usage remains unknown; local estimate still checked"],
  ["tests/router/tokenSaver.spec.ts", ["fixture-types"], "Narrow complete-only legacy judge fixture instead of invalid broad ModelRuntime cast; all assertions retained"],
  ["tests/router/C-phase1-prepare-catch.spec.ts", ["fixture-contract"], "Failed original telemetry disposer retains draining ownership; preserve sole original error and structured log assertions"],
  ["src/context/ContextRuntime.ts", ["W2-COORD-12"], "Internal native original-result companion evidence; no serialized Port/schema change"],
  ["src/context/DefaultContextRuntime.ts", ["W2-COORD-12"], "Full serializable preparation boundaries and original producer snapshots; opaque attribution and optional snapshot failure explicit"],
  ["src/agent/modules/context/durableContextRuntime.ts", ["W2-COORD-12"], "Preserve native evidence through admission-step/materialization projection"],
  ["src/model/streaming/streamModel.ts", ["W2-COORD-12", "W1-COORD-10"], "Per-attempt canonical/config mapping uses persisted JSON presence/omission at same audit/send body boundary; final extraBody override and Google SDK wire gap retained"],
  ["tests/model/streaming/C-phase2-provider-transform.spec.ts", ["W2-COORD-12"], "Keep unavailable remote-media assertion while native encoder mapping becomes available for query validation"],
  ["tests/model/streaming/C-phase1-stream-lifecycle.spec.ts", ["fixture-contract"], "Pre-send staged cancellation has one aborted audit terminal and zero sends/accounting"],
  ["tests/model/streaming/invocationStageBarrier.spec.ts", ["fixture-contract"], "Proven-unsent retry, incomplete no replay, structured error logging preserves business outcome"],
];
const changes = [];
for (const [file, defects, intention] of intentions) {
  if (!scope.write_existing_files.includes(file)) throw new Error(`Unauthorized ${file}`);
  const before = path.join(base, "initial/files", file);
  if (!fs.existsSync(before)) throw new Error(`Missing initial ${file}`);
  if (!fs.readFileSync(before).equals(fs.readFileSync(file))) changes.push({ file, defects, intention, kind: "authored_existing", before, after: path.join(root, file) });
}
for (const file of scope.write_existing_files.filter(file => file.includes("/edgeclaw-memory-core/lib/"))) {
  const before = path.join(base, "initial/files", file);
  if (!fs.readFileSync(before).equals(fs.readFileSync(file))) changes.push({ file, defects: ["W2-MEMORY-01"], intention: "Reproducible isolated vendor-build03 tsc output; tracked owned generated package", kind: "generated", before, generated_mapping: path.join(base, "isolated-package03-generated-mapping.json") });
}
for (const name of fs.readdirSync("tests/nonfrontend-conformance").filter(name => name.startsWith("W2-remediation-") || name.startsWith("W2-review-"))) changes.push({ file: `tests/nonfrontend-conformance/${name}`, defects: ["W2-local-evidence"], intention: "Owned local regression, candidate/receipt isolation or explicit report assembly", kind: "new_test_or_tool" });
for (const file of ["status.md", "changes.jsonl", "defects.jsonl", "clauses.jsonl", "evidence.jsonl", "mechanisms.jsonl", "runs.jsonl", "coordination-requests.jsonl", "validation.json", "handoff.md"]) changes.push({ file: `${report}/${file}`, defects: [], intention: "W2 author evidence and explicit remaining obligations; original audit artifacts preserved", kind: "remediation_report" });
for (const file of ["continuation-environment.md", "continuation-0033.md", "continuation-0103.md", "continuation-0133.md", "continuation-0203.md", "continuation-0233.md", "continuation-0303.md", "continuation-0333.md", "review-findings.jsonl", "W6-installed-memory-evidence.json",
  ...fs.readdirSync(`${report}/reviews/W3`, { recursive: true }).filter(file => fs.statSync(`${report}/reviews/W3/${file}`).isFile()).map(file => `reviews/W3/${file}`)]) {
  changes.push({ file: `${report}/${file}`, defects: [], intention: "00:33 continuation producer/foreign-profile evidence and read-only independent W3 review", kind: "remediation_report" });
}
writeRows("changes.jsonl", changes);
const originalDefects = jsonl("docs/plan/nonfrontend-conformance/consolidated/defects.jsonl").filter(row => scope.defect_ids.includes(row.id));
const repairs = {
  "W2-HOOK-01": ["hook", "Query/admission/completion/output deep ownership", "Process-local pending state; no restart recovery promise"],
  "W2-HOOK-02": ["hookInput", "Admission and per-handler DTO clone including native lifecycle", "Supported serializable hookInput contract; execution identity independently preserved"],
  "W2-PLUGIN-01": ["pluginEffectGenerator", "External action/generator stage allowlist enforced", "Earlier yielded valid effects remain if later generator yield invalid; no generator transaction promised"],
  "W2-ROUTER-01": ["routerErrors", "Cleanup-all aggregate failures plus admission/drain/shared shutdown", "Noncooperative accepted stream can keep shutdown pending; original consumer owns closure"],
  "W2-ROUTER-02": ["routerKeys", "Session-role tuple JSON encoding", "State remains bounded volatile cache, no durable migration"],
  "W2-STATS-01": ["stats", "Deep-copy hourly/session/recent query output", "Journal/retention remains original owner; no universal immutable stats API claim"],
  "W2-BUDGET-01": ["spillTuple", "Base64url JSON turn/call tuple for lookup and file identity", "Existing persisted references retain their embedded paths; new naming is longer for long IDs"],
  "W2-MEMORY-01": ["memoryPackage", "All30 isolated emits -> tracked lib -> fresh isolated installed factory", "Shared installed dependency not refreshed; delivery coordination W2-COORD-03 mandatory"],
  "W2-MEMORY-02": ["memoryRollback", "Locked schema inspection, legacy/both/current transaction and rollback/close", "Real user database migration not run; only disposable fixture schemas"],
  "W2-MEMORY-03": ["memoryRoot", "Root normalized containment and offered-ID intersection", "Scope is demonstrated relative/absolute read path; no symlink/delete/external exploit claim"],
};
writeRows("defects.jsonl", originalDefects.map(row => {
  const [key, repair, risk] = repairs[row.id];
  return { id: row.id, original: row.source_ref, before_evidence: row.evidence_ids, status: "FIXED_PENDING_REVIEW", repair,
    after_evidence: key, after_run: evidenceCatalog[key].run, related_validation: row.id === "W2-ROUTER-01" ? ["routerDrain", "routerNative"] : row.id === "W2-MEMORY-02" ? ["memoryMigration"] : row.id === "W2-MEMORY-03" ? ["memoryManifest"] : [],
    risk, delivery_complete: row.id !== "W2-MEMORY-01", independent_review: "PENDING_W1", source_changes: changes.filter(change => change.defects.includes(row.id)).map(change => change.file) };
}));
console.log(JSON.stringify({ clauses: clauses.length, subrequirements: clauses.reduce((sum, row) => sum + row.subrequirements.length, 0), defects: originalDefects.length, evidence: Object.keys(evidenceCatalog).length, changes: changes.length, whole_clause_pass: 0 }));
