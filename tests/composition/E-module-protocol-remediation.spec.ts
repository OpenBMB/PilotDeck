import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { assembleModules, type ModuleAssemblyRecord } from "../../src/composition/moduleAssembly.js";
import { LocalGatewayLifecycleBundle } from "../../src/cli/LocalGatewayLifecycleBundle.js";
import { TelemetryObserverRegistry } from "../../src/telemetry/TelemetryObserverRegistry.js";
import { AcpGatewayAdapter } from "../../src/adapters/acp/AcpGatewayAdapter.js";
import { ChannelStatePersistence } from "../../src/adapters/channel/protocol/ChannelStatePersistence.js";
import { HttpModuleClient } from "../../src/composition/HttpModuleClient.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { experimentalEntities } from "../../packages/sdk/src/entities.js";
import { createKnowledgeModulePort, createSkillManagementPort } from "../../src/composition/domainPorts.js";
import { PluginRegistry } from "../../src/extension/plugins/runtime/PluginRegistry.js";
import { HookRuntime } from "../../src/extension/hooks/execution/HookRuntime.js";
import { PluginRuntime } from "../../src/extension/plugins/runtime/PluginRuntime.js";

const tick = () => new Promise<void>(resolve => setImmediate(resolve));
function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
function record(id: string, requires: ModuleAssemblyRecord["requires"] = []): ModuleAssemblyRecord {
  return { moduleId:id,instanceId:id,contract:"fixture",contractVersion:"1",implementationId:"fixture",
    scope:{kind:"session",id:"s"},instancePolicy:"single",owner:id,
    provides:[{port:"fixture",version:"1",methods:["run"],capabilities:[]}],requires,
    requiredCapabilities:[],optionalCapabilities:[],safetyCapabilities:[],alternatives:[],state:[],
    lifecycle:{activate:"create",ready:"ready",stopAccepting:"stop",drain:"wait",dispose:"release",rollback:"reverse"},
    observation:{tracking:"incomplete",producer:"fixture",entities:[],queryScope:"session",gaps:"fixture"} };
}

test("failed consumer drain retains its dependency while releasing unrelated resources",async()=>{
  const disposed:string[]=[];
  const assembly=await assembleModules(["provider","consumer","unrelated"].map(id=>({
    record:record(id,id==="consumer"?[{providerId:"provider",port:"fixture",version:"1",methods:["run"]}]:[]),
    create:()=>({value:id,activate(){},ready(){},stopAccepting(){},drain(){if(id==="consumer")throw new Error("live");},dispose(){disposed.push(id);}})
  })));
  await assert.rejects(assembly.dispose(),AggregateError);
  assert.deepEqual(disposed,["unrelated"]);
  assert.deepEqual([...assembly.instances.keys()],["provider","consumer"]);
});

test("failed local router shutdown rejects and retains dependent MCP/project/execution providers",async()=>{
  const events:string[]=[];
  const bundle=new LocalGatewayLifecycleBundle({gateway:{dispose(){}},subagentManager:{dispose:async()=>{}},subagentProviders:{dispose:async()=>{}},
    router:{shutdown:async()=>{throw new Error("turn still live");}},registry:{disposeSessionMcpRuntimes:async()=>{events.push("mcp");},disposeProjectRuntimes:async()=>{events.push("project");}},
    sessionExecutionProvider:{dispose:async()=>{events.push("execution");}},telemetry:{dispose:async()=>{}},stopConfigWatching(){},stopExtensionWatching(){},warn(){}});
  await assert.rejects(bundle.dispose(),/turn still live/);
  assert.deepEqual(events,[]);
  await assert.rejects(bundle.dispose(),/turn still live/);
});

for(const action of ["replace","unregister"] as const) test(`total telemetry dispose awaits ${action} retired observer`,async()=>{
  const gate=deferred();let released=false;
  const registry=new TelemetryObserverRegistry();
  registry.register("a",{observe:()=>gate.promise,dispose(){released=true;}});
  registry.observe({type:"track",eventName:"feature_used",properties:{},context:{}});
  const old=action==="replace"?registry.replace("a",{observe(){}}).previousDisposed:registry.unregister("a");
  let done=false;const disposal=registry.dispose().then(()=>{done=true;});
  await tick();assert.equal(done,false);assert.equal(released,false);
  gate.resolve();await old;await disposal;assert.equal(released,true);
});

test("ACP closes an allocated session on early prepare failure and honors host confirmed cleanup",async()=>{
  for(const cleanup of ["none","confirmed","attempted"] as const) {
    let closes=0;
    const adapter=new AcpGatewayAdapter({projectKey:"p",gateway:{newSession:async()=>({sessionKey:"s"}),closeSession:async()=>{closes++;},submitTurn:async()=>{},abortTurnWithConfirmation:async()=>{}} as never,
      prepareSession:async()=>{throw Object.assign(new Error("early"),cleanup==="confirmed"?{sessionCleanupConfirmed:"s"}:cleanup==="attempted"?{sessionCleanupAttempted:"s",code:"result_unknown"}:{});},sendUpdate:async()=>{}});
    adapter.initialize({protocolVersion:1});
    await assert.rejects(adapter.newSession({cwd:"/tmp",mcpServers:[]}),/early/);await adapter.dispose();
    assert.equal(closes,cleanup==="none"?1:0);
  }
});

test("failed channel state write remains pending and retries latest snapshot",async()=>{
  const root=await mkdtemp(join(tmpdir(),"E-state-"));const stateDir=join(root,"state");
  const state=new ChannelStatePersistence({stateDir,debounceMs:60000});
  try {
    await writeFile(stateDir,"block");state.save("a",{revision:1});await assert.rejects(state.flush());
    state.save("a",{revision:2});await rm(stateDir);await mkdir(stateDir);await state.flush();
    assert.deepEqual(JSON.parse(await readFile(join(stateDir,"a.state.json"),"utf8")),{revision:2});
  }finally{await rm(root,{recursive:true,force:true});}
});

const binding={enabled:true,endpoint:"http://fixture/",manifestPath:"manifest",callPath:"call",implementationId:"fixture",contract:"fixture",transport:"module-http-v2",methods:[],timeoutMs:40} as const;
test("preaborted HTTP call dispatches neither discovery nor mutation and is not unknown",async()=>{
  let calls=0;const abort=new AbortController();abort.abort();
  const client=new HttpModuleClient(binding,async()=>{calls++;throw new Error("unused");});
  await assert.rejects(client.call({abortSignal:abort.signal} as never),(error:any)=>error.code==="MODULE_ABORTED"&&error.outcome===undefined);
  assert.equal(calls,0);
});

test("HTTP discovery and response body share one budget; discovery failure is known unsent",async()=>{
  const calls:string[]=[];
  const client=new HttpModuleClient({...binding,timeoutMs:200},(async(url:URL,init:RequestInit)=>{
    calls.push(url.pathname);
    if(url.pathname==="/manifest")return new Response(JSON.stringify({protocolVersion:"2.0",implementationId:"fixture",contract:"fixture",transport:"module-http-v2",methods:[]}));
    return {ok:true,json:()=>new Promise((_resolve,reject)=>{init.signal!.addEventListener("abort",()=>reject(new Error("abort")),{once:true});})} as Response;
  }) as typeof fetch);
  await assert.rejects(client.call({} as never),(error:any)=>error.code==="MODULE_TIMEOUT"&&error.outcome==="result_unknown");
  assert.deepEqual(calls,["/manifest","/call"]);
  const unavailable=new HttpModuleClient(binding,async()=>{throw new Error("discovery offline");});
  await assert.rejects(unavailable.call({} as never),(error:any)=>error.code==="MODULE_TRANSPORT_UNAVAILABLE"&&error.outcome===undefined);
});

test("open entity type is queryable through shared live source with scope isolation",async()=>{
  const scope={projectId:"p",sessionId:"s"};const store=new RuntimeEntityStore();
  new RuntimeObservation(scope,store).record("mutation","custom.changed",{entityChange:{entity:{type:"custom.entity",id:"e",owner:"fixture",scope:"session"},action:"write",phase:"confirmed"}});
  const query=createEntityQuery({authorize:async input=>({projectId:input.projectId!,sessionId:input.sessionId}),resolve:async scope=>[store.source(scope)]});
  const page=await query({...scope,entityType:"custom.entity"});assert.equal(page.records.length,1);assert.equal(page.sourceId,"runtime-live");
  assert.equal((await query({...scope,sessionId:"other",entityType:"custom.entity"})).records.length,0);
  const malformed=experimentalEntities({connect:async()=>({capabilities:["entities_query_v2"]}),request:async()=>({schemaVersion:1,durability:"durable",completeness:"complete",reasons:[],records:[null]})} as never);
  await assert.rejects(malformed.query(scope),/Invalid entity query response/);
  const valid=experimentalEntities({connect:async()=>({capabilities:["entities_query_v2"]}),request:async()=>page} as never);
  assert.equal((await valid.query(scope)).records.length,1);
});

test("knowledge port and plugin publication flow through the original sink and authorized query", async () => {
  const scope = { projectId: "/fixture", sessionId: "s" };
  const store = new RuntimeEntityStore();
  const observation = new RuntimeObservation(scope, store);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (_url, init) => {
    if (init?.method === "GET") return new Response(JSON.stringify({ protocolVersion: "2.0", implementationId: "km", contract: "staffdeck.knowledge/v1", transport: "module-http-v2", methods: ["query"] }));
    const request = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ kind: "response", protocolVersion: "2.0", messageId: "response", inReplyTo: request.messageId,
      ok: true, requestId: request.requestId, payload: { result: { items: [] } } }));
  }) as typeof fetch;
  try {
    const port = createKnowledgeModulePort({ ...binding, implementationId: "km", contract: "staffdeck.knowledge/v1", methods: ["query"], timeoutMs: 1000 });
    await observation.run(() => port.call("query", { query: "fixture" }));
    const registry = new PluginRegistry(observation);
    registry.replaceAll([]);
    const query = createEntityQuery({ authorize: async input => ({ projectId: input.projectId!, sessionId: input.sessionId }), resolve: async bound => [store.source(bound)] });
    const result = await query({ ...scope, entityType: "knowledge.operation" });
    assert.deepEqual(result.records.map(record => (record.data.entityChange as any).phase), ["started", "confirmed"]);
    assert.equal((await query({ ...scope, sessionId: "other", entityType: "knowledge.operation" })).records.length, 0);
    assert.equal((await query({ ...scope, entityType: "plugin.generation" })).records.length, 1);
    await registry.dispose();
  } finally { globalThis.fetch = originalFetch; }
});

test("independent skill mutations have different operation identities", async () => {
  const originalFetch = globalThis.fetch;
  const operations: string[] = [];
  globalThis.fetch = (async (_url, init) => {
    if (init?.method === "GET") return new Response(JSON.stringify({ protocolVersion: "2.0", implementationId: "skills", contract: "pilotdeck.skills/v1", transport: "module-http-v2", methods: ["list", "read", "write"] }));
    const request = JSON.parse(String(init?.body)); operations.push(request.operationId);
    return new Response(JSON.stringify({ kind: "response", protocolVersion: "2.0", messageId: "response", inReplyTo: request.messageId,
      ok: true, requestId: request.requestId, payload: { result: { ok: true } } }));
  }) as typeof fetch;
  try {
    const port = createSkillManagementPort({ ...binding, implementationId: "skills", contract: "pilotdeck.skills/v1", methods: ["list", "read", "write"], timeoutMs: 1000 });
    await port.write({ scope: "user", slug: "s", content: "a" });
    await port.write({ scope: "user", slug: "s", content: "b" });
    assert.equal(new Set(operations).size, 2);
  } finally { globalThis.fetch = originalFetch; }
});

test("hook original execution projects into the same scoped public entity query", async () => {
  const scope = { projectId: "p", sessionId: "s" };
  const store = new RuntimeEntityStore();
  const runtime = new HookRuntime({ PreModelRequest: [{ hooks: [{ type: "callback", name: "fixture" }] }] });
  runtime.getCallbackExecutor().register("fixture", () => "{}");
  try {
    await new RuntimeObservation(scope, store).run(() => runtime.run({ event: "PreModelRequest", cwd: "/tmp",
      hookInput: { sessionId: "s", cwd: "/tmp", transcriptPath: "", hookEventName: "PreModelRequest" },
      execution: { sessionId: "s", runId: "r", operationId: "parent" } }));
    const query = createEntityQuery({ authorize: async input => ({ projectId: input.projectId!, sessionId: input.sessionId }), resolve: async bound => [store.source(bound)] });
    const page = await query({ ...scope, entityType: "hook.execution" });
    assert.deepEqual(page.records.map(row => (row.data.entityChange as any).phase), ["started", "confirmed"]);
    assert.equal(page.records[0]!.correlation.parentOperationId, "parent");
    assert.equal((await query({ ...scope, projectId: "other", entityType: "hook.execution" })).records.length, 0);
  } finally { await runtime.dispose(); }
});

test("retired telemetry disposer throwing undefined remains an unconfirmed failure", async () => {
  const registry = new TelemetryObserverRegistry();
  const registration = registry.register("failure", { observe() {}, dispose() { throw undefined; } });
  await assert.rejects(registry.unregister("failure"));
  assert.equal(registration.state, "draining");
  await assert.rejects(registry.dispose());
});

test("a standalone skill sharing a plugin identity preserves both the actual plugin port and skill", async () => {
  const root = await mkdtemp(join(tmpdir(), "E-plugin-skill-"));
  const pluginPath = join(root, "plugin", "same");
  const skillsRoot = join(root, "skills");
  await mkdir(pluginPath, { recursive: true });
  await mkdir(join(skillsRoot, "same"), { recursive: true });
  await writeFile(join(pluginPath, "plugin.json"), JSON.stringify({ name: "same", version: "1.0.0", mcpServers: { fixture: { command: "fixture" } } }));
  await writeFile(join(skillsRoot, "same", "SKILL.md"), "---\nname: same\ndescription: fixture\n---\nFixture skill\n");
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome: join(root, "home"), builtinSkillsRoot: skillsRoot,
    builtinPlugins: [{ name: "same", path: pluginPath, source: "builtin", manifest: { name: "same", version: "1.0.0" } }] });
  try {
    await runtime.refresh();
    assert.equal(runtime.snapshot().length, 1);
    assert.ok(runtime.snapshot()[0]!.mcpServers?.fixture);
    assert.equal(runtime.snapshot()[0]!.skills?.length, 1);
  } finally { await runtime.dispose(); await rm(root, { recursive: true, force: true }); }
});
