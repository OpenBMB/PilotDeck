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

const base=dirname(fileURLToPath(import.meta.url)),repo=resolve(base,"../../../..");
const concurrent=process.argv.includes("--concurrent");
const config="schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n";
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return{promise,resolve};};
const save=(path,value)=>writeFile(path,JSON.stringify(value,null,2)+"\n"),load=async path=>JSON.parse(await readFile(path,"utf8"));
const sourceStatus=()=>execFileSync("git",["status","--short","--","src","tests"],{cwd:repo,encoding:"utf8"});
const drain=async stream=>{const events=[];for await(const event of stream)events.push(event);return events;};
function sidecars(){return execFileSync("ps",["-axo","pid=,ppid=,command="],{encoding:"utf8"}).trim().split("\n").map(l=>/^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter(r=>Number(r[2])===process.pid&&r[3].includes("pilotdeck-agent-loop-sidecar.ts")).map(r=>({pid:Number(r[1]),argv:r[3]}));}
function gone(pid){try{process.kill(pid,0);return false;}catch(e){if(e.code==="ESRCH")return true;throw e;}}
function check(r){
  assert.deepEqual(r.initial,{state:"active",leases:2});assert.deepEqual(r.retired,{state:"retired",leases:2});
  if(r.concurrent){
    assert.deepEqual(r.disposeGate,{state:"retired",leases:0,disposals:[1]});
    assert.deepEqual(r.afterClose,{state:"disposed",leases:0,disposals:[1]});
    assert.equal(r.settledAtGate.includes(false),true);
    assert.equal(r.closeResults[0].status,r.closeResults[2].status);
    const rejected=r.closeResults.filter(x=>x.status==="rejected");
    assert.equal(rejected.length>0,r.kind==="reject");
    assert.equal(r.repeatClose.status,"fulfilled");
    assert.equal(r.providerFactories,2);assert.equal(r.requests.length,3);assert.equal(r.signalsAborted.some(Boolean),false);
    assert.equal(r.aMemory.entries.length,17);assert.equal(r.bMemory.entries.length,17);
    assert.equal(r.aDisk.entries.some(e=>e.metadata?.aiTitle==="old a title"),false);
    assert.equal(r.bDisk.entries.some(e=>e.metadata?.aiTitle==="old b title"),false);
    assert.equal(r.bDisk.entries.length,16);
    assert.equal(r.aDisk.entries.filter(e=>e.type==="turn_result"&&e.result.type==="success").length,2);
    assert.equal(r.runs.every(x=>x.record.state==="completed"),true);
    for(const x of r.runs)assert.deepEqual(x.replay,x.saved.events.map(e=>e.event));
    assert.equal(r.sidecars.length,3);assert.equal(r.sidecarsGone,true);return;
  }
  assert.deepEqual(r.partial,{oldState:"retired",oldLeases:1,newState:"active",newLeases:1,same:false,disposals:[]});
  assert.deepEqual(r.closed,{oldState:"disposed",oldLeases:0,newState:"active",newLeases:1,disposals:[1]});
  assert.equal(r.providerFactories,2);assert.equal(r.requests.length,3);assert.equal(r.signalsAborted.some(Boolean),false);
  assert.equal(r.aLate.length,1);assert.equal(r.aDisk.entries.some(e=>e.metadata?.aiTitle==="old a title"),false);
  assert.equal(r.bLate.length,1);assert.equal(r.bDisk.entries.some(e=>e.metadata?.aiTitle==="old b title"),r.kind==="before-last-close");
  assert.equal(r.aLate[0].sequence,17);assert.equal(r.bLate[0].sequence,17);
  assert.equal(r.aDisk.entries.find(e=>e.sequence===17).type,"turn_started");
  assert.notEqual(r.aDisk.entries.find(e=>e.sequence===17).entryId,r.aLate[0].entryId);
  assert.equal(r.aMemory.entries.length,17);assert.equal(r.bMemory.entries.length,17);
  assert.deepEqual(r.aMemory.entries.slice(0,16),r.aDisk.entries.slice(0,16));
  assert.deepEqual(r.bMemory.entries.slice(0,16),r.bDisk.entries.slice(0,16));
  assert.equal(r.bDisk.entries.length,r.kind==="before-last-close"?17:16);
  assert.equal(r.aDisk.entries.filter(e=>e.type==="turn_result"&&e.result.type==="success").length,2);
  assert.equal(r.bDisk.entries.filter(e=>e.type==="turn_result"&&e.result.type==="success").length,1);
  assert.deepEqual(r.afterADisk.entries,r.afterADiskBefore.entries);
  assert.equal(r.runs.every(x=>x.record.state==="completed"),true);
  for(const x of r.runs)assert.deepEqual(x.replay,x.saved.events.map(e=>e.event));
  assert.equal(r.sidecars.length,3);assert.equal(r.sidecarsGone,true);
}
async function run(root,kind){
  await mkdir(root,{recursive:true});await writeFile(join(root,"pilotdeck.yaml"),config);
  const gateA=deferred(),gateB=deferred(),doneA=deferred(),doneB=deferred(),disposeEntered=deferred(),disposeRelease=deferred(),storages=[],requests=[],observed=[],disposals=[],signals=[],titleCalls=[];
  let providerFactories=0,api;
  const adapter={getProjectChatDir:i=>getPilotProjectChatDir(i.projectRoot,i.pilotHome),createSessionStorage(input){const storage=createAgentProjectSessionStorage(input);storages.push(storage);
    const record=storage.transcript.recordSessionMetadata.bind(storage.transcript);storage.transcript.recordSessionMetadata=async(...args)=>{try{return await record(...args);}finally{if(args[2].aiTitle==="old a title")doneA.resolve();if(args[2].aiTitle==="old b title")doneB.resolve();}};return storage;}};
  const model={async *stream(request){requests.push(structuredClone(request));observed.push(...sidecars());yield{type:"text_delta",text:"lease answer"};yield{type:"message_end",finishReason:"stop"};},async complete(){throw new Error("unexpected auxiliary call");},getCapabilities:()=>DEFAULT_MODEL_CAPABILITIES,getMultimodal:()=>({input:["text"]}),getProviderProtocol:()=>"openai",getProviderBaseUrl:()=>undefined};
  const local=createLocalGateway({projectRoot:root,fallbackProjectRoot:root,pilotHome:root,permissionMode:"bypassPermissions",nativeSessionStorage:adapter,__testModelFactory:()=>model,
    sessionTitleProviderFactory:()=>{const generation=++providerFactories;return{providerId:"audit-lease-title",async generate(input){titleCalls.push({generation,turnId:input.turnId,sessionId:input.sessionId});signals.push(input.signal);if(generation===2)return null;return await(input.sessionId.endsWith("-a")?gateA.promise:gateB.promise);},async dispose(){disposals.push(generation);if(concurrent&&generation===1){disposeEntered.resolve();await disposeRelease.promise;if(kind==="reject")throw new Error("audit last provider cleanup rejection");}}};}});
  const input=(name,runId)=>({sessionKey:`web:lease-${name}`,projectKey:root,channelKey:"test",runId,message:`${runId} input`,timeoutMs:15000});
  try{
    const server=await startGatewayServer({gateway:local.gateway,host:"127.0.0.1",port:0,token:"audit-leases"});const client=new GatewayWsClient({url:server.wsUrl,token:server.token,clientName:"sdk"});await client.connect();api={remote:new RemoteGateway(client),async close(){client.close();await server.close();}};
    const a=input("a","a-original"),b=input("b","b-original"),next=input("a","a-next");
    const submit=async request=>{const events=await drain(api.remote.submitTurn(request));assert.equal((await api.remote.runGet(request)).state,"completed",JSON.stringify(events));};
    await submit(a);await submit(b);
    const oldA=storages.find(s=>s.events.snapshotState().sequence>0&&s.transcriptPath.endsWith("web:lease-a.jsonl"));
    const oldB=storages.find(s=>s.events.snapshotState().sequence>0&&s.transcriptPath.endsWith("web:lease-b.jsonl"));assert.ok(oldA);assert.ok(oldB);
    const old=local.registry.resolve(root),initial={state:old.runtimeState,leases:old.sessionLeases};
    await api.remote.reloadExtensions({projectKey:root});const retired={state:old.runtimeState,leases:old.sessionLeases};
    if(concurrent){
      const settled=[false,false,false],keys=[a.sessionKey,b.sessionKey,a.sessionKey];
      const closing=keys.map((sessionKey,i)=>api.remote.closeSession({sessionKey,reason:"audit-concurrent-close"}).then(()=>({status:"fulfilled"}),error=>({status:"rejected",message:error.message,code:error.code})).finally(()=>{settled[i]=true;}));
      await disposeEntered.promise;
      const disposeGate={state:old.runtimeState,leases:old.sessionLeases,disposals:[...disposals]},settledAtGate=[...settled];
      disposeRelease.resolve();const closeResults=await Promise.all(closing);
      const afterClose={state:old.runtimeState,leases:old.sessionLeases,disposals:[...disposals]};
      const repeatClose=await api.remote.closeSession({sessionKey:b.sessionKey}).then(()=>({status:"fulfilled"}),e=>({status:"rejected",message:e.message}));
      gateA.resolve("old a title");gateB.resolve("old b title");await Promise.all([doneA.promise,doneB.promise]);
      const aMemory=await oldA.events.read(),bMemory=await oldB.events.read();
      await submit(next);const aDisk=await readTranscript(oldA.transcriptPath),bDisk=await readTranscript(oldB.transcriptPath);
      const runs=[];for(const request of[a,b,next])runs.push({request,record:await api.remote.runGet(request),saved:await api.remote.runEvents(request),replay:await drain(api.remote.submitTurn(request))});
      const report={concurrent:true,kind,root,initial,retired,disposeGate,settledAtGate,closeResults,afterClose,repeatClose,providerFactories,requests,titleCalls,signalsAborted:signals.map(s=>s.aborted),aMemory,bMemory,aDisk,bDisk,runs,paths:{a:oldA.transcriptPath,b:oldB.transcriptPath},sidecars:observed,sidecarsGone:observed.every(s=>gone(s.pid))};
      await save(join(root,"report.json"),report);check(report);return{kind,closeResults:closeResults.map(x=>x.status),disposeCalls:disposals.length};
    }
    await submit(next);const current=local.registry.resolve(root);
    const partial={oldState:old.runtimeState,oldLeases:old.sessionLeases,newState:current.runtimeState,newLeases:current.sessionLeases,same:old===current,disposals:[...disposals]};
    const afterADiskBefore=await readTranscript(oldA.transcriptPath);gateA.resolve("old a title");await doneA.promise;
    const afterADisk=await readTranscript(oldA.transcriptPath);
    if(kind==="before-last-close"){gateB.resolve("old b title");await doneB.promise;}
    await api.remote.closeSession({sessionKey:b.sessionKey,reason:"audit-last-lease"});
    const closed={oldState:old.runtimeState,oldLeases:old.sessionLeases,newState:current.runtimeState,newLeases:current.sessionLeases,disposals:[...disposals]};
    gateB.resolve("old b title");await doneB.promise;
    const aMemory=await oldA.events.read(),bMemory=await oldB.events.read(),aDisk=await readTranscript(oldA.transcriptPath),bDisk=await readTranscript(oldB.transcriptPath);
    const runs=[];for(const request of[a,b,next])runs.push({request,record:await api.remote.runGet(request),saved:await api.remote.runEvents(request),replay:await drain(api.remote.submitTurn(request))});
    const report={kind,root,initial,retired,partial,closed,providerFactories,requests,titleCalls,signalsAborted:signals.map(s=>s.aborted),afterADiskBefore,afterADisk,aMemory,bMemory,aDisk,bDisk,
      aLate:aMemory.entries.filter(e=>e.metadata?.aiTitle==="old a title"),bLate:bMemory.entries.filter(e=>e.metadata?.aiTitle==="old b title"),runs,paths:{a:oldA.transcriptPath,b:oldB.transcriptPath},sidecars:observed,sidecarsGone:observed.every(s=>gone(s.pid))};
    await save(join(root,"report.json"),report);check(report);return{kind,oldLeases:[2,1,0],bTitleDurable:kind==="before-last-close"};
  }finally{gateA.resolve(null);gateB.resolve(null);disposeRelease.resolve();await api?.close();
    const warnings=[],warn=console.warn;
    if(concurrent)console.warn=(message,error)=>{warnings.push({message:String(message),error:error?.message});warn(message,error);};
    try{await local.dispose();}finally{console.warn=warn;}
    for(const s of storages)await s.dispose();
    if(concurrent)await save(join(root,"cleanup.json"),{warnings,disposals:[...disposals]});}
}
async function verify(root){const provenance=await load(join(root,"provenance.json"));assert.equal(sourceStatus(),provenance.sourceStatus);for(const kind of provenance.concurrent?["normal","reject"]:["before-last-close","after-last-close"]){const r=await load(join(root,kind,"report.json"));check(r);
    if(r.concurrent){const cleanup=await load(join(root,kind,"cleanup.json"));assert.deepEqual(cleanup.disposals,[1,2]);assert.equal(cleanup.warnings.some(w=>w.message.includes("shut down session router")),kind==="reject");}
    for(const name of["a","b"]){const s=createAgentProjectSessionStorage({projectRoot:r.root,pilotHome:r.root,sessionId:`web:lease-${name}`});try{const cold=await s.restore();assert.deepEqual(cold.entries,r[`${name}Disk`].entries);assert.equal(cold.diagnostics.length,0);assert.deepEqual((await readTranscript(r.paths[name])).entries,cold.entries);}finally{await s.dispose();}}for(const p of r.sidecars)assert.equal(gone(p.pid),true);}
  const rows=(await readFile(join(base,"issues.md"),"utf8")).split("\n").filter(l=>/^\| A-[A-Z0-9-]+ \|/.test(l));assert.equal(rows.length,26);assert.equal(rows.filter(l=>l.includes("reproduced-open")).length,17);assert.equal(rows.filter(l=>l.includes("conditional-contract-gap")).length,9);return{pass:true,cases:2,turns:6,ledger:"26/17/9",sourceTestsStatus:"unchanged"};}
if(process.argv[2]==="--verify")console.log(JSON.stringify(await verify(resolve(process.argv[3]))));else{const parent=join(base,concurrent?"artifacts/title-generation-concurrent":"artifacts/title-generation-leases");await mkdir(parent,{recursive:true});const root=await mkdtemp(join(parent,"run-"));await save(join(root,"provenance.json"),{concurrent,node:process.version,sourceStatus:sourceStatus(),head:execFileSync("git",["rev-parse","HEAD"],{cwd:repo,encoding:"utf8"}).trim()});const timer=setTimeout(()=>{console.error("audit watchdog");process.exit(2);},60000);timer.unref();try{const summary=[];for(const kind of concurrent?["normal","reject"]:["before-last-close","after-last-close"])summary.push(await run(join(root,kind),kind));await save(join(root,"verification.json"),await verify(root));console.log(JSON.stringify({root,summary}));}catch(error){await save(join(root,"failure.json"),{message:error.message,stack:error.stack});throw error;}finally{clearTimeout(timer);}}
