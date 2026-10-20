const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const root = __dirname;
const source = path.join(root, "source");
const built = path.join(root, "built");
const artifacts = path.join(root, "artifacts");
fs.mkdirSync(source); fs.mkdirSync(built); fs.mkdirSync(artifacts);
cp.execFileSync("tar", ["-xzf", path.join(root, "source.tgz"), "-C", source], { cwd: root });
for (const directory of [source, built]) fs.symlinkSync("/data2/liyishan/PilotDeck-OpenBMB/node_modules", path.join(directory, "node_modules"));
const node = "/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node";
const env = { ...process.env, PATH: path.dirname(node) + ":" + process.env.PATH, LD_LIBRARY_PATH: "/home/liyishan/.local/lib",
  PILOTDECK_NSJAIL_ROOTFS: "/tmp/pilotdeck-rootfs-acceptance-20261007-v3", PILOTDECK_NSJAIL_BIN: "/home/liyishan/.local/bin/nsjail", PILOTDECK_ACCEPTANCE_ARTIFACT_DIR: artifacts };
for (const key of ["NODE_OPTIONS", "PILOTDECK_NSJAIL_CGROUP_ROOT", "PILOTDECK_AGENT_LOOP_FACTORY", "PILOTDECK_AGENT_LOOP_TRANSPORT", "PILOTDECK_AGENT_LOOP_SIDECAR_PATH", "PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND", "PILOTDECK_AGENT_LOOP_TCP_HOST", "PILOTDECK_AGENT_LOOP_TCP_PORT"]) delete env[key];
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json")));
const dependencies = ["typescript", "@types/node", "ws", "yaml", "jsonrepair", "js-tiktoken", "@modelcontextprotocol/sdk", "@pilotdeck/sdk"].map(name => {
  const realpath = fs.realpathSync(path.join(source, "node_modules", name));
  return { name, realpath, version: JSON.parse(fs.readFileSync(path.join(realpath, "package.json"))).version };
});
fs.writeFileSync(path.join(artifacts, "environment.json"), JSON.stringify({ node: process.version, platform: process.platform, arch: process.arch, root, dependencies, cgroupConfigured: false }, null, 2));
const buildArgs = ["node_modules/typescript/bin/tsc", "--outDir", "../built", "--rootDir", ".", "--target", "ES2022", "--module", "NodeNext", "--moduleResolution", "NodeNext", "--esModuleInterop", "--skipLibCheck", "--strict", "--jsx", "react-jsx", "--noEmitOnError", ...manifest.roots];
const build = cp.spawnSync(node, buildArgs, { cwd: source, env, encoding: "utf8", timeout: 60000, maxBuffer: 8e6 });
fs.writeFileSync(path.join(artifacts, "build.log"), (build.stdout || "") + (build.stderr || ""));
const args = ["--experimental-default-type=module", "--test", "--test-timeout=100000", "tests/cli/session-sandbox-cancellation.spec.js"];
let run;
if (build.status === 0) {
  run = cp.spawnSync(node, args, { cwd: built, env, encoding: "utf8", timeout: 115000, maxBuffer: 20e6 });
  fs.writeFileSync(path.join(artifacts, "original-life.tap"), (run.stdout || "") + (run.stderr || ""));
}
const result = { buildArgs, args, buildExit: build.status, buildError: build.error?.message, runExit: run?.status, signal: run?.signal, runError: run?.error?.message, finishedAt: new Date().toISOString(), cgroupConfigured: false, reusedBuild: false };
fs.writeFileSync(path.join(artifacts, "result.json"), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
if (run) console.log((run.stdout || "").split("\n").filter(line => /^(ok |not ok |# (tests|pass|fail|cancelled|skipped|duration_ms))/.test(line)).join("\n"));
process.exitCode = build.status === 0 && run?.status === 0 ? 0 : 1;
