import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createAgentLoopSidecarRuntimeFactory } from "../../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { createStdioAgentLoopSidecarConnectionFactory } from "../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.js";
import { createTcpAgentLoopSidecarConnectionFactory } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js";
import { AgentLoopSidecarServer } from "../../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { AgentLoopSidecarTcpServer } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createSidecarExecution } from "../../../src/cli/pilotdeck-agent-loop-default-factory.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { CanonicalModelRequest } from "../../../src/model/index.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";

for (const transport of ["stdio", "tcp"] as const) for (const preset of ["minimal", "legacy"] as const) {
  test(`${transport} ${preset}: installed plugin runs in sidecar and state survives the next execution`, { timeout: 20_000 }, async t => {
    const cwd = await mkdtemp(join(tmpdir(), "loop-plugin-wire-"));
    t.after(() => rm(cwd, { recursive: true, force: true }));
    const dir = join(cwd, ".pilotdeck", "plugins", "counter"); await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "plugin.json"), JSON.stringify({ name: "counter", version: "1", agentLoop: { apiVersion: 2, entry: "./loop.mjs" } }));
    await writeFile(join(dir, "loop.mjs"), `export default { id: "counter", apiVersion: 2, create({ state }) {
      let count = state?.value ?? 0;
      return { hooks: { beforeRequest() { count++; return { effects: [{ type: "appendContext", messages: [{ role: "user", content: [{ type: "text", text: "plugin count " + count }] }] }] }; } }, snapshot() { return { version: 1, value: count }; } };
    } };`);
    const server = transport === "tcp" ? new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(createSidecarExecution)) : undefined;
    const address = await server?.listen({ port: 0 });
    t.after(() => server?.close());
    const { NODE_OPTIONS: _preload, ...env } = process.env;
    const connect = address ? createTcpAgentLoopSidecarConnectionFactory(address) : createStdioAgentLoopSidecarConnectionFactory({ command: process.execPath, args: ["--import", import.meta.resolve("tsx"), resolve("src/cli/pilotdeck-agent-loop-sidecar.ts")], cwd: process.cwd(), env });
    const requests: CanonicalModelRequest[] = [];
    const config = { provider: "p", model: "m", cwd, permissionMode: "bypassPermissions" as const, permissionContext: createDefaultPermissionContext({ cwd, mode: "bypassPermissions" }), agentLoop: { preset, plugins: [{ id: "counter" }] } };
    const runner = createAgentLoopSidecarRuntimeFactory({ connect })({ config, sidecarModules: createSidecarModuleComposition({
      model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }), async *stream({ prepared }) { requests.push(structuredClone(prepared.request)); yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; } },
      toolExecution: { list: () => [], executeAll: async () => [] },
    }) });
    for (const turnId of ["first", "second"]) {
      const events: AgentEvent[] = [];
      const generator = runner.run({ turn: { sessionId: "s", turnId, messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] } });
      while (true) { const next = await generator.next(); if (next.done) { assert.equal(next.value.result.type, "success", JSON.stringify(next.value.result)); break; } events.push(next.value); }
      assert.equal(events.filter(e => e.type === "turn_completed").length, 1);
    }
    assert.equal(requests.length, 2);
    assert.ok(requests[0].messages.some(m => m.content.some(b => b.type === "text" && b.text === "plugin count 1")));
    assert.ok(requests[1].messages.some(m => m.content.some(b => b.type === "text" && b.text === "plugin count 2")));
  });
}
