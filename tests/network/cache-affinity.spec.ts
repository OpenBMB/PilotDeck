import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createModelRuntime } from "../../src/model/ModelRuntime.js";
import { complete, streamModel } from "../../src/model/streaming/streamModel.js";
import { SessionCacheAffinity } from "../../src/session/storage/SessionCacheAffinity.js";

const header = "x-pilotdeck-cache-key";
const request = { provider: "gateway", model: "small", stream: true,
  messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "example" }] }] };
const config = (url = "https://example.test/v1") => parseModelConfig({ providers: {
  gateway: { protocol: "openai", url, apiKey: "test-key", models: { small: {}, excluded: {} },
    cacheAffinity: { enabled: true, models: ["small"] }, retry: { baseDelayMs: 1, requestMaxRetries: 0 } },
} });
const done = () => new Response('data: {"choices":[{"delta":{"content":"OK"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
  { headers: { "content-type": "text/event-stream" } });

test("loopback receives only the routing token and redirects cannot forward it", async t => {
  const keys: (string | string[] | undefined)[] = [];
  let redirect = false;
  const server = createServer(async (req, res) => {
    keys.push(req.headers[header]);
    let body = "";
    for await (const chunk of req) body += chunk;
    assert.doesNotMatch(body, /private-owner|cacheAffinity|private-turn/);
    if (redirect && req.url !== "/redirected") {
      res.writeHead(307, { location: "/redirected" });
      res.end();
      return;
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "ok" }, finish_reason: "stop" }] }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const cfg = config(`http://127.0.0.1:${address.port}/v1`);
  const cacheAffinity = new SessionCacheAffinity().scope("private-owner", "session");
  await complete(request, cfg, { cacheAffinity });
  await complete({ ...request, metadata: { sessionId: "private-owner", turnId: "private-turn" } }, cfg);
  await complete({ ...request, model: "excluded" }, cfg, { cacheAffinity });
  redirect = true;
  await assert.rejects(complete(request, cfg, { cacheAffinity }));
  assert.match(String(keys[0]), /^[a-f0-9-]{36}$/);
  assert.deepEqual(keys, [keys[0], undefined, undefined, keys[0]]);
});

test("endpoint discovery, usage negotiation, overload and interrupted output keep a single key", async () => {
  const keys: (string | null)[] = [];
  const responses = [
    new Response("unknown path", { status: 404 }),
    new Response("unsupported stream_options", { status: 422 }),
    new Response("busy", { status: 503 }),
    new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n', { headers: { "content-type": "text/event-stream" } }),
    done(),
  ];
  const events = [];
  for await (const event of streamModel(request, config("https://example.test"), {
    cacheAffinity: new SessionCacheAffinity().scope("conversation", "session"),
    fetch: async (_url, init) => {
      keys.push(new Headers(init?.headers).get(header));
      return responses.shift()!;
    },
  })) events.push(event);
  assert.deepEqual(events.filter(e => e.type === "error"), []);
  assert.ok(keys[0]);
  assert.deepEqual(keys, Array(5).fill(keys[0]));
  assert.doesNotMatch(JSON.stringify(events), new RegExp(keys[0]));
});

test("the final body controls eligibility and a shared runtime cannot lend its owner's key to a probe", async () => {
  const cfg = config();
  const scope = new SessionCacheAffinity().scope("owner", "session");
  const seen: (string | null)[] = [];
  const shared = {
    cacheAffinity: scope,
    fetch: async (_url: unknown, init?: RequestInit) => {
      seen.push(new Headers(init?.headers).get(header));
      return done();
    },
  };
  const runtime = createModelRuntime(cfg, shared);
  for await (const event of runtime.stream(request)) assert.notEqual(event.type, "error");
  for await (const event of runtime.stream(request, { cacheAffinity: scope })) assert.notEqual(event.type, "error");
  cfg.providers.gateway.extraBody = { model: "excluded" };
  for await (const event of runtime.stream(request, { cacheAffinity: scope })) assert.notEqual(event.type, "error");
  assert.ok(seen[1]);
  assert.deepEqual(seen, [null, seen[1], null]);
});

test("32 concurrent owners stay on their simulated channels over 20 turns", async () => {
  const routes = new Map<string, number>();
  const cfg = config();
  const storage = new SessionCacheAffinity();
  await Promise.all(Array.from({ length: 32 }, async (_, owner) => {
    const seen = new Set<number>();
    for (let turn = 0; turn < 20; turn++) {
      const cacheAffinity = storage.scope("owner-" + owner, "session");
      for await (const event of streamModel(request, cfg, {
        cacheAffinity,
        fetch: async (_url, init) => {
          const key = new Headers(init?.headers).get(header);
          assert.ok(key);
          if (!routes.has(key)) routes.set(key, routes.size % 4);
          seen.add(routes.get(key)!);
          return done();
        },
      })) assert.notEqual(event.type, "error");
    }
    assert.equal(seen.size, 1);
  }));
  assert.equal(routes.size, 32);
  assert.equal(new Set(routes.values()).size, 4);
});
