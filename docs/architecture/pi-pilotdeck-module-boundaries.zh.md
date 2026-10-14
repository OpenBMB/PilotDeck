# Pi harness 与 PilotDeck：非 UI 模块边界对比

核对日期：2026-10-09。状态：源码与官方文档静态对比，未执行运行测试。

## 1. 比较对象与结论

本文将 pi harness 指向 Mario Zechner 发起的 Pi 项目。原 `badlogic/pi-mono` 当前重定向到
`earendil-works/pi`；本次读取提交 `f1b2e77f5b13b2a199b1052cb79c235451afe7d7`，agent 包版本 1.1.0。
这是本次拉取的 HEAD，不宣称为最新稳定发布。PilotDeck 基线为 `462cc315b`，工作分支为
`standalone_alpha1_clean_1009`。排除 UI/TUI 实现比较。

**Pi 默认 coding-agent 的主要边界是：产品 Session/Harness → 通用 Agent runtime → 模型 API。**
**PilotDeck 的主要边界是：宿主 Session/Gateway → AgentLoop → 多个显式能力 Port，并可跨进程运行。**

Pi 值得借鉴的是把产品策略留在循环外；PilotDeck 值得保留的是宿主状态所有权和明确的可替换能力契约。
不建议把 PilotDeck 改成 Pi 的包结构，或为了减少 Loop 行数把全部策略堆进 AgentSession。

## 2. Pi 实际有两条 harness 路线

| 路线 | 已核实组成 | 本次如何使用 |
| --- | --- | --- |
| 默认 coding-agent | `main.ts` → `agent-session-services.ts` → `sdk.ts:createAgentSession` → `AgentSession` + `Agent` + `SessionManager` | 本次 core 瘦身的主要参照 |
| 实验性 durable harness | `pi-durable` 的 Harness、Conversation、Entry、Document、Task、Registry；基于 pi-ai 与 chord | 作为持久状态所有权对照，不纳入本轮迁移 |

`pi-durable` README 明确标记 Experimental。coding-agent 的 `src/experimental` 中确有 durable/services
接入代码，但不能将其描述为默认 CLI 已全面迁移 durable。Chord 提供 service、replicated state、facet 与
生命周期组合基础；它不是默认 agent-loop 执行函数所依赖的通用插件总线。

## 3. 模块映射与边界差异

| 职责 | Pi 默认路径 | PilotDeck | 边界判断 |
| --- | --- | --- | --- |
| 模型 API | `packages/ai`：模型/消息协议、Provider、stream | `src/model`；另有 `src/router` | 二者均隔离模型接入，Pi 当前也有外层 virtual-model routing，不能说完全无路由 |
| 通用执行循环 | `packages/agent/src/agent-loop.ts` | `src/agent/loop/AgentLoop.ts` | Pi 循环主要处理请求、工具、消息与继续/终止；PilotDeck 包含更多预算和恢复策略 |
| 活跃 Agent 状态 | `packages/agent/src/agent.ts`：内存状态、steer/follow-up 队列、abort、事件订阅 | `AgentSession`、`AgentTurnInbox`、`SteerMailbox`、scope/handle | Pi 的 Agent 不等同于 PilotDeck 的 AgentLoop，一对一按类名比较会遗漏状态 |
| 产品运行协调 | coding-agent `core/agent-session.ts` | `TurnRunner`、`AgentSession`、CLI Bundle，加上 Loop 中一部分逻辑 | Pi 的 session 层承载更多策略；PilotDeck 的策略跨多层分布 |
| 持久会话 | coding-agent `SessionManager`：会话树、记录、投影与恢复 | `src/session`：持久化、transcript、projection、恢复 | 都在底层循环外；数据模型不同，不可直接替换 |
| 上下文/压缩 | coding-agent `compaction/` 与 Session；通过 request/next-turn 回调接入循环 | `src/context` 提供能力，Loop 决定并协调多种准备、预算、恢复、压缩流程 | PilotDeck 已拆算法，下一步要核对策略与执行边界，不能重复造 Context 框架 |
| 重试 | coding-agent Session 做 agent-level retry；Provider retry 另有配置 | model/router 与 Loop 内存在不同层次重试 | 先分清请求重试、流中断恢复、压缩后重试、工具参数恢复，再谈统一 |
| 工具 | `AgentTool.execute` 注入；循环做校验、顺序/并行执行与结果处理；具体 read/bash 等在 coding-agent | ToolPort/授权 Port、registry、scheduler、runtime、builtin 工具 | PilotDeck 工具执行层更独立；不应为了模仿 Pi 把调度重新内联进 Loop |
| 权限 | 默认无内置 OS 资源权限系统；可用 before-tool 扩展阻断，隔离由外部环境/扩展提供 | `permission` 与 sandbox/execution provider 为显式能力 | Pi extension hook 不等于 PilotDeck 权限裁决和执行隔离，不能按“Pi 没有”删掉 |
| Skills/插件/MCP | coding-agent 资源加载与 Extensions；当前 MCP 已是默认加载的 built-in extension 之一 | `extension`、`mcp`，经 session/项目装配接入 | 两边都在循环外；不要沿用“Pi 不支持 MCP”的旧印象 |
| 子 Agent/Plan/SOP | 默认产品不内置 subagent/plan-mode 主流程；可通过包和扩展增加；durable 另有子任务机制 | subagent、plan/goal、SOP 有原生宿主和循环接入 | 产品能力差异，不是重复代码证据 |
| 远程与部署 | 默认 SDK/RPC；另有实验性服务体系 | Gateway、Module Protocol、stdio/TCP sidecar、operation ledger/replay | 用户侧 RPC 与跨进程执行能力协议不是同一种边界 |

## 4. 从“设置”看策略在哪里生效

Pi 通过 agent-directory 的 `settings.json` 和项目 `.pi/settings.json` 组织配置，Provider/认证和 MCP
分别还有 `models.json`、`auth.json`、`mcp.json`。项目覆盖用户设置，资源列表组合；具体字段另有规则。
读取和解析配置属于 coding-agent 产品层，底层循环接收运行参数与回调，不自行读这些文件。

| 设置/扩展点 | Pi 的落点 | PilotDeck 对应边界 |
| --- | --- | --- |
| `defaultProvider/defaultModel/defaultThinkingLevel` | SettingsManager → SDK/model runtime → Agent 参数 | pilot 配置 → ProjectModel/Router runtime → 模型 capability |
| `compaction.*` | Session 与 compaction 模块 | Context 配置/能力 + Loop 触发协调 |
| `retry.*` 与 `retry.provider.*` | 明确区分 agent-level 与 provider-level retry | model/router/Loop 的各类重试应逐项归属，避免多层重试相乘 |
| `defaultTools`、skills、extensions | 资源选择与工具装配 | extension/tool/MCP 的宿主组合 |
| `prepareRequest` | 调用前可更新 context/model/thinking | 模型 prepare/materialize、Context preparation 的现有能力 |
| `prepareNextTurn` | 下一模型轮前刷新上下文；Session 接入压缩 | Loop 的继续边界与 Context/宿主回调 |
| `finishTurn` | 返回 continue/end；Session 可衔接扩展决策 | Loop continuation/停止策略；需保持 PilotDeck 自己的终态语义 |
| `beforeToolCall/afterToolCall` | 工具阻断、结果覆盖等策略 | tool authorization、permission、result observer、lifecycle |

不要照抄 Pi 的默认数值。设置名称不是模块边界：配置由谁读、运行中由谁决策、状态由谁保存才是边界。
Pi 的 turn 通常指一次模型响应及其工具调用，PilotDeck 一次用户 turn 内可有多次模型 step；映射回调时不能只按名字。

## 5. 对 PilotDeck core 瘦身的具体影响

### 5.1 保留在 core

- 模型—工具循环控制、消息演进、工具调用和结果的对应关系。
- 消费模型流并形成 canonical assistant 消息；推进继续/停止与单次执行结果。
- 在明确边界调用能力/策略，处理取消和失败；对事件顺序与唯一终态负责。

Pi 本身也在底层保留工具校验/调度和消息处理，因此“小 core”并不等于无状态转发壳。

### 5.2 优先审查能否离开 core 的知识

1. **native 装配知识**：双形态构造输入与 `fromDependencies`，沿用瘦身计划 C1；先核对兼容面。
2. **产品模式与工具知识**：当前 Loop 直接知道 ask-mode 描述、内置 agent tool schema 等。先追踪是否能由
   现有宿主工具目录/授权能力提供最终视图，避免模型看见的目录与实际可执行目录不同步。
3. **面向用户的状态构造**：保留 core 的结构化事实，把重复错误文案/状态映射收口；不改变现有事件协议。
4. **预算与恢复策略**：在保留 step/终态执行控制的前提下，检查哪些决策可以由现有 Context/预算接口承接；
   跨 attempt、step、turn 的 token cap 与校准状态必须先画清，不能直接搬走 Map。

前三项分别是构造边界、产品知识、展示映射，复杂度通常比整体重写 retry/compaction 状态机更可控。
这只是候选顺序，每项仍需调用点与行为验证，不代表已批准删除能力。

### 5.3 不照搬的部分

- 不把所有复杂度迁到 `AgentSession`：Pi 本次快照 `agent-loop.ts` 为 949 行，`agent.ts` 为 613 行，
  `agent-session.ts` 为 4,398 行，`session-manager.ts` 为 2,013 行；PilotDeck Loop 为 4,098 行。
  都是含注释/空行的物理行，职责不等价，不能相除得出可删比例。
- 不用通用 event bus 或任意 hook 替代已有 typed Port；先利用已有扩展缝隙，再决定是否需要新增。
- 不删除 Session durable 写入确认、压缩原子性、steer 应用确认或 sidecar 的 result_unknown 处理。
- 不为借鉴 durable 把宿主 Session 数据层搬进 core。Pi durable 自身也是将持久语义放到独立 harness。

## 6. 与当前实施计划衔接

[Core 瘦身计划](core-slimming-plan.zh.md) 的 C0/C1 继续有效。此次比较补充两项 C0 审计：

1. 将 Loop 每个依赖标成“循环机制 / 可替换策略 / 产品知识 / 宿主状态”，并记录真实调用点。
2. 按 attempt → 模型 step → 用户 turn → session 列出策略状态生命周期，避免将 Pi 的 turn 与 PilotDeck turn 混用。

C1 后先选择一种产品知识或纯状态映射清理；预算/恢复放在生命周期审计完成之后。不新增全套 Harness 框架。

## 7. 固定版本证据

以下链接均固定到本次 Pi 提交，不受 main 后续变化影响：

- [仓库定位、包列表与权限说明](https://github.com/earendil-works/pi/blob/f1b2e77f5b13b2a199b1052cb79c235451afe7d7/README.md)
- [agent-loop 源码](https://github.com/earendil-works/pi/blob/f1b2e77f5b13b2a199b1052cb79c235451afe7d7/packages/agent/src/agent-loop.ts)
- [AgentLoopConfig 与工具接口](https://github.com/earendil-works/pi/blob/f1b2e77f5b13b2a199b1052cb79c235451afe7d7/packages/agent/src/types.ts)
- [默认 SDK 装配](https://github.com/earendil-works/pi/blob/f1b2e77f5b13b2a199b1052cb79c235451afe7d7/packages/coding-agent/src/core/sdk.ts)
- [产品 AgentSession](https://github.com/earendil-works/pi/blob/f1b2e77f5b13b2a199b1052cb79c235451afe7d7/packages/coding-agent/src/core/agent-session.ts)
- [设置参考](https://github.com/earendil-works/pi/blob/f1b2e77f5b13b2a199b1052cb79c235451afe7d7/packages/coding-agent/docs/settings.md)
- [MCP 接入](https://github.com/earendil-works/pi/blob/f1b2e77f5b13b2a199b1052cb79c235451afe7d7/packages/coding-agent/docs/mcp.md)
- [扩展与生命周期](https://github.com/earendil-works/pi/blob/f1b2e77f5b13b2a199b1052cb79c235451afe7d7/packages/coding-agent/docs/extensions.md)
- [实验性 durable harness](https://github.com/earendil-works/pi/blob/f1b2e77f5b13b2a199b1052cb79c235451afe7d7/packages/durable/README.md)
- [Chord 应用组合运行时](https://github.com/earendil-works/pi/blob/f1b2e77f5b13b2a199b1052cb79c235451afe7d7/packages/chord/README.md)

PilotDeck 证据入口：`src/composition/contracts.ts`、`src/agent/loop/AgentLoop.ts`、
`AgentTurnCapabilities.ts`、`AgentLoopRuntimeFactory.ts`、`src/agent/turn/TurnRunner.ts`、
`src/session/` 与 [模块化 TRD](../trd/03-agent-loop-modular.zh.md)。
