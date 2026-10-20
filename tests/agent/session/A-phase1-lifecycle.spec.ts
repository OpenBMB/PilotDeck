import assert from "node:assert/strict";
import test from "node:test";
import { createAgentSessionWithStorage, createAgentSessionWithStorageAsync } from "../../../src/agent/session/createAgentSession.js";
import { AgentSessionRuntimeBundle } from "../../../src/agent/session/AgentSessionRuntimeBundle.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import type { CreateAgentSessionOptions } from "../../../src/agent/session/createAgentSession.js";
import { SessionMetadataStore } from "../../../src/session/metadata/SessionMetadataStore.js";
import { TurnRunner } from "../../../src/agent/turn/TurnRunner.js";

function options(dispose: () => Promise<void>): CreateAgentSessionOptions {
  return {
    sessionId: "s", config: {
      provider: "test", model: "test", cwd: process.cwd(), permissionMode: "default",
      permissionContext: { mode: "default", cwd: process.cwd(), additionalWorkingDirectories: [],
        canPrompt: false, bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } },
    },
    dependencies: { router: {} as never, tools: { registry: { list: () => [] } as never } },
    __agentLoopFactory: () => ({
      snapshotFileState: () => ({}), dispose,
      async *run() { throw new Error("not called"); },
    }),
  };
}

test("Handle disposal closes the session transcript and Loop before owned resources", async () => {
  const order: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const config = options(async () => { order.push("loop"); await gate; });
  config.dependencies.context = {
    async prepareForModel() { throw new Error("not called"); },
    dispose: () => { order.push("context"); },
  };
  config.dependencies.ownedContext = true;
  config.__configure = () => () => { order.push("configured"); };
  const { handle } = createAgentSessionWithStorage(config);
  const closing = handle.dispose();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(handle.state, "draining");
  assert.deepEqual(order, ["loop"]);
  release();
  await closing;
  assert.deepEqual(order, ["loop", "configured", "context"]);
  await handle.dispose();
  assert.equal(order.filter(item => item === "loop").length, 1);
});

test("construction rollback drains the created Loop even if configuration fails", async () => {
  let disposed = 0;
  const config = options(async () => { disposed++; });
  config.__configure = () => { throw new Error("configuration failed"); };
  await assert.rejects(createAgentSessionWithStorageAsync(config), /configuration failed/);
  assert.equal(disposed, 1);
});

test("a failed Loop disposal still releases other owned session resources", async () => {
  let disposed = 0;
  const config = options(async () => { throw new Error("loop disposal failed"); });
  config.dependencies.context = {
    async prepareForModel() { throw new Error("not called"); },
    dispose: () => { disposed++; },
  };
  config.dependencies.ownedContext = true;
  const { handle } = createAgentSessionWithStorage(config);
  await assert.rejects(handle.dispose(), /Failed to dispose/);
  assert.equal(disposed, 1);
  assert.equal(handle.state, "disposed");
});

test("host recording owner declarations are validated before composing resources", () => {
  const config = options(async () => {});
  const bundle = new AgentSessionRuntimeBundle(config);
  assert.deepEqual(bundle.moduleAssemblyRecords.map(record => record.moduleId), ["M04", "M18"]);
  assert.equal(bundle.moduleAssemblyRecords[0].state[0].source, "Host Transcript");
  assert.equal(Object.isFrozen(bundle.moduleAssemblyRecords), true);
  const writer = new InMemoryTranscriptWriter();
  assert.throws(() => new AgentSessionRuntimeBundle({ ...config, sessionId: "", transcript: writer }), /scope.id/);
  assert.equal(writer.entries.length, 0);
});

test("TurnRunner disposal drains queued metadata and still releases Loop after transcript close failure", async () => {
  const order: string[] = [];
  const writer = new InMemoryTranscriptWriter();
  const save = writer.recordSessionMetadata.bind(writer);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  writer.recordSessionMetadata = async (...args) => {
    await gate;
    await save(...args);
    order.push("metadata");
  };
  const transcript = Object.assign(writer, { close: async () => { order.push("close"); throw new Error("close failed"); } });
  const metadataStore = new SessionMetadataStore({ transcript, sessionId: "s" });
  const runner = new TurnRunner({
    snapshotFileState: () => ({}), async *run() { throw new Error("not called"); },
    dispose: async () => { order.push("loop"); },
  }, transcript, undefined, undefined, undefined, undefined, { metadataStore });
  const saving = metadataStore.saveTitle("new");
  const closing = runner.dispose();
  const rejected = assert.rejects(closing, /Failed to dispose turn runner/);
  assert.equal(runner.dispose(), closing);
  await assert.rejects(metadataStore.saveTitle("late"), /closed/);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepEqual(order, []);
  release();
  await saving;
  await rejected;
  assert.deepEqual(order, ["metadata", "close", "loop"]);
});
