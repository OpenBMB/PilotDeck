import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { pathToFileURL } from "node:url";
import { AgentLoopSidecarServer } from "../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { createSidecarExecution } from "../../src/cli/pilotdeck-agent-loop-default-factory.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";

const [root, mode] = process.argv.slice(2);
const oldRoot = "/tmp/pilotdeck-M1-lantay-45838cf-source";
const loadOld = (file: string) => import(pathToFileURL(join(oldRoot, file)).href);
const path = join(root, "history.jsonl");

async function run() {
  const { readTranscript: oldRead } = await loadOld("src/session/transcript/TranscriptReader.ts");
  if (mode === "read") {
    const before = await readFile(path);
    const expected = JSON.parse(await readFile(join(root, "saved-history.json"), "utf8"));
    const first = await oldRead(path); const second = await readTranscript(path);
    assert.deepEqual(first, expected); assert.deepEqual(second, expected);
    assert.deepEqual(await oldRead(path), first); assert.deepEqual(await readFile(path), before);
    assert.equal(first.entries.filter((entry: any) => entry.type === "assistant_message").length, 1);
    assert.equal(first.entries.filter((entry: any) => entry.type === "turn_result").length, 1);
    assert.ok(first.entries.every((entry: any) => entry.runtimeCommit === undefined));
    return { state: "cold-read-confirmed", entries: first.entries.length, assistantEntries: 1,
      receipt: "unavailable-in-original-host", bytesUnchanged: true, modelCalls: 0 };
  }
  assert.equal(mode, "write");
  const oldClient = await loadOld("src/agent/modules/transport/agentLoopSidecarClient.ts");
  const oldPorts = await loadOld("src/agent/modules/transport/sidecarHostModulePorts.ts");
  const { TurnRunner } = await loadOld("src/agent/turn/TurnRunner.ts");
  const { JsonlTranscriptWriter } = await loadOld("src/session/transcript/JsonlTranscriptWriter.ts");
  const input = new PassThrough(); const output = new PassThrough();
  const wire: any[] = [], sent: any[] = [], queue: any[] = [];
  let wake: (() => void) | undefined, ended = false, buffered = "", modelCalls = 0;
  output.on("data", chunk => {
    buffered += String(chunk); const lines = buffered.split("\n"); buffered = lines.pop()!;
    for (const line of lines) if (line) { const frame = JSON.parse(line); wire.push(frame); queue.push(frame); }
    wake?.();
  });
  const server = new AgentLoopSidecarServer(createSidecarExecution);
  const serving = server.serve(input, output).finally(() => { ended = true; wake?.(); });
  const loop = oldClient.createAgentLoopSidecarRuntimeFactory({ connect: () => ({
    send(message: unknown) { sent.push(message); input.write(JSON.stringify(message) + "\n"); },
    receive: () => ({ async *[Symbol.asyncIterator]() {
      while (!ended || queue.length) { if (queue.length) yield queue.shift(); else await new Promise<void>(resolve => { wake = resolve; }); }
    } }), close() { input.end(); },
  }) })({ config: { provider: "fixture", model: "fixed", cwd: root, permissionMode: "default",
    permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
    capabilities: { transport: {} }, sidecarModules: oldPorts.createSidecarModuleComposition({
      model: { async prepare({ request }: any) { return { request, provider: request.provider, model: request.model }; },
        async *stream() { modelCalls++; yield { type: "message_start", role: "assistant" };
          yield { type: "text_delta", text: "known cross-version saved text" }; yield { type: "message_end", finishReason: "stop" }; } },
      toolExecution: { list: () => [], executeAll: async () => [] },
    }) });
  const writer = new JsonlTranscriptWriter({ path });
  let saves = 0; let savedEntry: unknown; let callbackResult: unknown = "not-called";
  const original = writer.recordDurableMessage.bind(writer);
  writer.recordDurableMessage = async (...args: unknown[]) => {
    saves++; callbackResult = await original(...args);
    const history = await oldRead(path);
    const entries = history.entries.filter((entry: any) => entry.type === "assistant_message");
    assert.equal(entries.length, 1); assert.deepEqual(entries[0].message, args[2]); savedEntry = entries[0];
  };
  assert.equal(typeof writer.commitOperation, "undefined"); assert.equal(typeof writer.queryCommit, "undefined");
  const runner = new TurnRunner(loop, writer, undefined, undefined, undefined,
    { cwd: root, transcriptPath: path, collectFileArtifacts: false });
  const events: any[] = []; let result: any;
  try {
    const iterator = runner.run({ sessionId: "compat", turnId: "old-host-current-sidecar", messages: [], input: { type: "text", text: "short" } });
    while (true) { const next = await iterator.next(); if (next.done) { result = next.value; break; } events.push(next.value); }
    assert.equal(result.result.type, "success"); assert.equal(events.some(event => event.type === "turn_failed"), false);
    assert.equal(modelCalls, 1); assert.equal(saves, 1); assert.equal(callbackResult, undefined); assert.ok(savedEntry);
    const capabilityRequest = sent.find(frame => frame.method === "capabilities");
    assert.ok(capabilityRequest);
    assert.ok(wire.some(frame => frame.inReplyTo === capabilityRequest.messageId && frame.payload.runtimeCommitReceipts === 1));
    assert.ok(sent.filter(frame => frame.method === "hello" || frame.method === "capabilities")
      .every(frame => frame.payload.runtimeCommitReceipts === undefined));
    assert.equal([...wire, ...sent].some(frame => frame.payload?.operation === "persist_message"), false);
    assert.equal(sent.filter(frame => frame.method === "execute").length, 1);
  } finally {
    input.end(); await serving; await server.close(); await runner.dispose();
    await writeFile(join(root, "raw-wire.json"), JSON.stringify({ sent, wire, events, result, modelCalls, saves }, null, 2));
  }
  const history = await oldRead(path); assert.deepEqual(history.diagnostics, []);
  assert.equal(history.entries.filter((entry: any) => entry.type === "assistant_message").length, 1);
  assert.equal(history.entries.filter((entry: any) => entry.type === "turn_result").length, 1);
  assert.ok(history.entries.every((entry: any) => entry.runtimeCommit === undefined));
  await writeFile(join(root, "saved-history.json"), JSON.stringify(history));
  await writeFile(join(root, "wire.json"), JSON.stringify({ sent, wire, events, result, savedEntry,
    modelCalls, saves, receipt: "unavailable-in-original-host", boundary: "real old TurnRunner/writer; current sidecar; in-memory canonical model; JSON-lines streams in one worker" }, null, 2));
  return { state: "original-host-saved", modelCalls, saves, entries: history.entries.length,
    receipt: "unavailable-in-original-host", writerReturn: "void", assistantEntry: savedEntry };
}
run().then(result => { process.send?.({ pid: process.pid, ...result }); process.disconnect?.(); }, error => {
  console.error(error); process.exitCode = 1; process.disconnect?.();
});
