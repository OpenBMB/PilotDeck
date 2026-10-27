import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { FileGatewayUserDialogStore } from "../../src/gateway/user-dialog/FileGatewayUserDialogStore.js";

for (const failure of [new Error("original operation"), undefined, false, 0, ""]) test(`File dialog final lock release retains original ${String(failure)} and cleanup failure`, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-lock-release-")); const path = join(root, "dialogs.json");
  const store = new FileGatewayUserDialogStore({ directory: root });
  try {
    await assert.rejects((store as any).withLock(path, async () => {
      await rm(`${path}.lock`); await mkdir(`${path}.lock`); throw failure;
    }), (error: unknown) => error instanceof AggregateError && error.errors[0] === failure && error.errors.some(item => item?.code === "ERR_FS_EISDIR"));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("File dialog final release returns original result or error when cleanup succeeds", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-lock-release-controls-")); const path = join(root, "dialogs.json");
  const store = new FileGatewayUserDialogStore({ directory: root }); const value = { original: true };
  try {
    assert.equal(await (store as any).withLock(path, async () => value), value);
    for (const failure of [new Error("original"), undefined, false, 0, ""]) {
      let rejected = false; let actual: unknown;
      try { await (store as any).withLock(path, async () => { throw failure; }); } catch (error) { rejected = true; actual = error; }
      assert.equal(rejected, true); assert.equal(actual, failure);
    }
    await assert.rejects((store as any).withLock(path, async () => {
      await rm(`${path}.lock`); await mkdir(`${path}.lock`); return value;
    }), { code: "ERR_FS_EISDIR" });
  } finally { await rm(root, { recursive: true, force: true }); }
});
