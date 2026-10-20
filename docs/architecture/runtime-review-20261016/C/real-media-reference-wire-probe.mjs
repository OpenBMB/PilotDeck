import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:net";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseModelConfig } from "../../../../src/model/config/parseModelConfig.ts";
import { createModelRuntime } from "../../../../src/model/ModelRuntime.ts";
import { finalizePreparedModelRequest } from "../../../../src/agent/loop/model/modelRequestAssembly.ts";
import { JsonlInvocationLogSink, invocationLogPath } from "../../../../src/storage/invocationStorage.ts";

const root = await mkdtemp(join(tmpdir(), "c-real-media-reference-"));
let ssh, sshExit;
const children = [];

function freeze(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

try {
  // A fixed 64x64 red bitmap, converted by the system encoder to a valid PNG.
  const bmp = Buffer.alloc(54 + 64 * 64 * 3);
  bmp.write("BM"); bmp.writeUInt32LE(bmp.length, 2); bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14); bmp.writeInt32LE(64, 18); bmp.writeInt32LE(64, 22);
  bmp.writeUInt16LE(1, 26); bmp.writeUInt16LE(24, 28); bmp.writeUInt32LE(64 * 64 * 3, 34);
  for (let offset = 54; offset < bmp.length; offset += 3) bmp[offset + 2] = 255;
  const bmpPath = join(root, "fixture.bmp"), pngPath = join(root, "fixture.png");
  await writeFile(bmpPath, bmp);
  await promisify(execFile)("/usr/bin/sips", ["-s", "format", "png", bmpPath, "--out", pngPath]);
  const png = await readFile(pngPath), payload = png.toString("base64");
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.equal(png.readUInt32BE(16), 64); assert.equal(png.readUInt32BE(20), 64);
  const mediaPath = join(root, "fixture.base64");
  await writeFile(mediaPath, payload);

  const reservation = createServer();
  await new Promise(resolve => reservation.listen(0, "127.0.0.1", resolve));
  const port = reservation.address().port;
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()));
  ssh = spawn("ssh", ["-o", "BatchMode=yes", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10",
    "-N", "-L", `127.0.0.1:${port}:127.0.0.1:8000`, "jinan40"], { stdio: ["ignore", "ignore", "pipe"] });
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
    if (ssh.exitCode !== null || ssh.signalCode !== null) throw Error(`SSH exited: ${sshError}`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, sshError);
  console.log(JSON.stringify({ start: { pid: process.pid, sshPid: ssh.pid, root, fixture: { width: 64, height: 64, bytes: png.length } } }));

  const cases = [];
  for (const protocol of ["openai", "openai-responses"]) {
    const sourceMessages = freeze([{ role: "user", content: [
      { type: "text", text: "What is the main color in this image? Answer with one color word." },
      { type: "media_reference", path: mediaPath, mediaType: "image", mimeType: "image/png",
        originalBytes: png.length, preview: "[C image fixture]", hasMore: true, detail: "low" },
    ] }]);
    const prepared = freeze({ messages: sourceMessages, systemPrompt: "Inspect the supplied image.", tools: undefined });
    const request = freeze({ provider: "audit", model: "Qwen3.5-27B", messages: sourceMessages, maxOutputTokens: 64 });
    const before = JSON.stringify({ request, prepared });
    const finalized = await finalizePreparedModelRequest({ request, prepared });
    assert.deepEqual(finalized.diagnostics, []);
    const image = finalized.request.messages[0].content[1];
    assert.deepEqual(image, { type: "image", source: "base64", data: payload, mimeType: "image/png", bytes: png.length, detail: "low" });
    assert.equal(JSON.stringify({ request, prepared }), before);
    const config = parseModelConfig({ providers: { audit: { protocol, url: base, apiKey: "not-used", timeoutMs: 45000,
      retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
      extraBody: { chat_template_kwargs: { enable_thinking: false },
        ...(protocol === "openai" ? { stream_options: { include_usage: true } } : {}) },
      models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true }, multimodal: { input: ["text", "image"] } } },
    } } });
    const wire = [], captures = [], writes = [], events = [];
    const runtime = createModelRuntime(config, { fetch: async (url, init) => {
      const response = await fetch(url, init);
      const item = { path: new URL(url).pathname, request: JSON.parse(init.body), status: response.status };
      wire.push(item);
      captures.push(response.clone().text().then(body => { item.response = body; }));
      return response;
    } });
    const sink = new JsonlInvocationLogSink({ root });
    let caught;
    try {
      for await (const event of runtime.stream(finalized.request, { invocation: {
        sink: { stage: record => sink.stage(record), append: record => { const promise = sink.append(record); writes.push(promise); return promise; } },
        context: { workspaceId: protocol, sessionId: "c-media", turnId: "turn", runId: "run",
          logicalCallId: `${protocol}:model:1`, caller: "agent" },
      } })) events.push(event);
    } catch (error) { caught = { name: error.name, code: error.code, message: error.message }; }
    await Promise.all(writes); await Promise.all(captures);
    console.log(JSON.stringify({ mediaCallStatus: { protocol, caught, wire: wire.map(item => ({ path: item.path, status: item.status })),
      eventTypes: [...new Set(events.map(event => event.type))] } }));
    const receiptPath = invocationLogPath({ root }, protocol, "c-media");
    const text = await readFile(receiptPath, "utf8"), receipts = text.trim().split("\n").filter(Boolean).map(JSON.parse);
    assert.equal(wire.length, 1); assert.equal(receipts.length, 1);
    const receipt = receipts[0], sent = wire[0];
    assert.deepEqual(JSON.parse(receipt.requestBody), sent.request);
    assert.equal(receipt.responseBody, sent.response);
    assert.equal(sent.path, protocol === "openai" ? "/v1/chat/completions" : "/v1/responses");
    const parts = protocol === "openai" ? sent.request.messages.flatMap(message => Array.isArray(message.content) ? message.content : [])
      : sent.request.input.flatMap(message => message.content ?? []);
    const images = parts.filter(part => part.type === (protocol === "openai" ? "image_url" : "input_image"));
    assert.equal(images.length, 1);
    assert.equal(protocol === "openai" ? images[0].image_url.url : images[0].image_url, `data:image/png;base64,${payload}`);
    assert.equal(protocol === "openai" ? images[0].image_url.detail : images[0].detail, "low");
    assert.equal(JSON.stringify(sent.request).includes(mediaPath), false);
    assert.equal(JSON.stringify(sent.request).includes("[C image fixture]"), false);
    assert.equal(JSON.stringify({ request, prepared }), before);
    const frames = sent.response.split(/\r?\n/).filter(line => line.startsWith("data:") && line.slice(5).trim() !== "[DONE]")
      .map(line => JSON.parse(line.slice(5).trim()));
    const usages = frames.map(frame => protocol === "openai" ? frame.usage : frame.response?.usage).filter(Boolean);
    const normalized = events.filter(event => event.type === "usage").map(event => event.usage);
    const observation = { protocol, status: sent.status, caught, eventTypes: [...new Set(events.map(event => event.type))],
      rawUsages: usages, normalizedUsages: normalized,
      text: events.filter(event => event.type === "text_delta").map(event => event.text ?? event.delta ?? "").join(""),
      receipt: { requestLogId: receipt.requestLogId, requestId: receipt.requestId, logicalCallId: receipt.logicalCallId,
        outcome: receipt.outcome, responseComplete: receipt.responseComplete,
        accountingKeys: Object.keys(receipt).filter(key => /usage|cost|settle/i.test(key)) },
      sourceUnchanged: true, materializationDiagnostics: finalized.diagnostics, pngBytes: png.length,
      requestMappingExact: true, rawResponseExact: true };
    console.log(JSON.stringify({ mediaObservation: observation }, null, 2));
    assert.equal(caught, undefined); assert.equal(sent.status, 200);
    assert.equal(receipt.outcome, "success"); assert.equal(receipt.responseComplete, true);
    assert.equal(events.some(event => event.type === "error"), false);
    const raw = usages.at(-1);
    assert.ok(raw?.total_tokens > 0); assert.equal(normalized.length, 1);
    assert.equal(normalized[0].inputTokens, protocol === "openai" ? raw.prompt_tokens : raw.input_tokens);
    assert.equal(normalized[0].outputTokens, protocol === "openai" ? raw.completion_tokens : raw.output_tokens);
    assert.equal(normalized[0].totalTokens, raw.total_tokens);
    const readerSource = `
      import {readFile} from "node:fs/promises";
      const path=process.argv[1],before=await readFile(path,"utf8"),record=JSON.parse(before.trim());
      console.log(JSON.stringify({pid:process.pid,record,fileUnchanged:before===await readFile(path,"utf8")}));
    `;
    const child = spawn(process.execPath, ["--input-type=module", "-e", readerSource, receiptPath], { stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    const exited = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", (code, signal) => resolve({ code, signal })); });
    let output = "", error = "";
    child.stdout.on("data", chunk => { output += String(chunk); }); child.stderr.on("data", chunk => { error += String(chunk); });
    const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
    let status; try { status = await exited; } finally { clearTimeout(timer); }
    assert.deepEqual(status, { code: 0, signal: null }, error);
    const cold = JSON.parse(output);
    assert.deepEqual(cold.record, receipt); assert.equal(cold.fileUnchanged, true);
    assert.equal(await readFile(receiptPath, "utf8"), text);
    cases.push({ ...observation, cold: { pid: cold.pid, fileUnchanged: true, receiptExact: true } });
  }
  console.log(JSON.stringify({ mediaCases: cases, scope: "fixed image fixture; production canonical assembly and ModelRuntime; no ContextStore/M11 owner, Router settlement, Gateway, SDK, ACP, crash, or deployment" }, null, 2));
} finally {
  for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  await Promise.all(children.map(child => child.exitCode !== null || child.signalCode !== null ? Promise.resolve()
    : new Promise(resolve => child.once("close", resolve))));
  if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
    ssh.kill("SIGTERM");
    const timer = setTimeout(() => ssh.kill("SIGKILL"), 2000);
    try { await sshExit; } finally { clearTimeout(timer); }
  }
  await rm(root, { recursive: true, force: true });
}
