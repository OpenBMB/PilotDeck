const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const cp = require("node:child_process");
const cwd = process.cwd();
const ts = require(path.join(cwd, "node_modules/typescript"));
const roots = ["tests/cli/session-sandbox-cancellation.spec.ts", "src/cli/pilotdeck-agent-loop-sidecar.ts", "src/cli/pilotdeck-agent-loop-default-factory.ts"];
const program = ts.createProgram(roots, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext, strict: true, esModuleInterop: true, skipLibCheck: true, jsx: ts.JsxEmit.ReactJSX });
const files = [...new Set([...program.getSourceFiles().map(f => path.relative(cwd, f.fileName))
  .filter(f => !f.startsWith("..") && !f.includes("node_modules/") && !f.endsWith(".d.ts")), "package.json", "tsconfig.json"])].sort();
const localRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pilotdeck-D-life-drain-20261020-"));
const remoteRoot = cp.execFileSync("ssh", ["-o", "BatchMode=yes", "jinan40", "mktemp -d /tmp/pilotdeck-D-life-drain-20261020-XXXXXX"], { cwd, encoding: "utf8" }).trim();
const git = args => cp.execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const manifest = { createdAt: new Date().toISOString(), cwd, localRoot, remoteRoot, roots, files,
  branch: git(["branch", "--show-current"]), head: git(["rev-parse", "HEAD"]), dirty: git(["status", "--short"]),
  scope: "Current dirty transitive source closure including delivered E cancellation drain server; original LIFE assertions, fixed command ID and 90s timeout; approved null title plus byte-copy evidence only",
  cgroupConfigured: false, reusedBuild: false };
fs.writeFileSync(path.join(localRoot, "manifest.json"), JSON.stringify(manifest, null, 2));
fs.writeFileSync(path.join(localRoot, "files.txt"), files.join("\n") + "\n");
cp.execFileSync("tar", ["--no-xattrs", "-czf", path.join(localRoot, "source.tgz"), "-T", path.join(localRoot, "files.txt")], { cwd, env: { ...process.env, COPYFILE_DISABLE: "1" } });
cp.execFileSync("scp", [path.join(localRoot, "source.tgz"), path.join(localRoot, "manifest.json"), path.join(localRoot, "files.txt"), path.join(__dirname, "run-original-life-drain.cjs"), `jinan40:${remoteRoot}/`], { cwd });
console.log(JSON.stringify({ localRoot, remoteRoot, files: files.length }, null, 2));
