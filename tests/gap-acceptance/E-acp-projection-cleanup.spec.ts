import assert from "node:assert/strict";
import test from "node:test";
import { AcpGatewayAdapter } from "../../src/adapters/acp/AcpGatewayAdapter.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const mode of ["normal", "missing", "duplicate", "mismatch", "terminal-error", "iterator-error",
  "cleanup-error", "status-error", "cancel-unknown", "cancel-error", "cancel-mismatch", "cancel-no-active",
  "close-error", "active-dispose"] as const) {
  test(`artifact refusal retains application failure and cleanup truth: ${mode}`, async () => {
    const entered = deferred(); const release = deferred(); const closing = deferred(); const closeRelease = deferred();
    const original = new Error(`${mode} original`);
    let closes = 0; let aborts = 0;
    const adapter = new AcpGatewayAdapter({ projectKey: "/project",
      async prepareSession(input) { return input; }, async sendUpdate() {},
      gateway: { async newSession() { return { sessionKey: "session" }; },
        async closeSession() { closes++; closing.resolve(); await closeRelease.promise; if (mode === "close-error") throw original; },
        async abortTurnWithConfirmation(input) {
          aborts++; release.resolve();
          if (mode === "cancel-error") throw original;
          return { ...input, runId: mode === "cancel-mismatch" ? "foreign" : input.runId,
            request: mode === "cancel-no-active" ? "no_active_turn" : "requested",
            cleanup: mode === "cancel-unknown" || mode === "cancel-no-active" ? "unknown" : "normal_path_completed" };
        },
        async *submitTurn(input): AsyncIterable<GatewayEvent> {
          const runId = input.runId;
          yield { type: "file_artifacts", runId, artifacts: [] };
          entered.resolve(); await release.promise;
          if (mode === "iterator-error") throw original;
          if (mode === "status-error") yield { type: "error", runId, message: "failed", recoverable: false };
          if (mode === "missing") return;
          const terminal: GatewayEvent = { type: "turn_completed", runId: mode === "mismatch" ? "foreign" : runId,
            resultType: "success", finishReason: "completed", usage: {},
            ...(mode === "terminal-error" ? { errors: [{ code: "agent_model_error", message: "failed" }] } : {}) };
          yield terminal;
          if (mode === "cleanup-error") throw original;
          if (mode === "duplicate") yield terminal;
        } } });
    adapter.initialize({ protocolVersion: 1 });
    const session = await adapter.newSession({ cwd: "/project", mcpServers: [] });
    const running = adapter.prompt({ ...session, prompt: [{ type: "text", text: "artifact" }] });
    const outcome = running.catch(error => error);
    await entered.promise;
    let disposal: Promise<void> | undefined;
    let disposalResult: Promise<unknown> | undefined;
    if (mode === "active-dispose") { disposal = adapter.dispose(); disposalResult = disposal.catch(error => error); }
    else if (mode.startsWith("cancel-")) await adapter.cancel(session).catch(() => {});
    else release.resolve();
    const error = await outcome;
    const safe = ["normal", "close-error", "active-dispose"].includes(mode);
    assert.equal(error.code, safe ? "CAPABILITY_UNAVAILABLE" : "result_unknown");
    if (!disposal) { disposal = adapter.dispose(); disposalResult = disposal.catch(error => error); }
    let settled = false; void disposal.then(() => { settled = true; }, () => { settled = true; });
    if (safe) { await closing.promise; assert.equal(settled, false); }
    closeRelease.resolve();
    const disposed = await disposalResult;
    if (mode === "normal" || mode === "active-dispose") assert.equal(disposed, undefined);
    else assert.equal((disposed as { code: string }).code, "result_unknown");
    assert.equal(closes, safe ? 1 : 0);
    if (mode === "normal" || mode === "close-error") assert.equal(aborts, 0);
    if (mode === "iterator-error" || mode === "cleanup-error") assert.equal(error.cause.errors.at(-1), original);
    if (mode === "cancel-error") assert.equal(error.cause.errors.at(-1), original);
    if (!safe) {
      const causes = error.cause instanceof AggregateError ? error.cause.errors : [error.cause];
      assert.ok(causes.some((cause: { code?: string }) => cause?.code === "CAPABILITY_UNAVAILABLE"));
    }
    if (mode === "close-error") assert.ok((disposed as Error & { cause: AggregateError }).cause.errors.includes(original));
  });
}
