import assert from "node:assert/strict";
import { access, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { mkdirSync, rmSync } from "node:fs";
import { FileGatewayUserDialogStore } from "../../src/gateway/user-dialog/FileGatewayUserDialogStore.js";

const key = { projectRoot: "/project", pilotHome: "/home", sessionId: "acquire-lock" };
const dialog = { request: { type: "user_dialog_request", requestId: "request", dialogKind: "input", toolCallId: "tool", toolName: "request_user_input", prompt: "Value?" }, createdAt: "2026-10-23T00:00:00.000Z" } as const;

for (const failure of [new Error("uuid acquisition failed"), undefined, false, 0, ""]) test(`File dialog failed lock initialization releases original file and retains ${String(failure)}`, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-lock-acquire-"));
  let fail = true; let sequence = 0;
  const store = new FileGatewayUserDialogStore({ directory: root, lockTimeoutMs: 20, lockRetryMs: 1,
    uuid: () => { if (fail) throw failure; return `original-${++sequence}`; } });
  try {
    let rejected = false; let actual: unknown;
    try { await store.put(key, dialog); } catch (error) { rejected = true; actual = error; }
    assert.equal(rejected, true); assert.equal(actual, failure);
    await assert.rejects(access(`${(store as any).recordPath(key)}.lock`), { code: "ENOENT" });
    assert.deepEqual(await store.list(key), []);
    fail = false; await store.put(key, dialog); assert.deepEqual(await store.list(key), [dialog]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("File dialog acquired lock failure with EEXIST code is not mistaken for competing ownership", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-lock-owned-error-"));
  const failure = Object.assign(new Error("original callback failure"), { code: "EEXIST" });
  let calls = 0;
  const store = new FileGatewayUserDialogStore({ directory: root, lockTimeoutMs: 20, lockRetryMs: 1, uuid: () => { calls++; throw failure; } });
  try {
    await assert.rejects(store.put(key, dialog), error => error === failure);
    assert.equal(calls, 1);
    await assert.rejects(access(`${(store as any).recordPath(key)}.lock`), { code: "ENOENT" });
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("File dialog acquired lock rollback preserves falsy primary and cleanup failure", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-lock-cleanup-error-"));
  const store = new FileGatewayUserDialogStore({ directory: root, uuid: () => {
    const lock = `${(store as any).recordPath(key)}.lock`;
    rmSync(lock); mkdirSync(lock); throw false;
  } });
  try {
    await assert.rejects(store.put(key, dialog), error => error instanceof AggregateError && error.errors[0] === false && error.errors.some(item => item?.code === "ERR_FS_EISDIR"));
  } finally { await rm(root, { recursive: true, force: true }); }
});
