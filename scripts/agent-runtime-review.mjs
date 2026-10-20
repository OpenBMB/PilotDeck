import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = process.cwd();
const directory = path.join(root, "docs/architecture/agent-runtime-review");
const ledgerPath = path.join(directory, "ledger.json");
const rounds = ["ownership", "branches", "handoffs", "faults"];
const ownershipPath = path.join(directory, "parallel-ownership.json");

function assignedFiles() {
  return fs.existsSync(ownershipPath) ? JSON.parse(fs.readFileSync(ownershipPath, "utf8")).files : [];
}

function inferredModules(file) {
  const lower = file.toLowerCase();
  if (/observation|trace|invocationstorage/.test(lower)) return ["M19", "M20"];
  if (/steer/.test(lower)) return ["M10"];
  if (/tool|permission|capability/.test(lower)) return ["M14", "M15", "M16"];
  if (/loop|compaction|recovery/.test(lower)) return ["M06", "M07", "M08"];
  if (/host|handle|session|consumer/.test(lower)) return ["M01", "M03", "M18", "M21"];
  return ["M04", "M05"];
}

function hasEvidence(reference, issues) {
  if (typeof reference !== "string" || !reference.trim()) return false;
  const issueId = reference.match(/^AR-(?:[A-E]-)?\d{4}\b/)?.[0];
  if (issueId) return issues.some(issue => issue.id === issueId);
  return fs.existsSync(path.resolve(root, reference.split(":")[0]));
}
const seeds = {
  M01: ["src/agent/session"],
  M02: ["src/agent/turn/TurnInputProcessor.ts"],
  M03: ["src/agent/turn/TurnRunner.ts", "src/agent/turn/HostTurnUnitRuntime.ts"],
  M04: ["src/session/transcript", "src/session/events", "src/session/persistence", "src/session/projection", "src/agent/runtime/context/CommitReceipt.ts"],
  M05: ["src/agent/runtime/context/ContextStore.ts", "src/agent/runtime/context/loopContext.ts"],
  M06: ["src/agent/loop"],
  M07: ["src/agent/loop/plugins", "src/agent/loop/recovery"],
  M08: ["src/agent/loop/compaction", "src/agent/modules/context"],
  M09: ["src/agent/lifecycle", "src/agent/modules/lifecycle", "src/agent/loop/lifecycleDispatch.ts"],
  M10: ["src/agent/modules/steer", "src/agent/turn/TurnSteerDelivery.ts", "src/session/steer"],
  M11: ["src/agent/loop/model/AgentLoopRequestBuilder.ts", "src/agent/loop/model/AgentLoopRequestPreparation.ts", "src/agent/loop/model/modelRequestAssembly.ts", "src/agent/request"],
  M12: ["src/agent/modules/llm", "src/model/streaming", "src/model/router", "src/model/providers"],
  M13: ["src/agent/modules/budget", "src/agent/modules/llm/accountingModelInvokerPort.ts", "src/agent/loop/model/mergeUsage.ts"],
  M14: ["src/agent/modules/capability", "src/agent/modules/checkpoint", "src/agent/loop/tools"],
  M15: ["src/agent/modules/permission", "src/agent/modules/interaction", "src/permission", "src/tool/scheduler"],
  M16: ["src/agent/loop/CommitLedger.ts", "src/agent/loop/tools", "src/agent/loop/completeAbortedResponse.ts"],
  M17: ["src/agent/modules/transport", "src/agent/modules/protocol.ts", "src/agent/modules/sidecar.ts"],
  M18: ["src/agent/turn/TurnRunner.ts"],
  M19: ["src/agent/runtime/observation", "src/storage/invocationStorage.ts", "src/agent/lifecycle"],
  M20: ["src/cli/traceCli.ts", "src/cli/pilotdeck.ts"],
  M21: ["src/agent/scope/AgentHandle.ts", "src/gateway/client", "src/gateway/run/RunRegistry.ts"],
};
const authorities = ["agent-runtime-contract.zh.md", "agent-runtime-migration.zh.md", "agent-runtime-internals.zh.md", "agent-runtime-evidence.zh.md", "lifecycle-units.zh.md"];

function boundaryReason(file) {
  if (/^src\/(adapters|always-on|cron|sop|web|composition|mcp|lsp|goal|plan-todo|task)\//.test(file)) return "External business/application implementation; runtime-facing port remains in scope";
  if (/^src\/cli\//.test(file) && !["src/cli/traceCli.ts", "src/cli/pilotdeck.ts", "src/cli/pilotdeck-agent-loop-default-factory.ts"].includes(file)) return "Non-trace CLI composition outside runtime migration";
  if (/^src\/tool\/(builtin|execution-world)\//.test(file)) return "Individual tool/platform implementation beyond M14 execution port";
  if (/^src\/extension\/(skills|plugins|contributions)\//.test(file)) return "External extension discovery/implementation; Loop plugin protocol remains in scope";
  if (/generated|vendor|third.party/.test(file)) return "Generated or third-party source";
  return undefined;
}

function walk(target) {
  if (!fs.existsSync(target)) return [];
  if (!fs.statSync(target).isDirectory()) return [target];
  return fs.readdirSync(target).flatMap(name => walk(path.join(target, name)));
}

function inventory(file, modules, reason) {
  const content = fs.readFileSync(file, "utf8");
  const lineCount = content.split("\n").length - Number(content.endsWith("\n"));
  const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true);
  const symbols = [];
  const imports = [];
  const line = offset => source.getLineAndCharacterOfPosition(offset).line + 1;
  function visit(node, parent = "$file") {
    let owner = parent;
    if (ts.isFunctionLike(node) || ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      const start = line(node.getStart(source));
      const name = node.name?.getText(source) ?? `${ts.SyntaxKind[node.kind]}@${start}:${node.getStart(source)}`;
      owner = `${parent}/${name}`;
      symbols.push({ id: owner, kind: ts.SyntaxKind[node.kind], start, end: line(node.end), modules, reads: [], writes: [], effects: [], reviews: {} });
    }
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) && node.moduleSpecifier) {
      imports.push({ start: line(node.getStart(source)), end: line(node.end), specifier: node.moduleSpecifier.text, typeOnly: node.importClause?.isTypeOnly ?? node.isTypeOnly ?? false });
    }
    ts.forEachChild(node, child => visit(child, owner));
  }
  visit(source);
  const lines = [];
  for (let index = 1; index <= lineCount; index++) {
    const symbol = symbols.filter(item => item.start <= index && item.end >= index).sort((a, b) => (a.end - a.start) - (b.end - b.start))[0];
    const owner = symbol?.id ?? "$file";
    const previous = lines.at(-1);
    if (previous?.owner === owner) previous.end = index;
    else lines.push({ start: index, end: index, owner, modules, reviews: {} });
  }
  return { path: file, sourceText: content, lineCount, modules, reason, imports, symbols, lines, reviews: {}, status: "pending" };
}

function initialize() {
  if (fs.existsSync(ledgerPath)) throw new Error("Ledger already exists; preserve existing reviews");
  const selected = new Map();
  const add = (file, module, reason) => {
    if (!/\.(ts|tsx|md|json)$/.test(file) || !fs.existsSync(file)) return;
    const existing = selected.get(file) ?? { modules: new Set(), reasons: new Set() };
    if (module) existing.modules.add(module);
    existing.reasons.add(reason);
    selected.set(file, existing);
  };
  for (const [module, targets] of Object.entries(seeds)) for (const target of targets) for (const file of walk(target)) add(file, module, "module implementation");
  for (const name of authorities) add(`docs/architecture/${name}`, undefined, "authority");
  const tests = ["tests/agent/runtime", "tests/agent/loop", "tests/agent/modules", "tests/agent/session", "tests/agent/scope", "tests/agent/request", "tests/model/streaming", "tests/protocol/module-protocol-contract.spec.ts", "tests/gateway/gateway-turn-completion-fence.spec.ts", "tests/gateway/run-registry.spec.ts"];
  for (const target of tests) for (const file of walk(target)) add(file, undefined, "behavior and acceptance test");
  for (const file of walk("tests/session")) if (/compaction|compact-snapshot|transcript-replay|turn-metadata|session-projection/.test(file)) add(file, "M04", "persistence boundary test");
  // Follow local implementation imports; UI, generated output and vendor files are excluded.
  const queue = [...selected.keys()].filter(file => file.startsWith("src/"));
  for (let index = 0; index < queue.length; index++) {
    const file = queue[index];
    const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    for (const statement of source.statements) {
      const specifier = statement.moduleSpecifier?.text;
      if (!specifier?.startsWith(".")) continue;
      const base = path.normalize(path.join(path.dirname(file), specifier));
      const resolved = [base.replace(/\.js$/, ".ts"), base.replace(/\.js$/, ".tsx"), path.join(base, "index.ts")].find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
      if (!resolved || /\/ui\/|generated|vendor|third.party/.test(resolved)) continue;
      if (boundaryReason(resolved)) continue;
      const fresh = !selected.has(resolved);
      for (const module of selected.get(file).modules) add(resolved, module, `direct dependency of ${file}`);
      if (fresh) queue.push(resolved);
    }
  }
  const baseline = JSON.parse(fs.readFileSync("artifacts/agent-runtime-review-20261016/baseline/manifest.json", "utf8"));
  const ledger = { schemaVersion: 1, baseline: { head: baseline.head, branch: baseline.branch, artifacts: "artifacts/agent-runtime-review-20261016/baseline", preservedDeletions: baseline.absent }, rounds,
    rules: [
      { source: "/Users/a1/.codex/AGENTS.md", scope: "entire worktree", constraints: ["focused checks", "preserve dirty changes", "no unsolicited integrity verification"], verification: "diff and command log" },
      { source: "AGENTS.md", scope: "entire repository", constraints: ["Google TypeScript guide priority", "Clean Code design guidance", "preserve protocol and ownership", "no toolchain churn"], verification: "changed code review and focused compile/tests" },
      { source: "user delegation", scope: "M01-M21 and X01-X15", constraints: ["four review rounds", "all symbols and lines", "no commit/push/deploy/UI", "no assertion weakening"], verification: "ledger validator and final evidence" },
    ], exclusions: ["UI/frontend", "dist and generated output", "node_modules and third-party source", "external SOP/KM/skills implementation internals"],
    modules: Object.keys(seeds).map(id => ({ id, status: "pending", units: ["a", "b", "c"].map(unit => ({ id: `${id}.${unit}`, status: "pending", evidence: [] })) })),
    handoffs: Array.from({ length: 15 }, (_, index) => ({ id: `X${String(index + 1).padStart(2, "0")}`, status: "pending", evidence: [], reviews: {} })),
    issues: [], validations: [], files: [...selected].sort(([a], [b]) => a.localeCompare(b)).map(([file, entry]) => inventory(file, [...entry.modules].sort(), [...entry.reasons])) };
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
}

function refresh() {
  const ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
  for (const file of ledger.files) {
    const fresh = inventory(file.path, file.modules, file.reason);
    if (fresh.sourceText !== file.sourceText) {
      ledger.invalidatedReviews ??= [];
      ledger.invalidatedReviews.push({ path: file.path, reason: "Source changed; all previous range/symbol reviews invalidated", previous: file });
      Object.assign(file, fresh);
    }
  }
  for (const file of assignedFiles().map(item => item.path).filter(file => fs.existsSync(file))) {
    if (!ledger.files.some(item => item.path === file)) ledger.files.push(inventory(file, inferredModules(file), ["review regression or validation support"]));
  }
  fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
}

function recordReview(notesPath) {
  if (!notesPath) throw new Error("Provide manually authored review notes");
  const ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
  const notes = JSON.parse(fs.readFileSync(notesPath, "utf8"));
  const shardOwner = notesPath.replaceAll("\\", "/").match(/\/shards\/([A-E])\//)?.[1];
  for (const note of notes) {
    if (shardOwner && assignedFiles().find(item => item.path === note.path)?.owner !== shardOwner) throw new Error(`Shard ${shardOwner} does not own ${note.path}`);
    const file = ledger.files.find(file => file.path === note.path);
    if (!file || file.sourceText !== fs.readFileSync(note.path, "utf8")) throw new Error(`Refresh before recording ${note.path}`);
    if (note.sourceText !== file.sourceText) throw new Error(`Review source does not match ${note.path}`);
    if (!Array.isArray(note.sections) || !note.sections.length) throw new Error(`Missing sections: ${note.path}`);
    for (const round of rounds) if (!note[round]?.trim()) throw new Error(`Missing ${round}: ${note.path}`);
    for (const section of note.sections) {
      if (!Number.isSafeInteger(section.start) || !Number.isSafeInteger(section.end)
        || section.start < 1 || section.end < section.start || section.end > file.lineCount) throw new Error(`Invalid review range: ${note.path}`);
      if (!section.note?.trim() || !Array.isArray(section.reads) || !Array.isArray(section.writes)
        || !Array.isArray(section.effects) || !section.evidence?.length) throw new Error(`Incomplete section: ${note.path}:${section.start}`);
      for (const id of section.symbols ?? []) if (!file.symbols.some(symbol => symbol.id === id)) throw new Error(`Unknown symbol: ${note.path}:${id}`);
    }
    const reviews = section => Object.fromEntries(rounds.map(round => [round, {
      status: "reviewed", note: `${section.note} ${note[round]}`, evidence: section.evidence,
    }]));
    const covered = (start, end) => note.sections.find(section => section.start <= start && section.end >= end);
    for (const range of file.lines) {
      const section = covered(range.start, range.end);
      if (section) range.reviews = reviews(section);
    }
    for (const symbol of file.symbols) {
      const section = note.sections.find(section => section.symbols?.includes(symbol.id));
      if (!section) continue;
      if (section.start > symbol.start || section.end < symbol.end) throw new Error(`Symbol outside section: ${symbol.id}`);
      symbol.reviews = reviews(section);
      symbol.reads = section.reads;
      symbol.writes = section.writes;
      symbol.effects = section.effects;
    }
    file.reviews = Object.fromEntries(rounds.map(round => [round, {
      status: "reviewed", note: note[round], evidence: [notesPath],
    }]));
    file.status = [...file.lines, ...file.symbols].every(item => rounds.every(round => item.reviews[round]?.status === "reviewed"))
      ? "reviewed" : "partial";
  }
  fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
}

function validateAndRender() {
  const ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
  const issuesPath = path.join(directory, "issues.json");
  if (fs.existsSync(issuesPath)) ledger.issues = JSON.parse(fs.readFileSync(issuesPath, "utf8"));
  let total = 0;
  let reviewed = 0;
  let symbolCount = 0;
  let reviewedSymbols = 0;
  const errors = [];
  const assigned = assignedFiles();
  const paths = new Set();
  for (const assignment of assigned) {
    if (!['A', 'B', 'C', 'D', 'E'].includes(assignment.owner) || paths.has(assignment.path)) errors.push(`Invalid or duplicate owner: ${assignment.path}`);
    paths.add(assignment.path);
    if (process.argv.includes("--complete") && !ledger.files.some(file => file.path === assignment.path)) errors.push(`Assigned file not inventoried: ${assignment.path}`);
  }
  const complete = reviews => rounds.every(round => {
    const review = reviews?.[round];
    return review?.status === "reviewed" && typeof review.note === "string" && review.note.trim().length > 0
      && Array.isArray(review.evidence) && review.evidence.length > 0
      && review.evidence.every(reference => hasEvidence(reference, ledger.issues));
  });
  const filePaths = new Set();
  for (const file of ledger.files) {
    if (filePaths.has(file.path)) errors.push(`Duplicate inventoried file: ${file.path}`);
    filePaths.add(file.path);
    if (assigned.length && !paths.has(file.path)) errors.push(`No assigned owner: ${file.path}`);
    if (!fs.existsSync(file.path)) { errors.push(`Missing source: ${file.path}`); continue; }
    const actual = fs.readFileSync(file.path, "utf8");
    const fresh = inventory(file.path, file.modules, file.reason);
    const identities = symbols => symbols.map(({ id, kind, start, end }) => ({ id, kind, start, end }));
    if (JSON.stringify(identities(file.symbols)) !== JSON.stringify(identities(fresh.symbols))) errors.push(`${file.path}: AST symbol inventory changed`);
    const count = actual.split("\n").length - Number(actual.endsWith("\n"));
    if (count !== file.lineCount) errors.push(`${file.path}: line count changed; refresh and re-review affected ownership`);
    if (actual !== file.sourceText) errors.push(`${file.path}: source content changed or not captured; refresh and re-review`);
    let next = 1;
    for (const range of file.lines) {
      if (range.start !== next || range.end < range.start) errors.push(`${file.path}: gap/overlap at ${next}`);
      if (range.owner !== "$file" && !file.symbols.some(symbol => symbol.id === range.owner)) errors.push(`${file.path}: missing owner ${range.owner}`);
      const size = range.end - range.start + 1;
      total += size;
      if (complete(range.reviews)) reviewed += size;
      next = range.end + 1;
    }
    if (next !== file.lineCount + 1) errors.push(`${file.path}: uncovered tail`);
    symbolCount += file.symbols.length;
    reviewedSymbols += file.symbols.filter(symbol => complete(symbol.reviews)).length;
    for (const item of [file, ...file.lines, ...file.symbols]) {
      for (const review of Object.values(item.reviews ?? {})) {
        if (review.status === "reviewed" && (!Array.isArray(review.evidence)
          || review.evidence.some(reference => !hasEvidence(reference, ledger.issues)))) errors.push(`${file.path}: missing review evidence`);
      }
    }
    if (file.status === "reviewed" && (!complete(file.reviews)
      || file.lines.some(range => !complete(range.reviews))
      || file.symbols.some(symbol => !complete(symbol.reviews)))) errors.push(`${file.path}: reviewed status lacks full evidence`);
  }
  if (process.argv.includes("--complete")) {
    if (reviewed !== total) errors.push(`Review incomplete: ${reviewed}/${total} lines`);
    if (reviewedSymbols !== symbolCount) errors.push(`Symbol review incomplete: ${reviewedSymbols}/${symbolCount}`);
    if (ledger.files.some(file => file.status !== "reviewed")) errors.push("Some files remain pending");
    if (ledger.modules.some(module => module.status !== "reviewed" || module.units.some(unit => unit.status !== "reviewed" || !unit.evidence?.length))) errors.push("Module/unit acceptance incomplete");
    if (ledger.handoffs.some(handoff => handoff.status !== "reviewed" || !complete(handoff.reviews))) errors.push("Handoff acceptance incomplete");
    if (ledger.issues.some(issue => !["closed", "false-positive", "accepted-limitation"].includes(issue.status))) errors.push("Unresolved issues remain");
    const acceptance = ledger.validations.find(validation => validation.finalSource === true && validation.status === "passed"
      && Array.isArray(validation.sources) && ledger.files.every(file => validation.sources.some(source => source.path === file.path && source.sourceText === file.sourceText))
      && ["architecture", "behavior", "agents", "stdio", "tcp", "cli"].every(id => validation.gates?.some(gate => gate.id === id && gate.status === "passed"
        && gate.evidence?.length && gate.evidence.every(reference => hasEvidence(reference, ledger.issues)))));
    if (!acceptance) errors.push("Final-source architecture/behavior/AGENTS/stdio/TCP/CLI acceptance missing or stale");
    const matrixPath = path.join(directory, "entity-contracts.json");
    if (!fs.existsSync(matrixPath)) errors.push("Entity and replacement contract matrix missing");
    else {
      const matrix = JSON.parse(fs.readFileSync(matrixPath, "utf8"));
      if (matrix.status !== "passed" || matrix.requirements.some(item => item.status !== "passed"
        || !item.evidence?.length || item.evidence.some(reference => !hasEvidence(reference, ledger.issues)))) errors.push("Entity requirements lack acceptance evidence");
      for (const entity of matrix.entities) {
        if (entity.status !== "passed" || !entity.evidence?.length
          || entity.evidence.some(reference => !hasEvidence(reference, ledger.issues))
          || matrix.entityFields.some(field => !entity.contract?.[field])) errors.push(`Incomplete entity contract: ${entity.id}`);
      }
      if (!matrix.replacementContracts?.length || matrix.replacementContracts.some(contract => contract.status !== "passed"
        || contract.implementations?.length < 2 || matrix.replacementFields.some(field => !contract[field])
        || !contract.evidence?.length || contract.evidence.some(reference => !hasEvidence(reference, ledger.issues)))) errors.push("Replacement contract behavior unproved");
      if (matrix.gaps.some(gap => gap.status !== "closed")) errors.push("Entity/replacement/trace gaps remain open");
    }
  }
  for (const issue of ledger.issues) {
    if (!/^AR-(?:[A-E]-)?\d{4}$/.test(issue.id) || !issue.history?.length || !issue.evidence?.length) errors.push(`Invalid issue ${issue.id}`);
    if (issue.status === "closed" && (!issue.retest?.length || issue.retest.some(reference => !hasEvidence(reference, ledger.issues)))) errors.push(`Closed without retest: ${issue.id}`);
  }
  const lines = ["# Agent Runtime Independent Review", "", `Baseline: ${ledger.baseline.head}; branch: ${ledger.baseline.branch}.`, "", `Inventory: ${ledger.files.length} files, ${symbolCount} symbols, ${total} lines. Four-round reviewed lines: ${reviewed}/${total}.`, "", "Inventory ownership is not a review pass. Pending ranges remain pending.", "", "## Issues", "", "| ID | Status | Severity | Finding |", "| --- | --- | --- | --- |", ...ledger.issues.map(issue => `| ${issue.id} | ${issue.status} | ${issue.severity} | ${issue.title} |`), "", "## File Coverage", "", "| File | Modules | Symbols | Lines | Status |", "| --- | --- | --- | --- | --- |", ...ledger.files.map(file => `| ${file.path} | ${file.modules.join(", ")} | ${file.symbols.length} | ${file.lineCount} | ${file.status} |`), "", "## Handoffs", "", ...ledger.handoffs.map(item => `- ${item.id}: ${item.status}`), ""];
  fs.writeFileSync(path.join(directory, "README.md"), lines.join("\n"));
  fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
  console.log(JSON.stringify({ files: ledger.files.length, symbols: symbolCount, reviewedSymbols, totalLines: total, reviewedLines: reviewed, errors }, null, 2));
  if (errors.length) process.exitCode = 1;
}

if (process.argv[2] === "init") initialize();
if (process.argv[2] === "refresh") refresh();
if (process.argv[2] === "record") recordReview(process.argv[3]);
validateAndRender();
