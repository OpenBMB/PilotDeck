# A 独立协议审查

审查日期：2026-10-21。基线：`7246f44eaadc539621889ef84ba3d648cf22dfa2`，分支 `standalone_alpha1_clean_1009`。审查完成不代表实现通过；本组结论为**不符合，不能据既有集成 green 宣告协议验收通过**。

范围：合并后 Factory、Transcript、SOP 父子持久化与恢复、operation/receipt、Handle 生命周期及实体唯一 owner；KM 仅检查接入宿主工具和会话 owner 的边，不代替 D 的后端权限/领域审查。未读取协调 `protocol-review.md` 的内容，不沿用其结论。只写本文件，不改生产或旧测试，不提交、不 push、不调用 provider、不写 shared dist/lock。

开始时无关 dirty 为 `pnpm-lock.yaml`，另有协调报告和短暂 `data/`；随后出现 B 的独立报告，均未修改。最后仍以同一 HEAD 为依据。审查过程中的临时数据仅在系统临时目录，探针自行清理。

## 问题

### A-INT-RECOVERY-01 / P1：独立节点冷恢复未阻止未结算历史的新执行

**判定：不符合。** 权威条款：`extension-session-contract.zh.md:13` 要求未知结果先核对原 operation，`:90-92` 要求恢复完成前不得接纳依赖完整状态的新执行；`module-entity-contract.zh.md:307-309` 要求未知结果不盲重试，`:479/485/492` 要求委派管理方保持子身份与恢复责任。这里缺的是恢复准入，不是要求所有新输入都复用旧 operation。

准确路径：

- `src/sop/staffdeck/SopNodeSessions.ts:34-75`：确定性子 sessionId；`get()` 在 `:43-44` restore/replay 后直接在 `:69-74` 构造并缓存 AgentSession，没有未结算 turn/operation 的准入判定。
- `src/sop/staffdeck/SopAgentLoop.ts:395-432`：`runNode()` 在 `:420` get，`:428` submit；`:414-415` 按当前父执行构造 node operation。新的父 turn 不会命中旧 operation 的恢复检查。
- `src/session/storage/ProjectSessionStorage.ts:463-485/574-578`：restore 验证日志/identity/transitions，但不要求所有工作已结算。正式 `validateAgentProjectSessionLoadResult():331-373` 才返回 `canContinue=false`；普通 requireExisting 消费者 `src/session/resume/resumeAgentSession.ts:76-82` 会拒绝。
- `src/agent/session/AgentSession.ts:190-239` 与 `AgentSessionEventRecorder.ts:188-195` 没有会话级未决历史检查。`SessionDomainValidation.ts:133-174` 只拒绝同 turn 重复 start，允许另一个 turn。
- `src/agent/modules/transport/agentLoopSidecarClient.ts:626-663` 只核当前 operation；并非全 session 冷准入补救。`AgentSessionRuntimeBundle.ts:160-166` 的 transport ledger 绑定父会话；不能将子 sidechain 的未结算历史自动判成已恢复。

触发：子节点已有旧 `turn_started` 和 `agent_loop_operation_terminal(outcome=result_unknown)`，进程/owner 冷恢复后同一节点收到新的父 turn。最小反例使用原 native 子存储写入该合法历史并关闭，再用原 SopNodeSessions 冷加载。同一历史经正式 validateLoad 得到不可继续，节点入口却 ready，新的 submit 进入 runner 并保存新 turn_result，旧 unknown 保留。

本轮实际证据：`/tmp/A-protocol-audit-probes.mts`，命令 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx /tmp/A-protocol-audit-probes.mts`，actual exit **0**。关键输出：

```json
{"probe":"node-cold-unresolved-admission","canContinue":false,"unresolved":[{"kind":"turn","id":"old-turn","state":"incomplete"},{"kind":"operation","id":"old-operation","state":"result_unknown"}],"executions":1,"newTurnCommitted":true,"oldUnknownRetained":true}
```

影响：未核对旧节点效果便重新推进同一工作流节点，存在重复模型/工具效果风险，也不能把新 turn 成功当旧 operation 已结算。**探针证明 native 冷加载、真实 AgentSession/TurnRunner 的准入缺口；runner 是计数 double，不证明真实 provider/tool 已重复执行。** 人工 seed 不冒充生产 crash producer。B 已独立实读探针及 `SopAgentLoop:273-320/395-432`，确认 prepareStep 只核 SOP 图 owner 状态，父 Factory 只核父记录，没有排除此子 sidechain 路径的上游 gate。

责任/复验：B 拥有 SOP 委派准入，A 提供原 session/storage 的只读未决判定语义。应沿原事实核对或明确拒绝，不建第二恢复 ledger。共同复验需真实节点运行中断后冷恢复，检查旧身份/unknown、普通等待正例、新执行零重放及原事实不改写。本轮不实施修复。

### A-INT-DISPOSE-01 / P2：首节点清理失败使其存储和后续资源未被尝试释放

**判定：不符合。** 权威条款：`module-entity-contract.zh.md:299-302` 的资源树、实际 drain 与释放结果；`:308` 已启动项须结算；`agent-runtime-contract.zh.md:189` 和 `lifecycle-units.zh.md:20-29` 的必需清理/实际运行排空边界。

准确路径：`src/sop/staffdeck/SopNodeSessions.ts:85-90` 的 for 循环依次 await session.dispose/storage.dispose，未逐资源收集错误；第一项拒绝会跳过该 storage、后续所有节点与 Map.clear。`src/sop/staffdeck/SopAgentLoop.ts:254-256` 同样先 await nodeSessions.dispose，拒绝后不执行实际 runner.dispose。

触发：第一个 node session 的 dispose 拒绝，例如其 TurnRunner 的 transcript.close 报错。`TurnRunner.ts:789-815` 会收集该错误并最终拒绝；外层节点资源树不继续排空。

同一外部探针创建两个真实 node storage，在首 session.dispose 注入定向拒绝；观察首 storage.dispose 与第二 session/storage.dispose 均未被调用，actual exit **0**：

```json
{"probe":"node-dispose-failure-drain","firstStorageDisposed":false,"secondSessionDisposed":false,"secondStorageDisposed":false}
```

探针最后恢复原 dispose 并完整释放临时资源。它证明清理控制流短路，未声称真实 OS 子进程已泄漏或发生持久数据丢失。B 独立确认外层 runner.dispose 也会跳过。与历史 `A-DISPOSE-001` 是同类资源树门禁，本报告只登记合并后 SOP 的具体新接点，不修改历史问题状态。

责任/复验：B 的 SOP 资源树应继续尝试每个独立节点、存储和 runner 的清理，保留主失败与 cleanup 失败；A 原 storage/TurnRunner 继续报告自身真实结果。复验至少覆盖首/中间节点释放失败、重复释放和真实 runner 释放计数，不能只断言顶层 Promise rejected。

### 跨组 P1：宿主失败仍被 v4 executor 当作 SOP 成功

**判定：不符合，归 B/C 同一根因，不重复计数为 A 新问题。** 权威为 `lifecycle-units.zh.md:19-27` 的宿主最终结果及 `module-entity-contract.zh.md:486` 的子结果状态不能投影成普通成功。

A 独立实读 `src/sop/execution/createSopNodeExecutor.ts:47-63`：仅提取 turn_completed.structuredOutput，未核 result.type；`src/agent/turn/TurnRunner.ts:283-295` 在 SessionEnd 抛错时保留 structuredOutput 并将 success 改成 error，`:387` 发布宿主失败结果。因此 `structuredOutput.status=completed` 不能覆盖宿主 result.type=error。

C 提供 `/tmp/C-protocol-audit-probes.mts`，原 executor 消费 `turn_failed` 后的 `turn_completed(type=error, structuredOutput.status=completed)`，返回 SOP completed；C 报 actual exit0。A 已读该探针与双方生产符号，未重复运行；此动态证据明确为 C 交付，不冒充 A 运行。B 还审查 aborted 分类，同根因以 B/C 报告为准。

## 有限符合与缺证

| 接点 | 判定 | 权威、实际依据和范围 |
| --- | --- | --- |
| Factory 继续使用原 storage/resume/Handle owner | 符合，静态有限 | runtime:23/30；`ProjectSessionFactory.ts:159-235`，createStorage→resumeAgentSession，同步失败清理；没有 SOP 专属第二 Session store。`requireExisting` 的 unknown gate 存在，但不能外推为节点 gate。 |
| 重建先释放旧 Handle，再接原持久事实 | 符合，静态有限 | entity:299/301；`ProjectSessionFactory.ts:244-264` 强制 releasePrevious，再 prepare/restore，未用旧 writer cursor 覆盖恢复值；未在本轮做真实热替换故障注入。 |
| v4 使用正式 Loop factory 与结构化插件 | 符合，静态有限 | entity:294；`ProjectSessionFactory.ts:313-321/404-411` 保 factory input、去 staffDeckSop、防嵌套 SOP、加原 structured-output 插件与 model pin；不代表完成状态映射符合。 |
| 独立节点 Transcript writer | 符合，静态有限 | runtime:23；composition:479；`SopNodeSessions.ts:39-72` 使用 parent.createSidechainStorage 与节点 recorder/TurnRunner，`SopAgentLoop.ts:188-201` 替换 persistence 并移除旧 commitMessage。父会话只保存自己的结果/引用。没有发现这里复制子业务历史。 |
| model/tool durable recorder 不重复包装父 owner | 符合，静态有限 | UNI-03；`AgentSessionRuntimeBundle.ts:367-370` 明确交 undecorated ports；`SopNodeSessions.ts:50-66` 重新绑定节点 recorder；model/tool/permission sessionId 被映射到子身份。未把 parent routing 状态误判成第二持久 store。 |
| storage 恢复/查询原 operation receipt | 符合，静态有限 | runtime:181-183/201；`ProjectSessionStorage.ts:463-485/519-537` 原事实校验和只读 query；`sessionOperationLedger.ts:42-73/203-238` 原身份与终态单调校验。无法补足节点准入。 |
| fork operation 固定原 source owner | 符合，静态有限 | SESSION-05、runtime receipt；`SessionForkOperation.ts:14-66/75-135` 从源 Transcript 折叠 planned/completed、query 只读，commitTranscript 保存逐操作事实；`SessionMetadataStore.ts:125-132` 不将 operation fact 混入普通 metadata 快照。 |
| fork 不转移原 operation receipt 权威 | 符合，静态有限 | entity:330、SESSION:86；`web/server/forkSession.ts:424-445` 排除 forkOperation 及相应 receipt；`NodeProjectSessionForkPort.ts:210-236` 校验源/目标与选定插件状态，分别返回 history/plugins/files/world。不声称任意 fork 全状态恢复。 |
| 显式文件 before-turn checkpoint | 符合，静态有限 | SESSION:88、STATE-05；`ForkFileCheckpoint.ts:8-40` 要求准确 accepted位置及 pre-edit backup/current-state 证明；`forkSession.ts:560-575` 仅 restoreFiles 请求选择，报告 unavailable/partial，未默认回滚外部效果。本轮未重跑历史文件验收。 |
| 原 Handle 进入 draining、停止 admission、等待实际 run | 符合，静态有限 | lifecycle:21/29；`AgentHandle.ts:95-110/286-347`；`createAgentSession.ts:220-229/254-285` 绑定原 session/configured/resources 清理，不另建 SOP Handle registry。释放失败仍写 disposed 的一般语义本轮未作为新增回归裁决。 |
| Handle 使用共享 RuntimeObservation 实体副本 | 符合已批准 process-local 范围 | UNI-02/06；`AgentHandle.ts:48-76/286-343` 实际转换 emit；`createLocalGateway.ts:631/827-828/1243-1276` 共享 sink/query；`EntityTracking.ts:98-165/168-191` 容量、去重、scope 与 process-local/unavailable 原因；`RuntimeObservation.ts:119-123` 隔离观察失败。不是 durable Handle 全历史。 |
| SOP 节点、KM 领域完整实体历史 | 缺证 | `createLocalGateway.ts:1260-1276` 注册 session/live/model-stats sources；`SessionEntitySource.ts:19-27` 仅 session.entry/session.turn，live source 的 `entityTypes` 不含 SOP node/KM document/job。查询不支持领域明确 unavailable，不能以空结果证明不存在；本轮未建立该领域 producer→统一查询的完整生命周期证据。 |
| KM 工具沿原 session registry/工具 owner | 符合，静态有限 | UNI-01/03；`ProjectSessionRuntimeBundle.ts:326-331` 查外部 binding、拒绝同名 owner；`knowledgeAgentTools.ts:34-74` 能力发现/只读写门禁/调用原 Port，不在 adapter 新建业务历史。后端持久性、跨 scope 权限、取消实际效果、实体全历史由 D 独立审查，本组缺证。 |

“符合，静态有限”只表示所列路径在本轮源码中满足该窄 owner/接线条款，不能替代故障、真实 provider、部署或跨进程行为验收。之前 A 的8/8、fork3/3、B的父子隔离4/4、v4单案均为历史集成证据，本轮未将其改称当前独立审查通过。

## 覆盖与证据边界

实际逐段读取：Factory `159-321/324-499`；SOP node session `1-96`；executor `1-69`；SopAgentLoop `120-260/273-443/658-732`；ProjectSessionStorage `300-385/388-578`；resume `76-123`；AgentSession `81-119/177-320/324-405`；TurnRunner `142-393/487-576/635-700/789-815`；recorder `122-195/238-275/351-399/540-630`；operation ledger `22-100/172-238` 及 sidecar client `608-673`；fork operation `1-135`、Node fork `196-268`、Web fork `411-450/546-577`、checkpoint `1-41`；Handle `48-213/260-375`；entity store `1-197` 与 root 装配上述范围；KM adapter `1-75`。记录范围之外未宣称逐行全审，也没有批量 PASS 整模块。

权威实际读取：runtime 的 owner/Context/commit/observation/unknown/completion 条款；module-entity 的唯一权威索引、UNI、通信/依赖/资源/提交/实体查询/持久与 Agent 组合条款；extension-session 的共同/状态/SESSION；lifecycle-units `1-150`。当前范围以这些原权威为准，目标合同与当前实现分开。

本轮验证只有上述两个 A 外部探针，单条命令 actual0；没有运行全套或重新构建，未启动 provider。probe 的 exit0 表示反例断言成立，**不是实现通过**。C 的 executor 探针为交付证据；B 对 A 两项的独立源核为跨 owner 确认。未做真实 crash/真实工具重复、Linux/nsjail、安装产品、浏览器或生产部署；不借这些缺证掩盖已复现的本地问题。

用户对旧 judge preflight 范围问题已明确答复“保持文件范围，交该文件 owner 补接口”。A 已通知协调，由 RuntimeObservation 原 owner 负责只读能力查询及定向验证；A 没有扩大文件范围，本报告不声称该接口已经补齐。

结论：A 的独立审查与报告交付完成；发现 **A 独立 P1 一项、P2 一项**，并交叉确认 B/C 的 v4 宿主终态 P1。缺证按上表保留。修复及后续复验需另按原 owner 授权推进，不能以本审查 goal 完成替代实现验收。
