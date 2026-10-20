# X04 独立 sidecar 路由后物化的取消与断连

在本worktree根目录运行。需要jinan40 SSH和当前Qwen provider。原默认sidecar factory运行于独立Node进程，host使用原生Router/registry/provider、DefaultContextRuntime及JSONL writer；prepare包装只将routed窗口改为65536（原131072）并设置toolChoice none，触发默认auto-compaction插件的routed预算物化，不伪造compacted结果。先执行原对象/浅复制/structuredClone的公开端口对照，再跑独立sidecar。

原计划四态baseline/disconnect/cancel/cancel_disconnect；当前默认路径物化前已因prepared绑定丢失失败，严格默认断言仍失败，不能以它证明物化取消/断连。`B_MATERIALIZE_BINDING_OBSERVE=1`只允许baseline，观察默认Loop日志反例与真实模型success，绿色不是物化通过。保留其它mode供后续修复后复验，当前禁止在观察模式运行它们。显式resume/ack/cancel/receipts能力区别于生产CLI默认。独立reader恢复operation ledger、读原JSONL及trace；provider日志经独立原生JSONL读取，不假设query可关联。只写B和新临时目录，finally清理。

`B_MATERIALIZE_DIRECT=1 B_MATERIALIZE_MODES=baseline,disconnect,cancel,cancel_disconnect`在独立child内、默认Loop.run前使用公开host port完成一组额外prepare→原对象materialize；不会修补默认Loop或丢失的绑定。该调用使用同execute identity/signal和原生host dispatcher/Router，仅用于跨进程传输边，不称默认Loop预算物化已成功。默认Loop后续仍保留已知绑定诊断；取消态是否启动Loop/provider由实际结果决定。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createAgentLoopSidecarRuntimeFactory,createTcpAgentLoopSidecarConnectionFactory} from './src/agent/index.ts';
import {createAgentSession} from './src/agent/session/createAgentSession.ts';
import {DefaultContextRuntime} from './src/context/DefaultContextRuntime.ts';
import {createDefaultPermissionContext} from './src/permission/index.ts';
import {JsonlTranscriptWriter} from './src/session/transcript/JsonlTranscriptWriter.ts';
import {parseModelConfig} from './src/model/config/parseModelConfig.ts';
import {ModelInvocationProviderRegistry,createNativeModelInvocationProvider} from './src/model/providers/ModelInvocationProviderRegistry.ts';
import {createRouterRuntime} from './src/router/RouterRuntime.ts';
import {createRegistryRouterModelInvocationPort} from './src/router/provider/RouterModelInvocationPort.ts';
import {createRouterModelInvokerPort} from './src/agent/modules/llm/routerModelInvokerAdapter.ts';
import {RuntimeObservation} from './src/agent/runtime/observation/RuntimeObservation.ts';
import {JsonlRuntimeTraceSink} from './src/agent/runtime/observation/TraceStore.ts';
import {JsonlInvocationLogSink} from './src/storage/invocationStorage.ts';
import {createHostModelInvokerPort} from './src/agent/modules/llm/hostModelInvokerPort.ts';
for(const variant of ['original','spread','clone']){
 const calls=[],port=createHostModelInvokerPort(async call=>{calls.push(call.payload.operation);return{kind:'response',messageId:'probe-response',inReplyTo:'probe-request',ok:true,
  payload:call.payload.operation==='prepare'?{prepared:{request:call.payload.request,provider:'audit',model:'Qwen3.5-27B'}}:{request:call.payload.request}};},
  {methods:['prepare','materialize_prepared_request']});
 const request={provider:'audit',model:'Qwen3.5-27B',messages:[{role:'user',content:[{type:'text',text:'binding probe'}]}]},controller=new AbortController();
 const prepared=await port.prepare({request,context:{runId:'binding-run',sessionId:'binding-session',turnId:'binding-turn',abortSignal:controller.signal}});
 let error;try{await port.materializePreparedRequest(variant==='original'?prepared:variant==='spread'?{...prepared}:structuredClone(prepared),request);}catch(cause){error=cause.message;}
 assert.deepEqual(calls,variant==='original'?['prepare','materialize_prepared_request']:['prepare']);
 if(variant!=='original')assert.equal(error,'Prepared invocation is not bound to a host model request.');
 console.log('B_MATERIALIZE_BINDING '+JSON.stringify({variant,calls,error}));
}
const root=await mkdtemp(join(tmpdir(),'b-sidecar-materialize-')),src=new URL('./src/',import.meta.url).href;
const children=[];let tunnel;
function start(code,env={}){
 const child=spawn(process.execPath,['--import','tsx','--input-type=module'],{env:{...process.env,...env},stdio:['pipe','pipe','pipe']});
 const record={child,lines:[],stderr:'',done:undefined};record.exit=new Promise((r,j)=>{child.once('error',j);child.once('exit',(code,signal)=>{record.done={code,signal};r(record.done);});});
 createInterface({input:child.stdout}).on('line',line=>{try{record.lines.push(JSON.parse(line));}catch{record.lines.push({raw:line});}});
 child.stderr.on('data',d=>{record.stderr+=d;});children.push(record);child.stdin.end(code);return record;
}
async function stop(record){if(!record||record.done)return;record.child.kill('SIGTERM');const timer=setTimeout(()=>record.child.kill('SIGKILL'),3000);try{await record.exit;}finally{clearTimeout(timer);}}
async function wait(check,label){const end=Date.now()+20000;while(Date.now()<end){const value=check();if(value)return value;await new Promise(r=>setTimeout(r,20));}throw Error('timeout '+label);}
const childCode=`
import {AgentLoopSidecarServer,AgentLoopSidecarTcpServer} from '${src}agent/index.ts';
import {createSidecarExecution} from '${src}cli/pilotdeck-agent-loop-default-factory.ts';
import {createHostModelInvokerPort} from '${src}agent/modules/llm/hostModelInvokerPort.ts';
import {LoopPluginRuntime} from '${src}agent/loop/plugins/LoopPluginRuntime.ts';
const dispatch=LoopPluginRuntime.prototype.dispatch;
LoopPluginRuntime.prototype.dispatch=async function*(stage,frame){
 if(stage==='requestRouted')console.log(JSON.stringify({kind:'routed',maxContextTokens:frame.prepared?.maxContextTokens,units:this.describeUnits().filter(u=>u.stage===stage)}));
 return yield*dispatch.call(this,stage,frame);
};
const capabilities={capabilitiesVersion:'2.0',agentLoopPlugins:2,runtimeCommitReceipts:1,runtimeObservation:1,methods:[
 {name:'execute',enabled:true,profiles:['streaming'],resumeSupport:'streaming',cancel:true},{name:'resume',enabled:true},{name:'ack',enabled:true},{name:'cancel',enabled:true},{name:'status',enabled:true}]};
const sidecar=new AgentLoopSidecarServer(async input=>{
 console.log(JSON.stringify({kind:'factory',pid:process.pid,operationId:input.request.operationId}));
 const original=input.callModule;
 const callModule=async call=>{
  const materialize=call.module==='model'&&call.payload?.operation==='materialize_prepared_request';
  if(materialize)console.log(JSON.stringify({kind:'materialize_sent',pid:process.pid,hasSignal:!!call.abortSignal,signalAborted:call.abortSignal?.aborted??false,executionAborted:input.abortSignal.aborted}));
  const result=await original(call);
  if(call.module==='model'&&call.payload?.operation==='prepare')console.log(JSON.stringify({kind:'prepared',maxContextTokens:result.payload?.prepared?.maxContextTokens}));
  if(call.module==='context'&&call.payload?.operation==='try_auto_compact')console.log(JSON.stringify({kind:'budget',stage:call.payload.input?.budgetProjection?.stage,maxContextTokens:call.payload.input?.maxContextTokens}));
  if(materialize)console.log(JSON.stringify({kind:'materialize_returned',pid:process.pid,ok:result.ok,executionAborted:input.abortSignal.aborted}));
  return result;
 };
 const execution=await createSidecarExecution({...input,callModule});
 if(process.env.B_MATERIALIZE_DIRECT==='1'){
  const run=execution.loop.run.bind(execution.loop);
  execution.loop.run=async function*(...args){
   const port=createHostModelInvokerPort(callModule,{methods:['prepare','materialize_prepared_request']});
   const context={runId:input.request.runId,operationId:input.request.operationId,sessionId:input.request.sessionId,turnId:input.request.turnId,
    invocationId:'direct-materialize-'+input.request.operationId,abortSignal:input.abortSignal};
   const request={provider:'audit',model:'Qwen3.5-27B',maxOutputTokens:128,messages:[{role:'user',content:[{type:'text',text:'Reply only B_SIDECAR_MATERIALIZE_OK.'}]}]};
   try{const prepared=await port.prepare({request,context});const materialized=await port.materializePreparedRequest(prepared,request);
    console.log(JSON.stringify({kind:'direct_materialized',pid:process.pid,executionAborted:input.abortSignal.aborted,messages:materialized.messages}));
   }catch(error){console.log(JSON.stringify({kind:'direct_materialize_error',pid:process.pid,executionAborted:input.abortSignal.aborted,error:error.message}));throw error;}
   return yield*run(...args);
  };
 }
 return execution;
},{capabilities,moduleInstanceId:process.env.B_MATERIALIZE_INSTANCE});
const tcp=new AgentLoopSidecarTcpServer(sidecar);const address=await tcp.listen({port:0});
console.log(JSON.stringify({kind:'ready',pid:process.pid,address}));
process.on('SIGTERM',()=>{void tcp.close().then(()=>process.exit(0));});
`;
const readerCode=`
import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
import {SessionAgentLoopOperationLedger} from '${src}agent/modules/transport/sessionOperationLedger.ts';
import {queryRuntimeTrace} from '${src}agent/runtime/observation/TraceStore.ts';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
async function logs(path){const records=[];for(const e of await readdir(path,{withFileTypes:true})){const p=join(path,e.name);
 if(e.isDirectory()&&e.name!=='.pending')records.push(...await logs(p));else if(e.isFile()&&e.name==='invocations.jsonl')for(const line of(await readFile(p,'utf8')).split('\\n').filter(Boolean))records.push(JSON.parse(line));}return records;}
const disk=await readTranscript(process.env.B_MATERIALIZE_TRANSCRIPT);
const operations=disk.entries.filter(e=>e.type.startsWith('agent_loop_operation_')),started=operations.find(e=>e.type==='agent_loop_operation_started');
const ledger=new SessionAgentLoopOperationLedger({sessionId:started.sessionId,transcript:{},restoredEntries:disk.entries});
const recovery=ledger.recover({...started,requestId:'independent-query'});
const traceConfig=JSON.parse(process.env.B_MATERIALIZE_TRACE),scope=JSON.parse(process.env.B_MATERIALIZE_SCOPE),trace=await queryRuntimeTrace(traceConfig,scope);
const provider=(await logs(traceConfig.root)).filter(log=>log.workspaceId===scope.workspaceId&&log.sessionId===scope.sessionId&&log.turnId===scope.turnId);
console.log(JSON.stringify({kind:'disk',pid:process.pid,count:disk.entries.length,diagnostics:disk.diagnostics,
 operations:operations.map(e=>({type:e.type,sequence:e.sequence,operationId:e.operationId,requestId:e.requestId,binding:e.binding,outcome:e.outcome,result:e.result?.type})),recovery:{state:recovery.state,outcome:recovery.resolution?.outcome},
 facts:disk.entries.filter(e=>e.type.startsWith('compaction')||e.type==='control_boundary'||e.type==='turn_result').map(e=>({type:e.type,sequence:e.sequence,turnId:e.turnId,operationId:e.operationId,status:e.status,result:e.result?.type,error:e.error})),
 trace:{completeness:trace.completeness,reconstructable:trace.reconstructable,reasons:trace.reasons,records:trace.records.length,producers:[...new Set(trace.records.map(r=>r.producerId))],
 canonical:trace.records.filter(r=>r.name==='request.canonical').map(r=>({contextId:r.data.contextId,revision:r.data.revision,logicalCallId:r.data.logicalCallId,sources:r.data.sources})),provider:trace.providerLogs.map(r=>({requestLogId:r.requestLogId,logicalCallId:r.logicalCallId}))},
 provider:provider.map(({responseBody,...log})=>log)}));
`;
try{
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const ssh=spawn('ssh',['-o','BatchMode=yes','-o','ExitOnForwardFailure=yes','-o','ConnectTimeout=10','-N','-L',`127.0.0.1:${port}:127.0.0.1:8000`,'jinan40'],{stdio:['ignore','ignore','pipe']});
 tunnel={child:ssh,done:undefined,stderr:''};tunnel.exit=new Promise((r,j)=>{ssh.once('error',j);ssh.once('exit',(code,signal)=>{tunnel.done={code,signal};r(tunnel.done);});});ssh.stderr.on('data',d=>{tunnel.stderr+=d;});
 const url=`http://127.0.0.1:${port}/v1`;let ready=false;
 for(let n=0;n<40;n++){try{if((await fetch(url+'/models',{signal:AbortSignal.timeout(2000)})).ok){ready=true;break;}}catch{}
  if(tunnel.done)throw Error(tunnel.stderr);await new Promise(r=>setTimeout(r,100));}assert.ok(ready);
 const modelName='Qwen3.5-27B',modelConfig=parseModelConfig({providers:{audit:{protocol:'openai',url,apiKey:'not-used',timeoutMs:45000,
  retry:{requestMaxRetries:0,streamMaxRetries:0},extraBody:{chat_template_kwargs:{enable_thinking:false}},models:{[modelName]:{capabilities:{supportsStreaming:true}}}}}});
 for(const mode of (process.env.B_MATERIALIZE_MODES??'baseline').split(',')){
  if(process.env.B_MATERIALIZE_BINDING_OBSERVE==='1')assert.equal(mode,'baseline','binding observation must not claim cancel/disconnect');
  const cancelled=mode.startsWith('cancel'),disconnect=mode.includes('disconnect');
  const sidecar=start(childCode,{B_MATERIALIZE_INSTANCE:'b-materialize-'+mode});
  const address=(await wait(()=>{if(sidecar.done)throw Error(sidecar.stderr);return sidecar.lines.find(l=>l.kind==='ready');},'sidecar')).address;
  const transcriptPath=join(root,mode+'.jsonl'),writer=new JsonlTranscriptWriter({path:transcriptPath});
  const scope={workspaceId:'b-materialize',sessionId:'b-materialize-'+mode,turnId:'b-materialize-turn-'+mode},traceConfig={root:join(root,'traces'),enabled:true};
  const sink=new JsonlRuntimeTraceSink(traceConfig,scope,'snapshot',20000),invocationSink=new JsonlInvocationLogSink(traceConfig);
  const observation=new RuntimeObservation({...scope,runId:'b-materialize-run-'+mode},sink);
  const registry=new ModelInvocationProviderRegistry(),http=[],wire=[],observations=[];
  registry.register(createNativeModelInvocationProvider(modelConfig.providers.audit,{fetch:async(url,init)=>{const body=JSON.parse(init.body);const response=await fetch(url,init);http.push({status:response.status,body});return response;}}));
  const router=createRouterRuntime({enabled:true,scenarios:{default:{id:'audit/'+modelName,provider:'audit',model:modelName}},fallback:{default:[],maxFallbacks:0},
   transientRetry:{enabled:false,maxAttempts:1,baseDelayMs:0,maxDelayMs:0},zeroUsageRetry:{enabled:false,maxAttempts:1},stats:{enabled:false}},
   {modelInvoker:createRegistryRouterModelInvocationPort(registry)});
  const native=createRouterModelInvokerPort(router,{workspaceId:scope.workspaceId,invocationLogSink:invocationSink}),model={...native,async prepare(input){const prepared=await native.prepare(input);prepared.maxContextTokens=65536;prepared.request={...prepared.request,toolChoice:'none'};return prepared;},
   stream:input=>{if(!input.prepared.request.tools?.length)input.prepared.request={...input.prepared.request,tools:undefined};return native.stream(input);}};
  let session,materializations=0,reconnects=0,execute=0,pendingResponse,dropped=false,aborted=false;
  const tcp=createTcpAgentLoopSidecarConnectionFactory(address);
  const factory=createAgentLoopSidecarRuntimeFactory({transportObserver:{observe:e=>observations.push(structuredClone(e))},connect:async input=>{
   let active=await tcp(input);return{
    async send(message){if(message.method==='execute')execute++;if(message.method==='cancel')wire.push({direction:'send',method:'cancel',messageId:message.messageId});
     if(disconnect&&!dropped&&message.kind==='response'&&message.inReplyTo===pendingResponse&&message.ok){dropped=true;await active.close('B_MATERIALIZE_RESPONSE_LOST');throw Error('B materialize response lost');}
     return active.send(message);},
    async *receive(){for await(const message of active.receive()){
     if(message.kind==='request'&&message.method==='module_call'&&message.module==='model'&&message.payload?.operation==='materialize_prepared_request'){
      pendingResponse=message.messageId;wire.push({direction:'receive',method:'materialize',messageId:message.messageId});}
     if(message.kind==='response'&&wire.some(w=>w.method==='cancel'&&w.messageId===message.inReplyTo))wire.push({direction:'receive',method:'cancel_ack',ok:message.ok,payload:message.payload});
     yield message;}},reconnect:async input=>{reconnects++;active=await active.reconnect(input);return active;},close:reason=>active.close(reason)};
  }});
  const config={provider:'audit',model:modelName,cwd:root,agentLoop:{preset:'legacy'},maxContextTokens:131072,maxOutputTokens:128,
   permissionMode:'default',permissionContext:createDefaultPermissionContext({cwd:root,canPrompt:false})};
  session=createAgentSession({sessionId:scope.sessionId,config,transcript:writer,collectFileArtifacts:false,agentLoopFactory:factory,
   dependencies:{router,context:new DefaultContextRuntime(),ports:{model,routing:{materializeRequest:async(decision,request)=>{
    materializations++;if(cancelled&&!aborted){aborted=true;session.abort('B_CANCEL_DURING_MATERIALIZE');await new Promise(r=>setTimeout(r,150));}
    return router.materializeRequest(decision,request);}},toolExecution:{list:()=>[],executeAll:async()=>{throw Error('unexpected tools');}}},tools:{registry:{list:()=>[]},scheduler:{executeAll:async()=>{throw Error('unexpected tools');}}}}});
  const events=[];let thrown;const deadline=setTimeout(()=>sidecar.child.kill('SIGKILL'),60000);
  try{
   try{for await(const event of session.submit({type:'text',text:'Reply only B_SIDECAR_MATERIALIZE_OK.'},{turnId:scope.turnId,observation,invocationLogSink:invocationSink,execution:{workspaceId:scope.workspaceId}}))events.push(event);}catch(error){thrown={name:error.name,message:error.message,code:error.code};}
   await session.dispose();await writer.close();await sink.flush();
   const reader=start(readerCode,{B_MATERIALIZE_TRANSCRIPT:transcriptPath,B_MATERIALIZE_TRACE:JSON.stringify(traceConfig),B_MATERIALIZE_SCOPE:JSON.stringify(scope)});
   const timer=setTimeout(()=>reader.child.kill('SIGKILL'),15000);let exit;try{exit=await reader.exit;}finally{clearTimeout(timer);}assert.equal(exit.code,0,reader.stderr);
   const disk=reader.lines.find(l=>l.kind==='disk');assert.ok(disk);assert.deepEqual(disk.diagnostics,[]);
   const diskSummary={...disk,provider:disk.provider.map(({requestBody,...log})=>log)};
   console.log('B_SIDECAR_MATERIALIZE '+JSON.stringify({mode,pid:process.pid,sidecarPid:sidecar.child.pid,readerPid:reader.child.pid,materializations,reconnects,execute,dropped,aborted,thrown,
    terminals:events.filter(e=>e.type==='turn_completed').map(e=>({type:e.result.type,stopReason:e.result.stopReason,errors:e.result.errors})),wire,sidecar:sidecar.lines,sidecarError:sidecar.stderr,observations:observations.filter(e=>e.type!=='module_call_received'),
    http:http.map(h=>({status:h.status,messages:h.body.messages.filter(m=>m.role!=='system')})),disk:diskSummary}));
   if(process.env.B_MATERIALIZE_BINDING_OBSERVE==='1'){
    assert.equal(materializations,0);assert.equal(execute,1);assert.equal(dropped,false);assert.equal(http.length,1);assert.equal(http[0].status,200);
    assert.ok(sidecar.stderr.includes('post-routing failed')&&sidecar.stderr.includes('Prepared invocation is not bound to a host model request.'));
    assert.equal(events.filter(e=>e.type==='turn_completed'&&e.result.type==='success').length,1);assert.equal(disk.recovery.state,'terminal');
    assert.equal(disk.provider.length,1);assert.equal(disk.provider[0].outcome,'success');assert.deepEqual(JSON.parse(disk.provider[0].requestBody).messages,http[0].body.messages);
    console.log('B_SIDECAR_MATERIALIZE_BINDING_OBSERVED pass');continue;
   }
   assert.ok(materializations>0,'routed materializer not reached');assert.equal(execute,1);assert.equal(dropped,disconnect);
   assert.equal(disk.recovery.state,'terminal');
   if(process.env.B_MATERIALIZE_DIRECT==='1'){
    assert.equal(materializations,1);assert.equal(reconnects,disconnect?1:0);
    assert.equal(sidecar.lines.filter(l=>l.kind==='materialize_sent'&&l.hasSignal===false).length,1);
   }
   if(!cancelled){assert.equal(http.length,1);assert.equal(http[0].status,200);assert.equal(events.filter(e=>e.type==='turn_completed'&&e.result.type==='success').length,1);
    assert.equal(disk.recovery.outcome,'completed');assert.equal(disk.provider.length,1);assert.equal(disk.provider[0].outcome,'success');
    assert.deepEqual(JSON.parse(disk.provider[0].requestBody).messages,http[0].body.messages);
    if(process.env.B_MATERIALIZE_DIRECT==='1')assert.equal(sidecar.lines.filter(l=>l.kind==='direct_materialized'&&!l.executionAborted).length,1);
   }else{assert.equal(http.length,0);assert.equal(disk.provider.length,0);assert.equal(disk.recovery.outcome,'cancelled');
    assert.equal(events.filter(e=>e.type==='turn_completed'&&e.result.type==='aborted').length,1);
    if(process.env.B_MATERIALIZE_DIRECT==='1')assert.equal(sidecar.lines.filter(l=>l.kind==='direct_materialize_error'&&l.executionAborted&&l.error==='Sidecar module call aborted.').length,1);
   }
  }finally{clearTimeout(deadline);await stop(sidecar);await session.dispose().catch(()=>undefined);await writer.close();await router.shutdown();await registry.dispose();}
 }
 console.log('B_SIDECAR_MATERIALIZE_OBSERVED pass');
}finally{for(const child of children)await stop(child);await stop(tunnel);await rm(root,{recursive:true,force:true});console.log('B_SIDECAR_MATERIALIZE_CLEANUP '+JSON.stringify({children:children.map(c=>({pid:c.child.pid,exit:c.done})),ssh:tunnel?.done}));}
JS
```
