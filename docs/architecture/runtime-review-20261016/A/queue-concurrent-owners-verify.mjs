import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateSessionDomainLog } from "../../../../src/session/events/SessionDomainValidation.ts";

const repo = fileURLToPath(new URL("../../../../", import.meta.url));
const base = fileURLToPath(new URL("./", import.meta.url));
const root = resolve(process.argv[2]);
assert.equal(root.startsWith(join(base, "artifacts/queue-concurrent-owners/")), true);
const load = async path => JSON.parse(await readFile(join(root, path), "utf8"));
const aggregate = await load("result.json"), workers = await load("workers.json"), provenance = await load("provenance.json");
assert.equal(aggregate.status, "PASS");
assert.equal(workers.length, 3);
for (const worker of workers) {
  assert.equal(worker.terminal, true);
  assert.equal(worker.error, undefined);
  assert.equal(worker.timedOut, undefined);
  assert.deepEqual(worker.exit, worker.role === "owner" ? { code: null, signal: "SIGKILL" } : { code: 0, signal: null });
  assert.throws(() => process.kill(-worker.pid, 0), error => error.code === "ESRCH");
}
const reports = await Promise.all(["child-a", "child-b"].map(name => load(`${name}.report.json`)));
const accepted = [];
for (const report of reports) {
  const entries = report.live.entries;
  assert.doesNotThrow(() => validateSessionDomainLog(entries));
  assert.deepEqual(report.live.diagnostics, []);
  const input = entries.find(entry => entry.type === "accepted_input" && entry.turnId === "original-turn");
  accepted.push(input);
  assert.deepEqual(input.messages, input.runtimeCommit.input);
  assert.ok(JSON.stringify(report.requests.find(item => item.turnId === "original-turn").request.messages).includes("original queued input"));
  const tool = entries.filter(entry => entry.type === "tool_result" && entry.turnId === "original-turn");
  assert.equal(tool.length, 1);
  assert.equal(tool[0].result.type, "success");
  assert.equal(tool[0].result.toolCallId, "original-shared-call");
  assert.equal(tool[0].result.data.exitCode, 0);
  assert.equal(entries.filter(entry => entry.type === "turn_result" && entry.turnId === "original-turn" && entry.result.type === "success").length, 1);
}
const logicalReceipt = receipt => ({ operationId: receipt.operationId, owner: receipt.owner, input: receipt.input });
assert.deepEqual(logicalReceipt(accepted[0].runtimeCommit), logicalReceipt(accepted[1].runtimeCommit));
assert.notEqual(accepted[0].runtimeCommit.receiptId, accepted[1].runtimeCommit.receiptId);
assert.notEqual(accepted[0].entryId, accepted[1].entryId);
const raw = await load("native-read.json");
assert.deepEqual(raw.diagnostics, []);
let mergedDomainError;
assert.throws(() => validateSessionDomainLog(raw.entries), error => {
  mergedDomainError = { code: error.code, message: error.message };
  return error.code === "duplicate_turn_start";
});
assert.deepEqual((await readFile(join(root, "shared-original-effect.txt"), "utf8")).trim().split("\n").sort(), ["child-a", "child-b"]);
for (const group of aggregate.result.processes) for (const row of group.members) {
  assert.throws(() => process.kill(row.pid, 0), error => error.code === "ESRCH");
}
assert.equal(execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }), provenance.sourceStatus);
const rows = (await readFile(join(base, "issues.md"), "utf8")).split("\n").filter(line => line.startsWith("| A-"));
assert.deepEqual([rows.length, rows.filter(line => line.includes("reproduced-open")).length,
  rows.filter(line => line.includes("conditional-contract-gap")).length], [26, 17, 9]);
for (const file of ["queue-concurrent-owners.mjs", "queue-concurrent-owners-verify.mjs", "README.md", "coverage.md",
  "behavior-review.md", "m04-review.md", "issues.md", "evidence.md"]) {
  assert.equal(/[^\S\r\n]+$/m.test(await readFile(join(base, file), "utf8")), false, file);
}
const verification = { status: "PASS", workers: 3, sameLogicalInputAndOperation: true,
  receiptIds: accepted.map(entry => entry.runtimeCommit.receiptId), acceptedEntryIds: accepted.map(entry => entry.entryId),
  sameToolCallId: "original-shared-call", perOwnerLiveDomainValid: true, mergedDomainError,
  nativeRestoreError: aggregate.result.restoreError, twoActualEffects: true, allObservedProcessesGone: true,
  sourceTestsUnchanged: true, scopedWhitespace: true, ledger: [26, 17, 9],
  correction: "Initial ad hoc check compared whole receipts; distinct random receiptId is expected. Compare operation/owner/input, and assert distinct receipt/entry IDs separately.",
};
await writeFile(join(root, "verification.json"), JSON.stringify(verification, null, 2) + "\n");
console.log(JSON.stringify(verification));
