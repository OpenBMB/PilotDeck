import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import test from "node:test";
import { AgentLoopSidecarServer } from "../../src/agent/modules/transport/agentLoopSidecarServer.js";

for (const preceding of [[], ["hello"], ["capabilities"]]) {
  test(`W4 execute requires hello and capabilities (preceding=${preceding.join(",") || "none"})`, async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    output.resume();
    let executions = 0;
    const server = new AgentLoopSidecarServer(() => {
      executions += 1;
      throw new Error("W4 sentinel: execution factory reached");
    });
    const serving = server.serve(input, output);
    try {
      for (const method of preceding) {
        input.write(JSON.stringify({ kind: "request", messageId: method, method, payload: {} }) + "\n");
      }
      input.end(JSON.stringify({
        kind: "request", messageId: "execute", method: "execute",
        runId: "w4-run", operationId: "w4-operation", requestId: "w4-request", payload: {},
      }) + "\n");
      await serving;
      assert.equal(executions, 0, "SOP step 1: execute must wait for hello/capabilities");
    } finally {
      input.destroy();
      await server.close();
      output.destroy();
    }
  });
}
