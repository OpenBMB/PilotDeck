import assert from "node:assert/strict";
import test from "node:test";
import { isModelCleanupFailure } from "../../src/model/streaming/cleanupErrorSource.js";
import { logCatch } from "../../src/telemetry/catchLog.js";

test("catch logger emits structured stderr without arbitrary error payloads or stdout", () => {
  const writes: string[] = [];
  const original = process.stderr.write;
  process.stderr.write = ((chunk: string) => { writes.push(chunk); return true; }) as typeof process.stderr.write;
  try {
    logCatch("warn", "test.operation", Object.assign(new Error("authorization=secret-token"), { code: "E_TEST" }), {
      sessionId: "session-1", operationId: "op-1", providerId: "provider-1", turnId: "turn-1",
    });
  } finally {
    process.stderr.write = original;
  }
  assert.equal(writes.length, 1);
  const entry = JSON.parse(writes[0]!);
  assert.deepEqual(entry, {
    source: "pilotdeck.catch", level: "warn", operation: "test.operation",
    sessionId: "session-1", operationId: "op-1", providerId: "provider-1", turnId: "turn-1",
    error: { name: "Error", code: "E_TEST" },
  });
  assert.equal(isModelCleanupFailure(entry), false);
});

test("catch logger normalizes malformed error identifiers", () => {
  const writes: string[] = [];
  const original = process.stderr.write;
  process.stderr.write = ((chunk: string) => { writes.push(chunk); return true; }) as typeof process.stderr.write;
  try {
    const error = Object.assign(new Error("business payload must not be logged"), {
      name: "Remote Error\nwith payload",
      code: "ERR/SECRET token",
    });
    logCatch("warn", "test.normalized", error);
  } finally {
    process.stderr.write = original;
  }
  const entry = JSON.parse(writes[0]!);
  assert.deepEqual(entry.error, { name: "Remote_Error_with_payload", code: "ERR_SECRET_token" });
  assert.equal(JSON.stringify(entry).includes("business payload"), false);
});

test("catch logger does not recurse when stderr fails", () => {
  let calls = 0;
  const original = process.stderr.write;
  process.stderr.write = (() => { calls += 1; throw new Error("stderr unavailable"); }) as typeof process.stderr.write;
  try { logCatch("error", "test.stderr", new Error("failure")); }
  finally { process.stderr.write = original; }
  assert.equal(calls, 2);
});

test("catch logger contains hostile error and context getters", () => {
  const writes: string[] = [];
  const original = process.stderr.write;
  process.stderr.write = ((chunk: string) => { writes.push(chunk); return true; }) as typeof process.stderr.write;
  const hostile = new Error("original failure");
  Object.defineProperties(hostile, {
    name: { get() { throw new Error("name getter failed"); } },
    code: { get() { throw new Error("code getter failed"); } },
    message: { get() { throw new Error("message getter failed"); } },
  });
  const context = {} as { operationId: string };
  Object.defineProperty(context, "operationId", { get() { throw new Error("context getter failed"); } });
  try { logCatch("error", "test.hostile", hostile, context); }
  finally { process.stderr.write = original; }
  assert.equal(writes.length, 1);
  assert.deepEqual(JSON.parse(writes[0]!), {
    source: "pilotdeck.catch", level: "error", operation: "test.hostile",
    error: { name: "unavailable" },
  });
});

test("catch logger cannot replace the caller's original fallback or throw", () => {
  const original = new Error("original failure");
  const fallback = (() => {
    try {
      throw original;
    } catch (caught) {
      const hostile = Object.create(original) as Error;
      Object.defineProperty(hostile, "message", { get() { throw new Error("message getter failed"); } });
      logCatch("error", "test.original-behavior", hostile);
      return { caught, value: "fallback" };
    }
  })();
  assert.equal(fallback.caught, original);
  assert.equal(fallback.value, "fallback");
});

test("getter, proxy, serialization and stderr failures preserve original throw and fallback", () => {
  const originalWrite = process.stderr.write;
  const originalStringify = JSON.stringify;
  const originalFailure = new Error("caller failure");
  const hostile = new Error();
  for (const property of ["name", "code", "message"]) {
    Object.defineProperty(hostile, property, { get() { throw new Error("getter failure"); } });
  }
  const context = new Proxy({}, { ownKeys() { throw new Error("context failure"); } });
  const errorProxy = new Proxy({}, { getPrototypeOf() { throw new Error("prototype failure"); } });
  let writes = 0;
  process.stderr.write = (() => { writes += 1; throw new Error("stderr failure"); }) as typeof process.stderr.write;
  try {
    for (const error of [hostile, errorProxy]) {
      const invoke = (rethrow: boolean) => {
        try { throw originalFailure; }
        catch (caught) {
          logCatch("error", "test.caller", error, context);
          if (rethrow) throw caught;
          return "fallback";
        }
      };
      assert.equal(invoke(false), "fallback");
      assert.throws(() => invoke(true), (error) => error === originalFailure);
    }
    JSON.stringify = (() => { throw new Error("serialization failure"); }) as typeof JSON.stringify;
    assert.doesNotThrow(() => logCatch("error", "test.serialization", hostile, context));
    assert.equal(writes, 9);
  } finally {
    JSON.stringify = originalStringify;
    process.stderr.write = originalWrite;
  }
});
