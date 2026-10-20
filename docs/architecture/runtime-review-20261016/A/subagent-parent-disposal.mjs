import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { SubagentSessionHost } from "../../../../src/agent/sub/SubagentSessionHost.ts";
import { createAgentProjectSessionStorage, createSubagentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { getPilotProjectChatDir } from "../../../../src/pilot/index.ts";
import { readTranscript } from "../../../../src/session/transcript/TranscriptReader.ts";
import { DEFAULT_MODEL_CAPABILITIES } from "../../../../src/model/protocol/capabilities.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";

const base=dirname(fileURLToPath(import.meta.url)),repo=resolve(base,"../../../..");
const config="schemaVersion: 1\nagent:\n  model: test/test\n  subagents:\n    maxDepth: 2\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n";
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return{promise,resolve};};
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+"\n"),load=async p=>JSON.parse(await readFile(p,"utf8"));
const status=()=>execFileSync("git",["status","--short","--","src","tests"],{cwd:repo,encoding:"utf8"});
const drain=async stream=>{const events=[];for await(const e of stream)events.push(e);return events;};
const gone=pid=>{try{process.kill(pid,0);return false;}catch(e){if(e.code==="ESRCH")return true;throw e;}};
function sidecars(){return execFileSync("ps",["-axo","pid=,ppid=,command="],{encoding:"utf8"}).split("\n").map(l=>/^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter(r=>r&&Number(r[2])===process.pid&&r[3].includes("pilotdeck-agent-loop-sidecar.ts")).map(r=>({pid:Number(r[1]),argv:r[3]}));}
function check(r){
  assert.equal(r.bindings.length,3);assert.deepEqual(r.bindings.map(x=>x.depth),[0,1,2]);
  assert.deepEqual(r.initial,{state:"active",leases:1});assert.deepEqual(r.retired,{state:"retired",leases:1});
  assert.deepEqual(r.closed,{state:"disposed",leases:0});assert.equal(r.titleCalls.length,1);assert.equal(r.titleAborted,false);
  assert.equal(r.grandAborted,true);assert.equal(r.disposals.length,1);assert.equal(r.disposals[0].generation,1);
  assert.equal(r.disposals[0].states.every(s=>s==="disposed"),false);
  assert.deepEqual(r.disposals[0].states.slice(1),["disposed","disposed"]);
  const ended=r.events.filter(e=>e.type==="dispose-end"&&e.first).map(e=>e.depth);
  assert.deepEqual(ended,[2,1,0]);assert.equal(r.events.some(e=>e.type==="dispose-error"),false);
  assert.equal(r.requests.filter(x=>x.role==="grand").length,1);
  for(const name of["root","child","grand"]){assert.equal(r.disk[name].diagnostics.length,0);assert.ok(r.disk[name].entries.length>0);}
  assert.equal(r.disk.grand.entries.some(e=>e.type==="turn_result"&&e.result.type==="aborted"),true);
  assert.equal(r.disk.child.entries.some(e=>e.type==="turn_result"&&e.result.type==="success"),true);
  assert.equal(r.disk.root.entries.some(e=>e.metadata?.aiTitle==="late root title"),false);
  assert.equal(r.rootMemory.entries.some(e=>e.metadata?.aiTitle==="late root title"),true);
  assert.equal(r.sidecars.length>=3&&r.sidecars.length<=4,true);assert.equal(r.sidecarsGone,true);
  if(r.kind==="close")assert.equal(r.requests.filter(x=>x.role==="root").length,2);
  assert.ok(r.requests.filter(x=>x.role==="root").length<=3);
  assert.equal(r.run.record.state,"completed");assert.deepEqual(r.run.replay,r.run.saved.events.map(e=>e.event));
}
async function run(root,kind){
  await mkdir(root,{recursive:true});await writeFile(join(root,"pilotdeck.yaml"),config);
  const handles=[],bindings=[],events=[],requests=[],observed=[],disposals=[],titleCalls=[],signals=[],storages=[];
  const titleGate=deferred(),titleDone=deferred(),grandStarted=deferred();let grandAborted=false,providerFactories=0,api,disposed=false;
  const originalBind=SubagentSessionHost.prototype.bindParent;
  SubagentSessionHost.prototype.bindParent=function(binding){
    const h=binding.parent,depth=binding.config.subagentDepth??0;handles.push(h);bindings.push({sessionId:h.sessionId,depth,transcriptPath:h.session.transcriptPath});
    const dispose=h.dispose.bind(h);h.dispose=async reason=>{const first=h.state==="active";events.push({type:"dispose-start",depth,reason,first});try{await dispose(reason);events.push({type:"dispose-end",depth,state:h.state,first});}catch(e){events.push({type:"dispose-error",depth,message:e.message});throw e;}};
    return originalBind.call(this,binding);
  };
  const adapter={getProjectChatDir:i=>getPilotProjectChatDir(i.projectRoot,i.pilotHome),createSessionStorage(input){const s=createAgentProjectSessionStorage(input);storages.push(s);const record=s.transcript.recordSessionMetadata.bind(s.transcript);s.transcript.recordSessionMetadata=async(...args)=>{try{return await record(...args);}finally{if(args[2].aiTitle==="late root title")titleDone.resolve();}};return s;}};
  const counts=new Map();
  const model={async *stream(request,options){
    const text=JSON.stringify(request.messages.find(m=>m.role==="user"&&m.content.some(b=>b.type==="text"&&b.text.startsWith("AUDIT_")))),role=text.includes("AUDIT_GRAND")?"grand":text.includes("AUDIT_CHILD")?"child":"root";
    const count=(counts.get(role)??0)+1;counts.set(role,count);requests.push({role,count,request:structuredClone(request)});observed.push(...sidecars());
    yield{type:"request_started",provider:"test",model:"test"};yield{type:"message_start",role:"assistant"};
    if(role==="grand"){
      grandStarted.resolve();const signal=options?.signal;assert.ok(signal);if(!signal.aborted)await new Promise(done=>signal.addEventListener("abort",done,{once:true}));
      grandAborted=true;events.push({type:"model-aborted",depth:2});return;
    }
    if(count===1){const marker=role==="root"?"AUDIT_CHILD":"AUDIT_GRAND",id=`call-${role}`;
      yield{type:"tool_call_start",id,name:"subagent"};yield{type:"tool_call_end",toolCall:{id,name:"subagent",input:{description:`Create ${marker}`,prompt:marker,subagent_type:"general-purpose"}}};yield{type:"message_end",finishReason:"tool_call"};return;}
    yield{type:"text_delta",text:`${role} complete`};yield{type:"message_end",finishReason:"stop"};
  },async complete(){throw new Error("unexpected auxiliary model");},getCapabilities:()=>DEFAULT_MODEL_CAPABILITIES,getMultimodal:()=>({input:["text"]}),getProviderProtocol:()=>"openai",getProviderBaseUrl:()=>undefined};
  const local=createLocalGateway({projectRoot:root,fallbackProjectRoot:root,pilotHome:root,permissionMode:"bypassPermissions",nativeSessionStorage:adapter,__testModelFactory:()=>model,
    sessionTitleProviderFactory:()=>{const generation=++providerFactories;return{providerId:"audit-parent-title",async generate(input){titleCalls.push({sessionId:input.sessionId,turnId:input.turnId});signals.push(input.signal);return titleGate.promise;},async dispose(){disposals.push({generation,states:handles.map(h=>h.state)});events.push({type:"provider-dispose",generation});}};}});
  try{
    const server=await startGatewayServer({gateway:local.gateway,host:"127.0.0.1",port:0,token:"audit-parent"});const client=new GatewayWsClient({url:server.wsUrl,token:server.token,clientName:"sdk"});await client.connect();api={remote:new RemoteGateway(client),async close(){client.close();await server.close();}};
    const request={sessionKey:"web:parent-tree",projectKey:root,channelKey:"test",runId:"root-turn",message:"AUDIT_ROOT",timeoutMs:20000};
    await drain(api.remote.submitTurn(request));await grandStarted.promise;await handles[1].whenIdle();
    const rootStorage=storages.find(s=>s.events.snapshotState().sequence>0);assert.ok(rootStorage);
    const old=local.registry.resolve(root),initial={state:old.runtimeState,leases:old.sessionLeases};
    await api.remote.reloadExtensions({projectKey:root});const retired={state:old.runtimeState,leases:old.sessionLeases};
    const record=await api.remote.runGet(request),saved=await api.remote.runEvents(request),replay=await drain(api.remote.submitTurn(request));
    if(kind==="close")await api.remote.closeSession({sessionKey:request.sessionKey,reason:"audit-parent-close"});else{await local.dispose();disposed=true;}
    const closed={state:old.runtimeState,leases:old.sessionLeases};titleGate.resolve("late root title");await titleDone.promise;
    const paths={root:rootStorage.transcriptPath,child:createSubagentProjectSessionStorage({projectRoot:root,pilotHome:root,parentSessionId:bindings[0].sessionId,sessionId:bindings[1].sessionId}).transcriptPath,grand:createSubagentProjectSessionStorage({projectRoot:root,pilotHome:root,parentSessionId:bindings[1].sessionId,sessionId:bindings[2].sessionId}).transcriptPath};
    const disk={};for(const name of Object.keys(paths))disk[name]=await readTranscript(paths[name]);
    const report={kind,root,bindings,events,requests,initial,retired,closed,disposals,titleCalls,titleAborted:signals[0].aborted,grandAborted,paths,disk,rootMemory:await rootStorage.events.read(),run:{request,record,saved,replay},sidecars:[...new Map(observed.map(p=>[p.pid,p])).values()]};report.sidecarsGone=report.sidecars.every(p=>gone(p.pid));
    await save(join(root,"report.json"),report);check(report);return{kind,leases:[1,1,0],disposeOrder:[2,1,0],sidecars:report.sidecars.map(p=>p.pid)};
  }finally{
    titleGate.resolve(null);if(!disposed)await local.dispose();await api?.close();SubagentSessionHost.prototype.bindParent=originalBind;
    await save(join(root,"cleanup.json"),{states:handles.map(h=>h.state),disposals,warnings:events.filter(e=>e.type==="dispose-error")});
  }
}
async function verify(root){
  assert.equal(status(),(await load(join(root,"provenance.json"))).sourceStatus);
  for(const kind of["close","shutdown"]){const r=await load(join(root,kind,"report.json"));check(r);const cleanup=await load(join(root,kind,"cleanup.json"));assert.deepEqual(cleanup.states,["disposed","disposed","disposed"]);assert.equal(cleanup.disposals.length,1);
    const registry=await load(join(root,kind,"runs/registry.json"));assert.equal(registry.records.length,1);const {requestMaterial,ownerPid,...record}=registry.records[0];assert.deepEqual(record,r.run.record);assert.deepEqual(Object.values(registry.events),[r.run.saved.events]);
    for(const [name,index]of[["root",0],["child",1],["grand",2]]){const s=name==="root"?createAgentProjectSessionStorage({projectRoot:r.root,pilotHome:r.root,sessionId:r.bindings[0].sessionId}):createSubagentProjectSessionStorage({projectRoot:r.root,pilotHome:r.root,parentSessionId:r.bindings[index-1].sessionId,sessionId:r.bindings[index].sessionId});try{const cold=await s.restore();assert.deepEqual(cold.entries,r.disk[name].entries);assert.equal(cold.diagnostics.length,0);}finally{await s.dispose();}}for(const p of r.sidecars)assert.equal(gone(p.pid),true);
  }
  const rows=(await readFile(join(base,"issues.md"),"utf8")).split("\n").filter(l=>/^\| A-[A-Z0-9-]+ \|/.test(l));assert.equal(rows.length,26);assert.equal(rows.filter(l=>l.includes("reproduced-open")).length,17);assert.equal(rows.filter(l=>l.includes("conditional-contract-gap")).length,9);return{pass:true,cases:2,coldRestores:6,ledger:"26/17/9",sourceTestsStatus:"unchanged"};
}
if(process.argv[2]==="--verify")console.log(JSON.stringify(await verify(resolve(process.argv[3]))));else{
  const parent=join(base,"artifacts/subagent-parent-disposal");await mkdir(parent,{recursive:true});const root=await mkdtemp(join(parent,"run-"));await save(join(root,"provenance.json"),{sourceStatus:status(),node:process.version,head:execFileSync("git",["rev-parse","HEAD"],{cwd:repo,encoding:"utf8"}).trim()});
  const timer=setTimeout(()=>{console.error("audit watchdog");process.exit(2);},60000);timer.unref();try{const summary=[];for(const kind of["close","shutdown"])summary.push(await run(join(root,kind),kind));await save(join(root,"verification.json"),await verify(root));console.log(JSON.stringify({root,summary}));}catch(e){await save(join(root,"failure.json"),{message:e.message,stack:e.stack});throw e;}finally{clearTimeout(timer);}
}
