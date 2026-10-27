import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { FileSessionStore, type SessionStoreSnapshot } from "../../packages/sdk/src/session-store.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";

test("W6 SDK mirror replace and unsupported versions preserve original native transcript authority", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "sdk-mirror-authority-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "original-session" });
  try {
    await storage.restore();
    await storage.events.append("original-session", "original-turn", { type: "accepted_input",
      messages: [{ role: "user", content: [{ type: "text", text: "original native input" }] }] });
    const facts = await storage.events.read();
    const bytes = await readFile(storage.transcriptPath);
    const mirrorRoot = join(root, "client-mirror");
    const mirror = new FileSessionStore({ rootDir: mirrorRoot });
    const key = { projectKey: root, sessionId: "original-session" };
    await mirror.append(key, [{ type: "sdk_event", uuid: "original-mirror", event: { type: "turn.started", runId: "original-turn" } }]);
    const snapshot = await mirror.exportSession(key); assert.ok(snapshot);
    await mirror.importSession({ ...snapshot, entries: [{ type: "accepted_input", uuid: "forged-mirror",
      messages: [{ role: "user", content: [{ type: "text", text: "forged input" }] }] }] }, { mode: "replace" });
    assert.deepEqual((await mirror.load(key))?.map(entry => entry.uuid), ["forged-mirror"]);
    assert.deepEqual(await storage.events.read(), facts);
    assert.deepEqual(await readFile(storage.transcriptPath), bytes);
    const replaced = await mirror.exportSession(key); assert.ok(replaced);
    for (const version of [0, 2]) {
      await assert.rejects(mirror.importSession({ ...replaced, schemaVersion: version } as unknown as SessionStoreSnapshot,
        { mode: "replace" }), { code: "SESSION_STORE_INVALID", message: "SessionStore snapshot has an unsupported schemaVersion." });
      assert.deepEqual(await mirror.exportSession(key), replaced);
    }
    const path = join(mirrorRoot, `project-${Buffer.from(root).toString("base64url")}`,
      `session-${Buffer.from(key.sessionId).toString("base64url")}`, "session.json");
    const unsupported = JSON.stringify({ ...replaced, schemaVersion: 2 });
    await writeFile(path, unsupported);
    const reloaded = new FileSessionStore({ rootDir: mirrorRoot });
    await assert.rejects(reloaded.load(key), { code: "SESSION_STORE_INVALID" });
    assert.equal(await readFile(path, "utf8"), unsupported);
    assert.deepEqual(await storage.events.read(), facts);
    assert.deepEqual(await readFile(storage.transcriptPath), bytes);
  } finally {
    await storage.dispose(); await rm(root, { recursive: true, force: true });
  }
});
