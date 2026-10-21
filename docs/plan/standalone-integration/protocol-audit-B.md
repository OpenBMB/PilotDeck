# B: 合并后 SOP 协议独立审查

日期：2026-10-21。基线：`7246f44eaadc539621889ef84ba3d648cf22dfa2`，指定工作树：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。本轮为审查，非修复。实际`get_goal=null`后创建独立无预算有界审查目标，没有重开旧实现目标。未修改生产或旧测试，未stage/commit/push，未调用provider，未修改原dirty lock/shared dist/node_modules。

**结论：不符合当前模块合同，存在2项P1与1项P2。** 源码正常路径/原有验收通过不能证明取消、排空和未知结果保真。协调的`protocol-review.md`只作为线索；以下结论由本轮合同阅读、原owner调用链与外部临时反例取得。

## 权威条款与实际调用链

通用合同`docs/architecture/module-entity-contract.zh.md`：184/189–193要求取消到已启动操作、等待在途结算；211要求stop_accepting/draining/disposed与未知效果；300–302要求提供方确认实际停止、原lease/身份归属与迟到响应核对；307–308区分transport重发/业务重试、unknown先查原owner；314–316区分持久提交、结算和排空；458–467规定等待/答复/取消竞争；479规定子执行历史归原子owner。该文287–289明确这是规范要求而非已经完成的实现声明。

`docs/pilotdeck-module-communication-sop.zh.md:5–11`规定requestId为一次请求、operationId/runId为逻辑身份，业务状态查询原owner、unknown禁止重放。SOP v3/v4是各自HTTP领域协议，不要求伪装为sidecar Module Protocol v2帧；但跨owner生命周期与结果语义仍须遵守上述合同。

实际链路：

- v3：`SopAgentLoop.ts:112–115,518–530` → `PortableSopHostClient`/`PortableSopRuntimeClient` → `api.py:_run/_prepare/_submit/_resume` → 原`SqliteStore`事务/CAS及`staffdeck_sop_core.engine`；`SopStateStore`是宿主投影/持久resume意图，不是第二个图转换owner。
- v4：`createLocalGateway.ts:1280–1294`公开操作 → `SopExecutionClient.call` → `execution_api_v4.py` → `ExecutionService`/SQLite拥有run、execution、call、lease、attempt、request去重；`createLocalGateway.ts:1782–1798`的原`SopExecutionHost`领任务 → `createSopNodeExecutor` → 原Registry/AgentHandle → 当前sidecar Loop。Host拥有效果执行，不拥有领域调度。
- 节点：v3原`SopNodeSessions` sidechain storage/recorder；v4以`runId/callId/attempt`独立session、显式history与附件映射，原Host Handle提交后dispose。

## B-P1-01: cancel未经执行方停止确认就发布终态，并静默丢弃原执行迟到回执

状态：**不符合**。条款：211、300–302、314–316、467。

具体位置：`packages/sop-runtime/src/staffdeck_sop_runtime/execution_v4.py:475–491`的`ExecutionService.cancel`立即将run及非终态call/execution写成`cancelled`并归档attempt，没有取消请求/排空中阶段，也没有worker确认。`leased:329–332`只接受running且未到期token；故同一原执行的submit被拒。`src/sop/execution/SopExecutionHost.ts:49–53`只能在10秒心跳失败后abort本地executor；`run:64–68`收到`SOP_LEASE_STALE`直接return，不交诊断、不保存迟到收据。`execution_api_v4.py:93–94`将cancelled视为事件流可结束状态，`SopExecutionClient.ts:63`的wait也返回该终态。

触发反例：真实原Python HTTP Runtime + 原TS Host，executor用本地gate控制效果时点：start/claim → executor已启动但阻塞 → 调用cancel立刻返回cancelled（无worker ack，signal未abort）→ 放行gate记录效果 → 原Host submit completed → Runtime拒绝stale → Host静默结束。效果用计数器代替provider/tool，不涉及外部发送。

实际输出：`terminalBeforeEffect:true,effectAfterCancelled:1,abortBeforeEffect:false,staleSubmitCount:1,submitCount:1,diagnosticCount:0,persistedRunStatus:"cancelled",nodeResultEventCount:0`。原ExecutionService直接SQLite反例另证worker_ack_count=0、late_receipt_error=SOP_LEASE_STALE。

影响：公开cancelled无法证明执行停止；调用方按终态进行后续工作时原效果仍可能发生，原结果也不能在SOP账本核对。不是“丢一条telemetry”。拒绝stale写入新attempt是正确隔离，但不能以此丢弃可归属原attempt的结果且宣称取消已完成。lease自然过期维持unknown可接受；本项针对主动cancel将未确认效果伪装为确定cancelled。

证据：`/tmp/protocol-audit-B-host.mjs`与`.log`（命令actual exit 0）；`/tmp/protocol-audit-B-runtime.py`与`.log`（actual exit 0）。没有依赖协调先前反例。尚未模拟真实provider忽略取消；当前反例已证明协议窗口及原Host处理行为。

## B-P1-02: 节点适配器按structuredOutput判结果，丢失原宿主error/aborted终态

状态：**不符合**。条款：211、300、308、314–316；同一symbol两个症状合为一项。

具体位置：`src/sop/execution/createSopNodeExecutor.ts:52–63`只读`turn_completed.result.structuredOutput`，不检查`result.type/stopReason/errors`。有对象就返回该对象中的业务status，无对象就返回`failed/SOP_NODE_RESULT_REQUIRED`。`SopExecutionHost.ts:55–58`只有throw才映射unknown，故正常yield的aborted不走该保护。`ExecutionService.retry:499–506`允许此failed叶子重试。

B实际反例：原`createSopNodeExecutor`+原Host+真实HTTP Runtime，最小Handle fixture先记录effect一次并等待，`host.dispose()` → 原executor调用handle.abort → Handle按合法`AgentTurnResult`输出`type:"aborted",stopReason:"aborted_tools"`且无structuredOutput → handle.dispose一次 → Runtime最终`failed/SOP_NODE_RESULT_REQUIRED` → 对该call的`sop_retry`实际接受。输出`effectBeforeAbort:1,handleDisposed:1,runtimeStatus:"failed",retryAccepted:true`。既没有throw，也没有把结果保为unknown；显式重试可能重复已经发生且未核对的效果。

C独立交叉反例：`/tmp/C-protocol-audit-probes.mts`第一case原executor接收`type:error`但保留`structuredOutput:{status:completed}`，输出SOP completed/dispose1；后补第二case使用原TurnRunner、原InMemoryTranscriptWriter与原createSopNodeExecutor，仅在窄hostLifecycle.end注入异常，原finalizer实际产生hostType:error，原executor仍返回sopStatus:completed（C交付actual exit 0）。B已实际读取包含第二case的probe，并独立核实生产路径`src/agent/turn/TurnRunner.ts:275–295`：SessionEnd失败将成功结果改为error但spread保留structuredOutput，387照常发布turn_completed。因此不只依赖伪造host结果；底层Loop成功结果仍为本地fixture，无provider。C报告负责其原probe实际exit记录；B不伪称自己重跑该probe。

影响：宿主已失败仍被SOP标成功；或已开始的取消效果未知被记成确定失败并允许retry。领域status候选不能覆盖原执行owner的终态。Handle fixture用于精确隔离适配器，不宣称本轮进行了真实工具断连；当前AgentTurnResult类型及TurnRunner原路径证明输入合法，未知副作用不能由“缺结构结果”推导不存在。

证据：B `/tmp/protocol-audit-B-host.mjs/.log`第二条JSON，actual exit 0，真实Runtime/Host、fixture Handle；C证据与生产可达路径如上。应沿原executor/Host/Runtime结果owner修正，不能另建并行结果账本。本轮不实施。

## B-P2-03: v3同幂等键换请求身份的重发，服务端回旧requestId与客户端严格绑定冲突

状态：**不符合，适用边界有限**。条款：通信SOP5、通用307/314。

具体位置：`packages/sop-runtime/src/staffdeck_sop_runtime/api.py:226–233`在指定idempotencyKey时从payload比较中移除requestId，命中`get_request`后直接返回原完整response；该response的requestId来自第一次调用（237）。`src/sop/staffdeck/PortableSopRuntimeClient.ts:99–101`要求响应requestId严格等于本次requestId，这是防错收据的正确检查。

反例：原v3服务第一次prepare `requestId=request-1,idempotencyKey=logical-1`成功；同operation/turn/expected内容，用request-2沿用logical-1重发。HTTP返回200且requestId仍为request-1；原client抛`SOP_RUNTIME_PROTOCOL`。同request-1重发正常；权威revision仍0，无重复转换。

影响：公开PortableSopEnvelope支持独立idempotencyKey，而合法transport重发不能取得本次可归属确认，可能持续停在核对状态。不能为修复本项移除客户端requestId等值检查。原内置SopAgentLoop当前key=requestId（524/527），SopStateStore.resume固定原requestId，不触发本项；不夸大为所有v3恢复失效，也不称服务端重复执行。

证据：`/tmp/protocol-audit-B-runtime.py/.log`原FastAPI TestClient；`/tmp/protocol-audit-B-v3.mjs/.log`原Python HTTP服务+原Portable client，两命令actual exit 0。后者`sameRequestReplay:"accepted",sameIdempotencyNewRequest:"SOP_RUNTIME_PROTOCOL",authoritativeRevision:0`。

## 有限符合项

| 项目 | 判定与证据 | 边界 |
| --- | --- | --- |
| v4 mutation唯一提交owner | 符合：`execution_v4.py:167–179`在原SQLite事务内比较scope/requestId完整payload、返回原response；submit以call scope去重（385）。Host64–66丢回复仅重发完全相同result/lease，不再execute。原host lost-submit对照通过。 | 不等于cancel/drain正确，不承诺跨owner exactly-once。 |
| lease到期unknown无自动重放 | 符合：claim290–327标unknown/归档、不重新queue；retry503–504拒unknown。B可控时钟原Service反例实际replacement_calls=0、SOP_RETRY_INVALID、run=result_unknown。 | 过期检查由claim驱动，未证明无人poll时会按墙钟主动发布unknown；迟到收据问题见P1-01。 |
| v3 scope/revision/receipt/持久恢复 | 符合已核范围：原API submit/resume要求expectedRevision并CAS（193–212）；engine208–243按operation/node/session/turn排重，351持久consumed IDs；client99–113核requestId/session/safe revision；StateStore185–239先持久原intent，unknown不清，冷恢复只允许原payload。 | 协议级4xx是否为确定拒绝依赖原服务事务回滚，不能推广到任意代理。GET刷新可写派生投影，不是写图事实。 |
| 等待唯一消费 | 符合已核范围：v3 engine377–390核waitId并清pending，API事务+revision；StateStore193–222鉴别原subject/wait/revision。v4 resume523–536核run/call/wait/assignee并由mutate串行。 | 不覆盖未经worker确认的cancel窗口；公开认证边界另由E审。 |
| 原Loop/节点历史隔离 | 符合静态writer边界：SopAgentLoop188–200去父commitMessage、node messages/entries/savedSteer与node.persistence同源；1250–1267续接只保同位置同值entry。SopNodeSessions34–74原sidechain storage/recorder/TurnRunner归属唯一；v4 createLocalGateway1785–1787以run/call/attempt分session，executor49只显式history。Factory313–320沿原sidecar并装structured插件。 | 只证明历史writer不串线，不证明未决operation的cold admission；见下方A交叉发现。本轮不重复此前stdio/TCP冷恢复4案及installed/browser；历史结果是上轮证据，非本轮重跑。 |
| Host正常dispose顺序 | 符合静态部分：Host22–26停止poll/abort active并await loop+active；Gateway1825先Host drain再停managed再释放lifecycle；executor64–66等待Handle dispose。 | 不足以消除P1-02；本轮没有验证dispose和进行中claim竞争、永不响应abort的provider、跨进程重启全矩阵，不作全面符合判断。 |

## 本轮验证及缺证

全部最小反例使用当前工作树模块及外部`/tmp`脚本、临时SQLite/local HTTP端口、内存效果，未使用provider。三个复现命令实际exit 0；含失败行为的断言通过表示缺陷被复现，不能称业务验收通过。

命令：`PYTHONPATH=packages/sop-runtime/src /Users/a1/Desktop/claw/openbmb/StaffDeck-final-accepted/backend/.venv/bin/python /tmp/protocol-audit-B-runtime.py`；`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx /tmp/protocol-audit-B-host.mjs`；同Node环境运行`/tmp/protocol-audit-B-v3.mjs`。日志均同basename `.log`。

最小既有对照：同Node环境`node --import tsx --test tests/sop/portable-sop-resume-recovery.spec.ts tests/sop/sop-v4-host.spec.ts`，本轮18/18 actual exit 0，`/tmp/protocol-audit-B-controls.log`。只覆盖其声明场景，host shutdown单测用throw executor，不能覆盖原createSopNodeExecutor正常yield aborted的P1-02。

没有运行全套、生产部署、真实provider或再次browser。SOP公开HTTP/WS/SDK发送后断连由E原会话独立验证并已交付`protocol-audit-E.md:E-P1-03`：fixture owner在run_sop/cancel落盘后断socket，原SopExecutionClient→真实WS GatewayServer→公开SDK两次退化为gateway_request_failed/fetch failed、details缺失，后续原owner status可查。B已实际读取E报告；这是E的错误映射证据，不是B重跑，不证明真实engine持久性或自动重放，也不重复计入B发现。B原Runtime同键幂等正证不能补回该公开语义缺口。RuntimeEntityStore/observability完整接入、deadline跨进程映射及全面并发dispose/claim也缺本轮验收，不能据本报告认定整个新SOP满足所有当前协议。

A本轮另交叉发现原`SopNodeSessions.get`绕过正式cold unresolved admission，以及首session.dispose失败跳过其他storage/session。B已实际读取`/tmp/A-protocol-audit-probes.mts`，并读`SopAgentLoop273–320,395–432`：prepareStep核SOP图状态，runNode420直接get、428submit，没有核子transcript的`validateAgentProjectSessionLoadResult/canContinue`；父Factory gate不能代替子sidechain gate。故B未找到可排除A反例的上游保护。`SopAgentLoop254–256`首await拒绝也会跳过runner.dispose。本组writer隔离有限符合不覆盖这两项；其正式严重度/actual执行证据由A独立报告登记，协调按同一缺陷归并，B不重复计入自己的三项发现，也不声称自己执行了A probe。

审查产物仅此文件；外部probe import v3 api时其模块级默认app曾新建工作树内空`data/sop-runtime.sqlite`，已仅清理由该probe产生的新空库/空目录，原业务数据未触碰。最终保留原dirty pnpm-lock不变。建议由协调汇总A/C/D/E独立意见与上述三项后请用户决定修复；本轮不自动开始修改。
