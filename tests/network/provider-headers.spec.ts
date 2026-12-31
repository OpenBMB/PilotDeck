import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtempSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { buildProviderHeaders, complete, streamModel } from "../../src/model/streaming/streamModel.js";
import { createModelRuntime } from "../../src/model/ModelRuntime.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import type { ModelProtocol } from "../../src/model/protocol/canonical.js";

const home = mkdtempSync(join(tmpdir(), "pilotdeck-request-context-"));
const saved = { home: process.env.PILOT_HOME, mode: process.env.PILOTDECK_REQUEST_HEADERS };
before(() => { process.env.PILOT_HOME = home; process.env.PILOTDECK_REQUEST_HEADERS = "full"; });
after(() => {
  for (const [key, value] of [["PILOT_HOME", saved.home], ["PILOTDECK_REQUEST_HEADERS", saved.mode]]) {
    if (value === undefined) delete process.env[key!]; else process.env[key!] = value;
  }
  rmSync(home, { recursive: true, force: true });
});
const request = { provider: "test", model: "test-model", messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "hello" }] }] };
const config = (protocol: ModelProtocol, url = "https://example.test/v1") => parseModelConfig({ providers: { test: {
  protocol, url, requestHeadersMode: "full", headers: { "X-Test": "configured" }, apiKey: "test-key", models: { "test-model": {} }, retry: { baseDelayMs: 1, streamMaxRetries: 1 },
} } });
const responseBody = (protocol: ModelProtocol) => protocol === "google"
  ? { candidates: [{ content: { role: "model", parts: [{ text: "ok" }] }, finishReason: "STOP" }] }
  : protocol === "anthropic" ? { id: "msg_1", type: "message", role: "assistant", content: [{ type: "text", text: "ok" }], stop_reason: "end_turn" }
  : protocol === "openai-responses" ? { id: "resp_1", status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: "ok" }] }] }
  : { id: "chat_1", choices: [{ message: { role: "assistant", content: "ok" }, finish_reason: "stop" }] };

test("configured headers override defaults case-insensitively without duplicate auth", () => {
  const provider = config("openai").providers.test;
  provider.headers = { "User-Agent": "Enterprise/1", Authorization: "Bearer explicit", "X-PilotDeck-Version": "custom" };
  const headers = new Headers(buildProviderHeaders(provider));
  assert.equal(headers.get("user-agent"), "Enterprise/1");
  assert.equal(headers.get("authorization"), "Bearer explicit");
  assert.equal(headers.get("x-pilotdeck-version"), "custom");
});

for (const protocol of ["openai", "openai-responses", "anthropic", "google"] as const) {
  test(`${protocol}: legacy full mode cannot send attribution to the provider`, async () => {
    let received: IncomingHttpHeaders = {};
    let body = "";
    const server = createServer(async (req, res) => {
      received = req.headers;
      for await (const chunk of req) body += chunk;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(responseBody(protocol)));
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    try {
      const port = (server.address() as { port: number }).port;
      await complete({
        ...request,
        metadata: { purpose: "session_title_generation", sessionId: "private-session", turnId: "private-turn" },
      }, config(protocol, `http://127.0.0.1:${port}/v1`));
      assert.match(String(received["user-agent"]), /PilotDeck\//);
      assert.equal(received["x-test"], "configured");
      if (protocol === "anthropic") assert.equal(received["x-api-key"], "test-key");
      else if (protocol === "google") assert.equal(received["x-goog-api-key"], "test-key");
      else assert.equal(received.authorization, "Bearer test-key");
      assert.deepEqual(Object.keys(received).filter(name => name.startsWith("x-pilotdeck-")), []);
      assert.doesNotMatch(body, /x-pilotdeck|private-session|private-turn|session_title_generation|requestContext/);
      assert.equal(existsSync(join(home, "request-identity")), false);
    } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
  });
}

test("stream retries do not add attribution headers", async () => {
  const seen: Headers[] = [];
  const stream = streamModel(request, config("openai"), {
    fetch: async (_url, init) => {
      seen.push(new Headers(init?.headers));
      if (seen.length === 1) return new Response(JSON.stringify({ error: { message: "busy" } }), { status: 503 });
      return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n', { headers: { "content-type": "text/event-stream" } });
    },
  });
  for await (const _ of stream) { /* consume */ }
  assert.equal(seen.length, 2);
  for (const headers of seen) {
    assert.equal(headers.get("authorization"), "Bearer test-key");
    assert.deepEqual([...headers.keys()].filter(name => name.startsWith("x-pilotdeck-")), []);
  }
});

const goUrl = "https://opencode.ai/inference/go";

test("OpenCode Go routes retries, turns and auxiliary completions together without exposing local IDs", async () => {
  const seen: Array<string | null> = [];
  const modelConfig = config("openai", goUrl + "/openai");
  const modelRuntime = createModelRuntime(modelConfig, {
    fetch: async (_url, init) => {
      const headers = new Headers(init?.headers);
      seen.push(headers.get("x-opencode-session"));
      assert.doesNotMatch(JSON.stringify([...headers]) + init?.body, /private-session|private-turn/);
      if (seen.length === 1) return new Response("busy", { status: 503 });
      if (!JSON.parse(String(init?.body)).stream) return Response.json(responseBody("openai"));
      return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
        { headers: { "content-type": "text/event-stream" } });
    },
  });
  const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, { modelRuntime });
  for (const sessionId of ["private-session-a", "private-session-a", "private-session-b"]) {
    for await (const event of router.stream(request, { sessionId, turnId: "private-turn-" + seen.length, isMainAgent: true })) {
      assert.notEqual(event.type, "error");
    }
  }
  await modelRuntime.complete({ ...request, metadata: { sessionId: "private-session-a", purpose: "session_title_generation" } });
  assert.equal(seen.length, 5);
  assert.ok(seen[0] && seen[3]);
  assert.deepEqual(seen, [seen[0], seen[0], seen[0], seen[3], seen[0]]);
  assert.notEqual(seen[0], seen[3]);
  assert.deepEqual(modelConfig.providers.test.headers, { "X-Test": "configured" });
});

test("OpenCode Go scopes Responses routing to the HTTPS endpoint and respects custom headers", async () => {
  const seen: Array<string | null> = [];
  const fetch: typeof globalThis.fetch = async (_url, init) => {
    seen.push(new Headers(init?.headers).get("x-opencode-session"));
    return Response.json(responseBody("openai-responses"));
  };
  for (const url of [goUrl, goUrl + "/v1", goUrl + "ld", "https://example.test/inference/go", "http://opencode.ai/inference/go"]) {
    await complete(request, config("openai-responses", url), { fetch });
  }
  const custom = config("openai-responses", goUrl);
  custom.providers.test.headers["X-OpenCode-Session"] = "explicit";
  await complete(request, custom, { fetch });
  assert.ok(seen[0] && seen[1]);
  assert.notEqual(seen[0], seen[1]);
  assert.deepEqual(seen.slice(2), [null, null, null, "explicit"]);
});

test("OpenCode Go keeps configured routes and native prompt cache keys", async () => {
  const seen: Array<{ route: string | null; key?: string }> = [];
  const fetch: typeof globalThis.fetch = async (_url, init) => {
    assert.equal(init?.redirect, "error");
    seen.push({
      route: new Headers(init?.headers).get("x-opencode-session"),
      key: JSON.parse(String(init?.body)).prompt_cache_key,
    });
    return Response.json(responseBody("openai-responses"));
  };
  const cacheAffinity = { mode: "session" as const, keyFor: async () => "configured-route" };
  const cfg = config("openai-responses", goUrl);
  await complete(request, cfg, { fetch, cacheAffinity });
  assert.ok(seen[0].route);
  assert.equal(seen[0].key, "configured-route");

  cfg.providers.test.cacheAffinity = { enabled: true, header: "X-OpenCode-Session" };
  await complete(request, cfg, { fetch, cacheAffinity });
  assert.deepEqual(seen[1], { route: "configured-route", key: undefined });
});
