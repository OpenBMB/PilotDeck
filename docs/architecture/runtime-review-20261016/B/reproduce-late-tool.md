# X08 实际追加、迟到结果与关闭/取消

在 worktree 根目录运行。沿用真实 AgentLoop、ToolExecution、CommitLedger、JSONL receipt 与 Context 路径；模型仅为固定 tool-call fixture，ToolPort 对临时文件实际 append。分别在工具 progress 后关闭 iterator 和 abort turn，确认等待未决执行后才保存真实结果。不是生产工具/scheduler/permission/nsjail，也不包含 TCP 或进程崩溃。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {mkdtemp,appendFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {AgentLoop} from './src/agent/loop/AgentLoop.ts';
import {createSidecarAgentTurnCapabilities} from './src/agent/runtime/createSidecarAgentTurnCapabilities.ts';
import {createDefaultPermissionContext} from './src/permission/index.ts';
import {JsonlTranscriptWriter} from './src/session/transcript/JsonlTranscriptWriter.ts';
import {readTranscript} from './src/session/transcript/TranscriptReader.ts';
import {commitTranscript} from './src/agent/runtime/context/CommitReceipt.ts';

const root=await mkdtemp(join(tmpdir(),'b-late-tool-'));
try{
 for(const mode of ['close','abort']){
  const path=join(root,mode+'.jsonl'),file=join(root,mode+'.txt');const writer=new JsonlTranscriptWriter({path});
  const controller=new AbortController();let release;const gate=new Promise(r=>{release=r;});
  let started=false,progress=false,executions=0,appends=0,requests=0,settled=false;
  const durable=[],receipts=[],events=[],units=[];
  const config={provider:'test',model:'test',cwd:root,permissionMode:'default',permissionContext:createDefaultPermissionContext({cwd:root,mode:'default'})};
  const loop=new AgentLoop(config,createSidecarAgentTurnCapabilities(config,{ports:{
   model:{prepare:async({request})=>({request,provider:'test',model:'test'}),async *stream(){
    requests++;assert.equal(requests,1,'must not request another model after closing/cancel');
    yield{type:'tool_call_end',toolCall:{id:'b-late-call',name:'append',input:{}}};yield{type:'message_end',finishReason:'tool_call'};
   }},
   toolExecution:{list:()=>[],executeAll:async()=>{
    started=true;executions++;await gate;await appendFile(file,'B_LATE_APPEND\n');appends++;
    return[{type:'success',toolCallId:'b-late-call',toolName:'append',content:[{type:'text',text:'B_REAL_LATE_APPEND_OK'}],startedAt:new Date().toISOString(),completedAt:new Date().toISOString()}];
   }}
  },drainEvents:()=>{
   if(!started||progress)return[];progress=true;
   return[{type:'tool_progress',sessionId:'s',turnId:mode,toolCallId:'b-late-call',toolName:'append',message:'waiting',createdAt:new Date().toISOString()}];
  }}));
  loop.subscribeUnitEvents(event=>units.push(event));
  const stream=loop.run({turn:{sessionId:'s',turnId:mode,messages:[]},execution:{identity:{runId:'b-late-'+mode},abortSignal:controller.signal},host:{persistence:{
   commitMessage:async(message,operationId)=>{
    const receipt=await commitTranscript(writer,operationId,message,()=>writer.recordDurableMessage('s',mode,message));
    durable.push(structuredClone(message));receipts.push(receipt);return receipt;
   }
  }}});
  for(;;){const next=await stream.next();assert.equal(next.done,false);events.push(next.value);if(next.value.type==='tool_progress')break;}
  if(mode==='abort')controller.abort('B_CANCEL_DURING_TOOL');
  const ending=(async()=>{
   if(mode==='close')return await stream.return();
   for(;;){const next=await stream.next();if(next.done)return next.value;events.push(next.value);}
  })().then(result=>{settled=true;return result;});
  await new Promise(r=>setImmediate(r));assert.equal(settled,false);assert.equal(appends,0);
  release();const ended=await ending;
  assert.equal(settled,true);assert.equal(executions,1);assert.equal(appends,1);assert.equal(requests,1);
  assert.equal(await readFile(file,'utf8'),'B_LATE_APPEND\n');
  await writer.close();const history=await readTranscript(path);assert.deepEqual(history.diagnostics,[]);
  assert.equal(history.entries.length,2);assert.equal(receipts.length,2);
  const results=history.entries.filter(entry=>'message'in entry&&entry.message?.content.some(block=>block.type==='tool_result'));
  assert.equal(results.length,1);const block=results[0].message.content.find(b=>b.type==='tool_result');
  assert.equal(block.toolCallId,'b-late-call');assert.notEqual(block.isError,true);
  assert.ok(JSON.stringify(block.content).includes('B_REAL_LATE_APPEND_OK'));
  assert.equal(JSON.stringify(history.entries).includes('Execution ended before a result'),false);
  assert.equal(receipts[1].receiptId,results[0].runtimeCommit.receiptId);
  assert.equal(receipts[1].entries[0].entryId,results[0].entryId);
  for(const start of units.filter(event=>event.type==='started'))assert.equal(units.filter(event=>event.invocationId===start.invocationId&&event.type!=='started').length,1);
  if(mode==='close'){
   assert.equal(events.some(event=>event.type==='turn_completed'),false);
   assert.deepEqual(units.filter(event=>event.unitId==='loop.commit.close-pairs').map(event=>event.type),['started','completed']);
  }else{
   const terminals=events.filter(event=>event.type==='turn_completed');assert.equal(terminals.length,1);assert.equal(terminals[0].result.type,'aborted');
  }
  console.log('B_LATE_TOOL '+JSON.stringify({pid:process.pid,mode,executions,appends,requests,entries:history.entries.length,diagnostics:history.diagnostics,
   result:block,receipts,eventTypes:events.map(event=>event.type),units:units.map(event=>({unit:event.unitId,type:event.type,reason:event.reason})),terminal:ended?.result?.type}));
 }
 console.log('B_LATE_TOOL_ASSERTIONS pass');
}finally{await rm(root,{recursive:true,force:true});console.log('B_LATE_TOOL_CLEANUP done');}
JS
```
