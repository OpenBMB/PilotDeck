import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import type { AgentInput } from "../../src/agent/protocol/input.js";
import type { AgentHandle, AgentFollowupOptions } from "../../src/agent/scope/AgentHandle.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies } from "../../src/agent/runtime/AgentRuntimeDependencies.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { SubagentContinuationManager } from "../../src/agent/sub/SubagentContinuationManager.js";
import { SubagentProviderRegistry } from "../../src/agent/sub/SubagentProviderRegistry.js";
import { SUBAGENT_DEFINITIONS } from "../../src/agent/sub/builtinSubagentTypes.js";

type SinkMode = "logger" | "logger-fails" | "stderr-fails";
type Diagnostic = { level: string; operation: string; fields: unknown };

for (const mode of ["logger", "logger-fails", "stderr-fails"] as const) {
  test(`terminal-inspect preserves unknown and child identity with ${mode}`, async t => {
    const operation = "continuable-subagent:terminal-inspect";
    const sink = captureDiagnostics(t, operation, mode);
    const original = Object.assign(new TypeError("private inspect error"), { code: "INSPECT_FAILED" });
    const f = fixture();
    f.inspectError = original;
    try {
      await sink.observation.run(async () => {
        const admission = await f.start();
        assert.equal(await f.manager.disposeChild(admission.childSessionId), true);
        assert.equal(f.manager.size, 0);
        assert.equal(f.disposals, 1);
        assert.equal(f.inspects, 1);
        assert.equal(f.creates, 1);
        assert.equal(f.notices.length, 1);
        assert.match(f.notices[0]!.input.type === "text" ? f.notices[0]!.input.text : "", /settled: unknown/);
        assert.equal(f.notices[0]!.options.metadata, undefined);
        assert.equal(await f.manager.disposeChild(admission.childSessionId), false);
        assert.equal(f.notices.length, 1);
        assert.equal(f.inspectError, original);
        assertDiagnostic(sink, operation, admission.childSessionId, {
          name: "TypeError", code: "INSPECT_FAILED", thrownType: "object",
        }, mode);
      });
    } finally { await f.close(); }
  });

  test(`deadline-dispose retains drain and original failure with ${mode}`, async t => {
    const operation = "continuable-subagent:deadline-dispose";
    const sink = captureDiagnostics(t, operation, mode);
    const original = Object.assign(new Error("private dispose error"), { code: "DISPOSE_FAILED" });
    const f = fixture();
    f.disposeError = original;
    const disposeGate = deferred();
    f.disposeGate = disposeGate;
    try {
      await sink.observation.run(async () => {
        const admission = await f.start(new Date(Date.now() + 100).toISOString());
        await until(() => f.disposals === 1);
        assert.equal(f.manager.size, 1);
        assert.equal(f.notices.length, 0);
        assert.equal(f.inspects, 0);
        let drained = false;
        const pending = f.manager.drainDescendants(f.parent);
        const rejection = assert.rejects(pending, error => {
          assert.ok(error instanceof AggregateError);
          assert.equal(error.errors.length, 1);
          const disposal = error.errors[0];
          assert.ok(disposal instanceof AggregateError);
          assert.deepEqual(disposal.errors, [original]);
          assert.equal(disposal.errors[0], original);
          drained = true;
          return true;
        });
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(drained, false);
        assert.equal(f.disposals, 1);
        disposeGate.resolve();
        await rejection;
        await until(() => sink.diagnostics.some(row => row.operation === operation));
        assert.equal(f.manager.size, 0);
        assert.equal(f.disposals, 1);
        assert.equal(f.inspects, 1);
        assert.equal(f.notices.length, 1);
        assert.match(f.notices[0]!.input.type === "text" ? f.notices[0]!.input.text : "", /settled: unknown/);
        assert.equal(f.notices[0]!.options.metadata, undefined);
        await f.manager.drainDescendants(f.parent);
        assert.equal(f.disposals, 1);
        assert.equal(f.creates, 1);
        assertDiagnostic(sink, operation, admission.childSessionId, {
          name: "AggregateError", thrownType: "object",
        }, mode);
      });
    } finally { disposeGate.resolve(); await f.close(); }
  });
}

function captureDiagnostics(t: TestContext, target: string, mode: SinkMode) {
  const observation = new RuntimeObservation();
  const diagnostics: Diagnostic[] = [];
  const stderr: string[] = [];
  const stdout: string[] = [];
  t.mock.method(observation, "logger", () => ({
    log: (level: string, operation: string, fields: unknown) => {
      diagnostics.push({ level, operation, fields });
      if (operation === target && mode !== "logger") throw new Error("logger unavailable");
    },
  }) as ReturnType<RuntimeObservation["logger"]>);
  t.mock.method(process.stderr, "write", (chunk: unknown) => {
    stderr.push(String(chunk));
    if (mode === "stderr-fails") throw new Error("stderr unavailable");
    return true;
  });
  const stdoutWrite = process.stdout.write.bind(process.stdout);
  t.mock.method(process.stdout, "write", (chunk: unknown) => {
    // The test runner transports its own binary reports on stdout.
    if (typeof chunk !== "string") return stdoutWrite(chunk as Uint8Array);
    stdout.push(chunk);
    return true;
  });
  return { observation, diagnostics, stderr, stdout };
}

function assertDiagnostic(
  sink: ReturnType<typeof captureDiagnostics>, operation: string, sessionId: string,
  error: Record<string, string>, mode: SinkMode,
) {
  assert.deepEqual(sink.diagnostics.filter(row => row.operation === operation), [{
    level: "warn", operation, fields: { sessionId, error },
  }]);
  assert.deepEqual(sink.stderr, mode === "logger" ? [] : ["pilotdeck.loop logging failed\n"]);
  assert.deepEqual(sink.stdout, []);
  assert.equal(JSON.stringify(sink.diagnostics).includes("private"), false);
}

function fixture() {
  let id = 0;
  const f = {
    creates: 0, disposals: 0, inspects: 0,
    inspectError: undefined as Error | undefined,
    disposeError: undefined as Error | undefined,
    disposeGate: undefined as ReturnType<typeof deferred> | undefined,
    notices: [] as Array<{ input: AgentInput; options: AgentFollowupOptions }>,
  };
  const parent = { sessionId: "parent", state: "active",
    followup: async (input: AgentInput, options: AgentFollowupOptions = {}) => {
      f.notices.push({ input, options });
      return { itemId: "notice", turnId: "notice-turn" };
    },
  } as unknown as AgentHandle;
  const providers = new SubagentProviderRegistry();
  providers.register("local", { name: "local",
    capabilities: { continuation: true, depthLimit: true, toolFilter: true },
    prepareContinuable: async () => ({}),
  });
  const manager = new SubagentContinuationManager({ providers, uuid: () => `id-${++id}`,
    agents: { get: sessionId => sessionId === parent.sessionId ? parent : undefined },
    host: {
      create: async ({ childSessionId }) => {
        f.creates++;
        return { sessionId: childSessionId, state: "active",
          session: { recordSubagentDescriptor: async () => {} },
          followup: async (_input: AgentInput, options: AgentFollowupOptions) => {
            options.authorizeAdmission?.();
            return { itemId: options.itemId!, turnId: options.turnId! };
          },
          dispose: async () => {
            f.disposals++;
            await f.disposeGate?.promise;
            if (f.disposeError) throw f.disposeError;
          },
        } as unknown as AgentHandle;
      },
      inspect: async () => {
        f.inspects++;
        if (f.inspectError) throw f.inspectError;
        return { entries: [] };
      },
      resume: async () => { throw new Error("Unexpected cold resume"); },
    },
  });
  return Object.assign(f, { manager, parent,
    start: (operationDeadline?: string) => manager.start({
      parent, provider: "local", label: "logging", definition: { ...SUBAGENT_DEFINITIONS.explore },
      input: { type: "text", text: "run" }, operationDeadline,
      parentConfig: { provider: "p", model: "m" } as AgentRuntimeConfig,
      parentDependencies: {} as AgentRuntimeDependencies,
    }),
    close: async () => { await manager.dispose(); await providers.dispose(); },
  });
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

async function until(predicate: () => boolean) {
  const end = Date.now() + 3000;
  while (!predicate()) {
    if (Date.now() > end) throw new Error("Timed out waiting for caller barrier");
    await new Promise(resolve => setTimeout(resolve, 5));
  }
}
