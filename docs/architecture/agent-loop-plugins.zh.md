# AgentLoop：极简默认与策略插件

AgentLoop 保留模型/工具迭代、消息提交、工具结果配对、取消、用量与终态。恢复和自动压缩由可选内置策略接入；用户可从插件目录安装 ESM 阶段插件。模型、工具、权限、Session 和持久化仍通过现有宿主能力端口工作。

阶段处理器的统一身份、排序、执行策略、运行时查询与观测遵循 [生命周期 unit 统一协议](lifecycle-units.zh.md)。Loop 清单覆盖已注册的插件处理器、Steer 内部 units 和固定提交操作；宿主启动、输入与最终提交链通过独立的 TurnRunner/AgentSession 入口查询，不合并到 Loop 清单。工具内部等行为仍需逐步接入。本文继续规定外部插件 API v2 的安装与使用。

目标状态所有权与消息修改规范见 [Agent Runtime 架构契约](agent-runtime-contract.zh.md)，接入次序见[迁移方案](agent-runtime-migration.zh.md)。插件继续使用 API v2 effects；ContextStore、逐操作收据及 runtime observation 已按 runtime 契约接入，具体覆盖和限制以实施证据为准。插件仍只提交候选，不直接写入权威状态或承担宿主持久化。

## 默认行为与迁移

未配置 `agentLoop` 时采用 `minimal`：没有自动压缩、空输出重试、流中断恢复、自动续写、大文件修复、工具失败熔断或 token 校准。模型失败、不完整流及修复过的截断工具调用直接停止，不执行不完整调用。普通工具错误仍作为工具结果交回模型。

steer、权限检查、取消、显式 maxTurns、模型参数及宿主预算限制继续有效。已有会话不自动启用旧策略，历史消息格式不变。SOP 节点及 SDK 显式指定的结构化输出由宿主装配 structured-output 策略，保持业务完成契约。

需要原有增强行为，在已有全局或项目 `pilotdeck.yaml` 中设置：

```yaml
agentLoop:
  preset: legacy
```

`legacy` 是以下内置策略的有序组合，使用同一执行内核：

- `pilotdeck.response-integrity`：流中断和未知结束原因恢复。
- `pilotdeck.output-recovery`：空输出、截断输出的额度调整与续写。
- `pilotdeck.model-recovery`：模型错误、JSON/图片/思考内容兼容及反应式上下文恢复。
- `pilotdeck.large-file-repair`：大文件写入修复。
- `pilotdeck.tool-recovery`：重复参数失败的宽限及熔断。
- `pilotdeck.auto-compact`：请求前及路由后的自动压缩。
- `pilotdeck.model-calibration`：使用实际请求用量校准估算。
- `pilotdeck.structured-output`：配置 `stopOnStructuredOutput` 时提前结束。

也可以只启用需要的策略：

```yaml
agentLoop:
  preset: minimal
  plugins:
    - id: pilotdeck.auto-compact
    - id: pilotdeck.response-integrity
```

预设先展开，显式插件随后执行；重复 ID 是配置错误。恢复插件的历史重试计数与 maxTurns 的原有含义保持一致，用户插件申请继续受到显式 maxTurns 限制。

## 安装用户插件

将仓库 `examples/agent-loop-plugin` 目录复制到项目 `.pilotdeck/plugins/example-loop-context`，或全局 `~/.pilotdeck/plugins/example-loop-context`。自定义 `PILOT_HOME` 时使用对应全局目录。项目插件优先于全局同名插件。安装不会自动启用。

```yaml
agentLoop:
  preset: minimal
  plugins:
    - id: example-loop-context
      options:
        text: 请在结束前说明实际运行的检查。
```

插件必须提供 `plugin.json`，包含 `name`、`version` 和 `agentLoop: { apiVersion: 2, entry: "./agent-loop.mjs" }`。入口默认导出 `{ id, apiVersion: 2, create }`；ID 与 manifest 名称一致。提供编译好的 ESM，运行时不需要 TypeScript loader。类型可从 `pilotdeck/agent-loop` 导入。

插件在 sidecar 内执行，与 Loop 同进程。stdio 使用本地插件目录。TCP sidecar 需要预先安装相同名称、版本的插件；宿主发送身份及配置，不发送插件源码或宿主绝对入口路径。v2 不兼容 v1；manifest、ESM 导出和 sidecar 的 `agentLoopPlugins: 2` 必须一致，版本不匹配在模型执行前报错。

更改配置影响后续装配的执行；替换插件代码后重启对应 sidecar。首版不支持运行中热替换。现有用户 hook 配置及宿主 `AgentLoopExtension` 输入绑定机制继续使用，不与此 ESM 契约混用。

## 阶段、效果与状态

阶段依次为 `beforeRequest`、`instructionsLoaded`、`requestBuilt`、`requestRouted`、`beforeModel`、`afterModel`、`afterInvocation`、`requestConsumed`、`beforeMessageCommit`、`beforeTools`、`afterMessageCommit`，随后进入工具提交阶段或 `beforeStop` / `beforeComplete`。模型错误进入 `modelError`。实际路由、模型结果及执行请求身份随快照提供。`beforeTools` 在 assistant 工具调用消息提交前运行。

同阶段按启用顺序稳定排序，并应用 `order[stage].before/after` 约束；缺失可选目标忽略，循环依赖在初始化失败。处理器接收深冻结快照，返回 `effects` 及可选 `decision`，也可使用异步生成器逐个 yield effect。内置和安装插件使用同一解释器：

- `appendContext` / `replaceContext`：改变模型工作上下文，不改写持久化历史；必须保持工具配对。请求转换使用 request，工具提交前仅允许 toolResults/status/event。
- `commitMessage`：等待保存成功，再更新权威历史并发送 assistant 提交通知；失败不发送提交事件。
- `request`：仅在 requestBuilt/requestRouted 改请求；路由后不能改变 provider/model。
- `toolResults`：仅在 beforeToolCommit 转换结果，必须保留调用身份、数量和顺序。
- `compact` / `compactResult`：在 beforeRequest/requestRouted/modelError 提交压缩边界，等待保存成功后替换上下文。
- `status` / `event`：状态与非终态通知；不能伪造终态及消息/工具提交事件。
- 决策为 `proceed`、`retry` 或 `stop`；首个 retry/stop 结束该阶段控制链。afterMessageCommit 仅允许 status/event 和 proceed；beforeModel/afterModel/requestConsumed 不允许控制跳转。

已执行工具的结果必须先保存，之后才应用 beforeToolCommit 返回的停止或重试；该阶段控制异常也先保存原结果。持久化失败继续作为执行失败传播，不按观察错误吞掉。

每次运行独立调用 `create({ options, signal, state, services })`。services 提供预算、模型元数据、请求准备及压缩/恢复计算能力，不提供持久化回调。`snapshot()` 返回 `{ version, value }`，由宿主保存并传给下一次执行。模型策略状态通过 `pluginState` 传递，独立 modelState 传输字段已移除；旧易失状态升级后重新建立基线。attempt/run 覆盖不进入会话快照。

外部策略可显式启用 `pilotdeck.model-state`，获得 `services.modelPolicy` 的预算读取、校准和限额调整方法；状态由该服务统一拥有并快照，插件不持有状态 Map。legacy 自动装配此服务，默认 minimal 不创建它。每次 run 重新装配服务，只恢复会话快照，取消后的旧计算不能修改下一次 run 的状态。

`create`、控制 hook 和 observe 支持取消；迟到效果不提交。每个事件的 observe 总等待上限为 1 秒，finish/dispose 共享 1 秒清理窗口并按逆序最多调用一次，超时只记录诊断。取消和消费者提前关闭都会补齐已提交调用的结果；已执行结果优先保存。工具结果转换不能更改权限及 lifecycle 阻断决定。

装配入口为 `plugins/createLoopComposition.ts` 和 `plugins/assembly.ts`；Loop 与通用调度器不包含具体插件 ID。生命周期及 plan 模式由 `builtin/hostAdapters.ts` 连接宿主。部分恢复算法仍保留内部计算生成器，由 `policyHook` 转为公开 v2 effects；它们不再直接访问持久化或修改内核消息窗口。

## 验证入口

类型检查：`env -u NODE_OPTIONS pnpm exec tsc --noEmit`。

针对性测试包括 `tests/agent/loop/loop-plugins.spec.ts`、既有恢复/上下文契约及 `tests/agent/modules/loop-plugin-transport.spec.ts`。transport 测试实际启动 stdio 子进程和 TCP loopback，覆盖 minimal/legacy、安装插件及跨执行状态。它们不证明真实模型或线上部署表现。

2026-10-11 本地验证：TypeScript 检查通过；按当前源码清单运行 Loop、sidecar、插件扩展、SOP、Gateway 部署装配、Session 配置及配置加载测试，共 377 项通过，0 失败、0 跳过。使用源码清单避免 `dist` 中已删除测试的残留产物。未进行真实模型调用或线上部署验收。

2026-10-12 v2 验证：Loop、插件、端口及扩展装配 224 项通过；sidecar、Gateway 和 SOP 173 项通过。补充限制重试次数后，相关插件与恢复契约 62 项复测通过。TypeScript 类型检查通过。以上为本地确定性和子进程/loopback 集成验证，未调用真实模型、未部署。

最终边界补充验证：插件、提交/取消阶段及恢复契约 81 项通过；模型状态与 sidecar 状态传递 21 项通过。这些复测与前述测试有重叠，不累加为独立用例总数。

扩展贡献、私有状态恢复及资源装配的目标补充见[扩展、输入与会话恢复契约](extension-session-contract.zh.md)。该文不改变现有 API v2，也不表示统一外部扩展入口已经实现。

## 兼容与生效合同补充（目标）

公开兼容面、两个后续 minor release 的废弃窗口、旧快照迁移与冻结插件验收，统一遵循[模块合同](module-entity-contract.zh.md#插件兼容与生效回执)。该政策不追认历史 API v1/v2 兼容。安装/启用不等于运行中生效；管理界面与 SDK 后续应返回立即生效、延后生效、重启要求及失败原因。现有 Loop 配置后续装配生效、代码替换重启 sidecar 的规则继续有效，不新增热替换承诺。生效回执与兼容验证尚待实现，不能沿用上方历史测试结论作为证明。
