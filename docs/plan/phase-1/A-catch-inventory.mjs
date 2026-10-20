import ts from "typescript";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

// Run from the named worktree. This enumerates source, not dynamic coverage.
const roots = ["src/session", "src/storage", "src/task", "src/workflow", "src/always-on", "src/cron", "src/goal", "src/plan-todo", "src/agent/session"];
const explicit = [
  "src/agent/scope/AgentHandle.ts", "src/agent/sub/SubAgentSession.ts", "src/agent/sub/SubagentRuntimeComposition.ts",
  "src/agent/runtime/context/CommitReceipt.ts", "src/agent/modules/context/durableContextRuntime.ts",
  "src/agent/modules/llm/durableModelInvokerPort.ts", "src/agent/modules/transport/sessionOperationLedger.ts",
  "src/agent/runtime/AgentRuntimeDependencies.ts", "src/agent/index.ts",
  "src/agent/turn/TurnInputProcessor.ts", "src/agent/turn/TurnRunner.ts", "src/agent/turn/InputAdmission.ts",
  "src/agent/turn/TurnEnvironment.ts", "src/gateway/dialog/modelCatalog.ts",
];
const exclusions = [
  { path: "src/storage/invocationStorage.ts", owner: "C", reason: "Original whole-file owner" },
  { path: "src/agent/session/SteerMailbox.ts", owner: "B", reason: "Original whole-file owner" },
];
const candidates = execFileSync("rg", ["--files", "--hidden", "--no-ignore", ...roots], { encoding: "utf8" }).trim().split("\n");
const files = [...new Set([...candidates, ...explicit])].filter(path => /\.(?:ts|tsx|js|mjs|cjs)$/.test(path)
  && !path.endsWith(".d.ts") && !/\.(?:test|spec)\./.test(path)
  && !exclusions.some(entry => entry.path === path)).sort();
const compact = value => value.replace(/\s+/g, " ");
const diagnostic = /^(?:logCaughtError|remember|writeSync|this\.warn|console\.(?:warn|error|debug|info)|(?:this\.)?logger\.(?:warn|error|debug|info))$/;
const inventory = [];
for (const path of files) {
  const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
  const handlers = [], settlements = [], callbacks = [];
  const line = node => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  function add(body, kind, node, target = handlers) {
    const calls = [];
    function local(child) {
      if (child !== body && (ts.isFunctionLike(child) || ts.isCatchClause(child))) return;
      if (ts.isCallExpression(child) && diagnostic.test(child.expression.getText(source))) calls.push(compact(child.getText(source)));
      ts.forEachChild(child, local);
    }
    local(body);
    const text = compact(body.getText(source));
    let disposition = calls.length ? "local diagnostic; branch behavior reviewed in A.md" : "manual resolution required";
    if (!calls.length && path === "src/session/diagnostics/catchLog.ts") disposition = "terminal fd2 failure; no reliable output remains; no recursive logger call";
    if (!calls.length && /^(?:src\/agent\/session\/(?:IndependentMemoryOperation|PublicModelOperation)\.ts)$/.test(path)
      && /^(?:admittedCalls\.delete\(pending\)|pending\.delete\(promise\))$/.test(text)) disposition = "bounded removal of promise whose rejection was already logged by local remember";
    if (!calls.length && ["src/goal/runtime/NativeGoalRuntime.ts", "src/agent/scope/AgentHandle.ts"].includes(path)
      && text === "operation") disposition = "serialized recovery continuation; returned promise rejection has its own local diagnostic";
    target.push({ line: line(node), kind, calls, body: text, disposition });
  }
  function visit(node) {
    if (ts.isCatchClause(node)) add(node.block, "catch", node);
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text;
      if (name === "allSettled") {
        let statement = node;
        while (statement.parent && !ts.isStatement(statement)) statement = statement.parent;
        settlements.push({ line: line(node), statement: compact(statement.getText(source)) });
      }
      const callback = name === "catch" ? node.arguments[0] : name === "then" ? node.arguments[1] : undefined;
      if (callback) add(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback) ? callback.body : callback, name === "catch" ? "Promise.catch" : "then rejection", node);
    }
    if (ts.isPropertyAssignment(node) && ["onFailure", "onError"].includes(node.name.getText(source))
      && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
      add(node.initializer.body, node.name.getText(source), node, callbacks);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  inventory.push({ path, parseDiagnostics: source.parseDiagnostics.map(value => ts.flattenDiagnosticMessageText(value.messageText, " ")),
    handlers, settlements, callbacks });
}
const result = { roots, explicit, exclusions, excludedCategories: ["tests/fixtures/examples", "dependencies", "build outputs", "declaration files", "other whole-file owners outside the named manifest"], files: inventory };
writeFileSync("docs/plan/phase-1/A-catch-inventory.json", JSON.stringify(result, null, 2) + "\n");
const escape = value => value.replaceAll("|", "\\|");
const rows = inventory.flatMap(file => file.handlers.map(handler => `| ${file.path}:${handler.line} | ${handler.kind} | ${handler.disposition} | ${escape(handler.calls.join("; "))} |`));
const md = ["# A Complete Handler Inventory", "", "Generated from the named worktree. Static enumeration does not certify every branch dynamically. See A.md for original semantics, levels, correlations, exceptions and validation limits.", "",
  "## File Manifest", "", "| File | Handlers | allSettled | Error Callbacks |", "| --- | --- | --- | --- |",
  ...inventory.map(file => `| ${file.path} | ${file.handlers.length} | ${file.settlements.length} | ${file.callbacks.length} |`), "",
  "## Explicit Exclusions", "", ...exclusions.map(entry => `- ${entry.path}: ${entry.owner}; ${entry.reason}.`), "",
  "Tests, fixtures, examples, dependencies, build outputs and declaration files are excluded. Other owner files outside the manifest remain with their original owners.", "",
  "## Handlers", "", "| Location | Kind | Disposition | Local Diagnostic |", "| --- | --- | --- | --- |", ...rows, "",
  "## allSettled Consumers", "", "| Location | Statement |", "| --- | --- |",
  ...inventory.flatMap(file => file.settlements.map(entry => `| ${file.path}:${entry.line} | ${escape(entry.statement)} |`)), "",
  "## Error Callbacks", "", "| Location | Kind | Local Diagnostic |", "| --- | --- | --- |",
  ...inventory.flatMap(file => file.callbacks.map(entry => `| ${file.path}:${entry.line} | ${entry.kind} | ${escape(entry.calls.join("; "))} |`)), ""];
writeFileSync("docs/plan/phase-1/A-catch-handlers.generated.md", md.join("\n"));
process.stdout.write(JSON.stringify({ files: files.length, withHandlers: inventory.filter(file => file.handlers.length).length,
  withoutHandlers: inventory.filter(file => !file.handlers.length).length, handlers: rows.length,
  kinds: Object.fromEntries(["catch", "Promise.catch", "then rejection"].map(kind => [kind, inventory.flatMap(file => file.handlers).filter(entry => entry.kind === kind).length])),
  allSettled: inventory.flatMap(file => file.settlements).length, callbacks: inventory.flatMap(file => file.callbacks).length,
  parseDiagnostics: inventory.flatMap(file => file.parseDiagnostics),
  unresolved: inventory.flatMap(file => file.handlers.filter(entry => entry.disposition === "manual resolution required").map(entry => ({ path: file.path, ...entry }))) }, null, 2) + "\n");
