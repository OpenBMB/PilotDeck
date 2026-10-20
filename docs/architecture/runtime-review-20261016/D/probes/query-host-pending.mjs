import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const output = resolve(here, "../artifacts/host-pending-process-return-snapshot");
const target = resolve(output, "fresh-process-query.json");
assert(!existsSync(target));
const summaryText = await readFile(resolve(output, "summary.json"), "utf8");
const {rows} = JSON.parse(summaryText);
const verified = [];
for (const row of rows) {
  const event = kind => row.events.find(entry => entry.kind === kind)?.index;
  assert(event("provider-create-blocked") < event("host-dispose-called"));
  assert(event("host-dispose-called") < event("provider-create-returning"));
  assert(event("provider-create-returning") < event("provider-dispose"));
  assert(event("provider-dispose") < event("host-dispose-returned"));
  assert(event("new-create-rejected") < event("provider-create-returning"));
  assert.equal(row.atHostReturn.counts.providerDisposals, 1);
  assert.equal(row.atHostReturn.childExitCode, null);
  assert.equal(row.atHostReturn.childSignalCode, null);
  assert.equal(row.status.signal, "SIGTERM");
  assert.throws(() => process.kill(row.childPid, 0), error => error.code === "ESRCH");
  const atReturn = row.atHostReturn.history.records.map(record => record.operation + ":" + record.phase);
  const final = row.finalHistory.records.map(record => record.operation + ":" + record.phase);
  assert.deepEqual(final, ["create:started", "create:confirmed", "dispose:started", "dispose:confirmed"]);
  if (row.mode === "direct-host") {
    assert.equal(row.acquireOutcome.state, "resolved");
    assert.equal(row.atHostReturn.counts.handleDisposals, 0);
    assert.deepEqual(atReturn, ["create:started", "create:confirmed"]);
    assert(event("caller-handle-resolved") < event("host-dispose-returned"));
    assert(event("host-dispose-returned") < event("effect"));
    assert(event("effect") < event("handle-dispose"));
    assert.equal(await readFile(resolve(output, row.mode, "after-host-close.effect.txt"), "utf8"), "1");
  } else {
    assert.deepEqual(row.acquireOutcome, {state: "rejected", code: "session_closed"});
    assert.equal(row.atHostReturn.counts.handleDisposals, 1);
    assert.deepEqual(atReturn, ["create:started", "create:confirmed", "dispose:started"]);
    assert(event("host-dispose-returned") < event("exit"));
    assert(event("exit") < event("caller-handle-rejected"));
    assert(!existsSync(resolve(output, row.mode, "after-host-close.effect.txt")));
  }
  verified.push({mode: row.mode, childPid: row.childPid, acquire: row.acquireOutcome,
    atHostReturn: {counts: row.atHostReturn.counts, childExitNotObserved: true, tracking: atReturn},
    finalTracking: final, effectAfterHostReturn: row.effect, childFinalSignal: row.status.signal,
    evidence: "Actual observed sequence; Host waits provider create but not independent lease cleanup; no production nsjail claim"});
}
assert.equal(await readFile(resolve(output, "summary.json"), "utf8"), summaryText);
await writeFile(target, JSON.stringify({node: process.version, pid: process.pid, verified}, null, 2) + "\n");
console.log(JSON.stringify(verified, null, 2));
