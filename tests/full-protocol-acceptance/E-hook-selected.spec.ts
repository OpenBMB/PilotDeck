import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { HookRuntime } from "../../src/extension/hooks/execution/HookRuntime.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";

test("selected HookRuntime five branches use original shell HTTP callback and explicit unconfigured evaluators with shared query", async () => {
  const bodies: unknown[] = [], headers: unknown[] = [];
  const server = createServer(async (request, response) => {
    let body = ""; for await (const chunk of request) body += chunk;
    bodies.push(JSON.parse(body)); headers.push(request.headers["x-fixture"]);
    response.setHeader("content-type", "application/json"); response.end('{"continue":true}');
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const command = `'${process.execPath.replaceAll("'", "'\\''")}' -e 'let x=""; process.stdin.on("data",c=>x+=c); process.stdin.on("end",()=>{const v=JSON.parse(x); if(v.sessionId!=="hook-session")process.exit(2); process.stdout.write(JSON.stringify({continue:true}));});'`;
  const runtime = new HookRuntime({ SessionStart: [{ hooks: [
    { type: "command", command }, { type: "http", url: `http://127.0.0.1:${address.port}`, headers: { "x-fixture": "$HOOK_FIXTURE" }, allowedEnvVars: ["HOOK_FIXTURE"] },
    { type: "callback", name: "original" }, { type: "prompt", prompt: "$ARGUMENTS" }, { type: "agent", prompt: "$ARGUMENTS" },
  ] }] });
  let callbacks = 0;
  const registration = runtime.getCallbackExecutor().register("original", async input => { callbacks++; assert.equal(input.hookInput.sessionId, "hook-session"); return { type: "sync", continue: true }; });
  const scope = { projectId: "hook-project", sessionId: "hook-session" };
  const store = new RuntimeEntityStore(); const observation = new RuntimeObservation(scope, store);
  try {
    const input = { hookEventName: "SessionStart" as const, sessionId: scope.sessionId, transcriptPath: "", cwd: process.cwd(), source: "startup" as const };
    const result = await observation.run(() => runtime.run({ event: "SessionStart", hookInput: input, cwd: process.cwd(), env: { ...process.env, HOOK_FIXTURE: "allowed" } }));
    const responses = result.events.filter(event => event.type === "response");
    assert.deepEqual(responses.map(event => event.outcome), ["success", "success", "success", "non_blocking_error", "non_blocking_error"]);
    assert.match(responses[3].stderr ?? "", /not configured/); assert.match(responses[4].stderr ?? "", /not configured/);
    assert.equal(callbacks, 1); assert.deepEqual(bodies, [input]); assert.deepEqual(headers, ["allowed"]);
    const query = createEntityQuery({ authorize: async request => { assert.equal(request.projectId, scope.projectId); assert.equal(request.sessionId, scope.sessionId); return scope; }, resolve: async () => [store.source(scope)] });
    const page = await query({ ...scope, entityType: "hook.execution" });
    assert.equal(page.records.length, 10); assert.equal(new Set(page.records.map(record => record.correlation.operationId)).size, 5);
    assert.equal(page.records.filter(record => (record.data.entityChange as any).phase === "failed").length, 2);
    assert.deepEqual(await query({ ...scope, entityType: "hook.execution" }), page); assert.equal(callbacks, 1); assert.equal(bodies.length, 1);
    await assert.rejects(query({ ...scope, projectId: "foreign", entityType: "hook.execution" }));
  } finally { registration.dispose(); await runtime.dispose(); server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
});
