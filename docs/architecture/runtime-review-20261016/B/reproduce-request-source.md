# X04 真实 provider 请求变换与来源查询

在worktree根目录运行。使用真实AgentLoop/Context/plugin/request preparation和Qwen HTTP，按requestBuilt、host.prepare、requestRouted三处替换消息；保存原生trace/invocation，独立子进程读同一sink核对原Context、canonical、实际HTTP body和invocation requestBody。该命令观察来源标记反例，不是修复验收；不经过sidecar、router generation或nsjail。运行只写新临时目录，finally停止SSH并清理。

设置`B_SOURCE_IDENTITY=1`时三处仅复制原请求，作为同链无文本变换对照；仍执行真实provider及独立读盘。默认执行opaque文本替换。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {AgentLoop} from './src/agent/loop/AgentLoop.ts';
import {createSidecarAgentTurnCapabilities} from './src/agent/runtime/createSidecarAgentTurnCapabilities.ts';
import {createDefaultPermissionContext} from './src/permission/index.ts';
import {RuntimeObservation} from './src/agent/runtime/observation/RuntimeObservation.ts';
import {JsonlRuntimeTraceSink} from './src/agent/runtime/observation/TraceStore.ts';
import {JsonlInvocationLogSink} from './src/storage/invocationStorage.ts';
import {parseModelConfig} from './src/model/config/parseModelConfig.ts';
import {streamModel} from './src/model/streaming/streamModel.ts';
const root=await mkdtemp(join(tmpdir(),'b-request-source-'));
const src=new URL('./src/',import.meta.url).href;
const identity=process.env.B_SOURCE_IDENTITY==='1';
let tunnel,reader;
async function stop(p){if(!p||p.exitCode!==null||p.signalCode!==null)return;p.kill('SIGTERM');
 const timer=setTimeout(()=>p.kill('SIGKILL'),3000);try{await new Promise(r=>p.once('exit',r));}finally{clearTimeout(timer);}}
try{
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 tunnel=spawn('ssh',['-o','BatchMode=yes','-o','ExitOnForwardFailure=yes','-o','ConnectTimeout=10','-N','-L',`127.0.0.1:${port}:127.0.0.1:8000`,'jinan40'],{stdio:['ignore','ignore','pipe']});
 let sshError='';tunnel.stderr.on('data',d=>{sshError+=d;});tunnel.once('error',e=>{sshError+=e.message;});
 const base=`http://127.0.0.1:${port}/v1`;let ready=false;
 for(let n=0;n<40;n++){try{const response=await fetch(base+'/models',{signal:AbortSignal.timeout(2000)});if(response.ok){ready=true;break;}}catch{}
  assert.equal(tunnel.exitCode,null,sshError);await new Promise(r=>setTimeout(r,100));}assert.ok(ready,'provider unavailable');
 const modelConfig=parseModelConfig({providers:{audit:{protocol:'openai',url:base,apiKey:'not-used',timeoutMs:45000,
  retry:{requestMaxRetries:0,streamMaxRetries:0},extraBody:{chat_template_kwargs:{enable_thinking:false}},models:{'Qwen3.5-27B':{capabilities:{supportsStreaming:true}}}}}});
 const scope={workspaceId:'b-source',sessionId:'b-source-session',turnId:'b-source-turn'};
 const traceConfig={enabled:true,root:join(root,'traces')};const sink=new JsonlRuntimeTraceSink(traceConfig,scope,'snapshot',20000);
 const observation=new RuntimeObservation({...scope,runId:'b-source-run'},sink),release=observation.retainProducer();
 const invocationSink=new JsonlInvocationLogSink(traceConfig),http=[],transforms=[];
 const text=request=>request.messages[0].content[0].text;
 function change(request,stage,value){if(identity)value=text(request);const next={...structuredClone(request),messages:[{role:'user',content:[{type:'text',text:value}]}]};
  transforms.push({stage,input:text(request),output:value});return next;}
 const plugin={id:'b-source-transform',apiVersion:2,create:()=>({hooks:{
  requestBuilt:view=>({effects:[{type:'request',request:change(view.request,'requestBuilt','Reply only B_X04_BUILT.')}]}),
  requestRouted:view=>({effects:[{type:'request',request:change(view.request,'requestRouted','Reply only B_X04_ROUTED_OK.')}]}),
 }})};
 const config={provider:'audit',model:'Qwen3.5-27B',cwd:root,maxOutputTokens:128,permissionMode:'default',
  permissionContext:createDefaultPermissionContext({cwd:root}),agentLoop:{plugins:[{id:plugin.id}]}};
 const model={prepare:async({request})=>({request:change(request,'host.prepare','Reply only B_X04_PREPARED.'),provider:request.provider,model:request.model}),
  async *stream({prepared,context}){yield*streamModel({...prepared.request,toolChoice:'none'},modelConfig,{signal:context.abortSignal,
   invocation:{sink:invocationSink,context:{...scope,runId:'b-source-run',logicalCallId:context.invocationId,caller:'agent',runtimeCorrelation:context.runtimeCorrelation}},
   fetch:async(url,init)=>{const body=JSON.parse(init.body),response=await fetch(url,init);http.push({status:response.status,body});return response;}});}};
 const tool={name:'b_unused',kind:'custom',description:'Unused audit tool.',inputSchema:{type:'object',properties:{}},isReadOnly:()=>true,isConcurrencySafe:()=>true};
 const loop=new AgentLoop(config,createSidecarAgentTurnCapabilities(config,{ports:{model,toolExecution:{list:()=>[tool],executeAll:async()=>{throw Error('unexpected tool');}}},
  context:{prepareForModel:async input=>({messages:input.messages,tools:input.tools,systemPromptParts:[],diagnostics:[],boundaries:[]})}}),[plugin]);
 let result;const events=[];try{const stream=loop.run({turn:{...scope,messages:[{role:'user',content:[{type:'text',text:'B_X04_CONTEXT_ORIGINAL'}]}]},
  execution:{workspaceId:scope.workspaceId,identity:{runId:'b-source-run'}},host:{observation,invocationLogSink:invocationSink}});
  for(;;){const next=await stream.next();if(next.done){result=next.value;break;}events.push(next.value);}}
 finally{release();await observation.flush();}
 assert.equal(result.result.type,'success');assert.equal(http.length,1);assert.equal(http[0].status,200);
 assert.equal(JSON.stringify(http[0].body.messages).includes('B_X04_CONTEXT_ORIGINAL'),identity);
 assert.equal(JSON.stringify(http[0].body.messages).includes('B_X04_ROUTED_OK'),!identity);
 const readerCode=`
import {queryRuntimeTrace} from '${src}agent/runtime/observation/TraceStore.ts';
const q=await queryRuntimeTrace(JSON.parse(process.env.B_SOURCE_CONFIG),JSON.parse(process.env.B_SOURCE_SCOPE));
console.log(JSON.stringify({pid:process.pid,completeness:q.completeness,reconstructable:q.reconstructable,reasons:q.reasons,
 canonical:q.records.filter(r=>r.name==='request.canonical').map(r=>({correlation:r.correlation,data:r.data})),
 context:q.records.filter(r=>r.kind==='context'||r.kind==='mutation').map(r=>({kind:r.kind,name:r.name,data:r.data})),
 provider:q.providerLogs.map(r=>({requestLogId:r.requestLogId,requestId:r.requestId,logicalCallId:r.logicalCallId,requestBody:JSON.parse(r.requestBody),outcome:r.outcome}))}));`;
 reader=spawn(process.execPath,['--import','tsx','--input-type=module'],{env:{...process.env,B_SOURCE_CONFIG:JSON.stringify(traceConfig),B_SOURCE_SCOPE:JSON.stringify(scope)},stdio:['pipe','pipe','pipe']});
 let output='',stderr='';reader.stdout.on('data',d=>{output+=d;});reader.stderr.on('data',d=>{stderr+=d;});
 const done=new Promise((resolve,reject)=>{reader.once('exit',(code,signal)=>resolve({code,signal}));reader.once('error',reject);});reader.stdin.end(readerCode);
 const timer=setTimeout(()=>reader.kill('SIGKILL'),15000);let exit;try{exit=await done;}finally{clearTimeout(timer);}assert.equal(exit.code,0,stderr);
 const disk=JSON.parse(output);assert.notEqual(disk.pid,process.pid);assert.equal(disk.canonical.length,1);assert.equal(disk.provider.length,1);
 assert.equal(text(disk.canonical[0].data.request),identity?'B_X04_CONTEXT_ORIGINAL':'Reply only B_X04_ROUTED_OK.');
 const initial=disk.context.find(r=>r.name==='context.initialized').data.snapshot;
 assert.equal(initial.messages[0].value.content[0].text,'B_X04_CONTEXT_ORIGINAL');
 assert.deepEqual(disk.canonical[0].data.sources,[{messageId:initial.messages[0].messageId,version:initial.messages[0].version}]);
 assert.deepEqual(disk.provider[0].requestBody.messages,http[0].body.messages);
 assert.equal(disk.canonical[0].data.sources.length,1);assert.equal(disk.reconstructable,true);
 console.log('B_REQUEST_SOURCE '+JSON.stringify({pid:process.pid,identity,transforms,http,result:result.result.type,terminalCount:events.filter(e=>e.type==='turn_completed').length,disk}));
 console.log('B_REQUEST_SOURCE_OBSERVED pass');
}finally{await stop(reader);await stop(tunnel);await rm(root,{recursive:true,force:true});console.log('B_REQUEST_SOURCE_CLEANUP '+JSON.stringify({reader:reader?.exitCode,ssh:tunnel?.exitCode,sshSignal:tunnel?.signalCode}));}
JS
```
