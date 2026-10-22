import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { createAgentSessionWithStorage } from "../../src/agent/session/createAgentSession.js";
import { createAgentLoopSidecarRuntimeFactory } from "../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { createStdioAgentLoopSidecarConnectionFactory } from "../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";

for (const ackLoss of [false, true]) test(`E current built stdio realtime persist_steer uses original receipt and applies only after save; ackLoss=${ackLoss}`, { timeout: 30000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), "E-sidecar-steer-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "steer" });
  await storage.restore();
  let saves = 0, streams = 0;
  const save = storage.transcript.recordDurableMessage.bind(storage.transcript);
  storage.transcript.recordDurableMessage = async (...args) => { if (args[2]?.metadata?.queueItemId === "live-item") saves++; await save(...args); };
  const subscription = ackLoss ? storage.events.subscribe(entry => {
    if (entry.type === "durable_message" && entry.message.metadata?.queueItemId === "live-item") throw new Error("original steer append acknowledgement lost");
  }, { failureMode: "propagate" }) : undefined;
  const methods: string[] = [], responses: unknown[] = [];
  const pidPath = join(root, "sidecar.pid");
  const connect = createStdioAgentLoopSidecarConnectionFactory({ command: process.execPath,
    args: ["--import", "tsx", resolve("dist/src/cli/pilotdeck-agent-loop-sidecar.js")], cwd: process.cwd(),
    env: { ...process.env, PILOTDECK_AGENT_LOOP_FACTORY: new URL("./A-sidecar-factory.ts", import.meta.url).pathname, A_SIDECAR_PID_PATH: pidPath }, killTimeoutMs: 1000 });
  let session: ReturnType<typeof createAgentSessionWithStorage>["session"];
  const created = createAgentSessionWithStorage({ sessionId: "steer", storage,
    config: { provider: "fixture", model: "m", cwd: root, agentLoop: { preset: "legacy" }, permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
    dependencies: { router: {} as never, tools: { registry: new ToolRegistry() }, ports: {
      model: { async prepare({ request }) {
        if (streams > 0) { assert.equal(saves, 1); assert.equal(request.messages.filter(message => message.metadata?.queueItemId === "live-item").length, 1); }
        return { request, provider: request.provider, model: request.model };
      }, async *stream() {
        streams++;
        if (streams === 1) assert.deepEqual(await session.steer({ turnId: "turn", itemId: "live-item", message: {
          role: "user", content: [{ type: "text", text: "live original guidance" }], metadata: { purpose: "mid_turn_steer", queueItemId: "live-item" },
        } }), { accepted: true });
        yield { type: "text_delta", text: `response ${streams}` }; yield { type: "message_end", finishReason: "stop" };
      } }, tools: { list: () => [], executeAll: async () => [] },
    } },
    agentLoopFactory: createAgentLoopSidecarRuntimeFactory({ connect: async input => {
      const connection = await connect(input);
      return { receive: () => connection.receive(), close: reason => connection.close?.(reason), send: message => { responses.push(structuredClone(message)); return connection.send(message); } };
    }, transportObserver: { observe(event) { if (event.type === "module_call_received") methods.push(`${event.module}:${event.operation}`); } } }),
  });
  session = created.session;
  try {
    const events: any[] = [];
    const collect = async () => { for await (const event of created.handle.submit({ type: "text", text: "initial request" }, { turnId: "turn", execution: { runId: "run", operationId: "operation" } })) events.push(event); };
    if (ackLoss) await assert.rejects(collect()); else await collect();
    assert.notEqual(Number(await readFile(pidPath, "utf8")), process.pid);
    assert.equal(saves, 1); assert.equal(methods.filter(method => method === "turn:persist_steer").length, 1);
    const before = await readFile(storage.transcriptPath, "utf8");
    const entries = (await storage.persistence.load()).entries;
    const guidance = entries.filter(entry => entry.type === "durable_message" && entry.message.metadata?.queueItemId === "live-item");
    assert.equal(guidance.length, 1); const commit = guidance[0].runtimeCommit!; assert.ok(commit.receiptId);
    assert.equal((await storage.transcript.queryCommitEntries!(commit.operationId)).length, 1);
    if (ackLoss) { assert.equal(streams, 1); assert.equal(events.filter(event => event.type === "steer_applied").length, 0); assert.equal(events.filter(event => event.type === "turn_completed").length, 0); }
    else {
      assert.equal(streams, 2); assert.equal(events.filter(event => event.type === "steer_applied").length, 1);
      assert.ok(JSON.stringify(responses).includes(commit.receiptId));
      assert.equal(entries.filter(entry => entry.type === "inbox_mutation" && entry.itemId === "live-item" && entry.mutation === "claim").length, 1);
      assert.equal(entries.filter(entry => entry.type === "inbox_mutation" && entry.itemId === "live-item" && entry.mutation === "discard").length, 0);
      assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    }
    assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
    console.log(JSON.stringify({ ackLoss, saves, streams, methods, receiptId: commit.receiptId, originalWriter: true }));
  } finally { subscription?.dispose(); await created.handle.dispose("acceptance"); await rm(root, { recursive: true, force: true }); }
});
