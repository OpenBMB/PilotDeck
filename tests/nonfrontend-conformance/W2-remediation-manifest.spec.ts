import assert from "node:assert/strict";
import test from "node:test";
import { DefaultContextRuntime } from "../../src/context/DefaultContextRuntime.js";
import type { ExtensionResolver } from "../../src/context/extension/ExtensionResolver.js";

test("Context production constructor validates consumed dependencies before invocation and freezes its manifest", async () => {
  let calls = 0;
  const extension: ExtensionResolver = {
    listCommands() { calls++; return []; },
    listSkills() { calls++; return []; },
    listMcpInstructions() { calls++; return []; },
  };
  const runtime = new DefaultContextRuntime({ extension, now: () => new Date(0) });
  assert.equal(calls, 0);
  const manifest = runtime.moduleAssembly;
  const owner = manifest.find(record => record.moduleId === "ContextRuntime")!;
  const dependency = manifest.find(record => record.moduleId === "ExtensionResolver")!;
  assert.equal(owner.implementationId, "DefaultContextRuntime");
  assert.equal(owner.scope.kind, "operation");
  assert.deepEqual(owner.provides[0]!.methods, ["prepareForModel", "captureTurn", "dispose"]);
  assert.equal(owner.requires[0]!.providerId, dependency.instanceId);
  assert.equal(dependency.owner, "borrowed; original injecting owner retains disposal");
  assert.equal(owner.observation.tracking, "incomplete");
  assert.throws(() => { (owner.provides[0]!.methods as string[]).push("fake"); }, TypeError);
  await runtime.dispose();
  assert.equal(calls, 0);
});

test("Context missing required dependency method fails before any supplied method runs", () => {
  let calls = 0;
  const invalid = { listCommands() { calls++; return []; }, listSkills() { calls++; return []; } };
  assert.throws(() => new DefaultContextRuntime({ extension: invalid as unknown as ExtensionResolver }), /requires method listMcpInstructions/);
  assert.equal(calls, 0);
});
