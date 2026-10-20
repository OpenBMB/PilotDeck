# B-M16-001 完整 Loop 额外结果与独立 JSONL 重放

真实AgentLoop、ToolExecution、M16配对、M04 JSONL receipt与M05 Context投影。模型fixture首轮固定一个tool_call，次轮固定文本；注入ToolPort对临时文件追加一次，再返回正常结果加orphan或同ID冲突结果。不是默认scheduler/内置工具、真实provider或TCP断连证据。原始结果observer与beforeToolCommit分别计数，独立child从真实JSONL重放并构造ContextStore；不以无diagnostics代表额外事实已保存。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {mkdtemp,appendFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawn} from 'node:child_process';
import {AgentLoop} from './src/agent/loop/AgentLoop.ts';
import {createSidecarAgentTurnCapabilities} from './src/agent/runtime/createSidecarAgentTurnCapabilities.ts';
import {commitTranscript} from './src/agent/runtime/context/CommitReceipt.ts';
import {JsonlTranscriptWriter} from './src/session/transcript/JsonlTranscriptWriter.ts';
import {createDefaultPermissionContext} from './src/permission/index.ts';
import {RuntimeObservation} from './src/agent/runtime/observation/RuntimeObservation.ts';
const root=await mkdtemp(join(tmpdir(),'b-extra-results-')),src=new URL('./src/',import.meta.url).href,children=[];
const ids=messages=>messages.flatMap(m=>m.content.filter(b=>b.type==='tool_result').map(b=>({id:b.toolCallId,content:b.content})));
const texts=value=>JSON.stringify(value);
try{
 for(const mode of ['baseline','orphan','duplicate_first','duplicate_last']){
  const path=join(root,mode+'.jsonl'),effect=join(root,mode+'.txt'),writer=new JsonlTranscriptWriter({path});
  const sessionId='extra-'+mode,turnId='extra-turn-'+mode,raw=[],hook=[],requests=[],records=[],receipts=[];
  let executions=0,models=0,terminal,finish=0,dispose=0;
  const config={provider:'fixture',model:'fixture',cwd:root,permissionMode:'default',permissionContext:createDefaultPermissionContext({cwd:root}),agentLoop:{plugins:[{id:'observe-pairs'}]}};
  const result=(id,text)=>({type:'success',toolCallId:id,toolName:'audit_append',content:[{type:'text',text}],startedAt:new Date().toISOString(),completedAt:new Date().toISOString()});
  const loop=new AgentLoop(config,createSidecarAgentTurnCapabilities(config,{ports:{
   model:{prepare:async({request})=>({request,provider:'fixture',model:'fixture'}),async *stream({prepared}){
    requests.push(structuredClone(prepared.request));models++;
    if(models===1){yield{type:'tool_call_end',toolCall:{id:'call-1',name:'audit_append',input:{}}};yield{type:'message_end',finishReason:'tool_call'};}
    else{yield{type:'text_delta',text:'B_PAIRING_DONE'};yield{type:'message_end',finishReason:'stop'};}
   }},
   toolExecution:{list:()=>[{name:'audit_append',description:'audit append',inputSchema:{type:'object',properties:{}}}],executeAll:async calls=>{
    executions++;assert.equal(calls.length,1);await appendFile(effect,'one\n');
    const valid=result('call-1','PRIMARY_RESULT'),extra=result(mode==='orphan'?'orphan-1':'call-1','EXTRA_RESULT');
    return mode==='baseline'?[valid]:mode==='duplicate_first'?[extra,valid]:[valid,extra];
   }}},toolResultObserver:{onToolResults:input=>{raw.push(structuredClone(input.results));}}}),[
   {id:'observe-pairs',apiVersion:2,create:()=>({hooks:{beforeToolCommit:view=>{hook.push(structuredClone(view.results));return{};}},finish:()=>{finish++;},dispose:()=>{dispose++;}})}]);
  await writer.recordSessionEvent(sessionId,turnId,{type:'turn_started'});
  const observation=new RuntimeObservation({sessionId,turnId,runId:'extra-run-'+mode},{emit:r=>records.push(structuredClone(r))});
  const events=[],stream=loop.run({turn:{sessionId,turnId,messages:[]},host:{observation,persistence:{commitMessage:async(message,operationId)=>{
   const receipt=await commitTranscript(writer,operationId,message,()=>writer.recordDurableMessage(sessionId,turnId,message));receipts.push(receipt);return receipt;
  }}}});
  try{for(;;){const next=await stream.next();if(next.done){terminal=next.value.result;break;}events.push(next.value);}
   await writer.recordTurnResult(sessionId,turnId,terminal);
  }finally{await writer.close();await observation.flush();}
  const code=`
import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
import {replayTranscriptEntries} from '${src}session/transcript/TranscriptReplay.ts';
import {ContextStore} from '${src}agent/runtime/context/ContextStore.ts';
const disk=await readTranscript(process.env.B_EXTRA_PATH),replay=replayTranscriptEntries(disk.entries),store=new ContextStore(replay.messages);
console.log(JSON.stringify({pid:process.pid,count:disk.entries.length,diagnostics:disk.diagnostics,replayDiagnostics:replay.diagnostics,messages:store.messages(),
 receipts:disk.entries.filter(e=>e.runtimeCommit).map(e=>e.runtimeCommit),result:disk.entries.filter(e=>e.type==='turn_result').map(e=>e.result.type)}));`;
  const child=spawn(process.execPath,['--import','tsx','--input-type=module'],{env:{...process.env,B_EXTRA_PATH:path},stdio:['pipe','pipe','pipe']});
  const record={pid:child.pid};children.push(record);let stdout='',stderr='';
  const done=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',(code,signal)=>{record.exit={code,signal};resolve(record.exit);});});
  child.stdout.on('data',d=>{stdout+=d;});child.stderr.on('data',d=>{stderr+=d;});
  const timer=setTimeout(()=>child.kill('SIGKILL'),15000);child.stdin.end(code);let exit;try{exit=await done;}finally{clearTimeout(timer);}assert.equal(exit.code,0,stderr);
  const disk=JSON.parse(stdout),selected=mode==='duplicate_first'?'EXTRA_RESULT':'PRIMARY_RESULT',discarded=mode==='duplicate_first'?'PRIMARY_RESULT':'EXTRA_RESULT';
  assert.equal(terminal.type,'success');assert.equal(events.filter(e=>e.type==='turn_completed').length,1);
  assert.equal(executions,1);assert.equal(await readFile(effect,'utf8'),'one\n');assert.equal(models,2);assert.equal(finish,1);assert.equal(dispose,1);
  assert.equal(raw.length,1);assert.equal(raw[0].length,mode==='baseline'?1:2);assert.equal(hook.length,1);assert.equal(hook[0].length,1);
  assert.ok(texts(hook[0]).includes(selected));assert.ok(!texts(hook[0]).includes(discarded));
  assert.equal(events.filter(e=>e.type==='tool_result').length,1);assert.equal(ids(requests[1].messages).length,1);
  assert.ok(texts(requests[1].messages).includes(selected));assert.ok(!texts(requests[1].messages).includes(discarded));
  assert.deepEqual(disk.diagnostics,[]);assert.deepEqual(disk.replayDiagnostics,[]);assert.deepEqual(disk.result,['success']);
  assert.equal(ids(disk.messages).length,1);assert.ok(texts(disk.messages).includes(selected));assert.ok(!texts(disk.messages).includes(discarded));
  assert.equal(receipts.length,3);assert.equal(disk.receipts.length,3);
  const diagnostics=records.filter(r=>r.kind==='diagnostic'||r.name?.includes('unknown'));
  console.log('B_EXTRA_RESULTS '+JSON.stringify({pid:process.pid,mode,readerPid:child.pid,executions,models,raw:raw[0],hook:hook[0],selected,discarded,
   terminal:terminal.type,finish,dispose,receipts:receipts.map(r=>({receiptId:r.receiptId,operationId:r.operationId,confirmation:r.confirmation})),
   secondRequestResults:ids(requests[1].messages),disk:{...disk,messages:ids(disk.messages)},diagnostics}));
 }
 console.log('B_EXTRA_RESULTS_ASSERTIONS pass');
}finally{await rm(root,{recursive:true,force:true});console.log('B_EXTRA_RESULTS_CLEANUP '+JSON.stringify({pid:process.pid,children}));}
JS
```
