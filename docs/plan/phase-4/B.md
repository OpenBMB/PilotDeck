# 阶段4 B组有界任务

状态：2026-10-21 首批执行 Port 映射已交付；仅文档准备，不代表标准互通或阶段4验收通过。阶段3限定收口及未认证边界继续生效，不进入阶段5。

任务：映射ACP prompt/update/cancel与A2A启动/续接/等待/取消原执行Port，明确唯一retry owner及真实drain；保留阶段3deadline/幂等能力限制，不新增调度器。

本批唯一writer：docs/plan/phase-4/B.md。生产/测试写集为空，先只读原对应文件，不开放搜bug。交付精确路径/符号、现有能力与缺口、真实版本或缺证、建议最小验证及后续writer；需要生产修复交协调锁文件再实施。已有阶段1–3整文件writer优先。

实际调用get_goal并登记原结果；无未完目标才create本组有界目标、不设预算。旧goal不能恢复或改objective则记限制继续本批，不假complete。保留dirty/失败；不重跑旧green，不安装/部署/提交推送、不写shared dist、不调用额外provider、不进5。既有本地/stub/真实传输/provider/Linux/冷恢复/旧发行证据分开。

## 本批范围与实际环境

- 工作目录：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`；分支 `standalone_alpha1_clean_1009`，HEAD `7e491d138400f6da9516d8dbaf35bc51faad9c52`。读取当前 dirty 源码，保留 A/C/D/E 既有修改。
- 唯一实际写入：`docs/plan/phase-4/B.md`；生产写集、测试写集均为空。本文建议不是文件锁或生产授权，后续须协调逐文件锁定，沿用原整文件 writer。
- ACP 仓内合同 `docs/architecture/acp-integration-contract.zh.md:7` 是 2026-10-16 日期基线 `protocolVersion:1`，未固定规范提交。E 本次官方资料核查交接候选：ACP SDK `2.0.0` stable 默认 v1，不选 experimental/v2；A2A spec `1.0.0`、SDK `1.3.0`。这是 E 的资料核查结果，B 未独立在线复验；均未安装、未运行标准 client/peer，不计互通证据，版本冻结与来源由 E 表负责。
- 本次对 `package.json`、`pnpm-lock.yaml`、`packages/sdk/package.json` 的指定 ACP/A2A 依赖名搜索无命中，仅说明这三份文件未命中，不推断整个环境没有安装。

本轮实际再次调用 `get_goal`，返回原结果如下；旧目标仍 blocked，工具没有恢复/修改 objective 的入口，不另建替代目标、不假 complete，继续本批已授权文档任务。

```json
{
  "goal": {
    "threadId": "01a1450c-800d-7b61-91ea-dfa204d9ff6d",
    "objective": "Advance P0-18 memory integration in the specified worktree: trace EdgeClawMemoryProvider through embedded extraction/heartbeat to actual model calls, wire only existing B-owned execution/stream/drain/settle contracts where valid, and document precise minimal parent-execution/CLI signatures for any blocked background path.",
    "status": "blocked",
    "tokensUsed": 1997978,
    "timeUsedSeconds": 9804,
    "createdAt": 1792453520,
    "updatedAt": 1792463324
  },
  "remainingTokens": null,
  "completionBudgetReport": null
}
```

## ACP：条款到执行 Port

以下路径均相对本工作目录。ACP 表只承接 B 的执行子义；initialize/new/load/MCP/permission 的完整能力仍由 E/A/D 原 owner 签认。

| 精确条款 | 现有符号 / 调用边 | 能力与缺口 | 最小新增验证 | 建议唯一 writer |
| --- | --- | --- | --- | --- |
| `phase-0-work-items.md:1229` B/coverage L131、`:1489` L219 → P0-26；ACP合同 `:11` 拓扑 | E adapter → `Gateway.submitTurn`，`src/gateway/protocol/types.ts:1511`；远程由 `RemoteGateway.submitTurn:123` → `client.stream("submit_turn",input)` | 可复用原 Gateway；现有 Module 的 INVALID_KIND 不是 ACP 互通。不得由 adapter new Loop、另开执行队列 | 标准 client prompt 只触发原 Gateway 一次；Module 负例独立保留 | E adapter/装配；B 仅核原执行消费，当前无生产写入 |
| ACP合同 `:21`、`:26`、`:40`、`:123` prompt 独占/身份/一次提交 | `GatewaySubmitTurnInput.runId` 与 `GatewayEvent.turn_started/input_accepted`；内部 `AgentHandle.submit:79` 活跃/排队/maintenance guard | JSON-RPC id 不作 run/operation 幂等键；同 session 忙应拒绝，不能转 steer/followup；输入全量验证后才 submit。accepted 与最终结果分开 | 同 session 并发忙且零第二次执行；不同 session 可并行；不支持内容整次拒绝且 submit=0 | E 桥接；A 保持 Handle admission owner；B 原 Loop 不改 |
| ACP合同 `:23`、`:42`、`:67`–`:80` update | `GatewayEvent`，`types.ts:567`；text/thinking/block、tool started/progress/finished；`GatewayAgentEventProjector.project:38` 生产原投影 | Gateway → ACP 纯转换；tool finished 按 ok，progress 不当结果，子代理不冒充父最终答复。live 事件与历史 seq 能力不同，不凭文本去重或伪造持久游标 | 原 toolCallId/run 映射稳定；重复合法文本不丢；delta/block 不重复；进度/stream_end 不终结 prompt | E ACP projector；原 Gateway projector E；内容/usage 由 C 给来源 |
| ACP合同 `:40`、`:104`–`:117` 确认结果及交付屏障 | `GatewayEvent.turn_completed`，`types.ts:778`，含 finishReason/resultType?/errors；`GatewayAgentEventProjector.ts:570` 保留原 result 分类；`InProcessGateway.submitTurn:1657` 延迟 terminal，`:1758`–`:1784` 等 trailing/registry 写，正常 finally `:1815` 等 pump/completeSubmit | **没有公开的通用 drain receipt Port。** adapter 必须暂存 terminal、继续耗尽同一 submit 迭代器、等待自己 update 发送完成；正常本地路径有原清理。`:1803` 附近 timedOut 路径异步 close+pump，迭代结束不是所有资源完成；resultType 对旧 Gateway 可缺、finishReason 是 string，不能猜分类。远程 stream EOF/断线也不证明 drain | gate 控制最后一个 update 与原清理，两个 gate 前均不得发最终响应；normal+confirmed 才 end_turn；缺分类/失败/timeout/unknown 是应用错误；真实 WS 边界由 E 单独验收 | E response bridge/原 Gateway；若需新增公开结果/屏障签名先协调 E/A/B，不先加 DTO 或 fence |
| ACP合同 `:41`、`:109`、`:132` cancel | `Gateway.abortTurn({sessionKey,runId,reason?}):Promise<void>`，`types.ts:1524`；`InProcessGateway.abortTurn:1996` 只取消匹配 run、调用原 Router.abort 并等原 fence；`GatewayTurnCompletionFencePort.ts:13` / `GatewayTurnCompletionFence.ts:39` | 有活跃本地 drain 等待，但 fence 是进程内短期 promise，不是业务终态/持久收据；abort void、无活跃 no-op 均不能单独产生 cancelled。原 prompt 保持消费，须确认客户端取消对应原 run 的 aborted 分类和清理；超时异步释放例外保留 | cancel 在 submit/保存/交付期间；旧 run cancel 不伤新 run；无活跃 no-op；notification 零响应；原 prompt 仅在确认后一次 cancelled；清理未证时报错误/unknown | E ACP cancel bridge/原 Gateway fence；A Router/Handle；B 原执行 abort/drain |
| ACP合同 `:59`、`:113`、`:125`、`:133` 断连/恢复/unknown | `runGet/runEvents/runReattach?`，`types.ts:1517`；`GatewayRunRecord:220`、`GatewayRunEventsResult:232`；`InProcessGateway.runGet:2536`、`runEvents:2542`、`runReattach:2580`；RemoteGateway 对应 `:143`–`:153` | Port 可选且依赖原 runRegistry；runEvents 校验连续 seq/gap，limit≤500。**runReattach 当前仅调用 runGet，不恢复实时执行或重新订阅。** completed record 不证明当前全部资源释放。缺失/gap/冷丢失保持不可恢复/unknown，不 resubmit；首批只开放 idle session 恢复 | 断线后 query 原 run 且 submit 次数不增加；无 registry/无记录/gap/旧端缺能力明确失败；旧 connection generation 不向新同号请求回包 | E adapter/registry consumer；原持久事实 A；B 不另建历史 |
| ACP合同 `:28`、`:134` stop/drain/dispose | `AgentHandle.abort:209`、`whenIdle:246`、`dispose:274` / `finishDispose:281`；B `SubagentContinuationManager.drainDescendants:406`、`dispose:423` | Handle 停接单、原 admission/active/queued pump/资源释放由原 owner 执行；whenIdle 只本地 idle，abort void 不是 dispose。adapter 不直接持有/关闭别的 session Handle；transport close 不冒充 owner drain | stop 后零新接单；原 session/descendant drain gate 未开前不报释放；旧 generation 回调无新状态写入；替换只新绑定 | E adapter 生命周期；A Handle/Host；B descendant manager；D 资源 owner |

## 结果、重试与屏障交接

对 E 的最小可复用调用面仍是现有 `Gateway`，不新增 `executeAndDrain`、第二 scheduler 或新状态仓：

1. 校验全部输入和已 ready 的绑定，独占该 session 的 prompt；建立 connection generation 与原 run 关联，调用一次 `submitTurn`。`InProcessGateway.newSession` 仅生成 key，`resumeSession` 直接返回输入，二者不能证明 runtime/MCP 已 ready；就绪与失败回滚缺口交 A/D/E 原装配边核定。
2. 持续消费原迭代器；将更新按顺序送出并处理发送失败；记录候选 terminal，不在收到 terminal/assistant_stream_end 时提前 return/break。
3. 同一迭代器正常耗尽、原确认结果可解释且所需清理与 adapter 交付均可证实后，才返回唯一 PromptResponse。正常本地 finally 可复用；timeout/断连/旧端事实不足不得填造屏障，保持应用错误/unknown。公开 `GatewayRunRecord` 没有“所有资源已排空”字段。
4. cancel 找原 active run，调用 `abortTurn`；继续等原消费和结果确认。disconnect 先保留原身份，后续只 query 原 run；不得把新连接重发当恢复。

| 重试层 | 原归属及已核符号 | 本批约束 |
| --- | --- | --- |
| 模型单次流与 usage | `streamModelResponse.ts:45` 只消费/组装原流；`:23` / `:32` 递归保留 RESULT_UNKNOWN；`AgentLoop.ts:297` settleInvocation 后 assertModelResponseKnown，先于 recovery | 该 unknown 不得进入普通重试/成功投影；C 原 model provider 的 attempt/retry 策略不由协议 adapter 接管 |
| 本地 Loop 恢复 | `AgentLoop.ts:327` dispatch modelError，`:341` beforeMessageCommit 等插件给 retry/stop，由原循环决定继续 | 属同一原执行内的模型恢复，不等于重投 Gateway prompt，更不等于重发远端 A2A task；adapter 自动 prompt retry=0 |
| continuable start 去重 | `SubagentContinuationManager.start:199`，精确 live parent + requestScope(turn/run/operation)+requestId 的 process-local Promise 复用 | 不是跨冷重启 exactly-once、A2A messageId 或远端 task 幂等；followup 没有由此推导出的远端去重保证 |
| A2A 逻辑发送 | 现有 B Port 未有 remote task retry owner；建议由 E 唯一 adapter 发送边执行已选策略，远端业务 owner 决定远端效果 | 首链自动重新发送=0；unknown 必须 query 原 task。标准 SDK 如有默认重试须由 E 核清并避免叠加；不能把无 taskId 的 unknown 当可安全新建 |

`GatewayTurnCompletionFence` 与 `AgentHandle.whenIdle` 只描述本地 live 状态，`RuntimeObservation` 的 delivery 事件只是观测；三者均不能替代远端确认、持久业务收据或跨进程等待。

## A2A：T1–T5 与 client-only consumer

原规范正文位于 `docs/architecture/module-entity-contract.zh.md:433`–`:451`（ME A2A）；阶段0逐行来源是 `docs/plan/phase-0-work-items.md:2256`–`:2277` 的 E/coverage L50–L54，保留原“不满足”，不以既有 sidecar/MCP/subagent 抵消。

| 原条款 | 现有精确 Port / 能力 | 缺口与最小验证 | 建议唯一 writer |
| --- | --- | --- | --- |
| T1 卡片/端点/协议/scope，ME `:437`、`:443` | `SubagentProvider.ts:91` capabilities 仅 continuation/depthLimit/toolFilter；不是 AgentCard | B 没有 remote 卡片能力；E 冻结 client-only 或 server profile。缺查询/取消/等待/受限工具等必需能力则拒绝绑定，不用模型文本选端点。标准 peer 的 card/version/scope 负例 | E card/transport/装配；D scope/权限；B 不造 registry |
| T2 operation↔context/task 多对多，ME `:437`、`:444` | `SubagentRunRequest` 有 parent/child/turn/tool 身份；`SubagentContinuationManager.start/followup:199/:356` 是本地 admission；`AgentHandle.followup:105` 返回 `{itemId,turnId}` 只证明入队 | 不能将 childSessionId=remote taskId 或把 followup accepted 当 task 完成。远端身份、最近确认来源、关联保存须 E+A 原承接点锁定。验证同 context 多 task、同 task 多本地调用及错 scope 零发送 | E 关联投影；A 原 operation/事实保存；B 仅消费原 admission |
| T3 不改 CanonicalMessage，来源/产物/增量，ME `:439`、`:445` | `SubagentReport`，`SubagentProvider.ts:81` 只提供 markdown/usage/turns/duration；`onActivity` 为本地 AgentEvent tap | report 不能完整承载 remote artifact/source/增量/wait 状态；远端无 usage 不得填造本地模型 usage。输入复制，媒体不支持明确拒绝，来源由 C/E 转换。验证输入不变、产物归属、增量不重复/不丢 | E 标准转换；C 内容/usage来源；B report consumer |
| T4 唯一 retry、query/cancel 确认、INPUT_REQUIRED/AUTH_REQUIRED，ME `:439`、`:444`–`:446` | 候选 `SubagentProvider.start:121` → `SubagentRunHandle {result:Promise<SubagentReport>,dispose(reason):Promise<void>}` (`:112`)；旧 run-only 是兼容入口；`SubagentContinuationManager.readTerminal:623` 只核原 Host.inspect 中精确 child+turn 结果 | **现有 consumer 仅适合明确终结的有界一次结果**，没有 task query/remote wait/remote cancel-confirm 的公开语义。不能将等待压成 report 成功，不能让 dispose 的本地释放=remote cancelled。首链如不能无损表达这些状态就明确不支持；新增签名须协调锁定。验证 send unknown 后 query 原 task、零重发，INPUT/AUTH_REQUIRED 不成功，取消 pending/拒绝/确认分开 | E 唯一 remote send/query/cancel；B 原 provider consumer（如需改签名须另锁）；A 本地业务结果事实 |
| T5 启动/断连/卸载/替换，ME `:448`–`:450` | `SubagentContinuationManager.disposeChild:389`、drainDescendants/dispose；`AgentHandle.dispose`；既有 provider handle dispose | 这些只释放本地资源/子执行，不拥有远端 task。停接单→本地交付排空，远端在途状态单列；旧任务不可换 endpoint。验证四场景分别报告本地释放与远端终态，peer 无能力时不宣称取消成功 | E connection/绑定；B 本地 consumer/drain；A Host/Handle；D 实际资源 |

client-only 最小建议是 E 实现标准对端调用和纯转换，优先复用已有 `SubagentProvider.start/result/dispose` 的终结结果消费；不得以此宣称 continuation/query/wait/cancel 全支持，也不把 `prepareContinuable`（仅返回本地 seedEntries）当远端恢复。若标准等待/unknown 不能经现有 report 无损交接，先停在明确不支持和合同缺口，不能通过让 Promise 永久悬挂、伪造成功报告或第二 task history 绕过。A2A server 暴露不在此 client-only 候选能力内。

### E 首批交接复核

本轮实读 `E.md` §5.1–§5.4：E 已纳入上述 terminal 缓存、正常本地 iterator/finally 与 adapter 发送屏障、timeout/EOF/缺 resultType 的非确认边界，以及 adapter 重 submit=0。E 候选 `prepareSession` 只承接原准备范围；strict MCP 另由原配置 owner 与 D 逐 server 发现/回滚证明。六个 E 现有文件及 D 发现 Port 仍待协调锁定，B 只读复签，本批没有 B 生产要求。

E §5.3 的 A2A 关联候选已核对，以下仍是待 A/D/协调锁定的语义草案，不是新增可调用 DTO：

```text
local: {projectKey, sessionId, turnId, runId, operationId}
binding: {bindingId, generation, endpoint,
          protocolVersion: "1.0", protocolBinding: "JSONRPC", scope}
remote: {contextId?, taskId?}
state
lastConfirmation?: {source: send_response | task_query | task_stream | cancel_response,
                    observedAt, messageId?}
```

B 同意其作为关联而非 receipt：多对多保留，taskId 未知仍保存原 operation/binding，零自动重发；source 只来自真实远端确认，EOF/本地 abort 不写 confirmed，等待/unknown 不压成成功。A 沿原事实 owner 锁定保存入口，scope 类型由 A/D 锁定，E 唯一 send/query/cancel。B 当前 `SubagentReport`/consumer 保持原状；原结果 owner 无法无损承接等待、unknown 和未确认取消前，不宣称远端 provider 可用。E 标准 SDK/client/peer 仍未安装或运行，此交接不增加互通证据。

### 给 A/E/协调的有限返回与续接合同候选

已实读 A 表末节。A 原 `SessionEventStore`/`TranscriptWriter.recordSessionEvent` 可作为未来专用版本化关联观察的保存入口；事件类型、reader/validation/replay 兼容仍待 A 锁，不能用 sidecar ledger 或自由 metadata 替代。以下是建议锁定的最小语义，不是现有 API，也不授权实现。

**实际消费点与必须截断的旧行为：**

| 原路径/符号 | 当前行为 | 远端接入所需分支 / 拟 writer |
| --- | --- | --- |
| `src/agent/sub/SubagentProvider.ts:112/:121` handle.result / provider.start；`SubagentProviderRegistry.ts:164/:184/:200` start | registry 返回原 result，lease 保留至 dispose；run-only 兼容 dispose 还等待 result | remote 必须用可释放 handle，不能 run-only 永久等待。新 outcome/capability 若放原 provider 类型由 B 写，标准字段合同由 E 统一写；registry 若需透传新 capability/outcome 才锁 B 原文件，不新 registry |
| `src/agent/sub/SubAgentSession.ts:95/:109/:128` run | registry 或直接 provider start 后 `await run.result`，finally dispose；返回值只有 SubagentReport | 候选新增显式 `runOutcome` 消费，旧 run 仅保留本地终结 report profile。远端 nonterminal/unknown 必须在释放本次本地 stream/lease 后有限返回，dispose 不隐式取消 remote task。本文件拟 B，须先锁类型与调用方 |
| `src/agent/sub/OneShotSubagentPort.ts:200/:211/:222/:229` | session.run 返回即写 recordSubagentCompleted、成功 stop hook/事件并触发 observer；`:290` 异常还写 errored completion | 在所有上述成功/失败终结副作用**之前**按 outcome 分支。nonterminal/unknown 交原 A 观察事件后返回结构化状态，不写远端 completed/failed，不启动成功 observer；本次调用有限返回与 remote 终态分开。本文件拟 B，不能只抛普通异常落入旧失败分支 |
| `src/tool/protocol/types.ts:56/:72` PilotDeckSubagentForkApi；`src/tool/builtin/agent.ts:399/:427` runFullFork | fork 只返回 markdown report；D tool 无条件输出该 report，catch 转 subagent_execution_failed | 原有工具结果无等待/unknown 表达；要公开 remote provider 必须锁定判别联合及 D 结构化呈现，不能在 markdown 中藏状态。tool 类型/入口拟 D 与 B 配对；旧本地 report 路径保留 |
| `src/tool/builtin/subagentContinuation.ts:7/:124` start/followup；`src/agent/sub/SubagentContinuationPort.ts:14`；Manager `:356/:623` | 持久本地入队/本地 child 结果，不是 remote task query 或等待答复 | 不复用 childSessionId/send_message 冒充远端 task。远端显式 followup/query/cancel 应走 E 唯一标准 Port；如需工具公开须 D 新锁准确入口，现本地 continuation 不改 |

建议 E 的 `src/adapters/a2a/A2AClientAdapter.ts` 有界 command/query 调用返回同一份只读 `RemoteCallOutcome`；如需独立跨域类型，候选 `src/adapters/a2a/A2ATaskContract.ts` 由 E 唯一 writer，协调可以改定路径。B 原 provider 只显式消费此 outcome，不将标准 wire 类型散落到 Loop。最小形状：

```text
RemoteTarget = {originSend: LocalIdentity, binding: FrozenBinding,
                remote: {contextId?, taskId?}}
RemoteCallInput = {call: LocalIdentity, target: RemoteTarget,
                   operationDeadline, abortSignal?}
RemoteCallOutcome = {
  observation: {target, current: known(TaskState) | unknown(reason),
                lastConfirmation?: {remote, state: TaskState, source,
                                    observedAt, messageId?}},
  result: terminal(confirmedState, supportedContent)
        | nonterminal(confirmedState, supportedContent?)
        | unknown(reason),
  localRelease: released | unknown(reason),
  observationAppend: confirmed(entryReference) | unknown(reason)
}
```

`LocalIdentity`/`FrozenBinding` 沿 E §5.3 的宿主身份，scope 无来源时拒绝，不能从 cwd 合成 projectKey。上述 known/terminal 等是本地判别语义，**不是新标准 TaskState 拼写**；具体标准枚举与内容字段由 E/C 锁。`localRelease` 由 E 本次连接/流 owner 返回，`observationAppend` 由 A 原 writer 确认，不由 E 自造 receipt；若组合调用面尚未锁，这两项由原宿主组合 owner 汇合，E 只交协议观察。它们确认的范围不超过本次本地资源与指定追加条目，不表示 remote 完成或业务已消费。

| 操作候选 | 有限返回/等待语义 | 原身份、效果和失败边界 |
| --- | --- | --- |
| `send(input)` | 接收 task/message 答复即分类并释放本次流；首链不用无限订阅等待 terminal。标准 direct message 与 task 分支分别处理，缺完成依据不转 terminal | E 唯一发送；发送前由原 owner 确认原 send 准入身份已保存，否则零发送。发送后 append 不确认时返回 unknown，保原身份不新建 ID 重发；已真实收到的远端 confirmation 不抹除 |
| `query(input)` / 首链的“等待” | 对已知原 task 发**一次**有 deadline 的只读 query，返回当前 terminal/nonterminal/unknown；不阻塞到业务完成、不另建 polling scheduler。INPUT_REQUIRED/AUTH_REQUIRED 立即返回等待含义；WORKING 等非终态同样有限返回。首链不另加长轮询/wait API | query 的 `call` 是本次本地调用，`target.originSend` 始终指向原 send，binding+remote 保留；taskId 未知或对端无查询能力返回不可核对 unknown，不 send 探测。自动 query 重试也为0，用户/原owner可另发有限 query |
| `followup(input, copiedMessage)` | 仅显式新输入触发一次标准续接，有限返回同 outcome；INPUT_REQUIRED 不是自动重发原 prompt，AUTH_REQUIRED 不用普通文本冒充授权 | 本次效果有独立 call 身份并引用原 originSend/同一绑定与准确 task/context；原 task 是否允许新输入按 E 固定规范验证，不猜创建新 task。发送准入和结果 append 规则同 send；失去绑定/原事实不能恢复则明确拒绝 |
| `cancel(input)` | 取消请求返回后按远端实际状态分类；未确认、拒绝、非终态与已确认取消分别保存。caller deadline 到期仅结束本地等待 | 不因 request 已发、本地 abort/dispose 或流 EOF 认 cancelled；取消结果 unknown 时仍可另次 query 原 task，零新任务发送。terminal failed/rejected/cancelled 均不是 completed report |
| 本地 `dispose` / deadline | 停本次接单与流、await 本地 disposer；已释放则有限返回。释放本身失败/无法确认则 localRelease unknown，保留原异常及 cleanup 失败，不称 drained | dispose 不隐式调用 cancel。实现须提供可取消、有界的本地 I/O；若现接口不能给有限返回及释放事实，拒绝该 capability，不用 Promise 永久挂住或 Promise.race 遗弃无主工作来达成表面超时 |

首链“等待”即再次显式 query，不承诺持久 waiter、自动唤醒父执行或冷 Promise 恢复。未来若需要自动 wait/stream，另锁原 host 调度/等待 owner、游标与有限 deadline，不能借本次接口先建 scheduler。后续 query/followup 必须重新从 A 原 validated 事实与可信宿主绑定解析 target，而非持有已 dispose 的 run handle；binding generation 已退役时明确不可用，不能迁到新 endpoint。

**确认与结果消费：**current unknown 不擦旧真实 lastConfirmation；该确认必须连同 remote 身份和当时标准 state 保存。observedAt 是本地观察时间，不作远端全序，迟到旧 generation/冲突状态先交 E 协议顺序核对，不覆盖新的绑定事实。只有 confirmed completed 且内容/usage 可无损映射、原追加与本地释放均确认时，才允许进入普通完成 report 分支；没有远端 usage 来源时不能为满足 SubagentReport 必填项造数，继续保留独立 outcome。failed/rejected/cancelled 由原结果 owner 显式消费终态；等待/unknown 只追加观察，不触发 `recordSubagentCompleted` 或成功 observer。entryReference 仅用于核对原追加，不由它推导全局 exactly-once。**重复 query 不再次消费同一终态是待实现、待验收门禁，当前追加观察和冷读均未自动提供消费去重或崩溃窗口保证。**须 A/B 联合锁终态消费身份及原持久记录位置，再验证并发 query、冷重复和 append-ack 丢失；未完成前不宣称终态已做到单次消费，不新增第二 ledger。

A 回交后已实读其末节并接受：`observationAppend.confirmed` 必须来自原 writer/commit 对准确条目范围的确认，void `recordSessionEvent`、远端答复和本地 release 均不能生成它。若复用原 `queryCommitEntries`，仍需完整核对 operation/input/expectedEntries，读到一条观察不等于完整提交。发送准入、观察追加、远端终态、业务消费及本地释放分别保留事实；direct message 不造 task。本地有限释放同样是新增门禁，deadline 字段存在不证明可有限释放或已排空。A 已完成的 Factory 最小接线属另一独立小项，本次 A2A 文档复签不改变其实现或验证结论。

建议锁定顺序：E 定标准 outcome/target 与有界 send/query/followup/cancel → A 定专用版本化观察及原追加/只读引用 → B 锁 Provider/Registry（按需）、SubAgentSession、OneShot 的显式 outcome 分支 → D 锁 fork/tool 结构化结果。B 不要求本小批改 Loop、原 sidecar operationLedger、ContinuationManager 或新增 task history；协调未锁前生产/测试仍为空。最小后续反例为：等待立即有限返回且完成/observer计数0；query不改originSend且send=0；send后append未知零重发；current unknown保旧confirmation；deadline/取消未确认不伪终态；重复query不重复终结消费；本地dispose失败仍保远端已知状态；远端usage缺失不填造report。每项用新定向验证，不重跑旧green充当协议认证。

## 最小验证与后续锁定

### 03:00 进程内 adapter：正常 submit 清理限定复签

#### Adapter 落盘后的执行与门控复签

已只读 `src/adapters/acp/AcpGatewayAdapter.ts` 全文及 `tests/adapters/acp/E-phase4-gateway-adapter.spec.ts` 当前7个用例，未改生产/测试、未运行动态或 strict。本次请求范围内未发现执行接线阻断，结论限下列调用边：

- `prompt:89`–`:100` 完整输入验证后先安装 active promise，再在 microtask 调 execute；同 session busy 标记持续到 execute 全部返回/抛错，避免同步 Gateway 回调重入。execute 中仅 `:109` 一处 submitTurn，无循环重提交，text/resource_link input 只传 message，未传附件，canPrompt/canElicit 均 false。
- `execute:111`–`:120` 逐事件校验原 runId，重复 terminal 留 problem，所有 error/agent_status 都明确 result_unknown；因此 gateway_delivery_failed 即使与成功 terminal 同时出现也不可能 end_turn。当前保守拒绝所有 status 的能力限制须保留，不宣称其他正常状态已映射。
- `:123` 使用同一有界 projection cursor；`:129` 顺序 await update。send 失败保原 cause，记录 problem 后不再投影/重发，但 for-await 继续消费原执行；iterator/finally 后续异常与原 problem 聚合保留。正常自然耗尽后才检查 problem、唯一同 run success/completed terminal 及 errors 为空，缺终态/旧 resultType/timeout/cancel/unknown 均失败。
- `dispose:149` 仅 idle 关闭本连接新绑定的 session，preparing/active 时明确拒绝；未调用借用 Gateway 的 root dispose。活跃取消/断连桥未因此交付，sendUpdate 若永久不结算也没有额外有限返回保证，不能声明本批已支持断连 drain。

专项源码的 update gate 证明发送阻塞时 prompt 不先返回且同 session 忙、另一 session 独立；send-failure case 有 finally gate，gate未开仍busy、一次send/一次submit且原cause保留。negative case覆盖status+success、缺/重复/错run及不支持终态。第7例用真实 `InProcessGateway/SessionRouter/AgentHandle` 包住受控 AgentSession，在原 session finally gate 未开前 prompt 不settle，正常与success后throw两分支均submit=1，后者要求 result_unknown且Router active run清空。它不是完整真实Loop/provider或官方ACP client。

E 交接运行状态为首轮7例6pass/1fail（受控real fixture缺setSessionCwd，已补）、strict0，随后 real Gateway 两分支定向仍在收集；B 本次未读取已退出运行工件，故这里只签当前代码与断言，不把正在跑或源码存在当通过，不重跑旧green。前文所有“有限正常清理、非全部资源receipt”的限制继续生效。

后续 E 回交真实 Gateway 正常 finally/success后throw 同用例两分支定向1/1 exit0（chunk2b7cbc）、借用 root dispose 计数受影响1/1 exit0（chunk4f7e7c）、两测试 strict exit0（session10332），均按 E 原执行交接登记，B 未另跑或将两分支加成两个独立用例。旧投影10/10（chunkf6ffd4）是另一专项，不合并 adapter 数量。

E 随后增加 `binding.uncertain`，B 已只读当前增量：prompt 在验证/绑定/busy检查后先拒绝 uncertain；已安装 active 的执行若抛错，catch 在 finally 清 active **之前**标 uncertain。因 execute 内含原 submit，这会保守隔离所有执行阶段失败，不能据 idle/busy已清推导原 timeout pump 可复用。预提交的坏输入检查在 active 外，不污染该绑定；不声称 catch 对每种失败都能证明宿主已 accepted。下一次 prompt 对同绑定直接 result_unknown、不会进入 execute；不自动 reset/query/重发，其他绑定独立。

unknown矩阵当前每项已增加第二次 prompt 拒绝及总submit=1断言；E 正在复验该受影响矩阵与 strict，B 此次仅签源码，不预记通过。借用 root fixture 当前明确 rootDisposes=0。uncertain 不增加新的业务history/registry，也不补取消/drain receipt；后续恢复仍须另锁原 run 查询与确认合同，不能靠清旗标恢复执行。其他正常屏障与有限资源范围限制保持。

最终退出补证：E.md §9及直接交接确认 uncertain矩阵1/1 exit0（session12975/chunk290ec7）、该轮strict0（session82059）。A随后指出的可变入口与并发dispose两项修复，B已读当前代码/新增断言：构造时复制Options顶层以固定projectKey及回调选择，newSession在await前快照cwd，prompt在microtask前快照sessionId；不是冻结借用Gateway内部实现的承诺。dispose缓存本次disposal，先closed再延迟closeBindings，后续调用等待同一次close结算并保留最终失败，不因closed提前返回成功。两新增反例分别验证mutated cwd/session/project不重定向、并发/后续dispose在close gate前不早返且close计数1。A该范围最终复签仍归A，B不代签其完整绑定范围。

运行结果仅按E已收集退出记录接收：新增两例2/2 exit0（session79134/chunk4d42fb）、最终双专项递归strict exit0（session4514/chunk5351b7）；E报告无活动exec。当前adapter9个不同case，分批验证不称最终全9重跑、不累计原矩阵子模式或重复运行。B未启动/轮询这些运行进程，只读生产/测试/E表后更新本表；先前失败史与标准互通/完整drain未验收边界保持。

按 E 请求只读当前 `InProcessGateway.ts:1588`–`:1858` 及 enqueue/status/timeout 原分支、协调03:00锁定与现纯投影；不改生产、不重跑旧 green。结论：**正常本地 submit 迭代器完整自然结束可以证明以下被 await 的原调用路径已经执行，但不是所有资源成功释放的通用 receipt。** adapter 自己的顺序 update 发送仍须全部 await，异常/提前 break/iterator.return/远程 EOF 不等同该证据。

| 精确位置 | 可用事实 / 不足点 |
| --- | --- |
| `:1610`–`:1614`、`:1663`–`:1664` | Host result.type=success 且 stopReason=completed 只形成候选成功；Gateway terminal 被延迟，不在 yield 时完成外层 finally |
| `:1746`–`:1776` pump finally | clear timeout；await 上传 lease.release（但错误仅日志）；await timeout/guard settlement（guard错误catch日志）；非timeout且同原fence才发送 deferred terminal；等待 pending registry writes 后 queue.close。该顺序避免 terminal 先于兼容尾事件，但不能把被吞掉的清理错误转成成功释放证明 |
| `:1780`–`:1797` 外层消费 | 耗尽 queue 后再 await registry writes，失败状态持久错误可 throw，registry append失败发布 error/result_unknown。必须继续消费候选 terminal 后的事件/错误，不能首个 terminal 就 return |
| `:1798`–`:1843` 正常 finally | retainTerminal、rejectPendingTurn、router.endTurn；非timeout分支 await pump（catch仅日志）、capturePostAgentSnapshot、completeSubmit；之后清 guard/abort reason、完成原 fence、releaseSubmitClaim/workspace/observation。这是原 turn 与本地 delivery/claim 清理调用路径，不是关闭 session/全部工具资源或冷持久 drain receipt；cleanup 若向外抛错，adapter不得成功 |
| `:1811`–`:1824` timeout | router.close + pump 在异步 Promise.all 中，外层不等待全部完成；timeout/error绝不映 end_turn/cancelled。原 deadline/abort/fence 存在均不能补全该事实 |
| `:1844`–`:1857` maintenance | afterTurnCompleted 以 void Promise 异步执行，catch仅日志；本地迭代自然结束不证明后台维护完成。snapshot helper也有内部catch，不以此签快照成功 |

**必须纳入 adapter 的失败门禁：**`:1678` 已有 Host terminal 时 pump 异常，`:1707` 选择 `gateway_delivery_failed`，通过 `emitGatewayFailureStatus` 发布 `agent_status`；`:1733` 只有尚无 Host terminal 才另发 `type:error`。因此“唯一成功 turn_completed + 没有 type:error + 自然结束”仍可能误报成功。adapter 必须识别原 Gateway failure status（至少 gateway_delivery_failed、turn_timeout、run_policy_stopped 及实际 error detail），或对未明确支持的 status 保持 unmappable，不能直接忽略 agent_status。纯 projector 当前对范围外事件给 unmappable；adapter 分流时不得丢此门禁。最小新增反例是原成功 terminal 已产生后原流再抛错，确认 delivery_failed 阻断成功且零重 submit。

本批正常 profile 可候选 end_turn 的条件是：使用已核的进程内 Gateway；同一原 submit 自然完整耗尽；恰一个、同 run 的 terminal/resultType=success/finishReason=completed；无任何原错误/失败状态、冲突终态、不可映射内容或发送失败；await全部有序 update；并且本次所要求的资源清理没有落入仅日志吞错而缺确认的能力范围。上传 lease release 的 catch (`:1753`–`:1755`)、guard/pump catch 说明“所有必需资源成功释放”不能仅凭 iterator 证明：首链应明确不开放依赖该未确认清理的输入/profile，若必须支持则由 E 另向协调提原 Gateway 传播失败/确认 Port 的精确小批，B 不跨写。text/resource_link首链没有上传输入，不因此扩为支持所有上传或工具 drain。

取消/unknown/timeout/缺 resultType 或终态均不猜标准 stopReason。普通单工具失败不自动改整 turn 状态，但其必需资源若无原 owner 的清理证明也不能声称完整 drain。B 对正常路径给的是上述有限静态复签，adapter 新门控动态仍由 E 本小批交付；不代签标准 ACP client、stdio、provider 或远端资源。生产/测试写集仍为空。

### E 准备与 rollback drain 的 B 只读复签

已按 E 交接读取其六个批准文件的准备相关增量、A 原 Factory 接线、原 `GatewaySessionResourceLeaseBundle`/`SessionMcpRuntimeRegistry` 与两个新专项。共享文件内其他阶段 dirty 不纳入本复签，不跨写、不重跑动态或 strict。

| 实际调用边 | B 复签与证据边界 |
| --- | --- |
| `createLocalGateway.ts:898` validateSessionPreparation / `:1611` prepareAcpSession → `ProjectRuntimeRegistry.ts:1423` → `InProcessGateway.prepareSession` | 原宿主解析 project/cwd，纯原历史读取拒绝已有 durable session；native layout 缺读能力明确拒绝。Gateway 对准备中/活动/已物化 session 拒绝，准备期间 submit/seed 拒绝；原 router.getOrCreate 只装配，不 dummy prompt。Gateway 新专项确认 factory gate 前准备不返回、冲突拒绝和零 turn；CLI 专项核冷历史条目不变、零 MCP/模型/工具效果。不是完整 ACP load/标准 new 验收 |
| 原 Factory → `ProjectSessionRuntimeBundle` → `SessionMcpRuntimeBundle.compose` | A 接线只传 strictPreparation；E strict 分支要求请求 server 物化、start ready、发现集合/顺序/status 正确，再纯映射固定工具。缺 discoverTools/容量/冲突/发现失败拒绝，普通 profile 保留原降级。配置仍在原 owner，ACP namespace/perSession 不替换全部 SDK/宿主配置 |
| `ProjectSessionRuntimeBundle.ts:730` catch → `resources.release()` → exact `registration.dispose` → `runtime.stop` | 原资源 bundle 逆序逐个 await，并在单项失败后继续释放其余 lease；per-session registration 捕获 exact entry，不按 sessionKey 误关其他 runtime。两个第二 server start/discovery 失败例均用 stop gate 断言 gate 未开准备 Promise 不 settle；another session stops=0，失败会话 lease 释放后总 sessionLeases=1（保留另一个会话），不是全局归零。单会话缺能力例 lease=0 |
| cleanup 失败与配置撤销 | 最后兼容收敛后，RuntimeBundle **仅 strictMcpPreparation** 捕获原错和 release 错并给 AggregateError/cause/errors/code=result_unknown；普通 profile 维持原 cleanup 日志后抛业务原错。ACP Registry 额外 closeSession 失败也聚合，不伪报 strict rollback 成功。Registry finally 只撤本次 entry、恢复原 cwd override；这不是远端效果回滚或持久业务收据 |
| `InProcessGateway.closeSession` → preparationDrains → router.close | 代码先 await 本次 prepare finally 的 drain promise，再调用原 close。该 promise 表示本次准备链返回/抛错，若 rollback unknown 不由它变成已释放。最终 Gateway 首例已增加 close gate：factory gate 未开 closed=false，prepare 后 await closing 且 router 无 session；按最终9例日志接收。seed 保护及 submit 在 beginTurn 前二次 guard 已读最终代码，当前没有单独 seed/跨 await 准入反例，不据最终版本通过泛称逐分支已动态覆盖 |

本范围未发现 B 执行接线阻断。初次复签时最终工件未到，测试 strict 尚在修正，原限制保留为过程记录；E 随后交回最终工件，B 已只读 `/tmp/E-phase4-prepare-tests.log` 末尾 tests=9/pass=9/fail=0/cancelled=0，并核 `/tmp/E-phase4-prepare-strict.log` 为0字节。E.md §7.2 与直接交接确认最终动态 session86503 exit0、递归两个测试入口 strict session25535 exit0，均已收集退出；空日志本身不推导 exit0，退出状态来源明确为 E 的原执行记录。最终测试已含 cold readTranscript 类型收窄和 close gate；首轮8/8及当时测试类型失败不被抹去、不多轮累加。B 未重跑。

E 最后兼容收敛回交后，B 再只读 RuntimeBundle catch，确认聚合错误分支受 strictMcpPreparation 限定；原 strict 资源复签仍成立。已读取 `/tmp/E-phase4-cleanup-final.log` 的受影响用例 tests=1/pass=1/fail=0，exit0 取 E 原 session5707；两测试递归 strict 再次 exit0 取 E 原 session86494（E.md §7.3 与直接交接，均已退出）。这是修改后仅受影响例复验，不称全9例重跑，也不累加为10个不同用例；普通 profile 的保原错误分支只读签代码，没有新增普通 profile 动态覆盖。

E 的 MCP runtime factory 是受控 fixture，D 的 SDK1.29.0/InMemoryTransport 是另一独立证据；二者不拼成一次全真实端到端。标准 ACP client/A2A peer 未安装未跑，stdio/真实 provider/平台/远端 drain 均未因本复签通过。A2A 未实施，B 本轮仅更新本表，生产/测试写集为空。

### D strict MCP 发现交付的 B 只读复签

已实读 D 表最新交付节、`D/artifacts/phase4-discovery-readiness-20261021/validation.json` 及两轮测试日志（均位于 `docs/architecture/runtime-review-20261016/` 下），并读取最终四文件 diff、相关原方法与新专项。本轮未修改 D/E 生产或测试，未重跑动态/strict。

| 核对边 | B 只读结论与限制 |
| --- | --- |
| `src/mcp/runtime/McpRuntime.ts` discoverTools → `src/mcp/client/McpClient.ts` listTools | Runtime 只对原 ready client 顺序发现；请求前/每项/await 后检查 signal，catch 优先抛原取消 reason，不将取消写成 error/late ready。Client 同一 signal 进入 SDK，取消前后复查且不写发现缓存。客户端 await 已结算不等于服务端 handler 或进程已排空 |
| McpClient.callWithReconnect 的新可选 signal | 只有 listTools 给 helper 传入 signal；原 catch 日志后、旧 reconnect/timeout 分类前 throwIfAborted，避免已取消发现被归类 timeout 而回收 transport。callTool 调用没有新增该参数，普通未取消分类及既有重连策略保留；不由本复签扩展其安全重试范围 |
| Port 与 Bridge | discoverTools 是原 McpRuntimePort 的可选能力，未新增 runtime/registry；createMcpToolDefinitionsFromSpecs 同步 structuredClone 后复用 buildToolDefinition，不再次发现/启动/执行工具，后续执行仍经原 runtime.callTool 与原权限 owner |
| 竞速与资源 owner | 上述新增 diff 没有 Promise.race、新 retry/timer 或第二资源 owner；没有以发现取消调用全局 stop/关闭其他 session。原 timeout 的既有 transport 回收分支仍存在，不能把它当本批新增 drain 或 A2A cancel 实现。exact registration.dispose/lease.release 和失败装配回滚仍由 E 原装配专项证明 |
| 动态证据范围 | 4 个不同用例：首轮 3 pass/1 fail，helper 修复后仅原失败 SDK 用例 1 pass；不是最终代码全量 4/4 重跑，更不是 5 个用例。validation 记录最终递归 strict exit0。真实 SDK 1.29.0 + InMemoryTransport 测试在客户端取消拒绝后才 release 服务端 handler，明确不证明 remote drain；没有 stdio 子进程、ACP/A2A 标准互通或 provider 认证 |

本复签范围内未发现 B 执行接线阻断；只认可发现结果、取消传播、纯映射与原 owner 边界，不代签 E namespace/配置回滚/exact lease 释放。A2A scope 仍缺选定宿主授权 Port，不能冻结 shape 或以默认对象当 grant。B 本轮生产/测试写集仍为空。

本批仅只读源码与文档核对，未运行测试、标准 client、peer 或 provider；未重跑阶段3 green。建议下一批锁文件后只新增本次协议行为验证：

- ACP：一次 submit/同 session busy；terminal 前 trailing update 与原正常 cleanup 双 gate；精确 run cancel/无活跃 no-op/晚到旧请求；disconnect→原 run query/gap/缺能力；timeout 不伪报 drained；一次响应与 notification 零响应。
- A2A：真实选定标准 peer 的 send/query/terminal；同 context 多 task；unknown 零重发；INPUT_REQUIRED/AUTH_REQUIRED；远端取消确认与本地释放分别设 gate；启动/断连/卸载/替换四场景。
- 标准 client/peer 本地 wire、受控 fixture、真实 provider、Linux/Windows、重启与冻结旧 peer 分栏。首批没有上述新互通工件，不把旧 Stage3 13/13 或 Module 拒绝迁作协议通过。

拟后续 writer：E 独占新 adapter/标准 wire/公共 Gateway 类型与装配；A 保持 Host/Session/AgentHandle/持久关联；B 保持 `src/agent/loop/AgentLoop.ts`、`src/agent/loop/model/streamModelResponse.ts`、`src/agent/sub/SubagentProvider.ts`、`src/agent/sub/SubagentContinuationPort.ts`、`src/agent/sub/SubagentContinuationManager.ts` 的既有执行边；C 保持 model/usage 来源，D 保持 permission/tool/MCP 实际资源。此列表只标责任归属，不授权修改整批文件；实际增量与测试路径由协调逐项锁定，**当前生产/测试仍为空**。

阶段3边界继续保留：deadline 取原绝对最早值、queued/warm/cold 不延长；start 幂等与等待仅有限 process-local/原持久能力，非跨冷 exactly-once 或业务已消费确认；累计树 tokens/cost 预留与退款未有 Port，不宣称可用。A2A/ACP adapter 不得用新重试、历史或调度层补造这些能力。

本批文档验证：逐符号读取上述现有调用两端；新文件 `git diff --no-index --check /dev/null docs/plan/phase-4/B.md` 无空白诊断（exit 1 为新增文件差异），未运行生产/测试命令。

## 03:30 取消确认：B 精确执行提案与协调锁（B 仅文档）

本批沿既有原运行核对，不改生产/测试。工作树仍为 `standalone_alpha1_clean_1009`，HEAD `7e491d138400f6da9516d8dbaf35bc51faad9c52`；保留共享 dirty。已向 E/协调交付下列唯一候选，取代两个 execution/delivery 分量及修改旧 complete 参数的候选。`get_goal` 实际再次返回旧 P0-18 objective、status=blocked、tokensUsed=1997978、timeUsedSeconds=9804，未恢复/新建/假完成；不影响本批已授权文档。

### 现状：请求、宿主终态、原清理是不同证据

| 原调用边 | 实际 await 与不能推出的事实 |
| --- | --- |
| `InProcessGateway.abortTurn:2002` | 先读 Router run、写原 abort reason，再精确 cancel fence，await router.abort，最后按 session 重新 waitForCompletion。最后一步没有保留原 handle，存在重新取身份窗口；返回 void 没有终态/失败清理分类。不得把这条旧接口直接包装成确认 |
| `SessionRouter.abort:268` → `AgentHandle.abort:209` → `AgentSession.abort:329` | Router async 方法体只同步调用 handle.abort；Handle/Session 传 abort signal、改变状态，不 await 执行。状态 aborted、signal.aborted、已送取消都不是排空证据 |
| Gateway pump `:1523` 的 `session.submit` | 此 session 是 Router 返回的原 AgentHandle。Handle yield* 原 Session.submit，finally 释放本地 active run；Session yield* TurnRunner，原 TurnRunner 消费及 return/drain 执行 generator，再 await memoized hostFinalize/hostSettle，持久提交和宿主 result 仍属原 owner。adapter 不生产另一个终态 |
| pump catch `:1676`，finally `:1746` | 已有 Host terminal 后仍可能失败，仅发布 gateway_delivery_failed status；catch 后 pump 可以 fulfilled。finally await lease.release（吞错）、timeoutSettlement、guardTripSettlement（吞错）、pending registry writes，末尾才 pumpFinished/queue.close。pumpFinished 单独不证明无失败 |
| 外层正常 finally `:1798`–`:1843` | retainTerminal/rejectPending/endTurn 后 await pump.catch（吞错）、capturePostAgentSnapshot（内部吞错）、completeSubmit，然后旧 fence.complete、releaseSubmitClaim/workspace/observation。旧 done 早于后三项；清理任一向外抛错还可能跳过旧 complete。正常确认不得直接升级旧 done |
| `GatewayTurnReplacementCoordinator.completeSubmit:164` | 普通无 replacement 为 no-op；accepted replacement 的 close/finalize 失败被 catch，只恢复 phase=submitting 后 return。await void 不证明替换事务成功。本批仅 replacementClaim=none 可获正常路径确认，claimed 恒 unknown，不扩写 Coordinator |
| timeout `:1362`–`:1420`、`:1811`–`:1824` | 记录 timeout/error 后先关闭 queue；外层仅启动 router.close 与 pump 的 Promise.all，then completeSubmit，catch日志，不 await 全部。即使 EOF、旧 fence complete、Router active 已清，原 pump/close 仍可活跃，确认恒 unknown |
| Router.close → beginEviction `:507` → AgentFactoryProvider.remove `:98` → AgentRegistry.remove `:84` | 原 close 通过 remove await 同 handle.dispose 与 registration.dispose；Handle.dispose 等 admissionTail、无 active run、queued pump、onDispose，并聚合部分错误。它不是普通 cancel 必经边；timeout 的异步 close 也不因此变成已等待。不得为获得取消标签额外 dispose 借用 session/root |

TurnRunner `:631` 的 generator 清理在已有 loopFailure 时、`:685` 的 closeSteer 在已有 failure/error/aborted 时仍可日志后压下额外错误。快照、后台 afterTurnCompleted 亦非强确认。故下列 normal_path_completed **只表示受限普通 text/reference profile 的 Gateway 原执行消费和限定本地清理路径完成，不是全部工具/进程/远端资源释放或持久业务消费 receipt**。本批不扩 A/Loop，不以空 errors 补造那些证据。

### 唯一候选接口与原 handle 结算

```ts
type GatewayTurnCleanupConfirmation = "normal_path_completed" | "unknown";

// Gateway 公共类型上的可选能力；Remote 不实现、不转译旧 abortTurn。
abortTurnWithConfirmation?(input: {
  sessionKey: string;
  runId: string;
  reason?: string;
}): Promise<{
  sessionKey: string;
  runId: string;
  request: "requested" | "no_active_turn" | "turn_mismatch";
  cleanup: GatewayTurnCleanupConfirmation;
}>;

// 原 GatewayTurnCompletionHandle 仅追加可选字段。
readonly confirmation?: Promise<GatewayTurnCleanupConfirmation>;

// 原 GatewayTurnCompletionFencePort 仅追加可选能力。
capture?(sessionKey: string, runId: string): GatewayTurnCompletionHandle | undefined;
settleConfirmation?(handle: GatewayTurnCompletionHandle,
  outcome: GatewayTurnCleanupConfirmation): void;
```

原 MutableCompletionHandle 保存本次 confirmation resolver；仍只有既有 bySession Map，无第二 registry/history/ledger。capture 同步返回相同 runId 的原 handle；settle 只结算所持 exact handle，单次/幂等、同步不抛，不查当前 session、不删除新 handle。旧 done/complete/waitForCompletion/abortTurn 行为及旧注入 Port 兼容。缺 capture/settle/confirmation 不回退到按 session 等旧 done，只能 unknown/能力不足。

新方法入口在首个 await 前 capture 原 handle、snapshot Router run。Router 无 active 返回 no_active_turn/unknown；不同 run 返回 turn_mismatch/unknown，二者不取消任何运行。相同 run 才写原 reason、调用精确 fence.cancel；随后再次同步检查 Router run 仍等于输入才调用 router.abort，避免 AbortController.abort 的同步监听器重入后误取消新 run。若 fence 已请求取消而重入使 Router 变更，不再 abort 新 run；按协调末节最终锁返回 turn_mismatch/unknown，不等待新 run，不因旧 signal 已发冒清理。此前 B 交 E 的 requested 候选在此被最终锁覆盖。身份仍匹配时只 await 捕获的旧 confirmation。Router abort throw 保原失败向外传播，adapter 归 unknown；不偷偷把异常变 requested 成功。pre-fence 仅能对仍匹配 Router 的原运行发取消并返回 requested/unknown，没有 exact confirmation 不能声称已清理。

确认生产者只有原 submit 生命周期：在 reserveCompletionFence 成功后覆盖其余整个生命周期的最外 try/finally，初值 unknown，最终 settle exact handle；不能只包现 `:1780` 的消费 finally，因为 `setSessionCwd`、observation.retainProducer、turnEventCoordinator.start 等 pump 前步骤也可抛。releasePreflight 同样在 finally 结算 unknown，保存原 handle 后再清局部变量，不以旧 complete 成功冒正常。正常路径只在下列条件全满足、限定释放调用返回后置 normal_path_completed；任何 throw 由最外 finally 结算 unknown，不悬挂新确认，不改变原 throw/日志语义。

- 原 queue for-await 完整自然耗尽，并完成消费后的 pending writes/status 检查；提前 return/break/consumer throw 永远 unknown。必须显式记录正常耗尽标志，不能从 outer finally 被执行推导。
- 非 timeout，pumpFinished，原 pump 已被 await 且无 pumpFailure。pump 主 catch 即使转 status 后 fulfilled 也置失败；外层 pump.catch 捕获 rejection 同样置失败。
- 原 registryPersistenceFailure/statusPersistenceFailure 均无；lease.release/guard settlement 等本次限定清理 catch 增加局部失败 marker，不能只日志后正常。timeout/guard 导致的 unsupported profile 保守 unknown。
- replacementClaim=none；本批不为 completeSubmit 内部吞错新增协议。若需要替换确认，另锁原 Coordinator owner，不能据 no-throw 泛化。
- 外层原 retain/reject/endTurn、completeSubmit 的限定调用、releaseSubmitClaim、releaseWorkspace、releaseObservation 全部返回后才置正常；旧 fence.complete 保持既有时序。snapshot 成功及 afterTurnCompleted 后台维护不在确认范围，不等待维护、不称全资源释放。

normal_path_completed 本身不等于 cancelled。确认不持有/等待 adapter prompt Promise，不在 submit 内等待自己的 confirmation；adapter 持续消费原 submit，原 producer 最后 settle，避免自等待环。没有额外 timer、Promise.race、后台补查询或第二次 submit。

### Adapter 消费与三类结局

正常取消：现有 active slot 入口固定原 runId，保存本次 cancel Promise；cancel notification 无返回体。原 prompt 必须完整消费、await全部顺序发送和本次确认；唯一同run terminal 的 resultType=aborted、finishReason 属 aborted_streaming/aborted_tools，加 requested/normal_path_completed 且无失败status/error/发送问题，才候选 cancelled。真实 success/completed 自然竞争胜出仍按正常成功门禁 end_turn，不因取消请求改写宿主分类；取消侧 unknown/noactive 不制造 cancelled 或冒已确认可复用。

timeout：即使旧 fence 已 complete，新确认仍 unknown。prompt 持续原 iterator；原 pump/close 不可证实就保留 uncertain binding、拒绝下一次 prompt，不清旗标重试。adapter 不等待一个被旧 done 伪装的 drain。

断连：发送已失败则停止进一步发送，仍消费同一个原 iterator并等可得的原确认；没有对断连客户端的成功响应。缺/失败确认或发送失败保持 unknown/uncertain，不重发/重 submit。永久未结算的 sendUpdate 仍需真实 transport 的失败/关闭语义，当前进程内 proposal 不声称有限断连处理。prompt active 尚未 submit 时 cancel 可阻止提交并明确 unknown/能力不足；已 submit 而尚未 fence 的缺口也是 unknown，pre-admission terminal 缺 resultType 不补造 aborted。无 active/迟到旧run 均 no-op，不影响新 run。

### 最小 writer 与新增反例

协调已在 README 末节“取消确认实施锁定”批准 E 唯一生产 writer：`src/gateway/protocol/types.ts`、`src/gateway/client/InProcessGateway.ts`、`src/gateway/client/GatewayTurnCompletionFencePort.ts`、`src/gateway/client/GatewayTurnCompletionFence.ts`、`src/adapters/acp/AcpGatewayAdapter.ts`。仅这五处；不改 Remote/Router/Handle/Factory/TurnRunner/ReplacementCoordinator。最终锁定新专项为 `tests/gateway/E-phase4-cancel-confirmation.spec.ts` 与 `tests/adapters/acp/E-phase4-cancel.spec.ts`，覆盖此前 B 建议路径。B 仍只写本文，待 E 交付后只读复签 finally 所有出口、失败 marker 与同 handle 确认，不新增 B 生产或重复测试。实施已授权给 E，本文不将待交付代码/测试预记通过。

首个真实 Gateway 反例：使用原 InProcessGateway/SessionRouter/AgentHandle 和受控 AgentSession（不是完整 provider），原 submit 进入后发 exact run cancel；Session 收到 abort 后在 finally hold gate 阻塞，主动保持原 iterator consumer 工作。gate 未开时确认 Promise 与 prompt 不得 settle，submit=1、同 session 仍 busy；开 gate 后原 terminal aborted、原 finally/发送均完成才确认 normal/cancelled。独立发送 gate 证明 Gateway 确认不替代 adapter 发送确认。重复 cancel 只共享原 handle、不重新执行。

仅新增相关负例：timeout 在 pump gate 未开时旧 done/EOF已结束但新确认unknown；drop consumer/普通 cleanup throw 结算unknown不悬挂；pump catch转status后fulfilled仍unknown；旧run/mismatch不abort新run、abort listener同步重入不误伤；缺 capture/confirmation/pre-fence不猜取消；自然success竞争保success；claimed replacement保unknown。新用例按两个专项定向运行和递归类型检查收集实际退出，不重跑准备/投影/adapter旧green充数，不安装标准包，不提交/部署。本批未运行上述测试。

本次文档检查 `git diff --no-index --check /dev/null docs/plan/phase-4/B.md` 无空白诊断，exit1 表示新增文件差异；B 生产/测试写集为空。原型/协议/官方 client/真实 provider 证据均未因此新增。

### 03:30 实施后第一轮 B 只读复签

已按 E 交接只读锁定五生产及两个新专项全文/相关 submit 段，未写生产或测试，未运行/代 poll E 的动态或 strict。下列行号为此次所读版本；E 后续修复和新增用例另记，不把在途工件预记通过。

| 原实现 | B 结论与限制 |
| --- | --- |
| Fence `:16`–`:25`、`:51`–`:57`；Port `:6`、`:19`–`:20` | 同 MutableCompletionHandle 新 Promise/resolver；capture 比 runId 返回原对象，settle 不查 bySession，不删新 run；原 Promise resolve 天然单次/幂等。仍唯一 bySession，旧 done/complete 未升级或改时序，可选 Port 保旧注入兼容 |
| InProcessGateway `:979`–`:997`、`:1095`–`:1883` | confirmationHandle 保留原对象，不随 releasePreflight 清 turnCompletion；最外 try 在 reserveCompletionFence 前，finally 用该对象结算，覆盖 sdk/preflight、observation retain、pump 构造前 throw。releasePreflight 先 unknown，最外二次 settle 同 Promise 仍幂等。retainProducer 失败的专项仅证明 unknown 不悬挂；此路径原 Router/资源未因此保证释放，不能提升为资源回滚验收 |
| `:1266`–`:1296`、`:1687`、`:1766`、`:1772`、`:1846` | pump 主 catch 即使转换 status 后 fulfilled 仍失败；lease.release、guard settlement/abort、post snapshot failed/throw、pump rejection/catch 均有局部 marker。registry/status 原失败 marker 保留。既有 refreshConfig fallback、context_budget 后台诊断持久化及 afterTurnCompleted 不据此认证全部资源/后台成功 |
| `:1791`–`:1816` | 新 void pump.catch 标失败并 close queue 是必要防漏边：若 pump finally 在原 queue.close 前 reject，消费者卡 queue.next，原外层 finally/确认原本到不了。该 catch 只唤醒原消费者进入清理，正常分支仍 await 原 pump，并以 marker 与 !pumpFinished 阻断 normal；没有 race 遗弃执行。新增独立反例确实使 isCurrent 在 pump finally 抛错 |
| `:1817`–`:1883` | consumedNaturally 只有完整消费及后置检查后置 true；return/throw 不能 normal。normal 在 releaseObservation 后且要求 pumpFinished、非timeout、失败 marker 空、registry/status无失败、replacementClaim=none；completeSubmit 内部吞错因此不外推。timeout 仍旧异步 close+pump，最外仅 unknown，旧done早完成不改变确认 |
| abortTurnWithConfirmation `:2028` 起 | Router noactive/mismatch 零abort；缺 capture/confirmation/settle 明确 CAPABILITY_UNAVAILABLE，不猜 pre-fence。同步捕获原 handle，cancel后复核 run 阻断 AbortController listener 重入误伤，随后只 await原 handle.confirmation，不按session重取。旧 abortTurn/Remote/Router/Handle 未因本批改动 |
| adapter `:106`–`:143`、`:146`–`:201` | active固定run、started早窗零submit拒绝、重复cancel复用本次Promise、cancel不等prompt；真实aborted两stopReason加同run requested/normal、无status/error/send问题和完整消费才cancelled。自然success保end_turn，active dispose仍拒绝。发送永久pending/断连有限处理及wire通知零响应未验收 |

发现局部 P2：首版 adapter 确认同身份却 cleanup=unknown/request=mismatch 时，原 terminal success 会 end_turn且未标 uncertain，后续可再次 submit。已交 E/协调。E 在 `:192` 加非 requested+normal 标 uncertain，扩原矩阵 success-unknown/success-mismatch，断言 end_turn 后第二 prompt result_unknown、submit=1；主消费路径修复源码已核。但同一 P2 还有尾窗：execute 检查时无 cancellation 并 return 后，active.promise 的 adoption/外层 prompt await 尚未清 active；此时 cancel 新建确认不再经过 execute 的隔离检查，cancel 自身只 await 不检查结果。建议让 cancellation Promise 自身核身份及 unknown 隔离，覆盖迟到结果；原成功分类保留。已再次交 E，未把主路径定向通过当尾窗关闭，P2 整体暂开。

当前运行结果仅按 E 原执行退出交接登记：首轮两新专项 8/8 exit0（session86442/chunk4fd46f）、递归 strict exit0（session79561/chunk6b72e7）；新增第9独立 pump-finally rejection 仅该例1/1 exit0（session83316/chunkc56c4c），其后 strict exit0（session27703/chunkd27067）；主路径修复后的自然success矩阵1/1 exit0（session26948/chunk11edf3）、strict exit0（session10355/chunk07a30a）。不是最终全9重跑，矩阵分支不累加为独立用例。lease release失败/claimed replacement新case仍在途，guard/snapshot仅代码复签。没有官方client/真实provider/full drain新增证据。

随后 E 已按尾窗建议修复，B 实读 adapter `:119`–`:125`、`:139`–`:157`：cancellation Promise 自身 then 核 session/run，错身份先置 uncertain 再抛错；非 requested+normal 同样隔离。prompt finally 若有本次 cancellation，先 await 同 Promise、失败保 uncertain/日志后才清 active；若无 cancellation，检查至清 active 之间无 await，不再留原窗口。cancel 从不等待 prompt，重复调用复用同 Promise，没有自等待环。主消费期间仍按原结果分类，尾窗自然 success 保 end_turn，不把 unknown 改 cancelled。新独立 EOF 双 queueMicrotask(cancel)+确认 gate 用例确实针对该窗口，门控期间第二 prompt SESSION_BUSY，释放 unknown 后 end_turn、再 prompt result_unknown 且 submits=1。**原 P2 主路径及尾窗代码层均关闭，本次限定复签无新增局部阻断**；动态 session66084/strict87810尚待退出回交，未预记通过。

新增 lease-failure/claimed 共享一个独立case的两分支已读：原上传 lease.release 抛错时走 marker，claimed replacement 即使 completeSubmit no-op 也只 unknown。E报告首轮fixture缺projectKey导致 PROJECT_NOT_FOUND，已补固定projectKey；保留此失败史，尚不预记修后动态。guard/snapshot无独立新增动态，仍只签代码。

最终退出回交及 E.md §11/§11.1 已实读：lease/claimed 修后定向1/1 exit0（session19421/chunk793ab3）；自然success矩阵及EOF尾窗2/2 exit0（session26091/chunk7202d4，错身份由cancel结果链抛unknown）；双新专项最终递归strict exit0（session68385/chunkadb5c6）。退出来源为 E 原执行记录/直接交接，B 未代跑或代poll，不从无输出自行推exit0。首缺projectKey失败（session20395/chunkba26e9）继续保留。当前实际11个不同case（Gateway7、adapter4），首8全跑加新增/影响定向，不称最终全11重跑。

E明确本轮未另存raw log路径，可只读汇总工件为 E.md §11.1；以上退出来源为 E actual write_stdin 记录，不伪造原始日志。尾窗首修退出另补 session66084/chunk479ce2=2/2 exit0、strict session87810/chunk8279fd exit0，随后错ID处理改到cancel自身抛unknown后的最终结果仍以上 session26091/68385为准，不累加计数。全部进程已退出，无需等待旧会话。

**最终 B 限定复签：P2 主路径及尾窗关闭，完整 fence 生命周期、同 handle 确认、失败 marker、原 pump 等待和 adapter 消费/发送/复用门禁范围内无剩余局部阻断。** 确认仍仅 normal_path_completed；timeout实际排空、retain/setup失败的完整资源回滚、guard/snapshot动态、官方client/wire、断连/active dispose/permission及真实provider均不因本复签获得验收。B 本批唯一写本文，生产/测试写集为空。

## 04:00 权限桥：B 取消与消费等待只读复签

按 E/协调授权仅核 `AcpGatewayAdapter.ts` 新增 callback/cancel/消费互等边及 `E-phase4-permission-bridge.spec.ts`，不代签 D 权限关联/授权、A 准备生命周期或标准协议。已读 README 04:00/准备事实锁。本轮不改生产/测试、不重跑旧 green；E 首版动态仍在增补，只读源码存在不记通过。

首版读到的正常等待关系：本 prompt 有界 permissions Map 保存 controller/task，seenPermissions 去重且有容量上限；permission_request 启动异步 task 后继续原 consume，没有在事件处理里 await client callback。外部 cancel 安装原单次 cancellation Promise，先 stopPermissions 同步 abort 所有本次 controller、沿原 binding deny（不等 callback task），再 exact abort确认；prompt 保持原消费，execute/外层 finally 最后实际 await pending.task。callback 的 cancelled 分支先 deny，再 launch cancel而不 await cancellation，因此 task 不等原确认/消费，不构成自环。callback 不响应 signal 仍会等待，不能假完成或承诺有界取消；本批没有 race 遗弃。已读真实 Hook/Bus/ToolRuntime 联合 fixture 的主动cancel gate，尚不等完整真实Gateway/provider或wire互通。

首签两项局部阻断已交 E/协调，以下行号为首版所读：

- **P2 准备等待后的取消窗口**：`:121` 已 active.started=true，`:186` await reconnectInteraction；期间 cancel可对尚未submit的run返回no_active/unknown。连接返回后`:195`未检查active.cancelRequested仍submit，原单次cancel不会再发，可能在取消后新执行。最小修复为await后/submit前检查同active取消失效，明确能力/unknown拒绝且零submit，不补造cancelled。新增reconnect hold gate→cancel→release反例。
- **P2 发送失败与权限callback互等**：`:228` sendUpdate catch只置problem继续consume，`:239`到EOF才stopPermissions。已有callback按契约等待signal，原tool等待审批，iterator等待tool；信号却要等EOF才发，形成consumer→tool→callback→EOF的循环，不能归为callback恶意不响应。最小修复在发送失败及其他终止problem时立即launch现单次cancel（consumer不await确认），先signal+原deny解除等待，再继续消费并在末尾await原任务/确认。新增pending callback+发送reject gate，要求原等待结束、prompt unknown/零effect、绑定禁复用。

两项均只涉及 E 已锁 adapter/新专项，无新owner/registry。B 暂不对04:00首版给无阻断结论；03:30有限取消复签历史不回写为权限桥已通过。其余旧领域/后台资源吞错与标准互通限制保持。

E 随后修复两处，B 已读最新代码：reconnect 后 `:197`–`:199` 在 submit 前重查 active.cancelRequested/同active，明确能力拒绝且零submit；独立 reconnect gate 定向1/1 exit0取 E 回交 chunk57f1d6，未代跑。第二处以局部 cancelDelivery launch 既有 cancel，错run/status/unmappable/send失败时立即触发；没有在consumer里await cancellation，原consume继续，stopPermissions先撤signal/deny，原确认只在后续既有屏障等待。因此新增权限等待不会因send错误等EOF后才失效，正常发送仍顺序await，失败后不补send/submit。两项代码层已修，未发现新增自等待环。

发送反例曾在编辑中被B读到临时版本（仅外部主动cancel，未触发真实send失败），已立即反馈；随后实读最终形状为fixture的send-failure使第二个sendUpdate抛错，callback已进入后用真实tool_progress触发该update，无外部cancel。断言callback收到signal并真实settle、effects=0、原prompt result_unknown及下一prompt拒用；不把临时未完成用例当最终覆盖。其动态退出/最终strict尚待E回交，不预记通过。此专项仍是原Hook/Bus/ToolRuntime加受控Gateway，不称完整真实Gateway/provider。

E回交发送反例实际1/1 exit0（chunkb2d670）；B再次实读 fixture `:92` 确实第二update throw、用例 `:198`–`:213` 无外部cancel且tool_progress已补createdAt。两项04:00 P2代码层均关闭，本次callback/cancel/消费互等限定范围未发现剩余局部阻断。strict曾报tool_progress缺createdAt及无answerer fixture缺shell必填字段，E正在只修fixture类型，最终strict尚待退出，不能以动态通过覆盖类型失败；B未重跑/代poll。主动client cancelled及晚到原request失效的新用例仍由E/D按其范围收证，不据源码新增数量预记通过。

最终 E 直接回交：适用双入口 `tests/cli/E-phase4-acp-mcp-prepare.spec.ts` 与 `tests/adapters/acp/E-phase4-permission-bridge.spec.ts` 递归 strict 实际 exit0（session23596/chunkadf202），覆盖此前fixture缺字段修正后的类型检查；保留首SDK fixture失败及strict缺字段过程，不用最终0擦除失败史。发送失败1/1 exit0为 chunkb2d670，重连1/1为 chunk57f1d6；本次发送case无持久raw文件，来源仅 E 原exec回交，B未独立读raw、运行或代poll。另两项D分支2/2取 E 已回收session75195/chunk2c03df（结果chunk92f4c0），只登记其来源，不代签D权限结果或扩大本组覆盖。

已读最终 adapter `:211` 新增 active.permissionError 门禁：本prompt已有权限错误时，后续permission_request走原deny，不再启动client callback；没有新增等待Promise或改变单次cancel/原consume的等待方向。缺关联矩阵追加no-live仍在最小两例复验，未预记通过；此次strict0不外推后续在途改动全已验证。

**04:00 B 最终限定复签：重连取消后提交窗口与发送失败/待答callback互等两项P2关闭；本次新增callback/cancel/消费等待及unknown隔离范围无剩余局部阻断。** 实际callback须响应signal并settle，永久不响应仍不承诺有限返回；正常确认不升级全资源receipt，不代签准备profile/组织权限、标准wire、active dispose/断连或真实provider。B唯一写本文，生产/测试写集为空；文档no-index空白检查无诊断（exit1为新增文件差异），没有为生成raw重跑green。

最后 E 直接回交：no-live/permissionError 受影响两例实际2例 exit0（session82823/chunkcb4c54），含全部最终改动的双专项递归strict exit0（session4975/chunka623de）；E说明已登记其表§12、全部exec已退出。此补记覆盖上文两例在途状态，来源为 E 原工具退出回交；按要求B未再次读取源码/E表、未读raw、未运行或代poll，不将该补记冒独立动态验证。B两P2有限关闭结论保持，D最终复签仍由D交付，不据此扩大整批验收。

## 04:30 active dispose：B 首版只读等待边

按协调 README 末节锁定，只读 E 原 adapter 首版及准确新增专项路径，不改生产/测试、不重跑旧green。首次读取 `tests/adapters/acp/E-phase4-dispose.spec.ts` 返回尚不存在；E已说明专项仍在补，不能预记动态或strict通过。下面是首版代码有限复签，非整批验收。

| 首版边 | B 核对 |
| --- | --- |
| dispose `:378`–`:384` | 非async方法同步closed、capture本连接bindings/active与preparing，宿主调用延至已缓存同disposal的微任务；后续同Promise，无closed早返成功 |
| closeBindings `:390`–`:409` | bindings.map每项先调用cancelActive才await本项allSettled，各项取消并行启动；一项cancel gate不挡其他项收到取消。allSettled收全部binding/prepare失败，不短路丢其他session |
| cancelActive `:174`、各内部调用 | 与公开cancel的requireReady分开，仅消费已捕获binding/active；closed不阻原取消，未按session再找新run。沿原单次cancellation先失效权限/deny再精确取消，不等prompt/finished |
| prompt `:133`–`:159` | 新finished覆盖完整prompt finally，dispose同时等取消、原active.promise和finished，不把execute返回当外层finally完成。prompt/callback仍不等待disposal，callback task不await原取消确认，未发现直接自环；不响应signal/send仍可等待，不增加有限保证 |
| safe gate `:391`–`:406` | 无active的uncertain绑定不当idle关闭；已submitted active须原requested/normal确认才exact close，unknown保留并聚合失败。close只是原session close范围，不释放借用Gateway root、不扩全资源receipt |
| admitSession `:98`–`:120` | 准备Promise在host调用微任务前加入本连接最多128集合；closed后分配完成及prepare完成均exact close、await后不publish。dispose等待所捕获实际preparation/cleanup Promise；准备失败保原错，不另建业务registry |

已交 E 一项行为边界：尚未submitted的prompt若被本次dispose阻止，其原CAPABILITY_UNAVAILABLE rejection当前也进入聚合，因此即使exact session close成功，dispose仍可unknown失败。这是首版保留所有失败的实际行为，不能无说明称该分支dispose成功；E可按锁保原错并专项断言，B未据此要求改变业务语义。当前上述源码未发现明确新增等待阻断，待 E 具体专项/退出工件后定向复签；A的exact binding/资源范围仍归A，不代签标准transport或断连互通。

### 新专项落盘后的 B 源码复签

已实读新增dispose专项首4个case及最新adapter门禁，不运行动态/strict。dispose `:382` 同步给捕获active置cancelRequested，早于执行微任务，避免等待closeBindings微任务才阻提交；admitSession `:118` 在preparation await续体再查closed，避免已发布binding但Promise adoption尚未回调用者时返回成功。该尾窗dispose能同时捕获已发布binding与尚在Set的preparation，closed后没有新准入，未见遗漏新的准备任务。

专项源码的证据形状：首例原InProcessGateway/Router/AgentHandle加受控Session，两个abort均须在两个finally gate释放前观察，验证取消并行启动、closed公开入口拒绝、内部取消仍可运行；另一连接未close且仍能prompt，borrowed root计数0。第二例callback实际signal退出及cleanup gate未开时不close、迟allow计数0。第三例allocation/preparation/prepare-failure/close-failure四分支等实际exact cleanup，失败保原错，prepare失败不追加adapter盲close。第四例unknown与normal并存，只close确认normal的独立session，同次dispose共享Promise/最终同错误。

上述4case只是本次读到的断言，不预记运行通过；首跑session84590/strict69332按E仍在途。E确认尚未submitted早窗的原CAPABILITY_UNAVAILABLE继续聚合为dispose unknown是有意保原错，另承诺独立早窗case尚待补，B不要求改生产错误语义。**本次新增取消/prepare等待边源码范围未发现局部P问题**；不代签A exact owner/全资源释放，不把受控Session算完整Loop/provider或标准transport。

E首轮实际退出回交：4/4 exit0（session84590/chunk38044e）；首strict exit2（session69332/chunk81d787），E说明两处fixture类型错误已修，保留失败史，不用动态green覆盖strict失败。B已实读新增第5个独立早窗case：prompt后同栈dispose，要求原prompt CAPABILITY_UNAVAILABLE、submits=0、exact closes=1、dispose result_unknown且AggregateError包含同原错误，后续dispose复用同一失败。该断言与有意保原错合同一致，不造host cancelled或dispose成功。

最终所读生产仍为同步closed/cancelRequested及preparation续体closed复查；本轮新增case未改变原等待方向。**04:30 B源码有限复签无新增局部阻断**：各active并行启动取消、closed内部准入、原prompt/实际callback/finished/disposal无循环、prepare与unknown不误认idle均按上述范围核定。早窗定向session77174/修后strict67873仍按E在途，尚不预记通过、不称最终全5重跑；最终退出待E回交补证。B未运行或代poll，仅本文写入，文档空白检查无诊断（no-index exit1表示新增差异）。

### 04:30 最终有限复签与退出回交

已实读 E.md §13/§13.1 及第6个三session聚合反例。该例分别注入cancelError和closeError，要求三个原cancel均调用，取消拒绝的session不close，另两个确认normal的session均尝试close，且两原错误都保留在AggregateError；未因一项reject短路其他session。等待边沿用已复签生产，不新增scope或owner。E确认首版后生产只追加同步cancelRequested及publication续体closed门禁，此前均已实读。

最终退出按 E 原工具实际回交及其表登记：早窗1/1 exit0（session77174/chunke4351c）；修后strict exit0（session67873/chunk00a6d7）；三session聚合1/1 exit0（session30414/chunk4919fd）；本dispose专项最终递归strict exit0（session89407/chunk553d94）。首4/4加增量1+1，共6个不同case，不称最终全6重跑；首strict两处fixture类型错误exit2继续保留。E全部exec已回收，本批无另存raw日志；B未独立读raw、运行或代poll，未为生成raw重跑green。

**04:30 B最终限定复签无剩余局部阻断**，覆盖本连接多active并行启动取消、closed内部准入、原prompt/实际callback/完整finally finished与dispose等待、prepare发布尾窗、unknown不盲close及失败不短路聚合。未submitted原错导致dispose unknown的有意合同保持。正常确认/session close仍非全资源receipt；真实timeout、恶意不响应abort/callback的有限返回、标准transport断连/官方client、真实Loop/provider及跨平台未新增验收。A exact binding/原owner仍由A复签，阶段4整体由协调限定收取。B仅本文写入，生产/测试写集为空。

## 05:30 薄 transport：B 首版等待/关闭只读复签

按 README 05:30 锁，仅只读 `src/adapters/acp/AcpStdioTransport.ts` 与 `tests/adapters/acp/E-phase4-stdio-transport.spec.ts` 的 handler/write/stop 等待及断连链，B只写本文，不跑旧green。E首轮回交9项4通过5失败、strict0；这是首版失败过程，不预记最终交付或官方client互通。

首版 handler 独立microtask启动，入站消费不await长prompt；handler.catch只调用fail、不await shutdown，writeTail.catch同样只fail，因此shutdown等捕获handler/write没有直接自等待。permission response/abort通过原outbound entry删除ID、移除signal listener并实际settle，迟到response没有原entry可答；权限归属仍D复签。adapter.dispose仍原本连接owner，不新增root释放。

已交 E 三个首版精确点：正常stop `:247` 无条件cancel所有write，会把已经写到stdout但真实callback尚未到的response误记unknown，正常显式stop应允许原write callback/error/close真实结算；broken pipe回调后 `:253` 移除global error listener可能早于Node迟到error，须保迟到error观察而不递归写坏stdout；`:245`先settle权限callback、`:250`才异步调用adapter.dispose，可能使client-cancelled任务先deny/推进原工具而原active未同步cancel。应先安装共享shutdown Promise挡同步重入，再同步adapter.dispose停原准入/标取消，随后settle outbound并捕获handler/write。E已明确正在按这一路径修复，B待具体修后代码/反例复签，不据首版无自环忽略这些关闭时序。

修后已实读 transport `:271`–`:299`：先安装shared shutdown，再同步adapter.dispose，之后settle outbound；normal stop保原write真实callback，cause分支取消排队write；global error收尾替换成不捕获this的lateStreamError并等close撤销。首三点代码层已修，EOF/pipe受影响2/2 exit0取 E 回交chunk483aea。失败历史继续保留：首9项4通过5失败，随后8/9仍有late error失败；不由受影响2例推最终全量。新增13项仍在途。

新增局部P2已交 E/协调：修后 `:272` 若已有shutdown直接return，会丢收尾期间新cause。首次normal stop已开始、adapter.dispose持gate，随后input error或output error/close进入stop(cause)，由于原shutdown存在不记录cause；若其余await全fulfilled，关闭会成功，且首次normal未取消writes，后来的坏output不能再触发取消队列。建议共享shutdown同时保有限本次failure集合，重复stop(cause)先记录错误并cancel当前writes再返回同Promise；新增正常stop gate期间流错误反例，要求同Promise最终unknown并保原cause。B未运行反例、不新增生产或第二registry，P2待修。

新增13项源码已读到正常write callback/close、cancel后迟allow、错误response及双连接隔离；成功write gate当前先release/flush再stop，不能单凭该分支称“stop开始时仍持callback”的专门动态覆盖。现有handler.catch/writeTail.catch仍只fail不await shutdown，未发现直接自等待；shutdown在途新错误收束须先修再给最终有限结论。

最新修后实读 `:277`–`:309`：stop(cause)在已有shutdown早返之前先以shutdownCause保首个故障并cancel当前writes；最终聚合读该字段，仍返回同Promise，没有无限错误集合。**正常stop在途丢后续流错误的P2代码层关闭。** 写callback报错、error/close及同步throw统一同步fail；stop同步stopped后才让handler拒绝续体运行，不再向坏stdout补error。writeTail.catch/handler.catch仍不await shutdown，shutdown等待原handler/write/tail无自环。

新增反例源码已核：prepare gate期间分别input/output error，要求同shutdown、原cause和exact close1；另有真正response callback-held正常stop，门未开时stop不settle，callback真实完成后才成功，补足此前只flush后stop的覆盖缺口。E回交前一轮两项（含坏审批）exit0 chunk a200a7，13/13历史chunk abdc70、bounded/nested增量2/2 chunk9ca633及fixture excess-prop修后strict chunk219714（以E表§16精确ID为准，覆盖先前回交尾随0笔误），均仅按E原工具回交登记，B未独立读raw/运行/代poll。早先9项失败和8/9 late-error失败继续保留，不累加多轮为不同case，不把这些历史green当最终修改后的全量。

**当前B有限等待/关闭源码范围未发现剩余局部阻断**；E最新受影响4项和最终strict仍在途，未预记通过。lateStreamError仅保迟到error观察，不捕获transport；已settle write/stop不等远端接收/全资源receipt。标准client、真实子进程stdio/CLI、provider及不响应回调的有限排空仍未因此验收，B只写本文。

### 05:30 最终 P2 修后有限复签

E最终实际退出回交及其表§16已读：最后受影响4/4 exit0（chunk863679），最终递归strict session57792/chunk687f6e已收exit0；新增文件空白检查无诊断取E原chunk ed6240/0d8a5b。前述“4项/strict在途”由此补齐。真正response callback-held开始stop、await一tick仍未结束、release后同Promise成功，以及input/output在途错误保原cause的反例，B此前已读修后源码与断言，本次不重跑或代poll。

本专项最终16个不同case按历史全量及增量/受影响定向分批登记，不称最终全16重跑、不累加重复模式；首9项4通过5失败、后8/9 late-error失败及fixture excess-prop/strict修正历史继续保留。退出来源为E原工具回交与E表，B不冒独立动态验证，不补造raw工件。

**05:30 B最终有限复签：正常shutdown在途丢后续流错误的P2关闭；原首版write误取消、迟到error监听与dispose/审批结算时序均已修，handler/write/stop及断连收束等待范围无剩余B局部阻断。** shared shutdown、同步adapter停准入、实际callback结算、原handler/write/tail等待及首故障unknown聚合范围成立，不提升为官方client、真实子进程/CLI、远端接收或全资源排空验收。不响应abort/callback仍可能等待。B仅本文写入，未改生产/测试、运行或代poll，阶段整体仍由协调限定收取。

## 06:00 独立 ACP CLI：B 等待/关闭只读复签

按 README 06:00 及追加 completed 接口锁，仅实读新 CLI、其专项、transport completed/原 shutdown 和最小新增断言。B 本批仅写本文，不改生产/测试，不运行动态、strict 或代 poll，不重跑旧 green。

`AcpStdioTransport.ts:92` 建立公开原 deferred，独立挂 handled catch，没有把 catch 后的成功 Promise 暴露为 completed；`:315` 只在原 shutdown 全部 adapter/handler/write/tail 等待完成后，以相同成功或同一失败对象结算 completed。重复 stop 仍返回原共享 shutdown。新增独立 case 的成功/失败两分支持 prepare gate 检查 completed pending，释放后核状态及同一 rejection；不把 EOF/调用 stop 本身当清理完成。

CLI 当前 `pilotdeck-acp.ts:28` 先固定 realpath 目录，`:40` 在动态宿主 import/root acquisition 前安装信号。启动期间信号只记首个 interrupted，尚无 transport 时不提前返回；root 到手及 adapter/transport import 后，`:53` start 紧接无 await 的 interrupted 检查/stop，`:55` 唯一 await transport.completed。transport 入站 handler 在微任务中先检查 stopped，故即使 start 排出缓冲帧，当前同栈 stop 也先阻原 handler；源码上未见信号后新 submit 的窗口。仍须等待原 root 启动实际返回，未加 race、没有声称启动不响应时有限退出。路径校验在监听之前但尚无 root 资源，不能把该前置阶段当已持宿主后的清理缺口。

`finally :58` 先 await 原 stop，再 `:63` 恰好一次 await 所捕获整个 root.dispose，最后卸信号；adapter 仅借 gateway，CLI 不另调 gateway.dispose。root 已取得后的后续 import/构造/start 失败也走该 finally；createRoot 自身 reject 前的内部资源回滚仍由原宿主 owner 负责，不伪称 CLI 已取得可 dispose 的 root。signal handler 的 stop rejection 已 handled，但最终失败仍通过原 completed/stop 被收取。

错误收束为：completed 原拒绝进入 failures，finally 的同一 stop 拒绝按 identity 去重，独立 root.dispose 失败继续加入 AggregateError；没有因 stop 失败跳过 root cleanup。若仅 root.dispose 失败则保原对象；signal 与 cleanup 错误并存时以 cleanup 错误为退出失败，不额外追加 signal Error，这是现有专项明确要求的策略。清理无错的 signal 则最后报首个信号。源码未见新的自等待或短路遗漏。**启动持门期间 signal 以及 transport/root 双拒绝聚合尚无独立动态断言，本次只签这些分支的源码，不用已通过的运行期 signal+root 单错替代。**

库 import 静态依赖仅 Node 与 type import，不启动 root/监听/替换 console；直接入口 guard 内先将 console 指向 stderr，再调用含动态宿主 import 的 runAcpCli，失败只设 exitCode=1，不 process.exit。CLI 不另监听 EOF/error 决定完成，stdout 仍由 transport 写协议。固定 prepare 闭包覆写 projectKey，具体原准备授权与 root.dispose 内部吞错边界仍由 A/原 owner 范围复签，不升级全资源 receipt。

已实读 CLI 当前 7 个独立 case：库 import；EOF 等 prepare/close/root gate；运行期双信号及 root 单错；output callback 失败后等 root；无效启动参数零 acquisition；真实默认启动 initialize/new/无生成输入拒绝/拒客户端扩 root/EOF；真实 parse error 与 SIGTERM。注入 exact-once 计数和真实默认 subprocess 证据分开；真实两例本地 provider 请求计数仅用于证明本次拒绝路径零请求，不算真实生成或官方 ACP client 互通。

E 本次直接回交实际退出：completed 新增1项两分支通过 chunk55745a；库 import 1项通过 chunka63a7e。首轮 fixture realpath(/private) 断言后6项 cancelled，不记通过；修后4个注入项定向通过 chunk6fd601/b88fdc，同轮真实2例因 config 放错路径失败。fixture 随后改为 PILOT_HOME/pilotdeck.yaml；最新 strict chunkddd510 exit0。真实2例修后仍按 E 在途，未预记通过，不能把该 strict0 或源码断言代为真实 subprocess 退出证据。以上取 E 原工具回交，B未独立读 raw、执行或代 poll，保留失败/cancelled 历史。

**06:00 B 当前有限源码复签无新增局部阻断**，限 completed 同结果收束、CLI 启动/信号/stop/root finally 与独立失败聚合等待边。真实 subprocess 修后出口仍待 E 回交；启动 signal gate/双错聚合仅源码覆盖，官方 client、真实 provider、跨平台、无响应 abort/write 的有限排空及全资源 receipt 均未新增验收。

### 06:00 新 gate 与真实子进程退出补签

按 E 新交接再次只读实读当前 CLI 及专项新增/受影响部分，生产等待顺序未变。新增 `E-phase4-acp-cli.spec.ts:113` 在 createRoot await 门期间发 SIGINT，门前 root.dispose=0，release 后等待 root.dispose 门、最后 root=1/返回 SIGINT；该例排队 initialize 而非完整 session/prompt，submits=0 只按此输入解释，不泛称 prompt 全准入动态覆盖。原 transport handler 微任务 stopped 门禁仍为此前源码结论。`:121` 的 gateway getter 抛原错（类型显式 never），验证 root 已取得但 transport 构造赋值未成功时仍 exact dispose1 并保原错误。

受影响 output callback case `:92` 扩为无 root 错及独立 root 错两分支，真实 callback error 启动原 transport unknown 清理后仍等待 root.dispose gate；双错断言 errors.length=2、第一个 result_unknown、第二个是同一原 root 错误对象。因此同一 stop 的重复 rejection 未被当第三个错误，独立 cleanup 错未被覆盖。此前“启动 signal/双错仅源码”状态由这些新断言和 E 实际退出补齐到所述输入范围，未新增自等待或 B 局部阻断。

真实默认 fixture 当前只在临时 PILOT_HOME 下按原 `projects/acp-fixture/.cwd` 注册固定 root，并将配置放 `PILOT_HOME/pilotdeck.yaml`；不是生产 CLI 自动注册或扩大客户端根。真实 default `:183` 的 initialize/new/invalid image、cwd=/ 拒绝、EOF code0/null signal、stdout 全协议且无残帧、stderr 迁移日志/备份工件及本地 provider 请求0断言已实读。新增 broken stdout `:209` 在 initialize 后 destroy 父端 stdout，再发 unknown 请求触发原输出失败，断言 code1/null signal、stderr result_unknown、provider0。此为真实进程可观测退出，不含默认 root 内部 exact disposal 计数或全资源 receipt；exact-once 仍来自注入 gate。

实际结果仅按 E 原工具直接回交登记：三新增 gate/wiring/broken-stdout 3/3 exit0（session19276/chunk7682d3）；受影响 output callback 双分支1/1 exit0（chunk8ec573）；默认 initialize/new/拒绝/EOF 修后1/1 exit0（session52872/chunk4aafea）。坏包/SIGTERM 在此前 chunkd8e304 的2项运行中该项通过，另一默认 new 当时 PROJECT_NOT_FOUND 失败；不将2项整轮记成功。保留前述 realpath 后6 cancelled、配置路径失败以及 PROJECT_NOT_FOUND 失败，注册修正为 fixture 范围，无 owner 改动。最终 getter 类型首 strict chunkceaea8 因推断 void 失败，已实读 never 修正；最后 strict 尚待 E 实际出口，不用此前 ddd510 exit0覆盖后续新增 fixture。

当前 CLI 共10个不同 case，加 transport completed 新增1个独立 case（内含成功/失败两分支），按首轮/增量/受影响定向分批，不称最终全11重跑，不加总重复分支。**06:00 B 新 gate/真实出口有限复签无剩余局部阻断，最后 strict 出口待补记。** B 未运行、代 poll 或读取独立 raw；官方 client、生成 provider、跨平台、无响应时有限排空及全资源 receipt 边界保持。本批仍仅本文写入。

### 06:00 最终动态出口与有限复签

已实读 E.md §17 最终登记，并收 E 直接实际退出回交：getter fixture 显式 never 修正后，最终递归 strict session96723/chunk50373d exit0，覆盖最后新增 fixture；此前 ceaea8 exit2 继续保留。全部 exec/children 已由 E 回收，B 没有运行、代 poll 或为 raw 重跑 green。本批无额外 raw 日志，来源为 E 原工具回交及其表，不冒独立动态验证。四本轮文件空白无诊断按 E §17 登记，不代为重查生产/测试。

本最终补记解除上文“最后 strict 待收”状态；CLI 仍10个不同 case 分批通过，completed 另1个 case 含两分支，非最终 full10/full11 重跑。首 import/realpath cancelled、配置缺失、PROJECT_NOT_FOUND 及两次 fixture strict 失败历史按 E §17 保留。启动 acquire gate/接线失败/真实 broken stdout 的3/3 chunk7682d3，与 transport/root 双失败受影响1/1 chunk8ec573，均已有实际门测试出口；B此前已读对应断言，不以最终 strict 替代动态。

**06:00 B 最终限定复签：completed 原 Promise 同结果结算、CLI 启动信号及接线失败、原 stop/adapter/handler/write 等待后 exact root finally、同一 stop 错去重与独立 root 错聚合范围无剩余 B 局部阻断。** 接受上述分批动态和最终 strict0，不升级官方 ACP client、真实生成/provider、跨平台、无响应 abort/callback/write 的有限返回或默认 root 全资源 receipt。注入 exact-once 与真实默认进程可观测退出继续分开；阶段4整体仍由协调限定收取。B本批唯一写本文，生产/测试写集为空。

## 06:30 A2A card/query primitive：B 本地取消/释放首签

按 README primitive 两文件锁及 E 准确接缝交接，只读 `src/adapters/a2a/A2AClientAdapter.ts` 和 `tests/adapters/a2a/E-phase4-client-primitives.spec.ts`，仅审本地 deadline、取消、reader 清理与 dispose 等待。B 唯一写本文，不改生产/测试、不运行或代 poll、不重跑旧 green；A identity/target、D scope/凭据和 C wire/content 不代签。

request 同步登记 controller/task 到最多8个 pending，perform 延至已登记后的微任务；本次 task finally 才删除 entry。正常 header fetch 与逐 chunk body read 共用 controller，原绝对 deadline timer 覆盖整个读取及 reader cleanup；每 chunk 在加入 chunks 前核累计1MiB，不以 response.json 先无界读。finally 实际 await 未耗尽 reader.cancel 后同步 releaseLock，再清 timer/外部 signal listener；没有 Promise.race 遗弃或远端 CancelTask。

dispose 同步 closed，捕获有限 pending 并先缓存同一 disposal Promise，微任务中遍历 abort 全部本地 controllers，再 allSettled 等全部原 task（含 reader finally），一项失败不会短路遗漏其他请求。任务不等待 disposal，没有直接自等待；完成任务仅保结果快照不进业务历史。注入 fetch 若不响应 signal 仍会持续等待，不把 timer 到时当 released；不关闭共享 root，localRelease 不等远端 task 已取消或业务 receipt。

首签交 E/协调一项局部 P2：原 `:171` schedule 将已过期 deadline 置 controller.abort 后，紧随的 controller.signal.aborted 判断又调用外部 abort，覆写 reason 为 aborted。admission 时未来、perform 微任务开始时已过期可触发。随后实读已改仅 input.signal?.aborted 调外部 abort，代码层该点已修；最小 admission 后过期零 fetch 反例及实际出口待 E 回交，不预记通过。

首动态 E 直接回交为9项7通过2失败（chunka31c46），保留不写全通过；首 strict0 chunk428165 是原版本出口，不外推修后。失败来自 native body abort 后 read 已 reject，finally cancel 又以原 stream error reject，首版误记独立 localRelease unknown。修后实读 readFailure 捕获原 read rejection、cancel 仅同对象拒绝豁免且仍 releaseLock，方向合理；其他独立 cancel/release 错仍 unknown，外部原异常文本不进入结果。

但修后新增局部 P2 已交 E：readFailure 初值 undefined，未发生 read rejection 时（如 HTTP500 提前进入 finally），独立 reader.cancel 拒绝 undefined 会被 cause===readFailure 当作原错豁免，误报 released。须另记 hasReadFailure/包装存在性，仅确有原 read failure 且同对象才豁免，并保独立 undefined 拒绝 unknown 的反例。不能以现有独立 throw Error 用例覆盖任意合法 rejection。此点待修前 B 不给本批最终无阻断结论。

当前已读专项 header/body 两分支用 native localhost 持门到 deadline、等待 peer close，并核 localRelease；pre-abort 零新增请求；dispose 同 Promise/拒后续 IO；8并发与超1MiB及独立 cancel throw。源码断言不是动态通过，修后受影响3项按 E 仍在途。该 dispose 分支仅 setImmediate 后调用，不把它称已精确等到第二请求 header/body gate；本轮无 pending cancel 持门专用断言，不造有界释放证明。受控 localhost 非官方 peer，未开放 send/远端 cancel/持久 consumer/provider/Loop。

随后 E 回交原受影响3/3 exit0（chunke1572a），含 native deadline/dispose、容量及独立 cancel throw；前述3项在途由此补齐，不覆盖更后新增反例。B再读新增 request 同步 captured deadline/signal，不能由 caller 后续替换原输入延长等待；dispose 现先缓存同Promise再同步 abort 捕获 controllers，然后微任务 allSettled，顺序不会因同步重入产生第二次 disposal。

已读三个新增 case：HTTP500 注入 reader.cancel 持门，dispose 后同Promise且门未释放不结束，释放后实际收束；native body 下修改原输入 deadline 不延长、替换 signal 不使原 abort 丢失；admission 后 Date.now 推进再执行微任务，过期归 deadline/fetch0。前一持门用例的 aborted 标记也可由 HTTP500 finally 自身 abort 置位，不能单靠该标记证明 dispose 首次发出了 abort；其 disposal 不越过 cancel gate 的断言仍有效。三新项及最终 strict 按 E 在途，尚不预记通过。上述新等待边未见自环；undefined 哨兵 P2 在本次实读仍未修，已再次反馈，最终有限复签待该点和出口。

最新修后已实读：read catch 同时置 hasReadFailure=true 并保存原 rejection；cancel catch 仅 hasReadFailure 且 Object.is 同原值才豁免，未 read 失败的 undefined 不再撞哨兵。独立 HTTP500 cancel 拒 Error/undefined 两分支均要求 localRelease unknown；E 回交该受影响1/1 exit0（chunk1c3551）。**undefined 哨兵 P2 代码及所述反例关闭。** 原 same-read-error native 释放仍按此前受影响3/3 chunke1572a 登记，不冒最后全量重跑。

E另回交三新增 gate/input snapshot/admission-expiry 3/3 exit0（chunkc90e97），该轮 strict exit0（chunkb9e457，原消息尾随0为退出码）。因此 deadline 分类 P2 的零 fetch 反例已有实际出口，代码/该反例范围关闭；mutable deadline/signal 与 cancel 持门等待也由在途转为所述动态通过。当前局部释放等待源码无剩余 B P 阻断，最后增量及 strict 出口仍待 E 回交。

已读后续 native caller abort 双实例 case：第一连接持 body 后真实 caller.abort，await query 和 peer close/held.destroyed，再 dispose 第一实例，第二实例 query 仍 nonterminal/总请求2；属于实际本地 HTTP body 关闭，不是远端 task cancel。新增坏 JSON、declared oversize、deep128 只核有界结果及 localRelease，不代签协议全集。此两新增 case 当前只签断言形状，尚不预记通过；scope 逐字段归 A/D，不扩大 B 复签范围。B未运行/代poll，唯一写本文。

E随后回交增量 chunk45337a 为2过1失败：declared Content-Length 超限分支在尚未 read 时先 controller.abort 导致 native body errored，随后 cancel 以该错误拒绝，按保守规则正确保持 unknown，未满足该反例所要求的正常主动释放。保留此失败，不以旧3/3掩盖最终顺序变化。修后 B 实读 finally 精确顺序为先取得 `const cancelling = reader.cancel()`，再 controller.abort，最后 await 同一 cancelling；hasReadFailure/Object.is 豁免及 releaseLock/timer/listener 清理保持。

对标准 ReadableStream reader，底层 cancel throw 也转为 rejected Promise，当前顺序能先启动正常取消再 abort，仍实际等取消结束；独立 Error/undefined 拒绝继续 unknown，没有扩大同错豁免。原 pending task 直到此 finally 结束才删除，dispose 继续 allSettled 等同 task，未见新增自等待或提前释放。受影响5项（native deadline、bytes/8并发、独立 cancel 错、cancel 持门、declared/deep）及最终 strict 按 E 在途，尚不预记通过，不把此前出口当新顺序已验证。B只读复签无新增局部阻断，最终动态出口仍待补。

### 06:30 最终出口补记与 B 有限复签

E最终直接回交：最新 cancel-before-abort 顺序下受影响第7/8/9/10/14五项实际5/5 exit0（chunkc0c818），当前两文件入口递归 strict 实际 exit0（chunkc3645b）。上文最后5项/strict在途由此补齐；chunk45337a 的2过1失败、首9项7过2失败及其余分批历史继续保留，不称最终全量重跑，不累加重复模式。本次仅登记 E 原工具实际出口，未另读 raw、重读源码或表、运行或代 poll，也不为 raw 重跑 green。

**B最终限定复签：deadline 跨 admission 分类及独立 undefined cancel 拒绝两项 P2 均关闭，本地 controller/task 登记、原 deadline/signal 捕获、逐 chunk 上限、实际 reader cancel/releaseLock、dispose 同Promise/捕获后同步 abort/allSettled 等待范围无剩余 B 局部阻断。** 接受上述最新受影响5/5及递归 strict0；不代签 A/D scope/identity/wire，不升级远端 CancelTask、官方 peer、持久 consumer/provider、远端效果/业务 receipt 或不响应 signal/cancel 的有限排空。B仅写本文，生产/测试写集为空。

## 07:30 首次 SendMessage：B 具体等待/释放有限复签

按 README 首次 SendMessage 实施锁及 E 请求，仅实读原 A2AClientAdapter 的 prepareFirstSend/execute/sendOnce/pending IO/dispose、A 原 prepareLiveA2ASend/append 的直接等待接缝与新首次 send 专项。B不跨写生产/测试，不跑旧 green，不代 poll；准入事实唯一性/commit完整确认由 A/E 互签，scope/凭据由 D 复签，不据此代签持久 consumer。

prepareFirstSend 首 await 前捕获 call/request/deadline/signal/writer，await 原 admission 后才返回 live。createLive 只构造普通 execute 函数；首次调用用 execution ??= Promise.resolve().then(...) 同步缓存整个 sendOnce+单次 append 的 Promise，之后所有引用返回同对象，成功/失败不重置。send/append 不会等待自身 execute 或 dispose；fetch 同步重入发生在缓存完成之后，没有递归产生第二条执行链。A helper 的 createLive 在原 commit/确认结束后同步调用，不 await live 的执行，不形成 admission 等 send 的环。

sendOnce 在原 admission/closed/deadline/signal/capacity 复查后，复用既有 request/controller/task 与 reader 清理；request 同步登记后才执行微任务，perform 在已 abort 时零 fetch，attempted 仅越过该检查、紧贴 fetch 调用前设置。dispose 同步 closed、缓存共享 Promise、捕获并 abort 本地 IO，allSettled 等原 task 完成 cancel/releaseLock；sendOnce 后的解析/原 observation append 不在 pending 集合，dispose 不等待 prepare admission 或 append，不把本地 IO 释放冒成整个 execute/原 writer 排空。host 必须持有原 writer 到 prepare/execute 流程实际结束，execute 是调用者等待 send+append 的屏障；这是本批明确边界，非新的自等待缺口。

新增第8例已读：注入 fetch 同步 execute 重入核同 Promise/一次 fetch；独立 native localhost 持 body 后 active dispose，核共享 disposal、等待原 query/body清理及 peer close，最终 attempted/unknown/一次请求。其他新断言包含同 execute 跨完成复用、原 admission gate 零 HTTP、原信号与快照、准入后过期/closed 零 HTTP、丢答/append ack 未知仍零重发。active dispose 动态只证明本地 body 释放与未知结果，不证明远端 task cancel 或 append 已排空；现有例也未持 append gate 来验证后者，不扩大声称。

结果仅按 E 原工具直接回交登记：新首次 send 专项8/8 exit0（chunkf388f8）；首 strict 类型收窄 exit2（chunkad28ad）保留，修后最终递归 strict exit0（chunk0a84cf）；最小旧 GetTask wire 回归1/1 exit0（chunkcb73a3），不外推旧 primitive 全量复跑。B未独立读取 raw 或执行/代 poll。**本次具体 self-await/本地取消释放等待范围无剩余 B 局部阻断**；不升级原 writer/prepare 全排空、远端副作用 exactly-once、官方 peer、远端取消、业务消费/receipt 或不响应 signal 的有限退出。B本批仅写本文。

### 第9项原 writer 持门补证

按 E 请求仅实读新增第9项断言，未重读或重签未改生产：prepare 完成后在真实 storage.transcript.recordSessionEvent 原 observation save 前持 gate，execute 返回的原 Promise 未 settle，重复 execute 严格同 Promise；await adapter.dispose 返回后它仍 pending，且网络请求仍1次。release 后才执行原 writer save 并得到 observationPersistence confirmed。这为前述“execute 覆盖原 append、dispose 只排本地 IO”提供直接持门动态形状，不把 dispose 返回解释成 append/prepare 已排空。

实际出口按 E 直接回交：仅新增第9项1/1 exit0（session51063/chunkfae3b8），最终新入口递归 strict exit0（session32137/chunk2994d2）。当前9个不同 case 分批8+1，不称最终全9重跑；首 strict 失败与此前结果保留。本次生产未再改，原有限无阻断结论保持；B未执行、代 poll 或独立读 raw，仅本文补记。

## 08:00 CancelTask：B 新增等待边有限复签

按 README CancelTask 实施锁及 E 精确请求，仅只读 prepareCancelTask/createLive/cancelOnce、原 request/reader/dispose、原 helper 的直接等待接缝及新增 cancel 专项。B不跨写生产/测试，不运行/代 poll 或重跑旧 green；目标出处/commit/授权及远端状态规范由 A/E/D 复签，不据本次等待审查代签。

prepare 首 await 前捕获 call/target/targetSource/deadline/signal/previousConfirmation/writer；原 source read、fresh commit 和确认结束后 createLive 仅构造普通 execute。execute 在任何 cancel/append await 前同步缓存 Promise.resolve().then(...)，覆盖一次 cancelOnce 加一次 append，后续同对象且失败不重置；helper 不 await execute，cancelOnce/append 不反等 execute/dispose，未见新增 self-await。cancelOnce 复查原 admission 后复用 request 的有界 controller/task 及原 reader finally，未增加第二取消通道或重试；RPC not_cancelable 仅在 IO 结束后映射到 CancelTaskFailure，不混入 IOResult 的本地释放判断。

dispose 原范围保持：同步 closed、缓存同 Promise、捕获后 abort 本地 IO，allSettled 等实际 reader cancel/releaseLock 完成；不额外发 CancelTask，不等 prepare/source/commit 或后续 observation append。host 仍须保持原 writer 到 prepare/execute 完成，调用者以 execute 等一次网络结果及 append。若注入 fetch/reader 不响应 signal/cancel 仍可能等待，不引入 race 或有限排空保证。

第8项 native held-body active dispose 断言已实读：await peer entered 后 dispose，共享同 Promise，await 本地清理及 peer close，再 await 原 execute；结果 unknown 保同 target 原 previousConfirmation，HTTP总1且重复 execute 同对象。证明本地断开不误标远端 CANCELED，不证明默认远端 task 已终止或 append 已排空。其余新例的 admission gate/丢 ack/断答均无自动重发或 query，原 append ack 失败保结果、一次 append；原来源事实和八态判别不属 B 本次签核范围。

实际结果仅按 E 原工具直接回交：新 cancel 专项首8/8 exit0（chunkd5afbb）；首 strict exit2（chunkff86bd）为 not_cancelable 扩展错误进入 IOResult 类型，已实读 denied 与 RPC failure 分离后的形状，失败史保留。最终 strict 仍按 E 在途，尚不预记通过。**本次新增 self-await/本地取消释放等待源码范围无剩余 B 局部阻断**，待最终 strict 出口补记；不升级官方 peer、远端全排空/副作用 exactly-once、writer/prepare 全排空或业务 receipt。B仅写本文，未独立读 raw/执行/代 poll。

### 08:00 新增 caller abort 与最终有限出口

仅实读新增两例断言，未重签未改生产：native caller abort 在真实 peer body entered 后触发，await 原 execute 和 peer close，要求 failure=aborted、保同 target 原 confirmation、重复 execute 同 Promise、HTTP1；支持本地请求取消/释放，不新增远端取消确认。另一例以已保存 send task 与 query unknown+旧真实 confirmation 两种原来源发显式 cancel，分别2次独立调用/2HTTP；目标出处语义由 A/D 签核，B仅登记其动态来源，不扩大等待结论。

E实际出口直接回交：新增2/2 exit0（chunk7566f4），修后早轮 strict0（chunkc87120）；最终10例当前入口递归 strict exit0（session75362/chunk2c41cb）；旧 send 原 native 单项最小回归1/1 exit0（session35863/chunk8f1405）。首8/8 chunkd5afbb 与新增2/2为10个不同 case 分批8+2，不称最终 full10 重跑，最小旧例不累加为新 case；首 strict2 chunkff86bd 保留。此补记解除最终 strict 在途状态，来源仅 E 原工具直接回交，未代跑/代 poll/读独立 raw。

**08:00 B 最终有限复签：CancelTask 同 execute Promise、cancelOnce/append 无自等待、原 pending IO/reader 释放及 dispose/caller abort 本地等待范围无剩余 B 局部阻断。** dispose 不排 prepare/append、host 持 writer 至原流程结束等边界保持；本地释放不等远端 CANCELED，官方 peer、远端全排空/副作用 exactly-once、业务 receipt及不响应 signal/cancel 的有限返回均未升级。B仅写本文，生产/测试写集为空。

## 08:30 finite outcome 最小可锁合同（仅准备，未实现）

按 README08:30仅收敛既有提案；本轮唯一写本文，无生产/测试改动，无旧 green/strict 重跑。实际 get_goal 返回仍为旧 P0-18 memory objective、status=blocked、tokensUsed=1997978、timeUsedSeconds=9804；本次授权继续文档工作，不重建或假 complete 原 goal。已与 A 对齐其08:30表的 source reader、原消费事实及 writer 生命周期，下面是共同候选，不将原 primitive/观察已交付当 P0-27 完成。

### 现状与首批最小边界

| 实际原接缝 | 源码事实与本批选择 |
| --- | --- |
| SubagentProvider.ts:81/:112 | SubagentReport.usage/turns/durationMs必填；handle.result只Promise<SubagentReport>，不允许为remote缺值造0。首批仅同文件新增finite类型，不改旧result/start/run签名 |
| SubAgentSession.ts:95/:111/:131；SubagentProviderRegistry.ts:164 | run只返回report并finally await run.dispose，registry只透传result及lease；首批不改、不以remote waiting塞旧run，不开放remote Provider |
| OneShotSubagentPort.ts:34/:200/:211/:222/:239及:290/:310/:347 | 旧report返回即写completed/stop hook/emitter/observer，catch也有失败完成副作用。新增独立host-only方法，与旧fork函数体和catch分开，有限状态不落这些分支 |
| tool/protocol/types.ts:56；tool/builtin/agent.ts:365 | 旧fork/tool只report；首批不扩工具协议、不向模型发布remote选择。后续确需公开时另锁D判别结果，不能声称本批已经全链接入 |
| TranscriptEntry.ts:566；JsonlTranscriptWriter.ts:271；AgentTranscriptProjections.ts:408 | 旧subagent_completed虽usage可缺，仍需summary/turns/duration且被投影成完成，无remote消费键。选择A原Transcript唯一a2a_terminal_consumed事件，不复用旧completed、不另建ledger或改其projection |

### 可立即锁的准确接口

A在原 `src/session/events/A2AObservation.ts` 候选导出以下类型与helper，唯一权威事件在原 `src/session/transcript/TranscriptEntry.ts` 追加；B只type-only消费A/E类型，不另建共享DTO文件。followup分支仅随E/A准确FollowupOutcome/A2AFollowupFacts正式锁实施后接入，不猜字段或先写占位实现。

```ts
type A2ATerminalConsumer = Readonly<{
  kind: 'one-shot-subagent'; sessionId: string; turnId: string;
  subagentId: string; subagentSessionId: string; definitionId: string;
}>;
type A2AObservationSource = Readonly<{
  action: 'send' | 'query' | 'cancel' | 'followup';
  admission: A2AFactRef; observation: A2AFactRef;
}>;
// A2AObservationFacts is A's original discriminated union:
// {action:'send';facts:A2ASendFacts} | query | cancel | followup equivalents.
loadA2AObservationFacts(writer: AgentTranscriptWriter, input: Readonly<{
  binding: FrozenBinding; source: A2AObservationSource;
}>): Promise<A2AObservationFacts>;
consumeA2ATerminal(writer: AgentTranscriptWriter, input: Readonly<{
  binding: FrozenBinding; consumer: A2ATerminalConsumer;
  source: A2AObservationSource;
}>): Promise<A2ATerminalConsumption>;
type A2ATerminalConsumption =
  | Readonly<{kind:'consumed'|'already_consumed'; receipt:CommitReceipt;
      fact:A2AFactRef; target:RemoteTarget; confirmation:CancelTaskConfirmation}>
  | Readonly<{kind:'unknown'; reason:'terminal_conflict'|'append_unconfirmed'}>;
```

load为A同文件薄装载：原writer按准确operation/refs读完整entries，cancel/followup连同所引targetSource事实；调用原纯reader验证，不缓存、不取latest。保留原action/facts，不统一抹掉direct message/无task/unknown，也不能将unknown的旧lastConfirmation当当前终态。consume自身再次读取原source与binding，不信B复制的outcome；四个当前真实terminal才合法，事实/身份非法拒绝，B转有限unknown。无网络或writer创建/释放副作用。

B候选只在原 `src/agent/sub/SubagentProvider.ts` 导出下列类型，并在原 `src/agent/sub/OneShotSubagentPort.ts` 的 OneShotSubagentPort及factory返回对象增加同名方法；它不进入createForkApi旧report路径：

```ts
type A2AFiniteInput = Readonly<{
  writer: AgentTranscriptWriter; consumer: A2ATerminalConsumer;
  binding: FrozenBinding; localRelease: LocalRelease;
  observationPersistence:
    | Readonly<{kind:'confirmed'; source:A2AObservationSource}>
    | Readonly<{kind:'unknown'; reason:'append_unconfirmed'}>;
}>;
type A2AFiniteFacts = Readonly<{
  remote: Readonly<{kind:'validated'; facts:A2AObservationFacts}>
    | Readonly<{kind:'unavailable'}>;
  localRelease: LocalRelease;
  observationPersistence: A2AFiniteInput['observationPersistence'];
  usage: Readonly<{kind:'unavailable'}>;
}>;
type A2AFiniteOutcome = A2AFiniteFacts & (
  | Readonly<{kind:'waiting'; state:'TASK_STATE_SUBMITTED'|'TASK_STATE_WORKING'
      |'TASK_STATE_INPUT_REQUIRED'|'TASK_STATE_AUTH_REQUIRED'}>
  | Readonly<{kind:'message'}>
  | Readonly<{kind:'unknown'; reason:'observation_unconfirmed'|'invalid_source'
      |'local_release_unknown'|'remote_unknown'|'terminal_conflict'|'append_unconfirmed'}>
  | Readonly<{kind:'terminal'; state:'TASK_STATE_COMPLETED'|'TASK_STATE_FAILED'
      |'TASK_STATE_CANCELED'|'TASK_STATE_REJECTED';
      consumption:Extract<A2ATerminalConsumption,{kind:'consumed'|'already_consumed'}>}>
);
// Additional host-only member of the existing OneShotSubagentPort:
consumeA2AObservation(input: A2AFiniteInput): Promise<A2AFiniteOutcome>;
```

`confirmed`只是给原source reader的候选引用，必须读原完整commit才能得到validated，不能凭该标签授权消费。source持久unknown先返回observation_unconfirmed/remote unavailable，不要求伪造ref；原live send/query/cancel/followup结果仍由调用者原owner保留，此有限结果不擦除它们，也不声称它们变成remote unknown。对已确认source先load保真实remote事实，再独立检查localRelease；release unknown返回local_release_unknown但不抹真实terminal/旧确认。writer/reader异常有限返回invalid_source或append_unconfirmed，日志沿既有helper，不落旧fork异常完成catch；不race超时或放弃未完成读取/写入。

原current非terminal四态一律waiting，INPUT/AUTH_REQUIRED不生成成功report；current unknown返回remote_unknown，保原facts中最近确认；direct message返回message且不造task、不消费task终态。当前真实四terminal且源持久/本地release已确认后才await A consume；consumption unknown时kind=unknown但remote.validated保真实终态，不能将其降格为远端未确认。所有分支均无SubagentReport、无伪usage/turns/duration，也不调用旧recordSubagentCompleted/SubagentStop/emitter/observer。terminal返回只证明该原consumer的权威事实已消费，不触发任意外部hook；将来投递不可幂等effect另锁原effect owner，不能靠持久claim宣称崩溃窗exactly-once。

### 原单消费事实与 writer 生命周期

A/B最终选择固定首host consumer完整身份，含原turnId（后续query/恢复必须传原值，不能换当前turn）；consumer project/session与完整binding及source原项目/会话核对，subagentSessionId不等于remote taskId。canonical operation使用固定字段顺序数组：前缀a2a-terminal-consume、consumer六字段、FrozenBinding八字段、taskId；不依对象key顺序，不含本次call/sourceRef/state/context/originSend。context后学不重键。保证仅同固定consumer/task单消费，不冒global远端task一次。

A事件保存首次consumer/完整target/首source/真实confirmation，原commitTranscript完整expectedEntries与post-read确认。先核已有完整事件：同consumer/binding/task/terminal state返回already_consumed，不重复写；冲突terminal unknown。并发不同refs都读空时，仅原commit争用；payload冲突后读回原赢家完整事件，一致归already，不建新Map/ledger；新ref不作为同key新payload盲重放。恢复沿存量首scope/input/descriptor与原source call确认，ack未知只核事实，不自动重发网络或hook。相同state与兼容context的验证由A明确，已知不同context不能因不入key而被忽略。

原writer owner已与A对齐并实读：AgentSessionRuntimeBundle.ts:139选择原transcript；createAgentSession.ts:265/:271/:277先disposeSession、configuredDisposer再resources.dispose，资源最终AgentSessionRuntimeBundle.ts:435关闭storage。storage关闭只能排已准入写，不会等待HTTP未来append。宿主必须在此关闭之前等待本次prepare→execute（含观察append）→consume全部实际结束；停止准入后，原run.dispose/原configuredDisposer先abort本地IO，再等本run原完整流程，最后才能OneShot disposeSidechain/关闭原storage。adapter.dispose仍仅IO，不能替代上述等待；本轮不创建active map/新Runtime owner。首批消费入口借用writer、不dispose它，不负责启动网络；实际固定binding宿主装配及该active execution drain尚待E/A锁原owner，未接通前不声称remote provider可用。

### 精确写集与新专项

| 唯一writer候选 | 最小原文件/新专项 |
| --- | --- |
| B | 原src/agent/sub/SubagentProvider.ts（上述finite类型）；原src/agent/sub/OneShotSubagentPort.ts（host-only方法及纯分流）；新增tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts |
| A（需协调另锁） | 原src/session/events/A2AObservation.ts（load/read/consume与准确事件验证）；原src/session/transcript/TranscriptEntry.ts（单权威事件）；新增tests/session/A-phase4-a2a-terminal-consumption.spec.ts |
| E/A后续实际装配 | E原A2AClientAdapter/宿主固定binding owner及A原writer active drain准确文件另锁；本轮不授予createAgentSession/RuntimeBundle/Provider发布写权 |

B最小专项用原native storage+真实A facts，不调provider：四waiting/unknown各action有限返回且完成report/hook/observer0；direct message零task/零consume；持久unknown零consume，localRelease unknown保真实terminal且零consume；四真实terminal走A单消费，重复不同query refs/并发/冷恢复同consumer只有一权威event；终态冲突unknown不重复完成；append ack未知保remote，gate未释放consume不先返回；首consumer turn/binding/task错配拒绝。覆盖send/query/cancel及E/A落地的followup，不为测试造fake usage。A专项负责完整commit/竞争/冷读精确身份；只跑新入口递归strict与实际受影响最小例，不重跑旧green。

本候选可按B+A上述准确写集直接锁首批有限消费，不需全Loop/Registry/工具改造；它交付显式有限结果与原terminal事实单消费，尚不交付远端provider注册、自动轮询/唤醒、成功report/observer外部effect或真实官方peer。当前仅文档，阶段整体与旧goal限制保持。

## finite outcome 正式实施与 A/B 有限互签

README末节已正式授权上节候选实施，上节“当前仅文档”为历史状态。本批B只新增原`SubagentProvider.ts`的finite类型、原`OneShotSubagentPort.ts`的独立host-only `consumeA2AObservation`、新`tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts`及本文。两生产文件中既有operationDeadline等脏改保留，不计为本批变更；不改Factory、active drain、Provider注册、Loop、Registry、工具或旧fork/run/result路径。

入口在首个await前复制consumer/binding/observationPersistence并捕获localRelease；精确核consumer六字段、非空身份及原session匹配。持久unknown直接有限返回；confirmed标签必须经A原loader准确读回完整原source，才保留remote validated。localRelease独立判定，unknown不能抹去已确认远端事实。四waiting、current unknown与message均在消费前返回；旧lastConfirmation不冒当前terminal。当前四terminal才await A原consume，消费unknown仍保remote validated；所有分支usage unavailable，不伪造tokens/turns/duration。

首terminal消费同样不产生旧SubagentReport、recordSubagentCompleted、SubagentStop、emitter或observer。入口没有网络/provider调用，不关闭借用writer，不race丢弃未结束的读写；原loader和consume均实际await。原权威`a2a_terminal_consumed`归A单ledger，B不另加pending map/历史。异refs在途原赢家尚未保存时允许append_unconfirmed，后续显式调用可读already_consumed，不额外轮询。固定首consumer/task范围去重不扩大为远端task全局一次或外部hook exactly-once。

### B 实际验证出口

| 检查 | 实际结果 | 结论 |
| --- | --- | --- |
| 首新9项 | session28373/chunkf7ca37，9/9，exit0 | 原native storage及四类A原facts，无网络/provider |
| 首入口strict | session32050/chunk6ef203，exit2 | 两个fixture transcript计数回调返回void而合同要求Promise，已改async；保留首失败 |
| 修后受影响身份1项 | session16292/chunk4e22e2，1/1，exit0 | 同次补精确consumer六字段与额外字段拒绝分支后通过 |
| 最终入口strict | session39261/chunka533b2，exit0 | 新B入口递归strict noEmit通过 |
| 最终空白检查 | 两tracked生产chunk2b01a6 exit0；新spec chunk4416e4及本文chunk785a41 exit1均无输出 | 新文件no-index exit1仅表示存在差异，无空白诊断 |

动态命令为Node22清继承NODE_OPTIONS后`node --import tsx --test --test-timeout=20000 tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts`；修后仅加`--test-name-pattern='invalid source'`运行受影响项。strict为同入口`node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node`。九个distinct场景已有通过证据，最终版本按首9加受影响1收取，未声称最终full9复跑。全部B exec已退出。

专项覆盖四action各四waiting/unknown、direct及关联message、源持久未知与本地release未知分离、四terminal及不同query refs去重、并发/冷writer恢复、旧terminal与state/context冲突、伪source/身份/binding、原读取及terminal保存持门、caller修改输入隔离、丢失append ack及后续显式恢复。每个fixture收尾检查旧report/lifecycle/emitter/observer副作用0及providerCalls0；借用writer在消费后仍可使用。预期SQLite实验提示、空fixture目录debug及故意冲突/ack警告不作为失败。

### A 原事实消费只读互签

B已实读A `read/loadA2AObservationFacts`、`terminalFact`、canonical、`confirmedConsumption`、兼容判定、`consumeA2ATerminal`及新七项，当前known terminal、固定consumer/binding/task、准确source原commit与冷读/竞争/ack边界未见具体接口或等待阻断。最终小差异另已实读：`commitReturned`仅在原commit成功返回后置true；写后读回失败当次保持append_unconfirmed，不在catch同次补读为already；仅commit本身非CommitResultUnknownError竞争失败可读原完整赢家。没有新增自等待、第二ledger或writer释放。

A原owner直接回交且A.md已登记：首7项session26240/chunk71b6a0为6pass1fail exit1，首strict session51764/chunk364cce exit2；修补首次声明误置导致session18140/chunkb029c1 ReferenceError及session1256/chunkbc8d56 TS2304，均保留。修正后受影响并发/ack/postread三项session34211/chunk42cc77为3/3 exit0，最终strict session58243/chunk30d09e exit0；七distinct按分批证据收取，非修后full7。全部A exec据原owner已退出。B未代跑或代poll A，以上动态是原owner回交，不冒独立复验。

A已实际只读B两生产及新九项并在A.md记录无具体阻断，认可snapshot、六字段consumer、原facts先读、localRelease独立、current非terminal先返、terminal await原helper与全部旧副作用0；A未代跑B。双方限定互签齐，不扩大为宿主装配或全阶段收口。

宿主仍须在原storage关闭前等待prepare→execute（含观察append）→consume实际结束；adapter.dispose仅IO，原active drain与固定binding宿主接线仍由后续准确owner锁实施。本批无安装、shared dist、提交、推送或部署，也未验官方peer/真实provider。实际get_goal仍为旧P0-18且status=blocked，不新建/重置/标完成该旧goal；本批有限入口完成不等全P0-27或阶段4完成。

## 09:00 真实 finite 实例与宿主早 drain 可锁短合同

本轮仅本文准备，不改生产/测试、不复跑旧green。已实读README09:00与原Factory、AgentSessionRuntimeBundle、createAgentSession、AgentSession、AgentHandle、TurnRunner、storage及adapter释放路径；A/E/协调直接接受下述最终早listener方案。此前“只在configuredDisposer等待完整流程”存在真实提前关闭writer，不能继续作为实施合同；本轮曾提出新增beforeSessionDispose hook候选，已由复用原API方案取代，不扩createAgentSession写集。

### 原实例与最薄注入

`AgentSessionRuntimeBundle.ts:308`在compose后创建或复用`dependencies.oneShotSubagentPort`，`:335`将同实例交sidecar modules。`createAgentSession.ts:228`调用`__configure`时传的`input.dependencies`已是该compose结果，`input.storage`是本session准确storage；Factory的`prepared.baseDependencies`不能冒compose后实例。Factory在原`composeDisposer`的configure阶段捕获该port，用闭包保持原方法调用，借`input.storage.transcript`，不new第二OneShot、不借另一session writer。

```ts
// A's Factory controller captures the original finite port.
type SessionA2AFiniteBinding = Readonly<{
  writer: AgentTranscriptWriter;
  finite: Pick<OneShotSubagentPort, 'consumeA2AObservation'>;
}>;
// In A's existing Factory __configure closure:
const port = input.dependencies.oneShotSubagentPort;
// Missing port/storage rejects configured A2A before publication.
const finite: SessionA2AFiniteBinding = {
  writer: input.storage.transcript,
  finite: { consumeA2AObservation: value => port.consumeA2AObservation(value) },
};
// Private controller in A's existing Factory; no extra host helper.
type SessionA2AHostLifecycle = {
  activate(): void;
  stop(reason: string): void;
  drain(): Promise<void>;
};
```

上述类型是可锁注入形状，不要求新公共DTO文件。A/E交叉在途布局由唯一`A0900-final-1`冻结：E仅新`src/cli/SessionA2AOperation.ts`纯组合及`SessionA2AOperation/SessionA2AOperationOutcome`，A在原Factory私有控制器持staged/bounded active/stop/drain及handle.a2a execute/recover；此前`SessionA2AHost.ts`合并候选撤回，不建第二helper。host每次操作由可信闭包绑定完整FrozenBinding与固定首consumer六字段；caller不替换writer/endpoint/generation。operation DTO和可信选项由E原owner给准，不借本节开放模型provider。send/cancel/followup复用原prepare→execute（内含append）后交finite；query必须原admitA2ACall→client.query→appendA2AObservation确认准确source后交finite。

冷事实恢复仅原read/consume且同样登记完整Promise，不mint旧live、自动send/query或触发旧report/hook/observer。最终required输入为`recover({consumer, source, localRelease: LocalRelease})`，由可信host提供真实释放证据；cold缺证须传unknown，不能以本次没有新IO伪造历史attempt released。B原finite先核source保remote validated，再以local_release_unknown阻止terminal消费。此唯一字段修正已由B回签A/E，其他finite合同不变。

### 实查关闭顺序与无环条件

`AgentHandle.ts:274`同步置draining，`:283–323`实际等待全部disposeStart listener后才默认abort/队列/activeRuns及onDispose。`createAgentSession.ts:259–277`的onDispose依次memory drain、session.dispose、configuredDisposer、resources.dispose；而`AgentSession.ts:324–326`调用`TurnRunner.dispose`，后者`:805`已先close transcript，再loop.dispose。故configuredDisposer不是早writer屏障，storage.dispose最后执行也不能补救已关闭的transcript。

最终复用原`handle.addDisposeStartListener`，在handle仍active的`__configure`内注册：

```ts
handle.addDisposeStartListener(reason => {
  host.stop(reason);
  handle.abort(reason);
  return host.drain();
});
```

`host.stop`同步封闭准入，abort所有已登记操作的本地signal并启动其adapter.dispose；prepare尚未进入writer的操作也必须在原活动记录内，不能只抓当前HTTP。`handle.abort`原`:209–212`同步取消maintenance与session，明确在listener等待前发出，不能依赖finishDispose中位于listener之后的默认abort。`host.drain`实际等待每个完整prepare→execute/观察append→finite consume及全部已启动IO释放Promise结算，聚合失败后才返回；一项失败不能短路漏等其余项。adapter.dispose只等IO，单独返回不足以授权close。

活动跟踪仅A原Factory私有控制器内有界Promise集合，建议同现有8个并发上限；先同步登记完整operation与取消owner，再以微任务开始prepare，finally仅在完整流程实际结算后移除。stop后拒绝新操作，不把done历史留在集合，不加业务registry/第二ledger。operation不能并入handle.submit/runMaintenance/admissionTail，不能await handle.dispose、whenIdle、session.dispose、configuredDisposer或host.drain；prepare/execute/finite只等原IO与writer，不反等释放owner。等待边因此是Handle→早listener→host独立operation→原IO/writer，后续session/transcript close无反向边。无响应IO或写入门不放开时继续真实等待，不冒有限超时drained。

listener必须在active期注册：`addDisposeStartListener`的already-disposing分支只启动回调且不将其加入原等待，不能用作发布后补注册。configuredDisposer仅作幂等stop/drain及原continuation/prepared资源释放后备，不担任早屏障；禁止让host operation的finally反向await该disposer。

### create、recreate 与失败回滚

Factory `__configure`只构造staged host并先注册上述listener，不publish、不允许任何execute/recover；后续configure或builder抛错时无active A2A，原直接session.dispose rollback不会遗留未来append。仅resume/create完整成功返回后，Factory在原handle上定义只读host-only `a2a`能力并activate；不新增onReady回调，不改AgentHandle核心公共类。缺可信配置时保持普通handle且无A2A能力。

published host只经原Handle.dispose关闭；recreate按原Factory`:196–200`先await releasePrevious（含早listener完整drain）再prepare/create新storage，不复用旧host或旧adapter。发布后任何Factory失败必须先await已创建handle.dispose，再原prepared/storage rollback；若将来增加可调用用户回调，回调可能先启动operation再抛错，亦按published处理。raw session.dispose不能绕过published host早屏障。staged host清理只能停止/释放已取得资源，不把尚未发布视作有live资格。

### 精确候选写集与最小门禁

| owner | 下一锁候选准确文件 | 本合同职责 |
| --- | --- | --- |
| A | 原`src/cli/ProjectSessionFactory.ts`；新`tests/cli/A-phase4-a2a-host-lifecycle.spec.ts`；A表 | compose后原port/exact writer、私有staged/有界活动controller与execute/recover、成功publish、早listener、recreate与失败回滚 |
| E | 原`src/cli/ProjectRuntimeRegistry.ts`、`src/cli/ProjectRuntimeResourcesBundle.ts`、`src/cli/ProjectSessionRuntimeBundle.ts`；新`src/cli/SessionA2AOperation.ts`；新`tests/cli/E-phase4-a2a-host-operation.spec.ts`；E表 | 固定选项/真实generation类型接线与SessionA2AOperation/Outcome、薄四action纯组合，不另持活动生命周期 |
| B | 仅本文 | 原OneShot/SubagentProvider无需新增生产写；最薄consume签名已存在 |

下一锁最小动态须从原Factory返回的真实handle.a2a进入native storage+受控peer，不能测试另new OneShot私拼替代。覆盖正常send→finite/query→一次terminal及旧report/hook/observer0；prepare未入writer、HTTP header/body、观察append及consume四类持门时dispose先封口/abort且门未释放不close；同时有session/maintenance时listener先显式abort且不互等；configure抛错零active、发布失败先handle drain、recreate旧drain后新storage、缺配置普通session及冷恢复零自动网络。仅新增/实际受影响最小例及strict，不跑旧green。本轮没有动态验收，不以源码顺序声称装配已实现。

已实际读A.md09:00完整`A0900-final-1`合同：纯helper准确参数为`{client,binding,writer,finite:Pick<OneShotSubagentPort,'consumeA2AObservation'>,operation}`，返回保各action原remote outcome与finite；原Factory交叉返回`ProjectSessionHandle = AgentHandle & Readonly<{a2a?:SessionA2AHostPort}>`，execute/recover及上述真实release字段一致。create/recreate/发布失败/原configure清理顺序、最多8活动和准确原实例接缝均与本节一致，未见有限consumer或等待边新增阻断。A确认专项路径如表；E路径按A/E最终唯一布局收取，不据此授予B生产写权。

本轮get_goal实际仍旧P0-18、status=blocked、tokensUsed=1997978、timeUsedSeconds=9804，remainingTokens/completionBudgetReport均null。无工具恢复/替换该目标，不假complete；该旧状态不阻止本次已授权的仅表短合同交付。无生产改动、安装、提交、推送或部署。

## A0900-final-1 正式实现首次有限源码复签

README09:00正式实施锁已由A/E落生产，前节仅准备状态保留为历史。正式锁统一E专项为`tests/cli/E-phase4-a2a-session-operation.spec.ts`，替代前节候选host-operation文件名；A仍`tests/cli/A-phase4-a2a-host-lifecycle.spec.ts`。本轮B仅本文，不改生产/测试、不代跑或代poll任一原owner检查、不复跑既green。

B已实读原`ProjectSessionFactory.ts`的create/recreate、composeDisposer、publishA2A、createSessionA2AHost完整实现，以及新`SessionA2AOperation.ts`全文和E新五项专项；原Registry/ResourcesBundle/SessionRuntimeBundle仅核本批可信generation/selection接线，不把其余既有脏改计为本批。下述为当前源码有限结论，不等动态通过。

| 准确接缝 | 实际源码结论 |
| --- | --- |
| composeDisposer原实例 | `input.dependencies.oneShotSubagentPort`捕获原compose实例，以闭包`value => port.consumeA2AObservation(value)`注入；借exact `input.storage.transcript`，缺storage/port或非active拒绝发布，无第二OneShot |
| recover真实release | public类型必填`LocalRelease`；请求在首await前clone/freeze，直接传原finite；不硬写released、不发HTTP，unknown可保validated remote但阻止terminal消费 |
| 完整活动等待 | execute/recover先同步核active/8容量与身份，track同步登记task/entry，微任务才work；原task覆盖全部prepare/read、HTTP、观察append、finite consume与client.dispose，实际settle才删entry |
| 早close屏障 | active configure期注册listener，先host.stop封口/abort并启动client释放，再handle.abort取消session/maintenance，最后return缓存drain allSettled完整task；原Handle等待后才onDispose/session/TurnRunner transcript.close |
| IO失败收取 | stop启动的dispose Promise由entry缓存，work成功/失败两分支再await同Promise；失败聚合而非丢弃，drain等完整tasks，未新增race/自等待或第二pending历史 |
| staged/发布/失败 | configure只staged无operation；create/recreate完整成功后原handle只读属性+activate；成功取得handle后发布失败先await handle.dispose，之后原rollback；recreate先releasePrevious再新storage |
| 四action纯组合 | send/cancel/followup await原prepare/唯一execute含append，再以真实refs交finite；query原admit确认→client.query→append确认→finite，append未知保原remote并传持久unknown，不伪ref/重发 |

原finite没有旧fork/run/report路径调用，四action最终均沿原B独立消费入口，usage unavailable；helper/Factory没有新SubagentReport、completed、hook或observer调用。操作只等原writer/IO，没有反向等Handle run/maintenance/idle/dispose、configuredDisposer或host.drain的边。**上述已读实现的finite实例、真实release及早drain范围未发现具体源码阻断。** 原raw session.dispose绕过published host不在保障内；不响应IO/写门仍可能持续等待，不把abort发出等同实际释放。

E直接回交首五项为3pass2fail，失败为测试sourceOf参数层级及跨session应reject的断言，已修fixture、未改生产兜底；B已读当前修后五项，覆盖真实Registry→Factory/固定快照、四操作原facts/recover、准入未知零HTTP与观察append未知、session/generation隔离、无配置。首失败准确出口及修后受影响/strict仍待E原owner回交，不预记通过。A生命周期专项在本次实读时尚未出现，prepare/IO/append/consume gate、提前session/maintenance取消及回滚动态仍待A；因此此刻只源码有限复签，不签这些未收到的测试结果。

本轮实际get_goal仍旧P0-18 blocked（tokensUsed1997978/timeUsedSeconds9804，remainingTokens/completionBudgetReport null），未修改。B无生产、测试、安装、shared dist、提交、推送或部署；官方peer/真实provider/公开模型入口与全阶段收口不由本次源码复签推出。

E随后直接回交实际分批出口：首5项session45873/chunke0d1ad exit1，3pass2fail；仅fixture上述两处修后受影响2项session51201/chunk21698f为2/2 exit0；新增cold reopen及action allowlist后受影响2项session4981/chunk79a7a8为2/2 exit0。当前6个distinct按分批证据通过，不冒单次full6。首入口strict session33768/chunk3dff36 exit0；随后generation非空number guard消除非空断言及cold/action增量后的最终strict session19853仍待原owner实际退出，不把首strict替代最终。B已实读这些当前增量：cold先dispose原handle再从同Registry重开native writer，真实recover仍already且HTTP计数不增；allowlist在网络/持久前拒绝。generation guard不改变finite/等待边结论。以上为E原owner结果，B未动态复验；A lifecycle gate尚待收取状态保持。

E最终strict随后实际回交session19853/chunk5b7e5d exit0，解除上段该在途项。E另发现原adapter constructor把URL规范化而Factory binding使用原selection，非规范URL可能使finite原binding精确核对失败，正新增真实Registry dot-segment反例；该新增边尚未回证，原六项结果不覆盖它。B已核adapter原constructor:154–156确有规范化，保持当前原规范binding源码签范围，不预签该新边。

A生命周期专项随后出现首个admission写前gate case，B已实际读：原host发send在recordSessionEvent准入写前持门，Handle.dispose未完成且零HTTP，释放后期望operation reject。此刻无close spy及其他prepare未入writer/HTTP/观察append/consume/提前maintenance/回滚门动态证据，B已提醒原owner预挂预期reject处理、后续准确门禁和实际出口再有限收取；没有代跑或把该单断言称完整drain验收。

### E 最终 URL 一致性差异与出口补收

E实际复现URL反例chunkf7bd98 exit1：remote已nonterminal但finite为unknown；修复仅原ResourcesBundle，在structuredClone可信selection后以`new URL(...).href`规范化endpoint/cardUrl，再沿原adapter constructor验证并冻结。B已实读当前`:232–248`及真实Registry非规范endpoint fixture：Factory从同一规范化selection派生binding，adapter保存相同URL，原finite source reader不再与另一URL拼写比较；未改变writer、scope或等待边，当前有限源码无剩余该点阻断。

原owner回交修后受影响真实Registry1项session58950/chunk2eaafa为1/1 exit0，最新strict session21917/chunk261509 exit0，覆盖E四生产及当前新专项。六distinct仍按首3通过、修后2与cold/action等分批证据收取，URL为已有case受影响重验，不另冒第七项或最终full6。URL失败历史保留，B未代跑。A生命周期关闭门与其原出口仍单独待收；E本批已收结果不替代A完整drain动态。

E随后独立新增第七项真实Registry/Factory操作例，B已实读新增全文及E.md§28最终窄补验：send INPUT_REQUIRED与query AUTH_REQUIRED均waiting，原facts零terminal消费；随后显式query COMPLETED返回consumed，同consumer新query refs返回already_consumed；原JSONL仅一条a2a_terminal_consumed、零subagent_completed，四次实际请求准确为SendMessage/GetTask/GetTask/GetTask，无自动补发或新usage。该新增例原owner出口session93022/chunke99c36为1/1 exit0；末次E四生产及当前新专项strict session84802/chunk656824 exit0，生产无再改。现7个distinct按分批证据通过，非单次full7；上段“六项”是该新增前历史计数。B有限源码结论保持，以上动态仅原owner回交，未代跑；A lifecycle gate仍独立待回，不升级完整生命周期验收。

### A 首六项关闭持门与新增六项只读收取

A随后回交首6个distinct动态session48190/chunk902696为6/6 exit0，入口strict session8453/chunk2cc480 exit0；首失败chunkdae85f为fixture缺PILOT_HOME，chunk51c59b为错误期待operation reject（原有限结果实际unknown），均保留且未通过修改生产来迁就。B已实读当前新专项全文：四stage分别持prepare查询尚未入writer、admission、observation、terminal consumption写门，均直接spy writer.close=0、dispose未完成、同步拒新操作，并在门释放前断言maintenance已收到abort；释放后operation与dispose实际fulfilled且close发生。零HTTP适用于前两门，后两门实际1HTTP。

第五项真实localhost持HTTP body，由Handle.dispose取消后原operation有限unknown且dispose完成，close实际发生；第六项八个完整operation同计容量，第九个同步拒绝，caller修改projectKey后结果仍原project。该快照断言明确覆盖projectKey，不另冒text已单独断言。前四项实际运行maintenance取消，未直接运行active submit turn，不将其扩大为active session生成动态。源码中handle.abort同时覆盖session与maintenance的既有结论保持。

当前另外新增六项已由B只读：configure/assembly/publication三故障均未公开能力且零HTTP，原configured release在已成功取得时一次，close发生；recreate正常/新configure失败两分支在旧observation持门期间无新storage，旧disposed后才第二storage，失败回滚不派第二网络；recover原source read持门时close=0，放门后准确terminal且仅原先1HTTP。故障测试仅用私有prepare注入configure故障，操作/storage仍沿实际原Factory链，不冒真实外部故障发生。新增六项动态及覆盖当前全部fixture的最终strict仍在A原owner执行，尚不登记通过。Factory生产据A无后改，B所审finite/等待边无新增具体阻断；所有动态均原owner报告，B没有代跑。

A第二批随后直接回交session78329/chunk9d8a87为新增6/6 exit0，解除上述新增六项动态在途；12个distinct均已有分批通过证据，非full12复跑。B已实读全部这十二项的gate与rollback断言，准确finite实例、close前完整等待及所测失败路径限定范围无具体剩余阻断。当前最终入口strict准确出口仍待A回交；active submit session提前abort及drain失败不短路尚由A补门，不据现有maintenance/成功释放用例代签这些增量。

### A active submit 与失败 drain 增量复签

B已实际读新增两项全文并重读Factory原composeDisposer/controller：active submit项通过原Handle.submit进入注入runner，runner只等待原`input.execution.abortSignal`；另一独立A2A admission持门时dispose已让runner记录canceled，随后才释放A2A门并等待原turn/operation/dispose结算。该项证实真实Handle active submit接缝的提前取消，runner为受控注入、不称真实model/provider生成。

失败drain项同时登记两个原host操作，首admission受控reject、第二admission仍持门；首失败结算后两次tick依旧直接close spy=0，放第二门后分别reject/fulfilled，最终dispose reject但Handle进入disposed且close发生。其断言与Factory原allSettled、逐项错误聚合一致，不因一reject遗漏其余原writer工作。没有新增反向等待或生产变化，B在已审finite/完整等待边范围无具体剩余阻断；错误结果不冒资源成功receipt。

A原owner回交这两项session42352/chunk88da86为2/2 exit0，当时最终入口strict session76269/chunk731d10 exit0。首增量fixture误用input.abortSignal及缺AgentInput.type，导致strict session96337/chunk982be2 exit2；dynamic session87329因错误等待running后中止，chunkf41109 exit1，原输出7f881e有TypeError。改为原input.execution.abortSignal与type:text后通过，保留失败历史。现14个distinct分批已有通过证据，非full14复跑；B未代跑。

独立listener注册抛错项当前已读到：在原configure后注入addDisposeStartListener抛错，仍断言无port/零IO、原configured release一次及原Handle disposed；该项与最小旧resume ownership/rollback两项尚在A原owner运行，未登记通过。新增listener后的最终strict准确出口也须原owner回交，不能用此前731d10替代。本轮B仅本文，未改生产/测试、未安装或提交部署。

### A 最终出口补收与有限复签完成

A最终直接回交新增listener失败项session3478/chunk882f3b为1/1 exit0，最小旧resume ownership/rollback两项session29865/chunk045cca为2/2 exit0，当前全部新入口strict session52261/chunk91571f exit0；Factory tracked空白chunk35b5f1 exit0，新spec no-index chunk08b900 exit1且无诊断。全部A exec据原owner已退出，Factory初版后无生产行为变更。上述旧两项仅原owner定向验证，不冒旧全套或B代跑。

B本次再次实际读最终active submit修后、failed-drain、listener注册失败全部断言及A.md正式实现/完整失败与分批出口，和此前Factory/全部15新项只读一致。早listener显式取消active session/maintenance、完整operation及IO实际结束才关原writer、单项失败不短路、staged及注册/发布/回滚、exact OneShot receiver与recover真实release，**在本批已审有限源码和所列本地门禁范围内无剩余具体B阻断，最终限定复签完成。** 当前15个distinct按6+6+2+1分批通过，非full15；首失败/中止及受控runner限制均保留。A表披露曾误代跑E当时5项chunkd4118a exit0，仅为当时快照，不替E最终7项、不增加distinct；B自身未代跑任一组。

上述有限复签不认证raw session.dispose/裸Factory.dispose的host释放、无响应IO的有限结束、真实model/provider生成、官方peer、外部效果exactly-once或全P0-27；D来源/scope与协调收口仍归原owner。本轮只补本文，无生产/测试或重跑，旧goal blocked不改。

## 09:32 B 条款与日志逐项收口复核

本轮遵循README09:32，仅追加本文；原阶段0的“不满足”和上文准备/在途状态保留为历史，不回写为已验收。权威来源为`module-entity-contract.zh.md:414–450`（ME），`acp-integration-contract.zh.md:26–28/:40–41/:108–117/:123–140`（ACP），以及`phase-0-work-items.md:2256–2277`原E/coverage L50–54。E负责ACP十一类及A2A-T1–T5完整映射；下表只收B有限结果、重试owner和等待/完成屏障，不代签内容、scope或卡片兼容。

### 条款、符号、原出口与当前状态

| 原条款 | 实际符号及已核行为 | 既有最小原验证出口 | 当前状态与边界 |
| --- | --- | --- | --- |
| ME418/426、T2/T4：返回、远端确认、持久收据分离 | `SubagentProvider.ts:19–40`的`A2AFiniteFacts/Outcome`独立保存remote、localRelease、observationPersistence、usage；`OneShotSubagentPort.ts:71–125`先经A原`loadA2AObservationFacts`核完整source，不凭confirmed标签消费 | B新专项首9/9 `28373/f7ca37` exit0；六字段守卫修后受影响1/1 `16292/4e22e2` exit0；最终strict `39261/a533b2` exit0 | **已实现，host-only有限入口**。九个distinct为分批证据，未最终full9；持久unknown不造ref，usage unavailable不造计量 |
| ME445、T4：INPUT_REQUIRED/AUTH_REQUIRED不变成功，流尾不造收据 | 原finite四waiting、message、current unknown在terminal消费前返回；旧lastConfirmation不冒当前状态。四terminal才await A原`consumeA2ATerminal` | 上行B出口；真实Registry→Factory等待/query新增1/1 `93022/e99c36` exit0，E最终strict `84802/656824` exit0 | **已实现**。等待立即有限返回，不等远端业务完成；显式query转terminal后同consumer一次消费，新refs读already。没有旧report/completed/hook/observer |
| ME426/439/446、T4：唯一retry owner，未知副作用先核原task | E `A2AClientAdapter`唯一网络发送/query/cancel/followup；`SessionA2AOperation.ts:41–68`每动作一次组合；A原prepare/live execute共享完整Promise含append；B finite只读/消费、recover无网络。原模型provider attempt归C、Loop插件恢复归原Loop，均不获得重发ACP prompt/A2A task权 | B原重试owner表及finite专项；E四动作/准入未知/cold分批7个distinct，最终strict同上 | **已实现的策略是自动重试0**。可信host可另发一次原task query；无taskId不能补造目标或新send。自动轮询、退避/多attempt调度为**当前profile显式不支持**，非待补scheduler；进程内Promise复用和本地消费去重不证明远端效果exactly-once |
| ME419/444/448、T4：取消请求、本地释放、远端取消分别证明 | adapter cancel只按原远端快照确认；finite保localRelease unknown并阻止消费，仍保validated远端事实；`SessionA2AOperation`保每action原remote outcome | E原cancel专项及四动作分批证据见本表前历史；B localRelease/source/ack反例见首行 | **已实现所列本地合同**。IO dispose不等remote cancelled；远端取消拒绝/未确认保持非终态或unknown。官方peer取消兼容属于**外部证据缺失** |
| ME419/428/448、T5卸载：stop→完整drain→关借用writer | `ProjectSessionFactory.ts:387–397`捕获compose后exact OneShot及transcript，active期早listener先stop/handle.abort再drain；`:466–519`同步登记完整prepare/read→HTTP→append→finite→IO释放，allSettled不短路；没有反等Handle.dispose/idle/maintenance | A15个distinct按6+6+2+1分批通过；最后listener1/1 `3478/882f3b`、旧resume定向2/2 `29865/045cca`、最终strict `52261/91571f`均exit0 | **已实现published Handle.dispose路径**。四writer门未开放close=0，active submit受控runner及maintenance先取消；失败drain仍等其他项。raw session.dispose/裸Factory.dispose不提供该host保证，为**明确不支持的绕行路径**；不响应IO/writer时真实等待，不承诺有界drain |
| ME428/448、T5替换/断连：保旧身份，新绑定不迁移旧task | 原Factory recreate先await releasePrevious再prepare新storage；固定generation/binding快照，recover只读原同binding source；adapter断连保当前/最近确认，不自动重发 | A recreate/recover持门分批例；E cold/action/固定generation分批例，最终strict如上 | **已实现当前绑定合同**。跨端点迁移旧task、冷恢复旧live发送资格为**显式不支持**；官方两端断连/释放行为仍**外部缺证** |
| ME443、T1及T5启动：发现卡片、必需能力缺失拒绝激活 | 已读Factory `publishA2A/activate`、ResourcesBundle constructor校验及四action helper，均无readCard；primitive `readCard/validCard`不进入宿主激活路径。E09:32直接复核确认一致 | 现有primitive卡片测试、host本地7项不覆盖真实card准入，不能借其通过 | **未实现**。最小候选为E原Registry/ResourcesBundle准备路径配A原Factory发布前async卡片准入；坏/不兼容卡片零send且无published port，好卡片保同一fixed binding。准确签名/写集由协调另锁，B无生产写权 |
| ACP40/41/113/123：一个prompt一次submit，cancel精确原run，不重发 | `AcpGatewayAdapter.execute:224–293`仅一次submitTurn；uncertain绑定拒绝下一prompt；`cancelActive`捕获session/run并核原confirmation身份。取消不反等prompt，自然success不被迟cancel冒改 | E两个新确认专项11个distinct分批，最终受影响2/2 `26091/7202d4`、最终strict `68385/adb5c6` exit0；首失败保留见前文 | **已实现当前进程内profile**。unknown不自动复用/重试；无足够原确认仍应用错误，不发虚假cancelled |
| ACP40/108/111/117/140：宿主确认加交付屏障才响应 | adapter保存terminal继续耗尽原iterator，逐个await update，错误立即触发原取消以解除permission等待，末尾await原callback/取消；`InProcessGateway.ts:1863–1883`仅自然消费、pump完成、无timeout/确认与持久失败、无replacement才normal_path_completed；transport.completed原Promise等shutdown所有handler/write，CLI再等原root释放 | 发送失败/permission与重连受影响各1项`b2d670`/`57f1d6`、strict `23596/adf202` exit0；completed两分支`55745a`，CLI新增/影响分批10个distinct，最终strict `96723/50373d` exit0 | **已实现限定normal-path及stdio释放合同**。EOF、旧done、whenIdle、delivery观测都不是资源receipt；timeout/claimed replacement/清理失败保持unknown。真实provider、官方ACP client和全部工具/后台资源完成仍**外部缺证或该profile不支持**，不从本地subprocess退出推出 |

上表的B/E/A出口分别来自本文既有原执行记录与原owner直接回交，本轮没有代跑、代poll或复跑。E7、A15、ACP11等均为不同case的分批证据，不是最终全套重跑，也不能相加成为条款完成比例。A原单ledger消费只证明固定consumer/task的本地事实消费，不扩大为远端效果、hook或任意业务全局一次。公开模型provider/tool接入和A2A server并未由host-only client能力实现，保持显式不支持；正式peer/真实provider证据保持缺失，不用接口存在填平原阶段0目标。

### B 阶段4 catch 增量并入既有覆盖

本节是原`phase-1/B-catch-inventory.md`的阶段4人工增量，当前只写B表，不重生成或修改阶段1工件。旧226文件/234 handlers/155零handler是旧快照，不能作新增两catch后的当前总数，更不能据此宣布全项目日志完成。B本阶段生产写集仅SubagentProvider有限类型、OneShot独立finite；旧deadline脏改不归本批。ACP/CLI/Factory/Gateway/adapter及A原事实catch仅为接缝只读，不纳入B日志签认。

| B生产文件/准确位置 | 原取消/fallback语义与本层日志 | 实际关联及未完格 |
| --- | --- | --- |
| `SubagentProvider.ts:19–40` | 仅类型，文件无catch/Promise.catch/rejection handler | 零handler，非动态日志覆盖 |
| `OneShotSubagentPort.ts:96–98` source catch | `logLoopCatch("one-shot-subagent:a2a-source", synthetic Error, "warn", {})`后有限返回invalid_source；不重试、不写completed、不释放writer | 有本层warn路径，但fields实际为空；原caught cause丢弃，仅规范化新Error，原name/code/thrownType未保留。source校验/读取共用此catch，不能假称已有可信ID全可用 |
| 同文件`:121–123` consume catch | 同helper的a2a-consume warn后append_unconfirmed，保validated remote；不二次消费/补读、不改原await顺序 | 同为空字段/合成Error；此处已有验证后的captured consumer，仍未记录原sessionId/turnId。属**具体日志未完格** |
| 同文件旧`:325/338/360/376/397/424/513` | 原run/dispose/completion/lifecycle/event/observer catch，阶段4未改；沿原阶段1人工清单及生成附录 | 本轮不重审所有旧handler、不把旧5/5日志测试当新增finite catch动态断言。新增finite恰2个catch，无新增Promise.catch或then rejection handler |

finite没有AbortSignal输入或单独取消catch分类；当前两个失败入口均warn，不能声称预期取消已按debug区分。既有B finite专项触发坏source/ack分支，但没有assert日志关联或原错误诊断，故只有业务fallback动态证据，日志字段仍未验证。下一最小修复应保留异常降级warn；若能按原错误可靠识别预期取消，再依原合同debug/info，不能仅凭调用发生在dispose中降级。

底层`src/agent/loop/catchLogging.ts`本阶段未改，本轮已逐段只读：优先原RuntimeObservation logger，否则JSON到stderr；safeFields仅保允许的标量原ID，safeErrorDetails只保有界name/code/thrownType、不写message/stack。logger/序列化失败走固定stderr，stderr再次失败停止，不递归；name/code getter防护丢该字段，fields getter防护退空后仍尝试外层记录，都是日志设施内部保护。无stdout路径，日志失败不替换finite返回。该结论是本helper源码范围，不替代原logger其他实现、所有stdio入口或全项目日志验收。

**可单独锁的B最小执行缺口：**仅原`src/agent/sub/OneShotSubagentPort.ts`两个finite catch改为接收原cause并交既有safe helper；在consumer验证后缓存真实sessionId/turnId等已核允许字段，验证前失败只用安全可得字段/阶段，日志取值不能再抛错或伪造ID。无需改有限DTO、A ledger、remote adapter或公共logger。验证仅增补原`tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts`受影响case：原cause的允许name/code、可用原ID实际保留；source/consume仍各原unknown原因；logger抛错及stderr失败不改变原fallback，零provider/旧completed副作用。随后仅受影响case与该入口strict，不重跑旧green。此为待协调另锁提案，本轮未实施，不能登记日志完成。

E已直接回交其card激活缺口及adapter/ACP/CLI增量日志未完格，具体处理留E表和原writer；A新Factory catch亦由A按其锁独立收口，不以本轮B源码复签代签其日志。当前可执行缺口至少包含上列卡片准入与B日志原错/关联修复，阶段4仍未整体通过。

本轮实际`get_goal`仍旧P0-18 memory integration、status=blocked、tokensUsed=1997978、timeUsedSeconds=9804，remainingTokens/completionBudgetReport均null；未重置或伪标complete。仅本文文档编辑及定点只读，无生产/测试改动、测试执行、安装、shared dist、提交、推送或部署。

本文no-index空白检查chunk7fe09c exit1且无诊断，仅表示相对空文件存在差异；未运行代码测试。

## 09:32 A/B日志实施锁：B两finite catch补齐

协调随后明确批准本批唯一写集为原`src/agent/sub/OneShotSubagentPort.ts`、原`tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts`及本文；本节覆盖上节B日志未完格的当前状态，历史缺口不删除。未写SubagentProvider、A原事实/Factory、E adapter/CLI、公共日志helper或阶段1生成工件，不将整文件既有deadline/finite脏改冒算本批。

两catch现直接接原cause并传既有`logLoopCatch`；在精确consumer六字段/非空身份及binding.sessionId匹配完成后、首await前缓存原`sessionId/turnId`，失败早于该验证时保持空字段。没有从未验证source提operationId，没有添加虚构关联。仍warn：finite无signal或可靠预期取消判别依据，不因dispose场景猜debug。source仍invalid_source，consume仍append_unconfirmed并保validated remote；等待/unknown/旧完成事件、消费次数、writer借用和原await顺序均未改。

### 原B覆盖清单阶段4增量状态

| 已登记handler | 当前日志等级/实际字段 | 原语义与验证 |
| --- | --- | --- |
| `OneShotSubagentPort.ts:98–100` a2a-source | warn；原cause经safeErrorDetails，consumer已验证后原sessionId/turnId，否则无ID | invalid_source；新日志case分别核读取原TypeError/code与未验证consumer无ID；无message/stack输出 |
| 同文件`:123–125` a2a-consume | warn；原cause及已缓存原sessionId/turnId | 在原consume的source重读抛错时仍append_unconfirmed、remote validated；不补读/重发/旧report |
| 原`catchLogging.ts`底层保护 | 既有helper未改；logger失败固定stderr一次，stderr再失败停止 | 新sink失败case对两handler各验logger抛错、logger+stderr同时抛错；每次logger仅一次、固定stderr一次，返回原因和remote保留 |

此为本阶段既有清单的两handler原位补齐，不新增catch/Promise.catch；旧阶段1机器总数仍是旧快照，未为工件复跑枚举，也未认证旧全域或A/E新handler。两个新测试均沿原fixture/native storage和真实OneShot入口，分别在第一次source read及consume开始的重读处抛原cause，未mock业务helper；fixture结束仍断言provider/旧完成副作用0、terminal ledger0。sink测试使用原RuntimeObservation scope使logger抛错，原safe helper实际处理stderr可用/不可用两分支；没有更改helper或新增日志系统。

### 本批实际出口

| 检查 | 原执行出口 | 结论 |
| --- | --- | --- |
| 仅新增两个finite catch用例 | session48678/chunk9c0408，2/2，exit0 | `--test-name-pattern='finite catch'`，未跑原九项；两测试内覆盖source/consume及sink两分支 |
| 当前原专项入口递归strict | session65247/chunk223796，exit0 | ES2022/NodeNext/noEmit/strict，当前生产与测试类型通过 |

命令沿Node22 PATH并清继承NODE_OPTIONS：`node --import tsx --test --test-timeout=20000 --test-name-pattern='finite catch' tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts`；strict同上文原入口参数。以上两个exec均已实际退出，无首失败或在途项，不追加为最终full11复跑。上节B具体原错/关联未完格在本批范围内已补齐；卡片激活、其他owner日志与外部缺证仍归原owner/协调，不因此整体完成阶段4。

本批实际get_goal仍旧P0-18 blocked、tokensUsed1997978/timeUsedSeconds9804、remainingTokens/completionBudgetReport null，未修改。无安装、shared dist、提交、推送或部署。

本批空白检查：原OneShot tracked scoped chunk5c75db exit0；原新专项no-index chunk87ea54、本文no-index chunkaad06e均exit1无诊断，仅新文件差异，未新增验证运行。

## Card激活新增等待边有限只读复签

按README发布前card正式锁及A直接交接，本轮只读原Factory create/recreate、composeDisposer、publish及完整host controller，新`tests/cli/A-phase4-a2a-card-activation.spec.ts`全文和A表最终实施/出口节；E原`verifySessionA2AActivation`仅核其准确await/结果接缝，不扩协议内容审查。只更新本文，不改生产/测试、不代跑/代poll。

`ProjectSessionFactory.ts:546–563`的verifyActivation只在staged及原Handle active时首次建立activation Promise；独立card-only client沿原八字段binding与credentials，行政call及私有30s deadline不写业务facts。原track在实际helper微任务/首await之前同步写entry.task并加入原active Set，task含helper全部readCard/验证与同memoized client.dispose。create/recreate先取得完整未发布Handle，assembly未失败才await校验；清理完成后外层then复核staged/Handle active才verified，publish与activate再核状态。该末尾then不在entry.task内，但仅同步状态判定/赋值，无IO、writer或反向等待，因此不形成未排空写入窗口。

early listener原stop同步封口并abort staged card controller、启动同dispose，drain等原完整entry.task后才允许session/transcript关闭。verify/helper/IO释放均不await Handle.dispose/whenIdle/maintenance、configuredDisposer或自身host.drain，等待边没有新增自环。校验失败先沿track收取自身IO释放与原错误/独立cleanup聚合，再由create/recreate原catch await已取得Handle.dispose并rollback；assembly.failed跳过verify，publish抛原assembly.error，零GET不遮蔽原注册错误。无selection仍普通Handle，recreate仍旧releasePrevious实际结束后才新storage/card。四action与原finite/ledger/report路径未改。

已读13个distinct的具体断言：404/shape/interface/text拒绝均1GET/业务POST0且无port、原Handle disposed；body与client cleanup双门在发布前持有，随后同Handle实际send→waiting；未发布Handle关闭时cleanup门前close0，迟到available不激活；行政deadline测试推进时钟验证IO前过期，不冒真实30s等待；双失败保原cleanup成员；无selection零GET；replacement旧disposed后才新GET；assembly原错零GET；available但release unknown及成功后dispose拒绝均不发布。后两类释放故障为明确方法结果/包装注入，非真实网络释放故障；model runner受控拒绝，不冒provider生成。

A原owner出口：首11/11 session20105/chunk8aad54 exit0，新增两项定向2/2 session34350/chunk3e18b8 exit0，13 distinct按11+2分批而非最终full13。受GET影响原lifecycle仅3项session6354/chunk4378ed、原日志仅2项session79377/chunk590cd5均exit0，不新增累计成绩；三入口最终strict session88547/chunkad220e exit0。以上据A原表/直接回交收取，B未动态验证。**本批新增card等待、原结果/回滚及writer屏障范围未见具体B阻断，限定复签通过。** 上文09:32的card“未实现”保历史，该本地激活接缝现已有实现及所列本地证据；标准模式/完整T1分类仍由E/D及协调签认。

不认证raw session.dispose/裸Factory.dispose的host保证、不响应IO的有界结束、官方peer/provider、远端全部资源释放、模型/SDK公开Provider或全阶段4。实际get_goal仍旧P0-18 blocked（1997978/9804，remainingTokens/completionBudgetReport null），未修改；本轮无测试运行、安装、提交或部署。

### E card helper新增边补收

E随后直接请求同一新增边复签。本轮补读原`SessionA2AOperation.verifySessionA2AActivation`、新E card专项五项全文及E表§29.1/29.6；此前A Factory及13项已完整只读签，不重复测试。helper只复制binding并await原readCard，先判localRelease，再判available及outcome/snapshot完整八字段；不满足模式只抛校验错误，返回仅CardSnapshot。函数不含writer、finite consumer、四业务动作、retry或dispose调用，失败路径不写admission/observation/terminal，不把卡片available当业务成功。四action仍沿Factory捕获的原OneShot方法闭包和exact原writer；新增校验不另new finite实例、不进入旧report路径。

E专项实际断言固定GET后无query scope、原body持门直到真实abort/短deadline、release/binding注入拒绝，以及标准模式/接口拒绝零业务POST。其helper无资源生命周期owner，释放仍由已签A原track统一等待；因此与早stop/drain、无反向Handle/自身drain等待的结论一致，**该E→A新增校验边在B等待/原结果范围无具体阻断，有限复签通过**。卡片协议/授权完整性仍由E/D，不从此推出远端释放。

收取E原owner已退出出口：helper五项首5/5 session55351/chunk1550ee exit0、strict session96904/chunk00f114 exit0；实际Registry selection受GET影响定向1/1 chunkaec27c exit0，最终helper+两E专项strict chunk8f35a2 exit0。后两准确chunk来自E直接交接，本文不补造session号；GET fixture与四POST分别计数。A13项及最终ad220e仍沿前节分批记录，B没有代跑或重复累计。D.md565新增来源/scope签为E转交状态，本轮B未代签其内容。E§29完整条款、日志和错误码待锁事项不在本次复签范围，阶段4未整体收口。

## E§29.8/29.9日志与ACP错误码有限只读复签

协调明确本批仅B表复签。已实读E§29.8/29.9最终实施/原出口，五原文件本批catch/聚合边（ACP adapter/transport、A2A adapter、CLI、SessionA2AOperation）、三新增日志专项全文及原stdio三个分类例；只核本diff相关等待/错误语义，没有全重审旧Gateway/全项目handler、改生产或代跑green。

| 本批边 | 实际源码结论及所读断言 | B有限结论 |
| --- | --- | --- |
| ACP cancel/permission/adapter dispose | cancelActive仍缓存原cancellation并原样重抛，新增日志不替原cause；permission catch严格signal已abort且Object.is原reason才debug，其余原deny/取消分支不变。closeBindings内外allSettled先等全原task，再同步记每原拒绝/收同reason；无新stop等待 | 无新增反等或确认扩大。原safe=false/uncertain及exact run确认仍控制close，不用日志制造cleanup成功；专项私有接缝核原拒绝身份/session/run，不冒全Gateway |
| ACP transport handler/output/stop/completed | completed仅挂独立日志catch，公开原Promise未替换；handler/writeTail/permission/error delivery catch记日志后仍同步fail，不await stop。stop仍同shutdown Promise，allSettled等disposal/原handlers/writes/tail，逐失败记录后保原Aggregate及包装cause，末尾同结果结算shutdown/completed | 原等待方向保持，未新增handler→stop→handler环。专项实断言共享stop、completed同一拒绝、零stdout，发送失败保原包装cause；sink失败不变原拒绝 |
| A2A reader/perform/cancel/release/dispose及三append | 日志原cause只交安全helper；hasReadFailure与Object.is同read error特判未改，独立cancel/release失败仍安全localRelease unknown；perform仍原有限分类，不向outcome写raw异常。dispose原memoized Promise等全captured task后逐拒绝/unknown记录，再原拒绝；三prepare execute缓存含append仍同Promise | 不新增重试/请求或提前释放。read/perform按实际controller aborted分级，cleanup独立失败仍warn；原native query commit包装unknown与remote terminal独立。日志专项native query使用显式最小finite fixture，不能充作真实OneShot全链 |
| 原host query append与CLI | query只补原call关联，仍观察unknown交原finite、不伪ref/terminal；CLI signal-stop catch不等自己，finally仍实际await transport.stop再exact root.dispose一次，原错误去重/聚合/exitCode保持；直启末catch换安全helper | 没有日志引入的异步排空或第二释放owner。CLI专项覆盖import调用原run/root独立错误、sink双失败、signal及early signal；原import定向另收不累计新例 |
| ACP业务码转换 | receive原失败出口将INVALID_PARAMS保-32602，其他业务1000；允许code、可用且安全格式runId及requiresHostCheck进data.pilotdeck。sendError仍一次原send，转换后return；不调用submit/cancel/retry、不新增stopReason。原未知方法/notification分支不变 | 标准四码、业务1000、可选方法拒绝矩阵边未见新增等待/取消改变。业务fixture每条输入一次prompt，总calls=6，无自动补发；未开放load/resume或恢复旧执行 |

既有`composition/catchLogging.ts`未改，所有新增调用均同步best-effort，logger/字段/级别取值失败走固定stderr、末级失败停止，不能覆盖原业务错；本轮已读该helper，但不据此认证所有stdio/其他logger。所读三个日志专项覆盖的私有pending/closeBindings/Response reader包装与真实native commit范围按E表保留；没有将每handler静态日志存在声称每条均动态执行。

原owner实际出口按E表收取：日志14个distinct为首9+后3+后2分批；两fixture首失败分别为delivery误期底层原错（session38208/chunkd4ac31 exit1）及native query误期未包装Error（session97154/chunke3dffb exit1），仅修断言后各1/1 chunka2ad4c、session51231/chunk5470d2 exit0，不删失败、不冒最终full14。最终五入口strict session88020/chunkfebc87 exit0；旧CLI import定向1/1 chunkf0fcc3 exit0不计新增。错误码原stdio仅三个分类例session18496/chunk663150为3/3 exit0，其中旧标准四码一项不计新增；业务错误为transport adapter注入fixture，不冒每种真实Gateway异常。所有进程退出来自原owner记录，B未代跑/代poll。

**本批日志增量与业务1000转换在B所审原等待、cause/unknown/聚合、同Promise及排空范围未发现具体阻断，有限复签通过。** E§29.4/29.5旧缺口状态保历史，当前相关实现/验证以§29.8/29.9为准；不扩为旧全域日志、官方ACP/A2A互通、真实provider、远端释放或全阶段4完成。旧实际goal仍P0-18 blocked、1997978/9804、remaining/report null，不修改。本轮仅本文，无代码测试/安装/提交或部署。

## 10:02 T3非流式Task内容视图与状态消费最小合同

按README10:02和C最终P2裁定，本轮仅本文冻结B准确签名，并已直接与A/E对齐；不改生产/测试、不以旧green覆盖新内容缺口。非流式artifacts是当前必需本地实现，关闭streaming不豁免。本节取代此前B的`content`字段、`A2ATaskContentView`名或facts顶层contentView候选；按A最后回签统一`A2ASavedTaskContentView`，字段及纯helper不变，不存在两套DTO/两个读取入口。

### 最终可锁类型与原接缝

E原`A2AContentMapper.ts`导出一次Task投影`A2ATaskContent`：supported含真实taskId、可用contextId、有序artifacts（artifactId/index/canonical/parts及真实可选描述/metadata/extensions）、usage unavailable；unsupported仅真实task/context及issue，不返回部分成功artifacts。四真实Task响应出口共用，`TaskSnapshot.content`必填；四原observation可选`taskContent?: A2ATaskContent`仅真实Task答复填。Task不是chunk，不造append/last/context/PartID；缺artifacts和合法空数组为明确空快照，不以缺history冒完整。

A在原Observation/Transcript同观察commit保存准确taskContent并从exact refs冷读；不新增存储/ledger、不改状态消费键。最终A导出为：

```ts
export type A2ASavedTaskContentView =
  | Readonly<{ kind: "snapshot"; source: A2AObservationSource; content: A2ATaskContent }>
  | Readonly<{ kind: "unavailable";
      reason: "not_recorded" | "observation_unconfirmed" | "invalid_source" }>;
export function readA2ATaskContent(
  facts: A2AObservationFacts,
  source: A2AObservationSource,
): A2ASavedTaskContentView;
```

该helper仅纯读已验证facts及同一次loader已核准source；现有facts本身不带完整refs，故显式传source，不修改四facts顶层DTO再复制一份view。外层snapshot只声明不可变已保存视图，其`content.kind`沿E supported/unsupported，不另引available或交付确认。source含原call/ref，仅定位观察证据，不是稳定内容ID。

B准确签名：`A2AFiniteInput`完全不变，仍仅writer/consumer/binding/localRelease/observationPersistence，不接受caller正文或TaskSnapshot；原`A2AFiniteFacts`新增必填`contentView: A2ASavedTaskContentView`，类型从A原Observation import。原`OneShot.consumeA2AObservation`初始view为unavailable/invalid_source；持久unknown早返时为observation_unconfirmed；confirmed必须先await原loader，再同处建立remote validated及`readA2ATaskContent(facts, captured.observationPersistence.source)`视图。完成后才进入原release/current/terminal消费判断，后续所有分支保同一view。source catch保持invalid_source，consume catch保已确认view及原append_unconfirmed；无额外读取/网络/写入/释放owner或新catch。

旧观察无字段、当前unknown/message无真实Task内容均not_recorded，不拿旧lastConfirmation补正文、不伪造空产物。已经保存supported/unsupported的当前Task视图不因localRelease unknown、状态waiting、terminal消费unknown或already_consumed被清空。unsupported独立描述内容支持状态，不改真实远端COMPLETED/FAILED/CANCELED/REJECTED，也不阻止原状态terminal_consumed；仍零旧report/stop hook/emitter/observer，usage unavailable，metadata token/cost不入本地attempt账。

### 新query、冷恢复与一次消费边界

同一refs重复读取/冷recover只返回该原观察保存的不可变快照，零额外HTTP/内容交付hook；新的query refs可呈现新的已保存snapshot，即使原状态消费already_consumed也必须保该新source内容。不能将terminal_consumed当内容已交付，也不将每个query ref当一个新交付ID。首批仅提供可反复读取的视图，没有“首次交付/已交付”字段、外部副作用确认或exactly-once承诺。

稳定内容来源以完整binding、taskId、真实artifactId及part index定位，内容相等按完整binding/taskId/有序投影结构深等值，比较不含本地call/ref/远端state/time。artifact/part身份不充当版本号；不同refs的同身份正文变化允许成为不同snapshot视图，原view保原文，不自动合并/append、不按相同文本去重、不将变化当terminal_conflict。相同refs不同payload由A原commit/source校验拒绝，不用新ledger做历史去重。该比较范围是内容语义和测试断言，不新增第二内容ID或长期cache。

### 精确writer及最小新增门禁

| writer | 准确生产/专项写集 | 本批最小职责 |
| --- | --- | --- |
| E | 原`src/adapters/a2a/A2AContentMapper.ts`、`A2AClientAdapter.ts`、`src/cli/SessionA2AOperation.ts`；新`tests/cli/E-phase4-a2a-task-content.spec.ts` | 一次Task全批投影、四Task出口、原observation内容接线；真实Registry/Factory/native/localhost两artifact/重复text/URL及四action，零URI读取、unsupported保真state、空/缺、metadata不计账 |
| A | 原`src/session/events/A2AObservation.ts`、`src/session/transcript/TranscriptEntry.ts`；新`tests/session/A-phase4-a2a-task-content.spec.ts` | 原观察同commit准确保存/验证/冷读、最终A2ASavedTaskContentView/helper、旧字段兼容；不新建content ledger/修改terminal去重键 |
| B | 原`src/agent/sub/SubagentProvider.ts`、`src/agent/sub/OneShotSubagentPort.ts`；原`tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts`新增`task content view`命名case | 仅finite必填视图及原loader后读取；supported正文/unsupported终态、already后新refs变化内容、旧refs/cold原文、unknown source与旧无字段、localRelease/consume ack未知仍保view；原terminal消费最多一次且0旧副作用/provider |
| C | 仅C表内容复签 | 非流式支持范围、来源/顺序、无chunk伪造、usage不扩大；不转移生产writer |

B验证只运行新增`--test-name-pattern='task content view'`原专项case及同入口strict，不跑完整原九项/已绿日志二项；其native原facts不是宿主E2E替代，真实已装配入口由E新专项承接。必要新日志沿既有safe helper，但本B设计没有新增catch；生产签名前不实施，不为更新工件运行旧generator。A/E已直接确认最终view/helper命名及B消费顺序，C内容复签已请求；协调签名齐后另锁实施。

本轮实际get_goal仍旧P0-18 memory integration blocked、1997978/9804，remainingTokens/completionBudgetReport null，未重置或假complete。仅本文及原路径只读、跨组合同消息；无测试/strict执行、安装、shared dist、提交、推送或部署。T3本地闭环此刻仍待实施，未宣称阶段4通过。

## T3正式锁：B finite内容视图实施及首轮出口

README随后正式锁三组最终写集，B已仅修改原Provider/OneShot及原B专项。`A2AFiniteFacts.contentView`必填沿A原`A2ASavedTaskContentView`，Input未改；初始invalid_source，持久unknown为observation_unconfirmed，原完整load后同步取同captured source的saved view，再进入localRelease/current/consume分支。unsupported不改真实state，consume未知或already仍保当前view；旧无字段为not_recorded。无网络、新ledger/外部交付/旧report，usage仍unavailable。本批没有新增catch/Promise.catch，原两warn安全日志及真实关联保留，原Provider仍零catch；本阶段覆盖清单新增handler数为0。

原B专项新增四个`task content view` case，native storage+原四事实中的query source进入真实OneShot，准确覆盖：两artifact重复text和URL原序、不可变saved view；同内容新refs/变化正文新refs在already后可见、旧refs及真正dispose后重开writer冷读原文且仅一terminal fact；unsupported无部分artifacts仍真实COMPLETED；缺/空artifacts的waiting snapshot；旧字段/current unknown/direct message不借旧确认；source未确认/非法三种unavailable；localRelease unknown、consume重读抛错和append后ack丢失均保saved view。fixture after仍核provider/旧completed-hook-emitter-observer0；该B入口无fetch，不冒真实Factory/peer链，后者待E原专项。

| 本批准确执行 | 实际出口/状态 |
| --- | --- |
| Node22清NODE_OPTIONS，原入口仅`--test-name-pattern='task content view'` | session33985/chunkb6c588，4/4 exit0；没有跑旧九项或日志二项 |
| 同入口首recursive strict ES2022/NodeNext/noEmit | session67230/chunk03e79c exit2：A当前Observation175/469的unknown lastConfirmation.remote TS2339两处，及B测试299联合part.text一处，保首失败 |
| B仅fixture text取值窄修为`"text" in originalPart`后受影响case | chunk41ecfb，1/1 exit0；未改生产规避类型 |
| B fixture修后strict | session4064/chunk1536ea exit2，仅余A上述两处；已准确交原owner处理，不跨写 |

当前四个distinct有首轮通过及受影响1项修后证据，尚待A当前类型修复后的最终strict，不能以首动态替代类型收口。B互审已读A新native六项全文及validator/helper、E mapper/四Task出口/新host专项全文，定位一个实际接口差异：E PartSource支持extensions且新host fixture含urn:source，A当时part shape可选项未包含extensions，虽其contentMetadata会校验但先被shape拒绝。已交A原writer最小修正，不代跑/代写；B原fixture未带part extensions，不以4/4覆盖此差异。待A/E受影响原出口后有限复签，未预记消除。

旧goal blocked限制保持。无安装/shared dist/提交/推送或部署；当前阶段4/T3 P2尚未据本B局部结果宣布完成。

### B最终strict及跨组差异修后补收

A随后原位修正两处lastConfirmation record narrowing，并在Part optional纳入extensions、复用原字符串数组校验；B已实读准确修后源码，先前静态差异解除。A原四action/cold专项主fixture已加入合法urn:source及非法number extension，动态仍由A原owner给出口。B当前入口最终recursive strict session19261/chunk19c3e7 exit0，解除前两次strict在途/失败，保留原失败历史。本B生产自首次接线后未再改；动态仍首4/4加fixture受影响1/1，不冒最终full4重跑或总15全套。

E已实读B两生产及新增四项并直接给有限实现/动态无阻断签，其当时待strict现由本出口解除。E原host首轮session82caab/chunkd0b5c7 exit1，纯mapper及unsupported/empty两项通过，真实host因上述A extensions漏接使send观察unconfirmed失败；E首strict session80bbea/chunk20bb38也仅A两类型错。该首失败据E直接回交登记，不把B动态代签E host；仅修后失败host及最终strict出口仍待E，B不代跑。A新六项及其最终strict亦独立待回，未预记完整T3通过。

### T3 E最终出口及B有限互签

A/E均已实际只读B两生产与四项新增case，直接回交B最终有限接受；两组已收B首4/4、fixture受影响1/1及最终strict19c3e7 exit0，所审范围无具体B阻断。B据此完成自身实现与验证交接，不把互签扩大为官方peer/provider或全阶段4验收。

B已实读E§31最终实现记录，并沿已读mapper、四Task出口、真实Registry/Factory/native host专项给E最终有限回签。E首轮准确为启动82caab、session66293/chunkd0b5c7 exit1，首strict启动80bbea、session68970/chunk20bb38 exit2；上节将启动chunk写作session号，本节更正标识，原失败和原因保留。A修后仅host启动92c484、session47808/chunk568858 exit1，已过send/query，仅新fixture漏原准入必需previousConfirmation；E只补followup/cancel该字段。修后仅host启动9d1e55、session39371/chunkac2d49为1/1 exit0。E新增三项为首2加修后1分批通过，未声称最终full3。

ac2d49实际覆盖四Task内容进入原观察、两artifact/重复text/URL/part extensions、后续query新refs变文且already_consumed、dispose重开后仅card GET而旧cancel refs冷恢复零业务HTTP、旧正文保持、terminal_consumed恰1及subagent_completed为0。E最终新host与旧logging联合strict启动60a092、session76899/chunkf3c1a3 exit0；中途85b2bb exit0不代替该最终出口。旧logging native query受必填view影响仅定向session9389/chunk3129db为1/1 exit0，旧mapper ordered text/URL仅chunkf16961为1/1 exit0，分别登记，不计新增。所有E进程由原owner确认退出，B未代跑。

在B所审finite视图、原等待与状态消费范围，E本批无具体阻断，最终有限回签通过。A专项后来补入direct message拒绝、同refs冲突及新知/已知context断言，B已实读该增量，静态无新增阻断；A最终动态与strict仍待原owner准确回交，未将E联合strict冒作A专项通过。C内容复核与协调最终裁定仍独立，旧goal blocked原值及不安装/shared dist/提交/推送/部署边界保持。

### T3 A最终出口及三组实际互签补齐

A随后直接回交并落盘“正式锁”实施节，B已实读该最终记录及新专项全部增量：四action原准入保存后dispose/重开writer冷读、part extensions合法/非法、direct message拒绝、helper action/call拒绝、相同refs正文冲突及context新知/已知冲突均沿原合同；没有放宽原followup准入以迁就fixture。在B所审保存视图、原等待与状态消费范围无具体A阻断，B对A最终有限回签通过。

准确收取A新专项首session69356/chunkbb2d07为5/6 exit1，四action fixture漏previousConfirmation；其后session24866/chunk018cc6 exit1，补字段后followup仍因fixture使用终态来源被原准入拒绝。仅修fixture为INPUT_REQUIRED和匹配previous后，session45901/chunke57694四action1/1 exit0。补direct message/同refs冲突及新增context断言后，session84289/chunkb52825为受影响四action/非法矩阵和新context共3/3 exit0；**A新增7 distinct分批通过**，计首5、修后四action1、新context1，b52825两已有case不重复计数，也非最终full7。

新增断言首strict session15039/chunk2d8f59 exit2，仅fixture union未收窄及readonly赋值；A只修fixture action guard与不可变构造。最终新入口strict session97918/chunke6a059 exit0；中途22e8ef/b86bc2通过另保原记录，不替代最终出口。原facts idempotent/context受影响两项chunkdf08c7为2/2 exit0，单列旧回归。A本批进程由原owner确认全部退出，B不代跑。

至此A/E已给B最终实际有限签，B已据两组实际源码/专项及各自最终出口分别回签；A也已记录对E最终实际有限签。B自身仍首4/4加fixture受影响1/1及19c3e7 strict0，未新增生产修改或动态重跑。已将本批准确结果交协调及C；C实际内容复核和T3 P2/阶段4裁定属于其原owner，此处不预记完成。

### 收取C最终实际内容复核

E随后直接确认其已实读A最终相关增量并给A最终有限签，三组实际互签齐。C已完成并落盘“T3实际内容/usage最终复核与原P2关闭”，B已实际读取该最终节：C按实际E mapper/四Task出口、A原commit/loader/helper、B finite视图及各组准确分批出口，给内容/usage最终有限通过，关闭原“Task.artifacts绕过内容校验且未进入原持久/finite内容出口”具体P2。此前本表C复核待回状态由本节取代；关闭裁定来自C原owner，B未自行扩大验收。

本次闭环仅非流式Task.artifacts支持子集的校验、同次原commit保存、exact refs/cold读取及finite saved view；不代表外部交付exactly-once、streaming/history/status.message消费、官方互通、真实provider、远端资源释放或阶段4整体完成。B没有在收签后修改生产/测试或重跑动态；文档空白检查按no-index差异exit1无诊断登记，旧blocked goal及无安装/shared dist/提交/推送/部署边界保持。

## 10:32 阶段2–4 B catch增量归并

按README最后清单锁，仅新增`docs/plan/phase-4/B-catch-delta.json`与本节。沿用execution-discipline的窄写集/最小验证规则，未修改生产、旧inventory/generator/reconciliation，也未重跑green。清单逐路径列真实writer、phase1 JSON准确数组指针、阶段/实际改动、handler新增/修改/删除/零增量、原人工语义复核、原测试/strict引用与具体未核点。phase1历史HEAD44440c9fd及226文件/234handler/155零handler只作历史指针，不是当前总数；dirty Git diff不是干净phase1快照，不能靠整diff归属阶段。

实际归并16条生产路径，15条回指原`B-catch-inventory.json`，新增`SubagentDeadline.ts`在旧表不存在，明确标null及phase3准确写集来源，不伪造旧指针。阶段2实际改动为RequestBuilder、RequestPreparation、RuntimeObservation、AgentRuntimeConfig及hostToolPort；无新增catch，原handler及末级stderr/选级保护保留。阶段3还包括LoopPluginRuntime/AgentLoop、Continuation Manager/Port、ModelState/createLoopComposition、ToolContextBuilder/executionDeadline、OneShot/Provider及Deadline helper；阶段4仅OneShot/Provider。预登记但实际未改的Context/ObservationBuffer/modelRequestAssembly、阶段3Steer三路径、只改测试的effects任务均单列排除，不把预登记或他组dirty冒作B修改。

| 精确增量 | 归并结论与原引用 |
| --- | --- |
| phase3 Manager terminal-inspect | 新catch，原warn/child session，原inspect故障变unknown且无引用，不重执行child；P0-24 d432d3、default-options 54ed4a/643d93及原回归38909e为各自功能/strict出口 |
| phase3 Manager deadline-dispose | 新Promise.catch，原warn/child session，观察原dispose拒绝而不造成功/重试；deadline13/13 6e4b4d、受影响OneShot6c135d、capability462679、最终strict815399 |
| phase3原handler修改/删除 | Manager dispose保原错误入聚合后独立读终态，settlement-followup原调用增加validated metadata；删除旧render-error catch及不可信snapshot detail。Loop plugin-create原保护范围含显式migration，AgentLoop state原保护范围含fresh candidate，原日志body保留；OneShot run原observer调用增加deadline。逐点登记，不将保护范围变化冒新增catch |
| phase4 finite | 新a2a-source/a2a-consume两catch；09:32原位修改这同两处日志，原cause与验证后session/turn、warn及unknown fallback保持。9c0408新日志2/2及223796 strict0核原关联、logger/stderr双失败隔离，不重复计成四个handler |
| phase4 T3 | 新增handler0；source原load后多建saved view，原两catch body/logging不变。Provider及其余零handler路径如实登记，b6c588 4/4+affected41ecfb 1/1、最终19c3e7 strict0仍原证据，不重跑 |

修改数仅按清单命名的handler/保护操作计，新增和后续修改可能重叠，不可相加当当前总数。新增总计为phase3 Manager两处和phase4 finite两处；旧render-error删除单列。未逐条重新统计的旧handler不填新0或套旧unresolved空。

**具体未核点保留：** phase3 terminal-inspect/deadline-dispose有本层safe warn源码，原功能专项未给这两个准确operation各自的日志等级/关联/sink失败动态断言，不能拿功能green填该格；旧其他handler未全域重新动态覆盖。helper依赖仍原`logLoopCatch`，只保allowlist及bounded name/code/thrownType，logger失败固定stderr、末级停止，getter保护丢字段后继续外层；phase4有限日志专项验证两finite调用，不扩成所有caller。official peer/client、真实provider、冻结旧发行、Linux/Windows及远端资源释放的缺证保持。A/E/D/C路径仅列真实writer与排除理由，不代签其清单。

首JSON/指针/路径检查chunk9bc0fa exit1只发现排除项Gateway路径少client目录，已改准确`src/gateway/client/InProcessGateway.ts`；不涉及生产。最终检查仅JSON解析、16路径唯一性/存在、15基线指针对应path/owner、原验证key引用及文档空白，无代码动态/strict。实际get_goal再次只读仍旧P0-18 blocked、1997978/9804、remaining/report null，未修改或假complete；归并待协调按路径/owner定向漏项，不宣称全阶段4/全项目日志验收。

修后结构检查chunk2ecfa5 exit0：16路径、15准确基线指针、1新helper、issues=[]；JSON/B表no-index空白分别0aeac1/186a4d exit1无诊断。随后按A准确交接补核原Host rollback site：phase1 `B-catch-inventory.json#/187/handlers/3`将原249行标kind=catch，但同表父handler `/187/handlers/2/body`已明确是`handle.dispose(...).catch(...)`。当前252行同operation、safe warn/sessionId及onCleanupError原body不变；phase1 B.md324已有该日志修补来源。本次只记录历史kind标签差异，**不是A阶段3新增handler，也不重算B阶段3新增**；A当前diff仅maxTurns/resume guard/value，原Host日志writer来源保B phase1、A已锁业务子义仍A，未转移整文件归属。机器表加crossOwnerBaselineClarifications供协调合并，不改旧generator或他组表、不新动态。

协调随后转达用户要求各会话以goal持续执行、减少逐项协调。已再次实查仍同P0-18 blocked，工具不能恢复/改objective，当前证据也不足以认定旧memory目标满足；因此不假complete或create腾位，按现有授权完成本清单。该限制一次如实记录后不反复申请，仅本组交付/具体阻塞/跨writer冲突才合并回报。

Host来源补记后最终结构/准确指针检查chunk11aa46 exit0，16路径/15基线指针/1跨owner说明、issues=[]；JSON及组表空白f4f7f7/c89817均exit1无诊断。无在跑执行或待补动态，清单及上述具体未核边界一并交协调归并。

## E settlement日志与T2同context双task有限复核

按E本轮一次合并请求，只读原Gateway1772/1846两handler及相邻guard/pump/finally确认路径、新`tests/gateway/E-phase4-settlement-logging.spec.ts`全文、原task-content专项fixture和新增same-context双task项。仅本表收有限结论，不写E生产/测试或B delta归属、不代跑、不以Git整文件旧脏diff冒本批两行修改。

两settlement handler当前均先`confirmationFailed=true`，原cause交原safe helper，准确runId/sessionId，warn；guard仍`await guardTripSettlement.catch`，pump仍`await pump.catch`，均原return undefined，不改变后续snapshot、completeSubmit、fence/workspace/observation释放顺序。正常确认仍同时要求自然消费、pumpFinished、非timeout、无确认/持久失败且无replacement，末层finally才结算confirmation。两处仅既有debug改warn，没有新增catch、独立取消/释放owner或反等。guard fixture真实经过FailureGuard状态写入拒绝与abort finally；pump fixture以原fence.isCurrent持门后抛原Error进入pump-finally拒绝，属准确内部接缝注入，不冒真实外部IO故障。

新增日志三项全文确认：guard/pump持门期间running与confirmation均未settle、原run仍active；放门后unknown、原run已清，准确operation各一次warn，安全name/code及session/run，私有message不入记录。第三项只对pump拒绝链注入logger和stderr双失败，原running仍完成、confirmation unknown、active清空，固定末级输出两次分别来自原独立pump记录边；**不扩大为guard分支也动态测了sink双失败，不把safe fields断言称完整原Error对象身份断言**。错误源直接由fixture原Error抛出，生产handler未替换原cause；helper基础合同沿E既有范围。

T2新增项实走Registry→Factory→native/受控localhost，同context下两次send得到不同真实task及originSend；交错query分别waiting/COMPLETED/FAILED，逐次核目标/lastConfirmation/task正文和usage unavailable。两个首次terminal各consumed，后续同task新refs各already_consumed且新正文可见；dispose后重开只有card GET，交错cold refs返回各原view、零新增业务HTTP。ledger恰2且taskId集合/task各originSend.operationId集合分别准确，旧subagent_completed为0，实际七次业务方法/目标序列保持。此新增证据补同context多task宿主交错格，不扩大为任意多对多/并发网络或远端效果exactly-once。

准确收E原回交：加强消费身份后T2定向chunk67d289为1/1、strict e92e2d exit0；settlement日志新增chunk28de56为3/3，首strict920df5 exit2仅fixture optional confirmation，已读其assert.ok窄修。最终联合strict在此次请求时仍在途，B没有代poll或预记退出，最终准确出口由E一次收口记录承接。**所审两handler的原等待/unknown/清理及T2独立消费边没有具体阻断，B一次有限源码/断言复核通过**；与E最终联合类型出口分开，不追加逐状态补签要求，不重跑旧green，阶段4整体及外部缺证由协调原边界核定。

## 新goal核实及B最终可收口清单

用户经协调明确已删除旧goal后，B实际get_goal返回goal=null，随即create_goal成功，未设token预算。实际objective为“完成B组阶段4及阶段2–4日志增量剩余交付核对与最终归并交接，按autonomous-continuation最新授权和原唯一writer自主处理已定位本地缺口及适用最小验证；复用已有实现、测试与清单，不搜新bug，保留外部缺证，并向协调给一次最终可收口清单。”创建返回status=active、createdAt1792552112、tokensUsed/timeUsedSeconds均0；此前P0-18 blocked仅作历史，不能再报当前限制。已读autonomous-continuation顶部2026-10-21最新授权，不进入阶段5。

本组可交付收口范围：finite状态与原持久/释放分层、两catch原cause/可信关联安全日志、非流式saved content view及新增/受影响最小原出口已齐；A/E实际互签与C内容P2关闭已收。阶段2–4 delta最终存在，16唯一路径、15准确原baseline指针、1新helper、Host跨owner/历史kind说明齐，结构复核chunk4175ab exit0 issues=[]。B组表所有旧在途由其后实际结论替代，不拿历史候选当当前缺口。

本次实际读取E§32.2–32.4最终记录：前节在途联合strict准确为session86747/chunk9b5bc6 exit0，两个本轮入口的类型收口已完成；T2定向67d289、日志28de56及首fixture严格类型失败920df5按原记录保留，B没有代跑或重审已签源码。该准确最终出口解除前节类型在途，不要求重复补签。

当前未发现本组已定位且未处理的本地实现缺口。phase3两个Manager新handler缺专属日志动态断言、旧handler未全域重演属于清单已声明的验证范围，不冒动态全覆盖，也不为新goal重跑green或扩造新测试目标。official peer/client、真实provider、冻结旧发行、Linux/Windows、远端释放，以及累计树预算/外部内容exactly-once等继续缺证或显式不支持；不阻止本组准确增量清单交付，不把它们改成阶段4整体通过。全局路径归并和阶段验收仍归协调，不跨写他组。

本轮只更新B delta当前goal信息及本表，复用原证据并做必要结构/空白核对，无生产/测试/generator改动、无安装/provider支出/共享构建/提交推送部署。该有界目标以本组核对及最终归并交接为完成条件，不包含外部证据补齐或全阶段4认证。

最终结构检查657bdc exit0 issues=[]，delta/组表空白a167fa/c2fd7b均exit1无诊断。已将一次最终可收口清单及准确新goal objective/active创建结果直接交协调，随后实际update_goal(status=complete)成功：同objective、status complete、tokensUsed16944、timeUsedSeconds81、createdAt1792552112/updatedAt1792552194，未设预算。机器表同步保存实际完成状态；本组有界目标完成不等全阶段4或已列外部缺证通过。
