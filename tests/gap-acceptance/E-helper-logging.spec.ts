import assert from "node:assert/strict";
import test from "node:test";
import { logCaughtError as hostLog } from "../../src/composition/catchLogging.js";
import { logCaughtError as sdkLog } from "../../packages/sdk/src/catch-logging.js";

test("approved host and package helpers keep original throws and never recurse on stderr failure", t => {
  const output: string[] = [];
  const original = new Error("original business error");
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { output.push(String(value)); return true; });
  for (const log of [hostLog, sdkLog]) {
    assert.throws(() => { try { throw original; } catch (error) {
      log("E.helper.original", error, "warn", { sessionId: "session" }); throw error;
    } }, error => error === original);
  }
  assert.equal(output.length, 2); assert.ok(output.every(line => line.includes("E.helper.original") && line.includes("session")));
  let attempts = 0;
  t.mock.method(process.stderr, "write", () => { attempts++; throw new Error("stderr failed"); });
  for (const log of [hostLog, sdkLog]) assert.doesNotThrow(() => log("E.helper.failed", original));
  assert.equal(attempts, 4, "one primary and one final fallback per helper, without recursion");
});
