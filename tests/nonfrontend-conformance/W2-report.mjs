import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { execFileSync } from "node:child_process";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
const out = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2";
const docs = "docs/plan/nonfrontend-conformance/W2";
if (process.cwd() !== root) throw new Error("W2 requires its fixed worktree");
const read = file => fs.readFileSync(file, "utf8");
const jsonl = file => read(file).trim().split("\n").filter(Boolean).map(JSON.parse);
const writeRows = (name, rows) => fs.writeFileSync(path.join(docs, name), rows.map(row => JSON.stringify(row)).join("\n") + "\n");
const scope = JSON.parse(read(path.join(docs, "scope.json")));
const ledger = JSON.parse(read(path.join(docs, "module-ledger.json")));
const reading = JSON.parse(read(path.join(docs, "read-ledger.json")));
for (const name of fs.readdirSync(docs).filter(name => /^read-supplement\d+\.json$/.test(name)).sort()) {
  const supplement = JSON.parse(read(path.join(docs, name)));
  for (const [file, receipt] of Object.entries(supplement.files)) {
    reading.files[file] = { extent: "FULL_TEXT_READ_BOUNDARY_REVIEW", ...receipt, receipt: `${docs}/${name}` };
  }
}
const index = jsonl(path.join(out, "structural-index.jsonl"));
const byPath = new Map(index.map(row => [row.path, row]));
const runNames = ["local01", "counterexamples01", "counterexamples02", "package01", "native01", "stats01", "scope01", "migration01", "spill-scope01", "memory-root01"];
const runs = runNames.flatMap(name => jsonl(path.join(out, name, "runs.jsonl"))).map(row => ({
  ...row, kind: "test", authoritative: !row.id.startsWith("W2-counterexamples01-"),
  ...(row.id.startsWith("W2-counterexamples01-") ? { supersededBy: "W2-counterexamples02-1", note: "Initial fixture ran with tsx but failed strict typing; corrected emitStatus fixture was rerun. Excluded from unique totals." } : {}),
}));
const latest = runs.filter(row => row.authoritative);
const testSources = new Map();
function inspectTest(file) {
  if (testSources.has(file)) return testSources.get(file);
  const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
  const imports = [], assertions = [], tests = [];
  const line = node => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  function visit(node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) imports.push({ line: line(node), from: node.moduleSpecifier.text });
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText(source);
      if (/^assert\./.test(name)) assertions.push({ line: line(node), expression: node.getText(source).replace(/\s+/g, " ").slice(0, 220) });
      if (/^(test|it|describe)$/.test(name)) tests.push({ line: line(node), title: node.arguments[0]?.getText(source) });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  const result = { file, imports, assertions, tests };
  testSources.set(file, result);
  return result;
}
function resolveRelative(file, specifier) {
  if (!specifier.startsWith(".")) return undefined;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
  return [base, base.replace(/\.js$/, ".ts"), `${base}.ts`, `${base}/index.ts`].find(candidate => fs.existsSync(candidate));
}
const directTests = new Map();
for (const run of latest) {
  const source = inspectTest(run.file);
  for (const item of source.imports) {
    const target = resolveRelative(run.file, item.from);
    if (!target) continue;
    const evidence = { run: run.id, test: run.file, importLine: item.line, exit: run.exit,
      log: run.log, tests: source.tests, assertionLines: source.assertions.map(item => item.line),
      reachability: run.exit === 0 ? "Selected runtime subtests passed; source assertion inventory is not branch coverage." : "Failed file; inspect individual TAP subtests. Later assertions may not have run." };
    directTests.set(target, [...(directTests.get(target) ?? []), evidence]);
  }
}
fs.writeFileSync(path.join(out, "test-assertion-index.jsonl"), [...testSources.values()].map(row => JSON.stringify(row)).join("\n") + "\n");
const findings = [
  { id: "W2-HOOK-01", priority: "P1", owner: "hooks", paths: ["src/extension/hooks/execution/AsyncHookRegistry.ts"], run: "W2-counterexamples02-1", clauses: ["CALL", "UNI-03", "UNI-06", "UNI-07"] },
  { id: "W2-HOOK-02", priority: "P2", owner: "hooks", shared: ["lifecycle"], paths: ["src/extension/hooks/execution/HookRuntime.ts", "src/extension/hooks/execution/CallbackHookExecutor.ts", "src/lifecycle/runtime/LifecycleRuntime.ts"], run: "W2-counterexamples02-1", clauses: ["CALL"] },
  { id: "W2-PLUGIN-01", priority: "P2", owner: "loop-plugins", paths: ["src/agent/loop/plugins/LoopPluginRuntime.ts", "src/agent/loop/plugins/protocol.ts"], run: "W2-counterexamples02-1", clauses: ["CALL", "TYPES", "LOOPAPI", "UNI-03"] },
  { id: "W2-ROUTER-01", priority: "P2", owner: "router", paths: ["src/router/RouterRuntime.ts"], run: "W2-counterexamples02-1", clauses: ["LIFE"] },
  { id: "W2-MEMORY-01", priority: "P1", owner: "memory", paths: ["src/context/memory/createEdgeClawMemoryProviderFromConfig.ts", "src/context/memory/edgeclaw-memory-core/package.json", "src/context/memory/edgeclaw-memory-core/lib/core/skills/llm-extraction.js", "src/context/memory/edgeclaw-memory-core/lib/service.js", "src/context/memory/edgeclaw-memory-core/lib/core/index.js"], run: "W2-package01-1", clauses: ["MAN", "CALL", "LIFE", "UNI-04", "UNI-08"] },
  { id: "W2-STATS-01", priority: "P2", owner: "model-stats", paths: ["src/router/stats/TokenStatsCollector.ts"], run: "W2-stats01-1", clauses: ["CALL", "PROJECTION", "UNI-03", "UNI-06", "UNI-07"] },
  { id: "W2-ROUTER-02", priority: "P2", owner: "router", paths: ["src/router/session/SessionRouterStore.ts"], run: "W2-scope01-1", clauses: ["UNI-05", "UNI-07"] },
  { id: "W2-MEMORY-02", priority: "P1", owner: "memory", paths: ["src/context/memory/edgeclaw-memory-core/src/core/storage/sqlite.ts"], run: "W2-migration01-1", clauses: ["PERSIST", "CALL"] },
  { id: "W2-BUDGET-01", priority: "P2", owner: "budget", paths: ["src/context/budget/ToolResultBudget.ts"], run: "W2-spill-scope01-1", clauses: ["CALL", "UNI-05", "UNI-07"] },
  { id: "W2-MEMORY-03", priority: "P1", owner: "memory", paths: ["src/context/memory/edgeclaw-memory-core/src/core/file-memory.ts"], run: "W2-memory-root01-1", clauses: ["CALL", "UNI-05", "UNI-07"] },
];
const reviewedExtent = /^(FULL_TEXT_READ_|GENERATED_REVIEWED_SOURCE_AND_)/;
const supportPurpose = {
  ".gitignore": "Embedded package ignore policy; no business writer. Packaging contents not validated by ignore rules alone.",
  "package-lock.json": "Embedded npm dependency resolution metadata; retained unchanged. No fresh install or transitive package correspondence claim.",
  "package.json": "Embedded package name/main/types/exports/scripts; actual runtime lib entry is implicated in W2-MEMORY-01.",
  "tsconfig.base.json": "Embedded compiler shared target/module/strict settings; isolated vendor build passed, not a host package install test.",
  "tsconfig.json": "Embedded compiler source/output selection; output redirected to W2 artifact lib, shared lib unchanged.",
};
const coverage = scope.files.map(item => {
  const row = byPath.get(item.path);
  if (!row) throw new Error(`Missing structural row ${item.path}`);
  const module = ledger[item.primary_owner];
  const ownRun = latest.find(run => run.file === item.path);
  const generated = Boolean(row.generated);
  const live = item.path.startsWith("tests/") && !item.path.endsWith(".spec.ts");
  const support = !item.is_code;
  const barrel = /\/index\.ts$/.test(item.path);
  const actualRead = reading.files[item.path];
  const semanticReviewComplete = Boolean(actualRead && reviewedExtent.test(actualRead.extent));
  const ids = findings.filter(finding => finding.paths.includes(item.path)).map(finding => finding.id);
  let disposition, purpose;
  if (ownRun) {
    disposition = ownRun.exit === 0 ? "EXECUTED_SELECTED_ASSERTIONS_PASS" : "EXECUTED_WITH_FAILURES";
    purpose = `${actualRead?.analysis ?? "No semantic receipt."} ${row.tests.length} source test declarations, ${row.assertions.length} static assert calls; actual TAP counts and individual outcomes in ${ownRun.id}. Source counts include nested/unselected branches and are not executed coverage.`;
  } else if (live) {
    disposition = "BLOCKED_LIVE_PROFILE";
    purpose = `${actualRead?.analysis ?? "No semantic receipt."} Live execution excluded under the authorized no-paid-call profile; no current live result.`;
  } else if (generated) {
    disposition = row.generated.byteEqual ? "GENERATED_OUTPUT_EQUAL" : "GENERATED_OUTPUT_DIFFERENT";
    purpose = `${actualRead?.analysis ?? "No generated review receipt."} Generated counterpart of ${row.generated.emittedFrom}; isolated vendor-build01 output is ${row.generated.byteEqual ? "equal" : "different"}. Source/package reconciliation remains a product outcome.`;
  } else if (support) {
    disposition = "SUPPORT_CONFIGURATION_REVIEW";
    purpose = actualRead?.analysis ?? supportPurpose[path.basename(item.path)] ?? "Embedded package support/configuration; no standalone runtime behavior claim.";
  } else if (barrel) {
    disposition = "EXPORT_ASSEMBLY_REVIEW";
    purpose = `${actualRead?.analysis ?? "No semantic receipt."} Export/import assembly with ${row.imports.length} declarations. Actual installed package correspondence remains separately gated.`;
  } else {
    disposition = semanticReviewComplete ? "FULL_LOCAL_BOUNDARY_REVIEW" : "LOCAL_SEMANTIC_REVIEW_PENDING";
    purpose = actualRead?.analysis ?? `${row.symbols.length} named declarations, ${row.writes.length} assignment sites, ${row.boundaries.length} candidate effect calls indexed. No exact per-file semantic reading receipt retained; module notes are context only, not this file's completed review.`;
    if (!actualRead) disposition = "LOCAL_SEMANTIC_REVIEW_PENDING";
  }
  return { path: item.path, owner: item.primary_owner, category: item.category, inventory_lines: item.line_count,
    actual_lines: row.actualLines, disposition, purpose, findings: ids,
    semantic_review_complete: semanticReviewComplete, actual_read: actualRead ?? null,
    reading_extent: actualRead?.extent ?? (ownRun ? "EXECUTED_AND_STRUCTURALLY_INDEXED; source semantic review not inferred" : generated ? "GENERATED_COUNTERPART_AND_BYTE_COMPARISON" : live ? "ENTRY_ONLY; LIVE_EXECUTION_BLOCKED" : reading.default_for_unlisted_production_files),
    review_limit: actualRead?.remaining ?? "Missing local review receipt; no semantic completion claim.",
    original_owner: module.owner, commands: module.commands, queries: module.queries,
    writes_and_sink: { writes: module.writes, sink: module.sink }, local_state: module.localState,
    structural_evidence: { file: `${out}/structural-index.jsonl`, key: item.path, symbols: row.symbols, assignment_sites: row.writes.map(site => site.line), effect_sites: row.boundaries.map(site => ({ line: site.line, call: site.call })), structural_only: true },
    ...(generated ? { generated: row.generated } : {}), historical: row.historical,
    test_run: ownRun ? { id: ownRun.id, exit: ownRun.exit, log: ownRun.log, summary: ownRun.summary, source_assertion_lines: row.assertions.map(item => item.line), reachability: "Use individual TAP result; no assumption every source assertion ran." } : null,
    direct_import_evidence: directTests.get(item.path) ?? [],
    module_evidence_selectors: module.evidence,
    evidence_limit: "Direct import demonstrates provenance, not assertion of every imported method; module selectors are navigation only. Static effect detection is heuristic, not complete effect discovery.",
    remaining_gap: module.gaps,
  };
});
writeRows("coverage.jsonl", coverage);
const uniText = {
  "UNI-01": module => module.owner,
  "UNI-02": module => module.sink,
  "UNI-03": module => `${module.writes} Commands: ${module.commands}`,
  "UNI-04": module => module.assembly,
  "UNI-05": module => `${module.localState} Assembly identity: ${module.assembly}`,
  "UNI-06": module => module.queries,
  "UNI-07": module => module.localState,
  "UNI-08": module => `${module.review} Actual behavioral evidence must be checked in selected TAP/assertion sources; import and directory coverage do not establish behavior.`,
};
const clauseText = {
  MAN: module => module.assembly, CALL: module => `${module.commands} ${module.queries} ${module.review}`,
  LIFE: module => module.localState, ENTITY: module => `${module.owner} ${module.sink} ${module.queries}`,
  PERSIST: module => `${module.writes} ${module.sink}`, REQUEST: module => `${module.assembly} ${module.review}`,
  TYPES: module => module.assembly, ACTIVATION: module => module.assembly, PROJECTION: module => `${module.sink} ${module.queries}`,
  CONF: module => module.review, RUNTIME: module => `${module.localState} ${module.review}`,
  UNIT: module => module.review, LOOPAPI: module => `${module.commands} ${module.review}`,
  EXT: module => `${module.assembly} ${module.localState}`, WIRE: module => module.assembly,
  MEMORY: module => `${module.assembly} ${module.review}`, CODE: module => "Current focused strict typecheck covers new W2 counterexamples; isolated vendor build passed. No root build/lint or exhaustive style/type review. " + module.gaps,
};
const acceptance = jsonl("docs/plan/module-acceptance-inventory/acceptance.jsonl").filter(item => scope.wave.modules.includes(item.module_id));
const matrix = acceptance.map(item => {
  const module = ledger[item.module_id];
  const failed = findings.filter(finding => (finding.owner === item.module_id || finding.shared?.includes(item.module_id)) && finding.clauses.includes(item.clause));
  const evidenceRuns = latest.filter(run => module.evidence.includes(run.file) || module.evidence.some(evidence => run.id.startsWith(`W2-${evidence}-`)));
  return { id: item.id, module_id: item.module_id, clause: item.clause, title: item.title,
    authority: item.authority, requirement: item.required_inventory,
    status: failed.length ? "FAIL" : "PARTIAL_EVIDENCE", findings: failed.map(finding => finding.id),
    conclusion: module.clauses[item.clause] ?? (uniText[item.clause] ?? clauseText[item.clause])(module),
    mechanism: { owner: module.owner, command: module.commands, query: module.queries, writes: module.writes, sink: module.sink, assembly: module.assembly, localState: module.localState },
    current_evidence_runs: evidenceRuns.map(run => ({ id: run.id, file: run.file, exit: run.exit, log: run.log })),
    assertion_index: `${out}/test-assertion-index.jsonl`,
    evidence_granularity: "Module evidence selectors and source assertions are navigation; check each TAP subtest for actual reached assertions. No whole-clause PASS inherited from green file or AST index.",
    remaining_gap: module.gaps,
    independent_review: "PENDING; no independent reviewer available or signoff invented",
    historical: { original_refs: item.record_refs, currentScopeByteEqualCandidate09: true, passInherited: false, transitiveDependencyCorrespondenceComplete: false },
  };
});
writeRows("matrix.jsonl", matrix);
const supplementary = [
  { id: "W2-typecheck-memory-root", kind: "typecheck", exit: 0,
    command: ["node", "node_modules/typescript/bin/tsc", "--noEmit", "--target", "ES2022", "--module", "NodeNext", "--moduleResolution", "NodeNext", "--strict", "--skipLibCheck", "--esModuleInterop", "--jsx", "react-jsx", "tests/nonfrontend-conformance/W2-memory-root.spec.ts"], cwd: root,
    recordedFrom: "Actual current exec result exit0, empty output.", result: "Root-boundary fixture strictly typechecks; runtime returns sibling fixture record instead of empty result. Later sibling retention assertion not reached." },
  { id: "W2-typecheck-spill-scope", kind: "typecheck", exit: 0,
    command: ["node", "node_modules/typescript/bin/tsc", "--noEmit", "--target", "ES2022", "--module", "NodeNext", "--moduleResolution", "NodeNext", "--strict", "--skipLibCheck", "--esModuleInterop", "--jsx", "react-jsx", "tests/nonfrontend-conformance/W2-tool-result-scope.spec.ts"], cwd: root,
    recordedFrom: "Actual exec session7769 completion exit0, empty output; no fabricated timestamp.", result: "Spill scope counterexample strict typing passes; runtime second record toolCallId is c instead of b-c. Later assertions not reached." },
  { id: "W2-typecheck-migration", kind: "typecheck", exit: 0,
    command: ["node", "node_modules/typescript/bin/tsc", "--noEmit", "--target", "ES2022", "--module", "NodeNext", "--moduleResolution", "NodeNext", "--strict", "--skipLibCheck", "--esModuleInterop", "--jsx", "react-jsx", "tests/nonfrontend-conformance/W2-memory-migration.spec.ts"], cwd: root,
    recordedFrom: "Actual current exec result exit0, empty stdout; no fabricated timestamp.", result: "New legacy migration counterexample strict typing passes; runtime constructor fails with no such column: state_json." },
  { id: "W2-vendor-build01", kind: "isolated_build", exit: 0,
    command: ["node", "node_modules/typescript/bin/tsc", "-p", "src/context/memory/edgeclaw-memory-core/tsconfig.json", "--outDir", `${out}/vendor-build01/lib`, "--incremental", "false"],
    cwd: root, artifact: `${out}/vendor-build01/lib`, recordedFrom: "Actual earlier exec result retained in audit context; no fabricated start/end time or retained stdout file.", result: "30 generated outputs: 12 equal,18 differ from tracked lib; build success does not prove package matches source." },
  { id: "W2-typecheck-initial", kind: "typecheck", exit: 2, commandRecorded: false,
    recordedFrom: "Earlier actual strict check rejected owner fixture emitStatus return type. Exact argv/timestamps not persisted; no reconstruction presented as raw receipt.", result: "Fixture corrected to async emitStatus; superseded by focused check below." },
  { id: "W2-typecheck-final", kind: "typecheck", exit: 0,
    command: ["node", "node_modules/typescript/bin/tsc", "--noEmit", "--target", "ES2022", "--module", "NodeNext", "--moduleResolution", "NodeNext", "--strict", "--skipLibCheck", "--esModuleInterop", "--jsx", "react-jsx", "tests/nonfrontend-conformance/W2-owner-boundaries.spec.ts", "tests/nonfrontend-conformance/W2-memory-package.spec.ts", "tests/nonfrontend-conformance/W2-stats-query.spec.ts", "tests/nonfrontend-conformance/W2-router-scope.spec.ts"],
    cwd: root, recordedFrom: "Actual current exec session24274 completion: exit0, empty stdout. No fabricated timestamp.", result: "Four new strict counterexample specs typecheck; runtime contract failures remain." },
  { id: "W2-structural-index", kind: "structural_inspection", exit: 0, command: ["node", "tests/nonfrontend-conformance/W2-inspect.mjs"], cwd: root,
    artifact: `${out}/structural-summary.json`, result: "355 structural dispositions;355 candidate09 byte-equal;30 generated counterparts. Structural index is not semantic review completion or inherited PASS." },
];
writeRows("runs.jsonl", [...runs, ...supplementary]);
const count = field => latest.reduce((sum, run) => sum + Number(run.summary.find(line => line.startsWith(`# ${field} `))?.split(" ")[2] ?? 0), 0);
const branch = execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim();
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const changedFrozenPaths = scope.files.filter(item => !fs.readFileSync(item.path).equals(execFileSync("git", ["show", `HEAD:${item.path}`], { cwd: root, maxBuffer: 4 * 1024 * 1024 }))).map(item => item.path);
const missingRawLogs = runs.filter(run => !run.log || !fs.existsSync(run.log)).map(run => run.id);
const invalidGeneratedReceipts = coverage.filter(row => row.generated && (
  !reading.files[row.generated.emittedFrom] ||
  !reviewedExtent.test(reading.files[row.generated.emittedFrom].extent) ||
  row.actual_read.source !== row.generated.emittedFrom ||
  row.actual_read.byte_equal !== row.generated.byteEqual
)).map(row => row.path);
const validation = {
  baseline: "e30d6bd77340af4a4d5dabc92392d879ecaf1ece", files: coverage.length,
  uniquePaths: new Set(coverage.map(row => row.path)).size, inventoryLines: coverage.reduce((sum, row) => sum + row.inventory_lines, 0),
  matrix: matrix.length, uniqueClauseIds: new Set(matrix.map(row => row.id)).size,
  exactScopePaths: coverage.every(row => scope.files.some(file => file.path === row.path)),
  exactClauseIds: matrix.every(row => acceptance.some(clause => clause.id === row.id)),
  statuses: Object.fromEntries([...new Set(matrix.map(row => row.status))].map(status => [status, matrix.filter(row => row.status === status).length])),
  latestTestExecutions: latest.length, tests: count("tests"), pass: count("pass"), fail: count("fail"), skipped: count("skipped"),
  findings: findings.length, directTestSources: testSources.size, historicalPassInherited: false,
  fullSemanticReviewComplete: coverage.every(row => row.semantic_review_complete), independentReviewComplete: false,
  reviewMethods: Object.fromEntries([...new Set(coverage.map(row => row.reading_extent))].map(extent => [extent, coverage.filter(row => row.reading_extent === extent).length])),
  implementationConformanceComplete: false,
  branch, head, frozenByteComparison: "Direct Buffer.equals against git show HEAD:path; no digest computed",
  frozenPathsUnchanged: changedFrozenPaths.length === 0, changedFrozenPaths,
  allRawLogsPresent: missingRawLogs.length === 0, missingRawLogs, invalidGeneratedReceipts,
};
if (validation.files !== 355 || validation.uniquePaths !== 355 || validation.inventoryLines !== 72285 || validation.matrix !== 230 || validation.uniqueClauseIds !== 230) throw new Error(JSON.stringify(validation));
if (branch !== "standalone_alpha1_clean_1009" || head !== validation.baseline || changedFrozenPaths.length || missingRawLogs.length || invalidGeneratedReceipts.length || !validation.fullSemanticReviewComplete) throw new Error(JSON.stringify(validation));
fs.writeFileSync(path.join(docs, "verification.json"), JSON.stringify(validation, null, 2) + "\n");
console.log(JSON.stringify(validation, null, 2));
