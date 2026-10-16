# Runtime 内部维护卡

本文件是[迁移台账 4.4](agent-runtime-migration.zh.md#44-模块内部维护卡与证据门禁)的展开表，沿用同一 M/X 身份。历史代码版本、测试结果及样例见[实施证据](agent-runtime-evidence.zh.md)，不自动作为当前 checkout 或新增契约的通过证据。每个单元只修改自己拥有的“私有状态”；通过端口发起提交不等于拥有端口背后的状态。原始逐行覆盖与 AR 记录的可用性见[证据位置登记](module-responsibilities-review.zh.md#review-evidence-locations)。

表中“每 turn”表示绑定一次用户轮次；具体释放由资源 owner 负责，生成器 finally 是排空路径而非所有资源已释放的证明；“每 run”表示一次 Loop 执行；“会话”表示与 Session/Handle 同寿命并由 dispose 排空。同步候选计算无外部资源。所有观测端口都只接收副本。允许依赖为表中外部端口及类型，禁止反向持有下游可变字段。交接责任归属迁移台账 4.2；规范正文由[权威索引](module-entity-contract.zh.md#条款主题与唯一权威入口)定位，不在调用者复制。


## 维护卡的使用与细粒度覆盖

M01–M21 是 Runtime 职责切片，不是新目录或插件分类。一个文件可承载多个切片，但一个函数内每个权威写入/副作用只能归属一个具体单元；文件修改权另按实际文件分配。目录模块、其他领域 owner 与本表的关系见[迁移方案 4.0](agent-runtime-migration.zh.md#40-代码模块职责切片与外部-owner)。

下面保留 a/b/c 身份，并为每个单元增加 `.1/.2` 审查检查点。它们是审查子项，不要求创建新类、接口或执行器。表格是目标拆分清单，**全部新增检查点当前为待审**；“实际入口”是历史定位线索，须在本轮核实文件/符号/行，不构成逐行覆盖证据。

每个检查点完成时必须填写以下实例记录，不能只在父模块上打勾：

| 必填字段 | 填写规则 |
| --- | --- |
| 代码范围 | checkout、基线与未提交修改范围；文件、类、函数、起止行；无符号的初始化/注册/finally 代码同样登记 |
| 适用规则 | 权威条款链接、AGENTS.md 来源、UNI 项、关联 X 边；不适用须说明 |
| 输入与前置条件 | 谁创建、是否只读、scope/generation/revision、能力是否就绪 |
| 读取/写入/副作用 | 分开列字段及执行者；纯候选写入不冒充业务提交；共享对象别名必须追到真实 owner |
| 后置条件 | 返回值、事实/收据种类、谁消费；void 或日志不得当作持久确认 |
| 异常与资源 | 失败前后是否已产生效果、取消传播、排空者、重试决策者、资源释放时点 |
| 审核与证据 | 审查者、日期、正常/失败/并发场景、命令与结果、问题 ID；代码变化后哪些行失效 |

状态分为未审、审查中、有问题、待复验、通过、不适用。父单元通过必须覆盖两个检查点及该单元全部实际代码；两个检查点只是最小审查维度，不能代替文件/符号/行清单。新增职责沿父 ID 扩展 `.3` 等，不把无处归属的逻辑塞入 helper。历史测试短名是查找线索，必须解析到实际用例及本轮结果。

## M01 Session 调度

生命周期：会话；队列持久 mutation 经 recorder，旧 turn 的 finally 以 turn/controller 身份检查后才结算。允许 M02/M04/M10；禁止写 Context 或保存 Loop 结果。规则在 AgentTurnInbox/AgentSession。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M01.a | session/AgentTurnInbox.enqueue | queued input → admission | FIFO、item 去重 | M04 inbox mutation | 保存失败不推进；重复拒绝 | agent-turn-inbox.spec |
| M01.b | AgentSession.submitInternal/submitQueuedTurn | admission → TurnRunner stream | currentTurnId/controller | M02 run、M09 start | 初始化失败亦释放本 turn；不侵占新 turn | host-turn-finalization.spec |
| M01.c | AgentSession.settle/snapshotFromProjection | 已确认 result → 会话投影 | status、usage fallback | M04 projection、M10 finish | unknown 不制造 result；重复 settle 无效 | host-turn-units.spec、host-turn-finalization.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M01.a | M01.a.1 接纳身份与载荷一致性 | M01.a.2 入队确认与 FIFO 可见性 | M01.a 管队列 item；M04 执行入队事实保存 | 保存失败不出现可消费 item；重复 ID 异载荷拒绝 |
| M01.b | M01.b.1 领取并绑定 turn/controller | M01.b.2 启动失败与旧 finally 核对 | M01.b 管当前 turn 绑定；M02 处理输入 | 旧 turn 清理不得清空新 controller |
| M01.c | M01.c.1 读取已确认宿主结果 | M01.c.2 会话状态/usage 投影结算 | M01.c 只折叠 M03/M04 已确认事实 | unknown 不伪造成功；重复结算不重复聚合 |


## M02 输入处理

生命周期：每 turn；无长存资源。允许输入 processor、M04/M09；禁止 writer 实现和 Loop 调度。规范化规则在 TurnInputProcessor；接受顺序在 TurnRunner hostInput units。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M02.a | turn/TurnInputProcessor.accept | AgentInput → canonical 候选 | 无 | 无 | 失败不保存 | host-turn-units.spec |
| M02.b | TurnRunner host.turn.accept-input | accepted+synthetic → allAcceptedMessages | 本次候选 | 无 | 组合一次，不再拼入已接受历史 | runtime-subprocess.spec、host-turn-units.spec |
| M02.c | host.turn.commit-input/input-hooks | 候选 → receipt、entry 映射 | acceptedEntryId/sequence | M04 commitTranscript、M09 | 保存成功后才投影；hook 失败保留输入 | host-turn-finalization.spec、runtime-subprocess.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M02.a | M02.a.1 输入类型与规范化 | M02.a.2 附件及文本候选来源 | M02.a 生成候选；附件权限仍归所属 owner | 非法输入不提交；规范化不修改历史 |
| M02.b | M02.b.1 accepted 与 synthetic 顺序 | M02.b.2 初始消息集合去重 | M02.b 组合本次候选；不得再接纳历史 | 重复调用不把 synthetic 拼接两次 |
| M02.c | M02.c.1 发出输入提交命令 | M02.c.2 收据映射后触发输入 hook | M02.c 编排；M04 保存；M09 执行 hook | 保存失败不进入 Context；hook 失败不重存输入 |


## M03 宿主结算

生命周期：每 turn；finalization promise 只创建一次，必需尾部在 finally 排空。允许 M04/M09/M18/M01，禁止释放 Handle 或重试 result_unknown。规则在 TurnRunner.runObserved。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M03.a | runObserved result normalization | Loop result/error → hostResult | primaryError、hostResult | M06 result | 主错误优先；unknown 原样传播 | host-turn-finalization.spec |
| M03.b | finalize/host.turn.commit-result | hostResult → turn.committed | finalization promise、committed | M04 recorder.finishTurn | 保存仅尝试一次；失败不发确定完成 | host-turn-finalization.spec、commit-receipt.spec |
| M03.c | hostFinalize/hostSettle | confirmed result → metadata/settle | entered、尾部完成状态 | M09/M18/M01 | return/throw/abort 都排空；不把 unit completed 当 Handle 排空 | host-turn-units.spec、gateway-turn-completion-fence.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M03.a | M03.a.1 Loop result/error 分类 | M03.a.2 主错误与 unknown 优先级 | M03.a 归一宿主结果候选，不改变 Loop 事实 | 清理异常不能掩盖主错误或 unknown |
| M03.b | M03.b.1 一次 finalization 入口 | M03.b.2 终态提交确认边界 | M03.b 管 finalization promise；M04 管持久终态 | 并发 finalize 共用结果；失败不发布确定完成 |
| M03.c | M03.c.1 必需尾部和可选任务分类 | M03.c.2 结算通知与清理排空 | M03.c 编排 M09/M18/M01；M21 自管屏障 | return/throw/abort 均清理；不代发 delivery.drained |


## M04 Transcript 提交

生命周期：writer 会话、operation ledger 与 writer 同寿命（WeakMap）；JSONL writer 关闭后排空在途写入，旧 metadata 行为保持。允许 SessionEventStore/persistence，禁止 Context 调度。收据来自本次 append 返回 entry，绝不取最新 sequence 代替。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M04.a | runtime/context/CommitReceipt.commitTranscript | operation+JSON payload → cached promise | operation payload/结果 ledger | writer 命令 | 同 ID 异载荷拒绝；先注册再调用，重入不双写 | commit-receipt.spec |
| M04.b | InMemory/JsonlTranscriptWriter.append | draft → runtimeCommit 同 entry + 精确 refs | writer writeTail、scope entries | SessionEventStore.append | unknown 拒绝保留；关闭时收据命令不得静默成功 | commit-receipt.spec、turn-metadata-tail.spec |
| M04.c | queryCommitEntries/AgentTranscriptProjections | persisted entry → 原 receipt、entry/位置映射 | projection state | eventStore.read | 重开按原 operation 查询；无确认事实不承诺 exactly-once | commit-receipt.spec、session-projection-registry.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M04.a | M04.a.1 operation/recordKind 及载荷校验 | M04.a.2 先登记后执行的幂等命令 | M04.a 管提交去重，不决定业务是否重试 | 重入不双写；同 ID 异载荷冲突 |
| M04.b | M04.b.1 串行 append 与持久确认 | M04.b.2 精确 entry/ref 收据返回 | M04.b writer 拥有 entry/写序号 | 并发收据不串单；void 不冒充精确 receipt |
| M04.c | M04.c.1 按原 operation 查询事实 | M04.c.2 重建只读历史投影 | M04.c 投影不修改已保存事实 | 重开缺证据保持未知；禁止读取最新序号猜提交 |


## M05 Context

生命周期：每 run；WeakMap 绑定 input，结束后无全局状态根。允许 canonical 类型和 M19，禁止 writer/model/Session。结构与身份规则只定义在 ContextStore，完成配对检查显式调用 validateCompletedToolProjection。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M05.a | ContextStore constructor/apply identity | entry/位置与 sources → messageId/version | contextId、revision、message refs | M04 只读映射 | 重复文本分 ID；无映射新建 ID，不猜相似度 | context-store.spec、runtime-subprocess.spec |
| M05.b | validate/reserve/apply | candidate+expectedRevision → mutation receipt | reservation、appliedOperations、facts | M19 record | 校验失败不变；保存期间不能越过；重放拒绝 | context-store.spec、commit-receipt.spec |
| M05.c | snapshot/messages/receipts | state → 冻结快照或深复制 | 无额外权威字段 | M07/M11 只读 | 嵌套 metadata/content 不可绕写 | context-store.spec、loop-plugins.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M05.a | M05.a.1 历史加载身份映射 | M05.a.2 重复消息及内容版本分配 | M05.a 管运行内 message refs；持久来源来自 M04 | 相同文本不同出现位置可区分；无映射不猜身份 |
| M05.b | M05.b.1 expectedRevision/候选校验与预留 | M05.b.2 原子 apply 与 mutation receipt | M05.b 唯一修改 Context 内容和 revision | 失败不增 revision；保存后投影失败不再次保存 |
| M05.c | M05.c.1 快照深隔离 | M05.c.2 来源与 mutation 只读导出 | M05.c 输出快照，不能提供可变别名 | 嵌套 content/metadata 修改不能绕过 apply |


## M06 Loop 编排

生命周期：每 run；模型 iterator、插件实例在 finally 释放。允许 M07/M11/M12/M14/M16，禁止持有 writer 和会话状态；messages 仅为 Context getter 的副本。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M06.a | AgentLoop.runOrdered | stage result → 下一阶段 | 控制流、model invocation 计数 | M07/M11/M12/M14 | short-circuit 不执行后续阶段 | loop-plugins.spec、phase-boundaries.spec |
| M06.b | nextTurnCount/iteration.advance | retry/continue → 额度裁决 | turnCount、停止原因 | M07 建议 | 内部 steer continuation 不吃 plugin retry 额度 | loop-plugins.spec、recovery-contract.spec |
| M06.c | TurnFinalizer.complete | terminal candidate → loop.finished/result | 无消息 owner | M16 close pairs、contextCapture | cancel 补偿经 store；capture 失败不改确定结果 | phase-boundaries.spec、loop-commit-units.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M06.a | M06.a.1 阶段进入与依赖顺序 | M06.a.2 阶段退出及短路传播 | M06.a 编排，不复制下游执行逻辑 | stop 后不再执行后续 effect/工具 |
| M06.b | M06.b.1 续跑原因归类 | M06.b.2 迭代额度唯一裁决 | M06.b 管 Loop 额度；M12 管 provider attempt | provider retry 不重复消费 Loop 额度 |
| M06.c | M06.c.1 Loop 终态候选归一 | M06.c.2 调用配对收尾并返回结果 | M06.c 返回 Loop 结果；M16 补配对；M03 保存宿主终态 | Loop 返回不等于宿主提交或运行释放 |


## M07 插件与恢复策略

生命周期：插件每 run 装配，finish/dispose 反序且有界，版本化私有 state 可恢复。允许声明 services、M05/M08/M10；禁止 writer、Session 或直接 provider。effects 为唯一应用入口。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M07.a | assembly/ordering/initialize | descriptors → 已排序 units | instances、stage inventory | 插件 loader | 重复/循环/版本错误在执行前拒绝 | loop-plugins.spec |
| M07.b | executePlugin/policyHook/calculationFrame | 深只读 snapshot → effects/action | plugin state、候选 origins | 声明 services | 迟到效果忽略；candidate push/filter 仅改副本 | loop-plugins.spec、recovery-contract.spec |
| M07.c | applyEffect/executeInternal | effect → M05 mutation/decision | 无 Context 可变字段 | loopContext、M08/M10 | 公共结构规则归 M05；失败保留原提交 | loop-plugins.spec、context-store.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M07.a | M07.a.1 descriptor 版本/依赖/排序 | M07.a.2 初始化及失败反向释放 | M07.a 管 run 内实例；不建平行装配注册中心 | 缺依赖或循环不进入 ready；半初始化可回滚 |
| M07.b | M07.b.1 深只读 snapshot 调用 handler | M07.b.2 候选 effects 与控制建议收集 | M07.b 仅插件私有状态和候选 | 迟到 handler 不写新 generation；不直接调用 writer |
| M07.c | M07.c.1 effect 类型及阶段合法性 | M07.c.2 派发到状态 owner/编排器 | M07.c 解释器派发；M05 应用、M06 裁决 | 同一 effect 只派发一次；非法 effect 不部分旁路写入 |


## M08 压缩

生命周期：一次压缩 operation；reserve 跨保存，finally 释放。允许 context calculation/M04/M05；禁止自判 Loop 额度和直接替换共享数组。阈值由 M07 policy 决定。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M08.a | compactionPolicy/compactionSupport | trigger/result → boundary 候选 | 本次请求 | context.tryAutoCompact | contract error 失败关闭 | before-request-preparation.spec、phase-boundaries.spec |
| M08.b | persistCompactSnapshot | summary/window → 自包含替换快照 | 候选 metadata | M04 commitCompaction | 压缩输出新身份，来源为保守全输入集合 | compaction-replacement-writer.spec、compact-snapshot-crash.spec |
| M08.c | commitContextCompaction | receipt → compact mutation | operation/reservation | M04 save → M05 apply | 保存后失败留原 receipt，可只恢复投影 | commit-receipt.spec、loop-commit-units.spec、sidecar-client.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M08.a | M08.a.1 触发原因和输入版本固定 | M08.a.2 调用压缩计算端口 | M08.a 组织请求；自动阈值归 M07 | 手动与自动同 revision 冲突显式处理 |
| M08.b | M08.b.1 摘要/保留窗口候选 | M08.b.2 替换快照及来源映射 | M08.b 纯候选；模型执行经 M12 | 无法精确映射保守删除/新增；不直接替换 Context |
| M08.c | M08.c.1 保存前预留与持久确认 | M08.c.2 应用后释放或记录投影失败 | M08.c 编排 M04→M05，不拥有两者状态 | 保存成功应用失败只恢复投影；取消等提交结果 |


## M09 Lifecycle hooks

生命周期：host turn hooks 与 Loop iteration hooks 分开；unit 订阅释放不影响 hook 执行。允许 lifecycle dispatch 端口，禁止重复接管 SessionStart/End。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M09.a | hostLifecycleRuntime/hostAdapters | scope+stage → hook 选择 | 无 | lifecycle dispatch | Start/End 仅 host，BeforeRequest 仅 Loop | host-turn-units.spec、before-request-preparation.spec |
| M09.b | lifecycleDispatch | hook request → block/附加候选 | 本次 dispatch 结果 | M07 effects/M02/M03 | throw/block/abort 各保留正确优先级 | post-model-invocation.spec、before-request-preparation.spec |
| M09.c | lifecycle diagnostics/events | 原 hook outcome → diagnostic 副本 | 无 | M19 logger | observer 异常不替换主错误 | host-turn-units.spec、runtime-observation.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M09.a | M09.a.1 host/Loop scope 与阶段选择 | M09.a.2 一次 hook invocation 身份 | M09.a 选择 hook；触发权归明确调用方 | 同名不同 scope 不混淆；Start/End 不双触发 |
| M09.b | M09.b.1 处理器执行与 block/throw | M09.b.2 附加候选向调用方交回 | M09.b 管 hook 执行；状态修改经所属 owner | 不得借 hook 绕过 Context/权限/提交入口 |
| M09.c | M09.c.1 保留原 hook outcome | M09.c.2 诊断副本交 M19 | M09.c 观察输出不拥有业务结果 | 订阅者失败不改变 hook 的原决定 |


## M10 Steer

生命周期：mailbox 会话，TurnSteerDelivery/HostSteerCommit 每 turn；结束关闭未应用项。允许 M04/M05，禁止普通消息保存第二遍。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M10.a | SteerMailbox drain/claim/close | item → pending/claimed | mailbox item state | M04 mutation recorder | FIFO、重复 item、关闭一次 | steer-mailbox.spec |
| M10.b | TurnSteerDelivery/HostSteerCommit.persist | item+message → canonical+receipt | item promise、durable cache | M04 commitTranscript | 保存期间取消仍等确认；相同 item 不双保存 | turn-steer-delivery.spec、tcp-sidecar-transport.spec |
| M10.c | SteerLifecycle/executeInternal/confirm | receipt → Context → applied/ack | applied set；reservation | M05、mailbox ack | 先保存再投影再确认；失败不授予附件权限 | loop-plugins.spec、user-steer.spec、sidecar-client.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M10.a | M10.a.1 mailbox 入队/领取顺序 | M10.a.2 关闭与未应用项终结 | M10.a 管 item 状态；不拥有普通 turn 队列 | 重复 drain 不重复 claim；关闭后不接纳 |
| M10.b | M10.b.1 item 与保存命令身份绑定 | M10.b.2 等待确认并缓存原收据 | M10.b 发 M04 命令；不走普通消息第二次提交 | 取消发生在保存中仍等结果；重连查原 item |
| M10.c | M10.c.1 收据对应 Context 应用 | M10.c.2 applied 确认与附属授权 | M10.c 编排 M05→mailbox ack | 投影失败不 ack；重放不重复 revision 或授予权限 |


## M11 Request

生命周期：每模型调用；冻结 canonical/attempt 不复用可变请求。允许 context preparation/model metadata，禁止写 Context。来源保留已知映射，扩展不返回映射时明确 unavailable。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M11.a | AgentLoopRequestBuilder.createContextPrepareInput | Context copy → normalized candidate | 无 | M05 snapshot、requestPolicy | 不改变 Context；preview 不发业务请求 | request-policy.spec、provider-retry-prompt-snapshot.spec |
| M11.b | modelRequestAssembly/finalizePreparedModelRequest | 合并/准备/媒体 → canonical projection | 每次候选 | context.prepare、media materializer | 合并精确输入索引；opaque 转换只记录快照 | phase-boundaries.spec、runtime-subprocess.spec |
| M11.c | AgentLoopRequestPreparation.prepare | route/plugin → request.canonical | prepared+context revision | M12 prepare | retry 每次固定独立快照，不回写历史 | runtime-subprocess.spec、sidecar-client.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M11.a | M11.a.1 读取确定 Context revision | M11.a.2 构建请求准备候选 | M11.a 只读 M05；策略不写回源 Context | prepare/filter 不改变消息源及嵌套对象 |
| M11.b | M11.b.1 系统提示/媒体/工具定义装配 | M11.b.2 变换索引及来源缺口 | M11.b 拥有 canonical 候选，不拥有历史 | opaque 变换明确 unavailable；来源不靠文本相似度 |
| M11.c | M11.c.1 冻结 canonical 及来源 | M11.c.2 交接 logical call 与 attempt 输入 | M11.c 固定请求；M12 拥有 provider 请求 | 重试输入变化有独立快照；不覆盖前次 |


## M12 模型执行

生命周期：logical call 包含独立 attempts；host iterator 关闭并 settlement 一次。允许 router/provider/invocation sink，禁止保存助手消息或决定 Loop 恢复。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M12.a | routerModelInvokerAdapter/RouterRuntime | invocation → logicalCall 显式映射/route | prepared route | provider config | 保留模型 invocation 含义，不映成 unit ID | sidecar-client.spec、invocation-accounting.spec |
| M12.b | streamModel beginInvocation/attempt | canonical → 实际 provider bytes | requestId/requestLogId/attempt | required stage → fetch | stage 失败禁止发送；retry 不覆盖前次 | invocationStageBarrier.spec、streamModelRetry.spec |
| M12.c | streamModelResponse/finishInvocation | response → canonical+audit | assembly、finished | invocation sink、M13 | timeout/cancel/不完整各自 outcome；append 失败诊断 | invocationStageBarrier.spec、runtime-subprocess.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M12.a | M12.a.1 provider 选择与 prepared 绑定 | M12.a.2 canonical 到 provider 格式映射 | M12.a 管调用绑定；不把路由状态留在 Loop | 旧 invocation 不热切换实现 |
| M12.b | M12.b.1 attempt 身份/deadline 与发送前门禁 | M12.b.2 发送及 provider 层重试 | M12.b 执行 provider I/O；预算准入归 M13 | 必需 stage 失败不发请求；unknown 不盲目重发 |
| M12.c | M12.c.1 响应流组装/iterator 关闭 | M12.c.2 调用结算及事实输出 | M12.c 管响应资源；M13 记用量、M04 保存消息 | 关闭/取消排空；响应成功不等于助手消息已保存 |


## M13 预算与用量

生命周期：每调用 accounting、Turn 仅聚合；settled map 每 turn dispose。允许 budget/cost estimation，禁止再次执行模型或从投影扣账。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M13.a | hostModelBudgetPort | request+limits → budget authorization | 无共享账 | estimator | 错误明确；不发模型请求 | invocation-accounting.spec、before-request-preparation.spec |
| M13.b | accountingModelInvokerPort/settleInvocation | logical call attempts → 一次 accounting | invocation/settled cache | M12 settlement | 重复 settlement 返回原值 | invocation-accounting.spec、tcp-sidecar-transport.spec |
| M13.c | mergeUsage/AgentSession projection | usage facts → Turn/session totals | 仅所属聚合值 | M04 turn summary | 缺失值不伪造；不再次扣费 | post-model-invocation.spec、session-projection-registry.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M13.a | M13.a.1 输入 token/cost 估算 | M13.a.2 限额判断与预算返回 | M13.a 预算规则；不得通过估算调用模型 | 缺失估算显式标记，不伪造准确值 |
| M13.b | M13.b.1 收集各 attempt usage | M13.b.2 logical call 一次结算 | M13.b 管记账去重；不由投影再扣账 | 重复 settle 返回一致结果；部分 usage 可诊断 |
| M13.c | M13.c.1 turn usage 聚合 | M13.c.2 session summary 只读投影 | M13.c 管所属聚合；M04 保存 summary | 跨 turn 不串账；缺值不按零成功掩盖 |


## M14 工具执行

生命周期：工具 batch；host 管 checkpoint/tasks，cancel 等已开始调用排空。允许 M15/tool scheduler；禁止写 Context 或重放 unknown 副作用。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M14.a | tools/ToolExecution/hostToolPort | canonical calls → validated batch | batch input | M15 permission | repaired/incomplete 调用不执行 | loop-plugins.spec、permission-decision-port.spec |
| M14.b | scheduler.executeAll | allow → effects/results | owned task/abort state | tool runtime | 串并行及取消排空；迟到结果不重执行 | capability-tool-port.spec、tcp-sidecar-transport.spec |
| M14.c | result normalization/event drain | raw results → M16 candidates | 原始结果 | result observer、M16 | observer 后置，错误不吞真实执行事实 | loop-commit-units.spec、sidecar-client.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M14.a | M14.a.1 工具调用结构/参数校验 | M14.a.2 携带 host context 请求权限 | M14.a 管 batch 输入；M15 唯一决定权限 | 截断/无效调用不执行；不自行覆盖 deny |
| M14.b | M14.b.1 调度并发与启动边界 | M14.b.2 取消在途并等待排空 | M14.b 调度；工具/provider 拥有具体外部效果 | 取消不提前完成；沙盒缺失不回退宿主 |
| M14.c | M14.c.1 真实结果及未知结果归一 | M14.c.2 事件排空后交 M16 | M14.c 不生成 Context 消息事实 | 结果观察异常不导致重复执行 |


## M15 权限/交互

生命周期：规则会话、等待请求 turn 内释放；允许 interaction/audit ports，禁止执行工具或修改 Loop messages。权限决定唯一在 permission owner。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M15.a | permission decide/rules | descriptor+host context → allow/deny/ask | rule snapshot | permission rule services | forged remote policy 以 host 为准 | permission-decision-port.spec、sidecar-client.spec |
| M15.b | permission/elicitation request buses | ask → correlated answer | pending request | interaction port | cancel/late/duplicate answer 不执行第二次 | tcp-sidecar-transport.spec |
| M15.c | final decision/audit | answer → final authorization | 仅决定状态 | M04 audit、M14 | malformed 失败关闭；deny 不执行 | permission-decision-port.spec、host-permission-mode-state.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M15.a | M15.a.1 host 规则和 scope 读取 | M15.a.2 allow/deny/ask 计算 | M15.a 管权限规则，不接受远端提升权限 | 缺能力 fail closed；deny 路径无工具副作用 |
| M15.b | M15.b.1 交互 request 绑定与等待 | M15.b.2 答复校验/失效/取消 | M15.b 管 pending interaction，不执行工具 | 迟到/重复/错 scope 答案无效 |
| M15.c | M15.c.1 最终决定固定 | M15.c.2 审计命令及决定交付 | M15.c 唯一授权决定；审计存储 owner 保存 | 日志不是授权；审计失败按声明契约传播 |


## M16 工具结果与配对

生命周期：pending ledger 每 run；真实结果或补偿提交后删除。允许 M04/M05，禁止重新执行工具。结构规则归 M05；执行事实与模型消息 recordKind 不同。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M16.a | projectToolResults/applyToolResultMessages | raw result → budgeted messages | 纯候选 | context.applyToolResults、M04→M05 | remote projection 在同一预留下保存/应用；失败 fallback 配对 | phase-boundaries.spec |
| M16.b | CommitLedger.wrap | saved call/result → pending table | pending、persistenceFailed | M04 confirmed callbacks | 同一 recordKind 不双写；保存失败禁补偿重试 | loop-commit-units.spec |
| M16.c | close/commitInterruptedToolResults | pending → missing result | 无额外 tool owner | persistLoopMessage → append | 真实结果后不补偿；取消仍排空已有保存 | loop-plugins.spec、phase-boundaries.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M16.a | M16.a.1 原始结果体积/格式投影 | M16.a.2 候选消息提交后应用 | M16.a 编排 M04→M05；M14 仍拥有执行事实 | 投影错误不能再次执行工具 |
| M16.b | M16.b.1 已保存调用登记 pending | M16.b.2 真实结果确认后消除 pending | M16.b 台账是配对状态，不是第二份提交历史 | 同 recordKind 不双写；持久失败不盲目补偿 |
| M16.c | M16.c.1 关闭时识别真正缺失结果 | M16.c.2 补偿消息唯一提交与应用 | M16.c 只补模型消息；不伪造执行成功 | 迟到真实结果与补偿只由一次仲裁决定 |


## M17 传输与操作核对

生命周期：connection/stream；pending RPC、provider iterator 与 extension binding 在 finally 关闭。允许 wire/operation ledger 端口，禁止从 observer 推导业务提交。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M17.a | protocol/hello/acceptHandshakeResponse | v2 capabilities → 协商能力 | binding、supported flags | stdio/TCP | 旧端无观测继续；收据另协商，不丢旧事件保存 | module-protocol.spec、observation-transport.spec |
| M17.b | streamReplayStore/resume/ack | stream cursor → replay | 有界 replay/connection | original business owners | 同 event/operation 不重复 dispatch；换进程不 execute 重放 | sidecar-client.spec、tcp-sidecar-transport.spec |
| M17.c | operationLedger/reconcileUnknownTerminal | owner facts → confirmed/unknown | operation state | host reconciliation | 无确认保持 AGENT_LOOP_RESULT_UNKNOWN，无 public terminal | sidecar-client.spec、tcp-sidecar-transport.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M17.a | M17.a.1 版本/能力协商 | M17.a.2 连接 generation 与业务身份映射 | M17.a 管传输绑定；领域身份由原 owner 分配 | 旧端不发送未协商字段；未知能力不假装支持 |
| M17.b | M17.b.1 有界 replay 与 ack 水位 | M17.b.2 重连后的投递去重 | M17.b 重放消息，不重跑未知外部效果 | 旧 generation 响应不能完成新 request |
| M17.c | M17.c.1 按 operation 查询原 owner | M17.c.2 失败/未知结果向调用方传递 | M17.c 只核对，不产生提交事实 | observer completed 不用于判成功；重启无事实保持未知 |


## M18 宿主附属产物

生命周期：artifact collector 每 turn dispose；title/suggestion 有独立 controller 和清理。允许其对应 storage/provider，禁止重写已提交结果。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M18.a | TurnRunner.finishArtifacts | result/workspace → artifact facts | finished promise、collector | artifact recorder | normal/catch/finally 共用一次；dispose 必达 | host-turn-finalization.spec、host-turn-units.spec |
| M18.b | title/suggestion tasks | prompt/result → candidate | task controller/promise | title/suggestion provider | 迟到 title 不改新 transcript；失败不改 result | turn-metadata-tail.spec |
| M18.c | finalizeSessionMetadata | final metadata → host tail | metadata snapshot | SessionMetadataStore | tail 失败不重试 result 保存 | host-turn-units.spec、turn-metadata-tail.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M18.a | M18.a.1 artifact 收集与一次 finish | M18.a.2 collector 释放 | M18.a artifact owner 保存产物；不重写 result | normal/catch/finally 共用一次收集 |
| M18.b | M18.b.1 标题/建议异步任务绑定 | M18.b.2 候选提交与过期结果抑制 | M18.b 各领域 owner 管候选/存储；模型经 M12 | 迟到任务不覆盖用户新标题；失败不改终态 |
| M18.c | M18.c.1 metadata 目标及版本核对 | M18.c.2 独立尾部保存与清理 | M18.c metadata owner；Transcript 仍经 M04 | 尾部失败不重新提交 host result |


## M19 统一观测

生命周期：observation 每 run，producer 含进程实例身份；child 共享序号。buffer 512，replay executions 64，collector queue 512。允许 Node ALS/crypto、类型与 sink；禁止调用业务保存或调度。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M19.a | RuntimeObservation/lifecycle adapter | correlation+owner facts → immutable record copy | producer seq、span/unit maps、producerOwners | injected sink/logger | scope 所有者 retain/release；最外层屏障后结束；sink/flush 异常隔离 | runtime-observation.spec |
| M19.b | ObservationBuffer/server publisher/JsonlRuntimeTraceSink | records → best-effort batches/JSONL | bounded queues、gap ranges | writable、filesystem | 不 await 业务；溢出有缺口；结束标记缺失降级 | observation-transport.spec、trace-store.spec |
| M19.c | queryRuntimeTrace integrity | record IDs/sequences/end → completeness | 每次查询本地 index | M20 | 重放去重，已收集 gap 不误报；malformed/缺尾不造完整 | trace-store.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M19.a | M19.a.1 继承/显式传递 correlation | M19.a.2 分配 producer 序号与 span | M19.a 只拥有观测身份，不重新创建业务身份 | 转发保留 eventId；模型 invocation 不改成 unit ID |
| M19.b | M19.b.1 有界缓冲/跨进程转发 | M19.b.2 观测落盘与缺口记录 | M19.b 只存事实副本；provider 正文复用调用存储 | sink/flush 故障不覆盖业务结果；溢出可见 |
| M19.c | M19.c.1 事件去重及序号/终止校验 | M19.c.2 输出完整性判断依据 | M19.c 唯一观测完整性规则，M20 消费 | 乱序不造全序；缺尾/冲突不标完整 |


## M20 查询

生命周期：一次只读命令；不持有运行资源，存储关闭返回 unavailable。允许 M19、只读 invocation 日志，禁止补写、调度或调用 provider。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M20.a | cli/traceCli.runTraceCli | session + 一个 turn/model/message → query | parsed options | queryRuntimeTrace | 重复/冲突/非法参数拒绝 | runtime-subprocess.spec |
| M20.b | queryRuntimeTrace selection/join | IDs → Context/receipt/attempt relation | per-query maps | JSONL read、invocationLogPath | target missing unavailable；无跨 producer 虚构全序 | trace-store.spec、runtime-subprocess.spec |
| M20.c | integrity/reconstructable + text/json | snapshots/attempts → evidence output | 无权威 state | stdout | correlation 不返回 provider 正文；快照/日志缺失不可重建 | trace-store.spec、runtime-subprocess.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M20.a | M20.a.1 解析范围/能力/权限 | M20.a.2 选择只读数据源 | M20.a 查询入口；授权依据来自宿主 | 越界拒绝；存储未启用 unavailable |
| M20.b | M20.b.1 按业务/消息/调用身份关联 | M20.b.2 保留来源缺失与 gap | M20.b 构建每次查询索引，不建历史权威 | 重复查询不补写；缺数据不猜关系 |
| M20.c | M20.c.1 快照/请求可重建性判断 | M20.c.2 格式化及兼容输出 | M20.c 输出 M19 完整性与独立 reconstructable | 无 gap 不等于可重建；兼容层保留 reasons |


## M21 运行占用与交付

生命周期：Handle 会话，Gateway fence 每 run，RunRegistry 有独立持久状态。允许 result/event ports；三个屏障独立，不共享 busy 标志，不再次保存宿主 result。

| 单元 | 实际入口 | 输入 → 输出/事实 | 私有状态 | 外部端口 | 异常/取消/重放 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M21.a | scope/AgentHandle.submit/runQueuedPump/releaseRun | generator exit → idle/turn.settled | activeRuns、idle waiters | AgentSession generator | return/abort 后资源排空才 release；unit 结算不冒认 | agent-runtime-scope.spec、host-turn-finalization.spec |
| M21.b | InProcessGateway terminal fence/finally | host events → durable delivery drain | deferred terminals、queue、pending writes、pumpFinished | coordinator/RunRegistry | 正常排空记录 delivery.drained；超时泵未退出记录 delivery.detached；失败独立诊断 | gateway-turn-completion-fence.spec |
| M21.c | gateway/run/RunRegistry | run events → durable external projection | run record/lease | run event persistence | duplicate/late events 不覆盖；worker restart 依持久记录恢复 | run-registry.spec |

### 细分检查点（目标划分，待审）

| 单元 | 第一个检查点 | 第二个检查点 | 状态/副作用归属与交接 | 必验失败或竞态 |
| --- | --- | --- | --- | --- |
| M21.a | M21.a.1 跟踪实际运行及生成器退出 | M21.a.2 释放占用/唤醒 idle | M21.a Handle 管 activeRuns，不保存终态 | Loop finished 或 unit completed 不提前解锁 |
| M21.b | M21.b.1 消费宿主终态与交付队列 | M21.b.2 排空/超时 detached 区分 | M21.b Gateway 管交付，不改变已保存结果 | 未退出 pump 不标 drained；失败独立记录 |
| M21.c | M21.c.1 RunRegistry 事件/lease 更新 | M21.c.2 对外状态及恢复投影 | M21.c 管外部运行投影，不重跑业务 | 迟到事件不覆盖新 run；恢复需原持久依据 |
