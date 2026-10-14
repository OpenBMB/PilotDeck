# Usage 与调用方预算策略

`usage()` 和 `modelUsage()` 仍读取 Gateway 的用量信息。默认 AgentLoop 不维护美元预算；调用方可通过 `PostModelInvocation` hook 实现额度限制。

```ts
const seen = new Set<string>();
let spent = 0;
const run = query({ prompt: "运行报表", options: {
  hooks: { PostModelInvocation: [{ hooks: [input => {
    const bill = input.accounting;
    // 本例选择在价格未知时停止；这不是内核默认策略。
    if (!bill || !bill.attempts.length || bill.attempts.some(a => a.costUsd === undefined)) {
      return { continue: false, stopReason: "无法确定调用费用" };
    }
    if (!seen.has(bill.invocationId)) {
      seen.add(bill.invocationId);
      spent += bill.knownCostUsd;
    }
    return spent >= 0.5 ? { continue: false, stopReason: "调用方额度已用完" } : {};
  }] }] },
} });
for await (const event of run) { /* 消费事件 */ }
console.log(await run.usage(), await run.modelUsage());
```

`PostModelInvocation` 在模型调用结算后、恢复或工具执行前被等待。支持纯文本、有工具以及失败调用；用户取消优先。SDK 输入包含 `session_id`、`turn_id`、`run_id`，以及可选 `accounting`。账单内部维持 camelCase：`invocationId`、`coverage`、`attempts`、`knownCostUsd`。每次尝试保留 provider/model、状态、usage、费用及来源；`knownCostUsd` 只汇总已知费用，不能据此把未知费用当成零。

hook 可返回 `continue: false` 或 `decision: "block"`，终态走通用生命周期阻断（`agent_unsupported_feature` / `tool_error`），说明保存在错误消息中。已产生的模型费用不能撤销，但该回复的工具调用不会执行。预算判断应直接等待回调返回，不要用 `{ async: true }` 延迟提交，也不要依赖监听流后再 abort。

## 从旧预算 API 迁移

- `maxBudgetUsd`、`taskBudget` 及内部美元预算参数已移除；SDK/Gateway 收到旧字段会明确拒绝。组织级 `maxBudgetUsd` / `maxTaskBudgetUsd` 配置也不再支持。
- 用显式 hook 替代。完整示例在 `packages/sdk/examples/task-budget.mjs`，其 `budget-hook.mjs` 在单个 SDK session 内维护去重和累计费用，并通过 `UserPromptSubmit` 拦住额度耗尽后的新一轮请求。
- Gateway 不再提供 session/project 共享预算、跨重启账本、预算保留周期或并发扣账。需要这些能力时，由调用方维护共享存储与同步机制；内存示例不提供这些保证。
- 旧 `gateway/sdk-task-budget-ledger.jsonl` 留在磁盘，但不再读取或写入。无需为迁移删除文件。
- 模型费用结算、usage 统计、上下文 token 容量控制和 `maxTurns` 保留。

遇到 `result_unknown` 时先查询 Gateway session/run 状态，不要自动重放有副作用的请求。
