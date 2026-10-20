import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/gateway-pending-provider-close-observed");
const target = resolve(output, "fresh-process-query.json");
assert(!existsSync(target));
const text = await readFile(resolve(output, "result.json"), "utf8");
const row = JSON.parse(text);
const before = await readFile(row.transcriptPath, "utf8");
const entries = before.trim().split("\n").map(JSON.parse);
assert.deepEqual(entries, row.entries);
assert.equal(row.checkpoint.disposeDone, false);
assert.equal(row.checkpoint.modelRequests, 0);
assert.equal(row.checkpoint.streamDone, false);
assert.equal(row.atDisposeReturn.streamDone, false);
assert.equal(row.disposeDone, true);
assert.equal(row.disposeError, null);
assert.equal(row.callerError, null);
assert.equal(row.modelRequests, 0);
assert.equal(row.sidecarLifecycle, null);
assert.equal(row.provider.bindings.length, 1);
assert.equal(row.provider.writes.length, 0);
assert.deepEqual(row.provider.lifecycle.map(event => event.kind), ["probe", "create", "handle-dispose", "provider-dispose"]);
const index = kind => row.events.find(event => event.kind === kind)?.index;
assert(index("local-dispose-called") < index("before-release-checkpoint"));
assert(index("before-release-checkpoint") < index("provider-handle-returning"));
assert(index("provider-handle-returning") < index("local-dispose-returned"));
assert(index("local-dispose-returned") < index("submit-ended"));
assert.equal(row.unhandled.length, 1);
assert.match(row.unhandled[0].message, /Project runtime registry is disposed/);
for (const frame of ["ProjectRuntimeRegistry.assertActive", "ProjectMemoryMaintenanceController.schedule", "GatewayRuntimeRefreshBundle.afterTurnCompleted", "InProcessGateway.submitTurn"]) {
  assert(row.unhandled[0].stack.includes(frame));
}
assert(row.gatewayEvents.some(event => event.type === "error" && event.code === "gateway_submit_failed" && /shut down during session creation/.test(event.message)));
assert.equal(entries.length, 1);
assert.equal(entries[0].type, "agent_status_message");
assert.equal(entries[0].event, "gateway_submit_failed");
assert(!entries[0].runtimeCommit);
const { JsonlTranscriptWriter } = await import(pathToFileURL(resolve(root, "src/session/transcript/JsonlTranscriptWriter.ts")));
const writer = new JsonlTranscriptWriter({path: row.transcriptPath});
try {
  assert.equal((await writer.queryCommitEntries("D-pending-close-turn:result")).length, 0);
} finally {await writer.close();}
const firstRoot = resolve(here, "../artifacts/gateway-pending-provider-close");
const { createAgentProjectSessionStorage } = await import(pathToFileURL(resolve(root, "src/session/storage/ProjectSessionStorage.ts")));
const firstStorage = createAgentProjectSessionStorage({projectRoot: firstRoot, pilotHome: firstRoot, sessionId: "D-gateway-pending-close"});
const firstBefore = await readFile(firstStorage.transcriptPath, "utf8");
try {
  const restored = await firstStorage.restore();
  assert.equal(restored.entries.length, 1);
  assert.equal(restored.entries[0].event, "gateway_submit_failed");
} finally {await firstStorage.dispose();}
assert(!existsSync(resolve(firstRoot, "result.json")));
assert(!existsSync(resolve(firstRoot, "stdio-lifecycle.json")));
assert.equal(await readFile(firstStorage.transcriptPath, "utf8"), firstBefore);
assert.equal(await readFile(row.transcriptPath, "utf8"), before);
assert.equal(await readFile(resolve(output, "result.json"), "utf8"), text);
assert.throws(() => process.kill(row.pid, 0), error => error.code === "ESRCH");
const verified = {node: process.version, pid: process.pid, gatewayPid: row.pid,
  pendingBarrierHeldDispose: true, handleDisposedBeforeProvider: true, modelRequests: 0, sidecarStarted: false,
  localDisposeReturnedBeforeSubmitEnded: true, gatewayError: "gateway_submit_failed",
  statusEntries: 1, turnReceipts: 0, originalHistoriesUnchanged: true,
  unhandledRejection: row.unhandled[0], crossGroupIssue: "E-04 existing async callback rejection",
  firstAttempt: "default unhandled rejection terminated Node exit1; original status history retained without final probe result",
  limit: "Audit provider/native world; no process leak, full Gateway failure-free shutdown, nsjail or SDK acceptance"};
await writeFile(target, JSON.stringify(verified, null, 2) + "\n");
console.log(JSON.stringify(verified, null, 2));
