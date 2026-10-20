import assert from "node:assert/strict";
import { basename, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  createAgentLoopBindingFactory,
  createAgentLoopDeploymentFactory,
  resolveAgentLoopDeploymentProfile,
  agentLoopDeploymentAssemblyRecords,
} from "../../src/cli/AgentLoopDeploymentProfile.js";
import { createAgentSession } from "../../src/agent/session/createAgentSession.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { ModelInvokerPort, ToolPort } from "../../src/agent/modules/protocol.js";
import type { CanonicalModelEvent } from "../../src/model/index.js";
import type { CoreModuleBinding, ExternalAgentLoopBinding } from "../../src/composition/types.js";

test("agent loop binding rejects incompatible declarations before creating a transport factory", () => {
  const binding: ExternalAgentLoopBinding = {
    enabled: true,
    implementationId: "external-loop",
    contract: "pilotdeck.agent-loop/v1",
    transport: "module-tcp-v2",
    host: "127.0.0.1",
    port: 32123,
    methods: ["execute"],
  };
  for (const [invalid, expected] of [
    [{ ...binding, contract: "wrong/v1" }, /modules.agentLoop.contract/],
    [{ ...binding, transport: "module-http-v2" }, /modules.agentLoop.transport/],
    [{ ...binding, methods: [] }, /must include 'execute'/],
    [{ ...binding, implementationId: " " }, /implementationId must not be empty/],
  ] as const) {
    assert.throws(() => createAgentLoopBindingFactory(invalid as CoreModuleBinding), expected);
  }
  assert.equal(typeof createAgentLoopBindingFactory(binding), "function");
  assert.equal(createAgentLoopBindingFactory(undefined), undefined);
  assert.equal(createAgentLoopBindingFactory({ enabled: false }), undefined);
});

test("agent loop deployment profile defaults to automatic stdio sidecar execution", () => {
  const profile = resolveAgentLoopDeploymentProfile({ env: {} });

  assert.equal(profile.transport, "stdio");
  assert.equal(typeof createAgentLoopDeploymentFactory(profile), "function");
  const records = agentLoopDeploymentAssemblyRecords(profile);
  assert.equal(records[0]!.scope.kind, "process");
  assert.equal(records[0]!.contractVersion, "1");
  assert.equal(records[0]!.implementationId, "host-selected-stdio-entry");
  assert.equal(records[0]!.observation.tracking, "incomplete");
  assert.equal(Object.isFrozen(records[0]!.lifecycle), true);
});

test("agent loop deployment profile rejects removed native execution", () => {
  assert.throws(() => resolveAgentLoopDeploymentProfile({ env: { PILOTDECK_AGENT_LOOP_TRANSPORT: "native" } }),
    /Native AgentLoop execution has been removed/);
});

test("agent loop deployment profile resolves a bounded external TCP provider", () => {
  const profile = resolveAgentLoopDeploymentProfile({
    env: {
      PILOTDECK_AGENT_LOOP_TRANSPORT: "tcp",
      PILOTDECK_AGENT_LOOP_TCP_HOST: "127.0.0.8",
      PILOTDECK_AGENT_LOOP_TCP_PORT: "32123",
      PILOTDECK_AGENT_LOOP_CONNECT_TIMEOUT_MS: "456",
    },
  });

  assert.deepEqual(profile, {
    transport: "tcp",
    host: "127.0.0.8",
    port: 32123,
    connectTimeoutMs: 456,
  });
  assert.equal(typeof createAgentLoopDeploymentFactory(profile), "function");
});

test("stdio deployment starts the bundled sidecar without inheriting TCP listener state", () => {
  const profile = resolveAgentLoopDeploymentProfile({
    cwd: "/workspace",
    env: {
      PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio",
      PILOTDECK_AGENT_LOOP_TCP_HOST: "127.0.0.1",
      PILOTDECK_AGENT_LOOP_TCP_PORT: "32123",
    },
  });

  assert.equal(profile.transport, "stdio");
  if (profile.transport !== "stdio") return;
  assert.equal(profile.command, process.execPath);
  assert.match(basename(profile.args.at(-1)!), /^pilotdeck-agent-loop-sidecar\.(js|ts)$/);
  assert.equal(profile.env.PILOTDECK_AGENT_LOOP_TCP_HOST, undefined);
  assert.equal(profile.env.PILOTDECK_AGENT_LOOP_TCP_PORT, undefined);
});

test("deployment factory forwards a passive observer to the bundled stdio sidecar", async () => {
  const observations: string[] = [];
  const factory = createAgentLoopDeploymentFactory(resolveAgentLoopDeploymentProfile({ env: {} }), {
    transportObserver: { observe: (observation) => { observations.push(observation.type); } },
  });
  assert.ok(factory);
  const session = createAgentSession({
    sessionId: "deployment-observer-session",
    config: {
      provider: "host-provider",
      model: "host-model",
      cwd: "/workspace",
      permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: "/workspace", canPrompt: false }),
    },
    dependencies: {
      router: {} as never,
      ports: { model: completedModel(), tools: noTools() },
      tools: { registry: { list: () => [] } as never, scheduler: { executeAll: async () => [] } as never },
    },
    agentLoopFactory: factory,
  });

  const events = [];
  for await (const event of session.submit({ type: "text", text: "observe deployment" }, {
    turnId: "deployment-observer-turn",
  })) events.push(event);

  assert.equal(events.filter((event) => event.type === "turn_completed").length, 1);
  assert.equal(observations[0], "handshake_completed");
  assert.equal(observations.includes("stream_accepted"), true);
  assert.equal(observations.some((type) => type === "module_call_received"), true);
  assert.ok(observations.indexOf("handshake_completed") < observations.indexOf("stream_accepted"));
});

test("agent loop deployment profile rejects incomplete or unknown transport configuration", () => {
  assert.throws(
    () => resolveAgentLoopDeploymentProfile({ env: { PILOTDECK_AGENT_LOOP_TRANSPORT: "tcp" } }),
    /PILOTDECK_AGENT_LOOP_TCP_PORT is required/,
  );
  assert.throws(
    () => resolveAgentLoopDeploymentProfile({
      env: {
        PILOTDECK_AGENT_LOOP_TRANSPORT: "tcp",
        PILOTDECK_AGENT_LOOP_TCP_PORT: "invalid",
      },
    }),
    /PILOTDECK_AGENT_LOOP_TCP_PORT must be an integer/,
  );
  assert.throws(
    () => resolveAgentLoopDeploymentProfile({ env: { PILOTDECK_AGENT_LOOP_TRANSPORT: "remote" } }),
    /PILOTDECK_AGENT_LOOP_TRANSPORT must be stdio or tcp/,
  );
});

for (const entry of ["missing", "source"] as const) {
  test(`stdio ${entry} entry ${entry === "missing" ? "fails without host fallback" : "executes through the TypeScript loader"}`, async () => {
    let modelCalls = 0;
    const model = completedModel();
    const originalStream = model.stream;
    model.stream = input => { modelCalls += 1; return originalStream(input); };
    const profile = resolveAgentLoopDeploymentProfile({ env: {
      PILOTDECK_AGENT_LOOP_SIDECAR_PATH: entry === "missing"
        ? resolve("missing-sidecar-entry.js") : resolve("src/cli/pilotdeck-agent-loop-sidecar.ts"),
    } });
    const observations: string[] = [];
    const session = createAgentSession({
      sessionId: `deployment-${entry}`,
      config: { provider: "test", model: "test", cwd: process.cwd(), permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) },
      dependencies: { router: {} as never, ports: { model, tools: noTools() },
        tools: { registry: { list: () => [] } as never, scheduler: { executeAll: async () => [] } as never } },
      agentLoopFactory: createAgentLoopDeploymentFactory(profile, {
        transportObserver: { observe: event => { observations.push(event.type); } },
      }),
    });
    try {
      const events = [];
      for await (const event of session.submit({ type: "text", text: "probe" })) events.push(event);
      const terminal = events.find(event => event.type === "turn_completed");
      assert.ok(terminal?.type === "turn_completed");
      if (entry === "missing") {
        assert.equal(modelCalls, 0);
        assert.equal(terminal.result.type, "error");
        assert.ok(events.some(event => event.type === "turn_failed" && /sidecar|module|closed/i.test(event.error.message)));
        assert.deepEqual(observations, []);
      } else {
        assert.equal(modelCalls, 1);
        assert.equal(terminal.result.type, "success");
        assert.ok(observations.includes("handshake_completed"));
        assert.ok(observations.includes("stream_accepted"));
      }
    } finally {
      await session.dispose();
    }
  });
}

function completedModel(): ModelInvokerPort {
  return {
    async prepare({ request }) {
      return { request, provider: request.provider, model: request.model };
    },
    async *stream(): AsyncIterable<CanonicalModelEvent> {
      yield { type: "message_start", role: "assistant" };
      yield { type: "text_delta", text: "deployment observed" };
      yield { type: "message_end", finishReason: "stop" };
    },
  };
}

function noTools(): ToolPort {
  return { list: () => [], executeAll: async () => [] };
}
