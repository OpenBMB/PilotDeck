# 生命周期 unit 统一协议

状态：当前实现约定，覆盖 Loop 插件、Steer、固定提交及宿主 Turn 启动、输入与最终提交链。

[Agent Runtime 架构契约](agent-runtime-contract.zh.md)规定目标状态所有权、消息修改与日志追踪；[迁移方案](agent-runtime-migration.zh.md)列出分阶段实施和验收。runtime 契约已记录 ContextStore、逐操作收据及可协商观测的接入，实际范围见[实施证据](agent-runtime-evidence.zh.md)。本文的进程内 unit 订阅本身不证明跨进程覆盖或全模块迁移完成。

本文统一规定已注册行为的身份、调度、观察和接入要求。覆盖 Loop 内 API v2 插件阶段处理器、内部 Steer units、固定提交操作，以及宿主 Turn 启动、输入与最终提交链。描述清单和执行器使用同一份初始化后的注册结果；Loop 与宿主各自拥有类型化阶段和执行器。

**当前覆盖 Loop 已注册 units、三个固定提交操作及九个宿主 units。** Loop 调用、Steer delivery、产物、建议、模型调用、工具内部和 Gateway 交付仍需逐步接入。`host.lifecycle` 只代表 Loop 内宿主 hook 桥接处理器；宿主启动 unit 内的 SessionStart、Setup 也不展开为每个 hook。插件的 create、observe、finish、snapshot、dispose 不属于阶段 unit 清单。

本协议是进程内契约。现有外部插件继续使用 API v2；未新增 unit wire 版本、Gateway 查询接口、UI 面板或持久化事件格式。跨进程调用仍遵循现有 [模块传输协议定义](../../src/agent/modules/protocol.ts)。

## 宿主 Turn 的三个完成边界

以下宿主契约由 TurnRunner 编排，其中启动与最终提交链使用宿主 unit 执行器，不属于 Loop 的清单。

| 完成边界 | Owner | 保证 |
| --- | --- | --- |
| Loop 执行结果 | AgentLoop / LoopPluginRuntime | 模型与工具执行结束，返回执行结果；内部 turn_completed 不证明宿主已经提交 |
| 宿主结果已提交 | TurnRunner，AgentSession 结算会话状态 | 关闭 Steer、处理产物和建议、尝试 SessionEnd、唯一 recorder 保存最终结果、结算当前 turn 后才发布宿主 turn_completed |
| Gateway 交付排空 | Gateway / RunRegistry；AgentHandle 管理实际运行排空 | 宿主事件流排空、Gateway 持久化及交付完成；Handle 仅在 Session 生成器及清理完全退出后释放占用 |

AgentSession 拥有 turn 身份、取消信号、mailbox 和会话投影，向 TurnRunner 提供绑定当前 turn 的 `HostTurnLifecycle.start/end/settle` 窄接口，不传递可变 Session 或 mailbox。SessionStart、Setup 保持每-turn、输入前的兼容顺序；queued turn 使用已经保存的 turn_started。直接构造 TurnRunner 可以省略该接口。

TurnRunner 的正常、catch、finally 共用一个 finalization Promise：结束 hooks、保存和结算最多各执行一次。正常消费公开顺序仍为 `turn_completed → session_ended`，但前者发出之前 SessionEnd、必需结果提交和 Session 状态清理已经完成。元数据尾部快照沿用可选能力及容错规则，在结果写入后补齐、公开完成前完成；提示建议和产物保持原启用条件，不新增后台调度。

启动 hook 抛错不调用模型，仍尝试一次 SessionEnd 并保存失败。SessionEnd 返回结构化诊断沿用 LifecycleRuntime 的处理；直接抛错时成功执行结果转换为一次失败提交，原结果保留在诊断中。已有执行错误或取消结果保持主结果，附加结束错误为诊断。结果保存失败不发布确认完成、不重复 completeTurn，清理仍执行并向外传播。`result_unknown` 不保存确定成功或失败，保留宿主操作 owner 的核对路径。

提前关闭生成器会关闭内层 Loop、处理 Steer 和执行状态清理，finally 不 yield。已有确定执行结果则提交一次；尚无结果则不伪造成功。Session 最外层 finally 校验 turnId 和取消控制器身份后幂等清理，迟到清理不能覆盖另一 turn。取消请求不证明资源已排空，实际可复用性由 AgentHandle 确认。

Gateway 只消费宿主已确认结果，不调用或等待 SessionEnd。通用终态缓冲等待宿主事件流排空和 Gateway 自有持久化，确保 hook、未应用 Steer、产物等通知位于最后终态之前。确认后的流交付异常记录 `gateway_delivery_failed` 诊断，不重写宿主结果；RunRegistry 保存失败报告 result_unknown。超时或被替换的旧 completion handle 不得发布已缓冲的迟到终态。

宿主验收入口：`tests/agent/session/host-turn-units.spec.ts`、`host-turn-finalization.spec.ts`、`steer-terminal.spec.ts`，Gateway 的 `run-registry.spec.ts`、`gateway-turn-completion-fence.spec.ts`、`operation-deadline.spec.ts`，以及 SDK SessionEnd/StopFailure 投影、stdio/TCP 提交测试。覆盖启动/结束异常、保存部分失败、取消、queued、生成器关闭、未知结果、唯一提交、迟到隔离和重放。

### 宿主启动与最终提交链

TurnRunner 和 AgentSession 均提供 `describeUnits()`、`subscribeUnitEvents(handler)`；Session 直接转发其 TurnRunner 的宿主清单与事件，不合并 Loop 清单。清单在第一次实际消费 run 并装配成功前为空，成功后保留最近一次装配结果，返回深复制；创建生成器本身不触发装配。直接使用 TurnRunner 时，未提供 `hostLifecycle` 就不装配 hooks 和 Session 结算 units。

| Unit | HostTurnStage | Owner 与行为 |
| --- | --- | --- |
| `host.turn.start-hooks` | `hostStart` | AgentSession：现有 SessionStart、Setup 组合调用 |
| `host.turn.accept-input` | `hostInput` | TurnRunner：规范化输入并组合 synthetic messages |
| `host.turn.commit-input` | `hostInput` | TurnRunner：保存 accepted input 并记录序号 |
| `host.turn.input-metadata` | `hostInput` | TurnRunner：更新输入列表元数据 |
| `host.turn.input-hooks` | `hostInputHooks` | TurnRunner：执行 UserPromptSubmit，保留 block 与附加上下文 |
| `host.turn.end-hooks` | `hostFinalize` | AgentSession：SessionEnd，由 TurnRunner 处理异常诊断 |
| `host.turn.commit-result` | `hostFinalize` | TurnRunner：唯一 recorder 保存最终确定结果 |
| `host.turn.metadata-tail` | `hostSettle` | TurnRunner：结果提交尝试后的元数据尾部处理 |
| `host.turn.settle-session` | `hostSettle` | AgentSession：通过当前 turn 的窄接口结算状态 |

宿主 scope 为 turn。`hostFinalize` 中 end-hooks 先于 commit-result；`hostSettle` 中 metadata-tail 先于 settle-session。注册和执行共用解析后的稳定拓扑顺序，校验重复 ID 和循环依赖，缺失可选排序目标忽略。执行器通过闭包获得所需窄能力，不接收可变 Session、Loop frame，不开放宿主插件注册。

阶段由 TurnRunner 控制流触发，`startTurn` 持久记录和 queued 去重在 hostStart 之前，沿用原路径。启动前持久化失败不会进入 hostStart；进入 hostFinalize 后，未进入兼容 hooks 时 end-hooks 以 precondition 跳过，无确定结果或未成功开始 turn 时 commit-result 以 precondition 跳过。`result_unknown` 不提交确定终态。关闭于 session_started 时尚未进入 TurnRunner，不产生宿主 unit 事件，Session 外层 finally 负责兜底清理。

结束 hook 直接抛错发出 failed，再交给 TurnRunner 调整待提交结果或保留原错误并附加诊断，随后仍可执行 commit-result。保存失败发出 failed，向外传播且不重试，finally 仍调度 hostSettle。单次 finalization Promise 覆盖正常、catch、finally，不重复 hooks、保存和结算；finally 不 yield。

宿主 units 只返回完成或抛错，不使用 Loop effects、retry/stop 或 Steer 专属能力。取消不通过 Promise race 提前结束提交或清理；已完成的提交/清理记 completed/proceed，即使此时 turn 已请求取消。事件 cancelled 不能仅由 abortSignal 推导。订阅者同步抛错或异步拒绝只记录警告，不能改变结果。

事件关联当前 sessionId、turnId 及 execution.runId；缺省时为每次宿主运行生成一个 runId，每次 unit 调用另生成 invocationId。宿主生成的缺省 runId 仅用于宿主观测，不改写 sidecar execution 身份。

hostInput 按 accept-input → commit-input → input-metadata 执行，随后仍由 TurnRunner 发布 input_accepted、采集产物基线，再进入 hostInputHooks。输入写入失败时，input-metadata 记 skipped/failed，未进入的 input-hooks 不制造事件。已成功落盘的输入（含 synthetic messages）保留到 hook 异常后的失败结果和下一轮上下文；未成功落盘的输入不进入 Session 投影。状态诊断写入的同步异常和异步拒绝均被隔离，不得阻断已提交结果的公开完成。

### Loop 固定提交操作

| Unit | 阶段 / scope | 覆盖边界 |
| --- | --- | --- |
| `loop.commit.message` | `commitMessage` / iteration | onDurableMessage：助手、工具结果及配对补偿消息 |
| `loop.commit.compaction` | `commitCompaction` / iteration | onCompactPersisted：压缩边界与消息窗口 |
| `loop.commit.close-pairs` | `closePairs` / turn | CommitLedger 结束配对补偿 |

LoopCommitUnitRuntime 使用固定、类型化注册表，按 ID 执行操作。消息与压缩 unit 仅在原始 persistence 能力存在时装配；时间线和 ledger 的空回调不视为能力。close-pairs 始终装配，无待补偿调用或此前消息持久化失败时记 skipped/precondition。补偿过程中每次消息保存也产生独立 message invocation。Steer 继续通过专属保存能力，不重复计入 message unit。

固定提交不参与插件 effects、retry/stop 或 before/after 排序，LoopStage 和插件 API v2 不变。AgentLoop 查询与订阅使用 AgentLoopUnitStage（LoopStage | LoopCommitStage），旧插件类型导出保留默认 LoopStage。清单初始化成功后才包含插件和固定操作，失败时为空，运行结束保留成功装配清单。order 只表示阶段内位置，不代表整轮动态执行顺序。

保存仍按原时间线标注、持久化、ledger 记账和上下文投影顺序运行。开始后的提交等待收据，取消不会提前返回；成功记 completed，失败记 failed 并沿原路径传播，不增加重试。completed 只证明该回调完成，不证明整轮宿主或 Gateway 完成。所有观测保持进程内，不增加 sidecar wire。

## 1. 契约来源与身份

- [公共 lifecycleUnits.ts](../../src/agent/lifecycle/lifecycleUnits.ts)：以阶段为类型参数的描述、观测事件和观察器。
- [Loop lifecycleUnits.ts](../../src/agent/loop/plugins/lifecycleUnits.ts)：兼容原导出路径和默认 LoopStage 类型，定义内部 Steer unit。
- [HostTurnUnitRuntime.ts](../../src/agent/turn/HostTurnUnitRuntime.ts)：宿主阶段注册、排序、查询与执行。
- [protocol.ts](../../src/agent/loop/plugins/protocol.ts)：LoopStage、快照、阶段 effects、decisions 和插件 API v2。
- [LoopPluginRuntime.ts](../../src/agent/loop/plugins/LoopPluginRuntime.ts)：注册解析、调度和效果应用。
- [插件文档](agent-loop-plugins.zh.md)：安装、启用、服务和状态恢复。

`LifecycleUnitDescriptor` 的字段约定如下：

| 字段 | 语义 |
| --- | --- |
| `id` | 当前装配清单中唯一的 unit 身份。插件处理器为 `插件ID.阶段`；内部 unit 使用显式 ID |
| `owner` | 插件 ID 或内部行为归属，例如 `host.steer`；用于标识来源，不表示自动转移状态所有权 |
| `scope` | 类型允许 session、turn、iteration；Loop 当前为 iteration，宿主为 turn |
| `stage` | 对应执行器的 LoopStage 或 HostTurnStage，使用类型参数区分 |
| `execution` | 当前只支持 awaited：调度器等待处理器及其效果完成后再推进 |
| `before` / `after` | 阶段内排序依赖，引用原插件 ID 或内部 unit ID |
| `order` | 初始化解析后的阶段内实际执行位置，从 1 开始 |

插件 ID、内部 unit ID 及最终展开的 unit ID 都必须避免冲突；冲突导致初始化失败。多阶段插件展开后仍共享原插件实例、配置与状态键，不按 unit ID 拆分持久状态。

同一 unit 可在一次 run 中执行多次，每次调用由独立 `invocationId` 区分。事件同时关联 `sessionId、turnId、runId、unitId、stage`。不要仅用 unitId 判断某次执行是否完成。

## 2. 阶段与排序

阶段由 Loop 控制流触发，清单排列不表示跨阶段的固定时间线。处理器在重试、工具迭代或 Steer 续跑中可以再次执行。

| 阶段 | 执行边界 |
| --- | --- |
| `beforeRequest` | 请求准备前 |
| `instructionsLoaded`、`requestBuilt`、`requestRouted` | 指令加载、请求构建和路由准备 |
| `beforeModel`、`afterModel`、`afterInvocation`、`requestConsumed` | 模型调用前后及调用后处理 |
| `modelError` | 模型错误处理路径 |
| `beforeMessageCommit`、`afterMessageCommit` | 助手消息提交边界 |
| `beforeTools` | 工具执行前、助手工具调用消息提交前 |
| `beforeToolCommit`、`afterToolCommit` | 工具结果提交边界 |
| `beforeStop`、`beforeComplete` | 无工具完成路径的恢复与最终完成前处理 |

同阶段按装配顺序稳定拓扑排序，并应用 before/after 约束。缺失的可选目标忽略，循环依赖导致初始化失败。插件没有该阶段处理器时不产生 unit，但其排序节点仍可能参与依赖计算。不要将展开后的 `插件ID.阶段` 当作原插件排序引用。

初始化全部成功后才发布清单，初始化失败不暴露部分结果。执行与 `describeUnits()` 必须读取同一份解析结果，展示层不得重建另一套排序。一个 unit 返回 retry 或 stop 后，同阶段剩余 units 被跳过；调用方决定后续进入哪个阶段。

Steer 固定约束：

| Unit | 阶段 | 顺序 |
| --- | --- | --- |
| `host.steer.before-request` | `beforeRequest` | 先于该阶段宿主桥接及所有已装配插件 |
| `host.steer.before-complete` | `beforeComplete` | 先于该阶段其他处理器，包括 Stop 桥接 |

`beforeStop` 恢复阶段仍先于整个 `beforeComplete`。Steer 在完成前触发 retry 时，当前阶段的 Stop 桥接不会执行。

## 3. 输入、effects 与控制决定

外部插件接收 `DeepReadonly<LoopSnapshot>`，运行时提供独立克隆并深冻结。快照含阶段需要的消息、请求、响应、调用结果及身份等字段；没有整个可变执行帧、host 回调或 execution 对象。额外计算能力通过插件 services 提供。

插件处理器遵循 `LoopHandler<S>` / `StageAction<S>`：可以同步返回、返回 Promise，或通过异步生成器逐项产生 effects，再返回决定。运行时负责应用效果和同步权威运行状态。新增能力必须补充相应类型与执行校验，不能靠强制类型转换绕过阶段限制。

| 效果或决定 | 约束 |
| --- | --- |
| `appendContext`、`replaceContext` | 修改模型工作上下文，保持工具调用与结果配对；不自动写入持久化历史 |
| `commitMessage` | 等待持久化成功后加入上下文；助手消息随后发出提交事件 |
| `compact`、`compactResult` | 先保存压缩边界，再替换上下文；按阶段类型及运行时校验接入 |
| `request` | 修改允许阶段的请求；requestRouted 不得改变已准备的 provider/model |
| `toolResults` | 仅在 beforeToolCommit，保留结果身份、数量、顺序、权限和 lifecycle 阻断决定 |
| `finalMessage`、`structuredOutput` | 更新对应运行投影，仍受阶段约束 |
| `status`、`event` | 产生允许的通知；禁止伪造终态、消息提交和工具提交事件 |
| `proceed` 或省略决定 | 继续同阶段后续 unit |
| `retry` / `stop` | 结束本阶段控制链，由 Loop 处理续跑或停止 |

`afterMessageCommit` 只允许 status/event 和 proceed；`beforeToolCommit` 只允许 status/event/toolResults；beforeModel、afterModel、requestConsumed 禁止 retry/stop。完整可用组合以当前阶段类型和运行时检查为准，两者都必须满足。

内部 Steer unit 同样接收只读快照，另由运行时注入受限的 Steer 能力。`committedSteer` 表示宿主保存已经成功，运行时将返回的规范消息加入上下文、同步状态并发出 `steer_applied`。该效果只属于内部契约，外部插件不能申请。

当前 `InternalLifecycleUnit` 仅支持 beforeRequest/beforeComplete、Steer 能力以及可选内部 retry 决定；它尚不是适用于所有子系统的通用能力接口。其他模块接入需要按实际需要扩充类型、能力注入及效果解释，保持受限且可验证。

## 4. 执行策略与状态所有权

| 路径 | 取消 | 失败 | 续跑 |
| --- | --- | --- | --- |
| API v2 插件 | 等待处理器可被取消，迟到效果不应用；已开始的持久提交保留其提交边界 | 普通插件控制错误转成阶段停止；持久化及致命压缩错误继续传播 | 保留 maxTurns 与恢复重试额度，默认推进迭代 |
| 内部 Steer unit | `commit-boundary`：保存期间等待收据及上下文投影完成，遵循既有取消边界 | `propagate`：保存错误记录失败并沿原路径传播 | `internal`：推进迭代并发出 user_steer，不消耗插件恢复重试额度 |
| 宿主 Turn unit | 等待提交和清理完成，不使用可提前结束的取消 race | 记录失败后由 TurnRunner 决定诊断与传播，提交失败仍进入 hostSettle | 无 retry/stop，沿用单次 finalization |

内部策略是以上固定组合，不是任意可配置的策略矩阵。不要在调度器中按具体 unit ID 编写业务分支。awaited 不提供通用超时；新增行为需要明确自身 deadline 和提交边界。

- 宿主拥有 Session、mailbox、持久化、Steer 提交收据和确认。重复提交与 applied 确认沿用宿主去重机制。
- Loop 拥有工作上下文、迭代计数、取消、效果应用、消息配对与唯一终态约束。
- 插件拥有本次 run 的实例状态，使用原插件 ID 的 `{ version, value }` JSON 快照恢复；初始化、结束及释放继续按 API v2 执行。
- unit 清单和执行事件不承担业务状态持久化。事件 completed 或 cancelled 都不能单独证明副作用是否持久化，应查询宿主提交事实。

Steer 必须在保存成功后更新上下文；额度耗尽时不领取完成前消息；原子消费或关闭 mailbox 的边界保持在宿主。保存期间取消可能仍产生已提交的 applied，unit 最终记录 cancelled。协议不新增宿主进程崩溃后的 exactly-once 保证。

## 5. 查询与观测事件

直接构造的 AgentLoop 和 LoopPluginRuntime 提供：

```ts
const unsubscribe = loop.subscribeUnitEvents(event => {
  console.log(event.unitId, event.invocationId, event.type);
});
// 消费 loop.run(input) 后查询，或在运行时初始化成功后查询。
const units = loop.describeUnits();
unsubscribe();
```

`describeUnits()` 返回描述副本。初始化前为空；AgentLoop 运行结束后保留最近一次运行的清单，新 run 开始时重置。调用 run 创建异步生成器本身尚未触发初始化，必须开始消费。清单表示已装配能力，不表示每个 unit 都已执行。

| 事件 | 含义与附加字段 |
| --- | --- |
| `started` | 本次 unit 调用开始 |
| `completed` | 正常返回；包含 `durationMs` 和最终 `decision: proceed/retry/stop` |
| `failed` | 调用或效果应用抛错；包含 durationMs 和 error 文本 |
| `cancelled` | 取消或消费者提前关闭正在执行的生成器；包含 durationMs |
| `skipped` | 调度器明确跳过本阶段 unit；durationMs 为 0，reason 为 retry/stop/failed/cancelled/precondition；precondition 表示该行为当前无可执行工作 |

正常收尾的执行中，每个 started 有且仅有一个结束事件；skipped 自带独立 invocation，不先发 started。进程崩溃或订阅中途停止不保证观察到完整配对。未进入的阶段不生成记录；消费者关闭生成器时，只终结正在执行的 unit，不为尚未选择的后续 unit 虚构记录。

耗时使用单调时钟测量，包含 awaited 工作以及异步生成器暂停等待消费的时间，不应直接当作纯计算耗时。事件对象以只读形式交给订阅者；异步订阅不会被调度器等待，其完成顺序不保证一致。订阅者抛错或 Promise 拒绝只记录警告，不改变业务结果；订阅者应避免阻塞同步执行。

事件只在当前进程内分发，不进入模型上下文、既有 AgentEvent 流或持久化，不提供历史回放。通过 sidecar 运行时，Loop 查询和订阅能力位于 Loop 所在进程，宿主接口位于宿主进程；没有跨进程汇总或 Gateway 查询接口。

## 6. 模块接入步骤

1. 列出行为的触发阶段、持久状态 owner、所需能力、提交边界、取消与错误语义，以及启用条件。确认现有阶段能表达该行为。
2. 普通策略优先使用 API v2 插件；确需宿主提交能力的行为使用受限内部 unit，并明确必要的协议扩展。不要把整个 Session 或可变 frame 传给处理器。
3. 为每个阶段处理器定义稳定 ID 和排序依赖。Loop 在 [createLoopComposition.ts](../../src/agent/loop/plugins/createLoopComposition.ts) 所属装配链注册，宿主在 TurnRunner 绑定当前 turn 的能力后注册，使执行和清单使用同一份实际装配结果。
4. 通过类型化 effects 更新状态；需要持久提交时先取得宿主收据，再应用上下文和通知。明确 retry 是否推进迭代及如何计入额度。
5. 将原行为迁入统一调度后移除重复调用入口，保留必要的兼容适配，验证无重复执行。只有事件通知而没有注册的行为不能宣称已经接入。
6. 完成下节验收，并更新模块说明中的覆盖范围、使用示例和仍未接入的行为。扩展 Session、工具内部或收尾阶段前，先补相应 scope、stage 和状态契约，再更新统一文档。

## 7. 验收要求与示例

- 实际清单包含启用的每个阶段处理器，handlerless 插件不制造 unit；初始化失败不暴露部分清单。重复 ID 和循环依赖在执行前失败。
- 各阶段真实执行顺序与清单一致；minimal/legacy 和外部 API v2 插件兼容；快照与描述修改不泄漏到运行状态。
- 每次执行有独立 invocation 和唯一结束事件；覆盖 proceed、retry、stop、失败、取消、提前关闭及明确跳过。订阅异常和取消订阅不改变执行结果。
- 覆盖成功、部分提交失败、保存期间取消、重复提交和重复确认；验证已保存消息不丢失、未保存消息不应用，并保持宿主状态所有权。
- Steer 验收覆盖请求前多消息、完成前消息到达、空 mailbox、迭代上限及独立续跑额度；确认 Stop 的跳过顺序。
- 运行类型检查及受影响的聚焦测试。涉及 sidecar 的接入同时运行 stdio/TCP 提交和插件传输测试；确定性测试通过不代表真实模型或生产部署已验收。

当前测试入口包括 `tests/agent/loop/loop-plugins.spec.ts`、`user-steer.spec.ts`、`before-request-preparation.spec.ts`，以及 `tests/agent/modules/steer-commit.spec.ts`、`loop-plugin-transport.spec.ts` 和 `tcp-sidecar-transport.spec.ts` 的 Steer 提交用例。

仓库根目录运行真实 Loop 接口示例：

```sh
env -u NODE_OPTIONS node --import tsx scripts/examples/steer-lifecycle-units.ts
```

[示例源码](../../scripts/examples/steer-lifecycle-units.ts) 使用确定性模型端口，输出运行时生成的完整清单、invocation 事件及最终结果。第一次完成前收到 Steer 后续跑，第二次关闭 mailbox。模块提交细节见 [Steer README](../../src/agent/modules/steer/README.md)。

宿主示例通过真实 AgentSession/TurnRunner 接口分别运行正常与保存失败两条路径，使用确定性 Loop stub 和内存 writer：

```sh
env -u NODE_OPTIONS node --import tsx scripts/examples/host-turn-lifecycle-units.ts
```

[宿主示例源码](../../scripts/examples/host-turn-lifecycle-units.ts) 输出正常输入、输入 hook 失败与结果保存失败的实际清单、完整事件及公开终态。正常路径九个 units 均为 started/completed；保存失败后仍完成 metadata-tail 和 settle-session，无确认完成终态。[Loop 提交示例](../../scripts/examples/loop-commit-lifecycle-units.ts) 展示普通提交、提交失败和提前关闭后的工具配对补偿。示例不代表真实模型或生产存储验收。

模块内部与跨模块的注册、排空、输入交付和恢复补充见[扩展、输入与会话恢复契约](extension-session-contract.zh.md)；其中目标能力仍需独立实现和验收，不扩大本文 unit API。
