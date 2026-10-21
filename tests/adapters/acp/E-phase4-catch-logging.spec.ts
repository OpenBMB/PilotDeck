import assert from "node:assert/strict";
import test from "node:test";
import { PassThrough } from "node:stream";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { AcpStdioTransport } from "../../../src/adapters/acp/AcpStdioTransport.js";
import { AcpGatewayAdapter } from "../../../src/adapters/acp/AcpGatewayAdapter.js";

function logs() {
  const records: RuntimeRecord[] = []; const observation = new RuntimeObservation({}, { emit(record) { records.push(record); } });
  return { records, observation, named: (name: string) => records.filter(record => record.name === name) };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

test("explicit stop logs sync disposal, each cleanup rejection and completed failure without changing its shared result", async () => {
  const failure = Object.assign(new Error("private-dispose"), { code: "DISPOSE_FAILED" }); const log = logs();
  const input = new PassThrough(); const output = new PassThrough(); let bytes = ""; output.on("data", chunk => { bytes += chunk; });
  await log.observation.run(async () => {
    const transport = new AcpStdioTransport({ input, output, createAdapter: () => ({
      initialize: () => { throw new Error("unused"); }, newSession: async () => { throw new Error("unused"); },
      prompt: async () => { throw new Error("unused"); }, cancel: async () => {}, dispose() { throw failure; },
    }) });
    transport.start(); const stopping = transport.stop(); assert.equal(transport.stop(), stopping);
    const [stopped, completed] = await Promise.allSettled([stopping, transport.completed]);
    assert.equal(stopped.status, "rejected"); assert.equal(completed.status, "rejected");
    if (stopped.status === "rejected" && completed.status === "rejected") assert.equal(stopped.reason, completed.reason);
    await tick();
  });
  for (const name of ["acp.transport.adapter_dispose", "acp.transport.cleanup", "acp.transport.stop", "acp.transport.completed"]) {
    assert.equal(log.named(name).length, 1); assert.equal(log.named(name)[0].data.level, "warn");
  }
  assert.equal(bytes, ""); assert.equal(JSON.stringify(log.records).includes("private-dispose"), false);
});

test("cancel wait and allSettled failure diagnostics retain original cause and session/run", async () => {
  const failure = new Error("private-cancel"); const log = logs();
  const adapter = new AcpGatewayAdapter({ projectKey: "/project", gateway: {
    newSession: async () => ({ sessionKey: "s" }), closeSession: async () => {}, async *submitTurn() {},
  }, prepareSession: async () => ({ sessionKey: "s" }), sendUpdate: async () => {} });
  const active = { started: true, submitted: true, runId: "run", cancelRequested: false,
    cancellation: Promise.resolve().then(() => { throw failure; }), promise: Promise.resolve(), finished: Promise.resolve() };
  const owner = adapter as unknown as {
    cancelActive(sessionId: string, binding: object, active: object): Promise<void>;
    closeBindings(bindings: object[], preparing: Promise<undefined>[]): Promise<void>;
  };
  await log.observation.run(async () => {
    await assert.rejects(owner.cancelActive("s", {}, active), error => error === failure);
    await assert.rejects(owner.closeBindings([{ sessionId: "s", binding: {}, active }], []));
  });
  assert.equal(log.named("acp.cancel.wait").length, 2); assert.equal(log.named("acp.connection.active_release").length, 1);
  assert.deepEqual(log.named("acp.connection.active_release")[0].data.fields, { sessionId: "s", runId: "run", error: { name: "Error" } });
});

test("diagnostic sink failure preserves explicit shutdown rejection and produces no stdout bytes", async () => {
  const write = process.stderr.write; const failure = new Error("original"); const input = new PassThrough(); const output = new PassThrough();
  let bytes = ""; output.on("data", chunk => { bytes += chunk; });
  const observation = new RuntimeObservation({}, { emit() { throw new Error("logger failed"); } });
  process.stderr.write = (() => { throw new Error("stderr failed"); }) as typeof write;
  try {
    await observation.run(async () => {
      const transport = new AcpStdioTransport({ input, output, createAdapter: () => ({
        initialize: () => { throw failure; }, newSession: async () => { throw failure; }, prompt: async () => { throw failure; },
        cancel: async () => {}, dispose: async () => { throw failure; },
      }) });
      transport.start(); await assert.rejects(transport.stop()); await assert.rejects(transport.completed);
    });
    assert.equal(bytes, "");
  } finally { process.stderr.write = write; }
});

test("permission and error delivery catches explicitly log while writeTail failure preserves shutdown", async () => {
  for (const mode of ["permission", "error", "tail"] as const) {
    const log = logs(); const failure = new Error("private-delivery"); const input = new PassThrough(); const output = new PassThrough();
    await log.observation.run(async () => {
      const transport = new AcpStdioTransport({ input, output, createAdapter: () => ({
        initialize: () => { throw failure; }, newSession: async () => { throw failure; }, prompt: async () => { throw failure; },
        cancel: async () => {}, dispose: async () => {},
      }) });
      const owner = transport as unknown as {
        send(value: object): Promise<void>; respondError(id: string, code: number, message: string): void;
        requestPermission(input: object, signal: AbortSignal): Promise<unknown>; writeTail: Promise<void>;
      };
      transport.start();
      if (mode === "tail") {
        owner.writeTail = Promise.reject(failure);
        const sending = owner.send({ jsonrpc: "2.0", method: "session/update", params: {} });
        await assert.rejects(sending, error => error instanceof Error && error.cause === failure);
      } else {
        owner.send = async () => { throw failure; };
        if (mode === "permission") await assert.rejects(owner.requestPermission({ sessionId: "s" }, new AbortController().signal), error => error === failure);
        else owner.respondError("request", -32700, "Parse error");
      }
      await assert.rejects(transport.completed); await tick();
    });
    assert.equal(log.named(mode === "permission" ? "acp.transport.permission_delivery" : mode === "error" ? "acp.transport.error_delivery" : "acp.transport.output").length, 1);
  }
});
