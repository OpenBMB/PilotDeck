import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  createExecutionWorldBundleWithOwner,
  createNodeExecutionWorldBundle,
  type ExecutionWorldBundle,
} from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import type { ExecutionWorkspace } from "../../src/tool/execution-world/ExecutionWorkspacePort.js";
import { createNodeInstructionStoragePort } from "../../src/context/instructions/InstructionStoragePort.js";
import { createNodeToolResultSpillPort } from "../../src/context/budget/ToolResultSpillPort.js";
import { SessionExecutionProviderHost } from "../../src/sandbox/SessionExecutionProviderHost.js";
import { SessionExecutionLease } from "../../src/sandbox/SessionExecutionLease.js";
import type { SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";

type MethodCalls<T> = {
  [K in keyof T as NonNullable<T[K]> extends (...args: never[]) => unknown ? K : never]-?:
    (port: T) => unknown;
};

const command = { command: "fixture", cwd: "/fixture", timeoutMs: 1000 };
const executable = { executable: "fixture", args: [], cwd: "/fixture", env: {}, timeoutMs: 1000 };
const sandbox = { ...executable, policy: { mode: "workspace-write" as const, workspaceRoot: "/fixture" } };
const transport = { kind: "uds" as const, socketPath: "/fixture/socket" };

// Required mapped keys make new public methods an explicit coverage decision.
const calls = {
  fs: {
    realpath: p => p.realpath!("/fixture"), statMany: p => p.statMany!(["/fixture"]),
    stat: p => p.stat("/fixture"), readDirectory: p => p.readDirectory("/fixture"),
    readFile: p => p.readFile("/fixture"), readFileInRange: p => p.readFileInRange("/fixture", 1),
    writeText: p => p.writeText("/fixture", "bytes"),
  } satisfies MethodCalls<ExecutionWorldBundle["fs"]>,
  subprocess: { execute: p => p.execute(command), executeFile: p => p.executeFile!(executable) } satisfies MethodCalls<ExecutionWorldBundle["subprocess"]>,
  shell: { execute: p => p.execute(command) } satisfies MethodCalls<ExecutionWorldBundle["shell"]>,
  detachedShell: { start: p => p.start(command) } satisfies MethodCalls<ExecutionWorldBundle["detachedShell"]>,
  attachmentDelivery: {
    realpath: p => p.realpath("/fixture"), stat: p => p.stat("/fixture"),
    prepareFile: p => p.prepareFile!("/fixture"), importBytes: p => p.importBytes!("fixture", Buffer.from("bytes")),
  } satisfies MethodCalls<ExecutionWorldBundle["attachmentDelivery"]>,
  planStorage: { ensureDirectory: p => p.ensureDirectory("/fixture"), readText: p => p.readText("/fixture") } satisfies MethodCalls<ExecutionWorldBundle["planStorage"]>,
  executionWorkspace: { create: p => p.create() } satisfies MethodCalls<ExecutionWorldBundle["executionWorkspace"]>,
  codeRuntime: {
    resolveExecutable: p => p.resolveExecutable(["fixture"]),
    run: p => p.run({ ...executable, stdoutMaxBytes: 100, stderrMaxBytes: 100 }),
  } satisfies MethodCalls<Omit<ExecutionWorldBundle["codeRuntime"], "dispose">>,
  executionTransport: { create: p => p.create() } satisfies MethodCalls<Omit<ExecutionWorldBundle["executionTransport"], "cleanup">>,
  sandbox: { prepare: p => p.prepare(sandbox) } satisfies MethodCalls<ExecutionWorldBundle["executeCodeSandbox"]["port"]>,
  policy: { resolvePolicy: (p: ExecutionWorldBundle["executeCodeSandbox"]) => p.resolvePolicy({ workspaceRoot: "/fixture", executionRoot: "/fixture" }) },
  backgroundTasks: {
    start: p => p.start(command), list: p => p.list(), get: p => p.get("task"),
    getOutput: p => p.getOutput("task", 0), wait: p => p.wait("task"),
    subscribeCompletionEvents: p => p.subscribeCompletionEvents(() => {}),
  } satisfies MethodCalls<Omit<ExecutionWorldBundle["backgroundTasks"], "dispose" | "stop">>,
  network: { fetch: p => p.fetch("http://fixture.invalid") } satisfies MethodCalls<NonNullable<ExecutionWorldBundle["network"]>>,
  fileHistoryFs: {
    stat: p => p.stat("/fixture"), readFile: p => p.readFile("/fixture"),
    mkdir: p => p.mkdir("/fixture", { recursive: true }), copyFile: p => p.copyFile("/fixture/a", "/fixture/b"),
    chmod: p => p.chmod("/fixture", 0o600), unlink: p => p.unlink("/fixture"),
    rename: p => p.rename("/fixture/a", "/fixture/b"), access: p => p.access("/fixture"),
    writeFile: p => p.writeFile("/fixture", Buffer.from("bytes")),
  } satisfies MethodCalls<NonNullable<ExecutionWorldBundle["contextStorage"]>["fileHistoryFs"]>,
  instructionStorage: { readText: p => p.readText("/fixture"), readDirectory: p => p.readDirectory("/fixture") } satisfies MethodCalls<NonNullable<ExecutionWorldBundle["contextStorage"]>["instructionStorage"]>,
  toolResultSpill: { writeTextIfAbsent: p => p.writeTextIfAbsent("/fixture", "bytes"), copyFileIfAbsent: p => p.copyFileIfAbsent("/fixture/a", "/fixture/b") } satisfies MethodCalls<NonNullable<ExecutionWorldBundle["contextStorage"]>["toolResultSpill"]>,
};

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

function worldPorts(world: ExecutionWorldBundle) {
  return {
    fs: world.fs, subprocess: world.subprocess, shell: world.shell, detachedShell: world.detachedShell,
    attachmentDelivery: world.attachmentDelivery, planStorage: world.planStorage,
    executionWorkspace: world.executionWorkspace, codeRuntime: world.codeRuntime,
    executionTransport: world.executionTransport, sandbox: world.executeCodeSandbox.port,
    policy: world.executeCodeSandbox, backgroundTasks: world.backgroundTasks, network: world.network!,
    fileHistoryFs: world.contextStorage!.fileHistoryFs,
    instructionStorage: world.contextStorage!.instructionStorage,
    toolResultSpill: world.contextStorage!.toolResultSpill,
  };
}

const synchronous = new Set(["planStorage.ensureDirectory", "planStorage.readText", "executionTransport.create",
  "policy.resolvePolicy", "backgroundTasks.list", "backgroundTasks.get", "backgroundTasks.getOutput", "backgroundTasks.subscribeCompletionEvents"]);

test("replacement keeps captured old Port methods and cleanup bound to their generation", { timeout: 10000 }, async () => {
  const readRelease = deferred();
  const closingEntered = deferred();
  const makeProvider = (generation: number) => {
    const invoked: string[] = [], cleanup: string[] = [], bindings: TrustedSessionBinding[] = [];
    let ownerDisposals = 0, providerDisposals = 0;
    const native = createNodeExecutionWorldBundle();
    const workspace: ExecutionWorkspace = {
      root: `/fixture/g${generation}`,
      async writeText() { return `/fixture/g${generation}/file`; },
      async cleanup() { cleanup.push("workspace"); },
    };
    const ports = Object.fromEntries(Object.entries(calls).map(([group, methods]) => [group,
      Object.fromEntries(Object.keys(methods).map(method => {
        const name = `${group}.${method}`;
        const invoke = () => { invoked.push(name); return `g${generation}:${name}`; };
        return [method, synchronous.has(name) ? invoke : async () => {
          const value = invoke();
          if (generation === 1 && name === "fs.readFile") await readRelease.promise;
          return name === "executionWorkspace.create" ? workspace : value;
        }];
      })),
    ])) as unknown as ReturnType<typeof worldPorts>;
    const world = createExecutionWorldBundleWithOwner({
      ...native, ...ports,
      codeRuntime: { ...ports.codeRuntime, dispose: async () => { cleanup.push("codeRuntime"); } },
      executionTransport: { ...ports.executionTransport, cleanup: async () => { cleanup.push("transport"); } },
      backgroundTasks: { ...ports.backgroundTasks, stop: async () => { cleanup.push("stop"); }, dispose: async () => { cleanup.push("background"); } },
      executeCodeSandbox: { port: ports.sandbox, resolvePolicy: ports.policy.resolvePolicy },
      contextStorage: { fileHistoryFs: ports.fileHistoryFs, instructionStorage: ports.instructionStorage,
        toolResultSpill: ports.toolResultSpill, fileHistoryRoot: `/fixture/g${generation}/history`, spillRoot: `/fixture/g${generation}/spill` },
    }, async () => { ownerDisposals++; if (generation === 1) closingEntered.resolve(); await native.dispose(); });
    const provider: SessionExecutionProvider = {
      id: `fixture-g${generation}`, contractVersion: 1,
      probe: async () => ({ providerId: `fixture-g${generation}`, ready: true }),
      async createSession(binding) {
        bindings.push(binding);
        return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace", world,
          stop: async () => {}, dispose: () => world.dispose() };
      },
      async dispose() { providerDisposals++; await world.dispose(); },
    };
    return { provider, world, invoked, cleanup, bindings, counts: () => ({ ownerDisposals, providerDisposals }) };
  };
  const old = makeProvider(1), next = makeProvider(2);
  const binding: TrustedSessionBinding = {
    sessionKey: "replacement", sandboxKey: "replacement", generation: 1, policy: { network: "deny" },
    storage: { workspace: "/fixture/workspace", home: "/fixture/home", temp: "/fixture/tmp" },
  };
  const host = new SessionExecutionProviderHost(old.provider, { network: "deny" });
  const oldLease = new SessionExecutionLease(host, binding);
  const nextLease = new SessionExecutionLease(host, { ...binding, generation: 2 });
  // Capture function values now, including Proxy wrappers, before replacement.
  const capture = (world: ExecutionWorldBundle) => {
    const exposed = worldPorts(world);
    return Object.entries(calls).flatMap(([group, methods]) => {
      const port = exposed[group as keyof typeof exposed];
      const saved = Object.fromEntries(Object.keys(methods).map(method => [method, Reflect.get(port, method)]));
      return Object.entries(methods).map(([method, invoke]) => ({ name: `${group}.${method}`,
        invoke: () => Reflect.apply(invoke, undefined, [saved]) }));
    });
  };
  try {
    const first = await oldLease.acquire();
    const captured = capture(first.world);
    assert.equal(captured.length, 43);
    assert.equal(captured.filter(method => synchronous.has(method.name)).length, 8);
    const oldCleanup = [first.world.codeRuntime.dispose!, () => first.world.executionTransport.cleanup(transport),
      () => first.world.backgroundTasks.stop("task"), first.world.backgroundTasks.dispose];
    const oldWorkspace = await first.world.executionWorkspace.create();
    const admitted = Promise.resolve(captured.find(method => method.name === "fs.readFile")!.invoke());
    assert.deepEqual(old.invoked, ["executionWorkspace.create", "fs.readFile"]);
    host.replace(next.provider, { network: "allow" });
    let released = false;
    const releasing = oldLease.release().then(() => { released = true; });
    await closingEntered.promise;
    await assert.rejects(host.createSession({ ...binding, generation: 2 }), /active/);
    assert.equal(released, false);
    assert.equal(next.bindings.length, 0);
    readRelease.resolve();
    assert.equal(await admitted, "g1:fs.readFile");
    await releasing;
    const second = await nextLease.acquire();
    assert.equal(second.generation, 2);
    assert.notEqual(second.world, first.world);
    assert.deepEqual(next.bindings.map(value => [value.sandboxKey, value.generation, value.policy.network]), [[binding.sandboxKey, 2, "allow"]]);
    const rejectOld = async () => {
      for (const method of captured) {
        if (synchronous.has(method.name)) assert.throws(method.invoke, /closed/, method.name);
        else await assert.rejects(async () => method.invoke(), /closed/, method.name);
      }
    };
    await rejectOld();
    assert.equal(next.invoked.length, 0);
    for (const method of capture(second.world)) await method.invoke();
    assert.deepEqual(next.invoked, captured.map(method => method.name));
    await rejectOld();
    assert.equal(next.invoked.length, 43);
    for (const cleanup of oldCleanup) await cleanup();
    await oldWorkspace.cleanup();
    assert.deepEqual(old.cleanup, ["codeRuntime", "transport", "stop", "background", "workspace"]);
    assert.deepEqual(next.cleanup, []);
    assert.equal(old.invoked.length, 2);
    await assert.rejects(oldLease.acquire(), /closed/);
    await Promise.all([oldLease.release(), oldLease.release()]);
    assert.equal(old.counts().ownerDisposals, 1);
    await nextLease.release();
    await host.dispose();
    assert.deepEqual(old.counts(), { ownerDisposals: 1, providerDisposals: 1 });
    assert.deepEqual(next.counts(), { ownerDisposals: 1, providerDisposals: 1 });
    if (process.env.PILOTDECK_D_R1_R2_ARTIFACT_DIR) {
      await mkdir(process.env.PILOTDECK_D_R1_R2_ARTIFACT_DIR, { recursive: true });
      await writeFile(join(process.env.PILOTDECK_D_R1_R2_ARTIFACT_DIR, "R1.json"), JSON.stringify({
        methods: captured.map(method => ({ name: method.name, synchronous: synchronous.has(method.name), oldAfterReplacement: "rejected", newGeneration: "invoked once" })),
        admittedRead: "g1:fs.readFile", sameKeyWhileDraining: "session_conflict", oldInvocations: old.invoked,
        newInvocations: next.invoked, oldCleanup: old.cleanup, newCleanup: next.cleanup,
        oldCounts: old.counts(), newCounts: next.counts(),
        scope: "Real ProviderHost/Lease/world lifecycle with controlled provider methods; no OS/Gateway certification",
      }, null, 2));
    }
  } finally {
    readRelease.resolve();
    await oldLease.release();
    await nextLease.release();
    await host.dispose();
  }
});

test("public world Port matrix rejects all new calls and drains every accepted method", { timeout: 10000 }, async () => {
  const native = createNodeExecutionWorldBundle();
  const gates = new Map<string, ReturnType<typeof deferred>>();
  const invoked: string[] = [];
  const originalFailure = new Error("original network owner failure");
  let ownerDisposals = 0;
  let cleanupCalls = 0;
  let workspaceCleanups = 0;
  const workspace: ExecutionWorkspace = {
    root: "/fixture/workspace", async writeText() { return "/fixture/workspace/file"; },
    async cleanup() { workspaceCleanups++; },
  };
  const fixture = (group: keyof typeof calls): object => Object.fromEntries(Object.keys(calls[group]).map(method => {
    const name = `${group}.${method}`;
    if (synchronous.has(name)) return [method, () => { invoked.push(name); return undefined; }];
    const gate = deferred(); gates.set(name, gate);
    return [method, async () => {
      invoked.push(name);
      await gate.promise;
      if (name === "network.fetch") throw originalFailure;
      return name === "executionWorkspace.create" ? workspace : undefined;
    }];
  }));
  // Provider fixtures isolate admission/drain from OS behavior, covered by separate native/nsjail cases.
  const ports = Object.fromEntries(Object.keys(calls).map(group => [group, fixture(group as keyof typeof calls)])) as unknown as ReturnType<typeof worldPorts>;
  const compose = (ports: ReturnType<typeof worldPorts>, disposeOwner: () => Promise<void>) => createExecutionWorldBundleWithOwner({
    ...native, ...ports,
    codeRuntime: { ...ports.codeRuntime, dispose: async () => { cleanupCalls++; } },
    executionTransport: { ...ports.executionTransport, cleanup: async () => { cleanupCalls++; } },
    backgroundTasks: { ...ports.backgroundTasks, stop: async () => { cleanupCalls++; }, dispose: async () => { cleanupCalls++; } },
    executeCodeSandbox: { port: ports.sandbox, resolvePolicy: ports.policy.resolvePolicy },
    contextStorage: { fileHistoryFs: ports.fileHistoryFs, instructionStorage: ports.instructionStorage,
      toolResultSpill: ports.toolResultSpill, fileHistoryRoot: "/fixture/history", spillRoot: "/fixture/spill" },
  }, disposeOwner);
  const world = compose(ports, async () => { ownerDisposals++; await native.dispose(); });
  const exposed = worldPorts(world);
  const methods = Object.entries(calls).flatMap(([group, methods]) => Object.entries(methods).map(([method, invoke]) => ({
    name: `${group}.${method}`,
    invoke: () => Reflect.apply(invoke, undefined, [exposed[group as keyof typeof exposed]]),
  })));
  const outcomes = new Map<string, Promise<{ value?: unknown; error?: unknown }>>();
  try {
    for (const method of methods) {
      outcomes.set(method.name, Promise.resolve(method.invoke()).then(value => ({ value }), error => ({ error })));
    }
    assert.equal(invoked.length, methods.length);
    let closed = false;
    const closing = world.dispose().then(() => { closed = true; });
    const rejectAll = async () => {
      for (const method of methods) {
        if (synchronous.has(method.name)) assert.throws(method.invoke, /closed/, method.name);
        else await assert.rejects(async () => method.invoke(), /closed/, method.name);
      }
      assert.equal(invoked.length, methods.length, "closed calls cannot reach any underlying provider");
    };
    await rejectAll();
    assert.equal(closed, false);
    const gateEntries = [...gates.entries()];
    for (let index = 0; index < gateEntries.length; index++) {
      assert.equal(closed, false, `disposal returned with ${gateEntries[index]![0]} still active`);
      const [name, gate] = gateEntries[index]!;
      gate.resolve();
      const result = await outcomes.get(name)!;
      if (name === "network.fetch") assert.equal(result.error, originalFailure);
      else assert.equal(result.error, undefined, name);
    }
    await closing;
    assert.equal(closed, true);
    assert.equal(ownerDisposals, 1);
    await rejectAll();
    const created = (await outcomes.get("executionWorkspace.create")!).value as ExecutionWorkspace;
    await assert.rejects(created.writeText("late", "bytes"), /closed/);
    await created.cleanup();
    await world.codeRuntime.dispose!();
    await world.executionTransport.cleanup(transport);
    await world.backgroundTasks.stop("task");
    await world.backgroundTasks.dispose();
    await Promise.all([world.dispose(), world.dispose()]);
    assert.equal(ownerDisposals, 1);
    assert.equal(cleanupCalls, 4);
    assert.equal(workspaceCleanups, 1);
    const individuallyDrained: string[] = [];
    for (const method of methods.filter(method => !synchronous.has(method.name))) {
      const [group, name] = method.name.split(".") as [keyof typeof ports, string];
      const gate = deferred();
      const ownerFinished = deferred();
      const isolatedPorts = { ...ports,
        [group]: { ...ports[group], [name]: async () => {
          await gate.promise;
          return method.name === "executionWorkspace.create" ? workspace : undefined;
        } },
      };
      const isolated = compose(isolatedPorts, async () => { ownerFinished.resolve(); });
      const invoke = Reflect.get(calls[group], name) as (port: unknown) => unknown;
      const active = Promise.resolve(invoke(worldPorts(isolated)[group]));
      let finished = false;
      const disposing = isolated.dispose().then(() => { finished = true; });
      try {
        await ownerFinished.promise;
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(finished, false, `${method.name} must independently hold disposal`);
        gate.resolve();
        await Promise.all([active, disposing]);
        assert.equal(finished, true);
        individuallyDrained.push(method.name);
      } finally {
        gate.resolve();
        await Promise.all([active, disposing]);
      }
    }
    assert.equal(individuallyDrained.length, gates.size);
    if (process.env.PILOTDECK_D_MATRIX_ARTIFACT_DIR) {
      await mkdir(process.env.PILOTDECK_D_MATRIX_ARTIFACT_DIR, { recursive: true });
      await writeFile(join(process.env.PILOTDECK_D_MATRIX_ARTIFACT_DIR, "matrix.json"), JSON.stringify({
        methods: methods.map(m => ({ name: m.name, synchronous: synchronous.has(m.name), closeDuring: "rejected", afterClose: "rejected", accepted: synchronous.has(m.name) ? "returned synchronously" : "individually drained" })),
        asyncMethods: gates.size, providerInvocations: invoked.length, ownerDisposals, cleanupCalls, workspaceCleanups,
        individuallyDrained, errorIdentityPreserved: true, scope: "Production world admission/drain; controlled provider fixtures, no OS or Gateway certification",
      }, null, 2));
    }
  } finally {
    for (const gate of gates.values()) gate.resolve();
    await world.dispose();
  }
});

test("closed native world refuses optional context and network capabilities without file effects", async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-world-matrix-"));
  const native = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access" });
  let fetches = 0;
  const world = createExecutionWorldBundleWithOwner({
    ...native,
    network: { fetch: async () => { fetches++; return new Response("fixture"); } },
    contextStorage: {
      fileHistoryFs: await import("node:fs/promises"), fileHistoryRoot: root, spillRoot: root,
      instructionStorage: createNodeInstructionStoragePort(), toolResultSpill: createNodeToolResultSpillPort(),
    },
  }, () => native.dispose());
  try {
    await world.contextStorage!.fileHistoryFs.writeFile(join(root, "original"), Buffer.from("original"));
    await world.dispose();
    await assert.rejects(world.contextStorage!.fileHistoryFs.writeFile(join(root, "late"), Buffer.from("late")), /closed/);
    await assert.rejects(world.contextStorage!.instructionStorage.readText(join(root, "original")), /closed/);
    await assert.rejects(world.contextStorage!.toolResultSpill.writeTextIfAbsent(join(root, "spill"), "late"), /closed/);
    await assert.rejects(world.network!.fetch("http://fixture.invalid"), /closed/);
    const fs = await import("node:fs/promises");
    assert.deepEqual(await fs.readdir(root), ["original"]);
    assert.equal(await fs.readFile(join(root, "original"), "utf8"), "original");
    assert.equal(fetches, 0);
  } finally {
    await world.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
