import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { getPilotProjectChatDir } from "../../../../src/pilot/index.ts";
import { readTranscript } from "../../../../src/session/transcript/TranscriptReader.ts";
import { DEFAULT_MODEL_CAPABILITIES } from "../../../../src/model/protocol/capabilities.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { LspService } from "../../../../src/lsp/index.ts";

const base = dirname(fileURLToPath(import.meta.url)), repo = resolve(base, "../../../..");
const modeIndex = process.argv.indexOf("--cleanup-mode");
const cleanupMode = modeIndex === -1 ? undefined : process.argv[modeIndex + 1];
if (cleanupMode) assert.ok(["sync", "async"].includes(cleanupMode));
const errorValue = error => ({name:error.name,message:error.message,...(error.errors?{errors:error.errors.map(errorValue)}:{})});
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise(done => setImmediate(done));
const sourceStatus = () => execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" });
const config = tokens => `schemaVersion: 1\nagent:\n  model: test/test\n  maxOutputTokens: ${tokens}\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n`;
const drain = async stream => { const events = []; for await (const event of stream) events.push(event); return events; };
function sidecars() {
  return execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" }).trim().split("\n")
    .map(line => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line))
    .filter(row => Number(row[2]) === process.pid && row[3].includes("pilotdeck-agent-loop-sidecar.ts"))
    .map(row => ({ pid: Number(row[1]), argv: row[3] }));
}
function gone(pid) { try { process.kill(pid, 0); return false; } catch (error) { if (error.code === "ESRCH") return true; throw error; } }
function check(r) {
  assert.equal(r.failedSdk.reloaded, true); assert.ok(r.failedSdk.changedPaths.includes("agent.maxOutputTokens"));
  assert.equal(r.failedRefresh.ok, false); assert.ok(JSON.stringify(r.failedRefresh).includes("audit memory stage failure"));
  if(r.cleanupMode){
    assert.equal(r.failedRefresh.error.name,"AggregateError");
    assert.equal(r.failedRefresh.error.errors.length,3);
    assert.equal(JSON.stringify(r.failedRefresh).includes(`audit ${r.cleanupMode} title cleanup a`),true);
    assert.equal(JSON.stringify(r.failedRefresh).includes(`audit ${r.cleanupMode} title cleanup b`),true);
    assert.deepEqual(r.failureLspDisposals.map(x=>`${x.project}:${x.generation}`).sort(),r.cleanupMode==="sync"?[]:["a:2","b:2"]);
  }
  assert.equal(r.failedConfigTokens, 1025); assert.deepEqual(r.afterFailure.map(x => [x.same, x.state, x.leases, x.tokens]), [[true,"active",1,1024],[true,"active",1,1024]]);
  assert.deepEqual(r.failureDisposals.map(x => `${x.project}:${x.generation}`).sort(), ["a:2","b:2"]);
  assert.deepEqual(r.unchangedSdk.changedPaths, []); assert.equal(r.reloadCallsAfterUnchanged, 1);
  assert.equal(r.requests.length, 6); assert.equal(r.runs.every(x => x.record.state === "completed"), true);
  assert.deepEqual(r.requests.map(request=>request.maxOutputTokens),[1024,1024,1024,1024,1026,1026]);
  assert.equal(r.signalsAborted.some(Boolean), false);
  assert.deepEqual(r.titleCalls.map(x => `${x.project}:${x.generation}`), ["a:1","b:1"]);
  assert.equal(r.successRefresh.ok, true); assert.equal(r.successSdk.reloaded, true);
  assert.deepEqual(r.afterSuccess.map(x => [x.same,x.oldState,x.oldLeases,x.newState,x.newLeases,x.tokens]), [[false,"retired",1,"active",0,1026],[false,"retired",1,"active",0,1026]]);
  assert.deepEqual(r.afterReplacement.map(x => [x.oldState,x.oldLeases,x.newState,x.newLeases]), [["disposed",0,"active",1],["disposed",0,"active",1]]);
  assert.deepEqual(r.beforeCloseDisposals.map(x => `${x.project}:${x.generation}`).sort(), ["a:1","a:2","b:1","b:2"]);
  for (const project of r.projects) {
    assert.equal(project.final.diagnostics.length, 0);
    assert.equal(project.final.entries.filter(e => e.type === "turn_result" && e.result.type === "success").length, 3);
    assert.equal(project.final.entries.some(e => e.metadata?.aiTitle === `${project.name} retained title`), true);
    assert.deepEqual(project.replay, project.saved.events.map(x => x.event));
  }
  assert.equal(r.sidecars.length, 6); assert.equal(r.sidecarsGone, true);
}
async function run(root) {
  const projects = [join(root,"a"),join(root,"b")], home = join(root,"home");
  for (const path of projects) { await mkdir(path,{recursive:true}); await writeFile(join(path,"pilotdeck.yaml"),config(1024));
    const chat=getPilotProjectChatDir(path,home);await mkdir(chat,{recursive:true});await writeFile(join(chat,"..",".cwd"),path); }
  const configPath = join(projects[0],"pilotdeck.yaml"), gates = new Map(projects.map(p => [p,deferred()]));
  const counts = new Map(), disposals = [], titleCalls = [], signals = [], requests = [], observed = [], reloads = [], runs = [];
  const lspCounts=new Map(),lspDisposals=[],lspInstances=[];
  let fail = false, api, phaseDone = deferred();
  const name = p => p === projects[0] ? "a" : "b";
  const model = { async *stream(request) { requests.push(structuredClone(request)); observed.push(...sidecars());
    yield {type:"text_delta",text:"staged rollback answer"}; yield {type:"message_end",finishReason:"stop"}; },
    async complete() { throw new Error("unexpected auxiliary model"); }, getCapabilities:()=>DEFAULT_MODEL_CAPABILITIES,
    getMultimodal:()=>({input:["text"]}),getProviderProtocol:()=>"openai",getProviderBaseUrl:()=>undefined };
  const local = createLocalGateway({projectRoot:projects[0],fallbackProjectRoot:projects[0],pilotHome:home,
    env:{...process.env,PILOTDECK_CONFIG_PATH:configPath},permissionMode:"bypassPermissions",__testModelFactory:()=>model,
    memoryProviderFactory: input => { if(fail && input.projectRoot === projects[1]) throw new Error("audit memory stage failure"); return undefined; },
    lspServiceFactory: input => {const p=input.projectRoot,generation=(lspCounts.get(p)??0)+1;lspCounts.set(p,generation);
      const service=new LspService(),dispose=service.dispose.bind(service);lspInstances.push({dispose,project:name(p),generation});
      service.dispose=()=>{lspDisposals.push({project:name(p),generation});return dispose();};return service;},
    sessionTitleProviderFactory: input => { const p=input.projectRoot,generation=(counts.get(p)??0)+1;counts.set(p,generation);
      return {providerId:"audit-staged-title",async generate(input) {titleCalls.push({project:name(p),generation,turnId:input.turnId});signals.push(input.signal);return await gates.get(p).promise;},
        dispose(){disposals.push({project:name(p),generation});if(generation===2&&cleanupMode){const error=new Error(`audit ${cleanupMode} title cleanup ${name(p)}`);if(cleanupMode==="sync")throw error;return Promise.reject(error);}}}; } });
  const reload = local.registry.reload.bind(local.registry);
  local.registry.reload = async () => { const done=phaseDone; try {await reload();const result={ok:true};reloads.push(result);done.resolve(result);}
    catch(error){const result={ok:false,message:error.message,error:errorValue(error)};reloads.push(result);done.resolve(result);throw error;} };
  const originals = projects.map(p=>local.registry.resolve(p));
  const request = (p,round) => ({projectKey:p,sessionKey:`web:staged-${name(p)}`,channelKey:"test",runId:`${name(p)}-${round}`,message:`${name(p)} ${round} input`,timeoutMs:15000});
  try {
    const server=await startGatewayServer({gateway:local.gateway,host:"127.0.0.1",port:0,token:"audit-staged"});
    const client=new GatewayWsClient({url:server.wsUrl,token:server.token,clientName:"sdk"});await client.connect();
    api={remote:new RemoteGateway(client),async close(){client.close();await server.close();}};
    const submit = async round => {for(const p of projects){const input=request(p,round),events=await drain(api.remote.submitTurn(input)),record=await api.remote.runGet(input);runs.push({input,events,record});assert.equal(record.state,"completed",JSON.stringify(record));}};
    await submit("original"); fail=true;
    await writeFile(configPath,config(1025)); const failedSdk=await api.remote.reloadConfig(),failedRefresh=await phaseDone.promise;
    const failureDisposals=[...disposals],failureLspDisposals=[...lspDisposals],failedConfigTokens=local.configStore.getSnapshot().config.agent.maxOutputTokens;
    const afterFailure=projects.map((p,i)=>{const r=local.registry.resolve(p);return {same:r===originals[i],state:r.runtimeState,leases:r.sessionLeases,tokens:r.snapshot.config.agent.maxOutputTokens};});
    const unchangedSdk=await api.remote.reloadConfig();for(let i=0;i<3;i++)await tick();const reloadCallsAfterUnchanged=reloads.length;
    await submit("after-failure");
    for(const p of projects)gates.get(p).resolve(`${name(p)} retained title`);
    for(const p of projects){const storage=createAgentProjectSessionStorage({projectRoot:p,pilotHome:home,sessionId:`web:staged-${name(p)}`});
      try {for(let i=0;i<100;i++){const read=await readTranscript(storage.transcriptPath);if(read.entries.some(e=>e.metadata?.aiTitle))break;if(i===99)assert.fail("title save did not settle");await new Promise(done=>setTimeout(done,10));}}finally{await storage.dispose();}}
    fail=false;phaseDone=deferred();await writeFile(configPath,config(1026));const successSdk=await api.remote.reloadConfig(),successRefresh=await phaseDone.promise;
    const afterSuccess=projects.map((p,i)=>{const r=local.registry.resolve(p),old=originals[i];return{same:r===old,oldState:old.runtimeState,oldLeases:old.sessionLeases,newState:r.runtimeState,newLeases:r.sessionLeases,tokens:r.snapshot.config.agent.maxOutputTokens};});
    await submit("after-success");
    const afterReplacement=projects.map((p,i)=>{const r=local.registry.resolve(p),old=originals[i];return{oldState:old.runtimeState,oldLeases:old.sessionLeases,newState:r.runtimeState,newLeases:r.sessionLeases};});
    const finalProjects=[];
    for(const p of projects){const storage=createAgentProjectSessionStorage({projectRoot:p,pilotHome:home,sessionId:`web:staged-${name(p)}`});
      try{const final=await storage.restore(),old=request(p,"original");finalProjects.push({name:name(p),root:p,path:storage.transcriptPath,sessionId:old.sessionKey,final,saved:await api.remote.runEvents(old),replay:await drain(api.remote.submitTurn(old))});}finally{await storage.dispose();}}
    const report={cleanupMode,failureLspDisposals,failedSdk,failedRefresh,failedConfigTokens,afterFailure,failureDisposals,unchangedSdk,reloadCallsAfterUnchanged,
      successSdk,successRefresh,afterSuccess,afterReplacement,beforeCloseDisposals:[...disposals],signalsAborted:signals.map(s=>s.aborted),
      titleCalls,requests,runs,projects:finalProjects,sidecars:observed,sidecarsGone:observed.every(r=>gone(r.pid))};
    await save(join(root,"report.json"),report);check(report);return {runs:runs.length,candidateDisposals:failureDisposals.length,pass:true};
  } finally {for(const gate of gates.values())gate.resolve(null);await api?.close();await local.dispose();
    const afterApplicationDispose=[...lspDisposals];
    for(const instance of lspInstances)await instance.dispose();
    await save(join(root,"cleanup.json"),{afterApplicationDispose,manualFallback:lspInstances.map(({project,generation})=>({project,generation}))});}
}
async function verify(root){const r=await load(join(root,"report.json"));check(r);assert.equal(sourceStatus(),(await load(join(root,"provenance.json"))).sourceStatus);
  if(r.cleanupMode){const cleanup=await load(join(root,"cleanup.json"));assert.equal(cleanup.manualFallback.length,6);
    assert.deepEqual(cleanup.afterApplicationDispose.filter(x=>x.generation===2).map(x=>`${x.project}:${x.generation}`).sort(),r.cleanupMode==="sync"?[]:["a:2","b:2"]);}
  for(const p of r.projects){const storage=createAgentProjectSessionStorage({projectRoot:p.root,pilotHome:join(root,"home"),sessionId:p.sessionId});
    try{assert.deepEqual(await storage.restore(),p.final);assert.deepEqual((await readTranscript(p.path)).entries,p.final.entries);}finally{await storage.dispose();}}
  for(const row of r.sidecars)assert.equal(gone(row.pid),true);
  const rows=(await readFile(join(base,"issues.md"),"utf8")).split("\n").filter(l=>/^\| A-[A-Z0-9-]+ \|/.test(l));assert.equal(rows.length,26);assert.equal(rows.filter(l=>l.includes("reproduced-open")).length,17);assert.equal(rows.filter(l=>l.includes("conditional-contract-gap")).length,9);
  return{pass:true,runs:6,projects:2,ledger:"26/17/9",sourceTestsStatus:"unchanged"};}
if(process.argv[2]==="--verify")console.log(JSON.stringify(await verify(resolve(process.argv[3]))));
else{const parent=join(base,cleanupMode?`artifacts/title-staged-cleanup-${cleanupMode}`:"artifacts/title-staged-rollback");await mkdir(parent,{recursive:true});const root=await mkdtemp(join(parent,"run-"));
  await save(join(root,"provenance.json"),{node:process.version,sourceStatus:sourceStatus(),head:execFileSync("git",["rev-parse","HEAD"],{cwd:repo,encoding:"utf8"}).trim()});
  const timer=setTimeout(()=>{console.error("audit watchdog");process.exit(2);},60000);timer.unref();
  try{const summary=await run(root);await save(join(root,"verification.json"),await verify(root));console.log(JSON.stringify({root,summary}));}
  catch(error){await save(join(root,"failure.json"),{message:error.message,stack:error.stack});throw error;}finally{clearTimeout(timer);}}
