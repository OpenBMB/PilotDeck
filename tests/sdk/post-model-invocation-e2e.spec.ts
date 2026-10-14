import { HostedHookServer } from "../../packages/sdk/src/hook-server.js";
import assert from "node:assert/strict";
import { access, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import type { ModelRuntime } from "../../src/model/ModelRuntime.js";
import type {
  CanonicalModelEvent,
  CanonicalModelRequest,
  CanonicalModelResponse,
} from "../../src/model/protocol/canonical.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { MultimodalConstraints } from "../../src/model/protocol/multimodal.js";

const TEST_CONFIG = `
schemaVersion: 1
agent:
  model: test/test
  maxContextTokens: 65536
  maxOutputTokens: 8192
router:
  enabled: false
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models:
        test:
          capabilities:
            supportsToolUse: true
            maxContextTokens: 32768
            maxOutputTokens: 8192
`;

class BudgetToolCallModel implements ModelRuntime {
  requests = 0;

  async *stream(_request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
    this.requests += 1;
    yield { type: "request_started", provider: "test", model: "test" };
    yield { type: "message_start", role: "assistant" };
    yield { type: "tool_call_start", id: "write-over-budget", name: "write_file" };
    yield {
      type: "tool_call_end",
      toolCall: {
        id: "write-over-budget",
        name: "write_file",
        input: { file_path: "must-not-be-written.txt", content: "budget must stop first\n" },
      },
    };
    yield { type: "message_end", finishReason: "tool_call" };
  }

  async complete(): Promise<CanonicalModelResponse> {
    return { role: "assistant", content: [], finishReason: "tool_call" };
  }

  getCapabilities() { return DEFAULT_MODEL_CAPABILITIES; }
  getMultimodal(): MultimodalConstraints { return { input: ["text"] }; }
  getProviderProtocol() { return "openai" as const; }
  getProviderBaseUrl() { return undefined; }
}

test("SDK PostModelInvocation receives accounting and stops before a tool side effect", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-sdk-budget-e2e-"));
  const projectRoot = join(root, "project");
  const pilotHome = projectRoot;
  await mkdir(projectRoot, { recursive: true });
  await writeFile(join(pilotHome, "pilotdeck.yaml"), TEST_CONFIG, "utf8");
  const model = new BudgetToolCallModel();
  let hookCalls = 0;
  const hookServer = new HostedHookServer({ PostModelInvocation: [{ hooks: [input => {
    hookCalls++;
    assert.equal(typeof input.turn_id, "string");
    assert.equal(typeof input.run_id, "string");
    assert.ok((input.accounting as any)?.invocationId);
    return { continue: false, stopReason: "caller limit" };
  }] }] });
  const local = createLocalGateway({
    projectRoot,
    pilotHome,
    fallbackProjectRoot: projectRoot,
    permissionMode: "bypassPermissions",
    __testModelFactory: () => model,
  });

  try {
    const endpoint = await hookServer.start();
    const events: any[] = [];
    for await (const event of local.gateway.submitTurn({
      sessionKey: "sdk:budget-e2e",
      channelKey: "test",
      workspaceCwd: projectRoot,
      message: "write a file",
      mode: "bypassPermissions",
      sdkSessionConfig: { hooks: endpoint },
    })) {
      events.push(event);
    }

    assert.equal(model.requests, 1, JSON.stringify(events));
    assert.equal(events.some((event) => event.type === "tool_call_started"), false);
    const error = events.find((event) => event.type === "error");
    assert.equal(error?.code, "agent_unsupported_feature");
    const completed = events.find((event) => event.type === "turn_completed");
    assert.equal(completed?.finishReason, "tool_error");
    assert.equal(hookCalls, 1);
    await assert.rejects(() => access(join(projectRoot, "must-not-be-written.txt")));
  } finally {
    await hookServer.close();
    await local.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
