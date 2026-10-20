import assert from "node:assert/strict";
import test from "node:test";
import { logCaughtError } from "../src/catch-logging.js";
import { GatewayTransport } from "../src/transport.js";
import { PilotDeckEmbeddedTransport } from "../src/embedded.js";

test("SDK catch diagnostics use stderr console, explicit levels and safe correlation", t => {
  const writes: string[] = [];
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  t.mock.method(process.stdout, "write", () => { assert.fail("protocol stdout was used"); });
  const original = Object.assign(new Error("token=private"), { code: "ENOENT" });
  logCaughtError("mirror.persist", original, "warn", { sessionId: "session" });
  logCaughtError("mirror.probe", original, "debug");
  assert.match(writes[0]!, /^\[pilotdeck-sdk:warn\] mirror\.persist /);
  assert.match(writes[1]!, /^\[pilotdeck-sdk:debug\] mirror\.probe /);
  assert.match(writes[0]!, /"sessionId":"session"/);
  assert.equal(writes.join("").includes("private"), false);
});

test("SDK logging failure is bounded and preserves the original throw and fallback", t => {
  const original = new Error("business failure");
  const writes: string[] = [];
  t.mock.method(process.stderr, "write", () => { throw new Error("stderr unavailable"); });
  assert.throws(() => {
    try { throw original; } catch (error) { logCaughtError("transport.send", error); throw error; }
  }, error => error === original);
  assert.deepEqual(writes, []);
  const fallback = (() => { try { throw original; } catch (error) { logCaughtError("mirror.read", error); return null; } })();
  assert.equal(fallback, null);
  assert.doesNotThrow(() => logCaughtError("mirror.hostile", { get code() { throw original; } }));
});

test("SDK request and stream catches retain the actual wire request identity", async t => {
  const entries: string[] = [];
  const sentIds: string[] = [];
  const original = new Error("send failed");
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => {
    const line = String(value);
    const start = line.indexOf("{");
    if (start >= 0) entries.push(JSON.parse(line.slice(start)).requestId);
    return true;
  });
  const failSend = (raw: string) => {
    sentIds.push((JSON.parse(raw) as { id: string }).id);
    throw original;
  };
  const remote = new GatewayTransport({ url: "ws://unused", token: "test" });
  Object.assign(remote, { socket: { readyState: 1, send: failSend, close() {} } });
  const embedded = new PilotDeckEmbeddedTransport({
    token: "test",
    endpoint: {
      sendToGateway: failSend,
      onGatewayMessage: () => () => {},
      onGatewayClose: () => () => {},
      close() {},
    },
  });
  for (const transport of [remote, embedded]) {
    const preservesError = (error: unknown) => error === original || (transport === embedded && error instanceof Error && error.cause === original);
    await assert.rejects(transport.request("test.request", {}), preservesError);
    const stream = transport.stream("test.stream", {});
    await assert.rejects(stream[Symbol.asyncIterator]().next(), preservesError);
    transport.close();
  }
  assert.equal(entries.length, 4);
  assert.deepEqual(entries, sentIds);
});
