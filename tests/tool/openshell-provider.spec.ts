import assert from "node:assert/strict";
import test from "node:test";
import { chmod, copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createNodeSubprocessPort } from "../../src/tool/execution-world/SubprocessPort.js";
import { resolveProviderWorkspacePath } from "../../src/tool/builtin/filesystem/pathSafety.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";
import { OpenShellSessionExecutionProvider, type OpenShellClientPort } from "../../src/sandbox/openshell/OpenShellProvider.js";
import type { TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { resolveSessionIsolationPolicy } from "../../src/sandbox/SessionExecutionConfiguration.js";

function binding(key = "a"): TrustedSessionBinding {
  return { sessionKey: key, sandboxKey: key, generation: 1,
    storage: { workspace: `/local/${key}/workspace`, home: `/local/${key}/home`, temp: `/local/${key}/tmp` },
    policy: { network: "deny" }, configuration: { revision: "v1", isolation: { network: "deny" },
      filesystem: { readOnly: ["/data/common"], readWrite: [`/data/${key}`] },
      tools: { deny: ["bash"] } } };
}

function fixture() {
  const creates: Array<Parameters<OpenShellClientPort["sandbox"]["create"]>[0]> = [];
  const deletes: string[] = [];
  const provisions: string[][] = [];
  const client: OpenShellClientPort = {
    async health() {},
    sandbox: {
      async create(spec) { creates.push(spec); return { name: spec.name }; },
      async waitReady() { throw new Error("fixture readiness failure"); },
      async delete(name) { deletes.push(name); return { outcome: "accepted", sandboxId: name }; },
      async waitDeleted(name, _timeout, options) { assert.equal(options.expectedSandboxId, name); },
    },
  };
  const provider = new OpenShellSessionExecutionProvider({ client, gateway: "test", workspace: "default",
    image: "test-image", executionStorageRoot: "/private-sessions",
    async provisionStorage(_binding, paths) { provisions.push([...paths]); } });
  return { provider, creates, deletes, provisions, client };
}

test("sessions share only authorized storage, retain private mounts, and confirm failed-create deletion", async () => {
  const f = fixture();
  await Promise.all(["a", "b"].map(async key => assert.rejects(f.provider.createSession(binding(key)), /readiness failure/)));
  assert.equal(f.creates.length, 2);
  for (const spec of f.creates) {
    assert.match(spec.name, /^pd-[a-f0-9]{16}$/);
    const key = spec.rawSpec.template.driverConfig.docker.mounts[4].source.split("/").at(-1)!;
    assert.equal(spec.policy.landlock.compatibility, "hard_requirement");
    assert.equal(spec.policy.filesystem.includeWorkdir, false);
    assert.deepEqual(spec.policy.networkPolicies, {});
    assert.deepEqual(spec.rawSpec.template.driverConfig.docker.mounts.slice(3), [
      { type: "bind", source: "/data/common", target: "/data/common", read_only: true },
      { type: "bind", source: `/data/${key}`, target: `/data/${key}`, read_only: false },
    ]);
    assert.ok(f.provisions.some(paths => JSON.stringify(paths) ===
      JSON.stringify(["workspace", "home", "tmp"].map(path => `/private-sessions/${key}/${path}`))));
    assert.ok(!JSON.stringify(spec).includes("/local/"));
  }
  assert.deepEqual(f.deletes.sort(), f.creates.map(spec => spec.name).sort());
  await f.provider.dispose();
});

test("invalid scopes, overlapping permissions and unsupported limits fail before provisioning", async () => {
  for (const path of ["/", "/data/../etc", "/tmp", "/usr/custom", "/private-sessions/a", "relative"]) {
    const f = fixture();
    const input = binding();
    input.configuration!.filesystem!.readWrite = [path];
    await assert.rejects(f.provider.createSession(input), /Unsafe shared mount/);
    assert.equal(f.provisions.length, 0);
    assert.equal(f.creates.length, 0);
    await f.provider.dispose();
  }
  const f = fixture();
  const input = binding();
  input.configuration!.filesystem!.readWrite = ["/data/common/nested"];
  await assert.rejects(f.provider.createSession(input), /overlap/);
  input.configuration!.filesystem!.readWrite = ["/data/a"];
  input.policy.maxPids = 100;
  await assert.rejects(f.provider.createSession(input), /resource limits/);
  await f.provider.dispose();
});

test("configuration failure never falls back and unconfirmed cleanup remains an error", async () => {
  const f = fixture();
  const input = binding();
  input.configuration = undefined;
  await assert.rejects(f.provider.createSession(input), /resolved session filesystem/);
  f.client.sandbox.delete = async () => ({ outcome: "unspecified" });
  await assert.rejects(f.provider.createSession(binding()), error =>
    error instanceof AggregateError && error.errors.some(reason => /unconfirmed/.test(String(reason))));
  await assert.rejects(f.provider.dispose(), /disposal failed/);
  await assert.rejects(f.provider.createSession(binding()), /closed/);
});

test("invalid session environment fails before provisioning", async () => {
  const invalidEnvironments: Record<string, string>[] = [
    { "": "value" }, { "BAD=KEY": "value" }, { BAD: "a\0b" }, { "BAD\0KEY": "value" },
  ];
  for (const env of invalidEnvironments) {
    const f = fixture();
    const input = binding();
    input.configuration!.env = env;
    await assert.rejects(f.provider.createSession(input), /Invalid OpenShell session environment/);
    assert.equal(f.provisions.length, 0);
    assert.equal(f.creates.length, 0);
    await f.provider.dispose();
  }
});

test("confirmed not-found cleanup preserves the original creation error", async () => {
  const f = fixture();
  f.client.sandbox.delete = async () => { throw Object.assign(new Error("sandbox not found"), { code: "not_found" }); };
  await assert.rejects(f.provider.createSession(binding()), /readiness failure/);
  await f.provider.dispose();
});

test("session configuration cannot widen organization network or resource ceilings", () => {
  assert.deepEqual(resolveSessionIsolationPolicy({ network: "deny", maxPids: 32, maxMemoryBytes: 1000 },
    { revision: "r1", isolation: { network: "allow", maxPids: 64, maxMemoryBytes: 500 } }),
  { network: "deny", maxPids: 32, maxMemoryBytes: 500 });
  assert.throws(() => resolveSessionIsolationPolicy(undefined,
    { revision: "r1", isolation: { network: "deny", maxPids: -1 } }), /Invalid session limit/);
});

test("successful handle routes file, process and RPC setup through SSH and drains exactly once", { timeout: 15_000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-os-test-"));
  const command = join(root, "command.cjs");
  await copyFile(join(process.cwd(), "tests/tool/fixtures/openshell-command.cjs"), command);
  await chmod(command, 0o700);
  const f = fixture();
  f.client.sandbox.waitReady = async () => {};
  const provider = new OpenShellSessionExecutionProvider({ client: f.client, gateway: "test", workspace: "default",
    image: "test-image", executionStorageRoot: "/private-sessions", async provisionStorage() {},
    openshellExecutable: command, sshExecutable: command });
  try {
    assert.equal((await provider.probe()).ready, true);
    const input = binding();
    const sessionEnv = { PRIVATE_TEST_VALUE: "session", PATH: "/opt/session/bin:/usr/bin:/bin",
      BUSINESS_SCOPE: "/data/a", EMPTY_VALUE: "" };
    input.configuration!.env = sessionEnv;
    const handle = await provider.createSession(input);
    sessionEnv.PRIVATE_TEST_VALUE = "changed-after-create";
    assert.deepEqual(handle.toolPolicy, { deny: ["bash"] });
    assert.equal(await handle.world.fs.readFile("/data/a/file", { encoding: "utf8" }), "remote fixture");
    const context = { cwd: "/local/a/workspace", permissionMode: "default",
      permissionContext: { additionalWorkingDirectories: ["/data/a"] } } as PilotDeckToolRuntimeContext;
    const resolved = await resolveProviderWorkspacePath("/data/a/file", context, handle.world.fs, { mustExist: true });
    assert.equal(resolved.ok, true, "remote existence checks must not inspect the Gateway filesystem");
    await assert.rejects(handle.world.fs.readFile("/data/b/file"), /outside the session workspace/);
    const prepared = await handle.prepareSubprocess!({ executable: "/usr/local/bin/python3", args: ["/local/a/tmp/script.py"],
      cwd: "/local/a/workspace", env: { PILOTDECK_RPC_SOCKET: "/tmp/rpc", PRIVATE_TEST_VALUE: "ok" } });
    assert.equal(prepared.executable, command);
    await createNodeSubprocessPort().executeFile!({ ...prepared, timeoutMs: 1000 });
    const requests = (await readFile(join(prepared.cwd, "requests"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.ok(requests.some(request => request.executable === "python3" && request.cwd === "/workspace" && request.args[0] === "/tmp/script.py"));
    const processRequest = requests.find(request => request.executable === "python3")!;
    assert.equal(processRequest.env.PRIVATE_TEST_VALUE, "session");
    assert.equal(processRequest.env.PATH, sessionEnv.PATH);
    assert.equal(processRequest.env.BUSINESS_SCOPE, "/data/a");
    assert.equal(processRequest.env.EMPTY_VALUE, "");
    assert.equal(processRequest.env.PILOTDECK_RPC_SOCKET, "/tmp/rpc");
    assert.ok(requests.filter(request => request.executable === "node")
      .every(request => request.env.PRIVATE_TEST_VALUE === "session"), "filesystem workers inherit the session environment");
    let transport = handle.world.executionTransport.create();
    transport = await handle.world.executionTransport.connect!(transport);
    await handle.world.executionTransport.cleanup(transport);
    await Promise.all([handle.dispose(), handle.dispose()]);
    assert.equal(f.deletes.length, 1);
    await assert.rejects(handle.world.fs.stat("/data/a/file"), /closed/);
    const next = await provider.createSession(binding());
    const nextCommand = await next.prepareSubprocess!({
      executable: "python3", args: ["--version"], cwd: "/local/a/workspace", env: {},
    });
    await createNodeSubprocessPort().executeFile!({ ...nextCommand, timeoutMs: 1000 });
    const nextRequests = (await readFile(join(nextCommand.cwd, "requests"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.equal(nextRequests.find(request => request.executable === "python3")!.env.BUSINESS_SCOPE, undefined,
      "session environment must not leak to subsequent handles");
    f.client.sandbox.delete = async () => { throw new Error("temporary deletion failure"); };
    await assert.rejects(next.dispose(), /temporary deletion failure/);
    await assert.rejects(next.world.fs.stat("/data/a/file"));
    f.client.sandbox.delete = async name => { f.deletes.push(name); return { outcome: "completed" }; };
    await provider.dispose();
    assert.equal(f.deletes.length, 2, "provider disposal retries an unconfirmed handle deletion");
    await provider.dispose();
  } finally {
    await provider.dispose();
    await f.provider.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
