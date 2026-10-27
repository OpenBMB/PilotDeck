import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import { HostedHookServer } from "../../packages/sdk/src/hook-server.js";

test("hosted hook synchronous callback failure releases its parent abort listener", async () => {
  let parent: AbortController | undefined;
  const original = new Error("synchronous callback failure");
  const server = new HostedHookServer({ PreToolUse: [{ hooks: [() => {
    parent = [...(server as unknown as { activeCalls: Set<AbortController> }).activeCalls][0];
    throw original;
  }] }] });
  const endpoint = await server.start();
  try {
    const response = await fetch(`${endpoint.url}?event=PreToolUse&matcher=0`, { method: "POST",
      headers: { ...endpoint.headers, "content-type": "application/json" },
      body: JSON.stringify({ hook_event_name: "PreToolUse", session_id: "session", transcript_path: "/unused", cwd: "/unused" }) });
    assert.equal(response.status, 500);
    assert.equal((await response.json() as { error: string }).error, original.message);
    assert.ok(parent);
    assert.equal(getEventListeners(parent.signal, "abort").length, 0);
  } finally { await server.close(); }
});
