# C 独立协议审查：SOP/KM 装配、权威与生命周期

日期：2026-10-21。指定工作树：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。本轮基线 HEAD：`7246f44eaadc539621889ef84ba3d648cf22dfa2`。

**结论：不符合，不能以此前正常路径 green 宣告 SOP/KM 已通过统一协议验收。** C 本轮独立复现 2 项 P1、1 项 P2；其中两个 P1 与 B 是同一根因，不能重复累计。C 新增项为 legacy KM 的逻辑 operation 身份冲突。另按原边界交叉核对 A/B/D/E 的证据，见下表。

本轮是独立审查，不实施修复。唯一仓库写入为本报告；不改生产代码、既有测试、依赖、shared dist/node_modules，不 stage/commit/push，不调用 provider。保留开始时的 `pnpm-lock.yaml` dirty 及其他组报告。协调的 `protocol-review.md` 仅作问题线索，结论来自原权威、生产调用链及明确标注的运行证据。实际 get_goal 为 null 后创建新的有界审查目标，没有重开旧实现目标；审查目标完成只表示报告交付。

## 不符合项

### C-P1-01：v4 cancel 提前终态，原 worker 的迟到结果无法核对

权威：`docs/architecture/module-entity-contract.zh.md:197-211,299-302,314-316,454-470` 要求实际停止/排空确认、未知效果保留，以及原身份迟到响应核对；取消请求不能直接等同已停止。`lifecycle-units.zh.md:27-29` 同样区分取消、结果提交与实际 drain。

生产链：`packages/sop-runtime/src/staffdeck_sop_runtime/execution_v4.py:475-491` 的 cancel 立即将 run、非终态 call/execution 写为 cancelled 并归档 attempt，未等待执行方确认。`:329-332` 的 leased 只接受 running 的有效 lease，因此同一 worker 的迟到 submit 被拒为 SOP_LEASE_STALE。`src/sop/execution/SopExecutionHost.ts:49-53` 依赖每 10 秒 heartbeat 失败才 abort；`:66-68` 对 stale submit 直接 return。`execution_api_v4.py:93-94` 和 `SopExecutionClient.ts:63` 已将 cancelled 当可结束等待的终态。

C 实际原 ExecutionService + 临时 SQLite 反例：start → claim running → 没有 worker ack 就 cancel → 原 lease 提交完成结果。命令 actual exit 0，输出：

```json
{"probe":"cancel-running-without-worker-ack","runStatus":"cancelled","lateSubmit":"SOP_LEASE_STALE","callStatus":"cancelled","lateResultStored":false}
```

影响：cancelled 不能证明实际执行停止，且原结果失去领域核对入口。拒绝旧 lease 覆盖新 attempt 是必要隔离，但不能据此丢弃原 attempt 的结算事实。C 的 Service 探针未运行真实 worker；B 的原 HTTP Runtime + 原 Host 门控反例补足跨端路径：`terminalBeforeEffect=true,effectAfterCancelled=1,abortBeforeEffect=false,staleSubmitCount=1,diagnosticCount=0,nodeResultEventCount=0`。C 已实际读取 B 的脚本/日志，未重跑；计数效果是本地 fixture，不是模型或真实外部工具副作用。

归并：与 `protocol-audit-B.md` 的 B-P1-01 同一问题，只计一次。

### C-P1-02：节点结构化候选覆盖宿主 error，aborted 又被当可重试 failed

权威：`docs/architecture/lifecycle-units.zh.md:19-29` 明确宿主 Turn 最终提交边界；SessionEnd 抛错会将成功执行转为失败。`agent-runtime-contract.zh.md:168-183` 及 module 合同 `:308,314-316` 不允许 adapter 根据候选输出另行裁决宿主终态或将未知效果当确定失败。

生产链：`src/sop/execution/createSopNodeExecutor.ts:52-63` 仅读取 `turn_completed.result.structuredOutput`，未核 `result.type/stopReason/errors`；有对象就返回业务 status，没有对象则 failed/SOP_NODE_RESULT_REQUIRED。原 `src/agent/turn/TurnRunner.ts:275-295` 在 SessionEnd 抛错时把 success 改成 error，但 spread 保留原 structuredOutput，`:387` 仍发布宿主 turn_completed。因此这个输入是生产 finalizer 可产生的合法结果。

C 两个定向 case 均 actual exit 0：第一 case 原 executor + 最小 Handle fixture，合法 error 事件携带 completed 候选，返回 completed 且 dispose 一次；第二 case 使用原 TurnRunner、原 InMemoryTranscriptWriter、原 executor，只在窄 `hostLifecycle.end` 注入异常。Loop 成功值为确定性 double，原 finalizer 实际输出 error，原 executor 仍返回 completed：

```json
{"probe":"error-host-result-with-structured-output","hostType":"error","sopStatus":"completed","disposed":1}
{"probe":"original-TurnRunner-SessionEnd-error-to-original-executor","hostType":"error","sopStatus":"completed"}
```

B 的同 symbol 另一症状：原 Host dispose 触发 Handle abort，合法 aborted 结果无 structuredOutput，原 executor 映射 failed，真实 Runtime 接受 retry；本地效果已发生一次。C 已读其实际日志和 probe，未重跑。`SopExecutionHost.ts:55-58` 的 throw→unknown 保护不能覆盖这种正常 yield 的 aborted。

影响：宿主失败被投影成 SOP 成功，或者尚未核对的取消效果被当确定失败而允许重试。两种症状属于同一终态映射根因，合为一项。C 证明原 finalizer→adapter 行为，没有声称运行真实 AgentHandle/provider/sidecar 故障。

归并：与 B-P1-02 相同；A 也只读确认，不另计 A/C 三个问题。

### C-P2-03：legacy KM 不同命令复用同一个逻辑 operationId

权威：`docs/architecture/module-entity-contract.zh.md:44-48,130,307`、`docs/pilotdeck-module-communication-sop.zh.md:5-11` 将逻辑 operation 与每次 transport request 区分；重发保留原逻辑身份，不同操作应可各自归属与核对。

生产位置：`src/composition/domainPorts.ts:111-129` 的 `staffdeck.knowledge/v1` / `module-http-v2` 分支，`:119-124` 固定 `runId="knowledge",operationId="knowledge"`，只用局部 sequence 区分 requestId。

C 实际调用原 createKnowledgeModulePort，经真实本地 HTTP fixture 连续发送两个不同 import_document，两个响应均通过原 client 关联校验。actual exit 0，实际请求为：

```json
[
  {"operation":"import_document","filename":"one.md","runId":"knowledge","operationId":"knowledge","requestId":"knowledge-import_document-1"},
  {"operation":"import_document","filename":"two.md","runId":"knowledge","operationId":"knowledge","requestId":"knowledge-import_document-2"}
]
```

影响：按逻辑操作查询、因果关联或按 operation 去重的符合合同 owner 无法区分两个独立写入。**本轮未证明现有 legacy 服务实际按 operation 去重或丢写**，不作数据丢失结论；没有观察到自动重试。适用边界仅旧 module-http-v2 Port，不推广到新 knowledge-core REST。修复应在既有调用/原 owner 体系表达正确身份，不新建旁路操作账本。本轮只登记。

## 权威与实际接线复用表

判定中的“符合，有限”只覆盖所列源码/行为；“缺证”不等于已经实现，也不凭目标字段缺失推定现有 wire 破坏。module 合同 `:118-141` 明确第二套按同职责/同实体范围的独立权威判定，不按文件或进程数量。SOP v3/v4 HTTP、KM REST 和 sidecar v2 分别服从自己的领域/wire schema。

| 机制/实体与 scope | 原 owner、Port 与生产装配 | 本地状态、写入与查询来源 | 判定与适用 UNI |
| --- | --- | --- | --- |
| v3 SOP graph/session/revision，领域 session | `SopAgentLoop.ts:107-127` → PortableSopHostClient/RuntimeClient → `api.py:193-243` → 原 SqliteStore/core engine | SQLite 事务内 CAS、请求去重、event/reply；HostClient `:126-175` 映射远端状态。原 StateStore `:183-271` 保留宿主 intent/投影，`:372-394` 可刷新派生快照，不反写远端图 | 唯一图 owner 符合，有限；UNI-01/03/07。未将投影写文件误判为第二图权威；B 幂等换 requestId 问题独立保留 |
| v3 resume/wait，原 session/subject | `SopStateStore.ts:185-239` → 原 Runtime submit/resume | 先存原 resumeIntent，unknown 后只允许完全相同原 payload；确定 4xx（408 除外）才清 intent；客户端 `:99-114` 核 protocol/request/session/safe revision | 符合，有限；UNI-03/05/06。严格响应校验不能为修 B-P2-03 而放松 |
| v4 run/execution/call/lease/attempt，Runtime scope | Gateway `:1280-1294` → SopExecutionClient → 原 ExecutionService；`execution_v4.py:123-179` 原 SQLite owner | mutate 原事务验证 scope/request payload；claim `:290-327` 到期转 unknown、不重新排队；retry `:493-521` 拒 unknown | 调度/持久 owner 复用符合，有限；UNI-01/03/05。cancel/drain 和结果分类不符合，见 C-P1-01/02 |
| SOP node 执行/Transcript，run/call/attempt 或 sidechain | Gateway `:1782-1798` → 原 Registry/AgentHandle；`ProjectSessionFactory.ts:313-320` 原正式 Loop factory/结构化插件；v3 原 SopNodeSessions | v4 独立 `sop-v4:runId:callId:attempt` 身份，显式 history；v3 原 sidechain storage/recorder，不复制父 Transcript 权威 | writer/Loop owner 静态有限符合，UNI-01/03/04；A 的 cold admission 与失败清理反例不被这一结论排除 |
| v4 Host 与本地受管进程，process | `SopExecutionHost.ts:22-26`，Gateway `:1825`，localSopV4 | Host 停 polling、abort 并 await active；受管模块持有自己 spawn 的 child，readiness/stop；不新建第二领域 scheduler | 资源归属静态有限符合，UNI-01/04/07；不表示所有创建/claim/dispose 竞争及实际停止均通过 |
| legacy KM command，binding | `domainPorts.ts:111-129` → 原 HttpModuleClient | manifest `HttpModuleClient.ts:74-95` 核 implementation/contract/transport/method；`:53-59` 核 response；transport 异常保 unknown；无领域 store | 版本/响应关联局部符合；身份不符合，C-P2-03，UNI-05 |
| core KM query/write，binding/space | `domainPorts.ts:141-175` 与 `knowledgeCoreOperations.mjs:70-175`；Agent tools `:34-70`，Web core router 复用映射 | 能力、readOnly、space、revision/method 检查；Agent Port 同一 signal 覆盖发现与请求，fetch/body 异常保 unknown，不自动 replay；adapter 不保存 document/job | Port 单一派发/映射局部符合，UNI-01/03/06；D ToolRuntime 和 E Web 出口丢 unknown，不能外推端到端符合 |
| KM 业务 SQLite/document/job，领域服务 | 外部 knowledge_core 原 Runtime → KernelRuntime → Content/Tasks/Evidence/Search；原 API lifespan/runtime.close | 本轮读外部源码 `kernel/runtime.py:19-49,82-86`、`kernel/api.py:41-44`、cli `:100-115`；DatabaseLock、executor/plugins、engine 原 owner | 原业务 owner 静态有限符合，UNI-01/03；外部源码不是本仓库代码，也不凭它认定安装 wheel 相同或已做真实服务验收 |
| 本地 KM process/lock/log，process | `localKnowledgeRuntime.mjs:35-125` | 只管理自己创建的 child/lock/log；拒占用端口服务接管，stop memoized 等 close；业务状态仍归原服务 | owner 边界静态有限符合，UNI-04/07；进程 close 与每个领域操作 drain 不互证 |
| SOP/KM entity observation/assembly，领域 scope | 共享 RuntimeObservation / RuntimeEntityStore 是统一记录 owner；领域状态继续归各自服务 | `createLocalGateway.ts:2363-2426` 的装配记录只覆盖 entity store/runRegistry/gateway 等已登记部分；已读 SOP/KM 装配未形成完整领域 emit→sink→统一查询链 | 缺证：完整 manifest 等价记录、SOP node/KM document/job 全生命周期、UNI-02/08 及双来源同 sink 行为证明。不能宣称完整追踪通过，也不能因此要求新全局 registry/私有追踪库 |

module 合同 `:157-174` 的 scope/provides/requires/state/lifecycle/observation 装配字段、`:262-273,341-346` 的查询完整性，以及 `:543-570` 的两端行为证明仍需逐项落地。现有领域私有 SQLite 合法拥有领域事实，不等同违反统一追踪；反之，仅有公共类型或通用 Gateway observation 也不能替 SOP/KM 领域 producer 签收。

## 跨组归并与证据边界

以下为 C 实际只读交叉核对，不冒充 C 重跑。各组正式报告保留其原问题状态/责任，本表不建立平行修复台账。

| 原项 | C 核对的原生产链/反例 | 与其他项关系及限制 |
| --- | --- | --- |
| A-INT-RECOVERY-01 / P1 | 已读 A 报告、`/tmp/A-protocol-audit-probes.mts`；原 native storage 冷恢复存在旧 incomplete turn/unknown operation，正式 validateLoad=false，SopNodeSessions 仍 ready，新 submit 执行并提交，旧 unknown 保留 | 独立 admission 缺口；与 writer 隔离不冲突。B 核 prepareStep/runNode 未找到上游子 transcript gate。runner 是计数 double，不证明真实 provider 双执行 |
| A-INT-DISPOSE-01 / P2 | 同 probe 首 session.dispose 拒绝，首 storage 和后续 session/storage 未尝试；原 SopNodeSessions `:85-90`、SopAgentLoop `:254-256` 首 await 短路外层 runner 清理 | 独立资源树清理问题；没有声称 OS 进程泄漏或数据丢失 |
| B-P1-01/02 | 已读 B host probe/log、原 Runtime/Host/executor/finalizer；C 自有 Service 与 SessionEnd probe 互证 | 分别与 C-P1-01/02 完全重复，只计两个根因；aborted 与 error 两症状也不拆计 |
| B-P2-03 | 已读原 v3 client/server probe/log；api `:226-233` 同 idempotencyKey 比较忽略 requestId，返回旧 response，原 client 正确拒错配 | 独立幂等确认兼容问题。同 request 重发正常，revision=0，无重复 transition；内置固定原 request 的 resume 不受此反例直接影响 |
| D ToolRuntime unknown / P1 | 已读 `counterexample.ts/.log`、原 `domainPorts.ts:153-174`、`ToolRuntime.ts:438`、`tool/protocol/errors.ts:47`：fixture 收 body 后 writes=1、断 socket，原 throw 带 result_unknown，实际工具结果变 tool_execution_failed，无 unknown，recovery 建议修正后 retry | **Agent 工具结果边界**的独立丢失；并非 Port 不保 unknown。没有观察自动重放，不与 E Web 同一出口合并，也不与 B 节点终态混为一项 |
| D Web deadline / P2 | 同脚本原 core router + controlled fetch：config/query 各约160ms，timeout=250ms，总333.955ms仍200，两个 signal 不同；原 router `:21,38` 各次调用 moduleUpstreamSignal 新 timeout | 独立 deadline 重起，违反 module `:300`；没有运行真实服务耗时压力测试。Agent core Port 复用同一 signal 是对照，不能以 Web 问题否认它 |
| E-P1-01 legacy frontend | 已读 E 报告、最终 fault-results.json 与其 probe；旧 staffdeck binding 被 generator/assemble 选 knowledge-core，compatibleContracts 接受，但原 core configuration router 返回501，assets 也只接受新合同 | **兼容声明/装配边界**，独立于 C legacy operation 身份。最终 probe 未执行完整 modules.js（共享 sqlite ABI 限制），runtime projection 静态读；未做浏览器验收 |
| E-P1-02 Web unknown | 已读原 core router `:21-59` 与 E HTTP fault probe/log/results；发现前断连无 mutation、发出后/半响应断连有 fixture 事实，Web 同503/body | **Web 出口**映射丢 unknown，独立于 D ToolRuntime；无自动重放证据，fixture owner 事实不是实际 KM engine 收据 |
| E-P1-03 SOP public unknown | 已读 E 原 Client→WS Gateway→公开 SDK probe/log/results；run_sop/cancel 在 fixture 落盘后断连，均 gateway_request_failed、details 缺失、retryable=false，后续原 owner status 可查 | **SOP 公开错误边界**，独立于 B Runtime 提前 cancelled 和节点结果映射；没有证明真实 SOP engine 故障持久性，B 同键幂等正例不能补回公开语义 |
| D-P2-02 外部 KM cancel（限定） | 已读 D 正式报告及 km-cancel.py/.log：安装 wheel 原 Runtime/Tasks/SQLite + 门控 parser，cancel 后 status=cancelled/finished_at 已存在但 parser 仍 active；runtime.close 后 documents=[] | 外部领域取消终态与 drain 差距，P2 为 D 的正式判定。C 未独立核实该 wheel 全部源码、不代签该项；不能说取消后知识提交、数据丢失或 PilotDeck 源码回归，Content.write guard 的有效回滚必须同时保留 |

D 证据目录：`/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/D/protocol-audit`。E 证据目录：`/Users/a1/.codex/artifacts/pilotdeck-protocol-audit-20261021/E`。A/B 正式报告与本文件同目录。B 的本轮18/18定向对照由 B 执行，C 未重跑；它们不覆盖原 adapter 正常 yield aborted 等反例。

## C 本轮运行证据与缺证

C 自己执行的三个外部 probe，全部 actual exit 0；exit 0 表示反例断言成立，**不是协议通过**：

```sh
env PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=packages/sop-runtime/src python3 -B /tmp/C-protocol-audit-cancel.py
env -u NODE_OPTIONS /opt/homebrew/opt/node@22/bin/node --import tsx /tmp/C-protocol-audit-probes.mts
env -u NODE_OPTIONS /opt/homebrew/opt/node@22/bin/node --import tsx /tmp/C-protocol-audit-km-identity.mts
```

命令 cwd 为本报告指定工作树。探针通过 apply_patch 写在外部，使用临时 SQLite/目录、本地 HTTP、确定性 double；资源在 finally 关闭。executor probe 增强版再次 actual0，以上输出取增强版；早期 fixture 类型问题没有当成功证据。当前轮不重新跑旧 green、不构建 shared dist、不修共享依赖。

权威实际读取：module-entity 的权威索引、UNI、模块声明、通信、资源/生命周期、提交/未知、查询/持久、等待及行为门禁；agent-runtime 的 owner、Context/commit、completion/receipt；lifecycle-units 当前范围与 finalization；模块通信 SOP。当前与目标合同按原文 `module-entity:3,8-34,120,287` 和 `agent-runtime:234` 区分，不把目标描述当当前接线证明。

本轮没有真实 provider、生产部署、Linux/nsjail、installed 产品/浏览器重验，也没有真实 crash 后业务对账。缺 SOP/KM 全 manifest/统一实体查询、初始化失败回滚全矩阵、创建/claim/dispose 竞争、真实跨进程 deadline/重连与 unknown 核对的完整行为证据；不以这些缺证扩大已复现结论，也不以正常路径测试消除反例。后续修复需沿各原 owner 和已授权写集推进；本报告不自动启动实现。
