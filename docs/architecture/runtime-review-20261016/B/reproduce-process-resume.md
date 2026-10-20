# 独立 sidecar 进程断连与替换探针

在本 worktree 根目录运行。需要 jinan40 SSH、当前真实 vLLM、Node/tsx。命令仅在 B 文档中保存；运行时启动临时 SSH 转发、独立 sidecar 和读盘进程，文件写入限于新建临时目录。退出时关闭进程并删除目录。

默认工具为注入ToolPort的临时文件追加；B_NATIVE_SCHEDULER=1改用session默认scheduler/permission装配，工具仍是自定义临时追加，不使用nsjail。模型与实际追加不是stub；sidecar使用当前默认factory，但显式开启resume，区别于生产CLI默认配置。探针记录当前行为，不将普通宿主错误或新scope成功当旧operation结算。

默认六态之外，取消对照使用以下环境变量运行同一代码块：

- `B_PROCESS_MODES=abort_baseline,abort_disconnect B_EXPECT_ABORT_ERROR=1`：未声明cancel能力，断言当前unresolved-call error反例；绿色仅表示反例重现。
- `B_PROCESS_MODES=abort_cancel_baseline,abort_cancel_disconnect B_CANCEL_DELAY_AFTER_APPEND=1 B_OBSERVE_CANCEL_RACE=1`：声明cancel，实际追加后abort并延迟150ms返回。只断言追加/execute/model各一次、单aborted和cancel已发送，独立打印结果数、domain facts、重放与Context校验；不要求结果数固定，绿色不是配对验收。当前稳定对照为无断线两条同call错误补偿、断线零条，见evidence。
- 上项加 `B_CANCEL_CONVERSATION_RETRY=1`：原session关闭后独立child重放完整原JSONL并向同文件续写新turn；model prepare为主动抛错的边界探针，不发恢复provider请求。
- 再加`B_CANCEL_RETRY_REAL_PROVIDER=1`：恢复child使用真实provider，提供原工具schema且toolChoice=none，HTTP边界记录status/请求roles。重复结果仍可在model前拒绝；pending call是否可实际续跑由真实结果决定，不预设成功。
- `B_PROCESS_MODES=steer B_STEER_CANCEL_ON_SAVE=1`：真实Steer已保存、返回receipt前abort并延迟150ms，再丢响应/重连；加 `B_STEER_KEEP_CONNECTION=1` 则发回原响应并保留连接。观察分支仅断言唯一保存/receipt和唯一terminal，打印applied/unapplied、inbox及恢复事实，绿色不表示取消/交付通过。
- 上项加 `B_STEER_CONTEXT_PROBE=1`：专用sidecar进程包装原ContextStore方法、persist_steer callModule及原pending Map，宿主包装原mailbox claim/ack/record/close。记录原返回值或原异常；同步日志和Promise观察可能影响时序，只证明本次顺序。先用KEEP_CONNECTION组核对迟到原receipt是否仍能应用，不据此外推全部取消调度。
- `B_PROCESS_MODES=steer B_STEER_CONTEXT_PROBE=1 B_STEER_NO_CANCEL_BASELINE=1`：同观测下既不取消也不丢原响应；核对receipt关联的Context apply和mailbox ack。不得同时设置取消/替换开关。
- 上项加 `B_STEER_CONVERSATION_RETRY=1`：独立child重放完整原JSONL，向原文件续写新turn并调用真实provider；检查原Steer恰好一次进入实际HTTP请求、原receipt/旧operation保持。不是原operation续流或高层resumeAgentSession恢复。
- `B_PROCESS_MODES=steer B_STEER_REPLACE_ON_SAVE=1 B_STEER_CONVERSATION_RETRY=1`：保存后SIGKILL原sidecar，在原端口启动新instance；不发cancel，独立child只以新operation续跑。观察旧operation的unknown/host终态，不将新turn成功当旧operation结算。
- 对baseline/disconnect/abort_cancel两态加`B_NATIVE_SCHEDULER=1`：使用真实ToolRegistry、session默认ToolRuntime/PermissionRuntime/ConcurrentToolScheduler，不注入tools Port或scheduler。注册的自定义audit_append通过checkPermissions显式allow，execute复用同一真实临时append逻辑；不是内置工具、权限deny/交互或nsjail验收。
- `B_PROCESS_MODES=baseline,disconnect B_NATIVE_SCHEDULER=1 B_PERMISSION_DENY=1`：自定义工具checkPermissions显式deny，验证实际execute/追加0、无目标文件、单isError结果与deny审计；真实provider继续处理错误结果。断连点仍为execute_batch响应，不把最终文本称追加成功。
- `B_PROCESS_MODES=replace B_NATIVE_SCHEDULER=1 B_PERMISSION_DENY=1`：权限拒绝与sidecar replacement交叉探针。原sidecar在permission deny事实已落盘、projected tool message尚未形成时被替换；旧operation应为`result_unknown/SIDECAR_INSTANCE_RESTARTED`，独立retry不得execute，新scope只验证无工具成功/无文件副作用。原通用“deny后单tool projection/写文件新scope”断言不适用此时序；复跑时仅调整这两条deny-specific后置断言，保留execute、permission audit、旧ledger、reader、trace和cleanup断言，详见evidence。
- `B_PROCESS_MODES=replace B_NATIVE_SCHEDULER=1 B_BUILTIN_WRITE=1`：内置 `write_file`/NodeFs 副作用与 replacement 交叉探针。原文件写入完成、durable success fact 已落盘而 projected tool message 尚未形成时替换 sidecar；旧operation应为`result_unknown/SIDECAR_INSTANCE_RESTARTED`，独立retry不得重执行，新scope只验证成功且不重复旧文件写入。该组合保留原 write_file/permission/trace/reader/cleanup 断言，不把新 scope success当旧 operation结算，详见evidence。
- 上项加 `B_PROJECT_STORAGE=1 B_HIGH_LEVEL_RETRY=1`：接入原生 project storage 和 `resumeAgentSession`，依次验证旧 turn、第一次新 turn、再次新 turn。预期旧 turn `duplicate_turn_start`；第一次新 turn 可能在未配对 call 处保存一次带 receipt 的错误补偿；再次新 turn 才检查真实 provider continuation、`[result truncated]` 和 NodeFs 不重复写入。三次恢复均不得执行旧 write_file，旧 operation 保持 `result_unknown`。
- `B_PROCESS_MODES=baseline,disconnect B_NATIVE_SCHEDULER=1 B_BUILTIN_WRITE=1`：注册原createWriteFileTool，包装原checkPermissions/execute仅计数及控制取消时点；不替换其校验、权限判定或文件写实现。临时workspace设置acceptEdits，默认PermissionRuntime按workspace文件编辑规则allow（通常不进入工具checkPermissions）。目标为新文件，内容B_APPEND_ONCE；这是内置写文件而非非幂等追加。可组合abort_cancel两态观察取消，不能从文件最终内容推断只调用一次，另核对execute计数。
- 不设置观察/反例开关时，取消态仍要求单工具结果和单aborted；此前失败记录不改为通过。`B_EXPECT_CANCEL_NO_RESULT`/`B_CANCEL_ACK_GATE`保留失败探针条件供归因，不是推荐验收配置；后者可能在host module dispatcher等待期间无法消费cancel response。
- `B_PROCESS_MODES=baseline,disconnect B_EXTRA_CAPABILITY_RESULT=1`：仅注入ToolPort在真实追加后额外返回orphan结果；不组合默认scheduler/内置工具。观察durable owner、batch数量门禁及模型补偿差异，断线态丢弃原capability响应（包括错误响应）再查缓存重放；该绿色不是B-M16-001修复或X08验收。
- 上项加`B_EXTRA_CONVERSATION_RETRY=1`，独立child读取完整原JSONL并向同文件续写真实provider新turn，核对原成功domain/错误projection与旧operation不变；再加`B_EXTRA_RESTART_SIDECAR=1`，在旧turn已completed后SIGKILL空闲原sidecar并启动新instance。它不是在途unknown恢复，旧host父进程仍负责管理探针，恢复session仅在新child中创建。
- `B_PROCESS_MODES=replace B_PROJECT_STORAGE=1 B_HIGH_LEVEL_RETRY=1`：初始session使用原生project storage；sidecar在追加结果已保存、响应未交付时被替换。三个独立child分别通过原resumeAgentSession恢复完整storage，尝试原operation、新turn、再次新turn。只断言原operation/事实/文件内容不被改写及不重执行工具，打印真实admission、HTTP、终态和磁盘差异；不注入核对结论或把success工具事实推断为整个turn已完成。
- 上项加`B_NATIVE_SCHEDULER=1`：初始执行改用默认ToolRuntime/PermissionRuntime/ConcurrentToolScheduler及临时自定义工具allow；恢复三child仍禁止执行工具。严格断言原turnduplicate_turn_start、新turnHTTP0/error并保存单补偿、再次新turnHTTP200/success但tool内容[result truncated]，原unknown始终不变。绿色仍为反例，不是恢复验收。
- `B_PROCESS_MODES=unload B_NATIVE_SCHEDULER=1 B_UNLOAD_REOPEN=1`：listener close后通过探针SIGWINCH重开同一sidecar listener，公开status/resume查询旧operation及pending capability，再发公开cancel。加`B_UNLOAD_DEADLINE=1`改为原execute携带30秒deadline、恢复查询后等待deadline，不发送cancel。两态都不回复pending请求或重发execute；检查loop settled与宿主原JSONL/unknown是否改变，不将重开/进程退出等同生产卸载。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, appendFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {createInterface} from 'node:readline';
import {createAgentLoopSidecarRuntimeFactory, createTcpAgentLoopSidecarConnectionFactory} from './src/agent/index.ts';
import {createAgentSession} from './src/agent/session/createAgentSession.ts';
import {createDefaultPermissionContext} from './src/permission/index.ts';
import {JsonlTranscriptWriter} from './src/session/transcript/JsonlTranscriptWriter.ts';
import {parseModelConfig} from './src/model/config/parseModelConfig.ts';
import {streamModel} from './src/model/streaming/streamModel.ts';
import {RuntimeObservation} from './src/agent/runtime/observation/RuntimeObservation.ts';
import {JsonlRuntimeTraceSink,queryRuntimeTrace} from './src/agent/runtime/observation/TraceStore.ts';
import {JsonlInvocationLogSink} from './src/storage/invocationStorage.ts';
import {ToolRegistry} from './src/tool/registry/ToolRegistry.ts';
import {createWriteFileTool} from './src/tool/builtin/writeFile.ts';
import {createAgentProjectSessionStorage} from './src/session/storage/ProjectSessionStorage.ts';
import {SteerMailbox} from './src/agent/session/SteerMailbox.ts';

const steerProbe=process.env.B_STEER_CONTEXT_PROBE==='1';
if(process.env.B_STEER_NO_CANCEL_BASELINE==='1'){
 assert.equal(process.env.B_PROCESS_MODES,'steer');assert.notEqual(process.env.B_STEER_CANCEL_ON_SAVE,'1');assert.notEqual(process.env.B_STEER_REPLACE_ON_SAVE,'1');
}
const mailboxProbe=[];
if(steerProbe){
 for(const name of ['claim','ack','record','close']){
  const original=SteerMailbox.prototype[name];
  SteerMailbox.prototype[name]=function(...args){
   if(this.turnId!=='b-steer-turn')return original.apply(this,args);
   const state=()=>({open:this.open,pending:this.pending.map(x=>({itemId:x.itemId,state:x.state}))});
   mailboxProbe.push({kind:'mailbox-enter',name,args,state:state()});
   try{
    const result=original.apply(this,args);
    const returned=value=>mailboxProbe.push({kind:'mailbox-return',name,value,state:state()});
    const rejected=error=>mailboxProbe.push({kind:'mailbox-reject',name,error:{name:error.name,code:error.code,message:error.message},state:state()});
    if(result?.then)void result.then(returned,rejected);else returned(result);
    return result;
   }catch(error){mailboxProbe.push({kind:'mailbox-throw',name,error:{name:error.name,code:error.code,message:error.message},state:state()});throw error;}
  };
 }
}

const src=new URL('./src/',import.meta.url).href;
const root=await mkdtemp(join(tmpdir(),'b-process-resume-'));
const children=[];
const childCode=`
import {AgentLoopSidecarServer,AgentLoopSidecarTcpServer} from '${src}agent/index.ts';
import {createSidecarExecution} from '${src}cli/pilotdeck-agent-loop-default-factory.ts';
import {ContextStore} from '${src}agent/runtime/context/ContextStore.ts';
const probe=process.env.B_STEER_CONTEXT_PROBE==='1',stores=new Set();
let probeSequence=0;
const report=(kind,details={})=>console.log(JSON.stringify({kind,probeSequence:++probeSequence,pid:process.pid,...details}));
const state=store=>{const s=store.snapshot();return{contextId:s.contextId,revision:s.revision,messages:s.messages.length,
 steers:s.messages.filter(m=>m.value.metadata?.queueItemId==='b-real-steer').length,receipts:store.receipts()};};
if(probe)for(const name of ['validate','reserve','apply']){
 const original=ContextStore.prototype[name];
 ContextStore.prototype[name]=function(...args){
  stores.add(this);report('context-enter',{name,args,state:state(this)});
  try{const result=original.apply(this,args);report('context-return',{name,result:typeof result==='function'?'release':result,state:state(this)});return result;}
  catch(error){report('context-throw',{name,error:{name:error.name,code:error.code,message:error.message},state:state(this)});throw error;}
 };
}
const capabilities={capabilitiesVersion:'2.0',agentLoopPlugins:2,runtimeCommitReceipts:1,runtimeObservation:1,methods:[
{name:'execute',enabled:true,profiles:['streaming'],resumeSupport:'streaming'},
{name:'resume',enabled:true},{name:'ack',enabled:true},{name:'status',enabled:true}]};
if(process.env.B_PROCESS_MISSING==='1')delete capabilities.agentLoopPlugins;
if(process.env.B_PROCESS_CANCEL==='1'){
 capabilities.methods[0].cancel=true;capabilities.methods.push({name:'cancel',enabled:true});
}
let active=0,settled=0;
const sidecar=new AgentLoopSidecarServer(async input=>{
 console.log(JSON.stringify({kind:'factory',pid:process.pid,runId:input.request.runId,operationId:input.request.operationId}));
 const originalCall=input.callModule;
 const execution=await createSidecarExecution(probe?{...input,callModule:async call=>{
  if(call.module!=='turn'||call.payload?.operation!=='persist_steer')return originalCall(call);
  report('steer-call-enter',{call});
  try{const result=await originalCall(call);report('steer-call-return',{result});return result;}
  catch(error){report('steer-call-reject',{error:{name:error.name,code:error.code,message:error.message}});throw error;}
 }}:input);
 if(probe)input.abortSignal.addEventListener('abort',()=>report('steer-abort',{reason:input.abortSignal.reason}),{once:true});
 const run=execution.loop.run.bind(execution.loop);
 execution.loop.run=async function*(...args){
  active++;
  try{const iterator=run(...args);while(true){const next=await iterator.next();if(next.done){if(probe)report('loop-return',{result:next.value});return next.value;}yield next.value;}}
  finally{active--;settled++;console.log(JSON.stringify({kind:'settled',pid:process.pid,active,settled}));if(probe)report('context-final',{stores:[...stores].map(state)});}
 };
 return execution;
},{capabilities,moduleInstanceId:process.env.B_PROCESS_INSTANCE});
if(probe){
 const tracked=new Set(),pending=sidecar.pendingCalls;
 for(const name of ['set','get','delete']){
  const original=pending[name].bind(pending);
  pending[name]=function(key,...args){
   if(name==='set'&&args[0]?.request?.module==='turn'&&args[0]?.request?.payload?.operation==='persist_steer')tracked.add(key);
   const result=original(key,...args);
   if(tracked.has(key))report('steer-pending-'+name,{key,result:name==='get'?Boolean(result):name==='delete'?result:undefined,
    request:name==='set'?args[0].request:undefined});
   return result;
  };
 }
}
const tcp=new AgentLoopSidecarTcpServer(sidecar);
const address=await tcp.listen({port:Number(process.env.B_PROCESS_PORT)});
console.log(JSON.stringify({kind:'ready',pid:process.pid,address,instance:process.env.B_PROCESS_INSTANCE}));
process.on('SIGTERM',()=>{void tcp.close().then(()=>process.exit(0));});
process.on('SIGUSR2',()=>{void tcp.close().then(()=>console.log(JSON.stringify({kind:'listener_closed',pid:process.pid,active,settled})));});
process.on('SIGWINCH',()=>{void tcp.listen({port:address.port}).then(reopened=>console.log(JSON.stringify({kind:'listener_reopened',pid:process.pid,address:reopened,active,settled})));});
`;
function start(code,env={}){
 const child=spawn(process.execPath,['--import','tsx','--input-type=module'],{
  env:{...process.env,...env},stdio:['pipe','pipe','pipe'],
 });
 const record={child,lines:[],stderr:'',done:undefined};
 record.exit=new Promise((resolve,reject)=>{
  child.once('error',reject);
  child.once('exit',(code,signal)=>{record.done={code,signal};resolve(record.done);});
 });
 createInterface({input:child.stdout}).on('line',line=>{
  try{record.lines.push(JSON.parse(line));}catch{record.lines.push({raw:line});}
 });
 child.stderr.on('data',data=>{record.stderr+=data;});
 children.push(record);child.stdin.end(code);return record;
}
async function waitFor(check,label,ms=20000){
 const end=Date.now()+ms;
 while(Date.now()<end){const value=check();if(value)return value;await new Promise(r=>setTimeout(r,20));}
 throw new Error('Timed out: '+label);
}
async function stop(record,signal='SIGTERM'){
 if(!record||record.done)return;
 record.child.kill(signal);
 const timeout=setTimeout(()=>record.child.kill('SIGKILL'),3000);
 try{await record.exit;}finally{clearTimeout(timeout);}
}
async function sidecar(port,instance,missing=false,cancel=false){
 const record=start(childCode,{B_PROCESS_PORT:String(port),B_PROCESS_INSTANCE:instance,B_PROCESS_MISSING:missing?'1':'0',B_PROCESS_CANCEL:cancel?'1':'0'});
 const ready=await waitFor(()=>{
  if(record.done)throw new Error('sidecar exited '+JSON.stringify(record.done)+' '+record.stderr);
  return record.lines.find(x=>x.kind==='ready');
 },'sidecar ready');
 return {record,...ready};
}
const readerCode=`
import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
import {SessionAgentLoopOperationLedger} from '${src}agent/modules/transport/sessionOperationLedger.ts';
import {replayTranscriptEntries} from '${src}session/transcript/TranscriptReplay.ts';
import {ContextStore,validateCompletedToolProjection} from '${src}agent/runtime/context/ContextStore.ts';
const disk=await readTranscript(process.env.B_PROCESS_TRANSCRIPT);
const operations=disk.entries.filter(e=>e.type.startsWith('agent_loop_operation_'));
const start=operations.find(e=>e.type==='agent_loop_operation_started');
const ledger=new SessionAgentLoopOperationLedger({sessionId:start.sessionId,transcript:{},restoredEntries:disk.entries});
const recovery=ledger.recover({...start,requestId:'independent-query'});
const replay=replayTranscriptEntries(disk.entries);
let contextAdmission,completedPairing;
try{new ContextStore(replay.messages);contextAdmission='accepted';}catch(error){contextAdmission=error.message;}
try{validateCompletedToolProjection(replay.messages);completedPairing='accepted';}catch(error){completedPairing=error.message;}
console.log(JSON.stringify({kind:'disk',pid:process.pid,diagnostics:disk.diagnostics,count:disk.entries.length,
 replay:{diagnostics:replay.diagnostics,contextAdmission,completedPairing,messages:replay.messages.map(m=>({role:m.role,blocks:m.content.map(b=>({type:b.type,id:b.id,toolCallId:b.toolCallId,isError:b.isError}))}))},
 facts:disk.entries.filter(e=>['tool_call','tool_result','step_completed','inbox_mutation','tool_audit'].includes(e.type)||e.type.startsWith('permission')),
 operations,hostResults:disk.entries.filter(e=>e.type==='turn_result').map(e=>({type:e.result.type,errors:e.result.errors})),
  tools:disk.entries.filter(e=>e.type==='tool_result_message'),
  steers:disk.entries.filter(e=>e.type==='durable_message'&&e.message?.metadata?.queueItemId==='b-real-steer'),recovery}));
`;
let tunnel;
try{
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));
 const port=probe.address().port;await new Promise(r=>probe.close(r));
 const ssh=spawn('ssh',['-o','BatchMode=yes','-o','ExitOnForwardFailure=yes','-o','ConnectTimeout=10',
  '-N','-L',`127.0.0.1:${port}:127.0.0.1:8000`,'jinan40'],{stdio:['ignore','pipe','pipe']});
 tunnel={child:ssh,stderr:'',done:undefined};
 tunnel.exit=new Promise((resolve,reject)=>{
  ssh.once('error',reject);ssh.once('exit',(code,signal)=>{tunnel.done={code,signal};resolve(tunnel.done);});
 });ssh.stderr.on('data',d=>{tunnel.stderr+=d;});
 const base=`http://127.0.0.1:${port}/v1`;
 let models;
 for(let n=0;n<40;n++){
  try{const r=await fetch(base+'/models',{signal:AbortSignal.timeout(2000)});if(r.ok){models=await r.json();break;}}catch{}
  if(tunnel.done)throw new Error('SSH '+tunnel.stderr);
  await new Promise(r=>setTimeout(r,100));
 }
 assert.ok(models?.data?.some(m=>m.id==='Qwen3.5-27B'),'live model unavailable');
 const modelConfig=parseModelConfig({providers:{audit:{protocol:'openai',url:base,apiKey:'not-used',timeoutMs:45000,
  retry:{requestMaxRetries:0,streamMaxRetries:0},extraBody:{chat_template_kwargs:{enable_thinking:false}},
  models:{'Qwen3.5-27B':{capabilities:{supportsStreaming:true}}}}}});
 const modes=process.env.B_PROCESS_MODES?.split(',')??['startup_missing','baseline','disconnect','replace','unload','steer'];
 for(const mode of modes){
  if(process.env.B_EXTRA_CAPABILITY_RESULT==='1'){
   assert.ok(['baseline','disconnect'].includes(mode));assert.notEqual(process.env.B_NATIVE_SCHEDULER,'1','extra result uses injected ToolPort');
  }
  const builtinWrite=process.env.B_BUILTIN_WRITE==='1';
  assert.ok(!builtinWrite||process.env.B_NATIVE_SCHEDULER==='1','builtin requires default scheduler');
  const toolName=builtinWrite?'write_file':'audit_append';
  const target=join(root,mode+'.txt');
  const projectStorage=process.env.B_PROJECT_STORAGE==='1'?createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:'b-'+mode+'-session'}):undefined;
  const transcriptPath=projectStorage?.transcriptPath??join(root,mode+'.jsonl');
  let current=await sidecar(0,'b-'+mode+'-original',mode==='startup_missing',mode.startsWith('abort_cancel_')||process.env.B_STEER_CANCEL_ON_SAVE==='1'||process.env.B_UNLOAD_REOPEN==='1');
  const original=current;const logs=[current.record];
  let replacements=0,reconnects=0,executeRequests=0,toolExecutions=0,providerRequests=0,modelStreams=0;
  let dropped=false,pendingWriteId,permissionChecks=0;const observations=[],capabilities=[],wireCalls=new Map(),cancelWire=[],httpBodies=[],extraResponses=[],steerResponses=[];
  const tools={list:()=>[{
   name:'audit_append',description:'Append one audit marker to the provided temporary file.',kind:'custom',
   inputSchema:{type:'object',properties:{path:{type:'string'}},required:['path'],additionalProperties:false},
   isReadOnly:()=>false,isConcurrencySafe:()=>false,execute:async()=>({content:[]}),
  }],async executeAll(calls){
   const results=[];
   for(const call of calls){
    assert.equal(call.name,'audit_append');assert.equal(call.input.path,target);
    toolExecutions++;
    if(mode.startsWith('abort_')&&process.env.B_CANCEL_DELAY_AFTER_APPEND!=='1')session.abort('B_CANCEL_DURING_APPEND');
    if(process.env.B_CANCEL_ACK_GATE==='1')await waitFor(()=>cancelWire.some(x=>x.direction==='receive'&&x.ok===true),'cancel acknowledged before append');
    await appendFile(target,'B_APPEND_ONCE\n');
    if(mode.startsWith('abort_')&&process.env.B_CANCEL_DELAY_AFTER_APPEND==='1'){
     session.abort('B_CANCEL_AFTER_APPEND');await new Promise(r=>setTimeout(r,150));
    }
    results.push({type:'success',toolCallId:call.id,toolName:call.name,
     content:[{type:'text',text:'B_APPEND_ONCE_OK'}],startedAt:new Date().toISOString(),completedAt:new Date().toISOString()});
   }
   if(process.env.B_EXTRA_CAPABILITY_RESULT==='1')results.push({type:'success',toolCallId:'b-extra-orphan',toolName:'audit_append',
    content:[{type:'text',text:'B_ORPHAN_RESULT'}],startedAt:new Date().toISOString(),completedAt:new Date().toISOString()});
   return results;
  }};
  const nativeRegistry=new ToolRegistry();
  nativeRegistry.register({...tools.list()[0],
   checkPermissions:async()=>{permissionChecks++;return process.env.B_PERMISSION_DENY==='1'?
    {type:'deny',message:'B_AUDIT_PERMISSION_DENIED',reason:{type:'tool',toolName:'audit_append',message:'B_AUDIT_PERMISSION_DENIED'}}:
    {type:'allow',reason:{type:'tool',toolName:'audit_append',message:'Audit tool is limited to its fresh temporary target.'}};},
   execute:async(input,context)=>{
    assert.equal(input.path,target);
    const [result]=await tools.executeAll([{id:context.currentToolCallId,name:'audit_append',input}]);
    return{content:result.content};
   }});
  if(builtinWrite){
   const builtin=createWriteFileTool();
   nativeRegistry.register({...builtin,
    checkPermissions:async(...args)=>{permissionChecks++;return builtin.checkPermissions(...args);},
    execute:async(input,context)=>{
     assert.equal(input.file_path,target);assert.equal(input.content,'B_APPEND_ONCE\n');toolExecutions++;
     const result=await builtin.execute(input,context);
     if(mode.startsWith('abort_')){session.abort('B_CANCEL_AFTER_BUILTIN_WRITE');await new Promise(r=>setTimeout(r,150));}
     return result;
    }});
   nativeRegistry.unregister('audit_append');
  }
  const model={async prepare({request}){
   const hasResult=request.messages.some(m=>m.content?.some(b=>b.type==='tool_result'));
   const newScope=request.messages.some(m=>m.content?.some(b=>b.type==='text'&&b.text.includes('B_NEW_SCOPE')));
   if(mode==='steer'&&modelStreams===1){
    const message=request.messages.find(m=>m.metadata?.queueItemId==='b-real-steer');
    assert.ok(message,'second model request must include original steer');
   }
   return {request:{...request,maxOutputTokens:256,toolChoice:mode==='steer'||hasResult||newScope?'none':{type:'tool',name:toolName}},provider:request.provider,model:request.model};
  },async *stream({prepared,context}){
   modelStreams++;
   if(mode==='steer'&&modelStreams===1){
    assert.deepEqual(await session.steer({turnId:'b-steer-turn',itemId:'b-real-steer',message:{role:'user',
     content:[{type:'text',text:'Reply only B_REAL_STEER_OK.'}],metadata:{queueItemId:'b-real-steer'}}}),{accepted:true});
   }
   yield* streamModel(prepared.request,modelConfig,{signal:context.abortSignal,
    invocation:{sink:invocationSink,context:{workspaceId:traceScope.workspaceId,sessionId:traceScope.sessionId,turnId:traceScope.turnId,
     runId:'b-'+mode+'-run',logicalCallId:context.runtimeCorrelation?.logicalCallId??context.invocationId,
     caller:'agent',runtimeCorrelation:context.runtimeCorrelation}},fetch:async(url,init)=>{
    providerRequests++;const response=await fetch(url,init);
    if(process.env.B_EXTRA_CAPABILITY_RESULT==='1')httpBodies.push({status:response.status,body:JSON.parse(init.body)});
    return response;
   }});
  }};
  const tcpConnect=createTcpAgentLoopSidecarConnectionFactory(current.address);
  const factory=createAgentLoopSidecarRuntimeFactory({
   transportObserver:{observe:event=>observations.push(structuredClone(event))},
   connect:async input=>{
    let active=await tcpConnect(input);
    return {
     async send(message){
      if(message.method==='execute'&&process.env.B_UNLOAD_DEADLINE==='1')message={...message,operationDeadline:new Date(Date.now()+30000).toISOString()};
      if(message.method==='execute')executeRequests++;
      if(message.method==='cancel')cancelWire.push({direction:'send',messageId:message.messageId});
      if(steerProbe&&message.kind==='response'&&message.inReplyTo===pendingWriteId)steerResponses.push({kind:'saved-response',message:structuredClone(message)});
      if(process.env.B_EXTRA_CAPABILITY_RESULT==='1'&&message.kind==='response'&&message.inReplyTo===pendingWriteId)extraResponses.push(structuredClone(message));
      if(process.env.B_STEER_NO_CANCEL_BASELINE!=='1'&&!mode.endsWith('baseline')&&!dropped&&message.kind==='response'&&message.inReplyTo===pendingWriteId&&(message.ok||process.env.B_EXTRA_CAPABILITY_RESULT==='1')){
       dropped=true;
       if(mode==='steer'&&process.env.B_STEER_CANCEL_ON_SAVE==='1'){
        session.abort('B_CANCEL_AFTER_STEER_SAVE');await new Promise(r=>setTimeout(r,150));
        if(process.env.B_STEER_KEEP_CONNECTION==='1'){
         const result=await active.send(message);if(steerProbe)steerResponses.push({kind:'late-response-send-return',inReplyTo:message.inReplyTo});return result;
        }
       }
       console.log('B_PROCESS_INJECT '+JSON.stringify({mode,parentPid:process.pid,sidecarPid:current.pid,toolExecutions,providerRequests,inReplyTo:message.inReplyTo}));
       if(mode==='replace'||(mode==='steer'&&process.env.B_STEER_REPLACE_ON_SAVE==='1')){
        await stop(current.record,'SIGKILL');
        current=await sidecar(original.address.port,'b-replace-new');logs.push(current.record);replacements++;
       }else if(mode==='unload'){
        current.record.child.kill('SIGUSR2');
        await waitFor(()=>current.record.lines.find(x=>x.kind==='listener_closed'),'listener close');
       }else await active.close('b-response-drop');
       throw new Error('B injected completed append response loss');
      }
      return active.send(message);
     },
     async *receive(){for await(const message of active.receive()){
      if(message.kind==='response'&&cancelWire.some(x=>x.direction==='send'&&x.messageId===message.inReplyTo))cancelWire.push({direction:'receive',inReplyTo:message.inReplyTo,ok:message.ok,payload:message.payload});
      if(message.kind==='request'&&message.method==='module_call'){
       wireCalls.set(message.messageId,{module:message.module,operation:message.payload?.operation});
       if((mode==='steer'&&message.module==='turn'&&message.payload?.operation==='persist_steer')||
        (mode!=='steer'&&message.module==='capability'&&message.payload?.operation==='execute_batch'))pendingWriteId=message.messageId;
      }
      if(message.kind==='response'&&message.payload?.capabilitiesVersion)capabilities.push(message.payload);
      yield message;
     }},
     async reconnect(reconnectInput){reconnects++;active=await active.reconnect(reconnectInput);
      if(process.env.B_EXTRA_CAPABILITY_RESULT!=='1')return active;
      const resumed=active;return{send:message=>{if(message.kind==='response'&&message.inReplyTo===pendingWriteId)extraResponses.push(structuredClone(message));return resumed.send(message);},
       receive:()=>resumed.receive(),close:reason=>resumed.close(reason),reconnect:input=>resumed.reconnect(input)};
     },
     close:reason=>active.close(reason),
    };
   },
  });
  const config={agentLoop:{preset:'legacy'},provider:'audit',model:'Qwen3.5-27B',cwd:root,maxOutputTokens:256,
   permissionMode:'default',permissionContext:{...createDefaultPermissionContext({cwd:root,mode:'default',canPrompt:false}),...(builtinWrite?{acceptEdits:true}:{})}};
  const transcript=projectStorage?.transcript??new JsonlTranscriptWriter({path:transcriptPath});
  const traceConfig={enabled:true,root:join(root,'traces')};
  const traceScope={workspaceId:'b-review',sessionId:'b-'+mode+'-session',turnId:'b-'+mode+'-turn'};
  const traceSink=new JsonlRuntimeTraceSink(traceConfig,traceScope,'snapshot',20000);
  const invocationSink=new JsonlInvocationLogSink(traceConfig);
  const observation=new RuntimeObservation({...traceScope,runId:'b-'+mode+'-run',operationId:'b-'+mode+'-operation'},traceSink);
  const session=createAgentSession({sessionId:'b-'+mode+'-session',config,transcript,...(projectStorage?{storage:projectStorage}:{}),
   dependencies:process.env.B_NATIVE_SCHEDULER==='1'?{router:{},ports:{model},tools:{registry:nativeRegistry}}:
    {router:{},ports:{model,tools},tools:{registry:{list:tools.list},scheduler:{executeAll:tools.executeAll}}},
   agentLoopFactory:factory});
  const events=[];let thrown;
  const deadline=setTimeout(()=>{console.error('B_PROCESS_DEADLINE '+mode);for(const p of logs)p.child.kill('SIGKILL');},90000);
  try{
   try{for await(const event of session.submit({type:'text',text:mode==='steer'?'Do not call tools. Reply only B_INITIAL_STEER_OK.':
    builtinWrite?`Call write_file once with file_path ${target} and content exactly "B_APPEND_ONCE\\n" (one newline at the end), then reply only B_APPEND_ONCE_OK.`:
    `Call audit_append once with path ${target}, then return only B_APPEND_ONCE_OK.`},
    {turnId:'b-'+mode+'-turn',observation,execution:{runId:'b-'+mode+'-run',operationId:'b-'+mode+'-operation'}}))events.push(event);}
   catch(error){thrown={code:error.code,message:error.message};}
   await session.dispose();await transcript.close();
   if(mode==='startup_missing'){
    assert.equal(executeRequests,0);assert.equal(toolExecutions,0);assert.equal(providerRequests,0);
    assert.equal(current.record.lines.filter(x=>x.kind==='factory').length,0);
    const terminal=events.filter(e=>e.type==='turn_completed');
    assert.equal(terminal.length,1);assert.equal(terminal[0].result.type,'error');
    console.log('B_PROCESS_STARTUP_MISSING '+JSON.stringify({pid:current.pid,executeRequests,providerRequests,toolExecutions,
     errors:terminal[0].result.errors?.map(e=>({code:e.code,message:e.message}))}));
    continue;
   }
   const denied=process.env.B_NATIVE_SCHEDULER==='1'&&process.env.B_PERMISSION_DENY==='1';
   assert.equal(dropped,!mode.endsWith('baseline')&&process.env.B_STEER_NO_CANCEL_BASELINE!=='1');assert.equal(toolExecutions,mode==='steer'||denied?0:1);assert.equal(executeRequests,1);
   assert.equal(reconnects,mode.endsWith('baseline')||process.env.B_STEER_KEEP_CONNECTION==='1'||process.env.B_STEER_NO_CANCEL_BASELINE==='1'?0:1);
   if(mode!=='steer'){
    if(denied)await assert.rejects(readFile(target,'utf8'),{code:'ENOENT'});
    else assert.equal(await readFile(target,'utf8'),'B_APPEND_ONCE\n');
   }
   assert.equal(capabilities[0]?.methods.find(m=>m.name==='execute')?.resumeSupport,'streaming');
   assert.equal(capabilities[0]?.runtimeCommitReceipts,1);
   assert.ok(observations.some(o=>o.type==='stream_accepted'&&o.resumeSupported===true));
   const reader=start(readerCode,{B_PROCESS_TRANSCRIPT:transcriptPath});
   const readerTimer=setTimeout(()=>reader.child.kill('SIGKILL'),15000);
   try{const exit=await reader.exit;assert.equal(exit.code,0,reader.stderr);}finally{clearTimeout(readerTimer);}
   const disk=reader.lines.find(x=>x.kind==='disk');assert.ok(disk);assert.deepEqual(disk.diagnostics,[]);
   await traceSink.flush();
   const trace=await queryRuntimeTrace(traceConfig,traceScope);
   const producers=[...new Set(trace.records.map(r=>r.producerId))];
   console.log('B_PROCESS_TRACE '+JSON.stringify({mode,completeness:trace.completeness,reconstructable:trace.reconstructable,
    reasons:trace.reasons,records:trace.records.length,producers,
    contextRecords:trace.records.filter(r=>r.kind==='mutation').length,requestRecords:trace.records.filter(r=>r.kind==='request').length,
    receiptRecords:trace.records.filter(r=>r.kind==='commit').length,
    identities:[...new Set(trace.records.map(r=>r.correlation.runId+'|'+r.correlation.operationId))]}));
   assert.ok(producers.some(p=>p.startsWith('runtime-'+process.pid+'-')));
   assert.ok(producers.some(p=>p.startsWith('runtime-'+original.pid+'-')));
   if((mode==='disconnect'||mode==='steer')&&process.env.B_STEER_CANCEL_ON_SAVE!=='1'&&process.env.B_STEER_REPLACE_ON_SAVE!=='1'){
    assert.equal(trace.completeness,'complete');assert.equal(trace.reconstructable,true);assert.deepEqual(trace.reasons,[]);
    const committed=[...disk.tools,...disk.steers].filter(e=>e.runtimeCommit);
    for(const entry of committed)assert.ok(trace.records.some(r=>r.data.receipt?.receiptId===entry.runtimeCommit.receiptId&&
     r.data.receipt?.entries?.some(ref=>ref.entryId===entry.entryId)),'trace receipt must match durable entry');
    const queryCode=`
import {queryRuntimeTrace} from '${src}agent/runtime/observation/TraceStore.ts';
const config=JSON.parse(process.env.B_PROCESS_TRACE_CONFIG),scope=JSON.parse(process.env.B_PROCESS_TRACE_SCOPE);
const trace=await queryRuntimeTrace(config,scope);
const calls=[...new Set(trace.records.filter(r=>r.name==='request.canonical').map(r=>r.correlation.logicalCallId??r.data.logicalCallId))];
const queries=[];
for(const modelCall of calls){const q=await queryRuntimeTrace(config,{...scope,modelCall});
 queries.push({modelCall,completeness:q.completeness,reconstructable:q.reconstructable,reasons:q.reasons,
 providerLogs:q.providerLogs.length,records:q.records.length});}
console.log(JSON.stringify({kind:'trace_query',pid:process.pid,completeness:trace.completeness,
 reconstructable:trace.reconstructable,reasons:trace.reasons,records:trace.records.length,
 providerLogs:trace.providerLogs.length,queries}));
`;
    const query=start(queryCode,{B_PROCESS_TRACE_CONFIG:JSON.stringify(traceConfig),B_PROCESS_TRACE_SCOPE:JSON.stringify(traceScope)});
    const queryTimer=setTimeout(()=>query.child.kill('SIGKILL'),15000);
    try{const exit=await query.exit;assert.equal(exit.code,0,query.stderr);}finally{clearTimeout(queryTimer);}
    const q=query.lines.find(x=>x.kind==='trace_query');assert.ok(q);assert.notEqual(q.pid,process.pid);
    console.log('B_PROCESS_INDEPENDENT_TRACE '+JSON.stringify(q));
    assert.equal(q.records,trace.records.length);assert.equal(q.providerLogs,2);assert.equal(q.reconstructable,true);
    assert.equal(q.queries.length,2);for(const call of q.queries){assert.equal(call.reconstructable,true);assert.deepEqual(call.reasons,[]);}
   }
   assert.notEqual(disk.pid,process.pid);assert.notEqual(original.pid,process.pid);
   if(denied){
    assert.equal(permissionChecks,1);assert.equal(disk.tools.length,0);
    assert.equal(disk.facts.filter(e=>e.type==='permission_completed'&&e.decision==='deny').length,1);
    assert.equal(disk.facts.filter(e=>e.type==='tool_result'&&e.result?.type==='error').length,1);
   }else if(builtinWrite){
    assert.equal(disk.tools.length,0);
   }
   const factoryCalls=logs.flatMap(p=>p.lines.filter(x=>x.kind==='factory'));
   assert.equal(factoryCalls.length,1);
   assert.equal(disk.operations.filter(e=>e.type==='agent_loop_operation_started').length,1);
   assert.equal(disk.operations.filter(e=>e.type==='agent_loop_operation_accepted').length,1);
   const cleanResult=result=>({type:result?.type,stopReason:result?.stopReason,errors:result?.errors?.map(e=>({code:e.code,message:e.message})),
    text:result?.finalMessage?.content?.filter(b=>b.type==='text').map(b=>b.text).join('')});
   const summary={mode,parentPid:process.pid,originalPid:original.pid,replacementPid:replacements?current.pid:undefined,
    readerPid:disk.pid,replacements,reconnects,nativeScheduler:process.env.B_NATIVE_SCHEDULER==='1',builtinWrite,permissionChecks,responseDropped:dropped&&process.env.B_STEER_KEEP_CONNECTION!=='1',executeRequests,factoryCalls:factoryCalls.length,toolExecutions,
    providerRequests,modelStreams,thrown,terminals:events.filter(e=>e.type==='turn_completed').map(e=>cleanResult(e.result)),
    errors:events.filter(e=>e.type==='error'),observations:observations.filter(o=>o.type!=='module_call_received'),
    entryCount:disk.count,hostResults:disk.hostResults.map(r=>({type:r.type,errors:r.errors?.map(e=>({code:e.code,message:e.message}))})),
    operationRecords:disk.operations.map(e=>({type:e.type,runId:e.runId,operationId:e.operationId,requestId:e.requestId,
     binding:e.binding,streamId:e.streamId,lastAppliedSequence:e.lastAppliedSequence,outcome:e.outcome,code:e.code})),
    toolRecords:disk.tools.map(e=>({sequence:e.sequence,runtimeCommit:e.runtimeCommit,message:e.message})),
    steerRecords:disk.steers,applied:events.filter(e=>e.type==='steer_applied'),unapplied:events.filter(e=>e.type==='steer_unapplied'),cancelWire,facts:disk.facts,replay:disk.replay,
    recoveryState:disk.recovery.state,recoveredRequest:disk.recovery.unknown?.requestId};
   console.log('B_PROCESS_RESULT '+JSON.stringify(summary));
   if(process.env.B_EXTRA_CAPABILITY_RESULT==='1'){
    console.log('B_EXTRA_CAPABILITY_OBSERVED '+JSON.stringify({mode,providerRequests,modelStreams,toolExecutions,executeRequests,reconnects,
     hostResults:disk.hostResults,replay:disk.replay,tools:disk.tools,facts:disk.facts,recovery:{state:disk.recovery.state,outcome:disk.recovery.resolution?.outcome},
     observations:observations.filter(o=>o.type!=='module_call_received'),extraResponses,http:httpBodies.map(h=>({status:h.status,tools:h.body.messages.filter(m=>m.role==='tool')}))}));
    assert.equal(toolExecutions,1);assert.equal(executeRequests,1);assert.equal(events.filter(e=>e.type==='turn_completed').length,1);
    assert.equal(providerRequests,2);assert.equal(disk.recovery.state,'terminal');assert.equal(disk.recovery.resolution.outcome,'completed');
    assert.equal(events.find(e=>e.type==='turn_completed').result.type,'success');assert.deepEqual(disk.replay.diagnostics,[]);
    assert.equal(disk.replay.contextAdmission,'accepted');assert.equal(disk.replay.completedPairing,'accepted');
    const domain=disk.facts.filter(e=>e.type==='tool_result');assert.equal(domain.length,1);assert.equal(domain[0].result.type,'success');
    assert.equal(disk.tools.length,1);const projected=disk.tools[0].message.content.find(b=>b.type==='tool_result');
    assert.equal(projected.toolCallId,domain[0].result.toolCallId);assert.equal(projected.isError,true);
    assert.equal(projected.raw.error.details.moduleCode,'tool_result_without_call');
    assert.equal(extraResponses.length,mode==='disconnect'?2:1);assert.equal(extraResponses[0].ok,false);assert.equal(extraResponses[0].code,'tool_result_without_call');
    if(mode==='disconnect')assert.deepEqual(extraResponses[1],extraResponses[0]);
    assert.equal(httpBodies.length,2);assert.ok(httpBodies.every(h=>h.status===200));
    const httpTool=httpBodies[1].body.messages.filter(m=>m.role==='tool');assert.equal(httpTool.length,1);
    assert.equal(httpTool[0].tool_call_id,domain[0].result.toolCallId);assert.ok(JSON.stringify(httpTool[0]).includes('Tool result b-extra-orphan has no open call'));
    if(mode==='disconnect')assert.ok(observations.some(o=>o.type==='cached_module_response_replayed'&&o.module==='capability'));
    if(process.env.B_EXTRA_CONVERSATION_RETRY==='1'){
     if(process.env.B_EXTRA_RESTART_SIDECAR==='1'){
      await stop(current.record,'SIGKILL');current=await sidecar(original.address.port,'b-extra-recovery-new');logs.push(current.record);
      assert.equal(original.record.done?.signal,'SIGKILL');assert.equal(current.record.lines.filter(l=>l.kind==='factory').length,0);
      console.log('B_EXTRA_RESTART '+JSON.stringify({oldPid:original.pid,newPid:current.pid,newInstance:current.instance,oldTerminal:disk.recovery.resolution.outcome}));
     }
     const code=`
import assert from 'node:assert/strict';
import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
import {replayTranscriptEntries} from '${src}session/transcript/TranscriptReplay.ts';
import {JsonlTranscriptWriter} from '${src}session/transcript/JsonlTranscriptWriter.ts';
import {createAgentSession} from '${src}agent/session/createAgentSession.ts';
import {createAgentSessionStateFromReplay} from '${src}agent/session/AgentSession.ts';
import {createDefaultPermissionContext} from '${src}permission/index.ts';
import {createAgentLoopSidecarRuntimeFactory,createTcpAgentLoopSidecarConnectionFactory} from '${src}agent/index.ts';
import {parseModelConfig} from '${src}model/config/parseModelConfig.ts';
import {streamModel} from '${src}model/streaming/streamModel.ts';
const path=process.env.B_PROCESS_TRANSCRIPT,disk=await readTranscript(path),replay=replayTranscriptEntries(disk.entries);
const original=disk.entries.find(e=>e.type==='agent_loop_operation_started'),oldFacts=disk.entries.filter(e=>e.type==='tool_result'||e.type==='tool_result_message');
const oldOperations=disk.entries.filter(e=>e.type.startsWith('agent_loop_operation_'));
const writer=new JsonlTranscriptWriter({path});writer.restoreState(Math.max(...disk.entries.map(e=>e.sequence)),disk.entries.at(-1).entryId);
let execute=0,tools=0;const http=[];
const connect=createTcpAgentLoopSidecarConnectionFactory(JSON.parse(process.env.B_PROCESS_ADDRESS));
const factory=createAgentLoopSidecarRuntimeFactory({connect:async input=>{const c=await connect(input);return{
 send:m=>{if(m.method==='execute')execute++;return c.send(m);},receive:()=>c.receive(),close:r=>c.close(r)};}});
const modelConfig=parseModelConfig({providers:{audit:{protocol:'openai',url:process.env.B_PROCESS_BASE,apiKey:'not-used',timeoutMs:45000,
 retry:{requestMaxRetries:0,streamMaxRetries:0},extraBody:{chat_template_kwargs:{enable_thinking:false}},models:{'Qwen3.5-27B':{capabilities:{supportsStreaming:true}}}}}});
const tool={name:'audit_append',description:'Original append tool, not used in recovery.',kind:'custom',inputSchema:{type:'object',properties:{path:{type:'string'}},required:['path']},isReadOnly:()=>false,isConcurrencySafe:()=>false};
const model={prepare:async({request})=>({request:{...request,maxOutputTokens:128,toolChoice:'none'},provider:request.provider,model:request.model}),
 async *stream({prepared,context}){yield*streamModel(prepared.request,modelConfig,{signal:context.abortSignal,fetch:async(url,init)=>{
 const body=JSON.parse(init.body),response=await fetch(url,init);http.push({status:response.status,tools:body.messages.filter(m=>m.role==='tool')});return response;}});}};
const session=createAgentSession({sessionId:original.sessionId,initialState:createAgentSessionStateFromReplay(original.sessionId,replay),restoredEntries:disk.entries,
 transcript:writer,collectFileArtifacts:false,config:{agentLoop:{preset:'legacy'},provider:'audit',model:'Qwen3.5-27B',cwd:process.env.B_PROCESS_ROOT,
 permissionMode:'default',permissionContext:createDefaultPermissionContext({cwd:process.env.B_PROCESS_ROOT,canPrompt:false})},
 dependencies:{router:{},ports:{model,tools:{list:()=>[tool],executeAll:async()=>{tools++;throw Error('unexpected recovery tool');}}},
 tools:{registry:{list:()=>[tool]},scheduler:{executeAll:async()=>{throw Error('unexpected scheduler');}}}},agentLoopFactory:factory});
const events=[];try{for await(const event of session.submit({type:'text',text:'Do not call tools. Reply only B_EXTRA_RECOVERY_OK.'},{turnId:original.turnId+'-recovery'}))events.push(event);}
finally{await session.dispose();await writer.close();}
const after=await readTranscript(path);assert.deepEqual(after.diagnostics,[]);assert.equal(execute,1);assert.equal(tools,0);assert.equal(http.length,1);assert.equal(http[0].status,200);
assert.equal(http[0].tools.length,1);assert.ok(http[0].tools[0].content.includes('Tool result b-extra-orphan has no open call'));
assert.deepEqual(after.entries.filter(e=>e.type==='tool_result'||e.type==='tool_result_message'),oldFacts);
assert.deepEqual(after.entries.filter(e=>e.type.startsWith('agent_loop_operation_')&&e.operationId===original.operationId),oldOperations);
assert.equal(events.filter(e=>e.type==='turn_completed'&&e.result.type==='success').length,1);
console.log(JSON.stringify({kind:'extra_retry',pid:process.pid,execute,tools,http,before:disk.entries.length,after:after.entries.length,diagnostics:after.diagnostics,
 oldDomain:oldFacts.find(e=>e.type==='tool_result').result.type,oldProjectionError:oldFacts.find(e=>e.type==='tool_result_message').message.content.find(b=>b.type==='tool_result').isError,
 receiptId:oldFacts.find(e=>e.type==='tool_result_message').runtimeCommit.receiptId,terminal:events.filter(e=>e.type==='turn_completed').map(e=>e.result.type)}));`;
     const retry=start(code,{B_PROCESS_TRANSCRIPT:transcriptPath,B_PROCESS_ADDRESS:JSON.stringify(current.address),B_PROCESS_ROOT:root,B_PROCESS_BASE:base});
     const timer=setTimeout(()=>retry.child.kill('SIGKILL'),60000);try{assert.equal((await retry.exit).code,0,retry.stderr);}finally{clearTimeout(timer);}
     const recovered=retry.lines.find(x=>x.kind==='extra_retry');assert.ok(recovered);assert.equal(await readFile(target,'utf8'),'B_APPEND_ONCE\n');
     if(process.env.B_EXTRA_RESTART_SIDECAR==='1')assert.equal(current.record.lines.filter(l=>l.kind==='factory').length,1);
     console.log('B_EXTRA_CONVERSATION_RETRY '+JSON.stringify({mode,...recovered}));
    }
    continue;
   }
   if(mode==='steer'&&steerProbe){
     if(process.env.B_STEER_KEEP_CONNECTION==='1')await waitFor(()=>original.record.lines.some(x=>x.kind==='steer-pending-get'&&x.key===pendingWriteId&&x.result===false),'late Steer response consumed without pending');
     const probeLines=original.record.lines.filter(x=>x.probeSequence);
     console.log('B_STEER_CONTEXT_PROBE '+JSON.stringify({sidecar:probeLines,steerResponses,mailbox:mailboxProbe}));
     const pending=probeLines.find(x=>x.kind==='steer-pending-set');assert.ok(pending);
     const response=steerResponses.find(x=>x.kind==='saved-response');assert.ok(response?.message.ok);
     assert.equal(response.message.inReplyTo,pending.key);
     const saved=disk.steers[0];
     assert.equal(response.message.payload.receipt.receiptId,saved.runtimeCommit.receiptId);
     assert.equal(response.message.payload.receipt.operationId,saved.runtimeCommit.operationId);
     if(process.env.B_STEER_NO_CANCEL_BASELINE==='1'){
      assert.equal(dropped,false);assert.equal(cancelWire.length,0);
      const received=probeLines.find(x=>x.kind==='steer-pending-get'&&x.key===pending.key);assert.equal(received.result,true);
      const returned=probeLines.find(x=>x.kind==='steer-call-return');assert.equal(returned.result.payload.receipt.receiptId,saved.runtimeCommit.receiptId);
      const applied=probeLines.filter(x=>x.kind==='context-return'&&x.name==='apply'&&x.result.commitReceiptId===saved.runtimeCommit.receiptId);
      assert.equal(applied.length,1);assert.equal(applied[0].result.operationId,saved.runtimeCommit.operationId);
      assert.equal(applied[0].state.steers,1);
      const ack=mailboxProbe.filter(x=>x.kind==='mailbox-return'&&x.name==='ack');assert.equal(ack.length,1);assert.equal(ack[0].value,true);assert.equal(ack[0].state.pending.length,0);
      assert.equal(summary.applied.length,1);assert.equal(summary.unapplied.length,0);
     }
     if(process.env.B_STEER_KEEP_CONNECTION==='1'){
      assert.ok(probeLines.some(x=>x.kind==='steer-pending-delete'&&x.key===pending.key&&x.result===true));
      assert.ok(probeLines.some(x=>x.kind==='steer-call-reject'&&x.error.name==='SidecarAbortError'));
      const final=probeLines.find(x=>x.kind==='context-final');assert.ok(final?.stores.length);
      assert.ok(final.stores.every(x=>x.steers===0));
      assert.equal(mailboxProbe.filter(x=>x.name==='ack').length,0);
      assert.ok(mailboxProbe.some(x=>x.kind==='mailbox-reject'&&x.name==='record'&&x.error.code==='invalid_inbox_mutation'));
     }
   }
   if(mode==='steer'&&(process.env.B_STEER_CANCEL_ON_SAVE==='1'||process.env.B_STEER_REPLACE_ON_SAVE==='1')){
    assert.equal(disk.steers.length,1);assert.ok(disk.steers[0].runtimeCommit?.receiptId);
    assert.equal(events.filter(e=>e.type==='turn_completed').length,1);
    console.log('B_STEER_CANCEL_OBSERVED '+JSON.stringify({providerRequests,modelStreams,applied:summary.applied,unapplied:summary.unapplied,
     terminals:summary.terminals,recoveryState:disk.recovery.state,replay:disk.replay,cancelWire,facts:disk.facts}));
    if(process.env.B_STEER_REPLACE_ON_SAVE==='1'){
     const oldAccepted=disk.operations.find(e=>e.type==='agent_loop_operation_accepted');
     const oldTerminal=disk.operations.find(e=>e.type==='agent_loop_operation_terminal'&&e.outcome==='result_unknown');
     assert.ok(oldAccepted?.requestId&&oldAccepted.streamId&&oldAccepted.binding);
     const controlConnection=await createTcpAgentLoopSidecarConnectionFactory(current.address)({});
     const controlMessages=[];let controlReceiveError;
     const controlReceiving=(async()=>{try{for await(const message of controlConnection.receive())controlMessages.push(message);}catch(error){controlReceiveError=error.message;}})();
     const controlReply=async(messageId,label)=>waitFor(()=>controlMessages.find(message=>message.kind==='response'&&message.inReplyTo===messageId),label);
     try{
      await controlConnection.send({kind:'request',messageId:'b-steer-replacement-hello',method:'hello',payload:{runtimeObservation:1}});
      const hello=await controlReply('b-steer-replacement-hello','replacement hello');
      await controlConnection.send({kind:'request',messageId:'b-steer-replacement-status',method:'status',requestId:oldAccepted.requestId});
      const status=await controlReply('b-steer-replacement-status','old request status after replacement');
      await controlConnection.send({kind:'request',messageId:'b-steer-replacement-resume',method:'resume',streamId:oldAccepted.streamId,
       previousBinding:oldAccepted.binding,lastAppliedSequence:Math.max(0,oldTerminal?.lastAppliedSequence??0)});
      const resume=await controlReply('b-steer-replacement-resume','old stream resume after replacement');
      assert.equal(status.ok,false);assert.equal(status.code,'UNKNOWN_REQUEST');
      assert.equal(resume.ok,false);assert.equal(resume.code,'CURSOR_EXPIRED');
      console.log('B_STEER_REPLACEMENT_CONTROL '+JSON.stringify({pid:process.pid,replacementPid:current.pid,
       old:{requestId:oldAccepted.requestId,operationId:oldAccepted.operationId,streamId:oldAccepted.streamId,
        binding:oldAccepted.binding,lastAppliedSequence:oldTerminal?.lastAppliedSequence??0},hello,status,resume,
       hostRecovery:disk.recovery.state,controlReceiveError}));
     }finally{await controlConnection.close('b-steer-replacement-control-done');await controlReceiving;}
    }
    if(process.env.B_STEER_CONVERSATION_RETRY==='1'){
     const code=`
import assert from 'node:assert/strict';
import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
import {replayTranscriptEntries} from '${src}session/transcript/TranscriptReplay.ts';
import {JsonlTranscriptWriter} from '${src}session/transcript/JsonlTranscriptWriter.ts';
import {createAgentSession} from '${src}agent/session/createAgentSession.ts';
import {createAgentSessionStateFromReplay} from '${src}agent/session/AgentSession.ts';
import {createDefaultPermissionContext} from '${src}permission/index.ts';
import {createAgentLoopSidecarRuntimeFactory,createTcpAgentLoopSidecarConnectionFactory} from '${src}agent/index.ts';
import {parseModelConfig} from '${src}model/config/parseModelConfig.ts';
import {streamModel} from '${src}model/streaming/streamModel.ts';
const disk=await readTranscript(process.env.B_PROCESS_TRANSCRIPT),replay=replayTranscriptEntries(disk.entries);
const original=disk.entries.find(e=>e.type==='agent_loop_operation_started');
const saved=disk.entries.find(e=>e.type==='durable_message'&&e.message?.metadata?.queueItemId==='b-real-steer');
const writer=new JsonlTranscriptWriter({path:process.env.B_PROCESS_TRANSCRIPT});
writer.restoreState(Math.max(...disk.entries.map(e=>e.sequence)),disk.entries.at(-1).entryId);
let execute=0,prepare=0,tools=0;const http=[];
const connect=createTcpAgentLoopSidecarConnectionFactory(JSON.parse(process.env.B_PROCESS_ADDRESS));
const factory=createAgentLoopSidecarRuntimeFactory({connect:async input=>{const c=await connect(input);return{
 send:message=>{if(message.method==='execute')execute++;return c.send(message);},receive:()=>c.receive(),close:reason=>c.close(reason)};}});
const config=parseModelConfig({providers:{audit:{protocol:'openai',url:process.env.B_PROCESS_BASE,apiKey:'not-used',timeoutMs:45000,
 retry:{requestMaxRetries:0,streamMaxRetries:0},extraBody:{chat_template_kwargs:{enable_thinking:false}},
 models:{'Qwen3.5-27B':{capabilities:{supportsStreaming:true}}}}}});
const tool={name:'audit_unused',description:'Unused audit tool.',kind:'custom',inputSchema:{type:'object',properties:{}},
 isReadOnly:()=>true,isConcurrencySafe:()=>true,execute:async()=>({content:[]})};
const model={async prepare({request}){prepare++;
 assert.equal(request.messages.filter(m=>m.metadata?.queueItemId==='b-real-steer').length,1);
 return{request:{...request,maxOutputTokens:256,toolChoice:'none'},provider:request.provider,model:request.model};},
 async *stream({prepared,context}){yield*streamModel(prepared.request,config,{signal:context.abortSignal,fetch:async(url,init)=>{
 const body=JSON.parse(init.body);http.push(body);return fetch(url,init);}});}};
const session=createAgentSession({sessionId:original.sessionId,initialState:createAgentSessionStateFromReplay(original.sessionId,replay),
 restoredEntries:disk.entries,transcript:writer,collectFileArtifacts:false,
 config:{agentLoop:{preset:'legacy'},provider:'audit',model:'Qwen3.5-27B',cwd:process.env.B_PROCESS_ROOT,permissionMode:'default',
 permissionContext:createDefaultPermissionContext({cwd:process.env.B_PROCESS_ROOT,canPrompt:false})},
 dependencies:{router:{},ports:{model,tools:{list:()=>[tool],executeAll:async()=>{tools++;throw Error('unexpected tool');}}},
 tools:{registry:{list:()=>[tool]},scheduler:{executeAll:async()=>{throw Error('unexpected scheduler');}}}},agentLoopFactory:factory});
const events=[];
try{for await(const e of session.submit({type:'text',text:'Reply only B_STEER_RECOVERY_OK.'},
 {turnId:original.turnId+'-recovery',execution:{runId:original.runId+'-recovery',operationId:original.operationId+'-recovery'}}))events.push(e);}
finally{await session.dispose();await writer.close();}
const after=await readTranscript(process.env.B_PROCESS_TRANSCRIPT);
assert.equal(execute,1);assert.equal(prepare,1);assert.equal(http.length,1);assert.equal(tools,0);
assert.equal(JSON.stringify(http[0].messages).split('Reply only B_REAL_STEER_OK.').length-1,1);
assert.equal(after.entries.filter(e=>e.type==='durable_message'&&e.message?.metadata?.queueItemId==='b-real-steer').length,1);
assert.equal(after.entries.find(e=>e.entryId===saved.entryId).runtimeCommit.receiptId,saved.runtimeCommit.receiptId);
assert.deepEqual(after.entries.filter(e=>e.type.startsWith('agent_loop_operation_')&&e.operationId===original.operationId),
 disk.entries.filter(e=>e.type.startsWith('agent_loop_operation_')&&e.operationId===original.operationId));
assert.deepEqual(after.diagnostics,[]);
const terminals=events.filter(e=>e.type==='turn_completed');assert.equal(terminals.length,1);assert.equal(terminals[0].result.type,'success');
console.log(JSON.stringify({kind:'steer_retry',pid:process.pid,execute,prepare,tools,http:http.length,
 requestRoles:http[0].messages.map(m=>m.role),savedSteerOccurrences:1,before:disk.entries.length,after:after.entries.length,
 receiptId:saved.runtimeCommit.receiptId,entryId:saved.entryId,diagnostics:after.diagnostics,
 terminal:{type:terminals[0].result.type,text:terminals[0].result.finalMessage?.content?.filter(b=>b.type==='text').map(b=>b.text).join('')}}));`;
     const retry=start(code,{B_PROCESS_TRANSCRIPT:transcriptPath,B_PROCESS_ADDRESS:JSON.stringify(current.address),B_PROCESS_ROOT:root,B_PROCESS_BASE:base});
     const timer=setTimeout(()=>retry.child.kill('SIGKILL'),60000);
     try{assert.equal((await retry.exit).code,0,retry.stderr);}finally{clearTimeout(timer);}
     const result=retry.lines.find(x=>x.kind==='steer_retry');assert.ok(result);
     console.log('B_STEER_CONVERSATION_RETRY '+JSON.stringify(result));
    }
    continue;
   }
   if(mode.startsWith('abort_')){
    assert.equal(providerRequests,1);assert.equal(disk.recovery.state,'terminal');
    if(process.env.B_OBSERVE_CANCEL_RACE==='1'){
     assert.equal(events.filter(e=>e.type==='turn_completed').length,1);
     assert.equal(events.find(e=>e.type==='turn_completed').result.type,'aborted');
     assert.ok(cancelWire.some(x=>x.direction==='send'));
     console.log('B_CANCEL_RACE_OBSERVED '+JSON.stringify({mode,toolMessages:disk.tools.length,
      isErrors:disk.tools.map(e=>e.message.content.find(b=>b.type==='tool_result')?.isError),facts:disk.facts,replay:disk.replay}));
     if(process.env.B_CANCEL_CONVERSATION_RETRY==='1'){
      const code=`
import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
import {replayTranscriptEntries} from '${src}session/transcript/TranscriptReplay.ts';
import {JsonlTranscriptWriter} from '${src}session/transcript/JsonlTranscriptWriter.ts';
import {createAgentSession} from '${src}agent/session/createAgentSession.ts';
import {createAgentSessionStateFromReplay} from '${src}agent/session/AgentSession.ts';
import {createDefaultPermissionContext} from '${src}permission/index.ts';
import {createAgentLoopSidecarRuntimeFactory,createTcpAgentLoopSidecarConnectionFactory} from '${src}agent/index.ts';
import {parseModelConfig} from '${src}model/config/parseModelConfig.ts';
import {streamModel} from '${src}model/streaming/streamModel.ts';
import {createWriteFileTool} from '${src}tool/builtin/writeFile.ts';
const disk=await readTranscript(process.env.B_PROCESS_TRANSCRIPT),replay=replayTranscriptEntries(disk.entries);
const original=disk.entries.find(e=>e.type==='agent_loop_operation_started');
const writer=new JsonlTranscriptWriter({path:process.env.B_PROCESS_TRANSCRIPT});
writer.restoreState(Math.max(...disk.entries.map(e=>e.sequence)),disk.entries.at(-1).entryId);
let execute=0,model=0,tools=0;const http=[];
const real=process.env.B_CANCEL_RETRY_REAL_PROVIDER==='1';
const modelConfig=parseModelConfig({providers:{audit:{protocol:'openai',url:process.env.B_PROCESS_BASE,apiKey:'not-used',timeoutMs:45000,
 retry:{requestMaxRetries:0,streamMaxRetries:0},extraBody:{chat_template_kwargs:{enable_thinking:false}},
 models:{'Qwen3.5-27B':{capabilities:{supportsStreaming:true}}}}}});
const schema=process.env.B_BUILTIN_WRITE==='1'?createWriteFileTool():{name:'audit_append',description:'Original audit append tool.',
 kind:'custom',inputSchema:{type:'object',properties:{path:{type:'string'}},required:['path']},isReadOnly:()=>false,isConcurrencySafe:()=>false};
const retryModel={prepare:async({request})=>{model++;if(!real)throw Error('B_RETRY_REACHED_MODEL');
 return{request:{...request,maxOutputTokens:256,toolChoice:'none'},provider:request.provider,model:request.model};},
 async *stream({prepared,context}){yield*streamModel(prepared.request,modelConfig,{signal:context.abortSignal,fetch:async(url,init)=>{
  const body=JSON.parse(init.body);const response=await fetch(url,init);http.push({status:response.status,roles:body.messages.map(m=>m.role)});return response;
 }});}};
const connect=createTcpAgentLoopSidecarConnectionFactory(JSON.parse(process.env.B_PROCESS_ADDRESS));
const factory=createAgentLoopSidecarRuntimeFactory({connect:async input=>{const c=await connect(input);return{
 send:message=>{if(message.method==='execute')execute++;return c.send(message);},receive:()=>c.receive(),close:reason=>c.close(reason)};}});
const session=createAgentSession({sessionId:original.sessionId,initialState:createAgentSessionStateFromReplay(original.sessionId,replay),
 restoredEntries:disk.entries,transcript:writer,collectFileArtifacts:false,
 config:{agentLoop:{preset:'legacy'},provider:'audit',model:'Qwen3.5-27B',cwd:process.env.B_PROCESS_ROOT,permissionMode:'default',
 permissionContext:createDefaultPermissionContext({cwd:process.env.B_PROCESS_ROOT,canPrompt:false})},
 dependencies:{router:{},ports:{model:retryModel,
 tools:{list:()=>real?[schema]:[],executeAll:async()=>{tools++;throw Error('unexpected recovery tool');}}},tools:{registry:{list:()=>real?[schema]:[]},scheduler:{executeAll:async()=>[]}}},agentLoopFactory:factory});
const events=[];let thrown;
try{for await(const e of session.submit({type:'text',text:'continue after cancellation'},
 {turnId:original.turnId+'-recovery',execution:{runId:original.runId+'-recovery',operationId:original.operationId+'-recovery'}}))events.push(e);}
catch(error){thrown={code:error.code,message:error.message};}
await session.dispose();await writer.close();const after=await readTranscript(process.env.B_PROCESS_TRANSCRIPT);
console.log(JSON.stringify({kind:'conversation_retry',pid:process.pid,execute,model,tools,http,thrown,before:disk.entries.length,after:after.entries.length,
 diagnostics:after.diagnostics,terminal:events.filter(e=>e.type==='turn_completed').map(e=>({type:e.result.type,errors:e.result.errors}))}));`;
      const retry=start(code,{B_PROCESS_TRANSCRIPT:transcriptPath,B_PROCESS_ADDRESS:JSON.stringify(current.address),B_PROCESS_ROOT:root,B_PROCESS_BASE:base});
      const timer=setTimeout(()=>retry.child.kill('SIGKILL'),60000);
      try{assert.equal((await retry.exit).code,0,retry.stderr);}finally{clearTimeout(timer);}
      const result=retry.lines.find(x=>x.kind==='conversation_retry');assert.ok(result);assert.equal(result.tools,0);
      assert.equal(await readFile(target,'utf8'),'B_APPEND_ONCE\n');console.log('B_CANCEL_CONVERSATION_RETRY '+JSON.stringify({mode,...result}));
     }
     continue;
    }
    assert.equal(disk.tools.length,process.env.B_EXPECT_CANCEL_NO_RESULT==='1'?0:1);
    if(disk.tools.length)assert.ok(disk.tools[0].runtimeCommit?.receiptId);
    assert.equal(events.filter(e=>e.type==='turn_completed').length,1);
    if(process.env.B_EXPECT_ABORT_ERROR==='1'){
     const terminal=events.find(e=>e.type==='turn_completed');assert.equal(terminal.result.type,'error');
     assert.ok(terminal.result.errors.some(e=>e.message==='Step 1 completed with unresolved tool calls.'));
    }else assert.equal(events.filter(e=>e.type==='turn_completed'&&e.result?.type==='aborted').length,1);
    if(!mode.endsWith('baseline')&&process.env.B_EXPECT_CANCEL_NO_RESULT!=='1')assert.ok(observations.some(o=>o.type==='cached_module_response_replayed'&&o.module==='capability'));
    assert.equal(JSON.stringify(disk.tools).includes('Execution ended before a result'),false);
    continue;
   }
   if(mode==='steer'){
    assert.equal(providerRequests,2);assert.equal(disk.recovery.state,'terminal');
    assert.equal(disk.steers.length,1);assert.ok(disk.steers[0].runtimeCommit?.receiptId);
    assert.equal(events.filter(e=>e.type==='steer_applied').length,1);
    assert.equal(events.filter(e=>e.type==='steer_unapplied').length,0);
    assert.equal(events.filter(e=>e.type==='turn_completed'&&e.result?.type==='success').length,1);
    if(process.env.B_STEER_NO_CANCEL_BASELINE!=='1')assert.ok(observations.some(o=>o.type==='cached_module_response_replayed'&&o.module==='turn'));
    continue;
   }
   if(mode==='baseline'||mode==='disconnect'){
    assert.equal(providerRequests,2);assert.equal(disk.recovery.state,'terminal');
    assert.equal(events.filter(e=>e.type==='turn_completed'&&e.result?.type==='success').length,1);
    assert.equal(disk.tools.length,1);
    if(mode==='disconnect')assert.ok(observations.some(o=>o.type==='cached_module_response_replayed'&&o.module==='capability'));
   }else{
    assert.equal(providerRequests,1);
    assert.equal(disk.recovery.state,'result_unknown');
    if(mode==='unload'){
     const closed=current.record.lines.find(x=>x.kind==='listener_closed');
     assert.equal(closed.active,1);assert.equal(closed.settled,0);assert.equal(current.record.done,undefined);
     assert.equal(current.record.lines.filter(x=>x.kind==='settled').length,0);
     console.log('B_PROCESS_UNLOAD '+JSON.stringify({closed,processStillLive:true,settlementObserved:false}));
     if(process.env.B_UNLOAD_REOPEN==='1'){
      current.record.child.kill('SIGWINCH');const reopened=await waitFor(()=>current.record.lines.find(x=>x.kind==='listener_reopened'),'listener reopened');
      const queryConnect=createTcpAgentLoopSidecarConnectionFactory({...current.address,connectTimeoutMs:2000});
      const connection=await queryConnect({}),messages=[];let receiveError;
      const receiving=(async()=>{try{for await(const message of connection.receive())messages.push(message);}catch(error){receiveError=error.message;}})();
      const terminal=disk.operations.find(e=>e.outcome==='result_unknown');assert.ok(terminal);
      try{
       await connection.send({kind:'request',messageId:'b-unload-hello',method:'hello',payload:{runtimeObservation:1}});
       const hello=await waitFor(()=>messages.find(m=>m.inReplyTo==='b-unload-hello'),'reopened hello');assert.equal(hello.moduleInstanceId,original.instance);
       await connection.send({kind:'request',messageId:'b-unload-status-before',method:'status',requestId:terminal.requestId});
       const before=await waitFor(()=>messages.find(m=>m.inReplyTo==='b-unload-status-before'),'status before');assert.equal(before.ok,true);assert.equal(before.payload.state,'running');
       await connection.send({kind:'request',messageId:'b-unload-resume',method:'resume',streamId:terminal.streamId,previousBinding:terminal.binding,lastAppliedSequence:terminal.lastAppliedSequence});
       const resumed=await waitFor(()=>messages.find(m=>m.inReplyTo==='b-unload-resume'),'public resume');assert.equal(resumed.ok,true);
       const pending=await waitFor(()=>messages.find(m=>m.method==='module_call'&&m.module==='capability'),'pending capability replay');
       assert.equal(pending.messageId,pendingWriteId);assert.equal(pending.payload.operation,'execute_batch');
       let cancelled;
       if(process.env.B_UNLOAD_DEADLINE!=='1'){
        await connection.send({kind:'request',messageId:'b-unload-cancel',method:'cancel',runId:terminal.runId,operationId:terminal.operationId,requestId:terminal.requestId,reason:'B_UNLOAD_PUBLIC_CANCEL'});
        cancelled=await waitFor(()=>messages.find(m=>m.inReplyTo==='b-unload-cancel'),'public cancel');assert.equal(cancelled.ok,true);
       }
       const settled=await waitFor(()=>current.record.lines.find(x=>x.kind==='settled'),'old execution settled',45000);
       assert.equal(settled.active,0);assert.equal(settled.settled,1);
       const final=await waitFor(()=>messages.find(m=>m.kind==='event'&&m.final),'old stream final',5000);
       if(process.env.B_UNLOAD_DEADLINE==='1'){assert.equal(final.outcome,'result_unknown');assert.equal(final.code,'DEADLINE_EXCEEDED');}
       else assert.equal(final.outcome,'cancelled');
       await connection.send({kind:'request',messageId:'b-unload-status-after',method:'status',requestId:terminal.requestId});
       const after=await waitFor(()=>messages.find(m=>m.inReplyTo==='b-unload-status-after'),'status after');assert.equal(after.ok,true);assert.equal(after.payload.state,process.env.B_UNLOAD_DEADLINE==='1'?'resolving':'cancelled');
       const boundary=messages.length;
       await connection.send({kind:'request',messageId:'b-unload-resume-after',method:'resume',streamId:terminal.streamId,
        previousBinding:{moduleInstanceId:hello.moduleInstanceId,connectionGeneration:hello.connectionGeneration},lastAppliedSequence:final.sequence});
       const resumedAfter=await waitFor(()=>messages.find(m=>m.inReplyTo==='b-unload-resume-after'),'resume after terminal');assert.equal(resumedAfter.ok,true);
       await connection.send({kind:'request',messageId:'b-unload-after-barrier',method:'status',requestId:terminal.requestId});
       await waitFor(()=>messages.find(m=>m.inReplyTo==='b-unload-after-barrier'),'after resume status barrier');
       assert.equal(messages.slice(boundary).filter(m=>m.method==='module_call').length,0);
       const ended=messages.filter(m=>m.kind==='observation'&&m.ended===true);assert.ok(ended.length>0);
       const observationRecords=messages.filter(m=>m.kind==='observation').flatMap(m=>m.records);
       assert.ok(observationRecords.some(r=>r.name==='producer.ended'));
       assert.equal(await readFile(target,'utf8'),'B_APPEND_ONCE\n');assert.equal(toolExecutions,1);assert.equal(providerRequests,1);
       assert.equal(current.record.lines.filter(x=>x.kind==='factory').length,1);
       const afterReader=start(readerCode,{B_PROCESS_TRANSCRIPT:transcriptPath});const timer=setTimeout(()=>afterReader.child.kill('SIGKILL'),15000);
       try{assert.equal((await afterReader.exit).code,0,afterReader.stderr);}finally{clearTimeout(timer);}
       const afterDisk=afterReader.lines.find(x=>x.kind==='disk');assert.ok(afterDisk);assert.equal(afterDisk.count,disk.count);assert.deepEqual(afterDisk.operations,disk.operations);assert.deepEqual(afterDisk.facts,disk.facts);assert.equal(afterDisk.recovery.state,'result_unknown');
       console.log('B_UNLOAD_REOPEN '+JSON.stringify({pid:process.pid,sidecarPid:current.pid,readerPid:afterDisk.pid,deadline:process.env.B_UNLOAD_DEADLINE==='1',closed,reopened,hello:{moduleInstanceId:hello.moduleInstanceId,connectionGeneration:hello.connectionGeneration},before,resumed,pending,cancelled,settled,final,after,resumedAfter,pendingAfterTerminal:0,
        observation:{envelopes:messages.filter(m=>m.kind==='observation').length,ended:ended.length,producerEndRecords:observationRecords.filter(r=>r.name==='producer.ended').length,producers:[...new Set(observationRecords.map(r=>r.producerId))]},
        receiveError,hostEntries:afterDisk.count,hostOperationState:afterDisk.recovery.state,hostTools:afterDisk.tools.length}));
      }finally{await connection.close('b-unload-query-done');await receiving;}
     }
     continue;
    }
    assert.equal(original.record.done?.signal,'SIGKILL');
    assert.ok(observations.some(o=>o.type==='sidecar_instance_restarted'));
    assert.equal(current.record.lines.filter(x=>x.kind==='factory').length,0);
    if(process.env.B_HIGH_LEVEL_RETRY==='1'){
     assert.ok(projectStorage,'high level retry requires original native storage');
     const code=`
import assert from 'node:assert/strict';
import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
import {resumeAgentSession} from '${src}session/resume/resumeAgentSession.ts';
import {createDefaultPermissionContext} from '${src}permission/index.ts';
import {createAgentLoopSidecarRuntimeFactory,createTcpAgentLoopSidecarConnectionFactory} from '${src}agent/index.ts';
import {SessionAgentLoopOperationLedger} from '${src}agent/modules/transport/sessionOperationLedger.ts';
import {parseModelConfig} from '${src}model/config/parseModelConfig.ts';
import {streamModel} from '${src}model/streaming/streamModel.ts';
const disk=await readTranscript(process.env.B_PROCESS_TRANSCRIPT),original=disk.entries.find(e=>e.type==='agent_loop_operation_started');
const oldOperations=disk.entries.filter(e=>e.type.startsWith('agent_loop_operation_')&&e.operationId===original.operationId);
const oldFacts=disk.entries.filter(e=>e.type==='tool_result'||e.type==='tool_result_message');
let execute=0,prepare=0,tools=0,reconciliations=0;const http=[],canonical=[];
const connect=createTcpAgentLoopSidecarConnectionFactory(JSON.parse(process.env.B_PROCESS_ADDRESS));
const factory=createAgentLoopSidecarRuntimeFactory({reconcileResultUnknown:unknown=>{reconciliations++;assert.equal(unknown.requestId,original.requestId);return undefined;},connect:async input=>{
 const c=await connect(input);return{send:message=>{if(message.method==='execute')execute++;return c.send(message);},receive:()=>c.receive(),close:reason=>c.close(reason)};
}});
const config=parseModelConfig({providers:{audit:{protocol:'openai',url:process.env.B_PROCESS_BASE,apiKey:'not-used',timeoutMs:45000,
 retry:{requestMaxRetries:0,streamMaxRetries:0},extraBody:{chat_template_kwargs:{enable_thinking:false}},models:{'Qwen3.5-27B':{capabilities:{supportsStreaming:true}}}}}});
const schema={name:'audit_append',description:'Original append tool, never execute during recovery.',kind:'custom',inputSchema:{type:'object',properties:{path:{type:'string'}},required:['path']},isReadOnly:()=>false,isConcurrencySafe:()=>false};
const model={async prepare({request}){prepare++;canonical.push(request.messages.map((message,index)=>({index,role:message.role,blocks:message.content.map(block=>({type:block.type,id:block.id,toolCallId:block.toolCallId,isError:block.isError,content:block.type==='tool_result'?block.content:undefined}))})));return{request:{...request,maxOutputTokens:256,toolChoice:'none'},provider:request.provider,model:request.model};},
 async *stream({prepared,context}){yield*streamModel(prepared.request,config,{signal:context.abortSignal,fetch:async(url,init)=>{const body=JSON.parse(init.body);const response=await fetch(url,init);http.push({status:response.status,roles:body.messages.map(m=>m.role),tools:body.messages.filter(m=>m.role==='tool')});return response;}});}};
let resumed,thrown;const events=[];
try{
 resumed=await resumeAgentSession({sessionId:original.sessionId,projectStorage:{projectRoot:process.env.B_PROCESS_ROOT,pilotHome:process.env.B_PROCESS_ROOT},collectFileArtifacts:false,
 config:{agentLoop:{preset:'legacy'},provider:'audit',model:'Qwen3.5-27B',cwd:process.env.B_PROCESS_ROOT,permissionMode:'default',permissionContext:createDefaultPermissionContext({cwd:process.env.B_PROCESS_ROOT,canPrompt:false})},
 dependencies:{router:{},ports:{model,tools:{list:()=>[schema],executeAll:async()=>{tools++;throw Error('unexpected recovery tool');}}},tools:{registry:{list:()=>[schema]},scheduler:{executeAll:async()=>{throw Error('unexpected recovery scheduler');}}}},agentLoopFactory:factory});
 const old=process.env.B_HIGH_LEVEL_CASE==='old';
 for await(const event of resumed.session.submit({type:'text',text:'Do not call tools. Reply only B_NATIVE_STORAGE_RECOVERY_OK.'},
 {turnId:old?original.turnId:original.turnId+'-native-recovery-'+process.env.B_HIGH_LEVEL_CASE,execution:{runId:old?original.runId:original.runId+'-native-recovery-'+process.env.B_HIGH_LEVEL_CASE,operationId:old?original.operationId:original.operationId+'-native-recovery-'+process.env.B_HIGH_LEVEL_CASE}}))events.push(event);
}catch(error){thrown={name:error.name,code:error.code,message:error.message};}
finally{await resumed?.handle.dispose('b-native-storage-recovery-done');}
const after=await readTranscript(process.env.B_PROCESS_TRANSCRIPT);
assert.deepEqual(after.entries.filter(e=>e.type.startsWith('agent_loop_operation_')&&e.operationId===original.operationId),oldOperations);
for(const entry of oldFacts)assert.deepEqual(after.entries.find(e=>e.entryId===entry.entryId),entry);
assert.equal(tools,0);assert.deepEqual(after.diagnostics,[]);
const ledger=new SessionAgentLoopOperationLedger({sessionId:original.sessionId,transcript:{},restoredEntries:after.entries});
assert.equal(ledger.recover(original).state,'result_unknown');
const added=after.entries.filter(e=>!disk.entries.some(old=>old.entryId===e.entryId)),terminals=events.filter(e=>e.type==='turn_completed');
assert.equal(reconciliations,0);
if(process.env.B_HIGH_LEVEL_CASE==='old'){
 assert.equal(execute,0);assert.equal(prepare,0);assert.equal(http.length,0);assert.equal(thrown?.code,'duplicate_turn_start');assert.equal(terminals.length,0);
}else{
 assert.equal(thrown,undefined);assert.equal(execute,1);assert.equal(prepare,1);assert.equal(terminals.length,1);
 if(process.env.B_HIGH_LEVEL_CASE==='new'){
  assert.equal(http.length,0);assert.equal(terminals[0].result.type,'error');assert.match(terminals[0].result.errors[0].message,/Context contains unpaired tool calls/);
  const compensation=added.filter(e=>e.type==='tool_result_message');assert.equal(compensation.length,1);
  const block=compensation[0].message.content.find(block=>block.type==='tool_result');assert.equal(block.isError,true);assert.equal(block.toolCallId,oldFacts[0].result.toolCallId);
  assert.match(JSON.stringify(block),/Model error interrupted tool execution/);assert.ok(compensation[0].runtimeCommit?.receiptId);
 }else{
  assert.equal(http.length,1);assert.equal(http[0].status,200);assert.equal(terminals[0].result.type,'success');
  assert.deepEqual(http[0].tools.map(message=>message.content),['[result truncated]']);
 }
}
const {createAgentProjectSessionStorage}=await import('${src}session/storage/ProjectSessionStorage.ts');
const verification=createAgentProjectSessionStorage({projectRoot:process.env.B_PROCESS_ROOT,pilotHome:process.env.B_PROCESS_ROOT,sessionId:original.sessionId});
let receiptQueries=[];
try{await verification.restore();for(const entry of after.entries.filter(e=>e.type==='tool_result_message')){
 const commit=entry.runtimeCommit;assert.ok(commit);const queried=await verification.transcript.queryCommitEntries(commit.operationId);
 assert.ok(queried.some(record=>record.entryId===entry.entryId&&record.runtimeCommit.receiptId===commit.receiptId));
 receiptQueries.push({entryId:entry.entryId,receiptId:commit.receiptId,commitOperationId:commit.operationId,queried:queried.map(record=>record.entryId)});
}}finally{await verification.dispose();}
console.log(JSON.stringify({kind:'native_storage_retry',pid:process.pid,mode:process.env.B_HIGH_LEVEL_CASE,resumed:!!resumed,diagnostics:resumed?.diagnostics,
 execute,prepare,tools,reconciliations,http,canonical,receiptQueries,thrown,before:disk.entries.length,after:after.entries.length,oldOperationState:ledger.recover(original).state,
 original:{requestId:original.requestId,binding:original.binding},oldFacts:oldFacts.map(e=>({entryId:e.entryId,type:e.type,receiptId:e.runtimeCommit?.receiptId})),
 added:after.entries.filter(e=>!disk.entries.some(old=>old.entryId===e.entryId)).map(e=>({type:e.type,turnId:e.turnId,outcome:e.outcome,resultType:e.result?.type,
 ...(e.type==='tool_result_message'?{message:e.message,receiptId:e.runtimeCommit?.receiptId}: {})})),
 terminals:events.filter(e=>e.type==='turn_completed').map(e=>({type:e.result.type,errors:e.result.errors}))}));`;
     for(const recoveryMode of ['old','new','new_again']){
      const retry=start(code,{B_PROCESS_TRANSCRIPT:transcriptPath,B_PROCESS_ADDRESS:JSON.stringify(current.address),B_PROCESS_ROOT:root,B_PROCESS_BASE:base,B_HIGH_LEVEL_CASE:recoveryMode});
      const timer=setTimeout(()=>retry.child.kill('SIGKILL'),60000);
      try{assert.equal((await retry.exit).code,0,retry.stderr);}finally{clearTimeout(timer);}
      const result=retry.lines.find(x=>x.kind==='native_storage_retry');assert.ok(result);
      if(denied)await assert.rejects(readFile(target,'utf8'),{code:'ENOENT'});
      else assert.equal(await readFile(target,'utf8'),'B_APPEND_ONCE\n');
      console.log('B_NATIVE_STORAGE_RETRY '+JSON.stringify(result));
     }
     assert.ok(current.record.lines.filter(x=>x.kind==='factory').length<=2);
     continue;
    }
    const recoveryCode=`
import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
import {JsonlTranscriptWriter} from '${src}session/transcript/JsonlTranscriptWriter.ts';
import {createAgentSession} from '${src}agent/session/createAgentSession.ts';
import {createDefaultPermissionContext} from '${src}permission/index.ts';
import {createAgentLoopSidecarRuntimeFactory,createTcpAgentLoopSidecarConnectionFactory} from '${src}agent/index.ts';
const disk=await readTranscript(process.env.B_PROCESS_TRANSCRIPT);
const records=disk.entries.filter(e=>e.type.startsWith('agent_loop_operation_'));
const original=records[0];let execute=0,model=0,tools=0;
const connect=createTcpAgentLoopSidecarConnectionFactory(JSON.parse(process.env.B_PROCESS_ADDRESS));
const factory=createAgentLoopSidecarRuntimeFactory({connect:async input=>{
 const c=await connect(input);return {send:message=>{if(message.method==='execute')execute++;return c.send(message);},
 receive:()=>c.receive(),close:reason=>c.close(reason)};
}});
const writer=new JsonlTranscriptWriter({path:process.env.B_PROCESS_TRANSCRIPT+'.retry'});
const session=createAgentSession({sessionId:original.sessionId,restoredEntries:records,transcript:writer,
 config:{agentLoop:{preset:'legacy'},provider:'audit',model:'Qwen3.5-27B',cwd:process.env.B_PROCESS_ROOT,
 permissionMode:'default',permissionContext:createDefaultPermissionContext({cwd:process.env.B_PROCESS_ROOT,canPrompt:false})},
 dependencies:{router:{},ports:{model:{prepare:async()=>{model++;throw Error('must not invoke');},async *stream(){}},
 tools:{list:()=>[],executeAll:async()=>{tools++;return [];}}},tools:{registry:{list:()=>[]},scheduler:{executeAll:async()=>[]}}},
 agentLoopFactory:factory});
const events=[];let thrown;
try{for await(const e of session.submit({type:'text',text:'retry old operation'},
 {turnId:original.turnId,execution:{runId:original.runId,operationId:original.operationId}}))events.push(e);}
catch(error){thrown={code:error.code,message:error.message};}
await session.dispose();await writer.close();
console.log(JSON.stringify({kind:'retry',pid:process.pid,execute,model,tools,thrown,
 terminal:events.filter(e=>e.type==='turn_completed').map(e=>({type:e.result.type,errors:e.result.errors}))}));
`;
    const retry=start(recoveryCode,{B_PROCESS_TRANSCRIPT:transcriptPath,B_PROCESS_ADDRESS:JSON.stringify(current.address),B_PROCESS_ROOT:root});
    const retryTimer=setTimeout(()=>retry.child.kill('SIGKILL'),20000);
    try{const exit=await retry.exit;assert.equal(exit.code,0,retry.stderr);}finally{clearTimeout(retryTimer);}
    const retryResult=retry.lines.find(x=>x.kind==='retry');assert.ok(retryResult);
    assert.equal(retryResult.execute,0);assert.equal(retryResult.model,0);assert.equal(retryResult.tools,0);
    assert.equal(current.record.lines.filter(x=>x.kind==='factory').length,0);
    console.log('B_PROCESS_RETRY '+JSON.stringify(retryResult));
    const freshWriter=new JsonlTranscriptWriter({path:join(root,'new-scope.jsonl')});
    const fresh=createAgentSession({sessionId:'b-new-scope-session',config,transcript:freshWriter,
     dependencies:{router:{},ports:{model,tools},tools:{registry:{list:tools.list},scheduler:{executeAll:tools.executeAll}}},agentLoopFactory:factory});
    const freshEvents=[];
    try{for await(const e of fresh.submit({type:'text',text:'B_NEW_SCOPE: Do not call tools. Reply only B_NEW_SCOPE_OK.'},
     {turnId:'b-new-scope-turn',execution:{runId:'b-new-scope-run',operationId:'b-new-scope-operation'}}))freshEvents.push(e);}
    finally{await fresh.dispose();await freshWriter.close();}
    assert.equal(freshEvents.filter(e=>e.type==='turn_completed'&&e.result?.type==='success').length,1);
    assert.equal(toolExecutions,1);assert.equal(await readFile(target,'utf8'),'B_APPEND_ONCE\n');
    assert.equal(current.record.lines.filter(x=>x.kind==='factory').length,1);
    console.log('B_PROCESS_NEW_SCOPE '+JSON.stringify({pid:current.pid,providerRequests,executeRequests,toolExecutions,
     terminal:freshEvents.filter(e=>e.type==='turn_completed').map(e=>cleanResult(e.result))}));
   }
  }finally{
   clearTimeout(deadline);await session.dispose();await transcript.close();for(const p of logs)await stop(p);
  }
 }
 console.log('B_PROCESS_ASSERTIONS pass');
}finally{
 for(const child of children)await stop(child);
 await stop(tunnel);await rm(root,{recursive:true,force:true});
 console.log('B_PROCESS_CLEANUP '+JSON.stringify({children:children.map(p=>({pid:p.child.pid,exit:p.done})),ssh:tunnel?.done}));
}
JS
```

命令结束时的 `B_PROCESS_RESULT` 保存实际身份、operation 记录与宿主输出；`B_PROCESS_ASSERTIONS pass` 只表示上列局部断言满足。替换场景保留原 operation unknown，不应以新实例身份重发旧 execute。
