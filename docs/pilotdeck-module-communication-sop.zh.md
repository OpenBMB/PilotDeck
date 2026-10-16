# Module Protocol v2.0 通信约定

协议类型和运行时校验以 `src/agent/modules/protocol.ts` 为准，JSON Schema 见 [v2 schema](pilotdeck-module-protocol-v2.schema.json)。stdio 和 TCP 都使用单行 JSON 信封。

1. 先交换 hello/capabilities，再发送 execute。runId、operationId 是逻辑身份；requestId 是一次请求身份。
2. 流事件按 `(streamId, sequence)` 去重。resume 使用原 stream 和最后应用游标；ack 只确认流消费，不确认业务保存。
3. 宿主公布 hostModules 的方法清单。工具使用 capability.execute_batch、list_tools；权限使用 permission.decide；hooks 使用 lifecycle.dispatch。未公布的方法不得调用。
4. 新端公布 runtimeObservation:1，并在 hello payload 显式选择该能力。独立 observation 信封保留 producer/event 身份，有界重放，溢出报告 gaps/historyLost。未协商的旧端继续业务执行，追踪完整性标记不足。
5. runtimeCommitReceipts:1 表示 sidecar 使用宿主 persist_message/commit_compaction 收据端口。旧端继续原事件驱动保存；不能仅根据宿主具有收据端口就跳过旧事件保存。
6. persist_steer 返回宿主 canonical message，可附 receipt；item 保存与 applied 确认分开。Context 应用后才确认 applied，不再走普通 persist_message。
7. 断连后的业务状态向原 owner 查询；无法确认保持 result_unknown，禁止从观测 completed 推导业务提交或重放副作用。

公开 AgentEvent 的顺序不受 observation 改变。观测发送使用有界缓冲，拥塞不加入业务 write chain；结束标记缺失或序号缺失使查询降级。收据事实与业务 entry 同次写入，异步 trace collector 只保存副本。

## 模块内与跨模块合同入口

[通用模块合同](architecture/module-entity-contract.zh.md#hermes-contract-addendum)维护内部 owner/扩展点、跨模块调用卡、兼容/生效、类型权威和验收场景。本页只维护已有 Module Protocol v2 的通信语义；新增目标 manifest/lifecycle/schema 检查尚未实现，不因文档补充发布新 wire 能力。

[ACP 接入合同](architecture/acp-integration-contract.zh.md)规定外部编辑器到 Gateway 的目标映射；ACP JSON-RPC 与内部 Module Protocol 是不同边界，不能直接转发帧或混用 requestId/runId。ACP 当前未实现、未验收。
