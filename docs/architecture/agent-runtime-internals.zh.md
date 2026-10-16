# Runtime 内部维护卡

本文件是[迁移台账 4.4](agent-runtime-migration.zh.md#44-模块内部维护卡与证据门禁)的展开表，沿用同一 M/X 身份。代码版本、实际测试结果及样例统一见[实施证据](agent-runtime-evidence.zh.md)。每个单元只修改“私有状态”栏；其他状态通过返回值或明确端口交接。

表中“每 turn”表示创建于接受一次用户轮次、在生成器 finally 排空后释放；“每 run”表示一次 Loop 执行；“会话”表示与 Session/Handle 同寿命并由 dispose 排空。同步候选计算无外部资源。所有观测端口都只接收副本。允许依赖为表中外部端口及类型，禁止反向持有下游可变字段。公共规则归属迁移台账 4.2，不在调用者复制。

## M01 Session 调度

生命周期：会话；队列持久 mutation 经 recorder，旧 turn 的 finally 以 turn/controller 身份检查后才结算。允许 M02/M04/M10；禁止写 Context 或保存 Loop 结果。规则在 AgentTurnInbox/AgentSession。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M01.a | session/AgentTurnInbox.enqueue | queued input → admission | FIFO、item 去重 | M04 inbox mutation | 保存失败不推进；重复拒绝 | agent-turn-inbox.spec |
| M01.b | AgentSession.submitInternal/submitQueuedTurn | admission → TurnRunner stream | currentTurnId/controller | M02 run、M09 start | 初始化失败亦释放本 turn；不侵占新 turn | host-turn-finalization.spec |
| M01.c | AgentSession.settle/snapshotFromProjection | 已确认 result → 会话投影 | status、usage fallback | M04 projection、M10 finish | unknown 不制造 result；重复 settle 无效 | host-turn-units.spec、host-turn-finalization.spec |

## M02 输入处理

生命周期：每 turn；无长存资源。允许输入 processor、M04/M09；禁止 writer 实现和 Loop 调度。规范化规则在 TurnInputProcessor；接受顺序在 TurnRunner hostInput units。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M02.a | turn/TurnInputProcessor.accept | AgentInput → canonical 候选 | 无 | 无 | 失败不保存 | host-turn-units.spec |
| M02.b | TurnRunner host.turn.accept-input | accepted+synthetic → allAcceptedMessages | 本次候选 | 无 | 组合一次，不再拼入已接受历史 | runtime-subprocess.spec、host-turn-units.spec |
| M02.c | host.turn.commit-input/input-hooks | 候选 → receipt、entry 映射 | acceptedEntryId/sequence | M04 commitTranscript、M09 | 保存成功后才投影；hook 失败保留输入 | host-turn-finalization.spec、runtime-subprocess.spec |

## M03 宿主结算

生命周期：每 turn；finalization promise 只创建一次，必需尾部在 finally 排空。允许 M04/M09/M18/M01，禁止释放 Handle 或重试 result_unknown。规则在 TurnRunner.runObserved。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M03.a | runObserved result normalization | Loop result/error → hostResult | primaryError、hostResult | M06 result | 主错误优先；unknown 原样传播 | host-turn-finalization.spec |
| M03.b | finalize/host.turn.commit-result | hostResult → turn.committed | finalization promise、committed | M04 recorder.finishTurn | 保存仅尝试一次；失败不发确定完成 | host-turn-finalization.spec、commit-receipt.spec |
| M03.c | hostFinalize/hostSettle | confirmed result → metadata/settle | entered、尾部完成状态 | M09/M18/M01 | return/throw/abort 都排空；不把 unit completed 当 Handle 排空 | host-turn-units.spec、gateway-turn-completion-fence.spec |

## M04 Transcript 提交

生命周期：writer 会话、operation ledger 与 writer 同寿命（WeakMap）；JSONL writer 关闭后排空在途写入，旧 metadata 行为保持。允许 SessionEventStore/persistence，禁止 Context 调度。收据来自本次 append 返回 entry，绝不取最新 sequence 代替。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M04.a | runtime/context/CommitReceipt.commitTranscript | operation+JSON payload → cached promise | operation payload/结果 ledger | writer 命令 | 同 ID 异载荷拒绝；先注册再调用，重入不双写 | commit-receipt.spec |
| M04.b | InMemory/JsonlTranscriptWriter.append | draft → runtimeCommit 同 entry + 精确 refs | writer writeTail、scope entries | SessionEventStore.append | unknown 拒绝保留；关闭时收据命令不得静默成功 | commit-receipt.spec、turn-metadata-tail.spec |
| M04.c | queryCommitEntries/AgentTranscriptProjections | persisted entry → 原 receipt、entry/位置映射 | projection state | eventStore.read | 重开按原 operation 查询；无确认事实不承诺 exactly-once | commit-receipt.spec、session-projection-registry.spec |

## M05 Context

生命周期：每 run；WeakMap 绑定 input，结束后无全局状态根。允许 canonical 类型和 M19，禁止 writer/model/Session。结构与身份规则只定义在 ContextStore，完成配对检查显式调用 validateCompletedToolProjection。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M05.a | ContextStore constructor/apply identity | entry/位置与 sources → messageId/version | contextId、revision、message refs | M04 只读映射 | 重复文本分 ID；无映射新建 ID，不猜相似度 | context-store.spec、runtime-subprocess.spec |
| M05.b | validate/reserve/apply | candidate+expectedRevision → mutation receipt | reservation、appliedOperations、facts | M19 record | 校验失败不变；保存期间不能越过；重放拒绝 | context-store.spec、commit-receipt.spec |
| M05.c | snapshot/messages/receipts | state → 冻结快照或深复制 | 无额外权威字段 | M07/M11 只读 | 嵌套 metadata/content 不可绕写 | context-store.spec、loop-plugins.spec |

## M06 Loop 编排

生命周期：每 run；模型 iterator、插件实例在 finally 释放。允许 M07/M11/M12/M14/M16，禁止持有 writer 和会话状态；messages 仅为 Context getter 的副本。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M06.a | AgentLoop.runOrdered | stage result → 下一阶段 | 控制流、model invocation 计数 | M07/M11/M12/M14 | short-circuit 不执行后续阶段 | loop-plugins.spec、phase-boundaries.spec |
| M06.b | nextTurnCount/iteration.advance | retry/continue → 额度裁决 | turnCount、停止原因 | M07 建议 | 内部 steer continuation 不吃 plugin retry 额度 | loop-plugins.spec、recovery-contract.spec |
| M06.c | TurnFinalizer.complete | terminal candidate → loop.finished/result | 无消息 owner | M16 close pairs、contextCapture | cancel 补偿经 store；capture 失败不改确定结果 | phase-boundaries.spec、loop-commit-units.spec |

## M07 插件与恢复策略

生命周期：插件每 run 装配，finish/dispose 反序且有界，版本化私有 state 可恢复。允许声明 services、M05/M08/M10；禁止 writer、Session 或直接 provider。effects 为唯一应用入口。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M07.a | assembly/ordering/initialize | descriptors → 已排序 units | instances、stage inventory | 插件 loader | 重复/循环/版本错误在执行前拒绝 | loop-plugins.spec |
| M07.b | executePlugin/policyHook/calculationFrame | 深只读 snapshot → effects/action | plugin state、候选 origins | 声明 services | 迟到效果忽略；candidate push/filter 仅改副本 | loop-plugins.spec、recovery-contract.spec |
| M07.c | applyEffect/executeInternal | effect → M05 mutation/decision | 无 Context 可变字段 | loopContext、M08/M10 | 公共结构规则归 M05；失败保留原提交 | loop-plugins.spec、context-store.spec |

## M08 压缩

生命周期：一次压缩 operation；reserve 跨保存，finally 释放。允许 context calculation/M04/M05；禁止自判 Loop 额度和直接替换共享数组。阈值由 M07 policy 决定。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M08.a | compactionPolicy/compactionSupport | trigger/result → boundary 候选 | 本次请求 | context.tryAutoCompact | contract error 失败关闭 | before-request-preparation.spec、phase-boundaries.spec |
| M08.b | persistCompactSnapshot | summary/window → 自包含替换快照 | 候选 metadata | M04 commitCompaction | 压缩输出新身份，来源为保守全输入集合 | compaction-replacement-writer.spec、compact-snapshot-crash.spec |
| M08.c | commitContextCompaction | receipt → compact mutation | operation/reservation | M04 save → M05 apply | 保存后失败留原 receipt，可只恢复投影 | commit-receipt.spec、loop-commit-units.spec、sidecar-client.spec |

## M09 Lifecycle hooks

生命周期：host turn hooks 与 Loop iteration hooks 分开；unit 订阅释放不影响 hook 执行。允许 lifecycle dispatch 端口，禁止重复接管 SessionStart/End。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M09.a | hostLifecycleRuntime/hostAdapters | scope+stage → hook 选择 | 无 | lifecycle dispatch | Start/End 仅 host，BeforeRequest 仅 Loop | host-turn-units.spec、before-request-preparation.spec |
| M09.b | lifecycleDispatch | hook request → block/附加候选 | 本次 dispatch 结果 | M07 effects/M02/M03 | throw/block/abort 各保留正确优先级 | post-model-invocation.spec、before-request-preparation.spec |
| M09.c | lifecycle diagnostics/events | 原 hook outcome → diagnostic 副本 | 无 | M19 logger | observer 异常不替换主错误 | host-turn-units.spec、runtime-observation.spec |

## M10 Steer

生命周期：mailbox 会话，TurnSteerDelivery/HostSteerCommit 每 turn；结束关闭未应用项。允许 M04/M05，禁止普通消息保存第二遍。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M10.a | SteerMailbox drain/claim/close | item → pending/claimed | mailbox item state | M04 mutation recorder | FIFO、重复 item、关闭一次 | steer-mailbox.spec |
| M10.b | TurnSteerDelivery/HostSteerCommit.persist | item+message → canonical+receipt | item promise、durable cache | M04 commitTranscript | 保存期间取消仍等确认；相同 item 不双保存 | turn-steer-delivery.spec、tcp-sidecar-transport.spec |
| M10.c | SteerLifecycle/executeInternal/confirm | receipt → Context → applied/ack | applied set；reservation | M05、mailbox ack | 先保存再投影再确认；失败不授予附件权限 | loop-plugins.spec、user-steer.spec、sidecar-client.spec |

## M11 Request

生命周期：每模型调用；冻结 canonical/attempt 不复用可变请求。允许 context preparation/model metadata，禁止写 Context。来源保留已知映射，扩展不返回映射时明确 unavailable。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M11.a | AgentLoopRequestBuilder.createContextPrepareInput | Context copy → normalized candidate | 无 | M05 snapshot、requestPolicy | 不改变 Context；preview 不发业务请求 | request-policy.spec、provider-retry-prompt-snapshot.spec |
| M11.b | modelRequestAssembly/finalizePreparedModelRequest | 合并/准备/媒体 → canonical projection | 每次候选 | context.prepare、media materializer | 合并精确输入索引；opaque 转换只记录快照 | phase-boundaries.spec、runtime-subprocess.spec |
| M11.c | AgentLoopRequestPreparation.prepare | route/plugin → request.canonical | prepared+context revision | M12 prepare | retry 每次固定独立快照，不回写历史 | runtime-subprocess.spec、sidecar-client.spec |

## M12 模型执行

生命周期：logical call 包含独立 attempts；host iterator 关闭并 settlement 一次。允许 router/provider/invocation sink，禁止保存助手消息或决定 Loop 恢复。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M12.a | routerModelInvokerAdapter/RouterRuntime | invocation → logicalCall 显式映射/route | prepared route | provider config | 保留模型 invocation 含义，不映成 unit ID | sidecar-client.spec、invocation-accounting.spec |
| M12.b | streamModel beginInvocation/attempt | canonical → 实际 provider bytes | requestId/requestLogId/attempt | required stage → fetch | stage 失败禁止发送；retry 不覆盖前次 | invocationStageBarrier.spec、streamModelRetry.spec |
| M12.c | streamModelResponse/finishInvocation | response → canonical+audit | assembly、finished | invocation sink、M13 | timeout/cancel/不完整各自 outcome；append 失败诊断 | invocationStageBarrier.spec、runtime-subprocess.spec |

## M13 预算与用量

生命周期：每调用 accounting、Turn 仅聚合；settled map 每 turn dispose。允许 budget/cost estimation，禁止再次执行模型或从投影扣账。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M13.a | hostModelBudgetPort | request+limits → budget authorization | 无共享账 | estimator | 错误明确；不发模型请求 | invocation-accounting.spec、before-request-preparation.spec |
| M13.b | accountingModelInvokerPort/settleInvocation | logical call attempts → 一次 accounting | invocation/settled cache | M12 settlement | 重复 settlement 返回原值 | invocation-accounting.spec、tcp-sidecar-transport.spec |
| M13.c | mergeUsage/AgentSession projection | usage facts → Turn/session totals | 仅所属聚合值 | M04 turn summary | 缺失值不伪造；不再次扣费 | post-model-invocation.spec、session-projection-registry.spec |

## M14 工具执行

生命周期：工具 batch；host 管 checkpoint/tasks，cancel 等已开始调用排空。允许 M15/tool scheduler；禁止写 Context 或重放 unknown 副作用。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M14.a | tools/ToolExecution/hostToolPort | canonical calls → validated batch | batch input | M15 permission | repaired/incomplete 调用不执行 | loop-plugins.spec、permission-decision-port.spec |
| M14.b | scheduler.executeAll | allow → effects/results | owned task/abort state | tool runtime | 串并行及取消排空；迟到结果不重执行 | capability-tool-port.spec、tcp-sidecar-transport.spec |
| M14.c | result normalization/event drain | raw results → M16 candidates | 原始结果 | result observer、M16 | observer 后置，错误不吞真实执行事实 | loop-commit-units.spec、sidecar-client.spec |

## M15 权限/交互

生命周期：规则会话、等待请求 turn 内释放；允许 interaction/audit ports，禁止执行工具或修改 Loop messages。权限决定唯一在 permission owner。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M15.a | permission decide/rules | descriptor+host context → allow/deny/ask | rule snapshot | permission rule services | forged remote policy 以 host 为准 | permission-decision-port.spec、sidecar-client.spec |
| M15.b | permission/elicitation request buses | ask → correlated answer | pending request | interaction port | cancel/late/duplicate answer 不执行第二次 | tcp-sidecar-transport.spec |
| M15.c | final decision/audit | answer → final authorization | 仅决定状态 | M04 audit、M14 | malformed 失败关闭；deny 不执行 | permission-decision-port.spec、host-permission-mode-state.spec |

## M16 工具结果与配对

生命周期：pending ledger 每 run；真实结果或补偿提交后删除。允许 M04/M05，禁止重新执行工具。结构规则归 M05；执行事实与模型消息 recordKind 不同。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M16.a | projectToolResults/applyToolResultMessages | raw result → budgeted messages | 纯候选 | context.applyToolResults、M04→M05 | remote projection 在同一预留下保存/应用；失败 fallback 配对 | phase-boundaries.spec |
| M16.b | CommitLedger.wrap | saved call/result → pending table | pending、persistenceFailed | M04 confirmed callbacks | 同一 recordKind 不双写；保存失败禁补偿重试 | loop-commit-units.spec |
| M16.c | close/commitInterruptedToolResults | pending → missing result | 无额外 tool owner | persistLoopMessage → append | 真实结果后不补偿；取消仍排空已有保存 | loop-plugins.spec、phase-boundaries.spec |

## M17 传输与操作核对

生命周期：connection/stream；pending RPC、provider iterator 与 extension binding 在 finally 关闭。允许 wire/operation ledger 端口，禁止从 observer 推导业务提交。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M17.a | protocol/hello/acceptHandshakeResponse | v2 capabilities → 协商能力 | binding、supported flags | stdio/TCP | 旧端无观测继续；收据另协商，不丢旧事件保存 | module-protocol.spec、observation-transport.spec |
| M17.b | streamReplayStore/resume/ack | stream cursor → replay | 有界 replay/connection | original business owners | 同 event/operation 不重复 dispatch；换进程不 execute 重放 | sidecar-client.spec、tcp-sidecar-transport.spec |
| M17.c | operationLedger/reconcileUnknownTerminal | owner facts → confirmed/unknown | operation state | host reconciliation | 无确认保持 AGENT_LOOP_RESULT_UNKNOWN，无 public terminal | sidecar-client.spec、tcp-sidecar-transport.spec |

## M18 宿主附属产物

生命周期：artifact collector 每 turn dispose；title/suggestion 有独立 controller 和清理。允许其对应 storage/provider，禁止重写已提交结果。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M18.a | TurnRunner.finishArtifacts | result/workspace → artifact facts | finished promise、collector | artifact recorder | normal/catch/finally 共用一次；dispose 必达 | host-turn-finalization.spec、host-turn-units.spec |
| M18.b | title/suggestion tasks | prompt/result → candidate | task controller/promise | title/suggestion provider | 迟到 title 不改新 transcript；失败不改 result | turn-metadata-tail.spec |
| M18.c | finalizeSessionMetadata | final metadata → host tail | metadata snapshot | SessionMetadataStore | tail 失败不重试 result 保存 | host-turn-units.spec、turn-metadata-tail.spec |

## M19 统一观测

生命周期：observation 每 run，producer 含进程实例身份；child 共享序号。buffer 512，replay executions 64，collector queue 512。允许 Node ALS/crypto、类型与 sink；禁止调用业务保存或调度。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M19.a | RuntimeObservation/lifecycle adapter | correlation+owner facts → immutable record copy | producer seq、span/unit maps、producerOwners | injected sink/logger | scope 所有者 retain/release；最外层屏障后结束；sink/flush 异常隔离 | runtime-observation.spec |
| M19.b | ObservationBuffer/server publisher/JsonlRuntimeTraceSink | records → best-effort batches/JSONL | bounded queues、gap ranges | writable、filesystem | 不 await 业务；溢出有缺口；结束标记缺失降级 | observation-transport.spec、trace-store.spec |
| M19.c | queryRuntimeTrace integrity | record IDs/sequences/end → completeness | 每次查询本地 index | M20 | 重放去重，已收集 gap 不误报；malformed/缺尾不造完整 | trace-store.spec |

## M20 查询

生命周期：一次只读命令；不持有运行资源，存储关闭返回 unavailable。允许 M19、只读 invocation 日志，禁止补写、调度或调用 provider。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M20.a | cli/traceCli.runTraceCli | session + 一个 turn/model/message → query | parsed options | queryRuntimeTrace | 重复/冲突/非法参数拒绝 | runtime-subprocess.spec |
| M20.b | queryRuntimeTrace selection/join | IDs → Context/receipt/attempt relation | per-query maps | JSONL read、invocationLogPath | target missing unavailable；无跨 producer 虚构全序 | trace-store.spec、runtime-subprocess.spec |
| M20.c | integrity/reconstructable + text/json | snapshots/attempts → evidence output | 无权威 state | stdout | correlation 不返回 provider 正文；快照/日志缺失不可重建 | trace-store.spec、runtime-subprocess.spec |

## M21 运行占用与交付

生命周期：Handle 会话，Gateway fence 每 run，RunRegistry 有独立持久状态。允许 result/event ports；三个屏障独立，不共享 busy 标志，不再次保存宿主 result。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M21.a | scope/AgentHandle.submit/runQueuedPump/releaseRun | generator exit → idle/turn.settled | activeRuns、idle waiters | AgentSession generator | return/abort 后资源排空才 release；unit 结算不冒认 | agent-runtime-scope.spec、host-turn-finalization.spec |
| M21.b | InProcessGateway terminal fence/finally | host events → durable delivery drain | deferred terminals、queue、pending writes、pumpFinished | coordinator/RunRegistry | 正常排空记录 delivery.drained；超时泵未退出记录 delivery.detached；失败独立诊断 | gateway-turn-completion-fence.spec |
| M21.c | gateway/run/RunRegistry | run events → durable external projection | run record/lease | run event persistence | duplicate/late events 不覆盖；worker restart 依持久记录恢复 | run-registry.spec |
