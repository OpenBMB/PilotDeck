# 非 UI 代码瘦身：范围、起点与验收

日期：2026-10-10。状态：sidecar 唯一执行路径已实现；下方规模表保留 2026-10-09 的历史基线。

分析基线：本地 `standalone_alpha1`，提交 `462cc315b`（未刷新远端）。文档最初写于
`standalone_alpha1_lantay`，现已复制到独立 worktree 的 `standalone_alpha1_clean_1009` 分支；
源码统计及判断读取目标分支的 Git 内容，不包含原工作区未跟踪文件。
实施前应重新核对目标提交与调用点，不把本文的快照当作永远有效的删除依据。

## 1. 结论与目标

当前实施顺序：**入口统一 → 宿主显式模块装配 → 子代理/SOP 迁移 → 文件状态归位 → 删除兼容代码与更新测试**。

主会话、一次性/后台/可续接子代理及 SOP 节点统一经过 sidecar。未配置 transport 时自动启动
stdio，显式 TCP 继续支持；`native` 配置直接报迁移错误。启动失败、断连和未知结果不能回退宿主直跑。

本计划先将 core 定义为现有 `agentLoop` 模块槽位的执行内核，以 `src/agent/loop/` 为中心，
沿其实际依赖核对协议、策略和能力接口。`src/agent/` 整个目录还包含宿主 session、scope、subagent
以及 transport，不能全部当作 core；当前也不新建 `src/core` 目录或独立 npm 包。

此前建议的 browser-use 装配整理降为后续宿主层候选，不作为首个实施切片。

瘦身分为两种收益，分别记录：

| 收益 | 成功标准 | 不算成功的情况 |
| --- | --- | --- |
| 体积减少 | 删除经核实的重复实现、不可达分支或不再支持的兼容代码；生产源码净减少 | 只把代码搬到新文件；删除有效测试或产品能力来凑行数 |
| 结构简化 | 减少无职责透传、重复决策、跨领域依赖或状态所有者；同一行为更容易定位 | 新建更多 Port/Bundle/Manager，却没有消除原来的复杂度 |

第一批优先取得结构收益，不承诺全仓减少某个百分比。后续每个切片都要写出删掉了什么，
或者具体减少了哪条依赖链；两者都没有的改动不纳入本计划。

## 2. 范围与保持条件

- 核心范围：`src/agent/loop`，以及它直接消费的能力与协议；按调用关系核对 `agent/protocol`、`agent/policy`、`agent/modules/protocol.ts`。
- `cli`、Gateway、AgentSession、TurnRunner、sidecar 和 SOP 纳入执行入口与宿主状态的装配迁移。
- 后续候选：`packages/sdk/src`、渠道 adapter；本阶段先不并行展开。
- 不改 `ui/`（包括 `ui/server`）、`apps/desktop/`，也不整理其构建、依赖和样式。
- `src/web/` 暂不主动纳入；它与前端消费关系较近，需要单独确认范围。
- 不纳入未跟踪的 `lantany/`、本地实验文件、第三方 `edgeclaw-memory-core` 内部实现。
- 删除 native AgentLoop 执行适配；保留 SDK、SOP、MCP、恢复、渠道及外部 Module Protocol 兼容。
- 保持对外 Gateway/SDK 协议、已有会话读取与恢复行为；内部接口允许在全量迁移调用点后简化。
- 保持 Session、project generation、工具执行等现有资源所有权，避免拆分时产生第二份状态。

不修改 UI 不代表可以随意修改它消费的事件；本计划以保持既有事件字段和顺序为前提。

## 3. 源码规模快照

统计 Git 中的 `.ts/.tsx/.js` 物理行，含空行与注释。范围为 `src/` 和 `packages/sdk/src/`，
排除 `src/context/memory/edgeclaw-memory-core/`；不含测试。数字用于定位阅读成本，不代表复杂度或可删比例。

| 目录 | 文件数 | 物理行 |
| --- | ---: | ---: |
| `src/agent` | 115 | 24,315 |
| `src/tool` | 101 | 19,051 |
| `src/adapters` | 98 | 17,312 |
| `src/gateway` | 71 | 16,361 |
| `src/cli` | 54 | 13,703 |
| `src/session` | 82 | 10,690 |
| `src/model` | 65 | 10,122 |
| `packages/sdk/src` | 14 | 10,087 |

| 热点文件 | 物理行 | 已观察到的职责/复杂度来源 |
| --- | ---: | --- |
| `src/cli/createLocalGateway.ts` | 2,019 | 装配、策略规范化、会话归档转换、browser-use 参数辅助函数同处一文件 |
| `src/cli/ProjectRuntimeRegistry.ts` | 2,256 | project runtime 管理之外，还维护多组 SDK session 配置、MCP、权限和恢复相关状态 |
| `src/gateway/client/InProcessGateway.ts` | 3,666 | 对外能力与 turn 协调集中；已经有多个 coordinator，优先复用现有边界 |
| `src/agent/loop/AgentLoop.ts` | 4,098 | 模型/工具循环之外，还含错误状态构造、恢复、预算与 sidecar modelState 辅助逻辑 |
| `packages/sdk/src/client.ts` | 4,046 | 后续单独评估；公开调用兼容性与核心清理分批处理 |

这些是候选热点，不是“已确认可以删除”的清单。尚未完成全仓重复代码、动态加载或外部调用审计。

## 4. 先明确 core 模块的职责

源码依据：`src/composition/contracts.ts` 的 `agentLoop: pilotdeck.agent-loop/v1`，以及
[模块化 TRD](module-entity-contract.zh.md)。本文中的 core 是这一执行内核的工作称呼，
不是一个已经存在的独立 package，也不是新增 wire contract。

```text
宿主 AgentSession / TurnRunner
  ├─ 配置、输入消息、execution identity、恢复快照
  ├─ 装配 model / budget / metadata / routing / tool / context / permission 模块
  ├─ HostToolCheckpoint：文件状态与授权；Session ledger：执行去重与未知结果
  └─ stdio / TCP sidecar runner
       └─ sidecar 内部 core AgentLoop（只消费 AgentTurnCapabilities）
            ├─ 消息演进、模型请求与 assistant 组装
            ├─ 工具调用编排、结果配对与回填
            ├─ 单轮重试/恢复/预算/停止控制
            └─ 事件、结果、可供宿主保存的模型状态投影
```

### 4.1 保留与外置的边界

| 职责 | core 做什么 | 其他模块做什么 |
| --- | --- | --- |
| 模型调用 | 决定何时请求、消费 canonical events、更新消息 | Provider 与 Router 实现调用、选路与其内部策略 |
| 工具调用 | 编排调用、配对结果、决定是否继续 | Tool/Permission 模块执行与裁决；core 不另建注册表或权限库 |
| 上下文 | 决定循环何时请求准备、恢复或压缩 | Context 模块提供具体算法与能力；宿主保存压缩边界 |
| 预算与重试 | 在既有 step 边界推进状态、判断停止 | 通过窄 port 消费计量等服务；不在本轮改变策略归属 |
| 会话 | 使用宿主提供的输入、identity 与投影 | AgentSession 管跨轮运行，session 数据层保存、恢复与查询 |
| 部署与业务 | sidecar 内消费已装配的 capabilities | 宿主维护 stdio/TCP、Gateway、SOP 与产品配置 |

这是职责目标，不表示当前代码已经完全符合。当前 core 仍直接引用某些具体辅助实现，
例如 `CompactionEngine` 的 `truncateHeadPreservingCheckpoint` 和内置 agent 工具的 schema builder；
应逐项区分“复用纯算法/类型”与“绑定具体运行时”，不能看到跨目录 import 就新增 Port。

### 4.2 状态清单：文件状态已归宿主

| AgentLoop 当前状态 | 初步归属及实施要求 |
| --- | --- |
| 当前消息、step、工具结果与停止原因 | 执行控制；核心保留，重构前列出状态转移与终态路径 |
| `readFileState`、`writeSnapshots`、`allowedReadFiles` | 已从 AgentLoop 删除；HostToolCheckpoint 统一复制、授权追加和快照，宿主 runner 跨轮保存 |
| `tokenCalibrationByRoute`、`transientTokenCaps` | 名称不能证明生命周期；实现已有 model session snapshot 与 turn 清理逻辑，需要分别记录跨 attempt/turn 的保留规则 |
| `activeBudget` | 当前运行的预算状态；保持初始化、累计、释放和终态行为 |
| Session 队列、project generation、数据库/JSONL、SOP 状态 | 宿主所有；不因 core 瘦身而复制或接管 |

文件状态生命周期：宿主 seed → 每次执行独立 checkpoint → 宿主文件工具读写 → runner 在 finally 保存快照。
子代理构造时复制父级 seed；取消、异常和持久化回调失败仍执行快照收尾。`seedReadState` 的文件检查与
恢复位于 `tool/builtin/filesystem/seedReadState.ts`，由 checkpoint 调用。wire `seedState` 只在边界处理，
sidecar 内核没有第二份权威文件状态。

## 5. core 优先的实施顺序

### C0：边界与调用者清单（docs 先行）

- 明确输入：`AgentRuntimeConfig`、`AgentTurnCapabilities`、`AgentLoopInput`、seed/model state。
- 明确输出：事件、`AgentLoopRunResult`、model 状态快照；文件快照来自宿主 checkpoint。
- 给直接依赖分类：契约/类型、纯算法、运行时能力、宿主模块装配；不靠目录名判断。
- 列出创建入口：`createAgentSession`、`SubAgentSession`、`createLocalGateway`、sidecar default factory、`SopAgentLoop`，另核对 tests 和导出面。
- 完成标准：每个状态有明确 owner，每条构造路径知道提供什么；没有未解释的第二套状态。

本文已确认本次迁移涉及的主要状态 owner 与全部生产创建入口；进一步算法状态转移审计属于 C2/C3。

### C1：sidecar 唯一执行路径（已实现）

| 切片 | 实际删除或收口 | 责任模块 |
| --- | --- | --- |
| 入口统一 | 删除 Gateway 和 createAgentSession 的宿主直跑分支；默认 stdio，拒绝 native | transport/AgentLoopDeploymentProfile、createAgentSession |
| 显式装配 | 删除 capabilities → sidecarModules/ledger 的兼容推导，以及 createSidecarHostModulePorts | AgentSessionRuntimeBundle、hostModelServices、SidecarTransportContext |
| 子代理与 SOP | 删除 SubAgentSession/SopAgentLoop 直接构造内核及 SOP native capabilities 包装 | 继承父工厂；SubagentSessionHost；SOP 装饰宿主模块 |
| 文件状态 | 删除 AgentLoop 内部文件容器和 `snapshotFileState`；保留文件工具使用的 `seedReadState` helper | HostToolCheckpoint、文件工具、宿主 runner |
| 兼容删除 | 删除双形态构造器、fromDependencies、nativeAgentTurnCapabilitiesAdapter.ts | 内核只接收 AgentTurnCapabilities；测试显式 fixture |

`NativeSubagentContinuationHost` 改为 `SubagentSessionHost`，one-shot/provider 工厂使用职责名称。
历史 `pilotdeck-native` provider 标识保留读取兼容并映射至 `pilotdeck-sidecar`；恢复仍由宿主保存的
descriptor 决定身份和模型。开发源码入口使用 tsx loader，编译入口使用 sidecar.js。

测试中的直接内核实例仅用于预算、恢复、压缩、事件等内核单测；`__agentLoopFactory` 保留为明确测试入口。
原 native/sidecar 场景改为 stdio/loopback sidecar 行为断言，独立 SOP 节点同时覆盖默认 stdio 和 TCP。
实际握手断言覆盖主会话、one-shot 子代理、后台子代理、可续接冷恢复与独立 SOP 节点。
原 B0 differential 脚本保留七个场景并转换为 sidecar 行为断言，运行不再依赖临时 B0 checkout。

### C2：无状态辅助逻辑与重复分支

审查 `createModelRequestFailedStatus`、`modelFailureAction` 等状态构造函数，以及已存在的
`modelRequestAssembly`、`projectToolResults`、`ensureToolResultPairing`、`outputTokenRetry` 等 helper。
优先复用已有逻辑、删除重复计算和分支；必要的职责归位单独标记为结构简化。

错误分类会决定 stop reason，不能当成纯文案一起修改；保持事件字段与顺序。仅把几百行 helper
搬到另一文件不算净瘦身，也不以统一工具类收集不相关逻辑。

### C3：循环状态机局部简化

完成 C0/C1 后，一次只选择模型请求、工具结果、预算、重试/恢复中的一个流程。
先给出原状态转移和针对性回归，再消除重复路径。保持 retry step boundary、取消响应、
唯一终态、消息/工具结果配对以及压缩持久化失败语义。

不在一个切片里同时重写 Loop、改变 Context 算法、替换 ToolScheduler 和迁移 Session 状态。

### C4：宿主与其他模块（后续）

core 边界稳定后，再评估 Gateway/Registry、SDK 与渠道 adapter。
之前的 browser-use 参数透传、废弃别名、静态未使用导出仍是候选，但不自动执行。
任何 `legacy`、`compat`、`deprecated` 或“只找到测试引用”的代码，都须核对兼容和动态调用后才能删除。

## 6. 每个切片怎样证明有效

提交说明至少包含以下四项，数量按真实改动记录，不预设降幅：

1. **前后路径**：哪个生产调用链更短，或者哪份重复实现被删除。
2. **规模变化**：生产代码净增删、文件数变化；测试和文档单独计数。重命名/搬迁不计作净删收益。
3. **职责变化**：哪个模块负责决策、哪个对象负责状态与 dispose；是否新增或消除了 owner。
4. **行为证据**：执行过的针对性测试及结果；未运行的部署验证明确列出。

验证随改动范围扩大：

| 改动 | 最小行为验证 |
| --- | --- |
| 参数与纯转换函数 | 现有输入/输出测试、调用点编译检查 |
| 装配与资源管理 | 对应 Bundle/Registry 测试；涉及 reload/dispose 时覆盖旧 generation 活跃与失败清理 |
| Gateway turn 协调 | 对应 coordinator、取消与终态测试；改到 wire 时才扩到协议消费者 |
| Loop 状态展示 | `tests/agent/loop/agent-status-projection.spec.ts` 与涉及的错误路径 |
| Loop 重试/预算/恢复 | 对应 retry、context-cap、max-budget、stream recovery、steer 测试；按实际改动选择 |
| sidecar 执行语义 | 保留原场景并断言 stdio/TCP 握手、模型/工具调用、取消、未知结果和去重；本地测试不等于线上部署验收 |

这些保持条件与改动范围对应，不要求每次普通辅助函数整理都跑完整 parity 或真实模型评测。

## 7. 与已有 docs 的关系

- Pi harness 与 PilotDeck 模块边界对比：原固定版本对比文档已移除；当前模块边界以[模块、实体与 SDK 接入契约](module-entity-contract.zh.md)和[扩展、输入与会话恢复契约](extension-session-contract.zh.md)为准。

- [AgentLoop 模块化总览](../agent-loop-modular-index.zh.md)：架构与相关文档入口。
- [模块化 TRD](module-entity-contract.zh.md)：能力边界与宿主所有权约束。
- [04 模块化路线历史](module-responsibilities-review.zh.md)：既有模块化决策与切片历史。
- [05 执行 Roadmap](agent-runtime-migration.zh.md)：已有组合与部署路线；包含旧日期/分支基线，
  实施时以目标源码复核，不将其所有未完成项自动加入瘦身范围。

本文补充的是非 UI 代码维护成本的减法计划，不替代已有协议或扩充模块化交付目标。
当前已完成 C1 的入口、装配、文件状态与兼容删除。C2/C3 的进一步算法与策略简化仍是后续工作。
本次不迁移宿主模型、工具、权限或持久化服务进 sidecar，也不扩展 Gateway/SDK 的外部消息协议。

## 8. 本次验证记录（2026-10-10）

| 验证 | 实际结果 |
| --- | --- |
| TypeScript 编译 | `env -u NODE_OPTIONS node node_modules/typescript/bin/tsc --pretty false` 通过 |
| 内核与宿主初始回归 | 356 个场景覆盖预算、恢复、压缩、steer、事件、transport、Session、子代理和 SOP；初始唯一失败为测试依赖链接冲突，已修复环境并定向复测 |
| 最终受影响回归 | 142/142 通过：sidecar client、checkpoint、端口、子代理、部署 profile、Gateway transport、SOP 独立节点及未知实现 |
| 最终集成回归 | 111/111 通过：SDK agents/seedReadState、文件历史与产物、压缩恢复、Gateway 权限与子代理 |
| 工厂收口复测 | 14/14 通过：Session 工厂、可续接子代理冷恢复及宿主操作账本 |
| 原 B0 场景迁移 | 7/7 sidecar 行为断言通过，包含握手、工具 roundtrip、steer、取消、预取消、max turns、模型错误 |
| 生产调用链检查 | `src/` 中仅 sidecar default factory `new AgentLoop(...)`；native adapter、fromDependencies 与 capabilities 投影无生产引用；`git diff --check` 通过 |

真实 transport 证据来自本地子进程和 loopback TCP 服务，不是线上部署验收。主会话、one-shot、后台与
可续接子代理冷恢复、SOP 独立节点均有握手与 stream acceptance 断言；缺失 sidecar、取消、超时、连接关闭、
result_unknown、重复执行防护、跨轮编辑、授权追加、快照隔离及持久化失败后的文件状态均有回归覆盖。

额外尝试的 `external-sidecar-sop-session-e2e` 三个正式审批场景缺少必需的 `STAFFDECK_SOP_ROOT`
（锁定 StaffDeck checkout），无法执行。本轮未运行完整 npm build 的 SDK/memory prebuild 链或线上部署；
已完成目标仓库 TypeScript 编译及上述受影响测试。复用本机已有依赖，不把依赖安装变更混入实现。
