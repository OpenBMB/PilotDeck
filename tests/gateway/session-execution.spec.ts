import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime, type CanonicalModelEvent, type CanonicalModelRequest } from "../../src/model/index.js";
import type { SessionExecutionHandle, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { createNodeFsPort } from "../../src/tool/execution-world/NodeFsPort.js";
import { createNodeSubprocessPort } from "../../src/tool/execution-world/SubprocessPort.js";
import { createNodeCodeRuntimePort } from "../../src/tool/execution-world/NodeCodeRuntimePort.js";
import { createNodeExecutionWorkspacePort } from "../../src/tool/execution-world/NodeExecutionWorkspacePort.js";
import { createNodeExecutionTransportPort } from "../../src/tool/execution-world/ExecutionTransportPort.js";

test("Gateway composes per-session grants and closes execution", { timeout: 60_000 }, async () => {
  const home = await mkdtemp(join(tmpdir(), "pd-main-session-"));
  const config = join(home, "pilotdeck.yaml");
  await mkdir(join(home, "skills"));
  await writeFile(config, `
schemaVersion: 1
agent: { model: test/model, maxContextTokens: 65536 }
model:
  providers:
    test:
      protocol: openai
      url: https://example.test/v1
      apiKey: fixture
      models: { model: {} }
runtime: { python: { enabled: false } }
memory: { enabled: false }
router: { enabled: false }
extension:
  builtinPluginsEnabled: { windows-skills: false, browser-use: false, funasr: false }
telemetry: { enabled: false }
`);
  const bindings: TrustedSessionBinding[] = [];
  const deleted: string[] = [];
  const requests: CanonicalModelRequest[] = [];
  let launched = false;
  const local = createLocalGateway({
    pilotHome: home, projectRoot: home, builtinSkillsRoot: join(home, "skills"),
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: config },
    sessionExecution: {
      storageRoot: join(home, "private"),
      subagents: {
        resolveConfiguration: async input => {
          assert.equal(input.parentSessionKey, "a");
          assert.equal(input.subagentType, "general-purpose");
          return {
            revision: "child-1", isolation: { network: "deny" },
            filesystem: { readOnly: ["/shared/child"], readWrite: [] },
            env: { SESSION_NAME: "child" }, tools: { allow: ["write_file"], deny: ["read_file", "bash"] },
            permissions: { mode: "bypassPermissions" },
          };
        },
      },
      resolveConfiguration: async ({ sessionKey }) => ({
        revision: "1", isolation: { network: "deny" },
        filesystem: { readOnly: [], readWrite: [] },
        env: { SESSION_NAME: sessionKey },
        tools: sessionKey === "a" ? { allow: ["read_file", "agent"], deny: ["bash"] } : { allow: ["bash"] },
      }),
      provider: {
        id: "test", contractVersion: 1,
        probe: async () => ({ ready: true, providerId: "test" }),
        async createSession(binding) {
          bindings.push(binding);
          await mkdir(binding.storage.workspace, { recursive: true });
          return {
            sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
            hostWorkspaceRoot: binding.storage.workspace, toolPolicy: binding.configuration?.tools,
            world: {
              fs: { ...createNodeFsPort(), fileHistoryFs: { mkdir } }, subprocess: createNodeSubprocessPort(),
              codeRuntime: createNodeCodeRuntimePort(), executionWorkspace: createNodeExecutionWorkspacePort(),
              executionTransport: createNodeExecutionTransportPort(),
              executeCodeSandbox: {
                port: { async prepare(request) { return request; } },
                resolvePolicy: () => ({ mode: "workspace-write", workspaceRoot: binding.storage.workspace }),
              },
              async dispose() {},
            },
            async dispose() { deleted.push(binding.sessionKey); }, async stop() {},
          } satisfies SessionExecutionHandle;
        },
        async dispose() {},
      },
    },
    __testModelFactory(snapshot) {
      return { ...createModelRuntime(snapshot.config.model),
        async *stream(request): AsyncIterable<CanonicalModelEvent> {
          requests.push(request);
          yield { type: "message_start", role: "assistant" };
          const names = request.tools?.map(tool => tool.name) ?? [];
          if (names.includes("agent") && !launched) {
            launched = true;
            yield { type: "tool_call_end", toolCall: { id: "child", name: "agent",
              input: { description: "Inspect child scope", prompt: "Inspect your independent scope" } } };
            yield { type: "message_end", finishReason: "tool_call" };
            return;
          }
          yield { type: "text_delta", text: "ok" };
          yield { type: "message_end", finishReason: "stop" };
        },
      };
    },
  });
  try {
    for (const sessionKey of ["a", "b"]) {
      const events = [];
      for await (const event of local.gateway.submitTurn({
        sessionKey, channelKey: "test", projectKey: home, message: "hello",
      })) events.push(event);
      assert.deepEqual(events.filter(event => event.type === "error"), []);
      assert.ok(events.some(event => event.type === "turn_completed"));
    }
    assert.equal(bindings.length, 3);
    const child = bindings.find(binding => binding.configuration?.revision === "child-1")!;
    assert.ok(child);
    assert.notEqual(bindings[0].storage.workspace, child.storage.workspace);
    assert.deepEqual(child.configuration?.filesystem, { readOnly: ["/shared/child"], readWrite: [] });
    assert.equal(child.configuration?.env?.SESSION_NAME, "child");
    assert.ok(deleted.includes(child.sessionKey), "Child sandbox is released before the parent closes");
    assert.equal(bindings[0].configuration?.env?.SESSION_NAME, "a");
    const catalogs = requests.map(request => request.tools?.map(tool => tool.name) ?? []);
    assert.ok(catalogs.some(names => names.includes("read_file") && !names.includes("bash")));
    assert.ok(catalogs.some(names => names.includes("bash") && !names.includes("read_file")));
    assert.ok(catalogs.some(names => names.includes("write_file") && !names.includes("read_file") && !names.includes("agent")));
    local.dispose();
    await local.disposeExecution();
    assert.deepEqual(deleted.sort(), ["a", "b", child.sessionKey].sort());
  } finally {
    local.dispose();
    await local.disposeExecution();
    await rm(home, { recursive: true, force: true });
  }
});
