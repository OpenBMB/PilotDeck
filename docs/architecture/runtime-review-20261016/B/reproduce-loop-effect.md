# X02 完整 AgentLoop effect 故障与独立重放

在worktree根目录运行。真实AgentLoop/LoopPluginRuntime/ContextStore/JSONL，模型为固定文本fixture，无provider/transport/工具。五态分别正常、保存前失败、实际保存后unknown、实际保存后抛错、保存后首次apply失败。只在本进程包装save及ContextStore.prototype.apply，退出恢复方法；所有文件使用临时目录并删除。不是生产修复、真实磁盘故障或高层session恢复。

加`B_EFFECT_HOST=1`通过createAgentSession/TurnRunner运行同一真实Loop；使用显式test-only __agentLoopFactory注入，不作为外部sidecar接口验收。包装TurnRunner传给Loop的原commitMessage，保存仍由原host实现；host自己的turn_started/turn_result不由探针补造。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {AgentLoop} from './src/agent/loop/AgentLoop.ts';
import {createSidecarAgentTurnCapabilities} from './src/agent/runtime/createSidecarAgentTurnCapabilities.ts';
import {ContextStore} from './src/agent/runtime/context/ContextStore.ts';
import {commitTranscript} from './src/agent/runtime/context/CommitReceipt.ts';
import {JsonlTranscriptWriter} from './src/session/transcript/JsonlTranscriptWriter.ts';
import {createDefaultPermissionContext} from './src/permission/index.ts';
import {createAgentSession} from './src/agent/session/createAgentSession.ts';
const root=await mkdtemp(join(tmpdir(),'b-loop-effect-')),src=new URL('./src/',import.meta.url).href;
const children=[],originalApply=ContextStore.prototype.apply;
const text=value=>({role:'assistant',content:[{type:'text',text:value}]});
async function readIndependently(path){
 const code=`
 import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
 import {replayTranscriptEntries} from '${src}session/transcript/TranscriptReplay.ts';
 import {ContextStore} from '${src}agent/runtime/context/ContextStore.ts';
 const disk=await readTranscript(process.env.B_EFFECT_PATH),replay=replayTranscriptEntries(disk.entries);
 const store=new ContextStore(replay.messages);
 console.log(JSON.stringify({pid:process.pid,entries:disk.entries.length,durable:disk.entries.filter(e=>e.message&&e.runtimeCommit),diagnostics:disk.diagnostics,
 replayDiagnostics:replay.diagnostics,messages:store.messages(),revision:store.snapshot().revision,
 receipts:disk.entries.map(e=>e.runtimeCommit)}));`;
 const child=spawn(process.execPath,['--import','tsx','--input-type=module'],{env:{...process.env,B_EFFECT_PATH:path},stdio:['pipe','pipe','pipe']});
 const record={child,out:'',err:'',done:undefined};
 record.exit=new Promise((r,j)=>{child.once('error',j);child.once('exit',(code,signal)=>{record.done={code,signal};r(record.done);});});
 child.stdout.on('data',d=>{record.out+=d;});child.stderr.on('data',d=>{record.err+=d;});children.push(record);child.stdin.end(code);
 const timer=setTimeout(()=>child.kill('SIGKILL'),15000);
 try{assert.equal((await record.exit).code,0,record.err);return JSON.parse(record.out);}finally{clearTimeout(timer);}
}
try{
 for(const mode of ['baseline','before_save','unknown','after_save_throw','apply_failure']){
  const path=join(root,mode+'.jsonl'),writer=new JsonlTranscriptWriter({path});
  const hostMode=process.env.B_EFFECT_HOST==='1';
  if(!hostMode)await writer.recordSessionEvent('s-'+mode,'t-'+mode,{type:'turn_started'});
  const events=[],units=[],receipts=[];let attempts=0,saves=0,models=0,later=0,finish=0,dispose=0,failNext=false,store;
  ContextStore.prototype.apply=function(...args){store=this;if(failNext){failNext=false;throw Error('B_FULL_LOOP_APPLY_FAILURE');}return originalApply.apply(this,args);};
  const plugins=[{id:'save-effect',apiVersion:2,create:()=>({hooks:{beforeRequest:()=>({effects:[
   {type:'commitMessage',message:text('B_EFFECT_ONE')},{type:'commitMessage',message:text('B_EFFECT_TWO')}
  ]})},finish:()=>{finish++;},dispose:()=>{dispose++;}})},
   {id:'later-effect',apiVersion:2,create:()=>({order:{beforeRequest:{after:['save-effect']}},hooks:{beforeRequest:()=>{later++;return{};}}})}];
  const config={provider:'fixture',model:'fixture',cwd:root,permissionMode:'default',
   permissionContext:createDefaultPermissionContext({cwd:root}),agentLoop:{plugins:plugins.map(p=>({id:p.id}))}};
  const loop=new AgentLoop(config,createSidecarAgentTurnCapabilities(config,{ports:{
   model:{prepare:async({request})=>({request,provider:request.provider,model:request.model}),async *stream(){models++;yield{type:'text_delta',text:'B_MODEL_DONE'};yield{type:'message_end',finishReason:'stop'};}},
   toolExecution:{list:()=>[],executeAll:async()=>{throw Error('unexpected tool');}}
  }}),plugins);
  loop.subscribeUnitEvents(e=>units.push(e));let thrown,returned;
  let session;
  if(hostMode){
   const run=loop.run.bind(loop);
   loop.run=async function*(input){
    const originalSave=input.host.persistence.commitMessage;
    return yield*run({...input,host:{...input.host,persistence:{...input.host.persistence,commitMessage:async(...args)=>{
     attempts++;if(mode==='before_save')throw Error('B_FULL_LOOP_BEFORE_SAVE');
     const receipt=await originalSave(...args);saves++;receipts.push(receipt);
     if(mode==='after_save_throw')throw Error('B_FULL_LOOP_SAVE_ACK_LOST');
     if(mode==='apply_failure')failNext=true;
     return mode==='unknown'?{...receipt,confirmation:'unknown'}:receipt;
    }}}});
   };
   session=createAgentSession({sessionId:'s-'+mode,config,transcript:writer,collectFileArtifacts:false,
    dependencies:{router:{},tools:{registry:{list:()=>[]},scheduler:{executeAll:async()=>[]}}},__agentLoopFactory:()=>loop});
  }
  const stream=hostMode?session.submit({type:'text',text:'B_EFFECT_HOST_INPUT'},{turnId:'t-'+mode}):loop.run({turn:{sessionId:'s-'+mode,turnId:'t-'+mode,messages:[]},host:{persistence:{commitMessage:async(message,operationId)=>{
   attempts++;const receipt=await commitTranscript(writer,operationId,message,async()=>{
    if(mode==='before_save')throw Error('B_FULL_LOOP_BEFORE_SAVE');
    await writer.recordDurableMessage('s-'+mode,'t-'+mode,message);saves++;
    if(mode==='after_save_throw')throw Error('B_FULL_LOOP_SAVE_ACK_LOST');
   });receipts.push(receipt);
   if(mode==='apply_failure')failNext=true;
   return mode==='unknown'?{...receipt,confirmation:'unknown'}:receipt;
  }}}});
  try{for(;;){const next=await stream.next();if(next.done){returned=next.value;break;}events.push(next.value);}}
  catch(error){thrown={name:error.name,code:error.code,message:error.message};}
  finally{ContextStore.prototype.apply=originalApply;if(hostMode)await session.dispose();else if(returned?.result)await writer.recordTurnResult('s-'+mode,'t-'+mode,returned.result);await writer.close();}
  if(hostMode){const terminal=events.find(e=>e.type==='turn_completed');if(terminal)returned={result:terminal.result};}
  const reader=saves?await readIndependently(path):undefined;
  console.log('B_FULL_LOOP_EFFECT '+JSON.stringify({pid:process.pid,mode,hostMode,attempts,saves,models,later,finish,dispose,
   thrown,returned:returned?.result,eventTypes:events.map(e=>e.type),
   state:store?{revision:store.snapshot().revision,messages:store.messages(),mutations:store.receipts()}:undefined,
   units:units.map(e=>({unit:e.unitId,type:e.type,reason:e.reason})),receipts,reader}));
  if(reader){assert.deepEqual(reader.diagnostics,[]);assert.equal(reader.durable.length,saves);if(!hostMode)assert.equal(reader.entries,saves+1+(returned?.result?1:0));}
  assert.equal(finish,1);assert.equal(dispose,1);
  for(const start of units.filter(e=>e.type==='started'))assert.equal(units.filter(e=>e.invocationId===start.invocationId&&e.type!=='started').length,1);
  if(mode==='baseline'){
   assert.equal(models,1);assert.equal(later,1);assert.equal(saves,3);assert.equal(store.snapshot().revision,3);
   assert.equal(events.filter(e=>e.type==='turn_completed').length,1);assert.equal(returned.result.type,'success');
   assert.deepEqual(reader.replayDiagnostics,[]);assert.equal(reader.messages.length,hostMode?4:3);
  }else{
   assert.equal(models,0);assert.equal(later,0);assert.equal(attempts,1);assert.equal(saves,mode==='before_save'?0:1);
   assert.equal(events.some(e=>e.type==='assistant_message'),false);
   if(!hostMode||mode==='unknown'){assert.ok(thrown);assert.equal(returned,undefined);assert.equal(events.some(e=>e.type==='turn_completed'),false);}
   else{assert.equal(thrown,undefined);assert.equal(returned.result.type,'error');assert.equal(events.filter(e=>e.type==='turn_completed').length,1);}
   assert.ok(units.some(e=>e.unitId==='later-effect.beforeRequest'&&e.type==='skipped'));
   if(mode==='unknown'){assert.equal(thrown?.code,'AGENT_LOOP_RESULT_UNKNOWN');assert.equal(events.some(e=>e.type==='turn_completed'),false);}
   if(reader){assert.equal(reader.messages.length,hostMode?(mode==='unknown'?1:2):0);assert.equal(reader.replayDiagnostics.length,hostMode&&mode!=='unknown'?0:1);
    assert.ok(JSON.stringify(reader.durable).includes('B_EFFECT_ONE'));}
  }
 }
 console.log('B_FULL_LOOP_EFFECT_ASSERTIONS pass');
}finally{
 ContextStore.prototype.apply=originalApply;
 for(const child of children){if(!child.done)child.child.kill('SIGKILL');await child.exit;}
 await rm(root,{recursive:true,force:true});console.log('B_FULL_LOOP_EFFECT_CLEANUP '+JSON.stringify(children.map(c=>({pid:c.child.pid,exit:c.done}))));
}
JS
```

当前四种故障均由完整Loop向调用方抛出，后续hook/模型/第二effect不执行，finish/dispose各一次；unknown保留typed error。保存后的单候选/receipt仍可查，但缺turn_result时标准conversation重放会跳过并警告，不是自动恢复原failed projection。宿主是否按原operation结算需另验，本命令不伪造失败turn_result使重放通过。
