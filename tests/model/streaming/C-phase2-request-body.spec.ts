import assert from "node:assert/strict";
import test from "node:test";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import { complete, streamModel } from "../../../src/model/streaming/streamModel.js";
import type { InvocationLogRecord } from "../../../src/storage/invocationStorage.js";

for (const mode of ["complete", "sse", "nonstream-model"] as const) {
  test(`P0-19 ${mode} audits the exact sanitized HTTP body captured before stage`, async () => {
    const config = parseModelConfig({ providers: { p: {
      protocol: "openai", url: "https://example.test/v1", apiKey: "fixture",
      retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
      models: { m: { capabilities: { supportsStreaming: mode !== "nonstream-model" } } },
    } } });
    const extraBody = { temperature: 0.8, generationConfig: { temperature: 0.5, topP: 0.9 },
      metadata: { temperature: "application data" }, reasoning_effort: "high" };
    config.providers.p!.extraBody = extraBody;
    const staged: InvocationLogRecord[] = [], terminal: InvocationLogRecord[] = [], sent: string[] = [];
    const options = {
      invocation: {
        context: { workspaceId: "workspace", sessionId: "session", turnId: "turn", runId: "run",
          logicalCallId: "original-call", caller: "agent" as const },
        sink: {
          stage(record: InvocationLogRecord) {
            staged.push(structuredClone(record));
            config.providers.p!.extraBody = { metadata: { changedAfterStage: true } };
          },
          async append(record: InvocationLogRecord) { terminal.push(structuredClone(record)); },
        },
      },
      fetch: async (_url: unknown, init?: RequestInit) => {
        sent.push(String(init?.body));
        if (mode === "sse") return new Response([
          'data: {"choices":[{"delta":{"content":"ok"}}]}',
          'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}',
          "data: [DONE]", "",
        ].join("\n\n"), { headers: { "content-type": "text/event-stream" } });
        return new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: "ok" }, finish_reason: "stop" }] }),
          { headers: { "content-type": "application/json" } });
      },
    };
    const request = { provider: "p", model: "m", messages: [
      { role: "user" as const, content: [{ type: "text" as const, text: "exact request" }] },
    ] };
    if (mode === "complete") await complete(request, config, options);
    else for await (const _event of streamModel(request, config, options)) {}

    assert.equal(sent.length, 1); assert.equal(staged.length, 1); assert.equal(terminal.length, 1);
    const payload = JSON.parse(sent[0]!);
    assert.equal(payload.temperature, undefined);
    assert.deepEqual(payload.generationConfig, { topP: 0.9 });
    assert.deepEqual(payload.metadata, { temperature: "application data" });
    assert.equal(payload.reasoning_effort, "high");
    assert.equal(extraBody.temperature, 0.8);
    assert.deepEqual(extraBody.generationConfig, { temperature: 0.5, topP: 0.9 });
    for (const record of [staged[0]!, terminal[0]!]) {
      assert.equal(record.requestBody, sent[0]);
      assert.equal(record.requestBytes, Buffer.byteLength(sent[0]!));
      assert.equal(record.logicalCallId, "original-call");
      assert.equal(record.requestId, staged[0]!.requestId);
      assert.equal(record.requestLogId, staged[0]!.requestLogId);
    }
    assert.equal(terminal[0]!.outcome, "success");
    assert.equal(terminal[0]!.responseComplete, true);
  });
}
