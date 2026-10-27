import fs from "node:fs";
import path from "node:path";
import { spawnSync, execFileSync } from "node:child_process";
import ts from "typescript";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
const base = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation";
const docs = path.join(root, "docs/plan/nonfrontend-conformance/W2/remediation");
if (process.cwd() !== root) throw new Error("Wrong W2 worktree");
const scope = JSON.parse(fs.readFileSync("docs/plan/nonfrontend-conformance/remediation/W2-scope.json"));
fs.mkdirSync(base, { recursive: true });
fs.mkdirSync(docs, { recursive: true });
const [mode, id, ...args] = process.argv.slice(2);
const snapshot = (dir, entries = []) => {
  fs.mkdirSync(dir, { recursive: true });
  const newFiles = fs.readdirSync("tests/nonfrontend-conformance").filter(name => name.startsWith("W2-")).map(name => `tests/nonfrontend-conformance/${name}`);
  const closure = new Set();
  const visit = file => {
    if (closure.has(file) || !fs.existsSync(file) || !/\.[cm]?[jt]sx?$/.test(file)) return;
    closure.add(file);
    const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const walk = node => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.startsWith(".")) {
        const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), node.moduleSpecifier.text));
        const target = [base, base.replace(/\.js$/, ".ts"), base.replace(/\.js$/, ".tsx"), `${base}.ts`, `${base}/index.ts`].find(candidate => fs.existsSync(candidate));
        if (target) visit(target);
      }
      ts.forEachChild(node, walk);
    };
    walk(source);
  };
  entries.filter(file => !file.startsWith("/")).forEach(visit);
  for (const file of new Set([...scope.write_existing_files, ...newFiles, ...closure])) {
    if (!fs.existsSync(file)) continue;
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.copyFileSync(file, path.join(dir, file));
  }
  fs.writeFileSync(path.join(dir, "W2-import-closure.json"), JSON.stringify({ entries, relativeImportClosure: [...closure], limit: "Static relative imports only; package/dynamic resolution stated by individual test profile" }, null, 2));
};
if (mode === "init") {
  const dest = path.join(base, "initial");
  if (fs.existsSync(dest)) throw new Error("Initial snapshot already exists");
  const branch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();
  if (branch !== "standalone_alpha1_clean_1009") throw new Error(branch);
  snapshot(path.join(dest, "files"));
  fs.writeFileSync(path.join(dest, "tracked.diff"), execFileSync("git", ["diff", "--binary"], { maxBuffer: 20 * 1024 * 1024 }));
  fs.writeFileSync(path.join(dest, "status.txt"), execFileSync("git", ["status", "--short"]));
  fs.writeFileSync(path.join(dest, "receipt.json"), JSON.stringify({ branch, head: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(), at: new Date().toISOString(), scope: "W2 write whitelist plus retained W2 tests; direct file copies, no digests" }, null, 2));
  console.log(dest);
} else if (mode === "test" || mode === "command") {
  if (!/^[a-zA-Z0-9-]+$/.test(id)) throw new Error("Invalid run id");
  const dest = path.join(base, id);
  if (fs.existsSync(dest)) throw new Error("Run id already exists");
  snapshot(path.join(dest, "candidate"), args.filter(arg => fs.existsSync(arg)));
  const tmp = path.join(dest, "tmp");
  const home = path.join(dest, "pilot-home");
  fs.mkdirSync(tmp, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  const command = mode === "test" ? [process.execPath, "--import", "tsx", "--test", "--test-concurrency=1", "--test-timeout=120000", ...args] : args;
  const startedAt = new Date().toISOString();
  const result = spawnSync(command[0], command.slice(1), { cwd: root, env: { ...process.env, TMPDIR: tmp, PILOT_HOME: home }, encoding: "utf8", maxBuffer: 20 * 1024 * 1024, timeout: 240000 });
  const log = path.join(dest, "output.log");
  fs.writeFileSync(log, (result.stdout ?? "") + (result.stderr ?? "") + (result.error ? `\n${result.error.stack}` : ""));
  const receipt = { id, command, cwd: root, startedAt, endedAt: new Date().toISOString(), exit: result.status, signal: result.signal, profile: process.env.W2_RUN_PROFILE ?? "macOS Node22 isolated TMPDIR/PILOT_HOME; sequential worker1; no external provider", candidate: path.join(dest, "candidate"), log, summary: (result.stdout ?? "").split("\n").filter(line => /^# (tests|pass|fail|cancelled|skipped) /.test(line)) };
  fs.writeFileSync(path.join(dest, "receipt.json"), JSON.stringify(receipt, null, 2));
  fs.appendFileSync(path.join(docs, "runs.jsonl"), JSON.stringify(receipt) + "\n");
  console.log(JSON.stringify(receipt, null, 2));
  process.exitCode = result.status ?? 1;
} else throw new Error("Expected init, test or command");
