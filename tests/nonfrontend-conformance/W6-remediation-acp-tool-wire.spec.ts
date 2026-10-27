import assert from "node:assert/strict";
import test from "node:test";
import { PassThrough, Writable } from "node:stream";
import { AcpGatewayAdapter } from "../../src/adapters/acp/AcpGatewayAdapter.js";
import { AcpStdioTransport } from "../../src/adapters/acp/AcpStdioTransport.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

function harness(foreignFirstRun = false) {
  const input = new PassThrough();
  const messages: Record<string, any>[] = [];
  const runs: { runId: string; sessionKey: string }[] = [];
  const writeEntered = gate(), finallyEntered = gate(), releaseFinally = gate(), abortEntered = gate();
  let changed = gate(), releaseWrite: (() => void) | undefined;
  let sessions = 0, closes = 0, aborts = 0;
  const output = new Writable({ write(chunk, _encoding, callback) {
    const message = JSON.parse(String(chunk));
    messages.push(message);
    changed.resolve(); changed = gate();
    if (!foreignFirstRun && message.method === "session/update" && !releaseWrite) {
      let released = false;
      releaseWrite = () => { if (!released) { released = true; callback(); } }; writeEntered.resolve();
    } else callback();
  } });
  const transport = new AcpStdioTransport({ input, output, createAdapter: callbacks => new AcpGatewayAdapter({
    ...callbacks, projectKey: "/project",
    async prepareSession(request) { return { sessionKey: request.sessionKey }; },
    gateway: {
      async newSession() { return { sessionKey: `s${++sessions}` }; },
      async closeSession() { closes++; },
      async abortTurnWithConfirmation(request) {
        aborts++; abortEntered.resolve(); await releaseFinally.promise;
        return { ...request, request: "requested", cleanup: "normal_path_completed" };
      },
      async *submitTurn(request): AsyncIterable<GatewayEvent> {
        assert.equal(request.projectKey, "/project");
        assert.equal(request.workspaceCwd, "/project");
        assert.equal(request.canPrompt, false);
        assert.equal(request.canElicit, false);
        runs.push({ runId: request.runId!, sessionKey: request.sessionKey });
        const first = runs.length === 1;
        const runId = foreignFirstRun && first ? "foreign-run" : request.runId;
        try {
          yield { type: "tool_call_started", runId, toolCallId: "same-tool", name: "shell", argsPreview: "partial args" };
          yield { type: "tool_progress", runId: request.runId, toolCallId: "same-tool", toolName: "shell",
            message: "working", createdAt: "2026-10-23T00:00:00.000Z" };
          yield { type: "tool_call_finished", runId: request.runId, toolCallId: "same-tool", ok: false,
            resultPreview: "denied", errorCode: "permission_denied" };
          yield { type: "tool_result_detail_available", runId: request.runId, toolCallId: "same-tool",
            fullText: "original detail", resultPath: "/never-open" };
          yield { type: "turn_completed", runId: request.runId, resultType: "success", finishReason: "completed", usage: {} };
        } finally {
          if (first) { finallyEntered.resolve(); await releaseFinally.promise; }
        }
      },
    },
  }) });
  transport.start();
  const send = (message: unknown) => input.write(`${JSON.stringify(message)}\n`);
  const wait = async (predicate: (message: Record<string, any>) => boolean) => {
    for (;;) {
      const found = messages.find(predicate);
      if (found) return found;
      await changed.promise;
    }
  };
  const newSession = async (id: string) => {
    send({ jsonrpc: "2.0", id, method: "session/new", params: { cwd: "/project", mcpServers: [] } });
    return (await wait(message => message.id === id)).result.sessionId as string;
  };
  const initialize = async () => {
    send({ jsonrpc: "2.0", id: "init", method: "initialize", params: { protocolVersion: 1 } });
    assert.equal((await wait(message => message.id === "init")).result.protocolVersion, 1);
  };
  const prompt = (id: string, sessionId: string) => send({ jsonrpc: "2.0", id, method: "session/prompt",
    params: { sessionId, prompt: [{ type: "text", text: "inspect original facts" }] } });
  const stop = async () => {
    releaseWrite?.(); releaseFinally.resolve();
    try { await transport.stop(); } finally { input.destroy(); output.destroy(); }
  };
  return { messages, runs, writeEntered, finallyEntered, releaseFinally, abortEntered,
    releaseWrite: () => { assert.ok(releaseWrite); releaseWrite(); },
    initialize, newSession, prompt, wait, stop, counts: () => ({ closes, aborts }) };
}

test("W6 ACP tool wire preserves original identities and waits write and iterator cleanup before one terminal", { timeout: 10000 }, async () => {
  const f = harness();
  try {
    await f.initialize(); const session = await f.newSession("new");
    f.prompt("first", session); await f.writeEntered.promise;
    assert.equal(f.messages.filter(message => message.method === "session/update").length, 1);
    assert.equal(f.messages.some(message => message.id === "first"), false);
    f.releaseWrite(); await f.finallyEntered.promise;
    assert.equal(f.messages.some(message => message.id === "first"), false);
    f.releaseFinally.resolve();
    assert.equal((await f.wait(message => message.id === "first")).result.stopReason, "end_turn");
    f.prompt("second", session);
    assert.equal((await f.wait(message => message.id === "second")).result.stopReason, "end_turn");
    assert.equal(f.runs.length, 2); assert.notEqual(f.runs[0]!.runId, f.runs[1]!.runId);
    const updates = f.messages.filter(message => message.method === "session/update");
    assert.equal(updates.length, 8);
    for (const [index, run] of f.runs.entries()) {
      const selected = updates.slice(index * 4, index * 4 + 4);
      assert.ok(selected.every(message => message.params.sessionId === session));
      const [start, progress, finish, detail] = selected.map(message => message.params.update);
      assert.ok([start, progress, finish, detail].every(update => update.toolCallId === JSON.stringify([run.runId, "same-tool"])));
      assert.deepEqual([start.sessionUpdate, progress.sessionUpdate, finish.sessionUpdate, detail.sessionUpdate],
        ["tool_call", "tool_call_update", "tool_call_update", "tool_call_update"]);
      assert.deepEqual([start.status, progress.status, finish.status], ["pending", "in_progress", "failed"]);
      assert.match(JSON.stringify(start.content), /Arguments preview/);
      assert.match(JSON.stringify(finish.content), /Result preview/);
      assert.match(JSON.stringify(detail.content), /original detail/);
      assert.equal(Object.hasOwn(start, "rawInput"), false);
      assert.equal(Object.hasOwn(finish, "rawOutput"), false);
      assert.equal(Object.hasOwn(detail, "status"), false);
    }
    for (const id of ["first", "second"]) assert.equal(f.messages.filter(message => message.id === id).length, 1);
    assert.equal(f.counts().aborts, 0);
  } finally { await f.stop(); }
  assert.equal(f.counts().closes, 1);
});

test("W6 ACP tool wire refuses foreign run facts without replay and a fresh bound session remains usable", { timeout: 10000 }, async () => {
  const f = harness(true);
  try {
    await f.initialize(); const session = await f.newSession("new");
    f.prompt("foreign", session); await f.abortEntered.promise; await f.finallyEntered.promise;
    assert.equal(f.messages.some(message => message.method === "session/update"), false);
    assert.equal(f.messages.some(message => message.id === "foreign"), false);
    f.releaseFinally.resolve();
    const refused = await f.wait(message => message.id === "foreign");
    assert.equal(refused.error.code, 1000);
    assert.equal(refused.error.data.pilotdeck.code, "result_unknown");
    assert.equal(refused.error.data.pilotdeck.requiresHostCheck, true);
    f.prompt("reuse", session);
    assert.equal((await f.wait(message => message.id === "reuse")).error.data.pilotdeck.code, "result_unknown");
    assert.equal(f.runs.length, 1); assert.equal(f.counts().aborts, 1);
    const fresh = await f.newSession("fresh"); assert.notEqual(fresh, session);
    f.prompt("recovery", fresh);
    assert.equal((await f.wait(message => message.id === "recovery")).result.stopReason, "end_turn");
    assert.equal(f.runs.length, 2);
    const updates = f.messages.filter(message => message.method === "session/update");
    assert.equal(updates.length, 4);
    assert.ok(updates.every(message => message.params.sessionId === fresh
      && message.params.update.toolCallId === JSON.stringify([f.runs[1]!.runId, "same-tool"])));
    assert.equal(f.messages.filter(message => message.id === "foreign").length, 1);
    assert.equal(f.counts().aborts, 1);
  } finally {
    // An uncertain original binding cannot claim successful connection disposal.
    await assert.rejects(f.stop(), { code: "result_unknown" });
  }
  assert.equal(f.counts().closes, 1);
});
