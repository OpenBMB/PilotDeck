import fs from "node:fs";
import path from "node:path";
import ts from "/Users/a1/Desktop/claw/openbmb/PilotDeck/node_modules/typescript/lib/typescript.js";

// This is a review-boundary manifest, not a test result.  It deliberately keeps
// partial and boundary-only files visible instead of treating a file inventory as
// symbol-level behaviour evidence.
const root = path.resolve("docs/architecture/runtime-review-20261016/A");
const repoRoot = path.resolve(root, "../../../..");
const inventory = JSON.parse(
  (await import("node:child_process")).execFileSync(
    process.execPath,
    [path.join(root, "symbol-inventory.mjs")],
    { cwd: repoRoot, encoding: "utf8" },
  ),
);

const detailKeys = new Set();
for (const file of inventory) {
  const body = fs.readFileSync(path.resolve(repoRoot, file.file), "utf8");
  const source = ts.createSourceFile(file.file, body, ts.ScriptTarget.Latest, true);
  const line = position => source.getLineAndCharacterOfPosition(position).line + 1;
  const visit = node => {
    let label;
    if (ts.isCatchClause(node)) label = "catch";
    else if (ts.isTryStatement(node) && node.finallyBlock) {
      detailKeys.add(`${file.file}:${line(node.finallyBlock.getStart(source))}-${line(node.finallyBlock.end)}:finally`);
    } else if (ts.isPropertyDeclaration(node)) label = node.name?.getText(source);
    else if (ts.isVariableStatement(node)) label = node.declarationList.declarations.map(value => value.name.getText(source)).join(",");
    else if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) label = `closure:${node.parent.name?.getText(source) ?? ts.SyntaxKind[node.parent.kind]}`;
    if (label) detailKeys.add(`${file.file}:${line(node.getStart(source))}-${line(node.end)}:${label}`);
    ts.forEachChild(node, visit);
  };
  visit(source);
}

const all = [1, Number.MAX_SAFE_INTEGER];
const full = new Set([
  "AgentTurnInbox.ts", "AgentSessionState.ts", "AgentSessionEventRecorder.ts",
  "ManualCompactionController.ts", "durableContextRuntime.ts", "TurnInputProcessor.ts",
  "InputAdmission.ts", "input.ts", "HostTurnUnitRuntime.ts", "TurnEnvironment.ts",
  "permissionOverrides.ts", "CommitReceipt.ts", "TranscriptWriter.ts",
  "InMemoryTranscriptWriter.ts", "JsonlTranscriptWriter.ts", "TranscriptReader.ts",
  "TranscriptReplay.ts", "TranscriptChain.ts", "TranscriptEntry.ts", "CompactSnapshot.ts",
  "SessionRuntime.ts", "SessionEventStore.ts", "InMemorySessionEventStore.ts",
  "JsonlSessionEventStore.ts", "SessionEventLogValidation.ts", "SessionDomainValidation.ts",
  "SessionPersistence.ts", "InMemorySessionPersistence.ts", "JsonlSessionPersistence.ts",
  "SessionPersistenceBinding.ts", "AgentTranscriptProjections.ts", "SessionProjectionDriver.ts",
  "SessionProjectionRegistry.ts", "SessionProjectionCheckpointCodec.ts", "SessionProjection.ts",
  "BuiltinSessionProjections.ts", "SessionProjectionCheckpointStore.ts",
  "SessionProjectionCheckpointBinding.ts", "JsonFileSessionProjectionCheckpointStore.ts",
  "InMemorySessionProjectionCheckpointStore.ts", "ProjectSessionStorageProvider.ts",
  "ProjectSessionDataPlane.ts", "ProjectSessionWriteCoordinator.ts", "SessionList.ts", "SessionLiteReader.ts",
  "SessionCatalogPort.ts", "ProjectSessionCatalog.ts", "NodeSessionCatalog.ts",
  "ProjectSessionForkPort.ts", "NodeProjectSessionForkPort.ts",
  "ProjectSessionReplacementPort.ts", "NodeProjectSessionReplacementPort.ts",
  "SessionSearchPort.ts", "ProjectSessionSearchPort.ts", "ChatSearchArgs.ts",
  "searchChatHistory.ts", "formatChatHistorySearch.ts", "NodeSessionSearchPort.ts",
  "SessionTranscriptReaderPort.ts", "ProjectSessionReadSideBundle.ts", "ProjectSessionTranscriptReader.ts",
  "resumeAgentSession.ts",
  "SessionMetadataStore.ts", "SessionTitleGenerator.ts", "PromptSuggestionGenerator.ts",
  "FileArtifactCollector.ts", "FileArtifact.ts", "ToolResultArtifactStorage.ts", "index.ts",
  "TurnSteerDelivery.ts", "SteerMailbox.ts", "loopContext.ts", "CommitLedger.ts",
  "applyToolResultMessages.ts", "toolExecution.ts", "GatewayTurnEventCoordinator.ts",
]);

const partial = new Map([
  ["AgentSession.ts", [[101, 412]]],
  ["createAgentSession.ts", [[73, 245]]],
  ["AgentSessionRuntimeBundle.ts", [[99, 336]]],
  ["TurnRunner.ts", [[162, 922]]],
  ["ProjectSessionStorage.ts", [[239, 465]]],
  ["GatewayManualCompactionCoordinator.ts", [[8, 84]]],
]);

// These files are read for a hand-off or type boundary.  Their implementation
// owners live in another review group, so their nodes cannot close A acceptance.
const boundary = new Set();

const explicit = new Map([
  ["AgentSession.ts", [[50, 112], [114, 138], [140, 165], [167, 287], [289, 412], [77, 400]]],
  ["createAgentSession.ts", [[28, 245]]],
  ["AgentSessionRuntimeBundle.ts", [[56, 88], [99, 336]]],
  ["AgentSessionEventRecorder.ts", [[108, 602]]],
  ["ManualCompactionController.ts", [[47, 268]]],
  ["TurnRunner.ts", [[33, 178], [180, 922], [924, 961], [135, 885]]],
  ["ProjectSessionStorage.ts", [[35, 222], [239, 465]]],
  ["GatewayManualCompactionCoordinator.ts", [[8, 84]]],
  ["AgentHandle.ts", [[11, 446]]],
  ["AgentSessionScopeBundle.ts", [[13, 134]]],
  ["SessionTitlePort.ts", [[2, 35]]],
  ["TurnSteerDelivery.ts", [[21, 77]]],
  ["SteerMailbox.ts", [[14, 200]]],
  ["CommitLedger.ts", [[10, 59]]],
  ["AsyncTranscriptStorageAdapter.ts", [[1, 478]]],
]);

const contains = (ranges, start, end) => ranges.some(([a, b]) => a <= start && b >= end);
const rows = [];
const groupedRows = [];
const executableRows = [];
const counts = new Map();

for (const file of inventory) {
  const name = path.basename(file.file);
  const fileRanges = full.has(name) ? [all] : (partial.get(name) ?? []);
  const explicitRanges = explicit.get(name) ?? [];
  const fileStatus = boundary.has(name) ? "boundary-only" : full.has(name) ? "grouped-review" : "partial-review";
  for (const symbol of file.symbols) {
    let category;
    if (boundary.has(name)) category = "outside-A-ownership";
    else if (detailKeys.has(`${file.file}:${symbol.start}-${symbol.end}:${symbol.label}`)
      && (full.has(name) || contains(fileRanges, symbol.start, symbol.end) || contains(explicitRanges, symbol.start, symbol.end))) category = "parent-covered-detail";
    else if (contains(explicitRanges, symbol.start, symbol.end)) category = "explicit-symbol-range";
    else if (contains(fileRanges, symbol.start, symbol.end)) category = "grouped-range";
    else category = "read-but-not-behavior-reviewed";
    const key = `${file.file}:${category}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (category === "grouped-range") {
      groupedRows.push(`| \`${file.file}:${symbol.start}-${symbol.end}\` | ${symbol.label.replaceAll("|", "\\|")} | grouped behavior range |`);
    }
    if (["ClassDeclaration", "MethodDeclaration", "FunctionDeclaration", "Constructor", "GetAccessor", "SetAccessor"].includes(symbol.kind)) {
      executableRows.push(`| \`${file.file}:${symbol.start}-${symbol.end}\` | ${symbol.label.replaceAll("|", "\\|")} | ${category} |`);
    }
    if (category === "read-but-not-behavior-reviewed" || category === "outside-A-ownership") {
      rows.push(`| \`${file.file}:${symbol.start}-${symbol.end}\` | ${symbol.label.replaceAll("|", "\\|")} | ${category} |`);
    }
  }
}

const totals = new Map();
for (const [key, count] of counts) {
  const category = key.slice(key.lastIndexOf(":") + 1);
  totals.set(category, (totals.get(category) ?? 0) + count);
}
const fileSummary = inventory.map(file => {
  const name = path.basename(file.file);
  const categories = [...counts.entries()]
    .filter(([key]) => key.startsWith(`${file.file}:`))
    .map(([key, count]) => `${key.slice(key.lastIndexOf(":") + 1)}=${count}`)
    .join(", ");
  return `| \`${file.file}\` | ${file.symbols.length} | ${boundary.has(name) ? "boundary-only" : full.has(name) ? "grouped-review" : "partial-review"} | ${categories} |`;
});

const inventoryNodeCount = inventory.reduce((total, file) => total + file.symbols.length, 0);

const output = [
  "# A 组 AST 符号覆盖协调台账",
  "",
  `本台账由 \`symbol-inventory.mjs\` 的同一 ${inventory.length} 文件/${inventoryNodeCount.toLocaleString("en-US")} 节点输入生成。它只核对确定性阅读边界，不把测试通过、索引存在或运行时注册数当作行为验收。每个 AST 节点恰好落入下列一种分类；同一函数中的局部变量、闭包和 catch/finally 沿其所在范围单独计数。`,
  "",
  "分类定义：`explicit-symbol-range` 是当前行为表明确点名并覆盖完整节点范围的符号；`grouped-range` 是行为表按同一文件/模块范围成组核对、但没有逐项单列的节点；`parent-covered-detail` 是字段、局部变量、闭包或 catch/finally，行为随已审父范围核对，不单独代表 owner；`read-but-not-behavior-reviewed` 是已经读过或列入索引、但当前没有可引用行为范围的节点；`outside-A-ownership` 是为交接或类型边界读取、其实现验收属于其他组的节点。后两类不能记为 PASS。",
  "",
  `总计：${inventory.length} 文件 / ${inventory.reduce((n, file) => n + file.symbols.length, 0)} 节点。` +
    [...totals.entries()].map(([key, value]) => ` ${key}=${value}`).join("; "),
  "",
  "## 文件级分类",
  "",
  "| 文件 | AST 节点 | 文件边界 | 节点分类计数 |",
  "| --- | ---: | --- | --- |",
  ...fileSummary,
  "",
  "## Grouped-range 节点",
  "",
  "以下节点属于行为表已明确阅读的文件/模块范围，但未在行为表中逐项重复列出。它们不是未审节点；其状态判断由对应模块范围和 `behavior-review.md`/`m04-review.md` 的 grouped rows 承担。",
  "",
  "| 位置 | 符号/节点 | 覆盖方式 |",
  "| --- | --- | --- |",
  ...groupedRows,
  "",
  "## Executable-symbol Matrix",
  "",
  "This matrix is the function/class-level reconciliation. Every executable AST node is classified as explicit or grouped; fields, locals, closures, and catch/finally blocks remain in the parent-detail category above.",
  "",
  "| Location | Symbol | Classification |",
  "| --- | --- | --- |",
  ...executableRows,
  "",
  "## 未闭合或外组节点",
  "",
  "以下是所有 `read-but-not-behavior-reviewed` 与 `outside-A-ownership` 节点的逐节点清单。它们是下一轮补审的确定入口；只要清单非空，A 组不能声称逐符号完整。`parent-covered-detail` 节点不重复列出，但保留在文件级计数中。",
  "",
  "| 位置 | 符号/节点 | 分类 |",
  "| --- | --- | --- |",
  ...rows,
  "",
  "## 复核命令",
  "",
  "```sh",
  "node docs/architecture/runtime-review-20261016/A/symbol-coverage-ledger.mjs",
  "```",
  "",
  "本台账不改生产代码、不重分类真实 provider、Linux/nsjail、外部工具、部署或跨进程证据；这些门禁仍按 coverage.md/evidence.md 保持 pending。",
  "",
].join("\n");

fs.writeFileSync(path.join(root, "symbol-coverage-ledger.md"), output);
console.log(output);
