# Agent Runtime 实施证据

验收快照日期：2026-10-15。工作区：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，分支 `standalone_alpha1_clean_1009`，快照 HEAD `c48d087bbac2d1b2c5156ef0f2416c5175554738` 加当时未提交修改。本文记录该快照的验收证据，不代表当前 HEAD 或当前 dirty worktree 已重新验收。沿用原 dirty worktree，既有 lifecycle/host units 与文档删除均保留。本轮不提交、推送、部署或修改 UI。

四阶段迁移在下述范围通过：Context 唯一 owner、owner 提交收据、请求与 provider attempt 关联、有界跨进程观测、JSONL 与 CLI。M01–M21 的 63 个内部单元见[维护卡](agent-runtime-internals.zh.md)，跨模块 X01–X15 见本页。验收结果不延伸到 SOP/KM/skills 等外部业务模块内部。

## 验证结果与原始证据

| 检查 | 当前结果 | 原始结果 |
| --- | --- | --- |
| TypeScript `tsc -p tsconfig.json` | 通过；先编译再运行 worker/sidecar | 下方命令 |
| 受影响模块与交接测试 | 728 passed，0 failed/cancelled/skipped；37.1 秒 | [完整 TAP](../../artifacts/agent-runtime-20261015/pilotdeck-runtime-acceptance-delivery.tap) |
| 最新 Gateway 排空补充检查 | 17/17；0 failed/cancelled | [Gateway TAP](../../artifacts/agent-runtime-20261015/pilotdeck-runtime-gateway-final.tap) |
| built stdio/TCP 子进程及三类真实 CLI 查询 | 2/2；每条 2 个 provider attempts，单输入/助手/最终提交；complete 且 reconstructable | [子进程 TAP](../../artifacts/agent-runtime-20261015/pilotdeck-runtime-subprocess-final.tap) |
| 文档与范围检查 | 63 张卡；测试索引、相对文件链接、diff whitespace 检查 | 本页索引与 `git diff --check` |

测试过程中一轮 RunRegistry 子进程测试出现 `cancelledByParent`，原因是子进程已退出才注册 `exit` 监听。已把监听提前到 spawn 后立即注册；最终 728 项重跑和独立 Gateway 17 项均通过。失败记录保留在 `/tmp/pilotdeck-runtime-acceptance-final.tap`，不将那一轮算作通过。

证据目录 `artifacts/agent-runtime-20261015` 按仓库现有规则忽略，但实际文件保留在本 worktree。每种 transport 包含 `acceptance.json`、`transcript.jsonl`、三种 `query-*.json`、host runtime JSONL 和既有格式 invocation 日志。临时原始目录也保留在 `/tmp/pilotdeck-runtime-evidence-20261015-final`。

| transport | 接受/助手/结果事实 | turn 查询 | model 查询 | message 查询 |
| --- | --- | --- | --- | --- |
| stdio | [acceptance](../../artifacts/agent-runtime-20261015/stdio/acceptance.json) / [transcript](../../artifacts/agent-runtime-20261015/stdio/transcript.jsonl) | [query](../../artifacts/agent-runtime-20261015/stdio/query-turn.json) | [query](../../artifacts/agent-runtime-20261015/stdio/query-model-call.json) | [query](../../artifacts/agent-runtime-20261015/stdio/query-message.json) |
| TCP | [acceptance](../../artifacts/agent-runtime-20261015/tcp/acceptance.json) / [transcript](../../artifacts/agent-runtime-20261015/tcp/transcript.jsonl) | [query](../../artifacts/agent-runtime-20261015/tcp/query-turn.json) | [query](../../artifacts/agent-runtime-20261015/tcp/query-model-call.json) | [query](../../artifacts/agent-runtime-20261015/tcp/query-message.json) |

两条链路都启动实际 built sidecar，经过真实 stdio/TCP framing、host RPC、writer 和 built CLI；模型侧调用实际 `streamModel` 与 OpenAI adapter，fetch 为确定性 stub：第一次 503，第二次 SSE 成功。不是外部真实模型验收。收据与 transcript 同一 entry 的 `runtimeCommit` 精确匹配；不使用 writer 最新序号推测归属。公开末尾顺序仍为 `turn_completed → session_ended`。

## 复跑命令

在上述 worktree 执行，Node 22.23.1：

```sh
export PATH=/Users/a1/.nvm/versions/node/v22.23.1/bin:$PATH
pnpm exec tsc -p tsconfig.json
node --test --test-concurrency=2 --test-reporter=tap \
  dist/tests/agent/runtime/*.spec.js dist/tests/agent/loop/*.spec.js \
  dist/tests/agent/modules/*.spec.js dist/tests/agent/session/*.spec.js \
  dist/tests/agent/scope/*.spec.js dist/tests/agent/request/*.spec.js \
  dist/tests/session/compaction*.spec.js \
  dist/tests/session/compact-snapshot-crash.spec.js \
  dist/tests/session/transcript-replay-compaction.spec.js \
  dist/tests/session/turn-metadata-tail.spec.js \
  dist/tests/session/session-projection-*.spec.js \
  dist/tests/gateway/gateway-turn-completion-fence.spec.js \
  dist/tests/gateway/run-registry.spec.js \
  dist/tests/model/streaming/invocationStageBarrier.spec.js \
  dist/tests/model/streaming/streamModelRetry.spec.js \
  dist/tests/protocol/module-protocol-contract.spec.js
PILOTDECK_RUNTIME_ACCEPTANCE_OUTPUT=/tmp/pilotdeck-runtime-evidence-new \
  node --test dist/tests/agent/runtime/runtime-subprocess.spec.js
```

持久 evidence 输出目录每次选未使用的路径，避免 append 到旧 transcript。CLI 示例：

```sh
PILOTDECK_STORAGE_ROOT=artifacts/agent-runtime-20261015/stdio \
  node dist/src/cli/pilotdeck.js trace query \
  --workspace runtime-stdio --session runtime-stdio --turn turn --format json
```

同一 session 下可将 `--turn turn` 换成 `--model-call <modelInvocationId 或 logicalCallId>` 或 `--message <messageId>`。ID 见对应 query JSON。不启用 storage 返回 unavailable；默认 correlation；显式 `PILOTDECK_RUNTIME_TRACE_MODE=snapshot` 才保存完整观测内容。

## 权威写入与实际依赖审计

| 入口 | 分类与唯一应用点 | 边界证据 |
| --- | --- | --- |
| AgentLoop.createRunContext / RunContext.state.messages | 唯一 ContextStore 实例；messages getter 每次返回副本 | ContextStore 深隔离、context-owner-boundary AST 约束 |
| LoopPluginRuntime append/replace/commit/compact/committedSteer | effects → loopContext → ContextStore.apply；sync 仅同步控制/最终候选字段 | loop-plugins、context-store、commit-receipt |
| recovery/ModelRecoveryContext、modelErrorRecovery、responseIntegrity、outputBeforeCommit、outputBeforeStop | calculationFrame 深复制中的候选 push/pop/filter/slice；policyHook 转 effects 后统一应用 | recovery-contract、phase-boundaries；candidateOrigins 显式来源 |
| builtin recoveryPolicies / compactionPolicy | 私有策略及候选；无 writer，无权威 messages 别名 | LoopPluginRuntime 解释 effects，ContextStore 记录 actor/revision |
| prepareForModel / modelRequestAssembly / provider normalization | Request 投影；normalize-assistant 精确索引，opaque preparation/media/plugin 映射明确 unavailable | request.transformed、request.canonical、provider-retry-prompt-snapshot |
| tools/projectToolResults | 纯数组候选，无共享 Context | applyToolResultMessages 唯一保存/投影编排 |
| 远程 applyToolResults | 完整后缀校验，base 候选只计算；保存一条后在预留 revision 应用；补充消息随后各追加一次 | phase-boundaries 的 remote/failed/supplemental 用例 |
| CommitLedger / completeAbortedResponse / toolBatchStages | pending 配对状态属于 ledger；补偿经 persistLoopMessage + appendLoopContext | loop-commit-units，取消/部分写入失败禁再次补偿 |
| compactionSupport / loopContext.commitContextCompaction | M08 候选 → host M04 原子 replacement entry → compact mutation | 保存后投影失败保留原 receipt；恢复端无 save 能力 |
| TurnSteerDelivery / HostSteerCommit | item payload 与 promise 去重；M04 保存 → M05 应用 → mailbox ack；不走普通消息保存 | steer-commit、turn-steer-delivery、loop-plugins |
| AgentSessionEventRecorder / writers | accepted input、durable message、compaction、turn result 对应唯一 owner；runtimeCommit 同 append | commit-receipt、host-turn-finalization、runtime-subprocess |
| AgentTranscriptProjections | 只读历史投影并返回 messageEntries；不拥有运行 Context | session projection/checkpoint/compaction replay；checkpoint v3 仍保存原 entries，结果重算 |
| AgentHandle / Gateway / RunRegistry | 分别拥有占用、交付、持久对外状态；不再保存宿主结果 | turn.settled、delivery.drained 分开；超时未退出泵记录 delivery.detached |

实际 imports：Loop 依赖 Context 操作适配器、模型/工具能力与 lifecycle；不导入 writer 实现。ContextStore 只依赖 canonical 类型、Node util/crypto、RuntimeObservation，不导入 Session/writer/model executor。CommitReceipt 使用 writer **类型**和 ALS，writer 实现反向调用明确的 attribute/ack port；该关系不形成运行时 writer import 循环。streamModel 运行时导入 RuntimeObservation，invocationStorage 类型导入 correlation；这是通用模型层对 runtime 观测的实际耦合，不能描述为完全无依赖。TraceStore 依赖只读 invocation storage 路径与 JSONL；观测不会调用业务提交。

静态门禁只约束权威创建/绑定入口、run.messages 赋值与 writer imports；候选计算允许数组操作。深冻结与 getter 运行测试覆盖嵌套绕写，不能把静态规则称为任意程序的形式证明。

## 跨模块交接验收

每行验证上游发起及下游实际效果，测试短名对应下方完整路径；全行已在本轮受影响套件运行。

| ID | 正常及上下游计数 | 失败 / 取消 / 重放 |
| --- | --- | --- |
| X01 | runtime-subprocess：accepted_input 一条、entry 位置进入初始 Context；agent-turn-inbox FIFO/去重 | host-turn-units：输入写失败不进 hook，hook throw 保留已保存 human+synthetic；queued turn 不重写 start |
| X02 | loop-plugins：v2 effects 顺序、Context revision 唯一应用；context-store facts | retry/stop 短路；abort 忽略迟到 effect；初始化重复/循环拒绝 |
| X03 | loop-commit-units：一次 compact callback；sidecar-client：先保存后模型请求 | commit-receipt：保存后 apply 失败仅恢复投影、一次 replacement；reservation 拒绝并发越过；crash/restart replay |
| X04 | runtime-subprocess：canonical→两个 attempt→精确日志；request-policy：媒体/工具/提示投影 | provider-retry-prompt-snapshot：registry 变化不改重试请求；phase-boundaries：准备/保存失败无下一请求 |
| X05 | invocation-accounting：stream close 后 settle 一次、重放返回原记账；TCP complete invocation bill | provider retry 与 Loop continuation 不共用额度；post-model-invocation：错误/缺失 usage 正确聚合 |
| X06 | capability-tool-port：权限在 native concurrency 阶段、batch 一次 | permission-decision-port：deny 不执行；TCP pending permission/question 重连不重复调用；取消等待排空 |
| X07 | sidecar-client：host tool execution 与模型 tool-result 分别持久，checkpoint 保留 | phase-boundaries：体积处理失败 fallback，supplemental 一次；结果保存失败禁止下一请求 |
| X08 | loop-commit-units：durable tool call→pending→result 消除 | early close 补偿一次；partial save failure 禁补偿重试；真实结果不再补偿 |
| X09 | steer-commit / turn-steer-delivery：claim→save→Context→ack，计数各一次 | 未保存 confirm 拒绝；重放返回原值，异载荷拒绝；取消中保存仍排空；剩余 item discard 一次 |
| X10 | host-turn-units / before-request-preparation：host Start/End 与 Loop BeforeRequest 独立触发 | block/throw/abort 各保留优先级，observer 不改变主错误；sidecar lifecycle 用 host 身份 |
| X11 | host-turn-finalization：确定 Loop 结果一次最终保存、清理完成再公开完成 | unknown 不写确定 result；result 保存失败不重试；return/abort/end-hook 双失败仍结算一次 |
| X12 | stdio/TCP：原 operation owner 核对、pending RPC 重放不再 dispatch | TCP process restart/crash stages：不重放 execute；late tool success 和 active deadline 保持 unknown |
| X13 | runtime-subprocess：至少两个 producer；三类 CLI 查询可重建 | runtime-observation / observation-transport / trace-store：旧端、sink throw/hang、700 records、溢出、重复乱序、缺尾、缺 attempt、无关 turn 隔离 |
| X14 | host-turn-finalization / host-turn-units：artifact finish/dispose 与必需 metadata 尾部一次 | turn-metadata-tail：suggestion/title 失败不重写已提交结果；迟到 title 不覆盖人工标题 |
| X15 | runtime-subprocess：Handle turn.settled 在 producer 结束前；Gateway fence：delivery.drained 在 completion cleanup 后 | run-registry：已提交结果遇尾部交付异常仍唯一；late terminal 不覆盖新 run；持久失败显式 unknown |

## 维护卡测试索引

短名均省略 `.spec.ts`，指向以下完整文件。`invocation-accounting` 在本台账专指 agent/modules 文件。

| 所属范围 | 测试文件 |
| --- | --- |
| Runtime | [context-store](../../tests/agent/runtime/context-store.spec.ts)、[context-owner-boundary](../../tests/agent/runtime/context-owner-boundary.spec.ts)、[commit-receipt](../../tests/agent/runtime/commit-receipt.spec.ts)、[runtime-observation](../../tests/agent/runtime/runtime-observation.spec.ts)、[observation-transport](../../tests/agent/runtime/observation-transport.spec.ts)、[trace-store](../../tests/agent/runtime/trace-store.spec.ts)、[runtime-subprocess](../../tests/agent/runtime/runtime-subprocess.spec.ts) |
| Session | [agent-turn-inbox](../../tests/agent/session/agent-turn-inbox.spec.ts)、[host-turn-finalization](../../tests/agent/session/host-turn-finalization.spec.ts)、[host-turn-units](../../tests/agent/session/host-turn-units.spec.ts)、[steer-mailbox](../../tests/agent/session/steer-mailbox.spec.ts)、[turn-steer-delivery](../../tests/agent/session/turn-steer-delivery.spec.ts) |
| Loop | [loop-plugins](../../tests/agent/loop/loop-plugins.spec.ts)、[phase-boundaries](../../tests/agent/loop/phase-boundaries.spec.ts)、[recovery-contract](../../tests/agent/loop/recovery-contract.spec.ts)、[loop-commit-units](../../tests/agent/loop/loop-commit-units.spec.ts)、[before-request-preparation](../../tests/agent/loop/before-request-preparation.spec.ts)、[post-model-invocation](../../tests/agent/loop/post-model-invocation.spec.ts)、[user-steer](../../tests/agent/loop/user-steer.spec.ts)、[provider-retry-prompt-snapshot](../../tests/agent/loop/provider-retry-prompt-snapshot.spec.ts) |
| Modules | [sidecar-client](../../tests/agent/modules/sidecar-client.spec.ts)、[tcp-sidecar-transport](../../tests/agent/modules/tcp-sidecar-transport.spec.ts)、[steer-commit](../../tests/agent/modules/steer-commit.spec.ts)、[invocation-accounting](../../tests/agent/modules/invocation-accounting.spec.ts)、[permission-decision-port](../../tests/agent/modules/permission-decision-port.spec.ts)、[capability-tool-port](../../tests/agent/modules/capability-tool-port.spec.ts)、[host-permission-mode-state](../../tests/agent/modules/host-permission-mode-state.spec.ts)、[module-protocol](../../tests/agent/modules/module-protocol.spec.ts) |
| Request/Model | [request-policy](../../tests/agent/request/request-policy.spec.ts)、[invocationStageBarrier](../../tests/model/streaming/invocationStageBarrier.spec.ts)、[streamModelRetry](../../tests/model/streaming/streamModelRetry.spec.ts) |
| Persistence | [compaction-replacement-writer](../../tests/session/compaction-replacement-writer.spec.ts)、[compact-snapshot-crash](../../tests/session/compact-snapshot-crash.spec.ts)、[turn-metadata-tail](../../tests/session/turn-metadata-tail.spec.ts)、[session-projection-registry](../../tests/session/session-projection-registry.spec.ts)、[session-projection-checkpoint](../../tests/session/session-projection-checkpoint.spec.ts) |
| Completion/Protocol | [agent-runtime-scope](../../tests/agent/scope/agent-runtime-scope.spec.ts)、[gateway-turn-completion-fence](../../tests/gateway/gateway-turn-completion-fence.spec.ts)、[run-registry](../../tests/gateway/run-registry.spec.ts)、[module-protocol-contract](../../tests/protocol/module-protocol-contract.spec.ts) |

## 保证范围

- 旧插件 API v2 和公开事件保持；观测与收据能力分别协商，旧端继续事件驱动持久化，覆盖不足显式报告。
- 关联模式只有 IDs/摘要/引用，不能重建正文。opaque 扩展变换有输入输出快照但不伪造逐消息来源；历史缺 entry 映射保持 null/incomplete。
- 观测异步 flush 不阻塞业务，调用者需要即时查询时可显式 flush。JSONL 队列、sidecar replay 有界，拥塞/缺尾/缺记录会降级。共用物理连接仍可能发生字节级背压，不承诺独立网络带宽。
- operation 在进程内失败后不自动重试；重开可按已确认 entry 恢复精确 receipt。缺少 entry 不能证明崩溃前绝无副作用；不新增跨崩溃 exactly-once 保证。
- 本轮执行 TypeScript 与受影响测试，未运行 UI build、外部真实模型、生产数据迁移或部署。自定义外部模块只验收声明端口，不宣称其内部完成迁移。
