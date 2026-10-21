import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFile, mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import * as sourceSdk from "../../../packages/sdk/src/index.js";
import type { A2AMessage, A2ASendRequest } from "../../../packages/sdk/src/a2a.js";
import { startA2AServer } from "../../../src/adapters/a2a/A2AServer.js";
import { createLocalGateway } from "../../../src/cli/createLocalGateway.js";
import { createProjectId } from "../../../src/pilot/paths.js";
import type { Gateway } from "../../../src/gateway/protocol/types.js";
import { createA2AServerContinuationPolicy, createA2AServerTaskTokenVerifier } from "../../../src/permission/A2AServerContinuationPolicy.js";
import { createA2AServerScope } from "../../../src/permission/A2AServerScope.js";
import type { A2AServerTaskScope } from "../../../src/session/events/A2AObservation.js";
import { readAgentProjectSessionPersistence } from "../../../src/session/storage/ProjectSessionStorage.js";
import { ChainModel, createChainFixture, requestText, textResponse, toolResponse } from "../../sdk/E-phase2-chain-fixture.js";

const message = (messageId: string, taskId?: string): A2AMessage => ({ messageId, role: "ROLE_USER",
  parts: [{ text: "C continuation input" }], ...(taskId ? { taskId } : {}) });

for (const kind of ["input", "permission", "auth"] as const) {
  for (const cold of [false, true]) {
    test(`C real host ${kind} producer ${cold ? "cold" : "warm"} consumes once before first native run`,
      { timeout: 30_000 }, async t => {
        const output = await mkdtemp(join(tmpdir(), `C-continuation-${kind}-`));
        const model = new ChainModel(async function* () { yield* textResponse("C native continuation completed"); });
        const fixture = await createChainFixture(`C-continuation-${kind}`, model, false);
        const projectRoot = await realpath(fixture.root);
        await fixture.local.dispose();
        const registration = join(fixture.pilotHome, "projects", createProjectId(projectRoot));
        await mkdir(registration, { recursive: true });
        await writeFile(join(registration, ".cwd"), projectRoot);
        const localOptions = { projectRoot, pilotHome: fixture.pilotHome, fallbackProjectRoot: projectRoot,
          interactionProfile: "interactive" as const, __testModelFactory: () => model,
          sessionTitleProviderFactory: () => ({ providerId: "C-null-title", generate: async () => null }),
          env: { ...process.env, PILOT_HOME: fixture.pilotHome, PILOTDECK_TELEMETRY_DISABLED: "1" } };
        let local = createLocalGateway(localOptions);
        const scope = await createA2AServerScope({ projectRoot, token: "C-server-scope", skills: [] });
        const proof = "C-independent-task-proof";
        const policy = createA2AServerContinuationPolicy({ kind, prompt: `C ${kind} admission`,
          ...(kind === "auth" ? { authVerifier: createA2AServerTaskTokenVerifier(proof) } : {}) });
        let prepared = 0, submitted = 0;
        const clients: ReturnType<typeof sourceSdk.createA2AClient>[] = [];
        const installedRoot = process.env.C_REMEDIATION_SDK_ROOT;
        const loader = installedRoot ? join(installedRoot, "C-a2a-import.mjs") : undefined;
        if (loader) await writeFile(loader, 'export * from "@pilotdeck/sdk";\n');
        const sdk: typeof sourceSdk = installedRoot
          ? await import(pathToFileURL(loader!).href)
          : sourceSdk;
        const start = () => {
          const current = local;
          const gateway = new Proxy(current.gateway, { get(target, key) {
            if (key === "submitTurn") return async function* (input: Parameters<Gateway["submitTurn"]>[0]) {
              submitted++; yield* target.submitTurn(input);
            };
            const value = Reflect.get(target, key);
            return typeof value === "function" ? value.bind(target) : value;
          } });
          return startA2AServer({ gateway, scope, continuation: policy,
            prepare: async (sessionKey, skills) => {
              prepared++;
              await current.prepareA2AServerSession({ sessionKey, projectKey: projectRoot, workspaceCwd: projectRoot, skills });
            }, facts: {
              read: (bound, history) => current.registry.readA2AServerTask(bound, history),
              admit: input => current.registry.admitA2AServerTask(input),
              append: fact => current.registry.appendA2AServerTaskEvent(fact),
              suspend: input => current.registry.suspendA2AServerTask(input),
              consume: input => current.registry.consumeA2AServerTask(input),
            } });
        };
        let server = await start();
        const client = (taskProof?: string) => {
          const value = sdk.createA2AClient({ endpoint: server.endpoint, headers: { Authorization: "Bearer C-server-scope",
            ...(taskProof ? { "X-PilotDeck-Task-Credential": taskProof } : {}) } });
          clients.push(value); return value;
        };
        t.after(async () => {
          for (const value of clients) await value.dispose();
          await server.dispose(); await local.dispose(); await fixture.dispose();
        });
        let caller = client();
        const initial = await caller.sendMessage({ message: message("C-first") });
        assert.ok(initial.task);
        const taskId = initial.task.id;
        const bound: A2AServerTaskScope = { projectKey: projectRoot, sessionId: taskId, taskId };
        const view = await local.registry.readA2AServerTask(bound);
        assert.ok(view?.wait);
        assert.equal(view.wait.wait.kind, kind);
        assert.deepEqual(view.wait.release, { kind: "not_started" });
        assert.equal(view.wait.wait.sourceMessageId, "C-first");
        assert.equal(initial.task.status.state, kind === "auth" ? "TASK_STATE_AUTH_REQUIRED" : "TASK_STATE_INPUT_REQUIRED");
        assert.ok(initial.task.status.message, "Actual wait producer must explain the required input/auth");
        assert.equal(prepared, 0); assert.equal(submitted, 0); assert.equal(model.requests.length, 0);
        if (cold) {
          await server.dispose(); await local.dispose(); local = createLocalGateway(localOptions); server = await start(); caller = client();
          assert.deepEqual(await caller.getTask({ id: taskId }), initial.task);
          assert.equal(prepared, 0); assert.equal(submitted, 0);
        }
        const request: A2ASendRequest = { message: message("C-followup", taskId), metadata: {
          ...(kind === "permission" ? { permissionDecision: { requestId: view.wait.wait.requestId, decision: "allow" } } : {}),
          ...(kind === "auth" ? { challengeId: view.wait.wait.requestId } : {}),
        } };
        const before = await local.registry.readA2AServerTask(bound);
        await assert.rejects(caller.sendMessage({ ...request, message: { ...request.message, contextId: "C-wrong-context" } }));
        await assert.rejects(caller.sendMessage({ ...request, metadata: { ...request.metadata, projectRoot: "/" } }));
        if (kind === "auth") {
          // Correct server Bearer and challenge are insufficient without the independent credential.
          await assert.rejects(caller.sendMessage(request));
          const wrong = client("C-wrong-proof"); await assert.rejects(wrong.sendMessage(request));
          caller = client(proof);
        } else if (kind === "permission") {
          await assert.rejects(caller.sendMessage({ ...request, metadata: {
            permissionDecision: { requestId: "C-stale-request", decision: "allow" },
          } }));
        }
        assert.deepEqual(await local.registry.readA2AServerTask(bound), before);
        assert.equal(prepared, 0); assert.equal(submitted, 0);
        const results = await Promise.allSettled([caller.sendMessage(request), caller.sendMessage(request)]);
        await writeFile(join(output, "attempt.json"), JSON.stringify({ prepared, submitted, results: results.map(result =>
          result.status === "fulfilled" ? result : { status: result.status, error: String(result.reason),
            data: result.reason?.rpcData }), view: await local.registry.readA2AServerTask(bound),
          native: await readAgentProjectSessionPersistence({ projectRoot, pilotHome: fixture.pilotHome, sessionId: taskId }) }, null, 2));
        t.diagnostic(`attempt: ${join(output, "attempt.json")}`);
        assert.ok(results.some(result => result.status === "fulfilled" && result.value.task?.status.state === "TASK_STATE_COMPLETED"));
        assert.equal(prepared, 1); assert.equal(submitted, 1); assert.equal(model.requests.length, 1);
        const finished = await caller.getTask({ id: taskId });
        assert.equal(finished.id, taskId); assert.equal(finished.contextId, initial.task.contextId);
        assert.equal(finished.status.state, "TASK_STATE_COMPLETED");
        const savedView = await local.registry.readA2AServerTask(bound);
        assert.equal(savedView?.events.filter(fact => fact.event.kind === "wait_consumed").length, 1);
        assert.equal(finished.history?.filter(item => item.messageId === "C-followup").length, 1);
        await assert.rejects(caller.sendMessage({ ...request, message: message("C-replay", taskId) }));
        assert.equal(submitted, 1);
        const native = await readAgentProjectSessionPersistence({ projectRoot, pilotHome: fixture.pilotHome, sessionId: taskId });
        assert.equal(native.entries.filter(entry => entry.type === "accepted_input").length, 1);
        assert.ok(!JSON.stringify(native.entries).includes(proof), "Out-of-band task proof must never enter durable history");
        await writeFile(join(output, "acceptance.json"), JSON.stringify({ kind, cold, sdk: installedRoot ?? "workspace public source",
          prepared, submitted, providerRequests: model.requests.length, initial: initial.task, finished, savedView,
          nativeEntries: native.entries, concurrent: results.map(result => result.status),
          boundary: "Real server host policy, original Registry/facts and default native Gateway/Loop; deterministic model; not restoring an executed tool wait" }, null, 2));
        t.diagnostic(`artifact: ${join(output, "acceptance.json")}`);
      });
  }
}

for (const scenario of ["deny", "expired", "consume_rejected", "ack_unknown", "prepare_unknown"] as const) {
  test(`C real wait ${scenario} never dispatches or replays an unauthorized native run`, { timeout: 15_000 }, async t => {
    const artifact = await mkdtemp(join(tmpdir(), `C-continuation-${scenario}-`));
    const model = new ChainModel(async function* () { yield* textResponse("must not run"); });
    const fixture = await createChainFixture(`C-negative-${scenario}`, model, false);
    const root = await realpath(fixture.root);
    const scope = await createA2AServerScope({ projectRoot: root, token: "C-negative", skills: [] });
    let prepared = 0, consumeCalls = 0;
    const policy = createA2AServerContinuationPolicy({ kind: scenario === "deny" ? "permission" : "input",
      prompt: "C real negative admission", ...(scenario === "expired" ? { ttlMs: 100 } : {}) });
    const options: Parameters<typeof startA2AServer>[0] = { gateway: fixture.local.gateway, scope, continuation: policy,
      prepare: async () => { prepared++; throw new Error("C controlled preparation failure"); },
      facts: {
        read: (bound, history) => fixture.local.registry.readA2AServerTask(bound, history),
        admit: input => fixture.local.registry.admitA2AServerTask(input),
        append: fact => fixture.local.registry.appendA2AServerTaskEvent(fact),
        suspend: input => fixture.local.registry.suspendA2AServerTask(input),
        consume: async input => {
          consumeCalls++;
          if (scenario === "consume_rejected") throw new Error("C original owner unavailable before save");
          const consumed = await fixture.local.registry.consumeA2AServerTask(input);
          if (scenario === "ack_unknown" && consumeCalls === 1) throw new Error("C acknowledgment lost after original commit");
          return consumed;
        },
      } };
    let server = await startA2AServer(options);
    const clients: ReturnType<typeof sourceSdk.createA2AClient>[] = [];
    const client = () => { const value = sourceSdk.createA2AClient({ endpoint: server.endpoint,
      headers: { Authorization: "Bearer C-negative" } }); clients.push(value); return value; };
    let caller = client();
    t.after(async () => { for (const value of clients) await value.dispose(); await server.dispose(); await fixture.dispose(); });
    const sent = await caller.sendMessage({ message: message("C-real-negative-first") });
    assert.ok(sent.task);
    const taskId = sent.task.id;
    const bound = { projectKey: root, sessionId: taskId, taskId };
    const before = await fixture.local.registry.readA2AServerTask(bound);
    assert.ok(before?.wait);
    const followup: A2ASendRequest = { message: message("C-real-negative-next", taskId),
      ...(scenario === "deny" ? { metadata: { permissionDecision: { requestId: before.wait.wait.requestId, decision: "deny" } } } : {}) };
    if (scenario === "expired") {
      await new Promise(resolve => setTimeout(resolve, Math.max(1, Date.parse(before.wait!.wait.expiresAt) - Date.now() + 5)));
    }
    if (scenario === "deny") {
      assert.equal((await caller.sendMessage(followup)).task?.status.state, "TASK_STATE_REJECTED");
    } else await assert.rejects(caller.sendMessage(followup));
    if (scenario === "ack_unknown") {
      // Recreate the HTTP owner after commit acknowledgment loss. The original fact survives.
      await server.dispose(); server = await startA2AServer(options); caller = client();
      const retry = await caller.sendMessage(followup);
      assert.equal(retry.task?.status.state, "TASK_STATE_WORKING");
    } else await assert.rejects(caller.sendMessage(followup));
    const after = await fixture.local.registry.readA2AServerTask(bound);
    assert.equal(prepared, scenario === "prepare_unknown" ? 1 : 0);
    assert.equal(model.requests.length, 0);
    const saved = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: fixture.pilotHome, sessionId: taskId });
    assert.equal(saved.entries.filter(entry => entry.type === "accepted_input").length, 0);
    const consumed = after?.events.filter(fact => fact.event.kind === "wait_consumed").length;
    assert.equal(consumed, ["deny", "ack_unknown", "prepare_unknown"].includes(scenario) ? 1 : 0);
    if (["expired", "consume_rejected"].includes(scenario)) assert.deepEqual(after, before);
    if (scenario === "prepare_unknown") assert.equal(after?.execution.kind, "result_unknown");
    await writeFile(join(artifact, "acceptance.json"), JSON.stringify({ scenario, prepared, consumeCalls, before, after,
      acceptedInputs: 0, providerRequests: model.requests.length, boundary: "Actual policy producer and original Registry facts; controlled consumer/prepare failures" }, null, 2));
    t.diagnostic(`artifact: ${join(artifact, "acceptance.json")}`);
  });
}

test("C existing public A2A continuation example executes from installed subpath for all host admission kinds",
  { timeout: 30_000, skip: !process.env.C_REMEDIATION_SDK_ROOT }, async t => {
    const consumer = resolve(process.env.C_REMEDIATION_SDK_ROOT!);
    const scripts = join(consumer, `C-a2a-example-${Date.now()}`);
    await mkdir(scripts);
    const script = join(scripts, "a2a-continuation.mjs");
    await copyFile(resolve("packages/sdk/examples/a2a-continuation.mjs"), script);
    const artifactRoot = await mkdtemp(join(tmpdir(), "C-a2a-example-"));
    const records: Record<string, unknown>[] = [];
    for (const kind of ["input", "permission", "auth"] as const) {
      const model = new ChainModel(async function* () { yield* textResponse("C public A2A completed"); });
      const fixture = await createChainFixture(`C-example-${kind}`, model, false);
      await fixture.local.dispose();
      const projectRoot = await realpath(fixture.root);
      const registration = join(fixture.pilotHome, "projects", createProjectId(projectRoot));
      await mkdir(registration, { recursive: true }); await writeFile(join(registration, ".cwd"), projectRoot);
      const local = createLocalGateway({ projectRoot, pilotHome: fixture.pilotHome, fallbackProjectRoot: projectRoot,
        interactionProfile: "interactive", __testModelFactory: () => model,
        sessionTitleProviderFactory: () => ({ providerId: "C-null-title", generate: async () => null }),
        env: { ...process.env, PILOT_HOME: fixture.pilotHome, PILOTDECK_TELEMETRY_DISABLED: "1" } });
      const scope = await createA2AServerScope({ projectRoot, token: "C-example-scope", skills: [] });
      const server = await startA2AServer({ scope, gateway: local.gateway,
        continuation: createA2AServerContinuationPolicy({ kind, prompt: `C ${kind}`,
          ...(kind === "auth" ? { authVerifier: createA2AServerTaskTokenVerifier("C-example-task") } : {}) }),
        prepare: (sessionKey, skills) => local.prepareA2AServerSession({ sessionKey, skills, projectKey: projectRoot, workspaceCwd: projectRoot }),
        facts: { read: (input, history) => local.registry.readA2AServerTask(input, history),
          admit: input => local.registry.admitA2AServerTask(input), append: input => local.registry.appendA2AServerTaskEvent(input),
          suspend: input => local.registry.suspendA2AServerTask(input), consume: input => local.registry.consumeA2AServerTask(input) } });
      try {
        const outcome = await new Promise<{ code: number | null; stdout: string; stderr: string }>((done, reject) => {
          const child = spawn(process.execPath, [script], { cwd: projectRoot,
            env: { ...process.env, NODE_OPTIONS: "", PILOTDECK_A2A_ENDPOINT: server.endpoint,
              PILOTDECK_A2A_TOKEN: "C-example-scope", PILOTDECK_A2A_TASK_TOKEN: "C-example-task" },
            stdio: ["ignore", "pipe", "pipe"] });
          let stdout = "", stderr = "";
          child.stdout.on("data", chunk => { stdout += String(chunk); });
          child.stderr.on("data", chunk => { stderr += String(chunk); });
          const timer = setTimeout(() => child.kill("SIGKILL"), 10_000);
          child.once("error", error => { clearTimeout(timer); reject(error); });
          child.once("exit", code => { clearTimeout(timer); done({ code, stdout, stderr }); });
        });
        records.push({ kind, ...outcome, modelRequests: model.requests.length });
        await writeFile(join(artifactRoot, "examples.json"), JSON.stringify({ consumer, records }, null, 2));
        assert.equal(outcome.code, 0, `${kind}: ${outcome.stderr}`);
        const rows = outcome.stdout.trim().split("\n").map(line => JSON.parse(line));
        assert.equal(rows[0].status.state, kind === "auth" ? "TASK_STATE_AUTH_REQUIRED" : "TASK_STATE_INPUT_REQUIRED");
        assert.equal(rows[1].task.status.state, "TASK_STATE_COMPLETED");
        assert.equal(rows[1].task.id, rows[0].id);
        assert.equal(model.requests.length, 1);
      } finally { await server.dispose(); await local.dispose(); await fixture.dispose(); }
    }
    t.diagnostic(`artifact: ${join(artifactRoot, "examples.json")}`);
  });

for (const kind of ["input", "permission"] as const) {
test(`C executing ${kind} cannot consume pending release; cold released input continues, terminal task requires a new task`,
  { timeout: 30_000 }, async t => {
    const artifact = await mkdtemp(join(tmpdir(), `C-executing-${kind}-`));
    const model = new ChainModel(async function* (_request, index) {
      if (index === 1 && kind === "input") yield* toolResponse("request_user_input", { prompt: "C actual native input?" });
      else if (index === 1) yield* toolResponse("write_file", { file_path: "C-unapproved.txt", content: "must not write" });
      else yield* textResponse(`C completed ${index}`);
    });
    const fixture = await createChainFixture("C-executing-input", model, false);
    await fixture.local.dispose();
    const projectRoot = await realpath(fixture.root);
    const registration = join(fixture.pilotHome, "projects", createProjectId(projectRoot));
    await mkdir(registration, { recursive: true }); await writeFile(join(registration, ".cwd"), projectRoot);
    const localOptions = { projectRoot, pilotHome: fixture.pilotHome, fallbackProjectRoot: projectRoot,
      interactionProfile: "interactive" as const, __testModelFactory: () => model,
      sessionTitleProviderFactory: () => ({ providerId: "C-null", generate: async () => null }),
      env: { ...process.env, PILOT_HOME: fixture.pilotHome, PILOTDECK_TELEMETRY_DISABLED: "1" } };
    let local = createLocalGateway(localOptions);
    const scope = await createA2AServerScope({ projectRoot, token: "C-executing", skills: [] });
    let release!: () => void;
    const releaseGate = new Promise<void>(done => { release = done; });
    let releaseEntered!: () => void;
    const reachedRelease = new Promise<void>(done => { releaseEntered = done; });
    let prepared = 0;
    const open = () => {
      const current = local;
      return startA2AServer({ scope, gateway: current.gateway,
        prepare: async (sessionKey, skills) => {
          prepared++;
          return current.prepareA2AServerSession({ sessionKey, skills, projectKey: projectRoot, workspaceCwd: projectRoot });
        }, facts: {
          read: (bound, history) => current.registry.readA2AServerTask(bound, history),
          admit: input => current.registry.admitA2AServerTask(input), append: input => current.registry.appendA2AServerTaskEvent(input),
          suspend: input => current.registry.suspendA2AServerTask(input), consume: input => current.registry.consumeA2AServerTask(input),
          release: async input => { releaseEntered(); await releaseGate; return current.registry.releaseA2AServerTaskWait(input); },
        } });
    };
    let server = await open();
    const loader = process.env.C_REMEDIATION_SDK_ROOT ? join(process.env.C_REMEDIATION_SDK_ROOT, "C-a2a-executing-import.mjs") : undefined;
    if (loader) await writeFile(loader, 'export * from "@pilotdeck/sdk";\n');
    const sdk: typeof sourceSdk = process.env.C_REMEDIATION_SDK_ROOT
      ? await import(pathToFileURL(loader!).href)
      : sourceSdk;
    const clients: ReturnType<typeof sourceSdk.createA2AClient>[] = [];
    const client = () => { const value = sdk.createA2AClient({ endpoint: server.endpoint,
      headers: { Authorization: "Bearer C-executing" } }); clients.push(value); return value; };
    let caller = client();
    t.after(async () => { release(); for (const value of clients) await value.dispose(); await server.dispose(); await local.dispose(); await fixture.dispose(); });
    const initial = await caller.sendMessage({ message: message("C-executing-first"), configuration: { returnImmediately: true } });
    assert.ok(initial.task);
    const taskId = initial.task.id;
    const bound = { projectKey: projectRoot, sessionId: taskId, taskId };
    await reachedRelease;
    const pending = await local.registry.readA2AServerTask(bound);
    assert.equal(pending?.wait?.release.kind, "pending");
    assert.equal(pending?.wait?.wait.request.profile, `executing_${kind}`);
    const followup = { message: message("C-executing-answer", taskId), ...(kind === "permission"
      ? { metadata: { permissionDecision: { requestId: pending!.wait!.wait.requestId, decision: "allow" } } } : {}) };
    await assert.rejects(caller.sendMessage(followup));
    assert.deepEqual(await local.registry.readA2AServerTask(bound), pending);
    assert.equal(prepared, 1); assert.equal(model.requests.length, 1);
    assert.equal(fixture.effects.writes, 0);
    release();
    let released = await local.registry.readA2AServerTask(bound);
    for (let i = 0; released?.wait?.release.kind !== "terminal_drained" && i < 100; i++) {
      await new Promise(done => setTimeout(done, 10)); released = await local.registry.readA2AServerTask(bound);
    }
    assert.equal(released?.wait?.release.kind, "terminal_drained");
    const nativeBefore = await readAgentProjectSessionPersistence({ projectRoot, pilotHome: fixture.pilotHome, sessionId: taskId });
    assert.ok(nativeBefore.entries.some(entry => entry.type === "turn_result"));
    assert.ok(nativeBefore.entries.some(entry => entry.type === "agent_loop_operation_terminal"));
    await server.dispose(); await local.dispose(); local = createLocalGateway(localOptions); server = await open(); caller = client();
    if (kind === "permission") {
      assert.deepEqual(await local.gateway.permissionDecide({ sessionKey: taskId, requestId: pending!.wait!.wait.requestId,
        decision: "allow", remember: false }), { delivered: false });
      assert.equal(fixture.effects.writes, 0);
    }
    await assert.rejects(caller.sendMessage({ ...followup, message: { ...followup.message, contextId: "C-wrong" } }));
    const resumed = await caller.sendMessage(followup);
    assert.equal(resumed.task?.id, taskId); assert.equal(resumed.task?.status.state, "TASK_STATE_COMPLETED");
    assert.equal(model.requests.length, 2);
    assert.equal(fixture.effects.writes, 0);
    assert.ok(requestText(model.requests[1]).some(text => text.includes("C continuation input")));
    const terminalBefore = await local.registry.readA2AServerTask(bound);
    // A2A 1.0 sections 3.1.1/3.1.2 prohibit new messages to terminal tasks.
    await assert.rejects(caller.sendMessage({ message: message("C-illegal-terminal-reopen", taskId) }));
    assert.deepEqual(await local.registry.readA2AServerTask(bound), terminalBefore);
    assert.equal(model.requests.length, 2);
    const next = await caller.sendMessage({ message: { ...message("C-context-next"), contextId: initial.task.contextId,
      referenceTaskIds: [taskId] } });
    assert.ok(next.task); assert.notEqual(next.task.id, taskId); assert.equal(next.task.contextId, initial.task.contextId);
    assert.equal(next.task.status.state, "TASK_STATE_COMPLETED"); assert.equal(model.requests.length, 3);
    assert.deepEqual(next.task.history?.[0].referenceTaskIds, [taskId]);
    const nativeAfter = await readAgentProjectSessionPersistence({ projectRoot, pilotHome: fixture.pilotHome, sessionId: taskId });
    assert.equal(nativeAfter.entries.filter(entry => entry.type === "a2a_server_task_event" && entry.fact.event.kind === "wait_consumed").length, 1);
    await writeFile(join(artifact, "acceptance.json"), JSON.stringify({ pending, released, nativeBefore: nativeBefore.entries,
      nativeAfter: nativeAfter.entries, resumed, next, prepared, modelRequests: model.requests.length, effects: fixture.effects,
      boundary: "Actual native wait, original cancel/EOF/native ledger, full root cold replacement; cold permission starts a new turn without granting a tool; context reference does not claim cross-task native history restore" }, null, 2));
    t.diagnostic(`artifact: ${join(artifact, "acceptance.json")}`);
  });
}
