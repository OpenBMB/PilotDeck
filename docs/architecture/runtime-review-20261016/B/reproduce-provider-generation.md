# X04 prepare 后 provider generation 的真实 HTTP 对照

在本worktree根目录运行。原生provider/registry/Router/公开ModelInvokerPort执行四态：无替换、prepare后replace并等待旧代retired、prepare后unregister、旧流首个真实delta后replace。provider包装记录实际stream代号/HTTP body/status和dispose；最后一态在首delta外加本地gate，保留原生streamModel。独立child读原生invocation JSONL，核对逻辑调用和真实请求。临时SSH/目录在finally关闭删除；不改生产/测试文件。

这是C既有prepare/stream generation P2的真实provider补证，不是修复验收。没有完整AgentLoop、sidecar、deployment generation或跨重启session，不将provider退役等同旧prepared invocation已结算。

末两态通过公开host port直接调用原生dispatcher，原生Router materializer前加等待gate，对照正常/等待时cancel。正常态真实HTTP，取消态观察迟到物化仍返回及随后stream的原始终态；无TCP/stdio，不推定Loop接受了迟到候选。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseModelConfig} from './src/model/config/parseModelConfig.ts';
import {ModelInvocationProviderRegistry,createNativeModelInvocationProvider} from './src/model/providers/ModelInvocationProviderRegistry.ts';
import {createRegistryRouterModelInvocationPort} from './src/router/provider/RouterModelInvocationPort.ts';
import {createRouterRuntime} from './src/router/RouterRuntime.ts';
import {createRouterModelInvokerPort} from './src/agent/modules/llm/routerModelInvokerAdapter.ts';
import {JsonlInvocationLogSink} from './src/storage/invocationStorage.ts';
import {createHostModelInvokerPort} from './src/agent/modules/llm/hostModelInvokerPort.ts';
import {createSidecarModuleComposition} from './src/agent/modules/transport/sidecarHostModulePorts.ts';
import {createSidecarDefaultModuleDispatcher} from './src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts';
import {HostSteerCommit} from './src/agent/modules/steer/HostSteerCommit.ts';
import {HostToolCheckpoint} from './src/agent/modules/checkpoint/hostToolCheckpoint.ts';
import {createDefaultPermissionContext} from './src/permission/index.ts';
const root=await mkdtemp(join(tmpdir(),'b-provider-generation-'));
let ssh,reader;const cases=[];
async function stop(child){if(!child||child.exitCode!==null||child.signalCode!==null)return;
 const done=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');const timer=setTimeout(()=>child.kill('SIGKILL'),3000);
 try{await done;}finally{clearTimeout(timer);}}
try{
 const listener=createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 ssh=spawn('ssh',['-o','BatchMode=yes','-o','ExitOnForwardFailure=yes','-o','ConnectTimeout=10','-N','-L',`127.0.0.1:${port}:127.0.0.1:8000`,'jinan40'],{stdio:['ignore','ignore','pipe']});
 let sshError='';ssh.stderr.on('data',d=>{sshError+=d;});ssh.once('error',e=>{sshError+=e.message;});
 const url=`http://127.0.0.1:${port}/v1`;let ready=false;
 for(let n=0;n<40;n++){try{if((await fetch(url+'/models',{signal:AbortSignal.timeout(2000)})).ok){ready=true;break;}}catch{}
  assert.equal(ssh.exitCode,null,sshError);await new Promise(r=>setTimeout(r,100));}assert.ok(ready,'provider unavailable');
 const model='Qwen3.5-27B';
 const config=parseModelConfig({providers:{audit:{protocol:'openai',url,apiKey:'not-used',timeoutMs:45000,
  retry:{requestMaxRetries:0,streamMaxRetries:0},extraBody:{chat_template_kwargs:{enable_thinking:false}},models:{[model]:{capabilities:{supportsStreaming:true}}}}}});
 const storage={root:join(root,'invocations')},sink=new JsonlInvocationLogSink(storage);
 for(const scenario of ['identity','replace','unregister']){
  const registry=new ModelInvocationProviderRegistry(),used=[],http=[],disposed=[];
  function provider(tag){const native=createNativeModelInvocationProvider(config.providers.audit,{fetch:async(url,init)=>{
    const body=JSON.parse(init.body),response=await fetch(url,init);http.push({tag,status:response.status,body});return response;}});
   return {...native,async *stream(request,options){used.push(tag);yield*native.stream(request,options);},dispose:()=>{disposed.push(tag);}};}
  const old=registry.register(provider('old'));
  const router=createRouterRuntime({enabled:true,scenarios:{default:{id:'audit/'+model,provider:'audit',model}},
   fallback:{default:[],maxFallbacks:0},transientRetry:{enabled:false,maxAttempts:1,baseDelayMs:0,maxDelayMs:0},
   zeroUsageRetry:{enabled:false,maxAttempts:1},stats:{enabled:false}}, {modelInvoker:createRegistryRouterModelInvocationPort(registry)});
  try{
   const ctx={workspaceId:'b-generation',sessionId:'b-generation-session',turnId:'generation-'+scenario,runId:'generation-run-'+scenario,
    invocationId:'generation-call-'+scenario,invocationLogSink:sink};
   const port=createRouterModelInvokerPort(router);
   const request={provider:'audit',model,maxOutputTokens:64,messages:[{role:'user',content:[{type:'text',text:'Reply only B_GENERATION_OK.'}]}]};
   const prepared=await port.prepare({request,context:ctx}),snapshot=structuredClone(prepared.request);
   let currentGeneration=registry.getProviderGeneration('audit');
   if(scenario==='replace'){const replacement=registry.replace(provider('new'));await replacement.retired;currentGeneration=replacement.registration.generation;assert.deepEqual(disposed,['old']);}
   if(scenario==='unregister'){assert.equal(await registry.unregister('audit'),true);currentGeneration=registry.getProviderGeneration('audit');assert.deepEqual(disposed,['old']);}
   const events=[];let error;
   try{for await(const event of port.stream({prepared,context:ctx}))events.push(event);}catch(cause){error={name:cause.name,message:cause.message,code:cause.code};}
   assert.deepEqual(prepared.request,snapshot);
   if(scenario==='unregister'){assert.equal(http.length,0);assert.equal(used.length,0);assert.ok(error||events.some(e=>e.type==='error'));}
   else{assert.equal(error,undefined);assert.deepEqual(used,[scenario==='replace'?'new':'old']);assert.equal(http.length,1);assert.equal(http[0].status,200);assert.ok(events.some(e=>e.type==='message_end'));}
   cases.push({scenario,oldGeneration:old.generation,currentGeneration,used,http,error,
    events:events.map(e=>({type:e.type,text:e.text,error:e.error,finishReason:e.finishReason})),disposedBeforeShutdown:[...disposed],prepared:snapshot,logicalCallId:ctx.invocationId});
  }finally{await router.shutdown();await registry.dispose();assert.deepEqual(disposed,scenario==='replace'?['old','new']:['old']);}
 }
 {
  const registry=new ModelInvocationProviderRegistry(),used=[],http=[],disposed=[];
  let releaseOld,signalOld,retiredDone=false;
  const oldGate=new Promise(r=>{releaseOld=r;}),oldStarted=new Promise(r=>{signalOld=r;});
  function provider(tag){const native=createNativeModelInvocationProvider(config.providers.audit,{fetch:async(url,init)=>{
    const body=JSON.parse(init.body),response=await fetch(url,init);http.push({tag,status:response.status,body});return response;}});
   return {...native,async *stream(request,options){used.push(tag);let gated=false;for await(const event of native.stream(request,options)){
     if(tag==='old'&&!gated&&event.type==='text_delta'){gated=true;signalOld();await oldGate;}yield event;
    }},dispose:()=>{disposed.push(tag);}};}
  const old=registry.register(provider('old'));
  const router=createRouterRuntime({enabled:true,scenarios:{default:{id:'audit/'+model,provider:'audit',model}},
   fallback:{default:[],maxFallbacks:0},transientRetry:{enabled:false,maxAttempts:1,baseDelayMs:0,maxDelayMs:0},
   zeroUsageRetry:{enabled:false,maxAttempts:1},stats:{enabled:false}}, {modelInvoker:createRegistryRouterModelInvocationPort(registry)});
  let oldRun,retired;
  try{
   const port=createRouterModelInvokerPort(router),request={provider:'audit',model,maxOutputTokens:64,
    messages:[{role:'user',content:[{type:'text',text:'Reply only B_GENERATION_OK.'}]}]};
   const context=index=>({workspaceId:'b-generation',sessionId:'b-generation-session',turnId:'generation-active-'+index,
    runId:'generation-active-run-'+index,invocationId:'generation-active-call-'+index,invocationLogSink:sink});
   const ctx=context('old'),prepared=await port.prepare({request,context:ctx}),oldEvents=[];
   oldRun=(async()=>{for await(const event of port.stream({prepared,context:ctx}))oldEvents.push(event);})();
   const deadline=setTimeout(()=>releaseOld(),45000);
   try{await Promise.race([oldStarted,oldRun.then(()=>{throw Error('old stream ended before gate');})]);
    const replacement=registry.replace(provider('new'));retired=replacement.retired.then(()=>{retiredDone=true;});
    await Promise.resolve();assert.equal(retiredDone,false);assert.deepEqual(disposed,[]);
    const newContext=context('new'),newPrepared=await port.prepare({request,context:newContext}),newEvents=[];
    for await(const event of port.stream({prepared:newPrepared,context:newContext}))newEvents.push(event);
    assert.deepEqual(used,['old','new']);assert.equal(retiredDone,false);
    let registryDisposed=false;
    const disposal=registry.dispose().then(()=>{registryDisposed=true;});
    let timer;try{await Promise.race([disposal,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('registry disposal waited old gate')),5000);})]);}finally{clearTimeout(timer);}
    assert.equal(registryDisposed,true);assert.equal(retiredDone,false);assert.deepEqual(disposed,['new']);
    const beforeRelease={registryDisposed,retiredDone,disposed:[...disposed]};
    releaseOld();await oldRun;await retired;
    assert.deepEqual(disposed,['new','old']);assert.equal(http.length,2);assert.ok(http.every(r=>r.status===200));
    assert.ok(oldEvents.some(e=>e.type==='message_end'));assert.ok(newEvents.some(e=>e.type==='message_end'));
    cases.push({scenario:'active-replace',oldGeneration:old.generation,currentGeneration:replacement.registration.generation,used,http,
     beforeRelease,afterRelease:{retiredDone,disposed:[...disposed]},oldLogicalCallId:ctx.invocationId,newLogicalCallId:newContext.invocationId,
     oldText:oldEvents.filter(e=>e.type==='text_delta').map(e=>e.text).join(''),newText:newEvents.filter(e=>e.type==='text_delta').map(e=>e.text).join('')});
   }finally{clearTimeout(deadline);}
  }finally{releaseOld();await oldRun?.catch(()=>undefined);await retired?.catch(()=>undefined);await router.shutdown();await registry.dispose();}
 }
 for(const cancelled of [false,true]){
  const registry=new ModelInvocationProviderRegistry(),http=[],calls=[];
  registry.register(createNativeModelInvocationProvider(config.providers.audit,{fetch:async(url,init)=>{
   const body=JSON.parse(init.body),response=await fetch(url,init);http.push({status:response.status,body});return response;}}));
  const router=createRouterRuntime({enabled:true,scenarios:{default:{id:'audit/'+model,provider:'audit',model}},
   fallback:{default:[],maxFallbacks:0},transientRetry:{enabled:false,maxAttempts:1,baseDelayMs:0,maxDelayMs:0},
   zeroUsageRetry:{enabled:false,maxAttempts:1},stats:{enabled:false}}, {modelInvoker:createRegistryRouterModelInvocationPort(registry)});
  const controller=new AbortController();let releaseGate,enteredGate;
  const gate=new Promise(r=>{releaseGate=r;}),entered=new Promise(r=>{enteredGate=r;});
  const ctx={workspaceId:'b-generation',sessionId:'b-generation-session',turnId:'materialize-'+cancelled,runId:'materialize-run-'+cancelled,
   invocationId:'materialize-call-'+cancelled,abortSignal:controller.signal,invocationLogSink:sink};
  const runtimeConfig={provider:'audit',model,cwd:root,permissionMode:'default',permissionContext:createDefaultPermissionContext({cwd:root})};
  const dispatcher=createSidecarDefaultModuleDispatcher({config:runtimeConfig,input:{turn:{sessionId:ctx.sessionId,turnId:ctx.turnId,messages:[]},execution:{workspaceId:ctx.workspaceId,abortSignal:controller.signal},host:{invocationLogSink:sink}},
   steerCommit:new HostSteerCommit(undefined,m=>m),checkpoint:new HostToolCheckpoint({}),capabilityResultObserver:{onCapabilityResults:async()=>{}},planTodoHandler:async()=>({}),
   modules:createSidecarModuleComposition({model:createRouterModelInvokerPort(router),routing:{materializeRequest:async(prepared,request)=>{
    enteredGate();await gate;return router.materializeRequest(prepared.opaque,request);}},toolExecution:{list:()=>[],executeAll:async()=>[]}})});
  try{
   const port=createHostModelInvokerPort(async call=>{calls.push({operation:call.payload.operation,hasAbortSignal:!!call.abortSignal,aborted:call.abortSignal?.aborted??false});
    const payload=await dispatcher.handlers.model({...call,kind:'request',messageId:call.requestId,method:'call'});
    return {kind:'response',messageId:'response-'+call.requestId,inReplyTo:call.requestId,ok:true,payload};
   },{methods:['prepare','materialize_prepared_request','stream_next','close_stream']});
   const request={provider:'audit',model,maxOutputTokens:64,messages:[{role:'user',content:[{type:'text',text:'Reply only B_GENERATION_OK.'}]}]};
   const prepared=await port.prepare({request,context:ctx});
   const pending=port.materializePreparedRequest(prepared,request);await entered;
   if(cancelled)controller.abort('B_CANCEL_MATERIALIZATION_GATE');
   releaseGate();const materialized=await pending,events=[];let error;
   try{for await(const event of port.stream({prepared:{...prepared,request:materialized},context:ctx}))events.push(event);}catch(cause){error={name:cause.name,message:cause.message};}
   assert.deepEqual(materialized.messages,request.messages);assert.equal(calls[0].hasAbortSignal,true);
   assert.equal(calls.find(c=>c.operation==='materialize_prepared_request').hasAbortSignal,false);
   if(cancelled){assert.equal(http.length,0);assert.ok(!events.some(e=>e.type==='text_delta'));}
   else{assert.equal(http.length,1);assert.equal(http[0].status,200);assert.ok(events.some(e=>e.type==='message_end'));}
   cases.push({scenario:'materialize-'+cancelled,aborted:controller.signal.aborted,materializedReturned:true,calls,http,error,events:events.map(e=>({type:e.type,error:e.error})),logicalCallId:ctx.invocationId});
  }finally{releaseGate();await dispatcher.dispose();await router.shutdown();await registry.dispose();}
 }
 const code=`import{readdir,readFile}from'node:fs/promises';import{join}from'node:path';
 async function scan(path){const records=[];for(const e of await readdir(path,{withFileTypes:true})){
  const p=join(path,e.name);if(e.isDirectory()){if(e.name!=='.pending')records.push(...await scan(p));}
  else if(e.name.endsWith('.jsonl'))for(const line of(await readFile(p,'utf8')).split('\\n').filter(Boolean))records.push(JSON.parse(line));
 }return records;}console.log(JSON.stringify({pid:process.pid,records:await scan(process.env.B_GENERATION_LOGS)}));`;
 reader=spawn(process.execPath,['--input-type=module'],{env:{...process.env,B_GENERATION_LOGS:storage.root},stdio:['pipe','pipe','pipe']});
 const done=new Promise((r,j)=>{reader.once('exit',(code,signal)=>r({code,signal}));reader.once('error',j);});
 let out='',err='';reader.stdout.on('data',d=>{out+=d;});reader.stderr.on('data',d=>{err+=d;});reader.stdin.end(code);
 const timer=setTimeout(()=>reader.kill('SIGKILL'),15000);let exit;try{exit=await done;}finally{clearTimeout(timer);}assert.equal(exit.code,0,err);
 const disk=JSON.parse(out);assert.notEqual(disk.pid,process.pid);assert.equal(disk.records.length,5);
 for(const scenario of ['identity','replace']){const item=cases.find(c=>c.scenario===scenario),logs=disk.records.filter(r=>r.logicalCallId===item.logicalCallId);
  assert.equal(logs.length,1);assert.equal(logs[0].outcome,'success');assert.equal(logs[0].httpStatus,200);assert.deepEqual(JSON.parse(logs[0].requestBody).messages,item.http[0].body.messages);}
 const active=cases.find(c=>c.scenario==='active-replace');
 for(const [index,id] of [active.oldLogicalCallId,active.newLogicalCallId].entries()){
  const logs=disk.records.filter(r=>r.logicalCallId===id);assert.equal(logs.length,1);assert.equal(logs[0].outcome,'success');
  assert.deepEqual(JSON.parse(logs[0].requestBody).messages,active.http[index].body.messages);
 }
 const materialize=cases.find(c=>c.scenario==='materialize-false');
 const materializeLogs=disk.records.filter(r=>r.logicalCallId===materialize.logicalCallId);
 assert.equal(materializeLogs.length,1);assert.equal(materializeLogs[0].outcome,'success');
 assert.deepEqual(JSON.parse(materializeLogs[0].requestBody).messages,materialize.http[0].body.messages);
 console.log('B_PROVIDER_GENERATION '+JSON.stringify({pid:process.pid,cases,disk:{pid:disk.pid,records:disk.records.map(({responseBody,...record})=>record)}}));
 console.log('B_PROVIDER_GENERATION_OBSERVED pass');
}finally{await stop(reader);await stop(ssh);await rm(root,{recursive:true,force:true});console.log('B_PROVIDER_GENERATION_CLEANUP '+JSON.stringify({reader:reader?.exitCode,ssh:ssh?.exitCode,sshSignal:ssh?.signalCode}));}
JS
```
