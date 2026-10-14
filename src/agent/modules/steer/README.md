# Steer 应用与确认

`SteerLifecycle` 通过内部生命周期前置处理器，在 `beforeRequest` 和 `beforeComplete` 消费消息并调用 `applySteerMessages`。装配层提供轮次读写，AgentLoop 只处理通用阶段结果。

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
