import assert from "node:assert/strict";
import test from "node:test";
import { getURLMarkdownContent, type FetchHook } from "../../src/tool/builtin/web/urlFetcher.js";
import { WebFetchUrlCache } from "../../src/tool/builtin/web/urlContentCache.js";

test("W3 web fetch must forward cancellation already present at dispatch", async () => {
  const parent = new AbortController();
  parent.abort(new Error("cancelled before fetch"));
  let receivedSignal: AbortSignal | undefined;
  const fetchHook: FetchHook = async (_url, init) => {
    receivedSignal = init.signal;
    if (init.signal.aborted) throw new Error("fetch aborted");
    return {
      status: 200, statusText: "OK", headers: { "content-type": "text/plain" },
      arrayBuffer: async () => new TextEncoder().encode("effect").buffer,
    };
  };
  const outcome = await getURLMarkdownContent("https://fixture.invalid/preabort", parent.signal,
    { fetchHook, cache: new WebFetchUrlCache() }).then(() => "success", () => "aborted");
  assert.equal(receivedSignal?.aborted, true, "already-aborted parent was replaced with a live fetch signal");
  assert.equal(outcome, "aborted");
});

test("W3 web fetch must keep parent cancellation connected while reading the body", async () => {
  const parent = new AbortController();
  let signalAtBodyAbort: boolean | undefined;
  const cache = new WebFetchUrlCache();
  const fetchHook: FetchHook = async (_url, init) => ({
    status: 200, statusText: "OK", headers: { "content-type": "text/plain" },
    arrayBuffer: async () => {
      parent.abort(new Error("cancelled after response headers"));
      signalAtBodyAbort = init.signal.aborted;
      if (init.signal.aborted) throw new Error("body aborted");
      return new TextEncoder().encode("body completed after cancellation").buffer;
    },
  });
  const outcome = await getURLMarkdownContent("https://fixture.invalid/body", parent.signal,
    { fetchHook, cache }).then(() => "success", () => "aborted");
  assert.equal(signalAtBodyAbort, true, "parent abort no longer reaches the response-body fetch signal");
  assert.equal(outcome, "aborted");
  assert.equal(cache.get("https://fixture.invalid/body"), undefined);
});
