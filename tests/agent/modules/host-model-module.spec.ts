import assert from "node:assert/strict";
import test from "node:test";
import { createHostModelModule } from "../../../src/agent/modules/llm/hostModelModule.js";
import type { ModelInvokerPort } from "../../../src/agent/modules/protocol.js";

for (const ending of ["complete", "throw", "close", "abort"] as const) {
  for (const orchestrating of [false, true]) {
    test(`host routing lifecycle: ${ending}, orchestrating=${orchestrating}`, async () => {
      const invalidations: string[] = [];
      const metadata: Array<Record<string, unknown> | undefined> = [];
      const model: ModelInvokerPort = {
        async prepare({ request, context }) {
          metadata.push(context.metadata);
          return { request, provider: request.provider, model: request.model };
        },
        async *stream({ context }) {
          yield { type: "text_delta", text: "partial" };
          if (ending === "throw" || context.abortSignal?.aborted) throw new Error("interrupted");
        },
      };
      const module = createHostModelModule({ model, routing: {
        invalidateSticky(session) {
          invalidations.push(session);
          return { previousTier: session, previousProvider: "p", previousModel: "m", orchestrating };
        },
      } });
      const first = module.bindTurn!({ sessionId: "first", turnId: "one" });
      const other = module.bindTurn!({ sessionId: "other", turnId: "one" });
      const controller = new AbortController();
      const context = { sessionId: "first", turnId: "one", runId: "run", abortSignal: controller.signal, metadata: { custom: true } };
      const request = { provider: "p", model: "m", messages: [] };
      const prepared = await first.execution.prepare({ request, context });
      const iterator = first.execution.stream({ prepared, context })[Symbol.asyncIterator]();
      await iterator.next();
      if (ending === "close") await iterator.return!();
      else if (ending === "throw" || ending === "abort") {
        if (ending === "abort") controller.abort();
        await assert.rejects(iterator.next(), /interrupted/);
      } else await iterator.next();
      await first.execution.prepare({ request, context });
      await other.execution.prepare({ request, context: { ...context, sessionId: "other" } });
      const next = module.bindTurn!({ sessionId: "first", turnId: "two" });
      await next.execution.prepare({ request, context: { ...context, turnId: "two" } });
      assert.deepEqual(invalidations, ["first", "other", "first"]);
      assert.deepEqual(metadata, [
        { custom: true, previousTier: "first", previousProvider: "p", previousModel: "m" },
        { custom: true, ...(orchestrating ? { previousTier: "first" } : {}), previousProvider: "p", previousModel: "m" },
        { custom: true, previousTier: "other", previousProvider: "p", previousModel: "m" },
        { custom: true, previousTier: "first", previousProvider: "p", previousModel: "m" },
      ]);
    });
  }
}
