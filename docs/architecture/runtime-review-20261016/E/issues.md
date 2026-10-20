# E 组问题记录

状态不替代统一台账。旧 AR 记录不可访问，所有新编号均待协调者去重，不虚构旧编号。

## 10-19 协调复核的目标差距

本节是既有协议目标的符合性差距索引，不新增或重编号E-01–E-26行为finding；26项confirmed/open和原始证据不变。上一版将A2A目标判不适用、manifest声明/校验缺失判证据不足不准确，按协调意见纠正。完整条款、装配/类/函数/行范围及复验见[coverage专项复核](coverage.md#协调复核目标与运行行为分开)。审查完成与产品实现通过仍分开。

| 目标差距 | 判定及具体差距 | 责任/复验 |
| --- | --- | --- |
| GAP-E-A2A（ME:433–451） | 不满足：A2A adapter/AgentCard发现、context/task身份映射、内容转换、状态/取消/等待及生命周期目标未实现。仅当前无绑定接口的运行实例行为不适用，目标不能从总体差距清单移除 | 由协调者指定领域A2A实现owner；E负责装配/adapter/外部投影边，不自动扩大C模型职责。实现后按A2A-T1–T5验证两端身份、重复/unknown、内容与四场景；sidecar/MCP不能替代 |
| GAP-E-MANIFEST（ME:157–175） | 不满足：现有sidecar manifest、CoreModuleBinding、HTTP manifest和scope/factory参数提供部分信息，但E各可替换模块的等价记录及创建前依赖版本/环/重复owner/能力类别校验不齐。MF-01/02/03/05/06/07从证据不足改为不满足，其余五项原不满足保留 | E装配owner与实际领域owner逐模块补齐等价声明和校验顺序，保留HTTP已有身份/contract/required method校验，不要求改现行wire。局部字段已存在不等全体通过；E-11/14/15/17等回滚反例联合复验 |

适用性核对：原分工外的Loop/渠道/provider内部交接、M20一次性CLI无长期service的卸载均保留限定理由；“未发布/未实现”只解释当前接口运行实例不存在，不能免除目标能力判定。其他专项不在本轮重审范围。

## 10-19 条款关联与责任处置

本表只将已有26项confirmed/open关联到[当前条款矩阵](coverage.md#10-19-当前符合性判定入口)，不新增问题、不修改优先级、不自动整改。每项结论均为对应条款**不满足**，允许作为审查最终结论保留；正文的“关闭须”是实施修后复验条件，不是等待整改后才可结束审查。C-ID的完整规范文件/行位于coverage权威表；原脚本、失败尝试与限制见[evidence目录](evidence.md#evidence-register)。历史AR去重仍为DOC-03证据不足，不能伪造原编号或联合签认。

| 问题 | 违反条款/检查点 | 保留owner与双方责任 | 修后复验（细节沿用原文） |
| --- | --- | --- | --- |
| E-01 | C-OWNER/C-COMPLETE；MP-7；M17.c.2；X11/X12 | E/M17传unknown；A/M03只保存确定结果；C/D核对原业务效果 | 8项原失败及实际部分发送/丢回复/ledger失败；不重执行、不造终态 |
| E-02 | C-LIFE；UNI-05/07；M09.a.2关联；X10 | E/AsyncHookRegistry拥有registration代次，旧句柄不拥有新实例 | 同ID双dispose顺序、complete/cancel/替换及幂等 |
| E-03 | C-METHOD/C-PERSIST；MP-7；M17.b.2；X12 | E admission按原operation核对；领域owner仍负责业务幂等 | 实际TCP active/terminal/unknown、旧新request、payload冲突、TTL |
| E-04 | C-COMPLETE/C-LIFE；M21.b.1/2；X13/X15 | E/Gateway完成交付和workspace释放；A的已提交结果不被尾错改写 | sync throw/async reject、已知success/error/unknown、队列/producer释放 |
| E-05 | C-IDENT/C-QUERY/C-TYPES/C-PROJECT；M21.c.2；X15 | E/SDK保留host project scope；Registry唯一run key来源 | defaults/显式/无project、同名run、分页及真实WS查询 |
| E-06 | C-QUERY/C-PERSIST/C-PROJECT；M21.c.1/2；X15 | E Registry/Gateway报告缺序；SDK传播gap/reasons，不补造完整 | 空/部分/中间缺页、停滞/回退/重叠cursor、文件内部缺序 |
| E-07 | C-LIFE/C-METHOD；M17.c.2；X12 | E/server拥有accepted前后的operation/controller/mapping清理 | accepted/stream写失败、EOF、状态/重复请求、后续操作、无未消费拒绝 |
| E-08 | C-FAIL/C-LIFE；UNI-02/04/07；M09.c.2；X10 | E/composition独占共享bus释放；子runtime只释放自身 | active consumer下config/file独立卸载、回滚、主尾事件；整体scope停止另判 |
| E-09 | C-METHOD(serial)/C-LIFE；M09.b.1；X10 | E/HookRuntime停止未开始项；A/B原触发方接收取消结果 | callback/command/HTTP/agent/prompt及host dispatcher；已开始效果不冒充撤销 |
| E-10 | C-FAIL/C-QUERY；MP-4；M19.b.2/c.2、M20.b.2；X13 | E/sink保存本批与新增loss，query只消费真实完整性 | flush await交错、后续flush、末尾水位/错误；不推断业务数据丢失 |
| E-11 | C-COMPLETE/C-LIFE/C-SUB；UNI-04/07/08；M21.a.1/2；X15/X14关联 | E/factory/Handle接入A/Session/TurnRunner/Loop/title/writer owner；storage独立释放 | 正式关闭/rollback/替换、continuable父子、迟到title；one-shot对照分开 |
| E-12 | C-OWNER/C-PROJECT/C-SDK；M21.b.1、M21.c.1/2；X15 | E/Registry/Gateway/SDK仅投影原终态；A保留已提交结果 | failed/abort/unknown及已知终态后尾错；live/durable/第二reader一致 |
| E-13 | C-WAIT/C-COMPLETE；M21.b.1/2；X11/X15关联 | E dialog原owner原子裁决消费/ack/settlement；D permission保留授权权 | 四dialog kind、真实工具等待、ack故障、重复/取消/恢复，Promise不悬空 |
| E-14 | C-LIFE/C-METHOD(parallel)/C-MEM；UNI-04/07；M21.b.2 | E资源包装配逐项捕获同步/异步disposer；C/D/Memory各释放自身 | sync throw不跳过后项、async reject对照、重复close、旧registry拒新调用 |
| E-15 | C-LIFE；UNI-04/07；M21.b初始化 | E未发布lease负责回滚；D/SessionExecutionHost登记/释放执行句柄 | generation marker故障后句柄释放、重试无conflict，失败仍可诊断 |
| E-16 | C-COMPLETE/C-SUB/C-LIFE；M21.b.2；X15 | E项目shutdown先取消child再等provider；C/模型与subagent provider释放lease | 正式LocalGateway后台run停机自动推进，含取消/非合作边界；不能依赖人工stop |
| E-17 | C-LIFE；M21.b初始化 | E/ProjectSessionFactory负责已创建storage；A/storage实现负责实际dispose | admission restore失败与普通resume对照、prepared/新storage各释放一次 |
| E-18 | C-LIFE；M17.c.2；X12 | E/server让EOF到达active operation/pending-call owner；socket关闭不是业务排空 | EOF与TCP close、abort、pending module-call拒绝、serve退出及无残留 |
| E-19 | C-IDENT/C-QUERY/C-REBUILD；M19.c、M20.a/b/c；X13 | E trace query要求可确定workspace scope；原owner不改变业务ID | 同session/turn/call双workspace显式/省略scope，结果及日志不混合 |
| E-20 | C-IDENT/C-QUERY/C-HISTORY；UNI-04；M19.a.1/c.2；X13 | E Gateway/store保留project/workspace授权范围；D实体源提供scope | 同session key双项目、无scope拒绝/授权、查询路由及SDK语义 |
| E-21 | C-QUERY/C-HISTORY；UNI-06/07；M19.c.1/2；X13 | E store按查询scope保留integrity，不让全局fault污染独立session | conflict/overflow/sequence三种故障、干净session对照和真实Gateway |
| E-22 | C-METHOD(serial)/C-LIFE；UNI-07；M09.b.1；X10 | E/HookRuntime先停接纳/等在途声明，再关AsyncHookRegistry | async返回与dispose/替换交错，声明有明确取消或完成，无晚注册异常 |
| E-23 | C-LIFE；UNI-07；M17.b.1边界；X12 | E/server/replay共同管理request/operation/delivery保留失效；不删仍需owner核对事实 | completed/failed/cancelled/unknown、TTL、后续操作、active与durable恢复 |
| E-24 | C-COMPLETE/C-LIFE；M21.b.2；C/M12公共模型边 | E public-host消费/close所有权；C/provider registry只释放已获取lease | return-before-next与已启动stream、HTTP close、registry.dispose、无provider执行 |
| E-25 | C-IDENT/C-REBUILD；MP-4尾段；M19.a.2/c.1/2；X13 | E共享producer拥有共同owner计数；外层delivery确认后再ended | child/remote与same-object、父继续写、最后release、query完整性和默认装配可达性 |
| E-26 | C-LIFE/C-SDK；UNI-07；M21.c初始化/卸载；X15 | E Query/transport拥有初始化事务及hosted hook/MCP补偿；Gateway保留业务admission | timeout/close/abort/pre-abort、strict/non-strict、迟到listener/submit、重复close；正式GatewayLoop0边界保留 |


## E-01 / P1 / confirmed / M17 ↔ M03 / X11 X12

### 问题与影响

sidecar operation 已存在但未确认终态，或发送/接受/状态核对/ledger 写入失败时，client 多条路径抛普通 Error。宿主 TurnRunner 仅对 typed unknown 跳过 finalization，普通错误则被转换为确定的错误 turn_result。调用者收到 turn_completed，Transcript 留下带提交收据的错误结果；远端副作用的真实终态仍可能未知。

### 双方依据

- `src/agent/modules/transport/agentLoopSidecarClient.ts:610–651`：recovered unknown 无 resolution、incomplete 抛普通 Error；recover/start/send 可直接拒绝；executeStarted 在 send resolve 后才设 true。
- 同文件 `704–736`：streamId 不存在跳过核对；核对失败被 catch 后重新抛原普通 transport error，不能携带未知结果分类。
- `src/agent/turn/TurnRunner.ts:584–607`：`runExecution` 内层 catch 已将非 typed unknown 转成 error result，并 yield turn_completed；这是本轮八项反例更早经过的错误归一入口，不能只修外层 catch。
- `src/agent/turn/TurnRunner.ts:320–341`：仅 isUnknownExecutionResult 保留 unknown；否则 createErrorResult，finalize，并发布 turn_completed。
- 规范：`agent-runtime-migration.zh.md:148–150,172–174`，unknown 不能伪造确定终态，原 operation 由 owner 核对。

### 本轮证据

`tests/agent/modules/D-sidecar-unknown-failures.spec.ts:10–111` 八项断言全部失败，均为 Missing expected rejection。追加只在内存替换测试断言的探针，保留生产对象及连接/ledger fixture，八项均确认 rejected=false、一个 error turn_result、一个 turn_completed；恢复前三项 executeCalls=0，其余=1。不是实际子进程或真实 provider 结果。

### 责任与关闭条件

M17 保留未知结果分类并传递原 operation 证据；M03 保持 typed unknown 不生成确定业务终态。修复授权不在本组。关闭须八项原始测试通过，且实际发送部分成功、acceptance 丢失、状态查询失败、ledger 写失败的真实 transport 场景验证未知结算、禁止副作用重试；联合重审 X11/X12，核对 D 组范围。没有证据可以关闭旧 AR。

## E-02 / P2 / confirmed / M09 async hook replacement

`src/extension/hooks/execution/AsyncHookRegistry.ts:66–84` 的 register 允许同 ID 替换，旧 registration.active getter 已返回 false，但旧 dispose 闭包自己的 active 仍为 true，直接 delete(id)，删除新 generation。源码探针 old=register(id)、current=register(id)、old.dispose() 后，current.active 从 true 变 false，list 从 1 变 0，complete 返回 false。pending hook 丢失，无法恢复响应。

现有 `tests/extension/callback-hook-executor.spec.ts:101–131` 只 dispose replacement，没有 dispose 旧句柄。对照 CallbackHookExecutor.register 45–48 已使用 identity guard。HookRuntime 当前自分配递增 ID（177–185），本轮没有证据表明该内部调用产生 ID 替换；问题边界是公开 AsyncHookRegistry 的重复注册/替换合同，不夸大为所有 hook 执行丢失。关闭须旧句柄幂等销毁不影响新 generation，补同 ID 两种销毁顺序、complete/cancel/dispose 组合验证。

## E-03 / P1 / confirmed / M17 / X12

`src/agent/modules/transport/agentLoopSidecarServer.ts:210–224` 只拒绝 active operation，首次结束后 controller 在 440–442 删除；ModuleOperationHost.accept（moduleRuntime.ts:27–45）对已完成 operation 返回旧 snapshot，但 server 忽略返回状态，312–319 再调用 factory/run。相同 operationId/requestId/idempotencyKey 的重复 execute 可再次触发模型、hook 或其他未另行去重的副作用，旧 operation status 却仍保留第一次 outcome。

探针使用真实 AgentLoopSidecarServer + PassThrough JSONL，先 hello，再 execute，等首个 final 和一个 setImmediate 保证 finally 完成后重发完全相同请求（只变 messageId）。输出 executions=2、finals=2。factory 的计数是注入副作用，无真实模型请求；server/operation host 是生产对象。初次探针在首个 final 写出但 finally 尚未清理时立即重发，只命中 active 拒绝，没有第二个 final，Node 退出 13；不是通过证据。

同一入口的过期 deadline 变体也复现：首个 execute 在 dispatch 前返回 `final failed DEADLINE_EXCEEDED`，随后 `status(requestId=q1)` 已是 `state=failed, outcome=failed`；使用同一 `operationId=o`、新 `requestId=q2` 和未过期 deadline 的重试仍返回 accepted 并最终 `completed`，factoryCalls=1。该路径证明 server 忽略 `ModuleOperationHost.accept` 返回的既有终态；它是 E-03 的另一 admission 入口，不另立问题。允许对已证明未启动的请求重试并不允许跳过原 operation 状态核对。

续审追加生产 AgentLoopSidecarTcpServer + 实际 localhost socket，采用相同请求顺序，仍输出 executions=2、finals=2，进程 exit 0；不是纯 PassThrough 行为。执行逻辑仍为注入计数，无真实模型或工具副作用。复跑脚本见 evidence.md。

责任：M17 的 execute admission 必须依据原 operation 状态重放/拒绝重复请求；业务 owner 仍负责其操作幂等，不能用 owner 端可能去重来接受 Loop 重跑。关闭须活跃/终态/unknown、同 request 和新 request、异 run/异 payload 冲突以及 retention 到期均有明确行为；真实 TCP 重复 execute 证明实际效果只发生一次。沿用 X12 双方验收，不自动重试 unknown。

## E-04 / P2 / confirmed / M21.b / X13 X15

`src/gateway/client/InProcessGateway.ts:1788–1796` 在 releaseWorkspace/releaseObservation 前直接调用可注入 afterTurnCompleted。同步异常使 submit 在已交付 turn_completed 后拒绝，且 workspaceAdmissions 永远保留旧 run，之后同 workspace 的其他 session 收到 workspace_busy。delivery.drained/detached 和 producer.ended 也不再发出。

探针用生产 Gateway、注入 session/router，workspaceId=same-workspace，回调 throw maintenance failed：首轮事件 [turn_completed] 后 iterator 抛 maintenance failed；第二 session 新 run 仅 [error code=workspace_busy]。正常 createLocalGateway:1483 的 callback 返回 async GatewayRuntimeRefreshBundle.afterTurnCompleted Promise，常规同步 throw 探针不是该默认实现；其 rejected Promise 仍未捕获。追加 async callback 探针：两轮均产生 turn_completed，workspace active map 最终为空，但每轮各产生一条 `unhandledRejection: async maintenance failed`。这确认默认 async 形态的 rejection 没有被 Gateway 接住；它不再阻塞 workspace 释放，但会逃逸为进程级诊断/策略风险。公开注入 Port 的同步异常隔离和异步 rejection 均已确认失败。

责任：Gateway 将非必需 post-turn maintenance 与必需 release/final observation 分开处理。关闭须同步 throw、async reject、正常返回都释放 workspace/producer，且不覆盖已确认业务结果；联合复验 X13/X15。未获修复授权，本组未改代码。

10-19 真实 localhost WebSocket/SDK 尾部续证（exit0）：生产 Session factory/TurnRunner/内存 Transcript、Router/InProcessGateway、GatewayWsConnection 与 SDK resource run 组合，Loop 仅注入 success generator。正常与 afterTurnCompleted 同步 throw 两案 Transcript 都只有一个 success turn_result。正常 wire 为 turn_completed(final=false) 后重复终态 final=true，SDK completed；throw 案已经发出同一非final completion，随后 WS catch 返回 response ok=false/gateway_request_failed，SDK 却把已接收结果改成 failed/post-turn tail failure。该后果同时扩展 E-12 的消费者终态保留责任，不新建编号。没有 FileRunRegistry/磁盘或真实 provider；同步 throw 是公开可注入 callback 故障，不是默认 async maintenance 的必然行为。清理均完成，没有把成功 transcript 解释为 delivery.drained 已完成。

## E-05 / P2 / confirmed / M21.c SDK mapping / X15

`packages/sdk/src/client.ts:3450–3470` 的 runs.result 在 run_get 中传递 input.projectKey/defaults.projectKey，但调用 readDurableRunEvents 时传入 validateRunReference 的返回值；该函数 311–316 仅保留 sessionId/runId。readDurableRunEvents 794–817 因 reference.projectKey 缺失而不给 run_events 传 projectKey。生产 FileRunRegistry.key（69–70）使用 projectKey + sessionKey + runId，Gateway.runEvents（2483–2484）按完整 key 查找，项目内已有 completed run 因此可能先查到终态，随后读输出却 RUN_NOT_FOUND；若无 projectKey 的同名 run 同时存在，还会读到另一 scope 的事件。

生产 createPilotDeckClientWithTransportFactory + 注入 transport 的两项探针分别使用 defaults.projectKey 和 input.projectKey。两者 run_get 都含 project-a、run_events 都没有 projectKey，runs.result 都返回异常 RUN_NOT_FOUND。追加真实 FileRunRegistry + InProcessGateway 的内嵌调用亦复现；再通过真实 localhost WebSocket、GatewayWsConnection、生产 createPilotDeckClient/GatewayTransport 复现：只有项目内run时返回 run_not_found；添加无项目同session/run的终态后，返回 completed、output=unscoped-answer，而项目内实际输出为project-a-answer。首轮网络探针因注入router缺sessionCount导致hello阶段异常exit1，补齐该只读fixture方法后两场景exit0；前次失败不计入通过。

责任：SDK 对同一个 run 的 get/events 保留同一 project scope，不能让只读映射改变唯一来源。关闭须默认项目、显式覆盖、无项目、同名 session/run 跨项目及多页输出经真实 Gateway/Registry 验证；保留原 run 状态与错误分类。本组未修复 SDK。

## E-06 / P1 / confirmed / M21.c SDK durable gap handling / X15

`packages/sdk/src/client.ts:794–817` 的 `readDurableRunEvents` 只根据 `events` 和 `nextSeq` 推进游标，忽略 Gateway `run_events` 返回的 `gap: true`。因此 `runs.result` 在 `run_get` 已报告 `state=completed`、`lastSeq>0` 时，遇到历史缺口会继续返回确定的 `status: "completed"`，并可能把缺口前的部分文本作为完整 output。

规范要求 sequence/history gap 不得静默忽略；无法证明最终状态或历史完整性时应保留 `result_unknown`/不可恢复语义（`docs/sdk/pilotdeck-sdk-development-sop.zh.md:541–551`、`docs/architecture/acp-integration-contract.zh.md:59`）。故障注入生产 SDK 入口探针：空页 `{events:[],nextSeq:0,gap:true}` 返回 `{status:"completed",usage,finishReason}`；部分页 `{events:[seq1 partial],nextSeq:1,gap:true}` 返回 `{status:"completed",output:"partial",...}`。两者均未保留 gap 或降级为未知。

追加生产SDK+注入transport六项（exit0）：中间gap返回onethree；gap=false的空页返回无output的completed；cursor停滞/回退分别返回partial/onetwo；只有seq3却gap=false返回tail；两页重叠seq1返回oneonetwothree。六项均为completed。读取循环在验证cursor前已append page，不核对逐条seq、重复项或lastSeq完整覆盖。这些是协议响应fixture证明的消费端行为，未证明真实FileRunRegistry产生了上述异常页；沿用E-06，不新增平行问题。

责任：SDK durable result 恢复必须传播 gap/缺页并 fail-closed，不能以 run projection 的 completed 状态补造完整输出。关闭须覆盖空 gap、部分页 gap、多页中间 gap、`nextSeq` 不前进/回退、缺序/重叠页及 project scope；有效重复页须按身份去重，无法恢复完整历史时返回 `result_unknown`/明确不可恢复错误且保留 sessionId/runId recovery hint。本组未修复 SDK。

E-06文件链补证（10-18，exit0）：先用生产FileRunRegistry.accept/append保存完整completed run，SDK经真实InProcessGateway读取baseline output=missing-tail；随后仅在临时快照删除seq1或全部events，保留lastSeq=3/result。真实Registry读盘→Gateway.runEvents→SDK分别返回output=tail和无output，均status=completed。Gateway `InProcessGateway.ts:2475–2495`只对afterSeq大于lastSeq报告gap，不检查内部缺序；Registry `RunRegistry.ts:92–102,274–281`按文件events直接投影。传输为内嵌适配器，无网络；这是显式文件损坏注入，不证明正常writer能生成缺口、不证明真实崩溃产物。E-06的共同关闭条件须覆盖文件缺失序列的两端检测，不能只让SDK信任gap标记；沿用ID。

## E-07 / P1 / confirmed / M17 sidecar accepted-send cleanup / X12

`src/agent/modules/transport/agentLoopSidecarServer.ts:224–286` 在 `operations.accept`、`requestOperations`、`abortControllers`、replay/stream 映射建立后，先发送 accepted response，之后才进入执行体的 `try/finally`。accepted response 的 `send` 若因连接写入失败而 reject，`handleExecute` 在进入统一 cleanup 前退出：执行 factory 未调用，operation 仍为 `running`，controller 和 request/stream/replay 映射仍可被 status/duplicate admission 看到；该 rejected promise 也未被 `serve` 消费。

生产 `AgentLoopSidecarServer` + 故障 `Writable` 探针（明确 `process.exit(0)`，exit0）输出：`executionCalls=0`；第二连接 `status(requestId=req-1)` 为 `state:"running"`；相同 operation 的后续 execute 返回 `OPERATION_ALREADY_ACTIVE`；捕获 `unhandledRejection` 为 `accepted delivery lost`。这是 accepted delivery failure 的独立边界，不与 E-03 终态重复 execute 合并。

责任：accepted response 投递失败必须在执行开始前完成 operation/controller/request/replay 清理或登记可核对的未知状态，并由 server 消费 rejection；不能留下永远 running 的 admission。关闭须覆盖 accepted 写失败、stream 写失败、输入 EOF、TCP socket close、active operation abort、pending module-call 拒绝、status/重复 execute 查询及后续新 operation，证明 transport 终止会触达业务 owner、无残留映射、无未捕获 rejection 且状态可恢复；本组未修复 sidecar。

## E-08 / P2 / confirmed / M09 ↔ M21.a / X10

`src/cli/SessionInteractionBundle.ts:145–191` 为主 `HookRuntime`、ConfigChange runtime 和 FileChanged runtime 注入同一个 `HookExecutionEventBus`。`attach` 在 `:286–315` 将 ConfigChange/FileChanged runtime 的 `dispose` 注册到 session scope；子 runtime 的 `HookRuntime.dispose()` 会在 `src/extension/hooks/execution/HookRuntime.ts:97–99` 调用共享 bus 的 `dispose()`，使仍在主 runtime 中运行的 hook 不再产生 observer 事件。

生产 composition 探针创建真实 `SessionInteractionBundle`、真实 `AgentRuntimeScope` 和真实 HookRuntime；主 `SessionStart` command hook 被阻塞在 ShellPort，随后触发 ConfigChange runtime，再开始 scope dispose，最后释放两个 shell 操作。主 hook 的业务结果仍返回 `response`，但共享 event observer 只收到 `SessionStart:started` 与 `ConfigChange:started`，没有 `SessionStart:response`；没有抛错，也没有诊断 gap。这证明子 runtime dispose 会静默截断主 runtime 的 volatile hook projection。该问题不改变 hook 业务结果，不与 E-02 注册代次删除合并。

责任：共享 observer bus 的生命周期必须由 composition owner 单独管理；子 runtime 只能停止自身接单和执行，不得关闭同 scope 仍在使用的共享 bus。关闭须覆盖主/ConfigChange/FileChanged 并发执行、任一子 runtime 先卸载、scope dispose 期间的主尾部事件，证明 observer 事件不被静默截断且所有 runtime 均可独立排空；本组未修复。

10-19 Gateway 投影边界校正与续证：`AgentRuntimeScope.ts:201–209,225–239` 在整体 teardown 时主动关闭 scoped live-event admission。因此前述 scope-dispose 原探针只证明共享 hook bus 被关闭，不单独证明 Gateway 在已停止接单后仍应投递尾部事件；关闭条件应区分 active consumer 与明确停止的 consumer，不要求 teardown 后继续广播。生产 `GatewaySessionLiveProjectionBundle.ts:80–109,124–142` 在 `ProjectSessionRuntimeBundle.ts:669–679` 选中，分别输出 native `agent_status` 和 SDK hook vocabulary。

新八场景内存组合（两种 format 各 control/config-first/file-first/scope-dispose，exit 0）：生产 SessionInteractionBundle、AgentRuntimeScope、GatewaySessionLiveProjectionBundle 配合受控 ShellPort/fetch，同时挂起主 SessionStart 与 SDK ConfigChange/FileChanged。只释放 attach 注册的 ConfigChange 或 FileChanged exact owned effect，scope/liveBus 均仍 active，主 observer 已 inactive；主两次 dispatch 业务结果均为 started/response、ShellPort 调用2次，但 native 只收到第一次 hook_execution_started，SDK 只收到第一次 hook_started。独立 control 均收到两组完整 started/completed，三个 runtime 的 observer 响应亦齐全。scope-dispose 对照 liveBus 已 disposed，明确不作为 active 投影丢失证明。这里只验证实际投影组件组合，未经过 WebSocket、SDK Query 或真实网络 hook，也没有证据表明正常主机提供独立卸载子 runtime 的公开命令。

启动回滚独立 probe（exit 0）：注入第二次 scope.own 拒绝，attach catch 会 reverse dispose 已收集子 runtime，使共享 bus 失效；active scope/liveBus 上已安装的 SDK projection 收不到之后主 SessionStart 的任何事件，而 ShellPort=1、业务 started/response。原异常正常抛回，ConfigChange unregister=1。该 fault-injection 表达 attach 回滚责任，不宣称正常 active scope 自发拒绝 own；正式 factory 随后是否整体销毁需独立核对。完整脚本、初次双投影装配造成重复事件的 harness 修正及边界见 evidence.md 本批 E-08 节。沿用 E-08、未新增 finding，E-09/E-22 和 X10 整体仍未验收。

随后正式 async factory 对照已补（exit 0）：`createAgentSessionWithStorageAsync` 配合真实 native memory-backed storage、scope/lifecycle，__configure 中按 production 顺序先安装 live projection 再 attach，并在第二 own 注入错误。await factory rejection 后 scope/liveBus disposed、persistence inactive，后续主 dispatch 明确拒绝 disposed，排除把上段 active stub 回滚外推为正式失败会话继续运行。已构造未发布 handle 仍 active、Loop/writer dispose=0，属于既有 E-11 初始化 rollback 漏释放，未关闭或新增问题。probe finally 显式补 Session/handle/storage 清理。

## E-09 / P1 / confirmed / M09 / X10

`src/extension/hooks/execution/HookRuntime.ts:137–208` 的 `runActive` 按 matcher 顺序串行执行，但循环体在每个 hook 返回后没有检查 `input.signal.aborted`，也没有停止接纳后续 matcher。`CallbackHookExecutor.execute` 会把已 abort 的 signal 传给当前 callback，却仍等待 callback 返回并把下一个 callback 送入执行。

生产 `HookRuntime` + `CallbackHookExecutor` 探针配置两个 callback hook：第一个 callback 阻塞，外部 abort 后释放它；第二个 callback 仍被调用且看到 `signal.aborted === true`。输出为 `calls=[first-start(false), first-end(true), second(true)]`，结果事件仍包含两个 hook 的 started/response；没有异常。该行为违反生命周期协议中 serial 取消后停止接纳后续项的要求，可能在取消窗口继续触发 hook 外部副作用；不与 E-08 observer 截断合并。

责任：HookRuntime 在每个串行 hook 边界检查取消并跳过未开始项，已开始项按其 executor 的取消/未知语义排空；关闭须覆盖 callback、command、HTTP、agent/prompt 及 sidecar host dispatch 的取消时序，证明未开始 hook 不再执行且已开始副作用不被伪造为已取消；本组未修复。

10-17 X10 组合追加：生产 HostLifecycleRuntime → default dispatcher.handlers.lifecycle → LifecycleRuntime → HookRuntime 的单次 dispatch 中，第一个 callback 触发 host abort，第二个仍执行且 signal.aborted=true；每项 dispatches=1，hookInput.sessionId 来自 host-session，而非 sidecar 提供的身份。该结果补证 E-09 跨 adapter 组合，不等于真实远端丢回复或全域精确一次验收。

Executor取消边界追加：真实localhost HTTP服务收到hook POST后abort，response连接关闭，HttpHookExecutor返回non_blocking_error；Agent/PromptHookExecutor注入runner收到同一signal，abort后runner成功返回时executor仍记success。native command取消约103ms返回cancelled。以上仅说明已开始操作的局部行为，未验证真实模型副作用；不把abort信号本身当成副作用已撤销，也不关闭E-09未开始hook仍被接纳的问题。

10-18 executor policy recheck：`callback-hook-executor.spec.ts`、`command-hook-executor.spec.ts`、`permission-hook-lifecycle.spec.ts`、`hook-execution-projection.spec.ts` 合计 `16/16` 通过；同一已 abort signal 的生产对照仍为 `command=cancelled`、`http=non_blocking_error`、`agent=success`、`prompt=success`。该复核只更新 E-09 的已启动副作用语义证据，不新增问题；未开始 serial hook 的取消 admission 反例仍是本 finding 的确认依据，真实 provider/跨进程取消及统一 projection policy 仍待验。

## E-10 / P2 / confirmed / M19 ↔ M20 / X13

`src/agent/runtime/observation/TraceStore.ts:49–57` 的 flush 先等待当前 tail、复制 dropped 范围，再 await integrity 的 mkdir/appendFile，最后无条件 dropped.clear。等待 integrity 写入期间 emit 可以增加新的 overflow 范围；最后的 clear 会把尚未写出的新增范围一并删除。

受控生产 sink 探针仅延迟第一次 integrity appendFile：capacity=1 时 emit sequence 1/2，1 入队、2 丢弃；启动 flush，等它复制 gap 2 并阻塞写入；再 emit 3/4，3 入队、4 丢弃；释放第一次写入并再次 flush。真实 JSONL 最终只有 record 1、record 3、integrity gap 2，没有 gap 4。查询仍是 incomplete/reconstructable=false（collector_loss、sequence_gap、producer_end_missing 等原因）；未复现虚假 complete 或业务数据丢失。该证据将原 flush pending 线索收窄为可重复的 overflow 记账遗漏，不与重复 integrity 行混为一谈。

责任：flush 只能清理已持久写出的 loss snapshot，等待期间新增 loss 必须保留到后续 flush；并发 flush 还须避免相互清空新增范围或重复写入同一范围；即使某个新 producer 的 started/业务/ended 全部 overflow，也必须保留可归属该 producer 的终态缺口诊断。关闭须验证同 producer 范围扩展、新 producer overflow、并发 flush、写失败和 producer end 交错后，真实文件与查询保留全部缺口。观察失败不改变业务结果；本组未修复。

补充边界：`RuntimeObservation.retainProducer()` 的 `producer.ended` 与普通记录共享 bounded sink。capacity=1 的源码探针中 terminal watermark 也被 overflow 丢弃，查询保守返回 `producer_end_missing`/`incomplete`，但 integrity 行重复写入；这是 E-10 已有 flush/水位缺口的补证，不新增问题编号。关闭条件仍需证明 producer end、loss snapshot 与并发 flush 的持久顺序。

## E-11 / P2 / confirmed / M21.a ↔ M21.b / X15

`src/agent/session/createAgentSession.ts:196–204,227–245` 为新建handle注入的onDispose只执行configuredDisposer和runtimeResources.dispose，没有调用session.dispose或TurnRunner.dispose。`AgentHandle.finishDispose:283–292`只调用该onDispose便把handle设为disposed；`asAgentHandle:429`遇到已有handle直接返回，因此Registry/Router不会再包一层Session释放。RuntimeBundle:316–334只释放storage、owned scope/projections，不拥有TurnRunner。结果是`AgentSession.dispose:289–292`→`TurnRunner.dispose:711–719`的disposed guard、后台标题abort、transcript.close与loop.dispose全部被绕过。

生产工厂直接探针：handle.dispose调用两次后handle和scope均disposed，calls只有configured.dispose；另行session.dispose才出现transcript.close、loop.dispose。进一步使用真实createGateway默认session工厂→SessionRouter→gateway.closeSession，注入loop/title generator与内存writer：正常turn_completed后closeSession返回，handle/scope均disposed，title signal.aborted=false，close/dispose计数均0；放行挂起标题后session_metadata从2增加为3，新增aiTitle=late gateway title。证明关闭确认后仍发生宿主metadata写入；未证明真实provider/磁盘已删除会话的影响。SDK/项目工厂也返回同一handle（Gateway.ts:78–84、ProjectSessionFactory.ts:181–205、SubagentSessionHost.ts:199–242），具体项目/子会话完整场景仍待联合复验。

责任：session装配owner应将Session/TurnRunner和创建的Loop纳入同一释放树，先使后台任务失效，再按依赖关系释放writer/storage/scope，且一个失败不跳过其他必需释放。关闭须经真实Gateway close/shutdown/replacement、父子session、重复释放及清理失败验证，证明Loop disposer确实执行、writer/storage释放不误伤借用资源、迟到标题不再写旧session。直接TurnRunner探针还显示transcript.close拒绝会跳过loop.dispose；这是同一释放链的附加边界，当前未独立立项。本组未修复。

启动回滚追加（exit0）：createAgentSessionWithStorageAsync的公开agentLoopFactory已返回带dispose的loop，__configure捕获context后抛错；原异常正常返回、scope已disposed，但loop.dispose与transcript.close计数均0，未公布handle仍active。`createAgentSession.ts:214–223`只回滚runtimeResources，未覆盖此前创建的Loop。探针结束手动释放捕获的session；不把该测试捕获的未公布handle当成外部已发布实例。该结果扩展E-11至初始化失败场景，不新增问题。

项目工厂追加（10-18，exit0）：真实createLocalGateway.registry.createSession，内部测试Loop仅带dispose计数、没有运行turn。handle.dispose重复后handleState=disposed、project sessionLeases=0、loopDisposes=0；local.dispose完成runtimeState=disposed仍为0，另行handle.session.dispose才变1。确认ProjectSessionFactory.composeDisposer:310–329释放prepared project/permission等资源并未补Session disposer；不把project lease归零或runtime disposed当Loop已释放。这里使用内部test factory，不是公开Loop provider或真实执行验收，未测标题/写盘；先前Gateway迟到标题证据单独保留。

10-19 storage 释放链与 A 组只读对照：`ProjectSessionStorage.ts:337–363` 的 dispose 先 flush runtime/checkpoint，再释放 checkpoint subscription、projection driver 和 persistence subscription，没有关闭 transcript；`SessionRuntime.ts:98–102,143–169` 的取消订阅只删除回调，后续 append 仍可提交到内存。E 独立内存 provider 探针确认 dispose 两次后两个 binding 均 inactive，迟到 metadata 使 runtime 从 1 条增至 2 条而 durable 仍为 1 条，sequence/parent 连续；不是磁盘丢失或新 finding。

只读对照 [A 的正式工厂证据](../A/evidence.md#2026-10-19-formal-factory-title-disposal-and-in-flight-save) 及 `A/artifacts/title-factory-disposal/run-VoXcGj`，与 A-DISPOSE-001 交叉引用：直接 session.dispose 的 native 案取消 title 且无迟到 metadata；Handle/native 和 save-entry/native 两案保留一个迟到内存 metadata、已 unlink 文件不重建；Handle/显式 JSONL writer 案则重建一个 metadata 文件。E 已读 A probe 1–151 及四份 report、provenance、stored verification，但没有执行 A probe/verifier，不继承其 4/4 或 A 台账状态为 E PASS。A 的 save-entry gate 不是 filesystem syscall 交错，显式 unlink 不是 Gateway delete。E-11 继续 confirmed/open；共同关闭仍需实际 Gateway delete/close/shutdown/replacement、旧/新 session 及父子 continuable/one-shot 的独立 writer/storage/scope 计数与 late-save fencing，不能用文件没有重建或 sidecar 已退出代替后台 owner 已释放。

10-19 E 独立 Router/native-storage 四分支补证（exit 0）：生产 `createAgentSessionWithStorage` → `SessionRouter`，以纯内存 persistence/checkpoint、synthetic Loop 和挂起 title provider 注入，分别走 `InProcessGateway.closeSession`、`router.shutdown`、dirty `getOrCreate` replacement。三条返回后旧 handle/scope 均 disposed，storageDispose=1、persistence inactive，但 writer.close=0、loop.dispose=0、titleAborted=false；放行 title 后旧 runtime 各多一条 metadata、durable 各零条。replacement 的新 runtime 仍为空，不能把旧 owner 未释放写成已观察到新 generation 污染。直接 `session.dispose` 对照为 titleAborted=true、writer.close=1、loop.dispose=1、无迟到 metadata；其 handle/scope 仍 active、storage 尚未释放，亦不能将单独 Session disposer 当完整资源树验收。完整脚本和输出见 evidence.md 的同名章节；这批没有文件 IO、真实 provider、正式 `createLocalGateway` delete 或父子链，不计测试 PASS、不新增编号。

10-19 父子组合补证（两个独立 probe，exit 0）：生产 GatewaySubagentRuntimeBundle/SessionSubagentContinuationBundle → manager → SubagentSessionHost → 正式 Session factory，内存 backend 和等待 abort 的 synthetic child Loop。父 handle.dispose 返回后 child signal 已 abort、manager.size=0，父子 handle/scope disposed、storageDispose 各1、binding inactive，但父子 writer.close/loop.dispose 各0。说明 child-first cancellation/handle drain 已发生，而 Session/Loop/writer owner 仍遗漏；不再把该局部取消边界列为完全无动态证据，也不将其写为完整父子释放通过。独立 one-shot production Port/provider/SubAgentSession 对照在 success、execution-throw、parent-abort 三态均 loop.dispose=1 → sidechain.dispose=1 → parent completion；取消 signal 确已触发，成功/取消分别有 success/aborted child turn result，execution-throw 无 child turn result。one-shot 自有 finally 不受本案相同缺口影响，不能从 continuable 外推 one-shot 泄漏；也不能从这三条局部路径关闭 E-16 background/observer 停机。无外部模型、文件 IO、真实 sidecar或正式 Gateway delete，完整脚本见 evidence.md。

## E-12 / P1 / confirmed / M21.b ↔ M21.c ↔ SDK / X15

### 问题与影响

一次确定失败的turn，实时与持久查询返回相反终态。生产TurnRunner在Loop抛错后保存error结果并发出turn_failed、turn_completed；兼容completion仅表示turn结束，其finishReason为model_error。FileRunRegistry先按error保存failed，随后被该completion覆盖为completed；SDK durable runs.result据此报告completed，丢失已有错误码和失败分类。消费者在实时观察与稍后查询间切换，就可能把失败当作成功。

取消变体同属终态投影分类丢失：生产源码stdio AgentLoop运行到模型Port后，由独立SDK控制连接调用runs.abort，模型signal确实aborted、Transcript保存aborted、Registry及durable查询均为aborted，但原live run.result返回completed/finishReason=aborted_streaming。SDK Query.next:1208–1213对所有result都写completed；只有调用该Query自身abort:1331–1340才本地设置aborted，因此无法正确表达其他客户端/控制连接发起的取消。该反例已从注入Loop扩大到真实stdio子进程；模型Port仍fixture，未使用真实外部provider。沿用E-12，不为同一结果映射缺陷新建编号。

### 两端依据与本轮证据

- `src/agent/turn/TurnRunner.ts:584–607`：非unknown错误生成error result、turn_failed和兼容turn_completed；`src/gateway/client/GatewayAgentEventProjector.ts:215–225,563–567`分别映射error与turn_completed，后者仅保留usage/stopReason。
- `src/gateway/client/InProcessGateway.ts:1155–1183,1623–1628,1718–1727`：普通error立即排入Registry，completion延后至pump排空，再持久追加；defer并未保留失败结果。
- `src/gateway/run/RunRegistry.ts:242–260`：failed不在阻止追加的终态集合中，turn_completed将任何非aborted_streaming分类为completed并覆盖record.result。
- `src/gateway/server/GatewayWsConnection.ts:138–169`的live final优先lastError；`packages/sdk/src/client.ts:1208–1221`保留首个error为failed。相对地，durable `3450–3478`看到result.type=turn_completed直接返回completed，即使finishReason=model_error、持久事件中有error。
- 同run真实localhost WebSocket探针exit0：Transcript result=error；live={status:failed,code:agent_invalid_state}；持久seq4=error、seq5=turn_completed/model_error；Registry state=completed；SDK durable=completed；第二Registry实例重读同文件仍completed。故障仅注入Loop.run抛错，Session/TurnRunner、Gateway、文件持久化与SDK均为生产代码；不是完整模型或打包SDK验收。

规范依据：`module-entity-contract.zh.md:499–514`要求最终投影与权威结果一致，`pilotdeck-sdk-development-sop.zh.md:693–704,724–725,904–910`要求终态分类保持原生语义并区分completed/failed/aborted/result_unknown。现有SDK durable fixture `packages/sdk/test/transport.test.ts:3707–3710,3743–3745`仅模拟孤立failed+error，不覆盖生产error后兼容completion序列。

### 责任与关闭条件

M21.b投影/交付owner与M21.c Registry owner须共同保留原失败分类；SDK结果映射须与同一权威结果一致，不可只依finishReason文本由调用方猜测。联合复验同一run的实时、durable、重新连接及文件重读结果，包含正常成功、确定错误、abort、unknown和交付失败，且不得以阻断后续completion而丢掉必须的收尾交付。abort须同时验证自身Query与另一控制连接/客户端，不能仅验证本地abort赋值。E-12是确定失败/取消的投影一致性问题；E-01是未知被确定结算，E-06是分页缺口，分别保留。本组未修复；原台账可访问后再去重。

10-19 SDK 已知终态被交付尾部覆盖（沿用 E-12）：`packages/sdk/src/client.ts:1208–1234` 首个 result/error 设置 terminalSeen/finalResult，但后续 stream.next 抛错进入 catch 后，terminalSeen=true 会落入 failed 分支，重新覆盖原 finalResult；result():1237–1248 吞迭代错误并返回被覆盖分类。`transport.ts:250–263` 将 stream 对应 response ok=false 变成 iterator failure；`:339–348` AsyncEventQueue 会先交付已排队事件、随后抛保存的错误。`GatewayWsConnection.ts:137–171,188–256` 正常逐事件先发 nonfinal，只有 submit iterator 正常结束才发 final；尾部异常则发 error response。这里不能通过提前关闭 Query 来绕过仍需交付的 SessionEnd/hooks。

两个独立 probe：其一生产 createQueryWithTransport + transport fixture 的3种终态（success/business-error/result_unknown）×3种尾部（normal/transport_error/server_error），九场景 exit0。正常分别 completed/原业务failed/unknown+recovery；尾部错误一律改成 failed，新code替换原code，success output与unknown recovery均丢失。其二上述 E-04 真实WS/正式Session内存组合 exit0，success结果已保存且已交付completion，SDK仍因post-turn callback throw变failed。后者不是模拟协议帧，前者则只证明公开SDK消费语义，不把 fixture 的三分类外推真实默认Gateway全部路径。规范依据 module-entity:513,562,615–617 及 SDK SOP:246,367,694,724,905–909，交付错误应独立表达，保留已确认结果或未知分类。新关闭窗口须覆盖终态后socket close、error response、timeout、cleanup/delete失败和正常stream尾部，并联合核对原错误码/usage/output/recovery、owner保存次数及SDK live/durable；E-04自身资源释放仍独立关闭。无修复、无新增finding，X15未验收。

## E-13 / P1 / confirmed / M21.b ↔ 原生交互等待 / X11排空关联

### 问题与影响

live dialog的有效答复在bus消费之后、原生Promise resolve之前，仍须等待恢复记录ack。公开recovery-only store的list临时失败即使没有恢复记录也会使ack抛错；bus已删等待项，channel的onSettled又已删除journal/store，答复无法重试送达，后续abort亦找不到原等待项，工具Promise悬空。实际request_user_input的turn因此不能继续。X11是受影响的宿主排空边界，不把dialog RPC算成M17 wire反例。

### 两端依据与本轮证据

- `src/gateway/client/InProcessGateway.ts:2623–2649`先consumeForResponse，再await acknowledgeRecoveredUserDialog，最后resolve；中间拒绝没有restore/reject/resolve收尾。
- `src/gateway/user-dialog/GatewayUserDialogBus.ts:119–133,219–225`消费即onSettled并删entry/lease；`GatewayUserDialogChannel.ts:147–176,195–221`异步settle删除持久等待，cancel只resolve再次consume得到的entry。已被消费的entry丢失后，signal虽触发user_dialog_cancelled事件，原Promise仍无结算路径。10-18 直接生产 probe 对 input/select/confirm/form 四类均得到 `status=pending`、`pendingAfterResponse=false`、bus pending count=0。
- `src/cli/createLocalGateway.ts:1408–1410`接真实Registry；`ProjectRuntimeRegistry.ts:529–545,708–742`ack调用load，后者即使journal已空仍await store.list。`GatewayUserDialogStore.ts:51–56`明确允许省略live协议的recovery-only store；这不是注入一个不合法Port。另行 owner-claim probe 中 claim=false 会明确 reject，但 journal 记录保留，需与 ack-failure 的消费后丢失路径分开验证 recovery。
- `ProjectSessionRuntimeBundle.ts:638–652,839–891`为真实Session创建channel/journal/store；`src/tool/builtin/requestUserInput.ts:75–82`await该channel并传入原turn signal。真实createLocalGateway/默认Session/AgentLoop/input工具探针exit0：afterFailure={pending:0,stored:0,turnState:running,modelCalls:1}；retry.delivered=false；abort后300ms仍turn running/abort pending、无terminal、收到1次cancelled；dispose再等300ms仍pending。

补充直接channel探针同样得到settlement=pending，重试及controller.abort+bus.rejectSession后仍pending。生产工具探针的model为确定性fixture，store仅通过公开put/list/remove注入list故障；未强制指定sidecar、无外部provider。取消/停机的动态证据限各300ms观察，不能声称测得无限等待；丢失entry及缺少结算路径由上述源码和直接Promise探针共同支持。探针显式退出，不把exit0误写成正常dispose成功。

规范依据：`module-entity-contract.zh.md:454–469,562–568`要求答复关联原等待owner、接受/消费边界明确及取消/卸载排空；`GatewayUserDialogBus.ts:115–117`现有注释也声明原生abort/cleanup不应被renderer阻塞。既有`tests/sdk/agents-e2e.spec.ts:4325–4407`正常input路径1/1通过，无store故障，不覆盖本例。journal/HTTP store测试体已读但本批未执行，不用它们证明组合链通过。

### 责任与关闭条件

Gateway交互协调、channel等待owner和Registry恢复投影owner应保证：恢复投影失败后原生等待仍可结算或明确保留可重试状态，不留下已移除且无法取消的Promise；不可只吞ack错误后伪造持久确认。联合复验put/list/remove/ack失败、答复与abort竞争、重试、lease和recovery-only/live两类store，包含input/select/confirm/form，并证明实际工具、turn、abort RPC及close/dispose按声明边界结束。该问题发生在active工具等待，区别于E-11遗漏Session/Loop disposer和E-04 post-turn清理异常。本组未修复，原台账仍待去重。

## E-14 / P2 / confirmed / M21.a/b项目资源装配与卸载

### 问题与影响

项目资源包试图用Promise.allSettled隔离清理失败，但先同步调用各disposer来构造数组。公开RouterSessionCustomRouterPort.dispose(): void抛错时，数组未完成、allSettled未被调用，后面的execution world、Router、model provider和memory disposer均跳过；已启动的前项也失去本层聚合。Registry仍在finally把runtimeState写disposed，重复dispose只返回缓存的拒绝，LocalGateway则warn后正常返回。旧generation的model registry仍可接纳新stream，不能由disposed标记或local.dispose返回推断停止接单/完整释放。

### 两端依据与本轮证据

- `src/router/session/RouterSessionCustomRouterPort.ts:14–20`声明同步dispose，`src/cli/createLocalGateway.ts:294–295,762`和`ProjectRuntimeRegistry.ts:1413`公开装配该provider；同步抛错是合法Port失败方式。
- `src/cli/ProjectRuntimeResourcesBundle.ts:402–430`缓存disposal Promise，418在Promise.resolve参数求值时同步调用custom-router disposer，422–424及430后续释放尚未开始；内层无catch/finally恢复这些必需步骤。
- `ProjectRuntimeRegistry.ts:439–448`无论resourcesBundle是否失败都标disposed；`LocalGatewayLifecycleBundle.ts:62–65,79–87`捕获Registry拒绝只warn，继续完成外层停机。该warn语义已有登记，本例进一步证明其包内仍有资源未停止接单。
- 真实createLocalGateway/Registry/resources bundle，公开custom-router factory注入同步throw，execution world为生产Node实现加释放计数，model/memory为无网络fixture：afterFirst={custom:1,world:0,model:0,memory:0}，重复bundle.dispose及local.dispose后计数不变，runtimeState=disposed，保留model registry新stream仍产出1个event。async-reject对照={custom:1,world:1,model:1,memory:1}、stream被拒绝；两组exit0。
- 另从正常运行直接调用local.dispose（此前不调用registry/bundle dispose），得到localDispose=resolved、runtimeState=disposed、providerDisposed=0、postDisposeStreamed=1，exit0。最后手动关闭留存provider/world/Router/LSP并删除临时目录，不把手动cleanup当产品路径成功。

规范依据：`module-entity-contract.zh.md:205–211,595–598`要求已绑定provider排空、停止接单、幂等关闭与释放状态真实，不能确认资源释放时不伪造disposed。本例没有网络/model/tool副作用，只证明资源owner调用和新stream admission。既有model-provider-runtime-lifecycle测试420–437（正常幂等）及798–830（execution world async拒绝仍清shared state）本批2/2通过，不覆盖同步disposer求值失败。

### 责任与关闭条件

ProjectRuntimeResourcesBundle负责隔离每个disposer的同步异常与异步拒绝，等待已经开始的清理、继续其他必需步骤并聚合失败；Registry/LocalGateway须保持可诊断的失败状态，不能仅凭finally标记证明全树释放。联合复验custom-router/compaction/title/LSP/world等每个位置的同步throw、异步reject与多项失败，证明model停止新admission、在途stream排空、memory/world仍被调用及重复关闭共享结果。E-14是项目generation包内异常短路，区别于E-11未装配Session/Loop disposer和E-04 post-turn异常。本组未修复，原台账可访问后去重。

## E-15 / P2 / confirmed / M21.b会话创建回滚 ↔ session execution lease

### 问题与影响

createSessionExecution先成功acquire执行句柄，再创建control目录并写generation marker，最后才返回release回调。文件系统写入失败会直接退出，局部lease未释放；上层compose尚未取得该回调，只能撤销project/permission lease。会话创建已报失败，但执行资源及Host active占用保留，即使文件故障消失，同一session仍无法重试创建。

### 两端依据与本轮证据

- `src/cli/ProjectRuntimeResourcesBundle.ts:299–330`读marker失败按0处理，327 acquire成功，328–329 mkdir/writeFile失败没有finally释放；330的release未交付。
- `src/cli/ProjectSessionRuntimeBundle.ts:216–225,716–719`在await返回后才把execution release加入资源包，catch只能释放已登记项；`ProjectRuntimeRegistry.ts:402–414`project lease因此正常减为0，不表示执行句柄已清理。
- `src/sandbox/SessionExecutionLease.ts:21–34,42–56`保存handle并依赖release调用dispose；`SessionExecutionProviderHost.ts:34–45`在handle.dispose后才删除active key，创建成功后的marker错误不会走provider.createSession的拒绝回滚。
- 生产createLocalGateway→Registry→ProjectSessionRuntimeBundle→resources→Lease→Tracking→Host，公开provider fixture返回真实Node execution world。临时generation路径预建为目录，实际writeFile返回EISDIR；afterFailure={create:1,handleDispose:0,providerDispose:0,sessionLeases:0}。删除目录后原context重试仍session_conflict，计数不变；最终local.dispose调用fixture provider.dispose，才得到handleDispose=1/providerDispose=1，正常exit0。没有启动模型、工具或真实sandbox进程。
- 同一故障路径通过公开`gateway.executionEntitiesQuery({sessionKey})`观察到`create started/confirmed`而没有`dispose`，查询仍标`completeness=process_local`；实际handle dispose=0，最终全局provider.dispose才调用fixture句柄清理。正常路径对照为create started/confirmed+dispose started/confirmed，不能用正常观测补造失败回滚。

契约依据：`module-entity-contract.zh.md:52–60`分别规定Host绑定、Lease获取/释放和provider资源职责，`:69,106,595–598`要求观测为有界副本、失败保留真实占用/释放语义。execution_entities的confirmed只证明provider create调用返回，不能证明marker之后的session assembly或lease已交付；本例把观测与资源权威状态分叉直接暴露。仅确认失败创建缺少本地资源回滚及阻塞重试，不声称磁盘故障必然造成OS进程泄漏。与E-11的Loop/writer装配遗漏、D/SEP-08的Host整体停机不排空句柄分别保留；此探针特意使provider全局dispose真正释放所有句柄，说明即使全局停机可清理，本地失败仍残留。原统一台账缺失，仍待跨组去重。

### 责任与关闭条件

项目会话执行装配owner须在acquire成功到release交付间承担失败清理，保留原创建错误并诊断清理失败；不得提前消除仍在运行的provider占用。联合复验marker read/mkdir/write失败、正常marker写入、释放失败、并发同session、取消及重试，证明失败创建结束后句柄已确认释放或占用可诊断、同session恢复后可重新创建，且新旧generation不混用。本组未修复。

## E-16 / P2 / confirmed / M21.b停机 ↔ one-shot后台子运行排空

### 问题与影响

LocalGateway停机先await subagentProviders.dispose，再关闭SessionRouter和ProjectRuntimeRegistry。后台one-shot child持有该provider的run lease，直到自身run结算并dispose；给child发送abort的backgroundSubagents.shutdown却在后面的Registry.disposeRuntime才调用。因此一个正常等待AbortSignal的后台child也会使停机卡在前面的provider drain，无法到达取消步骤。

### 两端依据与本轮证据

- `src/cli/LocalGatewayLifecycleBundle.ts:49–67`按manager→providers→router→project runtimes顺序await；continuable manager不拥有独立one-shot后台run。
- `src/cli/ProjectSessionRuntimeBundle.ts:435–464`把background/observer launcher接入runtime.backgroundSubagents；`OneShotSubagentPort.ts:79–95`将background signal传给fork，`:164–197`创建SubAgentSession并await run。
- `src/agent/sub/SubAgentSession.ts:95–115`通过named provider start，await run.result后finally dispose；`SubagentProviderRegistry.ts:163–195,256–275,373–393`只有run.dispose才release，registry.dispose等待activeRuns归零且不会主动给run发送abort。
- `src/cli/ProjectRuntimeRegistry.ts:439–448`在后续project dispose才shutdown；`BackgroundSubagentRuntime.ts:101–121`的stop负责controller.abort，shutdown逐项stop。子模型等待的signal已由生产fork/sidecar/host model链实际传到fixture。
- 真实createLocalGateway/default Session/AgentLoop及原生agent工具启动SDK background definition，父turn已completed、child已进入模型Port。调用local.dispose后300ms：shutdownResolved=false、childAborted=false、childExited=false、taskStatus=running、runtimeState=active。随后调用公开gateway.stopBackgroundTask，返回stopped=true/status=cancelled，childSignal变aborted、childExited=true，原shutdown正常完成、runtimeState=disposed。进程正常exit0，未强制退出。

这是生产停机顺序导致取消不可达，不是provider拒绝响应取消；fixture会在收到abort时立即退出。300ms仅为动态观察窗口，不声称测得永久等待；等待依赖环由源码、signal实证与手动stop解除共同支持。外部模型/不合作进程、真实子进程部署与observer停机尚未复验，不把observer相同装配直接计动态通过。已有background正常stop测试在finally停机前先手动stop，observer测试先release，不能覆盖本例。E-11是Session/Loop disposer遗漏；E-16即使父turn已结束仍发生于独立后台run，不合并为同一释放节点。

### 责任与关闭条件

LocalGateway/项目后台任务owner须在等待provider run lease之前停止新后台绑定，并向已有后台/observer运行送达取消，再等待其业务与持久化尾部、run disposer、provider及project资源按依赖排空。联合复验父turn结束后后台运行、observer、启动中、挂起模型/工具、多个project、重复dispose与cleanup失败；既不提前释放仍在使用的provider，也不要求用户另发stop才能停机。本组未修复；A/B/C/D当前问题文本未找到同触发点，统一旧台账仍待去重。

## 既有问题引用

| ID | 本组关联 | 本轮状态 |
| --- | --- | --- |
| TRACK-01/02 | M19/M20 通用历史、跨进程实体汇聚和真实业务 envelope 接入 | 引用原问题；内存试点和观测 JSONL 不代表实现完成 |
| TRACK-03/04 | createLocalGateway 注入 store；兼容 execution_entities_query 缺口原因 | 引用原问题，不重复立项，不改变状态 |
| CONTRACT-01/02 | manifest/lifecycle wire 和一致性检查闭环 | 引用目标缺口，不将普通 hello/capabilities 当完整生命周期 |
| CONTRACT-03/04/05/06、CG-06 | 内部/交互卡、兼容、交付与 ACP 两端验收 | 仍须逐项证据，不继承文档 PASS |
| DOC-03 | 原 AR/逐行/并行审核证据不可访问 | 缺口保留 |

## E-17 / P2 / confirmed / M21.b createSession admission 回滚

### 问题与影响

`ProjectSessionFactory.createSession()` 在取得 session storage 后，先调用 `storage.restore()` 读取 admission 状态，再进入 `resumeAgentSession()`。若该 admission 读取抛错，`createSession()` 的 catch 只释放 `prepared.resources`，没有释放已经创建的 storage。失败 session 因此留下 persistence、projection、transcript 等 storage 资源。

### 两端依据与本轮证据

- `src/cli/ProjectSessionFactory.ts:125–164`：`storage = await createStorage(...)` 后，`:133–139` 的 admission `storage.restore()`/metadata 写入在 `try` 内；`:160–163` 的 catch 只执行 `releasePreparedResources(prepared)`，没有 `storage?.dispose()`。
- `src/cli/ProjectSessionFactory.ts:166–215` 的 `recreateSession()` 保存 storage 变量，并在 `:207–213` 显式 `await storage?.dispose()`；`src/session/resume/resumeAgentSession.ts:62–132` 的普通 restore 失败也会在无 handle 时调用 `storage.dispose()`。
- 生产 `ProjectSessionFactory` 最小探针注入 `storage.restore()` 抛出 `admission restore failed`，输出 `storageDispose=0, preparedRelease=1`；让 admission metadata 写入抛错也得到 `storageDispose=0, preparedRelease=1`。同一 storage fixture 放入普通 `resumeAgentSession()` restore 失败，输出 `storageDispose=1`。

这是初始化失败回滚缺口，独立于 E-11 的成功 handle disposer 遗漏和 E-15 的 execution lease marker 失败；探针没有构造 AgentSession、Loop 或 provider，也没有把 fixture 外推为磁盘/跨进程泄漏证明。本组未修复。

### 责任与关闭条件

`createSession()` 必须在 storage 创建成功后、直到 `resumeAgentSession()` 接管前保持 storage rollback ownership；admission restore、admission metadata 写入和 resume 失败都要释放 storage，并在清理失败时聚合而不吞掉原错误。联合复验正常 admission、restore 失败、metadata 写失败、resume 失败、重复关闭和同 session 重试。本组未修复。

## E-18 / P1 / confirmed / M17 transport EOF ↔ operation drain / X12

### 问题与影响

`AgentLoopSidecarServer.serve()` 收到输入 EOF 后只在 `finally` 标记 connection closed 并 detach stream；它没有 abort active operation，也没有拒绝或收口该 stream 上等待中的 `module_call`。随后 `serve()` 还会等待 `activeExecutions`，因此一个业务 Loop 正在等待 abort 或 host reply 时，transport 已经结束但 server promise、operation、controller、pending call 仍然悬挂。客户端无法从 EOF 得到可核对的 terminal/unknown，主动卸载可能卡住。

### 两端依据与本轮证据

- `src/agent/modules/transport/agentLoopSidecarServer.ts:107–208`：execute promise 被放入 `activeExecutions`；输入循环 `finally:203–206` 只关闭/解绑 connection；`:207` 随后等待 active executions。`:486–514` 的 `callModule()` 在发送失败后刻意保留 pending request，依赖 abort 或 reconnect，不受 EOF finally 收口。
- 生产 `AgentLoopSidecarServer` + `PassThrough` 探针发送 hello/capabilities/execute 后关闭输入；factory 返回一个只在 `abortSignal` 触发后结束的 Loop。250ms 内输出只有 hello、capabilities、accepted response，`settledWithin250ms=false`、`aborted=false`，没有 final event。accepted 已成功写出，因此触发点独立于 E-07 accepted-send failure。
- `tcpAgentLoopSidecarServer.ts:62–70` 只销毁 socket并等待 listener close；socket owner 与 sidecar operation owner 是不同边界，不能把 socket close 返回当作业务 drain 完成。

这是 transport EOF 到业务 owner 的终止传播缺口，独立于 E-07 的 accepted response 写失败、E-03 的终态重复 execute 和 E-16 的 LocalGateway 后台 provider drain 顺序。本探针未使用真实 provider、非幂等工具或跨进程部署；本组未修复。

### 责任与关闭条件

sidecar server/transport owner 必须在 EOF、TCP close、主动 stop 和 child exit 时停止接单，并向 active operation、pending module call、replay/observation producer 传播取消或明确 `result_unknown`；`serve()` 返回前应能证明业务 owner、controller、request map 和 pending call 均已排空，且无未捕获 rejection。联合复验等待模型、等待 host module call、stream delivery failure、reconnect/resume、重复 close 和后续新 operation。本组未修复。

## E-19 / P1 / confirmed / M19 ↔ M20 / X13 cross-workspace trace aggregation

### 问题与影响

`queryRuntimeTrace()` 在 `query.workspaceId` 未提供时，`TraceStore.ts:103–104` 扫描 storage root 下所有 workspace；随后 `:126–166` 将各目录读出的 records 放入同一 `unique`、producer sequence、Context 和 completeness 索引，`:221–229` 又对同一批 workspace 读取 invocation logs。`traceCli.ts:17–18` 将 `--workspace` 作为可选参数，因此 CLI/调用方可以请求一个没有明确 workspace 边界的查询。

这会把合法但同名的 workspace/session/turn 历史拼成一条查询结果。两个 workspace 各自拥有完整 snapshot、canonical request、provider attempt、invocation log 和 producer end 时，省略 `workspaceId` 的 turn 查询及同 logical call 的 model 查询仍可返回 `completeness="complete"`、`reconstructable=true`；返回 records/provider logs 同时来自两个 workspace。结果没有报告 scope conflict 或 `workspace_ambiguous`，调用方可能把跨 workspace 的两次运行误认为一个可重建 turn。

### 两端依据与本轮证据

- 规范要求观测 JSONL 按 workspace/session/turn 存储边界隔离：`docs/architecture/agent-runtime-migration.zh.md:57`；M19/M20 细分要求查询按同一 scope 关联且不能虚构跨 producer 全序：`docs/architecture/agent-runtime-internals.zh.md:378–396`。
- 源码中显式 workspace 查询只读取 `workspaces/<workspace>/sessions/<session>/runtime`；未指定时改为遍历所有 workspace。provider join 同样循环全部 `workspaces`，没有把 record 的 workspace 身份保留到 query index 或冲突判定中。
- 最小生产源码探针在两个 workspace 写入相同 `sessionId="same-session"`、`turnId="same-turn"`、`logicalCallId="call"` 的完整 snapshot traces 和 provider invocation logs。结果：

```text
explicit workspace-a: completeness=complete reconstructable=true records=workspace-a only
explicit workspace-b: completeness=complete reconstructable=true records=workspace-b only
omitted workspace, turn=same-turn: completeness=complete reconstructable=true records=[workspace-b, workspace-a]
omitted workspace, modelCall=call: completeness=complete reconstructable=true records=[workspace-b, workspace-a]
```

Each explicit query had `reasons=[]`; omitted queries also had `reasons=[]`. The probe used the production `JsonlRuntimeTraceSink`, `RuntimeObservation`, `ContextStore`, `JsonlInvocationLogSink`, and `queryRuntimeTrace`; no production code or test file was changed.

这是 M19/M20 的 scope/isolation 缺口，不是 E-10 的 bounded overflow 记账问题，也不是 provider 日志本身损坏；显式 workspace 与 selector 唯一命中时仍可正确查询。本组未修复。

### 责任与关闭条件

M20 查询必须保留 workspace 作为 scope 身份：CLI/SDK 要求或明确解析 workspace，或者在省略时返回 `unavailable`/`ambiguous` 并列出冲突 workspace，不能把多个 workspace 的 records、producer sequence、Context 链和 invocation logs 放进同一 completeness 判断。关闭须覆盖相同 session/turn、相同 logicalCall、相同 messageId、不同 workspace 的 provider logs、重复查询和显式 workspace 对照；结果必须始终不跨边界合并，且仍对缺失/冲突 fail-closed。

## E-20 / P1 / confirmed / M19 ↔ M21.c / X13 generic entity project scope

### 问题与影响

`createLocalGateway()` 在 `src/cli/createLocalGateway.ts:591–594` 创建一个进程级 `RuntimeEntityStore`，并在 `:1006–1008` 将它直接作为 Gateway 的 `entitiesQuery` provider。`RuntimeEntityStore.query()`（`src/agent/runtime/observation/EntityTracking.ts:74–94`）只接受 `sessionId/entityType/entityId/operationId`；`EntityQuery` 没有 project/workspace 字段，过滤只比较 `record.correlation.sessionId`。`SessionExecutionTracking` 写入的 entity identity/scope 也只有 `sessionKey`（`src/sandbox/SessionExecutionTracking.ts:65–95`）。

规范要求 Gateway 校验 host 绑定的 project/session，跨 project 默认拒绝：`docs/architecture/module-entity-contract.zh.md:262–275`。当前查询无法执行该授权核对，也无法在返回记录中区分同 session key 的不同 project。

### 两端依据与本轮证据

- 生产装配使用同一个 Gateway 进程级 store；project runtime registry/provider lease 仍按 project 创建 session execution handle，但 generic entity query 没有接收 projectKey 或 workspaceId。
- 生产源码 probe 创建两个独立 project roots，各写合法最小 `pilotdeck.yaml`，在同一个 `createLocalGateway` 中分别调用 `registry.createSession({sessionKey:"same-session", projectKey:<A/B>, channelKey:"probe"})`，每个 handle 都完成 create/confirmed 与 dispose/confirmed。
- 查询 `local.gateway.entitiesQuery({sessionId:"same-session", entityType:"session.execution"})` 的结果：

```text
results=[A:created, B:created]
completeness=process_local reasons=[] records=8
records: A create started/confirmed, A dispose started/confirmed,
         B create started/confirmed, B dispose started/confirmed
```

返回记录的 `entityChange.entity.scope` 都是 `same-session`，`correlation.sessionId` 也都是 `same-session`；没有 project/workspace identity，也没有 `project_ambiguous` 或拒绝结果。Probe 使用生产 `createLocalGateway`、`ProjectRuntimeRegistry`、`SessionExecutionTracking`、`RuntimeEntityStore` 和 `InProcessGateway`，未改生产代码或测试。

这是 generic entity query 的 project/session scope 缺口，独立于 E-19 的 TraceStore 跨 workspace durable query aggregation，也不把当前 SDK `experimentalEntities` 未实现混写为该行为的原因。本组未修复。

### 责任与关闭条件

Gateway/entity query 必须保留 project/session 绑定：查询输入需包含并验证 project/workspace scope，或由 host authorization 将 session key 映射到唯一 project；同 session key 的不同 project 默认拒绝或返回明确 `ambiguous`，不得合并 records、producer sequence 或 completeness。关闭须覆盖同一 Gateway 双 project、不同 Gateway 进程、同 session key 的 create/stop/dispose、显式 project 查询、旧端 capability 和 WebSocket/SDK 映射；返回仍需声明 memory/process_local/incomplete，不能将进程内合并历史当作同一 session。

## E-21 / P1 / confirmed / M19 ↔ M21.c / X13 cross-session entity completeness contamination

### 问题与影响

`RuntimeEntityStore.query()` 在 `src/agent/runtime/observation/EntityTracking.ts:74–94` 先从整个进程级 `records` 集合构造 `reasons` 与 producer sequence 状态，再在 `:88–93` 按 `record.correlation.sessionId` 过滤返回记录。`record_conflict`、`buffer_overflow` 和 `sequence_gap` 因而没有绑定到被查询的 session。一个 session 的实体观测损坏会使另一个 session 的完整记录返回 `completeness="incomplete"`，调用方无法区分目标 session 自身缺口与其他 session 的 store 状态。

该问题独立于 E-20：E-20 是同一 session key 跨 project 的记录合并和授权缺失；E-21 即使 session key 不同、没有跨 project 记录，也会把全局 store fault 污染到无关 session 的 completeness。

### 两端依据与本轮证据

- `RuntimeEntityStore` 是 `createLocalGateway():591–594` 创建的进程级共享 store，`entitiesQuery` 在 `createLocalGateway.ts:1006–1008` 直接调用它；因此 query 的全局 `reasons` 会跨 Gateway session 生效。
- 最小源码探针使用生产 `RuntimeObservation` 与 `RuntimeEntityStore`：先写入 session B 的 entity record，再以同一 event identity 写入冲突版本；随后查询只含一条正常记录的 session A 和 session B。
- 观测输出：

```text
session-a: completeness=incomplete reasons=[record_conflict] records=1
session-b: completeness=incomplete reasons=[record_conflict] records=1
```

- 独立容量探针使用 `RuntimeEntityStore(2)`：先写入 session B 两条记录，再写入 session A 一条记录触发 store overflow；session A 仍返回自己的记录，但继承 `buffer_overflow` reason。

```text
session-a: completeness=incomplete reasons=[buffer_overflow] records=[session-a]
session-b: completeness=incomplete reasons=[buffer_overflow] records=[session-b]
```

两项探针均只读当前生产源码、未修改生产代码或测试；它们证明的是 query completeness 的 scope 污染，不把实体记录跨 session 合并误写为 E-20。

这是 M19/M21.c/X13 的 session-local integrity scope 缺口。本组未修复。

### 责任与关闭条件

Entity query 必须先按 project/workspace/session scope 建立独立 integrity 视图，再计算冲突、sequence gap、overflow 与 completeness；其他 session 的 loss/conflict 不得改变目标 session 的结果。关闭须覆盖不同 session 的 conflict、overflow、sequence gap、重复/冲突 event identity、同 Gateway 双 project，以及空结果和截断结果；每个结果仍需明确 `memory/process_local/incomplete` 与对应目标 scope 的 reasons。

## E-22 / P1 / confirmed / M09 ↔ X10 async hook drain ordering

### 问题与影响

`HookRuntime.dispose()` (`src/extension/hooks/execution/HookRuntime.ts:94–114`) 将状态设为 `draining` 后立即调用 `eventBus.dispose()` 和 `asyncRegistry.dispose()`，但只在随后等待 `inFlight` 的 `run()`。若一个已开始的 hook executor 尚未返回 async declaration，`runActive()` (`:166–186`) 会在 dispose 已完成 registry 状态切换后调用 `AsyncHookRegistry.register()`，该调用在 `AsyncHookRegistry.ts:65–69` 抛出 `Cannot register an async hook; registry is disposed.`。因此 dispose Promise fulfilled，而已开始的 `run()` rejected；在途工作没有按 drain contract 正常结算。

### 两端依据与本轮证据

- 生产源码 probe 配置真实 `HookRuntime`、`CallbackHookExecutor` 和 `AsyncHookRegistry`。callback 等待 gate 后返回 `{type:"async", invocationId:"late-async"}`；外部同时调用 `runtime.dispose()`，再释放 gate。
- 观测结果：`dispose` fulfilled、`runtime.state="disposed"`、`registry.state="disposed"`，但 `run` rejected，错误为 `Cannot register an async hook; registry is disposed.`，堆栈落在 `HookRuntime.runActive` → `AsyncHookRegistry.register`。
- 该失败不依赖真实 provider 或网络；它直接覆盖已开始 async hook、主动卸载和 in-flight drain 的顺序合同。

### 责任与关闭条件

关闭必须先停止新接纳，再等待已开始 `run()` 到达可安全结算的边界，然后释放 async registry；或者为 draining 状态提供不抛错的显式 late-result/unknown 收口。必须覆盖 async declaration 在 dispose 前后返回、外部 completion/cancel 与重复 dispose，证明 dispose 与既有 run 均有确定终态且不伪造成功。该问题独立于 E-08 的 observer bus 截断和 E-09 的取消后继续接纳未开始 callback。

## E-23 / P1 / confirmed / M17 / X12 sidecar terminal retention

### 问题与影响

`AgentLoopSidecarServer` 在 execute 结束后只从 `abortControllers` 删除 controller，并保留 `ModuleOperationHost.operations` 中的终态记录、`requestOperations` 的 request→operation 映射、`streamDeliveryChains` 的 Promise 链以及 replay store 的 stream 记录。`detachConnection()` 只删除 `streamConnections`，没有清理上述终态状态；replay store 自身也只对 terminal stream 按 TTL 过期，但 server 没有同步移除本地 operation/request/delivery 引用。正常完成或取消的连续运行因此会使 sidecar 进程内状态随历史 operation 单调增长。

### 双方依据与本轮证据

- `src/agent/modules/transport/agentLoopSidecarServer.ts:223–224` 写入 `operations` 与 `requestOperations`；`:257–260` 建立 stream/replay/delivery 状态；`:440–446` 的 finally 只清 controller/module failure，并最多裁剪 ended observation replay。
- `src/agent/modules/transport/agentLoopSidecarServer.ts:667–671` 的 `detachConnection()` 只删除 `streamConnections`。`ModuleOperationHost` (`src/agent/modules/transport/moduleRuntime.ts:22–118`) 没有终态删除或 retention API。
- 生产 `AgentLoopSidecarServer` + `PassThrough` 探针执行 20 个正常完成的 execute 后，读取实例私有状态得到：

```json
{"completed":20,"before":{"operations":20,"requestOperations":20,"streamConnections":20,"streamDeliveryChains":20,"replayStreams":20},"after":{"operations":20,"requestOperations":20,"streamConnections":0,"streamDeliveryChains":20,"replayStreams":20}}
```

输入 EOF 只使 `streamConnections` 归零；20 个终态 operation、request 映射、delivery chain 和 replay stream 仍保留。探针使用确定性 fixture Loop，无真实 provider 或业务副作用；它证明的是生产 sidecar 的进程内 retention 行为。

补充的 terminal delivery failure probe 在首个 operation 的终态 write callback 注入错误后观察到 `abortControllers=0`、`streamConnections=0`，但 `requestOperations=1`、`streamDeliveryChains=1`，replay stream 仍保留；同一 server 随后可以执行第二个 operation，且上述 request/delivery map 增至 `2/2`。该结果说明后续 operation admission 未被残留状态阻断，但 retention 仍按历史 operation 增长，并伴随一次 unhandled rejection；它与 E-07 的 accepted-send failure 和 E-18 的 EOF drain 分开计数。

四终态 retention matrix 进一步显示 `completed`、`failed`、`cancelled`、`result_unknown` 均清理 `abortControllers` 与 `streamConnections`，但每项保留 `requestOperations=1`、`streamDeliveryChains=1`，并保留对应 operation/replay 记录；cancelled 的 `aborted=true` 仅证明取消传播，不证明 retention 回收。E-23 的终态分类关闭条件仍未满足。

### 责任与关闭条件

M17 transport owner 必须为 operation、request、delivery chain、replay/observation retention 分别声明生命周期；终态重放所需的最小记录应按明确 TTL/上限保留，过期或关闭应从所有关联 map 中删除，且 status/重复请求在过期后返回可区分的未知/过期结果。关闭须覆盖 completed、failed、cancelled、result_unknown、accepted-send failure、EOF/reconnect、ack/TTL、重复 close 和后续新 operation，并证明 retention 有界、无历史 operation 泄漏、无未捕获 rejection。该问题独立于 E-03 的终态重复执行、E-07 的 accepted-send cleanup 和 E-18 的 EOF operation drain。本组未修复。

## E-24 / P2 / confirmed / M21.b public-host ↔ M12 provider stream ownership

### 问题与影响

模型 provider registry 在 `stream()` 返回时立即 acquire lease，但只在返回的 async generator 开始执行后的 finally 中 release。public-host adapter 在把 stream body 交给 HTTP pipeline 前已经获取此 lease；如果客户端在这个窗口断开，transport 的 AbortSignal 虽已触发，尚未开始的 iterator 没有执行 release 的机会，registry/provider drain 等待保留的 active lease。直接对该未启动 iterator 调用 `return()` 也不会进入 generator finally。

### 双方依据与独立证据

- `src/model/providers/ModelInvocationProviderRegistry.ts:115–148`：acquire 递增 activeLeases，stream 先 acquire 再构造 async generator，释放在 generator finally；`:233–253` retire 等待 activeLeases 归零才调用 provider.dispose。
- `src/composition/activeRuntimeModelPorts.ts:147–158`：stream response body 直接调用 runtime.model.stream，返回 response 时已取得 registry lease；`publicHostRuntimeAdapter.ts:124–129` 转交该 body。
- `src/composition/publicHostHttpTransport.ts:16–19,42–56,65–69`：response close abort signal，provider.call 返回后才开始 pipeline，catch/finally 不持有独立 body lease release。正式装配 `createLocalGateway.ts:1504–1534` 使用这两个 active/runtime adapters；未通过另一个 native provider 替代。
- 内存三分支 probe：return-before-first-next 和受控 HTTP-response close 两案均 providerEntered=0、providerDisposes=0、registry.dispose 在 50ms 观察内未结算；started-stream control 为 providerEntered=1、providerDisposes=1、dispose 已结算。前两案捕获 lease 后手动 release 可解除等待。
- 另一个独立真实 localhost HTTP probe：gate 在 production adapter 已创建 model_stream response、transport 尚未收到返回值处。客户端 destroy，服务端 res.close 与 passedSignal.aborted 均确认，再返回 response；handler 结束，providerEntered=0，registry.dispose 50ms 未结束、providerDisposes=0；手动 release 后 dispose=1。完整脚本与原输出见 evidence.md。gate/lease 捕获只用于确定时序和最后清理，没有修改生产文件或替换 acquire/release 实现。

该证据证明未开始的 stream lease 缺少释放路径，不是外部 provider 不响应取消，也不是已发生业务副作用未知。50ms 是观察窗口，等待原因由 activeLeases/whenDrained 代码和手动 release 对照支持，不宣称测量永久等待或真实线上停机。没有正式整台 LocalGateway reload/shutdown、外部 provider 或 Linux 部署结果；M12 的具体实现责任与 M21/public-host 消费/关闭责任需共同复验。当前 A/B/D 文本未找到相同触发点，旧 AR 统一台账仍不可访问，不宣称完成跨组去重。

### 责任与关闭条件

提供方与调用方须明确 stream lease 的 admission/消费/未启动关闭责任，使尚未 next 的 body 能在取消/return/响应交付失败时释放，且已开始 stream 保持原 generation 至实际结束；不能仅移动 acquire 而破坏原先 generation 绑定。覆盖未消费 discard、return-before-next、HTTP close 在 response 取得前后、pipeline 失败、正常消费/提前 break、替换和重复 dispose，并证明 provider dispose 一次、无在途误释放、无遗留 lease。本组只读，未修复；与 E-11 Session disposer 遗漏、E-16 subagent provider 停机顺序及 E-18 sidecar EOF 分别保留。

## E-25 / P2 / confirmed / M19 ↔ M20/M21.a / X13 producer ownership

### 问题与影响

`RuntimeObservation.child()`/`remote()` 复用父实例的 producer ID、sequence 和 lostRecords，但 `producerOwners` 仍是每个 observation 对象自己的字段。父 owner 尚未释放时，子对象的最后一个 owner release 即可为同一 producer 写入 `producer.ended`；随后父仍能继续写记录并再次结束同一 producer。查询在第一次 ended 恰为当前尾部时会报告 complete，完整 Context/provider-log fixture 还得到 reconstructable=true；父继续写入后又退回 incomplete，真正父 release 后再变 complete。这是观察水位与所有权不一致，不是业务 turn 被二次提交。

### 双方依据与行为证据

- `src/agent/runtime/observation/RuntimeObservation.ts:71–87,97–109`：owners 在实例上、producer 在 child/remote 间共享；release 只核对当前对象 owners，record 仍沿共享 sequence 写入。
- `src/agent/runtime/observation/TraceStore.ts:157–164,249–256`：同 producer 当前最后 sequence 为 ended 就不报 producer_end_missing；Context/provider-log 完整时返回可重建，没有跨 observation 的 owner 核对。
- `src/agent/scope/AgentHandle.ts:83–94` 与 `TurnRunner.ts:180–184` 在输入 observation 上 retain/release，`createTurnObservation` 直接返回传入 observation；因此公开注入 child/remote 可到达实际 owner 消费点。
- 独立生产 observation + query 内存读口 probe（exit0）：same-object control 在 inner release 后 incomplete/reconstructable=false，child/remote 在 outer 尚持有时 complete/reconstructable=true；追加 outer.still-active 后均 incomplete，outer release 后 complete/true。每案实际 producerCount=1，control starts/ends=1/1，child/remote=2/2。ContextStore 为生产对象；provider invocation JSON 为 fixture，readFile 仅在进程内映射虚拟 trace/log，未写文件或调用模型，不能称 durable JSONL/真实 provider 验收。
- 独立生产 AgentHandle + synthetic Session probe（exit0）：root 模拟外层 owner，child/remote 交给 handle.submit；handle.inFlight=0 后已出现 producer.ended，随后 root 才写 delivery.drained 并 release。same-object control 的 ended 在 delivery.drained 之后。Session 是最小 generator fixture，非正式 Gateway/Session/Loop 全链。

默认生产 Gateway 在 `InProcessGateway.ts:1145–1146,1487` 创建并原样传同一 observation 给 Handle；本批没有默认 Gateway 自动拆 child/remote owner 的证据，不将该缺口外推所有默认 turn。已有 runtime-observation 测试72–80只覆盖同对象三 owner，E-observation-review 的 child/remote 案只验证 lostRecords 共享，未覆盖子对象 retain。没有 sink overflow 或存储失败，因此与 E-10 loss 记账、E-19 workspace 混合、E-21 entity reason 污染分别登记。A/B/C/D 当前问题文本定向搜索无相同 ownership trigger；旧 AR 原台账仍 missing，不宣称统一去重完成。

### 责任与关闭条件

M19 应使共享 producer 的结束水位与全部持有者一致，或者为独立生命周期分配独立 producer，且明确 child/remote 仅相关 span 与 producer owner 的区别；不得用查询缓存或假收据补终态。M21 需保持原 observation 身份直到业务清理/交付边界实际释放，M20 只按可靠水位判完整性。覆盖 root/child/remote/多级子对象、交错释放、重复 release、同对象现有路径、sink failure/flush、Handle/Runner 的实际注入及最终 Gateway 链，证明最后一个相关 owner 前不出现 ended/complete；水位改变不影响 owner 业务结果。此项只读登记、未修复，X13/UNI-02/04/05/07/08 未通过。batch-ended 尾部充分性仍是另一待证线索，本项不据此关闭。

## E-26 / P2 / confirmed / M21.c SDK initialization ↔ hosted hook/MCP ownership / X15

### 问题与影响

SDK Query 在 `loadTimeoutMs` 到期时关闭当时的 transport/hook/MCP，并通过 `next()` 返回 timeout、`result()` 返回 result_unknown；但未结束的 initialization 仍可在 async prompt 之后创建新的 HostedHookServer。此时 Query 已 done，后续 `next()` 直接返回 done、`result()` 直接返回既有 unknown，二者均不会清理迟到 listener。真实 HTTP POST 仍能调用 caller hook。用户显式再次 `Query.close()` 可以关闭这台 listener，所以不声称资源永久不可回收。显式 close 而非 timeout 的对照同样迟到启动，但原先在等待的 next 随后捕获 transport_error 并清理，未复现该对照的稳定 listener 残留。

### 双方代码与可复核证据

- `packages/sdk/src/client.ts:1034–1054` timeout callback 只清理当前资源，withTimeout 在 `:2679–2688` 仅结算外层 Promise，没有取消底层工作；`:1126–1168` 在 collectPrompt/model resolve 之后仍启动 hooks、调用 transport.stream，没有再检查 done/initializationTimeoutError/abort。
- `client.ts:1171–1177,1224–1248` timeout catch 使 done=true 并清理当时的 hook；背景 initialization 随后创建的 listener 已不再由这个 catch 收口。之后 next/result 均绕过初始化/清理。`:1729–1758` 显式 close 可清理迟到资源；本批实际验证这一恢复边界。
- `packages/sdk/src/hook-server.ts:70–128` 是独立相邻窗口：close 捕获 this.httpServer 并清空 startPromise，但 startInternal 在 await listen 后才赋值 httpServer。start 后立即 await close，再 await 原 start，close 返回后仍有可用 listener；未加入自定义 listen delay。
- 公开 createQuery + 默认 GatewayTransport + 真实 localhost WS/HTTP probe：timeout 在 prompt gate 内发生；next=timeout、result=result_unknown 时无 endpoint。放行 prompt 后实际 start 与 stream 调用发生在 stop 之后，hook POST=200、callback=1；重复 result/next 后再次 POST=200、callback=2。默认 transport 拒绝关闭后的发送，wire 只有 new_session，**没有 submit_turn**，不得写成超时后执行了业务 turn。再次 Query.close 后 HTTP 连接失败。
- 正常 control 的 hook=200、wire 有 submit_turn、Query.close 后关闭；explicit-close 对照迟到 start/stream、next=transport_error，但 next catch 后 HTTP 已关闭。独立 HostedHookServer 起停交错连续三次在首个 close 返回后 POST=200，第二次 close 后关闭。两条最终命令均 exit0，是生产 SDK/transport/hook 实现的行为探针，不计为新测试 PASS。
- WS peer 是最小 hello/new_session/turn_started 协议 fixture，没有生产 Gateway/Session/Loop/RunRegistry、真实模型、磁盘或外部服务；callback 只是内存计数。prototype 包装只观察生产 start/stream 并保留原实现，finally 关闭所有实际 hook server/socket/listener 后恢复。没有打印 hook token。

现有 `packages/sdk/test/transport.test.ts:4669–4683` 只卡 hello，验证 timeout/unknown 后主动 close；它未放行晚到 prompt 或检测晚建 listener。本批只读该测试，未重跑既有121项。A/B/C/D四份组目录的Markdown中定向搜索 loadTimeout/HostedHookServer/SDK初始化超时无同触发记录；旧 AR 原台账仍 missing，不能声称统一去重完成。E-11是服务端Session/Loop disposer装配遗漏，E-24是未消费provider stream lease，本项是SDK初始化继续推进/监听资源晚发布，分别保留。

### Caller Abort 与 MCP 续证

`client.ts:1014–1023,1332–1345` 在已经开始初始化时把caller signal委托给interrupt，abort又先await同一initialize。因此async prompt未结束时，取消没有阻止初始化继续。真实localhost WS/default SDK探针中，pre-aborted对照无连接/无hook；prompt等待中signal或公开abort方法两案，放行后wire均为new_session→submit_turn→abort_turn，最终aborted；signal案hook在signal已aborted后才启动。等待前30ms仅说明该采样点next仍pending，不据此声称永久悬挂。最初同时消费next/result的变体实际返回failed而非假定aborted，原失败保留在evidence；最终脚本避免并发消费以隔离停止后提交问题，不据此声明并发Query安全。

独立**正式Session factory/TurnRunner/SessionRouter/InProcessGateway/GatewayWsConnection + 真实WS + Query**对照同样在signal取消后接收到submit_turn→abort_turn；本次Loop starts=0、Transcript无turn_result、SDK最终aborted。正常对照Loop starts=1、保存success/completed。这证明提交未被SDK取消阻止，但此实际调度中Gateway在Loop启动前截住了运行；没有工具/真实模型副作用证据，不把fixture wire外推为实际业务已执行。

`client.ts:1668–1701,2602–2638` 的MCP准备路径有专用initializationTimeoutError检查和newlyStarted补偿：在真实SDK MCP server.start的入口加一个显式gate后，Query timeout会清理迟到启动，strictMcpConfig=true的close故障对照也会关闭。**默认non-strict close**则late server实际启动、closed transport拒绝set_mcp_servers，catch未close newlyStarted；真实MCP Client仍能tools/call并执行内存ping，重复Query.close也未关闭，显式server.close后关闭。gate只延迟start入口、随后运行原start；该窗口是受控慢启动，不声称默认listen稳定延迟到同一时序。wire只有new_session，没有set_mcp_servers/submit_turn；不能声称Gateway已注册该工具。Server显式由caller创建，Query正常关闭是否应一并释放全部caller-owned已运行MCP未在本项作结论；本例只登记初始化在Query关闭后新启动且失败配置未回滚。

`packages/sdk/src/mcp-server.ts:65–133` 另有不加gate的直接start/close交错：先start、await close、await原start后，真实MCP Client还能callTool一次；第二close后关闭。与HostedHookServer一样，httpServer在await listen后才发布。`types.ts:940–946`明确close停止endpoint并abort active invocations；本批未验证active invocation的实际drain。

三条续证命令exit0（SDK三取消场景、MCP四场景、正式Gateway两场景），完整脚本/输出在evidence；仅内存/localhost，无磁盘、真实provider、生产部署或新suite PASS。A/B/C/D已有C组SDK权限callback取消后的结果漂移，与这里初始化前submit/late MCP trigger不同；历史统一台账仍不可访问，本项不宣称完成去重。

### 责任与关闭条件

SDK Query 应让初始化的停止状态覆盖后续 await 续体与晚发布资源；HostedHookServer/MCP server应使close与正在start的同一资源有明确结算顺序，避免close返回后重新发布listener，并明确caller预先启动与Query本次启动的所有权。超时后结果仍需保留result_unknown，不应为掩盖资源问题伪造业务失败/完成。联合覆盖connect、session request、async prompt/model、MCP/hook start各等待点的timeout/abort/close、正常初始化、重复关闭、晚成功/晚失败，并证明没有停止后的新listener/callback或业务发送；保留已开始且需要SessionEnd的正常尾部。本批补上caller abort/MCP局部与正式Gateway取消无Loop启动的反向边界；真实Gateway SessionEnd/hook组合、多次start并发和其余await窗口仍未验。本项只读登记、未修复；M21.c UNI-04/07/08 和X15初始化超时/主动关闭窗口为FAIL，四场景整体仍partial/未验收。

## 待验证线索（不是 confirmed finding）

- TraceStore flush 新增 overflow 范围丢失已登记 E-10；重复 integrity 行本身及完整 shutdown drain 的影响仍待证。
- observation.batch ended 对 producer 尾部完整性的证明是否充分；需合法 wire 和完整重建链反例。
- E-07 已确认 accepted response 投递失败的 running 残留与未捕获 rejection；其 timer/controller/replay 等更广泛清理边界仍需端到端资源证据。
- E-08 已确认子 runtime dispose 关闭共享 event bus；更广泛的 Gateway live projection 在该截断窗口中的用户可见影响仍需端到端证据。
- E-09 已确认 HookRuntime 取消后继续执行后续 callback；其他 executor 的取消时序与副作用状态仍需逐类端到端证据。
- InProcessGateway afterTurnCompleted 同步抛错及默认 async callback reject 均已纳入 E-04；同步分支泄漏 workspace，异步分支释放 workspace 但形成 unhandledRejection。
- RunRegistry failed→completed的公开API线索现已由真实Gateway/SDK链证实为E-12；其他迟到交付/并发写入与终态竞争仍需单独验证。
- TCP server.close 探针已确认只关闭 socket：返回时在途 Loop 未 abort/未结束，释放 gate 后才结束。该类明确只拥有 socket，不单独据此立缺陷；完整 sidecar owner 的 stop_accepting/operation drain/dispose 仍 pending。
- LocalGateway 启动/停机组合：createLocalGateway:1541–1546 发起 rollback 后立即抛原错误；LocalGatewayLifecycleBundle:79–87 捕获步骤错误并 warn。实际工厂 rollback/provider generation/共享状态清理三项通过，仍须区分原错误返回、回滚完成、步骤调用完成和资源释放成功；当前只登记边界，不据公开 Port fixture 自动新增 finding。
- M21.c/X15 SDK run control scope 仍待闭环：`packages/sdk/src/client.ts:3498–3500` 的 `runs.abort` 只发送 `sessionKey/runId/reason`；`packages/sdk/src/types.ts:1462` 的 Gateway `abortTurn` 合同也没有 `projectKey`，而 `runs.get/observe/result/reattach` 已发送项目 scope。生产 facade wire probe 复现该差异；新增的 InProcessGateway production probe 观察到传入不同 projectKey 仍调用同一个 SessionRouter abort owner，但未构造两个真实 project owner，尚不能证明跨项目 abort 错误或把它升级为新 confirmed finding。关闭需明确 abort 是否应与 run read/control 使用同一 project scope，并以同名 session/run 的多项目对照验证。
- 同一生产 `SessionRouter` 的 publication probe 还显示相同 `sessionKey` 以不同 projectKey 再次 `getOrCreate()` 时复用首个 handle，缓存 context 保留首次 projectKey；这确认 project scope 目前依赖 sessionKey 唯一性，仍未证明该唯一性是所有 Gateway/SDK 调用方的强制不变量。

## 10-18 外部门禁与状态边界

最新定向复跑均为局部合同结果：SessionRouter 2/2、ProjectSessionFactory 2/2、SessionExecution 2/2、RuntimeObservation 14/14、SDK gap/durable 2/2、Project runtime lifecycle 3/3。它们不覆盖已确认的 E-06/E-11/E-14/E-15/E-16/E-22/E-23 反例，因此不改变 E-01–E-23 的 confirmed/open 状态，也不把四种生命周期或 X10/X11/X12/X13/X15 标为通过。

既有 dist 的 built fixture subprocess 结果为 2/2；未由本组构建，不能作为当前 dirty source 的整包一致性、真实 provider 或部署证据。nsjail 结果为 0 pass、0 fail、2 skip，原因是 Darwin arm64 与缺少 `PILOTDECK_NSJAIL_ROOTFS`；该 skip 只表示环境阻塞。真实 provider、Linux/nsjail、生产部署与历史 AR 去重仍缺失。

## 10-18 远端/部署阻塞补充

远端 `jinan40:/tmp/pilotdeck-d-current-20261018-full-artifacts` 可由 `environment.json` 归属到当前 HEAD `44440c9...`、Linux x86_64 和 delegated cgroup。该归档的 nsjail/隔离 cases 有 PASS，但总体 `FAIL`（68 mandatory: 62 PASS、2 FAIL、3 NOT_RUN、1 N/A）；两个失败是 `LIFE-GATEWAY-CANCEL` 与 `LIFE-UNKNOWN-EFFECT`，恢复请求留下未配对 `command`，返回 `agent_invalid_state`。它是远端门禁反例，不是 E 的关闭证据。

real-model smoke 在同一归档中为 1 skip，缺少 `PILOTDECK_ACCEPTANCE_MODEL_URL`。本机 real-provider 环境变量均 absent；Infra `appctl auth status` 为未登录且 token 已过期，未进行发布链操作。历史 AR/parallel 原始台账仍不可访问，无法完成统一去重；E-01–E-23、四场景和 X10–X15 状态保持。

远端当前 checkout 的局部复跑为 77 tests：75 pass、0 fail、2 skip。它增强了 ledger/transport、Router/session lease、资源生命周期和观察查询的局部证据，但不覆盖已确认 E finding 的故障窗口。设置已有 rootfs 后 nsjail 两项仍 skip，具体原因为找不到 `nsjail` executable；这不是 Linux sandbox pass。结合同基线归档的 cancellation/unknown-effect 两项 FAIL、real-model 1 skip，E 的外部门禁继续保持 open。

真实 provider smoke 已通过：`MODEL-A`、`MODEL-B` 与 `MODEL-RESUME` 均 PASS，使用真实本地 vLLM、rootfs 和 nsjail，证明真实模型请求、并发项目隔离、artifact 交付和关闭后 generation=2 resume 在该局部路径可运行。运行时没有 delegated cgroup root（旧 service 已结束，配置它会 `ENOENT`），因此不证明 cgroup 限额或完整 Linux sandbox acceptance；也不影响 `LIFE-GATEWAY-CANCEL`/`LIFE-UNKNOWN-EFFECT`、E-06/E-11/E-14/E-15/E-16 与 X10–X15 的既有状态。

nsjail 集成续证为部分通过：真实 rootfs/进程隔离/持久状态 PASS；delegated cgroup 限额 FAIL，nsjail 创建临时 cgroup 后写 `cgroup.procs` 被拒绝。该失败属于当前 delegated cgroup 权限边界，不能用 rootfs 或普通 provider smoke 代替；完整 Linux sandbox、E-01–E-23 和 X10–X15 状态不变。

同一远端以显式 Node 22、nsjail 和 rootfs 重跑取消生命周期测试，仍得到 `1 fail / 0 pass / 0 skip`；两个 mandatory case 均因恢复时 `Unpaired tool result: command` 返回 `agent_invalid_state`。由于测试注入 `CancellationModel` 且使用失效 `test` URL，这只是 Linux/nsjail 进程边界的 fixture 失败复现，不是真实 provider 证据；保留 LIFE-GATEWAY-CANCEL 与 LIFE-UNKNOWN-EFFECT 为 FAIL。

静态边界补证：AgentLoop 先持久化 assistant `tool_call`，终态收尾再补缺失 `tool_result`；ContextStore 对孤立结果严格拒绝，sidecar client 对缺失合法 AgentLoop 终态直接失败。恢复投影只纳入已完成 turn 的 durable message。由于远端失败工件没有保留原始 session transcript，当前只能确认配对/终态投影失败窗口，不能把具体缺失、重复或错序形态写成唯一根因；不新增 finding，也不改变 E-01–E-23、四场景或 X10–X15 状态。
10-18 定向批次中，M09 正常 SessionInteraction/Hook/FileChanged/LocalGateway 生命周期组合为30/30通过；这只补足正常装配与局部 drain，不改变 E-08 shared-bus teardown、E-09 cancellation admission 的已确认反例。M21.b 资源批次的唯一失败来自测试对异步 `readFile` 使用 `assert.throws`；正确 await 探针对越界读写均得到 sandbox denial，故不新增问题。nsjail 集成两项仍为环境 skip。

最新复跑维持 E-01：`tests/agent/modules/D-sidecar-unknown-failures.spec.ts` 八项仍全部为 `Missing expected rejection`，实际事件包含一个确定性 `turn_completed` 和一个 `turn_result`；该失败由 `TurnRunner.ts:584–607` 的普通错误归一化路径触发，非 loader/worker 前置。联合批次中的 RunRegistry 三项跨进程失败只涉及缺失 `run-registry-*.js` 或 ready marker timeout，仍不新增 finding。

10-18 publication/recovery batch 的两项失败不新增问题：`tests/session/agent-publication-rollback.spec.ts:92–237` 的 recovery fixture 没有在 capabilities payload 中声明 `agentLoopPlugins: 2`，而 `agentLoopSidecarClient.ts:851–856` 会在 handshake 阶段直接拒绝该连接。因此 settled-terminal recovery 与 result_unknown reconciliation 都没有到达 ledger/reconciler；失败属于测试 fixture 与当前 handshake contract 不匹配，需先修正 fixture 或使用完整 sidecar capability，再评价恢复行为。该阻塞与 E-01 的普通错误归一化独立，当前问题台账仍为 E-01–E-23。

修正 capability 仅用于内存 probe 后，两条 recovery contract 均通过：已保存 terminal 直接恢复 success 且不 execute；`result_unknown` 只调用一次 reconciler 后恢复 success 且不 execute。故该 checked-in test failure 不构成新的产品 finding，但 fixture 仍需修正后才能成为可重复测试证据。

同批四类 M09 executor 的已启动取消语义不一致：Command 将 abort rejection 归为 `cancelled`，HTTP/Agent/Prompt 将相同 abort rejection 归为 `non_blocking_error`。当前 E-09 只把“取消后仍接纳未开始 serial hook”定为 confirmed，且允许已开始副作用由 executor 按自身语义收口，因此不新增 E-22；该差异列为 E-09 的关闭条件缺口，需明确统一的 caller/projection 语义并补跨 executor 验证。

RunRegistry 跨进程前置已修正为只在内存继承的 loader 中映射 worker `.js` 到现有 `.ts`，未写测试/生产/产物；12/12通过。该结果只消除先前的 worker 路径阻塞，不覆盖 E-05/E-06/E-12 的 Gateway/SDK 投影问题，亦不把 X15 整体标为通过。

X13/M19–M20 最新窄套件的 26 个 observation/trace 用例通过；`session-execution-entities.spec.ts` 在收集阶段因缺失 `packages/sdk/src/entities.js` 退出，故不能把实体查询断言计为覆盖。该阻塞沿用 M21.c/X13 未验收状态，不新增 E 编号。
- M21.c/X15 的 `FileRunRegistry` lifecycle owner 仍未声明：`createLocalGateway()` 创建并注入该 registry，但 `LocalGatewayBootResources`/`LocalGatewayLifecycleBundle` 不登记或 dispose 它，`FileRunRegistry` 没有 close/fence API；生产 probe 在 `local.dispose()` 完成后仍可 `append()`，并将 accepted record 推进为 completed。该行为记录为 ownership closure gap，不新增 E 编号，因为当前源码未说明 registry 是 Gateway-owned、process-owned 还是外部 durable owner。关闭需定义停止新 mutation、在途 mutation drain、跨进程 handoff 与 restart recovery 的责任边界，并用 shutdown 竞态复验。
