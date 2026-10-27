import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import test from "node:test";
import { FileGatewayUserDialogStore } from "../../src/gateway/user-dialog/FileGatewayUserDialogStore.js";

const key = { projectRoot: "/project", pilotHome: "/home", sessionId: "live-lock" };
const dialog = (requestId: string) => ({ request: { type: "user_dialog_request", requestId, dialogKind: "input", toolCallId: requestId, toolName: "request_user_input", prompt: "Value?" }, createdAt: "2026-10-23T00:00:00.000Z" } as const);
function gate() { let release!: () => void; const promise = new Promise<void>(resolve => { release = resolve; }); return { promise, release }; }

test("File dialog live operation cannot be reclaimed by age and lose a competing registration", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-lock-live-"));
  const first = new FileGatewayUserDialogStore({ directory: root, staleLockMs: 1, lockTimeoutMs: 100, lockRetryMs: 1 });
  const second = new FileGatewayUserDialogStore({ directory: root, staleLockMs: 1, lockTimeoutMs: 100, lockRetryMs: 1 });
  const entered = gate(); const resume = gate(); const originalWrite = (first as any).write.bind(first);
  (first as any).write = async (...args: unknown[]) => { entered.release(); await resume.promise; return originalWrite(...args); };
  let initial: Promise<void> | undefined;
  try {
    initial = first.put(key, dialog("first")); await entered.promise;
    const lock = `${(first as any).recordPath(key)}.lock`;
    await utimes(lock, new Date(0), new Date(0));
    let contenderError: unknown;
    try { await second.put(key, dialog("second")); } catch (error) { contenderError = error; }
    resume.release(); await initial;
    if (contenderError) {
      assert.match(String(contenderError), /Timed out waiting/);
      await second.put(key, dialog("second"));
    }
    assert.deepEqual((await first.list(key)).map(item => item.request.requestId).sort(), ["first", "second"], "a live writer must not erase a second accepted registration");
  } finally { resume.release(); await initial?.catch(() => {}); await rm(root, { recursive: true, force: true }); }
});

test("File dialog old unowned lock times out intact instead of guessing crash recovery", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-lock-abandoned-"));
  const store = new FileGatewayUserDialogStore({ directory: root, staleLockMs: 1, lockTimeoutMs: 20, lockRetryMs: 5 });
  try {
    const path = (store as any).recordPath(key) as string; const lock = `${path}.lock`;
    await mkdir(dirname(path), { recursive: true }); await writeFile(lock, "original-owner\n");
    await utimes(lock, new Date(0), new Date(0));
    await assert.rejects(store.put(key, dialog("first")), /Timed out waiting/);
    assert.equal(await readFile(lock, "utf8"), "original-owner\n");
    assert.deepEqual(await store.list(key), []);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("File dialog ordinary exclusive lock serializes two registrations", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "file-lock-normal-"));
  try {
    const first = new FileGatewayUserDialogStore({ directory: root });
    const second = new FileGatewayUserDialogStore({ directory: root });
    await Promise.all([first.put(key, dialog("first")), second.put(key, dialog("second"))]);
    assert.deepEqual((await first.list(key)).map(item => item.request.requestId).sort(), ["first", "second"]);
  } finally { await rm(root, { recursive: true, force: true }); }
});
