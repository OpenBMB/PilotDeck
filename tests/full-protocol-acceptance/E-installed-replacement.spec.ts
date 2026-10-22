import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { getPilotProjectChatDir } from "../../src/pilot/paths.js";

test("original startup replacement recovery is visible through installed SDK with original IDs and honest cold gaps", { timeout: 30000 }, async () => {
  const consumer = process.env.E_F234_CONSUMER; assert.ok(consumer);
  const api = await import(pathToFileURL(join(consumer, "node_modules/@pilotdeck/sdk/dist/index.js")).href);
  const root = await mkdtemp(join(tmpdir(), "E-installed-replacement-"));
  const child = spawn(process.execPath, ["--import", "tsx", "tests/full-protocol-acceptance/A-replacement-worker.ts", "prepare", root], { env: process.env, cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = ""; child.stdout.on("data", chunk => { stdout += chunk; }); child.stderr.on("data", chunk => { stderr += chunk; });
  const exit = await new Promise<number | null>((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  assert.equal(exit, 0, stderr); const prepared = JSON.parse(stdout.split("\n").find(line => line.startsWith("A_RESULT "))!.slice(9));
  const project = prepared.saved[0].projectRoot;
  await mkdir(project, { recursive: true });
  for (const plan of prepared.saved) {
    await mkdir(plan.projectRoot, { recursive: true });
    await writeFile(join(getPilotProjectChatDir(plan.projectRoot, root), "..", ".cwd"), plan.projectRoot);
  }
  await writeFile(join(project, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\ntelemetry: { enabled: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: unused\n      models: { test: {} }\n");
  const open = async () => {
    const local = createLocalGateway({ projectRoot: project, pilotHome: root, env: { PILOT_HOME: root, PILOTDECK_CONFIG_PATH: join(project, "pilotdeck.yaml") }, sessionTitleProviderFactory: () => ({ providerId: "none", generate: async () => null }) });
    await local.ready;
    const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "replacement-local" });
    const transport = new api.GatewayTransport({ url: server.wsUrl, token: server.token });
    return { local, server, transport, entities: api.experimentalEntities(transport), close: async () => { transport.close(); await server.close(); await local.dispose(); } };
  };
  let running: Awaited<ReturnType<typeof open>> | undefined;
  try {
    running = await open();
    const plan = prepared.saved[0], input = { projectId: project, sessionId: plan.sessionId, entityType: "session.replacement", entityId: plan.transactionId, operationId: plan.transactionId };
    const page = await running.entities.query(input);
    assert.equal(page.records.length, 1); assert.equal(page.durability, "memory"); assert.notEqual(page.completeness, "complete");
    const record = page.records[0]; assert.equal(record.data.entityChange.entity.id, plan.transactionId);
    assert.equal(record.correlation.operationId, plan.transactionId); assert.equal(record.data.entityChange.phase, "confirmed");
    assert.equal(record.data.entityChange.action, "commit");
    assert.deepEqual((await running.entities.query(input)).records, page.records);
    assert.equal((await running.entities.query({ ...input, sessionId: "foreign" })).records.length, 0);
    await assert.rejects(running.entities.query({ ...input, projectId: prepared.saved[1].projectRoot }));
    await running.close(); running = await open();
    const cold = await running.entities.query(input);
    assert.equal(cold.records.length, 0); assert.equal(cold.durability, "memory");
    assert.ok(["incomplete", "unavailable"].includes(cold.completeness)); assert.ok(cold.reasons.includes("entity_history_unavailable"));
    console.log(JSON.stringify({ consumer, preparePid: prepared.pid, recoveryPid: process.pid, transactionId: plan.transactionId, originalIdentity: true, repeatNoEffects: true, coldHistory: cold.completeness, reasons: cold.reasons }));
  } finally { await running?.close(); await rm(root, { recursive: true, force: true }); }
});
