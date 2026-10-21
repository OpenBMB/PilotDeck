import assert from "node:assert/strict";
import test from "node:test";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { McpClient, McpClientError } from "../../src/mcp/client/McpClient.js";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";

function capture(throwingSink: boolean) {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ sessionId: "session", operationId: "discovery" }, {
    emit(record) {
      records.push(record);
      if (throwingSink) throw new Error("private-sink-diagnostic");
    },
  });
  return { records, observation };
}

function checkRecords(records: RuntimeRecord[], names: string[], level: string) {
  assert.deepEqual(records.map(record => record.name), names);
  for (const record of records) {
    assert.equal(record.data.level, level);
    assert.equal((record.data.fields as Record<string, unknown>).serverId, "server");
    assert.equal(record.correlation.sessionId, "session");
    assert.equal(record.correlation.operationId, "discovery");
  }
  assert.doesNotMatch(JSON.stringify(records), /private-|password|credential/);
}

test("runtime discovery failure logs warn and retains its safe fallback even when the log sink throws", async () => {
  for (const throwingSink of [false, true]) {
    const { records, observation } = capture(throwingSink);
    const runtime = new McpRuntime([{ id: "server", transport: "stdio", command: "unused" }]);
    const client = runtime.getClient("server")!;
    client.getStatus = () => "ready";
    client.listTools = async () => { throw new Error("private-password"); };
    const result = await observation.run(() => runtime.discoverTools({ serverIds: ["server"] }));
    assert.deepEqual(result, { servers: [{ serverId: "server", status: "error", tools: [], error: "MCP tool discovery failed." }] });
    checkRecords(records, ["mcp.runtime.discovery_failed"], "warn");
    assert.equal(observation.droppedRecords, throwingSink ? 1 : 0);
  }
});

test("runtime discovery cancellation logs debug and rethrows the exact reason even when the log sink throws", async () => {
  for (const throwingSink of [false, true]) {
    const { records, observation } = capture(throwingSink);
    const runtime = new McpRuntime([{ id: "server", transport: "stdio", command: "unused" }]);
    const client = runtime.getClient("server")!;
    const controller = new AbortController();
    const reason = new Error("private-cancellation");
    client.getStatus = () => "ready";
    client.listTools = async () => { controller.abort(reason); throw new Error("private-sdk-wrapper"); };
    await observation.run(() => assert.rejects(runtime.discoverTools({ serverIds: ["server"], signal: controller.signal }), error => error === reason));
    checkRecords(records, ["mcp.runtime.discovery_cancelled"], "debug");
    assert.equal(observation.droppedRecords, throwingSink ? 1 : 0);
  }
});

for (const cancelled of [false, true]) {
  test(`client listTools ${cancelled ? "cancellation" : "failure"} preserves its error and cache behavior with working or throwing log sinks`, async () => {
    for (const throwingSink of [false, true]) {
      const { records, observation } = capture(throwingSink);
      const client = new McpClient({ id: "server", transport: "stdio", command: "unused" });
      const controller = new AbortController();
      const reason = new Error("private-cancellation");
      const failure = new McpClientError("private-credential", "mcp_call_failed", "server");
      let lists = 0;
      client.start = async () => {};
      // Isolate the original listTools/helper path from transport setup and timers.
      Object.assign(client, { client: { async listTools() {
        lists++;
        if (lists === 1) {
          if (cancelled) controller.abort(reason);
          throw failure;
        }
        return { tools: [] };
      } } });
      await observation.run(() => assert.rejects(client.listTools({ signal: controller.signal }), error => error === (cancelled ? reason : failure)));
      checkRecords(records, ["mcp.client.McpClient.callWithReconnect.catch274", "mcp.client.listTools.failed"], cancelled ? "debug" : "warn");
      assert.equal(observation.droppedRecords, throwingSink ? 2 : 0);
      assert.equal(lists, 1, "failure or cancellation must not add a retry");
      assert.deepEqual(await client.listTools(), []);
      assert.equal(lists, 2, "failed discovery must not seed the cache");
      assert.deepEqual(await client.listTools(), []);
      assert.equal(lists, 2, "successful discovery retains the original cache");
    }
  });
}
