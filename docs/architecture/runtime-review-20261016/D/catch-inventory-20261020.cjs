const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const ts = require(path.join(process.cwd(), "node_modules/typescript"));
const roots = ["src/tool", "src/sandbox", "src/permission", "src/mcp", "src/lsp", "src/network", "src/interaction",
  "apps/desktop/src", "apps/desktop/scripts", "apps/desktop/resources", "skills"];
const skipDirs = new Set(["node_modules", "dist", "dist-electron", ".runtime", ".git", "vendor", "__pycache__"]);
const exclusions = [];
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const f = `${dir}/${e.name}`;
    if (e.isDirectory()) {
      if (skipDirs.has(e.name)) { exclusions.push({ path: f, reason: "dependency/generated/cache" }); return []; }
      return walk(f);
    }
    return [f];
  });
}
const candidates = roots.flatMap(walk).concat("scripts/session-sandbox-rootfs.mjs");
const files = [], handlers = [], embedded = [], nonJs = [];
const excluded = f => /(?:\.test\.|\.spec\.|\/tests\/|\/fixtures\/|\/verify-[^/]+$|\/run-linux-.+-smoke\.sh$|installer-transaction-tests\.cs$|process-test-helpers\.mjs$|\/smoke\.py$|\/starter_pdf\.py$)/.test(f);
function scan(f, text, offset = 0, origin = f) {
  const source = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, f.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.JS);
  let n = 0;
  const label = node => {
    for (let p = node.parent; p; p = p.parent) {
      if (ts.isFunctionDeclaration(p) || ts.isMethodDeclaration(p) || ts.isPropertyAssignment(p)) {
        if (p.name) return p.name.getText(source);
      }
      if (ts.isConstructorDeclaration(p)) return "constructor";
      if (ts.isVariableDeclaration(p) && p.initializer && (ts.isArrowFunction(p.initializer) || ts.isFunctionExpression(p.initializer))) return p.name.getText(source);
    }
    return "module";
  };
  function row(node, kind, body) {
    n++;
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1 + offset;
    let resolved = body;
    if (ts.isIdentifier(body)) {
      function lookup(n) {
        if (ts.isVariableDeclaration(n) && n.name.getText(source) === body.text && n.initializer) resolved = n.initializer;
        ts.forEachChild(n, lookup);
      }
      lookup(source);
    }
    const logs = [];
    function collect(n) {
      if (n !== resolved && ts.isCatchClause(n)) return;
      if (ts.isCallExpression(n) && /(?:logCatch|logDesktopCatch|_log_catch|reportError|reportGatewayError|console\.(?:warn|error)|writeSync|stderr\.write|^log$)/.test(n.expression.getText(source))) logs.push(n.getText(source));
      ts.forEachChild(n, collect);
    }
    collect(resolved);
    handlers.push({ id: `${origin}:${line}:${kind}`, file: origin, line, kind, ownerFunction: label(node), logs,
      body: resolved.getText(source), callback: body.getText(source), context: node.parent.getText(source).slice(0, 500), embedded: origin !== f });
  }
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "commandSelfTest" && f.includes("spreadsheet_cli")) {
      exclusions.push({ path: origin, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 + offset, reason: "commandSelfTest fault-injection handlers" }); return;
    }
    if (ts.isCatchClause(node)) row(node, "catch", node.block);
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text;
      if (name === "catch" && node.arguments[0]) row(node, "Promise.catch", node.arguments[0]);
      if (name === "then" && node.arguments[1]) row(node, "then.reject", node.arguments[1]);
      if (["on", "once", "addListener"].includes(name) && ts.isStringLiteral(node.arguments[0]) && node.arguments[0].text === "error" && node.arguments[1]) row(node, "error.event", node.arguments[1]);
      if (name === "allSettled") row(node, "allSettled", node.parent.parent);
    }
    if (ts.isVariableDeclaration(node) && ["WORKER", "GUEST_PROXY_LAUNCHER"].includes(node.name.getText(source))) {
      const template = ts.isTaggedTemplateExpression(node.initializer) ? node.initializer.template : node.initializer;
      if (ts.isNoSubstitutionTemplateLiteral(template)) {
        const line = source.getLineAndCharacterOfPosition(template.getStart(source)).line + 1 + offset;
        embedded.push({ file: origin, line, variable: node.name.getText(source) });
        scan(`${origin}.embedded.js`, template.text, line - 1, origin);
      }
    }
    if (f === origin && ts.isStringLiteral(node) && node.text.includes("import('node:sqlite')")) {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1 + offset;
      embedded.push({ file: origin, line, variable: "sqliteProbe" });
      scan(`${origin}.embedded.js`, node.text, line - 1, origin);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return n;
}
for (const f of candidates) {
  if (excluded(f)) { exclusions.push({ path: f, reason: "test/fixture/example/verification-only" }); continue; }
  if (!/\.(?:ts|tsx|js|mjs|cjs|py|sh|ps1|cs|nsh|html)$/.test(f)) continue;
  const text = fs.readFileSync(f, "utf8");
  if (/\.(?:ts|tsx|js|mjs|cjs)$/.test(f)) files.push({ file: f, handlerCount: scan(f, text) });
  else if (f.endsWith(".html")) {
    let count = 0;
    for (const match of text.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
      const offset = text.slice(0, match.index + match[0].indexOf(">") + 1).split("\n").length - 1;
      count += scan(`${f}.inline.js`, match[1], offset, f);
    }
    files.push({ file: f, handlerCount: count });
  } else {
    nonJs.push(f);
    if (f.endsWith("export-pdf.sh")) {
      const marker = "<< 'EXPORT_SCRIPT'\n";
      const start = text.indexOf(marker) + marker.length;
      const end = text.indexOf("\nEXPORT_SCRIPT", start);
      if (start < marker.length || end < 0) throw new Error("Missing EXPORT_SCRIPT heredoc");
      const offset = text.slice(0, start).split("\n").length - 1;
      embedded.push({ file: f, line: offset + 1, variable: "EXPORT_SCRIPT" });
      scan(`${f}.embedded.js`, text.slice(start, end), offset, f);
    }
  }
}
const python = String.raw`
import ast,json,sys
out=[]
for f in json.loads(sys.argv[1]):
 text=open(f).read(); tree=ast.parse(text)
 parents={c:p for p in ast.walk(tree) for c in ast.iter_child_nodes(p)}
 count=0
 for n in ast.walk(tree):
  if isinstance(n,ast.ExceptHandler):
   p=n
   while p in parents and not isinstance(p,(ast.FunctionDef,ast.AsyncFunctionDef)): p=parents[p]
   out.append(dict(id=f+':'+str(n.lineno)+':except',file=f,line=n.lineno,kind='except',ownerFunction=getattr(p,'name','module'),body=ast.get_source_segment(text,n)))
   count+=1
 out.append(dict(file=f,handlerCount=count))
print(json.dumps(out))
`;
const pyFiles = nonJs.filter(f => f.endsWith(".py"));
const py = JSON.parse(cp.execFileSync("python3", ["-c", python, JSON.stringify(pyFiles)], { encoding: "utf8" }));
handlers.push(...py.filter(x => x.id));
files.push(...py.filter(x => !x.id));
const out = { generatedAt: new Date().toISOString(), roots, exclusions,
  ownerExceptions: [{ path: "src/runtime", owner: "E", reason: "catch-logging.md 06:14 explicit file/area assignment" },
    { path: "src/tool/scheduler/ConcurrentToolScheduler.ts", owner: "B", reason: "existing file writer; D inventory only" }],
  files, nonJs: nonJs.filter(f => !f.endsWith(".py")), embedded, handlers };
const output = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, "artifacts/D-catch-final-20261020");
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, "inventory.json"), JSON.stringify(out, null, 2));
fs.writeFileSync(path.join(output, "handlers.txt"), handlers.map(h => `\n${h.id} [${h.ownerFunction}]\n${h.body}`).join("\n"));
console.log(JSON.stringify({ files: files.length, handlers: handlers.length, nonJs: out.nonJs, embedded, excluded: exclusions.length }));
