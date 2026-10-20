# M07 磁盘插件装配、同路径替换与跨重启状态

在本worktree根目录运行。独立Node进程使用原createSidecarExecution、loader、AgentLoop和plugin runtime加载临时项目的真实ESM插件；不经过TCP/stdio wire，不连接provider或工具。已选择的合法插件在beforeRequest明确stop(success)，model module call为零；未选择对照进入基础model stream并被探针拒绝。成功只证明停止策略及生命周期，不是模型任务验收。PILOT_HOME仅在child设为临时目录，不修改用户配置。

探针覆盖未选中、缺失、host版本不匹配、非法export、显式旧状态拒绝、同路径文件替换的ESM缓存与fresh child新实现；另补已装配后删文件、fresh child读取兼容快照。插件自行声明并检查state版本；产品loader没有自动迁移。临时代码/manifest和观察marker只属于探针目录，finally删除；未改生产/测试/公共协议。默认运行全部；B_LOADER_MODES=bound_delete,compatible_restart只复跑后加两项。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const root=await mkdtemp(join(tmpdir(),'b-plugin-loader-')),src=new URL('./src/',import.meta.url).href;
const children=[];
function source(label,version,apiVersion=2){return `
import {appendFileSync} from 'node:fs';
const mark=(kind,extra={})=>appendFileSync(process.env.B_LOADER_MARKER,JSON.stringify({kind,label:'${label}',pid:process.pid,...extra})+${JSON.stringify('\n')});
mark('import');
export default {id:'b-loader',apiVersion:${apiVersion},create({state}){
 mark('create',{state});
 if(state&&state.version!==${version})throw Error('B_STATE_VERSION_${version}_REQUIRED');
 let count=state?.value?.count??0;
 return {hooks:{beforeRequest(){count++;mark('hook',{count});return {decision:{type:'stop',reason:'${label}',error:false}};}},
 snapshot(){mark('snapshot',{count});return {version:${version},value:{count}};},
 finish(result){mark('finish',{result:result?.type});},dispose(){mark('dispose');}};
}};`;}
const childCode=`
import {createSidecarExecution} from '${src}cli/pilotdeck-agent-loop-default-factory.ts';
import {describeLoopPlugins} from '${src}agent/loop/plugins/loader.ts';
import {writeFile,readFile,rm} from 'node:fs/promises';
const spec=JSON.parse(process.env.B_LOADER_SPEC);let calls=[],runs=0;
async function run(state,expected,selected=true){
 const config={preset:'minimal',plugins:selected?[{id:'b-loader'}]:[]};
 let execution,returned,thrown;const events=[];
 try{
  execution=await createSidecarExecution({request:{runId:'b-loader-run',operationId:'b-loader-op',sessionId:'b-loader-session',turnId:'b-loader-turn',
   payload:{agent:{cwd:spec.cwd,provider:'unused',model:'unused',agentLoop:config},loopPlugins:expected,pluginState:state}},
   abortSignal:new AbortController().signal,abortExecution:()=>{},callModule:async call=>{calls.push({module:call.module,operation:call.payload?.operation});throw Error('B_UNEXPECTED_MODULE_CALL');}});
  if(spec.mode==='bound_delete'&&runs++===0)await rm(spec.dir,{recursive:true});
  const generator=execution.loop.run(execution.input);
  for(;;){const next=await generator.next();if(next.done){returned=next.value;break;}events.push(next.value);}
 }catch(error){thrown={name:error.name,message:error.message};}
 return {returned:returned?.result,thrown,terminals:events.filter(e=>e.type==='turn_completed').map(e=>e.result.type),
  state:execution?.loop.snapshotPluginState(),calls:[...calls]};
}
let result;
if(spec.mode==='replace'){
 const first=await run();
 await writeFile(spec.entry,spec.newSource);await writeFile(spec.manifest,JSON.stringify({name:'b-loader',version:'2',agentLoop:{apiVersion:2,entry:'./loop.mjs'}}));
 const descriptors=await describeLoopPlugins({plugins:[{id:'b-loader'}]},spec.cwd);
 const second=await run(first.state,descriptors);
 result={first,descriptors,second};
}else if(spec.mode==='bound_delete')result={first:await run(),second:await run()};
else result=await run(spec.statePath?JSON.parse(await readFile(spec.statePath,'utf8')):spec.state,spec.expected,spec.mode!=='unselected');
console.log('B_PLUGIN_LOADER_CHILD '+JSON.stringify({pid:process.pid,mode:spec.mode,result}));
`;
async function child(spec,marker){
 const processChild=spawn(process.execPath,['--import','tsx','--input-type=module'],{env:{...process.env,PILOT_HOME:join(root,'home'),B_LOADER_SPEC:JSON.stringify(spec),B_LOADER_MARKER:marker},stdio:['pipe','pipe','pipe']});
 let stdout='',stderr='';const record={pid:processChild.pid};children.push(record);
 const done=new Promise((resolve,reject)=>{processChild.once('error',reject);processChild.once('exit',(code,signal)=>{record.exit={code,signal};resolve(record.exit);});});
 processChild.stdout.on('data',d=>{stdout+=d;});processChild.stderr.on('data',d=>{stderr+=d;});
 const timer=setTimeout(()=>processChild.kill('SIGKILL'),15000);processChild.stdin.end(childCode);
 let exit;try{exit=await done;}finally{clearTimeout(timer);}assert.equal(exit.code,0,stderr);
 const line=stdout.split('\n').find(l=>l.startsWith('B_PLUGIN_LOADER_CHILD '));assert.ok(line,stdout+stderr);
 const parsed=JSON.parse(line.slice('B_PLUGIN_LOADER_CHILD '.length));
 let marks=[];try{marks=(await readFile(marker,'utf8')).trim().split('\n').filter(Boolean).map(l=>JSON.parse(l));}catch(error){if(error.code!=='ENOENT')throw error;}
 console.log('B_PLUGIN_LOADER '+JSON.stringify({...parsed,marks,stderr}));return {...parsed,marks};
}
const selected=new Set((process.env.B_LOADER_MODES??'unselected,missing,version_mismatch,invalid_export,old_state,replace,bound_delete,compatible_restart').split(','));
try{
 for(const mode of ['unselected','missing','version_mismatch','invalid_export','old_state']){
  if(!selected.has(mode))continue;
  const cwd=join(root,mode),dir=join(cwd,'.pilotdeck','plugins','b-loader'),marker=join(cwd,'marks.jsonl');await mkdir(dir,{recursive:true});
  if(mode!=='missing'){
   await writeFile(join(dir,'plugin.json'),JSON.stringify({name:'b-loader',version:'1',agentLoop:{apiVersion:2,entry:'./loop.mjs'}}));
   await writeFile(join(dir,'loop.mjs'),source('old',1,mode==='invalid_export'?1:2));
  }
  const output=await child({mode,cwd,...(mode==='version_mismatch'?{expected:[{id:'b-loader',version:'0',apiVersion:2}]}:{}),
   ...(mode==='old_state'?{state:{'b-loader':{version:2,value:{count:41}}}}:{})},marker);
  assert.equal(output.result.calls.length,mode==='unselected'?1:0);
  if(mode==='unselected'){assert.equal(output.marks.length,0);assert.equal(output.result.returned.type,'error');assert.equal(output.result.calls[0].module,'model');}
  else if(mode==='missing'){assert.match(output.result.thrown.message,/not installed/);assert.equal(output.marks.length,0);}
  else if(mode==='version_mismatch'){assert.match(output.result.thrown.message,/do not match/);assert.equal(output.marks.length,0);}
  else if(mode==='invalid_export'){assert.match(output.result.thrown.message,/Invalid AgentLoop plugin export/);assert.deepEqual(output.marks.map(m=>m.kind),['import']);}
  else{assert.equal(output.result.returned.type,'error');assert.deepEqual(output.result.terminals,['error']);assert.deepEqual(output.result.state,{});assert.deepEqual(output.marks.map(m=>m.kind),['import','create']);}
 }
 if(selected.has('replace')){
 const cwd=join(root,'replace'),dir=join(cwd,'.pilotdeck','plugins','b-loader'),marker=join(cwd,'marks.jsonl');await mkdir(dir,{recursive:true});
 const entry=join(dir,'loop.mjs'),manifest=join(dir,'plugin.json');await writeFile(manifest,JSON.stringify({name:'b-loader',version:'1',agentLoop:{apiVersion:2,entry:'./loop.mjs'}}));await writeFile(entry,source('old',1));
 const replaced=await child({mode:'replace',cwd,entry,manifest,newSource:source('new',2)},marker);
 assert.equal(replaced.result.first.returned.type,'success');assert.equal(replaced.result.second.returned.type,'success');
 assert.deepEqual(replaced.result.descriptors,[{id:'b-loader',version:'2',apiVersion:2}]);
 assert.deepEqual(replaced.result.first.state,{'b-loader':{version:1,value:{count:1}}});assert.deepEqual(replaced.result.second.state,{'b-loader':{version:1,value:{count:2}}});
 assert.equal(replaced.marks.filter(m=>m.kind==='import').length,1);assert.ok(replaced.marks.every(m=>m.label==='old'));assert.equal(replaced.result.second.calls.length,0);
 const statePath=join(cwd,'original-state.json');await writeFile(statePath,JSON.stringify(replaced.result.first.state));
 const resumed=await child({mode:'fresh_old_state',cwd,statePath},join(cwd,'fresh-old-state.jsonl'));
 assert.equal(resumed.result.returned.type,'error');assert.deepEqual(resumed.result.terminals,['error']);assert.deepEqual(resumed.result.state,{});assert.equal(resumed.result.calls.length,0);
 assert.deepEqual(resumed.marks.map(m=>m.kind),['import','create']);assert.equal(resumed.marks[1].state.version,1);
 assert.deepEqual(JSON.parse(await readFile(statePath,'utf8')),replaced.result.first.state);
 const fresh=await child({mode:'fresh_new_state',cwd},join(cwd,'fresh-new-state.jsonl'));
 assert.equal(fresh.result.returned.type,'success');assert.equal(fresh.result.calls.length,0);assert.deepEqual(fresh.result.state,{'b-loader':{version:2,value:{count:1}}});assert.ok(fresh.marks.every(m=>m.label==='new'));
 }
 for(const mode of ['bound_delete','compatible_restart']){
  if(!selected.has(mode))continue;
  const cwd=join(root,mode),dir=join(cwd,'.pilotdeck','plugins','b-loader'),marker=join(cwd,'marks.jsonl');await mkdir(dir,{recursive:true});
  await writeFile(join(dir,'plugin.json'),JSON.stringify({name:'b-loader',version:'1',agentLoop:{apiVersion:2,entry:'./loop.mjs'}}));await writeFile(join(dir,'loop.mjs'),source('stable',1));
  if(mode==='bound_delete'){
   const output=await child({mode,cwd,dir},marker);
   assert.equal(output.result.first.returned.type,'success');assert.equal(output.result.first.calls.length,0);
   assert.match(output.result.second.thrown.message,/not installed/);assert.equal(output.result.second.calls.length,0);
   assert.equal(output.marks.filter(m=>m.kind==='import').length,1);assert.equal(output.marks.filter(m=>m.kind==='create').length,1);
   assert.equal(output.marks.filter(m=>m.kind==='finish').length,1);assert.equal(output.marks.filter(m=>m.kind==='dispose').length,1);
  }else{
   const first=await child({mode:'compatible_seed',cwd},marker),statePath=join(cwd,'state.json');
   await writeFile(statePath,JSON.stringify(first.result.state));
   const second=await child({mode,cwd,statePath},join(cwd,'resumed.jsonl'));
   assert.equal(first.result.returned.type,'success');assert.equal(second.result.returned.type,'success');assert.notEqual(first.pid,second.pid);
   assert.equal(first.result.calls.length,0);assert.equal(second.result.calls.length,0);
   assert.deepEqual(first.result.state,{'b-loader':{version:1,value:{count:1}}});assert.deepEqual(second.result.state,{'b-loader':{version:1,value:{count:2}}});
   assert.deepEqual(JSON.parse(await readFile(statePath,'utf8')),first.result.state);assert.equal(second.marks.find(m=>m.kind==='create').state.value.count,1);
  }
 }
 console.log('B_PLUGIN_LOADER_ASSERTIONS pass');
}finally{await rm(root,{recursive:true,force:true});console.log('B_PLUGIN_LOADER_CLEANUP '+JSON.stringify({pid:process.pid,children}));}
JS
```
