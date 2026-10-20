# A 组原始检查点与当前证据对照

当前四态判定以[coverage](coverage.md#当前符合性矩阵2026-10-19新完成标准)和[正文符合性审查](conformance-review.md)为准。以下30行及六X表保留2026-10-18/19证据盘点的原“审查中/有问题”状态，不作为当前待执行任务；审查完成与实现验收分开，原问题不关闭。新增主责外X/UNI/正文适用项也已在新矩阵处置。

核对日期：2026-10-18，ownership补读更新至2026-10-19。权威入口为内部维护卡的 M01–M04/M18 及迁移交接卡的 X01/X07/X08/X09/X11/X14，共 30 个内部检查点、6 个原始 X 身份。

规范：[内部维护卡](../../agent-runtime-internals.zh.md)、[迁移交接卡](../../agent-runtime-migration.zh.md)、[UNI 门禁](../../module-entity-contract.zh.md)。本表将已有证据映射回原始要求，不新增 issue、不关闭现有反例，也不以 AST 分类、测试数量或进程退出认定通过。生产源码与 tests 只读；采用当前 dirty worktree，历史 built、外组和 exact-HEAD Linux 证据不能等同当前源码验收。

下表每行对应一个原始检查点，共 **30** 项。状态“有问题”表示有对应已复现反例；“审查中”表示已有局部证据但未满足完整验收条件。该状态不改变 issues.md 的严重度或 open/conditional 分类。符号完整范围仍见 behavior-review.md、m04-review.md、symbol-coverage-ledger.md；此表不是新增的逐行覆盖声明。

| 检查点 | 当前符号 / owner | 状态与已证行为 | 剩余验收条件 |
| --- | --- | --- | --- |
| M01.a.1 | AgentTurnInbox.validateNew/restore；AgentHandle admission | 审查中：稳定 JSON、item/turn 去重；run-KWeBLb 恢复 pending，run-FqlxBA 两独立 owner 恢复相同 item | 跨进程 owner 在领取/副作用前拒绝竞争者；不同 provider admission 共同核对 |
| M01.a.2 | AgentTurnInbox.enqueue/markStarted/discard；recorder | 审查中：run-KWeBLb 四个实际 kill 窗口；run-x7W57l 确认 pending 在新 followup 后 FIFO 执行真实 Bash | 恢复启动触发、未确认 enqueue 查询、已领取无 accepted_input/result 的恢复责任；非 Gateway turn 不冒充 registry run |
| M01.b.1 | AgentSession.submitQueuedTurn:167-178、submitInternal:185-190 | 审查中：durable start 后 claim；两案 Gateway/process recovery 覆盖 restored queue 与新 run admission | session 级跨进程 fencing；live 成功与冷恢复失败必须共同分类 |
| M01.b.2 | AgentSession.settle:192-205、finally:284-286 | 审查中：guard/rollback/cleanup；双session顺序lease；run-dUqnGU并发last拒绝；run-hh1XMk正常嵌套树close/shutdown孙→子→父 | sync跳LSP/title未abort/缓存失败Handle重报保留；父子清理失败/创建替换竞争、同步last throw与旧generation交错未验收 |
| M01.c.1 | TurnRunner:269-280 → AgentSession.settle | 审查中：committed 后才传 result；run-HPQTMs 显示 operation success 并不等于 host result/registry terminal | SessionEnd 中断后的 known operation、未完成 host hook/result 与新 run admission 的责任 |
| M01.c.2 | AgentSession.snapshotFromProjection、mergeSessionUsage | 有问题：A-USAGE-001；summary 丢 nativeCost，web-history latest usage 保留 | M13 与 M04/M01 两 turn 累计、checkpoint/reopen、fallback 共同复验 |
| M02.a.1 | TurnInputProcessor.accept；TurnRunner:205 | 有问题：A-INPUT-001 direct candidate 引用与 receipt 分叉；公开普通 blocks admission 有正向 deep-copy 对照 | 冻结候选与保存闭包同值；非法类型不提交、history 不被修改 |
| M02.a.2 | TurnInputProcessor.accept；attachment/import ports | 审查中：已有正式 application attachment/import/lease 证据，执行世界导入取消与迟到写入边界分别保留 | attachment owner、实际隔离 provider 与授权范围联合确认；不可将 Node host 等同 nsjail |
| M02.b.1 | TurnRunner:205-206 | 有问题：accepted 后接 synthetic；公开 direct synthetic 已复现 A-INPUT-001 | direct synthetic 与 sidecar 首次 Context 必须使用同一不可变候选 |
| M02.b.2 | TurnRunner:206,221；AgentHandle followup | 审查中：组合仅本轮，queued synthetic 已有 native deep-copy 对照 | 重复调用、direct/queued synthetic 与恢复历史不重复组合的共同证据 |
| M02.c.1 | TurnRunner:213-222 → commitTranscript | 有问题：A-INPUT-001 保存值/receipt input 分叉，native reopen 无 diagnostics 不能否定反例 | 固定候选、精确 entry/ref attribution、保存前后调用方修改及 unknown |
| M02.c.2 | TurnRunner:229-237 → Context 初始映射 | 审查中：保存后 hooks；run-x7W57l accepted_input/receipt/首次 source sidecar 模型请求已核对 | direct synthetic、hook 失败后输入保留与真实 provider 联合证据 |
| M03.a.1 | TurnRunner:320-328、runExecution error handling | 有问题：run-wmeNXV TCP 丢成功响应后 ledger unknown，普通 transport Error 被归为 host model_error | transport reconciler→host→Gateway 全链保持 unknown，显式写后 unknown 对照不得混写 |
| M03.a.2 | TurnRunner:246-264、320-328 | 审查中：host source tests 覆盖主错误/SessionEnd 错误；A-HOST-001 的 enabled() 反例限定 direct unit runtime | 自定义 precondition、清理异常与 unknown 优先；内置 factory 无抛错 enabled seam 不冒充生产复现 |
| M03.b.1 | TurnRunner.finalize:284-292、finally | 审查中：共享 finalization promise；host source controls 与正常 process 对照 | 并发关闭、return/throw/abort 与完整 factory 生命周期联合屏障 |
| M03.b.2 | TurnRunner:269-273、331-337；recorder.completeTurn | 审查中：唯一 result 提交；terminal ack matrix 区分 native success/registry 写前失败/写后失联 | 真实持久失败、owner fencing、可查询 unknown/repair；不将 completed registry 代替 native 完整性 |
| M03.c.1 | TurnRunner:243-280、finishArtifacts、title/suggestion | 审查中：run-HPQTMs SessionEnd 必需尾部真实 kill；suggestion selector 已证延迟 terminal，sync title throw 可进入主错误路径 | 必需与可选 provider 的失败/无限等待合同，正式 factory 的取消/替换/恢复责任 |
| M03.c.2 | TurnRunner:287-290 → AgentSession.settle → Handle/Gateway | 审查中：hostSettle finally；真实 kill 后 operation success、host incomplete、registry interrupted、history/context 分歧均保留 | M21 按实际退出与 delivery drain 验收；宿主 unit completed 不是释放收据 |
| M04.a.1 | CommitReceipt.commitTranscript；writer-scoped ledger | 有问题：候选引用/跨 session operation ID 等现有反例；A-COMMIT-001/002 仍 conditional Port gap | operation、recordKind、payload、session scope 全部一致；真实 callers 与通用 Port 能力分开 |
| M04.a.2 | CommitReceipt ledger 登记 → writer 命令 | 审查中：微任务前登记、正常重入去重已有 focused controls | 部分多事件 operation、重开缺证据、unknown 不自动重发/执行 |
| M04.b.1 | SessionRuntime → JsonlSessionPersistence；native storage | 有问题：A-PERSIST-001；run-9TCqEN双应用竞争；run-JEaTbp单应用title写后确认延迟、factory将恢复17覆盖16，新run completed却重复17，app重建后不能继续 | 跨进程fencing与单应用replacement排空；不得用旧cursor覆盖已恢复新事实，未知保存后的序号恢复与losing owner副作用前拒绝 |
| M04.b.2 | Jsonl/InMemoryTranscriptWriter receipt/query | 有问题：A-RECORDKIND-001 与搜索语义分歧；A-RECORDER-001 部分结果持久后不能重发原 batch | exact refs、不串单、recordKind 一致、部分保存查询及 closed writer 明确拒绝 |
| M04.c.1 | queryCommitEntries、SessionAgentLoopOperationLedger | 审查中：冷重开恢复原 operation terminal；run-HPQTMs fresh ledger 已知 success 不修复缺失 host result | 缺证据保持 unknown，operation/host/Gateway 三层事实各自恢复；不得读取 latest sequence 猜提交 |
| M04.c.2 | AgentTranscriptProjections、projection registry/codec/checkpoint | 有问题：A-PROJ/RESTORE/USAGE 等；run-jqHDrB 六案覆盖 version/decode/anchor/register/unload 正向重建 | 坏 cell/诊断隔离、部分 hydrate 原子性、内置 codec 迁移、每 cell watermark 与查询缺口 |
| M18.a.1 | TurnRunner.finishArtifacts:362-378；FileArtifactCollector | 审查中：正式 source stdio/真实 Bash 保存与交付；run-sZF72G 跨进程共享 workspace 产物归因反例 | 同 workspace 多 owner 的归因合同、finish 一次、主 result 不重存；nsjail workspace 单独验收 |
| M18.a.2 | FileArtifactCollector.dispose；child auxiliary storage | 审查中：本机 finish/dispose 与 alias 对照；run-KLtAFJ child 缺 auxiliary ports、fork/cold consumer 失去资源 | child 能力传播、fork/delete 部分失败后清理、cache/alias 与 host payload 一致；A-ARTIFACT-001 保持 conditional |
| M18.b.1 | TurnRunner.maybeGenerateSessionTitle:723-797；suggestion | 审查中：factory/generation/rollback/cleanup；顺序lease title；run-dUqnGU并发最后释放/异步拒绝后旧title仅memory、新run正常 | title/suggestion语义、真实provider、实际占用资源、watcher专属、父子树/同步last throw仍需联合验证 |
| M18.b.2 | TurnRunner:773-785、dispose:712-721；MetadataStore.saveAiTitle | 有条件ownership反例；run-nLCbPm generation迟到memory-only；run-JEaTbp真实append完成/确认待返回时替换使新native重复17、冷restore失败，先ack对照正常，归A-PERSIST-001 | A-DISPOSE-001 conditional/E-11 confirmed；保存确认窗口已证，实际syscall在途、配置watch/rollback/父子/真实provider仍未验收 |
| M18.c.1 | SessionMetadataStore.record:96-101、reappendTail:80-93 | 有问题：A-META-001/002；native old/new/old(snapshot) 回退及外部 candidate 别名 | owner 串行化或可验证版本、固定嵌套候选；最后 durable 与 live metadata 同值 |
| M18.c.2 | TurnRunner.finalizeSessionMetadata:826-834 | 有问题：尾部吞错不重存主结果有正常控制，但并发陈旧 snapshot 仍可成为最后 durable metadata | 尾部失败诊断、独立保存/释放与 cold replay；suggestion dispose 反例单独保留 |

## 六条提交侧交接边

这些边没有任何一条因本表而关闭。源位置需随 dirty source 改动重新核对；本次只重读会话绑定、host input/finalization 和 title/metadata 实现。

| 边 | 最新有区分力的证据 | 不能被该证据替代的剩余门禁 |
| --- | --- | --- |
| X01 | run-KWeBLb、run-x7W57l：实际 kill、restored queue、正式 SDK/source stdio/真实 Bash；direct synthetic receipt 分叉仍 open | queue 恢复触发与 incomplete claim；候选冻结；实际 provider 接收同值 |
| X07 | A-RECORDER-001 formal factory/source stdio/SDK 矩阵及 actual-shell 部分结果；真实副作用与 durable result 分开 | 不重做已发生工具；部分结果查询/恢复；recordKind/搜索一致；真实 tool provider |
| X08 | run-wmeNXV 成功 save 丢 receipt/真实 socket close；run-HPQTMs operation success 冷恢复、旧上下文缺失 | unknown 优先、保存后投影恢复、迟到结果与补偿竞争；不能称已证补偿 bug |
| X09 | run-wmeNXV 四 TCP sidecar/四独立 receiver；第二项 durable 而未 applied/unapplied | 同 item 保存/应用/ack 一致、断链 reconciliation、两项部分提交恢复 |
| X11 | run-HPQTMs 实际 kill；run-9TCqEN 完整应用竞争；registry terminal ack 矩阵 | operation/host/registry 与 drain 屏障、跨进程 fencing、已知 success 未 host finalize 的 repair |
| X14 | workspace_diff/child fork/title/native delete/generation；保存确认重复17；双session及并发last拒绝；run-hh1XMk正常嵌套树close/shutdown | metadata并发/别名、child消费/删除、title/suggestion、watcher专属/父子失败及创建替换竞争/同步last throw/syscall中断/真实provider；与E-11/X15只读关联 |

X07/X08 另需联合核对同实际 toolCallId 的结果写前/写后 unknown、fresh recorder 恢复拒绝，以及 M14/M16/M04 pairing/补偿/Context；联合门禁不新增 X 身份，也不以重复执行工具作为恢复。

## 证据入口与下一步

- [本次源码 metadata/title 控制](evidence.md#2026-10-18-original-checkpoint-reconciliation-and-title-controls)；原测试 21/21 不关闭 metadata 或 disposal 反例。
- [现有进程与故障证据](evidence.md)：按上述 run ID 定位完整命令、观察值、保留失败轮及边界，不重复运行相同反例来增加计数。
- [问题台账](issues.md)：仍为 26 rows / 17 reproduced-open / 9 conditional-contract-gap。
- factory/native delete/generation、保存确认cursor回退、stage/cleanup、双session并发last拒绝及正常嵌套树close/shutdown已有证据。run-hh1XMk还观察shutdown settlement触发父内部followup；外部Gateway停接纳不代表Handle内部已停接纳。下一步仍需实际占用资源清理、watcher专属、父子失败/创建替换竞争、同步last throw、真实provider取消及syscall中断。sync跳LSP/title未abort/缓存失败Handle重报不因turn成功而关闭；不得把写后确认gate称syscall中断，或同进程app重建称独立宿主重启。
- 当前 dirty-source 真实 provider、Linux/nsjail、完整 StaffDeck/审批/browser/deployment 验收仍缺。缺外部条件不等同本组全部行为已审完。
- 2026-10-19补读已将Gateway/Router/AgentFactoryProvider/AgentRegistry与ProjectSessionFactory的原Handle传递、close/shutdown/recreate写到behavior-review函数行表；flushReadySessionTitle仅定义无调用点、cleanup仅unlink不是abort/flush也已登记。四场景/UNI/X共同门禁见coverage.md；这些静态判断没有关闭E-11或A-DISPOSE-001。
