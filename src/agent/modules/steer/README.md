# Steer 应用与确认

AgentLoop 只在请求准备前和自然结束前选择消费时机，调用 `applySteerMessages`。

1. sidecar 通过 turn module 的 `persist_steer { itemId, message }` 请求宿主 claim 并保存消息。
2. 宿主 `HostSteerCommit` 返回 `{ message }`，携带宿主时间线坐标；同一 turn/item 的重复调用复用提交收据，包括正在进行的提交。
3. sidecar 等待成功后将返回消息加入运行上下文，产生 `steer_applied`。
4. 宿主收到事件后确认已有提交收据，应用附件授权、ack 和宿主消息投影，再对外转发。重复 applied 不重复确认或转发。

保存失败不会修改 sidecar 上下文或确认消费，关闭时由原有 mailbox 流程记录未应用消息。
保存成功但尚未收到 applied 不代表已应用；连接恢复沿用既有 module-call 重放机制，不重新保存。
收据只在本次宿主运行中有效，不宣称宿主进程崩溃后的 exactly-once 恢复。

宿主和 sidecar 必须配套支持该操作：缺少保存能力或未提交即报告 applied 均报错，不回退到事件触发保存。
生产执行只支持 stdio/TCP sidecar，默认 stdio；native 配置被拒绝。内核单元测试可直接构造 AgentLoop，宿主工具和权限仍由宿主拥有。
