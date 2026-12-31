import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { resolveCacheAffinity, type CacheAffinityContext } from "../../src/model/cache/CacheAffinity.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { normalizeOpenAIUsage } from "../../src/model/response/normalizeUsage.js";
import { SessionCacheAffinity } from "../../src/session/storage/SessionCacheAffinity.js";

const config = (cacheAffinity: unknown, extra = {}) => parseModelConfig({ providers: {
  primary: { protocol: "openai", url: "https://example.test/v1", apiKey: "test-key",
    models: { small: {}, large: {} }, cacheAffinity, ...extra },
} }).providers.primary;

async function resolveCacheHeader(provider: ReturnType<typeof config>, model: string, scope?: CacheAffinityContext) {
  return (await resolveCacheAffinity(provider, { model }, scope))?.header;
}

test("unconfigured OpenAI providers use native keys only on scoped calls and respect explicit policies", async () => {
  const scope = new SessionCacheAffinity().scope("owner", "session");
  for (const protocol of ["openai", "openai-responses"]) {
    const provider = config(undefined, { protocol });
    const body = { model: "small" };
    assert.equal(await resolveCacheAffinity(provider, body), undefined);
    const first = await resolveCacheAffinity(provider, body, scope);
    assert.match(String(first?.body?.prompt_cache_key), /^[a-f0-9-]{36}$/);
    assert.equal(first?.header, undefined);
    assert.deepEqual(await resolveCacheAffinity(provider, body, scope), first);
    assert.equal(await resolveCacheAffinity(provider, { ...body, prompt_cache_key: "existing" }, scope), undefined);
    assert.equal(await resolveCacheAffinity(config({ enabled: false }, { protocol }), body, scope), undefined);

    const policy = config({ enabled: true, defaultMethod: "prompt_cache_key", disabledModels: ["small"],
      methods: { small: "header", large: "header" } }, { protocol });
    assert.equal(await resolveCacheAffinity(policy, body, scope), undefined);
    assert.equal((await resolveCacheHeader(policy, "large", scope))?.[0], "x-pilotdeck-cache-key");
    assert.ok((await resolveCacheAffinity(policy, { model: "future" }, scope))?.body?.prompt_cache_key);
  }
});

test("affinity validates explicit policies and skips disabled or unsupported routes", async () => {
  for (const raw of [null, true, {}, { enabled: "true" }, { enabled: true, model: "small" },
    ...["Host", "Cookie", "X-Api-Key", "Authorization", "user-agent", "Content-Length", "X-session\nkey", "X-Forwarded-For"]
      .map(header => ({ enabled: true, header })),
    ...[[], [""], [1], "small"].map(models => ({ enabled: true, models }))]) {
    assert.throws(() => config(raw), /cacheAffinity/);
  }
  const native = { enabled: true, defaultMethod: "prompt_cache_key" };
  assert.throws(() => config(native, { protocol: "anthropic" }), /cacheAffinity/);
  assert.throws(() => config({ ...native, defaultMethod: "bad" }), /cacheAffinity/);
  assert.throws(() => config({ ...native, models: ["small"], disabledModels: ["large"] }), /cacheAffinity/);
  for (const disabledModels of [[], "small", [" "], [0]]) {
    assert.throws(() => config({ ...native, disabledModels }), /cacheAffinity/);
  }
  assert.throws(() => config({ enabled: true }, { headers: { "x-pilotdeck-cache-KEY": "fixed" } }), /conflicts/);
  assert.throws(() => config({ enabled: true }, { protocol: "google" }), /does not support google/);
  const scope = { mode: "session" as const, keyFor: async () => assert.fail("unexpected identity lookup") };
  for (const provider of [config(undefined, { protocol: "anthropic" }), config(undefined, { protocol: "google" }),
    config({ enabled: false }), config({ enabled: true, models: ["large"] })]) {
    assert.equal(await resolveCacheHeader(provider, "small", scope), undefined);
  }
  assert.equal(await resolveCacheHeader(config({ enabled: true }), "small"), undefined);
});

test("race-safe keys survive reopening and isolate sessions, models, projects and actual providers", async t => {
  const dir = await mkdtemp(join(tmpdir(), "pd-cache-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "a.jsonl");
  const provider = config({ enabled: true, header: "X-Session-Affinity" });
  const a = new SessionCacheAffinity(path);
  const own = a.scope("owner", "session");
  const inherit = a.scope("owner", "inherit");
  assert.equal(await resolveCacheHeader(provider, "small", inherit), undefined);
  assert.deepEqual(await readdir(dir), []);
  const attempts = await Promise.all(Array.from({ length: 100 }, (_, i) =>
    resolveCacheHeader(provider, "small", i % 2 ? own : new SessionCacheAffinity(path).scope("owner", "session"))));
  const [header, key] = attempts[0]!;
  assert.equal(header, "x-session-affinity");
  assert.match(key, /^[a-f0-9-]{36}$/);
  assert.ok(attempts.every(result => result?.[1] === key));
  assert.deepEqual(await resolveCacheHeader(provider, "small", inherit), [header, key]);
  assert.equal((await readdir(path + ".affinity")).length, 1);
  const different = await Promise.all([
    resolveCacheHeader(provider, "large", own),
    resolveCacheHeader({ ...provider, url: provider.url + "/other" }, "small", own),
    resolveCacheHeader({ ...provider, id: "secondary" }, "small", own),
    resolveCacheHeader(provider, "small", a.scope("child", "session")),
    resolveCacheHeader(provider, "small", new SessionCacheAffinity(join(dir, "b.jsonl")).scope("owner", "session")),
  ]);
  assert.equal(new Set([key, ...different.map(item => item![1])]).size, 6);
  assert.deepEqual(await resolveCacheHeader(provider, "small", new SessionCacheAffinity(path).scope("owner", "session")), [header, key]);
  await rm(path + ".affinity", { recursive: true });
  assert.notEqual((await resolveCacheHeader(provider, "small", new SessionCacheAffinity(path).scope("owner", "session")))![1], key);
});

test("unwritable storage falls back to a stable in-memory key", async t => {
  const dir = await mkdtemp(join(tmpdir(), "pd-cache-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "blocked");
  await writeFile(path + ".affinity", "unavailable");
  const cache = new SessionCacheAffinity(path);
  const first = await cache.scope("owner", "session").keyFor("target");
  assert.ok(first);
  assert.equal(await cache.scope("owner", "session").keyFor("target"), first);
  assert.equal(await cache.scope("owner", "inherit").keyFor("target"), first);
});

test("usage accepts cache hit/miss counts without double-counting or inventing hits", () => {
  const raw = { prompt_cache_hit_tokens: 80, prompt_cache_miss_tokens: 20, completion_tokens: 5 };
  const expected = { inputTokens: 20, cacheReadTokens: 80, outputTokens: 5, totalTokens: 105,
    cacheWriteTokens: undefined, nativeCost: undefined };
  assert.deepEqual(normalizeOpenAIUsage(raw), expected);
  assert.deepEqual(normalizeOpenAIUsage({ ...raw, prompt_tokens: 100, prompt_tokens_details: { cached_tokens: 80 } }), expected);
  assert.deepEqual(normalizeOpenAIUsage({ ...raw, prompt_tokens: 100, prompt_tokens_details: { cached_tokens: 0 } }),
    { ...expected, cacheReadTokens: 0, inputTokens: 100 });
  assert.equal(normalizeOpenAIUsage({ prompt_tokens: 100 })?.cacheReadTokens, undefined);
});

test("affinity methods are protocol-specific and never grant access outside the model list", async () => {
  for (const methods of [[], null, "header", { small: true }, { small: "auto" }, { " ": "header" },
    { small: "metadata.user_id" }]) {
    assert.throws(() => config({ enabled: true, methods }), /cacheAffinity/);
  }
  assert.throws(() => config({ enabled: true, methods: { small: "prompt_cache_key" } }, { protocol: "anthropic" }), /cacheAffinity/);
  const scope = new SessionCacheAffinity().scope("owner", "session");
  for (const protocol of ["openai", "openai-responses", "anthropic"]) {
    const method = protocol === "anthropic" ? "metadata.user_id" : "prompt_cache_key";
    const provider = config({ enabled: true, models: ["small"], methods: { large: method } }, { protocol });
    assert.equal(await resolveCacheAffinity(provider, { model: "large" }, scope), undefined);
    assert.equal((await resolveCacheHeader(provider, "small", scope))?.[0], "x-pilotdeck-cache-key");
  }
});
