# 完整 local Gateway 的维护 admission 与重建对照

在本worktree根目录运行。临时项目固定16条fixture历史，createLocalGateway执行实际ProjectRuntimeRegistry/ProjectSessionFactory/ProjectSessionRuntimeBundle装配、默认stdio AgentLoop和native JSONL。唯一模型测试hook包裹原createModelRuntime，所有模型文本仍由真实Qwen HTTP产生，只在summary首delta调用公开Gateway尝试带SDK配置的并发提交；不替换factory prepare、Router、storage或maintenance结果。模型输出上限512，关闭thinking；无工具执行、权限交互或nsjail验收。

首worker先用公开seedReadState加载既有历史，再执行/compact。summary在途提交携带大窗口SDK配置，检查SESSION_BUSY、无对应业务turn写入；原manual结束后再次通过公开submitTurn带同配置触发dirty重建并实际续写。监督独立读raw日志验证单调序号/原前缀及正式storage.restore，再SIGKILL已完成业务/释放资源的worker；新child重新createLocalGateway继续原历史。仅写临时目录，finally清理全部子进程和SSH。与直接Router在maintenance期间getOrCreate的反例分开；对照通过不关闭A-RESTORE-003/A-PERSIST-001或B既有问题。

设置`B_LOCAL_DISPOSE=1`：首delta的admission检查后发起原local.dispose但不在summary callback中等待，Promise resolve回调独立读盘检查唯一manual aborted终态/零replacement；原manual结束后await该Promise，不提交维护后普通turn。独立恢复继续原16条history。加`B_LOCAL_IGNORE_CANCEL=1`让首worker模型stream不接收signal，并在dispose发起后消费真实剩余响应、不向上游yield，用于强制迟到完成对照；controller/handle取消不变。两开关不证明远端计算停止、全部资源树或部署释放验收。

加`B_LOCAL_QUERY_RETRY=1`：原manual结束后同handle重试应拒绝且raw/模型调用不变；SDK配置重建后同runId重试再次执行（真实模型调用1、新增同ID领域事实），保存第二boundary后报Commit operation payload conflict。探针明确要求正式restore和独立Gateway加载因duplicate_turn_start失败，绿色仅表示反例稳定。与`B_LOCAL_DISPOSE=1`组合则不执行污染重试，独立进程冷/加载两态拒绝、普通续跑成功。普通turn另由公开runGet/runEvents核对自动持久化，不由探针accept/append。manual缺记录或同handle拒绝不称原终态重放通过；重建后的再次执行与此前未重建handle的拒绝证据分开。

`B_LOCAL_WS_DROP=1 B_LOCAL_QUERY_RETRY=1`：用loopback WebSocket适配实际GatewayWsConnection并调用原RemoteGateway，真实summary首delta关闭客户端。等待服务端原请求终帧生成后核对唯一aborted/零boundary，再用新连接查询/重试；独立进程冷/加载两态和普通续跑也走实际网络。与DISPOSE互斥；IGNORE_CANCEL仍为明确省略signal并强制消费剩余真实响应的对照。仅loopback adapter，不覆盖生产HTTP upgrade、权限交互或交付ack。

用`B_LOCAL_WS_LOSE_RESULT=1 B_LOCAL_QUERY_RETRY=1`替代WS_DROP：首个manual结果帧send前terminate真实socket，摘要保存流程不注入故障；要求原manual单success/单boundary、客户端事件0。重连/重启查询和同runId拒绝后，用普通turn精确核对已存snapshot。与DISPOSE/WS_DROP/IGNORE_CANCEL互斥；不执行SDK重建后的污染重试，不将传输结果丢失称typed commit unknown。

`B_LOCAL_ORDINARY=1 B_LOCAL_DISPOSE=1`：普通turn以大窗口SDK配置避免auto压缩，真实模型首delta发起原local.dispose；返回回调独立读盘、查询原run及project runtime状态，检查先前观察到的stdio后代PID。独立Gateway恢复先查原run/同ID重试，再执行新turn并精确核对HTTP历史。该组不用QUERY_RETRY或WebSocket开关；可加IGNORE_CANCEL作显式迟到消费对照。不会把普通turn局部释放等同全部资源树drain。

`B_LOCAL_ORDINARY=1 B_LOCAL_WS_DROP=1`：普通turn真实provider首delta关闭原WebSocket，等待该run服务端终帧生成；核对持久aborted/operation cancelled、已观察stdio PID退出，而project保持active/lease1。新连接查询/同请求重放后独立Gateway再查/重放并执行新turn；不启用DISPOSE/QUERY_RETRY/WS_LOSE_RESULT。可加IGNORE_CANCEL作显式迟到消费，不把socket关闭当整个Gateway释放。

`B_LOCAL_ORDINARY=1 B_LOCAL_WS_LOSE_RESULT=1`：普通turn首delta只观察stdio子进程，实际Gateway转发原turn_completed/completed前terminate socket；客户端应有正文而无完成事件，服务端保留单success/completed operation，stdio退出而project active/lease1。重连及独立恢复同请求重放成功终态，完整record/events、JSONL及模型调用数不变；新turn真实HTTP精确核对包含旧成功答复的原生replay。与DISPOSE/WS_DROP/IGNORE_CANCEL/QUERY_RETRY互斥，不注入commit unknown或替换业务结果。

`B_LOCAL_ORDINARY=1 B_LOCAL_HOST_CRASH=1`：首个真实provider text delta在向Loop返回前挂起，独立读盘确认原turn/operation均无终态、公开run为running，写入监督ready后由监督SIGKILL宿主。恢复child先经真实WebSocket冷态查询interrupted，再加载原session并同请求重试，核对日志/模型0、完整record/events不变且没有成功/取消终态重放；新turn精确核对原生replay。检查已观察stdio子进程是否退出，必要时仅清理该已记录PID；不把清理当生命周期排空。与其他故障开关互斥，不证明远端推理停止。

再加`B_LOCAL_OVERLAP=1`：在旧宿主仍挂起时启动第二Gateway，冷态读到running后才允许监督杀旧宿主。第二Gateway在收到owner-exited标记后查询/reattach并同请求重试，预期仍running、4事件、无日志/模型增量，未装配session；第三Gateway启动标记interrupted后，第二Gateway再查询应读到相同更新，随后第三Gateway沿用标准恢复检查。此为同机进程顺序对照，不是生产滚动部署验收。

可加`B_LOCAL_TEXT_ONLY=1`：仅在真实model stream测试hook把本次请求toolChoice设为none，仍由原provider生成文本；实际HTTP记录tool_choice验证。用于排除模型自行选工具/权限等待，属于显式模型请求控制，不称默认工具选择行为。

崩溃组可加`B_LOCAL_CHILD_OBSERVE_MS=65000`：原60秒请求deadline不变，将宿主死亡后已观察stdio PID的等待窗口从5秒延长至65秒，每5秒采集一次PPID/STAT/elapsed。仅在窗口结束仍存在时清理该PID，分别输出自动消失与人工清理；有界观察不等于永久泄漏或整棵资源树验收。

`B_LOCAL_NO_TOOL_SCHEMA=1`是更强的显式文本对照：stream测试hook设tools undefined/toolChoice none，HTTP核对tools字段缺失；仍保持原system prompt/消息和真实provider。用于provider在toolChoice none仍返回工具事件时隔离触发条件，不代表默认工具装配或权限合同验收。

`B_LOCAL_AUTO_CANCEL=1 B_LOCAL_WS_DROP=1`：临时项目配置显式agentLoop.preset legacy，首turn以256/64窗口触发自动压缩；真实summary首delta先核对磁盘已有auto compaction_started，再关闭原WebSocket。可加IGNORE_CANCEL只省略底层model runtime signal，保留其yield（区别于普通/manual组消费后抑制yield的hook）；原Router的独立abort检查仍在，不能据此称迟到summary已完成。记录原child、Gateway run和领域终态，独立Gateway同请求重试不应重发模型；新turn改用大窗口并精确核对历史、旧bracket。该组与ORDINARY/DISPOSE/QUERY_RETRY/WS_LOSE_RESULT/HOST_CRASH互斥。若summary前失败，保留事件/日志并停止，不用其他装配代替通过。

以`B_LOCAL_MINIMAL_CANCEL=1`替代AUTO_CANCEL：保留相同小窗口/输入与默认minimal preset，在真实普通模型首delta断连；断言无compaction_started/终态/compact boundary，原operation cancelled/turn aborted及registry重放仍分别核对。两个preset开关互斥。可叠加NO_TOOL_SCHEMA显式控制真实文本请求，实际HTTP另记，不把无工具请求称默认工具装配。

`B_LOCAL_AUTO_CRASH=1`独立于上述取消开关：临时项目legacy、小窗口触发真实auto summary，在首delta向原Router返回前挂起；监督SIGKILL原宿主，观察并按需清理已记录stdio PID。独立Gateway冷态查询/加载后同请求重放、原JSONL与模型调用不变，核对interrupted和旧ledger incomplete；新turn大窗口成功后旧compaction仍started/无终态、旧turn_result0。可加NO_TOOL_SCHEMA控制后续文本请求；不启用IGNORE_CANCEL、其他故障或OVERLAP，不把进程清理/新turn成功称旧bracket已结算。

`B_LOCAL_AUTO_DISPOSE=1`：相同legacy/小窗口auto summary首delta发起原local.dispose，不在回调中等待自身排空；真实WebSocket保持连接。dispose resolve回调独立读盘、公开查询原run、检查project disposed/lease0及stdio PID已退出，主流程再核对客户端完成事件/终帧。独立Gateway同请求只重放原终态，新turn大窗口恢复原history/input。与其他故障及preset开关互斥；可叠加NO_TOOL_SCHEMA或IGNORE_CANCEL，后者仅省略底层provider signal，原Router取消检查保留，不称迟到summary完整返回。

`B_LOCAL_AUTO_SAVE_CRASH=1`：独立legacy/小窗口组，仅在内存包裹原JsonlTranscriptWriter.recordCompactionReplacement；原方法已保存真实auto snapshot后、返回宿主前挂起，监督SIGKILL。独立Gateway比较原query/events/disk、同请求重放日志/模型0及旧ledger，恢复新turn实际HTTP须精确采用已存snapshot加新input，原receipt和旧bracket不人工结算。与其他故障开关互斥；挂起为确定位置探针注入，不称实际磁盘故障或默认崩溃时序。

`B_LOCAL_AUTO_SAVE_DROP=1`：相同原writer保存点关闭真实WebSocket后正常返回；观察已保存snapshot、compaction结算和turn取消，不套用首delta取消的零boundary预期。重连及独立Gateway同请求须只重放原持久事件，独立restore查询原receipt，新turn实际HTTP采用snapshot加新input。与其他故障开关互斥，保存后关闭为确定位置探针控制。

`B_LOCAL_AUTO_SAVE_DISPOSE=1`：原writer保存auto snapshot后发起local.dispose，不在writer回调await排空；连接保留。返回点独立核对原receipt/单boundary、compaction终态、唯一turn结果、project disposed/lease0和已观察stdio退出，随后跨重启同请求重放及恢复HTTP精确匹配snapshot。与其他故障开关互斥，保存点由内存包装控制，不代表真实磁盘故障或全资源树验收。

`B_LOCAL_AUTO_PROJECTION=1`可配合AUTO_SAVE_DISPOSE或AUTO_SAVE_DROP（BASELINE仍要求SAVE_DISPOSE）：临时factory调用原createSidecarExecution，在子进程内包装原ContextStore snapshot/validate/apply及Loop返回点，只观测不改变原方法结果；同步JSONL观测写入可能影响时序。核对compact validate一次/apply零次、唯一Context返回点revision0/17消息/零mutation receipt，与宿主已存snapshot3分别取证。不是默认无观测时序或所有取消顺序的验收。

另加`B_LOCAL_AUTO_LEDGER_CONSUMER=1`仅配合AUTO_SAVE_DISPOSE：独立恢复child用实际JSONL构造ledger、原durable身份及snapshot输入，直接调用原sidecar runtime factory并启动默认stdio CLI。核对真实握手后不发execute、返回原cancelled terminal/messages、日志不变及stdio关闭；模型/工具端口为调用即失败的探针，零调用不计作真实provider恢复执行。此入口绕过Session admission，不等于Gateway原turn重新接纳或Context投影验收。

`B_LOCAL_AUTO_HIGH_LEVEL_RETRY=1`仅配合AUTO_SAVE_DISPOSE：前两宿主退出后另启独立child，对同一真实日志调用resumeAgentSession并按原turn/run/operation重试；核对duplicate_turn_start、执行/连接0、仅新增metadata及原receipt/终态保持。该负向admission证据不等于原operation在Session中重放成功。

加`B_LOCAL_AUTO_HIGH_LEVEL_NEXT=1`保留上述同一恢复Session，旧turn拒绝后再提交新turn；默认真实stdio、新operation和真实Qwen HTTP，显式无工具schema/大窗口。断言实际HTTP精确replay历史加新input、单success、旧前缀/receipt/终态不变及stdio退出；不是原operation恢复成功或默认全工具装配验收。

加`B_LOCAL_AUTO_PROJECTION_BASELINE=1`执行相同factory/Context观测的无取消对照：跳过保存点writer包装及dispose，真实Gateway/stdio/summary正常返回；断言单compact apply、revision1、唯一mutation receipt关联宿主commit receipt及snapshot逐字段相等。该小窗口仍可能prompt_too_long；仅运行原宿主/正式restore，不复用取消组的跨重启断言。

加`B_LOCAL_AUTO_COMMIT_TIMELINE=1`（须同时启用AUTO_PROJECTION；后续已允许与BASELINE组合）记录子进程原commit_compaction调用、abort、返回或拒绝及Loop返回的进程内顺序，并将commitOperationId关联实际磁盘boundary。98001已运行基础Context断言；时间线和身份断言在保留输出上追加执行通过后写入下方命令，未追溯记为98001内嵌断言。同步观测可能改变时序，调用拒绝不证明宿主响应已发送或在接收侧丢弃。

再加`B_LOCAL_AUTO_COMMIT_WIRE=1`要求TIMELINE：临时factory给原process.stdin增加data旁路监听，只解析cancel和匹配commit receipt响应，不改变或消费原readline输入。27864实跑通过基础及TIMELINE断言；完整输出追加断言显示wire-cancel→abort→reject→Loop返回→wire-commit-response，receiptId/operationId精确关联磁盘boundary。下方WIRE断言为实跑后补入，未另跑业务组；记录到stdin到达不等于直接观测server pending-map处理或Context应用。

再加`B_LOCAL_AUTO_COMMIT_PENDING=1`要求WIRE：临时factory包装原server callModule并仅对匹配commit的pending Map实例包装原set/delete/get，记录后原样返回原结果；依赖当前TypeScript private编译为普通属性的源码执行形态，不适用于原生#private实现。81632实跑执行下方全部TIMELINE/WIRE/PENDING断言：原pending-set键等于响应inReplyTo，取消后delete true，迟到响应到达后get false。Map操作/原callModule未替换结果，同步观测仍可能扰动时序，不视为默认无探针或全部取消顺序验收。

BASELINE现可同时开启TIMELINE/WIRE/PENDING，保留相同包装而不触发保存点dispose：断言原pending set→response→get true→delete true→commit-return→单次apply/revision1，receipt与实际boundary及mutation逐项相等，无cancel/abort/reject。23783与72045实跑均exit0；23783工具stdout截断，不追溯声称完整时间线留存；72045完整工具输出已保留。两组均为prompt_too_long/error、正式restore34；baseline监督分支仍跳过恢复Gateway，无本组跨重启业务验证。

加`B_LOCAL_AUTO_BASELINE_RESTART=1`要求BASELINE，启用独立恢复Gateway：保留原完整query/disk/JSONL前缀，同请求完整重放失败事件且日志/模型0，再用大窗口新turn核对实际HTTP精确snapshot3加input、原receipt与failed/error ledger不变、正式restore。56456实跑通过；原worker业务settled/dispose/ready后才SIGKILL，不是在途崩溃。23783/72045仍只有各自restore，不追溯增加其跨重启覆盖。

SAVE_DROP现可组合PROJECTION/TIMELINE/WIRE/PENDING；取消原因断言为aborted（SAVE_DISPOSE为session_shutdown），保留project active/lease1与已观察stdio退出区别。75566实跑全部断言通过，原pending取消删除、迟到成功response同键get false，Context无apply，独立恢复ledger cancelled/aborted/messages17及实际HTTP snapshot3加input。68056首轮固定client5事件预期失败，实际可能在断连前已交付reactive completed而为6；现严格断言client事件为持久事件的5或6条精确前缀、无turn_completed，并分别保留实测数，不把事件时序差异当生产故障。

`B_LOCAL_STEER=1 B_LOCAL_NO_TOOL_SCHEMA=1`：完整local装配/default stdio，通过真实WebSocket公开steerTurn在原provider首delta提交item；原writer保存点仅观测，正常对照核对单applied/成功终态。加`B_LOCAL_STEER_SAVE_DROP=1`则原recordDurableMessage保存该item后关闭真实socket并延迟150ms返回，观察取消、mailbox清理及公共错误终态；这不是磁盘故障或typed unknown。两组均核对重连/独立Gateway完整query/events、同请求不写入/模型0、原receipt可查、新turn实际HTTP精确replay及旧事实/字节前缀保持。原worker业务settled/dispose/ready后才由监督SIGKILL，不称在途宿主崩溃；无工具schema控制不计工具/权限/nsjail验收。

`B_LOCAL_STEER=1 B_LOCAL_NO_TOOL_SCHEMA=1 B_LOCAL_STEER_SAVE_DISPOSE=1`：相同保存点发起原local.dispose，保持WebSocket连接；writer不等待排空自身，仅延迟150ms再返回原结果。dispose resolve回调首次await前同步采样并断言project disposed/lease0及已观察stdio PID退出，之后独立读盘、查询原receipt/ledger；这限定为回调开始执行时，不称Promise内部resolve精确瞬间。客户端/registry/独立重启另核对错误终态，不将资源释放当Steer交付成功。与SAVE_DROP互斥；全部限定仍同上。

`B_LOCAL_STEER=1 B_LOCAL_NO_TOOL_SCHEMA=1 B_LOCAL_STEER_SAVE_CRASH=1`：原writer保存该item后、返回receipt前挂起，独立查询原receipt、running run和incomplete ledger后写监督ready；监督SIGKILL在途宿主，观察并按需清理已记录stdio PID。独立Gateway核对interrupted、原事件精确重放、final frame result_unknown且日志/模型0，再新turn核对真实HTTP精确原生replay加input、原Steer次数和旧事实/字节前缀。与DROP/DISPOSE及其他故障开关互斥；不把新turn成功当旧Steer交付或旧operation结算。挂起是确定保存点注入，不称磁盘故障或所有默认崩溃时序。

```sh
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createAgentProjectSessionStorage} from './src/session/storage/ProjectSessionStorage.ts';
const root=await mkdtemp(join(tmpdir(),'b-local-gateway-compact-'));
const src=new URL('./src/',import.meta.url).href,children=[];
let ssh,crashChildren=[],providerBase;
const worker=`
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createLocalGateway} from '${src}cli/createLocalGateway.ts';
import {createModelRuntime} from '${src}model/ModelRuntime.ts';
import {createAgentProjectSessionStorage} from '${src}session/storage/ProjectSessionStorage.ts';
import {readCompactSnapshot} from '${src}session/transcript/CompactSnapshot.ts';
import {replayTranscriptEntries} from '${src}session/index.ts';
import {SessionAgentLoopOperationLedger} from '${src}agent/modules/transport/sessionOperationLedger.ts';
import {JsonlTranscriptWriter} from '${src}session/transcript/JsonlTranscriptWriter.ts';
import {createAgentLoopSidecarRuntimeFactory} from '${src}agent/modules/transport/agentLoopSidecarClient.ts';
import {createStdioAgentLoopSidecarConnectionFactory} from '${src}agent/modules/transport/stdioAgentLoopSidecarConnection.ts';
import {createSidecarModuleComposition} from '${src}agent/modules/transport/sidecarHostModulePorts.ts';
import {createDefaultPermissionContext} from '${src}permission/index.ts';
import {resumeAgentSession} from '${src}session/resume/resumeAgentSession.ts';
import {parseModelConfig} from '${src}model/config/parseModelConfig.ts';
import {streamModel} from '${src}model/streaming/streamModel.ts';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {WebSocketServer} from 'ws';
import {once} from 'node:events';
import {GatewayWsConnection} from '${src}gateway/server/GatewayWsConnection.ts';
import {GatewayWsClient} from '${src}gateway/client/GatewayWsClient.ts';
import {RemoteGateway} from '${src}gateway/client/RemoteGateway.ts';
const root=process.env.B_LOCAL_ROOT,mode=process.env.B_LOCAL_MODE,sessionKey='b-local-maintenance';
const context={projectKey:root,sessionKey,channelKey:'web'};
let local,probe,publishedRuntime,modelCalls=0,generations=0,recreateCalls=0,disposal,disposeDone=false;
const autoSaveDispose=process.env.B_LOCAL_AUTO_SAVE_DISPOSE==='1';
const autoSaveDrop=process.env.B_LOCAL_AUTO_SAVE_DROP==='1';
const autoProjection=process.env.B_LOCAL_AUTO_PROJECTION==='1';if(autoProjection)assert.ok(autoSaveDispose||autoSaveDrop);
const autoProjectionBaseline=process.env.B_LOCAL_AUTO_PROJECTION_BASELINE==='1';if(autoProjectionBaseline)assert.ok(autoProjection&&autoSaveDispose);
const autoBaselineRestart=process.env.B_LOCAL_AUTO_BASELINE_RESTART==='1';if(autoBaselineRestart)assert.ok(autoProjectionBaseline);
const autoCommitTimeline=process.env.B_LOCAL_AUTO_COMMIT_TIMELINE==='1';if(autoCommitTimeline)assert.ok(autoProjection);
const autoCommitWire=process.env.B_LOCAL_AUTO_COMMIT_WIRE==='1';if(autoCommitWire)assert.ok(autoCommitTimeline);
const autoCommitPending=process.env.B_LOCAL_AUTO_COMMIT_PENDING==='1';if(autoCommitPending)assert.ok(autoCommitWire);
const autoLedgerConsumer=process.env.B_LOCAL_AUTO_LEDGER_CONSUMER==='1';if(autoLedgerConsumer)assert.ok(autoSaveDispose);
const autoHighLevelRetry=process.env.B_LOCAL_AUTO_HIGH_LEVEL_RETRY==='1';if(autoHighLevelRetry)assert.ok(autoSaveDispose);
const autoHighLevelNext=process.env.B_LOCAL_AUTO_HIGH_LEVEL_NEXT==='1';if(autoHighLevelNext)assert.ok(autoHighLevelRetry);
const autoDispose=process.env.B_LOCAL_AUTO_DISPOSE==='1'||autoSaveDispose;
const disposing=process.env.B_LOCAL_DISPOSE==='1'||autoDispose;
const ordinary=process.env.B_LOCAL_ORDINARY==='1';
const steerNetwork=process.env.B_LOCAL_STEER==='1',steerDrop=process.env.B_LOCAL_STEER_SAVE_DROP==='1';
const steerDispose=process.env.B_LOCAL_STEER_SAVE_DISPOSE==='1',steerCancelled=steerDrop||steerDispose;
const steerCrash=process.env.B_LOCAL_STEER_SAVE_CRASH==='1';
if(steerNetwork){for(const option of ['B_LOCAL_ORDINARY','B_LOCAL_DISPOSE','B_LOCAL_AUTO_CANCEL','B_LOCAL_QUERY_RETRY','B_LOCAL_WS_DROP','B_LOCAL_WS_LOSE_RESULT','B_LOCAL_HOST_CRASH','B_LOCAL_IGNORE_CANCEL','B_LOCAL_AUTO_PROJECTION'])assert.notEqual(process.env[option],'1');assert.equal(process.env.B_LOCAL_NO_TOOL_SCHEMA,'1');}
if(steerDrop)assert.ok(steerNetwork);
if(steerDispose)assert.ok(steerNetwork&&!steerDrop);
if(steerCrash){assert.ok(steerNetwork&&!steerDrop&&!steerDispose);for(const option of ['B_LOCAL_AUTO_CRASH','B_LOCAL_AUTO_SAVE_CRASH','B_LOCAL_AUTO_DISPOSE','B_LOCAL_AUTO_SAVE_DISPOSE','B_LOCAL_AUTO_SAVE_DROP','B_LOCAL_MINIMAL_CANCEL'])assert.notEqual(process.env[option],'1');}
const autoSaveCrash=process.env.B_LOCAL_AUTO_SAVE_CRASH==='1';
const autoSaved=autoSaveDrop||autoSaveCrash||autoSaveDispose;
const autoCrash=process.env.B_LOCAL_AUTO_CRASH==='1'||autoSaveCrash;
const minimalCancel=process.env.B_LOCAL_MINIMAL_CANCEL==='1';
assert.ok(!(minimalCancel&&process.env.B_LOCAL_AUTO_CANCEL==='1'));
const autoCancel=process.env.B_LOCAL_AUTO_CANCEL==='1'||minimalCancel||autoCrash||autoDispose||autoSaveDrop;
const hostCrash=process.env.B_LOCAL_HOST_CRASH==='1'||autoCrash;
const overlap=process.env.B_LOCAL_OVERLAP==='1';if(overlap)assert.ok(hostCrash);
const wsDrop=process.env.B_LOCAL_WS_DROP==='1'||autoSaveDrop,cancelledCase=disposing||wsDrop;
assert.ok(!(disposing&&wsDrop));
const wsLose=process.env.B_LOCAL_WS_LOSE_RESULT==='1',wsNetwork=wsDrop||wsLose||hostCrash||autoDispose||steerNetwork,cleanRetryCase=cancelledCase||wsLose||hostCrash;
if(hostCrash){assert.ok((ordinary||autoCrash)&&!disposing&&!wsDrop&&!wsLose);assert.notEqual(process.env.B_LOCAL_IGNORE_CANCEL,'1');}
if(wsLose){assert.ok(!cancelledCase);assert.notEqual(process.env.B_LOCAL_IGNORE_CANCEL,'1');}
const queryRetry=process.env.B_LOCAL_QUERY_RETRY==='1';
if(autoDispose){for(const option of ['B_LOCAL_DISPOSE','B_LOCAL_ORDINARY','B_LOCAL_AUTO_CANCEL','B_LOCAL_MINIMAL_CANCEL','B_LOCAL_AUTO_CRASH','B_LOCAL_HOST_CRASH','B_LOCAL_OVERLAP'])assert.notEqual(process.env[option],'1');assert.ok(!queryRetry&&!wsLose&&!wsDrop&&!hostCrash);}
else if(autoCrash){for(const option of ['B_LOCAL_ORDINARY','B_LOCAL_AUTO_CANCEL','B_LOCAL_MINIMAL_CANCEL','B_LOCAL_HOST_CRASH','B_LOCAL_OVERLAP'])assert.notEqual(process.env[option],'1');assert.ok(!disposing&&!queryRetry&&!wsLose&&!wsDrop);}
else if(autoCancel){assert.ok(wsDrop&&!ordinary&&!disposing&&!queryRetry&&!wsLose&&!hostCrash);}
if(autoSaveCrash)assert.notEqual(process.env.B_LOCAL_AUTO_CRASH,'1');
if(autoSaveDispose){for(const option of ['B_LOCAL_AUTO_DISPOSE','B_LOCAL_AUTO_SAVE_CRASH','B_LOCAL_AUTO_SAVE_DROP','B_LOCAL_IGNORE_CANCEL'])assert.notEqual(process.env[option],'1');}
if(autoSaveDrop){for(const option of ['B_LOCAL_AUTO_SAVE_CRASH','B_LOCAL_AUTO_CANCEL','B_LOCAL_MINIMAL_CANCEL','B_LOCAL_WS_DROP','B_LOCAL_IGNORE_CANCEL'])assert.notEqual(process.env[option],'1');}
if(ordinary){assert.ok(disposing||wsNetwork);assert.ok(!queryRetry);}
const ordinaryFinish=wsLose?'completed':'aborted_streaming';
function descendants(){
 const rows=execFileSync('ps',['-axo','pid=,ppid=,command='],{encoding:'utf8'}).trim().split('\\n').map(line=>{
  const match=line.trim().match(/^(\\d+)\\s+(\\d+)\\s+(.*)$/);return match?{pid:Number(match[1]),ppid:Number(match[2]),command:match[3]}:null;
 }).filter(Boolean),selected=new Set([process.pid]);
 for(let n=0;n<rows.length;n++)for(const row of rows)if(selected.has(row.ppid))selected.add(row.pid);
 return rows.filter(row=>row.pid!==process.pid&&selected.has(row.pid)&&row.command.includes('pilotdeck-agent-loop'));
}
function alive(pid){try{process.kill(pid,0);return true;}catch(error){if(error.code==='ESRCH')return false;throw error;}}
function crashLedger(entries){
 const original=entries.find(entry=>entry.type==='agent_loop_operation_started'&&entry.operationId===(autoCrash?'auto-local':'ordinary-dispose'));
 assert.ok(original);const ledger=new SessionAgentLoopOperationLedger({sessionId:sessionKey,transcript:{},restoredEntries:entries});
 const recovery=ledger.recover(original);assert.equal(recovery.state,'incomplete');return recovery;
}
async function ordinaryQuery(label){
 const record=await (api??local.gateway).runGet({...context,runId:'ordinary-dispose'});
 const events=await (api??local.gateway).runEvents({...context,runId:'ordinary-dispose'});
 console.log('B_LOCAL_ORDINARY_OLD '+JSON.stringify({pid:process.pid,label,record,eventCount:events.events.length,recordedEvents:events.events.map(e=>({seq:e.seq,type:e.event.type,finishReason:e.event.finishReason})),nextSeq:events.nextSeq}));
 return {record,events};
}
let api,wsEntry,wsDropped=false;
const wsEntries=[];
async function openWs(label){
 const server=new WebSocketServer({host:'127.0.0.1',port:0}),frames=[];
 await once(server,'listening');let socketClosed,closed=false,finish;
 const finished=new Promise(resolve=>finish=resolve);
 server.on('connection',socket=>{
  socketClosed=once(socket,'close');
  new GatewayWsConnection({onMessage:handler=>socket.on('message',data=>handler(String(data))),onClose:handler=>socket.on('close',handler),
   sendText:text=>{const frame=JSON.parse(text);
    if(frame.type==='event'){
     if(wsLose&&label==='original'&&frame.event.runId===(autoCancel?'auto-local':ordinary?'ordinary-dispose':'manual-local')&&!wsDropped
       &&(!ordinary||frame.event.type==='turn_completed')){
      wsDropped=true;socket.terminate();
      console.log('B_LOCAL_WS_RESULT_LOST '+JSON.stringify({pid:process.pid,label,type:frame.event.type,readyState:socket.readyState}));
     }
     frames.push({id:frame.id,seq:frame.seq,final:frame.final,type:frame.event.type,code:frame.event.code,finishReason:frame.event.finishReason,sent:socket.readyState===1});
    if(frame.final&&frame.event.runId===(steerNetwork?'steer-local':autoCancel?'auto-local':ordinary?'ordinary-dispose':'manual-local'))finish();
    }
    if(socket.readyState===1)socket.send(text);
   },close:(code,reason)=>socket.close(code,reason)},
   {gateway:local.gateway,token:'b-local-loopback',serverVersion:'b-audit'});
 });
 const client=new GatewayWsClient({url:'ws://127.0.0.1:'+server.address().port,token:'b-local-loopback',clientName:'cli'});
 const entry={remote:new RemoteGateway(client),finished,frames,async drop(){client.close();await socketClosed;wsDropped=true;
  console.log('B_LOCAL_WS_DROP '+JSON.stringify({pid:process.pid,label,frames}));},async close(){
  if(closed)return;closed=true;client.close();await socketClosed;
  await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  console.log('B_LOCAL_WS_CLOSED '+JSON.stringify({pid:process.pid,label,frames}));
 }};wsEntries.push(entry);
 const hello=await client.connect();assert.ok(hello.interactionBinding);assert.ok(hello.serverInfo.capabilities.includes('run_get'));
 console.log('B_LOCAL_WS_HELLO '+JSON.stringify({pid:process.pid,label,binding:hello.interactionBinding}));return entry;
}
const requests=[];
const sdkSessionConfig={settings:{agent:{maxContextTokens:128000,maxOutputTokens:128}}};
const autoSessionConfig={settings:{agent:{maxContextTokens:256,maxOutputTokens:64}}};
const autoRequest={runId:'auto-local',message:'Continue with a short response.',sdkSessionConfig:autoSessionConfig,timeoutMs:60000};
const steerRequest={runId:'steer-local',message:'Do not call tools. Reply only B_LOCAL_INITIAL_STEER_OK.',sdkSessionConfig,timeoutMs:60000};
const steerItem='b-local-steer',steerText='Do not call tools. Reply only B_LOCAL_SAVED_STEER_OK.';
let steerObserved=[],steerSaved=false;
function steerFacts(disk){
 const start=disk.find(entry=>entry.type==='agent_loop_operation_started'&&entry.operationId==='steer-local');assert.ok(start);
 const ledger=new SessionAgentLoopOperationLedger({sessionId:sessionKey,transcript:{},restoredEntries:disk}).recover(start);
 return{ledger,entries:disk.filter(entry=>entry.turnId==='steer-local'||entry.operationId==='steer-local')};
}
async function steerQuery(label){
 const query={record:await api.runGet({...context,runId:'steer-local'}),events:await api.runEvents({...context,runId:'steer-local'})};
 console.log('B_LOCAL_STEER_QUERY '+JSON.stringify({pid:process.pid,label,...query}));return query;
}
async function steerReceipt(label){
 const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});
 try{const restored=await storage.restore();assert.deepEqual(restored.diagnostics,[]);
  const saved=restored.entries.filter(entry=>entry.type==='durable_message'&&entry.message.metadata?.queueItemId===steerItem);assert.equal(saved.length,1);
  const commit=saved[0].runtimeCommit;assert.ok(commit);const queried=await storage.transcript.queryCommitEntries(commit.operationId);
  assert.equal(queried.length,1);assert.equal(queried[0].entryId,saved[0].entryId);assert.equal(queried[0].runtimeCommit.receiptId,commit.receiptId);
  console.log('B_LOCAL_STEER_RECEIPT '+JSON.stringify({pid:process.pid,label,entryId:saved[0].entryId,sequence:saved[0].sequence,commit,queryEntries:queried.length,restored:restored.entries.length}));return saved[0];
 }finally{await storage.dispose();}
}
function autoFacts(disk){return disk.filter(e=>e.turnId==='auto-local'||e.operationId==='auto-local').map(e=>({type:e.type,sequence:e.sequence,entryId:e.entryId,operationId:e.operationId,outcome:e.outcome,result:e.result?.type,trigger:e.trigger,error:e.error,runtimeCommit:e.runtimeCommit?{receiptId:e.runtimeCommit.receiptId,operationId:e.runtimeCommit.operationId}:undefined}));}
function assertAutoSettled(disk){
 const starts=disk.filter(e=>e.type==='compaction_started'&&e.turnId==='auto-local');assert.equal(starts.length,minimalCancel?0:1);
 const ends=disk.filter(e=>['compaction_completed','compaction_failed'].includes(e.type)&&e.turnId==='auto-local');
 assert.equal(ends.length,minimalCancel?0:1);if(!minimalCancel){assert.equal(ends[0].operationId,starts[0].operationId);assert.equal(ends[0].type,autoSaved?'compaction_completed':'compaction_failed');}
 const results=disk.filter(e=>e.type==='turn_result'&&e.turnId==='auto-local');assert.equal(results.length,1);assert.equal(results[0].result.type,'aborted');
 const operations=disk.filter(e=>e.type==='agent_loop_operation_terminal'&&e.operationId==='auto-local');assert.equal(operations.length,1);assert.equal(operations[0].outcome,'cancelled');
 assert.equal(disk.filter(e=>e.type==='control_boundary'&&e.boundary.kind==='compact').length,autoSaved?1:0);
}
function assertAutoPending(disk){
 const starts=disk.filter(e=>e.type==='compaction_started'&&e.turnId==='auto-local');assert.equal(starts.length,1);assert.equal(starts[0].trigger,'auto');
 assert.ok(!disk.some(e=>['compaction_completed','compaction_failed'].includes(e.type)&&e.operationId===starts[0].operationId));
 assert.ok(!disk.some(e=>e.type==='turn_result'&&e.turnId==='auto-local'));
 assert.ok(!disk.some(e=>e.type==='agent_loop_operation_terminal'&&e.operationId==='auto-local'));
 const saved=disk.filter(e=>e.type==='control_boundary'&&e.boundary.kind==='compact');assert.equal(saved.length,autoSaveCrash?1:0);if(autoSaveCrash){assert.ok(readCompactSnapshot(saved[0])?.length>0);assert.ok(saved[0].runtimeCommit?.receiptId);}
 const original=disk.find(e=>e.type==='agent_loop_operation_started'&&e.operationId==='auto-local');
 return {compactionOperationId:starts[0].operationId,operation:original,ledger:crashLedger(disk)};
}
async function autoQuery(label){
 const record=await api.runGet({...context,runId:'auto-local'}),events=await api.runEvents({...context,runId:'auto-local'});
 console.log('B_LOCAL_AUTO_QUERY '+JSON.stringify({pid:process.pid,label,record,events}));return {record,events};
}
async function assertSavedCompaction(label){
 if(!autoSaved)return;
 const disk=await raw(),saved=disk.filter(e=>e.type==='control_boundary'&&e.boundary.kind==='compact');assert.equal(saved.length,1);
 const boundary=saved[0],snapshot=readCompactSnapshot(boundary);assert.equal(snapshot.length,3);
 const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});let recovered;
 try{await storage.restore();recovered=await storage.transcript.queryCommitEntries(boundary.runtimeCommit.operationId);}finally{await storage.dispose();}
 assert.deepEqual(recovered,[boundary]);
 if(label!=='after-new-turn'){const project=messages=>messages.map(message=>({role:message.role,content:message.content}));assert.deepEqual(project(replayTranscriptEntries(disk).messages),project(snapshot));}
 console.log('B_LOCAL_AUTO_SAVED_RECEIPT '+JSON.stringify({pid:process.pid,label,entryId:boundary.entryId,sequence:boundary.sequence,receiptId:boundary.runtimeCommit.receiptId,operationId:boundary.runtimeCommit.operationId,snapshotMessages:snapshot.length,queryEntries:recovered.length,compactMetadata:boundary.boundary.compactMetadata}));
}
async function assertAutoLedgerConsumer(entries){
 const original=entries.find(entry=>entry.type==='agent_loop_operation_started'&&entry.operationId==='auto-local');assert.ok(original);
 const ledger=new SessionAgentLoopOperationLedger({sessionId:sessionKey,transcript:{},restoredEntries:entries});
 const expected=ledger.recover(original),messages=replayTranscriptEntries(entries).messages;assert.equal(messages.length,3);
 const before=await raw(),calls=modelCalls,wire=[],bindings=[],observed=[],recoveries=[];let portCalls=0;
 const unavailable=()=>{portCalls++;throw new Error('B ledger recovery must not call execution ports');};
 const config={agentLoop:{preset:'legacy'},provider:'b-ledger-no-execute',model:'b-ledger-no-execute',cwd:root,permissionMode:'default',permissionContext:createDefaultPermissionContext({cwd:root,mode:'default',canPrompt:false})};
 const modules=createSidecarModuleComposition({model:{prepare:unavailable,async *stream(){unavailable();}},toolExecution:{list:()=>[],executeAll:unavailable}});
 const stdio=createStdioAgentLoopSidecarConnectionFactory({command:process.execPath,args:['--import','tsx',fileURLToPath(new URL('cli/pilotdeck-agent-loop-sidecar.ts','${src}'))],cwd:process.cwd(),env:{...process.env,PILOTDECK_AGENT_LOOP_FACTORY:'',PILOTDECK_AGENT_LOOP_TCP_PORT:''}});
 const factory=createAgentLoopSidecarRuntimeFactory({transportContext:{operationLedger:{recover(identity){const recovered=ledger.recover(identity);recoveries.push({identity,recovered});return recovered;}}},connect:async input=>{
  const known=new Set(descendants().map(row=>row.pid)),connection=await stdio(input);observed.push(...descendants().filter(row=>!known.has(row.pid)));assert.ok(observed.length>0);
  return {send(message){wire.push({kind:message.kind,method:message.method});return connection.send(message);},async *receive(){for await(const message of connection.receive()){if(message.kind==='response')bindings.push({moduleInstanceId:message.moduleInstanceId,connectionGeneration:message.connectionGeneration});yield message;}},close:reason=>connection.close(reason)};
 }});
 const runner=factory({config,sidecarModules:modules}),iterator=runner.run({turn:{sessionId:sessionKey,turnId:original.turnId,messages},execution:{identity:{runId:original.runId,operationId:original.operationId,...(original.idempotencyKey?{idempotencyKey:original.idempotencyKey}:{})},abortSignal:new AbortController().signal}});
 const events=[];let terminal;for(;;){const next=await iterator.next();if(next.done){terminal=next.value;break;}events.push(next.value);}
 assert.equal(recoveries.length,1);assert.equal(recoveries[0].recovered.state,'terminal');assert.notEqual(recoveries[0].identity.binding.moduleInstanceId,original.binding.moduleInstanceId);
 assert.deepEqual(terminal.result,expected.resolution.result);assert.deepEqual(terminal.messages,expected.resolution.messages);assert.equal(terminal.messages.length,17);
 assert.equal(events.length,1);assert.equal(events[0].type,'turn_completed');assert.equal(events[0].result.type,'aborted');assert.equal(portCalls,0);assert.equal(modelCalls,calls);
 assert.deepEqual(wire,[{kind:'request',method:'hello'},{kind:'request',method:'capabilities'}]);assert.deepEqual(await raw(),before);assert.ok(observed.every(row=>!alive(row.pid)));
 console.log('B_LOCAL_AUTO_LEDGER_CONSUMER '+JSON.stringify({pid:process.pid,originalOperationId:original.operationId,oldBinding:original.binding,newBinding:recoveries[0].identity.binding,handshakeBindings:bindings,wire,inputMessages:messages.length,returnedMessages:terminal.messages.length,result:terminal.result.type,outcome:expected.resolution.outcome,events:events.map(event=>event.type),portCalls,modelCalls:modelCalls-calls,entriesUnchanged:true,resources:observed.map(row=>({...row,alive:alive(row.pid)}))}));
}
function assertAutoCancelledLedger(entries,label){
 const original=entries.find(entry=>entry.type==='agent_loop_operation_started'&&entry.operationId==='auto-local');assert.ok(original);
 const ledger=new SessionAgentLoopOperationLedger({sessionId:sessionKey,transcript:{},restoredEntries:entries});
 const recovery=ledger.recover(original);assert.equal(recovery?.state,'terminal');assert.equal(recovery.resolution.outcome,'cancelled');assert.equal(recovery.resolution.result.type,'aborted');
 console.log('B_LOCAL_AUTO_CANCELLED_LEDGER '+JSON.stringify({pid:process.pid,label,operationId:original.operationId,recovery}));
}
async function autoRetry(label){
 const before=await raw(),calls=modelCalls,old=await autoQuery(label+'-before');
 if(autoDispose||autoSaveDrop){const original=JSON.parse(await readFile(join(root,'auto-dispose-original.json'),'utf8'));assert.deepEqual(old,original.query);assert.deepEqual(before,original.disk);}
 const events=await collect(autoRequest);
 assert.equal(old.record.state,autoCrash?'interrupted':'aborted');if(!minimalCancel&&!autoCrash&&!autoSaved){const expected=autoDispose?5:6;assert.equal(old.events.events.length,expected);assert.equal(old.events.nextSeq,expected);}
 if(autoDispose&&!autoSaved){assert.deepEqual(old.events.events.map(item=>item.event.type),['turn_started','input_accepted','agent_status','agent_status','turn_completed']);assert.equal(old.events.events[2].event.event,'compact_started');assert.equal(old.events.events[3].event.event,'compact_completed');assert.equal(old.events.events[3].event.detail.status,'failed');assert.equal(old.events.events[4].event.finishReason,'aborted_streaming');}
 if(autoSaveDrop||autoSaveDispose){assert.equal(old.events.nextSeq,7);assert.deepEqual(old.events.events.map(item=>item.event.type),['turn_started','input_accepted','agent_status','agent_status','agent_status','agent_status','turn_completed']);assert.deepEqual(old.events.events.slice(2,6).map(item=>({event:item.event.event,trigger:item.event.detail.trigger,status:item.event.detail.status})),[{event:'compact_started',trigger:'auto',status:undefined},{event:'compact_completed',trigger:'auto',status:'success'},{event:'compact_started',trigger:'reactive',status:undefined},{event:'compact_completed',trigger:'reactive',status:'success'}]);assert.equal(old.events.events[6].event.finishReason,'aborted_streaming');await assertSavedCompaction('before-retry');}
 assert.deepEqual(events,old.events.events.map(item=>item.event));
 if(autoCrash){assertAutoPending(before);assert.ok(!events.some(e=>e.type==='turn_completed'||e.type==='error'));assert.equal(wsEntry.frames.at(-1).code,'result_unknown');}
 else {assertAutoSettled(before);if(autoSaveDispose||autoSaveDrop)assertAutoCancelledLedger(before,label);}
 assert.deepEqual(await raw(),before);assert.equal(modelCalls,calls);assert.deepEqual(await autoQuery(label+'-after'),old);
 console.log('B_LOCAL_AUTO_RETRY '+JSON.stringify({pid:process.pid,label,events,entries:before.length,modelCalls:modelCalls-calls,finalFrame:wsEntry.frames.at(-1)}));
}
async function collect(input){const events=[];for await(const e of (api??local.gateway).submitTurn({...context,...input}))events.push(e);return events;}
async function raw(){const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});
 return (await readFile(storage.transcriptPath,'utf8')).trim().split('\\n').map(line=>JSON.parse(line));}
if(steerNetwork&&mode==='first'){
 const original=JsonlTranscriptWriter.prototype.recordDurableMessage;
 JsonlTranscriptWriter.prototype.recordDurableMessage=async function(...args){
  const result=await original.apply(this,args);
  if(args[1]!=='steer-local'||args[2].metadata?.queueItemId!==steerItem)return result;
  assert.equal(steerSaved,false);steerSaved=true;
  const disk=await raw(),saved=disk.find(entry=>entry.type==='durable_message'&&entry.message.metadata?.queueItemId===steerItem);
  assert.ok(saved?.runtimeCommit?.receiptId);
  console.log('B_LOCAL_STEER_SAVED '+JSON.stringify({pid:process.pid,entry:saved,query:await steerQuery('saved-before-response'),observed:steerObserved}));
  if(steerCrash){
   const query=await steerQuery('saved-before-host-crash'),receipt=await steerReceipt('saved-before-host-crash'),facts=steerFacts(disk);
   assert.equal(query.record.state,'running');assert.equal(facts.ledger.state,'incomplete');
   assert.ok(!disk.some(entry=>entry.type==='turn_result'&&entry.turnId==='steer-local'));
   assert.ok(!disk.some(entry=>entry.type==='agent_loop_operation_terminal'&&entry.operationId==='steer-local'));
   assert.ok(!query.events.events.some(item=>['steer_applied','steer_unapplied','turn_completed'].includes(item.event.type)));
   await writeFile(join(root,'steer-original.json'),JSON.stringify({disk,query,saved:receipt}));
   const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});await writeFile(join(root,'steer-original.jsonl'),await readFile(storage.transcriptPath));await storage.dispose();
   console.log('B_LOCAL_STEER_CRASH_READY '+JSON.stringify({pid:process.pid,entries:disk.length,facts,observed:steerObserved,modelCalls}));
   await writeFile(join(root,'first.ready.json'),JSON.stringify({pid:process.pid,mode,entries:disk.length,observed:steerObserved}));
   await new Promise(()=>{});
  }
  if(steerDrop){await wsEntry.drop();await new Promise(resolve=>setTimeout(resolve,150));}
  if(steerDispose){
   disposal=Promise.resolve(local.dispose()).then(async()=>{
    const resources=steerObserved.map(row=>({...row,alive:alive(row.pid)})),runtimeState=publishedRuntime.runtimeState,sessionLeases=publishedRuntime.sessionLeases;
    assert.equal(runtimeState,'disposed');assert.equal(sessionLeases,0);assert.ok(resources.every(row=>!row.alive));
    const disk=await raw(),facts=steerFacts(disk),saved=await steerReceipt('dispose-resolve'),query=await steerQuery('dispose-resolve');
    const results=disk.filter(entry=>entry.type==='turn_result'&&entry.turnId==='steer-local');
    assert.equal(results.length,1);assert.equal(results[0].result.type,'error');assert.equal(facts.ledger.resolution.outcome,'cancelled');
    assert.equal(publishedRuntime.runtimeState,'disposed');assert.equal(publishedRuntime.sessionLeases,0);assert.ok(resources.every(row=>!row.alive));
    console.log('B_LOCAL_STEER_DISPOSE_RESOLVED '+JSON.stringify({pid:process.pid,entries:disk.length,results,facts,saved,query,resources,runtimeState,sessionLeases,resourcesSampledBeforeFirstAwait:true}));disposeDone=true;
   });
   await new Promise(resolve=>setTimeout(resolve,150));
  }
  return result;
 };
}
async function queryManual(label){
 const record=await (api??local.gateway).runGet({...context,runId:'manual-local'});let eventError;
 try{await (api??local.gateway).runEvents({...context,runId:'manual-local'});}catch(error){eventError={code:error.code,message:error.message};}
 assert.equal(record,undefined);assert.equal(eventError?.code,'RUN_NOT_FOUND');
 console.log('B_LOCAL_MANUAL_QUERY '+JSON.stringify({pid:process.pid,label,record:record??null,eventError}));
}
async function retryManual(label,code){
 const before=await raw(),calls=modelCalls;
 const events=await collect({runId:'manual-local',message:'/compact'});
 const after=await raw();
 const firstDifference=after.findIndex((entry,index)=>JSON.stringify(entry)!==JSON.stringify(before[index]));
 console.log('B_LOCAL_RETRY_DISK '+JSON.stringify({pid:process.pid,label,before:before.length,after:after.length,firstDifference,
  beforeEntry:firstDifference<0?null:{type:before[firstDifference]?.type,turnId:before[firstDifference]?.turnId},
  afterEntry:firstDifference<0?null:{type:after[firstDifference]?.type,turnId:after[firstDifference]?.turnId},modelCalls:modelCalls-calls}));
 if(code==='reexecuted'){
  assert.deepEqual(after.slice(0,before.length),before);assert.equal(modelCalls-calls,1);
  const added=after.slice(before.length);
  assert.equal(added.filter(e=>e.type==='turn_started'&&e.turnId==='manual-local').length,1);
  assert.deepEqual(added.map(e=>e.type),['turn_started','compaction_started','control_boundary','compaction_completed']);
  assert.ok(events.some(e=>e.type==='error'&&e.code==='manual_compaction_failed'&&e.message==='Commit operation payload conflict'));
  console.log('B_LOCAL_REEXECUTED '+JSON.stringify({pid:process.pid,label,events,added:added.map(e=>({type:e.type,sequence:e.sequence,turnId:e.turnId,
    entryId:e.entryId,operationId:e.operationId,status:e.status,result:e.result,error:e.error,boundary:e.boundary?.kind}))}));
 }else{
  assert.deepEqual(after,before,'retry must preserve raw JSONL');assert.equal(modelCalls,calls);
  assert.ok(events.some(e=>e.type==='error'&&e.code===code),JSON.stringify(events));
 }
 console.log('B_LOCAL_MANUAL_RETRY '+JSON.stringify({pid:process.pid,label,code,events,before:before.length,after:after.length,modelCalls:modelCalls-calls}));
}
async function queryOrdinary(runId){
 const record=await (api??local.gateway).runGet({...context,runId});
 const events=await (api??local.gateway).runEvents({...context,runId});
 assert.equal(record?.state,'completed');assert.ok(events.events.some(e=>e.event.type==='turn_completed'));
 console.log('B_LOCAL_ORDINARY_QUERY '+JSON.stringify({pid:process.pid,runId,record,events:events.events.length,nextSeq:events.nextSeq}));
 await queryManual('after-'+runId);
}
function assertHttpHistory(entries,input){
 const expected=[...replayTranscriptEntries(entries).messages,{role:'user',content:[{type:'text',text:input}]}];
 const projected=expected.map(m=>({role:m.role,content:m.content.map(b=>{assert.equal(b.type,'text');return b.text;}).join('')}));
 const matches=requests.map(r=>r.messages.filter(m=>m.role!=='system')).filter(messages=>JSON.stringify(messages)===JSON.stringify(projected));
 assert.equal(matches.length,1,'one actual HTTP must exactly match replay plus input');
 const actual=matches[0];assert.deepEqual(actual,projected);
 console.log('B_LOCAL_HTTP_HISTORY '+JSON.stringify({pid:process.pid,mode,messages:actual.length,exactTextProjection:true}));
}
if(autoSaved&&mode==='first'&&!autoProjectionBaseline){
 const originalReplacement=JsonlTranscriptWriter.prototype.recordCompactionReplacement;
 JsonlTranscriptWriter.prototype.recordCompactionReplacement=async function(...args){
  await originalReplacement.apply(this,args);
  if(args[1]!=='auto-local')return;
  const disk=await raw(),observed=descendants(),query=await autoQuery('saved-before-host-crash');assert.ok(observed.length>0);assert.equal(query.record.state,'running');
  try{await assertSavedCompaction('saved-before-host-crash');}catch(error){console.log('B_LOCAL_AUTO_SAVED_PROBE_ERROR '+JSON.stringify({pid:process.pid,code:error.code,message:error.message}));throw error;}
  if(autoSaveDispose){
   disposal=Promise.resolve(local.dispose()).then(async()=>{
    const disk=await raw();assertAutoSettled(disk);await assertSavedCompaction('dispose-resolve');
    assert.equal(publishedRuntime.runtimeState,'disposed');assert.equal(publishedRuntime.sessionLeases,0);assert.ok(observed.every(row=>!alive(row.pid)));
    const query=await autoQuery('saved-dispose-resolve');assert.equal(query.record.state,'aborted');
    console.log('B_LOCAL_AUTO_SAVED_DISPOSE_RESOLVED '+JSON.stringify({pid:process.pid,entries:disk.length,facts:autoFacts(disk),resources:observed.map(row=>({...row,alive:alive(row.pid)})),runtimeState:publishedRuntime.runtimeState,sessionLeases:publishedRuntime.sessionLeases}));disposeDone=true;
   });await Promise.resolve();assert.equal(disposeDone,false);return;
  }
  if(autoSaveDrop){console.log('B_LOCAL_AUTO_SAVED_DROP '+JSON.stringify({pid:process.pid,entries:disk.length,query,facts:autoFacts(disk)}));await wsEntry.drop();return;}
  console.log('B_LOCAL_AUTO_SAVED_CRASH_READY '+JSON.stringify({pid:process.pid,entries:disk.length,observed,facts:autoFacts(disk),boundaries:disk.filter(e=>e.type==='control_boundary'),...assertAutoPending(disk)}));
  await writeFile(join(root,'auto-crash-original.json'),JSON.stringify({query,disk}));
  const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});await writeFile(join(root,'auto-crash-original.jsonl'),await readFile(storage.transcriptPath));
  await writeFile(join(root,'first.ready.json'),JSON.stringify({pid:process.pid,mode,entries:disk.length,observed}));await new Promise(()=>{});
 };
}
if(mode==='high-level-retry'){
 assert.ok(autoHighLevelRetry);const before=await raw(),original=before.find(entry=>entry.type==='agent_loop_operation_started'&&entry.operationId==='auto-local');assert.ok(original);
 const pathStorage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey}),originalRaw=await readFile(pathStorage.transcriptPath,'utf8');await pathStorage.dispose();
 let resumed,thrown,connects=0,portCalls=0,runs=0,prepares=0;const events=[],wire=[],observed=[];
 const unavailable=()=>{portCalls++;throw new Error('B duplicate admission must not invoke execution ports');};
 const modelConfig=autoHighLevelNext?parseModelConfig({providers:{audit:{protocol:'openai',url:process.env.B_LOCAL_BASE,apiKey:'not-used',timeoutMs:45000,retry:{requestMaxRetries:0,streamMaxRetries:0},extraBody:{chat_template_kwargs:{enable_thinking:false}},models:{'Qwen3.5-27B':{capabilities:{supportsStreaming:true}}}}}}):undefined;
 const model={async prepare({request}){prepares++;assert.ok(autoHighLevelNext);return{request:{...request,maxOutputTokens:128,tools:undefined,toolChoice:'none'},provider:'audit',model:'Qwen3.5-27B'};},async *stream({prepared,context}){modelCalls++;yield*streamModel(prepared.request,modelConfig,{signal:context.abortSignal,fetch:async(url,init)=>{const body=JSON.parse(init.body),response=await fetch(url,init);requests.push({status:response.status,messages:body.messages});return response;}});}};
 const stdio=createStdioAgentLoopSidecarConnectionFactory({command:process.execPath,args:['--import','tsx',fileURLToPath(new URL('cli/pilotdeck-agent-loop-sidecar.ts','${src}'))],cwd:process.cwd(),env:{...process.env,PILOTDECK_AGENT_LOOP_FACTORY:'',PILOTDECK_AGENT_LOOP_TCP_PORT:''}});
 const factory=createAgentLoopSidecarRuntimeFactory({connect:async input=>{connects++;assert.ok(autoHighLevelNext);const known=new Set(descendants().map(row=>row.pid)),connection=await stdio(input);observed.push(...descendants().filter(row=>!known.has(row.pid)));return{send:message=>{wire.push({kind:message.kind,method:message.method});return connection.send(message);},receive:()=>connection.receive(),close:reason=>connection.close(reason)};}});
 try{
  resumed=await resumeAgentSession({sessionId:sessionKey,projectStorage:{projectRoot:root,pilotHome:root},collectFileArtifacts:false,
   config:{agentLoop:{preset:'legacy'},provider:'audit',model:'Qwen3.5-27B',maxContextTokens:128000,maxOutputTokens:128,cwd:root,permissionMode:'default',permissionContext:createDefaultPermissionContext({cwd:root,mode:'default',canPrompt:false})},
   dependencies:{router:{},ports:{model,tools:{list:()=>[],executeAll:unavailable}},tools:{registry:{list:()=>[]},scheduler:{executeAll:unavailable}}},
   agentLoopFactory:options=>{const runner=factory(options);return{...runner,run:input=>{runs++;return runner.run(input);},snapshotFileState:()=>runner.snapshotFileState()};}});
  assert.deepEqual(resumed.diagnostics,[]);
  for await(const event of resumed.session.submit({type:'text',text:autoRequest.message},{turnId:original.turnId,execution:{runId:original.runId,operationId:original.operationId,...(original.idempotencyKey?{idempotencyKey:original.idempotencyKey}:{})}}))events.push(event);
 }catch(error){thrown={name:error.name,code:error.code,message:error.message};}
 finally{if(!autoHighLevelNext)await resumed?.handle.dispose('b-high-level-old-id-finished');}
 assert.equal(thrown?.code,'duplicate_turn_start');assert.equal(runs,0);assert.equal(connects,0);assert.equal(prepares,0);assert.equal(modelCalls,0);assert.equal(portCalls,0);assert.deepEqual(events.map(event=>event.type),['session_started']);
 const after=await raw();assert.deepEqual(after.slice(0,before.length),before);const added=after.slice(before.length);assert.equal(added.length,1);assert.equal(added[0].type,'session_metadata');assertAutoSettled(after);assertAutoCancelledLedger(after,'high-level-retry');await assertSavedCompaction('after-new-turn');
 const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});let restored;
 try{assert.ok((await readFile(storage.transcriptPath,'utf8')).startsWith(originalRaw));restored=await storage.restore();assert.deepEqual(restored.diagnostics,[]);assert.equal(restored.entries.length,after.length);}finally{await storage.dispose();}
 console.log('B_LOCAL_AUTO_HIGH_LEVEL_RETRY '+JSON.stringify({pid:process.pid,thrown,eventTypes:events.map(event=>event.type),runs,connects,portCalls,before:before.length,after:after.length,added:added.map(entry=>({type:entry.type,sequence:entry.sequence,entryId:entry.entryId})),rawPrefixUnchanged:true,restored:restored.entries.length,diagnostics:restored.diagnostics}));
 if(autoHighLevelNext){
  const input='Do not call tools. Reply only B_HIGH_LEVEL_NEXT_OK.',newEvents=[];let newError;
  try{for await(const event of resumed.session.submit({type:'text',text:input},{turnId:'high-level-next',execution:{runId:'high-level-next',operationId:'high-level-next'}}))newEvents.push(event);}
  catch(error){newError={code:error.code,message:error.message};}finally{await resumed.handle.dispose('b-high-level-next-finished');}
  const final=await raw();assert.equal(newError,undefined);assert.equal(runs,1);assert.equal(connects,1);assert.equal(prepares,1);assert.equal(modelCalls,1);assert.equal(portCalls,0);assert.ok(observed.length>0);assert.ok(observed.every(row=>!alive(row.pid)));
  const terminals=newEvents.filter(event=>event.type==='turn_completed');assert.equal(terminals.length,1);assert.equal(terminals[0].result.type,'success');assert.deepEqual(final.slice(0,after.length),after);assertAutoSettled(final);assertAutoCancelledLedger(final,'high-level-after-next');await assertSavedCompaction('after-new-turn');assertHttpHistory(after,input);
  assert.equal(wire.filter(message=>message.method==='execute').length,1);assert.equal(final.filter(entry=>entry.type==='turn_result'&&entry.turnId==='high-level-next').length,1);
  const verification=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});try{const checked=await verification.restore();assert.deepEqual(checked.diagnostics,[]);assert.equal(checked.entries.length,final.length);assert.ok((await readFile(verification.transcriptPath,'utf8')).startsWith(originalRaw));}finally{await verification.dispose();}
  console.log('B_LOCAL_AUTO_HIGH_LEVEL_NEXT '+JSON.stringify({pid:process.pid,before:after.length,after:final.length,runs,connects,prepares,modelCalls,portCalls,http:requests.map(request=>({status:request.status,messages:request.messages.length})),execute:wire.filter(message=>message.method==='execute').length,eventTypes:newEvents.map(event=>event.type),terminal:terminals[0].result.type,oldPrefixUnchanged:true,resources:observed.map(row=>({...row,alive:alive(row.pid)}))}));
 }
 process.exit(0);
}
try{
 local=createLocalGateway({projectRoot:root,pilotHome:root,env:{...process.env,PILOTDECK_AGENT_LOOP_FACTORY:autoProjection&&mode==='first'?join(root,'projection-factory.mjs'):'',PILOTDECK_AGENT_LOOP_TRANSPORT:'stdio'},
  __testModelFactory:snapshot=>{
   generations++;const original=createModelRuntime(snapshot.config.model,{fetch:async(url,init)=>{
    const body=JSON.parse(init.body),response=await fetch(url,init);requests.push({status:response.status,messages:body.messages,toolChoice:body.tool_choice});
    console.log('B_LOCAL_HTTP '+JSON.stringify({pid:process.pid,mode,status:response.status,messages:body.messages.length,toolChoice:body.tool_choice,hasTools:Object.hasOwn(body,'tools'),toolCount:body.tools?.length}));return response;
   }});
   return {...original,async *stream(request,options){
    modelCalls++;
    if(autoCancel&&mode==='first')console.log('B_LOCAL_AUTO_SIGNAL '+JSON.stringify({pid:process.pid,signalProvided:!!options?.signal,aborted:options?.signal?.aborted,omitProviderSignal:process.env.B_LOCAL_IGNORE_CANCEL==='1'}));
    let deltas=0;const eventTypes={},streamTerminals=[];
    for await(const event of original.stream({...request,maxOutputTokens:512,...(process.env.B_LOCAL_TEXT_ONLY==='1'?{toolChoice:'none'}:{}),
      ...(process.env.B_LOCAL_NO_TOOL_SCHEMA==='1'?{tools:undefined,toolChoice:'none'}:{})},
      mode==='first'&&cancelledCase&&process.env.B_LOCAL_IGNORE_CANCEL==='1'?{...options,signal:undefined}:options)){
     if(event.type==='text_delta')deltas++;
     eventTypes[event.type]=(eventTypes[event.type]??0)+1;
     if(event.type==='finish'||event.type==='error')streamTerminals.push(event);
     if(event.type==='text_delta'&&probe){const action=probe;probe=undefined;await action();}
     if(event.type==='error')throw Error('real provider error '+JSON.stringify(event.error));
     if(mode==='first'&&cancelledCase&&!autoCancel&&process.env.B_LOCAL_IGNORE_CANCEL==='1'&&(disposal||wsDropped))continue;
     yield event;
    }
    console.log('B_LOCAL_STREAM_END '+JSON.stringify({pid:process.pid,mode,deltas,eventTypes,streamTerminals,aborted:options?.signal?.aborted,disposeDone}));
   }};
  },
 });
 if(wsNetwork){wsEntry=await openWs(mode==='first'?'original':'cold-recovery');api=wsEntry.remote;}
 const recreate=local.registry.recreateSession.bind(local.registry);
 local.registry.recreateSession=async(context,previous)=>{
  recreateCalls++;const before=previous.snapshotForRuntimeReload();
  const handle=await recreate(context,previous);
  console.log('B_LOCAL_FACTORY '+JSON.stringify({pid:process.pid,recreateCalls,oldWriter:before.transcriptWriterState,newWriter:handle.snapshotForRuntimeReload().transcriptWriterState,
    oldMessages:before.state.messages.length,newMessages:handle.snapshot().messages.length}));
  return handle;
 };
 if(queryRetry&&mode!=='first'){
  await queryManual('cold-recovery');await retryManual('cold-recovery','session_busy');
  if(!cleanRetryCase)await queryOrdinary('after-maintenance');
 }
 if(mode==='overlap'){
  const before=await raw(),old=await ordinaryQuery('overlap-owner-alive');assert.equal(old.record.state,'running');
  await writeFile(join(root,'overlap.ready.json'),JSON.stringify({pid:process.pid}));
  const deadline=Date.now()+30000;let released=false;
  while(Date.now()<deadline){try{await readFile(join(root,'owner-exited.json'));released=true;break;}catch(error){if(error.code!=='ENOENT')throw error;}
   await new Promise(resolve=>setTimeout(resolve,25));}assert.equal(released,true);
  const after=await ordinaryQuery('overlap-owner-dead');assert.deepEqual(after,old);
  assert.deepEqual(await api.runReattach({...context,runId:'ordinary-dispose'}),old.record);
  const retry=await collect({runId:'ordinary-dispose',message:'Print the numbers from 1 to 100, one per line.',sdkSessionConfig,timeoutMs:60000});
  assert.deepEqual(retry,old.events.events.map(item=>item.event));
  assert.deepEqual(await ordinaryQuery('overlap-after-retry'),old);assert.deepEqual(await raw(),before);assert.equal(modelCalls,0);
  assert.equal(wsEntry.frames.at(-1).code,'result_unknown');
  console.log('B_LOCAL_OVERLAP_RETRY '+JSON.stringify({pid:process.pid,state:after.record.state,entries:before.length,
   clientEventCount:retry.length,clientTypes:retry.map(event=>event.type),modelCalls,finalFrame:wsEntry.frames.at(-1),recovery:crashLedger(before)}));
  await writeFile(join(root,'overlap-retried.ready.json'),JSON.stringify({pid:process.pid}));
  let refreshed=false;const refreshDeadline=Date.now()+30000;
  while(Date.now()<refreshDeadline){try{await readFile(join(root,'registry-refreshed.json'));refreshed=true;break;}catch(error){if(error.code!=='ENOENT')throw error;}
   await new Promise(resolve=>setTimeout(resolve,25));}assert.equal(refreshed,true);
  const updated=await ordinaryQuery('overlap-after-third-start');assert.equal(updated.record.state,'interrupted');
  assert.equal(updated.record.revision,old.record.revision+1);assert.deepEqual(updated.events,old.events);
  assert.deepEqual(await api.runReattach({...context,runId:'ordinary-dispose'}),updated.record);
  assert.deepEqual(await raw(),before);assert.equal(modelCalls,0);
  await writeFile(join(root,'overlap-refreshed.json'),JSON.stringify({pid:process.pid}));
  for(const entry of wsEntries)await entry.close();await local.dispose();local=undefined;
  process.exit(0);
 }
 if(autoCrash&&mode!=='first'){
  const cold=await autoQuery('crash-cold');assert.equal(cold.record.state,'interrupted');
  const original=JSON.parse(await readFile(join(root,'auto-crash-original.json'),'utf8'));
  assert.deepEqual(cold.events,original.query.events);
  const expectedRecord={...original.query.record,state:'interrupted',revision:original.query.record.revision+1,updatedAt:cold.record.updatedAt};
  assert.deepEqual(cold.record,expectedRecord);assert.deepEqual(await raw(),original.disk);
  await assertSavedCompaction('cold-recovery');
  console.log('B_LOCAL_AUTO_CRASH_COLD '+JSON.stringify({pid:process.pid,...assertAutoPending(await raw())}));
 }
 if(hostCrash&&!autoCrash&&mode!=='first'){
  const cold=await ordinaryQuery('crash-cold-recovery');assert.equal(cold.record.state,'interrupted');
  assert.ok(!cold.events.events.some(item=>item.event.type==='turn_completed'));
  if(overlap){
   await writeFile(join(root,'registry-refreshed.json'),JSON.stringify({pid:process.pid}));
   let confirmed=false;const deadline=Date.now()+30000;
   while(Date.now()<deadline){try{await readFile(join(root,'overlap-refreshed.json'));confirmed=true;break;}catch(error){if(error.code!=='ENOENT')throw error;}
    await new Promise(resolve=>setTimeout(resolve,25));}assert.equal(confirmed,true);
  }
 }
 await (api??local.gateway).seedReadState({...context,path:join(root,'pilotdeck.yaml'),mtime:0});
 publishedRuntime=local.registry.resolve(root);
 if(queryRetry&&mode!=='first'){await queryManual('loaded-recovery');await retryManual('loaded-recovery','manual_compaction_failed');}
 if(steerNetwork){
  if(mode==='first'){
   let admitted;
   probe=async()=>{
    steerObserved=descendants();assert.ok(steerObserved.length>0);
    admitted=await api.steerTurn({...context,runId:'steer-local',itemId:steerItem,message:steerText});assert.equal(admitted.accepted,true);
    console.log('B_LOCAL_STEER_ADMITTED '+JSON.stringify({pid:process.pid,admitted,observed:steerObserved}));
   };
   const events=[];let failure;
   try{for await(const event of api.submitTurn({...context,...steerRequest}))events.push(event);}catch(error){failure={code:error.code,message:error.message};}
   console.log('B_LOCAL_STEER_CLIENT '+JSON.stringify({pid:process.pid,events,failure,steerSaved,admitted,modelCalls}));
   assert.equal(steerSaved,true);assert.equal(admitted?.accepted,true);await wsEntry.finished;
   if(steerDrop){assert.match(failure?.message??'',/WebSocket closed/);assert.ok(!events.some(event=>event.type==='turn_completed'));await wsEntry.close();wsEntry=await openWs('steer-reconnected');api=wsEntry.remote;}
   else{assert.equal(failure,undefined);assert.equal(events.filter(event=>event.type==='steer_applied').length,steerDispose?0:1);assert.equal(events.filter(event=>event.type==='turn_completed'&&event.finishReason===(steerDispose?'model_error':'completed')).length,1);}
   if(steerDispose){await disposal;assert.equal(disposeDone,true);}
   const disk=await raw(),query=await steerQuery('settled'),saved=await steerReceipt('settled');
   const terminals=disk.filter(entry=>entry.type==='turn_result'&&entry.turnId==='steer-local');assert.equal(terminals.length,1);
   const facts=steerFacts(disk);assert.equal(facts.ledger.state,'terminal');
   assert.equal(query.record.state,'completed');assert.equal(query.record.result.finishReason,steerCancelled?'model_error':'completed');
   assert.equal(facts.ledger.resolution.outcome,steerCancelled?'cancelled':'completed');assert.equal(facts.ledger.resolution.result.type,steerCancelled?'aborted':'success');
   assert.equal(terminals[0].result.type,steerCancelled?'error':'success');
   const persistent=query.events.events.map(item=>item.event);
   assert.equal(persistent.filter(event=>event.type==='steer_applied').length,steerCancelled?0:1);assert.equal(persistent.filter(event=>event.type==='steer_unapplied').length,0);
   assert.deepEqual(events,persistent.slice(0,events.length));
   if(steerCancelled){assert.equal(terminals[0].result.errors.length,2);assert.ok(terminals[0].result.errors.every(error=>error.message==='Inbox item '+steerItem+' cannot be discarded in its current state.'));}
   assert.ok(steerObserved.every(row=>!alive(row.pid)));assert.equal(publishedRuntime.runtimeState,steerDispose?'disposed':'active');assert.equal(publishedRuntime.sessionLeases,steerDispose?0:1);
   const calls=modelCalls,replayed=await collect(steerRequest);assert.deepEqual(await raw(),disk);assert.equal(modelCalls,calls);assert.deepEqual(replayed,query.events.events.map(item=>item.event));assert.deepEqual(await steerQuery('after-retry'),query);
   await writeFile(join(root,'steer-original.json'),JSON.stringify({disk,query,saved}));
   const pathStorage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});await writeFile(join(root,'steer-original.jsonl'),await readFile(pathStorage.transcriptPath));await pathStorage.dispose();
   console.log('B_LOCAL_STEER_SETTLED '+JSON.stringify({pid:process.pid,modelCalls,replayed:replayed.map(event=>event.type),facts,resources:steerObserved.map(row=>({...row,alive:alive(row.pid)})),runtimeState:publishedRuntime.runtimeState,sessionLeases:publishedRuntime.sessionLeases}));
  }else{
   const original=JSON.parse(await readFile(join(root,'steer-original.json'),'utf8')),before=await raw();
   const cold=await steerQuery('independent-recovery');assert.deepEqual(before,original.disk);assert.deepEqual(await steerReceipt('independent-recovery'),original.saved);
   if(steerCrash){
    assert.deepEqual(cold.events,original.query.events);assert.equal(cold.record.state,'interrupted');
    assert.deepEqual(cold.record,{...original.query.record,state:'interrupted',revision:original.query.record.revision+1,updatedAt:cold.record.updatedAt});
    assert.equal(steerFacts(before).ledger.state,'incomplete');
   }else assert.deepEqual(cold,original.query);
   const calls=modelCalls,replayed=await collect(steerRequest);assert.deepEqual(replayed,cold.events.events.map(item=>item.event));assert.equal(modelCalls,calls);assert.deepEqual(await raw(),before);assert.deepEqual(await steerQuery('after-old-retry'),cold);
   if(steerCrash){
    assert.ok(!replayed.some(event=>['turn_completed','steer_applied','steer_unapplied','error'].includes(event.type)));
    assert.equal(wsEntry.frames.at(-1).final,true);assert.equal(wsEntry.frames.at(-1).code,'result_unknown');
    console.log('B_LOCAL_STEER_CRASH_RETRY '+JSON.stringify({pid:process.pid,entries:before.length,clientEvents:replayed,finalFrame:wsEntry.frames.at(-1),facts:steerFacts(before),modelCalls:modelCalls-calls}));
   }
   const input='Do not call tools. Reply only B_LOCAL_STEER_RESTART_OK.',events=await collect({runId:'steer-restart',message:input,sdkSessionConfig,timeoutMs:60000});
   assert.equal(events.filter(event=>event.type==='turn_completed'&&event.finishReason==='completed').length,1);assertHttpHistory(before,input);
   const after=await raw();assert.deepEqual(after.slice(0,before.length),before);assert.deepEqual(steerFacts(after),steerFacts(before));assert.deepEqual(await steerQuery('after-new-turn'),cold);assert.deepEqual(await steerReceipt('after-new-turn'),original.saved);
   const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});assert.ok((await readFile(storage.transcriptPath,'utf8')).startsWith(await readFile(join(root,'steer-original.jsonl'),'utf8')));await storage.dispose();
   const actual=requests.find(request=>request.messages.some(message=>JSON.stringify(message.content).includes('B_LOCAL_STEER_RESTART_OK')));assert.ok(actual);
   assert.equal(JSON.stringify(actual.messages).split(steerText).length-1,steerCrash?0:1);
   console.log('B_LOCAL_STEER_RESTART '+JSON.stringify({pid:process.pid,before:before.length,after:after.length,modelCalls,retryModelCalls:0,events,oldFacts:steerFacts(after),savedSteerOccurrences:JSON.stringify(actual.messages).split(steerText).length-1}));
  }
 }else if(autoProjectionBaseline&&mode==='first'){
  const events=await collect(autoRequest);await wsEntry.finished;const disk=await raw();
  const boundaries=disk.filter(entry=>entry.type==='control_boundary'&&entry.boundary.kind==='compact');assert.equal(boundaries.length,1);const boundary=boundaries[0];await assertSavedCompaction('baseline');
  const rows=(await readFile(join(root,'projection-observation.jsonl'),'utf8')).trim().split('\\n').map(line=>JSON.parse(line));
  const applied=rows.filter(row=>row.kind==='compact-apply-return'),attempts=rows.filter(row=>row.kind==='compact-apply-attempt'),ends=rows.filter(row=>row.kind==='loop-final');
  assert.equal(applied.length,1);assert.equal(attempts.length,1);assert.equal(ends.length,1);assert.equal(attempts[0].receiptId,boundary.runtimeCommit.receiptId);assert.equal(applied[0].receipt.commitReceiptId,boundary.runtimeCommit.receiptId);assert.equal(applied[0].revision,1);assert.deepEqual(applied[0].messages,readCompactSnapshot(boundary));
  const end=ends[0];assert.equal(end.aborted,false);assert.equal(end.stores.length,1);assert.equal(end.stores[0].snapshot.revision,1);assert.equal(end.stores[0].receipts.length,1);assert.equal(end.stores[0].receipts[0].commitReceiptId,boundary.runtimeCommit.receiptId);assert.deepEqual(end.stores[0].snapshot.messages.map(message=>message.value),readCompactSnapshot(boundary));
  if(autoCommitTimeline){
   assert.ok(rows.every((row,index)=>row.order===index+1&&row.pid===rows[0].pid));
   assert.ok(!rows.some(row=>['signal-abort','wire-cancel','commit-reject'].includes(row.kind)));
   const calls=rows.filter(row=>row.kind==='commit-call'),returns=rows.filter(row=>row.kind==='commit-return');assert.equal(calls.length,1);assert.equal(returns.length,1);
   const call=calls[0],returned=returns[0];assert.equal(call.operationId,'auto-local');assert.equal(call.commitOperationId,boundary.runtimeCommit.operationId);assert.equal(call.aborted,false);assert.equal(returned.ok,true);assert.equal(returned.aborted,false);assert.equal(returned.receiptId,boundary.runtimeCommit.receiptId);assert.ok(call.order<returned.order&&returned.order<attempts[0].order&&applied[0].order<end.order);
   if(autoCommitWire){
    const responses=rows.filter(row=>row.kind==='wire-commit-response');assert.equal(responses.length,1);const response=responses[0];assert.equal(response.ok,true);assert.equal(response.receiptId,boundary.runtimeCommit.receiptId);assert.equal(response.commitOperationId,call.commitOperationId);assert.ok(call.order<response.order&&response.order<returned.order);
    if(autoCommitPending){
     const pending=rows.filter(row=>row.kind.startsWith('pending-'));assert.deepEqual(pending.map(row=>row.kind),['pending-set','pending-get','pending-delete']);const [set,get,deleted]=pending;
     assert.equal(set.messageId,response.inReplyTo);assert.equal(set.operationId,'auto-local');assert.equal(set.commitOperationId,call.commitOperationId);assert.equal(get.messageId,set.messageId);assert.equal(get.found,true);assert.equal(deleted.messageId,set.messageId);assert.equal(deleted.deleted,true);
     assert.ok(call.order<set.order&&set.order<response.order&&response.order<get.order&&get.order<deleted.order&&deleted.order<returned.order);
    }
   }
  }
  assert.equal(disk.filter(entry=>entry.type==='compaction_completed'&&entry.turnId==='auto-local').length,1);assert.equal(disk.filter(entry=>entry.type==='turn_result'&&entry.turnId==='auto-local').length,1);assert.equal(events.filter(event=>event.type==='turn_completed').length,1);
  console.log('B_LOCAL_AUTO_PROJECTION_BASELINE '+JSON.stringify({pid:process.pid,rows,boundary:{entryId:boundary.entryId,receipt:boundary.runtimeCommit},facts:autoFacts(disk),eventTypes:events.map(event=>event.type),query:await autoQuery('baseline-settled')}));
  if(autoBaselineRestart){
   const query=await autoQuery('baseline-before-restart');assert.equal(query.record.state,'completed');assert.equal(query.record.result.finishReason,'prompt_too_long');
   await writeFile(join(root,'baseline-original.json'),JSON.stringify({query,disk}));const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});await writeFile(join(root,'baseline-original.jsonl'),await readFile(storage.transcriptPath));await storage.dispose();
  }
 }else if(autoCancel&&mode==='first'){
  let observed,triggered=false;
  probe=async()=>{
   const disk=await raw(),starts=disk.filter(e=>e.type==='compaction_started'&&e.turnId==='auto-local');
   assert.equal(starts.length,minimalCancel?0:1);if(!minimalCancel)assert.equal(starts[0].trigger,'auto');
   observed=descendants();assert.ok(observed.length>0);triggered=true;
   console.log('B_LOCAL_AUTO_DELTA '+JSON.stringify({pid:process.pid,preset:minimalCancel?'minimal':'legacy',entries:disk.length,facts:autoFacts(disk),observed}));
   if(autoSaved)return;
   if(autoCrash){
    const old=await autoQuery('before-host-crash');assert.equal(old.record.state,'running');
    await writeFile(join(root,'auto-crash-original.json'),JSON.stringify({query:old,disk}));
    const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});
    await writeFile(join(root,'auto-crash-original.jsonl'),await readFile(storage.transcriptPath));
    console.log('B_LOCAL_AUTO_CRASH_READY '+JSON.stringify({pid:process.pid,entries:disk.length,...assertAutoPending(disk)}));
    await writeFile(join(root,'first.ready.json'),JSON.stringify({pid:process.pid,mode,entries:disk.length,observed}));
    await new Promise(()=>{});
   }
   if(autoDispose){
    disposal=Promise.resolve(local.dispose()).then(async()=>{
     const disk=await raw();assertAutoSettled(disk);
     assert.equal(publishedRuntime.runtimeState,'disposed');assert.equal(publishedRuntime.sessionLeases,0);
     const resources=observed.map(row=>({...row,alive:alive(row.pid)}));assert.ok(resources.every(row=>!row.alive));
     const old=await autoQuery('dispose-resolve');assert.equal(old.record.state,'aborted');
     console.log('B_LOCAL_AUTO_DISPOSE_RESOLVED '+JSON.stringify({pid:process.pid,entries:disk.length,facts:autoFacts(disk),resources,runtimeState:publishedRuntime.runtimeState,sessionLeases:publishedRuntime.sessionLeases}));
     disposeDone=true;
    });
    await Promise.resolve();assert.equal(disposeDone,false);return;
   }
   await wsEntry.drop();
  };
  const events=[];let failure;
  try{for await(const event of api.submitTurn({...context,...autoRequest}))events.push(event);}catch(error){failure={code:error.code,message:error.message};}
  if(!triggered){const disk=await raw();console.log('B_LOCAL_AUTO_UNTRIGGERED '+JSON.stringify({pid:process.pid,events,failure,facts:autoFacts(disk),modelCalls,requests}));throw Error('auto summary delta not reached');}
  if(autoDispose){assert.equal(failure,undefined);await disposal;assert.equal(disposeDone,true);}
  else assert.match(failure?.message??'',/WebSocket closed/);
  await wsEntry.finished;
  const disk=await raw();
  assertAutoSettled(disk);assert.ok(observed.every(row=>!alive(row.pid)));assert.equal(publishedRuntime.runtimeState,autoDispose?'disposed':'active');assert.equal(publishedRuntime.sessionLeases,autoDispose?0:1);
  if(autoDispose){
   if(autoSaveDispose){assert.equal(events.length,7);assert.deepEqual(events.slice(2,6).map(e=>e.event),['compact_started','compact_completed','compact_started','compact_completed']);}else{assert.deepEqual(events.map(e=>e.type),['turn_started','input_accepted','agent_status','agent_status','turn_completed']);assert.equal(events[2].event,'compact_started');assert.equal(events[3].event,'compact_completed');assert.equal(events[3].detail.status,'failed');}
   assert.equal(events.filter(e=>e.type==='turn_completed').length,1);assert.equal(events.find(e=>e.type==='turn_completed').finishReason,'aborted_streaming');
   assert.ok(wsEntry.frames.filter(frame=>frame.type==='turn_completed').every(frame=>frame.sent));
   assert.equal(wsEntry.frames.at(-1).final,true);
   const query=await autoQuery('original-settled');await writeFile(join(root,'auto-dispose-original.json'),JSON.stringify({query,disk}));
   const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});await writeFile(join(root,'auto-dispose-original.jsonl'),await readFile(storage.transcriptPath));
  }else if(autoSaveDrop){assert.ok(events.length===5||events.length===6);assert.deepEqual(events.map(e=>e.type),['turn_started','input_accepted',...Array(events.length-2).fill('agent_status')]);assert.deepEqual(events.slice(2).map(e=>e.event),['compact_started','compact_completed','compact_started','compact_completed'].slice(0,events.length-2));await assertSavedCompaction('settled');const query={record:await local.gateway.runGet({...context,runId:'auto-local'}),events:await local.gateway.runEvents({...context,runId:'auto-local'})};assert.deepEqual(events,query.events.events.slice(0,events.length).map(item=>item.event));console.log('B_LOCAL_AUTO_SAVED_LOCAL_QUERY '+JSON.stringify({pid:process.pid,query,facts:autoFacts(disk)}));await writeFile(join(root,'auto-dispose-original.json'),JSON.stringify({query,disk}));const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});await writeFile(join(root,'auto-dispose-original.jsonl'),await readFile(storage.transcriptPath));}
  else if(!minimalCancel){assert.equal(events.length,3);assert.deepEqual(events.map(e=>e.type),['turn_started','input_accepted','agent_status']);assert.equal(events[2].event,'compact_started');}
  else assert.ok(!events.some(e=>e.type==='agent_status'&&e.event?.startsWith('compact_')));
  if(!autoDispose){assert.ok(!events.some(e=>e.type==='turn_completed'));assert.ok(wsEntry.frames.filter(frame=>frame.type==='turn_completed').every(frame=>!frame.sent));}
  if(autoProjection){
   const rows=(await readFile(join(root,'projection-observation.jsonl'),'utf8')).trim().split('\\n').map(line=>JSON.parse(line));const ends=rows.filter(row=>row.kind==='loop-final');assert.equal(ends.length,1);assert.equal(rows.filter(row=>row.kind==='compact-validate').length,1);assert.ok(!rows.some(row=>row.kind.startsWith('compact-apply')));const end=ends[0];assert.equal(end.aborted,true);assert.equal(end.result,'aborted');assert.equal(end.returnedMessages,17);assert.equal(end.stores.length,1);assert.equal(end.stores[0].snapshot.revision,0);assert.equal(end.stores[0].snapshot.messages.length,17);assert.equal(end.stores[0].receipts.length,0);
   if(autoCommitTimeline){
    assert.deepEqual(rows.filter(row=>!row.kind.startsWith('wire-')&&!row.kind.startsWith('pending-')).map(row=>row.kind),['compact-validate','commit-call','signal-abort','commit-reject','loop-final']);
    assert.ok(rows.every((row,index)=>row.order===index+1&&row.pid===rows[0].pid));
    const call=rows.find(row=>row.kind==='commit-call'),abort=rows.find(row=>row.kind==='signal-abort'),rejection=rows.find(row=>row.kind==='commit-reject');
    const boundary=disk.find(entry=>entry.type==='control_boundary'&&entry.runtimeCommit?.operationId===call.commitOperationId);
    assert.ok(boundary);assert.equal(call.operationId,'auto-local');assert.equal(call.aborted,false);
    const expectedAbort=autoSaveDrop?'aborted':'session_shutdown';assert.equal(abort.reason,expectedAbort);assert.equal(rejection.name,'SidecarAbortError');assert.equal(rejection.message,'Sidecar module call aborted.');assert.equal(rejection.aborted,true);
    if(autoCommitWire){
     assert.deepEqual(rows.filter(row=>!row.kind.startsWith('pending-')).map(row=>row.kind),['compact-validate','commit-call','wire-cancel','signal-abort','commit-reject','loop-final','wire-commit-response']);
     const cancel=rows.find(row=>row.kind==='wire-cancel'),response=rows.find(row=>row.kind==='wire-commit-response');
     assert.equal(cancel.operationId,'auto-local');assert.equal(cancel.reason,expectedAbort);assert.equal(response.ok,true);
     assert.equal(response.commitOperationId,boundary.runtimeCommit.operationId);assert.equal(response.receiptId,boundary.runtimeCommit.receiptId);assert.equal(typeof response.inReplyTo,'string');
     if(autoCommitPending){
      const pending=rows.filter(row=>row.kind.startsWith('pending-'));assert.deepEqual(pending.map(row=>row.kind),['pending-set','pending-delete','pending-get']);
      const [set,deleted,get]=pending;assert.equal(set.messageId,response.inReplyTo);assert.equal(set.commitOperationId,call.commitOperationId);assert.equal(set.operationId,'auto-local');
      assert.equal(deleted.messageId,set.messageId);assert.equal(deleted.deleted,true);assert.equal(get.messageId,set.messageId);assert.equal(get.found,false);
      assert.ok(call.order<set.order&&set.order<cancel.order&&abort.order<deleted.order&&deleted.order<rejection.order&&end.order<response.order&&response.order<get.order);
     }
    }
   }
   console.log('B_LOCAL_AUTO_PROJECTION '+JSON.stringify({pid:process.pid,rows}));
  }
  console.log('B_LOCAL_AUTO_SETTLED '+JSON.stringify({pid:process.pid,clientEvents:events,failure,entries:disk.length,facts:autoFacts(disk),resources:observed.map(row=>({...row,alive:alive(row.pid)})),runtimeState:publishedRuntime.runtimeState,sessionLeases:publishedRuntime.sessionLeases,frames:wsEntry.frames}));
  await wsEntry.close();wsEntry=await openWs('auto-reconnected');api=wsEntry.remote;
  await autoRetry('original-reconnected');
 }else if(autoBaselineRestart){
  const original=JSON.parse(await readFile(join(root,'baseline-original.json'),'utf8')),before=await raw(),old=await autoQuery('baseline-recovery-before');
  assert.deepEqual(before,original.disk);assert.deepEqual(old,original.query);await assertSavedCompaction('baseline-recovery');
  const oldOperation=before.find(entry=>entry.type==='agent_loop_operation_started'&&entry.operationId==='auto-local');assert.ok(oldOperation);
  const recoverLedger=entries=>new SessionAgentLoopOperationLedger({sessionId:sessionKey,transcript:{},restoredEntries:entries}).recover(oldOperation);
  const ledger=recoverLedger(before);assert.equal(ledger.state,'terminal');assert.equal(ledger.resolution.outcome,'failed');assert.equal(ledger.resolution.result.type,'error');assert.equal(ledger.resolution.messages.length,3);
  const replayed=await collect(autoRequest);assert.deepEqual(replayed,old.events.events.map(item=>item.event));assert.equal(modelCalls,0);assert.deepEqual(await raw(),before);assert.deepEqual(await autoQuery('baseline-after-retry'),old);
  const events=await collect({runId:'restart-local',message:'Reply only B_LOCAL_RESTART_OK.',sdkSessionConfig,timeoutMs:60000});
  assert.equal(events.filter(event=>event.type==='turn_completed').length,1);assert.equal(events.find(event=>event.type==='turn_completed').finishReason,'completed');
  const after=await raw();assert.deepEqual(after.slice(0,before.length),before);assertHttpHistory(before,'Reply only B_LOCAL_RESTART_OK.');await assertSavedCompaction('after-new-turn');assert.deepEqual(recoverLedger(after),ledger);assert.deepEqual(await autoQuery('baseline-after-new'),old);
  const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});const originalRaw=await readFile(join(root,'baseline-original.jsonl'),'utf8');assert.ok((await readFile(storage.transcriptPath,'utf8')).startsWith(originalRaw));await storage.dispose();
  console.log('B_LOCAL_AUTO_BASELINE_RESTART '+JSON.stringify({pid:process.pid,replayed:replayed.map(event=>event.type),retryModelCalls:0,before:before.length,after:after.length,oldLedger:{state:ledger.state,outcome:ledger.resolution.outcome,result:ledger.resolution.result.type,messages:ledger.resolution.messages.length},newTerminal:events.find(event=>event.type==='turn_completed').finishReason,oldQueryUnchanged:true,rawPrefixUnchanged:true,oldFacts:autoFacts(after)}));
 }else if(autoCancel){
  if(autoLedgerConsumer)await assertAutoLedgerConsumer(await raw());
  await autoRetry('recovery-loaded');
  const oldQuery=autoCrash||autoDispose||autoSaveDrop?await autoQuery('before-new-turn'):undefined;
  const before=await raw(),events=await collect({runId:'restart-local',message:'Reply only B_LOCAL_RESTART_OK.',sdkSessionConfig,timeoutMs:60000});
  const after=await raw();console.log('B_LOCAL_AUTO_NEW '+JSON.stringify({pid:process.pid,events,before:before.length,after:after.length,oldFacts:autoFacts(after)}));
  assert.equal(events.filter(e=>e.type==='turn_completed').length,1);assert.equal(events.find(e=>e.type==='turn_completed').finishReason,'completed');
  assert.deepEqual(after.slice(0,before.length),before);assertHttpHistory(before,'Reply only B_LOCAL_RESTART_OK.');
  if(autoCrash){
   const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});
   const beforeRaw=await readFile(join(root,'auto-crash-original.jsonl'),'utf8'),afterRaw=await readFile(storage.transcriptPath,'utf8');
   assert.ok(afterRaw.startsWith(beforeRaw));assert.deepEqual(await autoQuery('after-new-turn-exact'),oldQuery);
   await assertSavedCompaction('after-new-turn');
   console.log('B_LOCAL_AUTO_CRASH_AFTER_NEW '+JSON.stringify({pid:process.pid,rawPrefixUnchanged:true,oldQueryUnchanged:true,...assertAutoPending(after)}));
  }
  else {assertAutoSettled(after);if(autoSaveDispose||autoSaveDrop)assertAutoCancelledLedger(after,'after-new-turn');if(autoDispose||autoSaveDrop){await assertSavedCompaction('after-new-turn');const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});const originalRaw=await readFile(join(root,'auto-dispose-original.jsonl'),'utf8');assert.ok((await readFile(storage.transcriptPath,'utf8')).startsWith(originalRaw));assert.deepEqual(await autoQuery('after-new-turn-exact'),oldQuery);console.log('B_LOCAL_AUTO_DISPOSE_AFTER_NEW '+JSON.stringify({pid:process.pid,rawPrefixUnchanged:true,oldQueryUnchanged:true}));}}
  await autoQuery('after-new-turn');
 }else if(ordinary&&mode==='first'){
  let observed;
  probe=async()=>{
   observed=descendants();assert.ok(observed.length>0,'actual stdio loop child must be observed');
   console.log('B_LOCAL_ORDINARY_CHILDREN '+JSON.stringify({pid:process.pid,observed}));
   if(hostCrash){
    const disk=await raw(),old=await ordinaryQuery('before-host-crash');
    assert.equal(old.record.state,'running');
    assert.ok(!disk.some(entry=>entry.type==='turn_result'&&entry.turnId==='ordinary-dispose'));
    assert.ok(!disk.some(entry=>entry.type==='agent_loop_operation_terminal'&&entry.operationId==='ordinary-dispose'));
    console.log('B_LOCAL_HOST_CRASH_READY '+JSON.stringify({pid:process.pid,entries:disk.length,
     facts:disk.filter(entry=>entry.turnId==='ordinary-dispose'||entry.operationId==='ordinary-dispose')
      .map(entry=>({type:entry.type,sequence:entry.sequence,entryId:entry.entryId,operationId:entry.operationId,binding:entry.binding}))}));
    await writeFile(join(root,'first.ready.json'),JSON.stringify({pid:process.pid,mode,entries:disk.length,observed}));
    await new Promise(()=>{});
   }
   if(wsDrop){await wsEntry.drop();return;}
   if(wsLose)return;
   disposal=Promise.resolve(local.dispose()).then(async()=>{
    const disk=await raw();assert.equal(publishedRuntime.runtimeState,'disposed');assert.equal(publishedRuntime.sessionLeases,0);
    const terminals=disk.filter(e=>e.type==='turn_result'&&e.turnId==='ordinary-dispose');
    const resources=observed.map(row=>({...row,alive:alive(row.pid)}));
    assert.equal(terminals.length,1);assert.equal(terminals[0].result.type,'aborted');assert.ok(resources.every(row=>!row.alive));
    const operations=disk.filter(e=>e.type==='agent_loop_operation_terminal'&&e.operationId==='ordinary-dispose');
    assert.equal(operations.length,1);assert.equal(operations[0].outcome,'cancelled');
    const old=await ordinaryQuery('dispose-resolve');assert.equal(old.record.state,'aborted');
    assert.ok(old.events.events.some(e=>e.event.type==='turn_completed'&&e.event.finishReason==='aborted_streaming'));
    console.log('B_LOCAL_ORDINARY_DISPOSE_RESOLVED '+JSON.stringify({pid:process.pid,entries:disk.length,terminals,
     operations:operations.map(e=>({operationId:e.operationId,outcome:e.outcome,binding:e.binding,sequence:e.sequence})),resources,runtimeState:publishedRuntime.runtimeState,sessionLeases:publishedRuntime.sessionLeases}));
    disposeDone=true;
   });
   await Promise.resolve();assert.equal(disposeDone,false);
  };
  let events=[],disconnected;
  if(wsNetwork){
   try{for await(const event of api.submitTurn({...context,runId:'ordinary-dispose',message:'Print the numbers from 1 to 100, one per line.',sdkSessionConfig,timeoutMs:60000}))events.push(event);}
   catch(error){disconnected=error.message;}
   console.log('B_LOCAL_ORDINARY_CLIENT '+JSON.stringify({pid:process.pid,disconnected,clientEventCount:events.length,
    clientTypes:events.map(event=>event.type),
    textDeltas:events.filter(event=>event.type==='assistant_text_delta').length,
    terminalEvents:events.filter(event=>event.type==='error'||event.type==='turn_completed')}));
   if(!disconnected){const diagnostic=await raw();console.log('B_LOCAL_ORDINARY_UNTRIGGERED '+JSON.stringify({pid:process.pid,
    facts:diagnostic.filter(entry=>entry.turnId==='ordinary-dispose'||entry.operationId==='ordinary-dispose')
     .map(entry=>({type:entry.type,sequence:entry.sequence,outcome:entry.outcome,result:entry.result?.type,error:entry.error}))}));}
   assert.match(disconnected??'',/WebSocket closed/);await wsEntry.finished;
   const disk=await raw(),terminals=disk.filter(e=>e.type==='turn_result'&&e.turnId==='ordinary-dispose');
   const operations=disk.filter(e=>e.type==='agent_loop_operation_terminal'&&e.operationId==='ordinary-dispose');
   assert.equal(terminals.length,1);assert.equal(terminals[0].result.type,wsLose?'success':'aborted');
   assert.equal(operations.length,1);assert.equal(operations[0].outcome,wsLose?'completed':'cancelled');
   const resources=observed.map(row=>({...row,alive:alive(row.pid)}));assert.ok(resources.every(row=>!row.alive));
   assert.equal(publishedRuntime.runtimeState,'active');assert.equal(publishedRuntime.sessionLeases,1);
   assert.ok(!events.some(event=>event.type==='turn_completed'));
   if(wsLose){
    assert.equal(wsDropped,true);
    assert.ok(events.some(event=>event.type==='assistant_text_delta'));
    assert.ok(wsEntry.frames.filter(frame=>frame.type==='turn_completed').every(frame=>!frame.sent));
   }
   console.log('B_LOCAL_ORDINARY_WS_SETTLED '+JSON.stringify({pid:process.pid,disconnected,clientEventCount:events.length,clientTypes:events.map(event=>event.type),events,entries:disk.length,terminals,
    operations:operations.map(e=>({operationId:e.operationId,outcome:e.outcome,binding:e.binding,sequence:e.sequence})),resources,
    runtimeState:publishedRuntime.runtimeState,sessionLeases:publishedRuntime.sessionLeases}));
   await wsEntry.close();wsEntry=await openWs('ordinary-reconnected');api=wsEntry.remote;
   const original=await ordinaryQuery('original-before-retry'),beforeRetry=await raw(),calls=modelCalls;
   assert.equal(original.record.state,wsLose?'completed':'aborted');
   assert.ok(original.events.events.some(item=>item.event.type==='turn_completed'&&item.event.finishReason===ordinaryFinish));
   const retry=await collect({runId:'ordinary-dispose',message:'Print the numbers from 1 to 100, one per line.',sdkSessionConfig,timeoutMs:60000});
   assert.deepEqual(await raw(),beforeRetry);assert.equal(modelCalls,calls);
   assert.ok(retry.some(event=>event.type==='turn_completed'&&event.finishReason===ordinaryFinish));
   assert.deepEqual(await ordinaryQuery('original-after-retry'),original);
   console.log('B_LOCAL_ORDINARY_RECONNECTED_RETRY '+JSON.stringify({pid:process.pid,events:retry,entries:beforeRetry.length,modelCalls:modelCalls-calls}));
  }else events=await collect({runId:'ordinary-dispose',message:'Print the numbers from 1 to 100, one per line.',sdkSessionConfig,timeoutMs:60000});
  assert.ok(observed);if(disposing)await disposal;
  console.log('B_LOCAL_ORDINARY_DONE '+JSON.stringify({pid:process.pid,events,modelCalls,disposeDone}));
  await ordinaryQuery(disposing?'original-after-dispose':'original-reconnected');
 }else if(mode==='first'){
  let admission;
  probe=async()=>{
   const before=await raw(),calls=modelCalls;
   const events=[];
   for await(const event of local.gateway.submitTurn({...context,runId:'during-maintenance',message:'Reply only B_DURING_MAINTENANCE.',sdkSessionConfig}))events.push(event);
   const after=await raw();assert.ok(events.some(e=>e.type==='error'&&e.code==='SESSION_BUSY'));
   assert.equal(modelCalls,calls);assert.ok(!after.some(e=>e.turnId==='during-maintenance'));
   assert.deepEqual(after,before);admission={events,entries:after.length,modelCalls};
   console.log('B_LOCAL_ADMISSION '+JSON.stringify({pid:process.pid,...admission}));
   if(wsDrop)await wsEntry.drop();
   if(disposing){
    disposal=Promise.resolve(local.dispose()).then(async()=>{
     const disk=await raw(),results=disk.filter(e=>e.type==='turn_result'&&e.turnId==='manual-local');
     assert.equal(results.length,1);assert.equal(results[0].result.type,'aborted');
     assert.ok(!disk.some(e=>e.type==='control_boundary'&&e.boundary.kind==='compact'));
     assert.equal(publishedRuntime.runtimeState,'disposed');assert.equal(publishedRuntime.sessionLeases,0);
     let rejected;try{local.registry.resolve(root);}catch(error){rejected=error.message;}
     assert.match(rejected,/registry is disposed/);
     disposeDone=true;
     console.log('B_LOCAL_DISPOSE_RESOLVED '+JSON.stringify({pid:process.pid,entries:disk.length,results,
       runtimeState:publishedRuntime.runtimeState,sessionLeases:publishedRuntime.sessionLeases,rejected,
       facts:disk.filter(e=>e.type.startsWith('compaction'))}));
    });
    await Promise.resolve();
    assert.equal(disposeDone,false);
    console.log('B_LOCAL_DISPOSE_STARTED '+JSON.stringify({pid:process.pid,disposeDone}));
   }
  };
  let manual=[],disconnected;
  if(wsNetwork){
   try{for await(const event of api.submitTurn({...context,runId:'manual-local',message:'/compact',timeoutMs:60000}))manual.push(event);}
   catch(error){disconnected=error.message;}
   assert.match(disconnected??'',/WebSocket closed/);assert.equal(manual.length,0);
   await wsEntry.finished;
   const disk=await raw(),results=disk.filter(e=>e.type==='turn_result'&&e.turnId==='manual-local');
   assert.equal(results.length,1);assert.equal(results[0].result.type,wsLose?'success':'aborted');
   const boundaries=disk.filter(e=>e.type==='control_boundary'&&e.boundary.kind==='compact');
   assert.equal(boundaries.length,wsLose?1:0);
   assert.equal(wsEntry.frames.length,4);assert.ok(wsEntry.frames.every(frame=>frame.sent===false));
   console.log('B_LOCAL_WS_SETTLED '+JSON.stringify({pid:process.pid,disconnected,clientEvents:manual.length,entries:disk.length,
    results,boundaries:boundaries.map(entry=>({entryId:entry.entryId,sequence:entry.sequence,runtimeCommit:entry.runtimeCommit??null,snapshotMessages:readCompactSnapshot(entry)?.length})),
    facts:disk.filter(e=>e.type.startsWith('compaction')),runtimeState:publishedRuntime.runtimeState,sessionLeases:publishedRuntime.sessionLeases}));
   await wsEntry.close();wsEntry=await openWs('original-reconnected');api=wsEntry.remote;
  }else manual=await collect({runId:'manual-local',message:'/compact',timeoutMs:60000});
  assert.ok(admission,'real summary delta not observed');
  if(!wsNetwork)assert.ok(manual.some(e=>e.type==='agent_status'&&e.detail?.outcome===(disposing?'aborted':'compacted')),JSON.stringify(manual));
  if(queryRetry){await queryManual('original');if(!disposing)await retryManual('original-before-recreate','manual_compaction_failed');}
  if(disposing){
   await disposal;assert.equal(disposeDone,true);
   console.log('B_LOCAL_DISPOSE_DONE '+JSON.stringify({pid:process.pid,manual,modelCalls,recreateCalls}));
  }else if(!wsNetwork){
  const before=await raw();
  const events=await collect({runId:'after-maintenance',message:'Reply only B_LOCAL_AFTER_OK.',sdkSessionConfig,timeoutMs:60000});
  assert.equal(events.filter(e=>e.type==='turn_completed').length,1);assert.equal(events.find(e=>e.type==='turn_completed').finishReason,'completed',JSON.stringify(events));
  const after=await raw();assert.deepEqual(after.slice(0,before.length),before);
  assert.equal(recreateCalls,1);assertHttpHistory(before,'Reply only B_LOCAL_AFTER_OK.');
  if(queryRetry){await retryManual('original-after-recreate','reexecuted');await queryOrdinary('after-maintenance');}
  console.log('B_LOCAL_RECREATE '+JSON.stringify({pid:process.pid,manual,events,before:before.length,after:after.length,generations,modelCalls,recreateCalls}));
  }
 }else{
  if(ordinary){
   const old=await ordinaryQuery('recovery-loaded'),beforeRetry=await raw(),calls=modelCalls;
   const retry=await collect({runId:'ordinary-dispose',message:'Print the numbers from 1 to 100, one per line.',sdkSessionConfig,timeoutMs:60000});
   const afterRetry=await raw();assert.deepEqual(afterRetry,beforeRetry);assert.equal(modelCalls,calls);
   assert.equal(old.record.state,hostCrash?'interrupted':wsLose?'completed':'aborted');
   if(hostCrash){
    assert.ok(!retry.some(event=>event.type==='turn_completed'));
    assert.ok(!retry.some(event=>event.type==='error'));
    assert.deepEqual(retry,old.events.events.map(item=>item.event));
    const frame=wsEntry.frames.at(-1);assert.equal(frame.final,true);assert.equal(frame.code,'result_unknown');
    assert.ok(!afterRetry.some(entry=>entry.type==='turn_result'&&entry.turnId==='ordinary-dispose'));
    assert.ok(!afterRetry.some(entry=>entry.type==='agent_loop_operation_terminal'&&entry.operationId==='ordinary-dispose'));
    console.log('B_LOCAL_CRASH_RETRY '+JSON.stringify({pid:process.pid,clientEventCount:retry.length,clientTypes:retry.map(event=>event.type),
     finalFrame:frame,recovery:crashLedger(afterRetry)}));
   }else assert.ok(retry.some(e=>e.type==='turn_completed'&&e.finishReason===ordinaryFinish));
   assert.deepEqual(await ordinaryQuery('recovery-after-retry'),old);
   console.log('B_LOCAL_ORDINARY_OLD_RETRY '+JSON.stringify({pid:process.pid,state:old.record?.state,events:retry,before:beforeRetry.length,after:afterRetry.length,modelCalls:modelCalls-calls}));
  }
  const before=await raw();
  const events=await collect({runId:'restart-local',message:'Reply only B_LOCAL_RESTART_OK.',sdkSessionConfig,timeoutMs:60000});
  assert.equal(events.filter(e=>e.type==='turn_completed').length,1);assert.equal(events.find(e=>e.type==='turn_completed').finishReason,'completed',JSON.stringify(events));
  const after=await raw();assert.deepEqual(after.slice(0,before.length),before);
  assertHttpHistory(before,'Reply only B_LOCAL_RESTART_OK.');
  if(hostCrash){
   const old=await ordinaryQuery('crash-after-new-turn');assert.equal(old.record.state,'interrupted');
   assert.ok(!after.some(entry=>entry.type==='turn_result'&&entry.turnId==='ordinary-dispose'));
   assert.ok(!after.some(entry=>entry.type==='agent_loop_operation_terminal'&&entry.operationId==='ordinary-dispose'));
   console.log('B_LOCAL_CRASH_AFTER_NEW '+JSON.stringify({pid:process.pid,recovery:crashLedger(after),
    originalOperations:after.filter(entry=>entry.type.startsWith('agent_loop_operation_')&&entry.operationId==='ordinary-dispose')}));
  }
  if(queryRetry)await queryOrdinary('restart-local');
  console.log('B_LOCAL_RESTART '+JSON.stringify({pid:process.pid,events,before:before.length,after:after.length,modelCalls,generations}));
 }
 const disk=await raw();for(let i=1;i<disk.length;i++)assert.ok(disk[i].sequence>disk[i-1].sequence,'raw sequence must increase');
 const verification=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:sessionKey});
 try{
  let restored,restoreError;try{restored=await verification.restore();}catch(error){restoreError={code:error.code,message:error.message};}
  console.log('B_LOCAL_FORMAL_RESTORE '+JSON.stringify({pid:process.pid,mode,entries:restored?.entries.length,diagnostics:restored?.diagnostics,error:restoreError}));
  if(queryRetry&&!cleanRetryCase)assert.equal(restoreError?.code,'duplicate_turn_start');
  else{assert.equal(restoreError,undefined);assert.deepEqual(restored.diagnostics,[]);assert.equal(restored.entries.length,disk.length);}
 }finally{await verification.dispose();}
 const boundary=disk.find(e=>e.type==='control_boundary'&&e.boundary.kind==='compact'&&e.boundary.subtype==='compact_boundary');
 if((cancelledCase||ordinary||autoCrash||steerNetwork)&&!autoSaved)assert.equal(boundary,undefined);else assert.ok(boundary);
 const snapshot=boundary?readCompactSnapshot(boundary):undefined;
 console.log('B_LOCAL_DISK '+JSON.stringify({pid:process.pid,mode,entries:disk.length,sequences:disk.map(e=>e.sequence),boundary:boundary?.entryId??null,snapshotMessages:snapshot?.length??null,
  terminals:disk.filter(e=>e.type==='turn_result').map(e=>({turnId:e.turnId,type:e.result.type,sequence:e.sequence})),
  requests:requests.map(r=>({status:r.status,messages:r.messages.map(m=>({role:m.role,content:m.content}))}))}));
 for(const entry of wsEntries)await entry.close();
 await local.dispose();local=undefined;
 await writeFile(join(root,mode+'.ready.json'),JSON.stringify({pid:process.pid,mode,entries:disk.length}));
 if(mode==='first')await new Promise(()=>{setInterval(()=>{},1000);});
}catch(error){console.log('B_LOCAL_WORKER_ERROR '+JSON.stringify({pid:process.pid,code:error.code,message:error.message.slice(0,500),operator:error.operator,modelCalls,requests:requests.length}));throw error;
}finally{for(const entry of wsEntries)await entry.close();await local?.dispose();}
`;
function start(mode){const child=spawn(process.execPath,['--import','tsx','--input-type=module'],{env:{...process.env,B_LOCAL_ROOT:root,B_LOCAL_MODE:mode,B_LOCAL_BASE:providerBase},stdio:['pipe','pipe','pipe']});
 const record={child,out:'',err:'',done:undefined};record.exit=new Promise((r,j)=>{child.once('error',j);child.once('exit',(code,signal)=>{record.done={code,signal};r(record.done);});});
 child.stdout.on('data',d=>record.out+=d);child.stderr.on('data',d=>record.err+=d);children.push(record);child.stdin.end(worker);return record;}
async function stop(record){if(!record||record.done)return;record.child.kill('SIGKILL');await record.exit;}
async function ready(record,mode){const end=Date.now()+90000;while(Date.now()<end){
 if(record.done){console.log('B_LOCAL_FAILED '+JSON.stringify({workerPid:record.child.pid,exit:record.done,output:record.out,error:record.err.slice(0,2000)}));throw Error('worker exited '+JSON.stringify(record.done));}
 try{return JSON.parse(await readFile(join(root,mode+'.ready.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 await new Promise(r=>setTimeout(r,25));}throw Error('ready timeout '+record.err+' '+record.out);}
try{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const child=spawn('ssh',['-o','BatchMode=yes','-o','ExitOnForwardFailure=yes','-o','ConnectTimeout=10','-N','-L',
  '127.0.0.1:'+port+':127.0.0.1:8000','jinan40'],{stdio:['ignore','ignore','pipe']});
 ssh={child,err:'',done:undefined};ssh.exit=new Promise((r,j)=>{child.once('error',j);child.once('exit',(code,signal)=>{ssh.done={code,signal};r(ssh.done);});});child.stderr.on('data',d=>ssh.err+=d);
 const url='http://127.0.0.1:'+port+'/v1';providerBase=url;let live=false;
 for(let n=0;n<50;n++){try{const response=await fetch(url+'/models',{signal:AbortSignal.timeout(2000)});if(response.ok){live=true;break;}}catch{}
  if(ssh.done)throw Error(ssh.err);await new Promise(r=>setTimeout(r,100));}assert.ok(live);
 await writeFile(join(root,'pilotdeck.yaml'),[
  'schemaVersion: 1','agent:','  model: audit/Qwen3.5-27B','  maxContextTokens: 128','  maxOutputTokens: 128',
  ...(process.env.B_LOCAL_AUTO_CANCEL==='1'||process.env.B_LOCAL_AUTO_CRASH==='1'||process.env.B_LOCAL_AUTO_DISPOSE==='1'||process.env.B_LOCAL_AUTO_SAVE_CRASH==='1'||process.env.B_LOCAL_AUTO_SAVE_DROP==='1'||process.env.B_LOCAL_AUTO_SAVE_DISPOSE==='1'?['agentLoop:','  preset: legacy']:[]),
  'router:','  enabled: false','model:','  providers:','    audit:','      protocol: openai','      url: '+url,'      apiKey: not-used',
  '      timeoutMs: 45000','      retry:','        requestMaxRetries: 0','        streamMaxRetries: 0','      extraBody:','        chat_template_kwargs:','          enable_thinking: false',
  '      models:','        Qwen3.5-27B:','          capabilities:','            supportsStreaming: true','            supportsToolUse: true','            maxContextTokens: 128000','            maxOutputTokens: 8192','',
 ].join('\n'));
 const storage=createAgentProjectSessionStorage({projectRoot:root,pilotHome:root,sessionId:'b-local-maintenance'});
 try{
  for(let n=0;n<16;n++){const message={role:n%2?'assistant':'user',content:[{type:'text',text:'Durable history '+(n%2?'assistant':'user')+' turn '+Math.floor(n/2)+'.'}]};
   if(n===0)await storage.transcript.recordAcceptedInput('b-local-maintenance','seed',[message]);else await storage.transcript.recordDurableMessage('b-local-maintenance','seed',message);}
  const now=new Date().toISOString();await storage.transcript.recordTurnResult('b-local-maintenance','seed',{type:'success',sessionId:'b-local-maintenance',turnId:'seed',stopReason:'completed',usage:{},permissionDenials:[],turns:1,startedAt:now,completedAt:now});
 }finally{await storage.dispose();}
 if(process.env.B_LOCAL_AUTO_PROJECTION==='1')await writeFile(join(root,'projection-factory.mjs'),`
import {appendFileSync} from 'node:fs';
import {ContextStore} from '${src}agent/runtime/context/ContextStore.ts';
import {createSidecarExecution} from '${src}cli/pilotdeck-agent-loop-default-factory.ts';
import {AgentLoopSidecarServer} from '${src}agent/modules/transport/agentLoopSidecarServer.ts';
const stores=new Set(),path=${JSON.stringify(join(root,'projection-observation.jsonl'))};
let order=0;const record=row=>appendFileSync(path,JSON.stringify({pid:process.pid,order:++order,...row})+'\\n');
if(process.env.B_LOCAL_AUTO_COMMIT_PENDING==='1'){
 const originalCallModule=AgentLoopSidecarServer.prototype.callModule,observedMaps=new WeakSet();
 AgentLoopSidecarServer.prototype.callModule=function(...args){
  const call=args[1],pending=this.pendingCalls;
  if(call.module==='turn'&&call.payload?.operation==='commit_compaction'&&!observedMaps.has(pending)){
   observedMaps.add(pending);const keys=new Set(),originalSet=pending.set,originalDelete=pending.delete,originalGet=pending.get;
   pending.set=function(key,value){const result=originalSet.call(this,key,value);if(value.request.module==='turn'&&value.request.payload?.operation==='commit_compaction'){keys.add(key);record({kind:'pending-set',messageId:key,requestId:value.request.requestId,streamId:value.streamId,operationId:value.request.operationId,commitOperationId:value.request.payload.commitOperationId});}return result;};
   pending.delete=function(key){const result=originalDelete.call(this,key);if(keys.has(key))record({kind:'pending-delete',messageId:key,deleted:result});return result;};
   pending.get=function(key){const value=originalGet.call(this,key);if(keys.has(key))record({kind:'pending-get',messageId:key,found:value!==undefined});return value;};
  }
  return originalCallModule.apply(this,args);
 };
}
let commitOperationId,wireBuffer='';
if(process.env.B_LOCAL_AUTO_COMMIT_WIRE==='1')process.stdin.on('data',chunk=>{
 wireBuffer+=String(chunk);for(;;){const newline=wireBuffer.indexOf('\\n');if(newline<0)break;const line=wireBuffer.slice(0,newline);wireBuffer=wireBuffer.slice(newline+1);if(!line.trim())continue;let frame;try{frame=JSON.parse(line);}catch{continue;}
  if(frame.kind==='request'&&frame.method==='cancel')record({kind:'wire-cancel',operationId:frame.operationId,reason:frame.reason});
  if(frame.kind==='response'&&commitOperationId&&frame.payload?.receipt?.operationId===commitOperationId)record({kind:'wire-commit-response',inReplyTo:frame.inReplyTo,ok:frame.ok,receiptId:frame.payload.receipt.receiptId,commitOperationId});
 }
});
const snapshot=ContextStore.prototype.snapshot,validate=ContextStore.prototype.validate,apply=ContextStore.prototype.apply;
ContextStore.prototype.snapshot=function(...args){stores.add(this);return snapshot.apply(this,args);};
ContextStore.prototype.validate=function(operation,...args){stores.add(this);if(operation.type==='compact')record({kind:'compact-validate',revision:snapshot.call(this).revision,messages:operation.messages.length});return validate.call(this,operation,...args);};
ContextStore.prototype.apply=function(operation,...args){stores.add(this);if(operation.type==='compact')record({kind:'compact-apply-attempt',revision:snapshot.call(this).revision,receiptId:operation.commitReceiptId,messages:operation.messages.length});const receipt=apply.call(this,operation,...args);if(operation.type==='compact')record({kind:'compact-apply-return',receipt,revision:snapshot.call(this).revision,messages:this.messages()});return receipt;};
export default async input=>{
 const timed=process.env.B_LOCAL_AUTO_COMMIT_TIMELINE==='1';
 const abort=()=>record({kind:'signal-abort',reason:String(input.abortSignal.reason)});if(timed)input.abortSignal.addEventListener('abort',abort,{once:true});
 const wrapped=timed?{...input,async callModule(call){if(call.module!=='turn'||call.payload?.operation!=='commit_compaction')return input.callModule(call);commitOperationId=call.payload.commitOperationId;record({kind:'commit-call',operationId:call.operationId,commitOperationId,aborted:input.abortSignal.aborted});try{const response=await input.callModule(call);record({kind:'commit-return',ok:response.ok,receiptId:response.payload?.receipt?.receiptId,aborted:input.abortSignal.aborted});return response;}catch(error){record({kind:'commit-reject',name:error.name,message:error.message,aborted:input.abortSignal.aborted});throw error;}}}:input;
 const execution=await createSidecarExecution(wrapped),run=execution.loop.run.bind(execution.loop);execution.loop.run=async function*(...args){let result;try{const iterator=run(...args);for(;;){const next=await iterator.next();if(next.done){result=next.value;return result;}yield next.value;}}finally{if(timed)input.abortSignal.removeEventListener('abort',abort);record({kind:'loop-final',aborted:input.abortSignal.aborted,result:result?.result?.type,returnedMessages:result?.messages?.length,stores:[...stores].map(store=>({snapshot:snapshot.call(store),receipts:store.receipts()}))});}};return execution;
};
`);
 const first=start('first'),initial=await ready(first,'first');crashChildren=initial.observed??[];
 let overlapping;
 if(process.env.B_LOCAL_OVERLAP==='1'){overlapping=start('overlap');await ready(overlapping,'overlap');}
 await stop(first);assert.equal(first.done.signal,'SIGKILL');
 if(overlapping)await writeFile(join(root,'owner-exited.json'),JSON.stringify({pid:first.child.pid}));
 if(process.env.B_LOCAL_HOST_CRASH==='1'||process.env.B_LOCAL_AUTO_CRASH==='1'||process.env.B_LOCAL_AUTO_SAVE_CRASH==='1'||process.env.B_LOCAL_STEER_SAVE_CRASH==='1'){
  for(const child of crashChildren){
   const observeMs=Number(process.env.B_LOCAL_CHILD_OBSERVE_MS??5000);assert.ok(Number.isInteger(observeMs)&&observeMs>=5000&&observeMs<=75000);
   let present=true,nextSample=0;const observeStarted=Date.now(),end=observeStarted+observeMs;
   while(present&&Date.now()<end){try{process.kill(child.pid,0);}catch(error){if(error.code==='ESRCH')present=false;else throw error;}
    if(present&&Date.now()-observeStarted>=nextSample){
     let state;try{state=execFileSync('ps',['-p',String(child.pid),'-o','pid=,ppid=,stat=,etime=,command='],{encoding:'utf8'}).trim();}catch(error){state='ps exit '+error.status;}
     console.log('B_LOCAL_CRASH_CHILD_SAMPLE '+JSON.stringify({pid:child.pid,elapsedMs:Date.now()-observeStarted,state}));nextSample+=5000;
    }
    if(present)await new Promise(resolve=>setTimeout(resolve,25));}
   console.log('B_LOCAL_CRASH_CHILD '+JSON.stringify({pid:child.pid,aliveAfterHostExit:present,elapsedMs:Date.now()-observeStarted,observeMs}));
   if(present){
    process.kill(child.pid,'SIGKILL');let remains=true;const cleanupEnd=Date.now()+5000;
    while(remains&&Date.now()<cleanupEnd){try{process.kill(child.pid,0);}catch(error){if(error.code==='ESRCH')remains=false;else throw error;}
     if(remains)await new Promise(resolve=>setTimeout(resolve,25));}
    console.log('B_LOCAL_CRASH_CHILD_CLEANUP '+JSON.stringify({pid:child.pid,alive:remains}));assert.equal(remains,false);
   }
  }
  crashChildren=[];
 }
 console.log('B_LOCAL_FIRST '+JSON.stringify({parentPid:process.pid,workerPid:first.child.pid,exit:first.done,output:first.out,error:first.err}));
 if(overlapping)await ready(overlapping,'overlap-retried');
 if(process.env.B_LOCAL_AUTO_PROJECTION_BASELINE!=='1'||process.env.B_LOCAL_AUTO_BASELINE_RESTART==='1'){
 const recovery=start('recover'),timer=setTimeout(()=>recovery.child.kill('SIGKILL'),90000);let exit;
 try{exit=await recovery.exit;}finally{clearTimeout(timer);}
 if(overlapping){const overlapExit=await overlapping.exit;
  console.log('B_LOCAL_OVERLAP '+JSON.stringify({parentPid:process.pid,workerPid:overlapping.child.pid,exit:overlapExit,output:overlapping.out,error:overlapping.err}));
  assert.equal(overlapExit.code,0);}
 console.log('B_LOCAL_RECOVERY '+JSON.stringify({parentPid:process.pid,workerPid:recovery.child.pid,exit,output:recovery.out,error:recovery.err}));
 if(process.env.B_LOCAL_QUERY_RETRY==='1'&&process.env.B_LOCAL_DISPOSE!=='1'&&process.env.B_LOCAL_WS_DROP!=='1'&&process.env.B_LOCAL_WS_LOSE_RESULT!=='1'){
  assert.equal(exit.code,1);assert.match(recovery.out,/B_LOCAL_WORKER_ERROR .*"code":"duplicate_turn_start".*"modelCalls":0,"requests":0/);
 }else assert.equal(exit.code,0,recovery.err+' '+recovery.out);
 if(process.env.B_LOCAL_AUTO_HIGH_LEVEL_RETRY==='1'){
  assert.equal(exit.code,0);const highLevel=start('high-level-retry'),timer=setTimeout(()=>highLevel.child.kill('SIGKILL'),30000);let highExit;
  try{highExit=await highLevel.exit;}finally{clearTimeout(timer);}
  console.log('B_LOCAL_HIGH_LEVEL '+JSON.stringify({parentPid:process.pid,workerPid:highLevel.child.pid,exit:highExit,output:highLevel.out,error:highLevel.err}));assert.equal(highExit.code,0,highLevel.out+highLevel.err);
 }
 }
 console.log('B_LOCAL_GATEWAY_ASSERTIONS pass');
}finally{
 for(const child of children)await stop(child);if(ssh&&!ssh.done){ssh.child.kill('SIGTERM');await ssh.exit;}
 for(const child of crashChildren){try{process.kill(child.pid,'SIGKILL');}catch(error){if(error.code!=='ESRCH')throw error;}}
 await rm(root,{recursive:true,force:true});console.log('B_LOCAL_CLEANUP '+JSON.stringify({children:children.map(c=>({pid:c.child.pid,exit:c.done})),ssh:ssh?.done}));
}
JS
```
