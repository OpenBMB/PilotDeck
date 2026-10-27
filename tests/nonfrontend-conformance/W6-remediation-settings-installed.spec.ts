import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "yaml";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";

test("installed SDK settings preserves concurrent independent fields and original host BUSY with retry guidance", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "installed-settings-"));
  const path = join(root, "pilotdeck.yaml");
  await writeFile(path, "schemaVersion: 1\nagent: { model: local/test }\ntelemetry: { enabled: false }\nmodel:\n  providers:\n    local:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-fixture\n      models: { test: {} }\n");
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { ...process.env, PILOT_HOME: root } });
  const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "w6-settings" });
  const sdk = await import(pathToFileURL(join(process.env.W6_ARTIFACT_ROOT!, "current-consumer/node_modules/@pilotdeck/sdk/dist/index.js")).href);
  const client = sdk.createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root, cwd: root });
  try {
    await Promise.all([
      client.settings.update({ agent: { maxContextTokens: 12000 } }),
      client.settings.update({ extension: { includeHookEvents: true } }),
    ]);
    const saved = parse(await readFile(path, "utf8"));
    assert.equal(saved.agent.maxContextTokens, 12000);
    assert.equal(saved.extension.includeHookEvents, true);
    const resolved = await client.settings.resolve();
    assert.ok(resolved.version >= 1);
    assert.ok(Array.isArray(resolved.sources));
    const before = await readFile(path, "utf8");
    await writeFile(path + ".settings.lock", "owned by W6 controlled fixture");
    const blocked = { source: "localSettings" as const, settings: { agent: { maxOutputTokens: 2000 } } };
    await assert.rejects(local.gateway.updateSettings!(blocked), error =>
      (error as { code?: string }).code === "LOCAL_SETTINGS_BUSY" && /Retry after the owner finishes/.test((error as Error).message));
    await assert.rejects(client.settings.update(blocked.settings), (error: { code: string; message: string }) =>
      error.code === "local_settings_busy" && /Retry after the owner finishes/.test(error.message));
    assert.equal(await readFile(path, "utf8"), before);
    await rm(path + ".settings.lock");
    await client.settings.update(blocked.settings);
    assert.equal(parse(await readFile(path, "utf8")).agent.maxOutputTokens, 2000);
  } finally { client.close(); await server.close(); await local.dispose(); await rm(root, { recursive: true, force: true }); }
});
