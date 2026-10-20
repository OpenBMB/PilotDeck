import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import vm from "node:vm";
import ts from "typescript";

const root = resolve(import.meta.dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
function files(path: string): string[] {
  return readdirSync(resolve(root, path), { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? files(`${path}/${entry.name}`) : [`${path}/${entry.name}`]);
}
function source(path: string, text = read(path)) {
  return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
}
function functionText(path: string, name: string, text = read(path)) {
  const file = source(path, text);
  const fn = file.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  assert.ok(fn, `${path}: ${name}`);
  return fn.getText(file).replace(/^export /, "");
}
const helperPaths = ["skills/pptx/scripts/lib/catchLogging.mjs", "skills/spreadsheets/scripts/spreadsheet_cli.mjs", "scripts/session-sandbox-rootfs.mjs"];

test("standalone Node helpers emit safe diagnostics and tolerate hostile errors and failed stderr", () => {
  for (const path of helperPaths) {
    const output: string[] = [];
    let broken = false;
    let writes = 0;
    const context = vm.createContext({ process: { stderr: { write(value: string) {
      writes++;
      if (broken) throw new Error("sink-private");
      output.push(value);
    } } } });
    vm.runInContext(functionText(path, "logCatch"), context);
    const log = context.logCatch as (...args: unknown[]) => void;
    const call = (error: unknown, expected: string[] = []) => path.startsWith("scripts/")
      ? log("test.operation", error, expected) : log("warn", "test.operation", error, expected);
    const original = Object.assign(new Error("password=private-payload"), { code: "ENOENT" });
    call(original, ["ENOENT"]);
    assert.equal(JSON.parse(output[0]).level, "debug");
    call(new Error("private-payload"));
    assert.equal(JSON.parse(output[1]).level, "warn");
    call(Object.assign(new Error("private-payload"), { name: "AbortError" }));
    assert.equal(JSON.parse(output[2]).level, "debug");
    call({ get name() { throw original; } });
    assert.match(output.at(-1)!, /logging.unavailable/);
    assert.doesNotMatch(output.join(""), /private|password/);
    broken = true;
    const before = writes;
    assert.doesNotThrow(() => call(original));
    assert.equal(writes - before, 2);
    assert.throws(() => { try { throw original; } catch (error) { call(error); throw error; } }, e => e === original);
  }
});

test("actual path probes preserve false fallback and warn on unexpected filesystem errors", async () => {
  for (const path of ["skills/pptx/scripts/lib/paths.mjs", "skills/spreadsheets/scripts/spreadsheet_cli.mjs"]) {
    const helper = path.includes("pptx") ? helperPaths[0] : path;
    const output: string[] = [];
    let original = Object.assign(new Error("private-path"), { code: "ENOENT" });
    const context = vm.createContext({ process: { stderr: { write: (s: string) => output.push(s) } }, fs: {
      stat: async () => { throw original; }, access: async () => { throw original; },
    } });
    vm.runInContext(functionText(helper, "logCatch") + "\n" + functionText(path, "pathExists"), context);
    assert.equal(await context.pathExists("private-path"), false);
    assert.equal(JSON.parse(output[0]).level, "debug");
    original = Object.assign(new Error("private-path"), { code: "EACCES" });
    assert.equal(await context.pathExists("private-path"), false);
    assert.equal(JSON.parse(output[1]).level, "warn");
    assert.doesNotMatch(output.join(""), /private-path/);
  }
});

test("all maintained JS handlers have direct logging or a documented terminal guard", () => {
  const paths = files("skills").filter(p => p.endsWith(".mjs") && !p.includes("/tests/"));
  paths.push("scripts/session-sandbox-rootfs.mjs", ...files("src/interaction"));
  const inventory: Record<string, number> = {};
  for (const path of paths) {
    const file = source(path);
    let count = 0;
    function visit(node: ts.Node) {
      if (ts.isFunctionDeclaration(node) && node.name?.text === "commandSelfTest") return;
      if (ts.isCatchClause(node)) {
        count++;
        const body = node.block.getText(file);
        assert.match(body, /logCatch\(|process.stderr.write\(|console\.(?:warn|error)\(|terminal guard must not recurse/, `${path}:${file.getLineAndCharacterOfPosition(node.pos).line + 1}`);
      }
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "catch") {
        count++;
        assert.match(node.arguments[0]?.getText(file) ?? "", /logCatch\(|process.stderr.write\(|console\.(?:warn|error)\(/, path);
      }
      ts.forEachChild(node, visit);
    }
    visit(file);
    inventory[path] = count;
    if (path.startsWith("src/interaction/")) assert.equal(count, 0);
  }
  assert.equal(Object.keys(inventory).length, 20);
  for (const path of paths.filter(p => p.endsWith(".mjs"))) {
    const result = spawnSync(process.execPath, ["--check", resolve(root, path)], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
  }
});

test("rootfs catch bodies preserve missing-file continuation, cleanup and original rejection", async () => {
  const path = "scripts/session-sandbox-rootfs.mjs";
  const file = source(path);
  const catches: ts.CatchClause[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "logCatch") return;
    if (ts.isCatchClause(node)) catches.push(node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  assert.equal(catches.length, 3);
  for (const handler of catches) {
    const body = handler.block.getText(file);
    const messages: string[] = [];
    const removals: unknown[] = [];
    const context = vm.createContext({ process: { stderr: { write: (s: string) => messages.push(s) } },
      destination: "private-rootfs", rm: async (...args: unknown[]) => { removals.push(args); } });
    vm.runInContext(functionText(path, "logCatch"), context);
    const invoke = vm.runInContext(`(async function(error) ${body})`, context);
    const missing = Object.assign(new Error("private-path"), { code: "ENOENT" });
    if (!body.includes("await rm")) {
      await invoke(missing);
      assert.equal(JSON.parse(messages[0]).level, "debug");
    }
    const original = Object.assign(new Error("private-payload"), { code: "EACCES" });
    await assert.rejects(invoke(original), (e: unknown) => e === original);
    if (body.includes("await rm")) assert.equal(removals.length, 1);
    assert.doesNotMatch(messages.join(""), /private/);
  }
});

test("Python handlers are parsed and every local helper preserves stderr, exception and fallback behavior", () => {
  const program = String.raw`
import ast, pathlib, sys, io, contextlib, errno
root = pathlib.Path(sys.argv[1])
checked = 0
handlers = 0
for path in sorted((root / 'skills').rglob('*.py')):
    if path.name in ('smoke.py', 'starter_pdf.py'): continue
    tree = ast.parse(path.read_text(), filename=str(path))
    helper = next((n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == '_log_catch'), None)
    for n in ast.walk(tree):
        if not isinstance(n, ast.ExceptHandler): continue
        segment = ast.get_source_segment(path.read_text(), n) or ''
        assert '_log_catch(' in segment or 'file=sys.stderr' in segment or 'stderr.write(' in segment or 'terminal guard must not recurse' in segment, (path, n.lineno)
        handlers += 1
    if helper is None: continue
    namespace = {}
    exec(compile(ast.Module(body=[helper], type_ignores=[]), str(path), 'exec'), namespace)
    log = namespace['_log_catch']
    original = ValueError('password=private-payload')
    output = io.StringIO()
    with contextlib.redirect_stderr(output), contextlib.redirect_stdout(io.StringIO()) as stdout:
        try: raise original
        except ValueError as error:
            log('warn', 'test.operation')
            assert sys.exc_info()[1] is original
        try: raise FileNotFoundError(errno.ENOENT, 'private-payload')
        except OSError: log('warn', 'test.missing', expected_missing=True)
        try: raise PermissionError(errno.EACCES, 'private-payload')
        except OSError: log('warn', 'test.permission', expected_missing=True)
        try: raise KeyboardInterrupt()
        except BaseException: log('warn', 'test.cancel')
        assert stdout.getvalue() == ''
    lines = output.getvalue().splitlines()
    assert 'level=warn' in lines[0] and 'error=ValueError' in lines[0]
    assert 'level=debug' in lines[1] and 'level=warn' in lines[2] and 'level=debug' in lines[3]
    assert 'private' not in output.getvalue() and 'password' not in output.getvalue()
    class Broken:
        writes = 0
        def write(self, text):
            self.writes += 1
            raise OSError('private-sink')
    broken = Broken()
    with contextlib.redirect_stderr(broken):
        try: raise original
        except ValueError:
            log('warn', 'test.sink')
            assert sys.exc_info()[1] is original
    assert broken.writes == 2
    checked += 1
assert checked == 14, checked
path = root / 'skills/meeting-recorder-assistant/scripts/action_extractor.py'
tree = ast.parse(path.read_text())
selected = [n for n in tree.body if isinstance(n, (ast.Import, ast.ImportFrom)) or isinstance(n, ast.FunctionDef) and n.name in ('_log_catch', 'extract_actions')]
original = OSError('private-transcript')
def fail_open(*args, **kwargs): raise original
namespace = {'open': fail_open}
exec(compile(ast.Module(body=selected, type_ignores=[]), str(path), 'exec'), namespace)
output = io.StringIO()
with contextlib.redirect_stderr(output), contextlib.redirect_stdout(io.StringIO()) as stdout:
    result = namespace['extract_actions']('private-path')
assert result == [{'error': 'Failed to read transcript: private-transcript'}]
assert stdout.getvalue() == ''
assert 'catch24' in output.getvalue() and 'private' not in output.getvalue()
print('python helpers=%s handlers=%s' % (checked, handlers))
`;
  const result = spawnSync("python3", ["-c", program, root], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /python helpers=14 handlers=/);
});

test("HTML and shell embedded scripts parse, log safely and preserve download and 404 fallbacks", () => {
  const html = read("skills/skill-creator/eval-viewer/viewer.html");
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n");
  const shell = read("skills/frontend-slides/scripts/export-pdf.sh");
  const embedded = /<< 'EXPORT_SCRIPT'\n([\s\S]*?)\nEXPORT_SCRIPT/.exec(shell)?.[1];
  assert.ok(embedded);
  for (const code of [inline, embedded]) {
    const result = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: code, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
  }
  const output: unknown[] = [];
  let broken = false;
  const consoleStub = { debug: (...v: unknown[]) => output.push(v), warn: (...v: unknown[]) => {
    if (broken) throw new Error("console-private");
    output.push(v);
  } };
  const context = vm.createContext({ console: consoleStub });
  vm.runInContext(functionText("viewer.js", "logCatch", inline), context);
  context.logCatch("warn", "test.viewer", new Error("private-payload"));
  assert.doesNotMatch(JSON.stringify(output), /private/);
  broken = true;
  assert.doesNotThrow(() => context.logCatch("warn", "test.viewer", new Error("private-payload")));
  const file = source("export.mjs", embedded);
  let handler: ts.CatchClause | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isCatchClause(node) && node.variableDeclaration?.getText(file) === "error") handler = node;
    ts.forEachChild(node, visit);
  };
  visit(file);
  assert.ok(handler);
  const response: unknown[] = [];
  vm.runInNewContext(handler.block.getText(file), { console: consoleStub, error: new Error("private-path"), res: {
    writeHead: (n: number) => response.push(n), end: (text: string) => response.push(text),
  } });
  assert.deepEqual(response, [404, "Not found"]);
  for (const path of files("skills").filter(p => p.endsWith(".sh"))) {
    const result = spawnSync("bash", ["-n", resolve(root, path)], { encoding: "utf8" });
    assert.equal(result.status, 0, `${path}: ${result.stderr}`);
    for (const match of read(path).matchAll(/\|\| (\{ printf '%s\\n' 'pilotdeck.catch[^\n]+?; true; \})/g)) {
      const normal = spawnSync("bash", ["-c", `false || ${match[1]}`], { encoding: "utf8" });
      assert.equal(normal.status, 0);
      assert.equal(normal.stdout, "");
      assert.match(normal.stderr, /pilotdeck.catch/);
      const brokenSink = spawnSync("bash", ["-c", `exec 2>&-; false || ${match[1]}`], { encoding: "utf8" });
      assert.equal(brokenSink.status, 0);
      assert.equal(brokenSink.stdout, "");
    }
  }
});
