import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { startLocalKnowledgeRuntime } from "../../src/composition/localKnowledgeRuntime.mjs";
import { createKnowledgeModulePort } from "../../src/composition/domainPorts.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import type { ExternalModuleBinding } from "../../src/composition/types.js";

test("D-X12/X13 original KM launcher, API, job, version conflict and database survive real process restart", async t => {
  const python = process.env.KM_LOCAL_PYTHON;
  assert.ok(python, "KM_LOCAL_PYTHON must select the existing original KM environment");
  const root = await mkdtemp(join(tmpdir(), "pd-D-KM-"));
  const configFile = join(root, "config.json");
  await writeFile(configFile, JSON.stringify({ preset: "full" }));
  const listener = createServer();
  await new Promise<void>(resolve => listener.listen(0, "127.0.0.1", resolve));
  const portNumber = (listener.address() as { port: number }).port;
  await new Promise<void>(resolve => listener.close(() => resolve()));
  const endpoint = `http://127.0.0.1:${portNumber}`;
  const binding: ExternalModuleBinding = { enabled: true, implementationId: "knowledge-core", contract: "knowledge-core/v1",
    transport: "rest-http-v1", manifestPath: "/api/km/config", callPath: "/api/km/v1/query", endpoint,
    spaceId: "local", spaces: [{ id: "local", name: "Local" }], timeoutMs: 10000,
    methods: ["create_base", "list_bases", "import_document", "get_job", "list_jobs", "get_document", "update_document", "list_documents", "query"] };
  const managedBinding = { ...binding, localRuntime: { python, dataDirectory: root, configFile, startupTimeoutMs: 15000 } };
  let runtime: Awaited<ReturnType<typeof startLocalKnowledgeRuntime>> | undefined;
  t.after(async () => {
    await runtime?.stop();
    await rm(root, { recursive: true, force: true });
  });
  try { runtime = await startLocalKnowledgeRuntime(managedBinding, { log() {} }); }
  catch (error) { t.diagnostic(await readFile(join(root, "service.log"), "utf8")); throw error; }
  const firstPid = runtime.pid;
  await assert.rejects(startLocalKnowledgeRuntime(managedBinding, { log() {} }), /already managed/);
  const scope = { projectId: "D-project", sessionId: "D-KM-session", actorId: "D-actor" };
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation({ ...scope, turnId: "D-KM-turn" }, store);
  const port = observation.run(() => createKnowledgeModulePort(binding));
  const call = (method: string, input: Record<string, unknown>) => observation.run(() => port.call(method, input)) as Promise<any>;
  const base = await call("create_base", { name: "D receipts" });
  const job = await call("import_document", { knowledge_base_id: base.id, filename: "receipts.md",
    content_base64: Buffer.from("# Expense reimbursement\n\nExpense reimbursement requires original receipts within 30 days.").toString("base64") });
  let completed = job;
  for (let count = 0; count < 200 && !["succeeded", "failed", "cancelled"].includes(completed.status); count++) {
    await delay(25); completed = await call("get_job", { job_id: job.id });
  }
  assert.equal(completed.status, "succeeded", JSON.stringify(completed));
  const document = await call("get_document", { document_id: completed.document_id });
  assert.ok(document.chunk_count > 0);
  const result = await call("query", { query: "Expense reimbursement receipts", use_model: false });
  assert.ok(result.chunks.length > 0);
  await assert.rejects(call("get_document", { document_id: document.id, space_id: "foreign" }), { status: 403 });
  const updated = await call("update_document", { document_id: document.id, expected_updated_at: document.updated_at,
    content_md: "# Expense reimbursement\n\nExpense reimbursement requires original receipts within 15 days." });
  await assert.rejects(call("update_document", { document_id: document.id, expected_updated_at: document.updated_at,
    content_md: "stale overwrite" }), { status: 409 });
  const stopped = runtime.stop();
  assert.equal(runtime.stop(), stopped);
  await stopped;
  assert.throws(() => process.kill(firstPid!, 0), { code: "ESRCH" });
  await assert.rejects(readFile(join(root, ".runtime-lock", "owner.json")), { code: "ENOENT" });
  runtime = await startLocalKnowledgeRuntime(managedBinding, { log() {} });
  assert.notEqual(runtime.pid, firstPid);
  const reopened = await call("get_document", { document_id: document.id });
  assert.equal(reopened.updated_at, updated.updated_at);
  assert.equal(reopened.content_md, updated.content_md);
  const documents = await call("list_documents", { knowledge_base_id: base.id });
  assert.deepEqual(documents.map((row: any) => row.id), [document.id]);
  const jobs = await call("list_jobs", {});
  assert.equal(jobs.filter((row: any) => row.id === job.id).length, 1);
  assert.equal((await call("query", { query: "Expense reimbursement receipts", use_model: false })).chunks.length > 0, true);
  const query = createEntityQuery({ authorize: async () => scope, resolve: async bound => [store.source(bound)] });
  const page = await query({ ...scope, entityType: "knowledge.operation" });
  assert.ok(page.records.some(row => (row.data.entityChange as { phase: string }).phase === "confirmed"));
  assert.ok(page.records.some(row => (row.data.entityChange as { phase: string }).phase === "failed"));
  t.diagnostic(JSON.stringify({ firstPid, reopenedPid: runtime.pid, base: base.id, document: document.id, job: job.id,
    documentCount: documents.length, originalRuntime: "knowledge_core.cli", providerCalls: 0, observations: page.records.length }));
});

test("D-X12 original KM bearer identity and permission fences remain enforced across restart", async t => {
  const python = process.env.KM_LOCAL_PYTHON;
  assert.ok(python);
  const root = await mkdtemp(join(tmpdir(), "pd-D-KM-auth-"));
  const configFile = join(root, "config.json"), identityFile = join(root, "identities.json");
  await writeFile(configFile, JSON.stringify({ preset: "full", modules: { authentication: true } }));
  // Local fixture tokens are independent of user credentials.
  await writeFile(identityFile, JSON.stringify({
    "D-local-admin": { id: "admin", tenant_id: "D-tenant", spaces: ["*"], permissions: ["read", "write"] },
    "D-local-writer": { id: "writer", tenant_id: "D-tenant", spaces: ["D-space"], permissions: ["read", "write"] },
    "D-local-reader": { id: "reader", tenant_id: "D-tenant", spaces: ["D-space"], permissions: ["read"] },
    "D-local-other": { id: "other", tenant_id: "other-tenant", spaces: ["D-space"], permissions: ["read"] },
    "D-local-outside": { id: "outside", tenant_id: "D-tenant", spaces: ["foreign-space"], permissions: ["read"] },
  }));
  const listener = createServer();
  await new Promise<void>(resolve => listener.listen(0, "127.0.0.1", resolve));
  const portNumber = (listener.address() as { port: number }).port;
  await new Promise<void>(resolve => listener.close(() => resolve()));
  const endpoint = `http://127.0.0.1:${portNumber}`;
  const managed = { enabled: true, contract: "knowledge-core/v1", endpoint,
    localRuntime: { python, dataDirectory: root, configFile, identityFile, startupTimeoutMs: 15000 } };
  let runtime: Awaited<ReturnType<typeof startLocalKnowledgeRuntime>> | undefined;
  t.after(async () => { await runtime?.stop(); await rm(root, { recursive: true, force: true }); });
  runtime = await startLocalKnowledgeRuntime(managed, { log() {} });
  const request = async (path: string, token?: string, method = "GET", body?: unknown) => fetch(endpoint + path, {
    method, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(3000),
  });
  const json = async (response: Response, status: number) => {
    assert.equal(response.status, status, await response.clone().text()); return response.json();
  };
  await json(await request("/api/km/v1/spaces"), 401);
  await json(await request("/api/km/v1/spaces", "D-local-writer", "POST", { id: "D-space", name: "D space" }), 403);
  await json(await request("/api/km/v1/spaces", "D-local-admin", "POST", { id: "D-space", name: "D space" }), 201);
  const base = await json(await request("/api/km/v1/knowledge-bases", "D-local-writer", "POST", { space_id: "D-space", name: "Scoped" }), 201);
  const path = `/api/km/v1/knowledge-bases/${base.id}?space_id=D-space`;
  await json(await request(path, "D-local-reader"), 200);
  await json(await request(path, "D-local-other"), 404);
  await json(await request(path, "D-local-outside"), 403);
  await json(await request("/api/km/v1/knowledge-bases", "D-local-reader", "POST", { space_id: "D-space", name: "denied" }), 403);
  const firstPid = runtime.pid;
  await runtime.stop();
  runtime = await startLocalKnowledgeRuntime(managed, { log() {} });
  assert.notEqual(runtime.pid, firstPid);
  assert.equal((await json(await request(path, "D-local-reader"), 200)).id, base.id);
  await json(await request(path, "invalid-local-token"), 401);
  t.diagnostic(JSON.stringify({ authentication: "original StaticBearerIdentity", tenant404: true, space403: true, readOnly403: true,
    firstPid, reopenedPid: runtime.pid }));
});

test("D-C14 original KM refuses future database schema before migration and can reopen unchanged supported data", async t => {
  const python = process.env.KM_LOCAL_PYTHON;
  assert.ok(python);
  const root = await mkdtemp(join(tmpdir(), "pd-D-KM-schema-"));
  const listener = createServer();
  await new Promise<void>(resolve => listener.listen(0, "127.0.0.1", resolve));
  const portNumber = (listener.address() as { port: number }).port;
  await new Promise<void>(resolve => listener.close(() => resolve()));
  const endpoint = `http://127.0.0.1:${portNumber}`;
  const managed = { enabled: true, contract: "knowledge-core/v1", endpoint,
    localRuntime: { python, dataDirectory: root, startupTimeoutMs: 3000 } };
  let runtime: Awaited<ReturnType<typeof startLocalKnowledgeRuntime>> | undefined;
  t.after(async () => { await runtime?.stop(); await rm(root, { recursive: true, force: true }); });
  runtime = await startLocalKnowledgeRuntime(managed, { log() {} });
  await runtime.stop();
  const database = join(root, "knowledge.sqlite");
  const execute = promisify(execFile);
  const setVersion = (version: number) => execute(python, ["-c",
    "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.execute(\"UPDATE km_schema_versions SET version=? WHERE module='core'\", (int(sys.argv[2]),)); c.commit(); c.close()",
    database, String(version)]);
  for (const unsupportedVersion of [0, 999]) {
    await setVersion(unsupportedVersion);
    const before = await readFile(database);
    await assert.rejects(startLocalKnowledgeRuntime(managed, { log() {} }), /KM exited|readiness timed out/);
    assert.deepEqual(await readFile(database), before);
    assert.match(await readFile(join(root, "service.log"), "utf8"), /Unsupported module schema version/);
    await assert.rejects(readFile(join(root, ".runtime-lock", "owner.json")), { code: "ENOENT" });
  }
  await setVersion(1);
  runtime = await startLocalKnowledgeRuntime(managed, { log() {} });
  assert.ok(runtime.pid);
  t.diagnostic(JSON.stringify({ unsupportedVersions: [0, 999], refusedBeforeDatabaseWrite: true, restoredSupportedVersion: 1 }));
});
