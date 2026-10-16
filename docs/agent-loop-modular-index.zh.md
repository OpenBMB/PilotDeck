# AgentLoop Modular Framework 文档总览

状态：执行稿　维护者：Agent Runtime 团队

本文是 PilotDeck AgentLoop 模块化框架的文档入口。协议和 AgentLoop 核心规范归
PilotDeck；宿主产品的 session、turn、permission、tool、checkpoint、SOP/Harness
和最终状态仍由宿主维护。

## 循环目录与默认装配

- `loop/` 根目录保留入口、输入和能力契约、单次 run 状态、生命周期与终态收尾。
- `loop/model/` 负责请求构建和准备、流式响应、模型状态与用量合并；`compactionSupport.ts` 集中压缩快照持久化和错误分类。
- `loop/tools/` 负责批次执行与提交、调用结果配对和消息投影；具体工具服务仍由外层提供。
- `loop/recovery/` 包含 RunRecovery、各恢复阶段及恢复状态；模型限额和校准仍由模型状态模块持有。
- `runtime/createSidecarAgentTurnCapabilities.ts` 拥有默认策略、模型计费包装、工具上下文及 context/lifecycle 适配装配；`loop/AgentTurnCapabilities.ts` 只提供消费契约和共享身份标记。
- `runtime/AgentLoopRuntimeFactory.ts` 定义宿主创建 runner 的边界。仓库内直接引用定义文件，统一出口保留有效符号，不保留旧路径转发壳。

## 契约补充入口：模块内与跨模块

[模块、实体与 SDK 契约的缺口补充](architecture/module-entity-contract.zh.md#contract-gaps) 是 A2A、挂起/答复/恢复、可组合 Agent、消息与事件投影、Memory 生命周期及契约一致性验收的唯一新增规范正文。每项同时约束模块内部 owner、状态、提交与资源释放，以及跨模块身份、能力、交接、取消和失败语义。

[六类缺口审核索引](architecture/module-responsibilities-review.zh.md#contract-gap-ledger) 维护已有入口、待实现/待验收、关联 MC/TRACK/SEP 问题和关闭条件。先读 Runtime 契约与现有 Port，再按该正文补维护卡和两端验收证据；不要另建平行事实或问题台账。

本次补充仅为 Markdown 规范，不改变 Module Protocol v2、SDK API、JSON Schema 或实现版本。文中的语义草案不是已发布接口；文档完整不表示代码已支持，也不表示行为验收通过。AgentScope 只作为设计参考，PilotDeck 的 ContextStore、Transcript、逐操作收据、result_unknown 和完成屏障继续有效。

## 契约补充入口（2026-10-16）

- [模块、实体与 SDK 合同](architecture/module-entity-contract.zh.md)：现有试点与目标要求分开；通用模块内/跨模块规则、插件兼容、生效回执、渠道与 Memory 生命周期。
- [ACP 接入合同](architecture/acp-integration-contract.zh.md)：官方协议 v1 到 Gateway 的目标映射、能力门禁及验收场景；当前未实现。
- [模块审核台账](architecture/module-responsibilities-review.zh.md)：继续保留待审核/待实现状态，契约完成不等于运行验收。

## 阅读顺序

非 UI 代码维护与简化另见 [代码瘦身范围、起点与验收](architecture/core-slimming-plan.zh.md)。

2026-10-10 更新：生产 AgentLoop 统一经 sidecar，默认 stdio，显式 TCP 保留；`native` transport
已移除且不会作为故障回退。主会话、一次性/后台/可续接子代理与 SOP 独立节点共用宿主部署工厂。
宿主显式装配 `sidecarModules`，操作账本放在 transport context；内核构造器仅接受
`AgentTurnCapabilities`。模型、工具、权限与持久化继续由宿主负责。
`HostToolCheckpoint` 是文件读写状态和授权的唯一 owner，子代理及跨轮快照复制，不共享可变容器。
该计划以 `standalone_alpha1` 为分析基线，从 core（AgentLoop）边界、构造输入和内部重复逻辑开始，不扩充模块化交付范围。
模块内与跨模块接入的目标补充见[扩展、输入与会话恢复契约](architecture/extension-session-contract.zh.md)；现有实现与待实现项在该文分别标记。

1. [AgentLoop 文档总览（当前入口）](agent-loop-modular-index.zh.md)

   按需求、协议、实现、回归、真实部署、对拍和发布阶段组织现有文档，适合人类开发者快速定位入口。

2. [人类模块化开发交互 SOP](agent-loop-human-operation-sop.zh.md)

   面向人类与 coding agent 的协作，给出需求提法、范围约束、对拍差异修复、结果审查和提交授权方式。

3. [AgentLoop 接入开发 SOP](agent-loop-development-sop.zh.md)

   面向开发者的阶段流程、DSH 能力族模块划分、代码修改范围、mapping/TRD 产物、分层测试、真实部署、对拍和发布检查。

4. [Module Communication SOP](pilotdeck-module-communication-sop.zh.md)

   规范身份字段、operation/attempt 状态、终态、取消、deadline、重试、恢复、profile
   和 transport-independent adapter 约定。当前文档版本为 v0.9，协议版本为 v2.0。

5. [Module Protocol v2 Schema](pilotdeck-module-protocol-v2.schema.json)

   机器可读的 request、response、event、error、module_call 和 host module 字段定义。

6. [模块、实体与 SDK 接入契约](architecture/module-entity-contract.zh.md)

   说明当前模块、实体、ports、session projection、scope lifecycle、sidecar factory、context module
   和 capability module 的实现边界。

7. [模块职责与审核台账](architecture/module-responsibilities-review.zh.md)

   维护当前模块职责、已实现入口和待审核项；不把历史路线图数字当作当前验收结果。

8. [Agent Runtime 迁移方案](architecture/agent-runtime-migration.zh.md)

   记录 Agent Runtime 当前迁移范围、状态所有权和分阶段验收边界。

9. [StaffDeck AgentLoop Integration](https://github.com/Kaguya-19/StaffDeck/tree/codex/pilotdeck-agent-loop/docs/pilotdeck-agent-loop-integration.md)

   StaffDeck 的具体 glue、TaskFrame/Harness mapping、checkpoint 投影、权限聚合和
   result_unknown 处理只在 StaffDeck 仓库维护，不成为 PilotDeck core contract。

10. PilotDeck Native / Sidecar 对拍 SOP（双路径时期的历史说明；当前验证见 [分层验证](agent-loop-development-sop.zh.md#8-分层验证)）

   PilotDeck 原生与 sidecar 的比较范围、adapter 契约、scenario 矩阵、canonical trace、
   normalization、退出码和 gateway 验收门槛。

   当前运行证据见 [Agent Runtime 实施证据](architecture/agent-runtime-evidence.zh.md)；测试数字只适用于该文件标注的验收快照。

11. [AgentLoop parity README](https://github.com/Kaguya-19/StaffDeck/tree/codex/pilotdeck-agent-loop/tools/agent-loop-parity/README.md)

   跨宿主对拍 harness、mock provider/tool、canonical trace 和 StaffDeck 真实部署验证方法；
   PilotDeck-only 工具则位于本仓库的 `tools/agent-loop-parity/`。

## AgentLoop 内部责任与生命周期

`AgentLoop.ts` 保留时间线包装、阶段顺序、取消/预算检查、steer、轮次推进与继续/停止控制。
模型恢复策略和计数归恢复模块；内核终态投影与通知归 `TurnFinalizer`。
内部模块按责任调用既有能力端口，不改变宿主 ownership 或 sidecar wire schema。

| 模块（相对 `src/agent/`） | 责任 | 状态生命周期 |
| --- | --- | --- |
| `loop/model/AgentLoopModelState.ts` | 按 provider/model 管理校准、限额、请求覆盖及会话快照 | 随内核实例；runner 传递会话字段 |
| `modules/transport/agentLoopModelStateProjection.ts` | sidecar 模型状态解析、校验和序列化 | 无运行状态 |
| `loop/model/AgentLoopRequestBuilder.ts` | 请求准备、工具可见性、路由后物化和压缩预算预览 | 实时读取配置；无会话副本 |
| `loop/model/AgentLoopRequestPreparation.ts` | 路由前后压缩、请求物化与限额消费；返回 prepared/aborted/context_overflow | 每次模型请求的预算快照与工作窗口 |
| `loop/model/streamModelResponse.ts` | 流事件、assembler、实际执行路由与用量校准；区分端口抛错和模型 error 事件 | 每次模型请求新建 assembler 和估算基线 |
| `loop/tools/applyToolResultMessages.ts` | 工具结果体积处理、远程消息身份重接、事件与持久化顺序 | 单批工具结果；返回更新后的工作窗口 |
| `loop/TurnBudgetTracker.ts` | 费用估算、提交/任务费用累计及结果预算投影 | 每次 run 新建 |
| `loop/recovery/RunRecovery.ts`、`loop/recovery/` | 模型恢复、大文件修复和工具失败恢复的阶段组合；返回 proceed/retry/stop | 每次 run 新建，持有模型恢复状态、临时提示、LargeFileRepair 和 ToolFailureRecovery；不复制主循环历史 |
| `loop/recovery/ModelRecoveryState.ts`、`loop/recovery/modelRecoveryMessages.ts` | 恢复模块内部的独立计数、消息转换和临时提示 | RunRecovery 内部持有，提示消费后移除 |
| `loop/TurnFinalizer.ts` | 构造结果、状态回调、显式 capture 标记和内核终态事件 | 每次 run 新建；不拥有持久化状态，不做恢复决策 |
| `loop/recovery/toolFailureRecovery.ts` | 重复工具失败注解、参数失败指纹及一次宽限 | RunRecovery 每次 run 创建并持有 |
| `loop/recovery/LargeFileRepair.ts` | 大文件截断、写入前后修复决策及次数 | RunRecovery 每次 run 创建并持有，跨阶段连续 |
| `tools/ToolContextBuilder.ts` | 从能力视图提取服务，每批绑定工具上下文 | 持有配置与服务引用；每批读取实时权限，不缓存 turn 绑定 |
| `loop/tools/toolExecution.ts`、`stream/eventPump.ts` | 工具批次执行、事件排空、心跳和观察者通知 | 活跃子代理集合属于单批工具执行 |
| `loop/model/compactionSupport.ts`、`loop/lifecycleDispatch.ts` | 压缩持久化适配、生命周期参数和阻断结果 | 无独立持久化状态 |
| `status/agentLoopStatus.ts`、`loop/tools/projectToolResults.ts` | 用户状态、错误操作提示和工具结果投影 | 无运行状态 |

模型输出额度按 attempt、本次 run、session、基线/配置顺序选择，并继续受硬上限及模型上限约束。
`beginRun()` 清除短期覆盖；准备好的请求消费 attempt 覆盖；快照只保留会话字段并复制数据。
会话快照不属于文件 checkpoint，不新增磁盘恢复；恢复计数不随 sidecar 快照传递。

模块不反向运行时引用 AgentLoop；现有模型状态类型、编解码及错误提示导出在 AgentLoop 保留兼容 re-export。
`AgentLoopInput` 的 `{ turn, policy, execution, host }` 边界不变，宿主回调和 AbortSignal 不进入 wire 投影。

2026-10-10 的阶段拆分参考 Pi `f1b2e77f5b13b2a199b1052cb79c235451afe7d7`
`packages/agent/src/agent-loop.ts` 的 `prepareRequest` / `streamAssistantResponse` / 工具阶段边界。
新阶段通过 `yield*` 返回事件和显式结果，保留消费者取消向内层迭代器传递。
恢复策略由 RunRecovery 及内部阶段管理，`runOrdered` 根据返回结果推进或停止。
Provider/router 重试与 fallback、Context 压缩算法以及宿主完成记录保持各自所有权。

### 恢复入口与终态边界（2026-10-10）

执行顺序为：模型响应 → 累计费用并检查预算 → `beforeMessageCommit` →
assistant 事件/持久化 → `afterModelError`。无工具时：`beforeNaturalStop`（续写及大文件修复）→ steer → Stop。
有工具时：执行/配对 → `prepareToolResults` → 结果事件/持久化 → `afterToolResultsCommitted` → 结构化输出和轮次上限。
完整性与输出策略分别位于 `responseIntegrity`、`outputBeforeCommit` / `outputBeforeStop`；
已提交错误响应的恢复位于 `modelErrorRecovery`。RunRecovery 固定入口顺序并管理状态生命周期。

每个入口通过异步生成器实时转发恢复事件，返回工作窗口、finalMessage 与 proceed/retry/stop。
恢复模块不执行模型/工具、不构造完整 AgentTurnResult、不发终态事件。stop 携带错误、结果类型、
capture 标记及原构造时点；主循环补充用量/轮次/结构化输出，交给 Finalizer。
大文件策略由 RunRecovery 在原阶段边界调用，其次数独立于模型恢复计数。

Finalizer 的 `createResult`、`status`、`complete` 分开调用以保留原时序。
`complete` 顺序固定为可选 turn_failed → capture → turn_completed → return；capture 失败忽略。
Stop / StopFailure 仍由相应执行阶段显式调用，Finalizer 不自动补钩子。
持久化和必需回调失败向外传播；消费者提前关闭迭代器时不强行发完成事件。
宿主 TurnRunner 仍先收集内核终态，再完成文件产物、未应用 steer、Session 记录和元数据后转发。

| 路径 | 消息/生命周期边界 | 结果与 capture | 终态前事件 |
| --- | --- | --- | --- |
| 正常无工具结束 | assistant 已保存；steer 后调用 Stop | success / false | stop_requested、可选结束状态 |
| Stop 阻断 | 保留 hook 消息；不补 StopFailure | error / true | stop_requested、状态、turn_failed |
| 结构化工具输出 | 工具结果已保存；不走 Stop | success / false | 结构化输出状态 |
| 达到 maxTurns | 工具结果已保存；保留原 nextTurnCount | max_turns / false | 轮次上限状态 |
| 预算耗尽 | 仅保留安全文本；StopFailure；不执行工具/恢复 | error / true | stop_failure、状态、turn_failed |
| 流中断/未知结束耗尽 | 保存安全文本；StopFailure | error / true | stop_failure、状态、turn_failed |
| 修复过的截断工具调用耗尽 | 不保存该 assistant、不执行调用；不补 StopFailure | error / true | 状态、turn_failed |
| 空回复耗尽 | 不持久化临时提示；保留既有 finalMessage 选择 | success / true | 空回复状态；不发 turn_failed |
| 文本续写耗尽 | 保留已保存片段，继续自然结束检查 | 通常 success / false | 耗尽状态，随后 Stop 路径 |
| 不可恢复模型 error 事件 | 错误 assistant/缺失工具结果按原顺序保存；StopFailure | error / true | stop_failure、状态、turn_failed |
| 大文件或工具连续失败耗尽 | 按策略清理工作窗口；工具结果先保存 | error / true | 状态、turn_failed |
| 取消 | 流中保留安全部分文本；工具调用半成品不执行 | aborted / false | 保留不同取消路径原有状态差异 |

验证：新增 `recovery-contract.spec.ts` 覆盖策略优先级、耗尽、完成时间、钩子和工具边界；
`phase-boundaries.spec.ts` 覆盖取消、持久化失败与 capture 特例。13 个确定性场景另与改动前内核
比较模型请求、持久化消息、事件、回调顺序及结果，仅规范化随机 UUID，全部一致。

## 架构边界

```text
宿主 Session/Turn/Run
        |
        +-- context module  -> 宿主 ContextRuntime
        +-- budget module   -> 宿主 ModelBudgetPort/token policy
        +-- turn module     -> 宿主 steer mailbox/compaction persistence
        +-- capability      -> 宿主 ToolRuntime/PermissionRuntime
        +-- model           -> 宿主 Model provider
        +-- checkpoint      -> 宿主持久化和恢复逻辑
        +-- event           -> 宿主 AgentEventEmitter（仅 live projection）
        |
        +-- PilotDeck AgentLoop
              +-- canonical messages
              +-- model/tool loop
              +-- unique terminal outcome
              +-- sidecar protocol adapter
```

AgentLoop 不识别 StaffDeck 的 TaskRequirement、HarnessAction、TaskFrame 或租约字段。
宿主将自己的业务状态投影为通用 payload；sidecar 只消费 canonical messages、tool
descriptors、permission context、seed state 和 execution identity。

### 当前 application composition 边界

- AgentLoop 通过冻结的 `AgentTurnContextPort` 和 `LifecycleDispatchPort` 消费 context/lifecycle；完整 runtime
  仍由 session scope 持有和释放。
- AgentLoop 的模型面向 consumer ports 分层：`ModelExecutionPort` 是必需核心，`ModelRequestMaterializationPort`、
  `ModelMetadataPort`、`ModelBudgetPort` 与 `AuxiliaryModelPort` 均可独立注入；Router 只是兼容 facade，
  不拥有 AgentLoop 或 provider registry。第三方 provider 只能通过 adapter 接入 canonical request/event contract。
- Session durable backend 由 `ProjectSessionPersistenceProvider` 定义；application 在启动时组合
  `ProjectSessionDataPlane`，再把 catalog、fork、replacement、search 分别交给对应 consumer。旧
  `ProjectSessionStorageProvider` optional capability bag 仅作兼容入口。
- Plugin generation 仍由 `PluginRegistry` 唯一管理。session composition 获取
  `PluginSessionContributionSnapshot`，Gateway command catalog 获取 `PluginCommandCatalogSnapshot`；两个 lease
  都绑定获取时 generation，retired plugin 等全部旧 lease 释放后才 dispose。
- `PluginContributionSnapshot` 与原 acquisition API 暂时保留为 deprecated adapter；生产 session/context/command
  路径不再依赖完整 aggregate。

模型依赖方向固定为：

```text
provider client / SDK
        -> 宿主 provider adapter（默认 sidecar，历史 provider 标识读取兼容）
        -> ModelExecutionPort
        -> SidecarAgentTurnCapabilityComposition
        -> AgentLoop

ModelRequestMaterializationPort / ModelMetadataPort / ModelBudgetPort / AuxiliaryModelPort
        -> application composition（可与 execution provider 分开选择）
Router facade --------------------------^（legacy/default adapter，可选）
```

### Sidecar 专属组合边界

sidecar 使用 `SidecarAgentTurnCapabilityComposition` 与 `SidecarAgentLoopPorts`，只接受显式 consumer
ports，不接受 `AgentRuntimeDependencies`、Router、registry 或 scheduler。其最小组合是
`ModelExecutionPort + ToolExecutionPort`；routing、metadata、budget、auxiliary、context、permission、
plan、subagent 和 lifecycle 都是独立可选 port。默认 factory 不再构造假的 native tool bag；未提供
`AuxiliaryModelPort` 时 sidecar 不会回退到 Router `stream`。

budget、turn 与 interaction 的 sidecar 边界同样只传能力和可序列化状态：`budget` module 由 session
composition 投影 `ModelBudgetPort`，`turn` module 把 live steer drain 和 compaction commit 回调到 host；
`interactionCapabilities.elicitationAvailable` 只传布尔 availability。Router、steer mailbox、elicitation
channel、Session writer 和 callback 对象都不进入 wire。durable owner 分别仍是 host model/token policy、
`AgentTurnInbox`/Session transcript 与 `TurnRunner.onCompactPersisted`。

turn 提交的 permission rules 仅是 user-owned override：host 会替换既有 user rules，但保留 project、session、
policy 与 cli 规则，且不会接受 wire 输入伪造这些来源。动态工具目录则通过可选 `capability.list_tools` 在每次
新 model request 前刷新；它只返回冻结 descriptor view，不暴露 registry、scheduler 或 permission object。未广告
时继续使用 execute admission 的快照，广告后返回 malformed catalog 必须失败关闭。

model module 优先通过 `stream_next` 逐批拉取 canonical events，并在 generator 提前结束或 abort 时用
`close_stream` 释放 host-owned provider iterator；未广告新方法时才回退到 deprecated batched `stream`。每个
`preparationId` 只绑定一个 iterator，module-call cache 保证 reconnect 重放同一 pull 时不重复推进；turn dispose
负责关闭仍存活的 iterator，不把 provider stream state 放进 sidecar 或 Session durable state。

当 post-routing compaction 要替换消息窗口时，sidecar 可选调用 model 的
`materialize_prepared_request`。它只携带 `preparationId` 和 canonical candidate request；host 使用同一条已准备
的 invocation 调用窄 `HostModelRoutingPort.materializeRequest`，再返回 materialized request。Router/opaque
routing state 不进入 wire，且没有此 capability 的 direct provider path 只替换 messages，保留 `prepare()` 已决定的
system prompt、tool schema、cache plan 与 output cap。

runner 还会在同一存活 session 内回传一个可选、易失的 model-state projection，其中仅有 route-aware token
calibration、跨 turn 的 hard context/output cap，以及 large-file recovery 的 session output target。它随 execute/final 在 host 与 child 间往返，绝不进入 Session
event、projection 或 checkpoint；新的 session/recovery 仍从保守基线开始。

`model.get_metadata` 是可选的 host module operation。host 从 `ModelMetadataPort` 投影 provider/model、context/output
limits、protocol 和 prompt-cache capability；sidecar 只保留当前 turn 的只读 snapshot，启动时读取 effective route，`prepare`
返回实际路由后刷新。Router、provider registry 与 metadata cache 都不进入 wire；缺失 capability 继续使用既有保守 fallback，
而广告后返回 malformed 或 route identity 不匹配的 snapshot 必须失败关闭。

compaction wire 只携带 canonical request template 与 `budgetStage`。host 将 candidate messages 替换进该 template，
重新运行 preview context preparation，但不会第二次调用 `ModelExecutionPort.prepare()` 或重跑 Router selection；再用 active
turn 的 `ModelBudgetPort`、abort signal、有效 context limit 和 reserved output tokens 重建 request-level
snapshot；未广告 budget capability 时才保留 message-only fallback。`seedReadState` 由宿主 checkpoint
调用文件工具 helper，更新 host-owned read/write snapshot；既有 wire seed projection 仅作边界兼容，内核不保存文件容器。

sidecar runner 是 host 与 child event 的唯一外部 timeline allocator：child-local wire position 不直接作为对外坐标；
host buffer 经过同一 projector 后才输出，并从 child session tool events 派生 `subagent_status`/heartbeat。该投影仍是
volatile live event，不成为 Session durable truth。compaction persistence callback 属于 durable boundary：拒绝会停止直接
runner 的后续模型调用；Gateway `TurnRunner` 继续拥有 durable bracket cleanup 与 abort。

compact durable boundary 的 replacement 采用 versioned `snapshot`（当前 v1）保存完整 canonical messages。它由
Session/EventStore writer 持有，不进入 sidecar wire；完整 snapshot 可在 enclosing turn terminal 缺失时恢复，损坏或不完整
snapshot 绝不替换旧历史，legacy `replacementMessages` 仍只读兼容。JSONL owner 在 compact boundary 后 flush，并在下一次
append 前修复中断尾行；这些是持久化/replay 语义，不改变 Module Protocol v2 或 Router policy。

`AgentTurnCapabilities.ts` 是纯 consumer view；`nativeAgentTurnCapabilitiesAdapter.ts`、双形态构造器
和 `fromDependencies()` 已删除。AgentLoop 不读取 `PreparedModelInvocation.opaque`，也不引用 Router 类型；
宿主在 `hostModelServices.ts` 和 RuntimeBundle 中直接装配 model、budget、metadata、routing 与工具模块。

Context 同样拆为 `ContextPreparationPort`、`ContextToolResultPort`、`ContextRecoveryPort`、
`ContextCapturePort` 和 `ContextCompactionPort`；host 只广告实际支持的 operation，预算 projection 仍由
host 重建，不经 wire 传递 evaluator。旧 `AgentTurnContextPort` 仅保留兼容聚合 view。

工具路径分为 `ToolAuthorizationPort -> ToolExecutionPort`：前者由 host policy 决定 allow/deny/
input rewrite，后者只调用 capability。host 广告 `execute_batch` 时，authorization 不重排或拆分批准后的
调用，保持单一 batch 边界；非 batch provider 保留既有 execution 并发调度。`PilotDeckToolRuntimeContext` 由独立的 sidecar
tool-context adapter 从窄 ports、checkpoint 和 turn identity 组装；transport 不直接拥有 Plan/Todo、
goal、subagent、permission 或 auxiliary-model 聚合逻辑。

启用 `includeToolProgress` 时，host tool 可以将 `tool_progress` 写进 host event buffer；runner 在 capability
module call 未结束时仍轮询并转发该 volatile event，因此进度可早于最终 `tool_result` 到达。进度不写入 transcript，
也不参与 replay 或 terminal settlement。

sidecar transport 只拥有连接、replay、identity 与 terminal settlement。`SidecarConnectionFactoryInput` 只包含
`SidecarTransportTurn`、seed projection 与 `SidecarTransportContext`，不能取得任何 model/tool/permission/context port。
`SidecarModuleComposition` 按 model、budget、turn、capability、permission、planTodo、context、lifecycle、event 分开注入；每个 custom handler
factory 仅收到自身 module port 和裁剪后的 turn view。`SidecarTransportContext` 单独传递 session-owned operation ledger 与被动 telemetry，
不再把这些 transport state 藏进 capability aggregate。`sidecarTurnComposition` 负责每 turn
的 PermissionMode、Plan/Todo handler、capability-result observer 和可替换 module handler registry；默认
observer 使用 `HostPermissionModeState` 保持现有 plan-mode 生命周期，但 transport runner/protocol 均不持有
该状态。工具完成后通过独立 `ToolResultObserver` 通知 Plan/Todo projection refresh，不再由 Plan/Todo wrapper
包裹 `ToolExecutionPort`。

`sidecarToolContext` 的 raw services 只在 host composition 内保存；它按 turn 绑定为 capability 的
`ToolRuntimeContextFactoryPort`、permission 的 `PermissionRequestContextPort` 与 context 的 identity port。
因此 capability、permission、context 都不读取彼此的 execution/provider 对象；Plan/Todo 也作为独立可选 module
保留原有 `capability.plan_todo` wire operation。

新的 sidecar module handler factory 是按 module 的 `model/capability/permission/context/lifecycle/event` 字段；module
registry 与 manifest 冻结后交给 protocol；protocol 仅处理 transport、identity、replay、checkpoint 与 terminal settlement，
不接收 `SidecarModuleComposition`。默认 dispatcher 由 host composition 创建。旧 `AgentLoopSidecarConnectionFactoryInput` 仅为命名兼容 alias，生产 transport 应使用
`SidecarConnectionFactoryInput`，不应读取 native capability facade。

`HostToolCheckpoint` 是每个 turn 的 host-owned mutable file state。后续 transcript/status callback 失败必须让 turn
按失败语义结算，但不得抹掉已完成 host tool 的 checkpoint snapshot；runner 的 finally 将它作为下一次 execute 的 seed，
而不是把 callback failure 解释为工具未执行。

`ModelExecutionPort` 是 AgentLoop 的核心 consumer contract。直接构造 capabilities 时 Router 不是必需 owner，但完整
`AgentRuntimeDependencies`/session/Gateway composition 仍保留 Router 依赖。显式 execution provider 可以绕过 Router，空
Router 不能提供模型执行。`ModelInvokerPort` 与 `PreparedModelInvocation.opaque` 属于宿主模型装配，
不会通过 native capabilities facade 再拆回 sidecar modules。详见
[AgentLoop Modular Framework TRD](architecture/module-entity-contract.zh.md)、[接入开发 SOP](agent-loop-development-sop.zh.md)
和[当前执行 Roadmap](architecture/agent-runtime-migration.zh.md)。

Workflow、Agent Terminal、Goal round driver、SQLite query 与跨平台 sandbox 是独立功能扩展，不属于本轮
边界收窄；本轮不迁移任何 Plan/Todo、Cron、Always-On、Goal、Session 或 Gateway 状态 owner。

## 跨语言和 transport 约定

- Module Protocol 使用 JSON/NDJSON wire format，字段和终态由 v2 Schema 定义，语言实现
  不受 TypeScript 限制。
- AgentLoop 核心只依赖 ports；sidecar server、host stdio provider 和 loopback TCP reconnect provider 已作为
  capability-only external loop factory 纳入应用组合，不是协议唯一 transport。stdio 仍是一 turn 一 child process，
  TCP 才广告 `resume`/`ack` 并在同一 sidecar instance 上恢复 stream。`status` 是同连接 live snapshot；
  `result_unknown` 的 durable reconciliation 仍由 session-owned ledger 决定，见[当前执行 Roadmap](architecture/agent-runtime-migration.zh.md) 的 R1/R2。
- 其他语言或通道可以实现自己的 adapter，但必须保持 `hello`、`capabilities`、`execute`
  以及适用的 `cancel`、`status`、`resume`、`ack` profile 语义。
- 宿主必须拥有 session/turn/run/operation 最终状态；模块不得创建第二套公共状态。
- permission、tool 并发、checkpoint 持久化和最终结果聚合由宿主负责，不能在 sidecar 内复制
  宿主业务规则。

## 接入开发 SOP

每次新增或修改模块能力时同步更新：

1. JSON Schema 中的字段/profile 定义；
2. 本 SOP 的身份、终态、错误和 Mapping 章节；
3. TRD 中的 port、adapter 和 ownership 说明；
4. 协议单元测试，包括 malformed message、duplicate、乱序、sequence gap、cancel、
   deadline、断线和恢复边界；
5. 至少一个真实宿主 adapter 的端到端验证记录。

接入前必须明确 module profile、能力版本、request/event identity、错误码、retryability、
副作用和恢复策略。不得把宿主专属字段放进 PilotDeck 默认 factory，也不得用宽泛的
normalization 规则隐藏 semantic diff。

## 本次验证与历史验收

2026-10-10 sidecar 唯一路径：TypeScript 编译通过，最终受影响回归 142/142、SDK/持久化/Gateway
集成 111/111、原 B0 七场景 sidecar 行为断言 7/7。真实 stdio/TCP 握手覆盖主会话、子代理与 SOP 节点。
正式审批的三个外部 SOP 场景需要 `STAFFDECK_SOP_ROOT`，本地环境未满足，未算通过。
完整范围与删除清单见 [Core 瘦身计划](architecture/core-slimming-plan.zh.md#8-本次验证记录2026-10-10)。

以下保留 2026-09 双路径时期的历史验收记录，不代表本次迁移后的线上验收。

### 2026-09-19 merge regression closure

固定 `origin/main=cd52c9af812a84c27a9dd1b7ccf246f48540045f`、current=`2a767d95b21bd66215a3c65ebdd92159ad6fa156`，严格 production stdio 对拍 53/53：`failed=[]`、`blocked=[]`、`oracleFailures=[]`、`knownGaps=[]`；34 个 baseline applicable、19 个明确 `notApplicable`。current native 与正式 sidecar 均通过 handshake、capability manifest、host dispatcher 和 durable callback oracle。

本轮没有重新引入 AgentLoop 宽依赖或状态 owner：`AgentLoop.ts` 未 import Router、SessionRuntime、Gateway、Plugin aggregate 或 `AgentRuntimeDependencies`；sidecar 继续只消费 `AgentTurnCapabilities` 窄 ports，Module Protocol 保持 `2.0`。comparator 对 budget usage 的归一化受限于可验证 breakdown 和声明的 request composition drift，缺失/重复/错误 breakdown、相同 request 的 budget 偏差均失败。

- PilotDeck native vs sidecar 的正式 Gateway gate 当前为 53 个 PilotDeck 场景；2026-09-18 在 Node `22.23.1` 上最新重跑时，
  52 个场景为 strict shared，`deadline` 保留 native confirmed abort 与 sidecar `result_unknown` 的 2 条精确 transport
  settlement difference。exact contract 生效后 `FAIL=0`、`BLOCKED=0`、oracle failure `=0`，不能写成 53 个场景无条件
  strict equality。与 `origin/main` 对拍时 34 个场景适用、19 个 `notApplicable`；durable timeout/steer 与
  `auto_compact` 是逐路径声明的 current extension，额外差异仍为 FAIL。runtime context 与 skill 内容继续 canonicalize
  后实际比较，只规范化 skill 文件路径。`run.py` 维护独立必跑清单，缺少、重复或空场景会直接失败。sidecar adapter 必须通过
  `PILOTDECK_AGENT_LOOP_TRANSPORT=stdio` 进入 deployment profile 和
  `createAgentLoopSidecarRuntimeFactory`，并在原始 trace 中留下 transport selection、handshake/binding 和预期
  host module call 证据；任一证据缺失均为 `BLOCKED`。旧 adapter 自建 runner 或注入测试 factory 的结果已废止，
  不能作为生产 sidecar 验收。
- main/current 的 context-budget 发射顺序不同，baseline comparator 将 budget 绑定到对应 model request 后比较；缺失、重复、
  未配对和相同请求上的数值变化仍为 FAIL。`runtime_context` 是 request-only projection，prepare 会替换旧快照，comparator
  继续拒绝重复标签、未知残余内容和非文本 block。
- budget、elicitation、live steer、durable compaction、full-request budget、seed read state、live model stream、model metadata、显式空 system prompt 与 additional working directories 已加入正式 Gateway matrix。mock model/tool 只是正式 host dispatcher 的确定性依赖，不是外部 provider 或完整 deployment E2E。
- `plan_mode_host_policy` 与 `plan_mode_bypass_host_policy` 通过同一 Gateway session 的四轮提交验证 host-owned mode 生命周期：客户端省略 legacy `mode` 后，下一轮分别为
  `default -> plan -> plan -> default` 与 `bypassPermissions -> plan -> plan -> bypassPermissions`；plan 中的写操作以 `plan_mode_violation` 拒绝，退出后仅允许一次真实副作用。
- compaction 的 request-level 预算不再把 durable candidate messages 猜测式拼回已投影 request；host 以可序列化的
  preparation intent 重新运行 preview context preparation，但不重跑 model preparation 或 routing。route calibration
  仅以匹配 provider/model 的标量投影传递；不存在或不匹配时明确失败或按 capability 缺失走既有 message-only fallback。
- `auto_compact` 已纳入 context host-module method；sidecar 只有在 capabilities 广告 `try_auto_compact` 时才启用该 consumer，未广告时保留原有 fallback。
- `plan_todo` 已作为可选 capability host-module method 闭合；Session projection 是唯一 durable truth，sidecar 只持有按 active session/turn 校验后的 cache，不能演变为 generic workflow registry。
- `lifecycle.dispatch` 已作为可选 host-module method 闭合；host 继续拥有 plugin registry、turn environment 和 teardown，sidecar 仅消费 hook dispatch result。
- capability host dispatch 会从 active host capability view 重建 audit、interaction、file/plan services、turn environment 和 model routing；read/write seed state 与 full-fork subagent state 继续按 checkpoint/R3 owner 隔离。
- `event.emit` 已作为可选 host-module method 闭合；sidecar 串行回传 AgentLoop volatile event，并在 final 前 flush 已受理 delivery。它不是 Session truth、operation ledger 或 reconnect state；event failure 不得改写业务 terminal。
- production loopback contract 已覆盖动态 tool catalog、host `prepare()` request materialization、steer attachment 的
  durable-before-authorize 顺序、跨 child 的 hard token cap、慢工具 progress 与 durable callback failure 后的 host
  checkpoint 保留；这些是 sidecar factory 路径测试，不替代 Gateway stdio parity gate。
- session read-side 已按 selected storage provider 组合 catalog 与 transcript reader；Web fork 通过 `ProjectSessionForkPort` 把 target durable write、auxiliary artifact transfer 和 publication 留给 provider，Web replace 通过 `ProjectSessionReplacementPort` 把 backup/rewrite/finalize/recovery 留给 provider。未声明 catalog/fork/replacement 的 non-native backend 分别 fail-closed；Gateway 继续拥有 replacement 的 live reservation 和 timeout。
- StaffDeck workflow 对拍已能真实进入 Harness，但 SOP step/slot/handoff、deadline、
  unknown result 等宿主状态仍有差异，不能作为 PilotDeck core 已完全验收的依据。
- `src/workflow/` 已具备 caller-owned Definition/Run/Control、InMemory 与 JSONL EventStore、DAG 执行、只读 live event observer、pause/resume/cancel/deadline/dispose、owner fence 和 unknown recovery；它仍不接管 Plan/Todo、Cron、Always-On、Goal 的 durable owner，也没有 generic registry。
- `session-title` 已具备 provider/model provenance、user-pinned source、source turn 与 accepted-input sequence 的兼容 metadata 投影；独立 DSH `user/message` seq 事件仍未引入，避免把聚合 `accepted_input` 错当作逐消息 durable event。
- 完整生产级跨语言 SDK、Schema runtime validator 和具体 Gateway/remote deployment 的断线 E2E 仍是后续工作；
  loopback TCP provider 已覆盖 AgentSession 的 resume/ack 本地契约，但不等同于上述部署验收。

## 验证命令

在 Node 22 环境运行：

```text
pnpm build
node --test dist/tests/agent/modules/*.js \
  dist/tests/agent/session/agent-loop-factory.spec.js \
  dist/tests/protocol/module-protocol-contract.spec.js
git diff --check
```

对拍和真实部署命令、版本、退出码及临时产物位置见 StaffDeck 的实验记录，不将 trace、
SQLite、日志或 token 提交到 PilotDeck。

## 2026-09-20 SDK/Core 独立回归

当前 `codex/integrate-sdk-0901@71c2b0d8` 已在固定 `origin/main@cd52c9af` 与架构基线
`Kaguya-19/refactor/core_agent_loop_0831@e55b0a82` 上完成系统回归：Core build、根测试
`1721/1721`、SDK `129/129`、模块/transport/session focused `433/433` 和 production
parity `53` 场景均无 FAIL/BLOCKED/oracle failure。53 个 sidecar 场景均有正式 stdio
handshake 与 host `module_call_received` raw proof。模块族到 port/provider/owner/test 的
逐项 inventory、SDK public matrix 和九类 blocker ledger 见
[`sdk-core-integration-final-20260920.zh.md`](architecture/agent-runtime-evidence.zh.md)。

该报告的结论不是“所有仓库模块已完成同一 sidecar 解耦”：Session/Gateway/Workflow/Plugin/
Cron/Always-On/Goal/Web 仍是 host-owned，逐项归属和测试映射已列出；Workflow domain integration
及 Frontend integration 未验证。SDK 的 `Query.accountInfo()` 仍是有文档依据的
`unsupported_capability` gap，不能把 SDK 说成无缺口。

19 个 main 缺少能力的场景在 baseline summary 中保留为 `notApplicable`，不计为 PASS；
Frontend integration、真实外部 provider、remote/queued deployment、StaffDeck workflow
和 Desktop 原生视觉检查明确未覆盖。

### RunRecovery 的工具阶段边界

- `beforeMessageCommit` 组合响应完整性、截断调用、大文件截断修复和空回复；`afterModelError` 处理已保存错误；`beforeNaturalStop` 先处理续写，再处理未完成的大文件修复。
- `prepareToolResults` 在主循环完成调用/结果配对后，注解重复失败并分析大文件风险。返回显式 `PreparedToolRecoveryBatch`，将注解结果和本批修复决策一起交回主循环，不隐藏待应用决策。
- 主循环继续负责权限汇总、模式切换、结构化输出提取、结果事件和消息写回；保存失败直接传播，不进入恢复完成阶段。
- `afterToolResultsCommitted` 仅在保存成功后调用，顺序固定为：本批大文件修复决策 → 工具生命周期阻断 → 参数失败时的待完成大文件修复 → 工具失败宽限/终止 → 非整批参数失败时的局部重置。
- 大文件次数、重复工具失败指纹及宽限、模型恢复计数都随本次 run 创建和销毁。工具进展只重置原有输出、空响应和图片恢复状态，保留独立的压缩、reasoning、JSON、流中断和未知结束保护。
- `RunRecovery` 不调用模型或工具，不开启内部重试循环，不发终态事件。主循环处理 `retry`/`stop`，恢复允许继续后才检查结构化输出及轮次上限；`TurnFinalizer` 和宿主完成顺序不变。

### 工具上下文与执行边界

`AgentLoop` 在原工具执行 try 内调用 `ToolContextBuilder.build(input)`，再根据模型响应设置 `outputTruncated`，最后将调用列表、context 和 `ToolBatchExecution` 交给 `ToolExecution`。上下文构造或执行失败保持原处理路径；批次完成后继续检查取消、配对结果并进入 RunRecovery。

- 实例依赖：Builder 持有配置、时钟和可选工具服务；装配辅助函数消费 AgentTurnCapabilities，Builder 不依赖完整能力视图。ToolExecution 仅依赖 executeAll、时钟、可选事件排空和结果观察者。
- 每批数据：sessionId、turnId、runId、可选 deadline/AbortSignal；每批重新绑定辅助模型、todo、goal 和子代理，读取当前权限模式。进度回调始终携带所属 turn 身份。
- 每调用数据：currentToolCallId、currentPermissionDecision 与递归 executeTool 由 ToolRuntime 补齐，Builder 不预填。
- 上下文必需字段仍为 sessionId、turnId、cwd、permissionMode、permissionContext。其余字段可选；具体工具的能力要求与缺失能力行为沿用已有注册/执行契约。
- 宿主状态：sidecarToolContext 继续负责宿主服务绑定、文件状态及身份校正；本地函数和服务实例不进入 wire。本次拆分不合并两侧构造器，也不修改序列化协议。

### RunContext 与工具阶段编排

`AgentLoop.createRunContext` 是单次运行的初始化入口：beginRun → 模式/权限覆盖 → 时间与消息窗口 → Budget/Finalizer/Recovery → sticky 失效 → 执行身份。`RunContext.state` 是消息、usage、轮次、最终消息、权限拒绝、结构化结果和 previousTier 的唯一运行状态；它不持有完整 capabilities，也不复制恢复或模型预算状态。

`runOrdered` 保留取消、steer、预算、自然停止、结构化输出和轮次推进。工具分支按 executeToolBatch → 取消检查 → commitToolBatch → 恢复结果判断执行；后者负责事件排空、配对、恢复准备、模式切换及消息保存，只有保存成功才进入恢复完成阶段。阶段以窄依赖和显式返回结果连接，主循环接回更新状态。

终态继续在明确停止分支交给 TurnFinalizer；没有统一 finally/endRun 自动完成逻辑。消费者提前关闭通过 yield* 传入内层，异常及取消保留原边界。宿主 TurnRunner 的完成记录和资源清理不变。

### 路由状态与请求物化边界

生产 AgentLoop 仅在 sidecar 内运行。宿主 `modules/llm/hostModelModule.ts` 按 turn
绑定 sticky 路由状态：每轮初始化一次，流关闭时非编排档位清空，编排档位保留；
上轮 provider/model 在本轮内延续。内核不保存 previousTier/stickyInfo，也不调用 invalidateSticky。

内核只消费 `model.materializePreparedRequest`，在压缩或预算调整后沿用已选模型物化请求；
Module Protocol 的 `materialize_prepared_request` 与 preparation ID 不变。
显式模型由宿主 dispatcher 从本轮 policy 注入，旧远端 context override 仅作为缺省兼容。
历史 pilotdeck-native 记录继续映射到 sidecar；native 执行配置仍报迁移错误。
