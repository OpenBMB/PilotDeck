import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { AutoCompactionPolicy } from "../../../src/context/compaction/AutoCompactionPolicy.js";
import { CompactionEngine } from "../../../src/context/compaction/CompactionEngine.js";
import { DefaultContextRuntime } from "../../../src/context/DefaultContextRuntime.js";
import { TokenBudgetManager } from "../../../src/context/budget/TokenBudgetManager.js";
import type { AgentRuntimeDependencies } from "../../../src/agent/runtime/AgentRuntimeDependencies.js";
import type {
  CanonicalMessage,
  CanonicalModelEvent,
  CanonicalModelRequest,
  ModelRuntime,
} from "../../../src/model/index.js";
import { createDefaultPermissionContext } from "../../../src/permission/protocol/types.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";

type Scenario = "text-only" | "persistent-rejection" | "first-request-rejection";

for (const persisted of [false, true]) {
for (const scenario of [
  "text-only", "persistent-rejection", "first-request-rejection",
] as const) {
  test(`real router image summary recovery: ${scenario}, persisted=${persisted}`, async t => {
    const root = await mkdtemp(join(tmpdir(), "image-recovery-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const mediaPath = join(root, "screenshot.png");
    await writeFile(mediaPath, Buffer.from("image"));
    const sent: Array<{ summary: boolean; images: number }> = [];
    const modelRuntime: ModelRuntime = {
      async *stream(request): AsyncIterable<CanonicalModelEvent> {
        const summary = request.messages.some(message =>
          message.metadata?.purpose === "context-summary-control");
        const images = countImages(request.messages);
        sent.push({ summary, images });
        if (images > 0 && (scenario === "persistent-rejection"
          || (scenario === "first-request-rejection" && sent.length === 1))) {
          yield {
            type: "error",
            error: {
              provider: "custom",
              model: "image-model",
              protocol: "openai",
              code: "BadRequestError",
              status: 400,
              message: "Provider could not process this image",
              retryable: false,
              recoverableViaImageStrip: true,
            },
          };
          return;
        }
        yield { type: "text_delta", text: summary
          ? "## Objective\nInspect the screenshot.\n## Remaining\nRespond to the user."
          : "Recovered response" };
        yield { type: "message_end", finishReason: "stop" };
      },
      async complete() {
        return {
          role: "assistant",
          content: [{ type: "text", text: "Unused classifier" }],
          finishReason: "stop",
        };
      },
      getCapabilities: () => ({
        supportsToolUse: true,
        supportsStreaming: true,
        supportsParallelToolCalls: true,
        supportsSystemPrompt: true,
        supportsThinking: false,
        supportsJsonSchema: false,
        supportsPromptCache: false,
        maxContextTokens: 100_000,
        maxOutputTokens: 8192,
      }),
      getMultimodal: () => ({
        input: scenario === "text-only" ? ["text"] : ["text", "image"],
      }),
      getProviderProtocol: () => "openai",
      getProviderBaseUrl: () => "https://example.test",
    };
    const router = createRouterRuntime({
      scenarios: {
        default: { id: "custom/image-model", provider: "custom", model: "image-model" },
      },
      stats: { enabled: false },
      zeroUsageRetry: { enabled: false, maxAttempts: 1 },
      transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    }, { modelRuntime });
    t.after(() => router.shutdown());

    const tokenBudget = new TokenBudgetManager();
    // Match createLocalGateway: summaries execute an explicit subagent route.
    const compactionEngine = new CompactionEngine({
      provider: "custom",
      model_: "image-model",
      tokenBudget,
      model: {
        stream: (request, abortSignal) => router.execute({
          provider: request.provider,
          model: request.model,
          scenarioType: "explicit",
          isSubagent: true,
          orchestrating: false,
          resolvedFrom: "explicit",
          mutations: {},
        }, request, {
          sessionId: scenario,
          turnId: "compact",
          isMainAgent: false,
          abortSignal,
        }),
      },
    });
    const context = new DefaultContextRuntime({
      tokenBudget,
      autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
      compactionEngine,
    });
    const loop = new AgentLoop({
      provider: "custom",
      model: "image-model",
      cwd: "/workspace/project",
      systemPrompt: "Respond to the user.",
      maxContextTokens: 100_000,
      permissionMode: "bypassPermissions",
      permissionContext: createDefaultPermissionContext({
        cwd: "/workspace/project",
        mode: "bypassPermissions",
        canPrompt: false,
        bypassAvailable: true,
      }),
    }, {
      router,
      context,
      tools: {
        registry: new ToolRegistry(),
        scheduler: { async executeAll() { return []; } },
      },
      tokenAccounting: {
        evaluateRequestBudget: async () => tokenBudget.snapshotFromTokens(100, 100_000),
      } as unknown as AgentRuntimeDependencies["tokenAccounting"],
    });

    const original: CanonicalMessage[] = [{
      role: "user",
      content: [
        { type: "text", text: "Inspect the screenshot" },
        persisted
          ? { type: "media_reference", path: mediaPath, mediaType: "image", mimeType: "image/png",
            originalBytes: 5, preview: "screenshot", hasMore: false }
          : { type: "image", source: "base64", data: "aW1hZ2U=", mimeType: "image/png", bytes: 5 },
      ],
    }];
    const events: string[] = [];
    for await (const event of loop.run({
      sessionId: scenario, turnId: "turn", messages: structuredClone(original),
    })) {
      events.push(event.type);
    }
    t.diagnostic(JSON.stringify({ scenario, sent, failed: events.includes("turn_failed") }));

    if (scenario === "persistent-rejection") {
      assert.deepEqual(sent, [
        { summary: false, images: 1 },
        { summary: true, images: 1 },
        { summary: true, images: 0 },
        { summary: false, images: 0 },
      ]);
      assert.ok(!events.includes("turn_failed"));
      assert.ok(events.includes("turn_continued"));
    } else if (scenario === "text-only") {
      assert.deepEqual(sent, [{ summary: false, images: 0 }]);
      assert.ok(!events.includes("turn_failed"));
    } else {
      assert.deepEqual(sent, [
        { summary: false, images: 1 },
        { summary: true, images: 1 },
        { summary: false, images: 0 },
      ]);
      assert.ok(events.includes("turn_continued"));
      assert.ok(!events.includes("turn_failed"));
    }
  });
}
}

function countImages(messages: CanonicalModelRequest["messages"]): number {
  return messages.reduce((count, message) => count + message.content.reduce((subtotal, block) =>
    subtotal + (block.type === "image" ? 1 : block.type === "tool_result"
      ? block.content.filter(item => item.type === "image").length : 0), 0), 0);
}
