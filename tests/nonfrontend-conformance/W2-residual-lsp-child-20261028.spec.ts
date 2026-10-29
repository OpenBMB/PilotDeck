import assert from "node:assert/strict";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore, type EntityChange } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { createNodeStdioLspProvider } from "../../src/lsp/provider/NodeStdioLspProvider.js";

// A real child exposes two gates: shutdown response and physical process exit.
const server = String.raw`
let buffer = Buffer.alloc(0);
let shutdownId;
function send(message) {
  const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message }));
  process.stdout.write('Content-Length: ' + body.length + '\r\n\r\n');
  process.stdout.write(body);
}
process.on('SIGUSR1', () => send({ id: shutdownId, result: null }));
process.on('SIGUSR2', () => process.exit(0));
process.stdin.on('data', chunk => {
  buffer = Buffer.concat([buffer, chunk]);
  while (true) {
    const split = buffer.indexOf('\r\n\r\n');
    if (split < 0) return;
    const size = Number(/Content-Length: (\d+)/i.exec(buffer.subarray(0, split).toString())[1]);
    if (buffer.length < split + 4 + size) return;
    const message = JSON.parse(buffer.subarray(split + 4, split + 4 + size).toString());
    buffer = buffer.subarray(split + 4 + size);
    if (message.method === 'shutdown') {
      shutdownId = message.id;
      send({ method: 'w2/shutdown-held' });
    } else if (message.method === 'exit') {
      send({ method: 'w2/exit-held' });
    } else if (message.id !== undefined) {
      send({ id: message.id, result: message.method === 'initialize'
        ? { capabilities: { hoverProvider: true } } : { contents: 'original hover' } });
    }
  }
});`;

test("W2 residual LSP query and disposal wait for real child close before confirming original facts", async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "W2-lsp-close-")));
  await writeFile(join(root, "source.ts"), "const value = 1;\n");
  const scope = { projectId: "W2-project", sessionId: "session", actorId: "actor" };
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ ...scope, turnId: "turn", logicalCallId: "call" }, store);
  let child: ChildProcessWithoutNullStreams | undefined;
  let children = 0;
  let shutdownEntered!: () => void;
  let exitEntered!: () => void;
  const shutdownHeld = new Promise<void>(resolve => { shutdownEntered = resolve; });
  const exitHeld = new Promise<void>(resolve => { exitEntered = resolve; });
  const provider = observation.run(() => createNodeStdioLspProvider({
    id: "real-child", command: process.execPath, args: ["-e", server],
    extensionToLanguage: { ".ts": "typescript" }, requestTimeoutMs: 5000, shutdownTimeoutMs: 5000,
    spawn: ((...args: Parameters<typeof spawn>) => {
      child = spawn(...args) as ChildProcessWithoutNullStreams;
      children++;
      let output = "";
      child.stdout.on("data", chunk => {
        output += String(chunk);
        if (output.includes("w2/shutdown-held")) shutdownEntered();
        if (output.includes("w2/exit-held")) exitEntered();
      });
      return child;
    }) as typeof spawn,
  }));
  let settled = false;
  let disposed = false;
  const completion = observation.run(() => provider.query({ operation: "hover", workspaceRoot: root,
    filePath: "source.ts", position: { line: 0, character: 0 }, languageId: "typescript" }))
    .then(result => { settled = true; return result; });
  // Observe rejection immediately; the assertion below still receives the original result/error.
  void completion.catch(() => undefined);
  let disposal: Promise<void> | undefined;
  try {
    await shutdownHeld;
    assert.ok(child?.pid);
    const closed = once(child, "close");
    const before = store.query({ ...scope, entityType: "lsp.query" }).records;
    assert.deepEqual(before.map(record => (record.data.entityChange as unknown as EntityChange).phase), ["started"]);
    assert.equal(settled, false);
    const originalDisposal = provider.dispose!();
    assert.strictEqual(provider.dispose!(), originalDisposal);
    assert.ok(originalDisposal instanceof Promise);
    disposal = originalDisposal.then(() => { disposed = true; });
    child.kill("SIGUSR1");
    await exitHeld;
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(child.exitCode, null);
    assert.equal(child.signalCode, null);
    assert.equal(settled, false);
    assert.equal(disposed, false);
    assert.deepEqual(store.query({ ...scope, entityType: "lsp.query" }).records, before);
    child.kill("SIGUSR2");
    await closed;
    assert.deepEqual(await completion, { kind: "hover", hover: { contents: "original hover" } });
    await disposal;
    assert.equal(child.exitCode, 0);
    assert.throws(() => process.kill(child!.pid!, 0), { code: "ESRCH" });
    const original = store.query({ ...scope, entityType: "lsp.query" }).records;
    assert.deepEqual(original.map(record => (record.data.entityChange as unknown as EntityChange).phase), ["started", "confirmed"]);
    assert.equal(original[0].correlation.operationId, original[1].correlation.operationId);
    const query = createEntityQuery({ authorize: async () => scope, resolve: async bound => [store.source(bound)] });
    const input = { ...scope, entityType: "lsp.query", limit: 1 };
    const first = await query(input);
    const second = await query({ ...input, cursor: first.nextCursor });
    assert.deepEqual([...first.records, ...second.records].map(record => record.eventId), original.map(record => record.eventId));
    assert.equal(children, 1);
    assert.deepEqual(store.query({ ...scope, entityType: "lsp.query" }).records, original);
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await Promise.allSettled([completion, disposal, provider.dispose!()]);
    await rm(root, { recursive: true, force: true });
  }
});
