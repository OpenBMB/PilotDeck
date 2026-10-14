# 模型费用账单与预算策略

费用计算属于模型执行侧；美元预算策略由调用方通过 SDK hook 实现。AgentLoop 只等待通用生命周期回调，不维护美元额度或账本。

## 数据流与状态归属

1. 每次逻辑模型调用携带 `invocationId`。Router 为每次实际调用生成 `attemptId`，在尝试退出时记录 usage、实际模型、状态和费用来源。
2. `ModelInvokerPort.settleInvocation` 在模型流完成或关闭后返回独立 `ModelInvocationAccounting`。最终 assistant usage 不累加被隐藏的失败尝试。
3. AgentLoop 将可选账单快照传入 `PostModelInvocation` hook 并等待返回。调用方决定是否去重、累计和阻断；未注册策略时正常继续。
4. 整个 router 调用完成后才触发 hook。内部 fallback/retry 可以继续，随后在恢复请求、工具或下一轮调用之前停止。单次路由调用可能超过预算。
5. Gateway 不再提供任务预算账本；跨轮、跨 session 和跨进程状态由调用方自行管理。

取消与抛错也结算已捕获的用量；取消优先保持 aborted 终态。未收到 Provider 用量的尝试以真实请求和已捕获输出估算，并注明来源。有效零费用不触发估算。

## 计价和兼容

Provider 有效原生费用优先，其余沿用配置价格、内置价格及默认估价。计价不依赖统计是否开启。
没有计价依据的直连／自定义端口保持费用未知；`knownCostUsd` 只是可核算金额小计，不表示未知费用为零。

Router 原生路径返回 `coverage: attempts`。旧模型端口和直连端口使用宿主单次账单包装器，返回 `single_attempt_estimate`；不宣称覆盖端口内部未暴露的重试。`nativeCost` 仍只表示 Provider 报价。

Router 统计新增可选 invocationId、attemptId、status、usageSource；新记录的 totalRequests 表示实际 attempt 数。历史记录继续读取，不回填未知尝试。

## Sidecar 生命周期

复用 Module Protocol v2 的 model 模块提供 `settle_invocation`，通过现有 lifecycle 模块分发 `PostModelInvocation`。移除 budget 模块的 `record_invocation`；保留上下文容量评估和计价端口。SDK 与 Gateway 的旧美元预算字段被明确拒绝。

Host 在流结束或 close_stream 后保留待结算状态；结算后释放 preparation，缓存本 turn 的账单以支持重放，turn dispose 时释放缓存。调用方可按 invocationId 去重。本地、stdio、TCP 使用相同契约。

本次只覆盖 router 可见的尝试，不覆盖 Provider 内部未暴露的 HTTP 重试，也未扩展压缩、分类器等辅助调用的统一预算。

## 历史验证记录（预算外移之前，不能作为当前版本验收）

相关回归共 287 项通过，覆盖 router、预算策略、AgentLoop、SDK 持久预算、stdio/TCP 与 SOP。首次验证副本没有 dist，6 项依赖构建产物的用例在编译并复制运行资源后重跑通过。副本 TypeScript 检查和编译通过。

验证限制：主工作区另有 `src/agent/loop/decideLoopContinuation.ts` 删除，但 `src/agent/index.ts` 仍导出它，导致直接编译／加载失败。为保留该工作区改动，以上验证在临时副本中仅移除了这一失效导出；主工作区未修改该导出。
