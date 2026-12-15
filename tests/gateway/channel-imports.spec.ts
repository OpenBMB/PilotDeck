import assert from "node:assert/strict";
import { Session } from "node:inspector/promises";
import test from "node:test";

test("server startup leaves terminal and optional channels unloaded until requested", async (t) => {
  // Observe the actual module graph, including transitive re-exports, without timing thresholds.
  const session = new Session();
  session.connect();
  t.after(() => session.disconnect());
  const loaded = new Set<string>();
  session.on("Debugger.scriptParsed", ({ params }) => {
    const channel = params.url.match(/\/adapters\/channel\/([^/]+)\//)?.[1];
    if (channel) loaded.add(channel);
  });
  await session.post("Debugger.enable");

  await import("../../src/cli/pilotdeckServer.js");
  const { loadEnabledChannels } = await import("../../src/adapters/channel/loadEnabledChannels.js");
  assert.deepEqual(await loadEnabledChannels({ telegram: { enabled: false } }), []);
  for (const key of ["cli", "tui", "telegram", "slack", "weixin", "qq"]) {
    assert.equal(loaded.has(key), false, `${key} loaded before it was enabled`);
  }

  const channels = await loadEnabledChannels({ telegram: { enabled: true, token: "synthetic" } });
  assert.deepEqual(channels.map(channel => channel.channelKey), ["telegram"]);
  assert.ok(loaded.has("telegram"));
  assert.ok(!loaded.has("tui"));
});
