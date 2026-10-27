import fs, { restoreArchivedInput } from "./W2-reference-archive-fs.mjs";
import path from "node:path";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
assert.equal(process.cwd(), root);
const base = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation";
const id = "review-w3-production0303-01";
const dest = path.join(base, id);
assert.ok(!fs.existsSync(dest), "unique reviewer run");
const source = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W3/remediation/production-lsp-final-54/candidate";
const candidate = path.join(dest, "candidate");
restoreArchivedInput(source, candidate);
fs.symlinkSync(path.join(root, "node_modules"), path.join(candidate, "node_modules"), "dir");
const originalTest = "tests/nonfrontend-conformance/W6-remediation-production-lsp-trace.spec.ts";
const original = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/repair99";
for (const file of [originalTest, "tests/nonfrontend-conformance/W6-native-lsp-fixture.mjs", "tests/nonfrontend-conformance/W6-trace-query-worker.mjs"]) {
  assert.ok(fs.readFileSync(path.join(original, file)).equals(fs.readFileSync(path.join(candidate, file))), file);
}
const reviewed = ["src/lsp/runtime/LspService.ts", "src/lsp/provider/NodeStdioLspProvider.ts",
  "src/lsp/runtime/lspObservation.ts", "src/tool/execution/ToolRuntime.ts"];
assert.ok(reviewed.every(file => fs.readFileSync(file).equals(fs.readFileSync(path.join(candidate, file)))), "four source candidate drift");
const tmp = path.join(dest, "tmp"), home = path.join(dest, "pilot-home");
fs.mkdirSync(tmp); fs.mkdirSync(home);
const command = [process.execPath, "--import", "tsx", "--test", "--test-concurrency=1", "--test-timeout=60000", originalTest];
const startedAt = new Date().toISOString();
const result = spawnSync(command[0], command.slice(1), { cwd: candidate, encoding: "utf8", timeout: 120000,
  maxBuffer: 16 * 1024 * 1024, env: { ...process.env, TMPDIR: tmp, PILOT_HOME: home, W6_ARTIFACT_ROOT: dest,
    W6_REMEDIATION_SNAPSHOT: candidate, PILOTDECK_TELEMETRY_ENABLED: "0" } });
const log = path.join(dest, "output.log");
fs.writeFileSync(log, (result.stdout ?? "") + (result.stderr ?? "") + (result.error?.stack ?? ""));
const receipt = { id, command, cwd: candidate, startedAt, endedAt: new Date().toISOString(), exit: result.status,
  signal: result.signal, candidate, log, source, frozen_base: original, original_fixture_unchanged: true,
  reviewed, profile: "W2 independent frozen author54 copy; W6 repair99 exact fixture; local model/stdin/HTTP/WS/cold SDK; worker1 private TMPDIR/PILOT_HOME; shared dependency symlink read-only",
  summary: (result.stdout ?? "").split("\n").filter(line => /^# (tests|pass|fail|cancelled|skipped) /.test(line)) };
fs.writeFileSync(path.join(dest, "receipt.json"), JSON.stringify(receipt, null, 2));
fs.appendFileSync("docs/plan/nonfrontend-conformance/W2/remediation/runs.jsonl", JSON.stringify(receipt) + "\n");
console.log(JSON.stringify(receipt));
process.exitCode = result.status ?? 1;
