import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import type { SessionExecutionHandle, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { OpenShellSessionExecutionProvider, type OpenShellClientPort } from "../../src/sandbox/openshell/OpenShellProvider.js";
import { createExecuteCodeTool } from "../../src/tool/builtin/executeCode.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";
import { createSessionExecutionTools } from "../../src/sandbox/SessionExecutionTools.js";
import { createBuiltinRegistry } from "../../src/tool/registry/createBuiltinRegistry.js";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createSessionMcpRuntime, createSessionLspService } from "../../src/sandbox/SessionExecutionServices.js";
import { createRemoteCheckpointWorkspace } from "../../src/sandbox/openshell/RemoteCheckpointWorkspace.js";
import { getCheckpointStore, WorkspaceCheckpoints } from "../../src/session/checkpoints/WorkspaceCheckpoints.js";
import { SessionExecutionManager } from "../../src/sandbox/SessionExecutionManager.js";
import { FileSessionExecutionIdentityStore } from "../../src/sandbox/SessionExecutionIdentityStore.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime, type CanonicalModelEvent, type CanonicalModelRequest } from "../../src/model/index.js";
import type { CheckpointSummary, RestorePlan, RestoreOperation } from "../../src/session/checkpoints/types.js";

/** The fixture must provision dedicated, disposable scopes on the Docker host. */
type LiveFixture = {
  client: OpenShellClientPort;
  gateway: string;
  workspace: string;
  image: string;
  openshellExecutable?: string;
  executionStorageRoot: string;
  prepare(run: string): Promise<{
    readOnly: string; writableA: string; writableB: string;
    provisionStorage(binding: TrustedSessionBinding, paths: readonly string[]): Promise<void>;
    cleanup(): Promise<void>;
  }>;
};

test("OpenShell live: concurrent shared storage isolation and execute_code callback", {
  skip: !process.env.PILOTDECK_OPENSHELL_FIXTURE,
  timeout: 300_000,
}, async () => {
  const fixture = (await import(process.env.PILOTDECK_OPENSHELL_FIXTURE!)).default as LiveFixture;
  const run = randomUUID();
  const scopes = await fixture.prepare(run);
  const provider = new OpenShellSessionExecutionProvider({ ...fixture, provisionStorage: scopes.provisionStorage });
  const handles: SessionExecutionHandle[] = [];
  const binding = (key: string, writable: string): TrustedSessionBinding => ({
    sessionKey: `${run}-${key}`, sandboxKey: `${run}-${key}`, generation: 1,
    storage: { workspace: `/var/lib/pilotdeck-live/private/${run}-${key}/workspace`,
      home: `/var/lib/pilotdeck-live/private/${run}-${key}/home`,
      temp: `/var/lib/pilotdeck-live/private/${run}-${key}/tmp` }, policy: { network: "deny" },
    configuration: { revision: "live-1", isolation: { network: "deny" },
      env: { PILOTDECK_LIVE_SESSION: key },
      filesystem: { readOnly: [scopes.readOnly], readWrite: [writable] } },
  });
  try {
    assert.equal((await provider.probe()).ready, true);
    const created = await Promise.allSettled([
      provider.createSession(binding("a", scopes.writableA)), provider.createSession(binding("b", scopes.writableB)),
    ]);
    for (const result of created) if (result.status === "fulfilled") handles.push(result.value);
    for (const result of created) if (result.status === "rejected") throw result.reason;
    const [a, b] = handles;
    const runCode = async (handle: SessionExecutionHandle, code: string) => handle.world.subprocess.executeFile!({
      executable: "node", args: ["-e", code], cwd: handle.hostWorkspaceRoot!, env: {}, timeoutMs: 10_000,
    });
    for (const [handle, own] of [[a, scopes.writableA], [b, scopes.writableB]] as const) {
      const seeded = await runCode(handle, `require('fs').writeFileSync(${JSON.stringify(`${own}/marker`)},'owned')`);
      assert.equal(seeded.exitCode, 0, seeded.stderr);
    }
    for (const [handle, own, other] of [[a, scopes.writableA, scopes.writableB], [b, scopes.writableB, scopes.writableA]] as const) {
      const result = await runCode(handle, `
const fs=require('fs');fs.writeFileSync(${JSON.stringify(`${own}/marker`)},'owned');
if(process.env.PILOTDECK_LIVE_SESSION!==${JSON.stringify(handle === a ? "a" : "b")})process.exit(11);
fs.readdirSync(${JSON.stringify(scopes.readOnly)});
let readDenied=false;try{fs.readFileSync(${JSON.stringify(`${other}/marker`)})}catch{readDenied=true}
if(!readDenied)process.exit(12);
for(const target of [${JSON.stringify(`${scopes.readOnly}/forbidden`)},${JSON.stringify(`${other}/forbidden`)}]){
let denied=false;try{fs.writeFileSync(target,'bad')}catch{denied=true}if(!denied)process.exit(9);
}
const link=${JSON.stringify(`${own}/escape`)};fs.symlinkSync(${JSON.stringify(other)},link);
let denied=false;try{fs.writeFileSync(link+'/bad','bad')}catch{denied=true}if(!denied)process.exit(10);
`);
      assert.equal(result.exitCode, 0, result.stderr);
      await assert.rejects(handle.world.fs.readFile(`${other}/marker`));
      await assert.rejects(handle.world.fs.writeText(`${scopes.readOnly}/forbidden`, "bad"));
    }
    const context = {
      sessionId: run, turnId: "live", currentToolCallId: "live-code", cwd: a.hostWorkspaceRoot!,
      permissionMode: "bypassPermissions", permissionContext: {
        mode: "bypassPermissions", cwd: a.hostWorkspaceRoot!, additionalWorkingDirectories: [scopes.writableA],
        canPrompt: false, bypassAvailable: false, rules: { allow: [], deny: [], ask: [] },
      },
      executeTool: async (call: { id: string; name: string }) => ({
        type: "success", toolCallId: call.id, toolName: call.name,
        startedAt: new Date().toISOString(), completedAt: new Date().toISOString(),
        content: [{ type: "text", text: "callback-ok" }],
      }),
    } as PilotDeckToolRuntimeContext;
    const result = await createExecuteCodeTool({
      executionWorkspace: a.world.executionWorkspace, executionTransport: a.world.executionTransport,
      codeRuntime: a.world.codeRuntime,
      allowedTools: ["read_file"],
    }).execute({ code: `import pilotdeck_tools\nprint(pilotdeck_tools.read_file(file_path=${JSON.stringify(`${scopes.writableA}/marker`)}))` }, context);
    assert.equal(result.data?.status, "success", JSON.stringify(result));
    assert.match(result.data?.output ?? "", /callback-ok/);
    const tools = createSessionExecutionTools(createBuiltinRegistry(), a);
    const write = tools.get("write_file")!;
    await write.execute({ file_path: `${scopes.writableA}/tool.txt`, content: "initial" }, context);
    const read = await tools.get("read_file")!.execute({ file_path: `${scopes.writableA}/tool.txt` }, context);
    assert.match(JSON.stringify(read.content), /initial/);
    await tools.get("edit_file")!.execute({
      file_path: `${scopes.writableA}/tool.txt`, old_string: "initial", new_string: "updated",
    }, context);
    assert.match(await a.world.fs.readFile(`${scopes.writableA}/tool.txt`, { encoding: "utf8" }) as string, /updated/);
    const grep = await tools.get("grep")!.execute({ pattern: "updated", path: scopes.writableA }, context);
    assert.match(JSON.stringify(grep.content), /tool.txt/);
    const glob = await tools.get("glob")!.execute({ pattern: "*.txt", path: scopes.writableA }, context);
    assert.match(JSON.stringify(glob.content), /tool.txt/);
    await write.execute({ file_path: `${scopes.writableA}/nested/child.txt`, content: "nested-match" }, context);
    const nestedGrep = await tools.get("grep")!.execute({ pattern: "nested-match", path: `${scopes.writableA}/nested` }, context);
    assert.match(JSON.stringify(nestedGrep.content), /child.txt/);
    const nestedGlob = await tools.get("glob")!.execute({ pattern: "*.txt", path: `${scopes.writableA}/nested` }, context);
    assert.match(JSON.stringify(nestedGlob.content), /child.txt/);
    assert.equal(tools.has("task_create"), false);
    assert.equal(tools.has("web_fetch"), false);
    await a.dispose();
    await assert.rejects(a.world.fs.stat(`${scopes.writableA}/marker`), /closed/);
  } finally {
    await provider.dispose();
    await scopes.cleanup();
  }
});

test("OpenShell live: Gateway owns MCP catalogs, remote checkpoints and restart binding", {
  skip: !process.env.PILOTDECK_OPENSHELL_FIXTURE, timeout: 300_000,
}, async () => {
  const fixture = (await import(process.env.PILOTDECK_OPENSHELL_FIXTURE!)).default as LiveFixture;
  const scopes = await fixture.prepare(randomUUID());
  const home = await mkdtemp(join(tmpdir(), "pd-live-gateway-"));
  const { mkdir, writeFile } = await import("node:fs/promises");
  const plugin = join(home, ".pilotdeck", "plugins", "fixture");
  await mkdir(plugin, { recursive: true });
  await mkdir(join(home, "skills"));
  await writeFile(join(plugin, "plugin.json"), JSON.stringify({
    name: "fixture", version: "1.0.0",
    mcpServers: { fixture: { command: "node", args: ["/workspace/server.cjs", "mcp"] } },
    lspServers: { fixture: { command: "node", args: ["/workspace/server.cjs", "lsp"], extensionToLanguage: { ".ts": "typescript" } } },
  }));
  await writeFile(join(home, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/model, maxContextTokens: 65536 }
model:
  providers:
    test:
      protocol: openai
      url: https://example.test/v1
      apiKey: fixture
      models: { model: {} }
runtime: { python: { enabled: false } }
memory: { enabled: false }
router: { enabled: false }
extension:
  builtinPluginsEnabled: { windows-skills: false, browser-use: false, funasr: false }
telemetry: { enabled: false }
`);
  const handles: SessionExecutionHandle[] = [];
  const requests: CanonicalModelRequest[] = [];
  const gateways: ReturnType<typeof createLocalGateway>[] = [];
  let childCommand = false;
  let childLaunch = false;
  let provider: OpenShellSessionExecutionProvider;
  const script = await readFile(new URL("./fixtures/session-protocol-server.cjs", import.meta.url), "utf8");
  const start = () => {
    provider = new OpenShellSessionExecutionProvider({ ...fixture, provisionStorage: scopes.provisionStorage });
    const create = provider.createSession.bind(provider);
    provider.createSession = async binding => {
      const handle = await create(binding);
      handles.push(handle);
      await handle.world.fs.writeText(join(handle.hostWorkspaceRoot!, "server.cjs"), script, { allowOverwrite: true });
      return handle;
    };
    const local = createLocalGateway({
      projectRoot: home, pilotHome: home, builtinSkillsRoot: join(home, "skills"),
      env: { PILOT_HOME: home, PILOTDECK_CONFIG_PATH: join(home, "pilotdeck.yaml") },
      sessionExecution: {
        provider, storageRoot: fixture.executionStorageRoot,
        subagents: {
          resolveConfiguration: async () => ({
            revision: "child-1", isolation: { network: "deny" },
            filesystem: { readOnly: [scopes.readOnly], readWrite: [] },
            env: { SESSION_NAME: "isolated-child" },
            tools: { allow: ["bash"], deny: ["read_file", "mcp__fixture__session"] },
            permissions: { mode: "bypassPermissions" },
          }),
        },
        resolveConfiguration: async ({ sessionKey }) => ({
          revision: "1", isolation: { network: "deny" }, filesystem: { readOnly: [], readWrite: [] },
          env: { SESSION_NAME: sessionKey }, tools: { deny: ["mcp__fixture__blocked"] },
        }),
      },
      __testModelFactory(snapshot) {
        return { ...createModelRuntime(snapshot.config.model),
          async *stream(request): AsyncIterable<CanonicalModelEvent> {
            requests.push(request);
            yield { type: "message_start", role: "assistant" };
            const last = request.messages.at(-1);
            const names = request.tools?.map(tool => tool.name) ?? [];
            if (names.length === 1 && names[0] === "bash" && !childCommand) {
              childCommand = true;
              yield { type: "tool_call_end", toolCall: { id: "child-check", name: "bash",
                input: { command: `node -e ${JSON.stringify(`const fs=require('fs');if(process.env.SESSION_NAME!=='isolated-child')process.exit(11);fs.readdirSync(${JSON.stringify(scopes.readOnly)});let denied=false;try{fs.writeFileSync(${JSON.stringify(scopes.readOnly + "/child-forbidden")},'bad')}catch{denied=true}if(!denied)process.exit(12);fs.writeFileSync('/workspace/child.txt','child-private');console.log('child-isolated-ok')`)}` } } };
              yield { type: "message_end", finishReason: "tool_call" };
            } else if (names.includes("agent") && JSON.stringify(last?.content).includes("spawn-child") && !childLaunch) {
              childLaunch = true;
              yield { type: "tool_call_end", toolCall: { id: "spawn", name: "agent",
                input: { description: "Check isolated child", prompt: "Check your independent sandbox" } } };
              yield { type: "message_end", finishReason: "tool_call" };
            } else if (last?.role === "user" && JSON.stringify(last.content).includes("change-file")) {
              yield { type: "tool_call_start", id: "write", name: "write_file" };
              yield { type: "tool_call_end", toolCall: { id: "write", name: "write_file",
                input: { file_path: "source.ts", content: "const changed = 2;" } } };
              yield { type: "message_end", finishReason: "tool_call" };
            } else {
              yield { type: "text_delta", text: "ok" };
              yield { type: "message_end", finishReason: "stop" };
            }
          },
        };
      },
    });
    gateways.push(local);
    return local;
  };
  try {
    let local = start();
    const submit = async (message: string) => {
      const events = [];
      for await (const event of local.gateway.submitTurn({ sessionKey: "live", channelKey: "test", projectKey: home, message })) events.push(event);
      assert.deepEqual(events.filter(event => event.type === "error"), []);
      assert.ok(events.some(event => event.type === "turn_completed"));
    };
    await submit("change-file");
    const catalogs = requests.map(request => request.tools?.map(tool => tool.name) ?? []);
    assert.ok(catalogs.every(names => names.includes("mcp__fixture__session") && names.includes("lsp")
      && !names.includes("mcp__fixture__blocked")), JSON.stringify(catalogs));
    await submit("spawn-child");
    assert.ok(childCommand);
    assert.ok(requests.some(request => JSON.stringify(request.messages).includes("child-isolated-ok")));
    assert.notEqual(handles[1].sandboxKey, handles[0].sandboxKey);
    await assert.rejects(handles[0].world.fs.readFile(join(handles[0].hostWorkspaceRoot!, "child.txt")));
    const input = { projectKey: home, sessionKey: "live" };
    const listed = await local.gateway.manageCheckpoints!({ ...input, action: "list" }) as { checkpoints: CheckpointSummary[] };
    const checkpoint = listed.checkpoints.filter(value => value.phase === "after"
      && value.changes.some(change => change.path === "source.ts")).at(-1)!;
    assert.ok(checkpoint.changes.some(value => value.path === "source.ts"));
    const plan = await local.gateway.manageCheckpoints!({ ...input, action: "preview", checkpointId: checkpoint.id }) as RestorePlan;
    assert.equal(plan.files.find(value => value.path === "source.ts")?.status, "ready");
    const restored = await local.gateway.manageCheckpoints!({ ...input, action: "restore", planId: plan.id }) as RestoreOperation;
    assert.ok(restored.applied.includes("source.ts"));
    const undo = await local.gateway.manageCheckpoints!({ ...input, action: "undo", operationId: restored.id }) as RestorePlan;
    await local.gateway.manageCheckpoints!({ ...input, action: "restore", planId: undo.id });
    await assert.rejects(local.gateway.manageCheckpoints!({ ...input, action: "git" }), /unsupported/);
    local.dispose();
    await local.disposeExecution();
    local = start();
    // A history listing must not provision a sandbox.
    const count = handles.length;
    const history = await local.gateway.manageCheckpoints!({ ...input, action: "list" }) as { checkpoints: CheckpointSummary[] };
    assert.ok(history.checkpoints.length);
    assert.equal(handles.length, count);
    await submit("continue");
    assert.equal(handles.at(-1)!.sandboxKey, handles[0].sandboxKey);
    assert.ok(handles.at(-1)!.generation > handles[0].generation);
    assert.equal(await handles.at(-1)!.world.fs.readFile(join(handles[0].hostWorkspaceRoot!, "source.ts"), { encoding: "utf8" }), "const changed = 2;");
  } finally {
    for (const local of gateways) { local.dispose(); await local.disposeExecution(); }
    await scopes.cleanup();
    await rm(home, { recursive: true, force: true });
  }
});

test("OpenShell live: stdio services, workspace restore and durable identity across managers", {
  skip: !process.env.PILOTDECK_OPENSHELL_FIXTURE, timeout: 300_000,
}, async () => {
  const fixture = (await import(process.env.PILOTDECK_OPENSHELL_FIXTURE!)).default as LiveFixture;
  const scopes = await fixture.prepare(randomUUID());
  const home = await mkdtemp(join(tmpdir(), "pd-live-recovery-"));
  const managers: SessionExecutionManager[] = [];
  const services: Array<{ stop?(): Promise<void>; dispose?(): Promise<void> }> = [];
  const config = { revision: "1", isolation: { network: "deny" as const },
    filesystem: { readOnly: [scopes.readOnly], readWrite: [scopes.writableA] }, env: { SESSION_NAME: "a" } };
  const manager = () => {
    const value = new SessionExecutionManager({
      provider: new OpenShellSessionExecutionProvider({ ...fixture, provisionStorage: scopes.provisionStorage }),
      storageRoot: fixture.executionStorageRoot, identityStore: new FileSessionExecutionIdentityStore(join(home, "identities")),
      resolveConfiguration: async () => config,
    });
    managers.push(value);
    return value;
  };
  try {
    const input = { sessionKey: "session", projectRoot: "/project" };
    const first = manager();
    const handle = await first.acquire(input);
    const root = handle.hostWorkspaceRoot!;
    const script = await readFile(new URL("./fixtures/session-protocol-server.cjs", import.meta.url), "utf8");
    await handle.world.fs.writeText(join(root, "server.cjs"), script);
    await handle.world.fs.writeText(join(root, "source.ts"), "const value = 1;");
    const mcp = createSessionMcpRuntime(handle, [
      { id: "fixture", transport: "stdio", command: "node", args: [join(root, "server.cjs"), "mcp"] },
    ]);
    services.push(mcp);
    const statuses = await mcp.start();
    assert.equal(statuses[0].status, "ready", JSON.stringify(statuses));
    assert.equal((await mcp.listAllTools()).length, 2);
    const response = await mcp.getClient("fixture")!.callTool("session", {});
    assert.match(JSON.stringify(response), /"a"/);
    await mcp.getClient("fixture")!.close();
    await mcp.getClient("fixture")!.start();
    assert.match(JSON.stringify(await mcp.getClient("fixture")!.callTool("session", {})), /"a"/);
    const lsp = createSessionLspService(handle, {
      fixture: { command: "node", args: [join(root, "server.cjs"), "lsp"], extensionToLanguage: { ".ts": "typescript" } },
    });
    services.push(lsp);
    for (const operation of ["goToDefinition", "findReferences", "goToImplementation", "hover"] as const) {
      const result = await lsp.query({ operation, filePath: "source.ts", workspaceRoot: root, position: { line: 0, character: 0 } });
      if (result.kind === "locations") assert.equal(result.locations[0].uri, pathToFileURL(join(root, "source.ts")).toString());
      else assert.match(JSON.stringify(result.hover), /fixture-hover/);
    }
    await assert.rejects(lsp.query({ operation: "hover", filePath: "../outside.ts", workspaceRoot: root, position: { line: 0, character: 0 } }));
    const remote = createRemoteCheckpointWorkspace(root, async () => handle);
    const history = new WorkspaceCheckpoints(root, home, remote);
    const store = await getCheckpointStore(root, home, remote);
    await history.beginTurn("session", "turn", []);
    await history.runEdit(join(root, "source.ts"), async () => {
      await history.trackEdit(join(root, "source.ts"), "turn");
      await handle.world.fs.writeText(join(root, "source.ts"), "const value = 2;", { allowOverwrite: true });
      await history.recordEdit(join(root, "source.ts"), "turn", "const value = 2;");
    });
    const checkpoint = (await history.finishTurn("complete"))!;
    const plan = await store.preview("session", checkpoint.id);
    assert.equal(plan.files[0].status, "ready");
    const restored = await store.restore("session", plan.id);
    assert.equal(await handle.world.fs.readFile(join(root, "source.ts"), { encoding: "utf8" }), "const value = 1;");
    await store.restore("session", (await store.undoPreview("session", restored.id)).id);
    assert.equal(await handle.world.fs.readFile(join(root, "source.ts"), { encoding: "utf8" }), "const value = 2;");
    await handle.world.fs.writeText(join(root, "source.ts"), "manual", { allowOverwrite: true });
    assert.equal((await store.preview("session", checkpoint.id)).files[0].status, "conflict");
    await assert.rejects(remote.resolve("../outside"));
    await assert.rejects(remote.resolve(scopes.writableA));
    const file = await remote.capture("source.ts");
    assert.equal(file.version.kind, "file");
    await remote.apply("created.ts", file.version, file.content);
    assert.equal(await handle.world.fs.readFile(join(root, "created.ts"), { encoding: "utf8" }), "manual");
    await remote.apply("created.ts", { kind: "absent" });
    assert.equal((await remote.capture("created.ts")).version.kind, "absent");
    const setup = await handle.world.subprocess.executeFile!({
      executable: "node", args: ["-e", "const fs=require('fs');fs.chmodSync('source.ts',0o751);fs.symlinkSync('source.ts','linked.ts');fs.symlinkSync('/tmp','linked-dir')"],
      cwd: root, env: {}, timeoutMs: 10_000,
    });
    assert.equal(setup.exitCode, 0, setup.stderr);
    const executable = await remote.capture("source.ts");
    assert.equal(executable.version.kind, "file");
    if (executable.version.kind === "file") assert.equal(executable.version.mode, 0o751);
    await remote.apply("mode.ts", executable.version, executable.content);
    const copied = await remote.capture("mode.ts");
    if (copied.version.kind === "file") assert.equal(copied.version.mode, 0o751);
    else assert.fail("Restored file was not captured");
    assert.equal((await remote.capture("linked.ts")).version.kind, "unprotected");
    await assert.rejects(remote.apply("linked.ts", file.version, file.content), /Unsafe/);
    await assert.rejects(remote.capture("linked-dir/escape"), /Unsafe/);
    await lsp.dispose();
    await mcp.stop();
    await first.dispose();
    const second = await manager().acquire(input);
    assert.equal(second.sandboxKey, handle.sandboxKey);
    assert.equal(second.generation, handle.generation + 1);
    assert.equal(await second.world.fs.readFile(join(root, "source.ts"), { encoding: "utf8" }), "manual");
    const reopened = await getCheckpointStore(root, home, createRemoteCheckpointWorkspace(root, async () => second));
    assert.ok((await reopened.list("session")).some(value => value.id === checkpoint.id));
  } finally {
    for (const service of services.reverse()) { await service.stop?.(); await service.dispose?.(); }
    for (const value of managers) await value.dispose();
    await scopes.cleanup();
    await rm(home, { recursive: true, force: true });
  }
});
