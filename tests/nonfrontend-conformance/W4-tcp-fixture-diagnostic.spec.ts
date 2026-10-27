import assert from "node:assert/strict";
import { connect } from "node:net";
import test from "node:test";
import { AgentLoopSidecarServer } from "../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { AgentLoopSidecarTcpServer } from "../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js";
import { createAgentSession } from "../../src/agent/session/createAgentSession.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";

test("W4 TCP fixture assembly failure leaves its earlier listener open until explicit cleanup", async () => {
  const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(() => {
    throw new Error("No execution may start");
  }));
  const address = await server.listen({ port: 0 });
  let socket: ReturnType<typeof connect> | undefined;
  try {
    assert.throws(() => createAgentSession({
      sessionId: "w4-tcp-fixture",
      config: {
        provider: "p", model: "m", cwd: process.cwd(), permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), mode: "default" }),
      },
      dependencies: {
        router: {} as never,
        ports: {
          model: { async prepare({ request }) { return { request, provider: request.provider, model: request.model }; }, async *stream() {} },
          tools: { list: () => [], executeAll: async () => [] },
        },
        tools: { registry: { list: () => [] } as never, scheduler: { executeAll: async () => [] } as never },
      },
    }), /session\.tool-registry requires method get/);
    await new Promise<void>((resolve, reject) => {
      socket = connect({ host: address.host, port: address.port });
      socket.once("connect", resolve);
      socket.once("error", reject);
    });
    assert.equal(socket!.destroyed, false);
  } finally {
    socket?.destroy();
    await server.close();
  }
});
