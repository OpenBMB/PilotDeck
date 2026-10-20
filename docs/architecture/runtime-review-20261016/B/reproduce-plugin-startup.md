# M07 中途初始化失败与迟到 create 清理

第一命令块运行真实AgentLoop与plugin runtime，固定模型仅作“不得调用”计数；无provider、文件writer、transport或执行工具。两态分别第二plugin create抛错、第二create等待期间abort并在Loop终态后返回实例。验证已创建实例finish/dispose一次、迟到实例dispose一次，以及后续新run独立实例可完成。同runtime反例见第二命令块；两块均不是修复或生产manifest矩阵验收。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {AgentLoop} from './src/agent/loop/AgentLoop.ts';
import {createSidecarAgentTurnCapabilities} from './src/agent/runtime/createSidecarAgentTurnCapabilities.ts';
import {createDefaultPermissionContext} from './src/permission/index.ts';
import {RuntimeObservation} from './src/agent/runtime/observation/RuntimeObservation.ts';
for(const mode of ['create_throw','create_abort_late']){
 const controller=new AbortController(),calls=[],units=[];
 let entered,release,lateDisposed;const creating=new Promise(r=>{entered=r;}),gate=new Promise(r=>{release=r;});
 const cleaned=new Promise(r=>{lateDisposed=r;});let generation=0,models=0;
 const plugins=[
  {id:'first',apiVersion:2,create:()=>{calls.push('first.create.'+generation);return{finish:()=>{calls.push('first.finish.'+generation);},dispose:()=>{calls.push('first.dispose.'+generation);}};}},
  {id:'second',apiVersion:2,create:async()=>{
   const current=generation;calls.push('second.create.'+current);
   if(current===0){entered();if(mode==='create_throw')throw Error('B_SECOND_CREATE_FAILED');await gate;}
   return{hooks:{beforeRequest:()=>({})},finish:()=>{calls.push('second.finish.'+current);},dispose:()=>{calls.push('second.dispose.'+current);if(current===0)lateDisposed();}};
  }},
  {id:'third',apiVersion:2,create:()=>{calls.push('third.create.'+generation);return{};}},
 ];
 const config={provider:'fixture',model:'fixture',cwd:process.cwd(),permissionMode:'default',
  permissionContext:createDefaultPermissionContext({cwd:process.cwd()}),agentLoop:{plugins:plugins.map(p=>({id:p.id}))}};
 const loop=new AgentLoop(config,createSidecarAgentTurnCapabilities(config,{ports:{model:{
  prepare:async({request})=>({request,provider:request.provider,model:request.model}),async *stream(){models++;yield{type:'text_delta',text:'NEW_GENERATION_OK'};yield{type:'message_end',finishReason:'stop'};}
 },toolExecution:{list:()=>[],executeAll:async()=>{throw Error('unexpected tool');}}}}),plugins);
 loop.subscribeUnitEvents(e=>units.push(e));
 async function run(signal){const events=[];let returned,thrown;
  try{const stream=loop.run({turn:{sessionId:'startup-'+mode,turnId:'turn-'+generation,messages:[]},execution:{identity:{runId:'startup-'+generation},abortSignal:signal}});
   for(;;){const next=await stream.next();if(next.done){returned=next.value;break;}events.push(next.value);}}
  catch(error){thrown={name:error.name,code:error.code,message:error.message};}
  return{events,returned,thrown};
 }
 const pending=run(controller.signal);await creating;if(mode==='create_abort_late')controller.abort('B_CANCEL_CREATE');
 const first=await pending;
 assert.equal(first.thrown,undefined);assert.equal(first.events.filter(e=>e.type==='turn_completed').length,1);
 assert.equal(first.returned.result.type,mode==='create_throw'?'error':'aborted');assert.equal(models,0);
 assert.equal(calls.filter(c=>c==='first.finish.0').length,1);assert.equal(calls.filter(c=>c==='first.dispose.0').length,1);
 assert.equal(calls.some(c=>c==='third.create.0'),false);
 if(mode==='create_abort_late'){
  assert.equal(calls.includes('second.dispose.0'),false);release();
  const timer=setTimeout(()=>lateDisposed('deadline'),2000);try{assert.notEqual(await cleaned,'deadline');}finally{clearTimeout(timer);}
  assert.equal(calls.filter(c=>c==='second.dispose.0').length,1);assert.equal(calls.includes('second.finish.0'),false);
 }
 const beforeNew=[...calls];generation=1;const second=await run(new AbortController().signal);
 assert.equal(second.thrown,undefined);assert.equal(second.returned.result.type,'success');assert.equal(models,1);
 assert.equal(calls.filter(c=>c==='first.dispose.0').length,1);assert.equal(calls.filter(c=>c==='second.dispose.0').length,mode==='create_abort_late'?1:0);
 assert.equal(calls.filter(c=>c==='first.finish.1').length,1);assert.equal(calls.filter(c=>c==='first.dispose.1').length,1);
 assert.equal(calls.filter(c=>c==='second.finish.1').length,1);assert.equal(calls.filter(c=>c==='second.dispose.1').length,1);
 for(const start of units.filter(e=>e.type==='started'))assert.equal(units.filter(e=>e.invocationId===start.invocationId&&e.type!=='started').length,1);
 console.log('B_PLUGIN_STARTUP '+JSON.stringify({pid:process.pid,mode,firstTerminal:first.returned.result.type,
  firstErrors:first.returned.result.errors,beforeNew,calls,newTerminal:second.returned.result.type,models,units:units.map(e=>({unit:e.unitId,type:e.type}))}));
}
console.log('B_PLUGIN_STARTUP_ASSERTIONS pass');
{
 const controller=new AbortController(),calls=[],records=[];let enter,release,clean;
 const entered=new Promise(r=>{enter=r;}),gate=new Promise(r=>{release=r;}),cleaned=new Promise(r=>{clean=r;});
 let generation=0,models=0,saves=0;
 const plugin={id:'late-hook',apiVersion:2,create:()=>{const current=generation;return{
  hooks:{beforeRequest:async function*(){if(current===0){enter();try{await gate;yield{type:'commitMessage',message:{role:'assistant',content:[{type:'text',text:'MUST_NOT_SAVE_LATE'}]}};}finally{calls.push('hook.finally.0');clean();}}return{};}},
  finish:()=>{calls.push('finish.'+current);},dispose:()=>{calls.push('dispose.'+current);}
 };}};
 const config={provider:'fixture',model:'fixture',cwd:process.cwd(),permissionMode:'default',permissionContext:createDefaultPermissionContext({cwd:process.cwd()}),agentLoop:{plugins:[{id:plugin.id}]}};
 const loop=new AgentLoop(config,createSidecarAgentTurnCapabilities(config,{ports:{model:{prepare:async({request})=>({request,provider:request.provider,model:request.model}),async *stream(){models++;yield{type:'text_delta',text:'NEW_GENERATION_OK'};yield{type:'message_end',finishReason:'stop'};}},toolExecution:{list:()=>[],executeAll:async()=>[]}}}),[plugin]);
 async function run(signal){const events=[];let result;const observation=new RuntimeObservation({sessionId:'late-session',turnId:'late-'+generation,runId:'late-run-'+generation},{emit:r=>records.push(r)});
  const stream=loop.run({turn:{sessionId:'late-session',turnId:'late-'+generation,messages:[]},execution:{identity:{runId:'late-run-'+generation},abortSignal:signal},host:{observation,persistence:{onDurableMessage:()=>{saves++;}}}});
  for(;;){const next=await stream.next();if(next.done){result=next.value;break;}events.push(next.value);}return{result,events};
 }
 const pending=run(controller.signal);await entered;controller.abort('B_CANCEL_PENDING_HOOK');
 const first=await pending;
 assert.equal(first.result.result.type,'aborted');assert.equal(models,0);assert.equal(saves,0);
 assert.deepEqual(calls,['finish.0','dispose.0']);
 const diagnostics=records.filter(r=>r.name==='plugin.cleanup-incomplete');assert.equal(diagnostics.length,1);assert.equal(diagnostics[0].data.drained,false);
 generation=1;const second=await run(new AbortController().signal);
 assert.equal(second.result.result.type,'success');assert.equal(models,1);assert.equal(saves,1);
 const beforeRelease=[...calls];assert.equal(calls.includes('hook.finally.0'),false);
 release();const timer=setTimeout(()=>clean('deadline'),2000);try{assert.notEqual(await cleaned,'deadline');}finally{clearTimeout(timer);}
 await new Promise(r=>setImmediate(r));assert.equal(saves,1);assert.equal(models,1);
 assert.equal(calls.filter(c=>c==='hook.finally.0').length,1);assert.equal(calls.filter(c=>c==='dispose.0').length,1);
 console.log('B_PLUGIN_LATE_HOOK '+JSON.stringify({pid:process.pid,firstTerminal:first.result.result.type,newTerminal:second.result.result.type,
  models,saves,beforeRelease,calls,diagnostics:diagnostics.map(r=>({name:r.name,correlation:r.correlation,data:r.data}))}));
}
console.log('B_PLUGIN_LATE_HOOK_ASSERTIONS pass');
JS
```

最后一态刻意让外部plugin generator无视取消并继续等待：1000ms cleanup预算后Loop结束并dispose，但旧hook仍未排空；记录plugin.cleanup-incomplete/drained=false。新run完成后才释放旧gate，迟到commit effect不被保存，finally最终执行。该残留不能称主动卸载已drain；本例没有外部句柄/worker，不能外推资源树释放。

## 同一 runtime 的失败重试、释放后重入与迟到 create

下面直接调用公开LoopPluginRuntime；不替换其方法或读取private字段。与上面的AgentLoop每run新建runtime分开记录。插件为计数fixture，无provider、transport、writer或外部资源；pass只表示反例与新实例对照符合断言，不是修复验收。最后一态主动保留旧create，旧signal取消后先重入新signal，再释放旧create；末尾由探针直接dispose旧实例，区别于runtime清理。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {LoopPluginRuntime} from './src/agent/loop/plugins/LoopPluginRuntime.ts';
const dependencies={now:()=>new Date(0),services:{},options:[],emitStatus:async()=>{throw Error('unexpected status');}};
const input=(id,signal=new AbortController().signal)=>({turn:{sessionId:'b-reentry',turnId:id,messages:[]},execution:{identity:{runId:id},abortSignal:signal}});
const capture=async fn=>{try{await fn();return null;}catch(error){return{name:error.name,message:error.message,cause:error.cause?.message};}};
const count=(calls,label)=>calls.filter(value=>value===label).length;
{
 const calls=[];let attempt=0;
 const definitions=['first','second','third'].map(id=>({id,apiVersion:2,create:()=>{
  const current=attempt;calls.push(`${id}.create.${current}`);
  if(id==='second'&&current===0)throw Error('B_REENTRY_CREATE_FAILED');
  return{hooks:{beforeRequest:()=>({})},finish:()=>calls.push(`${id}.finish.${current}`),dispose:()=>calls.push(`${id}.dispose.${current}`)};
 }}));
 const runtime=new LoopPluginRuntime(dependencies,definitions);
 const first=await capture(()=>runtime.initialize(input('failed-first')));
 assert.match(first.message,/second failed during create/);assert.equal(first.cause,'B_REENTRY_CREATE_FAILED');
 assert.deepEqual(calls,['first.create.0','second.create.0']);assert.deepEqual(runtime.describeUnits(),[]);
 attempt=1;const retry=await capture(()=>runtime.initialize(input('failed-retry')));
 assert.match(retry.message,/Duplicate lifecycle unit identity/);assert.deepEqual(runtime.describeUnits(),[]);
 const beforeCleanup=[...calls];assert.equal(calls.some(value=>value.includes('.dispose.')),false);
 await runtime.finish();await runtime.dispose();
 for(const label of ['first.finish.0','first.dispose.0','first.finish.1','first.dispose.1','second.finish.1','second.dispose.1','third.finish.1','third.dispose.1'])assert.equal(count(calls,label),1);
 const fresh=new LoopPluginRuntime(dependencies,definitions);await fresh.initialize(input('fresh-after-failure'));
 assert.equal(fresh.describeUnits().length,3);await fresh.finish();await fresh.dispose();
 console.log('B_PLUGIN_REENTRY '+JSON.stringify({pid:process.pid,mode:'create_failure_retry',first,retry,beforeCleanup,calls,freshUnits:3}));
}
{
 const calls=[];let generation=0;
 const definitions=[{id:'hookless',apiVersion:2,create:()=>{
  const current=generation;calls.push(`create.${current}`);
  return{observe:()=>calls.push(`observe.${current}`),finish:()=>calls.push(`finish.${current}`),dispose:()=>calls.push(`dispose.${current}`),snapshot:()=>({version:1,value:{generation:current}})};
 }}];
 const runtime=new LoopPluginRuntime(dependencies,definitions);await runtime.initialize(input('hookless-first'));
 await runtime.finish();await runtime.dispose();generation=1;
 const reentry=await capture(()=>runtime.initialize(input('hookless-reentry')));assert.equal(reentry,null);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(count(calls,'dispose.1'),1);
 const beforeObserve=[...calls];await runtime.observe({type:'turn_continued',sessionId:'b-reentry',turnId:'hookless-reentry',reason:'next_turn'});
 await runtime.finish();await runtime.dispose();
 assert.equal(count(calls,'finish.1'),0);assert.equal(count(calls,'observe.0'),1);assert.equal(count(calls,'observe.1'),1);
 assert.equal(count(calls,'dispose.0'),1);assert.equal(count(calls,'dispose.1'),1);
 assert.deepEqual(runtime.snapshot(),{hookless:{version:1,value:{generation:1}}});
 const fresh=new LoopPluginRuntime(dependencies,definitions);await fresh.initialize(input('hookless-fresh'));await fresh.finish();await fresh.dispose();
 assert.equal(count(calls,'finish.1'),1);assert.equal(count(calls,'dispose.1'),2);
 console.log('B_PLUGIN_REENTRY '+JSON.stringify({pid:process.pid,mode:'hookless_after_dispose',reentry,beforeObserve,calls,freshFinish:1,freshDispose:1}));
}
{
 const calls=[];let generation=0,enter,release,oldInstance;
 const entered=new Promise(resolve=>{enter=resolve;}),gate=new Promise(resolve=>{release=resolve;});
 const definitions=[{id:'late',apiVersion:2,create:async()=>{
  const current=generation;calls.push(`create.${current}`);
  if(current===0){enter();await gate;}
  const instance={finish:()=>calls.push(`finish.${current}`),dispose:()=>calls.push(`dispose.${current}`),snapshot:()=>({version:1,value:{generation:current}})};
  if(current===0)oldInstance=instance;return instance;
 }}];
 const runtime=new LoopPluginRuntime(dependencies,definitions),oldController=new AbortController();
 const pending=capture(()=>runtime.initialize(input('late-old',oldController.signal)));await entered;oldController.abort('B_OLD_CREATE_CANCEL');
 const first=await pending;assert.match(first.message,/failed during create/);assert.match(first.cause,/cancelled/);
 generation=1;const reentry=await capture(()=>runtime.initialize(input('late-new')));assert.equal(reentry,null);
 release();await gate;await new Promise(resolve=>setImmediate(resolve));assert.ok(oldInstance);
 assert.equal(count(calls,'dispose.0'),0);assert.deepEqual(runtime.snapshot(),{late:{version:1,value:{generation:1}}});
 await runtime.finish();await runtime.dispose();assert.equal(count(calls,'finish.1'),1);assert.equal(count(calls,'dispose.1'),1);
 assert.equal(count(calls,'finish.0'),0);assert.equal(count(calls,'dispose.0'),0);
 const beforeManualCleanup=[...calls];await oldInstance.dispose();assert.equal(count(calls,'dispose.0'),1);
 console.log('B_PLUGIN_REENTRY '+JSON.stringify({pid:process.pid,mode:'late_create_after_new_signal',first,reentry,beforeManualCleanup,calls,manualOldDispose:1}));
}
console.log('B_PLUGIN_REENTRY_ASSERTIONS pass');
JS
```
