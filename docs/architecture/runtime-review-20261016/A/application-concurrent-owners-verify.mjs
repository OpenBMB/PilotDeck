import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateSessionDomainLog } from "../../../../src/session/events/SessionDomainValidation.ts";

const repo = fileURLToPath(new URL("../../../../", import.meta.url));
const base = fileURLToPath(new URL("./", import.meta.url)), root = resolve(process.argv[2]);
assert.ok(root.startsWith(join(base, "artifacts/application-concurrent-owners/")));
const load = async name => JSON.parse(await readFile(join(root, name), "utf8"));
const aggregate = await load("result.json"), workers = await load("workers.json"), provenance = await load("provenance.json");
assert.equal(aggregate.status, "PASS"); assert.equal(workers.length, 3);
for (const worker of workers) {
  assert.equal(worker.terminal, true); assert.equal(worker.error, undefined); assert.equal(worker.timedOut, undefined);
  assert.deepEqual(worker.exit, { code: 0, signal: null });
  assert.throws(() => process.kill(-worker.pid, 0), error => error.code === "ESRCH");
}
const processes = await load("processes.json");
for (const group of processes) {
  assert.ok(group.members.some(row => row.command.includes("pilotdeck-agent-loop-sidecar.ts")));
  for (const row of group.members) assert.throws(() => process.kill(row.pid, 0), error => error.code === "ESRCH");
}
const seed = await load("seed.json"), raw = await load("raw.json"), restart = await load("restart.json");
const physicalEntries = (await readFile(seed.path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
const byEntryId = entries => [...entries].sort((a, b) => a.entryId.localeCompare(b.entryId));
assert.deepEqual(byEntryId(physicalEntries), byEntryId(raw.entries));
assert.deepEqual(raw.diagnostics, []);
const reports = await Promise.all(["child-a", "child-b"].map(name => load(`${name}.report.json`)));
for (const report of reports) {
  assert.doesNotThrow(() => validateSessionDomainLog(report.live.entries));
  const turnId = report.input.runId;
  assert.equal(report.modelCalls, 2); assert.equal(report.record.state, "completed");
  assert.deepEqual(report.replay, report.saved.events.map(item => item.event));
  const accepted = report.live.entries.find(entry => entry.type === "accepted_input" && entry.turnId === turnId);
  assert.deepEqual(accepted.messages, accepted.runtimeCommit.input);
  assert.ok(JSON.stringify(report.requests[0].messages).includes(report.input.message));
  assert.ok(JSON.stringify(report.requests[0].messages).includes("shared application seed"));
  assert.equal(report.live.entries.filter(entry => entry.type === "turn_result" && entry.turnId === turnId && entry.result.type === "success").length, 1);
  assert.equal(report.live.entries.filter(entry => entry.type === "tool_result" && entry.turnId === turnId && entry.result.type === "success" && entry.result.data.exitCode === 0).length, 1);
  for (const count of [1, 2]) {
    const restored = await load(`${report.name}.restore-${count}.json`);
    assert.deepEqual(restored.result.entries, seed.body.trim().split("\n").map(line => JSON.parse(line)));
    assert.equal(restored.state.sequence, 4);
  }
}
assert.deepEqual((await readFile(join(root, "application-shared-effects.txt"), "utf8")).trim().split("\n").sort(), ["child-a", "child-b"]);
assert.deepEqual(restart.replays.map(item => item.record.state), ["completed", "completed"]);
for (let i = 0; i < reports.length; i++) assert.deepEqual(restart.replays[i].record, reports[i].record);
assert.equal(restart.record.state, "failed"); assert.equal(restart.modelCalls, 0);
assert.equal(restart.nativeBytesUnchanged, true); assert.equal(restart.effectBytesUnchanged, true);
assert.equal(aggregate.result.restoreError.code, "sequence_not_increasing");
assert.ok(aggregate.result.duplicateSequences.length > 0);
assert.equal(execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }), provenance.sourceStatus);
const rows = (await readFile(join(base, "issues.md"), "utf8")).split("\n").filter(line => line.startsWith("| A-"));
assert.deepEqual([rows.length, rows.filter(line => line.includes("reproduced-open")).length,
  rows.filter(line => line.includes("conditional-contract-gap")).length], [26, 17, 9]);
for (const name of ["application-concurrent-owners.mjs", "application-concurrent-owners-verify.mjs", "README.md", "coverage.md",
  "behavior-review.md", "m04-review.md", "issues.md", "evidence.md"]) {
  assert.equal(/[^\S\r\n]+$/m.test(await readFile(join(base, name), "utf8")), false, name);
}
const result = { status: "PASS", workers: 3, completedApplicationRuns: 2, sourceSidecarsObserved: 2,
  actualEffects: 2, eachLiveDomainValid: true, nativeRestoreError: aggregate.result.restoreError,
  restartedCompletedReplayPreserved: true, restartNewRunFailedBeforeModel: true,
  acceptedInputReceiptAndModelTextAgree: true, sourceTestsUnchanged: true, scopedWhitespace: true, ledger: [26, 17, 9] };
await writeFile(join(root, "verification.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result));
