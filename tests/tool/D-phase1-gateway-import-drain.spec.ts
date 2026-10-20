import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import { UploadStore } from "../../src/gateway/dialog/UploadStore.js";
import type { SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { createNsjailAttachmentDeliveryPort } from "../../src/sandbox/nsjail/NsjailAttachmentDeliveryPort.js";
import { fenceNsjailSessionPort } from "../../src/sandbox/nsjail/NsjailSessionPorts.js";
import { createExecutionWorldBundleWithOwner, createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import { createNodeFsPort } from "../../src/tool/execution-world/NodeFsPort.js";
import { nodeProjectSessionStorageProvider } from "../../src/session/storage/ProjectSessionStorageProvider.js";
import type { SessionPersistence } from "../../src/session/persistence/SessionPersistence.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("production Gateway close drains an accepted upload import before admitting the replacement generation", { timeout: 15_000 }, async t => {
  const root = await fs.mkdtemp(join(tmpdir(), "pilotdeck-D-gateway-import-"));
  const entered = deferred();
  const release = deferred();
  const disposalStarted = deferred();
  const bindings: TrustedSessionBinding[] = [];
  const copies: Array<{ generation: number; path: string }> = [];
  const disposed: number[] = [];
  const ran: Array<{ generation: number; messages: string }> = [];
  let uploadAcquires = 0;
  let uploadReleases = 0;
  const leasedPaths: string[] = [];
  const writerTrace: Array<Record<string, unknown>> = [];
  const writerStates: Array<{ id: number; path: string; acquired: boolean; closed: boolean; token?: string }> = [];
  const artifactDir = process.env.PILOTDECK_D_IMPORT_WRITER_ARTIFACT_DIR;
  const releaseWriterClose = deferred();
  const writerCloseStarted = deferred();
  let nativeFacts: unknown;
  let heldWriterId: number | undefined;
  const storageProvider = artifactDir ? {
    ...nodeProjectSessionStorageProvider,
    create(input: Parameters<typeof nodeProjectSessionStorageProvider.create>[0]) {
      const backend = nodeProjectSessionStorageProvider.create(input);
      const original = backend.persistence;
      const state = { id: writerStates.length, path: input.transcriptPath, acquired: false, closed: false, token: undefined as string | undefined };
      writerStates.push(state);
      writerTrace.push({ event: "created", id: state.id, path: state.path });
      const persistence: SessionPersistence = new Proxy(original, {
        get(target, key) {
          if (key === "acquireWriter") return async () => {
            writerTrace.push({ event: "acquire-start", id: state.id });
            try {
              await original.acquireWriter!();
              const owner = JSON.parse(await fs.readFile(`${state.path}.writer.lock`, "utf8"));
              state.acquired = true; state.token = owner.token;
              heldWriterId ??= state.id;
              writerTrace.push({ event: "acquired", id: state.id, owner });
            } catch (error) {
              const lockBytes = await fs.readFile(`${state.path}.writer.lock`, "utf8");
              const owner = JSON.parse(lockBytes);
              writerTrace.push({ event: "acquire-rejected", id: state.id, error: String(error), lockBytes,
                holders: writerStates.filter(s => s.path === state.path && s.acquired && !s.closed && s.token === owner.token).map(s => s.id) });
              throw error;
            }
          };
          if (key === "close") return async () => {
            writerTrace.push({ event: "close-start", id: state.id });
            if (state.id === heldWriterId) {
              writerCloseStarted.resolve();
              await releaseWriterClose.promise;
            }
            await original.close!();
            state.closed = true;
            writerTrace.push({ event: "close-end", id: state.id });
          };
          if (key === "append") return async (entry: Parameters<SessionPersistence["append"]>[0]) => {
            writerTrace.push({ event: "append-start", id: state.id, type: entry.type, turnId: entry.turnId, sequence: entry.sequence });
            await original.append(entry);
            writerTrace.push({ event: "append-end", id: state.id, type: entry.type, turnId: entry.turnId, sequence: entry.sequence });
          };
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      return { ...backend, persistence };
    },
  } : undefined;
  const uploads = new UploadStore({ resolveProject: async () => root, listProjects: async () => [root] });
  const acquireUpload = uploads.acquireAttachmentLease.bind(uploads);
  uploads.acquireAttachmentLease = async (...args) => {
    const lease = await acquireUpload(...args);
    uploadAcquires++;
    leasedPaths.push(...lease.attachments.map(attachment => attachment.path));
    return { ...lease, async release() { uploadReleases++; await lease.release(); } };
  };
  let local: ReturnType<typeof createLocalGateway> | undefined;
  const pending: Promise<unknown>[] = [];
  t.after(async () => {
    release.resolve();
    releaseWriterClose.resolve();
    await Promise.allSettled(pending);
    await local?.dispose();
    if (artifactDir) {
      await fs.mkdir(artifactDir, { recursive: true });
      await fs.writeFile(join(artifactDir, "writer-facts.json"), JSON.stringify({ root, writerStates, writerTrace, nativeFacts }, null, 2));
    }
    await fs.rm(root, { recursive: true, force: true });
  });
  await fs.writeFile(join(root, "pilotdeck.yaml"), `
schemaVersion: 1
agent:
  model: test/test
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models:
        test:
          capabilities:
            supportsToolUse: true
`);
  const provider: SessionExecutionProvider = {
    id: "D-native-import-fixture", contractVersion: 1,
    async probe() { return { ready: true, providerId: this.id }; },
    async createSession(binding) {
      bindings.push(binding);
      let stopped = false;
      const native = createNodeExecutionWorldBundle({ projectRoot: binding.storage.workspace, sandboxMode: "danger-full-access" });
      const delivery = createNsjailAttachmentDeliveryPort({ ...createNodeFsPort(), fileHistoryFs: {
        ...fs,
        async mkdir(path, options) {
          await fs.mkdir(path, options);
          if (binding.generation === 1) { entered.resolve(); await release.promise; }
        },
        async writeFile(path, bytes) {
          await fs.writeFile(path, bytes);
          copies.push({ generation: binding.generation, path });
        },
      } }, join(binding.storage.control!, "exports"), join(binding.storage.artifact!, "imports"));
      const world = createExecutionWorldBundleWithOwner({ ...native,
        attachmentDelivery: fenceNsjailSessionPort(delivery, () => {
          if (stopped) throw new Error("Original execution generation is closed");
        }),
      }, () => native.dispose());
      let disposal: Promise<void> | undefined;
      return {
        sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
        hostWorkspaceRoot: binding.storage.workspace, world,
        async stop() { stopped = true; await world.dispose(); },
        dispose() {
          stopped = true;
          disposalStarted.resolve();
          return disposal ??= world.dispose().then(() => { disposed.push(binding.generation); });
        },
      };
    },
    async dispose() {},
  };
  local = createLocalGateway({
    projectRoot: root, pilotHome: root, sessionExecutionProvider: provider,
    uploadLifecycle: uploads,
    storageProvider,
    sessionExecutionStorageRoot: join(root, "execution"),
    sessionTitleProviderFactory: () => ({ providerId: "fixture-null", async generate() { return null; } }),
    __testAgentLoopFactory: () => ({
      snapshotFileState: () => ({}),
      async *run(input) {
        ran.push({ generation: bindings.at(-1)!.generation, messages: JSON.stringify(input.turn.messages) });
        const result = {
          type: "success" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId,
          finalMessage: { role: "assistant" as const, content: [{ type: "text" as const, text: "fixture complete" }] },
          stopReason: "completed" as const, usage: {}, permissionDenials: [], turns: 1,
          startedAt: new Date().toISOString(), completedAt: new Date().toISOString(),
        };
        yield { type: "turn_completed", sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
        return { result, messages: input.turn.messages };
      },
    }),
  });
  const gateway = local.gateway;
  const uploadCreate = gateway.uploadCreate?.bind(gateway);
  const uploadPart = gateway.uploadPart?.bind(gateway);
  const uploadComplete = gateway.uploadComplete?.bind(gateway);
  assert.ok(uploadCreate && uploadPart && uploadComplete);
  const bytes = Buffer.from("UNIQUE_D_UPLOAD_CONTENT");
  const upload = await uploadCreate({ projectKey: root, files: [
    { clientFileId: "file", name: "note.txt", relativePath: "note.txt", size: bytes.byteLength, mimeType: "text/plain" },
  ] });
  await uploadPart({ uploadId: upload.uploadId, clientFileId: "file", contentBase64: bytes.toString("base64") });
  assert.equal((await uploadComplete({ uploadId: upload.uploadId })).status, "completed");
  const submit = (runId: string) => collect(gateway.submitTurn({
    sessionKey: "session", projectKey: root, channelKey: "test", runId, message: "inspect upload",
    uploadedAttachments: [{ uploadId: upload.uploadId }],
  }));
  let firstFinished = false;
  const first = submit("old-import").then(events => { firstFinished = true; return events; });
  pending.push(first);
  await entered.promise;
  assert.equal(ran.length, 0);
  assert.equal(copies.length, 0);
  assert.equal(uploadAcquires, 1);
  assert.equal(uploadReleases, 0);
  assert.equal(await fs.readFile(leasedPaths[0]!, "utf8"), bytes.toString());
  let closed = false;
  const closing = gateway.closeSession({ sessionKey: "session" }).then(() => { closed = true; });
  pending.push(closing);
  await disposalStarted.promise;
  assert.equal(closed, false);
  assert.deepEqual(disposed, []);
  assert.equal(bindings.length, 1);
  const duringClose = await submit("during-close");
  assert.equal(duringClose.some(event => event.type === "error"), true, JSON.stringify(duringClose));
  assert.equal(bindings.length, 1);
  assert.equal(uploadAcquires, 1);
  assert.equal(uploadReleases, 0);
  assert.equal(closed, false);
  release.resolve();
  if (artifactDir) {
    await writerCloseStarted.promise;
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(firstFinished, false, "failure status is waiting for the original closing writer");
    assert.equal(closed, false);
    const holder = writerStates.find(state => state.id === heldWriterId)!;
    assert.ok(holder.acquired && !holder.closed);
    assert.equal(writerTrace.filter(row => row.event === "acquire-start" && row.id !== heldWriterId).length, 0,
      "no contender may acquire before the original writer has closed");
    assert.equal(writerTrace.filter(row => row.event === "acquire-rejected").length, 0);
    assert.equal(writerTrace.some(row => row.event === "append-start" && row.turnId === "old-import" && row.type === "agent_status_message"), false);
    releaseWriterClose.resolve();
  }
  const [oldEvents] = await Promise.all([first, closing]);
  assert.equal(ran.length, 0, "closed import must not reach the original Agent runner");
  assert.deepEqual(disposed, [1]);
  assert.equal(copies.length, 1);
  assert.equal(uploadReleases, 1);
  await assert.rejects(fs.access(leasedPaths[0]!), { code: "ENOENT" });
  assert.equal(await fs.readFile(copies[0]!.path, "utf8"), bytes.toString());
  assert.ok(oldEvents.some(event => event.type === "error"), JSON.stringify(oldEvents));
  const newEvents = await submit("new-import");
  assert.deepEqual(bindings.map(binding => binding.generation), [1, 2]);
  assert.equal(ran.length, 1);
  assert.equal(ran[0]!.generation, 2);
  assert.match(ran[0]!.messages, /UNIQUE_D_UPLOAD_CONTENT/);
  assert.equal(copies.length, 2);
  assert.equal(copies[1]!.generation, 2);
  assert.notEqual(copies[0]!.path, copies[1]!.path);
  assert.equal(await fs.readFile(copies[1]!.path, "utf8"), bytes.toString());
  assert.equal(newEvents.some(event => event.type === "error"), false, JSON.stringify(newEvents));
  assert.equal(newEvents.filter(event => event.type === "turn_completed").length, 1);
  assert.equal(uploadAcquires, 2);
  assert.equal(uploadReleases, 2);
  await assert.rejects(fs.access(leasedPaths[1]!), { code: "ENOENT" });
  t.diagnostic(JSON.stringify({ duringClose: duringClose.filter(event => event.type === "error").map(event => event.code),
    old: oldEvents.filter(event => event.type === "error").map(event => event.code), uploadAcquires, uploadReleases }));
  await gateway.closeSession({ sessionKey: "session" });
  assert.deepEqual(disposed, [1, 2]);
  if (artifactDir) {
    assert.equal(writerTrace.filter(row => row.event === "acquire-rejected").length, 0);
    const statusWrites = writerTrace.filter(row => row.event === "append-end" && row.turnId === "old-import" && row.type === "agent_status_message");
    assert.equal(statusWrites.length, 1, "original failure status is durably appended exactly once");
    const statusWriter = statusWrites[0]!.id;
    assert.notEqual(statusWriter, heldWriterId);
    const oldClosed = writerTrace.findIndex(row => row.event === "close-end" && row.id === heldWriterId);
    const nextAcquire = writerTrace.findIndex(row => row.event === "acquire-start" && row.id === statusWriter);
    assert.ok(oldClosed >= 0 && oldClosed < nextAcquire, JSON.stringify(writerTrace));
    const path = writerStates.find(state => state.id === statusWriter)!.path;
    const transcript = await readTranscript(path);
    assert.deepEqual(transcript.diagnostics, []);
    const failures = transcript.entries.filter(entry => entry.type === "agent_status_message" && entry.turnId === "old-import");
    assert.equal(failures.length, 1);
    assert.equal(failures[0]!.type, "agent_status_message");
    if (failures[0]!.type !== "agent_status_message") assert.fail("expected the original status entry");
    assert.equal(failures[0]!.event, "gateway_submit_failed");
    assert.equal(transcript.entries.some(entry => entry.type === "turn_started" && entry.turnId === "old-import"), false,
      "upload import failed before the old turn was admitted");
    const starts = transcript.entries.filter(entry => entry.type === "turn_started" && entry.turnId === "new-import");
    assert.equal(starts.length, 1);
    assert.ok(failures[0]!.sequence < starts[0]!.sequence);
    assert.equal(new Set(transcript.entries.map(entry => entry.sequence)).size, transcript.entries.length);
    assert.equal(writerStates.every(state => !state.acquired || state.closed), true);
    nativeFacts = { path, entries: transcript.entries, oldClosed, nextAcquire, failureAppend: statusWrites[0],
      uploadAcquires, uploadReleases, generations: bindings.map(binding => binding.generation), disposed };
    await fs.mkdir(artifactDir, { recursive: true });
    await fs.copyFile(path, join(artifactDir, "session.jsonl"));
  }
});

async function collect(events: AsyncIterable<GatewayEvent>): Promise<GatewayEvent[]> {
  const result: GatewayEvent[] = [];
  for await (const event of events) result.push(event);
  return result;
}
