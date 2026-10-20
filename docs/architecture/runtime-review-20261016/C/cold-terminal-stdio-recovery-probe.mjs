import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TurnRunner } from "../../../../src/agent/turn/TurnRunner.ts";
import { JsonlTranscriptWriter } from "../../../../src/session/transcript/JsonlTranscriptWriter.ts";
import { readTranscript } from "../../../../src/session/transcript/TranscriptReader.ts";
import { SessionAgentLoopOperationLedger } from "../../../../src/agent/modules/transport/sessionOperationLedger.ts";
import { createStdioAgentLoopSidecarConnectionFactory } from "../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts";
import { createAgentLoopSidecarRuntimeFactory } from "../../../../src/agent/modules/transport/agentLoopSidecarClient.ts";
import { createSidecarModuleComposition } from "../../../../src/agent/modules/transport/sidecarHostModulePorts.ts";
import { createDefaultPermissionContext } from "../../../../src/permission/index.ts";

export async function probeColdOperationStdioRecovery({ ledger, identity, recovery, abortAfterHandshake = false, hostTurnReplay }) {
  assert.ok(["terminal", "incomplete", "result_unknown"].includes(recovery.state));
  assert.ok(!abortAfterHandshake || ["result_unknown", "incomplete"].includes(recovery.state));
  const abortController = new AbortController();
  assert.ok(!hostTurnReplay || abortAfterHandshake);
  const sent = [], received = [], queries = [];
  const calls = { start: 0, accept: 0, terminal: 0, model: 0, tool: 0 };
  let connection, childExit;
  const transport = createStdioAgentLoopSidecarConnectionFactory({ command: process.execPath,
    args: ["--import", "tsx", "src/cli/pilotdeck-agent-loop-sidecar.ts"], cwd: process.cwd(),
    env: process.env, killTimeoutMs: 1500 });
  const operationLedger = {
    recover(input) { queries.push(structuredClone(input)); return ledger.recover(input); },
    ...Object.fromEntries(["start", "accept", "terminal"].map(method => [method, () => {
      calls[method]++; throw Error(`recovery must not call ledger.${method}`);
    }])),
  };
  const runner = createAgentLoopSidecarRuntimeFactory({ transportContext: { operationLedger },
    connect: async input => {
      connection = await transport(input);
      childExit = new Promise((resolve, reject) => {
        connection.child.once("error", reject);
        connection.child.once("exit", (code, signal) => resolve({ code, signal }));
      });
      return {
        send(message) { sent.push(structuredClone(message)); return connection.send(message); },
        close(reason) { return connection.close(reason); },
        async *receive() { for await (const message of connection.receive()) {
          received.push(structuredClone(message));
          if (abortAfterHandshake && message.kind === "response" && sent.at(-1)?.method === "capabilities") {
            abortController.abort("c-cold-recovery-handshake-abort");
          }
          yield message;
        } },
      };
    },
  })({ config: { provider: "audit", model: "unused", cwd: process.cwd(), permissionMode: "default",
    agentLoop: { preset: "legacy" },
    permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) },
    sidecarModules: createSidecarModuleComposition({
      model: {
        async prepare() { calls.model++; throw Error("cold recovery must not prepare model"); },
        async *stream() { calls.model++; throw Error("cold recovery must not stream model"); },
      },
      toolExecution: { list: () => [], executeAll: async () => {
        calls.tool++; throw Error("cold recovery must not execute tools");
      } },
    }),
  });
  const timeout = setTimeout(() => connection?.child.kill("SIGKILL"), 30000);
  const events = [];
  let result, failure, shadowRoot, writer, shadowObservation;
  try {
    let iterator;
    if (hostTurnReplay) {
      const original = await readFile(hostTurnReplay.path, "utf8");
      shadowRoot = await mkdtemp(join(tmpdir(), "c-cold-host-replay-"));
      const path = join(shadowRoot, "transcript.jsonl");
      await writeFile(path, original);
      const history = await readTranscript(path);
      const accepted = history.entries.find(entry => entry.type === "accepted_input");
      assert.equal(accepted.messages.length, 1);
      assert.equal(accepted.messages[0].role, "user");
      writer = new JsonlTranscriptWriter({path});
      const last = history.entries.at(-1);
      writer.restoreState(last.sequence,last.entryId);
      const host = new TurnRunner(runner,writer,undefined,undefined,undefined,
        {cwd:process.cwd(),transcriptPath:path,collectFileArtifacts:false}, {autoGenerateSessionTitle:false});
      shadowObservation = {path,original,entryCount:history.entries.length,
        priorResults:history.entries.filter(entry=>entry.type==="turn_result").map(entry=>entry.result)};
      iterator = host.run({sessionId:identity.sessionId,turnId:identity.turnId,messages:[],
        input:{type:"blocks",content:accepted.messages[0].content},abortSignal:abortController.signal,
        execution:{runId:identity.runId,operationId:identity.operationId,
          ...(identity.idempotencyKey?{idempotencyKey:identity.idempotencyKey}:{})},
        workspaceId:"c-cold-terminal-recovery"});
    } else iterator = runner.run({ turn: { sessionId: identity.sessionId, turnId: identity.turnId, messages: [] },
      execution: { workspaceId: "c-cold-terminal-recovery", abortSignal: abortController.signal, identity: {
        runId: identity.runId, operationId: identity.operationId,
        ...(identity.idempotencyKey ? { idempotencyKey: identity.idempotencyKey } : {}),
      } } });
    while (true) {
      const next = await iterator.next();
      if (next.done) { result = next.value; break; }
      events.push(next.value);
    }
  } catch (error) {
    failure = error;
  } finally {
    try { await connection?.close(); } finally { clearTimeout(timeout); }
    if (writer) await writer.close();
    if (shadowRoot) {
      try {
        const history = await readTranscript(shadowObservation.path);
        const added = history.entries.slice(shadowObservation.entryCount);
        const results = history.entries.filter(entry=>entry.type==="turn_result").map(entry=>entry.result);
        const hadResult = shadowObservation.priorResults.length > 0;
        if (hadResult) assert.deepEqual(results,shadowObservation.priorResults);
        else {
          assert.equal(results.length,1);
          assert.equal(results[0].type,"aborted");
          assert.deepEqual(results[0],result.result);
        }
        const shadowLedger = new SessionAgentLoopOperationLedger({sessionId:identity.sessionId,
          restoredEntries:history.entries,transcript:{recordSessionEvent(){throw Error("shadow reader must not write");}}});
        assert.deepEqual(shadowLedger.recover(identity),recovery);
        assert.equal(await readFile(hostTurnReplay.path,"utf8"),shadowObservation.original);
        shadowObservation = {originalEntryCount:shadowObservation.entryCount,entryCount:history.entries.length,
          appendedTypes:added.map(entry=>entry.type),resultTypes:results.map(value=>value.type),hadResult,
          resultCommit:added.find(entry=>entry.type==="turn_result")?.runtimeCommit,
          originalFileUnchanged:true,resultUnchanged:hadResult,shadowRecovery:shadowLedger.recover(identity),
          diagnostics:history.diagnostics};
      } finally {await rm(shadowRoot,{recursive:true,force:true});}
    }
  }
  const exit = await childExit;
  assert.deepEqual(exit, { code: 0, signal: null });
  assert.equal(queries.length, abortAfterHandshake ? 0 : 1);
  const query = queries[0];
  if (query) {
    for (const key of ["runId", "operationId", "sessionId", "turnId", "idempotencyKey"]) {
      assert.equal(query[key], identity[key]);
    }
    assert.notEqual(query.requestId, identity.requestId);
    assert.notEqual(query.binding.moduleInstanceId, identity.binding.moduleInstanceId);
    assert.notEqual(query.binding.connectionGeneration, identity.binding.connectionGeneration);
  }
  assert.deepEqual(sent.map(message => message.method), ["hello", "capabilities"]);
  assert.equal(received.filter(message => message.kind === "response").length, 2);
  assert.equal(received.filter(message => message.method === "module_call").length, 0);
  assert.deepEqual(calls, { start: 0, accept: 0, terminal: 0, model: 0, tool: 0 });
  if (hostTurnReplay) {
    if (shadowObservation.hadResult) {
      assert.equal(failure?.message,"Commit operation payload conflict");
      assert.equal(result,undefined);
      assert.equal(events.filter(event=>event.type==="turn_completed").length,0);
    } else {
      assert.equal(failure,undefined);
      assert.equal(result.result.type,"aborted");
      assert.deepEqual(result.result.usage,{});
      assert.equal(result.result.turns,0);
      const terminals=events.filter(event=>event.type==="turn_completed");
      assert.equal(terminals.length,1);
      assert.deepEqual(terminals[0].result,result.result);
    }
    assert.deepEqual(ledger.recover(identity),recovery);
  } else if (abortAfterHandshake) {
    assert.equal(abortController.signal.aborted, true);
    assert.equal(failure, undefined);
    assert.equal(result.result.type, "aborted");
    assert.equal(result.result.stopReason, "aborted_streaming");
    assert.equal(result.result.sessionId, identity.sessionId);
    assert.equal(result.result.turnId, identity.turnId);
    assert.equal(result.result.turns, 0);
    assert.deepEqual(result.result.usage, {});
    assert.deepEqual(result.messages, []);
    assert.deepEqual(events, []);
    assert.deepEqual(ledger.recover(identity), recovery);
  } else if (recovery.state === "terminal") {
    assert.equal(failure, undefined);
    assert.deepEqual(result.result, recovery.resolution.result);
    assert.deepEqual(result.messages, recovery.resolution.messages);
    assert.equal(events.length, 1);
    assert.equal(events[0].type, "turn_completed");
    assert.deepEqual(events[0].result, recovery.resolution.result);
  } else {
    assert.equal(failure?.message, recovery.state === "incomplete"
      ? "A recovered sidecar operation is incomplete and cannot be safely re-executed."
      : "A recovered sidecar operation has an unknown terminal and cannot be safely re-executed.");
    assert.equal(result, undefined);
    assert.deepEqual(events, []);
    assert.deepEqual(ledger.recover(query), recovery);
  }
  return { hostPid: process.pid, sidecarPid: connection.child.pid, exit, query, recoverCalls: queries.length,
    sentMethods: sent.map(message => message.method), responseCount: 2, moduleCalls: 0, calls,
    events: events.map(event => event.type),
    ...(hostTurnReplay ? {hostTurnReplay:shadowObservation,
      ...(failure?{error:{name:failure.name,message:failure.message}}:{returnedResult:result.result}),
      resultAbsent:result===undefined,recoveryState:recovery.state,recoveryUnchanged:true}
      : abortAfterHandshake ? { abortAfterHandshake: true, returnedResult: result.result,
      returnedMessages: result.messages, recoveryState: recovery.state, recoveryUnchanged: true }
      : recovery.state === "terminal" ? { fullResultMessagesEqual: true, usage: result.result.usage }
      : { recoveryState: recovery.state, error: { name: failure.name, message: failure.message,
        code: failure.code ?? null }, resultAbsent: true, recoveryUnchanged: true }) };
}
