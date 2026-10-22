const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const root = __dirname;
const version = process.argv[2] || "05";
const gateway = process.argv[3] === "gateway";
const built = path.join(root, "built");
fs.mkdirSync(built);
cp.execFileSync("tar", ["-xzf", path.join(root, "built.tgz"), "-C", built]);
fs.symlinkSync("/data2/liyishan/PilotDeck-OpenBMB/node_modules", path.join(built, "node_modules"));
const node = "/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node";
const env = { ...process.env, PATH: path.dirname(node) + ":" + process.env.PATH,
  LD_LIBRARY_PATH: "/home/liyishan/.local/lib", PILOTDECK_NSJAIL_ROOTFS: "/tmp/pilotdeck-rootfs-acceptance-20261007-v3",
  PILOTDECK_NSJAIL_BIN: "/home/liyishan/.local/bin/nsjail" };
if (gateway) env.PILOTDECK_ACCEPTANCE_ARTIFACT_DIR = path.join(root, "gateway-evidence");
delete env.NODE_OPTIONS;
delete env.PILOTDECK_NSJAIL_CGROUP_ROOT;
const args = ["--experimental-default-type=module", "--test", "--test-concurrency=1", `--test-timeout=${gateway ? 100000 : 45000}`,
  gateway ? "tests/cli/session-sandbox-cancellation.spec.js" : "tests/full-protocol-acceptance/D-linux.spec.js"];
const result = cp.spawnSync(node, args, { cwd: built, env, encoding: "utf8", timeout: gateway ? 110000 : 55000, maxBuffer: 8e6 });
fs.writeFileSync(path.join(root, "test.log"), (result.stdout || "") + (result.stderr || ""));
const evidence = { candidate: `full-protocol-20261022-E-candidate-${version}`, input: `E candidate-${version}/dist-linux`, profile: gateway ? "original Gateway cancellation" : "direct execution owner",
  remoteRoot: root, node, args, exit: result.status, signal: result.signal, error: result.error?.message,
  cgroupConfigured: false, completedAt: new Date().toISOString() };
fs.writeFileSync(path.join(root, "result.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence));
console.log(result.stdout || "");
console.error(result.stderr || "");
process.exitCode = result.status === 0 ? 0 : 1;
