import assert from "node:assert/strict";
import test from "node:test";
import { loadEnabledChannels, channelRegistration, FeishuChannel, WeixinChannel, QQChannel, WeComChannel } from "../../src/adapters/index.js";

test("all 15 loader selections and four native channel boundaries declare honest registration", async () => {
  const keys = ["telegram", "discord", "slack", "matrix", "mattermost", "signal", "whatsapp", "bluebubbles", "dingtalk",
    "wecomCallback", "email", "sms", "homeassistant", "apiServer", "webhook"];
  const selected = await loadEnabledChannels(Object.fromEntries(keys.map(key => [key, { enabled: true }])));
  assert.equal(selected.length, 15);
  const channels = [...selected, new FeishuChannel(), new WeixinChannel(), new QQChannel(), new WeComChannel()];
  assert.equal(new Set(channels.map(channel => channel.channelKey)).size, 19);
  for (const channel of channels) {
    const registration = channelRegistration(channel);
    assert.equal(registration.id, channel.channelKey);
    assert.equal(registration.deduplication.restart, "none");
    assert.equal(registration.delivery, "legacy_boolean");
    assert.ok(registration.deduplication.gaps);
  }
  assert.equal(channelRegistration(selected.find(channel => channel.channelKey === "wecom_callback")!).configKey, "wecomCallback");
  assert.equal(channelRegistration(selected.find(channel => channel.channelKey === "api_server")!).configKey, "apiServer");
});
