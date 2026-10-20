# 真实 provider 压缩前后 SIGKILL 与恢复

在本 worktree 根目录运行。命令读取已有 native recovery worker，在内存中将 summary/recovery 模型适配到真实 vLLM，再启动独立进程。未写入测试或生产文件；原 worker 的临时 seed/transcript/ready/report 文件均在新建临时目录，结束后删除。仅运行 before/after commit 两态，不替代原 fixture failure/cancel 测试。

设置 `B_COMPACT_ADMISSION=1` 只跑after态，在真实summary首个文本delta时分别尝试第二个handle.compact、直接session.compact及handle.submit；断言在途拒绝并保留原summary/单boundary，随后仍SIGKILL/独立恢复。只证明同handle/session的admission，不等于auto/manual完整竞争验收。

另加 `B_COMPACT_AUTO=1`：首进程显式legacy策略，以256-token窗口/64输出预算经handle.submit触发自动压缩，恢复进程保留原大窗口；首个真实summary delta仍做三个admission检查。原turn允许overflow error，单boundary与独立恢复另验，不将受压预算的终态视为任务成功。

单独设置`B_COMPACT_CANCEL=1`：在真实summary首个delta取消manual调用的原signal，要求worker真实outcome=aborted/零boundary，正常关闭后独立进程按完整原history恢复。该态没有SIGKILL，不与admission/auto组合；不会把被取消summary伪装为已完整返回。

加`B_COMPACT_CANCEL_REUSE=1`：取消返回后同handle执行真实普通turn，验证维护reservation已释放；随后独立恢复保留新增真实turn。加`B_COMPACT_IGNORE_CANCEL=1`仅对summary transport不传signal，故意让真实provider迟到完成，manual原signal仍已取消，检查迟到summary不会保存boundary。该注入不是默认provider取消行为。

`B_COMPACT_ADMISSION=1 B_COMPACT_AUTO=1 B_COMPACT_AUTO_CANCEL=1 B_COMPACT_IGNORE_CANCEL=1`改为auto首delta在三个admission检查后handle.abort，等待真实迟到summary；要求原turn aborted且boundary0，再独立恢复原history。观察Context候选与Loop持久边界，不能以其中一层通过替代另一层。

上述严格断言当前可因turn_has_pending_compaction失败；加`B_COMPACT_OBSERVE_AUTO_CANCEL=1`保留child非零退出、独立读盘和真实恢复child结果，不把observer exit0称业务通过。

再加`B_COMPACT_RECOVERY_RETRY_AUTO=1`：仅用于上述auto/ignore-cancel/observer组合，恢复后公开handle.submit重试原auto-pressure及原输入，要求duplicate_turn_start、模型prepare/HTTP增量0；当前实际先发session_started并新增一条session_metadata，命令明确断言这两项。随后新turn成功，监督进程核对原日志前缀、旧cancelled operation及仍无终态的旧compaction/turn；不人工结算旧bracket。首次要求JSONL完全不变/事件0的运行失败另行保留，不能把模型未调用等同于无写入。

`B_COMPACT_CANCEL=1 B_COMPACT_FOLLOWUP=1`在manual summary首delta提交两个followup但不等待其admission，随后取消manual；维护返回后检查两个admission、whenIdle、单次FIFO turn终态和独立恢复请求。等待期间尚未durable accepted；不能在delta回调中await这些promise，否则会等待自身持有的维护slot。

`B_COMPACT_CANCEL=1 B_COMPACT_DISPOSE=1`在同点发起handle.dispose（不在delta回调中等待），由handle自己的signal取消维护；检查draining拒绝三个新入口、dispose在delta回调时未完成、manual aborted及最终disposed。两开关互斥，可分别叠加IGNORE_CANCEL观察真实迟到summary；仅证明本地维护/队列排空，不证明远端provider计算被终止。

`B_COMPACT_CAPTURE_RESULT=1`在session装配前包装原context.tryAutoCompact，await原方法后只输出type/tier/result存在性/messageCount及signal状态，不替换返回值。用于区分completed压缩记录与durable replacement。

`B_COMPACT_ADMISSION=1 B_COMPACT_AUTO=1 B_COMPACT_APPLY_FAILURE=1`：通过生产CLI支持的PILOTDECK_AGENT_LOOP_FACTORY加载临时factory，仍调用原createSidecarExecution，只在实际stdio sidecar内让首次ContextStore.apply(compact)抛B_REAL_COMPACT_APPLY_FAILURE，原方法随后还原。真实auto summary完成且M04 boundary已保存，异常证据另写临时文件并关联receipt。报告旧turn/compaction/receipt，SIGKILL原worker后完整原生storage恢复，比对保存的compact snapshot、恢复canonical及实际HTTP文本投影；不是实际磁盘故障、取消或默认生产行为。恢复child清空此factory配置，使用原默认装配。

`B_COMPACT_ADMISSION=1 B_COMPACT_SAVE_UNKNOWN=1`：manual真实summary后，临时worker包装原writer replacement方法，通过原commitTranscript保存并取得真实receipt，再抛CommitResultUnknownError模拟确认丢失。报告manual返回值/领域终态及原snapshot恢复，不组合auto/cancel/apply异常；绿色验证当前unknown分类反例，非修复验收。

在上述组合加`B_COMPACT_SAVE_UNKNOWN_ABORT=1`：取得真实receipt后取消manual的原signal，再抛typed unknown；预期当前controller返回aborted并保存aborted终态，独立恢复仍应采用原replacement。此为保存后确定位置的取消注入，区别于summary首delta取消/零boundary，不代表真实链路确认丢失。

`B_COMPACT_ADMISSION=1 B_COMPACT_SAVE_CRASH=1`：同一真实replacement保存后写ready并阻塞，监督进程在writer返回前SIGKILL宿主worker；不抛unknown或先写maintenance终态。独立读盘应只有started/单snapshot，无compaction completed/failed或旧turn_result；随后完整高层resume并比较原snapshot/实际HTTP、旧entries和原receipt。与SAVE_UNKNOWN及其ABORT开关互斥，不把新turn成功称旧compaction已结算。

加`B_COMPACT_RECOVERY_RETRY_MANUAL=1`仅与SAVE_CRASH组合：恢复后先通过公开handle.compact重试原manual turn，要求duplicate_turn_start且原文件逐项不变，再执行原新turn。新turn结束后显式核对旧started/单boundary仍唯一、无旧terminal或compaction结算记录；不人工关闭旧bracket。

`B_COMPACT_ADMISSION=1 B_COMPACT_SAVE_UNKNOWN=1 B_COMPACT_GATEWAY=1`：以显式router桥接将实际GatewayManualCompactionCoordinator接到原handle.compact，再把实际投影事件写入FileRunRegistry；恢复child独立读该registry。用于真实summary/native replacement后的failed→model_error→completed（可叠加SAVE_UNKNOWN_ABORT观察aborted）传递，不代表完整InProcessGateway/SessionRouter/WebSocket默认装配验收。

`B_COMPACT_ADMISSION=1 B_COMPACT_SAVE_UNKNOWN=1 B_COMPACT_GATEWAY_ENTRY=1`：改用实际SessionRouter.getOrCreate发布原handle，默认InProcessGateway.submitTurn('/compact')与默认coordinator委派原Router.compact；只包装router.compact观察原返回值，不替换结果。配置实际FileRunRegistry但不由探针accept/append，查询公开runGet/runEvents，并在恢复child独立重建Gateway后再查。与GATEWAY及SAVE_UNKNOWN_ABORT互斥，区分默认入口与上面的显式registry写入循环；不覆盖WebSocket/createLocalGateway装配。

加`B_COMPACT_GATEWAY_CONTROL=1`：恢复进程把同一原生resume handle发布到实际SessionRouter，通过默认Gateway.submitTurn提交原continuation；Gateway自动accept/append该普通turn，再由公开runGet/runEvents及监督进程另建FileRunRegistry查询。控制组不由探针写registry；要求普通turn可查询，而原/compact仍查无记录。只比较本次两个入口，不推导所有command都缺持久化。

`B_COMPACT_ADMISSION=1 B_COMPACT_GATEWAY_ENTRY=1 B_COMPACT_GATEWAY_HEALTHY=1 B_COMPACT_GATEWAY_CONTROL=1`为无故障对照：不启用SAVE_UNKNOWN或writer包装，真实manual直接保存replacement并返回compacted；仍查询默认/compact与后续普通turn。原生manual boundary若无runtimeCommit则明确输出未提供收据，不为对照添加commit包装。

加`B_COMPACT_GATEWAY_RETRY_ENTRY=1`：恢复进程先在无live session的Gateway重发原/compact，验证不分配session；完整原生resume并发布handle后，再以原runId重发/compact，比较原transcript逐项不变及模型请求0。最后继续普通Gateway turn；不把冷态session_busy或热态duplicate-turn映射称原命令事件重放。

在上述无故障重试组合加`B_COMPACT_GATEWAY_WS=1`：通过临时loopback WebSocket server适配实际GatewayWsConnection，使用原GatewayWsClient/RemoteGateway调用相同默认Gateway。记录真实握手、终帧及关闭连接，原生保存/恢复和registry断言不变。该适配不覆盖createLocalGateway或生产HTTP upgrade装配；关闭连接发生在终帧后，不代表在途断连通过。

再加`B_COMPACT_GATEWAY_WS_DROP=1`：首个真实summary delta及admission检查后关闭原client，等待原router.compact返回，另开连接查询并重试原runId。随后SIGKILL原宿主、独立resume并继续原历史。本开关保留HEALTHY的无保存故障注入含义，但预期outcome为aborted、replacement零条；服务端试图生成的终帧与实际可发送帧分别记录，客户端断连异常不作为原maintenance终态。

该断连组合可叠加`B_COMPACT_IGNORE_CANCEL=1`：仅summary transport故意不传入abort signal，真实HTTP继续；原handle/controller的取消信号不变，用于迟到summary对照，不代表默认provider忽略取消。

以`B_COMPACT_GATEWAY_WS_LOSE_RESULT=1`替代WS_DROP：服务端收到首个原manual Gateway事件时直接terminate真实socket，原结果帧不发送；原controller已完成保存并返回，不包装writer或抛unknown。要求客户端连接异常/事件0、磁盘manual success，随后同宿主重连和独立宿主恢复查询/原runId重试及普通continuation。只注入结果交付丢失，不代表磁盘确认丢失。

以`B_COMPACT_GATEWAY_SHUTDOWN=1`替代两个断连开关：首个真实summary delta发起原SessionRouter.shutdown，不在summary callback中等待自身排空；检查新getOrCreate及原handle followup拒绝，原manual返回后再等shutdown完成并读盘。可叠加IGNORE_CANCEL对照迟到summary；WebSocket连接保持到终帧，区分Router/handle释放与网络交付。

以`B_COMPACT_GATEWAY_REPLACE=1`替代SHUTDOWN：首delta markSessionDirty后异步getOrCreate，实际recreateSession使用原生resumeAgentSession创建新handle。核对新handle恢复快照、旧handle draining/释放和getOrCreate返回时的持久aborted；替换handle不提交新turn，结束后由Router.shutdown释放，后续独立宿主才继续普通turn。可叠加IGNORE_CANCEL；不把生产recreateSession依赖装配或替换handle后续写入并发合同当作通过。

REPLACE的RESOLVED日志同时只读replacementStorage.events.snapshotState()与磁盘尾；已观察新writer sequence19、磁盘21，但不提交新写入。生产ProjectSessionFactory.recreateSession使用previous snapshot/writerState，区别于此resume回调，不能从本探针外推生产损坏。共享监督日志ROUTER_SHUTDOWN_DISK也用于REPLACE的最终磁盘检查，触发原因以REPLACEMENT_*日志为准。

加`B_COMPACT_GATEWAY_PROJECT_RECREATE=1`：替换回调改为调用原ProjectSessionFactory.recreateSession；按现有factory测试方式仅注入prepare的fixture依赖，原方法的previous snapshot/storage.restore/writerState恢复/session创建均执行。新handle仍不写入；此开关不等于完整ProjectRuntimeRegistry/ProjectSessionRuntimeBundle生产装配验收。

再加`B_COMPACT_GATEWAY_PROJECT_WRITE=1`：替换返回后原新handle.submit一次普通turn；监督单独记录实际写入、磁盘diagnostics及独立恢复结果，不进入原先要求日志健康的通过分支。observer通过只证明所述反例/事实，不代表业务验收；临时文件结束后清理。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import ts from 'typescript';
import {createAgentProjectSessionStorage} from './src/session/storage/ProjectSessionStorage.ts';
import {readTranscript} from './src/session/transcript/TranscriptReader.ts';
import {readCompactSnapshot} from './src/session/transcript/CompactSnapshot.ts';
import {FileRunRegistry} from './src/gateway/run/RunRegistry.ts';

const root=await mkdtemp(join(tmpdir(),'b-real-compaction-'));
const children=[];let ssh;
if(process.env.B_COMPACT_SAVE_UNKNOWN_ABORT==='1')assert.equal(process.env.B_COMPACT_SAVE_UNKNOWN,'1');
if(process.env.B_COMPACT_RECOVERY_RETRY_MANUAL==='1')assert.equal(process.env.B_COMPACT_SAVE_CRASH,'1');
if(process.env.B_COMPACT_RECOVERY_RETRY_AUTO==='1'){
 for(const option of ['B_COMPACT_ADMISSION','B_COMPACT_AUTO','B_COMPACT_AUTO_CANCEL','B_COMPACT_IGNORE_CANCEL','B_COMPACT_OBSERVE_AUTO_CANCEL'])assert.equal(process.env[option],'1');
 for(const option of ['B_COMPACT_RECOVERY_RETRY_MANUAL','B_COMPACT_GATEWAY_ENTRY','B_COMPACT_CANCEL','B_COMPACT_SAVE_CRASH','B_COMPACT_SAVE_UNKNOWN','B_COMPACT_APPLY_FAILURE'])assert.notEqual(process.env[option],'1');
}
if(process.env.B_COMPACT_GATEWAY==='1')assert.equal(process.env.B_COMPACT_SAVE_UNKNOWN,'1');
if(process.env.B_COMPACT_GATEWAY_ENTRY==='1'){
 assert.equal(process.env.B_COMPACT_ADMISSION,'1');
 if(process.env.B_COMPACT_GATEWAY_HEALTHY==='1'){
  for(const option of ['B_COMPACT_SAVE_UNKNOWN','B_COMPACT_SAVE_CRASH','B_COMPACT_AUTO','B_COMPACT_CANCEL','B_COMPACT_APPLY_FAILURE'])assert.notEqual(process.env[option],'1');
 }else assert.equal(process.env.B_COMPACT_SAVE_UNKNOWN,'1');
 assert.notEqual(process.env.B_COMPACT_GATEWAY,'1');assert.notEqual(process.env.B_COMPACT_SAVE_UNKNOWN_ABORT,'1');
}
if(process.env.B_COMPACT_GATEWAY_HEALTHY==='1')assert.equal(process.env.B_COMPACT_GATEWAY_ENTRY,'1');
if(process.env.B_COMPACT_GATEWAY_CONTROL==='1')assert.equal(process.env.B_COMPACT_GATEWAY_ENTRY,'1');
if(process.env.B_COMPACT_GATEWAY_RETRY_ENTRY==='1'){
 assert.equal(process.env.B_COMPACT_GATEWAY_HEALTHY,'1');assert.equal(process.env.B_COMPACT_GATEWAY_CONTROL,'1');
}
if(process.env.B_COMPACT_GATEWAY_WS==='1')assert.equal(process.env.B_COMPACT_GATEWAY_RETRY_ENTRY,'1');
if(process.env.B_COMPACT_GATEWAY_WS_DROP==='1')assert.equal(process.env.B_COMPACT_GATEWAY_WS,'1');
if(process.env.B_COMPACT_GATEWAY_WS_LOSE_RESULT==='1'){
 assert.equal(process.env.B_COMPACT_GATEWAY_WS,'1');assert.notEqual(process.env.B_COMPACT_GATEWAY_WS_DROP,'1');
}
if(process.env.B_COMPACT_GATEWAY_SHUTDOWN==='1'){
 assert.equal(process.env.B_COMPACT_GATEWAY_WS,'1');
 for(const option of ['B_COMPACT_GATEWAY_WS_DROP','B_COMPACT_GATEWAY_WS_LOSE_RESULT'])assert.notEqual(process.env[option],'1');
}
if(process.env.B_COMPACT_GATEWAY_REPLACE==='1'){
 assert.equal(process.env.B_COMPACT_GATEWAY_WS,'1');
 for(const option of ['B_COMPACT_GATEWAY_WS_DROP','B_COMPACT_GATEWAY_WS_LOSE_RESULT','B_COMPACT_GATEWAY_SHUTDOWN'])assert.notEqual(process.env[option],'1');
}
if(process.env.B_COMPACT_GATEWAY_PROJECT_RECREATE==='1')assert.equal(process.env.B_COMPACT_GATEWAY_REPLACE,'1');
if(process.env.B_COMPACT_GATEWAY_PROJECT_WRITE==='1')assert.equal(process.env.B_COMPACT_GATEWAY_PROJECT_RECREATE,'1');
const src=new URL('./src/',import.meta.url).href;
let worker=fs.readFileSync('tests/agent/session/native-compaction-process-recovery-worker.ts','utf8');
worker=worker.replaceAll('from "../../../src/','from "'+src).replaceAll('.js";','.ts";');
function replaceOnce(before,after){assert.equal(worker.split(before).length,2,'worker changed: '+before);worker=worker.replace(before,after);}
const begin=worker.indexOf('    model: {\n      async *stream()');
const end=worker.indexOf('\n    eventEmitter:',begin);
assert.ok(begin>0&&end>begin,'summary model block changed');
worker=worker.slice(0,begin)+`    maxOutputTokens:512,
    model: {stream: (request,signal)=>realStream(request,signal,'summary')},`+worker.slice(end);
replaceOnce('        async *stream() {\n          yield { type: "message_start" as const, role: "assistant" as const };\n          yield { type: "text_delta" as const, text: "Recovered ordinary response." };\n          yield { type: "message_end" as const, finishReason: "stop" as const };\n        },',
 `        async *stream({prepared,context}) {yield* realStream(prepared.request,context.abortSignal,'recovery');},`);
if(process.env.B_COMPACT_CANCEL==='1'){
 assert.notEqual(process.env.B_COMPACT_ADMISSION,'1','cancel is a separate scenario');
 assert.ok(!(process.env.B_COMPACT_FOLLOWUP==='1'&&process.env.B_COMPACT_DISPOSE==='1'),'followup/dispose are separate scenarios');
 replaceOnce('  const outcome = await created.session.compact({',`  summaryAdmissionProbe=async()=>{
    if(process.env.B_COMPACT_FOLLOWUP==='1'){
      maintenanceQueued=[1,2].map(index=>created.handle.followup({type:'text',text:'Reply only B_MAINTENANCE_QUEUE_'+index+'.'},
        {itemId:'maintenance-item-'+index,turnId:'maintenance-queue-'+index}).then(value=>{maintenanceAdmissions++;return value;}));
      await Promise.resolve();
      const disk=await readTranscript(storage.transcriptPath);
      if(maintenanceAdmissions!==0||created.handle.pendingTurns().length!==0||disk.entries.some(e=>e.turnId?.startsWith('maintenance-queue-')))throw Error('followup admitted before maintenance completed');
      console.log('B_MAINTENANCE_QUEUE_PENDING '+JSON.stringify({pid:process.pid,admissions:maintenanceAdmissions,pending:created.handle.pendingTurns().length,entries:disk.entries.length}));
    }
    if(process.env.B_COMPACT_DISPOSE==='1'){
      maintenanceDispose=created.handle.dispose('B_DISPOSE_REAL_SUMMARY').then(()=>{maintenanceDisposed=true;});
      const rejected={};
      for(const [name,attempt] of [
        ['submit',()=>created.handle.submit({type:'text',text:'blocked disposal'},{turnId:'dispose-blocked-submit'}).next()],
        ['compact',()=>created.handle.compact({turnId:'dispose-blocked-compact'})],
        ['followup',()=>created.handle.followup({type:'text',text:'blocked followup'},{turnId:'dispose-blocked-followup'})],
      ]){try{await attempt();}catch(error){rejected[name]=error.message;}}
      if(maintenanceDisposed||Object.keys(rejected).length!==3)throw Error('dispose cutoff failed '+JSON.stringify({maintenanceDisposed,rejected}));
      console.log('B_MAINTENANCE_DRAINING '+JSON.stringify({pid:process.pid,disposed:maintenanceDisposed,rejected}));
    }else cancellation.abort('B_CANCEL_REAL_SUMMARY_DELTA');
    console.log('B_COMPACT_CANCEL '+JSON.stringify({pid:process.pid,aborted:cancellation.signal.aborted,viaDispose:process.env.B_COMPACT_DISPOSE==='1'}));
  };
  const outcome = await created.handle.compact({`);
 if(process.env.B_COMPACT_FOLLOWUP==='1')replaceOnce('    await created.handle.dispose();',`    const admitted=await Promise.all(maintenanceQueued);
    await created.handle.whenIdle();
    const queuedDisk=await readTranscript(storage.transcriptPath);
    const queuedResults=queuedDisk.entries.filter(e=>e.type==='turn_result'&&e.turnId?.startsWith('maintenance-queue-'));
    if(JSON.stringify(queuedResults.map(e=>e.turnId))!==JSON.stringify(['maintenance-queue-1','maintenance-queue-2'])||queuedResults.some(e=>e.result.type!=='success')||created.handle.pendingTurns().length||created.handle.inFlight)throw Error('maintenance FIFO failed '+JSON.stringify(queuedResults));
    console.log('B_MAINTENANCE_QUEUE_DRAINED '+JSON.stringify({pid:process.pid,admitted,pending:created.handle.pendingTurns().length,inFlight:created.handle.inFlight,
      facts:queuedDisk.entries.filter(e=>e.type.startsWith('inbox_')||e.turnId?.startsWith('maintenance-queue-')).map(e=>({type:e.type,sequence:e.sequence,turnId:e.turnId,itemId:e.itemId,result:e.result?.type})),diagnostics:queuedDisk.diagnostics}));
    await created.handle.dispose();`);
 if(process.env.B_COMPACT_DISPOSE==='1')replaceOnce('    await created.handle.dispose();',`    await maintenanceDispose;
    if(!maintenanceDisposed||created.handle.inFlight!==0||created.handle.pendingTurns().length)throw Error('dispose failed to drain');
    let rejected;try{await created.handle.followup({type:'text',text:'blocked after disposal'});}catch(error){rejected=error.message;}
    if(!rejected?.includes('disposed'))throw Error('disposed handle admitted followup');
    console.log('B_MAINTENANCE_DISPOSED '+JSON.stringify({pid:process.pid,disposed:maintenanceDisposed,inFlight:created.handle.inFlight,pending:created.handle.pendingTurns().length,rejected}));`);
 if(process.env.B_COMPACT_CANCEL_REUSE==='1')replaceOnce('    await created.handle.dispose();',`    const reuse=[];
    for await(const event of created.handle.submit({type:'text',text:'Reply only B_COMPACT_CANCEL_REUSE_OK.'},{turnId:'cancel-reuse'}))reuse.push(event);
    const terminals=reuse.filter(e=>e.type==='turn_completed');
    if(terminals.length!==1||terminals[0].result.type!=='success')throw Error('cancel reuse failed '+JSON.stringify(terminals));
    console.log('B_COMPACT_CANCEL_REUSE '+JSON.stringify({pid:process.pid,terminals:terminals.map(e=>({type:e.result.type})),inFlight:created.handle.inFlight}));
    await created.handle.dispose();`);
}
if(process.env.B_COMPACT_ADMISSION==='1'){
 replaceOnce('  const outcome = await created.session.compact({',`  summaryAdmissionProbe=async()=>{
    let handleCompact,sessionCompact,submit;
    try{await created.handle.compact({turnId:'blocked-second-manual'});}catch(error){handleCompact=error.message;}
    try{await created.session.compact({turnId:'blocked-direct-manual',abortSignal:new AbortController().signal});}catch(error){sessionCompact=error.message;}
    try{await created.handle.submit({type:'text',text:'blocked ordinary submit'},{turnId:'blocked-submit'}).next();}catch(error){submit=error.message;}
    if(!handleCompact?.includes('not idle')||!sessionCompact?.includes('not idle')||!submit?.includes('active turn')){
      throw Error('admission failed '+JSON.stringify({handleCompact,sessionCompact,submit}));
    }
    console.log('B_COMPACT_ADMISSION '+JSON.stringify({pid:process.pid,handleCompact,sessionCompact,submit,inFlight:created.handle.inFlight}));
    if(process.env.B_COMPACT_AUTO_CANCEL==='1'){created.handle.abort('B_CANCEL_REAL_AUTO_SUMMARY');console.log('B_COMPACT_AUTO_CANCEL '+JSON.stringify({pid:process.pid}));}
  };
  const outcome = await created.handle.compact({`);
}
if(process.env.B_COMPACT_AUTO==='1'){
 assert.equal(process.env.B_COMPACT_ADMISSION,'1','auto probe requires admission');
 replaceOnce('  const outcome = await created.handle.compact({\n    turnId: `manual-${phase}`,\n    abortSignal: cancellation.signal,\n  });',`  const autoEvents=[];
  for await(const event of created.handle.submit({type:'text',text:'Continue with a short response.'},{turnId:'auto-pressure'}))autoEvents.push(event);
  const autoDisk=await readTranscript(storage.transcriptPath);
  console.log('B_COMPACT_AUTO '+JSON.stringify({pid:process.pid,boundaries:compactBoundaryCount(autoDisk.entries),
    starts:autoDisk.entries.filter(e=>e.type==='compaction_started').map(e=>({trigger:e.trigger,operationId:e.operationId})),
    terminals:autoEvents.filter(e=>e.type==='turn_completed').map(e=>({type:e.result.type,stopReason:e.result.stopReason})),
    diagnostics:autoDisk.diagnostics}));
  const outcome=process.env.B_COMPACT_AUTO_CANCEL==='1'?{type:autoEvents.find(e=>e.type==='turn_completed')?.result.type}:
    {type:compactBoundaryCount(autoDisk.entries)===1?'compacted':'failed'};`);
 replaceOnce('  const created = createAgentSessionWithStorage({\n    sessionId,\n    config: sessionConfig(root),',`  const created = createAgentSessionWithStorage({
    sessionId,
    config: {...sessionConfig(root),agentLoop:{preset:'legacy'},maxContextTokens:256,maxOutputTokens:64},`);
}
if(process.env.B_COMPACT_CAPTURE_RESULT==='1')replaceOnce('  const initialState = createInitialAgentSessionState(sessionId);',`  const originalCompact=context.tryAutoCompact.bind(context);
  context.tryAutoCompact=async(input)=>{
    const result=await originalCompact(input);
    console.log('B_COMPACT_CONTEXT_RETURN '+JSON.stringify({pid:process.pid,trigger:input.trigger,type:result.type,tier:result.tier,
      hasResult:result.result!==undefined,messageCount:result.messages?.length,aborted:input.abortSignal?.aborted}));
    return result;
  };
  const initialState = createInitialAgentSessionState(sessionId);`);
if(process.env.B_COMPACT_SAVE_UNKNOWN==='1'||process.env.B_COMPACT_SAVE_CRASH==='1'){
 assert.equal(process.env.B_COMPACT_ADMISSION,'1');
 for(const option of ['B_COMPACT_AUTO','B_COMPACT_CANCEL','B_COMPACT_APPLY_FAILURE'])assert.notEqual(process.env[option],'1');
 if(process.env.B_COMPACT_SAVE_CRASH==='1'){
  assert.notEqual(process.env.B_COMPACT_SAVE_UNKNOWN,'1');assert.notEqual(process.env.B_COMPACT_SAVE_UNKNOWN_ABORT,'1');
 }
 replaceOnce('  const history = seedHistory();',`  const originalReplacement=storage.transcript.recordCompactionReplacement.bind(storage.transcript);
  storage.transcript.recordCompactionReplacement=async(sessionId,turnId,boundary,messages)=>{
    const operationId=process.env.B_COMPACT_SAVE_CRASH==='1'?'b-real-manual-save-crash':'b-real-manual-unknown';
    const receipt=await commitTranscript(storage.transcript,operationId,{boundary,messages},()=>originalReplacement(sessionId,turnId,boundary,messages));
    console.log('B_COMPACT_SAVE_UNKNOWN '+JSON.stringify({pid:process.pid,receipt}));
    if(process.env.B_COMPACT_SAVE_CRASH==='1'){
      writeFileSync(readyPath,JSON.stringify({phase:'saved-before-return',receipt}),'utf8');
      pauseUntilKilled();
    }
    if(process.env.B_COMPACT_SAVE_UNKNOWN_ABORT==='1'){
      cancellation.abort('B_CANCEL_AFTER_CONFIRMED_REPLACEMENT');
      console.log('B_COMPACT_SAVE_UNKNOWN_ABORT '+JSON.stringify({pid:process.pid,aborted:cancellation.signal.aborted,receiptId:receipt.receiptId}));
    }
    throw new CommitResultUnknownError({...receipt,confirmation:'unknown'});
  };
  const history = seedHistory();`);
 replaceOnce('&& outcome.type !== "compacted")','&& outcome.type !== "'+(process.env.B_COMPACT_SAVE_UNKNOWN_ABORT==='1'?'aborted':'failed')+'")');
 replaceOnce('  if (phase === "after-commit") {',`  console.log('B_COMPACT_MANUAL_UNKNOWN_RETURN '+JSON.stringify({pid:process.pid,outcome}));
  if (phase === "after-commit") {`);
}
if(process.env.B_COMPACT_RECOVERY_RETRY_MANUAL==='1')replaceOnce('  try {\n    for await (const _event of resumed.session.submit(',`  try {
    const beforeRetry=await readTranscript(resumed.transcriptPath);
    let failure;
    try{await resumed.handle.compact({turnId:'manual-after-commit',abortSignal:new AbortController().signal});}
    catch(error){failure={code:error.code,message:error.message};}
    if(failure?.code!=='duplicate_turn_start')throw Error('unexpected original manual admission '+JSON.stringify(failure));
    const afterRetry=await readTranscript(resumed.transcriptPath);
    if(JSON.stringify(beforeRetry.entries)!==JSON.stringify(afterRetry.entries))throw Error('original manual retry changed transcript');
    console.log('B_COMPACT_RECOVERY_MANUAL_ADMISSION '+JSON.stringify({pid:process.pid,failure,before:beforeRetry.entries.length,after:afterRetry.entries.length,inFlight:resumed.handle.inFlight,requests:requests.length}));
    for await (const _event of resumed.session.submit(`);
if(process.env.B_COMPACT_RECOVERY_RETRY_AUTO==='1')replaceOnce('  try {\n    for await (const _event of resumed.session.submit(',`  try {
    const beforeRaw=await readFile(resumed.transcriptPath,'utf8'),beforeRequests=requests.length,beforeHttp=realHttpCalls;
    const retryEvents=[];let failure;
    try{for await(const event of resumed.handle.submit({type:'text',text:'Continue with a short response.'},{turnId:'auto-pressure'}))retryEvents.push(event);}
    catch(error){failure={code:error.code,message:error.message};}
    const afterRaw=await readFile(resumed.transcriptPath,'utf8');
    const beforeEntries=beforeRaw.trim().split('\\n').map(line=>JSON.parse(line)),afterEntries=(await readTranscript(resumed.transcriptPath)).entries;
    console.log('B_COMPACT_RECOVERY_AUTO_ADMISSION '+JSON.stringify({pid:process.pid,failure,events:retryEvents,rawUnchanged:beforeRaw===afterRaw,rawPrefixUnchanged:afterRaw.startsWith(beforeRaw),before:beforeEntries.length,after:afterEntries.length,appended:afterEntries.slice(beforeEntries.length),requests:requests.length-beforeRequests,http:realHttpCalls-beforeHttp,inFlight:resumed.handle.inFlight}));
    if(failure?.code!=='duplicate_turn_start'||!afterRaw.startsWith(beforeRaw)||requests.length!==beforeRequests||realHttpCalls!==beforeHttp)throw Error('unexpected original auto retry '+JSON.stringify(failure));
    if(beforeRequests!==0||beforeHttp!==0||resumed.handle.inFlight!==0||retryEvents.length!==1||retryEvents[0].type!=='session_started'||afterEntries.length!==beforeEntries.length+1||afterEntries.at(-1).type!=='session_metadata'||afterEntries.at(-1).turnId!=='auto-pressure')throw Error('original auto retry observation changed');
    for await (const _event of resumed.session.submit(`);
if(process.env.B_COMPACT_GATEWAY==='1'){
 replaceOnce('  const outcome = await created.handle.compact({\n    turnId: `manual-${phase}`,\n    abortSignal: cancellation.signal,\n  });',`  const runId='manual-'+phase;
  const registry=new FileRunRegistry(join(root,'manual-run-registry.json'));
  const runKey={projectKey:root,sessionKey:sessionId,runId};
  await registry.accept({...runKey,requestMaterial:'/compact'});
  let outcome,routerCalls=0;
  const coordinator=new GatewayManualCompactionCoordinator({router:{compact:async(key,options)=>{
    routerCalls++;
    if(key!==sessionId||options.turnId!==runId)throw Error('manual bridge identity changed');
    outcome=await created.handle.compact({turnId:options.turnId,abortSignal:AbortSignal.any([options.abortSignal,cancellation.signal])});
    return outcome;
  }}});
  const gatewayEvents=[];
  for await(const event of coordinator.execute({sessionKey:sessionId,runId})){
    gatewayEvents.push(event);await registry.append({...runKey,event});
  }
  const record=await registry.get(runKey);
  console.log('B_COMPACT_GATEWAY '+JSON.stringify({pid:process.pid,routerCalls,outcome,events:gatewayEvents,record}));
  if(routerCalls!==1||!outcome||gatewayEvents.filter(e=>e.type==='turn_completed').length!==1)throw Error('manual Gateway bridge did not finish');`);
 replaceOnce('  const requests: CanonicalModelRequest[] = [];',`  const requests: CanonicalModelRequest[] = [];
  const registry=new FileRunRegistry(join(root,'manual-run-registry.json'));
  const runKey={projectKey:root,sessionKey:sessionId,runId:'manual-after-commit'};
  const record=await registry.get(runKey),events=await registry.events(runKey);
  console.log('B_COMPACT_GATEWAY_RELOAD '+JSON.stringify({pid:process.pid,record,events}));
  const expected=process.env.B_COMPACT_SAVE_UNKNOWN_ABORT==='1'?'aborted':'completed';
  if(record?.state!==expected||events.length!==3)throw Error('unexpected reloaded manual registry '+JSON.stringify({record,events}));`);
}
if(process.env.B_COMPACT_GATEWAY_ENTRY==='1'){
 replaceOnce('  const outcome = await created.handle.compact({\n    turnId: `manual-${phase}`,\n    abortSignal: cancellation.signal,\n  });',`  const runId='manual-'+phase;
  const registry=new FileRunRegistry(join(root,'manual-entry-registry.json'));
  let factoryCalls=0,routerCalls=0,outcome;
  const router=new SessionRouter({idleSweepIntervalMs:0,createSession:()=>{factoryCalls++;return created.handle;}});
  const published=await router.getOrCreate({projectKey:root,sessionKey:sessionId,channelKey:'web'});
  if(published!==created.handle)throw Error('Router changed handle');
  const originalCompact=router.compact.bind(router);
  router.compact=async(...args)=>{routerCalls++;outcome=await originalCompact(...args);return outcome;};
  const gateway=new InProcessGateway(router,{runRegistry:registry});
  const gatewayEvents=[];
  for await(const event of gateway.submitTurn({projectKey:root,sessionKey:sessionId,channelKey:'web',runId,message:'/compact'}))gatewayEvents.push(event);
  const runKey={projectKey:root,sessionKey:sessionId,runId};
  const record=await gateway.runGet(runKey);let eventError;
  try{await gateway.runEvents(runKey);}catch(error){eventError={code:error.code,message:error.message};}
  console.log('B_COMPACT_GATEWAY_ENTRY '+JSON.stringify({pid:process.pid,factoryCalls,routerCalls,outcome,events:gatewayEvents,record:record??null,eventError}));
  if(factoryCalls!==1||routerCalls!==1||!outcome||record!==undefined||eventError?.code!=='RUN_NOT_FOUND')throw Error('unexpected Gateway manual entry result');`);
 replaceOnce('  const requests: CanonicalModelRequest[] = [];',`  const requests: CanonicalModelRequest[] = [];
  const registry=new FileRunRegistry(join(root,'manual-entry-registry.json'));
  let queryFactoryCalls=0;
  const queryRouter=new SessionRouter({idleSweepIntervalMs:0,createSession:()=>{queryFactoryCalls++;throw Error('query must not allocate session');}});
  try{
    const gateway=new InProcessGateway(queryRouter,{runRegistry:registry});
    const runKey={projectKey:root,sessionKey:sessionId,runId:'manual-after-commit'};
    const record=await gateway.runGet(runKey);let eventError;
    try{await gateway.runEvents(runKey);}catch(error){eventError={code:error.code,message:error.message};}
    console.log('B_COMPACT_GATEWAY_ENTRY_RELOAD '+JSON.stringify({pid:process.pid,record:record??null,eventError}));
    if(record!==undefined||eventError?.code!=='RUN_NOT_FOUND')throw Error('unexpected reloaded Gateway manual record');
    if(process.env.B_COMPACT_GATEWAY_RETRY_ENTRY==='1'){
      const coldEvents=[];
      for await(const event of gateway.submitTurn({...runKey,channelKey:'web',message:'/compact'}))coldEvents.push(event);
      if(queryFactoryCalls!==0||coldEvents.length!==1||coldEvents[0].type!=='error'||coldEvents[0].code!=='session_busy')throw Error('unexpected cold compact retry '+JSON.stringify(coldEvents));
      console.log('B_COMPACT_GATEWAY_RETRY_COLD '+JSON.stringify({pid:process.pid,factoryCalls:queryFactoryCalls,events:coldEvents,record:await gateway.runGet(runKey)??null}));
    }
  }finally{await queryRouter.shutdown();}`);
}
if(process.env.B_COMPACT_GATEWAY_CONTROL==='1'){
 replaceOnce('  try {\n    for await (const _event of resumed.session.submit(\n      { type: "text", text: "Continue after the child process restart." },\n      { turnId: "post-restart", maxTurns: 1 },\n    )) {',`  const controlRouter=new SessionRouter({idleSweepIntervalMs:0,createSession:()=>resumed.handle});
  await controlRouter.getOrCreate({projectKey:root,sessionKey:sessionId,channelKey:'web'});
  const controlGateway=new InProcessGateway(controlRouter,{runRegistry:registry});
  try {
    if(process.env.B_COMPACT_GATEWAY_RETRY_ENTRY==='1'){
      const beforeRetry=await readTranscript(resumed.transcriptPath),retryEvents=[];
      const manualKey={projectKey:root,sessionKey:sessionId,runId:'manual-after-commit'};
      for await(const event of controlGateway.submitTurn({...manualKey,channelKey:'web',message:'/compact'}))retryEvents.push(event);
      const afterRetry=await readTranscript(resumed.transcriptPath);
      if(JSON.stringify(beforeRetry.entries)!==JSON.stringify(afterRetry.entries)||requests.length!==0||retryEvents.length!==1||retryEvents[0].type!=='error'||retryEvents[0].code!=='manual_compaction_failed'||!retryEvents[0].message.includes('already started'))throw Error('unexpected loaded compact retry '+JSON.stringify({retryEvents,requests:requests.length}));
      const record=await controlGateway.runGet(manualKey);
      console.log('B_COMPACT_GATEWAY_RETRY_LOADED '+JSON.stringify({pid:process.pid,before:beforeRetry.entries.length,after:afterRetry.entries.length,requests:requests.length,inFlight:resumed.handle.inFlight,events:retryEvents,record:record??null}));
      if(record!==undefined)throw Error('loaded compact retry allocated run record');
    }
    for await (const _event of controlGateway.submitTurn({projectKey:root,sessionKey:sessionId,channelKey:'web',runId:'post-restart',message:'Continue after the child process restart.'})) {`);
 replaceOnce('    await resumed.handle.dispose();',`    await controlRouter.shutdown();`);
 replaceOnce('  const transcript = await readTranscript(resumed.transcriptPath);',`  const controlKey={projectKey:root,sessionKey:sessionId,runId:'post-restart'};
  const controlRecord=await controlGateway.runGet(controlKey),controlEvents=await controlGateway.runEvents(controlKey);
  const missingManual=await controlGateway.runGet({...controlKey,runId:'manual-after-commit'});
  console.log('B_COMPACT_GATEWAY_CONTROL '+JSON.stringify({pid:process.pid,record:controlRecord,events:controlEvents,manualRecord:missingManual??null}));
  if(controlRecord?.state!=='completed'||!controlEvents.events.some(e=>e.event.type==='turn_completed')||missingManual!==undefined)throw Error('ordinary Gateway registry control failed');
  const transcript = await readTranscript(resumed.transcriptPath);`);
}
if(process.env.B_COMPACT_GATEWAY_WS==='1'){
 replaceOnce('  const gateway=new InProcessGateway(router,{runRegistry:registry});',
  `  const wsEntry=await openGatewayWs(new InProcessGateway(router,{runRegistry:registry}),'original');
  const gateway=wsEntry.remote;`);
 replaceOnce("  if(factoryCalls!==1||routerCalls!==1||!outcome||record!==undefined||eventError?.code!=='RUN_NOT_FOUND')throw Error('unexpected Gateway manual entry result');",
  `  if(factoryCalls!==1||routerCalls!==1||!outcome||record!==undefined||eventError?.code!=='RUN_NOT_FOUND')throw Error('unexpected Gateway manual entry result');
  await wsEntry.close();`);
 replaceOnce('  try{\n    const gateway=new InProcessGateway(queryRouter,{runRegistry:registry});',
  `  const wsQuery=await openGatewayWs(new InProcessGateway(queryRouter,{runRegistry:registry}),'cold-recovery');
  try{
    const gateway=wsQuery.remote;`);
 replaceOnce('  }finally{await queryRouter.shutdown();}',
  '  }finally{await wsQuery.close();await queryRouter.shutdown();}');
 replaceOnce('  const controlGateway=new InProcessGateway(controlRouter,{runRegistry:registry});',
  `  const wsControl=await openGatewayWs(new InProcessGateway(controlRouter,{runRegistry:registry}),'loaded-recovery');
  const controlGateway=wsControl.remote;`);
 replaceOnce("  if(controlRecord?.state!=='completed'||!controlEvents.events.some(e=>e.event.type==='turn_completed')||missingManual!==undefined)throw Error('ordinary Gateway registry control failed');",
  `  if(controlRecord?.state!=='completed'||!controlEvents.events.some(e=>e.event.type==='turn_completed')||missingManual!==undefined)throw Error('ordinary Gateway registry control failed');
  await wsControl.close();`);
}
if(process.env.B_COMPACT_GATEWAY_REPLACE==='1'){
 replaceOnce('  let factoryCalls=0,routerCalls=0,outcome;','  let factoryCalls=0,routerCalls=0,outcome,recreated,replacementStorage,recreateCalls=0,replacementPromise,replacementDone=false;');
 replaceOnce('  const router=new SessionRouter({idleSweepIntervalMs:0,createSession:()=>{factoryCalls++;return created.handle;}});',
  `  const router=new SessionRouter({idleSweepIntervalMs:0,createSession:()=>{factoryCalls++;return created.handle;},recreateSession:async(_context,previous)=>{
    if(previous!==created.session)throw Error('replacement previous identity changed');
    recreateCalls++;
    replacementStorage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId});
    recreated=await resumeAgentSession({sessionId,storage:replacementStorage,config:sessionConfig(root),collectFileArtifacts:false,dependencies:sessionDependencies(new DefaultContextRuntime())});
    const atCreate=await readTranscript(storage.transcriptPath);
    console.log('B_COMPACT_ROUTER_REPLACEMENT_CREATED '+JSON.stringify({pid:process.pid,recreateCalls,oldState:created.handle.state,newState:recreated.handle.state,history:recreated.handle.snapshot().messages.length,entries:atCreate.entries.length,oldTerminals:atCreate.entries.filter(e=>e.type==='turn_result'&&e.turnId==='manual-after-commit').length,diagnostics:recreated.diagnostics}));
    return recreated.handle;
  }});`);
 replaceOnce("    console.log('B_COMPACT_ADMISSION '+JSON.stringify({pid:process.pid,handleCompact,sessionCompact,submit,inFlight:created.handle.inFlight}));",
  `    console.log('B_COMPACT_ADMISSION '+JSON.stringify({pid:process.pid,handleCompact,sessionCompact,submit,inFlight:created.handle.inFlight}));
    if(!router.markSessionDirty(sessionId,'b-real-summary-replacement'))throw Error('missing dirty session');
    replacementPromise=router.getOrCreate({projectKey:root,sessionKey:sessionId,channelKey:'web'}).then(async handle=>{
      const atReturn=await readTranscript(storage.transcriptPath);
      if(handle!==recreated.handle||created.handle.state!=='disposed'||atReturn.entries.filter(e=>e.type==='turn_result'&&e.turnId==='manual-after-commit'&&e.result.type==='aborted').length!==1)throw Error('replacement returned before old maintenance terminal');
      replacementDone=true;
      console.log('B_COMPACT_ROUTER_REPLACEMENT_RESOLVED '+JSON.stringify({pid:process.pid,oldState:created.handle.state,newState:handle.state,entries:atReturn.entries.length,history:handle.snapshot().messages.length,writer:replacementStorage.events.snapshotState(),diskTail:atReturn.entries.slice(-1).map(e=>({sequence:e.sequence,entryId:e.entryId})),diagnostics:atReturn.diagnostics}));
      return handle;
    });
    const replacementDeadline=Date.now()+10000;
    while(created.handle.state==='active'&&Date.now()<replacementDeadline)await new Promise(resolve=>setTimeout(resolve,10));
    if(replacementDone||created.handle.state!=='draining'||recreateCalls!==1)throw Error('replacement did not wait for maintenance');
    console.log('B_COMPACT_ROUTER_REPLACEMENT_WAITING '+JSON.stringify({pid:process.pid,replacementDone,oldState:created.handle.state,newState:recreated.handle.state,recreateCalls}));`);
 replaceOnce('  const runKey={projectKey:root,sessionKey:sessionId,runId};\n  const record=await gateway.runGet(runKey);let eventError;',
  `  await replacementPromise;
  if(!replacementDone||recreated.handle===created.handle||recreated.handle.state!=='active')throw Error('invalid replacement');
  await router.shutdown();
  if(recreated.handle.state!=='disposed')throw Error('replacement not released');
  console.log('B_COMPACT_ROUTER_REPLACEMENT_CLEANUP '+JSON.stringify({pid:process.pid,oldState:created.handle.state,newState:recreated.handle.state}));
  const runKey={projectKey:root,sessionKey:sessionId,runId};
  const record=await gateway.runGet(runKey);let eventError;`);
 replaceOnce('&& outcome.type !== "compacted")','&& outcome.type !== "aborted")');
}
if(process.env.B_COMPACT_GATEWAY_PROJECT_RECREATE==='1'){
 replaceOnce('    replacementStorage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId});\n    recreated=await resumeAgentSession({sessionId,storage:replacementStorage,config:sessionConfig(root),collectFileArtifacts:false,dependencies:sessionDependencies(new DefaultContextRuntime())});',
 `    let preparedReleases=0;
    const factory=new ProjectSessionFactory({
      createStorage:()=>{replacementStorage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId});return replacementStorage;},
      getSdkSessionConfig:()=>undefined,shouldCollectFileArtifacts:()=>false,now:()=>new Date(),
    });
    factory.prepare=async()=>({runtime:{},agentConfig:sessionConfig(root),
      baseDependencies:sessionDependencies(new DefaultContextRuntime()),extendDependencies:async()=>({}),
      configureContinuableSubagents:()=>()=>{},resources:{release:async()=>{preparedReleases++;}},
    });
    const handle=await factory.recreateSession(_context,previous);
    recreated={handle,session:handle.session,diagnostics:[]};
    console.log('B_COMPACT_PROJECT_RECREATE '+JSON.stringify({pid:process.pid,preparedReleases,writer:replacementStorage.events.snapshotState(),state:handle.snapshot().status}));`);
}
if(process.env.B_COMPACT_GATEWAY_PROJECT_WRITE==='1'){
 replaceOnce('  await router.shutdown();\n  if(recreated.handle.state!==\'disposed\')throw Error(\'replacement not released\');',
 `  const beforeReplacementWrite=(await readFile(storage.transcriptPath,'utf8')).trim().split('\\n').map(line=>JSON.parse(line));
  const replacementEvents=[];let replacementError;
  try{for await(const event of recreated.handle.submit({type:'text',text:'Reply only B_REPLACEMENT_WRITE_OK.'},{turnId:'replacement-write'}))replacementEvents.push(event);}catch(error){replacementError={name:error.name,message:error.message};}
  const replacementDisk=await readTranscript(storage.transcriptPath);
  const rawReplacementWrite=(await readFile(storage.transcriptPath,'utf8')).trim().split('\\n').map(line=>JSON.parse(line));
  if(JSON.stringify(rawReplacementWrite.slice(0,beforeReplacementWrite.length))!==JSON.stringify(beforeReplacementWrite))throw Error('old entries changed during replacement write');
  console.log('B_COMPACT_PROJECT_WRITE '+JSON.stringify({pid:process.pid,error:replacementError,writer:replacementStorage.events.snapshotState(),
    entries:replacementDisk.entries.length,diagnostics:replacementDisk.diagnostics,oldEntriesUnchanged:beforeReplacementWrite.length,
    rawOrder:rawReplacementWrite.map(e=>({type:e.type,sequence:e.sequence,entryId:e.entryId,parentEntryId:e.parentEntryId,turnId:e.turnId,receiptId:e.runtimeCommit?.receiptId})),
    terminals:replacementEvents.filter(e=>e.type==='turn_completed'),facts:replacementDisk.entries.map(e=>({type:e.type,sequence:e.sequence,entryId:e.entryId,parentEntryId:e.parentEntryId,turnId:e.turnId}))}));
  await router.shutdown();
  if(recreated.handle.state!=='disposed')throw Error('replacement not released');`);
}
if(process.env.B_COMPACT_GATEWAY_SHUTDOWN==='1'){
 replaceOnce('  let factoryCalls=0,routerCalls=0,outcome;','  let factoryCalls=0,routerCalls=0,outcome,shutdownPromise,shutdownDone=false;');
 replaceOnce("    console.log('B_COMPACT_ADMISSION '+JSON.stringify({pid:process.pid,handleCompact,sessionCompact,submit,inFlight:created.handle.inFlight}));",
  `    console.log('B_COMPACT_ADMISSION '+JSON.stringify({pid:process.pid,handleCompact,sessionCompact,submit,inFlight:created.handle.inFlight}));
    shutdownPromise=router.shutdown().then(async()=>{
      shutdownDone=true;
      const atReturn=await readTranscript(storage.transcriptPath);
      const terminal=atReturn.entries.filter(e=>e.type==='turn_result'&&e.turnId==='manual-after-commit');
      if(created.handle.state!=='disposed'||terminal.length!==1||terminal[0].result.type!=='aborted')throw Error('shutdown returned before durable maintenance terminal');
      console.log('B_COMPACT_ROUTER_SHUTDOWN_RESOLVED '+JSON.stringify({pid:process.pid,handleState:created.handle.state,entries:atReturn.entries.length,terminal:terminal.map(e=>({type:e.result.type,sequence:e.sequence,receiptId:e.runtimeCommit?.receiptId})),diagnostics:atReturn.diagnostics}));
    });
    let allocation,followup;
    try{await router.getOrCreate({projectKey:root,sessionKey:'shutdown-new-session',channelKey:'web'});}catch(error){allocation=error.message;}
    try{await created.handle.followup({type:'text',text:'blocked shutdown'},{turnId:'shutdown-blocked'});}catch(error){followup=error.message;}
    if(shutdownDone||!allocation?.includes('shut down')||!followup?.includes('draining')||router.sessionCount()!==0)throw Error('shutdown cutoff failed '+JSON.stringify({shutdownDone,allocation,followup,state:created.handle.state}));
    console.log('B_COMPACT_ROUTER_SHUTDOWN_STARTED '+JSON.stringify({pid:process.pid,shutdownDone,allocation,followup,handleState:created.handle.state,sessions:router.sessionCount(),factoryCalls}));`);
 replaceOnce('  const runKey={projectKey:root,sessionKey:sessionId,runId};\n  const record=await gateway.runGet(runKey);let eventError;',
  `  await shutdownPromise;
  const shutdownDisk=await readTranscript(storage.transcriptPath);
  if(!shutdownDone||created.handle.state!=='disposed'||created.handle.inFlight||created.handle.pendingTurns().length)throw Error('shutdown not drained');
  console.log('B_COMPACT_ROUTER_SHUTDOWN_DONE '+JSON.stringify({pid:process.pid,shutdownDone,handleState:created.handle.state,sessions:router.sessionCount(),inFlight:created.handle.inFlight,pending:created.handle.pendingTurns().length,entries:shutdownDisk.entries.length,diagnostics:shutdownDisk.diagnostics}));
  const runKey={projectKey:root,sessionKey:sessionId,runId};
  const record=await gateway.runGet(runKey);let eventError;`);
 replaceOnce('&& outcome.type !== "compacted")','&& outcome.type !== "aborted")');
}
if(process.env.B_COMPACT_GATEWAY_WS_DROP==='1'||process.env.B_COMPACT_GATEWAY_WS_LOSE_RESULT==='1'){
 if(process.env.B_COMPACT_GATEWAY_WS_DROP==='1')replaceOnce("    console.log('B_COMPACT_ADMISSION '+JSON.stringify({pid:process.pid,handleCompact,sessionCompact,submit,inFlight:created.handle.inFlight}));",
  `    console.log('B_COMPACT_ADMISSION '+JSON.stringify({pid:process.pid,handleCompact,sessionCompact,submit,inFlight:created.handle.inFlight}));
    await wsEntry.drop();`);
 replaceOnce("  const gatewayEvents=[];\n  for await(const event of gateway.submitTurn({projectKey:root,sessionKey:sessionId,channelKey:'web',runId,message:'/compact'}))gatewayEvents.push(event);",
  `  const gatewayEvents=[];let disconnected;
  try{for await(const event of gateway.submitTurn({projectKey:root,sessionKey:sessionId,channelKey:'web',runId,message:'/compact'}))gatewayEvents.push(event);}
  catch(error){disconnected=error.message;}
  if(!disconnected?.includes('WebSocket closed'))throw Error('original client did not observe disconnect');
  const deadline=Date.now()+30000;while(!outcome&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,10));
  const expectedOutcome=process.env.B_COMPACT_GATEWAY_WS_LOSE_RESULT==='1'?'compacted':'aborted';
  if(outcome?.type!==expectedOutcome)throw Error('disconnect did not settle original maintenance '+JSON.stringify(outcome));
  await wsEntry.close();
  const wsReconnected=await openGatewayWs(new InProcessGateway(router,{runRegistry:registry}),'original-reconnected');
  const beforeRetry=await readTranscript(storage.transcriptPath),retryEvents=[];
  for await(const event of wsReconnected.remote.submitTurn({projectKey:root,sessionKey:sessionId,channelKey:'web',runId,message:'/compact'}))retryEvents.push(event);
  const afterRetry=await readTranscript(storage.transcriptPath);
  if(JSON.stringify(beforeRetry.entries)!==JSON.stringify(afterRetry.entries)||retryEvents.length!==1||retryEvents[0].code!=='manual_compaction_failed')throw Error('unexpected reconnect retry');
  console.log('B_COMPACT_GATEWAY_WS_DROP_RETURN '+JSON.stringify({pid:process.pid,disconnected,outcome,clientEvents:gatewayEvents,retryEvents,before:beforeRetry.entries.length,after:afterRetry.entries.length,inFlight:created.handle.inFlight}));
  const gateway=wsReconnected.remote;`);
 replaceOnce('  const gateway=wsEntry.remote;', '  const originalGateway=wsEntry.remote;');
 replaceOnce("try{for await(const event of gateway.submitTurn({projectKey:root,sessionKey:sessionId,channelKey:'web',runId,message:'/compact'}))gatewayEvents.push(event);}",
  "try{for await(const event of originalGateway.submitTurn({projectKey:root,sessionKey:sessionId,channelKey:'web',runId,message:'/compact'}))gatewayEvents.push(event);}");
 replaceOnce("  await wsEntry.close();\n  if (phase === \"summary-failure\"", "  await wsReconnected.close();\n  if (phase === \"summary-failure\"");
 if(process.env.B_COMPACT_GATEWAY_WS_DROP==='1')replaceOnce('&& outcome.type !== "compacted")','&& outcome.type !== "aborted")');
 replaceOnce("if(factoryCalls!==1||routerCalls!==1||!outcome||record!==undefined||eventError?.code!=='RUN_NOT_FOUND')", "if(factoryCalls!==1||routerCalls!==2||!outcome||record!==undefined||eventError?.code!=='RUN_NOT_FOUND')");
}
const prelude=`
import {readFile} from 'node:fs/promises';
import {parseModelConfig} from '${src}model/config/parseModelConfig.ts';
import {streamModel} from '${src}model/streaming/streamModel.ts';
import {commitTranscript,CommitResultUnknownError} from '${src}agent/runtime/context/CommitReceipt.ts';
import {GatewayManualCompactionCoordinator} from '${src}gateway/client/GatewayManualCompactionCoordinator.ts';
import {FileRunRegistry} from '${src}gateway/run/RunRegistry.ts';
import {InProcessGateway} from '${src}gateway/client/InProcessGateway.ts';
import {SessionRouter} from '${src}gateway/SessionRouter.ts';
import {ProjectSessionFactory} from '${src}cli/ProjectSessionFactory.ts';
import {WebSocketServer} from 'ws';
import {once} from 'node:events';
import {GatewayWsConnection} from '${src}gateway/server/GatewayWsConnection.ts';
import {GatewayWsClient} from '${src}gateway/client/GatewayWsClient.ts';
import {RemoteGateway} from '${src}gateway/client/RemoteGateway.ts';
async function openGatewayWs(gateway,label){
 const server=new WebSocketServer({host:'127.0.0.1',port:0}),frames=[];
 await once(server,'listening');
 let socket,socketClosed,wasDropped=false;
 server.on('connection',ws=>{
  socket=ws;socketClosed=once(ws,'close');
  new GatewayWsConnection({
   onMessage:handler=>ws.on('message',data=>handler(String(data))),onClose:handler=>ws.on('close',handler),
   sendText:text=>{const frame=JSON.parse(text);
    if(process.env.B_COMPACT_GATEWAY_WS_LOSE_RESULT==='1'&&label==='original'&&frame.type==='event'&&!wasDropped){
     wasDropped=true;ws.terminate();console.log('B_COMPACT_GATEWAY_WS_RESULT_LOST '+JSON.stringify({pid:process.pid,label,event:frame.event.type,readyState:ws.readyState}));
    }
    if(frame.type==='event')frames.push({id:frame.id,seq:frame.seq,final:frame.final,type:frame.event.type,code:frame.event.code,finishReason:frame.event.finishReason,sent:ws.readyState===1});if(ws.readyState===1)ws.send(text);},
   close:(code,reason)=>ws.close(code,reason),
  },{gateway,token:'b-loopback-probe',serverVersion:'b-audit'});
 });
 const client=new GatewayWsClient({url:'ws://127.0.0.1:'+server.address().port,token:'b-loopback-probe',clientName:'cli'});
 const hello=await client.connect();
 if(!hello.interactionBinding||!hello.serverInfo.capabilities.includes('run_get'))throw Error('WebSocket handshake lacks run query/binding');
 console.log('B_COMPACT_GATEWAY_WS_HELLO '+JSON.stringify({pid:process.pid,label,protocolVersion:hello.protocolVersion,sessionCount:hello.serverInfo.sessionCount,binding:hello.interactionBinding}));
 return {remote:new RemoteGateway(client),async drop(){
  wasDropped=true;client.close();await socketClosed;
  console.log('B_COMPACT_GATEWAY_WS_DROPPED '+JSON.stringify({pid:process.pid,label,frames,closed:true}));
 },async close(){
  client.close();await socketClosed;
  await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  if(frames.filter(f=>f.final).length!==new Set(frames.map(f=>f.id)).size)throw Error('WebSocket missing terminal frame');
  console.log('B_COMPACT_GATEWAY_WS_CLOSED '+JSON.stringify({pid:process.pid,label,frames,closed:true,wasDropped}));
 }};
}
process.argv=['node','memory-worker',process.env.B_COMPACT_MODE,process.env.B_COMPACT_ROOT];
const liveConfig=parseModelConfig({providers:{test:{protocol:'openai',url:process.env.B_COMPACT_URL,apiKey:'not-used',
 timeoutMs:45000,retry:{requestMaxRetries:0,streamMaxRetries:0},extraBody:{chat_template_kwargs:{enable_thinking:false}},
 models:{'Qwen3.5-27B':{capabilities:{supportsStreaming:true}}}}}});
let summaryAdmissionProbe;
let realHttpCalls=0;
let maintenanceQueued=[],maintenanceAdmissions=0,maintenanceDispose,maintenanceDisposed=false;
async function* realStream(request,signal,kind){
 const stable={...request,model:'Qwen3.5-27B',maxOutputTokens:kind==='summary'?512:128};
 if(stable.tools?.length===0)delete stable.tools;
 let text='';let calls=0;let ended=false;
 for await(const event of streamModel(stable,liveConfig,{signal:kind==='summary'&&process.env.B_COMPACT_IGNORE_CANCEL==='1'?undefined:signal,fetch:async(url,init)=>{
  calls++;realHttpCalls++;const body=JSON.parse(init.body);
  console.log('B_COMPACT_HTTP '+JSON.stringify({pid:process.pid,kind,model:body.model,roles:body.messages.map(m=>m.role)}));
  if(kind==='recovery'&&(process.env.B_COMPACT_APPLY_FAILURE==='1'||process.env.B_COMPACT_SAVE_UNKNOWN==='1'||process.env.B_COMPACT_SAVE_CRASH==='1'||process.env.B_COMPACT_GATEWAY_HEALTHY==='1'||process.env.B_COMPACT_RECOVERY_RETRY_AUTO==='1'))console.log('B_COMPACT_HTTP_MESSAGES '+JSON.stringify({messages:body.messages}));
  return fetch(url,init);
 }})){
  if(event.type==='text_delta'){
   if(kind==='summary'&&summaryAdmissionProbe){const probe=summaryAdmissionProbe;summaryAdmissionProbe=undefined;await probe();}
   text+=event.text;
  }
  if(event.type==='error')throw new Error('live model error '+JSON.stringify(event.error));
  if(event.type==='message_end')ended=true;
  yield event;
 }
 if(!ended||!text)throw new Error('real model did not complete text');
 console.log('B_COMPACT_MODEL '+JSON.stringify({pid:process.pid,kind,calls,text}));
}
`;
worker=ts.transpileModule(prelude+worker,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const applyFactory=join(root,'apply-failure-factory.mjs');
if(process.env.B_COMPACT_APPLY_FAILURE==='1')await writeFile(applyFactory,`
import {writeFileSync} from 'node:fs';
import {ContextStore} from '${src}agent/runtime/context/ContextStore.ts';
import {createSidecarExecution} from '${src}cli/pilotdeck-agent-loop-default-factory.ts';
const originalApply=ContextStore.prototype.apply;
ContextStore.prototype.apply=function(operation,...args){
 if(operation.type==='compact'){
  ContextStore.prototype.apply=originalApply;
  writeFileSync(process.env.B_COMPACT_ROOT+'/apply-failure.json',JSON.stringify({pid:process.pid,receiptId:operation.commitReceiptId,before:this.snapshot(),candidate:operation.messages}));
  throw Error('B_REAL_COMPACT_APPLY_FAILURE');
 }
 return originalApply.call(this,operation,...args);
};
export default createSidecarExecution;
`);
function start(mode,scenario,url){
 const child=spawn(process.execPath,['--import','tsx','--input-type=module'],{
  env:{...process.env,B_COMPACT_MODE:mode,B_COMPACT_ROOT:root,B_COMPACT_URL:url,PILOTDECK_COMPACTION_RECOVERY_SCENARIO:scenario,
   ...(process.env.B_COMPACT_APPLY_FAILURE==='1'?{PILOTDECK_AGENT_LOOP_FACTORY:mode==='recover'?'':applyFactory}:{})},
  stdio:['pipe','pipe','pipe']});
 const record={child,out:'',err:'',done:undefined};
 record.exit=new Promise((r,j)=>{child.once('error',j);child.once('exit',(code,signal)=>{record.done={code,signal};r(record.done);});});
 child.stdout.on('data',d=>{record.out+=d;});child.stderr.on('data',d=>{record.err+=d;});
 children.push(record);child.stdin.end(worker);return record;
}
async function stop(record){if(!record||record.done)return;record.child.kill('SIGKILL');await record.exit;}
async function waitReady(record,path){
 const end=Date.now()+60000;
 while(Date.now()<end){
  if(record.done)throw Error('worker exited '+JSON.stringify(record.done)+' '+record.err+' '+record.out);
  try{return JSON.parse(await readFile(path,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
  await new Promise(r=>setTimeout(r,25));
 }throw Error('ready deadline '+record.err+' '+record.out);
}
function pathFor(scenario){return createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,
 sessionId:'native-compaction-process-'+scenario}).transcriptPath;}
function boundaries(entries){return entries.filter(e=>e.type==='control_boundary'&&e.boundary.kind==='compact'&&e.boundary.subtype==='compact_boundary');}
try{
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn('ssh',['-o','BatchMode=yes','-o','ExitOnForwardFailure=yes','-o','ConnectTimeout=10','-N','-L',
  `127.0.0.1:${port}:127.0.0.1:8000`,'jinan40'],{stdio:['ignore','ignore','pipe']});
 ssh={child,err:'',done:undefined};ssh.exit=new Promise((r,j)=>{child.once('error',j);child.once('exit',(code,signal)=>{ssh.done={code,signal};r(ssh.done);});});
 child.stderr.on('data',d=>{ssh.err+=d;});const url=`http://127.0.0.1:${port}/v1`;
 let live=false;
 for(let n=0;n<50;n++){try{const r=await fetch(url+'/models',{signal:AbortSignal.timeout(2000)});if(r.ok){live=true;break;}}catch{}
  if(ssh.done)throw Error(ssh.err);await new Promise(r=>setTimeout(r,100));}
 assert.ok(live);
 for(const scenario of process.env.B_COMPACT_AUTO_CANCEL==='1'?['auto-cancel']:process.env.B_COMPACT_CANCEL==='1'?['cancel']:process.env.B_COMPACT_ADMISSION==='1'?['after']:['before','after']){
  const cancelled=scenario.endsWith('cancel');
  const phase=cancelled?'summary-cancel':scenario==='before'?'before-commit':'after-commit';
  const compact=start(phase,scenario,url);
  try{
   let killed,cancelReport;
   if(cancelled){
    const timer=setTimeout(()=>compact.child.kill('SIGKILL'),60000);
    let exit;try{exit=await compact.exit;}finally{clearTimeout(timer);}
    if(scenario==='auto-cancel'&&process.env.B_COMPACT_OBSERVE_AUTO_CANCEL==='1'&&exit.code!==0){
     console.log('B_AUTO_CANCEL_CHILD_EXIT '+JSON.stringify({pid:compact.child.pid,exit,output:compact.out,error:compact.err}));
     const disk=await readTranscript(pathFor(scenario));
     const beforeRaw=await readFile(pathFor(scenario),'utf8');
     const recovery=start('recover',scenario,url),recoveryTimer=setTimeout(()=>recovery.child.kill('SIGKILL'),60000);
     let recoveryExit;try{recoveryExit=await recovery.exit;}finally{clearTimeout(recoveryTimer);}
     let report;try{report=JSON.parse(await readFile(join(root,`${scenario}.recover.report.json`),'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
     const after=await readTranscript(pathFor(scenario));
     console.log('B_AUTO_CANCEL_FAILURE_OBSERVED '+JSON.stringify({parentPid:process.pid,compactionPid:compact.child.pid,exit,
      entries:disk.entries.length,diagnostics:disk.diagnostics,boundaries:boundaries(disk.entries).length,
      facts:disk.entries.filter(e=>e.type.startsWith('compaction')||e.type.startsWith('agent_loop_operation_')||e.type==='turn_result'||e.type==='turn_started'),
      workerOutput:compact.out,workerError:compact.err,recoveryPid:recovery.child.pid,recoveryExit,report,
      recoveryOutput:recovery.out,recoveryError:recovery.err,afterEntries:after.entries.length,afterDiagnostics:after.diagnostics}));
     assert.equal(exit.code,1);assert.ok(compact.err.includes('turn_has_pending_compaction'));assert.deepEqual(disk.diagnostics,[]);
     if(process.env.B_COMPACT_RECOVERY_RETRY_AUTO==='1'){
      assert.equal(recoveryExit.code,0,recovery.err+' '+recovery.out);assert.ok(report);
      assert.deepEqual(report.diagnostics,[]);assert.deepEqual(after.diagnostics,[]);
      assert.ok(recovery.out.includes('B_COMPACT_RECOVERY_AUTO_ADMISSION '));
      assert.ok((await readFile(pathFor(scenario),'utf8')).startsWith(beforeRaw));
      assert.deepEqual(after.entries.slice(0,disk.entries.length),disk.entries);
      const starts=after.entries.filter(e=>e.type==='compaction_started'&&e.turnId==='auto-pressure');assert.equal(starts.length,1);
      const compactionTerminals=after.entries.filter(e=>['compaction_completed','compaction_failed'].includes(e.type)&&e.operationId===starts[0].operationId);
      assert.equal(compactionTerminals.length,0);assert.equal(boundaries(after.entries).length,0);
      assert.equal(after.entries.filter(e=>e.type==='turn_result'&&e.turnId==='auto-pressure').length,0);
      const oldCancelled=disk.entries.filter(e=>e.type==='agent_loop_operation_terminal'&&e.outcome==='cancelled');assert.equal(oldCancelled.length,1);
      const newResults=after.entries.filter(e=>e.type==='turn_result'&&e.turnId==='post-restart');assert.equal(newResults.length,1);assert.equal(newResults[0].result.type,'success');
      const expected=disk.entries.flatMap(e=>e.type==='accepted_input'?e.messages:['assistant_message','durable_message','tool_result_message'].includes(e.type)?[e.message]:[]);
      assert.equal(report.requests.length,1);assert.deepEqual(report.requests[0],[...expected,{role:'user',content:[{type:'text',text:'Continue after the child process restart.'}]}]);
      const http=JSON.parse(recovery.out.split('\n').find(line=>line.startsWith('B_COMPACT_HTTP_MESSAGES ')).slice('B_COMPACT_HTTP_MESSAGES '.length));
      assert.deepEqual(http.messages.filter(m=>m.role!=='system'),report.requests[0].map(m=>({role:m.role,content:m.content.map(b=>{assert.equal(b.type,'text');return b.text;}).join('')})));
      console.log('B_COMPACT_RECOVERY_AUTO_PENDING '+JSON.stringify({pid:process.pid,recoveryPid:recovery.child.pid,before:disk.entries.length,after:after.entries.length,rawPrefixUnchanged:true,operationId:starts[0].operationId,starts:starts.length,compactionTerminals:compactionTerminals.length,oldTurnResults:0,boundaries:0,oldCancelled,newResults,requestMessages:report.requests[0].length,httpMessages:http.messages.length,exactTextProjection:true}));
     }
     continue;
    }
    assert.equal(exit.code,0,compact.err+' '+compact.out);
    cancelReport=JSON.parse(await readFile(join(root,`${scenario}.${phase}.report.json`),'utf8'));
    assert.equal(cancelReport.outcome,'aborted');assert.equal(cancelReport.compactBoundaries,0);
    assert.ok(compact.out.includes(scenario==='auto-cancel'?'B_COMPACT_AUTO_CANCEL ':'B_COMPACT_CANCEL '));
   }else{
    await waitReady(compact,join(root,`${scenario}.${phase}.ready.json`));
    compact.child.kill('SIGKILL');killed=await compact.exit;assert.equal(killed.signal,'SIGKILL');
   }
   const disk=await readTranscript(pathFor(scenario));
   if(process.env.B_COMPACT_GATEWAY_PROJECT_WRITE==='1'){
    const recovery=start('recover',scenario,url),timer=setTimeout(()=>recovery.child.kill('SIGKILL'),60000);
    let recoveryExit;try{recoveryExit=await recovery.exit;}finally{clearTimeout(timer);}
    console.log('B_COMPACT_PROJECT_WRITE_OBSERVED '+JSON.stringify({parentPid:process.pid,workerPid:compact.child.pid,killed,
      entries:disk.entries.length,diagnostics:disk.diagnostics,workerOutput:compact.out,workerError:compact.err,
      recoveryPid:recovery.child.pid,recoveryExit,recoveryOutput:recovery.out,recoveryError:recovery.err}));
    const write=JSON.parse(compact.out.split('\n').find(line=>line.startsWith('B_COMPACT_PROJECT_WRITE ')).slice('B_COMPACT_PROJECT_WRITE '.length));
    assert.equal(write.error,undefined);assert.equal(write.oldEntriesUnchanged,21);
    assert.equal(write.terminals.length,1);assert.equal(write.terminals[0].result.type,'success');
    assert.deepEqual(write.rawOrder.slice(18,23).map(e=>({sequence:e.sequence,type:e.type,turnId:e.turnId})),[
      {sequence:19,type:'compaction_started',turnId:'manual-after-commit'},
      {sequence:20,type:'compaction_failed',turnId:'manual-after-commit'},
      {sequence:21,type:'turn_result',turnId:'manual-after-commit'},
      {sequence:20,type:'turn_started',turnId:'replacement-write'},
      {sequence:21,type:'accepted_input',turnId:'replacement-write'},
    ]);
    assert.equal(recoveryExit.code,1);assert.match(recovery.err,/sequence_not_increasing/);
    continue;
   }
   assert.deepEqual(disk.diagnostics,[]);
   const saved=boundaries(disk.entries);assert.equal(saved.length,scenario==='after'&&process.env.B_COMPACT_GATEWAY_WS_DROP!=='1'&&process.env.B_COMPACT_GATEWAY_SHUTDOWN!=='1'&&process.env.B_COMPACT_GATEWAY_REPLACE!=='1'?1:0);
   if(process.env.B_COMPACT_GATEWAY_SHUTDOWN==='1'||process.env.B_COMPACT_GATEWAY_REPLACE==='1'){
    const gateway=JSON.parse(compact.out.split('\n').find(line=>line.startsWith('B_COMPACT_GATEWAY_ENTRY ')).slice('B_COMPACT_GATEWAY_ENTRY '.length));
    assert.equal(gateway.outcome.type,'aborted');assert.equal(gateway.events.find(e=>e.type==='turn_completed')?.finishReason,'aborted_streaming');
    if(process.env.B_COMPACT_GATEWAY_REPLACE==='1')assert.ok(compact.out.includes('B_COMPACT_ROUTER_REPLACEMENT_RESOLVED '));
    else{assert.ok(compact.out.includes('B_COMPACT_ROUTER_SHUTDOWN_DONE '));assert.ok(compact.out.includes('B_COMPACT_ROUTER_SHUTDOWN_RESOLVED '));}
    assert.equal(saved.length,0);
    const starts=disk.entries.filter(e=>e.type==='compaction_started');assert.equal(starts.length,1);
    assert.equal(disk.entries.filter(e=>e.type==='compaction_failed'&&e.operationId===starts[0].operationId).length,1);
    assert.equal(disk.entries.filter(e=>e.type==='turn_result'&&e.turnId==='manual-after-commit'&&e.result.type==='aborted').length,1);
    console.log('B_COMPACT_ROUTER_SHUTDOWN_DISK '+JSON.stringify({pid:process.pid,workerPid:compact.child.pid,entries:disk.entries.length,facts:disk.entries.filter(e=>e.type.startsWith('compaction')||e.type==='turn_result')}));
   }
   if(process.env.B_COMPACT_GATEWAY_WS_DROP==='1'){
    const original=JSON.parse(compact.out.split('\n').find(line=>line.startsWith('B_COMPACT_GATEWAY_WS_DROP_RETURN ')).slice('B_COMPACT_GATEWAY_WS_DROP_RETURN '.length));
    assert.equal(original.outcome.type,'aborted');assert.equal(original.clientEvents.length,0);assert.equal(saved.length,0);
    const starts=disk.entries.filter(e=>e.type==='compaction_started');assert.equal(starts.length,1);
    assert.equal(disk.entries.filter(e=>e.type==='compaction_failed'&&e.operationId===starts[0].operationId).length,1);
    const results=disk.entries.filter(e=>e.type==='turn_result'&&e.turnId==='manual-after-commit');assert.equal(results.length,1);assert.equal(results[0].result.type,'aborted');
    console.log('B_COMPACT_GATEWAY_WS_DROP_DISK '+JSON.stringify({pid:process.pid,workerPid:compact.child.pid,entries:disk.entries.length,facts:disk.entries.filter(e=>e.type.startsWith('compaction')||e.type==='turn_result')}));
   }
   if(process.env.B_COMPACT_GATEWAY_HEALTHY==='1'&&process.env.B_COMPACT_GATEWAY_WS_DROP!=='1'&&process.env.B_COMPACT_GATEWAY_SHUTDOWN!=='1'&&process.env.B_COMPACT_GATEWAY_REPLACE!=='1'){
    const gateway=JSON.parse(compact.out.split('\n').find(line=>line.startsWith('B_COMPACT_GATEWAY_ENTRY ')).slice('B_COMPACT_GATEWAY_ENTRY '.length));
    assert.equal(gateway.outcome.type,'compacted');
    if(process.env.B_COMPACT_GATEWAY_WS_LOSE_RESULT==='1'){
     assert.equal(gateway.events.length,0);assert.ok(compact.out.includes('B_COMPACT_GATEWAY_WS_RESULT_LOST '));
     const original=JSON.parse(compact.out.split('\n').find(line=>line.startsWith('B_COMPACT_GATEWAY_WS_DROP_RETURN ')).slice('B_COMPACT_GATEWAY_WS_DROP_RETURN '.length));
     assert.equal(original.clientEvents.length,0);assert.equal(original.outcome.type,'compacted');assert.equal(original.before,original.after);
    }else assert.equal(gateway.events.find(e=>e.type==='turn_completed')?.finishReason,'completed');
    assert.equal(gateway.record,null);assert.equal(gateway.eventError.code,'RUN_NOT_FOUND');
    const starts=disk.entries.filter(e=>e.type==='compaction_started');assert.equal(starts.length,1);
    const completed=disk.entries.filter(e=>e.type==='compaction_completed'&&e.operationId===starts[0].operationId);assert.equal(completed.length,1);
    assert.equal(disk.entries.filter(e=>e.type==='compaction_failed').length,0);
    const results=disk.entries.filter(e=>e.type==='turn_result'&&e.turnId==='manual-after-commit');assert.equal(results.length,1);assert.equal(results[0].result.type,'success');
    console.log('B_COMPACT_GATEWAY_HEALTHY_DISK '+JSON.stringify({pid:process.pid,workerPid:compact.child.pid,entries:disk.entries.length,
     facts:disk.entries.filter(e=>e.type==='control_boundary'||e.type.startsWith('compaction')||e.type==='turn_result')}));
   }
   if(process.env.B_COMPACT_SAVE_CRASH==='1'){
    assert.ok(!compact.out.includes('B_COMPACT_MANUAL_UNKNOWN_RETURN '));
    const starts=disk.entries.filter(e=>e.type==='compaction_started');assert.equal(starts.length,1);
    assert.equal(disk.entries.filter(e=>e.type==='turn_result'&&e.turnId==='manual-after-commit').length,0);
    assert.equal(disk.entries.filter(e=>['compaction_failed','compaction_completed'].includes(e.type)).length,0);
    console.log('B_COMPACT_SAVE_CRASH_DISK '+JSON.stringify({parentPid:process.pid,pid:compact.child.pid,entries:disk.entries.length,
     facts:disk.entries.filter(e=>e.type==='control_boundary'||e.type.startsWith('compaction')||e.type==='turn_started'||e.type==='turn_result')}));
   }
   if(process.env.B_COMPACT_SAVE_UNKNOWN==='1'){
    const returned=JSON.parse(compact.out.split('\n').find(line=>line.startsWith('B_COMPACT_MANUAL_UNKNOWN_RETURN ')).slice('B_COMPACT_MANUAL_UNKNOWN_RETURN '.length));
    const abortUnknown=process.env.B_COMPACT_SAVE_UNKNOWN_ABORT==='1';
    assert.equal(returned.outcome.type,abortUnknown?'aborted':'failed');
    const failed=disk.entries.filter(e=>e.type==='turn_result'&&e.turnId==='manual-after-commit');assert.equal(failed.length,1);assert.equal(failed[0].result.type,abortUnknown?'aborted':'error');
    assert.equal(disk.entries.filter(e=>e.type==='compaction_failed').length,1);
    console.log('B_COMPACT_UNKNOWN_DISK '+JSON.stringify({parentPid:process.pid,pid:compact.child.pid,entries:disk.entries.length,returned,
     facts:disk.entries.filter(e=>e.type==='control_boundary'||e.type.startsWith('compaction')||e.type==='turn_result')}));
    if(process.env.B_COMPACT_GATEWAY==='1'){
     const gateway=JSON.parse(compact.out.split('\n').find(line=>line.startsWith('B_COMPACT_GATEWAY ')).slice('B_COMPACT_GATEWAY '.length));
     assert.equal(gateway.routerCalls,1);assert.equal(gateway.outcome.type,abortUnknown?'aborted':'failed');
     assert.equal(gateway.record.state,abortUnknown?'aborted':'completed');
     assert.equal(gateway.events.find(e=>e.type==='turn_completed')?.finishReason,abortUnknown?'aborted_streaming':'model_error');
    }
    if(process.env.B_COMPACT_GATEWAY_ENTRY==='1'){
     const gateway=JSON.parse(compact.out.split('\n').find(line=>line.startsWith('B_COMPACT_GATEWAY_ENTRY ')).slice('B_COMPACT_GATEWAY_ENTRY '.length));
     assert.equal(gateway.outcome.type,'failed');assert.equal(gateway.record,null);assert.equal(gateway.eventError.code,'RUN_NOT_FOUND');
     assert.equal(gateway.events.find(e=>e.type==='turn_completed')?.finishReason,'model_error');
    }
   }
   if(process.env.B_COMPACT_APPLY_FAILURE==='1'){
    assert.equal(process.env.B_COMPACT_AUTO,'1');assert.equal(process.env.B_COMPACT_ADMISSION,'1');
    const injected=JSON.parse(await readFile(join(root,'apply-failure.json'),'utf8'));
    assert.ok(saved.some(entry=>entry.runtimeCommit?.receiptId===injected.receiptId));
    assert.deepEqual(injected.candidate,readCompactSnapshot(saved[0]));
    const failed=disk.entries.filter(e=>e.type==='turn_result'&&e.turnId==='auto-pressure');
    assert.equal(failed.length,1);assert.equal(failed[0].result.type,'error');assert.match(failed[0].result.errors[0].message,/B_REAL_COMPACT_APPLY_FAILURE/);
    assert.equal((compact.out.match(/"kind":"recovery"/g)||[]).length,0);
    console.log('B_COMPACT_APPLY_DISK '+JSON.stringify({parentPid:process.pid,pid:compact.child.pid,entries:disk.entries.length,
     injected,
     facts:disk.entries.filter(e=>e.type==='control_boundary'||e.type.startsWith('compaction')||e.type==='turn_result'||e.type.startsWith('agent_loop_operation_'))}));
   }
   const cancelFacts=cancelled?disk.entries.filter(e=>e.type.startsWith('compaction')||e.type==='turn_result').map(e=>({
    type:e.type,turnId:e.turnId,operationId:e.operationId,status:e.status,error:e.error,result:e.result?.type})):undefined;
   if(cancelled){
    const starts=cancelFacts.filter(e=>e.type==='compaction_started');assert.equal(starts.length,1);
    assert.equal(cancelFacts.filter(e=>['compaction_completed','compaction_failed'].includes(e.type)&&e.operationId===starts[0].operationId).length,1);
   }
   assert.ok(compact.out.includes(cancelled||process.env.B_COMPACT_GATEWAY_WS_DROP==='1'||process.env.B_COMPACT_GATEWAY_SHUTDOWN==='1'||process.env.B_COMPACT_GATEWAY_REPLACE==='1'?'B_COMPACT_HTTP ':'B_COMPACT_MODEL '));
   if(process.env.B_COMPACT_ADMISSION==='1')assert.ok(compact.out.includes('B_COMPACT_ADMISSION '));
   if(process.env.B_COMPACT_AUTO==='1')assert.ok(compact.out.includes('B_COMPACT_AUTO '));
   const recovery=start('recover',scenario,url);const timer=setTimeout(()=>recovery.child.kill('SIGKILL'),60000);
   try{const exit=await recovery.exit;assert.equal(exit.code,0,recovery.err+' '+recovery.out);}finally{clearTimeout(timer);}
   const report=JSON.parse(await readFile(join(root,`${scenario}.recover.report.json`),'utf8'));
   if(process.env.B_COMPACT_GATEWAY==='1')assert.ok(recovery.out.includes('B_COMPACT_GATEWAY_RELOAD '));
   if(process.env.B_COMPACT_GATEWAY_ENTRY==='1')assert.ok(recovery.out.includes('B_COMPACT_GATEWAY_ENTRY_RELOAD '));
   if(process.env.B_COMPACT_GATEWAY_CONTROL==='1'){
    assert.ok(recovery.out.includes('B_COMPACT_GATEWAY_CONTROL '));
    const registry=new FileRunRegistry(join(root,'manual-entry-registry.json'));
    const key={projectKey:root,sessionKey:'native-compaction-process-'+scenario,runId:'post-restart'};
    const record=await registry.get(key),events=await registry.events(key),manualRecord=await registry.get({...key,runId:'manual-after-commit'});
    assert.equal(record?.state,'completed');assert.equal(manualRecord,undefined);assert.ok(events.some(e=>e.event.type==='turn_completed'));
    console.log('B_COMPACT_GATEWAY_CONTROL_QUERY '+JSON.stringify({pid:process.pid,recoveryPid:recovery.child.pid,record,events,manualRecord:manualRecord??null}));
   }
   if(process.env.B_COMPACT_GATEWAY_RETRY_ENTRY==='1'){
    assert.ok(recovery.out.includes('B_COMPACT_GATEWAY_RETRY_COLD '));assert.ok(recovery.out.includes('B_COMPACT_GATEWAY_RETRY_LOADED '));
   }
   if(process.env.B_COMPACT_GATEWAY_WS==='1'){
    assert.ok(compact.out.includes('B_COMPACT_GATEWAY_WS_CLOSED '));
    assert.equal((recovery.out.match(/B_COMPACT_GATEWAY_WS_CLOSED /g)||[]).length,2);
   }
   assert.deepEqual(report.diagnostics,[]);assert.equal(report.requests.length,1);
   const continuation={role:'user',content:[{type:'text',text:'Continue after the child process restart.'}]};
   const expected=scenario==='after'&&saved.length?(readCompactSnapshot(saved[0])??saved[0].boundary.replacementMessages??[]):
    disk.entries.flatMap(e=>e.type==='accepted_input'?e.messages:
     ['assistant_message','durable_message','tool_result_message'].includes(e.type)?[e.message]:[]);
   assert.deepEqual(report.requests[0],[...expected,continuation]);
   if(process.env.B_COMPACT_APPLY_FAILURE==='1'||process.env.B_COMPACT_SAVE_UNKNOWN==='1'||process.env.B_COMPACT_SAVE_CRASH==='1'||process.env.B_COMPACT_GATEWAY_HEALTHY==='1'){
    const http=JSON.parse(recovery.out.split('\n').find(line=>line.startsWith('B_COMPACT_HTTP_MESSAGES ')).slice('B_COMPACT_HTTP_MESSAGES '.length));
    assert.deepEqual(http.messages.filter(m=>m.role!=='system'),report.requests[0].map(m=>({role:m.role,content:m.content.map(b=>{assert.equal(b.type,'text');return b.text;}).join('')})));
    console.log('B_COMPACT_APPLY_HTTP '+JSON.stringify({pid:recovery.child.pid,messages:http.messages.filter(m=>m.role!=='system').length,exactTextProjection:true}));
    const after=await readTranscript(pathFor(scenario));assert.deepEqual(after.diagnostics,[]);
    for(const entry of disk.entries)assert.deepEqual(after.entries.find(e=>e.entryId===entry.entryId),entry);
    if(process.env.B_COMPACT_RECOVERY_RETRY_MANUAL==='1'){
     assert.ok(recovery.out.includes('B_COMPACT_RECOVERY_MANUAL_ADMISSION '));
     const starts=after.entries.filter(e=>e.type==='compaction_started'&&e.turnId==='manual-after-commit');assert.equal(starts.length,1);
     const terminals=after.entries.filter(e=>['compaction_completed','compaction_failed'].includes(e.type)&&e.operationId===starts[0].operationId);assert.equal(terminals.length,0);
     assert.equal(after.entries.filter(e=>e.type==='turn_result'&&e.turnId==='manual-after-commit').length,0);
     assert.equal(boundaries(after.entries).length,1);
     console.log('B_COMPACT_RECOVERY_PENDING '+JSON.stringify({pid:process.pid,recoveryPid:recovery.child.pid,operationId:starts[0].operationId,
      starts:starts.length,compactionTerminals:terminals.length,oldTurnResults:0,boundaries:1,
      newTurnResults:after.entries.filter(e=>e.type==='turn_result'&&e.turnId==='post-restart').map(e=>e.result.type)}));
    }
    const verification=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:'native-compaction-process-'+scenario});
    try{await verification.restore();const queries=[];for(const entry of saved){
     if(process.env.B_COMPACT_GATEWAY_HEALTHY==='1'&&!entry.runtimeCommit){queries.push({entryId:entry.entryId,receipt:null,reason:'native manual replacement has no runtimeCommit'});continue;}
     assert.ok(entry.runtimeCommit?.receiptId);const found=await verification.transcript.queryCommitEntries(entry.runtimeCommit.operationId);
     assert.ok(found.some(record=>record.entryId===entry.entryId&&record.runtimeCommit.receiptId===entry.runtimeCommit.receiptId));
     queries.push({entryId:entry.entryId,receiptId:entry.runtimeCommit.receiptId,operationId:entry.runtimeCommit.operationId,entries:found.map(e=>e.entryId)});
    }console.log('B_COMPACT_APPLY_RECOVERY '+JSON.stringify({pid:process.pid,recoveryPid:recovery.child.pid,before:disk.entries.length,after:after.entries.length,
     queries,terminals:after.entries.filter(e=>e.type==='turn_result').map(e=>({turnId:e.turnId,type:e.result.type,errors:e.result.errors}))}));}
    finally{await verification.dispose();}
   }
   assert.ok(recovery.out.includes('B_COMPACT_MODEL '));
   console.log('B_REAL_COMPACTION '+JSON.stringify({scenario,parentPid:process.pid,compactionPid:compact.child.pid,
    recoveryPid:recovery.child.pid,killed,cancelReport,cancelFacts,boundaries:saved.length,historyMessages:expected.length,
    requestMessages:report.requests[0].length,diagnostics:report.diagnostics,summaryOutput:compact.out,recoveryOutput:recovery.out}));
  }finally{await stop(compact);}
 }
 console.log(process.env.B_COMPACT_GATEWAY_PROJECT_WRITE==='1'?'B_PROJECT_WRITE_OBSERVATION_ASSERTIONS pass':'B_REAL_COMPACTION_ASSERTIONS pass');
}finally{
 for(const child of children)await stop(child);
 if(ssh&&!ssh.done){ssh.child.kill('SIGTERM');await ssh.exit;}
 await rm(root,{recursive:true,force:true});
 console.log('B_REAL_COMPACTION_CLEANUP '+JSON.stringify({children:children.map(c=>({pid:c.child.pid,exit:c.done})),ssh:ssh?.done}));
}
JS
```

summary 和恢复请求都走真实 provider；seed history仍是固定fixture。默认两态覆盖手工压缩持久边界；上述auto/apply/SAVE_UNKNOWN/SAVE_CRASH故障开关另补特定路径，不能以默认两态推导其已覆盖。SAVE_UNKNOWN/SAVE_CRASH下B_COMPACT_APPLY_HTTP/RECOVERY标签仍用于HTTP与原收据核对，不表示该态注入apply异常；SAVE_CRASH保存点沿用B_COMPACT_SAVE_UNKNOWN标签，但不抛unknown。完整auto/manual并发、unknown权威结算、nsjail及跨组验收仍未证明。
