import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { SubagentSessionHost } from "../../../../src/agent/sub/SubagentSessionHost.ts";
import { SubagentContinuationManager } from "../../../../src/agent/sub/SubagentContinuationManager.ts";
import { createAgentProjectSessionStorage, createSubagentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { getPilotProjectChatDir } from "../../../../src/pilot/index.ts";
import { readTranscript } from "../../../../src/session/transcript/TranscriptReader.ts";
import { DEFAULT_MODEL_CAPABILITIES } from "../../../../src/model/protocol/capabilities.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";

const base=dirname(fileURLToPath(import.meta.url)),repo=resolve(base,"../../../..");
const config="schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n";
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return{promise,resolve};};
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+"\n"),load=async p=>JSON.parse(await readFile(p,"utf8"));
const status=()=>execFileSync("git",["status","--short","--","src","tests"],{cwd:repo,encoding:"utf8"});
const drain=async stream=>{const events=[];for await(const e of stream)events.push(e);return events;};
const gone=pid=>{try{process.kill(pid,0);return false;}catch(e){if(e.code==="ESRCH")return true;throw e;}};
const tick=()=>new Promise(done=>setImmediate(done));
function sidecars(){return execFileSync("ps",["-axo","pid=,ppid=,command="],{encoding:"utf8"}).split("\n").map(l=>/^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter(r=>r&&Number(r[2])===process.pid&&r[3].includes("pilotdeck-agent-loop-sidecar.ts")).map(r=>({pid:Number(r[1]),argv:r[3]}));}
function check(r){
  assert.deepEqual(r.depths,[0,1]);assert.equal(r.atConstruct.childState,"active");assert.deepEqual(r.atConstruct.activations,[]);
  assert.equal(r.atConstruct.runtime.state,"active");assert.equal(r.atConstruct.runtime.leases,1);
  assert.equal(r.childModelCalls,0);assert.equal(r.after.childState,"disposed");assert.equal(r.after.rootState,"disposed");
  assert.deepEqual(r.after.activations,[]);assert.deepEqual(r.after.runtime,{state:"disposed",leases:0});
  assert.equal(r.providerDisposals.filter(d=>d.generation===1).length,1);assert.equal(new Set(r.providerDisposals.map(d=>d.generation)).size,r.providerDisposals.length);
  assert.equal(r.whileHeld.closeSettled,false);assert.equal(r.whileHeld.childState,"active");assert.deepEqual(r.whileHeld.activations,[]);
  assert.deepEqual(r.whileHeld.runtime,{state:"retired",leases:1});
  assert.equal(r.whileHeld.rootState,r.kind==="close"?"draining":"active");assert.equal(r.whileHeld.managerState,r.kind==="close"?"active":"draining");
  assert.equal(r.events.filter(e=>e.type==="start-rejected").length,1);assert.equal(r.events.some(e=>e.type==="start-fulfilled"),false);
  assert.match(r.events.find(e=>e.type==="start-rejected").message,r.kind==="close"?/aborted: session_closed/:/manager is draining/);
  assert.equal(r.registry.records.length,1);assert.equal(r.registry.records[0].state,"aborted");
  assert.equal(r.disk.root.entries.filter(e=>e.type==="turn_result"&&e.result.type==="aborted").length,1);
  assert.equal(r.disk.child.diagnostics[0].code,"transcript_missing");
  for(const p of r.providerDisposals)if(p.generation===1)assert.equal(p.states[1],"disposed");
  for(const p of r.events.filter(e=>e.type==="provider-created"&&e.generation>1))assert.match(p.stack,/createPersistentSessionStorage/);
  assert.equal(r.disk.child.entries.length,0);assert.equal(r.disk.root.diagnostics.length,0);
  assert.equal(r.sidecars.length,1);assert.equal(r.sidecars.every(p=>gone(p.pid)),true);
  assert.equal(r.closeResult.status,"fulfilled");
}
async function run(root,kind){
  await mkdir(root,{recursive:true});await writeFile(join(root,"pilotdeck.yaml"),config);
  const constructed=deferred(),release=deferred(),closingStarted=deferred(),handles=[],scopes=[],depths=[],events=[],requests=[],observed=[],storages=[],providerDisposals=[],warnings=[];
  let manager,childModelCalls=0,api,local,disposed=false,submitPromise,closePromise,generations=0;
  const originals={bind:SubagentSessionHost.prototype.bindParent,create:SubagentSessionHost.prototype.create,start:SubagentContinuationManager.prototype.start,dispose:SubagentContinuationManager.prototype.dispose};
  const runtimeSnapshot=()=>{const rt=local.registry.resolve(root);return{state:rt.runtimeState,leases:rt.sessionLeases};};
  SubagentSessionHost.prototype.bindParent=function(binding){
    const h=binding.parent,depth=binding.config.subagentDepth??0;handles.push(h);scopes.push(binding.dependencies.scope);depths.push(depth);
    h.addDisposeStartListener(reason=>{events.push({type:"dispose-start",depth,reason});if(depth===0&&kind==="close")closingStarted.resolve();});
    const dispose=h.dispose.bind(h);h.dispose=async reason=>{try{await dispose(reason);events.push({type:"dispose-end",depth,reason});}catch(e){events.push({type:"dispose-error",depth,message:e.message});throw e;}};
    return originals.bind.call(this,binding);
  };
  SubagentSessionHost.prototype.create=async function(request){const h=await originals.create.call(this,request);events.push({type:"host-created",id:h.sessionId});constructed.resolve();await release.promise;events.push({type:"host-return",id:h.sessionId});return h;};
  SubagentContinuationManager.prototype.start=function(request){manager=this;return originals.start.call(this,request).then(v=>{events.push({type:"start-fulfilled",value:v});return v;},e=>{events.push({type:"start-rejected",message:e.message});throw e;});};
  SubagentContinuationManager.prototype.dispose=function(reason){if(kind==="shutdown")closingStarted.resolve();return originals.dispose.call(this,reason);};
  const adapter={getProjectChatDir:i=>getPilotProjectChatDir(i.projectRoot,i.pilotHome),createSessionStorage(input){const s=createAgentProjectSessionStorage(input);storages.push(s);return s;}};
  const model={async *stream(request){requests.push(structuredClone(request));observed.push(...sidecars());const child=request.messages.some(m=>m.content.some(b=>b.type==="text"&&b.text==="AUDIT_CHILD"));
    if(child){childModelCalls++;throw new Error("unpublished child must not execute");}
    yield{type:"message_start",role:"assistant"};if(requests.length===1){yield{type:"tool_call_start",id:"create-child",name:"subagent"};yield{type:"tool_call_end",toolCall:{id:"create-child",name:"subagent",input:{description:"Unpublished child",prompt:"AUDIT_CHILD",subagent_type:"general-purpose"}}};yield{type:"message_end",finishReason:"tool_call"};return;}
    yield{type:"text_delta",text:"root complete"};yield{type:"message_end",finishReason:"stop"};
  },async complete(){throw new Error("unexpected auxiliary call");},getCapabilities:()=>DEFAULT_MODEL_CAPABILITIES,getMultimodal:()=>({input:["text"]}),getProviderProtocol:()=>"openai",getProviderBaseUrl:()=>undefined};
  try{
    local=createLocalGateway({projectRoot:root,fallbackProjectRoot:root,pilotHome:root,permissionMode:"bypassPermissions",nativeSessionStorage:adapter,__testModelFactory:()=>model,sessionTitleProviderFactory:()=>{const generation=++generations;events.push({type:"provider-created",generation,stack:new Error("provider construction").stack});return{providerId:"audit-no-title",async generate(){return null;},async dispose(){providerDisposals.push({generation,states:handles.map(h=>h.state),scopeStates:scopes.map(s=>s.state)});}};}});
    const server=await startGatewayServer({gateway:local.gateway,host:"127.0.0.1",port:0,token:"audit-race"});const client=new GatewayWsClient({url:server.wsUrl,token:server.token,clientName:"sdk"});await client.connect();api={remote:new RemoteGateway(client),async close(){client.close();await server.close();}};
    const request={sessionKey:"web:admission-race",projectKey:root,channelKey:"test",runId:"root-race",message:"AUDIT_ROOT",timeoutMs:25000};
    submitPromise=drain(api.remote.submitTurn(request)).then(events=>({status:"fulfilled",events}),e=>({status:"rejected",message:e.message,code:e.code}));
    await constructed.promise;
    const rt=local.registry.resolve(root),snapshot=()=>({rootState:handles[0].state,childState:handles[1].state,scopeStates:scopes.map(s=>s.state),managerState:manager.state,activations:manager.snapshot(),runtime:{state:rt.runtimeState,leases:rt.sessionLeases}});
    const atConstruct=snapshot();await api.remote.reloadExtensions({projectKey:root});
    let closeSettled=false;
    closePromise=(kind==="close"?api.remote.closeSession({sessionKey:request.sessionKey,reason:"audit-unpublished-close"}):local.dispose()).then(()=>{if(kind==="shutdown")disposed=true;return{status:"fulfilled"};},e=>({status:"rejected",message:e.message,code:e.code})).finally(()=>{closeSettled=true;});
    await closingStarted.promise;await tick();await tick();
    const whileHeld={...snapshot(),closeSettled};release.resolve();const closeResult=await closePromise,submitResult=await submitPromise;
    const after=snapshot();
    const rootStorage=storages.find(s=>s.events.snapshotState().sequence>0);assert.ok(rootStorage);
    const childStorage=createSubagentProjectSessionStorage({projectRoot:root,pilotHome:root,parentSessionId:handles[0].sessionId,sessionId:handles[1].sessionId});const paths={root:rootStorage.transcriptPath,child:childStorage.transcriptPath};await childStorage.dispose();
    const disk={root:await readTranscript(paths.root),child:await readTranscript(paths.child)};
    const registry=await load(join(root,"runs/registry.json"));
    const report={root,kind,depths,sessionIds:handles.map(h=>h.sessionId),atConstruct,whileHeld,after,events,requests,childModelCalls,providerDisposals,closeResult,submitResult,paths,disk,registry,sidecars:[...new Map(observed.map(p=>[p.pid,p])).values()]};
    await save(join(root,"report.json"),report);check(report);return{kind,whileHeld,after,start:events.filter(e=>e.type.startsWith("start-")),registryState:registry.records[0]?.state};
  }finally{
    release.resolve();if(closePromise)await closePromise;if(submitPromise)await submitPromise;
    const warn=console.warn;console.warn=(m,e)=>{warnings.push({message:String(m),error:e?.message});warn(m,e);};try{if(local&&!disposed)await local.dispose();}finally{console.warn=warn;}
    await api?.close();SubagentSessionHost.prototype.bindParent=originals.bind;SubagentSessionHost.prototype.create=originals.create;SubagentContinuationManager.prototype.start=originals.start;SubagentContinuationManager.prototype.dispose=originals.dispose;
    await save(join(root,"cleanup.json"),{states:handles.map(h=>h.state),scopeStates:scopes.map(s=>s.state),providerDisposals,warnings});
  }
}
async function verify(root){
  assert.equal(status(),(await load(join(root,"provenance.json"))).sourceStatus);
  for(const kind of["close","shutdown"]){const r=await load(join(root,kind,"report.json"));check(r);const cleanup=await load(join(root,kind,"cleanup.json"));assert.deepEqual(cleanup.states,["disposed","disposed"]);assert.deepEqual(cleanup.scopeStates,["disposed","disposed"]);assert.equal(new Set(cleanup.providerDisposals.map(d=>d.generation)).size,cleanup.providerDisposals.length);
    const s=createAgentProjectSessionStorage({projectRoot:r.root,pilotHome:r.root,sessionId:r.sessionIds[0]});try{const cold=await s.restore();assert.deepEqual(cold.entries,r.disk.root.entries);assert.equal(cold.diagnostics.length,0);}finally{await s.dispose();}
    assert.deepEqual(await load(join(root,kind,"runs/registry.json")),r.registry);assert.deepEqual((await readTranscript(r.paths.child)).entries,[]);
  }
  const rows=(await readFile(join(base,"issues.md"),"utf8")).split("\n").filter(l=>/^\| A-[A-Z0-9-]+ \|/.test(l));assert.equal(rows.length,26);assert.equal(rows.filter(l=>l.includes("reproduced-open")).length,17);assert.equal(rows.filter(l=>l.includes("conditional-contract-gap")).length,9);return{pass:true,cases:2,coldRestores:2,ledger:"26/17/9",sourceTestsStatus:"unchanged"};
}
if(process.argv[2]==="--verify")console.log(JSON.stringify(await verify(resolve(process.argv[3]))));else{
  const parent=join(base,"artifacts/subagent-admission-race");await mkdir(parent,{recursive:true});const root=await mkdtemp(join(parent,"run-"));await save(join(root,"provenance.json"),{sourceStatus:status(),node:process.version,head:execFileSync("git",["rev-parse","HEAD"],{cwd:repo,encoding:"utf8"}).trim()});
  const timer=setTimeout(()=>{console.error("audit watchdog");process.exit(2);},60000);timer.unref();try{const summary=[];for(const kind of["close","shutdown"])summary.push(await run(join(root,kind),kind));await save(join(root,"verification.json"),await verify(root));console.log(JSON.stringify({root,summary}));}catch(e){await save(join(root,"failure.json"),{message:e.message,stack:e.stack});throw e;}finally{clearTimeout(timer);}
}
