import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = process.cwd();
const roots = ["src/model", "src/router", "src/telemetry", "ui/src", "ui/server", "ui/shared", "ui/public", "ui/scripts"];
const explicit = ["src/storage/invocationStorage.ts", "src/agent/modules/llm/routerModelInvokerAdapter.ts",
  "src/agent/modules/llm/index.ts",
  "src/agent/modules/llm/accountingModelInvokerPort.ts", "src/agent/modules/llm/auxiliaryInvocationAccounting.ts",
  "src/agent/modules/llm/compactionModelInvokerAdapter.ts", "src/agent/modules/llm/modelExecutionDeadline.ts",
  "src/agent/modules/llm/hostModelServices.ts",
  "src/agent/modules/llm/modelInvocationStream.ts", "src/agent/modules/llm/publicModelInvokerAdapter.ts",
  "src/agent/modules/budget/hostModelBudgetPort.ts", "ui/vite.config.js", "ui/index.html"];
const excluded = /(?:^|\/)(?:__tests__|tests|fixtures|__fixtures__|e2e|dist|build|generated|node_modules)(?:\/|$)|\.(?:test|spec)\.[^.]+$|\.d\.ts$/;
const outputPath = path.join(root, "docs/plan/phase-1/C-catch-inventory.json");
const selectedFile = process.argv.find(argument => argument.startsWith("--file="))?.slice("--file=".length);
if (selectedFile && !explicit.includes(selectedFile)) throw new Error("Incremental inventory requires an explicitly owned file.");
const previous = selectedFile ? JSON.parse(fs.readFileSync(outputPath, "utf8")) : undefined;
const files = new Set(selectedFile ? [selectedFile] : explicit);
function collect(directory) {
  if (!fs.existsSync(directory)) return;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const name = path.join(directory, entry.name);
    if (excluded.test(name)) continue;
    if (entry.isDirectory()) collect(name);
    else if (/\.(?:[cm]?js|[jt]sx?|html)$/.test(name)) files.add(name);
  }
}
if (!selectedFile) roots.forEach(collect);
const retained = key => previous ? previous[key].filter(row => (typeof row === "string" ? row : row.file) !== selectedFile) : [];
const handlers = retained("handlers"), noHandlers = retained("noHandlers"), parseDiagnostics = retained("parseDiagnostics"), allSettled = retained("allSettled");
const auxiliaryReviews = {
  stream: { level: "debug when child/argument/parent signal is aborted; otherwise error",
    behavior: "Preserves the original admission/prepare/stream/abort error; still drains, settles and disposes admitted work.",
    dynamicCoverage: "Existing 10-test entry covers missing capability/parent, pre-abort, stream failure and original abort reason; combined failure test asserts real log correlation and original stream error identity. Not every prepare/deadline failure is injected." },
  drain: { level: "warn (cleanup=true)",
    behavior: "Preserves the original iterator return/next cleanup error, continues original settlement/query/consumer and disposal; aggregates with prior errors without replay.",
    dynamicCoverage: "Existing 10-test entry exercises successful finally-yield drain and three early-return retirement gates. A throwing drain and this warn emission are source-reviewed only, not dynamically injected." },
  accounting: { level: "debug when child/argument/parent signal is aborted; otherwise error",
    behavior: "Preserves the original settle/query/consumer error; unknown or conflicting query rejects before consumer, then disposes. No fabricated bill or resend.",
    dynamicCoverage: "Existing 10-test entry covers query unknown/conflict, consumer original failure/log, successful settle and JSONL cold query. Thrown settle/query errors and cancelled accounting-error log level are source-reviewed only." },
  dispose: { level: "warn (cleanup=true)",
    behavior: "Awaits owner disposal and preserves its original error. Unique sole error is rethrown unchanged; multiple distinct errors retain order and first cause in AggregateError.",
    dynamicCoverage: "Existing 10-test combined stream/consumer/dispose failure asserts the original disposal object, aggregate order/cause and real correlated log; sole disposal failure is not separately injected." },
};
const logger = /(?:^|\.)(?:log[A-Za-z]*Catch|report[A-Za-z]*(?:Error|Failure)|emit[A-Za-z]*Diagnostic|debug|info|warn|error|log|write|recordDiagnostic|appendDiagnostic)$/;
function scan(file, source, offset = 0) {
  const syntax = file.endsWith(".tsx") ? ts.ScriptKind.TSX : file.endsWith(".jsx") ? ts.ScriptKind.JSX : ts.ScriptKind.TS;
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, syntax);
  const bindings = new Map();
  function bind(node) {
    if (ts.isFunctionDeclaration(node) && node.name) bindings.set(node.name.text, node);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) bindings.set(node.name.text, node.initializer);
    ts.forEachChild(node, bind);
  }
  bind(tree);
  for (const diagnostic of tree.parseDiagnostics) parseDiagnostics.push({ file, line: offset + tree.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line + 1,
    message: ts.flattenDiagnosticMessageText(diagnostic.messageText, " ") });
  function record(callback, kind, location) {
    let body = callback;
    if (ts.isIdentifier(body) && bindings.has(body.text)) body = bindings.get(body.text);
    if (ts.isArrowFunction(body) || ts.isFunctionExpression(body) || ts.isFunctionDeclaration(body)) body = body.body;
    const evidence = [];
    let manualReview;
    let exits = 0;
    function local(node) {
      if (node !== body && (ts.isFunctionLike(node) || ts.isCatchClause(node))) return;
      if (ts.isCallExpression(node) && logger.test(node.expression.getText(tree))) {
        evidence.push({ line: offset + tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
          call: node.expression.getText(tree) });
      }
      if (file === "src/agent/modules/llm/hostModelServices.ts" && ts.isCallExpression(node)
        && node.expression.getText(tree) === "recordError" && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
        const stage = node.arguments[0].text;
        if (auxiliaryReviews[stage]) {
          evidence.push({ line: offset + tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
            call: "recordError", delegatesTo: "logLoopCatch", helperLine: 80 });
          manualReview = { stage, ...auxiliaryReviews[stage],
            identity: "Original context ?? parent only: available sessionId/turnId/runId/operationId/invocationId. Child identity after creation; original parent or absent fields for pre-child rejection; no invented correlation.",
            helper: "recordError logs before pushing the same error object. logLoopCatch protects logging failures. Final Set deduplicates object identity; sole error unchanged, aggregate keeps original objects/order/cause.",
            testFile: "tests/agent/modules/C-phase1-host-auxiliary.spec.ts",
            verification: "Prior 10/10 result only; inventory refresh does not rerun tests or certify provider/default tool chain." };
        }
      }
      if (file === "src/agent/modules/llm/modelInvocationStream.ts" && ts.isCallExpression(node)
        && node.expression.getText(tree) === "record" && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
        const stage = node.arguments[0].text;
        evidence.push({ line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
          call: "record", delegatesTo: "logLoopCatch", helperLine: 48 });
        manualReview = { stage, level: stage === "drain" ? "warn" : "original input cancellation/deadline debug; otherwise error",
          identity: "Original admitted context five-field identity; no auxiliary child or caller substitution.",
          behavior: "Logs then retains original error; drains before original settle/query/consumer; sole original unchanged, aggregate original order/cause.",
          dynamicCoverage: "C-phase1-public-model covers abort/early-return successful drain, combined stream/underlying cleanup/consumer failure, and original native owner cold accounting. Outer drain throw is source-reviewed only; default HTTP/lease is E verification.",
          testFile: "tests/agent/modules/C-phase1-public-model.spec.ts" };
      }
      if (ts.isReturnStatement(node) || ts.isThrowStatement(node)) exits++;
      ts.forEachChild(node, local);
    }
    if (body) local(body);
    const line = offset + tree.getLineAndCharacterOfPosition(location.getStart(tree)).line + 1;
    const terminalGuard = !evidence.length && /(?:catchLog\.(?:ts|cjs)|\/sw\.js$|vite\.config\.js$|fix-node-pty\.js$)/.test(file);
    const leadingLog = body && ts.isBlock(body) && body.statements.slice(0, 1).some(statement =>
      ts.isExpressionStatement(statement) && ts.isCallExpression(statement.expression)
      && logger.test(statement.expression.expression.getText(tree)));
    handlers.push({ file, line, kind, status: manualReview ? "reviewed-local-helper" : evidence.length ? "local-log-candidate" : terminalGuard ? "explicit-guard-review" : "needs-review",
      evidence, directLogStatement: Boolean(leadingLog), manualReview, exits, body: evidence.length ? undefined : body?.getText(tree).slice(0, 900) });
  }
  function visit(node) {
    if (ts.isCatchClause(node)) record(node.block, "catch", node);
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      if (node.expression.getText(tree) === "Promise.allSettled") allSettled.push({ file, line: offset + tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1 });
      if (node.expression.name.text === "catch" && node.arguments[0]) record(node.arguments[0], "promise.catch", node);
      if (node.expression.name.text === "then" && node.arguments[1]) record(node.arguments[1], "then-rejection", node);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  if (file === "ui/vite.config.js" && offset === 0) {
    function generated(node) {
      if (ts.isPropertyAssignment(node) && node.name.getText(tree) === "children") {
        const value = node.initializer;
        if (ts.isTemplateExpression(value)) {
          scan(file, value.head.text + value.templateSpans.map(span => `null${span.literal.text}`).join(""),
            tree.getLineAndCharacterOfPosition(value.getStart(tree)).line);
        }
      }
      ts.forEachChild(node, generated);
    }
    generated(tree);
  }
}
for (const file of [...files].sort()) {
  if (!fs.existsSync(file)) continue;
  const before = handlers.length;
  const source = fs.readFileSync(file, "utf8");
  if (file.endsWith(".html")) {
    for (const match of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      const start = match.index + match[0].indexOf(">") + 1;
      scan(file, match[1], source.slice(0, start).split("\n").length - 1);
    }
  } else scan(file, source);
  if (file === "ui/vite.config.js") {
    for (const match of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      const start = match.index + match[0].indexOf(">") + 1;
      scan(file, match[1], source.slice(0, start).split("\n").length - 1);
    }
  }
  if (handlers.length === before) noHandlers.push(file);
}
const counts = key => Object.fromEntries([...new Set(handlers.map(row => row[key]))].map(value => [value, handlers.filter(row => row[key] === value).length]));
const fileCount = previous ? new Set([...handlers.map(row => row.file), ...noHandlers]).size : files.size;
const report = { scope: { roots, explicit, excluded: excluded.source,
  wholeFileExceptions: "hostModelInvokerPort.ts/hostModelModule.ts/default-factory E; durableModelInvokerPort.ts and AgentRuntimeDependencies.ts A; other src/agent files excluded unless explicitly listed." },
  limits: "Static local call inventory only. Nested functions/catches excluded from enclosing evidence; conditional exits and helper semantics require manual review. Template-generated scripts require separate inspection. No dynamic all-path claim.",
  summary: { files: fileCount, handlers: handlers.length, kinds: counts("kind"), statuses: counts("status"), noHandlerFiles: noHandlers.length,
    parseDiagnostics: parseDiagnostics.length, allSettled: allSettled.length }, handlers, allSettled, noHandlers, parseDiagnostics };
handlers.sort((left, right) => left.file < right.file ? -1 : left.file > right.file ? 1 : 0);
fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report.summary));
if (process.argv.includes("--review")) console.log(JSON.stringify(handlers.filter(row => row.status !== "local-log-candidate" || !row.directLogStatement).map(row => ({ file: row.file, line: row.line, kind: row.kind, status: row.status, evidence: row.evidence, body: row.body }))));
