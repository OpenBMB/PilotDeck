import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:net";
import { createServer as createHttpServer, request as httpRequest } from "node:http";
import { mkdtemp, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { JsonlInvocationLogSink } from "../../../../src/storage/invocationStorage.ts";
import { getPilotProjectChatDir } from "../../../../src/pilot/paths.ts";
import { sanitizeSessionIdForPath } from "../../../../src/session/storage/ProjectSessionStorage.ts";

const root = await mkdtemp(join(tmpdir(), "c-real-gateway-image-"));
const priorHome = process.env.PILOT_HOME;
process.env.PILOT_HOME = root;
let ssh, sshExit, proxy, local, server, client, reader, replacement;
const posts = [], writes = [], events = [];
const sessionKey = "web:c-real-inline-image", runId = "c-real-inline-image";
const completedReplay = process.argv.includes("--completed-replay");
const gatewayReopen = process.argv.includes("--gateway-reopen");
assert.ok(!gatewayReopen || completedReplay, "Gateway reopen requires --completed-replay");
assert.ok(process.argv.slice(2).every(arg => ["--completed-replay", "--gateway-reopen"].includes(arg)));
try {
  const bmp = Buffer.alloc(54 + 64 * 64 * 3);
  bmp.write("BM"); bmp.writeUInt32LE(bmp.length, 2); bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14); bmp.writeInt32LE(64, 18); bmp.writeInt32LE(64, 22);
  bmp.writeUInt16LE(1, 26); bmp.writeUInt16LE(24, 28); bmp.writeUInt32LE(64 * 64 * 3, 34);
  for (let offset = 54; offset < bmp.length; offset += 3) bmp[offset + 2] = 255;
  await writeFile(join(root, "fixture.bmp"), bmp);
  await promisify(execFile)("/usr/bin/sips", ["-s", "format", "png", join(root, "fixture.bmp"), "--out", join(root, "fixture.png")]);
  const png = await readFile(join(root, "fixture.png")), payload = png.toString("base64");
  assert.equal(png.readUInt32BE(16), 64); assert.equal(png.readUInt32BE(20), 64);
  const reservation = createServer();
  await new Promise(resolve => reservation.listen(0, "127.0.0.1", resolve));
  const port = reservation.address().port;
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()));
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-N", "-L",
    `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
  sshExit = new Promise(resolve => { ssh.once("error", error => resolve({ error: error.message })); ssh.once("close", (code, signal) => resolve({ code, signal })); });
  let sshError = ""; ssh.stderr.on("data", chunk => { sshError += String(chunk); });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(`${base}/v1/models`, { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break; } } catch {}
    if (ssh.exitCode !== null || ssh.signalCode !== null) throw Error(sshError);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, sshError);
  proxy = createHttpServer((request, response) => {
    const item = { path: request.url, body: "", response: "" };
    if (request.method === "POST") posts.push(item);
    request.on("data", chunk => { item.body += String(chunk); });
    const upstream = httpRequest(new URL(request.url, base), { method: request.method, headers: request.headers }, incoming => {
      item.status = incoming.statusCode; response.writeHead(incoming.statusCode, incoming.headers);
      incoming.on("data", chunk => { item.response += String(chunk); }); incoming.pipe(response);
    });
    upstream.on("error", () => response.destroy()); request.on("aborted", () => upstream.destroy()); request.pipe(upstream);
  });
  await new Promise(resolve => proxy.listen(0, "127.0.0.1", resolve));
  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1", "agent:", "  model: audit/Qwen3.5-27B", "  maxContextTokens: 131072", "  maxOutputTokens: 128",
    "router:", "  enabled: true", "  tokenSaver:", "    enabled: false", "  autoOrchestrate:", "    enabled: false",
    "  stats:", "    enabled: true", "model:", "  providers:", "    audit:", "      protocol: openai",
    `      url: http://127.0.0.1:${proxy.address().port}/v1`, "      apiKey: not-used", "      timeoutMs: 45000",
    "      retry:", "        requestMaxRetries: 0", "        streamMaxRetries: 0", "      extraBody:",
    "        stream_options:", "          include_usage: true", "        chat_template_kwargs:", "          enable_thinking: false",
    "      models:", "        Qwen3.5-27B:", "          multimodal:", "            input: [text, image]",
    "          capabilities:", "            supportsStreaming: true", "            supportsToolUse: true",
    "            maxContextTokens: 131072", "            maxOutputTokens: 8192", "",
  ].join("\n"));
  const invocationRoot = join(root, "invocations"), sink = new JsonlInvocationLogSink({ root: invocationRoot });
  local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { ...process.env, PILOTDECK_STORAGE_ROOT: invocationRoot },
    interactionProfile: "interactive", sessionTitleProviderFactory: () => ({ providerId: "c-no-title", generate: async () => null }),
    invocationLogSink: { stage: record => sink.stage(record), append: record => { const promise = sink.append(record); writes.push(promise); return promise; } },
  });
  server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "c-inline-image" });
  client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
  await client.connect();
  const gateway = new RemoteGateway(client), scope = { sessionKey, runId, projectKey: root };
  const attachment = { type: "image", name: "fixture.png", mimeType: "image/png", content: payload,
    ...(completedReplay ? {} : { bytes: png.length }) };
  const attachmentBefore = JSON.stringify(attachment);
  console.log(JSON.stringify({ start: { pid: process.pid, sshPid: ssh.pid, root, bytes: png.length } }));
  const turnInput = { ...scope, channelKey: "web", message: "What is the main color in this attached image? Answer with one color word. Do not use tools.",
    attachments: [attachment], allowedTools: ["read_file"], canPrompt: false, mode: "default", basePermissionMode: "default",
    sdkSessionConfig: { promptSuggestions: false } };
  for await (const event of gateway.submitTurn(turnInput)) events.push(event);
  await Promise.all(writes);
  const run = await gateway.runGet(scope), usage = await gateway.usageSnapshot(scope), models = await gateway.modelUsageSnapshot(scope);
  const paths = [];
  async function visit(dir) { for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name); if (entry.isDirectory()) await visit(path); else if (entry.name === "invocations.jsonl") paths.push(path);
  } }
  await visit(invocationRoot);
  const receipts = (await Promise.all(paths.map(path => readFile(path, "utf8")))).flatMap(text => text.trim().split("\n").filter(Boolean).map(JSON.parse));
  const runSummary = { state: run?.state, revision: run?.revision, lastSeq: run?.lastSeq,
    result: run?.result && { type: run.result.type, finishReason: run.result.finishReason, usage: run.result.usage } };
  console.log(JSON.stringify({ callStatus: { eventTypes: [...new Set(events.map(event => event.type))], run: runSummary, posts: posts.map(item => ({ path: item.path, status: item.status })), receiptCount: receipts.length } }, null, 2));
  assert.equal(posts.length, 1); assert.equal(receipts.length, 1); assert.equal(posts[0].status, 200);
  const receipt = receipts[0];
  assert.deepEqual(JSON.parse(receipt.requestBody), JSON.parse(posts[0].body)); assert.equal(receipt.responseBody, posts[0].response);
  const imageParts = JSON.parse(posts[0].body).messages.flatMap(message => Array.isArray(message.content) ? message.content : []).filter(part => part.type === "image_url");
  assert.equal(imageParts.length, 1); assert.equal(imageParts[0].image_url.url, `data:image/png;base64,${payload}`);
  assert.equal(JSON.stringify(attachment), attachmentBefore);
  const wireUsage = posts[0].response.split(/\r?\n/).filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
    .map(line => JSON.parse(line.slice(5).trim())).find(frame => frame.usage)?.usage;
  assert.ok(wireUsage?.total_tokens > 0);
  assert.equal(run.state, "completed"); assert.equal(run.result.usage.totalTokens, wireUsage.total_tokens);
  assert.equal(usage.aggregate.totalInputTokens, wireUsage.prompt_tokens); assert.equal(usage.aggregate.totalOutputTokens, wireUsage.completion_tokens);
  assert.equal(models.models[0].totalTokens, wireUsage.total_tokens);
  const statsText = await readFile(join(root, "router", "stats.jsonl"), "utf8"), stats = statsText.trim().split("\n").map(JSON.parse);
  assert.equal(stats.length, 1); assert.equal(stats[0].usage.totalTokens, wireUsage.total_tokens);
  const transcriptPath = join(getPilotProjectChatDir(root, root), `${sanitizeSessionIdForPath(sessionKey)}.jsonl`);
  const source = `
    import {readFile} from "node:fs/promises";
    import {readTranscript} from "./src/session/transcript/TranscriptReader.ts";
    import {replayTranscriptEntries} from "./src/session/transcript/TranscriptReplay.ts";
    import {SessionAgentLoopOperationLedger} from "./src/agent/modules/transport/sessionOperationLedger.ts";
    const path=process.argv[1],before=await readFile(path,"utf8"),history=await readTranscript(path),replay=replayTranscriptEntries(history.entries);
    const started=history.entries.find(entry=>entry.type==="agent_loop_operation_started");let writes=0;
    const ledger=new SessionAgentLoopOperationLedger({sessionId:started.sessionId,restoredEntries:history.entries,transcript:{recordSessionEvent(){writes++;throw Error("read-only");}}});
    const recovery=await ledger.recover(started);
    const media=[];
    async function visit(value,path){
      if(!value||typeof value!=="object")return;
      if(value.type==="image"||value.type==="media_reference"){
        let data=value.data;if(value.type==="media_reference")data=await readFile(value.path,"utf8");
        media.push({location:path,type:value.type,mediaType:value.mediaType,mimeType:value.mimeType,bytes:value.bytes??value.originalBytes,data});return;
      }
      for(const[key,item]of Object.entries(value))await visit(item,path+"."+key);
    }
    await visit(history.entries,"entries");
    console.log(JSON.stringify({pid:process.pid,entries:history.entries.length,diagnostics:history.diagnostics,replayDiagnostics:replay.diagnostics,
      replayUsage:replay.usage,results:history.entries.filter(entry=>entry.type==="turn_result").map(entry=>({type:entry.result.type,usage:entry.result.usage})),
      recovery:{state:recovery?.state,outcome:recovery?.resolution?.outcome,usage:recovery?.resolution?.result?.usage},media,writes,fileUnchanged:before===await readFile(path,"utf8")}));
  `;
  reader = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source, transcriptPath], { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
  const exited = new Promise((resolve, reject) => { reader.once("error", reject); reader.once("close", (code, signal) => resolve({ code, signal })); });
  let output = "", error = ""; reader.stdout.on("data", chunk => { output += String(chunk); }); reader.stderr.on("data", chunk => { error += String(chunk); });
  const timer = setTimeout(() => reader.kill("SIGKILL"), 30000);
  let status; try { status = await exited; } finally { clearTimeout(timer); }
  assert.deepEqual(status, { code: 0, signal: null }, error);
  const cold = JSON.parse(output);
  assert.equal(cold.fileUnchanged, true); assert.equal(cold.writes, 0); assert.equal(cold.replayUsage.totalTokens, wireUsage.total_tokens);
  assert.equal(cold.recovery.state, "terminal"); assert.equal(cold.recovery.usage.totalTokens, wireUsage.total_tokens);
  console.log(JSON.stringify({ coldMediaShape: { pid: cold.pid, entries: cold.entries, media: cold.media.map(item => ({ ...item, data: "[omitted]" })) } }, null, 2));
  assert.ok(cold.media.length > 0); assert.ok(cold.media.every(item => item.data === payload));
  assert.equal(await readFile(join(root, "router", "stats.jsonl"), "utf8"), statsText);
  let replayObservation;
  if (completedReplay) {
    const durable = await gateway.runEvents(scope), transcriptText = await readFile(transcriptPath, "utf8");
    const receiptTexts = await Promise.all(paths.map(path => readFile(path, "utf8")));
    const beforeWrites = writes.length;
    const duplicate = [], reordered = [], conflict = [];
    for await (const event of gateway.submitTurn(structuredClone(turnInput))) duplicate.push(event);
    const reorderedAttachment = Object.fromEntries(Object.entries(attachment).reverse());
    for await (const event of gateway.submitTurn({ ...turnInput, attachments: [reorderedAttachment] })) reordered.push(event);
    assert.deepEqual(duplicate, durable.events.map(item => item.event));
    assert.deepEqual(reordered, duplicate);
    const blueBmp = Buffer.from(bmp);
    for (let offset = 54; offset < blueBmp.length; offset += 3) { blueBmp[offset] = 255; blueBmp[offset + 2] = 0; }
    await writeFile(join(root, "blue.bmp"), blueBmp);
    await promisify(execFile)("/usr/bin/sips", ["-s", "format", "png", join(root, "blue.bmp"), "--out", join(root, "blue.png")]);
    const blue = await readFile(join(root, "blue.png"));
    assert.notEqual(blue.toString("base64"), payload);
    const changedAttachment = { ...attachment, content: blue.toString("base64") };
    for await (const event of gateway.submitTurn({ ...turnInput, attachments: [changedAttachment] })) conflict.push(event);
    assert.equal(conflict.length, 1); assert.equal(conflict[0].type, "error"); assert.equal(conflict[0].code, "conflict");
    assert.equal(posts.length, 1); assert.equal(writes.length, beforeWrites);
    assert.deepEqual(await gateway.runGet(scope), run);
    assert.deepEqual(await gateway.runEvents(scope), durable);
    assert.deepEqual(await gateway.usageSnapshot(scope), usage);
    assert.deepEqual(await gateway.modelUsageSnapshot(scope), models);
    assert.equal(await readFile(transcriptPath, "utf8"), transcriptText);
    assert.equal(await readFile(join(root, "router", "stats.jsonl"), "utf8"), statsText);
    assert.deepEqual(await Promise.all(paths.map(path => readFile(path, "utf8"))), receiptTexts);
    replayObservation = { duplicateEvents: duplicate.length, reorderedEvents: reordered.length, durableEvents: durable.events.length,
      changedField: "attachments[0].content", sameImageDimensions: [64, 64], originalImageBytes: png.length,
      changedImageBytes: blue.length, declaredBytesOmitted: true,
      conflict, addedProviderPosts: 0, addedReceiptWrites: 0, runAndEventsUnchanged: true,
      transcriptStatsReceiptsUnchanged: true, publicUsageUnchanged: true,
      scope: "same live Gateway and WS; no replacement, crash, SDK Query, owner reconciliation or old settlement recovery" };
    console.log(JSON.stringify({ imageCompletedReplay: replayObservation }, null, 2));
    if (gatewayReopen) {
      client.close(); await server.close(); server = undefined;
      await local.dispose(); local = undefined;
      const reopenSource = `
        import assert from "node:assert/strict";
        import {readFile} from "node:fs/promises";
        import {createLocalGateway} from "./src/cli/createLocalGateway.ts";
        import {startGatewayServer} from "./src/gateway/server/GatewayServer.ts";
        import {GatewayWsClient} from "./src/gateway/client/GatewayWsClient.ts";
        import {RemoteGateway} from "./src/gateway/client/RemoteGateway.ts";
        const [root,inputPath,bluePath]=process.argv.slice(1),input=JSON.parse(await readFile(inputPath,"utf8"));
        const scope={sessionKey:input.sessionKey,runId:input.runId,projectKey:root};
        let fetchCalls=0,stageCalls=0,appendCalls=0,titleCalls=0;
        globalThis.fetch=async()=>{fetchCalls++;throw Error("Reopened image Gateway must not send");};
        const local=createLocalGateway({projectRoot:root,pilotHome:root,env:{...process.env,PILOTDECK_STORAGE_ROOT:root+"/invocations"},
          invocationLogSink:{stage(){stageCalls++;throw Error("Unexpected stage");},append(){appendCalls++;throw Error("Unexpected append");}},
          sessionTitleProviderFactory:()=>({providerId:"c-no-title",generate:async()=>{titleCalls++;return null;}})});
        const server=await startGatewayServer({gateway:local.gateway,port:0,token:"c-image-reopen"});
        const client=new GatewayWsClient({url:server.wsUrl,token:server.token,clientName:"web"});
        try{
          await client.connect();const gateway=new RemoteGateway(client);
          const run=await gateway.runGet(scope),events=await gateway.runEvents(scope);
          const usage=await gateway.usageSnapshot(scope),models=await gateway.modelUsageSnapshot(scope);
          const duplicate=[],conflict=[];
          for await(const event of gateway.submitTurn(input))duplicate.push(event);
          for await(const event of gateway.submitTurn({...input,attachments:[{...input.attachments[0],content:(await readFile(bluePath)).toString("base64")}]}))conflict.push(event);
          assert.deepEqual(duplicate,events.events.map(item=>item.event));
          assert.equal(conflict.length,1);assert.equal(conflict[0].code,"conflict");
          assert.deepEqual(await gateway.runGet(scope),run);assert.deepEqual(await gateway.runEvents(scope),events);
          assert.deepEqual(await gateway.usageSnapshot(scope),usage);assert.deepEqual(await gateway.modelUsageSnapshot(scope),models);
          assert.equal(fetchCalls,0);assert.equal(stageCalls,0);assert.equal(appendCalls,0);assert.equal(titleCalls,0);
          console.log(JSON.stringify({pid:process.pid,run,events,usage,models,replayEvents:duplicate.length,conflictCode:conflict[0].code,
            fetchCalls,stageCalls,appendCalls,titleCalls}));
        }finally{client.close();await server.close();await local.dispose();}
      `;
      const inputPath = join(root, "reopen-input.json");
      await writeFile(inputPath, JSON.stringify(turnInput));
      replacement = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", reopenSource, root, inputPath, join(root, "blue.png")],
        { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
      const reopenedExit = new Promise((resolve, reject) => { replacement.once("error", reject); replacement.once("close", (code, signal) => resolve({ code, signal })); });
      let reopenedOutput = "", reopenedError = "";
      replacement.stdout.on("data", chunk => { reopenedOutput += String(chunk); }); replacement.stderr.on("data", chunk => { reopenedError += String(chunk); });
      const reopenedTimer = setTimeout(() => replacement.kill("SIGKILL"), 45000);
      let reopenedStatus; try { reopenedStatus = await reopenedExit; } finally { clearTimeout(reopenedTimer); }
      assert.deepEqual(reopenedStatus, { code: 0, signal: null }, reopenedError);
      const reopened = JSON.parse(reopenedOutput);
      assert.deepEqual(reopened.run, run); assert.deepEqual(reopened.events, durable);
      assert.deepEqual(reopened.usage, usage); assert.deepEqual(reopened.models, models);
      assert.equal(posts.length, 1); assert.equal(writes.length, beforeWrites);
      assert.equal(await readFile(transcriptPath, "utf8"), transcriptText);
      assert.equal(await readFile(join(root, "router", "stats.jsonl"), "utf8"), statsText);
      assert.deepEqual(await Promise.all(paths.map(path => readFile(path, "utf8"))), receiptTexts);
      replayObservation.reopened = { pid: reopened.pid, replayEvents: reopened.replayEvents, conflictCode: reopened.conflictCode,
        fetchCalls: reopened.fetchCalls, stageCalls: reopened.stageCalls, appendCalls: reopened.appendCalls, titleCalls: reopened.titleCalls,
        runEventsUsageModelsExact: true, transcriptStatsReceiptsUnchanged: true, addedProviderPosts: 0,
        scope: "independent Gateway after normal disposal; not crash or old ModelInvoker settlement recovery" };
      console.log(JSON.stringify({ imageGatewayReopened: replayObservation.reopened }, null, 2));
    }
  }
  console.log(JSON.stringify({ imageGatewayObservation: { wireUsage, run: runSummary, usage, models,
    receipt: { requestLogId: receipt.requestLogId, requestId: receipt.requestId, logicalCallId: receipt.logicalCallId,
      outcome: receipt.outcome, responseComplete: receipt.responseComplete, accountingKeys: Object.keys(receipt).filter(key => /usage|cost|settle/i.test(key)) },
    stats, cold: { ...cold, media: cold.media.map(image => ({ ...image, data: "[exact fixture payload verified]" })) },
    attachmentUnchanged: true, imagePayloadExact: true, providerPosts: posts.length, replayObservation,
    assistant: events.filter(event => /assistant|text_delta/.test(event.type)),
    scope: "inline image WS Gateway/native default stdio/Router/transcript; no upload lifecycle, SDK Query, ACP, crash, old ModelInvoker settlement or deployment" } }, null, 2));
} finally {
  if (replacement && replacement.exitCode === null && replacement.signalCode === null) { replacement.kill("SIGKILL"); await new Promise(resolve => replacement.once("close", resolve)); }
  if (reader && reader.exitCode === null && reader.signalCode === null) { reader.kill("SIGKILL"); await new Promise(resolve => reader.once("close", resolve)); }
  client?.close();
  if (server) await server.close();
  if (local) await local.dispose();
  if (proxy) { proxy.closeAllConnections(); await new Promise(resolve => proxy.close(resolve)); }
  if (ssh && ssh.exitCode === null && ssh.signalCode === null) { ssh.kill("SIGTERM"); const timer = setTimeout(() => ssh.kill("SIGKILL"), 2000); try { await sshExit; } finally { clearTimeout(timer); } }
  await rm(root, { recursive: true, force: true });
  if (priorHome === undefined) delete process.env.PILOT_HOME; else process.env.PILOT_HOME = priorHome;
}
