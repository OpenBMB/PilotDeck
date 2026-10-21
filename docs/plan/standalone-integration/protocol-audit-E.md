# E 独立协议审查

## 基线、范围与结论

- 基线：`7246f44eaadc539621889ef84ba3d648cf22dfa2`。
- checkout：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。
- 范围：SOP/KM 的 Gateway、公开 SDK、Web/UI 出口，装配/能力声明，同源查询、错误映射与生命周期边界。
- 本轮只写此报告；未修改生产代码、既有测试、依赖、dist，未提交或推送，未调用真实 provider。原有 `pnpm-lock.yaml` 改动保留。
- 结论：**不符合**。确认 3 项 P1：legacy KM 前端兼容声明失实、KM Web 写后断连丢失未知结果语义、SOP v4 公开调用写后断连丢失未知结果语义。局部符合项不构成全生命周期验收。

## 判定依据

以当前代码和权威合同共同判断，不把目标设计直接当作已发布 wire schema：

- `docs/architecture/module-entity-contract.zh.md:176-218`：adapter 只做传输/映射；command 取消保留未知语义；默认不可自动重试；不兼容版本/能力显式拒绝；兼容输出保留 `result_unknown`。
- 同文 `:496-515`、`:606-629`：投影读取 owner；截止时间、幂等/重试/收据归属；Module Protocol v2、Gateway wire 和领域 REST 分别服从其权威 schema。
- `docs/architecture/agent-runtime-contract.zh.md:179-201`：未知不能变为确定失败；断连后向 owner 查询；取消不等于既有副作用已完成结算。
- `docs/sdk/pilotdeck-sdk-development-sop.zh.md:402-409`：transport 中断且不能确认结果时保留 `result_unknown` 类错误。此处 RunHandle 条款作为 SDK 同类原则，SOP 的直接适用依据仍是上述统一 adapter/兼容输出合同。
- `docs/pilotdeck-module-communication-sop.zh.md`：未知结果查询原 owner、不自动重放；未要求 SOP REST 或 KM REST 改用 sidecar v2 envelope。

## 不符合项

### E-P1-01：legacy KM 被选择为兼容前端，实际 API/资源只接受 core 合同

代码链：

- `src/pilot/staffdeck/projectBinding.ts:141-153` 实际项目绑定仍生成 enabled 的 `staffdeck.knowledge/v1` / `module-http-v2`。
- `scripts/generate-frontend-modules.mjs:90-108` 与 `ui/src/composition/assemble.ts:28-33` 将 `staffdeck.knowledge` 选择为 `knowledge-core`。
- `ui/src/composition/modules/knowledge-core.tsx:35-37` 声明 `compatibleContracts: ['staffdeck.knowledge/v1']`，因此 `assemble.ts:81-89` 接受此组合。
- 但同文件 `:10-26` 无条件调用 `/api/modules/knowledge/core/configuration`，`:31-33` 无条件加载 `/km-ui/ui/v1/index.html`。
- `ui/server/routes/knowledge-core.js:12-13` 对非 `knowledge-core/v1` 返回 501；`ui/server/routes/knowledge-ui.js:7-8` 对该 legacy 合同返回 503。

最小反例使用原生成器和原 core router，输入 enabled 的真实旧合同配置；生成器选出 `knowledge-core`，configuration 实际返回 `501 {"detail":"Independent knowledge service is not configured"}`。配置投影保持旧合同见 `ui/server/routes/modules.js:168-177`，本次只静态检查该投影，未执行完整模块 router。页面和资源依赖由原组件/路由直接确认，本轮未运行浏览器。

影响：仍受支持的项目绑定被装配为可用知识页面，但其必需接口不可用；声明“兼容”不能完成协议转换。此问题限于 legacy binding，不据此否认独立 core 的正常路径。修复方向是提供真实旧合同前端适配，或在迁移边界明确拒绝并给出可用替代，不能只保留兼容字符串。

### E-P1-02：KM Web 把未发出写入与已写入后断连压成同一错误

位置：`ui/server/routes/knowledge-core.js:21-59`，重点 `:34-39`、`:56-59`。

同一个 catch 覆盖能力发现、写请求 fetch 和响应体读取。异常统一为 `503 {"detail":"Knowledge service unavailable"}`，不带 `result_unknown`、操作身份或恢复线索。

最小反例使用原 Web router、原 fetch 和真实本地 HTTP socket。上游 fixture 在写入 owner 事实文件后断开连接，分别测试：

| 故障点 | fixture owner 事实 | Web 结果 |
| --- | --- | --- |
| 能力发现阶段断连 | 未收到 mutation | 503 / Knowledge service unavailable |
| mutation 请求完整接收并落盘，响应头前断连 | 已写入 | 相同 503 / 相同 body |
| mutation 落盘、返回 200 及部分 JSON，响应体中途断连 | 已写入 | 相同 503 / 相同 body |

影响：公开 Web 出口不能区分未派发与可能已生效，调用方失去向原 owner 确认结果所需的语义。这里未观察到自动重放，也未声称 503 本身是“确定未写入”或成功。

旁支静态证据：`ui/server/routes/modules.js:24-52` 的 `independentKnowledgeCall` 在 `/knowledge/call` core 分支有相同 catch 映射。本轮没有独立执行该兼容 endpoint，不作为第二项运行反例。

对照：`src/composition/domainPorts.ts:153-174` 的 Agent KM adapter 在 mutation fetch/body 异常时保留 `MODULE_*` 与 `outcome: 'result_unknown'`；这只是 adapter 局部符合。其后 ToolRuntime 投影是否保留该语义由 D 独立审查，不在这里算作端到端通过。

### E-P1-03：SOP v4 写后断连经 Gateway/SDK 退化为普通请求失败

代码链：

- `src/sop/execution/SopExecutionClient.ts:16-25` 的 fetch/JSON 异常直接抛出；`:47-52` 发出 run，`:68-70` 发出 cancel/retry/resume。
- `src/gateway/server/GatewayWsConnection.ts:347-349` 转发到 SOP handler，`:230-247` 可保留结构化错误；但裸 TypeError 落入 `:252-260`，只返回 `gateway_request_failed`/message。
- `packages/sdk/src/client.ts:3606-3608` 直接请求该公开方法；`packages/sdk/src/transport.ts:264-266`、`:325-333` 构造普通 `PilotDeckError`；`types.ts:1237-1250` 默认 `retryable=false`。

最小反例串起原 SopExecutionClient、真实 WS GatewayServer 和原公开 SDK。故障注入的本地 HTTP owner 收到 `run_sop(requestId=original-start)` 或 `sop_cancel(requestId=original-cancel, runId=...)` 后先写 owner 事实文件，再断开 socket。

两次 SDK 均实际返回：`code=gateway_request_failed`、`message=fetch failed`、`retryable=false`、`details=undefined`；mutation 计数分别 1、2。同一 owner 的后续 `sop_status` 查询仍能返回该 run 的 `cancelled` 状态。

影响：公开调用丢失未知状态、原操作身份及恢复线索，无法凭类型判断“查询原命令结果”与普通失败的差异。SDK 未自动重放，本轮也没有证明真实 SOP engine 的持久性；owner 是故障注入 fixture，反例证明的是原 HTTP→Gateway→SDK 错误映射。实际 Runtime 同键幂等由 B 独立验证，不能补回这里丢失的公开语义。

相似 v3 管理出口只作静态线索：`ui/server/native-sop-service.mjs:29-39` 与 `ui/server/routes/native-sop.mjs:121-123` 同样没有明确 unknown 分类，尚未形成独立运行结论。

## 局部符合项

| 检查面 | 当前证据与限定结论 |
| --- | --- |
| KM 操作/查询同源 | Web 和 Agent 复用 `src/composition/knowledgeCoreOperations.mjs` 的 operation 映射；Web 转发至绑定 owner，未在已检查路径引入第二份领域存储。不能推导所有历史出口均同源。 |
| KM 能力与写权限 | 该共享模块 `:72-105` 检查 methods、readOnly、身份字段、能力协议、禁用模块、空间范围、expected_updated_at 和广告 method/path；Web `knowledge-core.js:15-18,26-27,40-51` 校验宿主用户、凭据、冲突空间并过滤可写投影。为代码检查，未逐项跑权限矩阵。 |
| UI 装配失败 | `ui/src/composition/runtime.ts:172-201` 等待实际 runtime、对不匹配返回 assembly=null；`:205-239` 刷新清除旧 runtime/active assembly。legacy 兼容声明漏洞另见 E-P1-01。 |
| SOP v4 无管理 UI | `assemble.ts:82-83` 和生成器 `:96` 明确跳过 v4 管理页面；它是执行能力边界，未将“没有 v4 管理页面”列为缺陷。 |
| SOP 能力缺失 | `src/gateway/client/InProcessGateway.ts:2267` 仅在 handler 存在时发布 sop_execution；GatewayWsConnection `:347-349` 在 handler 缺失时返回 CAPABILITY_UNAVAILABLE，SDK 映射为 unsupported_capability。SDK 无需另造一份能力事实。 |
| SOP 绑定与身份 | `src/server/createLocalGateway.ts:773-795` 接入模型/工具绑定校验，`:1280-1294` 使用宿主认证主体处理 resume。未声称完整租约/取消安全性已通过。 |
| KM 进程 owner | `ui/server/index.js:3707-3714` 接入本地 KM 启动 owner，`:3816-3818` 停止；Web 启动中的外部托管开关有显式边界。为生命周期装配证据，不等于在途排空通过。 |
| iframe 桥边界 | `KnowledgeFrame.tsx` 检查 source/origin/channel/协议，维护请求及卸载 abort；没有据此认定业务取消已排空或 unknown 被保留。 |

## 缺证与跨组边界

- 本轮没有新跑真实 KM/SOP 服务的正常浏览器流程、升级迁移、真实 provider、进程重启恢复或故障后业务对账。旧绿色记录未继承为本次独立协议审查证据。
- 未验证全部 SDK/CLI 查询字段等价、事件分页/断页恢复、完整 capability-disabled 组合。SOP SQLite event sequence 是全局编号，不以“每个 run 必须连续”构造缺陷。
- native SOP router 的定时器/队列 dispose 与外层 shutdown 是否完整贯通，尚缺独立排空证据；不凭存在 dispose/start/stop 方法判定符合。
- B 负责真实 SOP Runtime 幂等、租约、Host 终态/取消/重试；C 负责跨模块装配和实体观察；D 负责工具投影与截止时间。其发现只交叉定位，不在 E 重复计数或代为签收。
- D 通知外部 installed KM wheel 的 Tasks.cancel 会先记 cancelled/finished_at，worker 仍运行，且 Content.write guard 阻止后续知识写入。E 未独立核验该外部实现，本报告不把它列为 PilotDeck 已复现缺陷，不重复运行或修复。

## 可复查证据

外部目录：`/Users/a1/.codex/artifacts/pilotdeck-protocol-audit-20261021/E`。

- `faults.ts`：原代码调用链最小反例；每个 server、WS 和 SDK 在 finally 关闭。
- `fault-results.json`：最终成功运行结果，包括 legacy/core 501、KM 三类断连和 SOP 两项写后断连。
- `km-owner-facts.json`、`sop-owner-facts.json`：fixture 在断连前写入的事实。它们不是生产数据库或真实 engine 收据。
- `faults-verified.log`：legacy 扩展前的 KM/SOP 成功运行；最终扩展版工具执行 exit 0，见本轮执行记录及最终 JSON。
- `faults.log` 为最初 tsx 模块模式失败，`faults-final.log` 为错误码断言未纠正的中间运行；均不计成功证据。`faults-complete.log` 为完整 modules.js 导入触发共享 better-sqlite3 ABI 不匹配，未计成功；未重建共享依赖，最终反例直接使用原 core router。

最终复现命令（exit 0，无真实 provider）：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH /Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/node_modules/.bin/tsx /Users/a1/.codex/artifacts/pilotdeck-protocol-audit-20261021/E/faults.ts
```

本轮未实施修复；两个内部 catch logging helper 的既有批准不改变本轮只读审查边界。
