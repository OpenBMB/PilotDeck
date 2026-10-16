# Steer 应用与确认

`createSteerUnits` 注册 `host.steer.before-request` 和 `host.steer.before-complete` 两个内部 unit，在 `beforeRequest` 和 `beforeComplete` 消费消息。它们与 API v2 插件的阶段处理器共享 `LoopPluginRuntime` 的注册、排序和执行观测，不再使用独立前置回调。内部 unit 只接收只读快照和受限 Steer 能力，外部插件不获得 mailbox 或宿主持久化能力。

请求前消费先于 `BeforeRequestPreparation` hook 和压缩。完成前消费在恢复策略之后、`Stop` hook 之前；有消息时增加一次轮次并以 `user_steer` 继续，额度耗尽时不领取消息。该续跑不计入插件恢复重试额度。保存异常直接向外抛出。

1. sidecar 通过 turn module 的 `persist_steer { itemId, message }` 请求宿主 claim 并保存消息。
2. 宿主 `HostSteerCommit` 返回 `{ message }`，携带宿主时间线坐标；同一 turn/item 的重复调用复用提交收据，包括正在进行的提交。
3. sidecar 等待成功后将返回消息加入运行上下文，产生 `steer_applied`。
4. 宿主收到事件后确认已有提交收据，应用附件授权、ack 和宿主消息投影，再对外转发。重复 applied 不重复确认或转发。

保存失败不会修改 sidecar 上下文或确认消费，关闭时由原有 mailbox 流程记录未应用消息。
保存成功但尚未收到 applied 不代表已应用；连接恢复沿用既有 module-call 重放机制，不重新保存。
收据只在本次宿主运行中有效，不宣称宿主进程崩溃后的 exactly-once 恢复。

宿主和 sidecar 必须配套支持该操作：缺少保存能力或未提交即报告 applied 均报错，不回退到事件触发保存。
生产执行只支持 stdio/TCP sidecar，默认 stdio；native 配置被拒绝。内核单元测试可直接构造 AgentLoop，宿主工具和权限仍由宿主拥有。

## 宿主 Turn 完成与排空

Loop 的执行结果交给 TurnRunner 后，TurnRunner 先关闭 Steer delivery、保存未应用消息的 discard、收集产物和提示建议，再执行 SessionEnd，唯一 recorder 保存最终宿主结果并完成元数据尾部收尾。AgentSession 按当前 turn 身份清理 mailbox 与会话状态后才发布宿主 turn_completed，随后保留兼容 session_ended 顺序。AgentHandle 等生成器与清理完全退出才释放运行占用；Gateway 的最后终态只负责 RunRegistry 持久化与交付排空。

提前关闭时内层生成器与 Steer delivery 仍被关闭，finally 不 yield 业务事件；已有确定结果提交一次，尚无结果不伪造成功。保存失败不重试另一结果，result_unknown 保留不确定分类。TurnRunner/AgentSession 的宿主 describeUnits 和订阅覆盖启动 hooks、结束 hooks、结果提交、元数据尾部及 Session 结算；Steer delivery 自身尚未注册。Loop 的两个 Steer units 仍通过 Loop 原入口查询，不跨进程汇总。完整 owner 约定见 [统一生命周期协议](../../../../docs/architecture/lifecycle-units.zh.md)。

## 运行时清单与观察

直接构造的 `AgentLoop` 与 `LoopPluginRuntime` 提供 `describeUnits()` 和 `subscribeUnitEvents(handler)`。初始化前清单为空；初始化成功后列出实际装配的阶段处理器，AgentLoop 在运行结束后保留最近一次运行的清单。多阶段插件展开为 `插件ID.阶段`，保留原始 owner、配置和状态键；不含阶段处理器的插件不产生 unit。

每个描述包含 `id/scope/stage/execution/owner/before/after/order`。本期全部为 iteration 作用域、awaited 执行；`order` 是阶段内从 1 开始的实际执行位置。before/after 沿用装配身份引用，可引用原插件 ID 或内部 unit ID；无处理器的排序节点不会出现在清单中。

订阅返回取消订阅函数。执行事件包含 session、turn、run、unit、阶段及独立 invocation ID；started 后恰有一个 completed、failed 或 cancelled，结束包含耗时，completed 包含控制决定。调度器明确未执行的同阶段后续 unit 记录 skipped 和原因；未进入的阶段不产生记录。调用方提前关闭生成器时，正在执行的 unit 记录 cancelled，尚未选择执行的 unit 不制造记录。

保存期间取消不会提前中断 Steer 提交等待：宿主收据返回后仍将规范消息同步到上下文并发出 applied，再由原取消边界结束运行。保存异常记录 failed 并沿原路径传播。内部 retry 策略允许 Steer 续跑不消耗恢复重试额度，普通插件保持原失败与重试语义。

订阅是进程内观察，异步订阅不会被调度器等待；订阅异常只记录警告。这些事件不进入模型上下文、AgentEvent 流或持久化。本期覆盖 Loop 中已注册的 units，尚未接入 Session、工具内部或 TurnRunner 收尾，也未增加 Gateway API 或 UI。

## 可重复运行的示例

在仓库根目录运行：

```sh
env -u NODE_OPTIONS node --import tsx scripts/examples/steer-lifecycle-units.ts
```

示例用确定性模型端口驱动真实 AgentLoop，第一次完成前收到 Steer 后继续，第二次关闭 mailbox。输出通过运行时接口生成的完整清单、含真实 invocation/耗时的事件序列和最终结果，不调用外部模型服务。
