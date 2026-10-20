import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer as createTcpServer } from "node:net";
import { createServer, request as httpRequest } from "node:http";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { EdgeClawMemoryService } from "../../../../src/context/memory/edgeclaw-memory-core/src/service.ts";
import { ProjectMemoryBundle } from "../../../../src/cli/ProjectMemoryBundle.ts";
import { ProjectMemoryMaintenanceController } from "../../../../src/cli/ProjectMemoryMaintenanceController.ts";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { createPilotDeckClient } from "../../../../packages/sdk/src/client.ts";

const root = await mkdtemp(join(tmpdir(), "c-memory-classification-"));
const posts = [], stages = [], errors = [], warnings = [];
let ssh, sshExit, proxy, service, memoryBundle, local, server, sdk, serviceClosed = false;
const bodyTimeout = process.argv.includes("--body-timeout");
const factoryError = process.argv.includes("--factory-error");
const retrieveAbort = process.argv.includes("--retrieve-abort");
const nextTurn = process.argv.includes("--gateway-recall-next-turn");
const gatewayAbort = process.argv.includes("--gateway-recall-abort") || nextTurn;
const maintenanceClose = process.argv.includes("--maintenance-close");
const turnClose = process.argv.includes("--gateway-turn-close");
const localClose = process.argv.includes("--local-gateway-close") || turnClose;
const localHost = localClose || gatewayAbort;
const factoryClose = process.argv.includes("--factory-close") || maintenanceClose || localClose;
assert.ok(!(factoryClose && factoryError), "Choose one factory lifecycle mode");
assert.ok(!retrieveAbort || !(bodyTimeout || factoryError || factoryClose), "Retrieve abort is an independent mode");
assert.ok(!gatewayAbort || !(retrieveAbort || bodyTimeout || factoryError || factoryClose), "Gateway abort is an independent mode");
const factoryIndex = process.argv.includes("--factory-index") || factoryError || factoryClose || retrieveAbort || gatewayAbort;
const gatedBody = bodyTimeout || factoryClose || retrieveAbort || gatewayAbort;
const selectedModel = factoryError ? "C_AUDIT_MISSING_MEMORY_MODEL" : "Qwen3.5-27B";
assert.ok(!(bodyTimeout && factoryIndex), "Choose one memory probe mode");
const originalFetch = globalThis.fetch;
let releaseBody, releaseMain, operation, abortOperation, nextOperation;
const bodyGate = new Promise(resolve => { releaseBody = resolve; });
const mainGate = new Promise(resolve => { releaseMain = resolve; });
const fetchCalls = [];
function isClassification(body) {
  return body.messages?.some(message => typeof message.content === "string"
    && message.content.includes("You classify one focus user turn for a long-term memory indexing pipeline."));
}
function isRecallGate(body) {
  return body.messages?.some(message => typeof message.content === "string"
    && message.content.startsWith("You decide whether the current query should trigger long-term memory recall."));
}
function traceSummary(record) {
  return { caseId: record.caseId, sessionKey: record.sessionKey, query: record.query,
    status: record.status, assistantReply: record.assistantReply,
    injected: record.retrieval?.injected, retrievalQuery: record.retrieval?.trace?.query };
}
async function waitFor(predicate, label) {
  const deadline = Date.now() + 15000;
  while (!predicate()) {
    if (Date.now() >= deadline) throw Error(`Timed out waiting for ${label}`);
    await new Promise(resolve => setTimeout(resolve, 25));
  }
}
const previousStorageRoot = process.env.PILOTDECK_STORAGE_ROOT;
async function files(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await files(path));
    else result.push(path.slice(root.length + 1));
  }
  return result;
}
try {
  const listener = createTcpServer();
  await new Promise(resolve => listener.listen(0, "127.0.0.1", resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L",
    `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
  sshExit = new Promise(resolve => {
    ssh.once("error", error => resolve({ error: error.message }));
    ssh.once("close", (code, signal) => resolve({ code, signal }));
  });
  let sshError = "";
  ssh.stderr.on("data", chunk => { sshError += String(chunk); });
  const base = `http://127.0.0.1:${port}/v1`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(`${base}/models`, { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break; } } catch {}
    if (ssh.exitCode !== null) throw Error(sshError);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, sshError);
  proxy = createServer((request, response) => {
    const post = { requestBody: "", responseBody: "" };
    if (request.method === "POST") posts.push(post);
    request.on("data", chunk => { post.requestBody += String(chunk); });
    const upstream = httpRequest(new URL(request.url, base), { method: request.method, headers: request.headers }, incoming => {
      post.status = incoming.statusCode;
      incoming.on("data", chunk => { post.responseBody += String(chunk); });
      post.memoryClassification = isClassification(JSON.parse(post.requestBody || "{}"));
      const requestBody = JSON.parse(post.requestBody || "{}");
      const holdMain = nextTurn && requestBody.stream === true;
      const holdBody = gatedBody && (gatewayAbort ? isRecallGate(requestBody) && (!nextTurn || posts.indexOf(post) === 0)
        : !turnClose || post.memoryClassification);
      if (holdMain || holdBody) {
        incoming.on("end", async () => {
          const bytes = Buffer.from(post.responseBody);
          assert.ok(bytes.length > 1);
          response.writeHead(incoming.statusCode, incoming.headers);
          response.write(bytes.subarray(0, 1));
          post.bodyHeldAt = Date.now();
          await (holdMain ? mainGate : bodyGate);
          if (!response.destroyed) response.end(bytes.subarray(1));
        });
      } else {
        response.writeHead(incoming.statusCode, incoming.headers);
        incoming.pipe(response);
      }
      incoming.on("error", () => response.destroy());
    });
    upstream.on("error", () => response.destroy());
    request.on("aborted", () => upstream.destroy());
    request.pipe(upstream);
  });
  await new Promise(resolve => proxy.listen(0, "127.0.0.1", resolve));
  if (gatedBody) globalThis.fetch = async (input, init) => {
    const call = { signal: init?.signal, startedAt: Date.now(),
      memoryClassification: typeof init?.body === "string" && isClassification(JSON.parse(init.body)) };
    fetchCalls.push(call);
    const response = await originalFetch(input, init);
    call.resolvedAt = Date.now();
    return response;
  };
  process.env.PILOTDECK_STORAGE_ROOT = join(root, "invocations");
  const telemetry = { trackFeatureLoopStage: input => stages.push(input), trackError: error => errors.push(String(error)) };
  const logger = { warn: (...args) => warnings.push(args.map(String).join(" ")) };
  const diagnostics = [];
  let factoryProvider, packageEntry, pipeline, classificationCompleted = false, turnObservation;
  const recallCalls = [];
  if (factoryIndex) {
    const factoryUrl = new URL("../../../../src/context/memory/createEdgeClawMemoryProviderFromConfig.ts", import.meta.url);
    packageEntry = createRequire(factoryUrl).resolve("edgeclaw-memory-core");
    const { createEdgeClawMemoryProviderFromConfig } = await import(factoryUrl.href);
    const factoryOptions = { projectRoot: root,
      config: { enabled: true, provider: "edgeclaw", rootDir: join(root, "memory-root"), model: `audit/${selectedModel}` },
      modelConfig: { providers: { audit: { id: "audit", protocol: "openai",
        url: `http://127.0.0.1:${proxy.address().port}/v1`, apiKey: "not-used", models: { [selectedModel]: {} } } } },
      telemetry, logger, now: () => new Date("2026-10-18T00:00:00.000Z") };
    let created;
    if (localHost) {
      await writeFile(join(root, "pilotdeck.yaml"), [
        "schemaVersion: 1", "agent:", "  model: audit/Qwen3.5-27B", "  maxOutputTokens: 64", "  maxContextTokens: 131072",
        "router:", "  enabled: false", "memory:", "  enabled: true", "  provider: edgeclaw",
        `  rootDir: ${join(root, "memory-root")}`, "  model: audit/Qwen3.5-27B",
        "model:", "  providers:", "    audit:", "      protocol: openai",
        `      url: http://127.0.0.1:${proxy.address().port}/v1`, "      apiKey: not-used",
        "      retry:", "        requestMaxRetries: 0", "        streamMaxRetries: 0",
        "      extraBody:", "        stream_options:", "          include_usage: true",
        "        chat_template_kwargs:", "          enable_thinking: false",
        "      models:", "        Qwen3.5-27B:", "          capabilities:", "            supportsStreaming: true",
        "            supportsToolUse: true",
        "            maxContextTokens: 131072", "            maxOutputTokens: 8192", ""
      ].join("\n"));
      local = createLocalGateway({ projectRoot: root, pilotHome: root,
        env: { ...process.env, PILOTDECK_STORAGE_ROOT: join(root, "invocations") }, interactionProfile: "headless",
        sessionTitleProviderFactory: () => ({ providerId: "c-memory-no-title", generate: async () => null }) });
      const runtime = local.registry.resolve();
      created = { service: runtime.memoryService, provider: runtime.memory };
    } else if (maintenanceClose) {
      memoryBundle = new ProjectMemoryBundle(factoryOptions);
      const resources = memoryBundle.stage();
      created = { service: resources.memoryService, provider: resources.memory };
    } else created = createEdgeClawMemoryProviderFromConfig(factoryOptions);
    assert.ok(created);
    service = created.service;
    factoryProvider = created.provider;
    if (localHost) {
      assert.ok(service && factoryProvider);
      const decideRoute = service.extractor.decideFileMemoryRoute.bind(service.extractor);
      service.extractor.decideFileMemoryRoute = async (...args) => {
        const call = { query: args[0].query };
        recallCalls.push(call);
        call.route = await decideRoute(...args);
        call.completed = true;
        return call.route;
      };
      const classify = service.extractor.classifyMemoryTurn.bind(service.extractor);
      service.extractor.classifyMemoryTurn = async (...args) => {
        const result = await classify(...args);
        classificationCompleted = true;
        return result;
      };
    }
  } else service = new EdgeClawMemoryService({ workspaceDir: root, rootDir: join(root, "memory-root"),
    llm: { provider: "audit", model: "Qwen3.5-27B", apiType: "openai-completions",
      baseUrl: `http://127.0.0.1:${proxy.address().port}/v1`, apiKey: "not-used" },
    runtime: { telemetry }, logger });
  const message = { role: "user", content: "Hello." };
  if (gatewayAbort) {
    service.saveSettings({ autoIndexIntervalMinutes: 0, autoDreamIntervalMinutes: 0 });
    let serviceSignal, retrieveSettled = false, turnSettled = false, abortSettled = false;
    const retrievals = [], caseTraces = [];
    const retrieveContext = service.retrieveContext.bind(service);
    service.retrieveContext = (query, options) => {
      const call = { query, settled: false };
      retrievals.push(call);
      if (retrievals.length === 1) serviceSignal = options.signal;
      return retrieveContext(query, options).finally(() => {
        call.settled = true;
        if (call === retrievals[0]) retrieveSettled = true;
      });
    };
    const saveCaseTrace = service.saveCaseTrace.bind(service);
    service.saveCaseTrace = record => { caseTraces.push(record); return saveCaseTrace(record); };
    const events = [];
    const input = { sessionKey: "web:c-memory-recall-abort", projectKey: root, channelKey: "web",
      runId: "c-memory-recall-abort", message: "Hello.", mode: "default", basePermissionMode: "default",
      canPrompt: false, sdkSessionConfig: { promptSuggestions: false } };
    operation = (async () => { for await (const event of local.gateway.submitTurn(input)) events.push(event); })()
      .finally(() => { turnSettled = true; });
    await waitFor(() => posts[0]?.bodyHeldAt && fetchCalls[0]?.resolvedAt, "Gateway recall body gate");
    abortOperation = local.gateway.abortTurn({ sessionKey: input.sessionKey, runId: input.runId,
      reason: "c-memory-recall-abort" }).finally(() => { abortSettled = true; });
    await new Promise(resolve => setTimeout(resolve, 200));
    const beforeRelease = { serviceHasSignal: serviceSignal instanceof AbortSignal,
      serviceSignalAborted: serviceSignal?.aborted, fetchSignalAborted: fetchCalls[0].signal.aborted,
      retrieveSettled, turnSettled, abortSettled, providerPosts: posts.length };
    assert.equal(beforeRelease.serviceSignalAborted, true);
    assert.equal(beforeRelease.fetchSignalAborted, false);
    assert.equal(beforeRelease.retrieveSettled, false);
    assert.equal(beforeRelease.turnSettled, true);
    assert.equal(beforeRelease.abortSettled, true);
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-memory-abort" });
    sdk = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
    const reference = { sessionId: input.sessionKey, projectKey: root, runId: input.runId };
    const heldRun = await sdk.runs.get(reference);
    const heldResult = await sdk.runs.result(reference);
    const pages = [], observed = [];
    let cursor = 0;
    while (cursor < heldRun.lastSeq) {
      const page = await sdk.runs.observe({ ...reference, afterSeq: cursor, limit: 2 });
      assert.notEqual(page.gap, true);
      assert.ok(page.events.length > 0 && page.events.length <= 2);
      for (const entry of page.events) {
        assert.equal(entry.seq, cursor + 1);
        cursor = entry.seq;
        observed.push(entry);
      }
      assert.equal(page.nextSeq, cursor);
      pages.push({ count: page.events.length, nextSeq: page.nextSeq });
    }
    const empty = await sdk.runs.observe({ ...reference, afterSeq: cursor, limit: 2 });
    assert.deepEqual(empty.events, []);
    assert.equal(heldRun.state, "aborted");
    assert.equal(heldResult.status, "aborted");
    assert.equal(retrieveSettled, false, "SDK already sees terminal while recall is pending");
    let nextObservation;
    if (nextTurn) {
      const nextInput = { ...input, runId: "c-memory-next-turn",
        message: "Do not use tools. Reply with exactly C_MEMORY_NEXT_OK." };
      const nextEvents = [];
      nextOperation = (async () => {
        for await (const event of local.gateway.submitTurn(nextInput)) nextEvents.push(event);
      })();
      await waitFor(() => posts.some(post => JSON.parse(post.requestBody).stream === true && post.bodyHeldAt),
        "next turn main response body gate");
      assert.equal(retrievals.length, 2);
      assert.equal(retrievals[0].settled, false);
      assert.equal(retrievals[1].settled, true);
      const mainPost = posts.find(post => JSON.parse(post.requestBody).stream === true);
      const overlap = { retrievals: structuredClone(retrievals), providerPosts: posts.length,
        oldFetchSignalAborted: fetchCalls[0].signal.aborted,
        nextEventTypes: nextEvents.map(event => event.type) };
      releaseBody();
      await waitFor(() => retrieveSettled, "old recall completes during next main body wait");
      await new Promise(resolve => setTimeout(resolve, 25));
      releaseMain();
      await nextOperation;
      const nextRun = await local.gateway.runGet({ sessionKey: input.sessionKey, projectKey: root, runId: nextInput.runId });
      assert.equal(nextRun.state, "completed");
      assert.ok(nextEvents.some(event => event.type === "turn_completed"));
      nextObservation = { overlap, run: nextRun, eventTypes: nextEvents.map(event => event.type),
        caseTraces: caseTraces.map(record => ({ query: record.query, sessionKey: record.sessionKey,
          status: record.status, assistantReply: record.assistantReply, injected: record.retrieval?.injected })),
        mainUsage: mainPost.responseBody.split("\n").filter(line => line.startsWith("data: "))
          .map(line => { try { return JSON.parse(line.slice(6)); } catch {} }).filter(frame => frame?.usage).map(frame => frame.usage) };
      const persistedTraces = service.listCaseTraces();
      assert.equal(persistedTraces.length, 1);
      assert.equal(persistedTraces[0].query, input.message);
      assert.equal(persistedTraces[0].assistantReply, "C_MEMORY_NEXT_OK");
      assert.equal(persistedTraces[0].status, "completed");
      assert.notEqual(persistedTraces[0].query, nextInput.message);
      assert.deepEqual(nextObservation.mainUsage.map(usage => ({ inputTokens: usage.prompt_tokens,
        outputTokens: usage.completion_tokens, totalTokens: usage.total_tokens })), [nextRun.result.usage]);
      nextObservation.persistedTraces = persistedTraces;
    }
    releaseBody();
    await Promise.all([operation, abortOperation]);
    await waitFor(() => retrieveSettled, "recall completion after body release");
    const run = await local.gateway.runGet({ sessionKey: input.sessionKey, projectKey: root, runId: input.runId });
    const durableEvents = await local.gateway.runEvents({ sessionKey: input.sessionKey, projectKey: root, runId: input.runId });
    assert.deepEqual(observed, durableEvents.events);
    assert.deepEqual(heldRun.result, run.result);
    assert.deepEqual(run.result.usage, {});
    assert.deepEqual(events, observed.map(entry => entry.event));
    sdk.close(); sdk = undefined;
    await server.close(); server = undefined;
    await local.dispose(); serviceClosed = true;
    const persistedFiles = await files(root);
    const accountingFiles = persistedFiles.filter(path => /invocations\.jsonl$|\.pending$/.test(path));
    const accountingBefore = await Promise.all(accountingFiles.map(async path => [path, await readFile(join(root, path), "utf8")]));
    const receipts = accountingBefore.filter(([path]) => path.endsWith("invocations.jsonl"))
      .flatMap(([, body]) => body.trim().split("\n").filter(Boolean).map(line => JSON.parse(line)));
    assert.equal(receipts.length, nextTurn ? 1 : 0);
    assert.equal(accountingFiles.some(path => path.endsWith(".pending")), false);
    for (const receipt of receipts) {
      assert.ok(posts.some(post => JSON.parse(post.requestBody).stream === true
        && receipt.requestBody === post.requestBody && receipt.responseBody === post.responseBody));
    }
    const restartSource = `
      import assert from "node:assert/strict";
      import { createLocalGateway } from ${JSON.stringify(new URL("../../../../src/cli/createLocalGateway.ts", import.meta.url).href)};
      import { startGatewayServer } from ${JSON.stringify(new URL("../../../../src/gateway/server/GatewayServer.ts", import.meta.url).href)};
      import { GatewayWsClient } from ${JSON.stringify(new URL("../../../../src/gateway/client/GatewayWsClient.ts", import.meta.url).href)};
      import { RemoteGateway } from ${JSON.stringify(new URL("../../../../src/gateway/client/RemoteGateway.ts", import.meta.url).href)};
      import { createPilotDeckClient } from ${JSON.stringify(new URL("../../../../packages/sdk/src/client.ts", import.meta.url).href)};
      const input = JSON.parse(process.env.C_MEMORY_ABORT_INPUT);
      const root = input.projectKey;
      const local = createLocalGateway({ projectRoot: root, pilotHome: root,
        env: { ...process.env, PILOTDECK_STORAGE_ROOT: root + "/invocations" }, interactionProfile: "headless",
        sessionTitleProviderFactory: () => ({ providerId: "c-memory-no-title", generate: async () => null }) });
      const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-memory-reopen" });
      const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
      const sdk = createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
      try {
        await client.connect();
        const gateway = new RemoteGateway(client);
        const query = { sessionKey: input.sessionKey, projectKey: root, runId: input.runId };
        const reference = { sessionId: input.sessionKey, projectKey: root, runId: input.runId };
        const oldRun = await gateway.runGet(query), originalEvents = await gateway.runEvents(query);
        const attached = await sdk.runs.reattach(reference);
        const page = await sdk.runs.observe({ ...reference, afterSeq: 2, limit: 2 });
        const empty = await sdk.runs.observe({ ...reference, afterSeq: oldRun.lastSeq, limit: 2 });
        const result = await sdk.runs.result(reference);
        const duplicate = [], conflict = [];
        for await (const event of gateway.submitTurn(input)) duplicate.push(event);
        for await (const event of gateway.submitTurn({ ...input, message: "Changed request." })) conflict.push(event);
        const afterRun = await gateway.runGet(query), afterEvents = await gateway.runEvents(query);
        assert.equal(attached.state, "aborted");
        assert.equal(result.status, "aborted");
        assert.deepEqual(page.events, originalEvents.events.filter(entry => entry.seq > 2));
        assert.deepEqual(empty.events, []);
        assert.deepEqual(duplicate, originalEvents.events.map(entry => entry.event));
        assert.equal(conflict.length, 1);
        assert.equal(conflict[0].code, "conflict");
        assert.deepEqual(afterRun, oldRun);
        assert.deepEqual(afterEvents, originalEvents);
        let nextRun, caseTraces;
        if (process.env.C_MEMORY_NEXT_TURN === "1") {
          nextRun = await gateway.runGet({ ...query, runId: "c-memory-next-turn" });
          caseTraces = local.registry.resolve().memoryService.listCaseTraces();
        }
        console.log(JSON.stringify({ memoryAbortReopen: { oldRun, afterRun, originalEvents, afterEvents,
          duplicate, conflict, attachedState: attached.state, page, empty, result, nextRun, caseTraces } }));
      } finally { sdk.close(); client.close(); await server.close(); await local.dispose(); }
    `;
    const beforePosts = posts.length;
    const replacement = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", restartSource], {
      cwd: process.cwd(), env: { ...process.env, C_MEMORY_ABORT_INPUT: JSON.stringify(input),
        C_MEMORY_NEXT_TURN: nextTurn ? "1" : "0" },
      stdio: ["ignore", "pipe", "pipe"] });
    const replacementExit = new Promise((resolve, reject) => {
      replacement.once("error", reject); replacement.once("close", resolve);
    });
    let output = "", error = "";
    replacement.stdout.on("data", chunk => { output += String(chunk); });
    replacement.stderr.on("data", chunk => { error += String(chunk); });
    const timer = setTimeout(() => replacement.kill("SIGKILL"), 60000);
    let code;
    try { code = await replacementExit; } finally { clearTimeout(timer); }
    assert.equal(code, 0, error);
    const reopened = output.trim().split("\n").map(line => {
      try { return JSON.parse(line).memoryAbortReopen; } catch {}
    }).find(Boolean);
    assert.ok(reopened, output);
    assert.deepEqual(reopened.oldRun, run);
    assert.deepEqual(reopened.originalEvents, durableEvents);
    if (nextTurn) {
      assert.deepEqual(reopened.nextRun, nextObservation.run);
      assert.deepEqual(reopened.caseTraces, nextObservation.persistedTraces);
    }
    assert.equal(posts.length, beforePosts);
    assert.deepEqual((await files(root)).filter(path => /invocations\.jsonl$|\.pending$/.test(path)), accountingFiles);
    for (const [path, body] of accountingBefore) assert.equal(await readFile(join(root, path), "utf8"), body);
    assert.equal(posts.length, nextTurn ? 3 : 1);
    assert.equal(posts[0].status, 200);
    console.log(JSON.stringify({ mode: nextTurn ? "memory-gateway-recall-next-turn" : "memory-gateway-recall-abort", beforeRelease,
      nextObservation: nextObservation && { ...nextObservation,
        persistedTraces: nextObservation.persistedTraces.map(traceSummary) },
      afterRelease: { retrieveSettled, turnSettled, abortSettled }, eventTypes: events.map(event => event.type), run,
      sdkObservation: { heldState: heldRun.state, heldResult, pages, finalCursor: cursor, empty },
      coldReplay: { exitCode: code, state: reopened.oldRun.state, usage: reopened.oldRun.result.usage,
        attachedState: reopened.attachedState, page: reopened.page, result: reopened.result,
        nextRun: reopened.nextRun, caseTraces: reopened.caseTraces?.map(traceSummary),
        eventCount: reopened.originalEvents.events.length, duplicateTypes: reopened.duplicate.map(event => event.type),
        conflict: reopened.conflict, newProviderPosts: posts.length - beforePosts },
      providerRequests: posts.map(post => ({ status: post.status, recallGate: isRecallGate(JSON.parse(post.requestBody)),
        stream: JSON.parse(post.requestBody).stream, usage: JSON.parse(post.requestBody).stream === false
          ? JSON.parse(post.responseBody).usage : undefined })), recallCalls,
      accountingFiles, receipts: receipts.map(record => ({ requestLogId: record.requestLogId,
        logicalCallId: record.logicalCallId, outcome: record.outcome, responseComplete: record.responseComplete })),
      settlement: "not queryable: memory recall exposes no invocation settlement identity",
      cost: "unknown; proxy usage is not an authoritative settlement or billed cost",
      scope: nextTurn
        ? "real next Gateway turn while cancelled recall remains pending; controlled old-recall/main-body delivery order; case trace is observation, not Context or settlement; old aborted run SDK/cold replay, no remote compute cancellation or durable settlement recovery claim"
        : "real Gateway abortTurn during native memory recall; official SDK explicit WS cursor queries and independent child cold run replay; default stdio configured but no main provider POST; body gate after actual upstream completion, no remote compute cancellation, sidecar execution or durable settlement recovery claim" }, null, 2));
  } else if (retrieveAbort) {
    const controller = new AbortController();
    let serviceSignal, settled = false;
    const retrieveContext = service.retrieveContext.bind(service);
    service.retrieveContext = (query, options) => {
      serviceSignal = options.signal;
      return retrieveContext(query, options);
    };
    operation = factoryProvider.retrieve({ query: "Hello.", sessionId: "c-memory-retrieve-abort", projectRoot: root,
      recentMessages: [], signal: controller.signal }).finally(() => { settled = true; });
    await waitFor(() => posts[0]?.bodyHeldAt && fetchCalls[0]?.resolvedAt, "real recall response body gate");
    assert.equal(serviceSignal, controller.signal);
    assert.equal(isRecallGate(JSON.parse(posts[0].requestBody)), true);
    controller.abort(new Error("c-memory-retrieve-abort"));
    await new Promise(resolve => setTimeout(resolve, 150));
    const beforeRelease = { callerSignalAborted: controller.signal.aborted, serviceSignalAborted: serviceSignal.aborted,
      fetchSignalSameAsCaller: fetchCalls[0].signal === controller.signal,
      fetchSignalAborted: fetchCalls[0].signal.aborted, operationSettled: settled,
      modelResponseTelemetry: stages.filter(stage => stage.loopStage === "model_response").length };
    assert.equal(beforeRelease.fetchSignalSameAsCaller, false);
    assert.equal(beforeRelease.fetchSignalAborted, false);
    assert.equal(settled, false);
    releaseBody();
    const result = await operation;
    assert.equal(posts.length, 1);
    assert.equal(posts[0].status, 200);
    assert.equal(errors.length, 0);
    assert.equal(warnings.length, 0);
    assert.ok(stages.some(stage => stage.loopStage === "model_response"));
    service.close(); service = undefined;
    const persistedFiles = await files(root);
    assert.equal(persistedFiles.some(path => /invocations\.jsonl$|\.pending$/.test(path)), false);
    console.log(JSON.stringify({ mode: "memory-retrieve-abort", packageEntry, beforeRelease,
      afterRelease: { operationSettled: settled, result }, providerPosts: posts.length,
      upstreamStatus: posts[0].status, usage: JSON.parse(posts[0].responseBody).usage,
      telemetryStages: stages.map(stage => ({ phase: stage.phase, loopStage: stage.loopStage, outcome: stage.outcome })),
      errors, warnings, persistedFiles,
      scope: "production factory provider.retrieve with actual caller abort during real recall body wait; no AgentLoop turn abort, remote compute cancellation or settlement recovery claim" }, null, 2));
  } else {
  const timeoutMs = bodyTimeout ? 5000 : 45000;
  let operationSettled = false, heldObservation;
  if (factoryIndex) {
    await factoryProvider.captureTurn({ sessionId: "c-memory-factory-index", projectRoot: root, errored: false,
      messages: [{ role: "user", content: [{ type: "text", text: message.content }] }] });
    pipeline = { pendingBeforeFlush: service.repository.listPendingSessionKeys(10) };
    assert.deepEqual(pipeline.pendingBeforeFlush, ["c-memory-factory-index"]);
    if (maintenanceClose || localClose) {
      service.saveSettings({ autoIndexIntervalMinutes: 1 });
      service.repository.setPipelineState("autoIndexAnchorAt", "2000-01-01T00:00:00.000Z");
      const originalMaintenance = service.runDueScheduledMaintenance.bind(service);
      service.runDueScheduledMaintenance = (...args) => {
        operation = originalMaintenance(...args).finally(() => { operationSettled = true; });
        return operation;
      };
      if (localClose) {
        if (turnClose) {
          const events = [];
          const input = { sessionKey: "web:c-memory-real-turn", projectKey: root, channelKey: "web",
            runId: "c-memory-real-turn", message: "Hello.", mode: "default", basePermissionMode: "default",
            canPrompt: false, sdkSessionConfig: { promptSuggestions: false } };
          for await (const event of local.gateway.submitTurn(input)) events.push(event);
          turnObservation = { eventTypes: events.map(event => event.type),
            run: await local.gateway.runGet({ sessionKey: input.sessionKey, projectKey: root, runId: input.runId }) };
          assert.ok(events.some(event => event.type === "turn_completed"));
          assert.ok(posts.some(post => JSON.parse(post.requestBody).stream === true));
        } else {
          assert.equal(typeof local.gateway.options.afterTurnCompleted, "function");
          await local.gateway.options.afterTurnCompleted({ sessionKey: "c-memory-factory-index", projectKey: root });
        }
      } else {
        const runtime = { projectRoot: root, memoryService: service };
        const controller = new ProjectMemoryMaintenanceController({ resolveRuntime: () => runtime, telemetry,
          onDiagnostic: (message, error) => diagnostics.push({ message, error: String(error) }) });
        controller.schedule(root);
      }
      assert.ok(operation, "Production controller must start the native maintenance operation");
    } else operation = service.flush({ sessionKeys: ["c-memory-factory-index"], reason: "manual" })
      .finally(() => { operationSettled = true; });
  } else operation = service.extractor.classifyMemoryTurn({ timestamp: "2026-10-18T00:00:00.000Z",
    sessionKey: "c-memory-classification", focusUserTurn: message, batchContextMessages: [message], timeoutMs })
    .finally(() => { operationSettled = true; });
  let closeObservation;
  if (factoryClose) {
    await waitFor(() => posts.some(post => post.bodyHeldAt) && fetchCalls.some(call => call.memoryClassification && call.resolvedAt),
      "factory body gate and fetch headers");
    const observedFetch = fetchCalls.find(call => call.memoryClassification);
    const startedAt = Date.now();
    const closeReturn = localClose ? local.dispose() : maintenanceClose ? memoryBundle.dispose() : service.close();
    if (maintenanceClose || localClose) await closeReturn;
    serviceClosed = true;
    await new Promise(resolve => setTimeout(resolve, 100));
    closeObservation = { returnedThenable: typeof closeReturn?.then === "function", elapsedMs: Date.now() - startedAt,
      operationSettled, fetchSignalAborted: observedFetch.signal.aborted,
      modelResponseTelemetry: stages.filter(stage => stage.loopStage === "model_response").length,
      classificationCompleted };
    assert.equal(operationSettled, false);
    assert.equal(closeObservation.fetchSignalAborted, false);
    assert.equal(closeObservation.returnedThenable, maintenanceClose || localClose);
    assert.equal(classificationCompleted, false);
    releaseBody();
  } else if (bodyTimeout) {
    await waitFor(() => posts[0]?.bodyHeldAt && fetchCalls[0]?.resolvedAt, "actual body gate and fetch headers");
    await new Promise(resolve => setTimeout(resolve, timeoutMs + 1000));
    heldObservation = { configuredTimeoutMs: timeoutMs, elapsedAfterFetchResolvedMs: Date.now() - fetchCalls[0].resolvedAt,
      operationSettled, fetchSignalAborted: fetchCalls[0].signal.aborted,
      modelResponseTelemetry: stages.filter(stage => stage.loopStage === "model_response").length,
      providerPosts: posts.length };
    assert.equal(operationSettled, false, "Body wait remains pending past the configured timeout");
    assert.equal(fetchCalls[0].signal.aborted, false);
    assert.equal(heldObservation.modelResponseTelemetry, 0);
    releaseBody();
  }
  let operationError;
  const result = await operation.catch(error => {
    if (!factoryClose) throw error;
    operationError = { name: error.name, message: error.message, code: error.code };
  });
  if (factoryClose) {
    if (turnClose) assert.ok(posts.length >= 2);
    else assert.equal(posts.length, 1);
    assert.ok(posts.every(post => post.status === 200));
    assert.equal(operationError?.code, "ERR_INVALID_STATE");
    assert.equal(operationError?.message, "database is not open");
    if (localClose) assert.equal(classificationCompleted, true);
    else assert.ok(stages.some(stage => stage.loopStage === "model_response"));
    if (maintenanceClose) await waitFor(() => diagnostics.length === 1, "production controller late failure diagnostic");
    const response = JSON.parse(posts.find(post => post.memoryClassification).responseBody);
    const persistedFiles = await files(root);
    const receipts = [];
    for (const path of persistedFiles.filter(path => path.endsWith("invocations.jsonl"))) {
      receipts.push(...(await readFile(join(root, path), "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse));
    }
    if (turnClose) {
      const streamingPosts = posts.filter(post => JSON.parse(post.requestBody).stream === true);
      assert.equal(receipts.length, streamingPosts.length);
      assert.ok(receipts.length > 0);
      for (const receipt of receipts) {
        assert.ok(streamingPosts.some(post => receipt.requestBody === post.requestBody && receipt.responseBody === post.responseBody));
      }
      const recallPosts = posts.filter(post => isRecallGate(JSON.parse(post.requestBody)));
      assert.equal(recallPosts.length, 1);
      assert.equal(recallCalls.length, 1);
      assert.equal(recallCalls[0].completed, true);
      const recallBody = JSON.parse(recallPosts[0].requestBody);
      const recallInput = JSON.parse(recallBody.messages.find(message => message.role === "user").content);
      assert.equal(recallInput.query, recallCalls[0].query);
      assert.equal(receipts.some(receipt => receipt.requestBody === recallPosts[0].requestBody), false);
    } else assert.equal(persistedFiles.some(path => /invocations\.jsonl$|\.pending$/.test(path)), false);
    console.log(JSON.stringify({ mode: turnClose ? "memory-gateway-turn-close" : localClose ? "memory-local-gateway-close" : maintenanceClose ? "memory-maintenance-close" : "memory-factory-close", packageEntry, closeObservation,
      turnObservation, receipts: receipts.map(record => ({ requestLogId: record.requestLogId,
        logicalCallId: record.logicalCallId, outcome: record.outcome, responseComplete: record.responseComplete })),
      providerRequests: turnClose ? posts.map(post => ({ status: post.status, memoryClassification: post.memoryClassification,
        recallGate: isRecallGate(JSON.parse(post.requestBody)),
        stream: JSON.parse(post.requestBody).stream,
        usage: post.memoryClassification || JSON.parse(post.requestBody).stream === false
          ? JSON.parse(post.responseBody).usage : undefined })) : undefined,
      recallCalls,
      operationSettled, operationError, classificationCompleted, result, providerPosts: posts.length, upstreamStatus: posts[0].status,
      usage: response.usage,
      telemetryStages: stages.map(stage => ({ phase: stage.phase, loopStage: stage.loopStage, outcome: stage.outcome })),
      errors, warnings, diagnostics, persistedFiles,
      scope: turnClose
        ? "real in-process Gateway submitTurn with native stdio sidecar and after-turn maintenance, old seed/anchor fixture; local.dispose; no HTTP/SDK, remote cancellation or settlement recovery claim"
        : localClose
        ? "production local Gateway native memory/controller and local.dispose; internal installed afterTurnCompleted callback directly invoked; no real conversation turn, HTTP/SDK, remote cancellation or settlement recovery claim"
        : maintenanceClose
        ? "production native ProjectMemoryBundle and maintenance controller; native due-condition with old anchor fixture; no full Gateway turn/dispose or remote cancellation/settlement recovery claim"
        : "explicit public service.close during production factory flush; controlled real response body gate; no Gateway disposal, remote cancellation or settlement recovery claim" }, null, 2));
  } else {
  if (factoryIndex) {
    pipeline.stats = result;
    pipeline.pendingAfterFlush = service.repository.listPendingSessionKeys(10);
    pipeline.postsBeforeSecondFlush = posts.length;
    pipeline.secondFlush = await service.flush({ sessionKeys: ["c-memory-factory-index"], reason: "manual" });
    pipeline.postsAfterSecondFlush = posts.length;
    assert.equal(result.capturedSessions, 1);
    assert.equal(result.failedSessions, 0);
    assert.deepEqual(pipeline.pendingAfterFlush, []);
    assert.equal(pipeline.postsAfterSecondFlush, pipeline.postsBeforeSecondFlush);
    assert.equal(pipeline.secondFlush.capturedSessions, 0);
  }
  assert.equal(posts.length, factoryError ? 2 : 1);
  assert.equal(posts[0].status, factoryError ? 404 : 200);
  const request = JSON.parse(posts[0].requestBody);
  const response = JSON.parse(posts[0].responseBody);
  assert.equal(request.model, selectedModel);
  assert.equal(request.stream, false);
  assert.equal(request.response_format.type, "json_object");
  assert.ok(stages.some(stage => stage.loopStage === "model_request"));
  if (factoryError) {
    assert.ok(posts.every(post => post.status === 404));
    const fallback = JSON.parse(posts[1].requestBody);
    const { response_format, ...withoutFormat } = request;
    assert.deepEqual(fallback, withoutFormat);
    assert.ok(posts.every(post => JSON.parse(post.responseBody).error?.type === "NotFoundError"));
    assert.equal(response.usage, undefined);
    assert.equal(errors.length, 1);
    assert.equal(warnings.length, 1);
    assert.ok(warnings[0].includes("classification fallback"));
    assert.equal(stages.some(stage => stage.loopStage === "model_response"), false);
  } else {
    assert.ok(response.usage?.total_tokens > 0);
    assert.equal(errors.length, 0);
    assert.equal(warnings.length, 0);
    assert.ok(stages.some(stage => stage.loopStage === "model_response"));
  }
  service.close(); service = undefined;
  const persistedFiles = await files(root);
  assert.equal(persistedFiles.some(path => /invocations\.jsonl$|\.pending$/.test(path)), false);
  console.log(JSON.stringify({ mode: factoryError ? "memory-factory-error" : factoryIndex ? "memory-factory-index" : bodyTimeout ? "memory-body-timeout" : "memory-classification",
    packageEntry, pipeline,
    heldObservation, providerPosts: posts.length, upstreamStatus: posts[0].status,
    request: { model: request.model, stream: request.stream, responseFormat: request.response_format },
    usage: response.usage, finishReasons: response.choices?.map(choice => choice.finish_reason),
    providerErrors: factoryError ? posts.map(post => JSON.parse(post.responseBody)) : undefined,
    classification: factoryIndex ? undefined : result,
    telemetryStages: stages.map(stage => ({ phase: stage.phase, loopStage: stage.loopStage, outcome: stage.outcome })),
    errors, warnings, persistedFiles,
    scope: factoryError
      ? "production factory installed package provider error and response-format fallback; indexed/no-pending does not establish accounting or successful classification; no retryable-error, cost, turn or recovery claim"
      : factoryIndex
      ? "production factory and installed package capture/flush no-store classification branch; no retrieval, stored memory creation, turn, cancellation, settlement or billed-cost claim"
      : "source-TS production service extractor method; real unmodified upstream response; no full index/retrieve/turn, cancellation, sink injection, settlement query or billed-cost claim" }, null, 2));
  }
  }
} finally {
  releaseBody();
  releaseMain();
  await operation?.catch(() => undefined);
  await abortOperation?.catch(() => undefined);
  await nextOperation?.catch(() => undefined);
  globalThis.fetch = originalFetch;
  sdk?.close();
  if (server) await server.close();
  if (local && !serviceClosed) { await local.dispose(); serviceClosed = true; }
  if (!serviceClosed) { if (memoryBundle) await memoryBundle.dispose(); else service?.close(); }
  if (previousStorageRoot === undefined) delete process.env.PILOTDECK_STORAGE_ROOT;
  else process.env.PILOTDECK_STORAGE_ROOT = previousStorageRoot;
  if (proxy) { proxy.closeAllConnections(); await new Promise(resolve => proxy.close(resolve)); }
  if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
    ssh.kill("SIGTERM");
    const timer = setTimeout(() => ssh.kill("SIGKILL"), 2000);
    try { await sshExit; } finally { clearTimeout(timer); }
  }
  await rm(root, { recursive: true, force: true });
}
