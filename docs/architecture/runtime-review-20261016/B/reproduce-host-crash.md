# 宿主 SIGKILL 后完整原生 storage 恢复

在本 worktree 根目录运行，需要 jinan40 的真实 Qwen3.5-27B。监督进程、宿主、sidecar、读盘及恢复进程分开。原生默认 scheduler 执行自定义临时追加并保存 domain 成功，宿主准备发送 capability 响应时通过 IPC 报告；监督进程立即 SIGKILL 宿主，不允许它运行 session.dispose 或补写 unknown。随后独立读取完整 storage，公开查询仍存活的原 sidecar，再 SIGKILL sidecar 并启动新实例，三个独立恢复进程调用原 resumeAgentSession。监督进程不持有 session、不补造 terminal 或核对结论。该命令用于记录当前行为，不预设验收成功。

加 `B_HOST_STEER=1` 改为原turn真实provider开始前调用session.steer，保存原生durable_message/receipt后、persist_steer响应发送前SIGKILL宿主，不执行追加。恢复仍使用完整原生storage，报告原Steer在canonical及实际HTTP的出现次数、inbox变更、收据独立查询；不把新turn成功当旧item交付。

加 `B_HOST_LIVE_OWNER=1` 时，监督进程在宿主暂停于上述响应发送点期间，先启动第二个 `resumeAgentSession` owner 读取同一份 project storage 并尝试原 turn；该 owner 只应命中 `duplicate_turn_start`，不发送 execute/model/tool 请求。Steer 模式额外核对持久 domain inbox，工具模式额外核对原文件只有一次追加；此分支用于区分持久事实与原 owner 的内存/在途状态，不改变后续 SIGKILL/恢复流程。

在 `B_HOST_LIVE_OWNER=1` 上再加 `B_HOST_LIVE_NEW_SCOPE=1` 时，第二 owner 使用不同的 turn/run/operation identity 和 `toolChoice:none`。命令断言当前观察到的新 scope 单次 execute/prepare/HTTP200 与单一 success，并核对原 entries 前缀、operation、工具/Steer 事实不变；绿色仅表示该行为复现，不代表恢复验收。第二 owner 完成时原宿主仍暂停且存活，随后才 SIGKILL 原宿主、独立正式 restore 并查询原 sidecar。此模式在原 sidecar 查询后清理，不启动 replacement 或 old/new/new_again 三个恢复 child；不测试原宿主恢复写入或同时竞争写入。

以上两开关上再加 `B_HOST_LIVE_RELEASE=1`，改为第二 owner 完成后通过 IPC 放行原宿主，记录原宿主自然结算、物理 JSONL 追加顺序和独立正式 restore/冷 resume。工具态在原工具执行后的模型 prepare 使用 `toolChoice:none`，避免强制再次调用；不更改原工具执行和持久化。此模式不执行 SIGKILL/replacement 恢复链，仍只在临时 session 上运行；进程成功或 provider success 不代表持久恢复通过。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {createInterface} from 'node:readline';
import {createTcpAgentLoopSidecarConnectionFactory} from './src/agent/index.ts';
const src=new URL('./src/',import.meta.url).href,root=await mkdtemp(join(tmpdir(),'b-host-crash-'));
const children=[];
function start(code,env={}){
 const child=spawn(process.execPath,['--import','tsx','--input-type=module'],{env:{...process.env,...env},stdio:['pipe','pipe','pipe','ipc']});
 const record={child,lines:[],messages:[],stderr:'',done:undefined};
 record.exit=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',(code,signal)=>{record.done={code,signal};resolve(record.done);});});
 child.on('message',message=>record.messages.push(message));
 createInterface({input:child.stdout}).on('line',line=>{try{record.lines.push(JSON.parse(line));}catch{record.lines.push({raw:line});}});
 child.stderr.on('data',data=>record.stderr+=data);children.push(record);child.stdin.end(code);return record;
}
async function waitFor(check,label,ms=60000){const end=Date.now()+ms;while(Date.now()<end){const value=check();if(value)return value;await new Promise(r=>setTimeout(r,20));}throw Error('Timed out: '+label);}
async function stop(record,signal='SIGTERM'){
 if(!record||record.done)return;record.child.kill(signal);const timer=setTimeout(()=>record.child.kill('SIGKILL'),3000);
 try{await record.exit;}finally{clearTimeout(timer);}
}
const sidecarCode=`
import {AgentLoopSidecarServer,AgentLoopSidecarTcpServer} from '${src}agent/index.ts';
import {createSidecarExecution} from '${src}cli/pilotdeck-agent-loop-default-factory.ts';
const capabilities={capabilitiesVersion:'2.0',agentLoopPlugins:2,runtimeCommitReceipts:1,runtimeObservation:1,methods:[
 {name:'execute',enabled:true,profiles:['streaming'],resumeSupport:'streaming'},
 {name:'resume',enabled:true},{name:'ack',enabled:true},{name:'status',enabled:true}]};
const server=new AgentLoopSidecarServer(async input=>{console.log(JSON.stringify({kind:'factory',pid:process.pid,operationId:input.request.operationId}));return createSidecarExecution(input);},
 {capabilities,moduleInstanceId:process.env.B_HOST_INSTANCE});
const tcp=new AgentLoopSidecarTcpServer(server),address=await tcp.listen({port:Number(process.env.B_HOST_PORT)});
console.log(JSON.stringify({kind:'ready',pid:process.pid,address}));
process.on('SIGTERM',()=>{void tcp.close().then(()=>process.exit(0));});`;
const common=`
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
import {SessionAgentLoopOperationLedger} from '${src}agent/modules/transport/sessionOperationLedger.ts';
import {validateSessionDomainLog} from '${src}session/events/SessionDomainValidation.ts';
import {createAgentProjectSessionStorage} from '${src}session/storage/ProjectSessionStorage.ts';
import {createAgentLoopSidecarRuntimeFactory,createTcpAgentLoopSidecarConnectionFactory} from '${src}agent/index.ts';
import {createDefaultPermissionContext} from '${src}permission/index.ts';
import {parseModelConfig} from '${src}model/config/parseModelConfig.ts';
import {streamModel} from '${src}model/streaming/streamModel.ts';
const root=process.env.B_HOST_ROOT;
const steerMode=process.env.B_HOST_STEER==='1';
const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:'b-host-session'});
const modelConfig=parseModelConfig({providers:{audit:{protocol:'openai',url:process.env.B_HOST_BASE,apiKey:'not-used',timeoutMs:45000,
 retry:{requestMaxRetries:0,streamMaxRetries:0},extraBody:{chat_template_kwargs:{enable_thinking:false}},models:{'Qwen3.5-27B':{capabilities:{supportsStreaming:true}}}}}});
const config={agentLoop:{preset:'legacy'},provider:'audit',model:'Qwen3.5-27B',cwd:root,permissionMode:'default',
 permissionContext:createDefaultPermissionContext({cwd:root,canPrompt:false})};
const connect=createTcpAgentLoopSidecarConnectionFactory(JSON.parse(process.env.B_HOST_ADDRESS));
const schema={name:'audit_append',description:'Append one marker to the specified temporary file.',kind:'custom',
 inputSchema:{type:'object',properties:{path:{type:'string'}},required:['path'],additionalProperties:false},isReadOnly:()=>false,isConcurrencySafe:()=>false};
`;
const hostCode=common+`
import {appendFile} from 'node:fs/promises';
import {createAgentSession} from '${src}agent/session/createAgentSession.ts';
import {ToolRegistry} from '${src}tool/registry/ToolRegistry.ts';
let execute=0,tools=0,http=0,pending,streams=0;
const registry=new ToolRegistry();registry.register({...schema,checkPermissions:async()=>({type:'allow',reason:{type:'tool',toolName:'audit_append',message:'Temporary audit target.'}}),execute:async input=>{
 tools++;assert.equal(input.path,root+'/effect.txt');await appendFile(input.path,'B_HOST_ONCE\\n');
 return {content:[{type:'text',text:'B_HOST_APPEND_OK'}]};
}});
const model={prepare:async({request})=>({request:{...request,maxOutputTokens:256,toolChoice:steerMode||(process.env.B_HOST_LIVE_RELEASE==='1'&&tools>0)?'none':{type:'tool',name:'audit_append'}},provider:request.provider,model:request.model}),
 async *stream({prepared,context}){
  if(steerMode&&streams++===0)assert.deepEqual(await session.steer({turnId:'b-host-turn',itemId:'b-host-steer',message:{role:'user',
   content:[{type:'text',text:'B_HOST_SAVED_STEER: reply only B_STEER_HOST_OK.'}],metadata:{queueItemId:'b-host-steer'}}}),{accepted:true});
  yield*streamModel(prepared.request,modelConfig,{signal:context.abortSignal,fetch:async(url,init)=>{http++;return fetch(url,init);}});
 }};
const factory=createAgentLoopSidecarRuntimeFactory({connect:async input=>{const c=await connect(input);return{
 async send(message){if(message.method==='execute')execute++;
  if(message.kind==='response'&&message.inReplyTo===pending){
   assert.equal(message.ok,true);const disk=await readTranscript(storage.transcriptPath);
   assert.equal(disk.entries.filter(e=>e.type==='tool_result').length,steerMode?0:1);
   assert.equal(disk.entries.filter(e=>e.type==='tool_result_message').length,0);
   assert.equal(disk.entries.filter(e=>e.type==='agent_loop_operation_terminal').length,0);
   process.send({kind:'crash_point',pid:process.pid,transcriptPath:storage.transcriptPath,execute,tools,http,pending,response:message,
    operations:disk.entries.filter(e=>e.type.startsWith('agent_loop_operation_')),facts:disk.entries.filter(e=>e.type==='tool_result'||e.type==='durable_message'||e.type==='inbox_mutation'),entries:disk.entries.length});
   if(process.env.B_HOST_LIVE_RELEASE==='1')await new Promise(resolve=>process.once('message',message=>{assert.equal(message.kind,'release');resolve();}));
   else await new Promise(()=>{});
  }return c.send(message);
 },async *receive(){for await(const message of c.receive()){
  if(message.kind==='request'&&message.method==='module_call'&&
   (steerMode?message.module==='turn'&&message.payload?.operation==='persist_steer':message.module==='capability'&&message.payload?.operation==='execute_batch'))pending=message.messageId;
  yield message;
 }},close:reason=>c.close(reason)};}});
const session=createAgentSession({sessionId:'b-host-session',config,transcript:storage.transcript,storage,collectFileArtifacts:false,
 dependencies:{router:{},ports:{model},tools:{registry}},agentLoopFactory:factory});
const events=[];let thrown;
try{for await(const event of session.submit({type:'text',text:steerMode?'Do not call tools. Reply only B_HOST_INITIAL.':'Call audit_append once with path '+root+'/effect.txt, then reply B_HOST_APPEND_OK.'},
 {turnId:'b-host-turn',execution:{runId:'b-host-run',operationId:'b-host-operation'}}))events.push(event);}
catch(error){if(process.env.B_HOST_LIVE_RELEASE!=='1')throw error;thrown={code:error.code,message:error.message};}
if(process.env.B_HOST_LIVE_RELEASE==='1'){
 console.log(JSON.stringify({kind:'released_host',pid:process.pid,execute,tools,http,thrown,terminals:events.filter(e=>e.type==='turn_completed'),steer:events.filter(e=>e.type==='steer_applied'||e.type==='steer_unapplied')}));
 await session.dispose();await storage.dispose();process.disconnect();
}else
throw Error('unexpected host completion');`;
const releaseReaderCode=common+`
import {resumeAgentSession} from '${src}session/resume/resumeAgentSession.ts';
const disk=await readTranscript(storage.transcriptPath),raw=(await readFile(storage.transcriptPath,'utf8')).trim().split('\\n').map(line=>JSON.parse(line));
let restored,restoreError,resumed,resumeError,modelCalls=0,runtimeCalls=0;
try{const result=await storage.restore();restored={entries:result.entries.length,diagnostics:result.diagnostics};}
catch(error){restoreError={code:error.code,message:error.message};}
try{resumed=await resumeAgentSession({sessionId:'b-host-session',projectStorage:{projectRoot:root,pilotHome:root},config,collectFileArtifacts:false,
 dependencies:{router:{},ports:{model:{prepare:async()=>{modelCalls++;throw Error('cold reader model forbidden');},stream:async function*(){modelCalls++;throw Error('cold reader model forbidden');}}}},
 agentLoopFactory:()=>{runtimeCalls++;throw Error('cold reader runtime forbidden');}});}
catch(error){resumeError={code:error.code,message:error.message};}
finally{await resumed?.handle.dispose('b-host-release-reader');}
const operations=disk.entries.filter(e=>e.type==='agent_loop_operation_terminal'),turns=disk.entries.filter(e=>e.type==='turn_result');
const backward=raw.findIndex((e,i)=>i>0&&e.sequence<=raw[i-1].sequence),duplicates=[...new Set(raw.filter((e,i)=>raw.findIndex(x=>x.sequence===e.sequence)!==i).map(e=>e.sequence))];
assert.equal(restoreError?.code,'sequence_not_increasing');assert.equal(resumeError?.code,'sequence_not_increasing');
assert.equal(modelCalls,0);assert.equal(runtimeCalls,0);assert(backward>0);assert(duplicates.length>0);assert.deepEqual(disk.diagnostics,[]);
assert.equal(operations.length,2);assert(operations.every(e=>e.outcome==='completed'));assert.equal(turns.length,2);assert(turns.every(e=>e.result.type==='success'));
assert.equal(raw.filter(e=>e.type==='tool_result').length,steerMode?0:1);assert.equal(raw.filter(e=>e.type==='tool_result_message').length,steerMode?0:1);
assert.equal(raw.filter(e=>e.type==='durable_message'&&e.message?.metadata?.queueItemId==='b-host-steer').length,steerMode?1:0);
console.log(JSON.stringify({kind:'release_reader',pid:process.pid,entries:disk.entries.length,diagnostics:disk.diagnostics,restored,restoreError,resumed:!!resumed,resumeError,modelCalls,runtimeCalls,
 physicalSequences:raw.map(e=>e.sequence),duplicates,firstBackward:raw.slice(backward-1,backward+1).map(e=>({type:e.type,sequence:e.sequence,entryId:e.entryId,parentEntryId:e.parentEntryId,turnId:e.turnId})),
 operations:operations.map(e=>({operationId:e.operationId,sequence:e.sequence,outcome:e.outcome})),turns:turns.map(e=>({turnId:e.turnId,sequence:e.sequence,type:e.result.type})),
 facts:disk.entries.filter(e=>['tool_result','tool_result_message','durable_message','inbox_mutation'].includes(e.type)).map(e=>({type:e.type,sequence:e.sequence,entryId:e.entryId,receiptId:e.runtimeCommit?.receiptId,mutation:e.mutation}))}));
await storage.dispose();`;
const readerCode=common+`
const disk=await readTranscript(storage.transcriptPath),operations=disk.entries.filter(e=>e.type.startsWith('agent_loop_operation_'));
const original=operations[0],ledger=new SessionAgentLoopOperationLedger({sessionId:original.sessionId,transcript:{},restoredEntries:disk.entries});
if(process.env.B_HOST_LIVE_NEW_SCOPE==='1'){
 const restored=await storage.restore();assert.equal(restored.entries.length,disk.entries.length);
 console.log(JSON.stringify({kind:'formal_restore',pid:process.pid,entries:restored.entries.length,diagnostics:restored.diagnostics}));
}
console.log(JSON.stringify({kind:'disk',pid:process.pid,entries:disk.entries.length,diagnostics:disk.diagnostics,operations,
 facts:disk.entries.filter(e=>e.type==='tool_result'||e.type==='durable_message'||e.type==='inbox_mutation'),tools:disk.entries.filter(e=>e.type==='tool_result_message'),
 turns:disk.entries.filter(e=>e.type==='turn_result'),recovery:ledger.recover(original)}));
await storage.dispose();`;
const recoveryCode=common+`
import {resumeAgentSession} from '${src}session/resume/resumeAgentSession.ts';
const before=await readTranscript(storage.transcriptPath),original=before.entries.find(e=>e.type==='agent_loop_operation_started');
const oldOperations=before.entries.filter(e=>e.type.startsWith('agent_loop_operation_')&&e.operationId===original.operationId);
const oldFacts=before.entries.filter(e=>e.type==='tool_result'||e.type==='tool_result_message'||e.type==='durable_message'||e.type==='inbox_mutation');
let execute=0,prepare=0,tools=0,reconciliations=0;const http=[],canonical=[];
const factory=createAgentLoopSidecarRuntimeFactory({reconcileResultUnknown:()=>{reconciliations++;return undefined;},connect:async input=>{
 const c=await connect(input);return{send:message=>{if(message.method==='execute')execute++;return c.send(message);},receive:()=>c.receive(),close:reason=>c.close(reason)};
}});
const model={prepare:async({request})=>{prepare++;canonical.push(request.messages);return{request:{...request,maxOutputTokens:256,toolChoice:'none'},provider:request.provider,model:request.model};},
 async *stream({prepared,context}){yield*streamModel(prepared.request,modelConfig,{signal:context.abortSignal,fetch:async(url,init)=>{
  const body=JSON.parse(init.body),response=await fetch(url,init);http.push({status:response.status,messages:body.messages});return response;
 }});}};
let resumed,thrown;const events=[],mode=process.env.B_HOST_RECOVERY;
try{
 resumed=await resumeAgentSession({sessionId:original.sessionId,projectStorage:{projectRoot:root,pilotHome:root},config,collectFileArtifacts:false,
  dependencies:{router:{},ports:{model,tools:{list:()=>[schema],executeAll:async()=>{tools++;throw Error('recovery tool forbidden');}}},
  tools:{registry:{list:()=>[schema]},scheduler:{executeAll:async()=>{throw Error('recovery scheduler forbidden');}}}},agentLoopFactory:factory});
 const old=mode==='old';
 for await(const event of resumed.session.submit({type:'text',text:'Do not call tools. Reply only B_HOST_RECOVERED.'},
  {turnId:old?original.turnId:original.turnId+'-'+mode,execution:{runId:old?original.runId:original.runId+'-'+mode,operationId:old?original.operationId:original.operationId+'-'+mode}}))events.push(event);
}catch(error){thrown={code:error.code,message:error.message};}
finally{await resumed?.handle.dispose('b-host-recovery-done');}
const after=await readTranscript(storage.transcriptPath),ledger=new SessionAgentLoopOperationLedger({sessionId:original.sessionId,transcript:{},restoredEntries:after.entries});
assert.deepEqual(after.entries.filter(e=>e.type.startsWith('agent_loop_operation_')&&e.operationId===original.operationId),oldOperations);
for(const entry of oldFacts)assert.deepEqual(after.entries.find(e=>e.entryId===entry.entryId),entry);
assert.deepEqual(after.diagnostics,[]);assert.equal(tools,0);assert.equal(ledger.recover(original).state,'incomplete');
assert.equal(reconciliations,0);
assert(resumed.diagnostics.some(d=>d.message==='Skipping durable message for incomplete turn b-host-turn.'));
const terminals=events.filter(e=>e.type==='turn_completed'),receiptQueries=[];
await storage.restore();
for(const entry of oldFacts.filter(e=>e.type==='durable_message'&&e.message.metadata?.queueItemId==='b-host-steer')){
 assert(entry.runtimeCommit?.receiptId);const records=await storage.transcript.queryCommitEntries(entry.runtimeCommit.operationId);
 assert(records.some(record=>record.entryId===entry.entryId&&record.runtimeCommit.receiptId===entry.runtimeCommit.receiptId));
 receiptQueries.push({entryId:entry.entryId,receiptId:entry.runtimeCommit.receiptId,operationId:entry.runtimeCommit.operationId,queried:records.map(record=>record.entryId)});
}
if(steerMode){
 assert.equal(receiptQueries.length,1);
 assert.deepEqual(after.entries.filter(e=>e.type==='inbox_mutation'),before.entries.filter(e=>e.type==='inbox_mutation'));
 assert.equal(after.entries.filter(e=>e.type==='durable_message'&&e.message.metadata?.queueItemId==='b-host-steer').length,1);
 assert.equal(canonical.flat().filter(m=>m.metadata?.queueItemId==='b-host-steer').length,0);
 assert.equal(http.flatMap(h=>h.messages).filter(m=>JSON.stringify(m.content).includes('B_HOST_SAVED_STEER')).length,0);
 assert.equal(events.filter(e=>e.type==='steer_applied'||e.type==='steer_unapplied').length,0);
}
if(mode==='old'){
 assert.equal(thrown?.code,'duplicate_turn_start');assert.equal(execute,0);assert.equal(prepare,0);assert.equal(http.length,0);assert.equal(terminals.length,0);
}else{
 assert.equal(thrown,undefined);assert.equal(execute,1);assert.equal(prepare,1);assert.equal(http.length,1);assert.equal(http[0].status,200);
 assert.equal(terminals.length,1);assert.equal(terminals[0].result.type,'success');
 assert.equal(http[0].messages.filter(m=>m.role==='tool'||m.tool_calls?.length).length,0);
 assert.equal(canonical.flat().flatMap(m=>m.content).filter(b=>['tool_call','tool_use','tool_result'].includes(b.type)).length,0);
 assert.equal(after.entries.filter(e=>e.type==='tool_result_message').length,0);
}
console.log(JSON.stringify({kind:'recovery',pid:process.pid,mode,resumed:!!resumed,diagnostics:resumed?.diagnostics,execute,prepare,tools,reconciliations,http,canonical,thrown,receiptQueries,
 steer:{canonical:canonical.flat().filter(m=>m.metadata?.queueItemId==='b-host-steer').length,http:http.reduce((n,h)=>n+h.messages.filter(m=>JSON.stringify(m.content).includes('B_HOST_SAVED_STEER')).length,0),
  durable:after.entries.filter(e=>e.type==='durable_message'&&e.message.metadata?.queueItemId==='b-host-steer').length,
  applied:events.filter(e=>e.type==='steer_applied').length,unapplied:events.filter(e=>e.type==='steer_unapplied').length,
  inbox:after.entries.filter(e=>e.type==='inbox_mutation'),domain:steerMode?[...validateSessionDomainLog(after.entries).turns.get(original.turnId).inbox.entries()]:undefined},
 before:before.entries.length,after:after.entries.length,oldState:ledger.recover(original).state,
 added:after.entries.filter(e=>!before.entries.some(old=>old.entryId===e.entryId)).map(e=>({type:e.type,sequence:e.sequence,outcome:e.outcome,receiptId:e.runtimeCommit?.receiptId})),
 terminals:terminals.map(e=>({type:e.result.type,errors:e.result.errors}))}));
await storage.dispose();`;
const liveOwnerCode=common+`
import {resumeAgentSession} from '${src}session/resume/resumeAgentSession.ts';
const before=await readTranscript(storage.transcriptPath),original=before.entries.find(e=>e.type==='agent_loop_operation_started');
const sameTurn=process.env.B_HOST_LIVE_NEW_SCOPE!=='1',liveTurnId=sameTurn?original.turnId:original.turnId+'-live-scope',liveRunId=sameTurn?original.runId:original.runId+'-live-scope',liveOperationId=sameTurn?original.operationId:original.operationId+'-live-scope';
let execute=0,prepare=0,http=0,resumed,thrown;const events=[],requests=[];
const factory=createAgentLoopSidecarRuntimeFactory({connect:async input=>{const c=await connect(input);return{
 send:message=>{if(message.method==='execute')execute++;return c.send(message);},receive:()=>c.receive(),close:reason=>c.close(reason)};}});
const model={prepare:async({request})=>{prepare++;return{request:{...request,maxOutputTokens:256,toolChoice:'none'},provider:request.provider,model:request.model};},
 async *stream({prepared,context}){http++;yield*streamModel(prepared.request,modelConfig,{signal:context.abortSignal,fetch:async(url,init)=>{
  const body=JSON.parse(init.body),response=await fetch(url,init);requests.push({status:response.status,messages:body.messages});return response;
 }});}};
try{
 resumed=await resumeAgentSession({sessionId:original.sessionId,projectStorage:{projectRoot:root,pilotHome:root},config,collectFileArtifacts:false,
  dependencies:{router:{},ports:{model,tools:{list:()=>[schema],executeAll:async()=>{throw Error('live owner tool execution forbidden');}}},
   tools:{registry:{list:()=>[schema]},scheduler:{executeAll:async()=>{throw Error('live owner scheduler execution forbidden');}}}},agentLoopFactory:factory});
 try{for await(const event of resumed.session.submit({type:'text',text:sameTurn?'Reply only B_HOST_LIVE_OWNER.':'Reply only B_HOST_LIVE_NEW_SCOPE.'},
  {turnId:liveTurnId,execution:{runId:liveRunId,operationId:liveOperationId}}))events.push(event);}
 catch(error){thrown={code:error.code,message:error.message};}
}finally{await resumed?.handle.dispose('b-host-live-owner-done');}
const after=await readTranscript(storage.transcriptPath),domain=validateSessionDomainLog(after.entries),turn=domain.turns.get(original.turnId);
const durable=after.entries.filter(e=>e.type==='durable_message'&&e.message?.metadata?.queueItemId==='b-host-steer');
const toolResults=after.entries.filter(e=>e.type==='tool_result');
if(sameTurn){
 assert.equal(thrown?.code,'duplicate_turn_start');assert.equal(execute,0);assert.equal(prepare,0);assert.equal(http,0);
}else{
 assert.equal(thrown,undefined);assert.equal(execute,1);assert.equal(prepare,1);assert.equal(http,1);
 assert.equal(requests.length,1);assert.equal(requests[0].status,200);
 assert.equal(events.filter(e=>e.type==='turn_completed'&&e.result?.type==='success').length,1);
}
assert.deepEqual(after.entries.slice(0,before.entries.length),before.entries);
const oldOperations=before.entries.filter(e=>e.type.startsWith('agent_loop_operation_')&&e.operationId===original.operationId);
assert.deepEqual(after.entries.filter(e=>e.type.startsWith('agent_loop_operation_')&&e.operationId===original.operationId),oldOperations);
assert.equal(after.entries.filter(e=>e.type==='turn_result'&&e.turnId===original.turnId).length,0);
if(steerMode){
 assert.equal(durable.length,1);assert.equal(toolResults.length,0);
 assert.deepEqual(after.entries.filter(e=>e.type==='inbox_mutation'),before.entries.filter(e=>e.type==='inbox_mutation'));
 assert.deepEqual([...turn.inbox.entries()],[]);assert.equal(events.filter(e=>e.type==='steer_applied'||e.type==='steer_unapplied').length,0);
}else{
 assert.equal(durable.length,0);assert.equal(toolResults.length,1);assert.equal(after.entries.filter(e=>e.type==='tool_result_message').length,0);
 assert.equal(await readFile(join(root,'effect.txt'),'utf8'),'B_HOST_ONCE\\n');
}
console.log(JSON.stringify({kind:'live_owner',mode:steerMode?'steer':'tool',sameTurn,liveTurnId,liveRunId,liveOperationId,pid:process.pid,before:before.entries.length,after:after.entries.length,diagnostics:resumed?.diagnostics,
 thrown,execute,prepare,http,requests,oldPrefixUnchanged:true,oldOperationUnchanged:true,oldTurnResults:0,durable:durable.map(e=>({entryId:e.entryId,receiptId:e.runtimeCommit?.receiptId})),toolResults:toolResults.map(e=>({entryId:e.entryId,receiptId:e.runtimeCommit?.receiptId,toolCallId:e.result?.toolCallId})),
 inboxMutations:after.entries.filter(e=>e.type==='inbox_mutation'),domainInbox:[...turn.inbox.entries()],
 applied:events.filter(e=>e.type==='steer_applied'),unapplied:events.filter(e=>e.type==='steer_unapplied'),added:after.entries.filter(e=>!before.entries.some(old=>old.entryId===e.entryId)).map(e=>({type:e.type,sequence:e.sequence}))}));
await storage.dispose();`;
let tunnel;
try{
 if(process.env.B_HOST_LIVE_RELEASE==='1'){assert.equal(process.env.B_HOST_LIVE_OWNER,'1');assert.equal(process.env.B_HOST_LIVE_NEW_SCOPE,'1');}
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const ssh=spawn('ssh',['-o','BatchMode=yes','-o','ExitOnForwardFailure=yes','-o','ConnectTimeout=10','-N','-L',`127.0.0.1:${port}:127.0.0.1:8000`,'jinan40'],{stdio:'ignore'});
 tunnel={child:ssh,done:undefined};tunnel.exit=new Promise((resolve,reject)=>{ssh.once('error',reject);ssh.once('exit',(code,signal)=>{tunnel.done={code,signal};resolve(tunnel.done);});});
 const base=`http://127.0.0.1:${port}/v1`;
 let available=false;for(let n=0;n<40;n++){try{const response=await fetch(base+'/models',{signal:AbortSignal.timeout(2000)});if(response.ok){available=(await response.json()).data.some(m=>m.id==='Qwen3.5-27B');if(available)break;}}catch{}if(tunnel.done)throw Error('SSH exited');await new Promise(r=>setTimeout(r,100));}assert(available);
 async function sidecar(port,instance){const record=start(sidecarCode,{B_HOST_PORT:String(port),B_HOST_INSTANCE:instance});const ready=await waitFor(()=>{if(record.done)throw Error(record.stderr);return record.lines.find(x=>x.kind==='ready');},'sidecar ready');return{record,...ready};}
 const original=await sidecar(0,'b-host-original');
 const env={B_HOST_ROOT:root,B_HOST_BASE:base,B_HOST_ADDRESS:JSON.stringify(original.address)};
 const host=start(hostCode,env);
 const point=await waitFor(()=>{if(host.done)throw Error('host early exit '+host.stderr);return host.messages.find(x=>x.kind==='crash_point');},'durable append before response');
 assert.equal(point.execute,1);assert.equal(point.tools,process.env.B_HOST_STEER==='1'?0:1);assert.equal(point.http,1);
 let liveResult;
 if(process.env.B_HOST_LIVE_OWNER==='1'){
  const live=start(liveOwnerCode,env);await waitFor(()=>live.done,'live owner exit',60000);assert.equal(live.done.code,0,live.stderr);
  const result=live.lines.find(x=>x.kind==='live_owner');assert(result);liveResult=result;assert.equal(host.done,undefined);
  console.log('B_HOST_LIVE_OWNER '+JSON.stringify(result));
 }
 if(process.env.B_HOST_LIVE_RELEASE==='1'){
  const before=await readFile(point.transcriptPath,'utf8');host.child.send({kind:'release'});
  await waitFor(()=>host.done,'released host exit',60000);
  console.log('B_HOST_RELEASE '+JSON.stringify({supervisor:process.pid,sidecar:original.pid,point,hostExit:host.done,lines:host.lines,stderr:host.stderr}));
  assert.equal(host.done.code,0,host.stderr);const released=host.lines.find(x=>x.kind==='released_host');assert(released);assert.equal(released.thrown,undefined);
  assert.equal(released.execute,1);assert.equal(released.tools,process.env.B_HOST_STEER==='1'?0:1);assert.equal(released.http,2);
  assert.equal(released.terminals.length,1);assert.equal(released.terminals[0].result.type,'success');
  const after=await readFile(point.transcriptPath,'utf8');assert(after.startsWith(before));
  const reader=start(releaseReaderCode,env);await waitFor(()=>reader.done,'release reader exit');assert.equal(reader.done.code,0,reader.stderr);
  console.log('B_HOST_RELEASE_READER '+JSON.stringify(reader.lines));
  if(process.env.B_HOST_STEER!=='1')assert.equal(await readFile(join(root,'effect.txt'),'utf8'),'B_HOST_ONCE\n');
  console.log('B_HOST_RELEASE_OBSERVED pass');
 }else{
 await stop(host,'SIGKILL');assert.equal(host.done.signal,'SIGKILL');
 console.log('B_HOST_CRASH '+JSON.stringify({supervisor:process.pid,sidecar:original.pid,...point,hostExit:host.done}));
 const reader=start(readerCode,env);await waitFor(()=>reader.done,'reader exit');assert.equal(reader.done.code,0,reader.stderr);
 const disk=reader.lines.find(x=>x.kind==='disk');assert(disk);assert.deepEqual(disk.diagnostics,[]);assert.equal(disk.entries,liveResult?.after??point.entries);
 assert.equal(disk.recovery.state,'incomplete');assert.equal(disk.tools.length,0);
 assert.equal(disk.turns.filter(e=>e.turnId==='b-host-turn').length,0);
 assert.deepEqual(disk.operations.filter(e=>e.operationId==='b-host-operation'),point.operations);
 if(process.env.B_HOST_LIVE_NEW_SCOPE==='1'){
  assert.equal(disk.turns.length,1);const restored=reader.lines.find(x=>x.kind==='formal_restore');assert(restored);
  console.log('B_HOST_LIVE_FORMAL_RESTORE '+JSON.stringify(restored));
 }else assert.equal(disk.turns.length,0);
 console.log('B_HOST_DISK '+JSON.stringify(disk));
 const connection=await createTcpAgentLoopSidecarConnectionFactory(original.address)({});const received=[];
 const receiving=(async()=>{for await(const message of connection.receive())received.push(message);})();
 const ask=async message=>{await connection.send(message);return waitFor(()=>received.find(x=>x.inReplyTo===message.messageId),message.method);};
 const hello=await ask({kind:'request',messageId:'b-host-query-hello',method:'hello',payload:{}});
 console.log('B_HOST_PUBLIC '+JSON.stringify({hello}));
 const status=await ask({kind:'request',messageId:'b-host-query-status',method:'status',runId:'b-host-run',operationId:'b-host-operation',requestId:point.operations[0].requestId});
 assert.equal(status.payload.state,'running');
 console.log('B_HOST_PUBLIC '+JSON.stringify({status}));
 await connection.close('b-host-query-done');await receiving;
 await stop(original.record,'SIGKILL');
 if(process.env.B_HOST_LIVE_NEW_SCOPE!=='1'){
 const replacement=await sidecar(original.address.port,'b-host-new');env.B_HOST_ADDRESS=JSON.stringify(replacement.address);
 for(const mode of ['old','new','new_again']){
  const retry=start(recoveryCode,{...env,B_HOST_RECOVERY:mode});await waitFor(()=>retry.done,'recovery exit '+mode,60000);assert.equal(retry.done.code,0,retry.stderr);
  const result=retry.lines.find(x=>x.kind==='recovery');assert(result);
  if(process.env.B_HOST_STEER==='1')await assert.rejects(readFile(join(root,'effect.txt'),'utf8'),{code:'ENOENT'});
  else assert.equal(await readFile(join(root,'effect.txt'),'utf8'),'B_HOST_ONCE\n');
  console.log('B_HOST_RECOVERY '+JSON.stringify(result));
 }
 }
 console.log('B_HOST_ASSERTIONS pass');
 }
}finally{
 for(const child of children)await stop(child);await stop(tunnel);await rm(root,{recursive:true,force:true});
 console.log('B_HOST_CLEANUP '+JSON.stringify({children:children.map(p=>({pid:p.child.pid,exit:p.done})),ssh:tunnel?.done,removed:true}));
}
JS
```

公开 status、磁盘 ledger、domain success、模型消息与宿主 turn_result 分别报告。进程 SIGKILL 不证明掉电持久性；自定义工具/默认 Node scheduler 不覆盖内置工具、Linux/nsjail 或跨 host。所有子进程和临时转发由监督进程 finally 清理。
