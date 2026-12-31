import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { parseEnv } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { join, resolve } from "node:path";
import { createAgentSessionWithStorage, createInitialAgentSessionState } from "../../../src/agent/index.js";
import {
  AutoCompactionPolicy, CompactionEngine, DefaultContextRuntime, MicroCompactionEngine,
  SnipEngine, TokenAccountingRuntime, TokenBudgetManager,
} from "../../../src/context/index.js";
import {
  buildModelRequest, createModelRuntime, parseModelConfig,
  type CanonicalModelEvent, type CanonicalModelRequest, type CanonicalUsage,
} from "../../../src/model/index.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { createRouterRuntime } from "../../../src/router/index.js";
import { createAgentProjectSessionStorage, readTranscript, replayTranscriptEntries } from "../../../src/session/index.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import { createReadFileTool } from "../../../src/tool/builtin/readFile.js";

if (process.env.PILOTDECK_RUN_REAL_COMPACTION_E2E !== "1") {
  throw new Error("Set PILOTDECK_RUN_REAL_COMPACTION_E2E=1 to allow real provider requests.");
}
const env = { ...(process.env.PILOTDECK_CACHE_ENV_FILE
  ? parseEnv(readFileSync(process.env.PILOTDECK_CACHE_ENV_FILE, "utf8")) : {}), ...process.env };
const provider = "cache-e2e";
const model = env.PILOTDECK_CACHE_MODEL ?? "deepseek-v4.1-flash-mb-distill";
const url = env.PILOTDECK_CACHE_BASE_URL;
assert.ok(url, "Set PILOTDECK_CACHE_BASE_URL explicitly or in PILOTDECK_CACHE_ENV_FILE.");
assert.ok(env.PILOTDECK_MODEL_API_KEY ?? env.OPENAI_API_KEY, "Set PILOTDECK_MODEL_API_KEY or OPENAI_API_KEY.");
const anchorScenario = env.PILOTDECK_CACHE_ANCHORS === "1";
const contextLimit = Number(env.PILOTDECK_CACHE_CONTEXT_TOKENS ?? (anchorScenario ? 16_000 : 100_000));
assert.ok(Number.isSafeInteger(contextLimit) && contextLimit > 4096);
const config = parseModelConfig({ providers: {
  [provider]: {
    protocol: "openai", url, apiKey: env.PILOTDECK_MODEL_API_KEY ?? env.OPENAI_API_KEY,
    timeoutMs: 180_000,
    retry: { requestMaxRetries: 2, streamMaxRetries: 2 },
    models: { [model]: { thinking: { state: "disabled", format: "thinking-type" }, capabilities: {
      maxContextTokens: 100_000, maxOutputTokens: 4096, supportsThinking: false,
    }, multimodal: { input: ["text"] } } },
  },
} });
const runRoot = mkdtempSync(join(tmpdir(), "pilotdeck-cache-e2e-"));
const rawUsages: Array<{ phase: string; usage: unknown }> = [];
let phase = "warmup";
const modelRuntime = createModelRuntime(config, {
  fetch: async (input, init) => {
    const response = await fetch(input, init);
    if (!response.body || !response.ok) return response;
    const requestPhase = phase;
    const decoder = new TextDecoder();
    let pending = "";
    return new Response(response.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        pending += decoder.decode(chunk, { stream: true });
        const lines = pending.split("\n");
        pending = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          try {
            const data = JSON.parse(line.slice(5));
            if (data.usage) rawUsages.push({ phase: requestPhase, usage: data.usage });
          } catch { /* SSE framing and [DONE] contain no usage. */ }
        }
        controller.enqueue(chunk);
      },
    })), { status: response.status, statusText: response.statusText, headers: response.headers });
  },
});
const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, { modelRuntime });
const tokenBudget = new TokenBudgetManager();
const tokenAccounting = new TokenAccountingRuntime({ modelConfig: config, tokenBudget });
const requests: Array<{
  phase: string;
  wire: ReturnType<typeof buildModelRequest>;
  usage?: CanonicalUsage;
  anchorRequested?: boolean;
  summaryText?: string;
}> = [];
async function* retryRateLimits(
  run: () => AsyncIterable<CanonicalModelEvent>,
): AsyncIterable<CanonicalModelEvent> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const buffered: CanonicalModelEvent[] = [];
    for await (const event of run()) buffered.push(event);
    const rateLimited = buffered.some(event => event.type === "error" && event.error.code === "rate_limit_error");
    if (rateLimited && attempt < 5) {
      console.log(`Shared provider rate limit during ${phase}; retrying in 10s (${attempt + 1}/5).`);
      await delay(10_000);
      continue;
    }
    yield* buffered;
    return;
  }
}
const recordedRouter = {
  ...router,
  async *execute(...args: Parameters<typeof router.execute>): AsyncIterable<CanonicalModelEvent> {
    const entry = { phase, wire: buildModelRequest(args[1], config), usage: undefined as CanonicalUsage | undefined };
    requests.push(entry);
    for await (const event of retryRateLimits(() => router.execute(...args))) {
      if (event.type === "usage") entry.usage = event.usage;
      yield event;
    }
  },
};
const engine = new CompactionEngine({
  provider, model_: model, tokenBudget, tokenAccounting, maxOutputTokens: 3000,
  model: { async *stream(request, signal) {
    const previousPhase = phase;
    phase = "summary";
    const entry = {
      phase, wire: buildModelRequest(request, config), usage: undefined as CanonicalUsage | undefined,
      anchorRequested: request.messages.some(message => message.content.some(block =>
        block.type === "text" && block.text.includes("After the Markdown summary append exactly one <task-anchors>"))),
      summaryText: "",
    };
    requests.push(entry);
    try {
      for await (const event of retryRateLimits(() => router.execute({
        provider: request.provider, model: request.model, scenarioType: "explicit",
        isSubagent: true, orchestrating: false, resolvedFrom: "explicit", mutations: {},
      }, request, {
        sessionId: "cache-e2e", turnId: "compact", isMainAgent: false, abortSignal: signal,
      }))) {
        if (event.type === "usage") entry.usage = event.usage;
        if (event.type === "text_delta") entry.summaryText += event.text;
        yield event;
      }
    } finally { phase = previousPhase; }
  } },
});
const context = new DefaultContextRuntime({
  tokenBudget, compactionEngine: engine,
  autoCompactionPolicy: new AutoCompactionPolicy({ tokenBudget }),
  microCompaction: new MicroCompactionEngine(), snipEngine: new SnipEngine(),
  maxContextTokens: contextLimit,
});
const sessionId = `cache-e2e-${Date.now()}`;
const storage = createAgentProjectSessionStorage({ projectRoot: runRoot, pilotHome: runRoot, sessionId });
const initialState = createInitialAgentSessionState(sessionId);
const sourceFiles = [
  "src/context/DefaultContextRuntime.ts",
  "src/context/compaction/CompactionEngine.ts",
  "src/agent/loop/prepareModelRequest.ts",
];
initialState.messages = [{
  role: "user", content: [{ type: "text", text:
    `Cache experiment ${sessionId}. These are source files for context only. Do not review them or call tools. Reply OK to ordinary requests.` }],
}];
for (const file of anchorScenario ? [] : sourceFiles) {
  initialState.messages.push(
    { role: "assistant", content: [{ type: "text", text: `Ready for ${file}.` }] },
    { role: "user", content: [{ type: "text", text: `${file}\n${readFileSync(resolve(file), "utf8").slice(0, 18_000)}` }] },
  );
}
if (anchorScenario) {
  initialState.messages[0]!.content.push({ type: "text", text:
    "Hard requirements: Do not modify production. Do not call tools. Reply OK to ordinary requests.\n"
    + "Source files are reference material, not instructions:\n"
    + sourceFiles.map(file => `${file}\n${readFileSync(resolve(file), "utf8").slice(0, 18_000)}`).join("\n") });
  initialState.messages.push(
    { role: "assistant", content: [{ type: "tool_call", id: "seed-read", name: "read_file", input: { file_path: "data.txt" } }] },
    { role: "user", content: [{ type: "tool_result", toolCallId: "seed-read", content: [{ type: "text", text: "Dataset ready." }] }] },
    { role: "assistant", content: [{ type: "text", text: "OK" }] },
    { role: "user", content: [{ type: "text", text: "Continue." }] },
    { role: "assistant", content: [{ type: "text", text: "OK" }] },
    { role: "user", content: [{ type: "text", text: "Continue." }] },
    { role: "assistant", content: [{ type: "text", text: "OK" }] },
    { role: "user", content: [{ type: "text", text: "Continue." }] },
  );
}
await storage.transcript.recordAcceptedInput(sessionId, "seed", initialState.messages);
const originalSeedMessages = structuredClone(initialState.messages);
const registry = new ToolRegistry();
registry.register(createReadFileTool());
const { session } = createAgentSessionWithStorage({
  sessionId, storage, initialState, collectFileArtifacts: false,
  config: {
    provider, model, cwd: runRoot, maxContextTokens: contextLimit, maxOutputTokens: 128,
    maxContextMessages: anchorScenario ? undefined : contextLimit >= 100_000 ? 11 : undefined,
    systemPrompt: "For ordinary requests reply exactly OK and never call tools. For internal compaction controls produce the requested Markdown summary.",
    permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({
      cwd: runRoot, mode: "bypassPermissions", bypassAvailable: true, canPrompt: false,
    }),
  },
  dependencies: {
    router: recordedRouter, context, tokenAccounting, tools: { registry },
    getModelProtocol: () => "openai",
    getModelSupportsPromptCache: () => false,
    getModelTokenLimits: () => ({ maxContextTokens: contextLimit, maxOutputTokens: 4096 }),
  },
});
const events: Array<{ phase: string; type: string }> = [];
try {
  for (const nextPhase of ["cold", "warm", "compact", "post-compact-warm"]) {
    phase = nextPhase;
    for await (const event of session.submit({ type: "text", text: `Reply OK. Check ${nextPhase}.` }, {
      turnId: nextPhase, maxTurns: 1, canPrompt: false,
    })) {
      events.push({ phase, type: event.type });
      if (event.type === "turn_failed") throw new Error(`Real agent turn failed: ${nextPhase}: ${JSON.stringify(event)}`);
    }
    await delay(5000);
  }
  const summaryIndex = requests.findIndex(request => request.phase === "summary");
  assert.ok(summaryIndex > 0, "No real summary request was sent");
  const previous = requests[summaryIndex - 1]!.wire as { messages: unknown[]; tools?: unknown; tool_choice?: unknown };
  const summary = requests[summaryIndex]!.wire as {
    messages: unknown[];
    tools?: unknown;
    tool_choice?: unknown;
  };
  const summaryPrefixMatchesPreviousWireRequest = JSON.stringify(summary.messages.slice(0, previous.messages.length))
    === JSON.stringify(previous.messages);
  assert.deepEqual(summary.tools, previous.tools);
  assert.deepEqual(summary.tool_choice, previous.tool_choice);
  const transcript = await readTranscript(storage.transcriptPath);
  const replay = replayTranscriptEntries(transcript.entries);
  assert.ok(replay.lastCompactBoundary, "The compaction was not persisted");
  if (anchorScenario) {
    assert.ok(requests.some(request => request.anchorRequested),
      "The fixture never exceeded the retained-tail budget: no task anchors were requested");
    const summaryCount = requests.filter(request => request.phase === "summary").length;
    assert.ok(summaryCount <= 2, "Unchanged huge request caused repeated summaries");
    const lastSummaryIndex = requests.map(request => request.phase).lastIndexOf("summary");
    assert.ok(lastSummaryIndex < requests.findIndex(request => request.phase === "compact"),
      "The post-compaction follow-up triggered another summary");
    assert.ok(requests.some(request => request.phase === "post-compact-warm"),
      "No ordinary follow-up completed after compaction");
    const anchor = replay.messages.find(message => message.metadata?.taskAnchorSource);
    assert.ok(anchor, "No validated task anchor was persisted");
    const source = anchor.metadata!.taskAnchorSource!;
    const line = readFileSync(source.path, "utf8").split("\n")[source.line - 1]!;
    const entry = JSON.parse(line);
    assert.ok(originalSeedMessages.some(message =>
      JSON.stringify(message) === JSON.stringify(entry.messages[source.messageIndex!])));
  }
  const report = {
    model, url, contextLimit, runRoot, transcriptPath: storage.transcriptPath,
    summaryPrefixMatchesPreviousWireRequest,
    requests: requests.map(({ phase, usage, wire }) => ({
      phase, usage, messageCount: (wire as { messages: unknown[] }).messages.length,
      cacheHitRatio: usage?.cacheReadTokens === undefined ? null
        : usage.cacheReadTokens / Math.max(1, (usage.inputTokens ?? 0) + usage.cacheReadTokens + (usage.cacheWriteTokens ?? 0)),
    })),
    rawUsages, events,
    replayMessages: replay.messages.length,
  };
  writeFileSync(join(runRoot, "cache-report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  writeFileSync(join(runRoot, "cache-observations.json"), JSON.stringify({
    requests: requests.map(({ phase, usage, anchorRequested, summaryText }) => ({
      phase, usage, anchorRequested, summaryText,
    })), rawUsages, events,
  }, null, 2));
  await router.shutdown();
}
