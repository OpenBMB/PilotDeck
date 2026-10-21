import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { WebSocketServer } from "ws";
import * as sourceSdk from "../../packages/sdk/src/index.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import { createModelRuntime } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createProjectId } from "../../src/pilot/paths.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

test("C remediation public SDK multimodal reaches native request and durable input with explicit reference boundaries",
  { timeout: 30_000 }, async t => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "C-remediation-media-")));
    const pilotHome = join(root, "pilot-home");
    const registration = join(pilotHome, "projects", createProjectId(root));
    await mkdir(registration, { recursive: true });
    await writeFile(join(registration, ".cwd"), root);
    const pdf = join(root, "source.pdf"), audio = join(root, "source.wav");
    await writeFile(pdf, "%PDF-1.7 fixture");
    await writeFile(audio, "RIFF fixture");
    const image = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=";
    const bodies: Record<string, unknown>[] = [];
    const modelConfig = parseModelConfig({ providers: { p: { protocol: "openai", url: "https://example.invalid/v1",
      apiKey: "local-fixture", retry: { requestMaxRetries: 0, streamMaxRetries: 0 }, models: { m: {
        capabilities: { supportsStreaming: true, supportsToolUse: true }, multimodal: { input: ["text", "image"] },
      } } } } });
    const model = createModelRuntime(modelConfig, { fetch: async (_url, init) => {
      assert.ok(bodies.length < 2, "No extra provider/count/auxiliary request");
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "Media received." }, finish_reason: "stop" }],
        usage: { prompt_tokens: 12, completion_tokens: 2, total_tokens: 14 } })}\n\ndata: [DONE]\n\n`,
      { headers: { "content-type": "text/event-stream" } });
    } });
    const config = ["schemaVersion: 1", "agent: { model: p/m, maxContextTokens: 32768, maxOutputTokens: 256 }",
      "router:", "  enabled: true", "  tokenSaver: { enabled: false }", "  autoOrchestrate: { enabled: false }",
      "  zeroUsageRetry: { enabled: false }", `  stats: { enabled: true, filePath: ${JSON.stringify(join(root, "stats.json"))} }`,
      "extension:", "  builtinPluginsEnabled: { funasr: false }", "model:", "  providers:", "    p:",
      "      protocol: openai", "      url: https://example.invalid/v1", "      apiKey: local-fixture", "      models:",
      "        m:", "          capabilities: { supportsStreaming: true, supportsToolUse: true }",
      "          multimodal: { input: [text, image] }", ""].join("\n");
    await writeFile(join(root, "pilotdeck.yaml"), config);
    await writeFile(join(pilotHome, "pilotdeck.yaml"), config);
    const local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
      permissionMode: "bypassPermissions", __testModelFactory: () => model,
      sessionTitleProviderFactory: () => ({ providerId: "fixture-null", generate: async () => null }),
      env: { ...process.env, PILOT_HOME: pilotHome, PILOTDECK_TELEMETRY_DISABLED: "1" },
    });
    const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
    server.on("connection", socket => new GatewayWsConnection({
      onMessage: handler => socket.on("message", data => handler(data.toString())), onClose: handler => socket.on("close", handler),
      sendText: text => socket.send(text), close: (code, reason) => socket.close(code, reason),
    }, { token: "C-media", serverVersion: "C-remediation", gateway: local.gateway }));
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const installedRoot = process.env.C_REMEDIATION_SDK_ROOT;
    const loader = installedRoot ? join(installedRoot, "C-media-import.mjs") : undefined;
    if (loader) await writeFile(loader, 'export * from "@pilotdeck/sdk";\n');
    const sdk: typeof sourceSdk = installedRoot
      ? await import(pathToFileURL(loader!).href)
      : sourceSdk;
    const client = sdk.createPilotDeckClient({ gatewayUrl: `ws://127.0.0.1:${address.port}`, authToken: "C-media", projectKey: root, cwd: root });
    t.after(async () => {
      await client.close();
      for (const socket of server.clients) socket.terminate();
      await new Promise<void>(resolve => server.close(() => resolve()));
      await local.dispose();
    });
    const session = await client.sessions.create({ projectKey: root });
    const first = client.runs.start({ sessionId: session.id, input: { type: "text", text: "Inspect the supplied media." }, attachments: [
      { type: "text", content: "C inline text" },
      { type: "image", content: image, mimeType: "image/png" },
      { type: "file", path: pdf, name: "source.pdf", mimeType: "application/pdf", metadata: { channelKey: "api_server" } },
      { type: "file", path: audio, name: "source.wav", mimeType: "audio/wav", metadata: { channelKey: "api_server" } },
    ] });
    for await (const event of first.events()) assert.notEqual(event.type, "run.error");
    assert.equal((await first.result()).status, "completed");
    assert.equal(bodies.length, 1);
    const sent = JSON.stringify(bodies[0]);
    assert.ok(sent.includes(`data:image/png;base64,${image}`));
    assert.ok(sent.includes("C inline text"));
    assert.ok(sent.includes("source.pdf"));
    assert.ok(sent.includes("transcribe_audio"));
    assert.ok(!sent.includes(Buffer.from("%PDF-1.7 fixture").toString("base64")));
    assert.ok(!sent.includes(Buffer.from("RIFF fixture").toString("base64")));
    const second = client.runs.start({ sessionId: session.id, input: { type: "text", text: "Second input without new attachments." } });
    for await (const _event of second.events()) {}
    assert.equal((await second.result()).status, "completed");
    assert.equal(bodies.length, 2);
    const saved = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome, sessionId: session.id });
    const inputs = saved.entries.filter(entry => entry.type === "accepted_input");
    assert.equal(inputs.length, 2);
    assert.ok(JSON.stringify(inputs[0]).includes(image));
    assert.ok(!JSON.stringify(inputs[1]).includes(image));
    assert.ok(JSON.stringify(inputs[1]).includes("Second input without new attachments."));
    const artifact = join(root, "acceptance.json");
    await writeFile(artifact, JSON.stringify({ sdk: installedRoot ?? "workspace public source", sends: bodies.length,
      bodies, inputs, boundary: "Inline image/text arrive at native HTTP request; PDF/audio remain registered tool references, no media reasoning or live provider" }, null, 2));
    t.diagnostic(`artifact: ${artifact}`);
  });
