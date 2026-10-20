const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const test = "tests/tool/D-phase1-linux-execution-fork.spec.ts";
if (process.argv[2] !== "run") {
  const cwd = process.cwd();
  const ts = require(path.join(cwd, "node_modules/typescript"));
  const program = ts.createProgram([test], { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext, strict: true, esModuleInterop: true, skipLibCheck: true });
  const files = [...new Set([...program.getSourceFiles().map(file => path.relative(cwd, file.fileName))
    .filter(file => !file.startsWith("..") && !file.includes("node_modules/") && !file.endsWith(".d.ts")), "package.json"])].sort();
  const localRoot = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "pd-D-fork-20261020-"));
  const remoteRoot = cp.execFileSync("ssh", ["-o", "BatchMode=yes", "jinan40", "mktemp -d /tmp/pd-D-fork-20261020-XXXXXX"], { cwd, encoding: "utf8" }).trim();
  const git = args => cp.execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  fs.writeFileSync(path.join(localRoot, "manifest.json"), JSON.stringify({ cwd, localRoot, remoteRoot, rootTest: test, files,
    createdAt: new Date().toISOString(), head: git(["rev-parse", "HEAD"]), branch: git(["branch", "--show-current"]),
    dirty: git(["status", "--short"]), cgroupConfigured: false }, null, 2));
  fs.writeFileSync(path.join(localRoot, "files.txt"), files.join("\n") + "\n");
  cp.execFileSync("tar", ["--no-xattrs", "-czf", path.join(localRoot, "source.tgz"), "-T", path.join(localRoot, "files.txt")],
    { cwd, env: { ...process.env, COPYFILE_DISABLE: "1" } });
  cp.execFileSync("scp", [path.join(localRoot, "source.tgz"), path.join(localRoot, "manifest.json"), path.join(localRoot, "files.txt"), __filename, `jinan40:${remoteRoot}/`], { cwd });
  console.log(JSON.stringify({ localRoot, remoteRoot, files: files.length }));
} else {
  const root = __dirname;
  const source = path.join(root, "source"), built = path.join(root, "built"), artifacts = path.join(root, "artifacts");
  for (const directory of [source, built, artifacts]) fs.mkdirSync(directory);
  cp.execFileSync("tar", ["-xzf", path.join(root, "source.tgz"), "-C", source], { cwd: root });
  for (const directory of [source, built]) fs.symlinkSync("/data2/liyishan/PilotDeck-OpenBMB/node_modules", path.join(directory, "node_modules"));
  const node = "/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node";
  const env = { ...process.env, PATH: path.dirname(node) + ":" + process.env.PATH, LD_LIBRARY_PATH: "/home/liyishan/.local/lib",
    PILOTDECK_NSJAIL_ROOTFS: "/tmp/pilotdeck-rootfs-acceptance-20261007-v3", PILOTDECK_NSJAIL_BIN: "/home/liyishan/.local/bin/nsjail", PILOTDECK_D_LINUX_ARTIFACT_DIR: artifacts };
  delete env.NODE_OPTIONS; delete env.PILOTDECK_NSJAIL_CGROUP_ROOT;
  const buildArgs = ["node_modules/typescript/bin/tsc", "--outDir", "../built", "--rootDir", ".", "--target", "ES2022", "--module", "NodeNext",
    "--moduleResolution", "NodeNext", "--esModuleInterop", "--skipLibCheck", "--strict", "--noEmitOnError", test];
  const build = cp.spawnSync(node, buildArgs, { cwd: source, env, encoding: "utf8", timeout: 60000, maxBuffer: 8e6 });
  fs.writeFileSync(path.join(artifacts, "build.log"), (build.stdout || "") + (build.stderr || ""));
  const args = ["--experimental-default-type=module", "--test", "--test-timeout=45000", test.replace(/\.ts$/, ".js")];
  const run = build.status === 0 ? cp.spawnSync(node, args, { cwd: built, env, encoding: "utf8", timeout: 55000, maxBuffer: 8e6 }) : undefined;
  if (run) fs.writeFileSync(path.join(artifacts, "test.tap"), (run.stdout || "") + (run.stderr || ""));
  const result = { buildArgs, args, buildExit: build.status, runExit: run?.status, signal: run?.signal, error: run?.error?.message,
    node: process.version, platform: process.platform, cgroupConfigured: false, reusedBuild: false, finishedAt: new Date().toISOString() };
  fs.writeFileSync(path.join(artifacts, "result.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
  if (run) console.log((run.stdout || "").split("\n").filter(line => /^(ok |not ok |# (tests|pass|fail|cancelled|skipped|duration_ms))/.test(line)).join("\n"));
  process.exitCode = build.status === 0 && run?.status === 0 ? 0 : 1;
}
