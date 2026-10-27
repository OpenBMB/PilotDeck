import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { FileGatewayUserDialogStore } from "../../src/gateway/user-dialog/FileGatewayUserDialogStore.js";
import { HttpGatewayUserDialogStore, startGatewayUserDialogStoreHttpServer } from "../../src/gateway/user-dialog/HttpGatewayUserDialogStore.js";
import type { GatewayStoredUserDialogResult } from "../../src/gateway/user-dialog/GatewayUserDialogStore.js";

const key = { projectRoot: "/project", pilotHome: "/home", sessionId: "queued-answer" };
const dialog = { request: { type: "user_dialog_request", requestId: "request", dialogKind: "input", toolCallId: "tool", toolName: "request_user_input", prompt: "Value?" }, createdAt: "2026-10-23T00:00:00.000Z" } as const;
const original = { behavior: "answered", value: { nested: ["first"] } } as const;

for (const [name, replacement] of [
  ["identical retry", original],
  ["conflicting answer", { behavior: "answered", value: "replacement" }],
  ["cancellation", { behavior: "cancelled", reason: "late" }],
] as const) test(`File dialog retains accepted queued answer against ${name}`, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-answer-"));
  let now = new Date(dialog.createdAt);
  const first = new FileGatewayUserDialogStore({ directory: root, now: () => now });
  const second = new FileGatewayUserDialogStore({ directory: root, now: () => now });
  try {
    await first.put(key, dialog);
    const lease = await first.claimLive(key, { requestId: "request", ttlMs: 1000 });
    assert.equal(lease.claimed, true); if (!lease.claimed) throw new Error("Missing lease");
    assert.equal(await first.submitLiveAnswer(key, { requestId: "request", leaseId: lease.leaseId, result: original }), true);
    const path = (first as any).recordPath(key) as string;
    const bytes = await readFile(path, "utf8");
    now = new Date("2026-10-23T00:00:00.100Z");
    assert.equal(await second.submitLiveAnswer(key, { requestId: "request", leaseId: lease.leaseId, result: replacement }), false);
    assert.equal(await readFile(path, "utf8"), bytes, "duplicate refusal preserves accepted result and timestamp");
    assert.deepEqual(await second.takeLiveAnswer(key, "request"), { requestId: "request", result: original, submittedAt: dialog.createdAt });
    assert.equal(await first.takeLiveAnswer(key, "request"), undefined);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("File dialog expired/replaced renderer lease cannot replace an accepted queued answer", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-answer-expiry-"));
  let now = new Date(dialog.createdAt);
  const first = new FileGatewayUserDialogStore({ directory: root, now: () => now });
  const second = new FileGatewayUserDialogStore({ directory: root, now: () => now });
  try {
    await first.put(key, dialog);
    const lease = await first.claimLive(key, { requestId: "request", ttlMs: 1000 });
    assert.equal(lease.claimed, true); if (!lease.claimed) throw new Error("Missing lease");
    assert.equal(await first.submitLiveAnswer(key, { requestId: "request", leaseId: lease.leaseId, result: original }), true);
    now = new Date("2026-10-23T00:00:02.000Z");
    const replacement = await second.claimLive(key, { requestId: "request", ttlMs: 1000 });
    assert.equal(replacement.claimed, true); if (!replacement.claimed) throw new Error("Missing replacement lease");
    assert.notEqual(replacement.leaseId, lease.leaseId);
    assert.equal(await second.submitLiveAnswer(key, { requestId: "request", leaseId: replacement.leaseId, result: { behavior: "cancelled" } }), false);
    assert.deepEqual((await first.takeLiveAnswer(key, "request"))?.result, original);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("File dialog two native store instances accept only one competing queued answer", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-answer-race-"));
  const stores = [new FileGatewayUserDialogStore({ directory: root }), new FileGatewayUserDialogStore({ directory: root })];
  const results: GatewayStoredUserDialogResult[] = [{ behavior: "answered", value: "first" }, { behavior: "cancelled", reason: "second" }];
  try {
    await stores[0]!.put(key, dialog);
    const accepted = await Promise.all(stores.map((store, index) => store.submitLiveAnswer(key, { requestId: "request", result: results[index]! })));
    assert.equal(accepted.filter(Boolean).length, 1);
    const answers = await Promise.all(stores.map(store => store.takeLiveAnswer(key, "request")));
    assert.equal(answers.filter(Boolean).length, 1);
    assert.deepEqual(answers.find(Boolean)?.result, results[accepted.indexOf(true)]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("File dialog original registration, lease refusal, clone and cleanup controls", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-answer-controls-"));
  const first = new FileGatewayUserDialogStore({ directory: root });
  const second = new FileGatewayUserDialogStore({ directory: root });
  try {
    assert.equal(await first.submitLiveAnswer(key, { requestId: "missing", result: original }), false);
    await first.put(key, dialog);
    const lease = await first.claimLive(key, { requestId: "request", ttlMs: 1000 });
    assert.equal(lease.claimed, true); if (!lease.claimed) throw new Error("Missing lease");
    assert.equal(await second.submitLiveAnswer(key, { requestId: "request", leaseId: "wrong", result: original }), false);
    const result = { behavior: "answered" as const, value: { nested: ["first"] } };
    assert.equal(await first.submitLiveAnswer(key, { requestId: "request", leaseId: lease.leaseId, result }), true);
    result.value.nested[0] = "mutated";
    await second.put(key, { ...dialog, request: { ...dialog.request, prompt: "Updated" } });
    assert.equal((await first.claimLive(key, { requestId: "request", ttlMs: 1000 })).claimed, false);
    assert.deepEqual((await second.takeLiveAnswer(key, "request"))?.result, original);
    assert.equal((await first.list(key))[0]?.request.prompt, "Updated");
    await first.remove(key, "request"); assert.deepEqual(await second.list(key), []);
    await first.put(key, dialog); await second.clear(key); assert.deepEqual(await first.list(key), []);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("File dialog HTTP forwarding retains the first queued answer and boolean refusal", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-answer-http-"));
  const server = await startGatewayUserDialogStoreHttpServer({ store: new FileGatewayUserDialogStore({ directory: root }), authorizationToken: "local-test" });
  try {
    const first = new HttpGatewayUserDialogStore({ url: server.url, authorizationToken: "local-test" });
    const second = new HttpGatewayUserDialogStore({ url: server.url, authorizationToken: "local-test" });
    await first.put(key, dialog);
    assert.equal(await first.submitLiveAnswer(key, { requestId: "request", result: original }), true);
    assert.equal(await second.submitLiveAnswer(key, { requestId: "request", result: { behavior: "cancelled" } }), false);
    assert.deepEqual((await second.takeLiveAnswer(key, "request"))?.result, original);
    assert.equal(await first.takeLiveAnswer(key, "request"), undefined);
  } finally { await server.close(); await rm(root, { recursive: true, force: true }); }
});
