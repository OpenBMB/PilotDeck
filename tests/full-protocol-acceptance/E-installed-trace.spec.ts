import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from "../../src/agent/runtime/observation/TraceStore.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { ContextStore } from "../../src/agent/runtime/context/ContextStore.js";
import { JsonlInvocationLogSink } from "../../src/storage/invocationStorage.js";

test("installed trace CLI reads original trace and invocation files with identical records, scope and incompleteness", { timeout: 30000 }, async () => {
  const consumer = process.env.E_F234_CONSUMER; assert.ok(consumer);
  const root = await mkdtemp(join(tmpdir(), "E-installed-trace-"));
  const scope = { workspaceId: "workspace space", sessionId: "session space", turnId: "turn" };
  const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot");
  const observation = new RuntimeObservation(scope, sink);
  let messageId = "";
  const files = async () => {
    const paths = (await readdir(root, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name)).sort();
    return Promise.all(paths.map(async path => [path, (await readFile(path)).toString("base64")]));
  };
  const cli = async (args: string[]) => {
    const child = spawn(process.execPath, [join(consumer, "node_modules/@pilotdeck/protocols/dist/src/cli/pilotdeck.js"), "trace", ...args], {
      env: { ...process.env, PILOTDECK_STORAGE_ROOT: root }, stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", chunk => { stdout += String(chunk); }); child.stderr.on("data", chunk => { stderr += String(chunk); });
    const code = await new Promise<number | null>((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
    return { code, stdout, stderr };
  };
  try {
    await observation.run(async () => {
      observation.record("lifecycle", "producer.started");
      const context = new ContextStore([{ role: "user", content: [{ type: "text", text: "original CLI content" }] }]);
      messageId = context.snapshot().messages[0].messageId;
      const call = observation.child({ logicalCallId: "call", modelInvocationId: "model", contextId: context.snapshot().contextId, contextRevision: 0 });
      call.record("request", "request.canonical", { request: { messages: context.messages() }, contextId: context.snapshot().contextId, revision: 0 });
      call.record("request", "provider.attempt.started", { requestLogId: "log", logicalCallId: "call" }, { ...call.correlation, requestId: "request", requestDomain: "provider", attempt: 1 });
      await new JsonlInvocationLogSink({ root }).append({ ...scope, runId: "run", caller: "agent", logicalCallId: "call", requestLogId: "log", requestId: "request", attempt: 1,
        provider: "test", protocol: "openai", model: "test", stream: false, requestBody: '{"messages":[{"role":"user","content":"original CLI content"}]}', requestBytes: 0,
        outcome: "success", responseComplete: true, startedAt: new Date(0).toISOString(), completedAt: new Date(0).toISOString() });
      observation.record("lifecycle", "producer.ended");
    });
    await sink.flush();
    const before = await files();
    for (const [flag, value, selector] of [["--turn", "turn", { turnId: "turn" }], ["--model-call", "model", { modelCall: "model" }], ["--message", messageId, { messageId }]] as const) {
      const expected = await queryRuntimeTrace({ root }, { sessionId: scope.sessionId, workspaceId: scope.workspaceId, ...selector });
      const actual = await cli(["query", "--session", scope.sessionId, "--workspace", scope.workspaceId, flag, value, "--format", "json"]);
      assert.equal(actual.code, 0, actual.stderr); assert.deepEqual(JSON.parse(actual.stdout), expected);
      assert.equal(expected.reconstructable, false); assert.ok(expected.reasons.includes("canonical_source_mapping_unavailable"));
      assert.equal(expected.providerLogs?.length, 1);
    }
    const foreign = await cli(["query", "--session", scope.sessionId, "--workspace", "foreign", "--turn", "turn", "--format", "json"]);
    assert.equal(foreign.code, 0, foreign.stderr); assert.equal(JSON.parse(foreign.stdout).records.length, 0); assert.equal(JSON.parse(foreign.stdout).completeness, "unavailable");
    const text = await cli(["query", "--session", scope.sessionId, "--workspace", scope.workspaceId, "--turn", "turn"]);
    assert.equal(text.code, 0); assert.match(text.stdout, /reconstructable=false/); assert.match(text.stdout, /canonical_source_mapping_unavailable/);
    const invalid = await cli(["query", "--session", scope.sessionId, "--turn", "turn", "--message", messageId]);
    assert.equal(invalid.code, 1); assert.equal(invalid.stdout, ""); assert.match(invalid.stderr, /pilotdeck:error/);
    assert.deepEqual(await files(), before, "CLI and helper queries never change original files");
    console.log(JSON.stringify({ consumer, command: "pilotdeck trace query", selectors: 3, sameOriginalSource: true, noWrites: true, noEntityOrStatsCommand: true }));
  } finally { await rm(root, { recursive: true, force: true }); }
});
