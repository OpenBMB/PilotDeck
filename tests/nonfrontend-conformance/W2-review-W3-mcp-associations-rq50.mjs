import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const workspace = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
const store = "/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026";
const artifacts = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022";
const authorId = "w3-mcp-producer-associations-20261026-r2-fixed";
const authorCommit = "6d1a2451e9ac50d902882291b17497f81a696784";
const redCommit = "c09cf1a666cc1ca99b5d601d6acf6791c8af2921";
const reviewId = "w2-review-w3-mcp-associations-rq50-20261026";
const out = path.join(artifacts, "W2/remediation/review-w3-mcp-associations-rq50-20261026");
const candidate = path.join(out, "candidate");
const reviewer = "tests/nonfrontend-conformance/W2-review-W3-mcp-associations-rq50.spec.ts";
const runner = "tests/nonfrontend-conformance/W2-review-W3-mcp-associations-rq50.mjs";
const originalTest = "tests/nonfrontend-conformance/W3-mcp-producer-associations-20261026.spec.ts";
const production = ["src/mcp/runtime/McpRuntime.ts", "src/mcp/runtime/ProjectMcpRuntimeProvider.ts"];
const dependencies = path.join(workspace, "node_modules");
function gate() {
  const disk = fs.statfsSync(workspace), availableBytes = disk.bavail * disk.bsize;
  assert.ok(availableBytes >= 10 * 1024 ** 3, "SPACE_HOLD below10GiB");
  return { availableBytes, minimumBytes: 10 * 1024 ** 3, at: new Date().toISOString() };
}
function git(args) {
  const run = spawnSync("git", args, { cwd: workspace, maxBuffer: 4 * 1024 ** 2 });
  assert.equal(run.status, 0, run.stderr.toString());
  return run.stdout;
}
function archive(command, id, root) {
  const run = spawnSync("/usr/bin/python3", [path.join(store, "candidate_store.py"), command, "--id", id, "--root", root],
    { cwd: workspace, encoding: "utf8", timeout: 60000, maxBuffer: 1024 ** 2 });
  fs.writeFileSync(path.join(out, `${command}-${id}.log`), (run.stdout ?? "") + (run.stderr ?? ""));
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}
const preflight = gate();
assert.ok(!fs.existsSync(out), "Preserve existing review attempts");
const lockPath = path.join(artifacts, "W6/remediation/w6-unified-runner.lock");
const lock = fs.openSync(lockPath, "wx", 0o600);
fs.writeFileSync(lock, JSON.stringify({ owner: "W2 RQ50 independent review", pid: process.pid, out }));
const receipt = { id: reviewId, status: "PREPARING", authorId, authorCommit, redCommit, production, preflight,
  dependencies, dependenciesImmutable: false, runs: [], wholeClausePass: false, fullGraphAccepted: false,
  parentAcceptance: 0, original67_1096Unchanged: true, windows: "USER_EXCLUDED_NOT_TESTED",
  goalMutated: false, crossChatMessages: false, originalRedRerun: false };
function save() { fs.writeFileSync(path.join(out, "receipt.json"), JSON.stringify(receipt, null, 2) + "\n"); }
try {
  fs.mkdirSync(out);
  save();
  const authorManifest = JSON.parse(fs.readFileSync(path.join(store, "candidates", authorId + ".json")));
  assert.equal(authorManifest.commit, authorCommit);
  assert.equal(git(["rev-parse", authorManifest.ref]).toString().trim(), authorCommit);
  assert.deepEqual(git(["diff", "--name-only", redCommit, authorCommit]).toString().trim().split("\n").sort(), production);
  assert.ok(git(["show", `${redCommit}:${originalTest}`]).equals(git(["show", `${authorCommit}:${originalTest}`])));
  receipt.restore = archive("restore", authorId, candidate);
  receipt.authorVerificationBefore = archive("verify", authorId, candidate);
  for (const file of [reviewer, runner]) {
    fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
    fs.copyFileSync(path.join(workspace, file), path.join(candidate, file));
  }
  fs.symlinkSync(dependencies, path.join(candidate, "node_modules"));
  receipt.capture = archive("capture", reviewId, candidate);
  receipt.currentProductionDrift = production.filter(file => !fs.readFileSync(path.join(workspace, file))
    .equals(git(["show", `${authorCommit}:${file}`])));
  receipt.originalRedLog = path.join(artifacts, "W3/remediation/mcp-producer-associations-20261026-r2/original-red/test.log");
  const red = fs.readFileSync(receipt.originalRedLog, "utf8");
  assert.match(red, /Shared MCP provider must publish original producer associations/);
  assert.match(red, /^# pass 0$/m); assert.match(red, /^# fail 1$/m);
  const jobs = [
    { name: "unchanged-successor-and-negative-controls", file: originalTest, pass: 4 },
    { name: "independent-map-and-per-session-selection", file: reviewer, pass: 2 },
    { name: "original-provider", file: "tests/mcp/project-mcp-runtime-provider.spec.ts", pass: 3 },
    { name: "original-bridge", file: "tests/mcp/mcp-runtime-port.spec.ts", pass: 2 },
  ];
  receipt.status = "RUNNING"; save();
  for (const job of jobs) {
    const space = gate(), dir = path.join(out, job.name); fs.mkdirSync(dir);
    const env = { PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: "Asia/Shanghai",
      NODE_ENV: "test", TSX_DISABLE_CACHE: "1", PILOTDECK_TELEMETRY_ENABLED: "0" };
    for (const [key, value] of [["HOME", "home"], ["PILOT_HOME", "pilot-home"], ["TMPDIR", "tmp"], ["PILOT_OUTPUT_DIR", "output"]]) {
      env[key] = path.join(dir, value); fs.mkdirSync(env[key]);
    }
    const args = ["--import", "tsx", "--test", "--test-concurrency=1", "--test-timeout=30000", job.file];
    const started = new Date().toISOString(), monotonic = performance.now();
    const run = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: "utf8", timeout: 45000, maxBuffer: 4 * 1024 ** 2 });
    const log = (run.stdout ?? "") + (run.stderr ?? ""); fs.writeFileSync(path.join(dir, "test.log"), log);
    const counts = Object.fromEntries(["tests", "pass", "fail", "skipped", "cancelled"].map(key =>
      [key, Number(log.match(new RegExp(`^# ${key} (\\d+)$`, "m"))?.[1] ?? -1)]));
    const result = { name: job.name, sourceCommit: receipt.capture.commit, command: [process.execPath, ...args],
      cwd: candidate, space, env, started, ended: new Date().toISOString(), durationMs: performance.now() - monotonic,
      exit: run.status, signal: run.signal, error: run.error?.message ?? null, counts };
    receipt.runs.push(result); save(); console.log(JSON.stringify(result));
    assert.equal(run.status, 0, log); assert.equal(run.signal, null); assert.equal(result.error, null);
    assert.equal(counts.pass, job.pass, log); assert.equal(counts.fail, 0); assert.equal(counts.cancelled, 0); assert.equal(counts.skipped, 0);
  }
  receipt.authorVerificationAfter = archive("verify", authorId, candidate);
  receipt.reviewVerificationAfter = archive("verify", reviewId, candidate);
  receipt.status = "REVIEW_PASS_BOUNDED"; save();
} catch (error) {
  receipt.status = "FAILED_PRESERVED"; receipt.failure = error.stack;
  if (fs.existsSync(out)) save();
  throw error;
} finally {
  fs.closeSync(lock); fs.unlinkSync(lockPath);
}
