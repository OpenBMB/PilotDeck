import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoopModelState } from "../../../src/agent/loop/model/AgentLoopModelState.js";
import {
  parseAgentLoopModelSessionStateProjection,
  serializeAgentLoopModelSessionStateProjection,
} from "../../../src/agent/modules/transport/agentLoopModelStateProjection.js";

test("model caps preserve route and lifetime boundaries across sidecar snapshots", () => {
  const state = new AgentLoopModelState({ provider: "p", model: "m", maxOutputTokens: 100 }, {});
  state.updateTokenCaps("p", "m", { sessionMaxOutputTokens: 200, hardMaxOutputTokens: 500, requestedMaxOutputTokens: 300, attemptMaxOutputTokens: 400 });
  assert.equal(state.currentMaxOutputTokens("p", "m"), 400);
  assert.equal(state.currentMaxOutputTokens("other", "m"), 100);
  state.consumeAttemptOutputCap("p", "m");
  assert.equal(state.currentMaxOutputTokens("p", "m"), 300);
  const snapshot = state.snapshotModelSessionState();
  assert.deepEqual(snapshot.tokenCaps, [{ provider: "p", model: "m", sessionMaxOutputTokens: 200, hardMaxOutputTokens: 500 }]);
  const restored = new AgentLoopModelState({ provider: "p", model: "m", maxOutputTokens: 100 }, {}, snapshot);
  snapshot.tokenCaps![0]!.sessionMaxOutputTokens = 999;
  assert.equal(restored.currentMaxOutputTokens("p", "m"), 200);
  assert.equal(state.currentMaxOutputTokens("p", "m"), 300);
  state.beginRun();
  assert.equal(state.currentMaxOutputTokens("p", "m"), 200);
});

test("prepared caps remain narrower unless a short-lived override requests more", () => {
  const state = new AgentLoopModelState({ provider: "p", model: "m", maxOutputTokens: 200 }, { getModelTokenLimits: () => ({ maxContextTokens: 10000, maxOutputTokens: 500 }) });
  const request = { provider: "p", model: "m", messages: [], maxOutputTokens: 50 };
  assert.equal(state.applyTokenCapsToRequest(request, "p", "m").maxOutputTokens, 50);
  state.updateTokenCaps("p", "m", { requestedMaxOutputTokens: 800, hardMaxOutputTokens: 600 });
  assert.equal(state.applyTokenCapsToRequest(request, "p", "m").maxOutputTokens, 500);
});

test("model state projection validates caps and excludes short-lived fields", () => {
  const parsed = parseAgentLoopModelSessionStateProjection({ tokenCaps: [{ provider: "p", model: "m", sessionMaxOutputTokens: 200, attemptMaxOutputTokens: 300 }] });
  assert.deepEqual(serializeAgentLoopModelSessionStateProjection(parsed!), { tokenCaps: [{ provider: "p", model: "m", sessionMaxOutputTokens: 200 }] });
  for (const cap of [{ attemptMaxOutputTokens: 300 }, { maxContextTokens: -1 }, { hardMaxOutputTokens: Infinity }]) {
    assert.throws(() => parseAgentLoopModelSessionStateProjection({ tokenCaps: [{ provider: "p", model: "m", ...cap }] }));
  }
});
