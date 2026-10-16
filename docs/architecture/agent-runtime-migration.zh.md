# Agent Runtime 架构契约迁移方案

历史状态（2026-10-15，非本轮重新验收）：四阶段实现已接入，历史验收结果见[实施证据](agent-runtime-evidence.zh.md)（2026-10-15）。基线为 `standalone_alpha1_clean_1009` worktree 的 `c48d087bb` 加既有未提交修改。本文第 1 节保留迁移前差距；当前入口、63 个内部单元及验证边界分别见第 4 节、[维护卡](agent-runtime-internals.zh.md)和实施证据。

本轮细化只修改文档。第 4.3/4.4 的“已验证”统一标记为“历史已验证”，保留原结论但不升级到新增协议或当前代码。当前逐行覆盖与 AR 原始记录未定位，见[证据位置登记](module-responsibilities-review.zh.md#review-evidence-locations)。本轮新增细分项均待审。

规范正文按[唯一权威索引](module-entity-contract.zh.md#条款主题与唯一权威入口)读取；全仓代码模块归[全局职责台账](module-responsibilities-review.zh.md)，本文负责 Runtime 迁移切片和交接，不另建一套全仓模块体系。

## 1. 基线与差距清单（迁移前历史）

| 子系统 / owner | 当前入口与事实 | 迁移缺口 |
| --- | --- | --- |
| 宿主输入、终态 / TurnRunner、recorder | [TurnRunner](../../src/agent/turn/TurnRunner.ts)、[writer](../../src/session/transcript/TranscriptWriter.ts) | 已有输入/finalization units；保存回调一般无逐操作收据 |
| Loop / AgentLoop、CommitLedger | [AgentLoop](../../src/agent/loop/AgentLoop.ts)、[CommitLedger](../../src/agent/loop/CommitLedger.ts) | 仍直接 push、替换上下文及补偿消息 |
| 插件 effects / LoopPluginRuntime | [执行器](../../src/agent/loop/plugins/LoopPluginRuntime.ts)、[装配同步](../../src/agent/loop/plugins/createLoopComposition.ts) | append/replace/commit/compact、committedSteer 和 sync 尚未统一 revision |
| 请求准备 / preparation、assembly | [准备阶段](../../src/agent/loop/model/AgentLoopRequestPreparation.ts)、[请求装配](../../src/agent/loop/model/modelRequestAssembly.ts) | 准备结果替换上下文；请求规范化会合并消息，媒体物化形成独立请求投影 |
| 工具结果 / tool batch、context 能力 | [结果应用](../../src/agent/loop/tools/applyToolResultMessages.ts)、[批次阶段](../../src/agent/loop/tools/toolBatchStages.ts) | 远程投影后 splice 权威数组，再逐条保存和追加；需保留实际顺序和消息来源 |
| 恢复、压缩 / 内置策略及支持层 | [模型恢复](../../src/agent/loop/recovery/modelErrorRecovery.ts)、[响应恢复](../../src/agent/loop/recovery/responseIntegrity.ts)、[压缩支持](../../src/agent/loop/compaction/compactionSupport.ts)、[中断响应](../../src/agent/loop/completeAbortedResponse.ts) | 临时提示消费、截断/过滤、压缩替换、部分响应保存均要归因 |
| 传输 / host 与 sidecar | [模块协议](../../src/agent/modules/protocol.ts)、[操作 ledger](../../src/agent/modules/transport/operationLedger.ts)、[传输 observer](../../src/agent/modules/transport/sidecarTransportObserver.ts) | 已有操作身份、恢复和被动观察；没有统一 unit/mutation 跨进程汇总 |
| 日志 / invocation storage | [模型调用记录](../../src/storage/invocationStorage.ts) | 已有请求内容和 attempt；缺少 Context 版本、unit 调用与修改链关联 |

实施阶段 2 前须以此表为种子完成写入审计，补齐 `recovery/ModelRecoveryContext.ts`、`outputBeforeCommit.ts`、`outputBeforeStop.ts`、插件 recovery/compaction policies 以及上下文能力返回值。搜索不能仅匹配 `messages.push`：数组赋值、splice、filter、slice、嵌套 content/metadata 修改和别名同步都必须检查。

审计结果将每个入口归类为权威 Context 写入、候选纯计算或 Request 投影，并标明最终应用点；`projectToolResults` 等局部数组构建不因此成为新的状态 owner。逐项状态使用“未迁移 / 已适配 / 已验证”，不得凭入口文件缩短宣布完成。

## 2. 分阶段实施与退出条件

### 阶段 1：身份与观测基础

- **Owner 与入口**：公共 lifecycle 契约、宿主运行装配、模块协议及 stdio/TCP 两端、模型 invocation storage。
- **新增能力**：规范化 correlation、注入 logger/span、运行时 record envelope。旧 lifecycle invocationId 映射为 unitInvocationId；模型 invocationId 另存 modelInvocationId，并关联 logicalCallId。模块 RPC requestId 与 provider requestId 显式区分。
- **兼容**：保留旧事件/API v2 形状，通过适配器生成新记录；跨进程能力需在 handshake 显式协商 schema 版本和关联支持，不向未协商端发送新 wire 消息。宿主自行生成的观测 ID 不覆盖既有执行身份。
- **退出条件**：host、stdio、TCP 一次模型调用能关联父子操作、unit 和 provider attempt；旧端可正常工作，显示 `unsupported/incomplete` 而非伪造完整 trace。订阅或 logger 故障不影响执行。

本阶段只建立身份和传输契约，不宣称已具备持久历史查询。

### 阶段 2：完整 Context 修改入口

- **Owner 与入口**：新增每运行 ContextStore，覆盖上述写入审计表；插件运行时将现有 effects 转成操作，宿主和外部插件不取得可变 store。
- **新增能力**：不可变 snapshot、revision、消息身份/内容版本、来源映射、原子 apply 与内存 mutation receipt。初始载入和旧历史记录身份映射，重复消息独立编号。
- **兼容**：外部插件继续读当前只读快照、返回 API v2 effects。未提供来源映射的 replace 效果保守记录删除/新增；内部路径逐步提供明确来源。纯计算层可继续返回数组，由唯一入口应用。
- **迁移方式**：按输入初始化 → 插件与 Steer → 请求准备/恢复 → 压缩 → 工具结果/中断/配对补偿逐项替换。每条路径一次只保留一个权威写入，不双写新旧 Context。提交等待期间串行化相关修改，不让 revision 在保存期间被其他写入越过。
- **退出条件**：完整清单无未迁移权威写入；嵌套对象无法绕过 store；失败不增加 revision；快照内容和原行为一致；工具调用待执行的合法中间状态不被错误拒绝。设置针对权威 store 边界的静态检查或约束测试，不能用全仓禁止 `push` 代替审计。

### 阶段 3：提交事实与请求来源

- **Owner 与入口**：宿主 writer/recorder、Loop persistence ports、Steer 保存与 operation ledger、模型请求装配和日志 sink。
- **新增能力**：输入、普通消息、压缩及最终结果的逐操作收据；mutation 关联收据；canonical request 与 provider attempt 快照关联 Context revision、请求变换来源和模型 logicalCallId。
- **兼容**：旧 writer 返回 void 的路径保留原行为，标记 confirmation-only；缺少 persistence 时标记 not-persisted。不得读取 writer 最新 sequence 充当并发操作收据。新增能力采用可选端口/协商，不直接破坏旧 callback 签名。
- **失败处理**：保存未知由原 owner 查询，禁止从日志推定成功；已提交但投影失败保存 receipt 与目标操作诊断，不盲目再次提交。必要事实由 owner 在提交契约中保存，观察 sink 仅拿副本。
- **退出条件**：从模型调用定位准确请求版本与消息来源，清楚区分 context-only 与 committed；部分写入失败、投影失败、提交期间取消、唯一最终结果和 result_unknown 回归通过。旧历史缺失证据显示不可追溯范围，不自动补造历史。

### 阶段 4：跨进程持久追踪与命令行查询

- **Owner 与入口**：宿主观测收集器/存储、sidecar 专用观测发送器、CLI 查询适配器。专用逻辑通道可复用现有连接，但不能混入 AgentEvent、模型上下文或业务提交请求。
- **传输**：协商后发送带 producer 身份和序号的批次；宿主按 eventId 及 producer 序号去重。缓冲必须有容量上限，溢出形成丢失范围；不得无限占用内存或阻塞业务提交。重连只重发保留范围，无法补齐的区间记录 gap。进程重启创建新 producerId；缺少终止标记的生产者保持完整性未确认。
- **存储**：宿主集中写结构化 JSONL，并按既有 workspace/session/turn 存储边界隔离。沿用现有存储启用条件，不启用时仅支持实时观察，不声称可历史查询。必需业务事实仍由阶段 3 的提交端口保存，观测缓冲丢失不丢失业务收据。
- **内容模式**：默认关联模式保存身份、变更摘要和已有日志引用；显式启用快照模式后保存初始快照、完整变更及 canonical request，实际 provider 输入复用现有调用日志。查询分别报告关联完整性和可重建性，避免将完整摘要误称为可重建。
- **CLI 契约（已实现）**：`pilotdeck trace query --session <id> --turn <id>`；同一 session 下可改用 `--model-call <logicalCallId>` 或 `--message <messageId>`；`--format json` 输出机器结果。模型调用查询包含所有 attempt，消息查询包含内容版本及来源边。
- **输出契约**：返回查询范围、关联事件、Context 版本、修改责任模块、收据、请求/日志引用及 `complete/incomplete/unavailable` 完整性、缺口原因和 `reconstructable`。即使事件无 gap，关闭快照或缺少 provider 日志也不能承诺精确重建。排序呈现因果关系和单生产者顺序，不虚构跨进程全序。
- **退出条件**：真实 stdio 与 TCP 各完成一条输入→修改→模型请求→提交→清理的可查询链路；断连、重复、乱序、缓冲溢出及旧端均有明确完整性结果。交付 CLI 示例，不建设 UI、Gateway 查询 API 或外部日志平台。

## 3. 兼容与切换原则

1. 每阶段单独验收后推进，迁移期间公开 AgentEvent、插件 API v2、已有 transcript 和模型日志仍可读取。可选新字段不能改变旧去重/恢复身份；需要新 wire 形状时先更新 schema 与握手能力，再启用发送。
2. 未迁移路径标记覆盖不足，不以已有 unit 清单推导消息追踪完整。原有进程内查询入口可保留，由统一记录适配层汇总。
3. 出现观测故障可关闭可选日志/上报能力并保留完整性诊断，不回退成未记录的直接 Context 写入。涉及 Context owner 切换的代码回退按整阶段版本回退，不在同一运行中切换两份权威状态。
4. 不强制三类执行器共用同一调度实现，不把任意插件升级为宿主提交 owner，不新增提交重试或崩溃后的 exactly-once 承诺。
5. 已实现参数：`PILOTDECK_STORAGE_ROOT` 沿用 invocation storage 启用条件；`PILOTDECK_RUNTIME_TRACE_MODE=snapshot` 显式保存内容，默认 correlation；buffer/collector 各 512，sidecar 保留至多 64 个执行的观测。CLI 与容量、模式边界有对应验收。

## 4. 逐模块边界与验收台账

本节是 Runtime 迁移职责切片的责任台账；全仓模块、公开 Port 和分工以全局职责台账为入口，两者通过具体文件/符号映射，不能按名字推断 owner。表内均为**目标边界**，不证明现有代码已经满足。逻辑模块不等于一个目录或一个文件；同一文件目前可以承载多个模块职责，迁移时必须按内部单元分别核对。

覆盖范围：输入到请求、模型/工具、消息保存与投影、生命周期、完成交付、追踪查询。SOP、knowledge、skills、checkpoint 等接入方通过 M06/M07/M09 的明确端口参与；在迁移触及其业务内部前，必须为其新增独立台账行，不以“全部模块已完成”代替尚未审计的外部子系统。

### 4.0 代码模块、职责切片与外部 owner

M 是职责切片，a/b/c 是内部单元，`.1/.2` 是[内部维护卡](agent-runtime-internals.zh.md)中的审查检查点，X 是跨切片交接。它们不代表新增插件、文件或执行器。文件修改负责人只能有一个；同文件涉及多个 M 时按函数/状态写入分段审查，跨边界问题由两端共同复验。

| 现有代码范围 / 领域 | 对应切片 | 本范围唯一负责 | 必须交给其他 owner |
| --- | --- | --- | --- |
| agent/session、agent/turn | M01–03、M10，部分 M18 | 接纳、turn 编排、宿主结算、Steer 交付 | 持久写 M04；Context M05；实际占用 M21.a |
| session/transcript、persistence、projections | M04 | entry、逐操作确认、持久历史投影 | 不决定 Loop 策略或再次执行业务 |
| agent/runtime/context | M05；CommitReceipt 属 M04.a | Context 内容/身份/revision | 存放目录不改变 CommitReceipt 的提交职责归属 |
| agent/loop、plugins、compaction、tools | M06–08、M11、M14.a/c、M16 | 编排、候选、effects 分派、配对 | writer M04；实际 provider/tool 效果 M12/M14.b |
| agent/lifecycle、modules/lifecycle | M09 | 所属 scope hook 执行 | 触发时点归调用方；不可重复启动宿主生命周期 |
| model/router、modules/llm、budget | M12–13 | provider 调用、attempt、预算/用量 | 请求来源 M11；助手历史 M04；Loop 额度 M06 |
| tool/execution、scheduler | M14.b | 调度/执行及排空 | 权限 M15；结果消息 M16；隔离环境归 sandbox |
| permission、interaction | M15 | 权限规则、人工等待和最终决定 | 工具执行 M14；审计保存交对应存储 owner |
| modules/transport | M17 | wire、连接、重放、状态核对 | 业务提交/重试决策仍归原 owner |
| runtime/observation、storage、cli | M19–20 | 观测、完整性、只读查询 | invocation 正文归既有调用存储；事实收据归业务 owner |
| scope、gateway/run、Gateway 交付 | M21.a/b/c | 分别拥有运行占用、交付、外部运行投影 | 三种状态不能合并，不能重复保存宿主终态 |
| sandbox / Session Execution Provider | M14 的依赖，独立领域模块 | provider/lease、执行世界及释放 | 不被 M14 调度器吞并；按全局试点卡独立验收 |
| goal、plan-todo、task、workflow、cron、always-on | Runtime 调用的独立领域模块 | 各自业务状态及任务生命周期 | 不因经过 M07/M14 就视为内部实现已审 |
| extension、MCP、LSP、Memory、SDK、渠道、ACP | 对应 Port 的提供者/消费者 | 领域能力、adapter/投影及资源 | 不接管 Context、Transcript、宿主终态；专项合同另审 |

状态归属按 `(实体类型, scope, 实例/generation, 字段或 recordKind)` 判定；operation 去重必须注明所属命令。M04 提交去重、M16 配对 pending、M17 RPC pending、M19 事件去重可以共存，但不能互相充当另一类事实的权威账本。

易混边界固定如下：M07 提建议而 M06 决定推进；M08 编排压缩而 M05 应用；M11 固定 canonical 而 M12 生成实际 provider 请求；M14 产生执行事实而 M16 生成模型消息；M19.c 判断观测完整性而 M20.c 消费该结果并另判可重建性。符号位于同一文件也必须按上述责任分别审查。

### 4.1 唯一职责与内部单元

内部单元用模块 ID 加后缀命名。每行的三项单元依次承担表述的职责，不能互相重复做副作用。允许多个命令发起者，**每种权威状态写入和每个副作用只能有一个执行 owner**。

| ID / 模块；当前定位 | 内部单元（a / b / c） | 独占状态或决定 | 输入 → 输出 / 下游 | 禁止承担的职责 |
| --- | --- | --- | --- | --- |
| M01 Session 调度；AgentSession、AgentTurnInbox | a 入队去重 / b turn 调度 / c 会话状态结算 | 队列、当前 turn 身份、会话投影 | 用户输入 → 当前 turn → M02；读取 M04 保存事实 | 不生成 Loop 终态、不再次提交 M03 结果、不宣称 Handle 已排空 |
| M02 输入处理；TurnInputProcessor、TurnRunner 输入段 | a 规范化 / b synthetic 组合 / c 接受流程编排 | accepted input 候选及接受顺序 | M01 → M04 保存 → 初始 Context 输入；调用 M09 输入 hook | 不直接写 transcript、不直接改 M05、不持有会话队列 |
| M03 宿主结算；TurnRunner finalization | a 结果归一 / b 单次终态提交编排 / c 必需尾部清理 | 宿主最终结果与 finalization promise | M06 结果、M09 end hooks、M18 尾部 → M04 保存 → M01 结算 | 不接管 Loop 续跑、不直接释放 Handle、不重试未知结果保存 |
| M04 Transcript 提交；recorder/writer | a 提交命令校验 / b 串行写入与收据 / c 历史读取恢复 | 持久 entry、提交序号、逐操作收据 | 输入/消息/压缩/结果命令 → durable facts/receipt | 不决定业务重试、不改 Context、不用观测 sink 代替保存 |
| M05 Context；ContextStore | a 身份与版本 / b 操作校验应用 / c 只读快照 | Context 内容、顺序、revision、mutation 事实 | 候选操作和归因 → receipt/snapshot → M11 | 不发起保存、不调用模型、不决定插件策略 |
| M06 Loop 编排；AgentLoop、RunFinalization | a 阶段推进 / b 迭代与续跑额度裁决 / c Loop 结果投影 | Loop 控制状态、停止原因与迭代计数 | M07 决策、M12/M14 结果 → 下阶段或 Loop 结果 | 不直接改 messages、不保存宿主终态、不接管 Gateway 完成 |
| M07 插件与策略；LoopPluginRuntime、recovery、compactionPolicy | a 装配排序 / b 处理器执行 / c effects 校验分派 | 插件私有状态、阶段 effects 与策略建议 | 只读快照 → M05/M08/M10 等命令、retry/stop 建议 → M06 | 不操作 writer、不直接发 provider 请求、不另造最终裁决器 |
| M08 压缩；compactionSupport | a 触发请求归一 / b 摘要候选与来源映射 / c 保存后投影编排 | 一次压缩操作及候选；不拥有 Context | M07 或手动入口 → M12 生成候选 → M04 确认 → M05 应用 | 不与 policy 重复判定阈值、不直接替换数组、不自行续跑 |
| M09 Lifecycle hooks；hostLifecycleRuntime、hostAdapters | a hook 选择 / b hook 执行与结果归一 / c hook 诊断 | hooks 的运行结果与私有资源 | M02/M03/M07 明确触发 → 附加上下文、block、诊断 | 不自行调度 SessionStart/End 第二遍、不将观测订阅变成 hook |
| M10 Steer；Mailbox、TurnSteerDelivery、HostSteerCommit | a 领取/关闭 mailbox / b 按 item 保存去重 / c 应用确认 | item 领取状态、持久收据缓存、applied 确认 | M06 阶段触发 → M04 保存 → M05 应用 → applied | 不同时走普通消息提交、不在保存前确认 applied |
| M11 Request 构建；preparation、assembly、builder | a Context 读取与候选分派 / b canonical 投影 / c request 冻结与来源 | 每次 canonical request 及来源关系 | M05 snapshot → 系统提示/合并/媒体投影 → M12 | 不暗改 Context、不将 Request 合并回写历史、不复用可变 attempt |
| M12 模型执行；model port/provider adapter | a 路由与 provider 转换 / b 单次 attempt 执行 / c 响应归一与调用日志 | 模型 logical call、attempt、实际请求响应 | M11 + M13 预算授权 → 模型结果/usage → M06/M13/M19 | 不消费 Loop 恢复额度、不提交助手历史、不把模型 invocation 当 unit invocation |
| M13 预算与用量；hostModelBudgetPort、mergeUsage | a 预算准入 / b 调用用量记账 / c Turn 聚合投影 | 预算账与按调用去重的用量 | M12 usage → 记账 → M06 结果快照 | 不重新调用模型、不由多个投影重复扣账；聚合不等于再次记账 |
| M14 工具执行；ToolExecution、hostToolPort、scheduler | a 调用参数与批次 / b 调度及取消排空 / c 结果归一 | 工具执行实例、任务状态、原始结果 | M15 决策 → 工具副作用 → M16；内部执行记录委托 M04 | 不追加模型消息、不生成第二个权限决定、不自动重放非幂等副作用 |
| M15 权限/交互；permission、interaction ports | a 规则求值 / b 人工请求关联 / c 最终决定与审计命令 | 权限决定、等待交互状态 | M14 请求 → allow/deny/等待结果；审计交 M04 | 不执行工具、不用交互日志代替授权、不直接修改 Loop 消息 |
| M16 工具结果投影与配对；applyToolResultMessages、CommitLedger | a 模型消息与体积投影 / b pending pair 台账 / c 缺失结果补偿 | 已持久调用的待配对状态、投影候选 | M14 原始结果 → M04 保存 → M05 应用；关闭时补偿 | 不重新执行工具、不把真实结果与补偿重复提交、不认领宿主最终结果 |
| M17 传输与操作核对；stdio/TCP、operationLedger | a 身份/能力协商 / b 传输重放 / c owner 状态查询 | 连接、请求绑定、重放游标；操作事实仍归业务 owner | 跨进程命令 → 对应 owner；断连 → 状态核对 | 不从日志确认业务成功、不自行重试未知副作用、不决定 Context |
| M18 宿主附属产物；TurnRunner artifact/title/suggestion/metadata | a 产物收集 / b 标题与建议生成 / c metadata 尾部 | 各自产物候选与任务资源 | M03 生命周期触发 → 对应宿主存储；模型请求经 M12 | 不再次生成终态、不默认注入 Context、不绕过主错误优先规则 |
| M19 统一观测；lifecycle events、invocation sink、collector | a correlation/logger/span / b 有界传输与落盘 / c 完整性索引 | 观测记录、缺口、日志引用；无业务状态 | 各 owner 事实副本 → M20 | 不保存业务结果、不改决策、不伪造缺失事件；provider 正文只引用既有调用存储 |
| M20 查询；trace CLI | a 范围与索引查询 / b 因果链关联 / c 重建与完整性输出 | 查询结果，无运行权威状态 | M19 + 明确只读快照/收据 → 文本/JSON | 不补写历史、不触发运行、不把无 gap 摘要视为可重建 |
| M21 运行占用与交付；AgentHandle、Gateway、RunRegistry | a Handle 运行排空 / b Gateway 交付排空 / c RunRegistry 状态投影 | a 占用；b 交付状态；c 对外运行投影，三者分别持有 | M03 已确认结果与事件流 → 各自屏障 | 不再次保存宿主结果、不在 Loop 结束时提前释放占用、不以交付失败重写结果 |

M07 的插件调度与现有宿主/固定操作执行器继续分开；它们只执行所属阶段。公共 descriptor/事件格式属于 M19 的关联规范，不授予 M19 调度权限。M18 的不同宿主存储与 M04 Transcript 不混为同一份权威数据；需要进入 transcript 的事实仍委托 M04。

### 4.2 跨模块交接与冲突消除表

每条交接须验证“调用发起一次、对应副作用一次、投影一次”。同一 operation 下可有多个事件，不能把事件数量误当执行次数。

| ID | 交接 | 唯一归属 / 顺序 | 必须拒绝或显式处理的冲突 |
| --- | --- | --- | --- |
| X01 | M01 → M02 → M04 → M05 | M01 接纳 turn；M02 生成输入；M04 保存；M05 投影 | 队列重放再次接受输入；未保存先应用；synthetic 重复拼接 |
| X02 | M07 → M05 / M06 | M07 产生 effects；M05 修改；M06 裁决推进/额度 | handler 与解释器双改状态；同阶段 retry/stop 后仍执行后续 effect |
| X03 | M07/手动入口 → M08 → M04 → M05 | 自动阈值由 M07 判定；M08 运行一次压缩；保存后应用 | 手动与自动压缩争抢同一 revision；策略和支持层双保存/双替换 |
| X04 | M05 → M11 → M12 | Context snapshot → canonical snapshot → provider attempt | 请求规范化污染 Context；重试覆盖旧请求；prepare 返回数组绕过 store |
| X05 | M12 → M13 | 每个模型调用事实只入账一次，Turn 仅聚合 | stream 重放重复扣账；provider retry 与 Loop retry 共用或重复消费同一额度 |
| X06 | M15 → M14 → M16 | 权限决定后执行；原始结果再投影 | hook 与 executor 各问一次权限；拒绝后工具仍执行；取消后遗留 worker |
| X07 | M14/M16 → M04 | 原始 tool execution 事实与模型可见 tool-result 消息是两种记录 | 把两种合法记录当重复而删掉；或对同一种记录保存两遍；必须注明 recordKind 和来源关联 |
| X08 | M16 → M04 → M05 | 已保存调用进入 pending；结果提交后消除；无结果才补偿 | 迟到真实结果与补偿争抢同一 toolCallId；部分失败后补偿再次写入 |
| X09 | M10 → M04 → M05 → M10 | item 保存去重 → Context 应用 → applied 确认 | Steer 又走普通 commitMessage；重放重复应用；先确认后保存 |
| X10 | M09 ↔ M02/M03/M07 | 调用方选定唯一触发边界，M09 执行 hooks | 宿主与 Loop bridge 双调同一个 hook；同名不同 scope 必须区分调用 ID |
| X11 | M06 → M03 → M04 → M01/M21 | Loop 结果 → 宿主一次 finalization → 保存 → 会话结算/实际排空 | Loop 与宿主都保存最终结果；SessionEnd 错误覆盖主错误；旧 turn 清理新 turn |
| X12 | M17 ↔ 业务 owner | transport 重放请求，owner 以 operation 身份去重/核对 | 新 requestId 被当新副作用；unknown 自动重试；从 observer completed 推定提交 |
| X13 | 各 owner → M19 → M20 | 事实创建者唯一；转发保留 eventId；sink 存副本，CLI 只读 | 宿主重新生成 sidecar 事件 ID；重放重复显示；查询补造缺口；日志失败改写业务 |
| X14 | M18 ↔ M03 | M03 编排必需尾部；M18 管各自任务/输出 | 正常/catch/finally 重复生成产物/建议；附属失败使已提交结果重写 |
| X15 | M21.a → M21.b/M21.c | Handle 根据真实生成器退出释放；交付与注册状态单独排空 | 任一公开完成事件直接代替实际排空；迟到投影覆盖新运行 |

规则权威必须唯一：权限由 M15，Loop 额度由 M06，provider attempt 规则由 M12，预算由 M13，Context 结构由 M05，持久事实由 M04/对应业务 owner。其他模块可做输入格式检查，但不得复制另一模块的业务规则。跨规则冲突返回带 owner 和 operation 身份的明确失败，不增加静默 fallback。

### 4.2.1 逐交接交付物与失败责任

下表是 X01–X15 的展开，不新增另一套跨模块边。每条边还须绑定实际 Port/方法和双方代码范围；输入默认为只读、不可自动重试。表内“确认”指各自阶段的事实，不一概等同于持久收据。

| 交接 ID | 必须交付的数据/事实 | 谁确认、确认到哪一步 | 部分成功/取消/未知的责任 | 必收证据（新增要求待验） |
| --- | --- | --- | --- | --- |
| X01 | admission、输入候选、保存 receipt、初始 Context 来源 | M02 编排 M04 确认后加载 M05 | 输入保存未知由 M04 核对；M01 不重接纳 | 输入 entry 数、Context 来源映射 |
| X02 | 只读 snapshot、effects、retry/stop 建议 | M05 确认 mutation；M06 裁决控制流 | 非法 effect 由解释器拒绝；不由 handler 回滚已保存事实 | effect 派发次数、revision、阶段退出 |
| X03 | 压缩输入 revision、替换快照、receipt | M08：预留→M04→M05→释放 | M04 已保存/M05 未应用：只恢复投影，保留原 operation | 保存 entry 与 mutation 一一关联 |
| X04 | Context snapshot、canonical、provider attempt | M11 冻结来源；M12 固定实际请求 | 准备失败不发送；来源不明标 gap，不反写 Context | 请求内容、revision、各 attempt 快照 |
| X05 | logical call/attempt usage、settlement | M13 一次记账，turn/session 只聚合 | 缺 usage 单独标记；重放不再次扣账 | 调用身份、settlement 和聚合差值 |
| X06 | host 授权决定、调用描述、原始结果 | M15 决定→M14 启动/排空→M16 投影 | 等待取消归 M15；已启动执行取消归 M14 | 拒绝时执行计数为零、worker 退出 |
| X07 | execution fact 与 model message 两种 recordKind | 各事实 owner 发 M04 提交 | 不能以工具执行日志替代模型消息保存确认 | 两类记录来源、同类去重 |
| X08 | 已保存 call、真实结果或补偿候选 | M16 仲裁→M04→M05→pending 移除 | 保存失败不盲目补偿；迟到真实结果不得第二次关闭配对 | toolCallId、recordKind、pending 变化 |
| X09 | itemId、receipt、mutation、applied ack | M10：保存→应用→确认 | 提交中取消等待确认；投影失败保留可诊断未应用项 | item 去重、保存一次、revision 一次 |
| X10 | scope/stage、unit invocation、hook outcome | 调用方触发一次，M09 执行一次 | block/throw 交原调用方；观察失败隔离 | scope/调用身份及触发次数 |
| X11 | Loop result、host result、提交 receipt | M03 保存后结算；M21 另等实际退出 | unknown 不伪造确定终态；清理失败不覆盖主结果 | 结果提交次数、清理和占用时序 |
| X12 | operation、request/attempt、binding、status | M17 映射/重放；原 owner 核对事实 | 断连不证明失败或未执行；禁止传输自动重做未知效果 | 重复请求与实际副作用次数 |
| X13 | RuntimeRecord、producer sequence、gap、日志引用 | M19 保留副本与完整性；M20 只读关联 | sink loss 降级，不补写业务事实或伪造缺口 | 重复/乱序/重启缺口、查询完整性 |
| X14 | 必需/可选任务清单、产物/metadata 确认 | M03 编排；各 M18 owner 保存/释放 | 附属失败不重存宿主结果；迟到候选不得覆盖新版本 | 任务次数、释放、主结果保持 |
| X15 | generator exit、交付队列状态、run 投影 | M21.a/b/c 分别确认各自屏障 | 交付超时 detached；旧 run 不解锁/覆盖新 run | 占用释放、drained/detached、Registry 版本 |

每条边的状态独立于两端模块状态：双方内部通过，不等于交接通过。接口发生变化时，两端及该 X 项一起失效重审；不能由单方 mock 的通过关闭整条边。

### 4.3 逐模块验收表（历史验收记录）

以下表格保留原轮次状态；“历史已验证”仅表示旧证据曾记录通过。新一轮分别维护实现状态（未迁移/已适配/阻塞）、审查状态（未审/有问题/待复验/通过）和证据可用性，不能合成一个 PASS。“已验证”限于实施证据中的受影响模块、确定性 provider 与真实子进程范围，不代表真实模型、部署或任意外部插件内部已验收。所有行共用实施证据登记的版本、日期、命令和原始 TAP；维护卡的每个测试短名由证据索引解析到唯一完整路径。

| 模块 | 内部验收：正常 / 失败 / 取消或重放 | 跨模块门槛 | 阶段 | 状态 | 证据 / 当前缺口 |
| --- | --- | --- | --- | --- | --- |
| M01 | 入队去重、顺序 / 启动失败可结算 / 旧 turn finally 不影响新 turn | X01 X11 | 1–3 | 历史已验证 | agent-turn-inbox、host-turn-finalization、host-turn-units |
| M02 | 原始+synthetic 精确一次 / 保存失败不应用 / hook 失败保留已保存输入 | X01 X10 | 2–3 | 历史已验证 | host-turn-units、runtime-subprocess 的 accepted_input/entry 映射 |
| M03 | 正常终态一次 / end hook+诊断双失败 / 取消、关闭生成器、unknown | X11 X14 | 1–3 | 历史已验证 | host-turn-finalization、host-turn-units；单次 finalization |
| M04 | 各 recordKind 独立保存 / 部分失败 / 同操作重放及并发收据归属 | X01 X03 X07 X11 | 3 | 历史已验证 | commit-receipt；并发、重入、重开冲突、关闭拒绝 |
| M05 | append/replace/compact、重复消息、顺序 / revision 冲突 / 嵌套别名修改、重复应用 | X01–X04 X08 X09 | 2–3 | 历史已验证 | context-store、context-owner-boundary；修订预留与来源 |
| M06 | 阶段顺序和额度 / model/tool 错误 / retry、stop、取消唯一结果 | X02 X05 X11 | 1–3 | 历史已验证 | loop-plugins、phase-boundaries、recovery-contract |
| M07 | 排序、效果归因 / 初始化失败、非法 effect / 短路及迟到效果 | X02 X03 X10 | 1–2 | 历史已验证 | loop-plugins；所有 Context effects 经 loopContext |
| M08 | 摘要与来源 / 保存成功投影失败 / 并发压缩、取消、恢复不双保存 | X03 | 2–3 | 历史已验证 | commit-receipt、loop-commit-units、compaction replacement/crash |
| M09 | 各 scope hook 一次 / block、throw / abort 后清理与诊断 | X10 X11 | 1–3 | 历史已验证 | before-request-preparation、post-model-invocation、host-turn-units |
| M10 | 两个 Steer 阶段 / 保存失败 / 重放、取消、mailbox 关闭 | X09 | 2–3 | 历史已验证 | steer-commit、turn-steer-delivery、loop-plugins；相同 item 异载荷拒绝 |
| M11 | 合并、媒体、系统提示、工具定义 / 构建失败 / 重试输入独立固定 | X04 | 2–3 | 历史已验证 | request-policy、provider-retry-prompt-snapshot、runtime-subprocess |
| M12 | 流/非流及每 attempt / provider 错误 / 超时取消、传输重放 | X04 X05 X12 | 1、3 | 历史已验证 | invocationStageBarrier、streamModelRetry、runtime-subprocess；真实模型不在本次范围 |
| M13 | usage 正确聚合 / 缺失或错误 usage / 重试、重复回执不重复入账 | X05 | 1、3 | 历史已验证 | invocation-accounting、post-model-invocation、TCP invocation bill |
| M14 | 串行/并行批次 / 部分工具失败 / 中断排空、非幂等调用未知结果 | X06 X07 X12 | 1–3 | 历史已验证 | capability-tool-port、sidecar-client、tcp-sidecar-transport |
| M15 | allow/deny/等待 / 审计或交互错误 / 迟到答案、重复答案不重复执行 | X06 | 1、3 | 历史已验证 | permission-decision-port、host-permission-mode-state、TCP interaction replay |
| M16 | 原始结果+补充消息 / 体积处理失败/部分保存 / 真实结果与补偿竞争 | X07 X08 | 2–3 | 历史已验证 | phase-boundaries、loop-commit-units；补充消息后缀只应用一次 |
| M17 | stdio/TCP 协商 / 断连、进程重启 / replay/ack/unknown 核对 | X12 X13 | 1、4 | 历史已验证 | observation-transport、module-protocol、stdio/TCP 实进程 |
| M18 | 产物/标题/建议/metadata 各一次 / 附属失败 / 取消与重复 finalize | X14 | 1、3 | 历史已验证 | host-turn-finalization、host-turn-units、turn-metadata-tail |
| M19 | 身份继承、事件去重 / sink 拒绝、溢出 / 重连 gap、producer 重启 | X13 | 1、4 | 历史已验证 | runtime-observation、observation-transport、trace-store |
| M20 | turn/model/message 查询 / 存储关闭、快照缺失 / 乱序、重复、断链不伪造重建 | X13 | 4 | 历史已验证 | trace-store、runtime-subprocess；三种真实 CLI 查询 |
| M21 | 三种屏障分别证明 / 保存或交付失败 / 超时替换、迟到事件不覆盖 | X11 X15 | 1、3–4 | 历史已验证 | runtime-subprocess、gateway-turn-completion-fence、run-registry；detached 不标 drained |

测试选择从现有 host-turn-units/finalization、loop-plugins/commit-units、steer-commit、invocation-accounting、permission-decision-port、stdio/TCP、Gateway completion-fence/RunRegistry 等入口扩展；它们只是候选入口，不是上述新协议的现成通过证据。需要 worker 的测试先编译。仅跑受影响模块和对应交接测试，不默认全量测试。

### 4.4 模块内部维护卡与证据门禁

历史入口登记（本轮须重新定位，非当前验收）：

| 模块 / 单元 | 新增或变更入口 | 权限及边界 | 当前状态 |
| --- | --- | --- | --- |
| M19.a | `src/agent/runtime/observation/RuntimeObservation.ts`；公共 LifecycleUnitEvents 适配 | correlation/span/logger 和事实副本；不调度、不保存业务 | 历史已验证 |
| M17.a/b | protocol、sidecar client/server 的可选 runtimeObservation/runtimeCommitReceipts v1 | 分别协商；独立观测信封；不改变 AgentEvent 与操作核对 | 历史已验证 |
| M19.b/c | `runtime/observation/ObservationBuffer.ts`、`TraceStore.ts` | 有界留存、丢失范围及重放；不 await 业务保存 | 历史已验证 |
| M05.a/b/c | `runtime/context/ContextStore.ts`、`loopContext.ts` | 每个运行唯一 Context owner；深隔离、版本及来源；不保存 | 历史已验证 |
| M04.b / M19.b / M20.a–c | `CommitReceipt.ts`、JSONL collector、`cli/traceCli.ts` | owner 收据同 entry 保存；collector 存副本，CLI 只读 | 历史已验证 |
| M21.a/b | AgentHandle、InProcessGateway；producer retain/release | 实际运行释放和交付排空分别记录；超时 detached 保持区分 | 历史已验证 |

M01.a–M21.c 的 63 个内部单元及 126 个细分审查检查点已逐项展开在[内部维护卡](agent-runtime-internals.zh.md)，每行包含实际符号、输入输出、私有状态、端口、异常/取消/重放和测试索引。生命周期与依赖在各模块段落登记；历史写入审计与 imports 说明见[实施证据](agent-runtime-evidence.zh.md)，当前完整性须按证据位置登记重新核实。后续新增单元继续使用以下模板：

| 内部单元 ID | 实际入口/文件/符号 | 唯一任务 | 读取的状态 | 可写私有状态 | 调用的外部端口 | 返回值/事实 | 错误、取消、重试归属 | 测试证据 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mxx.a / b / c（逐项填写） | 必填 | 一个明确职责 | snapshot/receipt 等 | 无则填无 | 模块 ID + operation | 指明事实创建者 | 指定处理者及传播边界 | 用例+结果+版本+日期 |

维护卡必须同时记录：生命周期（创建、复用、销毁）、私有资源清理、规则定义位置、状态入口清单、允许依赖和禁止依赖。每个权威字段只能归属一个内部单元；其他内部单元使用返回值或窄端口，不共享可变字段。M21.a/b/c 各自对应不同屏障，不可合并成一个 busy 标志。

每次实现变更同步更新台账，采用以下门禁：

1. **覆盖门禁**：新增或变更入口均映射到模块和内部单元；新职责先登记再实现，孤立入口或未归属副作用阻塞验收。
2. **唯一 owner 门禁**：按状态键、recordKind、operation 类型列出全部写入者，数量必须为一；跨模块同名概念必须注明不同事实/不同 scope，不能靠命名遮蔽重复。
3. **规则与依赖门禁**：公共业务规则只在权威模块定义；调用方不复制实现。相互回调通过已声明端口和明确阶段，禁止隐式循环写入；检查实际 imports 和能力传递，不能仅看目录命名。
4. **内部清晰门禁**：a/b/c 每个单元都有输入输出、状态权限、异常/取消说明和测试；过大的单元继续拆分稳定子 ID，不将副作用散落进通用 helper。
5. **双向交接门禁**：每个 X 项既验证上游只发起一次，也验证下游在重复请求/迟到返回下不重复执行；核对实际副作用计数、提交收据与 Context revision，不能只数日志。
6. **整体验收门禁**：所有在范围内的 M/X 行完成并有证据，真实 stdio/TCP 各一条链路通过，才能声明该范围完成；未覆盖模块明确列为未验收。确定性 provider stub 与真实模型验收分开记录。

文档不能保证运行时绝不冲突；上述门禁将责任划分变成可检查的条件。本次已验证范围与未执行边界以实施证据为准。

## 5. 本轮文档交付与后续代码验收

本轮只细化划分与审查要求：检查 M01–M21、63 个内部单元/126 个子检查点、X01–X15 身份完整且不重复，检查链接与 `git diff --check`。不运行代码测试，不变更代码，不将文档存在认定为通过。下列为后续实施与审核的验收要求：

- 对照源码确认 owner、权威写入入口、候选计算、请求投影、身份字段及逐操作收据；保留旧 void writer 兼容。
- 验证新增文档及本次新增链接可解析，检查术语和接口草案一致；既有删除文档的遗留链接单独报告，不恢复用户删除内容。
- 保留原 worktree 的既有代码、测试与文档删除，不恢复用户删除内容。
- 编译后运行受影响的 M/X 测试及真实 stdio/TCP 子进程、CLI 查询；执行 `git diff --check` 和本次文档链接检查。不提交、推送或部署。


## 6. 并行逐行审核的交接与关闭

启动前先满足[证据与分工启动门禁](module-responsibilities-review.zh.md#review-evidence-locations)，确认实际记录路径。这里不恢复旧分片分工、不创建独立问题账本。

1. 协调者冻结本轮 checkout、基线和未提交范围，按代码文件分配修改权；给每个分片列出负责的 M/a-b-c、126 子项中的适用项，以及共同审核的 X 边。
2. 审查者逐文件建立符号和行范围清单。字段初始化、闭包、回调、错误分支、finally、注册/注销代码同样归属；每一处写入/副作用必须落实到一个内部单元。
3. 按内部卡核对输入/状态/资源，再按 X 表核对调用方和提供方；记录实际方法、scope、revision/generation、receipt、取消/重试责任，不只检查接口名称。
4. 跨模块冲突使用同一问题 ID，登记两端证据和保留 owner。公共协议问题进入文档裁决记录；未裁决前相关验收保持待决，不自行采用较晚章节。
5. 修复由文件负责人实施；另一端重新核对交接。运行最小相关测试并记录真实副作用、持久收据和状态变化；代码变更使原覆盖失效，重新审核受影响行及边。
6. 最终分别汇总代码覆盖、问题闭环、内部场景、X 边、AGENTS.md、UNI 和真实链路证据。任何不可用的原始记录、未覆盖领域、真实 provider/nsjail 或持久查询限制都明确列出，不以历史测试或目录归属补足。
