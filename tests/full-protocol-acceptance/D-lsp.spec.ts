import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createNodeStdioLspProvider } from "../../src/lsp/provider/NodeStdioLspProvider.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";

test("D-X09 real LSP concurrent processes close after success, abort and malformed peer; outside input never spawns", async t => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-lsp-"));
  const source = join(root, "source.ts");
  await writeFile(source, "const value = 1;\n");
  t.after(() => rm(root, { recursive: true, force: true }));
  const scope = { projectId: "D-project", sessionId: "D-lsp-session", actorId: "D-actor" };
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation(scope, store);
  const fixture = fileURLToPath(new URL("./D-lsp-server.mjs", import.meta.url));
  const request = { workspaceRoot: root, filePath: source, operation: "hover" as const, languageId: "typescript",
    position: { line: 0, character: 6 } };
  for (const mode of ["normal", "stall", "malformed"]) {
    const pidFile = join(root, `${mode}.pids`);
    const provider = observation.run(() => createNodeStdioLspProvider({ id: mode, command: process.execPath,
      args: [fixture, pidFile, mode], extensionToLanguage: { ".ts": "typescript" }, requestTimeoutMs: 1000, shutdownTimeoutMs: 50 }));
    try {
      if (mode === "normal") {
        const results = await Promise.all([provider.query(request), provider.query(request)]);
        assert.ok(results.every(result => result.kind === "hover"));
        for (const operation of ["goToDefinition", "findReferences", "goToImplementation"] as const) {
          const result = await provider.query({ ...request, operation });
          assert.equal(result.kind, "locations");
          if (result.kind === "locations") {
            assert.equal(result.locations.length, 1);
            assert.equal(result.locations[0]?.uri, new URL(`file://${source}`).href);
            assert.deepEqual(result.locations[0]?.range.start, { line: 0, character: 6 });
          }
        }
        const wire = (await readFile(pidFile + ".wire", "utf8")).trim().split("\n").map(line => JSON.parse(line));
        for (const method of ["textDocument/definition", "textDocument/references", "textDocument/implementation"]) {
          const sent = wire.filter(row => row.method === method);
          assert.equal(sent.length, 1);
          assert.equal(sent[0].params.textDocument.uri, new URL(`file://${source}`).href);
          assert.deepEqual(sent[0].params.position, { line: 0, character: 6 });
          if (method === "textDocument/references") assert.deepEqual(sent[0].params.context, { includeDeclaration: true });
        }
        await assert.rejects(provider.query({ ...request, filePath: join(root, "..", "outside.ts") }), { code: "LSP_MALFORMED_RESPONSE" });
      } else if (mode === "stall") {
        const controller = new AbortController();
        const pending = provider.query(request, controller.signal);
        const rejected = assert.rejects(pending, /D cancellation/);
        for (let index = 0; index < 100; index++) {
          try { if ((await readFile(pidFile, "utf8")).trim()) break; } catch {}
          await delay(10);
        }
        assert.ok((await readFile(pidFile, "utf8")).trim());
        controller.abort(new Error("D cancellation"));
        await rejected;
      } else {
        await assert.rejects(provider.query(request), { code: "LSP_MALFORMED_RESPONSE" });
      }
      const closing = provider.dispose?.();
      assert.equal(provider.dispose?.(), closing);
      await closing;
      const pids = (await readFile(pidFile, "utf8")).trim().split("\n").map(Number);
      assert.equal(pids.length, mode === "normal" ? 5 : 1);
      for (const pid of pids) assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
      await assert.rejects(provider.query(request), { code: "LSP_DISPOSED" });
      t.diagnostic(JSON.stringify({ mode, pids, aliveAfterDrain: 0 }));
    } finally { await provider.dispose?.(); }
  }
  const page = await createEntityQuery({ authorize: async () => scope, resolve: async bound => [store.source(bound)] })
    ({ ...scope, entityType: "lsp.query" });
  assert.ok(page.records.some(row => (row.data.entityChange as { phase: string }).phase === "confirmed"));
  assert.ok(page.records.some(row => (row.data.entityChange as { phase: string }).phase === "failed"));
});
