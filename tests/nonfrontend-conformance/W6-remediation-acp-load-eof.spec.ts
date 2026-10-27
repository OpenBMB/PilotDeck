import assert from "node:assert/strict";
import test from "node:test";
import { PassThrough, Writable } from "node:stream";
import { AcpGatewayAdapter } from "../../src/adapters/acp/AcpGatewayAdapter.js";
import { AcpStdioTransport } from "../../src/adapters/acp/AcpStdioTransport.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const flushed = () => new Promise<void>(resolve => setImmediate(resolve));

test("W6 ACP EOF during held load history waits original write and rollback close with exact causes", { timeout: 10000 }, async () => {
  for (const rejectClose of [false, true]) {
    const writing = gate(), closing = gate(), releaseClose = gate();
    const input = new PassThrough();
    const messages: Record<string, any>[] = [];
    const cleanup = new Error("original EOF load close refused");
    let releaseWrite: () => void = () => {};
    let loads = 0, closes = 0, submits = 0, settled = false;
    let adapter!: AcpGatewayAdapter;
    const output = new Writable({ write(chunk, _encoding, callback) {
      const message = JSON.parse(String(chunk)); messages.push(message);
      if (message.method === "session/update") {
        releaseWrite = () => { releaseWrite = () => {}; callback(); }; writing.resolve();
      }
      else callback();
    } });
    const transport = new AcpStdioTransport({ input, output, createAdapter: callbacks => {
      adapter = new AcpGatewayAdapter({ ...callbacks, projectKey: "/project",
        async prepareSession(request) { return request; },
        async loadSession(request) {
          loads++; assert.equal(request.sessionKey, "saved");
          return { sessionKey: "saved", messages: [
            { role: "user", content: [{ type: "text", text: "first history" }] },
            { role: "assistant", content: [{ type: "text", text: "later history" }] },
          ] };
        },
        gateway: {
          async newSession() { assert.fail("EOF load must not create a session"); },
          async closeSession(request) {
            assert.deepEqual(request, { sessionKey: "saved", reason: "acp_load_failed" });
            closes++; closing.resolve(); await releaseClose.promise; if (rejectClose) throw cleanup;
          },
          async *submitTurn() { submits++; assert.fail("EOF load must not submit effects"); },
        },
      }); return adapter;
    } });
    const completed = transport.completed.catch(error => error);
    const send = (value: unknown) => input.write(JSON.stringify(value) + "\n");
    transport.start();
    send({ jsonrpc: "2.0", id: "init", method: "initialize", params: { protocolVersion: 1 } });
    await flushed(); assert.equal(messages[0].id, "init");
    send({ jsonrpc: "2.0", id: "load", method: "session/load",
      params: { sessionId: "saved", cwd: "/project", mcpServers: [] } });
    try {
      await writing.promise;
      const ended = new Promise<void>(resolve => input.once("end", resolve)); input.end(); await ended;
      const stopping = transport.stop(); assert.equal(transport.stop(), stopping);
      const outcome = stopping.then(() => { settled = true; return undefined; }, error => { settled = true; return error; });
      await flushed(); assert.equal(settled, false); assert.equal(closes, 0);
      releaseWrite(); await closing.promise; await flushed(); assert.equal(settled, false);
      await assert.rejects(adapter.loadSession({ sessionId: "late", cwd: "/project", mcpServers: [] }), { code: "INVALID_STATE" });
      releaseClose.resolve(); const failure = await outcome;
      assert.equal(failure.code, "result_unknown"); assert.equal(await completed, failure);
      assert.equal(await transport.stop().catch(error => error), failure);
      const disposal = await adapter.dispose().catch(error => error);
      assert.ok(failure.cause.errors.includes(disposal));
      const loadError = disposal.cause.errors[0];
      if (rejectClose) {
        assert.equal(loadError.code, "result_unknown");
        assert.equal(loadError.cause.errors[0].code, "INVALID_STATE");
        assert.equal(loadError.cause.errors[1], cleanup);
      } else assert.equal(loadError.code, "INVALID_STATE");
      assert.equal(messages.filter(message => message.method === "session/update").length, 1);
      assert.equal(messages.find(message => message.method === "session/update")?.params.sessionId, "saved");
      assert.equal(messages.some(message => message.id === "load"), false);
      assert.equal(loads, 1); assert.equal(closes, 1); assert.equal(submits, 0);
    } finally {
      releaseWrite(); releaseClose.resolve(); await transport.stop().catch(() => {}); await completed;
      input.destroy(); output.destroy();
    }
  }
});
