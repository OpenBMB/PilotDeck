import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";

test("installed SDK eight native skill methods preserve original files and share authorized operation query after restart", { timeout: 30000 }, async () => {
  const consumer = process.env.E_F234_CONSUMER; assert.ok(consumer);
  const api = await import(pathToFileURL(join(consumer, "node_modules/@pilotdeck/sdk/dist/index.js")).href);
  const root = await mkdtemp(join(tmpdir(), "E-installed-skills-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\ntelemetry: { enabled: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: unused\n      models: { test: {} }\n");
  const open = async () => {
    const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root }, sessionTitleProviderFactory: () => ({ providerId: "none", generate: async () => null }) });
    await local.ready;
    const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "local-skill" });
    const sdk = api.createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
    const transport = new api.GatewayTransport({ url: server.wsUrl, token: server.token });
    return { sdk, entities: api.experimentalEntities(transport), close: async () => { await sdk.close(); transport.close(); await server.close(); await local.dispose(); } };
  };
  let host: Awaited<ReturnType<typeof open>> | undefined;
  try {
    host = await open();
    const address = { scope: "user", projectKey: root, slug: "original-skill" };
    const created = await host.sdk.skills.create({ ...address, name: "original-skill", description: "Native acceptance", body: "original content" }); assert.equal(created.ok, true);
    assert.ok((await host.sdk.skills.list({ projectKey: root, scope: "user", query: address.slug })).some((skill: any) => skill.slug === address.slug));
    assert.match(JSON.stringify(await host.sdk.skills.read(address)), /original content/);
    const content = "---\nname: original-skill\ndescription: Native acceptance\n---\nupdated content\n";
    await host.sdk.skills.write({ ...address, content });
    const path = join(root, "skills/original-skill/SKILL.md"); assert.equal(await readFile(path, "utf8"), content);
    const imported = join(root, "import-parent/source-skill"); await mkdir(imported, { recursive: true });
    await writeFile(join(imported, "SKILL.md"), "---\nname: source-skill\ndescription: Imported acceptance\n---\nimported body\n");
    const valid = await host.sdk.skills.validate({ sourcePath: imported }); assert.ok(valid);
    const scan = await host.sdk.skills.scan({ parentPath: join(root, "import-parent") }); assert.match(JSON.stringify(scan), /source-skill/);
    assert.equal((await host.sdk.skills.import({ sourcePath: imported, scope: "user", projectKey: root, slug: "copied-skill", mode: "copy" })).ok, true);
    assert.match(JSON.stringify(await host.sdk.skills.read({ ...address, slug: "copied-skill" })), /imported body/);
    await assert.rejects(host.sdk.skills.create({ ...address, scope: "builtin", slug: "must-not-write" }));
    const query = { projectId: root, sessionId: "$project", entityType: "skill", sourceId: "runtime-live" };
    const page = await host.entities.query(query); assert.ok(page.records.length >= 6, JSON.stringify(page));
    assert.equal(page.durability, "memory"); assert.notEqual(page.completeness, "complete");
    assert.deepEqual((await host.entities.query(query)).records, page.records);
    await assert.rejects(host.entities.query({ ...query, projectId: join(root, "foreign") }));
    await host.close(); host = await open();
    assert.match(JSON.stringify(await host.sdk.skills.read(address)), /updated content/);
    assert.match(JSON.stringify(await host.sdk.skills.read({ ...address, slug: "copied-skill" })), /imported body/);
    await host.sdk.skills.delete(address); await assert.rejects(host.sdk.skills.read(address));
    await host.sdk.skills.delete({ ...address, slug: "copied-skill" });
    console.log(JSON.stringify({ consumer, methods: ["list", "read", "create", "write", "validate", "scan", "import", "delete"], originalFiles: true, restarted: true, operationRecords: page.records.length, queryNoWrite: true }));
  } finally { await host?.close(); await rm(root, { recursive: true, force: true }); }
});
