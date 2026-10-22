# C 全模块协议审查

基线：`c2ce6d275164bc1224d0b53df6acb64ddaf0f1c3`，工作树 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。本报告是只读审查；只写本文件，保留既有 `pnpm-lock.yaml` dirty，不修改生产代码、旧测试、依赖、shared dist/node_modules，不调用 provider、提交或推送。

## 结论先行

当前 checkout **不能证明有一份可追溯的 canonical “46 模块”清单，也不能据此证明 46 项全部符合协议**。仓库中可定位的是三种不同口径：

1. `docs/architecture/module-responsibilities-review.zh.md:8-31` 的职责基线（约 22 个代码职责入口）；
2. 旧 runtime 审查中的 `M01–M21` 及 `a/b/c` 检查点（`docs/architecture/runtime-review-20261016/*/coverage.md`，共 63 个单元/126 个检查点）；
3. 当前生产中少量实际 `ModuleAssemblyRecord`（例如 `M04/M12/M18/M19/M21.*`，以及未采用 M 编号的 execution/transport/hook/trace 记录）。

对当前分支和可见 git 历史执行了精确搜索：没有找到包含“原46模块”、46 个 canonical ID、46 项模块 manifest 或对应架构图的权威文件/提交。运行证据中出现的“原46→70”是历史运行条目数（例如 `docs/architecture/runtime-review-20261016/B/evidence.md:1585-1612`），不是模块清单。因而本轮不把 7 slots、M01–21、63 单元、目录数或运行事件数冒充 46。

## 可交给 A–E 的实际身份映射

下表是当前代码可核实的入口/装配身份，**不是 46 的替代计数**。它用于各组把真实 producer、owner 和缺证挂到正确路径；没有明确 `ModuleAssemblyRecord` 的行标为“实际边界，manifest 缺证”。

| 交接组 | 实际身份/职责 | 当前入口与装配证据 | 当前状态 |
| --- | --- | --- | --- |
| A | session transcript / metadata | `src/agent/session/AgentSessionRuntimeBundle.ts:458-495`：`M04` `session:transcript`、`M18` `session:metadata`；Transcript 是事实 owner，metadata 是 projection | 有 record；observation 明确 `tracking=incomplete`（466-467）；A 负责实体事实与文件/恢复问题 |
| A | file history / handle / session storage | `src/session/**`、`src/agent/scope/AgentHandle.ts`、`src/session/filesystem/FileHistoryStore.ts` | 实际边界；未见本轮完整 manifest/entity producer→sink→query 记录，交 A 子项，公共查询归 E |
| B | AgentLoop / Context / Turn / Subagent / Task / Goal / PlanTodo / Workflow / SOP / Cron / AlwaysOn / Lifecycle | `src/agent/**`、`src/context/**`、`src/turn/**`、`src/task/**`、`src/goal/**`、`src/plan-todo/**`、`src/workflow/**`、`src/sop/**`、`src/cron/**`、`src/always-on/**`、`src/lifecycle/**`；B 报告列出真实 Port/runtime 入口 | 多数没有当前 `ModuleAssemblyRecord`；manifest/entity 链缺证由 B/E 交接。B 已登记 B-MPA-WORKFLOW-01/02、SUBAGENT-01、PLANTODO-01、CRON-01/02/03、ALWAYSON-01、ENTITY-01 |
| C | Model runtime/provider invocation | `src/cli/ProjectModelRuntimeBundle.ts:252-330`；`M12` provider/runtime records、`ModelInvocationProviderRegistry`、`RouterModelInvocationPort` | record 存在但 `contractVersion`/port version 为 `unversioned`（254-257）；observation 是 `tracking=incomplete`，明确未声明 provider capabilities/security/invocation sink（271-272） |
| C | Router usage/budget/accounting | `src/router/RouterRuntime.ts`；`src/router/provider/RouterModelInvocationPort.ts:7-68`；`src/router/usage/RouterUsageObserver.ts:19-100`；`src/model/protocol/accounting.ts:4-43` | 实际 owner 可定位：Router 拥有 attempt 语义，observer 拥有 cache/stats/persistence；model settlement Port 是原 host receipt owner。完整统一实体查询链仍缺证 |
| C | canonical model protocol/domain types | `src/model/protocol/canonical.ts:7-234`、`accounting.ts:4-46`、`errors.ts:1-70`、`src/agent/modules/protocol.ts`、`docs/pilotdeck-module-protocol-v2.schema.json` | 类型来源明确；不能由类型存在推 production manifest、wire 全链或每 provider 兼容 |
| D | Tool / Permission / Interaction | `src/tool/**`、`src/permission/**`、`src/interaction/**`、`src/agent/modules/capability/**`、`permission/**`、`interaction/**` | D 报告按真实 Port 审查，不以九领域或 M 数凑模块；公共实体 query/manifest 由 E 交接 |
| D | SessionExecution / Sandbox / ExecutionWorld | `src/sandbox/SessionExecutionProvider.ts`、`src/sandbox/SessionExecutionModule.ts`、`src/cli/ProjectRuntimeResourcesBundle.ts:542-563` | 有 `session-execution-provider` 与 `session-execution-lease` records；仍是领域 record，不是原 46 身份证明；Linux/nsjail/Windows 按 README 暂缓或缺证 |
| D | MCP / LSP / Network / external KM | `src/mcp/**`、`src/lsp/**`、`src/network/**`、外部 KM binding/domain ports | D 已登记实际 owner/Port；外部 KM 不等于 PilotDeck manifest，安装 wheel/旧 sidecar 不扩大本仓证据 |
| E | RuntimeObservation / RuntimeEntityStore / shared query | `src/agent/runtime/observation/**`、`src/composition/entityQuery.ts:8-79`、`src/cli/createLocalGateway.ts:2363-2428` | `M19` `gateway:entity-store` 是 bounded memory projection；`entityQuery` 要求 project/session/actor 授权、分页 cursor、scope 校验；未接入的领域实体查询为空不代表实体不存在 |
| E | Gateway / run registry / SDK | `src/cli/createLocalGateway.ts:2396-2428` (`M21.c:registry`, `M21.b` gateway client)；`packages/sdk/src/module-assembly.ts:205-273` (`M21.c` transport/control/query/hosted) | SDK records 的 observation 明确 `tracking=incomplete`，查询为 selected object/无 global registry；SDK/hosted records 不能代替所有公开模块 manifest |
| E | transport / sidecar deployment | `src/agent/modules/transport/AgentLoopDeploymentProfile.ts:110-137` (`agent-loop-deployment`)；`agentLoopSidecarServer/Client` moduleId handshake | 有单独 deployment record；observer 可选，records 明确不证明 peer identity、durable replay 或 remote drain |
| E | hooks / channels / extension / web / ACP / A2A / frontend | `src/extension/**`、`src/adapters/**`、`src/gateway/**`、`src/web/**`、`ui/src/composition/**`、`packages/sdk/**` | 实际产品边界；未找到 canonical 46 ID 一一对应清单。E 负责公开装配和共享 query，不把目录/页面数当模块数 |

## C 主责条款矩阵

| 身份 | 入口/owner | manifest/version/dependencies | 状态/提交/unknown | producer→sink→query | 判定 |
| --- | --- | --- | --- | --- | --- |
| Model/provider invocation (`M12` 实际记录) | `ProjectModelRuntimeBundle` 选 factory/registry；`ModelInvocationProviderRegistry` 持 generation/leases；`RouterModelInvocationPort` 只是窄 adapter | `ProjectModelRuntimeBundle.ts:252-273` 将 contract、port version 写成 `unversioned`；factory 内部在 record 校验之外，provider capability/security 未声明 | `ModelInvocationSettlementPort` (`accounting.ts:39-43`) 是原 host settlement owner；`query` 返回 `settled/unknown`，不执行模型；Router adapter 没有 dispose borrowed runtime（`RouterModelInvocationPort.ts:51-54`） | `RouterUsageObserver.ts:35-99` 可把 attempt 观察映射为 `RuntimeObservation`，但缺 session/invocation/attempt/project 时写 `model.stats.mapping_gap` 且 `incomplete`；`entityQuery.ts:47-79` 只读 resolver source。未证每个 provider attempt 都进入同一 sink/query | **缺证**：record 存在不等于所有 provider、attempt、settlement、query 已闭合；unversioned 是明确 manifest 缺口 |
| Router usage/stats | RouterRuntime owns attempt semantics；observer owns stats/cache/persistence (`RouterUsageObserver.ts:14-25`) | `RouterUsageObserver` 可注入 sink/scope（27-33），但没有全局 module manifest；stats config/JSONL 版本不等同 Module Protocol contract | `observeRequest` 先写 TokenStatsCollector，再按 `disposed` 记录 entity；`dispose` flush stats/cache 后 flush observation（64-76）。entity mapping gap 保留 incomplete，不伪装 settlement | producer=`RuntimeObservation`; sink=`RuntimeObservationSink`; query 由 `EntitySourceResolver`/`createEntityQuery` 消费。当前代码未证明所有历史统计/跨进程 scope/watermark | **缺证**：局部链完整，端到端/跨重启不完整；不把 JSONL 或 observer 视为业务 receipt |
| Budget | `src/agent/modules/budget/hostModelBudgetPort.ts` → host accounting/runtime | 只有 Module Protocol 的 `budget` methods 和类型；未找到当前完整 manifest record/contract version | estimate/evaluate/query semantics 分开；预算 estimate 不生成 model settlement；provider count I/O 的边界依赖实现，不能概括“budget 零网络” | 未见 budget producer 接入统一 entity sink/query 的完整链；预算结果属于 query/decision，不应伪造成 model attempt receipt | **缺证**；不以类型/历史 green 关闭 |
| Canonical model errors | `src/model/protocol/errors.ts` canonical error type/parse helpers；provider adapters 映射 | `CanonicalModelError.protocol` 有四种 protocol，`retryable`、`retryAfterMs` 等字段；未见每个 adapter 与 wire schema 的全量一致性门禁 | error carries retryability/unknown details; stream interruption captures phase/active calls；具体 retry owner 在 Router/provider/Loop 分层，不能从 type 宣称全链一致 | errors 是 payload/diagnostic，不是实体 producer；未找到统一 error entity producer→sink→query 证明 | **缺证**：类型合同清楚，行为映射/兼容矩阵未全证 |

## 明确不符合或缺证的当前代码事实

### C-MPA-MANIFEST-01（P1，C owner；与 E-MPA-MANIFEST-01 合并）

`src/cli/ProjectModelRuntimeBundle.ts:252-273` 的 model records 把 `contract` 和 `provides[].version` 设为 `unversioned`，并在 observation gap 中明确 provider capabilities/security 与 invocation sink coverage 未声明；factory 内部也不在创建前 manifest 校验范围内（295-322）。这违反本轮要求的 manifest/版本/依赖/能力声明完整性，至少应判**不符合目标 manifest 合同**，而不是“有 record 即符合”。影响是实现替换、能力缺失和 provider generation 兼容性无法由装配器统一拒绝。修复 owner：ModelRuntime/ProjectModelRuntimeBundle（C），公共装配/query 收口由 E 复核。此项不重复 E 的共享 manifest 结论。

### C-MPA-ENTITY-01（P1，C producer；与 E-MPA-ENTITY-01 合并）

`RouterUsageObserver.ts:80-99` 只对 `observeRequest` 到达的 attempt 做 entity 记录；缺 `sessionId`、`invocationId`、`attemptId` 或 project scope 时记录 `model.stats.mapping_gap`，`durability=memory`、`completeness=incomplete`。`createEntityQuery` (`src/composition/entityQuery.ts:12-79`) 只能查询被 resolver 暴露的 RuntimeRecord source。当前代码没有证据证明每个 provider attempt、settlement receipt、retry attempt 都经过该 producer→shared sink→public query 链；也没有把缺失的 source 当作“无实体”。判定为**缺证**（若对“所有 model attempt 必须可查询”作现行要求，则为不符合）。影响是统计观察与业务结算不能互相代替，查询方无法据空结果确认没有调用。E 负责 shared sink/query，C 负责 producer/identity 映射，双方共同复验。

### C-MPA-UNVERSIONED-02（P2，C owner）

`ProjectModelRuntimeBundle.ts:254-257` 使用 `contractVersion: "unversioned"`、port version `"unversioned"`；`modelRecord` 还允许 caller-supplied factory 的 implementation identity undeclared（297-309）。这使 contract version、wire version、implementation identity 三者不能按合同分离校验。与 C-MPA-MANIFEST-01 同根，但保留为版本/身份子项供修复验收；不得重复计数为第二根因。

## 既有跨组问题的准确引用

- A：A-MPA-HANDLE-01、A-MPA-FILE-01/02/03、A-INT-RECOVERY-01 由 A 负责；C 只复核其 model/receipt 交接，不把 session/file 事实迁入 C。
- B：B-MPA-WORKFLOW-01/02、SUBAGENT-01、PLANTODO-01、CRON-01/02/03、ALWAYSON-01、ENTITY-01 由 B 负责；C 不把 B 的状态机或 producer 重新计数。
- D：Tool/Permission/Interaction/ExecutionWorld/MCP/LSP/Network/KM 由 D 负责；C 仅复核 model/budget/provider 调用边，D-INT-01 的父 turn 与 callId 区别不重复立项。
- E：E-MPA-MANIFEST-01、E-MPA-ENTITY-01 负责公共装配、RuntimeEntityStore、Gateway/SDK/query；C-MPA-MANIFEST-01 与 C-MPA-ENTITY-01 分别为 model producer 侧证据，合并重复根因后仅保留共同 ID。

## 证据边界与暂缓项

本轮没有调用真实 provider、没有运行部署、没有 Linux/nsjail、Windows、F1 树累计预算或旧 sidecar 验收，也没有把历史 green、stub、目录数量、类型存在或 `ModuleAssemblyRecord` 数量当作当前 46 项通过证据。`moduleAssembly.ts:29-67` 定义了较完整的目标 record shape，`validateModuleAssembly:99-195` 能校验字段、重复 owner、依赖版本/方法和环；但这只证明被传入的 records 会被校验，不能证明全部生产模块都提供了 records。`assembleModules:205-263` 负责已登记实例的 activate/ready/stop/drain/dispose/rollback，也不能补齐未登记领域。

因此本轮 C 交付的是：原 46 清单来源缺证的明确结论、当前实际装配身份到 A–E 的交接映射、C model/provider/router/budget/protocol 的可核实 owner 和 manifest/entity 缺口。整体结论保持“部分条款符合、专项缺陷已分别登记、46 项整体协议合规尚未证明”。
