import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { WebSocketServer } from "ws";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import { createProjectId } from "../../src/pilot/paths.js";
import { ChainModel, textResponse } from "../sdk/E-phase2-chain-fixture.js";

const oldRoot = "/tmp/pilotdeck-M1-lantay-45838cf-source";
const consumer = "/tmp/pilotdeck-remediation-E-yfX8pO/consumer";
for (const direction of ["installed-sdk-to-selected-branch-gateway", "selected-branch-sdk-to-current-gateway"] as const) {
  test(direction, { timeout: 45000 }, async t => {
    const root = await realpath(await mkdtemp("/tmp/E-version-profile-"));
    const pilotHome = join(root, "home");
    const registration = join(pilotHome, "projects", createProjectId(root));
    await mkdir(registration, { recursive: true });
    await writeFile(join(registration, ".cwd"), root);
    const config = `schemaVersion: 1\nagent: { model: test/test, maxContextTokens: 32768, maxOutputTokens: 256 }\nrouter: { enabled: false }\ntelemetry: { enabled: false }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-fixture\n      models:\n        test:\n          capabilities: { supportsToolUse: true, maxContextTokens: 32768 }\n`;
    await writeFile(join(pilotHome, "pilotdeck.yaml"), config);
    await writeFile(join(root, "pilotdeck.yaml"), config);
    const model = new ChainModel(async function* () { yield* textResponse("Selected branch fixed response"); });
    const oldHost = direction === "installed-sdk-to-selected-branch-gateway";
    const host = oldHost ? await import(pathToFileURL(join(oldRoot, "src/cli/createLocalGateway.ts")).href) : { createLocalGateway };
    const connection = oldHost ? await import(pathToFileURL(join(oldRoot, "src/gateway/server/GatewayWsConnection.ts")).href) : { GatewayWsConnection };
    const local = host.createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
      __testModelFactory: () => model,
      sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
      env: { ...process.env, PILOT_HOME: pilotHome, PILOTDECK_TELEMETRY_DISABLED: "1" } });
    const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
    server.on("connection", socket => new connection.GatewayWsConnection({
      onMessage: (handler: (message: string) => void) => socket.on("message", data => handler(data.toString())),
      onClose: (handler: () => void) => socket.on("close", handler), sendText: (message: string) => socket.send(message),
      close: (code?: number, reason?: string) => socket.close(code, reason),
    }, { token: "fixture", serverVersion: oldHost ? "selected-45838cf" : "current", gateway: local.gateway }));
    await once(server, "listening");
    const address = server.address(); assert.ok(address && typeof address !== "string");
    await writeFile(join(consumer, "E-version-sdk.mjs"), 'export * from "@pilotdeck/sdk";\n');
    const sdk = await import(pathToFileURL(oldHost ? join(consumer, "E-version-sdk.mjs") : join(oldRoot, "packages/sdk/dist/index.js")).href);
    const client = sdk.createPilotDeckClient({ gatewayUrl: `ws://127.0.0.1:${address.port}`, authToken: "fixture", projectKey: root, cwd: root });
    t.after(async () => {
      await client.close();
      for (const socket of server.clients) socket.terminate();
      await new Promise<void>(resolve => server.close(() => resolve()));
      await local.dispose();
    });
    const session = await client.sessions.create({ projectKey: root });
    const run = client.runs.start({ sessionId: session.id, runId: "E-selected-branch-text", input: { type: "text", text: "Selected branch fixed question" },
      options: { tools: ["read_file"], maxTurns: 2 } });
    const events = [];
    for await (const event of run.events()) events.push(event);
    const result = await run.result();
    assert.equal(result.status, "completed");
    assert.equal(result.output, "Selected branch fixed response");
    assert.equal(model.requests.length, 1);
    const history = await client.sessions.messages(session.id);
    assert.ok(JSON.stringify(history).includes("Selected branch fixed question"));
    assert.ok(JSON.stringify(history).includes(result.output));
    assert.equal(events.filter((event: { type: string }) => event.type === "tool.started").length, 0);
    const queriesBefore = model.requests.length;
    await client.sessions.messages(session.id);
    assert.equal(model.requests.length, queriesBefore);
    await client.sessions.close(session.id);
    const artifact = { direction, branch: "standalone_alpha1_lantay", commit: "45838cf69f476edf8358617ab613698e0896fac5", root,
      result, events, history, requests: model.requests,
      boundary: "Real public SDK/WS/default Gateway/native text turn; fixed local model, zero tools; selected branch profile, not all APIs or a release matrix" };
    await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, `${direction}.json`), JSON.stringify(artifact, null, 2));
  });
}
