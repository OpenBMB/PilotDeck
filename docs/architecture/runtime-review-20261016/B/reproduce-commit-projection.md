# X02/X03 JSONL 保存失败与投影恢复

在 worktree 根目录运行。只使用临时目录；故障注入在内存包装的 host save 和 ContextStore.apply 上，不修改生产代码或测试。无 provider、TCP、scheduler 或 nsjail。LoopPluginRuntime 的两个 commitMessage effect 和后续 hook 用于核对失败后停止；compaction 使用真实 commitContextCompaction。独立 reader 重开 JSONL，并用原 operation 查询收据，不把查询当 Context 恢复。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {LoopPluginRuntime} from './src/agent/loop/plugins/LoopPluginRuntime.ts';
import {ContextStore} from './src/agent/runtime/context/ContextStore.ts';
import {bindLoopContext,commitContextCompaction,persistLoopMessage,appendLoopContext,recoverCommittedProjection} from './src/agent/runtime/context/loopContext.ts';
import {commitTranscript} from './src/agent/runtime/context/CommitReceipt.ts';
import {JsonlTranscriptWriter} from './src/session/transcript/JsonlTranscriptWriter.ts';
import {readTranscript} from './src/session/transcript/TranscriptReader.ts';

const root=await mkdtemp(join(tmpdir(),'b-commit-projection-'));
const children=[];
const text=value=>({role:'assistant',content:[{type:'text',text:value}]});
const src=new URL('./src/',import.meta.url).href;
async function readIndependently(path,operations){
 const code=`import assert from 'node:assert/strict';
 import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
 import {JsonlTranscriptWriter} from '${src}session/transcript/JsonlTranscriptWriter.ts';
 import {commitTranscript} from '${src}agent/runtime/context/CommitReceipt.ts';
 const history=await readTranscript(process.env.B_PROJECTION_PATH);
 assert.deepEqual(history.diagnostics,[]);
 const writer=new JsonlTranscriptWriter({path:process.env.B_PROJECTION_PATH});
 let saves=0;const receipts=[];
 for(const operation of JSON.parse(process.env.B_PROJECTION_OPERATIONS)){
  const entries=history.entries.filter(e=>e.runtimeCommit?.operationId===operation);
  assert.equal(entries.length,1);
  const receipt=await commitTranscript(writer,operation,entries[0].runtimeCommit.input,()=>{saves++;throw Error('reader must not save');});
  assert.equal(receipt.receiptId,entries[0].runtimeCommit.receiptId);
  assert.equal(receipt.entries[0].entryId,entries[0].entryId);receipts.push(receipt);
 }
 assert.equal(saves,0);await writer.close();
 console.log(JSON.stringify({pid:process.pid,entries:history.entries.length,diagnostics:history.diagnostics,saves,receipts}));`;
 const child=spawn(process.execPath,['--import','tsx','--input-type=module'],{env:{...process.env,B_PROJECTION_PATH:path,B_PROJECTION_OPERATIONS:JSON.stringify(operations)},stdio:['pipe','pipe','pipe']});
 const record={child,done:undefined,out:'',err:''};
 record.exit=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',(code,signal)=>{record.done={code,signal};resolve(record.done);});});
 child.stdout.on('data',d=>{record.out+=d;});child.stderr.on('data',d=>{record.err+=d;});children.push(record);child.stdin.end(code);
 const timer=setTimeout(()=>child.kill('SIGKILL'),15000);
 try{assert.deepEqual(await record.exit,{code:0,signal:null},record.err);return JSON.parse(record.out.trim());}
 finally{clearTimeout(timer);}
}
async function pluginCase(mode){
 const path=join(root,mode+'.jsonl');const writer=new JsonlTranscriptWriter({path});
 const store=new ContextStore([]);const operations=[];let attempts=0,appends=0,laterHooks=0,applyCalls=0;let savedReceipt;
 const input={turn:{sessionId:'s-'+mode,turnId:'t-'+mode,messages:[]},host:{persistence:{commitMessage:async(candidate,operationId)=>{
  attempts++;operations.push(operationId);
  const receipt=await commitTranscript(writer,operationId,candidate,async()=>{
   if(mode==='before_save')throw Error('B_BEFORE_SAVE');
   await writer.recordDurableMessage(input.turn.sessionId,input.turn.turnId,candidate);appends++;
   if(mode==='after_save_throw')throw Error('B_AFTER_SAVE_ACK_LOSS');
  });
  savedReceipt=receipt;return mode==='unknown'?{...receipt,confirmation:'unknown'}:receipt;
 }}}};
 bindLoopContext(input,store);
 const originalApply=store.apply.bind(store);
 store.apply=(...args)=>{applyCalls++;if(mode==='apply_failure'&&applyCalls===1)throw Error('B_APPLY_FAILURE');return originalApply(...args);};
 const lifecycle=[];const events=[];
 const runtime=new LoopPluginRuntime({now:()=>new Date(0),services:{},options:[],emitStatus:async()=>{throw Error('unexpected status');}},[
  {id:'save',apiVersion:2,create:()=>({hooks:{beforeRequest:()=>({effects:[{type:'commitMessage',message:text('first')},{type:'commitMessage',message:text('second')}]})}})},
  {id:'later',apiVersion:2,create:()=>({order:{beforeRequest:{after:['save']}},hooks:{beforeRequest:()=>{laterHooks++;return {};}}})}
 ]);
 runtime.subscribeUnitEvents(event=>lifecycle.push(event));await runtime.initialize(input);
 const frame={input,messages:[]};let failure;
 try{for await(const event of runtime.dispatch('beforeRequest',frame))events.push(event);}
 catch(error){failure={name:error.name,code:error.code,message:error.message};}
 if(mode==='baseline'){
  assert.equal(failure,undefined);assert.equal(attempts,2);assert.equal(appends,2);assert.equal(laterHooks,1);
  assert.equal(store.snapshot().revision,2);assert.equal(events.length,2);assert.deepEqual(store.messages(),[text('first'),text('second')]);
 }else{
  assert.ok(failure);assert.equal(attempts,1);assert.equal(laterHooks,0);assert.equal(events.length,0);
  assert.equal(store.snapshot().revision,0);assert.deepEqual(frame.messages,[]);
  assert.equal(lifecycle.find(e=>e.unitId==='save.beforeRequest'&&e.type==='failed')?.type,'failed');
  assert.equal(lifecycle.find(e=>e.unitId==='later.beforeRequest'&&e.type==='skipped')?.reason,'failed');
  if(mode==='apply_failure'){
   await assert.rejects(persistLoopMessage(input,text('blocked')),/reconciliation/);
   assert.equal(attempts,1);assert.deepEqual(recoverCommittedProjection(input),[text('first')]);
   assert.equal(store.snapshot().revision,1);assert.equal(store.receipts()[0].commitReceiptId,savedReceipt.receiptId);
   assert.throws(()=>recoverCommittedProjection(input),/No committed projection/);
  }else if(mode==='unknown'){
   assert.equal(failure.code,'AGENT_LOOP_RESULT_UNKNOWN');
   await assert.rejects(persistLoopMessage(input,text('blocked')),/unknown|unconfirmed/i);
   assert.throws(()=>appendLoopContext(input,[],[text('blocked')],'blocked'),/unknown|unconfirmed/i);
   assert.throws(()=>recoverCommittedProjection(input),/No committed projection/);
  }else if(mode==='after_save_throw'){
   await assert.rejects(commitTranscript(writer,operations[0],text('first'),()=>{throw Error('must remain cached');}),/B_AFTER_SAVE_ACK_LOSS/);
   assert.equal(appends,1);assert.throws(()=>recoverCommittedProjection(input),/No committed projection/);
  }else{assert.equal(mode,'before_save');assert.equal(appends,0);}
 }
 await runtime.dispose();await writer.close();
 const reader=appends?await readIndependently(path,operations):undefined;
 if(reader){assert.equal(reader.entries,appends);assert.equal(reader.receipts.length,appends);}
 console.log('B_PLUGIN_COMMIT '+JSON.stringify({pid:process.pid,mode,attempts,appends,laterHooks,applyCalls,revision:store.snapshot().revision,mutations:store.receipts().length,eventTypes:events.map(e=>e.type),lifecycle:lifecycle.map(e=>({unit:e.unitId,type:e.type,reason:e.reason})),failure,reader}));
}
async function compactCase(mode){
 const path=join(root,mode+'.jsonl');const writer=new JsonlTranscriptWriter({path});
 const initial={role:'user',content:[{type:'text',text:'initial'}]};const expected=[text('saved summary')];
 const input={turn:{sessionId:'compact',turnId:mode,messages:[initial]}};const store=new ContextStore([initial]);bindLoopContext(input,store);
 let saves=0,applyCalls=0,savedReceipt;const originalApply=store.apply.bind(store);
 store.apply=(...args)=>{applyCalls++;if(applyCalls===1)throw Error('B_COMPACT_APPLY_FAILURE');return originalApply(...args);};
 const candidate=structuredClone(expected);
 await assert.rejects(commitContextCompaction(input,candidate,async(operationId,isolated)=>{
  saves++;savedReceipt=await commitTranscript(writer,operationId,isolated,()=>writer.recordCompactionReplacement('compact',mode,{kind:'compact',subtype:'compact_boundary',compactMetadata:{trigger:'auto',preTokens:10}},isolated));
  return savedReceipt;
 },'b-probe'),/B_COMPACT_APPLY_FAILURE/);
 candidate[0].content[0].text='caller changed';
 await assert.rejects(commitContextCompaction(input,[text('blocked')],async()=>{saves++;},'blocked'),/reconciliation/);
 assert.equal(store.snapshot().revision,0);assert.equal(saves,1);assert.deepEqual(recoverCommittedProjection(input),expected);
 assert.equal(store.snapshot().revision,1);assert.equal(store.receipts()[0].operationId,savedReceipt.operationId);
 assert.equal(store.receipts()[0].commitReceiptId,savedReceipt.receiptId);assert.equal(saves,1);
 assert.throws(()=>recoverCommittedProjection(input),/No committed projection/);
 await writer.close();const reader=await readIndependently(path,[savedReceipt.operationId]);
 const history=await readTranscript(path);assert.deepEqual(history.entries[0].boundary.snapshot.messages,expected);
 assert.equal(reader.receipts[0].receiptId,savedReceipt.receiptId);
 console.log('B_COMPACT_PROJECTION '+JSON.stringify({pid:process.pid,mode,saves,applyCalls,revision:store.snapshot().revision,mutations:store.receipts(),reader}));
}
try{
 for(const mode of ['baseline','before_save','apply_failure','unknown','after_save_throw'])await pluginCase(mode);
 await compactCase('compact_apply_failure');
 console.log('B_COMMIT_PROJECTION_ASSERTIONS pass');
}finally{
 for(const record of children){if(!record.done)record.child.kill('SIGKILL');await record.exit;}
 await rm(root,{recursive:true,force:true});console.log('B_COMMIT_PROJECTION_CLEANUP '+JSON.stringify(children.map(r=>({pid:r.child.pid,...r.done}))));
}
JS
```

`before_save` 是明确未落盘的注入；`after_save_throw` 是保存完成后的确认丢失，原 writer 的 rejected promise 不重写，独立 writer 可按原 operation 恢复 receipt，但这里没有自动把 receipt 应用回原 Loop。`unknown` 已落盘但 adapter 返回 unknown，原 Context 被阻止继续写；独立查询成功不解除该实例门禁。以上不能替代真实磁盘故障、进程崩溃、AgentLoop 终态裁决或跨 owner 验收。
