import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
const artifacts = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2";
if (process.cwd() !== root) throw new Error("W2 requires its fixed worktree");
const scope = JSON.parse(fs.readFileSync(path.join(root, "docs/plan/nonfrontend-conformance/W2/scope.json"), "utf8"));
const selected = scope.files.map(item => item.path).filter(file => file.startsWith("tests/") && file.endsWith(".spec.ts"));
const extra = [
  "tests/agent/runtime/context-store.spec.ts", "tests/agent/runtime/context-owner-boundary.spec.ts",
  "tests/agent/runtime/commit-receipt.spec.ts", "tests/agent/loop/phase1-plugin-lifecycle.spec.ts",
  "tests/agent/loop/loop-plugins.spec.ts", "tests/agent/modules/host-lifecycle-runtime.spec.ts",
  "tests/extension/E-phase1-hook-lifecycle.spec.ts", "tests/extension/E-phase1-hook-identity.spec.ts",
  "tests/extension/E-phase1-hook-scope-transport.spec.ts", "tests/extension/callback-hook-executor.spec.ts",
  "tests/extension/command-hook-executor.spec.ts", "tests/agent/runtime/B-phase2-lifecycle-entity.spec.ts",
];
fs.mkdirSync(artifacts, { recursive: true });
const runId = process.argv[2] ?? "local01";
const directory = path.join(artifacts, runId);
fs.mkdirSync(directory, { recursive: false });
const temporary = path.join(directory, "tmp");
fs.mkdirSync(temporary);
const environment = { ...process.env, TMPDIR: temporary, TMP: temporary, TEMP: temporary,
  PILOT_HOME: path.join(temporary, "pilot-home"), TSX_DISABLE_CACHE: "1" };
delete environment.NODE_OPTIONS;
const files = process.argv.slice(3).length ? process.argv.slice(3) : [...selected, ...extra];
const records = [];
for (const [index, file] of files.entries()) {
  const args = ["--import", "tsx", "--test", "--test-concurrency=1", "--test-timeout=120000", file];
  if (process.env.W2_TEST_NAME_PATTERN) args.splice(-1, 0, `--test-name-pattern=${process.env.W2_TEST_NAME_PATTERN}`);
  const startedAt = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: root, env: environment, encoding: "utf8", timeout: 180000, maxBuffer: 16 * 1024 * 1024 });
  const log = path.join(directory, `${String(index + 1).padStart(3, "0")}-${path.basename(file)}.log`);
  fs.writeFileSync(log, `${result.stdout ?? ""}\n${result.stderr ?? ""}`);
  const record = { id: `W2-${runId}-${index + 1}`, file, command: [process.execPath, ...args], cwd: root,
    source: "e30d6bd77340af4a4d5dabc92392d879ecaf1ece", profile: "macOS-node22-tsx-local-deterministic-worker1",
    startedAt, endedAt: new Date().toISOString(), exit: result.status, signal: result.signal,
    error: result.error?.message, log, summary: (result.stdout ?? "").split("\n").filter(line => /^# (tests|pass|fail|cancelled|skipped|duration_ms) /.test(line)) };
  records.push(record);
  fs.writeFileSync(path.join(directory, "runs.jsonl"), records.map(row => JSON.stringify(row)).join("\n") + "\n");
  console.log(`${record.id} exit=${record.exit} ${file} ${record.summary.join("; ")}`);
}
console.log(JSON.stringify({ files: records.length, passed: records.filter(row => row.exit === 0).length, failed: records.filter(row => row.exit !== 0).length }));
process.exitCode = records.some(row => row.exit !== 0) ? 1 : 0;
