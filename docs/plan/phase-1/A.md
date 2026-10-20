# 阶段1 A 组执行记录

当前收口入口为文末「2026-10-20 阶段1恢复推进后的A当前原子表」及「A全范围日志合并清单」。此前等待、计数与失败保持历史，当前状态以这两节和明确引用的后续交付为准。

状态：进行中，未验收。工作目录 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`；基线分支 `standalone_alpha1_clean_1009`，HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`。保留全部原有 staged/unstaged/untracked 修改，不提交、部署或构建共享 dist。

## Goal 实际返回

- 2026-10-19 本次启动 `get_goal({})` 实际返回 `goal: null`、`remainingTokens: null`、`completionBudgetReport: null`。与交接摘要所述旧 goal 状态不同，以本次工具结果为准。
- 本次未调用 `update_goal`，因为没有现存 goal 可更新。
- `create_goal` 成功：threadId `01a1450c-7c13-70d1-8ca6-684e5693d17a`，status `active`，tokensUsed `0`，timeUsedSeconds `0`，createdAt/updatedAt `1792392173`，无预算限制。
- objective：完成阶段1 A组 P0-01–04 有界实现和针对性验证；先候选隔离、再提交收据，后推进依赖子项；公共边界经唯一 writer 协调，遵守 P0-28/P0-30 和事实 owner、unknown、drain、单 terminal；不扩阶段2、不提交/部署。

## 文件登记与子项

| 子项 | 唯一写入文件 | 来源、依赖和交付 |
|---|---|---|
| P0-01，A候选端已交付 | `src/agent/turn/TurnInputProcessor.ts`、`src/agent/turn/TurnRunner.ts`、`src/agent/session/AgentTurnInbox.ts`、`src/session/metadata/SessionMetadataStore.ts` | A-INPUT-001/A-META-002；阶段0 src-a-coverage-33/35/36/37/45/105、IN-02、Runtime §2/§3.5。冻结 direct/synthetic/metadata 候选，保存与初始 Context 同值，同ID同内容重投回原接纳、冲突拒绝。无前置依赖。 |
| P0-01 定向测试 | `tests/agent/session/A-phase1-input.spec.ts`、`tests/session/A-phase1-metadata.spec.ts`、`tests/agent/turn/A-phase1-input.spec.ts` | 由 A 新增，验证嵌套外部修改、非法值、保存等待窗、queued 重投/冷恢复/冲突、accepted 后 synthetic 顺序；已有测试只读运行。 |
| P0-02，待01交付及公共边界分配 | `src/agent/session/AgentSessionEventRecorder.ts`、`src/agent/session/AgentSessionRuntimeBundle.ts`；具体测试文件在编辑前补登记 | A-COMMIT-001/002、A-RECORDER-001、A-RECORDKIND-001、A-SUBSCRIBER-001；src-a-coverage-45/48/49/98/99；Runtime §5、X07/X08。原 operation/scope/recordKind 全集合确认，部分后缀恢复，subscriber 回入不能死锁。 |
| P0-03，待02 | 编辑前登记准确领域文件；公共装配只提请求 | A-PERSIST/CHAIN/SESSIONPATH/RESTORE-002/003/REPLACE/OPLEDGER；src-a-coverage-47/49/50/102/103。竞争写入、身份碰撞、坏日志、游标和恢复准入；仅恢复 query 写语义等待 P0-30。 |
| P0-04，待02 | `src/session/metadata/SessionMetadataStore.ts`；其余投影文件编辑前登记 | A-PROJ/REGISTRY/HYDRATE/RESTORE-001/USAGE/META-001；src-a-coverage-32/50/96/105。每cell水位、错误隔离、原子hydrate、nativeCost/live/checkpoint/cold、metadata尾部。上游结算归C。 |

## 公共边界协调请求

P0-01 追加私有实现文件登记：`src/session/metadata/snapshotCandidate.ts`，只供 A 的输入/metadata 候选边界内部使用，不加入 barrel 或修改公共 Port/type。以 plain JSON 值深复制冻结，省略对象可选 undefined；拒绝不可持久化值，防止保存与内存值分叉。

P0-02 请求协调分配 A 为 `src/agent/runtime/context/CommitReceipt.ts`、`src/session/transcript/InMemoryTranscriptWriter.ts`、`src/session/transcript/JsonlTranscriptWriter.ts`、`src/session/events/SessionRuntime.ts` 以及必要的 transcript Port/type 文件的唯一 writer。未分配前不编辑公共边界。拟兼容方案：保留现有 caller 形式；提交身份必须纳入 session/turn/operation，持久 entry 分类保持 raw fact 与 model message 两种合法来源；多entry恢复须明确预期完整集合并逐entry核对，不能由任一entry推定完整。新增可选描述/能力时旧单entry caller继续可用，无法证明完整的多entry旧恢复 fail-closed；不盲重做未知副作用。不另造事实store/registry/retry层。准确接口方案待读源码后补充，由协调者确认后实施。

P0-03 `ProjectSessionFactory` 等 E 公共装配仍由 E 写；A 提供游标/诊断准入需求，不直接编辑。P0-30 未决恢复 query 写入子义单独停留，不阻断01及明确的02子项。

## 验证与环境

- 已实际核对：Node `v22.23.3`，pnpm `10.32.1`；nested `pnpm exec node` 为v22.23.3。
- 源码测试使用 `env -u NODE_OPTIONS node --import tsx --test ...`，最小范围，无共享 dist 构建。
- P0-28 A：本地持久化/冷恢复的准确准备和限制随子项记录；不把 stub、历史728、无diagnostics或窄测试通过当作真实provider/传输/部署验收。
- 保留63单元/126检查点、X01–15、UNI-01–08、四场景责任映射；本记录仅声明上述分配的子范围。历史审核和原问题台账只读，不改原状态。
- P0-01候选端已交付，02仅部分，不能宣布 A 组通过。交接通过本文件供协调会话轮询，不发跨会话消息。

## 进度与交接

P0-01 已实现候选隔离、inbox同内容重投/冲突识别及并发FIFO；补验 native JSONL reopen、原收据恢复、写前失败/写后unknown不派发首次Loop。`snapshotCandidate.ts` 持久化值语义保持对象可选undefined省略，快照保留既有linkedPullRequest undefined接口行为。A候选端实现可供后续02消费；真实provider、B首次实际request联合验收仍独立，不由Loop fixture代替。

定向源码测试：`env -u NODE_OPTIONS node --import tsx --test tests/agent/session/A-phase1-input.spec.ts tests/session/A-phase1-metadata.spec.ts tests/agent/turn/A-phase1-input.spec.ts tests/agent/session/agent-turn-inbox.spec.ts tests/session/turn-metadata-tail.spec.ts` 最终36通过/0失败。首轮34/36：新测试未考虑merge产生undefined字段，另快照空值兼容被改变；已恢复既有兼容并修复断言。无共享dist写入。

`pnpm exec node --version` 实际v22.23.3。`env -u NODE_OPTIONS pnpm exec tsc --noEmit --pretty false` 首轮exit2：A新测试使用未声明metadata.nested四条诊断，已改为正式forkCarryover字段；其余诊断位于其他owner正在修改的模型registry/D/E测试和缺SDK entities模块，A不越界修改，待A修复后做一次定向复核。

P0-02公共边界进一步方案待协调：在保留四参数`commitTranscript`的前提下加可选scope/预期entry描述；旧调用限原有单entry恢复，无法证明完整则unknown。原entry匹配sessionId/turnId/operationId/recordKind/顺序/payload，suffix仅允许owner显式补未确认entry；实际副作用不由提交层重试。`SessionRuntime`用AsyncLocalStorage识别同runtime subscriber回入read/flush/append，立即拒绝，保留failureMode语义和dispose/顺序；写后失败不允许新操作复用旧sequence（03交付边）。需协调确认唯一writer和持久runtimeCommit扩展兼容后才能编辑。请求增加`src/session/transcript/TranscriptWriter.ts`、`src/session/transcript/TranscriptEntry.ts`、`src/session/events/SessionEventStore.ts`以及`src/session/search/NodeSessionSearchPort.ts`公共写入分配；不擅自修改。

补充验证：`env -u NODE_OPTIONS node --import tsx --test tests/agent/turn/A-phase1-input.spec.ts` 4/4通过（含新增native重开/保存失败窗口）。两项新增测试相对前次36项共新增2项，合计38项用例；尚待后续小改动最终一次合跑，不把次数相加报成独立覆盖。

最终P0-01合跑上述5个文件（增加native metadata/inbox两项）：40/40通过，exit0。第二次noEmit检查exit2，A文件无诊断；其他owner C/D/E和缺失SDK entities诊断仍在，当前不能报告全仓类型通过。

P0-02 先实施已分配recorder内部恢复子义：`src/agent/session/AgentSessionEventRecorder.ts` 从restoredEntries恢复active turn/open step/已记录request与context标志，不恢复已完成turn；新增唯一测试`tests/agent/session/A-phase1-recorder.spec.ts`验证native部分结果重开后补明确未保存suffix，不重执行工具。完整原batch自动核对/去重仍等待公共提交边界，不以该局部通过宣布02交付。

P0-02 recorder内部恢复定向验证：`env -u NODE_OPTIONS node --import tsx --test --test-reporter=dot tests/agent/session/A-phase1-recorder.spec.ts tests/agent/session/durable-session-events.spec.ts tests/session/session-domain-validation.spec.ts` 21/21通过，exit0。新测2项含native部分结果→显式suffix、completed step/turn不复活；其余19项既有事实/领域约束回归。尚未验证整批自动恢复、unknown后缀查询或公共subscriber修改；仍等待上述公共唯一writer分配。

最新`get_goal({})`实测active，createdAt `1792392173`、updatedAt `1792392842`，未调用complete。下一阻塞仅P0-02公共writer/type兼容分配；P0-03/04显式依赖02，不提前启动。恢复query写语义单独P0-30，不作为本次02等待理由。

## P0-02 待协调的具体兼容草案

建议新增第五个可选参数`{ sessionId: string; turnId: string; expectedEntries: readonly SessionEventDraft[] }`，前三项operationId/input及第四项save保持原调用形状；save可接收可选`{ confirmedEntries, nextEntryIndex }`恢复上下文，既有零参函数不受影响。新caller在副作用前准备完整预期entry候选，提交层核对已有entry的scope/recordKind/实际draft值和顺序；仅确认合法前缀后将nextEntryIndex交owner，owner只追加后缀。少/多/乱序/异内容/异scope不能返回完整收据。原input仍为业务payload，不混入新descriptor而破坏既有payload恢复比较。

持久`runtimeCommit`建议仅增加可选`sessionId/turnId/entryIndex/entryCount`，旧历史无这些字段时需caller完整expectedEntries逐entry验证；没有descriptor的旧单entry恢复不得将多entry判完整，保持unknown。live ledger以完整(scope,operationId)身份登记；没有scope的旧caller在同writer的scope不明时禁止复用第二session原receipt。`queryCommitEntries`保留operationId参数，可选scope过滤由owner新增；返回后仍完整校验，不能用过滤代替证明。

该草案尚未执行、不视为已协商API；如协调者选择不扩持久字段，可保留旧runtimeCommit并要求完整descriptor和原scope匹配，但无法证明批次末尾完整时必须unknown。`InMemoryTranscriptWriter`复用已有`classifyDurableMessageEntry`与JSONL一致，Node search显式支持tool_result_message并保留message.role来源；raw tool_result仍是另一合法recordKind，不与model message互相去重。请协调者按总表分配上述公共文件后，A实现及验证再交B/E消费。

## 继续核对

2026-10-19 continuation：上一轮为实际实现/验证进展。本轮读总表和协调会话最新状态（idle），尚无P0-02公共文件分配，不推定授权。先完善P0-01已登记文件的content/metadata形状校验，并在已登记`tests/agent/turn/A-phase1-input.spec.ts`中加入真实AgentLoop→prepared→model port首次请求同值测试；不修改B代码。此后02/03/04若仍无分配，按依赖如实等待，不提前启动。

本轮实际交付：`TurnInputProcessor.ts`私有输入候选验证（`snapshotInputMessages`仅内部模块导出，不加入barrel/Port）检查role/content/block/metadata形状，`TurnRunner`对synthetic统一使用；拒绝text数值、null/字符串block、未知block类型、null/数组/字符串metadata。沿用现有canonical内容类型，没有改变模型API。

新增真实`AgentLoop`→capabilities→model.prepare路径测试，期间在commit查询门禁外修改direct/synthetic，首次prepared request messages与accepted_input.messages/runtimeCommit.input三方同值，正式turn_result success。模型端口是确定性stub，没有真实provider或sidecar传输结论。上述P0-01五文件最终合跑41/41通过，exit0；`git diff --check`通过。最新noEmit exit2仅D-sidecar-unknown-failures、E-observation-review及缺SDK entities相关测试诊断，A无诊断；不报告全仓类型通过。

## P0-28 A 持久恢复准备

当前可用：Node22/pnpm10源码测试、实际本地临时JSONL写入/close/read/reopen；recorder native恢复用正式JsonlSessionEventStore.restore重建领域状态。已验证full JSON entry及顺序重开，不含OS进程kill、fsync/断电或跨进程竞争者。

P0-03后续准确入口与owner要求（只读准备，未实施）：

- `ProjectSessionStorage.ts`的restore当前load后直接events.restore，再hydrate；须先检查error diagnostics及entry.sessionId与目标session一致，再发布runtime/projections。坏历史保留，不能丢弃错误行后继续ready。
- `ProjectSessionFactory.ts`的recreate当前加载日志后仍restoreState(previous.transcriptWriterState)；E唯一writer应在A02/03确认后将历史validated cursor作为事实源，核对旧writer在途确认/排空，不能用旧snapshot覆盖较新日志。
- `SessionPersistenceBinding.ts`将append作为propagate subscriber，JsonlSessionPersistence在写后ack失败时没有可查询的原append身份；A02必须先固定原operation完整集合，A03才可按原owner load恢复cursor/domain。不能仅catch后接受新sequence。
- 跨进程JSONL唯一owner必须在首个副作用前排他或拒绝竞争者；当前仅进程内writeTail不能提供该证据。后续测试需要两个独立source child、同一路径、明确同步门禁和退出回收；不能由同进程两个实例替代。
- SESSIONPATH兼容不可直接将现有sanitizer改为新文件名而使旧日志失联；需保留legacy路径读取并拒绝身份冲突，再由唯一writer协调新路径方案。raw保留，禁止自动合并两个session。

上述P0-28是可执行准备和已读当前缺口，不是P0-03已实现。恢复query是否允许repair仍只阻断该P0-30子义。P0-02公共文件分配本轮尚未到达，03/04依赖未满足；goal保持active，本轮未调用complete/blocked。

## 阻塞核对（2026-10-19）

同一P0-02公共唯一writer/兼容确认阻塞已连续三个goal turn存在：首轮完成01及recorder恢复；第二轮补实际Loop请求和输入校验；本轮重读总表、A/B/E记录，并以`wait_threads(timeoutMs:0)`核对协调会话`01a13fbe-381d-7070-af6f-67e8b92a3eb8`最新turn completed、status idle。总表尚无CommitReceipt/SessionRuntime/TranscriptWriter/TranscriptEntry及相关writer/search文件分配。不是活跃进程等待，也不将已有派工或心跳配置当作正在执行的协调操作。

当前可独立的候选实现、recorder冷恢复、针对性验证和P0-28准备已完成；再实施02公共边界需协调者批准本文件第58节兼容方案并明确唯一writer。03/04显式依赖02，不能提前实施。未获授权向协调会话发消息，按既定文件轮询交接保留请求。当前无其他可推进且符合边界的必要动作，因此满足连续三轮同一阻塞阈值，调用goal blocked；没有complete、没有将局部交付视为A完成。

`update_goal({status:"blocked"})` 实际成功返回status `blocked`，updatedAt `1792393198`；完整objective保持不变。恢复条件：协调者完成02公共文件唯一writer分配和兼容确认后恢复本组，继续02→03/04实现与适用验证。

## 协调解锁后实施

已读总表2026-10-19 07:10 UTC授权：A唯一写CommitReceipt、TranscriptWriter/Entry、InMemory/Jsonl writer、SessionRuntime/EventStore、NodeSessionSearchPort；批准可选scope/expectedEntries、owner显式suffix，不扩runtimeCommit持久字段。A另唯一写`src/agent/session/createAgentSession.ts`及AgentSessionRuntimeBundle，待E装配接口交付后接线。

本轮实测get_goal仍blocked，updatedAt1792393198；可用update_goal仅complete/blocked/paused，无resume操作。未调用不存在的resume、不重建/完成目标腾位置，不假报active；协调侧阻塞已解除，继续授权实现，与工具状态分别记录。

P0-02具体写入登记：上述公共文件，加已登记TurnRunner/AgentSessionEventRecorder；新增测试`tests/agent/runtime/A-phase1-commit.spec.ts`、`tests/session/A-phase1-subscriber.spec.ts`、`tests/session/A-phase1-record-kind.spec.ts`；既有`tests/agent/runtime/commit-receipt.spec.ts`、`A-commit-owner.spec.ts`及A-phase1-input/recorder跟随实现owner必要适配。scope显式(sessionId,turnId)，expectedEntries为完整有序SessionEventDraft数组；callback接收nextEntryIndex。旧四参数live首次保存可用，冷恢复无完整描述则unknown，即使只有一条；同writer失败操作仅显式owner恢复且查得合法非空前缀时补后缀，空查询不得盲重放旧失败保存。

P0-02本轮10文件合跑59/59通过，含native recorder原完整batch恢复suffix、相同batch并发/重复幂等与冲突拒绝、最后step_completed写后ack-loss的live/cold确认、raw与model-visible两类合法来源、subscriber async回入/隔离/传播/dispose/顺序。随后将save callback未确认异常统一转CommitResultUnknownError(outcome=result_unknown)，cause保留原异常；首次输入保存拒绝现在同样fail-closed，不再产生确定turn_result。该调整后复验中，旧A输入用例仍期待普通Error变terminal，已按新unknown合同更新，不能用调整前59/59代替最终结果。

后续领域文件登记（P0-03/04，02完整边界验证后实施）：`src/session/persistence/SessionPersistenceBinding.ts`、`src/session/events/{SessionEventLogValidation,JsonlSessionEventStore,InMemorySessionEventStore}.ts`、`src/session/transcript/TranscriptChain.ts`、`src/session/projection/{SessionProjectionDriver,SessionProjectionRegistry,AgentTranscriptProjections}.ts`、已有`SessionMetadataStore.ts`；各自A-PERSIST/CHAIN/RESTORE-001/003、PROJ/REGISTRY/HYDRATE/USAGE/META原行，测试`tests/session/A-phase1-{persistence,projection}.spec.ts`及已有A metadata测试。只修改M04/M18领域内部、无wire/持久格式/必填Port变化；不写E的ProjectSessionFactory。已分配SessionRuntime继续承接03 fail-closed与准确restoreState。

公共/跨域写入请求：`src/session/storage/ProjectSessionStorage.ts`（native恢复诊断/identity/原持久owner commit查询）、`src/session/persistence/{SessionPersistence,JsonlSessionPersistence}.ts`（唯一owner跨进程锁及关闭释放）、`src/session/replacement/NodeProjectSessionReplacementPort.ts`、`src/agent/modules/transport/sessionOperationLedger.ts`（实际路径待核实）。拟保留既有文件名兼容，碰撞先按durable sessionId拒绝，不静默迁移；malformed journal显式失败且保留原件；ledger只允许相同终态重投及明确unknown→known reconciliation，不吸收known→different unknown。锁需先于restore/admission持有，关闭后释放；旧cursor不覆盖validated history。等协调分配及兼容确认后实施这些公共边，不用推断授权。恢复query隐式repair仍仅P0-30停留。

E已在第三批交付moduleAssembly纯校验/异步事务接口。A消费登记：`AgentSessionRuntimeBundle.ts`记录并创建前校验A自己的host recording/metadata owner（不替B/C/D或注入provider认证能力）；保持同步factory，原scope负责实际释放。`createAgentSession.ts`接上Handle→Session/TurnRunner/Loop→资源树，并对构造失败已创建Loop进行同一路径rollback。新增`tests/agent/session/A-phase1-lifecycle.spec.ts`，既有runtime-bundle测试回归；本次同时覆盖E11同一边。无需第二registry/生命周期树。

跟随实现owner适配登记：`tests/session/session-event-store.spec.ts`不再允许已确认history被任意restoreState覆盖；`tests/session/turn-metadata-tail.spec.ts`的关闭后旧metadata调用改为明确拒绝，不静默成功。`SessionMetadataStore.close()`是M18内部排空接口，不进barrel/Port；TurnRunner.dispose幂等，依序排空metadata、关闭transcript、释放Loop，前项失败仍执行后项并聚合错误。未等待不响应取消的provider网络请求，原后台completion guard阻止迟到保存。

## 当前可消费交付与未完边（协调者轮询）

- P0-02 A公共提交端可消费：`commitTranscript(writer,operationId,input,save,descriptor?)`；descriptor=`{sessionId,turnId,expectedEntries}`，save收到`{confirmedEntries,nextEntryIndex}`。回调必须只保存suffix，禁止重执工具/provider。input/descriptor固定JSON候选，原runtimeCommit格式不变；完整集合逐条核对scope/recordKind/payload/order/receipt identity后才给完整receipt。旧调用首次live可用，但恢复无完整证明unknown。save callback抛错归CommitResultUnknownError(code=AGENT_LOOP_RESULT_UNKNOWN,outcome=result_unknown,cause=原异常)；已失败空查询不重做。
- Recorder按原完整tool-result batch恢复缺失suffix，step_completed同一commit集合；已完成批次/并发重投不追加，冲突拒绝。raw tool_result与模型tool_result_message分别合法保留，两writer一致；search遵message.role。B/E应消费并核对其投影/response outcome，不继承本地验证为其通过。
- Subscriber同runtime active回调内read/flush/append/appendRecorded拒绝；回调结束后的内置checkpoint调度可read。初版ALS一直标记导致既有checkpoint回归失败，已修为active callback范围；该失败及修复不隐去。11/11 subscriber+checkpoint复验通过。
- P0-03领域部分：持久propagate异常封住后续append，显式validated restore清栅栏；在途append禁止restore；已确认history的restoreState只接受完全相同cursor且不清domain。facade合并原restore事实时验证重复/冲突，不把重复sequence压平。cycle恢复拒绝，chain输出error diagnostic，12000层路径无递归溢出。跨进程锁、native storage诊断/identity/owner query、replacement journal与operation ledger公共文件仍待上文唯一writer兼容分配，03未交付完整。
- P0-04领域部分：onError/view/encoder隔离；坏cell删除而good继续；hydrate临时cells全成功才发布；checkpoint按version/有效watermark anchor重建。nativeCost汇总新增，turn-summary version=2以丢弃旧漏字段cache；metadata更新/tail/AI title判断串行，close封住新写并排空已排队保存。native JSONL重开与session snapshot/fallback累计0.75一致。04仍需与03公共恢复准入/E native装配联合核对，不宣布整个A通过。
- E11/A宿主创建树：消费已交付validateModuleAssembly校验M04/M18真实owner声明，injected端口不认证其安全能力；Handle释放先Session/TurnRunner/Loop，再configured/original resources，失败聚合；构造失败释放已创建Loop。没有第二生命周期registry。12/12 runtime bundle+lifecycle初版通过，后续metadata排空新增用例通过；真实provider网络排空不作通过声明。

验证历史：17文件A相关合跑94/94通过；随后新增view/encoder隔离、metadata关闭排空及native JSONL金额用例，相应44/44（生命周期/投影/checkpoint/metadata tail）和31/31（commit/recorder/persistence/projection/event-store）通过。不能把这三轮次数相加作为独立覆盖。最后统一合跑命令/结果随后追加。

跨组只读复验：`tests/agent/loop/phase1-tool-results.spec.ts`、`loop-commit-units.spec.ts`、`tests/agent/modules/steer-commit.spec.ts`、`D-sidecar-unknown-failures.spec.ts`合跑33项=25通过/8失败。8失败均D sidecar fixture“Missing expected rejection”，期待AGENT_LOOP_RESULT_UNKNOWN而正常返回；A不修改D/E传输owner代码/测试。其余工具结果/commit-unit/steer检查通过，不代表stdio/TCP/SDK unknown联合完成。

最新noEmit仍exit2：仅D-sidecar-unknown-failures（ModuleRequest导入、resultUnknown返回、events隐式any）、E-observation-review readonly mutation、session-execution-entities缺SDK entities/execution-entities及相关implicit-any；A自身无诊断。源码Node实测v22.23.3，git diff --check通过；不写共享dist、不安装、不提交/推送/部署。goal实测仍blocked(updatedAt1792393198)，没有伪造active或complete。公共恢复子项等待分配期间仍完成了以上可独立实现，不把文档状态替代工具状态。

最终统一源码合跑：23文件155/155通过，exit0、0失败/跳过。命令为`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec`，文件集合：A-phase1-input(session/turn)、A-phase1-metadata、agent-turn-inbox、A-phase1-persistence、A-phase1-projection、A-phase1-recorder、A-phase1-lifecycle、A-phase1-commit、commit-receipt、A-commit-owner、A-phase1-subscriber、A-phase1-record-kind、durable-session-events、session-event-store、session-domain-validation、session-projection-driver/checkpoint/registry、compact-snapshot-crash、turn-metadata-tail、agent-session-runtime-bundle、agent-loop-factory。此为当前确定性源码与真实本地文件重开证据，未替代真实provider/进程kill/跨进程独占/部署。

合跑后仅补强原commit-query失败与坏恢复entry的unknown传播，避免把无法读取原owner或冲突恢复事实归为确定业务失败。新用例“failed owner query”save=0/outcome=result_unknown；commit/receipt/recorder三文件20/20通过，git diff --check通过。该测试为新增第156项，未冒称再次全量156合跑。最后get_goal实测仍blocked，未修改状态。当前本组未完成原因已收敛为上文公共恢复writer兼容分配、E native装配恢复屏障及跨组unknown失败；在这些边解除前不擅自扩大写入。

最后noEmit（query补强后）exit2，A仍无诊断；除上述D/E测试及缺SDK模块外，并发修改新增E文件`src/cli/ProjectRuntimeResourcesBundle.ts:463` TS7053（string索引SessionExecutionProvider）。不修改该owner文件。最终git diff --check exit0，所有本组所需exec session均已结束。

## P0-03 公共分配解锁后

已读总表新增分配，前述ProjectSessionStorage、SessionPersistence/JsonlSessionPersistence、NodeProjectSessionReplacementPort、sessionOperationLedger现归A唯一writer，ProjectSessionFactory仍E。实测goal仍blocked(updatedAt1792393198)，旧标签不是新的文件分配阻塞；继续实现，不虚假complete/create。

锁兼容登记：SessionPersistence仅加可选acquireWriter/close，native JSONL在restore/admission前或低层首次append前排他创建`<transcript>.writer.lock`，保持到close；load保持只读，不获取锁、不修复日志。不按TTL抢占。锁内容记录pid/token；正常close核对token后释放。崩溃残留（含创建后尚未写全锁内容）保留并明确拒绝，报告lock path与owner状态；死PID也不自动unlink，避免PID重用与多reclaimer竞争。由明确人工维护在确认所有写者退出后删除残留，再显式restore；此轮测试证明拒绝/保留及正常退出释放，不声称自动崩溃接管。新增测试`tests/session/A-phase1-native-recovery.spec.ts`、`tests/session/fixtures/A-phase1-lock-worker.ts`、`tests/agent/modules/A-phase1-ledger.spec.ts`；既有相关测试仅按owner合同适配。

native恢复入口交E：`await storage.restore()`先持锁，读取后检查error diagnostics、sessionId、envelope/domain/ledger，再hydrate并发布validated events cursor；返回entries是唯一cursor来源。E须先停止/排空并释放旧storage再建新owner，不再把previous.transcriptWriterState覆盖日志。新锁会明确拒绝create-before-old-dispose竞争，不绕过旧owner。稍后追加具体实现及验证证据。

### 新公共恢复实现及交E接口（2026-10-19）

已实现原登记五文件与A测试。`SessionPersistence.acquireWriter?/close?`为可选生命周期能力，native JSONL使用wx pid/token锁，close排空已准入写入后核对token释放；load只读、不加锁不repair。底层append固定JSON候选，校验已有log/sequence/entryId/durable sessionId；IO失败丢弃缓存cursor，下次从真实文件重读，不盲用旧cursor。storage用独立facade，不修改provider共享实例；恢复期间阻止新的events append，排空旧提交后先验证diagnostics/session/envelope/domain/operation ledger，再hydrate/runtime发布；失败不发布空checkpoint。queryCommitEntries读取原持久owner的真实日志，不恢复runtime游标，不重放副作用。

`SessionAgentLoopOperationLedger` live/cold共用终态转移校验：同known/unknown完整终态幂等，code/error也纳入比较；known→unknown或不同known拒绝；仅相同stream且lastAppliedSequence不回退的unknown→known可显式提交。cold验证result.sessionId/turnId/sequence，排队输入预先快照。Node replacement对存在但损坏/不可读journal报错并保留全部原件，仅ENOENT走旧无journal兼容；校验journal路径session、preparedAt、源originalEntries及current/backup日志，prepare碰到wx冲突不删除他人journal/backup，finalize必须有有效journal及commit accepted input证据；prepare/finalize/recovery均获取同一native writer排他锁。

E必须消费：`await storage.restore()`成功后`storage.events.snapshotState()`即validated cursor，返回entries为对应事实；先关闭排空旧Session/storage后才能创建/restore新owner，删除`ProjectSessionFactory.recreateSession`的旧snapshot restoreState覆盖。replacement同样必须先释放活跃native writer，prepare与finalize只在持锁范围内变更文件，变更后重新建owner显式restore；旧实例不能继续写。此为单写生命周期，不是第二业务registry。当前E文件仍保留create-before-old-dispose及旧snapshot覆盖，A未写该文件。

新增两独立child源码进程验证：竞争者拒绝；正常close后第三进程恢复原日志并追加sequence2；SIGKILL后原锁字节保留、后进程仍拒绝，明确维护删除残锁后才能restore。未实现自动死PID/TTL接管，未声称断电/fsync崩溃恢复。native主/child sanitizer碰撞restore/read拒绝；search显式session过滤不返回碰撞外来身份。ack-loss后query查得原entry而runtime仍sequence0，cold restore后commit只补suffix并沿用原receipt。坏JSON拒绝且保留原bytes/不生成checkpoint；malformed journal保留原backup/current；正常journal rollback及活跃writer拒绝已有定向用例。

兼容测试适配登记：`tests/session/session-persistence.spec.ts`失败后明确validated restore；`session-projection-checkpoint.spec.ts`逐owner关闭再重开；`compact-snapshot-crash.spec.ts`保留每个截断位置的读取结果，有error diagnostic的prefix改为写入拒绝且原bytes不变，合法完整prefix才可关闭重开写入。这是本轮批准的坏历史fail-closed行为，未静默保留旧自动追加语义。

验证：最新30文件源码合跑170/170通过（含D-sidecar-unknown-failures全部8项通过，取代旧8失败作为当前结果，历史记录不删）；随后只新增replacement originalEntries一致性校验与测试补字段，定向复验结果下段追加。首次native/ledger/checkpoint14/14通过，其后ack-loss+prefix16/16通过，不能与170相加。Node实测v22.23.3；未构建dist/安装/提交/部署。最新get_goal实测仍blocked(updatedAt1792393198)，未伪造active/complete。

未完与分配请求：`src/session/storage/SessionList.ts`仍用sanitized文件名发布catalog identity，需核对durable ID后返回原ID或明确拒绝，当前无唯一writer分配，A未改。请协调分配该文件及对应list测试；`src/session/history/ProjectSessionTranscriptReader.ts`、Gateway fork/delete读写准入仍由协调者明确owner消费已交付验证边界。故不宣布A-SESSIONPATH整行或P0-03整体验收完成。真实provider/生产部署未运行；E native session reload/replacement旧owner排空联合验收仍待接入。

收尾复验：replacement源originalEntries校验新增后，native-recovery/ledger/checkpoint三文件16/16通过，exit0/0跳过；`git diff --check` exit0。最新noEmit exit2仅其他owner：`tests/agent/loop/phase1-context-commits.spec.ts:165` AutoCompactResult noop类型；`tests/agent/runtime/E-observation-review.spec.ts:293` readonly写入；`tests/tool/session-execution-entities.spec.ts`两处SDK entities模块缺失及三个implicit-any。A新增测试此前漏填originalEntries的类型错误已修正，本次无A诊断。所有本轮测试/类型exec session均已退出。

### 系统中断后新增分配接续

已确认总表A系统中断后接续分配：A唯一写`src/session/storage/SessionList.ts`、`src/session/history/ProjectSessionTranscriptReader.ts`；登记新增`tests/session/A-phase1-read-admission.spec.ts`，跟随`session-list-large-input.spec.ts`及`project-session-transcript-reader.spec.ts`定向复验，不重跑170合跑。只修P0-03 list/read/digest durable身份、碰撞、坏历史只读准入，不改路径/格式、不做query repair；Gateway fork/delete/Factory继续归E。list完整校验日志后返回真实durable ID（sanitize匹配旧文件名），损坏/混合身份不发布；digest消费已有validated full read，不能靠head/tail漏过中段坏行。全日志读取沿已有50MiB上限，超过上限不发布为可用历史。最新get_goal仍blocked(updatedAt1792393198)，无resume可调用，继续授权工作不改假状态。

本轮已实现两文件。`readSessionInfo`先拒绝error diagnostics/混合身份/路径身份不匹配/envelope及domain错误，再以durableId读取原metadata展示逻辑；project/all/title catalog均返回旧文件内真实ID，不把`channel/a`标成`channel-a`。native digest改走既有readAgentProjectSessionPersistence，与full read相同校验；provider-backed路径继续使用原selected provider。查询不创建writer lock、不改JSONL/辅助文件、不触发repair；保留已有JSONL extractor兼容导出，port入口不再使用未校验preview。

本次四文件定向合跑12/12通过：`A-phase1-read-admission.spec.ts`、`session-list-large-input.spec.ts`、`project-session-transcript-reader.spec.ts`、`A-phase1-record-kind.spec.ts`。新增验证legacy路径真实ID、三种catalog一致、碰撞alias full/digest拒绝、180KB中段损坏/混合身份/重复envelope/invalid-shape拒绝、查询前后原bytes及目录相同。既有2MiB image/oversized metadata/tail snapshot与selected provider回归通过。此前170/170与16/16保留，未重跑或合并计数。`git diff --check`通过。

已交E：catalog/reader新增只读准入可直接消费；E仍须在Factory/replacement/fork/delete原owner边完成排空和validated历史准入，A未修改Gateway或Factory，未据此宣布跨组或真实provider验收。全日志验证增加list/digest读取成本并沿用50MiB上限，是本轮有界行为变化，无索引/缓存新能力。

本轮noEmit exit2：仅`E-observation-review.spec.ts:293` readonly写入及`session-execution-entities.spec.ts`缺SDK entities/execution-entities模块与相关implicit-any；本次A两文件及新增测试无类型诊断。类型session已退出，最终diff-check通过。goal仍为已实测blocked，未complete/create；本轮分配的list/reader实现与定向验证已交付A.md供协调轮询，剩余E联合接入不伪报完成。

### 08:13 UTC 新任务与整文件释放

立即明确释放`src/storage/invocationStorage.ts`整文件写入权给C独占sink修复；A不再修改该文件任何部分，既有staged snapshot内容保留不回退。后续snapshot需求先请求协调重新分配，不分段并发写。C可据此进入总表批准窗口。

A新增唯一writer `src/agent/modules/context/durableContextRuntime.ts`，仅P0-06迟到compaction recorder bracket；跟随已有A `src/agent/turn/TurnRunner.ts`核对commitCompaction unknown catch。B继续唯一写`tests/agent/loop/phase1-compaction.spec.ts`，A只读消费该1/2失败反例并在修复后复跑，不修改B测试。A新增定向测试若需要登记为`tests/agent/modules/A-phase1-compaction.spec.ts`，覆盖unknown不写确定失败、原取消不发布成功，不扩summary/重试/状态机。

当前B测试已新增unknown/cancel race，本轮修前实测1通过/2失败，修后B三项全部通过。连跑旧`tests/session/compaction-replacement-failure.spec.ts`另1失败，因其仍期待unknown持久失败转换compaction_failed+turn_result；登记跟随TurnRunner owner更新该测试为unknown向上传播、无确定terminal，与原P0-02保存未确认合同一致，保留失败记录。新增A test将分别覆盖commitCompaction/onCompactPersisted、写前/写后ack-loss，核对原unknown对象及pending bracket，无重试。

P0-06本轮交付B/协调者消费：durable wrapper在delegate正常返回后立即用原`input.abortSignal.throwIfAborted()`拒绝迟到候选，catch按原operation写失败闭合取消bracket；delegate抛AGENT_LOOP_RESULT_UNKNOWN/RESULT_UNKNOWN则优先原对象透传，不被同时取消覆盖、不写确定failed/completed。TurnRunner `commitCompaction`的catch对unknown不再failDeferred；兼容`onCompactPersisted`遇unknown同样abort并原错误向上传播，不能吞成aborted turn_result。无新retry/registry/持久格式，C summary入口未改。

验证命令：`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/agent/loop/phase1-compaction.spec.ts tests/agent/modules/A-phase1-compaction.spec.ts tests/session/compaction-lifecycle.spec.ts tests/session/compaction-replacement-failure.spec.ts tests/agent/loop/phase1-context-commits.spec.ts`，26/26通过，exit0，无skip。B原三项现3/3通过，忽略signal候选仍stream0/replacement0/原Context、对应原operation仅failed1；unknown/cancel仅started无确定terminal且原receipt对象保留。新增A四项覆盖两个host callback的写前失败及真实内存control_boundary保存后ack-loss：dispatch0、原unknown对象同一、pending bracket保留、无failed/completed/turn_result。旧replacement失败测试按原P0-02unknown合同更新通过。

最新noEmit exit2仅其他owner既有`E-observation-review.spec.ts:293` readonly写入与`session-execution-entities.spec.ts`缺SDK两模块及implicit-any；A本次代码/测试无诊断。git diff --check exit0；所有测试/类型session已结束，未重跑170项/全套，无提交/推送/部署。get_goal仍blocked(updatedAt1792393198)，无resume，不虚报complete。`invocationStorage.ts`整文件释放给C持续有效，A本轮未写该文件；B测试仅只读消费，未修改。

### 消费E native接入：只读核对与最小复验

已读E.md“Native consumer本轮实际交付”及当前源码；此前本文件“E Factory仍旧cursor覆盖、native fork/delete/replacement接入待交付”的记录保留为历史，当前已由E新交付取代，不能继续作为整体阻塞。E九文件59/59及strict noEmit是E落盘证据，本轮未冒称重新运行。A只读核对Factory、Router、Gateway history/fork/delete/replacement源码，未修改E文件；唯一新增写入是本交接记录。

本轮最小必要复验：`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/cli/E-phase1-native-session-admission.spec.ts`，**5/5通过**、exit0/0 skip。实际local Gateway+native JSONL+fixture Loop，无外部provider请求。五项为reload、fork、delete、accepted replacement、timeout replacement；未重跑170或59。

| A验收子项 | 当前可消费证据与结论 | 限制 |
| --- | --- | --- |
| P0-03独占写入/旧owner drain、A-PERSIST/RESTORE-003 | Factory L189–197 snapshot后await原Handle释放，再createStorage+restore；不再restoreState旧cursor。Router将exact旧Handle.dispose传入，失败不回填disposed handle。本轮reload通过且日志accepted before/after无重复sequence。A原native两独立进程/残锁测试、ack-loss suffix测试仍有效。 | 本轮正常reload不包含原保存ack延迟与开放domain bracket交错；stale-cursor单元门禁映射E Factory测试，不称原完整交错已重新实测。 |
| P0-03身份/坏历史/文件保留、A-SESSIONPATH/RESTORE-002 | fork先reservation/拒active turn/close原router，再validated读取；delete先close/restore再删除，finally dispose；本轮alias与坏历史不改原bytes/目录、正确删除通过。A catalog/reader12项及主/child碰撞证据分别保留。 | 五项不含Gateway replacement alias/坏历史组合、duplicate-ID/sequence/cycle经Gateway submit/read/export/archive完整矩阵；不能由fork/delete结果外推这些入口。 |
| P0-03替换失败/不假恢复、A-REPLACE | Coordinator accepted后等原turn/pump实际排空、close writer才finalize；清理失败保留accepted事务供显式commit重试，不timeout rollback。正常与timeout两项本轮通过，timeout gate未放前锁/backup仍在，放行后清理。E coordinator accepted commit失败重试/owner-live/legacy restart等以其59项及源码映射消费。 | malformed/truncated journal、missing backup/unrelated turn的全组合及真正独立Gateway进程重启不在本轮5项；A malformed保留/rollback已有定向结果不外推全矩阵。 |
| P0-03 ledger live/cold同事实、A-OPLEDGER | A live/cold同终态、unknown冲突/known→unknown拒绝、unknown→known显式monotonic及JSONL resume测试，E transport原owner查询接入已落盘，不再等待A03。 | 不将fixture/local JSONL等同真实provider或跨进程sidecar故障恢复。 |
| P0-04来源/版本/水位、坏cell隔离与hydrate | A-phase1-projection、projection checkpoint/registry测试已覆盖临时hydrate原子切换、失败cell隔离、版本/anchor重建；storage.restore在history/ledger验证后hydrate，Factory直接消费同storage projections。 | 本轮只映射既有通过证据，未再运行这些测试；E五流程不注入坏cell/checkpoint，因此不增加此子项证据。 |
| P0-04usage/nativeCost与metadata live/checkpoint/cold | A原两turn nativeCost0.25+0.5=0.75、checkpoint旧版本重建/native JSONL reopen/session fallback一致及metadata update/tail串行测试已交付。 | E五项Loop usage为空，没有Gateway reload前后非零nativeCost、web latest usage与M13同一计费事实联合断言；metadata尚有下述准确入口缺口。 |

仍未满足的准确条款/交接给E（不是旧blocked标签）：

1. **P0-03独占owner/validated cursor + P0-04 metadata live/cold一致，Gateway rename/tag入口尚未消费。** `src/cli/createLocalGateway.ts:1109/1122`直接`registry.createPersistentSessionStorage(...).transcript.recordSessionMetadata`，没有旧Handle close、restore/游标恢复或临时storage finally dispose。registry L522–533每次实际新建native storage。已有idle live session持锁时新实例会明确busy；若无live锁且历史非空，fresh runtime sequence1会被已有log拒绝；空history成功则临时owner未释放。此为当前源码可确定的准入/生命周期缺口，非本轮运行故障注入；五项native测试没有rename/tag，不能覆盖该条。请求E沿原metadata owner/序列化路径修复并验证，A不代写E文件。
2. **P0-04恢复metadata以validated事实为准仍有源码风险。** Factory `:189`在drain前快照，`:207`继续传`initialMetadata: previous.metadata`；A `createAgentSession.ts:144`优先显式initialMetadata而非新storage已恢复projection。若原已准入metadata写在drain内落盘，存在旧metadata seed覆盖较新事实、随后tail重写的风险；当前5项没有延迟metadata提交，**未实测该反例**，不能报已复现。E应移交当前validated metadata或明确需保留的volatile字段，A如需改自身create入口先登记具体变更，不能仅去掉cursor覆盖就宣布04全接入通过。
3. **A-RESTORE-003原保存确认交错/开放domain与P0-04联合证据仍需补齐**：当前正常reload+Factory stale-cursor门禁证明顺序与不覆盖，不等价于原title保存已落盘ack未返回、snapshot较旧→drain→reload→后续写入及cold验证的完整组合。需用既有Gateway native入口补一个受控ack/metadata gate，连同非零usage及metadata最终projection核对；不要重跑全套代替精准门禁。
4. **P0-30恢复query隐式repair语义仍未批准，保持只读，不阻断其余准入修复。** 自动残锁抢占/断电恢复不在已批准方案内，继续明确拒绝，不能把无自动接管列作本轮实现缺陷。真实provider、Linux隔离、生产部署及跨进程migration仍未验收，不以本轮fixture通过声明。

本轮不改变历史audit状态、不关闭整组/P0-03/04整项；get_goal实测仍blocked(updatedAt1792393198)，无resume接口，但已主动消费新交付并完成最小5项复验。所有本轮exec已退出，未写E代码/测试，`invocationStorage.ts`仍由C独占。

### 消费E metadata/ack联合补交付：取代前述三项缺口

已读E.md新增metadata交付与当前源码。**前节rename/tag未接入、旧metadata seed及ack/nativeCost联合证据不足三项，现在均由新交付取代，不再列当前阻塞。** E的25/25与native完整17/17是其落盘结果，本轮不照抄为独立实测，也不与前轮数量相加。

1. rename/tag已在InProcessGateway原replacement reservation内await operation、finally释放；createLocalGateway `updateSessionMetadata`关闭原Handle、创建并validated restore，原SessionMetadataStore恢复事实后串行saveTitle/saveTag，finally metadata.close→storage.dispose并保留主错/清理错。独立复验live/cold、空history、alias/坏历史、写失败reservation持续占有及显式重试、active turn/pending replacement门禁均通过。故P0-03临时owner/游标与P0-04 metadata该入口已消费，不再称fresh writer直写或未释放。
2. Factory recreate已删除`initialMetadata: previous.metadata`。新Session从restored storage projection种入metadata，不再用排空前snapshot覆盖；旧cursor覆盖也仍删除。代码核对及Factory原8项独立复验均通过，该明确源码风险已解除。
3. 新native reload联合测试实际原`persistence.append`落盘后hold ack，reload下一submit触发old close并等待；gate未放时旧锁在、submit未完成，放行后只调用title provider1次，保持原durable title；two-turn nativeCost0.25+0.5=0.75，cold正式restore与live完整projection按JSON持久值一致。本轮该测试独立通过，故前述ack/metadata/nativeCost联合证据不足已补齐本地native范围。并非真实模型计费、web latest usage/M13结算或跨进程migration认证。

本轮实际复验命令为`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/cli/E-phase1-native-session-admission.spec.ts tests/cli/project-session-factory.spec.ts tests/gateway/gateway-turn-replacement-coordinator.spec.ts`。当前文件已增长，实际**30项=29通过/1失败**：native17中16通过，Factory8与coordinator5全部通过；唯一失败为既有timeout native replacement `:489`，等待replace artifacts消失后立即断言writer.lock不存在，实得true。不是rename/tag/metadata ack新测试失败，不能将整组合说成通过。随后仅准确pattern `timed-out native replacement finalizes` 独立复验**1/1通过**。未重复全套，未改E测试。

该timeout失败的精确边界：Node replacement finalize先await rm backup/journal，再由withReplacementWriter finally await owner.close释放锁；artifact消失与finally完成之间有异步窗口。现有测试仅poll artifacts，不等待finalize settled/lock释放，因此本轮观测与这一窗口一致，**没有证明持久锁泄漏，也不能单次复跑通过就删除失败记录**。交E核对测试同步条件：gate放行后等待原finalize完成或在有界期限内同时核对artifacts与writer.lock均清理；gate未放前必须继续断言锁/backup仍保留。A不代写E文件。

当前剩余准确条款收敛如下：

- P0-03/04本地已交付的rename/tag、old cursor、metadata seed及ack交错不再缺。timeout清理完成屏障的**测试证据稳定性**需E按上段核对，不推定生产泄漏。
- A-RESTORE-003的开放domain bracket/失败generation rollback完整Gateway组合与A-RESTORE-002 duplicate/cycle经submit/read/export/archive矩阵仍未由本次metadata测试覆盖；已有领域和正常native验证保留，按原适用条件补证，不用全套通过替代。
- P0-04 A-USAGE-001要求web latest usage/M13对同一计费事实及不重复的双端映射，本轮cost来自fixture Loop；native live/checkpoint/cold一致已有证明，外部provider实际usage与结算联合证据仍不外推。
- A-REPLACE原malformed/missing backup/unrelated turn/owner-live/restart完整组合、A-OPLEDGER真实JSONL冲突历史经sidecar恢复入口的适用矩阵仍按既有定向范围报告；不将正常或内存terminal测试扩为全故障矩阵。恢复query repair仍仅P0-30未批准子义；残锁明确busy符合已批准策略，不新增自动抢占要求。

本轮仅写A.md，不写E生产/测试或C独占invocationStorage；所有测试session已退出。get_goal实测仍blocked(updatedAt1792393198)，无resume，不因旧标签停止消费；未complete整组，无提交/推送/部署/共享dist。本轮无需重跑全仓类型检查，E相关strict通过为其落盘证据，A不虚报独立类型复验。

### P0-12/18 原title调用释放合同登记

消费协调18:14及本次具体分配，仅A原owner `src/agent/turn/TurnRunner.ts`、跟随测试 `tests/session/turn-metadata-tail.spec.ts`，新增A定向 `tests/agent/session/A-phase1-title-drain.spec.ts`；不写E project bundle、C model/network或公共SessionTitlePort。实测get_goal仍blocked(updatedAt1792393198)，不伪造resume/complete，不重跑170。ProjectRuntimeResourcesBundle创建并共享title provider，原project dispose才调用provider.dispose；Session仅拥有generate这次调用的controller/Promise，不能在session close时dispose共享provider。

拟域内修复：dispose同步封住新title并abort原controller、移除turn signal监听；metadata.close封住新保存并排空原保存，await原title调用链结算，随后transcript.close及Loop.dispose，失败仍继续后续清理并聚合。保留原title Promise的拒绝对象（含metadata保存错误），不再空catch抹去；普通turn完成仍不等待title、不因辅助失败变业务失败。共享provider的dispose不转交Session，不造资源树，不以超时race/late-write guard替代结算。非合作provider永不结算则close保持pending，不能宣布资源已释放；native内部已吞成null的错误及底层可取消能力另外精确列界，A不跨owner改签名。

本轮已实现上述TurnRunner修复。原pending对象仍是唯一在途title调用，失败历史保留原对象至Session close（后续title成功不抹去此前失败）；Promise入口同时接住违规同步throw。dispose共享同一Promise，metadata封口/排空→原调用及保存continuation结算→transcript.close→Loop.dispose；title/transcript任一失败仍执行后续清理，AggregateError保留全部原错误。正常turn不等待辅助title，title失败不改已完成业务结果；Session不调用共享provider.dispose。既有Router关闭/删除与replacement两项改为先断言close未结算，再放行原非合作title，await close后才能改/删transcript；不能再拿“关闭先返回、晚结果不写”认证资源释放。

可复核调用/取消/释放边：

| 原边 | 调用、取消与等待 | 准确限制/补证条件 |
| --- | --- | --- |
| Session/TurnRunner → SessionTitlePort.generate，或旧function generator | TurnRunner `:799`自有AbortController，链接原turn signal；`finalizeSessionMetadata`解除turn signal监听但继续持有后台pending。Session close `:740`封新title、abort(session_closed)、cleanup监听，metadata.close后await原pending.promise，再释放writer/Loop。 | provider只收到signal，没有按调用暴露强制close接口；不借共享provider.dispose关闭其他Session。永不结算的调用使close保持pending，原writer/后续资源不能据此宣称释放。provider若自行detach网络后提前resolve，Promise结算也不能证明其隐藏资源释放；需provider原owner提供结算即清理完毕的合同和测试。 |
| native title adapter → ModelRuntime.complete | `SessionTitleGenerator.ts:69`将session signal与30s timeout合并，`:74`直接await complete；不是超时Promise race。 | 30s只发送abort，忽略signal的complete仍可能无限pending。`:96`catch所有模型错误，debug日志后返回null，含cleanup failure，Session无法恢复原错误对象或区分成功释放/清理失败。当前未分配该文件唯一writer，本轮不改公共Port/adapter错误语义；该错误保留子边需协调准确writer后沿原adapter修复并验证，不能由A host聚合认证。 |
| native HTTP complete → networkFetch/fetch → JSON body reader | `streamModel.ts:140`await sendProviderRequest；`sendProviderRequest:769`转发signal到networkFetch，`network/fetch.ts:71`直接await performFetch。响应body `readCompleteResponseText:1147` finally await reader.cancel，再releaseLock。 | 本轮实际native ModelRuntime+Response/ReadableStream证明body cancel gate未放close不返回，放后reader解锁；失败gate同样等待，但原cleanup错误被title adapter转null是实测残留。headers前fetch忽略abort的资源、远端执行结束/计费、真实socket关闭未由该fixture认证。 |
| native Google complete → SDK generateContent | `sendGoogleCompleteRequest:393`构造config.abortSignal后直接await client.models.generateContent；未见按调用单独close/await-cleanup接口。 | SDK/注入GoogleClientFactory若不响应signal，保持pending；若SDK提前reject但后台仍存活，host无法证明外部drain。需C/实际provider提供signal响应及Promise结算时资源清理证据，不另造资源树/强制定时释放。 |
| project provider generation | `ProjectRuntimeResourcesBundle:359`创建共享provider，`:433`原project资源释放时调用可选provider.dispose并await聚合；Session只借用。 | native title provider无dispose实现。custom provider的dispose能否真正关闭网络须原provider合同/测试；Session侧不代替project owner认证。 |

验证保留首轮结果：四文件初跑34项32通过/2失败，两失败在Router.close刚调用未等其进入Session dispose就同步断言signal；调整为原Router异步推进一个setImmediate后核对signal和close未完成，不改生产Router。修后同四文件 **36/36通过**：`A-phase1-title-drain.spec.ts`（当时5项）、`A-phase1-lifecycle.spec.ts`、`turn-metadata-tail.spec.ts`、`title-generator.spec.ts`。随后仅新增metadata保存失败保留门禁，单跑title-drain **6/6通过**，不相加或冒称37全合跑。覆盖非合作请求成功/失败gate、原provider与transcript双错保留且Loop仍释放、共享provider不误dispose、native model body cancel等待/解锁、native清理失败被吞的真实限制、同步throw及后续成功不抹旧错、metadata保存原错保留。

新测试入口 `pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop tests/agent/session/A-phase1-title-drain.spec.ts` **exit0**；没有全仓类型重跑。测试均用`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec`，无真实外部provider。供E消费：前述“TurnRunner完全不等待title网络请求”已被本次原调用await取代；可认证host调用结算及已测native body清理等待，**不能认证native adapter错误保留、所有SDK/custom网络真实释放或有界关闭**。这些是准确剩余provider边，不把late-write guard当drain，不宣布P0-12/18整体完成。get_goal仍blocked，未改其他组文件/共享dist/依赖，未提交推送部署，所有测试/类型exec已退出。

### 18:44 title adapter及Hook宿主身份准确交接

已消费总表18:44，新增A唯一writer `src/session/title/SessionTitleGenerator.ts`，跟随既有A `tests/agent/session/A-phase1-title-drain.spec.ts`和`tests/session/title-generator.spec.ts`。get_goal仍blocked(updatedAt1792393198)，继续有界授权实现。仅修组合signal已取消时catch保留原错误（包含原取消+cleanup AggregateError），普通未取消的best-effort生成失败仍log/null；不依据错误文本或将所有AggregateError当释放失败。非取消cleanup缺可靠类型，交C准确结构见下文，不擅改C/shared errors/公共Port。Hook部分只核对及登记三个原身份/恢复边，未获兼容字段分配不改LifecycleDispatchInput/HookRuntime或重建资源树。

title本轮已修：native adapter catch先检查原`combinedSignal.aborted`，为真则throw原error对象，含Session取消与原30s timeout；否则仍原log/null。这是已知取消状态的保留规则，不声称从signal判断所有cleanup来源。原TurnRunner catch保留并在dispose聚合；native body cancel gate成功/失败都等待实际gate结束，失败原cleanup Error对象在嵌套AggregateError中保留。普通未取消Error/普通AggregateError仍best-effort null，取消的Error/AggregateError均同对象透传。正常turn辅助失败仍不改变已完成业务结果；close若遇实际取消拒绝会报告聚合错误，不再静默成功。provider隐藏网络是否已关闭仍不认证。

**交协调/C的准确未取消cleanup分类缺口与方案（未擅改公共合同）**：

- 当前`src/model/streaming/streamModel.ts:readCompleteResponseText`：读失败+`reader.cancel()`失败为`new AggregateError([primaryError, error], ..., {cause: primaryError})`；仅cancel失败为原error直接throw。`terminalTransportError`对AggregateError原样抛出。`ModelProviderError`只有`.error: CanonicalModelError`，后者有code/raw但无cleanup phase/成功标记。普通provider也可抛AggregateError或同样普通Error；cause/errors数组只能保留组成，不能可靠证明哪项来自cleanup。不能凭message/聚合类型猜测。当前未取消cleanup失败仍可能被title adapter吞掉，明确未解决，不因本轮取消门禁通过抹去。
- 建议C在**原模型cleanup catch位置**提供本地可查询的来源分类，保留同一原Error/AggregateError及组成；例如由C领域owner确认一个原模型内helper `isModelCleanupFailure(error: unknown): boolean`，以原抛出对象的身份标记，不改wire/持久格式、不把普通AggregateError一概升级。名字仅待协商候选，未创建/承诺新公共错误类或复制一套归一化。若C选择沿既有结构化错误扩充可选字段，由协调唯一writer明确位置和兼容性再接线。
- 所需实际生产点是complete的`readCompleteResponseText` cancel catch（读失败+cancel失败、仅cancel失败）及C确认的其他complete释放点；标题只用complete，不要求扩全stream。A消费经确认的来源判断后仅增加“原取消或明确cleanup来源则原错透传”。验收须有signal未取消的cancel-only失败、read+cancel双错、普通provider AggregateError仍null、原错误对象及TurnRunner聚合不丢；仅取消fixture不能替代。未获该分类交付前不声明title释放错误全部保留。

**B请求三个原Hook宿主身份交接（源码实读，E可据此提出最小可选字段）**：

| 原入口与实际scope | 真实session/turn/execution来源、生成与顺序 | 原记录/恢复owner及限制 |
| --- | --- | --- |
| `TurnRunner.runObserved`的`host.turn.input-hooks` / `hostInputHooks` → UserPromptSubmit | 原`options.sessionId/turnId`及`options.execution`可用；后者原样来自AgentSession该次submit。Gateway `InProcessGateway.ts:1484`传turnId=runId，execution.runId=runId、operationId=runId；直接Session caller可传不同run/operation。当前dispatch `TurnRunner.ts:246`仅base(session/path/cwd)、prompt、matchQuery、原abortSignal，**没有传execution/turnId/runId/operationId**。发生在startTurn→SessionStart/Setup→accepted input持久提交/metadata→input_accepted之后，Loop/model之前。 | `AgentSessionEventRecorder.startTurn:142`只写turn_started(+可选inboxItemId)，accepted input/turn_result可恢复外层turn，不记录每个Hook调用/结果。`HostTurnUnitRuntime`缺省runId=`randomUUID()`仅本轮易失unit观测；createTurnObservation只复制原execution并自建trace/span，未统一生成持久run。直接native执行缺省run没有全局统一持久来源，不得把观测UUID提升为Hook幂等身份。 |
| `AgentSession.submitInternal` closures → SessionStart、Setup、SessionEnd | `AgentSession.ts:185` turnId=submitOptions.turnId或`options.uuid?.() ?? randomUUID()`；state.sessionId为原Session。closures捕获该次turnId/controller/submitOptions.execution，但当前dispatch只base+payload+signal，execution未传。**SessionStart(source=startup)和Setup目前每次submit都会触发**，没有session-once标记；不能按event名去重为整个Session一次。原TurnRunner先确认turn_started再entered=true，再按start顺序await SessionStart→Setup；任一抛错时Setup可能未执行，finally仍进入同次SessionEnd（entered之后）。SessionEnd payload.reason为aborted/取消时other，否则prompt_input_exit，不表示Session dispose。 | finalize共享同一Promise：SessionEnd→completeTurn→metadata-tail→settle，随后对外turn_completed→session_ended；开始失败产生外层error result、结算后允许新submit，SessionEnd异常按原主错/执行结果归并。startTurn未成功/尚未entered不执行SessionEnd。该顺序保证同个活跃turn宿主收尾一次，**没有**证明Hook每个handler已执行一次或有durable响应。 |
| 冷恢复/原查询边 | `SessionAgentLoopOperationLedger`从validated transcript恢复`agent_loop_operation_started/accepted/terminal`，按原session/run/operation/request/binding查外层sidecar执行；`agentLoopSidecarClient.ts:530`缺省run=`run-${uuid()}`，operation=turnId，`:651`原identity记账后才send execute。这发生在hostInputHooks之后，不能回溯认证早期宿主Hook。 | **目前没有持久Hook调用/响应查询owner**：LifecycleRuntime仅createHookInput→HookRuntime.run，HookExecutionEventBus started/response只有session/name/event及可选async invocation且易失；async invocationId属于外部异步任务，不是本次宿主Hook operation。已有sidecar同实例原message cache可重送原回复，范围按B现有双端证据，不覆盖此处宿主closures/冷恢复。外层turn terminal或operation terminal不可作为Hook确认；未知/回复丢失且无原Hook owner确认时保持unknown，不能因重启、补新run/operation或再次submit自动重执原副作用。当前cold自动去重/拒绝重执尚无实现与证据，不能报已保证。 |

交E/B准确使用条件：可传播的可信父身份只取原submit/TurnRunner options闭包，不取用户payload自报值，不把父operation直接当多个Hook handler共享的一次性键；缺省身份仍缺持久归属，须先由协调确定原生成/记录owner。E按总表负责提出LifecycleDispatchInput/HookRuntimeRunInput最小可选字段及缺身份行为，经协调后A/B各自消费；A本轮只交准确来源和空缺，没有伪造现存Hook账或预先改变公共类型。已确认unknown不能变新执行授权，具体Hook幂等/查询恢复能力尚待原领域合同。

最小独立复验：title两个文件 **15/15通过**、exit0（原generator5+新增分类4+drain6）；新旧两个测试入口strict ES2022/NodeNext/noEmit **exit0**。仅为Hook顺序核对运行`--test-name-pattern='SessionStart failure settles|Setup failure settles|SessionEnd and state settlement' tests/agent/session/host-turn-finalization.spec.ts` **3/3通过**，没有将整个该文件或Hook持久身份/冷恢复报通过。未复跑36/170，不写B.md/E.md/C.md或其生产文件；交接在本A.md供协调轮询。全部exec已退出，无共享dist/提交推送部署；P0-12/18及Hook全scope未宣称完成。

### 19:14 consumer接线登记：两项实际签名尚待交付

本次已读总表19:14批准及实际源码，get_goal实测仍blocked(updatedAt1792393198)，未resume/complete/重建。沿execution-discipline只核对本次两项，不复跑36/170或原15/3探针。当前**公共授权已经批准，但可消费实现尚未落盘**：`src/lifecycle/protocol/payloads.ts`的LifecycleDispatchInput仍无execution；`src/extension/hooks/protocol/input.ts`仍无HookExecutionIdentity；E.md仍为18:44提案。`src/model/streaming/streamModel.ts` complete cleanup catch仍直接throw原Error/无标记AggregateError，同目录尚无cleanup来源helper，C.md未登记该helper实际路径/导出。本轮不将提案当实际签名、不造本地复制类型或私有同名helper。

A准确接线路径预登记（只有依赖落盘后才实施，文件均原A owner）：

1. `src/agent/session/AgentSession.ts:submitInternal`：在原turnId/controller/submitOptions闭包中，从该次submitOptions.execution的原runId和operationId同时存在时构造E实际HookExecutionIdentity，sessionId取原state.sessionId、turnId取原turnId，原idempotencyKey有值才保留；缺run或operation则整个execution缺省，不从观测UUID/turnId/event生成。转发到同次SessionStart、Setup、SessionEnd顶层dispatch.execution；不把signal/deadline塞入身份，不改payload，不改每submit触发与原finalize顺序。
2. `src/agent/turn/TurnRunner.ts:host.turn.input-hooks`：仅options.execution原runId/operationId齐全时，以原options.sessionId/turnId及可选原idempotencyKey传UserPromptSubmit顶层execution；不透传business payload自报字段，不使用HostTurnUnitRuntime fallback run UUID。旧caller缺身份继续兼容；E负责接纳校验/复制冻结，A不并发改公共文件。定向测试登记新增A `tests/agent/session/A-phase1-hook-identity.spec.ts`（待实际类型落盘）：同一submit四个Hook精确原父身份、下一submit仍分别触发、开始失败仍同turn SessionEnd、缺一个必需身份全信封缺省，不能由这些断言认证逐Hook持久幂等/冷恢复。
3. `src/session/title/SessionTitleGenerator.ts`：消费C**实际落盘路径/导出**的来源判断，仅原combinedSignal已取消或原模型明确标记cleanup失败时原error对象透传，普通未取消Error/AggregateError仍best-effort log/null。沿既有A `tests/agent/session/A-phase1-title-drain.spec.ts`与`tests/session/title-generator.spec.ts`补未取消read+cancel双错/原对象/TurnRunner聚合，以及cancel-only失败；不得以原取消fixture代替。C已获complete catch/helper writer，A不修改C文件、不猜helper名、不新造错误合同。

本轮实际只有A.md交接登记，无生产或测试改动；两项精准待交是E的实际execution类型/接纳实现，以及C的complete cleanup来源helper/标记生产点。此前取消路径修复和15/15、3/3证据保留为历史，不冒称本轮新验证或非取消cleanup已修复。依赖落盘后按上述原路径消费，不再等待公共批准，也不把旧goal标签当实现阻塞；没有持久Hook确认仍unknown，不以父turn账或信封证明隐藏网络释放/逐Hook执行。无共享dist/依赖改动/提交推送部署，所有本轮exec已退出。

### 全项目catch日志：A writer与入口登记

已读`catch-logging.md`及AGENTS，使用execution-discipline；实际get_goal仍blocked(updatedAt1792393198)，不修改状态。新增日志writer仅本任务：`src/session/**`、`src/storage/**`（**排除C独占invocationStorage.ts**）、`src/task/**`、`src/workflow/**`、`src/always-on/**`、`src/cron/**`；已有A文件继续A独占：`src/agent/session/**`、`src/agent/turn/TurnRunner.ts`、`src/agent/runtime/context/CommitReceipt.ts`、`src/agent/modules/context/durableContextRuntime.ts`。原E协议/传输和B其余agent不写；C invocationStorage不回收。SessionTitleGenerator原A writer仍有效。此日志任务不取代19:14依赖消费。

生产catch通过TypeScript AST按CatchClause与Promise.catch回调盘点（含跨行catch）；逐文件原行清单在下续。原行为包括重抛/返回空或默认值/cleanup聚合/队列续接/observer隔离/locale与路径探测，保持原控制流不变。复用原注入logger（可用时）和console/stderr约定。新增唯一A内部适配入口`src/session/diagnostics/catchLog.ts`：`logCaughtError(operation, error, context?, options?)`仅同步best-effort日志，无状态、重试、业务账或公共barrel导出；上下文限原session/turn/run/operation/task/project等标识，不dump Error/message/stack/request/env/content；错误规范为受限name/code/throw类型，保留原错误对象不改写。取消、ENOENT/ENOTDIR/ESRCH及明确探测按debug/info，真实异常/cleanup失败warn；缺logger写stderr，避免stdio stdout。logger失败直接stderr替代，stderr也失败只走fd2固定替代行，最底层防递归catch明确不可递归，不调用自身。

必要新增验证唯一A `tests/session/A-phase1-catch-logging.spec.ts`：日志实际发出/分级、原关联字段、无请求凭据或stdout、logger失败不覆盖原异常；实际读缺文件/坏JSON fallback与原unknown/原取消行为定向验证，不运行170/36。不提交/推送/共享dist/依赖变更。

日志补充writer纠偏：`src/agent/session/SteerMailbox.ts`在B.md原分配表明确归B，目录默认不能覆盖。A批量盘点then rejection时误触一处，发现后已准确撤回本次import+日志两行，保留其全部原有修改；该文件原`:186 serialize`的then rejection空回调交B补齐，A不再写。`src/agent/modules/transport/sessionOperationLedger.ts`仍原A writer，但当前无catch/同等拒绝回调需补；已核对。新增then拒绝盘点12处，排除上述B一处后，A原308+11=319条业务路径，另helper自身2条防递归catch分别走fd2固定替代与不可递归说明。先前“整个agent/session归A”仅日志目录初盘，现以该明确例外修正。

19:14依赖在日志实施期间已实际落盘：E `HookExecutionIdentity`及`LifecycleDispatchInput.execution`、`copyHookExecutionIdentity`已存在；C `src/model/streaming/cleanupErrorSource.ts`实际导出`isModelCleanupFailure(error: unknown): boolean`及`markModelCleanupFailure<T>(error: T): T`，complete原cancel catch标记cleanup对象及双错AggregateError。现在按前节登记消费原AgentSession/TurnRunner/SessionTitleGenerator及A定向测试，不再列为等待公共签名。helper只认原对象WeakSet，非对象throw仍不识别；不改C/E文件，不借观测UUID。类型复核此前生产入口exit0；最新加入测试入口exit2仅C并发`src/model/config/providerCredentialScope.ts:15 providerId未定义`，交原owner，不越界修改。
### A日志逐文件准入清单（修改前AST原行）

以下65文件308路径，原行为与日志级别沿上节，不包含C invocationStorage。此清单为修改前位置，后续插入日志会改变行号。

- `src/session/artifacts/FileArtifactCollector.ts`：148, 278, 298, 316, 461
- `src/session/events/SessionRuntime.ts`：61, 85, 168, 184, 190, 244
- `src/session/filesystem/FileHistoryStore.ts`：189, 409, 464, 506, 524
- `src/session/filesystem/createBackup.ts`：46
- `src/session/filesystem/restoreBackup.ts`：41, 55, 77
- `src/session/fork/NodeProjectSessionForkPort.ts`：25, 138, 157, 210, 211, 212
- `src/session/history/ProjectSessionTranscriptReader.ts`：89
- `src/session/metadata/SessionMetadataStore.ts`：114
- `src/session/persistence/JsonlSessionPersistence.ts`：40, 54, 67, 72, 89
- `src/session/projection/SessionProjectionDriver.ts`：57, 100, 120, 176, 180, 191, 218, 241
- `src/session/projection/SessionProjectionRegistry.ts`：97
- `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts`：25, 45, 46, 60
- `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts`：48, 51
- `src/session/prompt/PromptSuggestionGenerator.ts`：61
- `src/session/replacement/NodeProjectSessionReplacementPort.ts`：122, 148, 171, 200, 231, 314, 320, 348, 396, 397, 398, 399, 432, 445, 446
- `src/session/resume/resumeAgentSession.ts`：121, 128
- `src/session/search/NodeSessionSearchPort.ts`：133, 156, 201
- `src/session/storage/ProjectSessionStorage.ts`：405, 413
- `src/session/storage/SessionList.ts`：31, 70, 186, 207, 346, 349, 381, 413, 423, 464
- `src/session/storage/SessionLiteReader.ts`：44
- `src/session/title/SessionTitleGenerator.ts`：96, 131, 165
- `src/session/transcript/JsonlTranscriptWriter.ts`：217, 318
- `src/session/transcript/TranscriptChain.ts`：33
- `src/session/transcript/TranscriptReader.ts`：33, 70
- `src/session/worktree/findGitRoot.ts`：65
- `src/session/worktree/resolveCanonicalRoot.ts`：51, 64, 86, 94, 126
- `src/storage/legalDataStorage.ts`：111, 115, 128, 135, 278, 280, 281, 321, 322, 392, 396, 403, 412, 413
- `src/storage/workspaceSnapshot.ts`：126, 139, 142, 260, 262, 263, 264, 348, 350, 353, 354, 370
- `src/task/runtime/BackgroundTaskCompletionEvents.ts`：49, 52
- `src/task/runtime/BackgroundTaskRuntime.ts`：300, 316, 360, 365, 396, 407, 510, 518, 525, 552, 574
- `src/task/storage/BackgroundTaskSnapshotStore.ts`：72, 96, 107, 124
- `src/task/storage/TaskOutputStore.ts`：210, 227, 253, 266
- `src/workflow/runtime/WorkflowRun.ts`：147, 153, 192, 223, 261, 310, 318, 319
- `src/workflow/storage/JsonlWorkflowEventStore.ts`：48, 91, 110
- `src/always-on/runtime/AlwaysOnRuntime.ts`：393
- `src/always-on/runtime/DiscoveryFire.ts`：231, 326, 386, 443, 491, 621, 680, 765, 861, 1015, 1091, 1153, 1162
- `src/always-on/runtime/DiscoveryScheduler.ts`：65, 80, 158
- `src/always-on/runtime/SignalWatcher.ts`：53, 68
- `src/always-on/storage/AlwaysOnEventStore.ts`：18, 28
- `src/always-on/storage/DiscoveryPlanStore.ts`：15, 26, 48
- `src/always-on/storage/DiscoveryStateStore.ts`：31, 40
- `src/always-on/storage/WorkCycleStore.ts`：24, 40, 113, 136, 163, 179
- `src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts`：80
- `src/always-on/web/AlwaysOnRunHistoryService.ts`：132, 141, 373, 379, 415, 504, 548, 563
- `src/always-on/web/DiscoveryPlanContext.ts`：83, 84, 166, 197, 209
- `src/always-on/web/DiscoveryPlanService.ts`：243, 264, 276, 330, 384, 406, 500, 522, 615
- `src/always-on/workspace/GitWorktreeProvider.ts`：25, 27, 77, 90, 100, 104
- `src/always-on/workspace/SnapshotCopyProvider.ts`：36, 85, 91, 106, 112, 129, 139, 151
- `src/always-on/workspace/WorkspaceApply.ts`：207, 214
- `src/always-on/workspace/WorkspaceProviderRegistry.ts`：28
- `src/cron/CronTimezone.ts`：5
- `src/cron/runtime/CronFire.ts`：119, 142, 160, 188, 195, 208
- `src/cron/runtime/CronManager.ts`：107
- `src/cron/runtime/CronProjectStorageProvider.ts`：78, 91, 111, 135, 139
- `src/cron/runtime/CronRuntime.ts`：206, 262, 452, 481, 489, 497
- `src/cron/runtime/CronScheduler.ts`：51, 76, 102
- `src/cron/storage/CronStoreMigration.ts`：112, 138, 150, 167, 300, 307, 312, 406, 410, 431, 436
- `src/cron/storage/CronTaskStore.ts`：87, 100, 117, 133, 145, 154, 161
- `src/agent/session/AgentSessionRuntimeBundle.ts`：303, 314
- `src/agent/session/AgentTurnInbox.ts`：63
- `src/agent/session/ManualCompactionController.ts`：118, 124, 142, 154, 155
- `src/agent/session/createAgentSession.ts`：95, 99, 218, 224, 239, 244, 249
- `src/agent/turn/TurnRunner.ts`：231, 334, 379, 383, 415, 512, 514, 529, 536, 586, 593, 611, 613, 636, 642, 708, 761, 809, 880, 904, 923
- `src/agent/runtime/context/CommitReceipt.ts`：95, 115, 123, 132, 146
- `src/agent/modules/context/durableContextRuntime.ts`：112

### 19:14两项consumer实际交付（取代待签名登记）

E execution与C cleanup来源helper现已实际消费，前述“两项实际签名尚待交付”仅保留历史，不再列当前依赖阻塞。

- `AgentSession.submitInternal`从原submit闭包取sessionId/turnId/runId/operationId及可选idempotencyKey，run与operation同时非空才将顶层execution传到同次SessionStart、Setup、SessionEnd；`TurnRunner`同样传UserPromptSubmit。缺任一必需身份时整个信封缺省，不补观测UUID。保持每submit触发、原payload与start/end/settle顺序。新增`tests/agent/session/A-phase1-hook-identity.spec.ts`验证两次submit精确身份/四Hook顺序、缺身份、start失败后同身份单次SessionEnd。
- `SessionTitleGenerator`调用C实际`isModelCleanupFailure`：原signal已取消或原对象被标记cleanup失败时原对象透传；普通未取消Error/AggregateError继续log/null。新增两项实际native complete未取消cleanup测试：cancel-only及read+cancel双错，gate未放时host close等待，放行后releaseLock、原Error或AggregateError/cause/components进入TurnRunner原聚合。C helper的WeakSet仅支持对象，primitive throw不作此证明。

Hook3+title-drain8+title-generator9本轮独立**20/20通过**。收尾再加ledger2与catch2组合**24/24通过**；这是重叠复验，不累加。没有持久Hook调用/响应owner，父身份传播和外层turn账不能证明逐Hook执行一次或冷恢复可重执；原unknown边界保留。非协作title Promise不结算仍会让close等待，未认证全部自定义provider隐藏资源真实释放；P0-12/18不以这些局部结果宣布整体完成。

### A日志交付与最终复核

原65文件308个catch/Promise.catch已补齐；then拒绝复核新增**12条**，其中最后一条为A已有writer `src/agent/modules/transport/sessionOperationLedger.ts:196 enqueue`。前述“该文件无同等拒绝回调”及319计数由本节取代：**66个既有生产文件320条catch/Promise拒绝业务路径，加helper文件2条防递归catch，共67文件322条**。另规范3处同等错误回调：TurnRunner SessionEnd.onFailure、DiscoveryScheduler watcher.onError、BackgroundTaskRuntime shell.onError。前两者使用安全日志替换原日志；task输出原业务回调保留，另记安全诊断。FileHistory eviction复用原warn sink只输出一次安全记录，sink抛错由helper截获，不影响清理fallback。

12条then拒绝补充清单（收尾当前源码行，后续并发修改可能移动）：

- `src/session/events/SessionRuntime.ts:209`：enqueue失败续接。
- `src/session/filesystem/FileHistoryStore.ts:480`、`:481`：mutex失败后下一任务与尾链吞错。
- `src/session/persistence/JsonlSessionPersistence.ts:103`：append尾链吞错。
- `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:54`：save尾链吞错。
- `src/session/transcript/JsonlTranscriptWriter.ts:326`：write尾链吞错。
- `src/storage/workspaceSnapshot.ts:381`：apply失败清理/原重抛。
- `src/task/runtime/BackgroundTaskRuntime.ts:334`：child rejection结算。
- `src/workflow/storage/JsonlWorkflowEventStore.ts:85`：append尾链吞错。
- `src/always-on/runtime/AlwaysOnRuntime.ts:418`：stop失败结算。
- `src/cron/storage/CronTaskStore.ts:171`：store尾链吞错。
- `src/agent/modules/transport/sessionOperationLedger.ts:196`：ledger尾链吞错，仅原sessionId可用，不造operation。

上述路径均直接调用内部`logCaughtError`，操作名可定位到函数/修改前位置；原会话/运行等ID可用时带入。预期取消/缺文件/明确探测debug或原info，异常fallback与cleanup warn。既有AlwaysOn/Cron省略logger时改用stderr适配，避免默认空logger丢记录；注入logger仍按原接口消费。helper不dump错误message/stack/request，logger失败用fd2固定行，最底层无可用输出通道明确不可递归。日志只提供诊断，不充当提交/确认/恢复事实。

收尾TypeScript AST核对**180个A所属生产文件**：67文件含322条catch/Promise拒绝路径，113文件无此类路径；逐路径检查直接所属body内日志调用，跳过嵌套function/catch，防止用内部日志冒充外层覆盖，结果遗漏0、非内联未知rejection回调0。helper两条按明确防递归处理核对。三条onFailure/onError另作源码核对，不混入catch数量。此为静态准入覆盖，不声称322条均动态执行。

已盘点且直属文件无catch/Promise拒绝的目录：`src/session/catalog`、`src/session`、`src/task`、`src/task/protocol`、`src/workflow`、`src/workflow/protocol`、`src/always-on/config`、`src/always-on/context`、`src/always-on/contracts`、`src/always-on`、`src/always-on/protocol`、`src/cron/config`、`src/cron/protocol`、`src/cron/tool`。这里指目录直属生产文件，不将含子目录catch的父目录笼统宣称无catch。其他混合目录的无catch文件也计入上述113。排除C独占invocationStorage与B独占SteerMailbox；后者then rejection已在前节交B，A不代写、不宣称B已完成。

定向验证分轮记录，不相加：

- 原日志/subscriber/workflow JSONL/task output/cron control/AlwaysOn/title drain组合**26/26通过**。
- helper/default logger修订后日志2+background task9+workflow12 **23/23通过**。
- 收尾Hook/title/ledger/catch组合**24/24通过**。
- 最后新增file-history eviction真实sink测试：日志3+background task9 **12/12通过**，包括sink失败不改变eviction结果、仅一次安全警告；测试输出两条固定fd2替代行是主动注入sink失败的预期结果。
- 收尾file-history/AlwaysOn/host-finalization/logging组合**31/32通过**，唯一失败`tests/session/file-history-durable-event.spec.ts:122 local gateway records file history...`。该fixture先经独立storage持久写metadata、未dispose/close即让Gateway restore同一路径，当前writer.lock被原owner持有，报EEXIST且没有snapshot。源码`:138–141`创建并写原storage、`:144`直接创建Gateway，文件无storage.close/dispose；不是日志断言或eviction失败。未修改fixture或E Gateway接管语义，不将整组合报通过，交协调/原测试owner按新持久writer合同处理。

生产入口strict检查曾exit0；收尾前一轮新增测试入口strict曾exit2，仅C文件`src/model/config/providerCredentialScope.ts:15`未定义providerId，A未跨owner修改。C并发修正落盘后，**最后定向strict ES2022/NodeNext/noEmit exit0**（catch logging、ledger、Hook identity、title drain、title generator五个入口）；旧providerId错误保留历史，不再列当前阻塞。A范围`git diff --check` **exit0**，本轮所需exec全部结束。实际get_goal仍blocked(updatedAt1792393198)，未改状态。A结果仅供协调做全项目剩余目录/路径复核，不代表全项目日志任务完成。未安装、未写共享dist/lock、未提交/推送/部署，保留其他writer的全部dirty工作。

### 协调追加：legacy fixture释放与日志分级修正

本轮协调明确将`tests/session/file-history-durable-event.spec.ts`唯一writer交A，仅修fixture生命周期。改前准确pattern单测独立复现**0/1通过、exit1**：旧metadata owner仍持writer.lock，Gateway restore EEXIST，snapshot断言失败；该初始失败和前述31/32保留历史。

核对真实合同：`createAgentProjectSessionStorage().dispose()`幂等保留同一Promise，先await transcript.close/flush，再finally清理checkpoint/projections/persistenceBinding并await persistence.close；JsonlSessionPersistence.close排空writeTail、等待原lockPromise、核对原token并unlink锁。fixture现在用try/finally包住独立metadata写入，finally明确`await storage.dispose()`，完成后才创建第一Gateway；写失败同样执行释放，释放失败则阻止接管。原snapshot、恢复messageId及rewind文件内容断言全部保留；不手动删锁、不改Gateway/生产恢复合同。修正后该文件3项+日志4项**7/7通过、exit0**，legacy Gateway恢复与rewind均实际成功，无需扩大全套。

协调指出helper按全局code/name自动降级会掩盖异常保存/清理，本轮已修正：`catchLog.ts`的expected只认调用点显式`options.expected === true`；ENOENT/ENOTDIR/ESRCH/ABORT_ERR/ERR_CANCELED、AbortError/TimeoutError不再自动debug。原文“取消、ENOENT等按debug”须按本节的具体路径语义理解，不能视为全局分类规则。

调用点核对与修正：TranscriptReader缺历史、可选checkpoint、文件存在/空backup探测、background snapshot初始缺文件、TaskOutput仅expectedTotalBytes=0的缺spill、workflow读缺run、AlwaysOn/Cron可选索引/历史与迁移源/目标缺文件，在原fallback明确允许时按相应原错误条件传expected；同一catch的其他错误仍warn。git存在探测仅ENOENT/ENOTDIR，普通`.git`目录额外EISDIR；commondir缺文件及process存活ESRCH/EPERM由各自调用点明确判定。canonical backlink/realpath异常及SessionList handle.close不再统一debug。locale、可选clone/reflink和有边界截断含义的预览解析仍由原探测调用点显式expected；原native title已取消且无cleanup来源失败的显式判定保留。保存、锁释放、ledger拒绝、异常cleanup未加全局豁免，原异常对象、return、fallback、重试及清理顺序不变。

最小区分测试：日志文件现4项。显式ENOENT探测debug；相同原ENOENT对象作为异常持久化/cleanup均warn；其他曾全局降级code及TimeoutError/AbortError无显式预期均warn。实际SessionMetadataStore注入ENOENT保持原reject对象并输出warn；实际FileHistory eviction ENOENT输出stderr warn且不额外调用原可选sink，EIO sink抛错仍固定fd2替代并完成清理。最后日志文件独立**4/4通过**。中间将清理测试从EIO扩为ENOENT时错误期待原可选sink也被调用，导致日志/metadata-tail/list组合**31/32**；已修正测试为捕获原stderr路径，其他28项当轮通过，未重复整组合。此次失败属于新断言捕获位置错误，生产ENOENT日志当时已为warn，不删除该记录。

本轮fixture+日志strict入口exit2，仅C所属`src/router/RouterRuntime.ts:274`日志上下文引用未定义sessionId，A不越界修改；不将前轮strict通过当当前全仓类型结论。仍只更新A记录，保留A静态覆盖不等于全项目日志完成的说明，无提交/推送/部署或共享dist/lock改动。

最后对日志测试及本轮显式分级修改的worktree/findGitRoot、resolveCanonicalRoot、SessionList、CronProjectStorageProvider、CronStoreMigration、DiscoveryPlanService、DiscoveryPlanContext、AlwaysOnRunHistoryService入口做定向strict noEmit，**exit0**；该入口集合不代替前述fixture跨Router入口，也未复验或宣称C诊断已解除。最终A scoped diff检查exit0，所有本轮exec均已结束。

### 自主继续授权消费与原A剩余项

已读取`docs/plan/autonomous-continuation.md`及总表最新授权，后续普通兼容选择交协调裁决，不再要求用户逐项批准。实际get_goal仍为原A objective、blocked、updatedAt1792393198；工具没有resume/objective更新接口，保持原状态，不用日志子目标替代原阶段1完成。阶段2–5须先由协调建执行表并锁writer，A本轮不自行扩阶段。

本轮已只读消费E新增开放turn/step、failed generation rollback、duplicate/sequence/cycle准入和replacement故障测试；精确pattern独立复验**8/8通过、exit0**，不重跑整个native文件。原A.md关于这些本地Gateway子范围的“未覆盖”由实际新交付取代；独立进程replacement与TCP cold known/unknown/incomplete属于E.md已落盘证据，本轮未重复运行。其他开放compaction/question/permission/inbox状态、真实provider/隐藏网络资源不据此认证。

独立可推进缺口预登记：只追加A原`tests/agent/modules/A-phase1-ledger.spec.ts`，用实际native JSONL写入语法/顺序合法但operation终态冲突历史，再正式cold restore；核对不发布runtime/checkpoint、原文件保留且owner释放。该验证补A-OPLEDGER冷冲突事实与A持久准入组合，不改公共协议、E sidecar consumer或生产账，也不复制已通过的正常cold重连用例。

该新增测试最终准确pattern **1/1通过、exit0**，一项内三种native JSONL冲突：known→unknown、不同known code、lastAppliedSequence回退。通过原persistence.append构造合法envelope，正常dispose后cold.restore在operation ledger校验处拒绝，runtime.sequence保持0，原transcript/checkpoint bytes不变，cold.dispose后writer锁不存在。首轮**0/1**为新测试错误假设checkpoint应不存在：fixture正常dispose已创建空投影checkpoint；原冲突拒绝实际通过。修正为比较原checkpoint字节，保留首轮记录，未改生产。该测试入口strict noEmit **exit0**（修后仅替换checkpoint断言，无新类型）；本轮不重新运行原两项内存ledger用例。不是完整远端sidecar故障矩阵，也不认证业务副作用已执行/未执行。

### 交协调的具体兼容方案（不再待用户逐项裁决）

1. **恢复型query写入，P0-03/P0-21/P0-30**。现有`readAgentProjectSessionTranscript(storage, options)`会先调用deprecated `storage.recoverTranscriptReplacements?.()`；native新storage无此能力，native read/queryCommitEntries已读原事实，恢复由Gateway启动/显式replacement命令负责。建议保持native纯查询，将deprecated恢复调用限定为显式兼容模式：可选参数`replacementRecovery: "none" | "legacy"`，新caller明确none；旧未传参数暂保持legacy并标记未认证纯查询，避免静默破坏注入storage。显式恢复继续用原replacement Port/原事务/原writer，不增加store或自动repair；后续移除旧默认须走明确兼容迁移。协调需裁决默认兼容期限及唯一公共writer；A可写原storage helper/type和专属测试，E迁移其原query caller。最小验收：native read/query不调用recover、不写文件；legacy旧caller原行为保留；显式none抑制recover；显式命令仍按原锁/transaction结果处理，坏历史原件不动。

2. **Hook跨scope/重启一次性，P0-11/X12**。当前可选execution只提供可信父身份，原protocol实例response cache处理相同请求重送，外层turn账不能判逐handler结果。建议阶段1准确保持“已交身份传播与同实例重送，跨重启未知不自动重执行”的限制，不为通过验收新增Hook registry。若目标必须跨重启查询确认，须由协调先指定原Hook副作用owner及可查询原operation结果；仅有父identity不足以构造多handler键，不能用event/hookName或async invocationId替代。可选扩展应沿原Host Transcript追加由原owner确认的调用/结果事实，不能创建第二业务账；其字段、handler稳定身份、旧缺字段行为及外部副作用确认能力都需E提出精确合同后按唯一writer执行。最小验收必须覆盖同父多个handler、同名handler、丢回复、重启、缺记录unknown以及不重放副作用；本A信封测试不代替这些验证。

3. **title/provider实际drain，P0-12/18**。现有A host await及C native body cancel清理已完成；custom/Google SDK忽略signal或提前reject后隐藏网络仍活，不能由Session推定释放。建议采用按调用Promise结算即资源清理完毕的provider合同，由原C/provider owner逐实现说明支持/不支持；Session继续持有原pending，原project provider.dispose仍归E项目owner。无合作能力时保持close pending/准确证据不足，不用超时race释放writer或强制dispose共享provider。协调可先按已授权配置选一条真实native provider路径补cancel/socket与账事实证据；无可用配置不购买、不部署，也不阻断其他实现。若要求有界强制取消，必须先由C/E给出按调用资源句柄兼容方案，不能复用共享provider.dispose误关其他Session。

4. **A-USAGE-001与M13双端证据，P0-04/17/X05**。A nativeCost live/fallback/checkpoint/cold已同源，E ack/reload cost门禁已交；仍不能把Loop fixture成本当实际provider逐attempt结算。建议协调将最小联合case交C/E已有model runtime/collector与Gateway fixture：同一受控HTTP provider发送两次，保留原attempt/settlement IDs，经原Loop turn与A session projection冷重开对照，已知零/unknown不得混为0，A只核对原usage字段不再次扣账。此受控provider证据与已有真实provider可用环境验证分别报告；无真实配置只标该项证据不足，不延伸重复探针。A不创建新统计store或修改C结算语义。

以上为协调决策输入，不擅改公共参数、持久格式或扩大阶段。可独立的本地跨边8项与native冷冲突补证已实际完成，未因旧goal blocked或普通技术选择停止；全A/阶段1及全项目日志验收仍由协调按原完整范围核对。

### 21:14恢复型query实施前精确writer请求

本节仅核对该边，未改生产或重跑已green测试。已读协调采用的“native纯读、legacy显式兼容、不自动repair”方向；以下位置为本轮实际源码行，锁writer后以符号为准。

**A helper/type现状与最小签名**：唯一实际恢复入口为`src/session/storage/ProjectSessionStorage.ts:252 readAgentProjectSessionTranscript(storage, options: ReadTranscriptOptions = {})`，`:256`先await可选`storage.recoverTranscriptReplacements?.()`，成功后才调用`storage.readTranscript?.(options) ?? readTranscriptFile(storage.transcriptPath, options)`。recover失败直接拒绝且不调用reader；reader原错亦直接拒绝。第二参数当前只有底层`src/session/transcript/TranscriptReader.ts:12 ReadTranscriptOptions`的`maxBytes?: number`。该helper未由`src/session/index.ts`barrel导出，生产caller均直接import原文件。

同文件`:157 AgentProjectSessionStorage`持有deprecated `:208 recoverTranscriptReplacements?: () => Promise<void>`与`:192 readTranscript?: AgentProjectTranscriptReader`；reader类型在`:117`，仍只接受原ReadTranscriptOptions，不应把恢复选项下传给provider。native `createProjectSessionStorage`返回对象`:432–463`没有recover字段；`readTranscript`原验证仍保留。`readAgentProjectSessionPersistence:271`直接selected persistence.load并validate，不经helper、不调用recover；queryCommitEntries也是原load/validate，不在本次修改范围。

建议仅在原storage文件新增本地导出类型与helper第二参数扩展，保持原import与调用形式：

```ts
export type ReadAgentProjectSessionTranscriptOptions = ReadTranscriptOptions & {
  replacementRecovery?: "none" | "legacy";
};

export async function readAgentProjectSessionTranscript(
  storage: AgentProjectSessionStorage,
  options: ReadAgentProjectSessionTranscriptOptions = {},
): Promise<AgentTranscriptReadResult>;
```

实现约束：从options解构出`replacementRecovery = "legacy"`与其余readOptions；只有legacy才await原storage capability；none不调用recover；reader只接收readOptions。省略第二参数、`{}`、仅`{maxBytes}`、显式undefined均继续旧legacy行为，避免静默破坏外部storage；显式none才保证helper不主动调用恢复。native无capability时两种模式本来都不恢复，新仓库caller明确none表达纯读。none不声称能阻止外部自定义reader内部自行写入，provider纯读合同仍须原host负责。无需改ReadTranscriptOptions、AgentProjectTranscriptReader/PathReader、SessionPersistence、ProjectSessionStorageProvider或公共barrel，更不新增持久字段、恢复store/owner。

**全部生产实际call expression：6处，均归E**（已检索src/apps/packages/ui的TS/JS及仓库生产脚本；测试/历史审核脚本不作为生产caller）：

| 文件/实际符号 | 当前调用与生产用途 | 建议显式选择及writer |
| --- | --- | --- |
| `src/web/server/readSessionMessages.ts:81 readWebSessionMessages` | 仅非background且deprecated options.storage存在分支调用；options.storageProvider走readAgentProjectSessionPersistence，不受影响 | E；该storage有原recover capability才显式legacy，否则none；不改background/provider读分支 |
| `src/web/server/readSessionMessages.ts:282 readSubagentWebMessages` | 读取parent transcript；随后child走原readTranscriptAtPath/selected child persistence，不是第二个helper调用 | E；同上，child路径不新增recover |
| `src/cli/createLocalGateway.ts:1193 gateway.exportSessionTranscript` | registry.createPersistentSessionStorage后省略options读取portable export | E；先命名原storage，再按其原capability显式legacy/none，不按文件名或externalTranscriptStore猜来源 |
| `src/cli/createLocalGateway.ts:1636 readNativeArchiveTranscript` | manifest `:1210`、entries `:1231`共用此helper调用，不能算成两个独立call | E；同上，仅原nativeArchive读边 |
| `src/cli/ProjectRuntimeRegistry.ts:669 writeRecoveredUserDialogAnswer` | 显式恢复答复命令读原history，再restoreState并追加原durable message/result；不是纯query | E；读取子步骤按原storage capability显式legacy/none；既有命令写行为不因read模式获新授权或改变，此轮不扩其提交/恢复语义 |
| `src/cli/ProjectRuntimeRegistry.ts:1107 rewindFilesForSdk` | 读原snapshot；dryRun只计算，非dryRun走既有file rewind写操作 | E；仅history读子步骤按原capability显式legacy/none，不把整个rewind命令称纯读 |

六处当前全部省略第二参数，实际均隐式legacy。建议每处明确传`{ replacementRecovery: storage.recoverTranscriptReplacements ? "legacy" : "none" }`，保留既有外部host能力的行为；native创建器无该字段，所以明确none。这里判断的是原可调用capability，不能用`externalTranscriptStore`作为所有外部store必有恢复的推断。E可在自己的已有局部函数中消除重复，但不新建公共mode registry/helper。若协调要求仓库所有query强制none，则会改变现有AsyncStore读前恢复合同，需另外指定显式恢复命令调用点；本最小兼容方案不暗改该合同。

**唯一capability生产适配点，归E**：`src/gateway/storage/AsyncTranscriptStorageAdapter.ts:79 GatewayAsyncTranscriptStore.recoverReplacements?(key)`现有注释明确“runs before Gateway transcript reads”；`:203–208 createGatewayAsyncTranscriptStorageAdapter.createStorage`仅在host提供recoverReplacements时把它映射为storage.recoverTranscriptReplacements，转发原key并原await。adapter同时保留原read与readTranscriptAtPath，不生成新恢复身份。建议仅将原store/capability注释收窄为legacy显式兼容读取触发，保留签名与映射不变；native `src/gateway/storage/NativeSessionStorageAdapter.ts:60 createGatewayNativeSessionStorage`只选原adapter或native creator，不需要修改。

**间接consumer与排除项**：E `GatewaySessionHistoryBundle.ts:123/137`调用上述两个Web reader，`:270 resolveStorage`只在已注入resolver时提供storage；无resolver走selected provider纯读。`createLocalGateway.ts:914`仅接入resolver；`ProjectRuntimeRegistry.ts:526 createPersistentSessionStorage`经`createGatewayNativeSessionStorage(..., this.options.nativeSessionStorage)`选原storage。上述间接点无需新参数或改公共Gateway协议。A `src/session/resume/resumeAgentSession.ts:14`只有未使用helper import，实际`:72 storage.restore()`，不是第7个调用；可在A边单独删该unused import，但不是本方案必需。`src/gateway/index.ts:8`仅导出adapter。仓库历史审核reproduce/process脚本及SDK tests有旧helper/recover用例，保留历史，不修改以制造新验收。

**精确writer请求**：A仅写`src/session/storage/ProjectSessionStorage.ts`上述局部type/helper及新增`tests/session/A-phase1-query-recovery-compat.spec.ts`；可选清理A resume unused import，无功能变化。E仅写`src/web/server/readSessionMessages.ts`两处、`src/cli/createLocalGateway.ts`两处、`src/cli/ProjectRuntimeRegistry.ts`两处、`src/gateway/storage/AsyncTranscriptStorageAdapter.ts`原注释，测试新增`tests/gateway/E-phase1-query-recovery-compat.spec.ts`跟随E caller。无需分配共同文件给两组，也无需改session index、reader type、provider/public wire/持久格式。实施顺序为协调锁定→A交可消费签名→E接六点，A不抢写E文件。

**最小验证条件**：A adapter-style fake storage验证省略/空/仅maxBytes仍先recover再read、recover失败原对象且reader不调用、none不recover、legacy调用一次、reader只收到原maxBytes而非恢复字段、read失败原对象、native none不创建/改写原replacement artifacts。E用同一个原host recover spy覆盖六处caller的native none与已提供capability的legacy分支，保持原query结果/显式命令写行为；可通过caller局部模式断言和最小入口测试分担，不能用一处Web reader测试冒称六处都覆盖。无需重跑全套或本轮已green8项/ledger。以上为实施前方案和writer请求，尚未落代码，不把提案称已完成迁移。

### 21:44恢复读取兼容实际交付：供E消费

已消费总表21:44批准，仅修改A唯一writer `src/session/storage/ProjectSessionStorage.ts`局部type/helper及新增`tests/session/A-phase1-query-recovery-compat.spec.ts`，不改E六处caller、reader公共type/barrel/持久格式。实际get_goal仍原objective blocked(updatedAt1792393198)，未resume/create/complete；旧状态不阻断该有界实施。

实际可用导出位于原文件：`ReadAgentProjectSessionTranscriptOptions = ReadTranscriptOptions & { replacementRecovery?: "none" | "legacy" }`；`readAgentProjectSessionTranscript(storage, options: ReadAgentProjectSessionTranscriptOptions = {})`原函数名/import路径保持。函数解构`replacementRecovery = "legacy"`与readOptions，legacy才await原可选recover，随后仅将readOptions送入原storage.readTranscript或原文件reader。none不触发recover；旧省略/undefined/空对象/仅maxBytes保持legacy。无新恢复owner/store、无隐式repair策略，外部自定义reader内部纯读仍不被此字段认证。

专属源码测试实际**7/7通过、exit0**：旧四种参数形式每种均gate原recover，确认未完成前reader不执行；显式none恢复次数0、显式legacy恰一次；两模式reader只收到原maxBytes，不收到replacementRecovery；recover失败原对象且reader0次，none下reader失败原对象；真实native storage持久metadata并正式释放owner后，预置坏journal/backup，none读出原记录，目录/所有原文件bytes不变、runtime.sequence仍0且不创建writer锁。新测试入口strict ES2022/NodeNext/noEmit **exit0**；仅本文件测试，无已green8项/ledger或全套重跑。

E现在可按前节六点直接显式传入`{ replacementRecovery: storage.recoverTranscriptReplacements ? "legacy" : "none" }`并补自己caller验证及AsyncStore原注释。本轮交付仅helper兼容能力，不宣称E caller迁移已完成或整个P0-03/21通过；原完整阶段/日志边界与历史失败记录保留。无提交推送部署/共享dist/依赖修改，所有本轮exec已退出。

### 22:14派工续交：冷settlement可实施持久兼容方案

本节为原Transcript/SessionEventStore owner的具体方案，**尚未修改或批准生产持久格式**。已核对C.md的五字段identity、prepared形态不变的settleInvocation、可选冷query及record/query Port；采用原Session事实作为唯一持久来源。实际get_goal仍原A objective、blocked(updatedAt1792393198)，未resume/complete/recreate。本次只写A.md，不写总表/C/E记录。

**建议entry字段，待协调锁定后实施**：在`src/session/transcript/TranscriptEntry.ts`原type union及AgentTranscriptEntry union增加一种事实，沿用原base envelope，不嵌第二份session/turn或第二种账结构：

```ts
type AgentModelInvocationSettledTranscriptEntry = AgentTranscriptEntryBase & {
  type: "model_invocation_settled";
  schemaVersion: 1;
  runId: string;
  operationId: string;
  invocationId: string;
  accounting: ModelInvocationAccounting;
};
```

`sessionId/turnId/sequence/createdAt/entryId/parentEntryId`仍由原writer/runtime生成；前两项与runId/operationId/invocationId共同构成C的完整identity。accounting直接使用原`src/model/protocol/accounting.ts`结构，accounting.invocationId必须等于顶层invocationId。没有单独settledAt、prepared对象、signal、回调、请求正文、raw sink路径、stats key或第二个终态字段。settled表示本次调用的账事实已封闭，不等于成功、完整或已知费用：failed/cancelled attempt、unknown usage/cost、knownCostUsd已知小计及缺省completeness的原语义全部保留，零attempt亦可合法表达零发送；不能填零来补未知。

**写入与并发幂等**：C原accounting wrapper实际return/drain后得到最终本地accounting，再await注入的SettlementPort.record；原snapshots仍可保留本地结果，record失败须作为原finalization错误保留，不得把本地已知结果当持久确认、另发业务调用或以stats/raw日志补账。A在原`AgentSessionEventRecorder`上提供该Port适配，使用同一transcript.recordSessionEvent写新draft；该record方法内部串行同一owner的record/query后再写，SessionRuntime原commit队列仍是最终提交边界。完整identity使用结构化五元组键，不拼接有歧义的分隔符。完全相同JSON语义的accounting重送直接成功且零追加，不同accounting拒绝；比较忽略对象key顺序/JSON省略undefined，数组顺序保留，不按费用相等判相同。恢复日志里出现相同identity的同内容重复entry可以接受并只投影一次，异内容冲突必须拒绝。这样重复record及append已落盘但回复丢失都有明确处理，不依赖prepared WeakMap寿命。

不能仅凭AgentTranscriptWriter.recordSessionEvent的`void | Promise<void>`或可选close推断外部host持久确认。native通过原JsonlTranscriptWriter.writeTail→SessionRuntime.commit→`attachSessionPersistence`的propagate subscriber→原persistence.append完成，按原backend确认合同报告，不额外宣称fsync/断电保证。subscriber失败后原runtime.unconfirmedWrite仍封锁追加；record不自动clear/restore/repair。若此前写入已落盘，独立纯query可确认原事实，后续写入仍等待原owner显式restore完成。in-memory port只认证当前实例，缺持久能力的外部writer不得宣称cold支持。

**准确query能力及恢复路径**：建议在原`AgentTranscriptWriter`增加可选`queryInvocationAccounting(identity: ModelInvocationIdentity): Promise<{ state: "settled"; accounting: ModelInvocationAccounting } | { state: "unknown" }>`，与E拟定的ModelInvokerPort同形；existing queryCommitEntries仅查runtimeCommit.operationId，既不保证run/turn/invocation相等，也不是本方案的替代。SessionEventStore已有read，无需另造公共store API或第二持久文件。Jsonl/InMemory writer实现该可选能力；native ProjectSessionStorage按现有queryCommitEntries模式覆盖为events.flush→原persistence.load→validateSessionHistory→完整identity查找，确保查到的是原backend事实。standalone Jsonl writer则await原writeTail后eventStore.read，再对完整history执行同一envelope/domain校验及error diagnostics门禁；不能只依赖当前JsonlSessionEventStore.includeRestoredEntries的envelope检查。query返回克隆，不发布runtime/projection、不acquire writer、不调用replacement recover、不更改原文件。缺能力或完整合法历史确无该identity才unknown；读取失败、截断/error diagnostics、格式不支持、非法payload或冲突必须reject，不能吞成unknown/已结算。身份非法或与绑定session不符也拒绝，合法但仅run/turn/operation不同则不命中。任何unknown都不授权重执行。

原native restore顺序已是flush/acquire原writer→load→validateSessionHistory→operation ledger校验→checkpoint.load→projections.hydrate→events.restore。将新事实payload及冲突校验放入`SessionDomainValidation.validateSessionDomainEvent/Log`，由原SessionRuntime.commit在publish前验证、restore在发布前全量验证，native read/query/显式replacement现有validateSessionDomainLog亦自动消费；无需复制一套恢复registry。建议domain state增加可重建的settlement索引，在cloneState复制，作为原log的校验投影而非新持久权威。该分支须放在现有isDomainEntry/active-step门禁之前，独立验证完整identity，不要求model_request/open step或未关闭turn：manual辅助调用没有主step，取消后的drain也可能晚到。它只记录最终账，不重新打开turn、不充当compaction完成或operation ledger terminal，旧历史缺turn_started不补造。若协调要求所有账必须早于turn_result，需由C/B/E先给跨取消路径顺序合同，不能靠复用主step事件隐式强加。

字段校验建议精确为：schemaVersion恰为1；五个identity字段非空字符串；accounting为对象且invocation一致；coverage/attempt status/usageSource属于原union；attempts为数组，同invocation内attemptId非空且唯一，provider/model/costSource非空；已出现的usage各已知数值、costUsd及knownCostUsd均finite且非负，不截断/取整provider token；可选completeness三count均为非负safe integer。knownCostUsd须等于按attempt原顺序汇总已出现costUsd的小计，未知项不补值；completeness缺省保留unknown，不从usage字段推导完整性或凭legacyUnknownCount猜历史。payload先在JSON转换前校验，防NaN/Infinity被JSON materialize改为null；转换后及restore同样校验。未知schemaVersion拒绝，不当旧记录忽略。结构/冲突拒绝发生在持久写或runtime/checkpoint发布之前，原件保留，不自动修复。校验状态和query使用同一helper，避免只验证新写而放过cold污染。

**旧reader与历史保留边界**：当前TranscriptReader.isTranscriptEntry只核字符串type/sessionId/turnId、number sequence/string createdAt，会接收新type；当前domain只列举已知类型、conversation/turn-summary/Web投影的default忽略额外事实。因此现有宽松reader可继续读取原对话，不能声称它能验证或消费新账；新实现必须走上述domain门禁。现有turn_result/summary usage投影不从settlement再加费用，防双计，stats/raw sink仍无恢复权威。外部strict enum reader/旧peer未验证，不能承诺向后写入兼容；建议先交可选Port/query，只有host显式选用已支持新entry的原backend及reader时接入record，legacy缺能力不冒称cold支持，不做双写或type伪装。旧历史无entry返回unknown；旧checkpoint无索引时从完整原log重建，不以checkpoint缺字段当零或覆盖log。

native `recordCompactionReplacement`实际只追加control_boundary.snapshot，不物理删log；因此原settlement及原entryId自然保留，conversation投影从compact boundary开始不影响全历史query。`NodeProjectSessionReplacementPort`接受完整replacementEntries并校验，但当前不保证保留settlement；若批准写新entry，原replacement owner还须在同session显式替换时确认原settlement事实完整保留且同identity内容不变，否则拒绝该替换，不悄悄从backup重补或重造sequence/entryId。Gateway portable archive恢复只导入messages到无既有transcript的session，缺账应unknown，不能声称导入了原结算。外部replaceTranscript backend须同样声明保留合同，未声明不认证cold跨replacement能力。

**批准后准确writer清单（本轮只是请求）**：

| writer | 原文件/符号与最小变化 |
| --- | --- |
| A | `src/session/transcript/TranscriptEntry.ts`新增entry/type union；`TranscriptWriter.ts`新增可选query；`JsonlTranscriptWriter.ts`/`InMemoryTranscriptWriter.ts`实现原owner查询 |
| A | `src/session/events/SessionDomainValidation.ts`新增payload/identity/同键冲突校验及可重建索引；`SessionRuntime.ts`在原materialize前验证新payload、沿原commit/restore门禁；不改SessionEventStore公共read/append形态 |
| A | `src/session/storage/ProjectSessionStorage.ts`native持久query覆盖；`src/agent/session/AgentSessionEventRecorder.ts`原record/query Port适配；`AgentSessionRuntimeBundle.ts`注入同一原owner能力。新增A专属`tests/session/A-phase1-model-settlement.spec.ts`，不改已有他组测试 |
| 原replacement owner待协调锁定 | `src/session/replacement/NodeProjectSessionReplacementPort.ts`保留原settlement校验；外部兼容backend映射归E，不跨owner抢写 |
| E | 原`src/agent/modules/protocol.ts`/`src/model/protocol/accounting.ts`公共identity/query/SettlementPort及`sidecarDefaultModuleDispatcher.ts`query路由与未知能力；不传prepared或host对象，冷查不触发stream |
| C | 原`accountingModelInvokerPort.ts`可选注入/最终record及原query代理；`hostModelInvokerPort.ts`整文件仍C，E提供公共签名后由C消费；`routerModelInvokerAdapter.ts`按既有wrapper构造消费。`durableModelInvokerPort.ts`如需透传新query，请协调先锁唯一writer，不能在A/C间分段并发 |

最小实施验收：完整五字段命中/各字段不命中；零费用与未知费用区分；缺记录/缺query unknown且send=0；同内容record并发/重送零重复、异内容拒绝；原JSONL写→正式释放→cold query同账；写已持久后丢回复经纯query确认、未持久失败仍unknown；非法schema/数值/attempt重复/终态冲突cold拒绝且runtime/checkpoint/原件不动；compact snapshot后仍可查询；显式replacement丢账拒绝；旧宽松reader对话不变、缺能力不报cold。以上均未运行新测试，不能把方案当恢复验收。

### P0-18 A原context来源登记与实际签名核对

E已落盘的准确公共字段是`src/context/compaction/CompactionPort.ts:CompactionAutoCompactInput.execution?: ModelExecutionContext`，不是前述拟名modelExecutionContext；它是local-only，CompactionBudgetProjection未加入signal/回调/host对象。C adapter已实际落盘，签名为`createCompactionModelInvokerAdapter(resolveModelPort, onAccounting)`及返回stream第三参context；每次实际stream选择一次port，要求session/turn/run/operation与settle能力，full/emergency由各次stream生成独立child invocation。B Engine/Orchestrator/policy与E两CLI bundle仍由原writer消费，A不抢写。

| A接入点 | 当前原来源、可消费方式及尚缺的准确边 |
| --- | --- |
| `durableContextRuntime.tryAutoCompact` | sessionId/turnId来自原input；operationId由同Session recorder.nextCompactionOperationId产生并已await recordCompactionStarted。后续A可复制input.execution，校验session/turn一致，保留原runId/deadline/idempotency/metadata/sink并将operationId绑定为这个已记录compaction父操作，再传delegate；不得用Engine.compactionId、字符串compact或父Loop模型operation冒充它。input缺execution不补造run；原legacy context行为保留，新C adapter会拒绝缺身份。这个context仅在原started成功后交delegate，现有unknown/取消/延迟completion语义保留 |
| `ManualCompactionController`→`AgentSession.compact`→`AgentHandle.compact` | 当前仅abortSignal/turnId，controller.startTurn记录原maintenance turn；AgentHandle的runMaintenance只有owned signal，没有runId/deadline。不能从turnId推断runId。实际Gateway原来源为`GatewayManualCompactionCoordinator.execute(input.runId, input.timeoutMs)`，当前仅将runId放入turnId而丢掉独立execution；原router/handle/session整链未转发该信封 |
| `AgentSessionRuntimeBundle.compose` | Context在selectedModelPort前创建；原模型选择externalPorts.model→dependencies.ports.model→createRouterModelInvokerPort，后有绑定method的modelPort再包durableModelPort。C resolver应晚绑定这次选择后的原结算port，并逐次只解析一次；辅助summary不能直接用当前durableModelPort.stream，它会recordModelRequest/stream_event并占用主step，manual没有step且自动summary可与主request冲突。未来冷settlement wrapper须在主step记录wrapper之前，让主/辅助共用原accounting owner，不复制provider或账 |

**需协调的最小manual兼容选项**：建议把可选`execution?: Pick<ModelExecutionContext, "runId" | "operationId" | "idempotencyKey" | "operationDeadline">`沿原Gateway router compact选项→AgentCompactOptions→AgentSession.compact→ManualCompactionRequest显式转发；本地sessionId/turnId从原owner补齐，signal为原maintenanceSignal与callerSignal合并。Gateway已知input.runId必须显式放入execution.runId，timeout如需绝对deadline须在原command owner接纳时只计算一次并连同同一取消scope下传。compaction父operation仍由A已记录bracket赋值；不新建维护run、不以turnId/runId互转补缺失。需E唯一写`src/gateway/client/GatewayManualCompactionCoordinator.ts`和`src/gateway/SessionRouter.ts`的原compact option，再由A唯一写`src/agent/scope/AgentHandle.ts`、`src/agent/session/AgentSession.ts`/`ManualCompactionController.ts`/`AgentSessionRuntimeBundle.ts`/`src/agent/modules/context/durableContextRuntime.ts`消费。无execution的旧API保持可调用，但使用新adapter且确需模型摘要时明确拒绝，不认证旧路径身份。该额外转发与deadline形状尚请协调锁定，当前未改Gateway或A生产签名。

**装配及原accounting consumer缺口**：当前E SessionContextRuntimeBundle只注入`Pick<RouterRuntime, "stream">`并用turnId="compact"，没有ModelInvokerPort resolver/onAccounting；A AgentRuntimeDependencies与原Context也没有可供A绑定的现成setter/factory。A不会给已创建共享Context临时挂属性或换用裸router绕过selectedModelPort。建议E在原两CLI bundle明确提供session级late resolver绑定入口，A在selectedModelPort完成后绑定一次，子Session重新绑定自己的owner；E/C给出准确形状后A才消费，不能仅有C resolver参数就称实际装配贯通。

此外已核对当前summaryUsage仍由CompactionEngine返回并经manual turn_result等原路径消费，A/E bundle没有一个现成的`(ModelInvocationAccounting, ModelExecutionContext)`consumer。C adapter要求await该consumer，不能用no-op或写stats冒充持久结算。本节上面的SettlementPort.record是建议的未来原Transcript consumer，尚未获准格式；协调须明确本次最小接入采用的原accounting consumer及缺能力行为。A可继续按批准的原context转发，但不把类型字段落盘、adapter文件存在或usage返回当summary已完成accounting闭环。本轮仅完成方案与来源登记，未因公共签名已落盘就自行扩大至这些尚未明确的装配/持久写入。

实施细化：native新query不能照抄现有queryCommitEntries覆盖而漏掉JsonlTranscriptWriter.writeTail中尚未进入events队列的写入。应保留writer提供的先排空writeTail边界，再经原backend load/validate的可注入读函数；同owner SettlementPort的record/query串行亦须经过这一边界。只await events.flush不足以认证刚接纳但尚未入events的writer请求已完成。该内部读函数/排空能力仍在A原JsonlTranscriptWriter及ProjectSessionStorage两文件内，不引入公共恢复命令或第二队列owner。

本次仅文档变更，无生产实现/测试运行。普通scoped git diff --check exit0；A.md当前在未跟踪docs/plan目录中，因此另用`git diff --no-index --check -- /dev/null docs/plan/phase-1/A.md`核查完整文件，无空白错误输出（exit1表示与/dev/null存在内容差异，不是测试失败）。所有本轮exec均已退出；无安装、共享dist/lock、提交推送部署或跨聊消息，保留其他writer工作。

### 22:44续交：selectedModelPort单次晚绑定合同

本节只解决P0-18的A/E装配互等；冷settlement、`model_invocation_settled`格式和`summaryUsage`持久化仍按上节独立处理。本轮没有修改生产代码或共享Context对象。核对当前源码的关键事实：`AgentSessionRuntimeBundle.compose`在`:188`先选`externalPorts.model ?? dependencies.ports.model ?? createRouterModelInvokerPort(...)`，`:197–207`构造只绑定`settleInvocation/prepare/stream/validateSelection`的`modelPort`，`:231`才包`createDurableModelInvokerPort(modelPort,eventRecorder)`。因此A应把`:197`的`modelPort`作为唯一辅助入口，绝不能把`:231`的`durableModelPort`传给Context；后者会记录`model_request/model_stream_event`，需要主step语义，manual summary没有该step。

**A拥有的公共合同**：新增A-owned `src/agent/session/SessionCompactionModelBinding.ts`，只放类型和一个短生命周期cell工厂，不放模型路由或持久账。`SessionCompactionAccountingConsumer`采用`src/agent/modules/protocol.ts`中同形的非wire回调类型，避免protocol反向依赖session；建议精确形状如下（`ModelInvokerPort`和`ModelExecutionContext`沿现有protocol import）：

```ts
export type SessionCompactionAccountingConsumer = (
  accounting: ModelInvocationAccounting,
  context: ModelExecutionContext,
) => void | Promise<void>;

export type SessionCompactionModelBinding = Readonly<{
  /** Throws COMPACTION_MODEL_NOT_BOUND/COMPACTION_MODEL_DISPOSED when unavailable. */
  resolveModelPort(): ModelInvokerPort;
  /** Required real consumer; it must not be an empty compatibility callback. */
  consumeAccounting: SessionCompactionAccountingConsumer;
  /** Single assignment for this exact session runtime. */
  bind(input: {
    modelPort: ModelInvokerPort;
    consumeAccounting: SessionCompactionAccountingConsumer;
  }): void;
  /** Blocks new resolves, then is called only after the session Context/loop drains. */
  dispose(): void;
}>;
```

The cell is intentionally separate from the Context object. It is created before Context composition, passed by reference to the Context factory, and bound exactly once after A has selected and method-bound the final port. `bind` rejects a second call, rejects after `dispose`, and never swaps an in-flight port; `resolveModelPort` returns the same bound port for the complete C adapter call. A child/subagent receives a newly created cell and its own selected port/consumer; it never reuses the parent cell. A missing bind or missing consumer is a hard `COMPACTION_MODEL_NOT_BOUND`/`COMPACTION_ACCOUNTING_CONSUMER_REQUIRED` error before `prepare`, never a no-op or fallback router.

**Where the consumer comes from**: the current concrete `AgentLoop` consumer is `afterModel/afterInvocation` in `AgentLoop.ts`/`LoopPluginRuntime.ts`; it is tied to the ordinary main step and must not be called for an auxiliary summary. The selected port's Router path already delivers each attempt to the existing M13 per-attempt observer during `RouterRuntime.execute`; that delivery is not a second aggregate callback and must not be replayed from `onAccounting`. To remove the remaining ambiguity without a layer-inverting import, add the optional non-wire `consumeAccounting?: (accounting: ModelInvocationAccounting, context: ModelExecutionContext) => void | Promise<void>` capability to the public `src/agent/modules/protocol.ts` contract; `SessionCompactionModelBinding.ts` uses the same structural callback type. C's router/host model adapters must expose the real callback there; A copies the bound method into its plain `modelPort` and never copies it into `durableModelPort`. The callback publishes the C-owned auxiliary-invocation completion/observation with invocation identity and child kind, but must not call the main-step recorder, increment stats a second time, or write the proposed cold Transcript entry. There is no existing callback with this exact auxiliary scope in the current checkout; until C supplies this capability, E must leave summary unavailable and the binding must reject. This is the precise missing writer, not permission to install a no-op.

**A binding point and order**: `src/agent/session/AgentSessionRuntimeBundle.ts` remains the only A production writer for binding. After `selectedModelPort` and the plain `modelPort` are created, A executes exactly once:

```ts
compactionBinding?.bind({
  modelPort,
  consumeAccounting: modelPort.consumeAccounting,
});
```

The `modelPort` passed here must expose the original `prepare`, `stream`, `settleInvocation`, and `consumeAccounting` implementation, including C's existing accounting wrapper, while containing no `AgentSessionEventRecorder` calls. A then constructs the normal `durableModelPort` for the main AgentLoop exactly as today and deliberately omits `consumeAccounting` from that wrapper. A must not bind before the final external/dependency/router selection, must not re-resolve per token/event, and must not bind the durable wrapper. If the selected port has no settlement method, C's adapter will reject before `prepare`; if the real consumer is absent, A rejects the summary binding (or marks summary unavailable if that is the agreed legacy policy), never silently degrades.

**Dependency and Context factory propagation**: add only `compactionModelBinding?: SessionCompactionModelBinding` to `src/agent/runtime/AgentRuntimeDependencies.ts` as a session-scoped field; the callback source is the selected port's non-wire `consumeAccounting`, not a second dependency callback. The field is not serialized and is not placed in `CompactionBudgetProjection` or sidecar payloads. `src/agent/session/createAgentSession.ts` needs no new public constructor argument if the capability travels in `dependencies`; it is retained through runtime reload and replaced with the new session cell on child composition. `AgentSessionRuntimeBundle` reads the capability only at its selected-port point and owns no global registry. E's factory can therefore construct the adapter before A's bind: `resolveModelPort()` and `consumeAccounting` remain guarded cell closures until the exact selected port is bound.

**E's exact factory contract**: E remains the only writer of `src/cli/SessionContextRuntimeBundle.ts` and `src/cli/ProjectSessionRuntimeBundle.ts`. Add a required per-session `compactionModelBinding: SessionCompactionModelBinding` to `SessionContextRuntimeBundleOptions`; add the same capability to each `ProjectSessionRuntimeBundle.extendDependencies` result so the very same cell reaches A. The Context factory constructs C's adapter once per Context generation:

```ts
const compactionModel = createCompactionModelInvokerAdapter(
  binding.resolveModelPort,
  binding.consumeAccounting,
);
```

That adapter is supplied to the summary model path used by `CompactionEngine`/`CompactionOrchestrator`; the existing direct `router.stream(... turnId: "compact")` path is deleted from the session bundle. `CompactionAutoCompactInput.execution` is passed unchanged into `summary.run(..., execution)` and then into the adapter's third `stream` argument. Full and emergency calls share the recorded parent operation but each adapter invocation gets its own child invocation. Deterministic micro/snip/recovery stages do not resolve the model port.

If `ProjectSessionRuntime.runtime.compaction` is supplied, E must create a per-session wrapper/factory that consumes this binding; it must not mutate or share a project-level `CompactionPort` whose summary still closes over `RouterRuntime.stream`. A plain shared object without a session factory is incompatible with this contract and must fail at composition rather than route around the binding. The factory's `dispose` runs after active Context/adapter calls drain and before the session cell is disposed.

**Lifecycle and reload**: the order is (1) E creates one cell, (2) E passes it to `SessionContextRuntimeBundle` and returns it in extension dependencies, (3) A selects the final port and binds once, (4) AgentLoop and Context use the same bound cell for the session lifetime, (5) session shutdown first prevents new compaction and drains Context/loop resources, then disposes the per-session compaction provider and cell. A runtime reload creates a new cell and new Context; it never rebinds a disposed cell. A `resolveModelPort` call after disposal fails synchronously, so a late summary cannot silently use a retired Router/provider generation.

**Writer list for immediate locking**:

| owner | files | exact responsibility |
| --- | --- | --- |
| A | new `src/agent/session/SessionCompactionModelBinding.ts`; `src/agent/session/AgentSessionRuntimeBundle.ts`; `src/agent/runtime/AgentRuntimeDependencies.ts` | Cell/type, single bind at the existing selected-port point, session/child lifecycle, non-wire dependency field; do not touch Context object or durable model recorder semantics |
| E | `src/cli/SessionContextRuntimeBundle.ts`; `src/cli/ProjectSessionRuntimeBundle.ts` | Create one cell per session/child, pass it into Context construction, construct C adapter for the summary model, remove the `turnId: "compact"` direct Router path, and dispose in the existing resource order |
| C | existing `src/agent/modules/llm/compactionModelInvokerAdapter.ts` consumer integration and the selected model-runtime owner that supplies `SessionCompactionAccountingConsumer` | Provide the real auxiliary accounting consumer and its required error/identity behavior; preserve existing per-attempt M13 delivery and do not double-observe stats or write cold settlement |
| B | `src/context/compaction/CompactionEngine.ts`; `src/context/compaction/CompactionOrchestrator.ts` if not already locked | Forward `execution`/context through full and emergency summary calls and the model stream; do not alter compaction policy or create a second operation |

Minimum acceptance is: binding is called once per session and once per child; no Context mutation or second Router; main `model_request/model_stream_event` recorder receives no summary entries; selected external/model port is observed in `prepare→stream→drain→settle`; consumer is awaited and its error is preserved; missing binding/settle/consumer sends zero requests; full and emergency have distinct child invocation IDs under the same parent operation; reload/dispose rejects late use. This proposal does not claim that the consumer or CLI wiring is implemented, and it does not promote `summaryUsage`, stats, or raw invocation logs into cold settlement authority.

### 23:14实际交付：session compaction binding cell

已按总表批准实施A侧独立边，实际修改：新增`src/agent/session/SessionCompactionModelBinding.ts`；在`src/agent/runtime/AgentRuntimeDependencies.ts`增加非wire的可选`compactionModelBinding`；在`src/agent/session/AgentSessionRuntimeBundle.ts`的selected model选择点单次绑定。普通旧Session不提供该依赖时仍创建自己的cell并正常构造；cell只在C adapter首次`resolveModelPort()`时检查consumer，因此缺consumer不会破坏普通Session创建，但summary首次执行会在prepare前抛`COMPACTION_ACCOUNTING_CONSUMER_REQUIRED`并零发送。

实际绑定顺序：`externalPorts.model ?? dependencies.ports.model ?? createRouterModelInvokerPort`选定后，A建立仅绑定method的plain `modelPort`，保留原`prepare/stream/settleInvocation`及可选`consumeAccounting`；随后`compactionModelBinding.bind({ modelPort, consumeAccounting: modelPort.consumeAccounting })`恰一次；主Loop仍收到`createDurableModelInvokerPort(modelPort,eventRecorder)`，但该wrapper显式不暴露`consumeAccounting`，所以不会将主step recorder用于summary。cell拒绝重复bind，dispose后拒绝resolve/consumer/bind；runtime rollback/dispose会释放cell。依赖只在本地session对象传播，不进sidecar/wire/Context共享对象；子session需由其独立bundle创建独立cell。

新增`tests/agent/session/A-phase1-compaction-binding.spec.ts` **3/3通过，exit0**：缺consumer在resolve/consume处拒绝、单次绑定与dispose门禁、consumer等待及selected plain port身份保持、主step durable wrapper无辅助consumer。`git diff --check`通过。定向TypeScript noEmit命令仍被仓库既有全局类型错误阻断（主要为AgentLoop/LoopPluginRuntime等union诊断），未发现本次cell新增字段的独立诊断；本轮未改E两CLI bundle或C adapter，等待E直接消费该实际合同。冷settlement方案和summaryUsage权威边界不变。

### 2026-10-20 误目录操作报告与停止边界

本轮开始时错误使用了 `/Users/a1/Desktop/claw/openbmb/PilotDeck`，而授权的 A 工作目录是 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。本轮通过工具 patch 在错误 Desktop checkout 新增或修改了以下绝对路径；这些改动归本轮误操作，不归当前正确 worktree 的 A 交付，也未复制到正确 worktree：

1. `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/agent/session/SessionCompactionModelBinding.ts`（新增）
2. `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/model/protocol/accounting.ts`（新增）
3. `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/agent/modules/protocol.ts`
4. `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/agent/runtime/AgentRuntimeDependencies.ts`
5. `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/agent/session/AgentSessionRuntimeBundle.ts`
6. `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/agent/modules/llm/durableModelInvokerPort.ts`
7. `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/agent/sub/SubagentRuntimeComposition.ts`
8. `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/cli/SessionContextRuntimeBundle.ts`
9. `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/cli/ProjectSessionRuntimeBundle.ts`
10. `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/cli/ProjectSessionFactory.ts`

已停止错误目录的后续实现、测试和 patch。没有 reset、clean、回滚、提交、推送或部署，也没有把其他 writer 的 dirty 修改归入本轮。由于用户明确要求保留错误 checkout 的既有 dirty 状态，本报告只记录归属，不在错误目录执行破坏性清理。后续只在本正确 worktree 工作；child 公共签名未锁定前只提交方案，不再跨 E CLI 或 protocol owner 实现。C 已交付真实 consumer，A 侧后续仅按已批准边界在默认 `createRouterModelInvokerPort` 路径接入 `createAuxiliaryAccountingConsumer(() => RuntimeObservation.current())`，不为外部 model port 伪造 consumer。

### 2026-10-20 01:14 child binding/consumer 增量交付与失败边界

正确 worktree 的实际 A 改动如下：

- `src/agent/runtime/AgentRuntimeDependencies.ts`：`SubagentCompositionPort.createContext` 增加可选第二参数 `options?: { compactionModelBinding?: SessionCompactionModelBinding }`，并在 `AgentRuntimeDependencies` 增加 session-local `compactionModelBinding` 字段；旧一参 factory 仍兼容。
- `src/agent/sub/SubagentRuntimeComposition.ts`：每次 child composition 创建独立 binding，将同一个 cell 传给 Context factory 与 child dependencies；不复制 parent cell、不修改共享 Context。factory 失败、child scope 创建失败和正常 dispose 都释放 cell。
- `src/agent/session/AgentSessionRuntimeBundle.ts`：默认内部 `createRouterModelInvokerPort` 接入 `createAuxiliaryAccountingConsumer(() => RuntimeObservation.current())`；最终 selected plain model port 单次绑定到 session cell，主 step 使用的 durable model port 不暴露 auxiliary consumer；rollback/dispose 在已拥有资源排空后释放 cell。
- `tests/agent/sub/SubAgentSession.spec.ts`：增加 child binding identity、旧 factory 兼容和 dispose 门禁用例。

定向验证：`pnpm exec tsx --test --test-name-pattern='subagent composition gives each child' tests/agent/sub/SubAgentSession.spec.ts` 为 **1/1 通过**；`tests/agent/session/A-phase1-compaction-binding.spec.ts` 三项与上述 child 用例联合筛选为 **4/4 通过**；相关文件的定向 `tsc --noEmit` 过滤无本次文件诊断；`git diff --check` 通过。

完整 `tests/agent/sub/SubAgentSession.spec.ts` 为 **25/29 通过、4 失败**。四项失败均经过本次 child composition 与 session bundle 路径，但当前证据只证明它们是受影响路径上的失败，**尚未证明由 child binding 或 auxiliary consumer 引入**；失败中没有 `COMPACTION_MODEL_NOT_BOUND`、`COMPACTION_ACCOUNTING_CONSUMER_REQUIRED`、`COMPACTION_MODEL_DISPOSED` 或 auxiliary accounting 错误：

1. `sidecar subagent hands its resolved descriptor to sidechain persistence before running`：`SubAgentSession.runSidecar` 在 `src/agent/sub/SubAgentSession.ts:253` 抛 `SubAgentSession: subagent turn failed (model_error): Model response is incomplete; enable a recovery plugin to retry.` 最小复现：`pnpm exec tsx --test --test-name-pattern='sidecar subagent hands its resolved descriptor to sidechain persistence before running' tests/agent/sub/SubAgentSession.spec.ts`，**0/1 通过**。
2. `sidecar one-shot subagent completes its durable child turn without releasing caller-owned sidechain storage`：`src/agent/sub/SubAgentSession.ts:245` 完成 turn 时，`CommitReceipt` 报 `AGENT_LOOP_RESULT_UNKNOWN`，错误为 `Commit child-agent-t0:result is unknown or unconfirmed`；同一运行记录 `CommitReceipt.ts:146 commitTranscript.promise` 的 `CommitResultUnknownError`。最小复现：`pnpm exec tsx --test --test-name-pattern='sidecar one-shot subagent completes its durable child turn without releasing caller-owned sidechain storage' tests/agent/sub/SubAgentSession.spec.ts`，**0/1 通过**。
3. `explore sidecar catalog only inspects the allowed read tool`：`SubAgentSession.runSidecar` 在 `src/agent/sub/SubAgentSession.ts:253` 抛同一 `model_error` / `Model response is incomplete`。最小复现：`pnpm exec tsx --test --test-name-pattern='explore sidecar catalog only inspects the allowed read tool' tests/agent/sub/SubAgentSession.spec.ts`，**0/1 通过**。
4. `configured subagent default remains a router baseline, not a router override`：经 `OneShotSubagentPort.fork` 后进入 `SubAgentSession.runSidecar`，在 `src/agent/sub/SubAgentSession.ts:253` 抛同一 `model_error` / `Model response is incomplete`。最小复现：`pnpm exec tsx --test --test-name-pattern='configured subagent default remains a router baseline, not a router override' tests/agent/sub/SubAgentSession.spec.ts`，**0/1 通过**。

当前不修改这四项断言、不删除或跳过失败，也不把它们记作既有基线或本次回归。失败发生在 sidecar model 完整性与 durable commit unknown 边界，尚未显示 A binding/consumer 的专属错误。若后续复现能证明是 A 文件引入的端口形状、cell 生命周期或 consumer wiring 回归，修复边界为上述三个 A production 文件；若仍是 stream fixture、sidecar dispatcher、CommitReceipt/operation ledger 或其他 owner 的行为，则分别转交对应 owner，A 不跨边界代修。CLI child Context factory 仍是一参实现，属于 E owner，未在本次 A 改动中假设其已消费第二参数。

### 2026-10-20 01:44 四项失败归因与最小修复

按协调要求核对了 canonical model/commit 合同后，四项失败已分别定位并修复：

- `createRouter()` 及 `configured subagent default remains a router baseline, not a router override` 的自定义 router 只发了 `text_delta`/`usage`，没有 canonical `message_end`。AgentLoop 的完整性门禁因此把响应判为 `Model response is incomplete`。fixture 现在在 execute/stream 两条路径都发出 `message_end`，`finishReason: "stop"`；业务断言和完整性门禁保持不变。
- `sidecar one-shot subagent completes its durable child turn without releasing caller-owned sidechain storage` 的测试 sidechain 将各方法 bound 到 `InMemoryTranscriptWriter`，但 `commitTranscript` 的 AsyncLocalStorage scope 仍落在 wrapper 上。真实 writer 才负责 `attributeCommitDraft`、`acknowledgeCommitEntry` 和 `queryCommitEntries`，所以 wrapper 无法形成可确认 receipt，正确结果是 `AGENT_LOOP_RESULT_UNKNOWN`。修复为 SidechainTranscriptWriter 可选暴露 `queryCommitEntries` 与 exact `commitWriter`；SubAgentSession 对具备完整 writer 合同的 sidechain 直接使用原 writer identity，缺能力的 legacy writer 仍 fail-closed 为 unknown。测试传入真实 `InMemoryTranscriptWriter`，没有伪造 receipt 或弱化 unknown。
- 该测试的事件期望原来把 assistant 的 canonical durable entry 写成 `durable_message`；真实 `classifyDurableMessageEntry` 对 assistant role 产出 `assistant_message`。断言已修正为实际 record kind，并保留三条 `model_stream_event`（text、usage、message_end）。

最小复现修复后四项均 **1/1 通过**：

1. `sidecar subagent hands its resolved descriptor to sidechain persistence before running`
2. `sidecar one-shot subagent completes its durable child turn without releasing caller-owned sidechain storage`
3. `explore sidecar catalog only inspects the allowed read tool`
4. `configured subagent default remains a router baseline, not a router override`

相邻共享 helper 的完整 `tests/agent/sub/SubAgentSession.spec.ts` 现为 **29/29 通过，0 失败、0 skip**。本次定向 strict `tsc --noEmit` 过滤无 `SubagentProvider`、`SubAgentSession`、新增测试或 A binding 文件诊断；相关 `git diff --check` 通过。运行中 abort 用例仍输出预期的 accounting/sidecar warning 日志，但测试通过。

生产边界仍需准确区分：当前 E-owned `src/cli/SessionSubagentTranscriptBundle.ts` 返回的是 bound method wrapper，尚未向 `SidechainTranscriptWriter` 提供原 `commitWriter`/查询能力；因此本次测试证明的是 A 的 commit-writer contract 与本地真实 writer 路径，不能外推 E 的持久 sidechain 已完成 receipt confirmation。E 需要在其 owner 文件把实际 child transcript writer 作为 exact commit owner 暴露，或提供等价的原 writer facade；不能用伪造 receipt、只读 preview 或吞掉 `AGENT_LOOP_RESULT_UNKNOWN` 替代。

### 2026-10-20 durable manual compaction execution wiring

A侧完成手动压缩执行身份的最后一段接线：`createDurableContextRuntime` 在 `recordCompactionStarted` 成功后，将 recorder 生成的 compaction `operationId` 注入 delegate 的 `execution`，并保留原始 `runId`、`idempotencyKey`、`operationDeadline`、workspace/storage/log sink、session/turn 和合并后的 abort signal。没有 execution identity 时继续走确定性的旧路径；Gateway 不生成 compaction operation，也不从 `turnId`、invocation 或 observation 推导身份。新增 `tests/session/compaction-lifecycle.spec.ts` 用例验证 delegate 收到的 operation 与 durable start 记录一致，且原始执行字段全部保留；更新手动 controller 断言以匹配 recorder-owned operation。

定向验证：`pnpm exec tsx --test tests/session/compaction-lifecycle.spec.ts tests/agent/session/manual-compaction-controller.spec.ts` **18/18 通过**；`git diff --check` 通过。仓库级 `pnpm exec tsc --noEmit --pretty false --incremental false` 仍被既有全局测试类型错误阻断（`E-observation-review`、`A-phase1-compaction-binding`、gateway/tool/session execution tests 等），未出现本次 durable context 或 manual compaction 文件的独立诊断。

### 2026-10-20 02:44 cold settlement 有界实现

按已批准的冷 settlement 持久方案完成 A 侧最小实现，写入边界仅限 transcript/events/storage/recorder/runtime 及 `NodeProjectSessionReplacementPort.ts`、`durableModelInvokerPort.ts`。新增可选 `model_invocation_settled` transcript fact：schemaVersion=1，沿原 envelope 保存 `sessionId/turnId/sequence/createdAt/entryId/parentEntryId`，并以 `runId + operationId + invocationId` 与 `turnId` 组成结构化五字段 identity；账单直接复用 `ModelInvocationAccounting`，严格校验 attempt 唯一性、union、非负 finite 数值、completeness 计数和 `knownCostUsd` 小计一致性。settlement 不要求存在 turn_started，不改变 turn/compaction/operation terminal。

写入由 `AgentSessionEventRecorder.recordModelInvocationSettlement` 串行化同 identity 的 query→append；相同 JSON 语义重送直接返回且零追加，异内容拒绝。缺少显式 `queryInvocationAccounting` 的旧 transcript host 明确拒绝新 entry，保留 legacy host 行为。`durableModelInvokerPort` 仅在完整 host execution identity 且 delegate settle 返回账单时记录；不伪造 run/operation/invocation，不把 stats/raw sink 当持久确认。

`InMemoryTranscriptWriter`、`JsonlTranscriptWriter` 和 native `ProjectSessionStorage` 均提供纯 query：先排空原 writer/event queue，再经原 backend load/validate，返回 settled/unknown；读取失败、错误诊断、非法 payload 或冲突均 reject，unknown 不授权重发。`SessionRuntime` 在 append/restore domain 门禁前校验 settlement，重复同 identity 同内容只投影一次。`NodeProjectSessionReplacementPort` 在 prepare 前要求 replacement 完整保留所有既有 settlement 的 identity 和账单，丢失或冲突拒绝；原 backup/journal/rollback/recovery 语义保留。

专属验证：`tests/session/A-phase1-model-settlement.spec.ts` **6/6 通过**（幂等/冲突、JSONL 写入→释放→cold query、坏账单零状态推进、无 turn 的合法 settlement、replacement 保留/丢失门禁、durable model wrapper identity）；`tests/session/A-phase1-native-recovery.spec.ts` **7/7 通过**；基础 `session-event-store.spec.ts` + `session-persistence.spec.ts` **12/12 通过**；变更文件过滤的 strict TypeScript 诊断为空；`git diff --check` 通过。

边界保持：当前证据覆盖 native/in-memory backend 与原 SessionRuntime/JSONL replacement；未证明外部 backend 已声明新 entry/query/保留合同，旧 peer/strict enum reader 仍缺证，未验证真实 provider/跨进程冷 settlement、Gateway/sidecar query 路由或 C/E 全链路接入。goal 工具仍显示原 A objective 为 `blocked`，本次不伪造 resume/complete，不宣称整个阶段完成。

### 2026-10-20 03:14 A侧 assembly settlement owner 收口

A侧完成 session assembly 的 settlement owner 接线：`AgentSessionRuntimeBundle` 在默认 native Router 路径创建由 `AgentSessionEventRecorder` 支持的 `ModelInvocationSettlementPort`，并把同一 owner 传入 Router accounting adapter；选中的 plain model port 向上转发 `queryInvocationAccounting`，主 durable wrapper 只转发 query/settle 能力，不再创建第二个 settlement owner。主调用和 auxiliary/summary 调用因此共享 native transcript owner；外部 supplied model port 保留其已有 owner，legacy port 仍可构造。主 durable wrapper 的 `consumeAccounting` 继续关闭，auxiliary compaction 使用绑定前的 plain model port。

新增/更新的最小证据覆盖：native main 与 auxiliary settlement 使用不同 invocationId、相同 session/turn/run/operation 并各自写入一条 settlement fact；两条 fact 均可通过同一 owner cold query；durable wrapper 只转发 query，未重复记录。`tests/session/A-phase1-model-settlement.spec.ts`、`tests/agent/session/A-phase1-compaction-binding.spec.ts`、`tests/cli/E-phase1-compaction-model-binding.spec.ts` 联合验证 **18/18 通过**。`git diff --check` 通过。

证据边界：上述结果是 native/in-memory transcript owner、选中 Router adapter、session compaction binding 和 legacy wrapper compatibility 的确定性证据；不宣称外部 model port 的内部 owner、真实 provider、跨进程/sidecar query、Gateway 或 E/C 全链路部署已经验收。目标仍保持原 `blocked` 状态。

### 2026-10-20 03:44 A侧旧host settlement capability gate

复核发现默认 Router 不能仅因没有 supplied model port 就获得 native settlement owner：旧 transcript host 可能仍没有 `queryInvocationAccounting`，而 `AgentSessionEventRecorder.recordModelInvocationSettlement` 会明确拒绝新 entry。修正为仅当选中的 transcript writer 显式提供 `queryInvocationAccounting` 时，native Router 才接收 recorder-backed `ModelInvocationSettlementPort`；旧 host 继续使用本地 accounting/settle 路径，不追加新的 `model_invocation_settled` fact。

新增最小真实 bundle 回归：legacy transcript host 完成一次 model settle 且 settlement fact 数量保持为零；native `InMemoryTranscriptWriter` 完成同一路径并只落一条 fact，随后可 cold query。相关 runtime/settlement/compaction 组合验证 **28/28 通过**；过滤后的 strict TypeScript 诊断与 `git diff --check` 均通过。该证据仍限于 native/legacy 本地 host，不外推真实 provider、跨进程、Gateway/sidecar 或完整 E/C 部署；目标保持 `blocked`。

### 2026-10-20 04:44 C usageMode 增量复核与 A owner 边界

C侧在本轮向 `AgentSessionRuntimeBundle.ts` 与 `durableModelInvokerPort.ts` 增加了可选 `usageMode` 透传。复核结论：`snapshot`/`delta` 只在上游 port 显式提供时转发，native Router assembly 没有默认启用模式；legacy port 的无模式路径保持兼容。发现 durable wrapper 同步暴露 `consumeAccounting` 会重新打开主 durable wrapper 作为 auxiliary consumer，越过 A 已建立的 owner 边界，已在接管后移除该一处转发；`queryInvocationAccounting` 与 `settleInvocation` 转发保持不变，native settlement gate 仍要求 transcript 显式 query 能力。

定向 usage-mode、legacy/native settlement、compaction binding 与 session bundle 验证 **28/28 通过**；变更路径过滤的 strict TypeScript 诊断和 `git diff --check` 均通过。该复核只确认本地 owner/legacy/default 语义，未扩展到真实 provider、跨进程或部署验收；目标保持 `blocked`。

### 2026-10-20 06:14 A日志差集实际交付

按 `catch-logging.md` 与 `D.md:419` 差集接管 A 文件：`SessionRuntime.ts`、`AgentSessionRuntimeBundle.ts`、`SubagentRuntimeComposition.ts`、`SubAgentSession.ts`、`AgentHandle.ts`，以及 `src/goal`、`src/plan-todo`。本轮补齐 validation、rollback/dispose、异步清理、queued-pump、MCP teardown、goal mutation-tail rejection 等 catch/Promise rejection 路径；`NativePlanTodoRuntime` 无 catch/Promise rejection 同等吞错路径，登记为已盘点无修改。

日志使用现有 `src/session/diagnostics/catchLog.ts`，只记录规范化 error name/code/thrownType 与已有 session/turn 关联，使用 stderr fallback，不写 stdout，不递归调用日志设施；原始异常、fallback、取消、AggregateError 和 goal rejection sentinel 均保持。

验证：A catch/goal/plan-todo/session bundle **21/21 通过**；受影响 SubAgentSession 的 abort/binding 用例 **2/2 通过**；变更路径 strict TypeScript 过滤无诊断，`git diff --check` 通过。完整 SubAgentSession suite 仍有一项旧事件列表断言因 exact sidechain writer 出现既有 `model_invocation_settled` 而失败，未归因于本轮日志补齐，未改断言。原 A goal 实际状态为 `blocked`；本轮不宣称全项目日志、D 阶段或阶段1完成。

### 2026-10-20 06:14 SubAgentSession settlement event-list closure

按获批 settlement 合同复验原唯一失败用例，确认 exact sidechain writer 的新增事实恰为一条 `model_invocation_settled`，位于三条 `model_stream_event` 之后、`assistant_message` 与 `agent_loop_operation_terminal` 之前；不是主 step 或 terminal 的重复记录。测试更新为完整明确事件列表，并保留全部条目的 child `sessionId`/`turnId`、settlement 数量恰一条、五字段 identity（`sessionId=child-session`、`turnId=child-agent-t0`、非空 `runId`、`operationId=child-agent-t0`、`invocationId`）和 `accounting.invocationId` 对齐，以及 settlement 先于 assistant/terminal 的顺序断言。

最小复验：`sidecar one-shot subagent completes its durable child turn without releasing caller-owned sidechain storage` **1/1 通过**；该测试/相关生产路径过滤的 strict TypeScript 诊断无输出，`git diff --check` 通过。未重复此前日志 green，也未修改 D.md。Goal 实际状态仍为 `blocked`，不宣称全阶段完成。

### 2026-10-20 P0-18 native title/suggestion auxiliary settlement

A-owned title/prompt paths now rebind the built-in native providers at the session boundary to the already selected plain `ModelInvokerPort` from `AgentSessionRuntimeBundle.internalSessionPorts.model`. The native path does not create a Router, does not use the durable model wrapper, and does not invent an execution identity. `TurnRunner` forwards the parent `runId`, `operationId`, optional idempotency/deadline, and the selected conversation model for both title and prompt-suggestion calls.

The shared auxiliary completion helper performs `prepare -> stream (full drain) -> settleInvocation`; it aggregates streamed canonical events into the existing response shape and preserves both stream and settlement failures. Native calls fail closed before `prepare` when the parent identity is missing or the selected plain port has no settlement capability, so they send zero model requests. Existing externally supplied/custom providers and deprecated complete-only generator tests retain their `ModelRuntime.complete` compatibility path. The project-scoped native provider remains owned by the project; rebinding creates a session call adapter and does not transfer or dispose the shared provider.

Added `tests/agent/session/A-phase1-title-drain.spec.ts` coverage for selected-model forwarding, parent identity propagation, stream drain ordering, settlement, and missing-identity zero-send behavior. Focused validation: `tests/agent/session/A-phase1-title-drain.spec.ts` + `tests/session/title-generator.spec.ts` + `tests/session/turn-metadata-tail.spec.ts` **39/39 passed**; filtered strict TypeScript for the changed title/prompt/session/turn files exited 0; `git diff --check` exited 0. The run used deterministic local model-port fixtures and did not establish real-provider, sidecar, or deployment acceptance; previously green drain suites were not rerun. Goal remains `blocked`; no commit, push, deploy, or D.md write was made.

### 2026-10-20 08:14 A catch-logging差集补齐

按协调总表补齐 A 自身的三个具体 catch 路径：`AgentHandle.runQueuedPump` 中 `stream.next()` 的 queued iterator start catch 现在调用既有 `logCaughtError` 后原样 `releaseRun()`/重抛；`auxiliaryModelCompletion` 的 stream catch 与 `settleInvocation` catch 现在分别记录 session/turn/run/operation 关联后继续保存原错误并执行既有 AggregateError/重抛逻辑。未改变队列所有权、结算顺序或错误身份，也未跨 owner 修改 B/D 文件。

验证：新增 auxiliary title/suggestion 回归按名称 **1/1 通过**；`git diff --check` 通过。指定文件的 strict TypeScript 命令受当前 checkout 的既有传递诊断阻断：`src/agent/loop/model/AgentLoopRequestBuilder.ts:108` 的 `memoryExecution.operationId` 可选性不匹配，以及 `src/context/memory/EdgeClawMemoryProvider.ts:4` 缺少 `LlmMemoryModelCall` 导出；未出现本次三个 catch 修改的独立诊断。`get_goal` 实查仍为原 A objective `blocked`（tokensUsed=219828, updatedAt=1792393198）；未重跑既有 green drain suites、未提交/推送/部署、未写 D.md，也未宣称全量完成。

### 2026-10-20 09:44 Memory binding接管与实际交付

已接管并保留 B 留下的 dirty：`SessionMemoryModelBinding.ts`、`AgentRuntimeDependencies.ts`、`AgentSessionRuntimeBundle.ts`、`SubagentRuntimeComposition.ts`、`agent/index.ts`、`A-phase1-memory-binding.spec.ts`。另沿自身 A owner `createAgentSession.ts` 补真实 Handle 释放链；原因是只在 bundle dispose 等待会晚于 Session 的 transcript.close，不能保护仍在结算的 memory 调用。未写 E 的 CLI 三文件、B Context 或其他组文档，未整体回滚。开始及结束 get_goal 实查均为原 objective blocked（updatedAt=1792393198），未更新状态。

本次修正及独立证据：

- 每个默认主 session 新建独立 memory cell；每次 child composition 新建自己的 cell并传给 Context factory 与 child dependencies，bundle 单次绑定到最终 selected plain model port。与 compaction cell、主 durable wrapper 独立。测试用实际 main + 两个 child composition/bundle，验证 cell 三者不同、各自 plain port identity、释放一个不影响其他。正常 dispose 返回同一 Promise；factory 失败及 session rollback 释放 acquired cell，保留原 factory error。
- 缺少任一 sessionId/turnId/runId/operationId、缺 bind/settlement/consumer、已 dispose 均在 prepare 前拒绝。取消或过期 deadline 同样零 prepare；不生成 run/operation。保留旧无 accounting port 的 session 构造兼容，memory resolve/call 明确 unavailable；不是为了启用 memory 而让整个 legacy session 构造失败。memory 自己生成独立 invocationId，并显式 modelOverride 选中输入 provider/model。
- 调用沿 prepare→stream→iterator.return及后续next排空→settle→consumer；成功、普通异常、canonical error、throw undefined、drain/settlement/consumer 原错、组合 AggregateError（原对象及 cause）、prepare 原错及账单缺失/错配均有门禁。调用日志复用 A logger，不序列化输入/error message。原 stream cleanup 未完成时不先 settle；账单不匹配不调用 consumer。
- 发现 B 的 MemoryAttachmentBuilder 当前仍以 timeout Promise.race 返回，底层调用可能未结算。因此 memory cell 跟踪自身准入调用；dispose 同步封新准入并 abort，但等待原调用实际 drain/settle/consumer 后才清引用。已准入调用捕获真实 consumer，不能在dispose清空字段后丢账单。Handle/create/rollback 与 bundle/child disposer 在关闭 writer/Context 前 await memory drain，错误仍聚合且继续释放其他资源。真实 Handle gate 验证：原 next 等取消，return 等 gate并yield cleanup event，后续next完结，再settle、consumer等gate，放行后才 writer.close/Context.dispose；关闭错误树保留原 call error。非合作调用不结算则 close 保持 pending，不宣称有界强制释放。
- native Router adapter定向门禁实际使用原 recorder settlement owner 与现有 createAuxiliaryAccountingConsumer/RuntimeObservation strict deliver：一次模型执行、恰一 settlement fact、五字段identity一致、原owner query同账单、一次local consumer delivery；没有 durable主请求/model_stream_event记录。仅local native/in-memory确定性证据，非真实provider计费或跨进程认证。

实际验证：`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/agent/session/A-phase1-memory-binding.spec.ts tests/agent/session/agent-session-runtime-bundle.spec.ts` 最终 **29/29通过**（memory19、bundle10）。首轮 memory14项13通过/1失败是新增 child fixture 缺permissionContext；补完整合法config后该用例单独1/1通过，后续扩展后上述最终组合全过，未隐去首轮失败。strict单入口 `pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop tests/agent/session/A-phase1-memory-binding.spec.ts src/agent/index.ts` 最终exit0；期间修正测试iterator的AsyncIterableIterator注解、fixture.close类型和Router必需stream签名，未弱化生产合同。git diff --check通过。未重跑已green title/drain全套，也不把 B 原7/7 当A结果。

协调边界：`SessionMemoryModelBinding.dispose()` 现在是 `Promise<void>`，调用者需 await；A所有实际正常释放链已消费。E只读看到当前 ProjectSessionRuntimeBundle/SessionContextRuntimeBundle/ProjectSessionFactory 已有cell传递，未运行其CLI验收；E需消费同一cell而非parent/shared cell，异常释放若新增需await。B外层MemoryAttachmentBuilder超时race仍未由A改写，A只保证已进入本cell调用在owner关闭前结算，不能据此认证整个retrieve/service隐藏工作或外部后台资源全排空。独立background maintenance admission、真实provider、sidecar跨进程与部署均未验收；本轮不关闭P0-18/全阶段，无commit/push/deploy/shared dist。

### 2026-10-20 10:44 背景 Memory host identity 审计与最小方案（仅计划）

本轮在 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck` 实读，仅追加本 A.md；未修改 Desktop checkout、A/E/B 生产代码、E/B 文档或测试。B.md「完成屏障补充验收与背景合同精确化」的 with-operation 仍是提案，当前没有可直接调用的独立 Memory admission capability。B 后续 10:14 已登记 native retrieval 完成屏障修复，前一节 09:44 的 race 描述是当时历史，不能继续作为当前 retrieval 阻断；本节只处理独立后台 owner。

#### 现存能力与不能直接复用的边界

| 实际路径 | 可复用内容 | 当前缺口或限制 |
| --- | --- | --- |
| `src/cli/ProjectMemoryMaintenanceController.ts:8,54,74`；`GatewayRuntimeRefreshBundle.ts:114,132` | exact runtime 对象作 WeakMap key，单 generation 合并 scheduled 请求 | 调用只有 projectRoot/service；没有身份、lease、cancel/drain。afterTurnCompleted 的已完成 run 不能转为维护 parent |
| `src/gateway/client/InProcessGateway.ts:897,900,1158,1498` | 真正 submitTurn 分配 run，经 RunRegistry accept，并以 `turnId=runId`、根 `operationId=runId` 进入 session | 这是实际 Agent turn，不是 callback admission；调用它会改变维护工作流，并触发 after-turn 路径，不能作为一个小型适配直接接入 |
| `src/cron/runtime/CronFire.ts:97`；`src/always-on/runtime/DiscoveryFire.ts:245,1076` | host 分配独立 session/run 的先例 | 最终仍调用 gateway.submitTurn；不得借其 task/session/store 或新增 scheduler 来包装 Memory |
| `src/gateway/run/RunRegistry.ts:9,27` | Gateway run 的接收、事件及恢复状态 | 不能单靠 accept + UUID 获得 session writer、维护 turn 或模型 settlement owner；其 GatewayEvent replay 不是 Memory callback 的恢复协议 |
| `src/agent/scope/AgentHandle.ts:143` | runMaintenance 的 FIFO idle reservation、owned abort signal | callback 只有 signal，不创建 session/turn/run/operation，也不持久准入；独立 session 不需要借最近用户 Handle |
| `src/agent/session/ManualCompactionController.ts:74,78,84,126`；`AgentSessionEventRecorder.ts:179,535` | 不进入 AgentLoop、实际执行维护工作的 `startTurn -> work -> completeTurn` 模式及既有 turn_result | compaction operation 由 recorder 拥有；不能运行假压缩或调用 nextCompactionOperationId 给 Memory 借身份。可复用 turn 生命周期原语，需另建真实 Memory 维护准入封装 |
| `src/agent/modules/transport/sessionOperationLedger.ts:34,53` | 真实 sidecar AgentLoop operation 的持久生命周期 | start/accept/message/terminal 依赖其 sidecar binding/request/stream 合同，不适合伪装 callback admission |
| `src/cli/ProjectRuntimeRegistry.ts:419,436,457` | private acquireRuntimeLease 保留 exact active generation；幂等 release，retired 且归零时 await dispose | 目前只向 session assembly 提供；E 必须在自身 owner 内封装后台入口，不能只把 projectRoot 交给下一次 resolve |
| `src/cli/ProjectRuntimeRegistry.ts:317`；`src/gateway/storage/NativeSessionStorageAdapter.ts:58` | 从 captured runtime.projectStorage 与既有 native adapter 创建原生 storage | `ProjectRuntimeRegistry.createPersistentSessionStorage:527` 内部重新 resolve(projectRoot)，不能直接用于 pinned generation；应复用 :317 的 captured-runtime 创建方式 |
| `src/session/storage/ProjectSessionStorage.ts:378,440`；`src/agent/session/AgentSessionEventRecorder.ts:135,163` | restore/acquireWriter、原 transcript、五字段 settlement 的 query/幂等 append | settlement 合法不要求 turn_started（`SessionDomainValidation.ts:119`），但这一宽容只支持结算，不会替 host 创建合法准入或执行身份 |

#### 交接签名与身份来源

建议保留 B 的调用形状，只把成功回调中的四字段身份收紧为必需。以下是待实施合同，不是新增导出或已获批能力：

```ts
type IndependentMemoryScope = Readonly<{
  execution: MemoryModelExecution & {
    sessionId: string;
    turnId: string;
    runId: string;
    operationId: string;
  };
  modelCall: MemoryModelCall;
}>;

type WithIndependentMemoryOperation = <T>(
  input: { projectRoot: string; reason: string; signal?: AbortSignal },
  run: (scope: IndependentMemoryScope) => Promise<T>,
) => Promise<T>;
```

E 应把此 capability 绑定在 **exact runtime 对象**，与该对象的 memoryService 一起交给 controller；input.projectRoot 只校验属于此 captured runtime，不用于重新选择 generation。controller 每次实际维护迭代使用同一 runtime capability 包住该代 service；新代不能接管旧代 pending 请求。E 继续拥有 project generation/controller，B 只在精确合同交接后向 service/heartbeat/dream 增加可选 scope 透传。

最小可实施方案是新增一个 host 本地的真实 Memory 维护 turn 准入封装，复用原 native session transcript 和 recorder，不新增 ledger、event kind、scheduler 或 AgentLoop 请求：

1. host 在取得 captured generation lease 后，为这次实际维护创建独立 sessionId 和唯一 root execution ID；sessionId 对应真实 native storage，按现有 host session admission/policy 选择原 projectStorage。不得取最近 session/turn，`scheduled`/reason 只作原因，不作身份。
2. storage.restore 成功并持有原 writer 后，使用该 storage.transcript 构造 recorder；await recorder.startTurn(sessionId, rootId)。准入成功后才发布 callback scope。`turnId = runId = operationId = rootId` 表示这个真实维护 turn 的根 operation，沿用 Gateway 已有的根执行约定；工作就是本次 Memory callback，不提交假用户输入、不启动 AgentLoop、不记 compaction/sidecar operation。UUID 本身不是准入，durable start 成功才允许发送模型请求。
3. 该封装必须由 host 明确承担真实维护 turn 的开始、取消、失败、完成和 terminal 写入；不是先塞满字段再靠 settlement 追认身份。start/restore/能力检查失败时不执行 callback、不发模型请求；持久结果不确定时保留 unknown 并拒绝自动重放。若协调不接受真实维护 turn 语义，现有模型合同便没有合法的无 turn 替代，应保持 capability unavailable，而非由 B 造 ID。本节选择真实维护 turn 作为最小后续实现提案，尚未实施或宣称批准。
4. callback 只得到 scope，不拿 writer/disposer。scope.modelCall 绑定本次 owner，并在 prepare 前拒绝与 scope 不一致的四字段 execution；invocationId 仍由现有 memory binding 为每次模型调用分配。不能向外提供可混入其他 session 的裸 shared binding。

#### 原 settlement owner 与释放屏障

每次独立维护使用自己原生 session storage 的 **同一原 transcript writer / recorder**：沿 `AgentSessionRuntimeBundle.ts:198-233` 的 selected plain model port 接线模式复用已选 Router/模型策略和 recorder-backed settlement port，并复用 `createSessionMemoryModelBinding` / `createSessionMemoryModelCall`；不取主 durable wrapper，不新建 Router，不使用用户 session 的 model adapter（其闭包已绑定别的 recorder）。现有默认 Router adapter 的创建是端口适配，不是第二个 Router 或账本。supplied port 只有显式提供同一独立 owner 合同时才可采用，缺 query/settle/consumer 则后台 capability 不可用。

五字段 query/append 只落该原 owner。cold query 通过同 sessionId 和原 native backend 恢复查原 fact；unknown、读取失败或冲突不授权再次调用模型。无需新增 run_registry 镜像或 accounting store。`createAuxiliaryAccountingConsumer`（`src/agent/modules/llm/auxiliaryInvocationAccounting.ts:6`）继续通过独立 observation 的 strict deliver 接受本地完成副本；host 要给这个新 scope 真实可用的 sink，并在调用前确认该能力。仅 new RuntimeObservation 或复制 correlation 不足以提供 consumer/admission；local deliver 仍不等于 durable settlement。

释放合同必须由 E 的 with-operation 一次性拥有，并覆盖失败与取消：

1. 在接触该代 service/model/storage 前取得 generation lease，并将 operation 登记到该 generation 的现有生命周期范围。retire/shutdown 入口先封新准入、清该代 pending request 并 abort 已准入 scope；不能到 resourcesBundle.dispose 时才开始取消，因为它可能正在等 lease 归零。
2. 正常 callback 返回后也要封新 modelCall；取消/超时只发 signal，不用 Promise.race 提前释放。等待 callback 原 Promise 及所有已准入 binding 调用实际完成 stream return/next drain、原 owner settlement 和 consumer。现有 binding.dispose 会封口并 abort，必须 await；底层不合作时保持 pending，不能宣称可强制有界关闭。
3. 在上述屏障后，host 用同 recorder 记录真实 success/error/aborted turn_result；结算或 consumer 失败不得记 success。settlement/start/terminal 持久失败保留原异常和 unknown，不凭 telemetry 补成功或重放。既有 turn_result 没有新增 unknown union，本提案也不扩 enum；unknown 是调用方的不确定结果，不能伪造成功 terminal。
4. 保留 observation 和 strict consumer 到最后一次消费结束，再结束 producer/等待现有 flush；随后 await 原 storage.dispose（包含 transcript、event/projection/persistence drain/close）。各处错误保留原对象并聚合，后续清理仍执行。generation lease 必须最后 await release，因为 release 本身可能马上触发 retired generation 的资源销毁。

`ProjectRuntimeResourcesBundle.ts:442` 当前先释放 router/model/execution 等资源，后释放 memoryBundle；所以只在 memoryBundle.dispose 追加等待不足以保护模型结算。必须在进入这条资源释放链前，由 generation lease 保证 operation 完成。retirement cutoff/drain 的等待与 lease release 要避免循环依赖；只复用现存 generation 生命周期，不另建调度器。

验证与状态：本轮为代码审计和方案文档，未重跑已 green 的 turn-memory/title/drain 测试，未执行 build/共享 dist、commit/push/deploy。A.md 当前为既有 untracked 文档，普通 `git diff --check -- docs/plan/phase-1/A.md` exit0 不覆盖其内容，故另用 `git diff --no-index --check -- /dev/null docs/plan/phase-1/A.md` 实查全文，无 whitespace 诊断（exit1 表示存在 diff）。接口、真实维护 admission、跨 owner 接线、真实 provider、冷启动维护恢复均未实现/验收。get_goal 实查仍为原 A objective `blocked`（updatedAt=1792393198，tokensUsed=219828），本轮未改 goal、不关闭 P0-18 或阶段1。

### 2026-10-20 11:14 独立 Memory 有界实施登记（进行中）

已实读 README.md 11:14 批准；P0-18 本轮唯一写入 `src/agent/session/IndependentMemoryOperation.ts`、必要 `src/agent/index.ts`、新增 `tests/agent/session/A-phase1-independent-memory.spec.ts` 与本 A.md。B 的共用 scope 类型和 E 的 generation/controller/Router/storage factory 保持只读。先实现 A 的真实 restore/start、原 recorder settlement/query、strict sink、binding 和 terminal/flush/storage 完成屏障，再发布准确实际 factory 签名供 E 消费；不重跑旧 green memory/title/drain。get_goal 实查仍是原 objective `blocked`（updatedAt=1792393198，tokensUsed=219828），未改模型或 goal、不提交推送部署。

实际 factory 初版已落 `src/agent/session/IndependentMemoryOperation.ts` 并从 agent/index.ts 导出（下述签名可供 E 立即消费，定向验证进行中）：

```ts
createIndependentMemoryOperation(options: IndependentMemoryOperationOptions): WithIndependentMemoryOperation

type IndependentMemoryOperationContext = Readonly<{
  projectRoot: string;
  reason: string;
  execution: IndependentMemoryScope["execution"];
}>;
type IndependentMemoryOperationOptions = {
  projectRoot: string;
  createStorage(input: IndependentMemoryOperationContext): IndependentMemoryOperationStorage | Promise<IndependentMemoryOperationStorage>;
  createObservationSink(input: IndependentMemoryOperationContext): IndependentMemoryObservationSink | Promise<IndependentMemoryObservationSink>;
  createModelPort(input: IndependentMemoryOperationContext & {
    settlementPort: ModelInvocationSettlementPort;
    consumeAccounting: NonNullable<ModelInvokerPort["consumeAccounting"]>;
  }): ModelInvokerPort | Promise<ModelInvokerPort>;
  uuid?: () => string;
  now?: () => Date;
};
```

`IndependentMemoryOperationStorage` 是原 `AgentProjectSessionStorage` 的 `transcript/restore/dispose` Pick；sink 是原 `RuntimeObservationSink` 且 deliver/flush 必需。E 在调用 with-operation **之前**取得 captured generation lease，factory 闭包只用同代原 projectStorage/Router/模型策略；createModelPort 将 A 传来的 settlementPort 和 consumeAccounting 直接交现有 createRouterModelInvokerPort。A 不 dispose shared Router/port，也不管理 generation lease；with-operation settle/reject 后 E 最后 await release。A 在内部随机生成实际 session/root identity、restore 空原生 session，durable commit/startTurn 成功后才给 callback；不允许重开已有 session。sink factory 应返回该 scope 的真实严格本地 sink，不能只给无 sink observation 或 no-op consumer。E 的 retire/shutdown abort 必须沿 input.signal 传入。B 共用类型待其唯一 writer 落盘，A 不复制定义或跨写。

#### 11:14 A实际交付与定向证据

上述 factory 与 agent/index 导出已完成；B 共用类型现已落盘，A 实际 import `IndependentMemoryScope/WithIndependentMemoryOperation`，未复制或修改 B 文件。factory 先检查原 writer settlement/commit query，restore 新 session，再建立同 recorder 的 settlement/query 与独立 RuntimeObservation/strict sink。使用现有 commitTranscript 给真实 startTurn 取原 writer 确认，确认成功后才运行 callback。start ack 丢失保留 CommitResultUnknownError/cause，零 callback/发送；已有 session 拒绝，不自动恢复执行或重放。

scope.modelCall 校验四字段属于本次 operation，保留逐调用 idempotency/deadline/abort 并合并 host signal；独立 invocation 仍归原 memory binding。consumer 在投递前经同 recorder 查询并核对同账单，拒绝 factory 错接原 owner 后静默完成。不存在第二次 settlement record、Router、run registry 或账本。所有新 catch 使用原 A logger，原 Error、AggregateError/cause/errors 和 throw undefined 保留。

正常 callback 完成先封新调用，等待已准入 modelCall 原 Promise 后才 dispose binding；异常/取消会 dispose/abort，但同样等原 drain/settlement/consumer。另跟踪 modelCall 外层 Promise，防止 binding 内层完成后 consumer/error 收尾尚未纳入 terminal 判定。callback 吞掉模型错误仍记失败并返回原错；未 await 的已准入调用也不能提前关资源。随后真实 terminal -> producer end/原 sink.flush（直接等待以保留 flush error）-> 原 storage.dispose，所有失败继续清理并聚合；host 的 generation lease 留给 E 最后释放。非合作 callback/调用持续 pending，不承诺强制关闭。

新增 `tests/agent/session/A-phase1-independent-memory.spec.ts` 最终组合 **10/10 通过**，包括：原 native JSONL start/单 settlement/terminal 顺序、实际 JsonlRuntimeTraceSink 恰一次 strict completion 副本、释放后新 storage cold query 同 fact 与 missing=unknown且零重发；缺 query/sink/model/restore/start 零 callback；取消时 cleanup/settle/consumer gates 未放行不 terminal/close；swallowed unknown 与 detached call；foreign project/identity 拒绝及旧 session 不重开；callback/terminal/flush/dispose 原错误组合；consumer 原错、throw undefined；start 已写丢 ack；pre-abort 零 storage；错接 owner 不消费；逐调用 deadline/abort 零 prepare。

实际命令：`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/agent/session/A-phase1-independent-memory.spec.ts`。保留失败史：首轮6项5过1失败，是 unknown 原组合错误被 fixture 错认单一 Error；修正后第二轮5过1失败揭露正常 callback 返回即 dispose 会取消 detached settlement，已修为正常先等待 admittedCalls；扩展后9/9通过，再增加真实 sink/deadline后10/10通过。最后 strict 指出 deadline fixture误用 number（运行时 INVALID_DEADLINE），改合法过期 ISO 后只复验该条 **1/1**，得到 DEADLINE_EXCEEDED 且零prepare；未把旧无效输入当过期 deadline 验收。

最终 strict 命令 `env -u NODE_OPTIONS pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop tests/agent/session/A-phase1-independent-memory.spec.ts src/agent/index.ts` exit0。新增文件以 `git diff --no-index --check -- /dev/null <path>` 实查（exit1表示diff，零whitespace诊断），index普通diff-check；初次新文件EOF空行已修。未重跑旧green turn-memory/title/drain，未写E/B、shared dist或锁文件。

交接限制：A测试用真实本地storage/recorder/strict JSONL sink与本地model port fixture；未证明远端provider。E仍需消费上述实际factory并完成同generation原Router/storage/lease、retire/shutdown与controller组合；B负责实际service heartbeat/dream scope透传，A未代验。两generation真实生产组合与完整P0-18仍未验收。结束get_goal实查仍为原objective blocked（tokensUsed219828、updatedAt1792393198），未改状态、模型、commit/push/deploy。

### 2026-10-20 11:43 阶段1 A逐原子项当前收口表

本节按 `phase-0-work-items.md:20-55,148-185` 与原 `runtime-review-20261016/A/issues.md:94-119` 回查当前源码和已有执行记录，取代本文件早期“等待分配/接入/补证”的当前状态判断，历史失败与历史审核状态不改。仅在指定worktree操作；实查branch `standalone_alpha1_clean_1009`、HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`，原大量dirty保留。本轮唯一修改原A测试 `tests/session/A-phase1-projection.spec.ts` 和本文件，无生产代码新增；未发现必须另修的A实现缺口。遵循已读execution-discipline，只运行新增断言相关两项及其strict入口，不重跑旧green、不开阶段2。

表中“已交”指相应本地原子条件有实现及下列既有证据，**不是整包/全阶段验收**；证据为本文件历史实际命令及E文件已登记结果，本轮只读复核源码和记录，不将跨owner结果说成A本轮重跑。Host Transcript是持久事实owner；ContextStore是Loop当前模型上下文owner。receipt连接两者，projection/observation/stats均不能替代原owner确认。

| 原子项/原来源 | 当前代码入口与实现 | 已有适用证据 | 尚缺实施/验证与准确跨owner边 |
| --- | --- | --- | --- |
| P0-01 A-INPUT-001：direct/synthetic候选与首次Context/request同值 | `TurnInputProcessor.ts:12,49`、`TurnRunner.ts:188-224`、`AgentTurnInbox.ts` 在await前固定JSON候选，原receipt/save/首次Loop共用稳定值 | 本文件P0-01最终五文件41/41；`tests/agent/turn/A-phase1-input.spec.ts` 实际AgentLoop→prepare，外部修改窗口与native重开 | A本地条件已交；首次请求模型端口为fixture。B负责Loop Context/request消费，C/E负责真实provider/传输，不据此声称远端发送验收 |
| P0-01 同ID同内容重投/冲突；A-META-002嵌套别名 | `AgentTurnInbox.ts` 原接纳查询；`SessionMetadataStore.ts:99`、`snapshotCandidate.ts` 固定候选/隔离读取与merge | 同一41/41覆盖queued/native原接纳、同值重投、冲突及titleModel等修改窗口 | 已交；外部writer不因void返回获得durable能力，不新增第二去重库 |
| P0-02 A-COMMIT-001：完整批次而非任一entry确认 | `CommitReceipt.ts:82-179` 五参descriptor保存完整有序expectedEntries，原writer query校验前缀，save只获nextEntryIndex | `A-phase1-commit.spec.ts` 八项及原commit/receipt/recorder20/20，包含少/多/乱序/异值、query失败、写后丢ack | 已交公开批次合同；旧无descriptor调用不能证明完整时unknown，不自动重做外部副作用。B/D/E消费原receipt/outcome，各自传输测试不能由此代验 |
| P0-02 A-COMMIT-002：scope/operation/recordKind一致 | 同一入口以session/turn/operation登记，逐entry校验payload、ID、sequence、kind和runtimeCommit | `A-phase1-commit.spec.ts` 同writer跨scope、cold查询与冲突；`A-phase1-record-kind.spec.ts` 两项 | A原子条件已交；不能用裸operationId命中另一个session。外部host须提供相同确认合同 |
| P0-02 A-RECORDER-001：partial后仅补后缀 | `AgentSessionEventRecorder.ts:340-360,608-635` 将全部raw results与step_completed作为原batch；cold恢复原open turn/step | `A-phase1-recorder.spec.ts` 四项；B `phase1-context-commits.spec.ts` 中真实JSONL partial→cold suffix→Context投影，工具只执行一次；本文件26/26组合记录 | 已交本地原owner+Loop消费。没有恢复旧工具Promise或自动执行；SDK/独立传输未知结果由E/D/B原owner维护 |
| P0-02 A-RECORDKIND-001：raw与model message均合法且分类一致 | InMemory/JSONL共用classifyDurableMessageEntry；NodeSessionSearchPort按message role查询tool_result_message | `A-phase1-record-kind.spec.ts` 两项及read-admission四文件12/12，确认raw事实与模型可见消息各保留 | 已交；不能将两种来源去重为一条，也不把不消费此合同的外部reader认证为兼容 |
| P0-02 A-SUBSCRIBER-001：条件性async回入 | `SessionRuntime.ts:158-171,224-266` ALS识别仍活跃的同runtime callback；read/flush/append明确拒绝，callback结束后解除，failureMode与顺序保留 | `A-phase1-subscriber.spec.ts` 四项：async read/flush/append/appendRecorded、propagate/ignore、dispose/order、跨runtime、detached-after-return | 条件门禁已交，原条件仍是自定义subscriber重入；原审查未找到内置生产触发caller，不能改写成已发生默认生产死锁 |
| P0-03 A-PERSIST-001：unknown封写/独占durable owner | `SessionRuntime.ts:171` 保存未确认后fence；`JsonlSessionPersistence.ts:29,75` wx pid/token锁、close drain/token释放；`ProjectSessionStorage.ts:384` restore前持锁 | native-recovery七项：两个独立child竞争、正常close→新owner续写、SIGKILL残锁拒绝、ack-loss query/cold suffix；本文件170/170及后续16/16 | 已交批准的明确拒绝竞争方案；残锁不按TTL/死PID自动删除，需明确维护后显式restore。断电/fsync不在已交保证内 |
| P0-03 A-CHAIN-001：非法链不爆栈/不假恢复 | `TranscriptChain`与SessionRuntime组合history校验，cycle/duplicate/orphan/branch拒绝，迭代处理深链 | `A-phase1-persistence.spec.ts` 四项包含12000层链，原四种facade恢复事实一致 | 条件性链入口已交，原审查没有定位默认生产chain caller；不扩为运行时所有链行为声明 |
| P0-03 A-SESSIONPATH-001：logical/durable身份一致 | ProjectSessionStorage、SessionList、ProjectSessionTranscriptReader、NodeSessionSearchPort按原durable ID验证，保留legacy文件名并拒绝sanitize碰撞 | 主/child碰撞native七项；list/full/digest/search四文件12/12；E native Gateway alias/fork/delete/rename准入 | 已交当前native路径及selected reader回归；外部provider内部路径不因native拒绝策略自动认证，无迁移/合并旧日志 |
| P0-03 A-RESTORE-002：坏历史不ready/原件保留 | `ProjectSessionStorage.ts:384-398` load→diagnostics/session/envelope/domain/ledger校验→hydrate/restore；reader/list同门禁 | A坏JSON/中段损坏/重复/混合身份；E.md:331-335七项中duplicate ID/sequence/cycle经submit/read/portable export/native archive/fork/replacement/rename/delete原件不动 | 本地准入证据已交，早期“Gateway矩阵未补”已过时。截断/IO仍按原diagnostics拒绝，不repair、不把checkpoint当权威 |
| P0-03 A-RESTORE-003：cursor不回退/原domain保留 | `SessionRuntime.restore/restoreState` 拒绝旧cursor覆盖；E Factory先旧Handle完整drain/dispose再新storage.restore，删除previous cursor及initialMetadata覆盖 | A restore门禁；E ack/title/nativeCost reload；E.md:351-357开放原turn/step与失败generation rollback两项通过 | 原turn/step本地Gateway缺证已补，不再等待；其他compaction/question/permission/inbox开放态和全跨进程domain组合尚未由该两项证明，不伪称恢复旧业务执行 |
| P0-03 A-REPLACE-001：坏journal/无关accepted不误commit | NodeProjectSessionReplacementPort存在坏journal即拒绝并保留；prepare/finalize/recover同writer锁，源与目标事实完整核验 | A malformed/owner-live/rollback；E.md:331-335 malformed/missing-backup/unrelated accepted；E.md:337-347独立Gateway三进程prepared/accepted×正常退出/SIGKILL四项 | 已交这些准确子矩阵；SIGKILL点writer已释放，不等于活跃writer任意崩溃接管。完整跨进程损坏组合未认证。E timeout测试现await原finalize settled后查artifacts/lock，E.md:318记native17通过，取代旧同步窗口缺证，保留A旧29/30失败史 |
| P0-03 A-OPLEDGER-001：live/cold冲突一致 | sessionOperationLedger同终态幂等，异unknown/known拒绝；仅同stream且水位不退的明确unknown→known | `A-phase1-ledger.spec.ts` 三项，含native冲突history在runtime/checkpoint发布前拒绝；native/ledger/checkpoint16/16 | A原子条件已交；E query/sidecar路由消费原owner，真正跨进程sidecar所有中断组合仍不由本地ledger测试覆盖 |
| P0-03 配套P0-30 recovery-query兼容 | `readAgentProjectSessionTranscript` 本地options `replacementRecovery:none/legacy`，缺省保留legacy，字段不交reader；queryCommit/querySettlement纯原owner读取 | A query-recovery-compat七项（四种legacy参数形状与三个独立case）；E六处caller按原recover capability显式选择，已在本文件后续交付节登记 | 该最小方案已获README:227-229批准并实施，不能继续泛称整个query未裁决；外部自定义reader内部不因none自动获得纯读保证。显式恢复答复/rewind仍是写命令 |
| P0-04 A-PROJ-001：每cell来源/版本/水位与故障隔离 | SessionProjectionDriver逐cell asOfSequence；失败rebuild或删除，不发布旧cell；view/codec/onError均隔离 | `A-phase1-projection.spec.ts` 七项中的bad reducer/view/codec/diagnostic；checkpoint/version/anchor专项 | 已交原projection门禁；全局水位不能替代cell来源，E Factory使用同一validated storage projections |
| P0-04 A-REGISTRY-001/A-HYDRATE-001：注册可释放、hydrate无半发布 | Registry坏observer隔离并返回registration；driver先构建临时entries/cells再一次切换 | 同文件registry observer/disposal、hydrate失败完整旧snapshot/checkpoint保留，原155/155有对应运行记录 | 已交；不将注册名存在当初始化成功，失败不能影响其他cell |
| P0-04 A-RESTORE-001：facade恢复/读取同事实 | SessionRuntime.includeRestoredEntries核验重复payload/组合history；Jsonl/InMemory/Recording/Fanout恢复与read一致 | `A-phase1-persistence.spec.ts` facade/深链；projection checkpoint恢复与native重开 | 已交原四facade条件；source history仍是事实源，不从metadata/checkpoint补造事实 |
| P0-04 A-META-001：update/tail串行与live/cold一致 | `SessionMetadataStore.ts:81-119` 在owner tail内取最新状态，候选先固定；close封新写并等已排队保存 | A metadata/tail；E native ack gate、rename/tag、删除旧initialMetadata seed；本文件“消费E metadata/ack联合补交付” | 已交本地native条件；title辅助失败不得重写主turn结果，title provider/原保存drain由下述P0-18释放边承担 |
| **P0-04 A-USAGE-001：nativeCost投影，不是P0-17结算** | `AgentTranscriptProjections.ts:302,533` turn-summary version2保留nativeCost；`AgentSessionState.ts:41` fallback；WebHistoryProjections:212保留最近turn，settlement entry不再累计进turn summary | 原live/replay/checkpoint/旧版本/native JSONL/session fallback；本轮增强原两项明确两turn累计0.75、web latest0.5，live/checkpoint/cold一致，2/2通过 | A本地投影条件已交。**仍缺同一native模型计费事实贯通M13 collector→turn result→A summary/web→cold的联合断言**；不是再实现P0-17结算或将web latest误改累计。C负责真实collector/计费来源，B负责turn usage，E负责host/transport生产组合 |

Host Transcript/ContextStore交接另按实际代码核对：A `CommitReceipt` 只确认原保存；B独占 `ContextStore.ts` 与 `loopContext.ts`，后者先预校验/保留revision、await原receipt再apply，unknown栅栏阻止后续写入和投影，save成功但apply失败仅保存原候选/receipt以便 `recoverCommittedProjection`，该恢复函数没有持久写能力。`ContextStore` 在校验完候选及source/tool pairing后才原子发布messages/revision/receipt，observation仅记录副本。B.md:88记 `phase1-context-commits.spec.ts` 12/12，覆盖原receipt恢复零重存、revision竞争、真实JSONL raw suffix到模型投影且工具execute=1；本轮只读复核该测试与 `context-store.spec.ts`，未代写/代跑B文件。不得用A projection汇总替代B ContextStore，也不得将Context保存成功解释为未知Transcript已确认。

#### 分配给A的P0-15–18宿主子边

| 原子条件 | A当前实现/既有证据 | 未完或准确交接边 |
| --- | --- | --- |
| P0-15 原父execution/signal/deadline，不另分配prepared身份 | TurnRunner保留原execution，A ManualCompactionController/durableContextRuntime用原recorder operation；title/suggestion与Memory binding保留父身份及deadline。A/B compaction26/26、title39/39、memory29/29、独立memory10/10及deadline单项1/1 | prepared generation/materialize/judge/budget算法归C/B/E；A不将上述host透传称P0-15全通过，缺身份的新native auxiliary零发送 |
| P0-16 host提交/释放不越过drain与终态 | 原recorder单次terminal、unknown不写确定failed；TurnRunner title原Promise及metadata保存先drain再writer/Loop；session/child memory.dispose必须await | A title-drain、lifecycle、memory gates已交；C拥有每send attempt/iterator drain，E拥有transport/generation lifecycle。非合作外部调用保持pending，无强制有界结束保证 |
| P0-17 原Host Transcript唯一冷settlement owner | `AgentSessionEventRecorder.ts:135,172`、ModelInvocationSettlement校验、InMemory/JSONL/native query；identity五字段同账幂等/冲突拒绝；replacement保留账单。native Router只在writer显式query能力时接该owner；durable wrapper只转发settle/query，不暴露auxiliary consumeAccounting | A model-settlement6/6、native7/7、persistence12/12及native/legacy28/28已交；E cold主+summary原owner组合1/1。C拥有cost/source/attempt/stats，E拥有wire协商/query和SDK scope；旧strict peer/外部backend未声明能力不认证。C新增native-collector-host测试源码已见，但不能把文件存在当已通过，更不能当已覆盖A-USAGE同事实联合门禁 |
| P0-18 title/suggestion/summary原选中plain port与单consumer | AgentSessionRuntimeBundle selected plain port绑定，title/suggestion原父execution独立invocation；compaction binding消费同原settlement。title普通失败best effort不改主结果，清理失败保留；无第二Router/账 | title39/39、补auxiliary失败1/1、compaction/settlement组合18/18及E实际summary/cold证据已交。C拥有judge/provider adapter，E实际judge CLI2/2是fixture；不外推真实provider计费 |
| P0-18 turn/child Memory独立绑定及完成屏障 | SessionMemoryModelBinding单次绑定原selected plain port；主/child用各自cell与原child writer；prepare→drain→settle→strict consumer；Handle关闭先await binding | A memory/bundle29/29；E CLI retrieval2项与reload/child子集3项；B native retrieval timeout/late-success屏障已交，不再沿旧race缺口等待。B服务与E装配归各owner，A不复制parent cell或补第二consumer |
| P0-18 独立background Memory真实admission | IndependentMemoryOperation restore新native session→durable start→callback→全部调用drain/settle/consumer→真实terminal→sink.flush→storage.dispose；失败unknown不重放。A10/10及strict已交 | **E现已消费factory**：E.md:1170-1190记录同generation Router/storage/controller/lease、retire/shutdown、三gate和真实service heartbeat/dream源码组合17/17，随后controller入口单项1/1；取代前节“E尚待接线”。但使用test-only source loader，正常package exports仍指旧lib；按README由B出隔离原exports产物、E再验证正常包解析，本项整体仍部分完成 |
| 原Hook/公共host辅助边界 | A四种host Hook透传真实parent identity，缺任一run/operation不伪造；原hook顺序/失败identity三项测试与本文件既有交付保留 | HookRuntime/AsyncHookRegistry/公共host归E，Loop plugin归B。父identity透传与同实例cache不是durable hook确认，跨重启exactly-once未实现，不能把此缺口转成A新增账本 |

#### 本轮实际增量验证与结论

本轮只增强 `tests/session/A-phase1-projection.spec.ts` 的原nativeCost两项，新增typed Web token-usage断言，防止把session累计0.75和最近turn0.5混为同一语义。实际命令：`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec --test-name-pattern='native cost survives|native JSONL reopen and session projection' tests/session/A-phase1-projection.spec.ts`，**2 pass/0 fail/0 skip，exit0**。定向 `pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop tests/session/A-phase1-projection.spec.ts` **exit0**。两个untracked文件均使用 `git diff --no-index --check -- /dev/null <path>` 全文检查，无whitespace诊断（exit1仅表示有diff）。不把此前七项/155项计成本轮重跑。

当前A本地原子条件与指定宿主实现已交，但不关闭整组或阶段1：A-USAGE同事实跨M13/turn/A投影联合验证仍缺；独立Memory正常包解析产物门禁仍待B/E；外部provider、旧严格peer及上述精确未覆盖矩阵保持缺证。没有把这些限制扩为新功能、自动残锁接管或额外持久账本要求。原goal实查仍 `blocked`（tokensUsed219828、updatedAt1792393198），未调用update/create，不借旧状态停止已授权工作，也不虚报complete。无commit/push/deploy/shared dist/lib、无跨写B/C/D/E或Desktop checkout。

### 2026-10-20 P0-11 Hook跨重启确认最小合同（只读方案，待协调锁定）

先纠正当前依赖：协调已交E牵头M13→turn→A summary/web/cold同事实组合；E.md:1192起的正常exports隔离编译包专项已报9/9，原source-loader不是当前Memory阻断。共享checkout旧lib未更新仍是产物事实，不再据此否定已通过的正常包解析验证。本轮只读生产/测试/权威文档，仅追加本A.md，不修改持久schema、E/B/D文件，不跑旧green或实现提案。

#### 权威依据与当前能力差距

- `phase-0-work-items.md:112-118,329,1395,2662,2792` 原P0-11要求scope、invocation与一次性证据；调用方触发，M09执行。`agent-runtime-internals.zh.md:180-196` 区分host turn与Loop iteration，Start/End只由host触发，同名不同scope不混淆，observer不能覆盖hook决定。
- `lifecycle-units.zh.md:25-31,51-61` 当前单finalization Promise只证明本turn实例最多一次，unknown不写确定结果；unit subscription/事件不是每hook持久确认。`extension-session-contract.zh.md:10-12,26-38` 与 `module-entity-contract.zh.md:300-308` 要求旧generation排空、unknown查原owner、不盲重试。EXT-02/03/05本身是注册/回滚/卸载条件，不等价于任意外部副作用exactly-once协议。
- `pilotdeck-module-communication-sop.zh.md:5-13` 与 `agent-runtime-contract.zh.md:199-201`：run/operation逻辑身份与request尝试分开，收据和业务entry同次写入，断连先查原owner，completed观测不授权重执行。不存在要求外部HTTP/command与本地日志共同原子提交的现成保证。
- 当前 `extension/hooks/protocol/input.ts:4-33` 的execution有parent session/turn/run/operation及可选request/message/idempotencyKey，明确不是handler收据。`HookRuntime.ts:161-274` 用matchHooks顺序执行；hookName只有pluginName:type，同类型多个配置会同名，settings无每项稳定注册ID。Callback/Async registry的generation是进程内数值，不能跨重启作身份。`once?`配置也不能当作已存在的durable去重实现。
- A `TranscriptEntry.ts:33` 的runtimeCommit只有receiptId/operationId/owner/input；`CommitReceipt.ts:82-179` 能确认完整draft或后缀，不能证明外部handler执行。现有model settlement仅为模型账单，agent_loop_operation_*仅为sidecar执行operation，二者都不能伪装成hook结果。当前没有hook领域entry/query/域校验；仅新增一个“完成收据”仍不能区分崩溃前是否已调用handler。

#### 建议owner与三层身份

**建议原session Host Transcript是唯一持久事实owner，M09 HookRuntime是执行准入owner，A/B原触发者拥有dispatch的因果身份。** A提供只含JSON候选及receipt的窄record/query端口，E将它绑定到该session独有LifecycleRuntime/HookRuntime；禁止复用parent/其他session binding或全局“最后一个recorder”。不新增文件数据库、Gateway hook ledger、RunRegistry镜像或第二retry层；可有从完整Transcript重建的内存索引和在途Promise，但没有独立确认权威。

| 层级 | 必需身份/来源 | 不得混用 |
| --- | --- | --- |
| parent operation | 原host提供 `{sessionId,turnId,runId,operationId}`；原idempotencyKey仅保留为父关联 | 不能把parent operationId/idempotencyKey作为全部hook去重键；不以turnId推断缺失run/operation |
| 一次dispatch | 原触发者在进入调用前分配并保留 `dispatchId`，另带 `origin:{scope,stage,iteration?,occurrence}`；parent+origin与dispatchId一一绑定。host的SessionStart/Setup/UserPromptSubmit/SessionEnd各独立slot；Loop同iteration同stage可多次进入，故还需occurrence | requestId/messageId仅传输投递身份，可变化；connectionGeneration与进程内unitInvocationId不替代durable dispatchId。不同iteration、stage或occurrence即使payload相同仍不同dispatch |
| 一个匹配hook | E冻结该dispatch的完整有序匹配manifest；每项 `{hookInvocationId,registrationSlot,hookType,pluginId?,displayName}`。registrationSlot为冻结settings中的event/matcherIndex/hookIndex及该配置绑定身份；callback还记录本次所选registration token | displayName、callback.name、plugin:type不是唯一键。相同名字的两项分别有独立hookInvocationId；重启查询使用原manifest，不能按新settings重新匹配/按当前index解释旧项 |

dispatchId建议由触发者UUID一次分配，原重投保留；origin是精确因果与冲突校验，不是仅parent加event的合并键。A/B不能在重启时靠重跑程序和复位计数“重建同一dispatch”；冷查询按原dispatchId或已持久parent+origin查询，身份丢失/冲突即unknown或拒绝。Loop的iteration/occurrence由B私有调度器提供，**不放回可供插件修改的LoopSnapshot执行对象**；观察unit UUID可关联但不是持久owner。新明确调用是新dispatch，不能用换UUID的方式将旧unknown伪装为可重试。

manifest内保留用于语义比较的JSON hook配置候选、原event/matchQuery/baseInput/payload候选及允许的选择依据；不序列化env快照、函数或句柄，不另加内容摘要算法。callback绑定用host生成的opaque注册token与slot定位；重启不执行该token。重投时从原manifest比较稳定候选，配置变化不得给旧dispatch换handler；纯query不要求当前配置仍存在。首次manifest发布后不得因reload新增/重排条目。

#### 最小拟议持久事实与窄能力

以下仅是待锁定schema草案，尚未增加类型或API。建议两个领域entry kind，而非复用agent_status_message、metadata或model账单：

1. `hook_dispatch`：`schemaVersion:1`、parent身份、dispatchId、origin、`phase:"admitted"|"completed"`。admitted含上述完整冻结manifest与候选；completed含完整dispatch结果（原effects/messages/blockingErrors/nonBlockingErrors和可序列化诊断）及未执行项的明确skip原因。无匹配项也保存空manifest和确定空结果。completed只能引用原manifest及全部已准入handler的已确认结果，不得把缺失结果当skip。
2. `hook_invocation`：同parent/dispatchId加hookInvocationId/slot、`phase:"admitted"|"returned"`。admitted是callback/command/http/prompt/agent真正调用前的durable门禁；returned保存原执行器归一的输出/outcome及可序列化错误描述，不能改变既有block/非阻断失败语义。returned的“confirmed”只说明这份结果已保存，不保证远端副作用已提交或已撤销；timeout/cancel仍保留外部效果不确定性。

复用 `commitTranscript` 原确认机制，各phase拥有不同本地提交operation键，例如结构化编码 `["hook",dispatchId,hookInvocationId或null,phase]`，不是覆盖parent operationId。receipt照旧从本条entry取得精确entryId/sequence/recordKind，不扩CommitReceipt confirmation枚举。A query读取原writer/backend的完整validated日志并重建phase状态，检查同身份同内容幂等、异内容/异manifest/乱序/重复冲突拒绝；错误/坏尾/不完整历史reject，缺能力不能返回“从未执行”。append确认失败仍原CommitResultUnknownError，不自动补执handler。

拟议本地接口形状为 `HookConfirmationPort.record(fact): Promise<CommitReceipt>`、`queryDispatch(identity): Promise<HookDispatchQuery>`（dispatch结果包含各manifest项状态）；kind及query JSON类型可由A新增 `src/session/events/HookInvocationConfirmation.ts` 唯一提供，E只import消费。writer新增可选query能力，由A的native/in-memory实现；仅native validated完整日志能声明durable coverage。E的LifecycleRuntime新增可选session单次绑定入口，例如 `bindHookConfirmation({sessionId,port})`，A在原AgentSessionRuntimeBundle创建原recorder后绑定到**已选中且声明支持的该session lifecycle**，不在外部无能力port上强装wrapper冒充每handler门禁。

执行顺序：固定dispatch/manifest→确认dispatch admitted→每项检查原signal/generation→确认该hook admitted→调用一次原执行器→等执行/cleanup真实结束→保存returned→才允许下项或发布effects→全部完成/明确bail后保存dispatch completed→返回调用方。先前handler已执行但returned保存unknown，后续项不得继续；不能被普通nonBlockingErrors捕获后返回成功。started/response bus仍是观察副本，不能推进确认。持久admission与真实调用间再次取消时可明确保存“未调用/跳过”的结果，不能把已进入执行器后cancel标成从未执行；崩溃窗口则unknown。

这里的async output只能确认“本次执行器返回deferred handoff”，记录原external async reference并标 `completion:"deferred"`；不得说远端hook已完成，不恢复AsyncHookRegistry里的Promise，也不凭新进程generation接纳旧completion。完整deferred最终结果跨重启确认不在该最小同步dispatch协议中，cold query返回pending/unrecoverable外部等待的明确范围，零自动重放。保持原async兼容分支，不暗中将external reference当hookInvocationId。

#### 查询状态与零自动重放规则

| 原owner查询到的事实 | 可以回答什么 | 本次请求/重启后的动作 |
| --- | --- | --- |
| dispatch completed及相应returned都完整合法 | 已确认原结果；同身份同候选返回原结果和精确receipt，未知外部效果仍按原outcome说明 | 只恢复结果交付，不调用handler；effects是否已应用由B Context/各业务owner确认，不能恢复一次结果就再次写Context/授权 |
| 有hook admitted，无returned；或仅部分handler returned | 至少已准入，可能已经执行但未确认；不能证明已执行，也不能证明未执行 | 返回result_unknown并列原dispatch/每项状态；已返回项不重做，后缀不自动继续，禁止整个dispatch换ID重跑。若进程内原Promise尚在，可只等待原Promise，不创建第二执行 |
| manifest中某项没有admitted且原owner已排空/持锁查询验证完整 | 该项从未准入本确认协议；若前项block/取消可由completed中的skip原因确认 | 冷query无副作用；重启不自动准入后缀。原仍活着的首次dispatch可以按原signal/generation继续，这与恢复重放不同；人工/上层新工作必须明确是新调用，不能借此重试旧unknown |
| 没有dispatch admitted | 仅无记录不能跨重启证明从未执行；本最小方案不另增coverage epoch事实，因此冷查返回unknown/not_found且明确不表示never-executed。只有上行“已确认manifest内缺该项admission”的完整owner证据可回答该项未准入 | 初次命令由原触发者明确标明首次调用，并由原owner在排他门禁内首次准入；纯query绝不执行。缺首次身份依据、legacy/删除裁剪/缺能力均不允许冷启动自动补跑 |
| entry存在但回复丢失/持久确认丢失 | 纯query查到完整原fact即可恢复该phase确认 | 若仅admitted物理已写但调用方没取得准入确认，handler实际未调用也仍不能由冷日志证明，保守unknown；若returned/dispatch completed已写，零调用恢复原结果 |

不新增自动reconciliation命令。若外部系统有自身幂等键/query，将来必须由对应执行器owner按原身份取得明确证明才能追加核对事实；本轮不承诺任意command/HTTP/callback副作用exactly-once，不做远端事务或跨系统回滚。replace/rewind若移除hook确认会重新打开重复风险，A须像保留model settlement一样验证保留所有既有hook admission/returned/dispatch事实；不能只保护成功结果而删unknown准入。冷查询不能依靠被压缩的对话窗口或checkpoint缺记录推断未执行。

#### 准确入口与整文件writer建议

| writer | 实际入口及建议整文件范围 | 交付边界 |
| --- | --- | --- |
| A | `src/agent/session/AgentSession.ts:226,238,253`、`src/agent/turn/TurnRunner.ts:248` 的四种host触发；`AgentSessionRuntimeBundle.ts:152,196` 原recorder/选中lifecycle绑定；`AgentSessionEventRecorder.ts`；`src/session/transcript/{TranscriptEntry,TranscriptWriter,InMemoryTranscriptWriter,JsonlTranscriptWriter}.ts`；`src/session/events/{SessionRuntime,SessionDomainValidation}.ts`；`src/session/storage/ProjectSessionStorage.ts`；`src/session/replacement/NodeProjectSessionReplacementPort.ts`；拟新增 `HookInvocationConfirmation.ts` 及A专属测试 | A唯一写原持久schema/transition/query/receipt/replacement保留与host dispatch身份。核验live/cold同事实、不新增ledger；是否需要barrel导出在实施前登记最小文件 |
| E | `src/extension/hooks/protocol/input.ts`、`src/lifecycle/protocol/payloads.ts`、`src/lifecycle/runtime/LifecycleRuntime.ts:41`、`src/extension/hooks/execution/HookRuntime.ts:161,260,284`；必要CallbackHookExecutor注册token；`src/agent/modules/lifecycle/hostLifecycleRuntime.ts:40`、`src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts:497`；`src/agent/modules/protocol.ts`；`src/cli/{SessionInteractionBundle,ProjectSessionRuntimeBundle}.ts`；E专属测试 | E唯一写可信可选dispatch字段、M09 manifest/逐handler门禁、单次绑定和真实CLI装配、wire能力/query与unknown映射。已有module_call缓存保留为交付优化，不能另建持久store。协议schema文档若需能力声明变更亦E唯一writer |
| B | `src/agent/loop/lifecycleDispatch.ts:16`、`src/agent/loop/plugins/builtin/hostAdapters.ts:10-49`、`src/agent/loop/plugins/LoopPluginRuntime.ts:139-159,230` 与B专属测试 | B唯一写Loop stage/iteration/occurrence dispatch身份，可信内部传递原execution；hostAdapters目前使用去除execution的snapshot.input，新的绑定应从原frame/私有调用环境传递，不能从插件可写payload推断parent。unknown原样上行，不把确认失败变普通插件stop。重交付effects不等于重新apply，Context仍由B原owner决定 |

整文件按既有owner保留，以上为请求协调锁定后的建议范围，本轮均未写。A/E公共类型先落准确合同再并行消费，不能同文件分段并写。E若需transport `dispatch`之外新增 `query_dispatch`，在原lifecycle manifest显式协商 `hookConfirmation:1` +方法能力；只序列化parent/dispatch/origin，不传port或env。`HostLifecycleRuntime`当前每次生成requestId，必须保留独立dispatchId到payload并由host校验，不能靠新requestId找回旧执行；query后不默认再dispatch。

范围不能虚报全scope：`src/tool/execution/ToolRuntime.ts:500-531,571` 的tool/permission/FileChanged调用目前没有可信HookExecutionIdentity；`SessionInteractionBundle.ts:205,249,325,339` 也有会话/配置/文件通知入口，缺真实turn/run/operation时不得借最近turn。上述A/E/B最小方案先明确声明仅四host turn触发与B Loop触发支持新确认；其他入口维持legacy并在能力/查询中报告不支持。若协调要求P0-11一次关闭全部tool scope，须另锁D原ToolRuntime/context身份传播writer及E绑定，不能由A/E跨写D或为其捏造parent。此次不派新增独立后台admission，不扩大已登记依赖。

#### 最小跨重启验证（批准实施后执行）

1. 原生JSONL+两个独立Node进程：第一进程同parent下两iteration/同stage多occurrence，各dispatch匹配两个同名callback；每项独立handler计数与receipt。正常释放原writer后第二进程查询，原结果/序列/manifest一致，零handler调用，request/message变化不改变逻辑身份。
2. handler已返回、returned/dispatch completed已落盘但回复丢失：进程退出后query恢复同结果和receipt；同ID异payload/manifest、跨session/turn/run/operation、错hook slot全部拒绝/不命中，不能回当前settings重选。实际TCP丢回复包含独立进程重建owner，不能只沿用现B同实例cache测试。
3. 故障切点分别为dispatch admitted后、hook admitted落盘但未调用、外部计数已增加但returned写前、returned写后ack-loss、两个handler之间。第二进程分别看到未准入/unknown/confirmed，已有handler不重做、后缀不自动继续、无假success terminal。SIGKILL若留下活跃writer锁必须按现有拒绝策略报告busy；另以明确释放writer的失败退出测试纯恢复，不自动删残锁冒充通过。
4. 原signal取消/bail与generation替换：逐项门禁前后各一个gate；未准入项不启动、已启动原Promise/cleanup/确认完成前不关writer，旧结果不写新generation；bus/logger抛错不改变确认，持久unknown不被当普通nonblocking结果吞掉。
5. history坏尾/冲突/裁剪拒绝查询；旧host缺query/旧peer无能力明确unsupported；replacement不能丢任何已准入或已确认hook事实；无匹配项保存确定空结果。deferred只确认handoff，重启不复活注册、不发送远端callback，不宣称async外部完成。

以上用本地可计数callback/command与真实native storage/TCP证明受控合同，不外推任意远端副作用exactly-once。本轮未新增测试或运行上述门禁，只完成源码/条款与接口方案；本untracked文档经 `git diff --no-index --check -- /dev/null docs/plan/phase-1/A.md` 全文检查无whitespace诊断（exit1仅表示存在diff）。get_goal仍原 `blocked`（updatedAt1792393198，tokensUsed219828），未更新goal、不提交推送部署或写shared dist/lib。当前交付为待协调锁定的最小实施方案，不是P0-11完成。

### 2026-10-20 P0-11 原始条款范围复核与前节方案降级

本节只裁决原P0-11来源及当前最小缺口，优先于上一节将“跨重启逐Hook确认缺失”当作必做阻塞项的解释。**原附录E-02/08/09/22、LU §1–5和EXT-02/03/05没有明确要求逐handler durable admission、Hook结果跨宿主重启恢复或新增持久entry kind。** 前节把一项未提供的恢复能力提升为当前必需实现，超出了找到的原文依据；该判断在此纠正。前节保留作历史、条件性未来方案，不构成实施授权，不再据其要求新增 `hook_dispatch` / `hook_invocation`、HookConfirmationPort、wire query、replacement保护或tool/background admission。

#### 原文要求与非要求

| 原始来源及准确位置 | 原文明示的要求/边界 | 本次范围裁决 |
| --- | --- | --- |
| `phase-0-work-items.md:112-118` P0-11 | 旧generation不写新状态、未返回create资源清理、serial取消停止后续项、共享bus由装配owner释放；补handler重入与hook一次性证据 | 修复生命周期与补真实调用证据；不能仅由“一次性”推导永久保存每个handler结果 |
| 同文件`:2662-2664`，附录E/coverage:L166 M09.a.2 | “证据不足：组合dispatch=1，不足证明全scope/真实丢回复不双触发”；补触发入口/同名不同scope/丢回复次数；原行明说证据不足不能直接推定缺实现 | 原operation重交付不重复触发、合法scope不合并均须验证；未指定宿主进程重启、持久admission或新schema |
| 同文件`:2792-2794`，附录X10 | “调用方触发/接收block/throw，E执行，不自动retry”；承接原差距，不扩关联全包 | 调用方/执行方保持原职责；未知结果不能通过业务重跑来弥补交付丢失 |
| `agent-runtime-internals.zh.md:182-196` M09 | host turn与Loop iteration分开；M09.a.2“一次hook invocation身份”；同名不同scope不混淆、Start/End不双触发 | 需要可区分实际调用的身份与作用域证据；没有规定每个matched handler必须有持久ID或收据 |
| `lifecycle-units.zh.md:9,11` | “host.lifecycle”只代表桥接处理器，SessionStart/Setup“不展开为每个hook”；“本协议是进程内契约”，未新增持久化事件格式 | 不能把unit invocation合同直接扩成每个HookRuntime匹配项的持久日志合同 |
| 同文件`:25-27,53-59,100-104` | 单次finalization Promise；unknown不提交确定终态；同unit每次调用独立invocationId，迭代/重试/Steer中允许再次执行；缺省runId只作观测 | 不重复同一收尾，不将同parent/event下不同真实调用错误去重；观测UUID不能冒充业务持久身份 |
| 同文件`:132,167-169,194,198` | snapshot没有execution；unit事件不持久业务；“协议不新增宿主进程崩溃后的exactly-once保证”；崩溃不保证事件配对；事件仅进程内且无历史回放 | 原文明确限制崩溃/历史保证，不能反向认定新durable协议是LU §1–5的强制前置 |
| `extension-session-contract.zh.md:30-38` EXT | 同scope重名规则、部分失败逆序撤销、停止接单后排空、迟到结果不进新scope；composition不承担工具/模型重试，断连unknown归业务owner | EXT-02/03/05是注册/资源生命周期约束，没有逐Hook结果恢复要求；STATE插件快照和IN输入恢复不能移借为Hook结果日志要求 |

#### 四个E finding逐项裁决

以下“当前实现”是本轮读源码所得；运行结果仅引用E既有交付，不声称本轮复跑。原issues中的历史confirmed/未修复文字不改写，当前修复状态单独列明。

| finding原文位置 | 原问题与最小义务 | 当前实现/已有证据及剩余范围 |
| --- | --- | --- |
| `E/issues.md:72-76` E-02 | 旧registration.dispose删除同ID新代；“无法恢复响应”指被删除的当前进程pending注册。最小修复为对象/代次identity guard，覆盖两种销毁顺序及complete/cancel | `AsyncHookRegistry.ts:66-83`为每次注册复制对象，旧dispose只在map仍指向该对象时删除；E Hook测试有replacement及同对象复用。无此原文依据要求重启恢复AsyncHookRegistry或持久pending |
| `E/issues.md:128-142` E-08 | 子HookRuntime关闭借入的共享bus，丢失volatile投影，业务response仍返回；`:136`明确停止consumer后不要求继续广播 | `HookRuntime.ts:69-70,119-120`只关闭自有bus；借入bus由composition负责。既有borrowed-bus/interaction证据适用。此finding不是持久业务日志丢失，不能以补durable store作为最小修复 |
| `E/issues.md:144-156` E-09 | serial边界取消后仍接纳下一项；`:150`要求未开始项停止，已开始项按executor原取消/unknown语义排空；`:152`明确单次dispatch不等于真实丢回复全域验收 | `HookRuntime.ts:168-169`逐项检查signal/state，既有active/preabort/queued及bail测试；不统一改写command/HTTP/agent/prompt已开始后的不同outcome。跨adapter取消信号是否实际到达仍应按调用边验证，不能由本地callback测试外推 |
| `E/issues.md:433-447` E-22 | registry先disposed，active executor后返回async declaration导致run抛错；最小修复是先停接纳、等run安全结算再释放registry，或显式late-result/unknown收口 | `HookRuntime.ts:104-126`先draining并await callback/inFlight，再dispose registry及自有bus；既有late-async/dispose/queued测试。原要求没有逐handler durable admission；也不要求把外部async任务重启复活 |

E当前交付记录 `E.md:311-319`保留首轮反例0/2与最终六文件56/56（其中Hook15），不能累计成额外运行；`:493-505`为可信可选execution复制/验证及5/5，明确未改wire/持久格式。上述四个历史反例已有对应最小修复及定向证据，本轮未发现需要用新durable协议修复的同一缺陷。真实provider、全部scope及跨进程取消的既有缺证仍按准确范围保留，不能据此宣布整项P0-11完成。

#### unknown规则仍适用，但不自动产生新持久schema

`extension-session-contract.zh.md:13`要求未知结果先核对原operation，不自动重放副作用；`module-entity-contract.zh.md:300-308,314-315`要求取消不冒充撤销、原generation保持到结算、同逻辑operation保留身份、只在已知未执行/可证幂等时由指定owner重试；收据应说明确认范围，并无隐含全局exactly-once。`pilotdeck-module-communication-sop.zh.md:5-11`也要求断连查原owner、无法确认保持result_unknown；其中runtimeCommitReceipts指persist_message/commit_compaction，不能套用为所有lifecycle.dispatch都必须新增持久entry。

因此，原owner仍存活并有原结果时应交回原结果；原结果/外部效果无可用确认能力时必须保持unknown，查询能力不存在则明确unsupported/不完整及其边界，不得说从未执行、确定成功或自动重跑。保留“不确认、不自动重放”可以满足这一约束；它不等于承诺跨重启恢复完整Hook结果。若将来产品另行要求跨重启结果可恢复，才需锁定持久owner、原身份、能力与schema；前节仅供届时讨论，不能先行扩入tool/background。

原E-03（`E/issues.md:78-84`）确有已终态相同operation再次执行factory的反例，属于M17原operation准入门禁；即使副作用包含Hook，也应先修/验证原门禁，不能因此要求每个matched handler另建durable ledger。B现有 `tests/agent/loop/phase1-hook-operation.spec.ts:15-98`通过真实loopback TCP丢弃一次已完成回复、重连并重投同一module_call，断言callback/factory/model各1；它证明同一存活owner的交付恢复，不能称宿主重启恢复，但这一限制本身也不使测试无效。

#### 当前可定位的小缺口与准确下一步

1. **B本地host.lifecycle接线缺口，源码已确认，尚无本轮运行反例。** `assembly.ts:35`直接装配hostAdapters；`LoopPluginRuntime.ts:235-236,418-423`对其传入已去掉execution的冻结snapshot，仅policyHook获得私有能力绑定。`hostAdapters.ts:10-12,42`再将`view.input`交给LifecycleDispatcher，而后者`:21-42`从`input.execution`取原run/operation及abortSignal，故本地此边没有传入已批准的原身份和原取消信号。注释声称保留execution与实际代码不符；这使“A/B原trigger均已传播”的全称结论不成立。原M09要求调用可区分，未强制此信封具体字段；此处是已批准最小信封接入不完整，不是原条款强制durable admission的证据。修复应由B在现有可信内部frame/闭包能力中传递必要identity/signal（类似既有policyCapabilities私有绑定），同时覆盖StopFailure；不得把execution加回外部LoopSnapshot、信任payload或新增持久schema。定向验证应观察本地LifecycleRuntime收到原身份/signal，并在首handler阻塞时取消，证明后项不启动；这是待B交付，不是A本轮实施。
2. **TCP路径与本地路径分开。** `hostLifecycleRuntime.ts:40-62`发module_call时保留构造时binding，E dispatcher从原call/host turn重建信封，故B既有TCP丢回复证据不被上述本地缺口推翻。A四host hooks已有 `A-phase1-hook-identity.spec.ts` 原submit身份/顺序与失败收尾证据；不能用这两类证据代替本地Loop bridge测试。
3. **剩余证据按原M09/EXT补，不先发明实现。** 对实际触发入口、同名不同scope、同event合法多iteration及block/throw/取消/旧代逐项判断：有反例才做所属owner最小修复，仅证据不足则补对应调用计数/作用域验证。displayName碰撞或没有每handler持久ID本身不足以判原合同违规；LU unit invocation不等同HookRuntime每个匹配handler。E已有同parent同event两次dispatch正常执行的5项身份测试记录，不能将parent key用作全局去重键。

本轮只追加本节到A.md；未改生产、测试、E/B/D文档或公共schema，未运行代码测试，未新增entry kind/API/tool/background接纳，未提交、推送、部署或写shared dist/lib。保留前节历史及所有既存dirty内容；不以本次范围裁决宣布阶段1或P0-11整体完成。

### 2026-10-20 P0-11来源表完成与B正式交接

协调已实读 `LoopPluginRuntime.snapshot` 去除execution及 `hostAdapters` 的普通lifecycle/StopFailure两处调用，确认上一节本地接线缺口，**正式交B原owner修复可信私有execution传递，包含StopFailure**。沿用API v2 snapshot隔离，不新增持久schema。A不重复修改B文件，不再推进前节Hook持久协议。此为协调已分配、等待B实现/证据，不写成修复已通过。

| 来源子义 | A最终裁决与交接状态 |
| --- | --- |
| E-02/08/09/22与EXT-02/03/05 | 上节四行已分别映射原文、当前最小修复和既有证据；没有跨重启逐handler durable admission要求，不以新日志协议阻塞这些修复 |
| LU §1–5与M09.a.2/X10 | 保留进程内调用身份、host/Loop scope、原operation交付不双触发、取消与unknown/no-auto-retry；真实scope/丢回复证据仍按准确覆盖核验 |
| 本地Loop bridge execution/signal | 已交B唯一writer；普通lifecycle与StopFailure均从可信内部能力传递原execution，不能把execution恢复到外部snapshot或从payload提权。A仅消费B后续准确结果 |
| TCP与宿主四hook | 原binding重建与已有原submit身份/顺序证据保留；既有TCP重连不等于宿主重启，也不能替代本地bridge补证 |
| 前节durable候选 | 不属于本次P0-11必做或获批实施；停止扩展Hook schema、tool/background admission。整体完成仍由协调按原子项裁决 |

### 2026-10-20 P0-18 judge逐调用owner入口只读交接

已实读 `C.md:712-733` 的 `JudgeAccountingScope / resolveJudgeAccounting / forExecution` 提案，并核对当前生产源码。**A原recorder、settlement record/query和本地auxiliary consumer均有可复用符号；尚无将这些能力逐调用传给judge的resolver。** 最小接线应从已选中session writer的原recorder出发，绑定本次原host model prepare的parent，沿host-local Router调用传递；不能给project级judge工厂固定一个session settlementPort，不能按sessionId字符串查询“最近会话”。本节是准确方案/owner交接，未实现任何新符号。

#### 已有能力与真实调用入口

| 环节 | 当前准确符号/位置与可提供能力 | 需要保留的限制 |
| --- | --- | --- |
| 原writer与recorder | `AgentSessionRuntimeBundle.compose` `:135-155`先选`options.transcript ?? storage.transcript`，再构造唯一 `AgentSessionEventRecorder`。`:197-215`选external/dependency/native Router port；native分支的 `nativeSettlementPort.record/query`直接闭包调用原recorder | 当前nativeSettlementPort只在没有supplied model port且writer显式提供`queryInvocationAccounting`时创建。不能将supplied port无条件包上本session owner；内存writer也可有query，query存在本身不证明磁盘耐久/独立进程恢复 |
| 原持久record/query | `AgentSessionEventRecorder.recordModelInvocationSettlement` `:135-169`校验五字段/账单身份，同键串行query→同账幂等/异账拒绝→原transcript `model_invocation_settled`；`queryModelInvocationSettlement` `:172-175`直接原writer query | 无query时record明确拒绝，query为unknown；recorder当前不自带当前parent或disposed门禁。逐调用scope必须在外层闭包核对parent/生命周期，不能仅暴露裸record方法就声称scope已受限。复用现有entry，不新建judge账本 |
| 原selected plain port与consumer | 同bundle `:216-233`的`modelPort`保留selected port的`prepare/stream/settleInvocation/queryInvocationAccounting/consumeAccounting`绑定。native Router选项`:212`使用 `createAuxiliaryAccountingConsumer(() => RuntimeObservation.current())` | `createAuxiliaryAccountingConsumer`（`auxiliaryInvocationAccounting.ts:6-50`）只deliver本地完成副本，明确`process_local/unconfirmed`，不是M13 stats或持久确认。judge须先由原settlementPort确认，consumer可加“query同账后调用原consumer”的窄包装，不能替换为no-op或重复扣stats |
| 从session到host model模块 | bundle `:241,283-295`将`createDurableModelInvokerPort(modelPort,eventRecorder)`交`createSidecarModuleComposition`；后者`sidecarHostModulePorts.ts:180-198`调用 `createHostModelModule`。`durableModelInvokerPort.ts:16`的prepare原样委派plain port | judge不能走durable wrapper的stream：`:17-23`会录主step model_request/model_event。resolver应绑定plain port对应原owner，不能把主step recorder consumer借给辅助调用；durable wrapper目前也不提供consumeAccounting |
| 当前turn/operation与host prepare | `AgentLoopSidecarRunner.run`（`agentLoopSidecarClient.ts:315-348`）绑定原turn，再创建该次 `createSidecarDefaultModuleDispatcher`；`hostModelModule.bindTurn` `:34-75`只包路由metadata并委派。dispatcher `:130-144`用 `modelExecutionContext(call,options.input,原signal)`后await `modelExecution.prepare` | dispatcher helper `:573-590`从host input取session/turn、从原call取run/operation，从host execution取deadline/signal/sink；remote只提供invocation/metadata等数据，不提供recorder。E应在原已接纳的operation/call边绑定能力，不能从remote.context反序列化函数/writer，也不能仅凭任意传入的五字段找到owner |
| Router prepare到classifier | `createRouterModelInvokerPort`（`routerModelInvokerAdapter.ts:71-91`）在prepare内await `router.decide({sessionId,execution:context,abortSignal})`；`RouterRuntime.ts:463-473`再传给 `classifyAndRoute`；其`completeDirectJudge :78-87`先从parent创建child invocation再prepare | 当前 `RouterDecisionInput`（`router/protocol/decision.ts:69-86`）只有execution等数据，没有resolver。C需将拟议resolver作为显式host-local可选能力沿这条调用链传递，不塞入metadata、wire、外部plugin snapshot或project全局可变字段 |
| project judge发送端 | E `ProjectModelRuntimeBundle.createPreparedJudgeInvoker` `:105-115`使用原ModelRuntime直接prepare/stream并 `withInvocationAccounting(prepared)`，不重入Router | 当前没有settlementPort/query/consumer及transport-attempt回调接入，只是原prepared的进程内账。E新增逐调用`forExecution`后才可声明原owner绑定；不能把当前settle成功当成原Transcript确认 |
| attempt observer | `RouterRuntime.createRouterRuntime`内原`usageObserver`在`:219`选定，`:665-694`在executePrepared封装attempt去重、原pricing、`usageObserver.observeRequest`并finally交原accounting回调；streamAttempt `:1236-1244`收原`onTransportAccounting`数组 | **当前没有可供A注入的公开observeAttempt符号**。C须从同一选中usageObserver抽出窄能力，E direct judge收原transport facts，逐attempt一次交它；A不能另建collector、调用`router.execute`/`decide`递归judge或用auxiliary consumer冒充该observer |

#### 最小绑定形状与scope核对

A适合提供的是原bundle内的session-owner闭包，C adapter在**每次** `prepare({request,context:parent})` 内绑定为parent专属resolver，再把它沿 `RouterDecisionInput → ClassifyAndRouteInput` 交C；E sidecar路径的parent必须来自上述原handler/已接纳call，本地路径来自原host model调用。C生成child后调用resolver，E `forExecution(child,scope)`只获得本次能力。以下是拟议内部行为，不是声称现有API：

1. compose时只捕获该session的原recorder/nativeSettlementPort与选中plain consumer，不捕获某个“最近turn”。native能力门禁失败则judge统一路径在prepare/send前明确拒绝；supplied model port必须显式提供其原owner的等价能力，否则保留清楚的legacy限制，不能从`settleInvocation`或query存在反推record owner。
2. parent-bound resolver核对parent是该owner接纳的当前调用，并把sessionId/turnId/runId/operationId固定在本次闭包内；child必须保持这四字段、具有独立非空invocationId，保留原deadline/signal。child的幂等键会派生变化，不能用“必须等于parent idempotencyKey”误拒；也不能仅靠invocationId字符串前缀证明能力。冷查询仍走原owner query，不重放judge。
3. record/query窄包装逐次复核上述parent和有效期，再调用原recorder；consumer先query同五字段并以现有 `sameModelInvocationAccounting` 核对同账，再await已捕获的原consumer。参考 `IndependentMemoryOperation.ts:78-102` 已有parent四字段与“query确认后deliver”的实际实现，但不复用其Memory admission或新建judge session。捕获本次 `RuntimeObservation.current()` 或原selected consumer的真实能力；缺真实observation/delivery能力应在发送前暴露，不能在prepare返回后再解析成另一turn的observer。
4. resolver/consumer不得逃逸本次prepare。C当前`completeDirectJudge :87-142`已await stream真实drain后settle，`classifyAndRoute :395-402`在watchdog后也等待原judgePromise；C新增record/consumer后仍必须处于这个被await的Promise内。原主prepare结束前关闭本次新接纳，并等judge的drain→原settlement→consumer完整结束，再使该闭包失效。只存一个裸resolver而不覆盖异步释放边界不足以验收。
5. E `forExecution`应复用现有 `withInvocationAccounting(delegate,estimate,settlementPort)`（`accountingModelInvokerPort.ts:207-226`）或同语义窄适配：stream finally await原record，随后settle返回同账。不能在stream finally和classifier各追加一份；纯query不发送，confirmed与unknown保持原语义。C调用consumer一次，不重复将judge聚合账送入M13 attempt observer。

#### 释放边界与最小文件交接

当前正常session释放链已存在：`AgentHandle.finishDispose :302-323`取消活跃run并await无activeRun后才onDispose；`createAgentSession.disposeAgentSessionLifecycle :248-269`先memory排空，再session/Loop dispose、configuredDisposer，最后resources.dispose；`AgentSessionRuntimeBundle.disposeAgentSessionRuntimeResources :377-399`在storage/scope释放前await memory，Context/Loop排空后才退compaction cell。sidecar单次run `finally`（`agentLoopSidecarClient.ts:423-436`）先close protocol，再await dispatcher.dispose，后释放extension binding；dispatcher `:293-306`停接纳、关闭streams并await已追踪modelCalls，包含正在等待judge的prepare。

由此，**judge严格作为原prepare的被await子调用时，最小实现可沿既有prepare/dispatcher/Handle排空，不必再建独立后台admission或全局active judge表**。A的owner闭包必须只给这条调用边使用，prepare失败/取消同样等待judge结算，storage释放前使新resolver接纳失效；若实现允许resolver脱离prepare长期存活，须额外登记显式异步stop/drain后才能释放writer，不能宣称现有裸recorder会自动保护。replacement/reload后的新bundle必须重建自身闭包；旧调用到原settlement/consumer结束前不改绑新writer。

| owner | 最小拟议文件与职责 | 本轮状态 |
| --- | --- | --- |
| A | **首选仅 `src/agent/session/AgentSessionRuntimeBundle.ts`**：在`:198-233`原能力门禁/选中plain port处构造并注入session-owner factory，在现有resources disposer/rollback设置retired门禁。factory不公开recorder。若需要抽出可读小模块，可登记A专属 `src/agent/session/SessionJudgeAccountingBinding.ts`，不是预先必须新增 | 只读方案；现有recorder方法与持久schema无需改。仅当最终合同需要新增独立异步drain能力时再登记`createAgentSession.ts`释放调用，不默认扩大到AgentSession/TurnRunner/AgentHandle/Transcript |
| C | `routerModelInvokerAdapter.ts`增加host-local owner-factory选项并按每次prepare绑定parent；`router/protocol/decision.ts`、`RouterRuntime.ts`、`classifyAndRoute.ts`传resolver及await consumer；从原usageObserver抽出observeAttempt窄入口，保持pricing/原attempt语义 | resolver/observer新增合同须与A/E锁定准确签名；本轮未写C文件，不把上述拟议名称当已有能力 |
| E | `ProjectModelRuntimeBundle.createPreparedJudgeInvoker`逐调用forExecution消费scope，沿原ModelRuntime收transport facts，交原M13 observer并用原settlementPort；host model handler/module若需要显式传递本地capability，只在其原owner文件处理 | 不向wire序列化scope/function，不project固定scope；不改B Hook文件。host prepare本来已委派选中plain port，若C adapter选项足够则无需仅为传resolver扩大transport协议 |
| 独立已接纳operation | `IndependentMemoryOperation.ts:76-108`已有原recorder、受parent限制settlement/query、真实consumer，并通过createModelPort交同代Router；`:125-169`callback/调用排空→terminal→sink.flush→storage.dispose | 当前memory请求带modelOverride，Router prepare绕过decide，不证明judge已使用此scope。本次不扩此文件；将来该owner确实触发judge时在原createModelPort闭包注入同一能力，不新造session/project固定scope或后台admission |

最小验收建议随获批接线补：同project两个原session/child owner各自judge只写各自transcript；错误parent/已退役resolver/缺record或consumer在send前拒绝；gate住judge stream/record/consumer分别关闭handle，writer不得提前释放；正常与取消均查原五字段同账，重复投递同账零追加、冲突拒绝。C的attempt observer还需真实transport事实与原M13统计各一次证据。本轮是P0-18已知缺口的只读owner交接，不以方案替代实现或声称真实provider/冷恢复/全阶段通过。

本轮只追加A.md，完成P0-11来源表及B已接手登记；未改B/C/E生产或测试、未新增Hook持久协议、未运行代码测试、未提交/推送/部署。文档使用当前源码核对，既存dirty内容与历史记录保留。

### 2026-10-20 A-USAGE新联合验收与judge实施前交接

协调已实读E工具结果及测试，并登记acceptance：`tests/cli/E-phase1-native-usage-projection.spec.ts:16` 最终 **1/1通过、exit0、0skip/todo**，受影响三个E usage入口联合strict **exit0**。A本轮读到E.md“本轮最终收取与限制”及该测试的实际断言，没有重复运行。因此本文件`:926,936,946`等较早“尚缺M13→turn→A投影同事实联合门禁”状态由本节取代，保留失败及历史记录，不继续列为当前待交。

该case走native fetch fixture、默认stdio子进程、原M13 collector及native session storage：原settlement.invocationId与collector行相同，cost/source/usage对应同attempt，turn result/nativeCost、session summary累计与Web latest分别核对；0.25、0.5、known-zero三次累计0.75，缺nativeCost但可估价保留`fallback_estimate`与正费用，不伪造nativeCost；无usage/未知cost不补零。新storage实例restore后原projection、五字段settlement query、冷collector与live一致。它补齐本地跨owner同事实门禁，不是远端provider或独立宿主重启的网络验收。E已披露最初三次失败曾向默认stats路径追加fixture行，未删除用户历史；最终运行隔离PILOT_HOME，此历史副作用不隐去，也不计作交付数据。无需为这些已验收字段再跑旧green。

#### A本地owner最小职责与共享类型依赖

协调授权A在C共享类型落地后直接实施原bundle及IndependentMemoryOperation，不再等待普通技术选择；E正在写usage公共协议，A不同时修改 `src/agent/modules/protocol.ts`、hostModelInvokerPort或其consumer握手。当前源码搜索 **尚无** `JudgeAccountingScope / resolveJudgeAccounting / forExecution` 定义，C.md仍为提案，不能将E刚发布的usage类型误当judge类型已交。

A侧本地owner只需要以下既有类型组成的资源，不定义第二套公开JudgeAccountingScope：`ModelInvocationSettlementPort`（原record/query）、`NonNullable<ModelInvokerPort["consumeAccounting"]>`（真实原consumer）、`ModelExecutionContext`（parent/child），以及受控的生命周期状态。C共享scope中`observeAttempt`由C原Router/observer注入；A不创造此实现、不安装空函数满足结构类型。拟实施A私有owner可按下列职责组织，**方法名仅A内部设计，不是要求C/E接受的新公共签名**：

- 构造：捕获准确sessionId、原settlementPort及selected plain consumer，初始化`active/retiring/disposed`与本owner已接纳prepare集合；不捕获project固定scope或通过ID查询会话。
- 每次parent准入：由实际selected port的prepare包装取得原parent，先验证完整身份/能力、session匹配和owner仍active；捕获这一次真实observation/consumer，生成parent专属闭包。C对child调用共享resolver时校验session/turn/run/operation相同、child invocation非空且独立。只允许在本次prepare尚未结束时建立新的child scope。
- 已准入child：record/query固定该child五字段；原record确认及原query同账后才await原consumer。owner进入retiring后不得接受新prepare/child，但已准入child的record/query/consumer继续到真实finally结束，不能将“disposed”门禁放在writer写完之前导致清理失去owner。
- prepare完成/失败：C必须await其judge stream/drain/record/settle/consumer，A包装在finally关闭该parent的新child准入并从active集合移除；外泄resolver随后拒绝。child的identity/receipt不绑定下一turn，失败不换新ID重跑。
- 释放：`retire`同步封新接纳，`dispose`幂等共享Promise并await已接纳prepare/child结束，最后清除闭包引用；原storage/recorder在等待期间保持可用。取消只转发原signal/期限，不用Promise.race抢先结束。错误/cleanup/record/consumer按原对象传播；释放阶段汇集错误但仍执行原资源释放。

这里需要C共享类型准确表达两件事：**每次prepare绑定parent的resolver工厂/调用形状**，以及**child已准入后到consumer完成的作用域**。现有C提案是同步`resolveJudgeAccounting(child) → scope`，可保留这一child调用形状；A可通过其prepare包装/finally控制parent有效期，无需为了生命周期擅改为不兼容Promise resolver。C应先交唯一类型定义文件、adapter options字段及参数/返回签名；A按实际导出import并消费。若C只交child scope类型但未交adapter注入字段，A可先做本地owner helper及测试，不能靠类型强转/重复声明提前调用不存在的options。

#### 已登记的A实施范围与最小测试

1. `src/agent/session/AgentSessionRuntimeBundle.ts`：原recorder能力门禁后构造owner，在最终native plain port进入durable wrapper前按C实际adapter选项注入；owner退休/排空同时进入compose rollback和resources.dispose，在storage/scope关闭前await。supplied model原owner能力不明时不能静默重绑；缺能力新judge零发送，legacy限制单列。
2. `src/agent/session/IndependentMemoryOperation.ts`：沿原recorder/assertIdentity/settlementPort/真实consumer构造该admitted operation自己的owner；在原createModelPort本地factory参数增加C已发布的可选注入能力，由E原factory透传到同代Router adapter。owner在operation callback结束后停新接纳，已有调用drain/settle/consumer完成后才terminal/flush/storage.dispose。不复用parent session resolver，不新建judge session；当前modelOverride绕过judge的事实仍保留。
3. 必要时新增A私有 `src/agent/session/SessionJudgeAccountingBinding.ts` 与A专属 `tests/agent/session/A-phase1-judge-accounting.spec.ts`，复用既有settlement校验与consumer实现，不改Transcript entry/schema/recorder公共方法；`createAgentSession.ts`只有当现有释放链不足且实际测试证明需要提前retire时才登记最小调用。`AgentRuntimeDependencies.ts`本轮不为judge/usage虚构公共字段。
4. 测试先覆盖原native storage/两个session各一次child只落各自账，foreign session/turn/run/operation、空invocation/已释放resolver和缺能力零prepare；用stream、record、consumer三个独立gate验证dispose保持pending且writer可用、停新调用、放行后各一次完成。补同账重复零追加/异账冲突、取消后原child结算与consumer失败原对象，以及IndependentMemoryOperation callback/terminal/flush/storage顺序。仅跑新增/受影响测试及这些入口strict，未变更不重跑Hook或费用旧green。

以上进入实施交接状态：A可以开始的前提仅剩**C实际共享judge类型及adapter注入签名**，不是再等待普通设计批准；当前缺该接口时不发明不兼容签名。本轮未写生产或测试，未抢写E公共usage协议。收到准确类型后直接在上述A文件实施并报真实验证结果，P0-18仍未因方案文档而完成。

### 2026-10-20 A有界goal核实与judge原owner实施记录

本节消费协调最新有界授权及README当前整文件writer合同，取代前节实施前状态：A只写 `src/agent/session/AgentSessionRuntimeBundle.ts`、A私有 `src/agent/session/SessionJudgeAccountingBinding.ts`、A专属 `tests/agent/session/A-phase1-judge-accounting.spec.ts`、`src/agent/runtime/AgentRuntimeDependencies.ts` 和 `src/agent/modules/llm/durableModelInvokerPort.ts`；本文件记录交付。**IndependentMemoryOperation当前带modelOverride绕过judge，本任务不改该文件**，取代前节第2项拟议扩展。B唯一写RuntimeObservation及hasDeliveryConsumer查询，C唯一写共享JudgeAccountingScope和Router/classifier/accounting，E唯一写公共协议/hostModelInvokerPort及project scoped sender；A没有跨写。

本轮按最新用户指令实调 `get_goal`：threadId=`01a1450c-7c13-70d1-8ca6-684e5693d17a`，status=`blocked`，tokensUsed=`219828`，createdAt=`1792392173`，updatedAt=`1792393198`。实际objective为“在 /Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck 完成阶段1 A组有界实现与针对性验证：按 P0-01 输入及 metadata 候选隔离、P0-02 commit/recorder、依赖的 P0-03 持久化恢复和 P0-04 projection 顺序推进；先在 docs/plan/phase-1/A.md 登记唯一写入文件和实际 goal 结果；遵守公共边界分配、P0-28/P0-30、Host Transcript/ContextStore 所有权、unknown fail-closed、drain/单 terminal；保留现有修改，不扩展阶段2、不构建共享 dist、不提交或部署。”无token预算。该未完goal覆盖本组目标，继续沿用；当前工具仅有create/get/update，update只接受complete/blocked/paused，**无resume或objective修改参数**，未调用不适用操作、没有新工具错误，也没有虚假complete/create。若需标签变active，须用户通过产品恢复原goal；此工具状态不阻止已授权具体实现。

已消费C实际 `JudgeAccountingOwnerFactory` / `RouterModelInvokerAdapterOptions.judgeAccountingOwnerFactory` 与E可选prepared usage合同。bundle只在原native transcript显式query能力存在且没有supplied model时捕获原recorder settlementPort，逐prepare绑定parent；真实consumer捕获该次RuntimeObservation并核B的hasDeliveryConsumer。helper核完整parent及准确session，child固定原session/turn/run/operation且invocation独立；record/query/consumer复核完整child身份和parent有效期。consumer先原query、sameModelInvocationAccounting同账才await原strict consumer，不写第二账、不冒充M13 observer。dispose同步退休、拒新parent/child，等待C原prepare的finally关闭各binding；原child record/query/consumer可在退休中完成，storage/scope随后释放。正常资源释放与compose rollback均接此屏障，失败进入原日志/聚合路径。

兼容回归保留：最初新增11/11和strict通过；受影响旧bundle/compaction/memory首次 **31/32**，唯一失败为普通native prepare没有judge也在factory提前要求strict consumer。修复为**parent prepare时捕获真实consumer或缺失状态，实际child resolve时发送前拒绝缺consumer**；不会稍后查询另一turn observation。旧无judgeprepare保持可用，真实judge无observation及emit-only sink均零child work。该修复后四入口合跑 **43/43、exit0、0skip/todo**，新增入口定向strict **exit0**；先前失败不删除。新增11项包括两session原native storage隔离/同账重复仅一entry/冷新storage query、foreign/expired/unknown拒绝、consumer原错，以及helper与实际bundle分别stream/record/consumer三个gate。bundle原recorder/consumer测试的Router为fixture；它不是E actual native scoped sender、完整M13或远端provider验收。

A wrapper保留selected plain/durable port的preparedUsageModes和同prepared返回值，prepare原样转交本次usageModes允许数组，缺省与空数组均不自动选择mode；AgentRuntimeDependencies仅引用RouterRuntime实际getSupportedUsageModes类型，不复制公共定义。supplied port仍用其原能力，无judge owner静默替造。默认native协商尚待E真实握手门禁，不从能力声明默认启用。

后续只完成适用增量：补原child取消后结算/异账拒绝断言、消费C/E actual scoped sender接口与同事实组合，核本组原catch差集及P0-01–04收口记录。A-USAGE联合缺口已由前节E最终同事实证据关闭，不重复旧green；独立Memory正常包解析E最终9项已交，按其实际边界更新，不继续列旧source-loader为当前唯一证据。本组goal、P0-18和阶段1均未宣布完成；无shared dist/lib、commit/push/deploy或阶段2–5。

日志本轮增量登记：`src/agent/sub/SubAgentSession.ts` 的 `attachDefinitionMcpTools` 外层catch（当前326行）缺原始start/tool-registration失败本地日志，只有内部stop失败日志；A唯一writer补原错日志，原stop/重抛不改。定向测试跟随 `tests/agent/sub/SubAgentSession.spec.ts`，不修改B-owned HostTurnUnitRuntime/TurnSteerDelivery。另按catch-logging最新增量把src/goal及src/plan-todo纳入A本轮只读AST核对，IndependentMemoryOperation沿已有remember日志调用复核但不改judge接线。

### 2026-10-20 A当前增量收口与适用验证

branch仍 `standalone_alpha1_clean_1009`、HEAD仍 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，全程shell显式指定本worktree，未碰Desktop。下表更新当前状态，不删除前述历史失败、旧等待或早期误目录记录。

| 子边 | 当前交付与准确证据 | 尚未认证的边界 |
| --- | --- | --- |
| P0-01/02/03/04原A职责 | 本文件905–928原逐项实现/来源/证据表继续有效；此前输入41、commit/recorder、两独立进程writer竞争/残锁拒绝、validated恢复、replacement/ledger与投影门禁不重跑。A-USAGE已消费E `E-phase1-native-usage-projection.spec.ts` 最终1/1与strict，原M13→turn→summary/Web→cold同事实已交 | 不据这些本地矩阵外推未声明外部backend、fsync/断电、旧严格reader/全SDK发行、任意活跃writer崩溃自动接管或完整全部domain跨进程矩阵；原拒绝/unknown边界保留 |
| judge原session owner与C/E实际接线 | A专项现13项；两个session各经实际A bundle→C Router/classifier→E createPreparedJudgeInvoker.forExecution→native ModelRuntime JSON parser→原M13 collector→原recorder/native storage→真实strict consumer，每session一send/一attempt/一settlement/一consumer、provider cost0.25。新storage与fresh原TokenStatsCollector冷查询同值，foreign query unknown、总send仍2 | fetch返回受控标准JSON Response；不是远端provider，也不是完整CLI/stdio接纳。E仍负责其真实CLI链/usage握手，A不代写CLI或把helper gate当完整Handle/网络认证 |
| 取消/幂等/冲突/释放 | A补原child已接纳后abort、owner退休仍能record/consume，拒新child；同账重投只一entry、异账record及consumer拒绝。helper和实际bundle各三个gate、emit-only/无observation零child work、foreign/expired/原consumer错误均已交 | 不声明远端停止/最终usage齐备；C真实provider主调用/cancel证据另属C，不当judge远端证据 |
| 逐prepared wrapper | selected plain与durable的preparedUsageModes及每次usageModes原样透传；缺省/空集合legacy、不默认选mode。实际同prepared mode属于C/E能力，A不硬编码project模式 | E真实peer协商、防篡改和C route/lease门禁各由原owner验收；A wrapper通过不代表默认native启用 |
| 独立Memory | A既有10项及E `E.md:1192–1200` 正常原exports隔离包9/9交付已消费，替代早期source-loader唯一证据。heartbeat/dream各真实controller原admission、lease/三gate/原storage冷查询 | 本地fixture与临时编译包，不等于共享lib已更新/部署；本轮不改IndependentMemoryOperation |
| A日志 | MCP原start/attach catch已补本地warn，stop照常执行、原Error原样抛；新定向1/1通过。A日志原四项4/4通过，含stderr/等级/失败sink/原错及fallback | 静态逐handler核对不是359条动态穷举；全项目日志仍由协调综合B/C/D/E结果验收 |

本轮验证命令均使用Node22 PATH、`env -u NODE_OPTIONS`，无shared构建：

- `pnpm exec tsx --test tests/agent/session/A-phase1-judge-accounting.spec.ts tests/cli/E-phase1-judge-scoped-owner.spec.ts` 最终 **15/15、exit0、0skip/todo**（A13+E2）。E文件只读消费，未改写。新增native组合初轮12/13失败：classifier构造非流式judge请求，fixture错误返回SSE，原JSON解析明确报错；修fixture为标准JSON后对应1/1，再联合15/15。该失败保留，不归环境、不修改生产parser或弱化账单断言。
- 受影响bundle/compaction/memory与先前A11合跑 **43/43、exit0**；修正前31/32普通无judgeprepare缺consumer回归已登记，未用专项green掩盖。
- `tsx --test --test-name-pattern='definition MCP startup failure' tests/agent/sub/SubAgentSession.spec.ts` **1/1、exit0**；`tsx --test tests/session/A-phase1-catch-logging.spec.ts` **4/4、exit0**。fixed fd2替代两行是主动失败sink测试。
- A judge与E scoped测试联合strict ES2022/NodeNext/noEmit **exit0**；A judge与SubAgentSession整测试入口联合strict亦 **exit0**。不宣称全仓tsc。

日志静态核对仅A-owned roots `src/session`、`src/storage`、`src/task`、`src/workflow`、`src/always-on`、`src/cron`、`src/goal`、`src/plan-todo` 与A整文件例外：src/agent/session（排除B SteerMailbox）、AgentHandle/SubAgentSession/SubagentRuntimeComposition/CommitReceipt/durableContextRuntime/durableModelInvokerPort/sessionOperationLedger/AgentRuntimeDependencies/index、TurnInputProcessor/TurnRunner/InputAdmission/TurnEnvironment。排除C invocationStorage及B/E例外，不按整个src/agent/turn抢写。TypeScript AST遍历CatchClause、Promise.catch及then rejection，检查本层handler并跳过嵌套函数/内catch，共 **204生产文件，73含handler，131无handler，359 handler**。355直接本地日志/helper；四例外人工读源码核对：IndependentMemoryOperation:122只从admittedCalls移除已由pending内remember记录的失败；NativeGoalRuntime:116与AgentHandle:442的`then(operation,operation)`是既定串行恢复continuation，其返回promise的失败紧接独立日志rejection；catchLog:33为fd2不可用后的末级不可递归catch。不是用嵌套cleanup日志覆盖外层原错；本轮因此实际发现并修正MCP原错遗漏。SessionJudgeAccountingBinding没有catch/吞拒绝，错误沿原prepare/bundle disposer/C调用点记录并保留。

当前必要跨owner收尾为E完整CLI/native judge与逐prepared peer生产组合及协调适用矩阵验收；A原实现、owner屏障与本地实际C/E接口组合已交，未发现另一个需A扩文件的实现缺口。原goal工具仍blocked且缺resume接口，不虚报active/complete；本组与阶段1整体不因这些green宣布通过。未创建新会话/子agent/automation，未提交、推送、部署、购买、写共享dist/lib或启动阶段2–5。

收尾测试清理按原owner先shutdown/close再rm，仅对受影响取消与native组合两项复验 **2/2、exit0**。tracked生产/测试scoped `git diff --check` exit0；新helper/test/A.md的 `git diff --no-index --check -- /dev/null <path>` 无whitespace诊断，exit1仅表示有文件差异。收尾 `get_goal` 与本轮开始返回完全一致，status仍blocked，未伪造完成或重建；本轮所有所需test/type exec均已收取退出。

### 2026-10-20 P20原session owner窄工厂实施交接

本节消费C.md:839之后实际caller核对和协调新派工。E完整CLI judge最新已交，不再列旧judge CLI缺口为等待。P25公开HTTP没有原admitted owner，保持另行裁决，不借独立Memory维护准入。本轮继续execution-discipline，不跨写C hostModelServices或E AuxiliaryModelPort/sidecar执行点。

**准确已有依赖：** A bundle原selected pre-durable `modelPort`保留prepare/stream/settleInvocation/queryInvocationAccounting/consumer及preparedUsageModes，原nativeSettlementPort直接委托同session eventRecorder；原session project lease由E ProjectSessionRuntimeBundle持有。实际tool execution中的session/turn/run/operation、signal/deadline及已有sink/correlation由E host-local执行点提供；不信remote payload、不补最近turn。RuntimeObservation.hasDeliveryConsumer由B唯一writer提供，可捕获本次原strict consumer。supplied port没有原native owner时不替造recorder能力，显式external auxiliary优先保留旧兼容。

**交协调锁定C/E唯一公共合同的建议（尚非已发布接口）：** E按README唯一拥有共享类型 `AuxiliaryModelOwnerFactory = (parent: ModelExecutionContext) => { readonly modelPort: ModelInvokerPort; dispose(): void | Promise<void> }`；C消费它，在 `createHostModelServices`第三个可选options只加 `auxiliaryModelOwnerFactory?: AuxiliaryModelOwnerFactory`。E给AuxiliaryModelPort增加可选 `forExecution(parent: ModelExecutionContext): AuxiliaryModelPort`，在原host工具执行点以可信execution绑定，不将函数进wire。A不复制上述公开类型；私有helper返回结构可在合同锁定后直接赋值并以编译检查兼容。

A私有 `src/agent/session/SessionAuxiliaryModelOwner.ts` 只构造session owner：`createSessionAuxiliaryModelOwner({sessionId,modelPort,settlementPort,resolveConsumer}) → {bind(parent),dispose()}`。bind验证原parent四字段/session，捕获parent快照和本次strict consumer，返回受parent限制的plain modelPort/释放方法。C在每次**实际开始迭代**时bind，创建独立child invocation贯穿prepare/stream/settle/query/consume；A wrapper每次核四字段及child独立非空身份、同prepared能力，消费前原settlement query同账。C唯一实现stream actual drain→settle→query确认→consumer→binding.dispose的finally链，未开始/提前return不发送、不留binding；异步iterator不能用普通函数返回即释放。A owner.dispose同步退休/abort已准入信号、await各binding.dispose后才让原bundle释放writer/scope，既有child结算/consumer在退休中继续；不新增后台admission、第二账或主步骤durable记录。

本轮唯一新增writer登记为上述私有helper及 `tests/agent/session/A-phase1-auxiliary-owner.spec.ts`，bundle只在C准确options实际落盘后接其原selected plain port/nativeSettlementPort与正常/rollback disposer；未发布前不调用虚构第三参数或重复公共类型。依赖已明确，不重新等待普通设计批准；合同到位即接线。最小验证：缺能力/foreign零prepare，child跨parent拒绝，原同账确认后strict consumer、unknown/冲突拒绝，退休后三gate保留writer，supplied/external兼容及取消原错。原全部历史green不重跑。

#### A私有工厂已落盘与准确下一接线

`SessionAuxiliaryModelOwner.ts` 已实际实现上述create/bind/dispose结构，不新增公开类型/barrel。每binding固定parent四字段和首个独立child invocation，复制原parent，固定原deadline并合并原signal/owner退休signal；捕获当次真实consumer，delegate为原plain port。prepared仅属该binding，prepare/stream前检查取消，原settle及同owner query/consumer在取消/退休中仍可完成。owner.dispose幂等退休、abort已准入信号并等待C释放binding，后者必须在实际drain/settle/consumer最后调用dispose。helper没有catch/吞拒绝；业务/cleanup日志仍由C的辅助stream owner与A bundle资源释放调用点负责，不引第二logger。

新增定向入口实际 **6/6通过、exit0、0skip/todo**；strict ES2022/NodeNext/noEmit **exit0**。初轮 **4/5** 的stream gate失败保留：测试在for-await取消后直接跳过settle，真实wrapper按原owner退休signal抛`auxiliary_model_owner_disposed`；修测试为finally settle→consume→release，并断言原取消值后5/5，再加预取消零发送最终6/6。没有为测试改生产取消语义。stream/record/consumer三gate各保持owner disposal pending，退休后新bind拒绝，放行后原settlement已确认且consumer一次。测试是原accounting wrapper+recorder/InMemory writer，本轮不认证真实工具/CLI、native持久冷查询或远端provider。

当前源码尚无E共享AuxiliaryModelOwnerFactory/forExecution或C hostModelServices第三参数，因此**bundle尚未注入此factory**，没有用强转/重复公开类型假接线。协调锁定并由E/C落准确接口后，A原bundle最小接线为：在plain modelPort后构造此owner，resolveConsumer捕获RuntimeObservation.current且hasDeliveryConsumer；nativeSettlementPort缺失则不给native factory（由C native辅助入口发送前明确不可用，不能退回router.stream）；createHostModelServices(..., {auxiliaryModelOwnerFactory: owner.bind})，原资源正常/rollback disposer在storage/scope前同步启动该owner.dispose并await。外部显式auxiliary保留其原优先级。此为具体未完依赖，不是原judge CLI缺口或P25 admission。

helper/test的no-index --check无whitespace诊断（exit1仅文件差异）；本轮实际get_goal仍原objective/status=blocked/updatedAt1792393198，无resume或修改objective参数，不重建、不complete。未写C/E文件、shared dist/lib、未提交推送部署或新增后台任务；全部本轮所需test/type exec已结束。

### 2026-10-20 13:40批准后A接线增量

已实读README13:40：E唯一共享AuxiliaryModelOwnerFactory及forExecution，C第三options.auxiliaryModelOwnerFactory；无普通方案审批待决。A新增bundle私有auxiliaryModelOwner，在原pre-durable modelPort之后、nativeSettlementPort门禁内构造，捕获本次observation真实strict consumer；正常与rollback都传入原资源disposer，在await judge前同步启动auxiliary退休/取消，等待它后才释放原storage/scope。新增catch沿原logCaughtError保留异常。未在原resources公共形状暴露owner或新建lease/admission。

本轮开始E/C实际源码尚无批准的新导出/options，因此尚未向createHostModelServices传第三参数。只做上述不依赖新签名的接线准备和原native冷query验证，不以授权正文冒充类型已落地。原helper/test继续A唯一writer；C/E文件只读。

A新增原native冷查询门禁现已通过：同一个真实Router adapter/pre-durable port、原native storage/recorder及RuntimeObservation strict consumer，两session分别一次execute/一settlement/一consumer，原日志没有主step model_request；正式关闭后新storage同五字段查询费用0.25、foreign unknown、总send仍2。首次测试把带modelOverride对象的完整execution直接交给严格identity query，原validator拒绝非五字段；已改为准确五字段identity，没有改validator/生产query。专项7项与受影响原bundle10项联合 **17/17、exit0、0skip/todo**，两入口strict **exit0**。该门禁的execute为fixture，不是E host execution绑定/C新stream helper或远端provider；不把当前construct/dispose就当factory已注入。

### 2026-10-20 P20 A实际factory注入与跨owner组合交付

本节替代前节“接口尚未落盘/未注入”的当前状态，保留原历史。已实读E共享AuxiliaryModelOwnerFactory/forExecution、C createHostModelServices第三options及实际辅助iterator、E sidecarToolContext可信execution第四参数与dispatcher接线。A在原bundle实际传入 `{auxiliaryModelOwnerFactory: auxiliaryModelOwner.bind}`，正常/rollback仍等待原私有owner退休与drain后才释放storage/scope；未暴露新公共资源字段。用户明确要求RuntimeObservation查询交该文件owner，本轮只消费B已落盘hasDeliveryConsumer，没有修改该文件或C/E文件。原独立Memory/P25不扩展，E完整CLI judge已交，不再作为等待依赖。

唯一写入范围仍为A的 `src/agent/session/SessionAuxiliaryModelOwner.ts`、`src/agent/session/AgentSessionRuntimeBundle.ts`、`tests/agent/session/A-phase1-auxiliary-owner.spec.ts` 与本A.md。新测试登记如下，均限P0-18/P20原owner与资源边：

- bundle实际注入→E host-local context builder/execution绑定→C辅助iterator→A原pre-durable Router adapter→真实ModelRuntime JSON parser→M13原collector→原native storage/recorder→RuntimeObservation strict consumer。两session各一send/一attempt/一settlement/一consumer，费用0.25；没有主step model_request。storage释放后新storage五字段冷query同账、foreign unknown；Router shutdown后新TokenStatsCollector冷读同值，总send仍2。fetch是受控标准JSON Response，不是远端provider或完整CLI/网络组合。
- 同一bundle缺本次observation consumer时发送前拒绝，未迭代return零发送。三处stream/record/consumer真实gate分别保持bundle.dispose pending、原storage未关闭，退休signal已abort且新调用拒绝；放行后原结算/consumer各一次，storage关闭，冷读一条结算。stream取消保留原`auxiliary_model_owner_disposed`值，record/consumer已准入收尾正常完成。
- compose在构造owner后因重复memory binding失败，原rollback完成并释放storage两binding；该同步构造点无已发布/已准入auxiliary，不虚构rollback存在活跃调用。显式外部auxiliary保留优先级；只有supplied model而无native owner时零发送明确不可用。

验证全部在指定worktree、Node22 PATH与`env -u NODE_OPTIONS`执行，无shared构建：

`pnpm exec tsx --test tests/agent/session/A-phase1-auxiliary-owner.spec.ts tests/agent/session/agent-session-runtime-bundle.spec.ts tests/agent/modules/C-phase1-host-auxiliary.spec.ts tests/agent/modules/E-phase1-tool-auxiliary-scope.spec.ts` 最终 **36/36、exit0、0skip/todo**（A13+原bundle10+C10+E3）。C/E入口只读消费；包含C实际early-return三gate与原错误、E单/batch可信绑定及实际TCP回调，不把这些独立测试称为同一完整CLI链。此前A12+bundle10 **22/22、exit0**。新增external fixture后首次四入口strict因测试把request.messages窄化为never[]报TS2322；修为正式ModelInvokerPort注解，没有改生产语义；四入口strict ES2022/NodeNext/noEmit最终 **exit0**。

branch仍`standalone_alpha1_clean_1009`、HEAD仍`44440c9fd23eacc73d0826e662f746bd28da5aa1`。get_goal实际仍原A objective、status=blocked、tokensUsed=219828、updatedAt=1792393198；没有resume/修改objective接口，不伪造active/complete或另建goal。A P20原factory、生产bundle接线及本地适用组合证据已交，不据此关闭P25、远端provider或整个阶段1。未新建会话/子agent、未提交推送部署、未写shared dist/lib、未启动阶段2–5。

### 2026-10-20 P25公开操作原native准入实施登记与准确工厂接口

来源为README最新P25批准节、阶段0 P0-18及E.md1524后提案；新授权替代前述P25未准入状态，不改历史。A唯一新增`src/agent/session/PublicModelOperation.ts`与`tests/agent/session/A-phase1-public-model-operation.spec.ts`，必要原文件为`src/session/transcript/TranscriptEntry.ts`（host-only可选metadata结构）、`src/session/events/SessionEventLogValidation.ts`（原append/replay envelope validator共用字段验证）、`src/session/projection/AgentTranscriptProjections.ts`（原checkpoint decoder复用验证）。TranscriptReader原样保留JSON，native restore原validator与projection读取新字段；无需改原reader或SessionList的展示字段。旧metadata无新字段仍合法，不增recordKind/store。A不写E类型/HTTP/Registry及C流helper；不导入Memory或composition运行时。

先交E准确可实施签名（E发布三个共享类型后A仅type-import）：`createPublicModelOperation(options: PublicModelOperationOptions): WithPublicModelOperation`。options为`{projectRoot:string;projectKey:string;createStorage(context):PublicModelOperationStorage|Promise<...>;createObservationSink(context):PublicModelOperationObservationSink|Promise<...>;createModelPort(context & {settlementPort:ModelInvocationSettlementPort;consumeAccounting:NonNullable<ModelInvokerPort["consumeAccounting"]>}):ModelInvokerPort|Promise<...>;uuid?:()=>string;now?:()=>Date}`。context为readonly `{admission:PublicModelAdmission;execution:ModelExecutionContext & {sessionId:string;turnId:string;runId:string;operationId:string;invocationId:string}}`。storage为原AgentProjectSessionStorage的`Pick<...,"transcript"|"restore"|"dispose">`，sink为原RuntimeObservationSink加必需deliver/flush。E工厂捕获同代projectRoot/projectKey、原storage配置与model审计配置；A分配独立新session/root和invocation，client requestId只作关联。options本身不取得/释放lease，E必须在调用前持有captured代lease并在整个返回Promise完成后释放。

metadata白名单为`publicModelAdmission:{version:1,profileId,projectKey,requestId,operation,principal:{pilotDeckUserId,tenantId,actorUserId,agentId?}}`；显式复制可选agentId，不丢字段、不持久化任意principal扩展。原metadata与turn_started各commit确认后才发布run(scope)。plain port由A固定原五字段和prepared能力，stream实际迭代/drain及原settle/query/strict consumer完成后terminal→flush→storage close；run不能仅返回body。prepare-only零attempt等C准确原表示，不造零usage/attempt；独立stream先实施。当前goal工具仍返回原blocked值，无resume接口，不重建goal或宣称整体完成。

P25 catalog新增派工登记：A唯一写`src/gateway/dialog/modelCatalog.ts`，仅`listModelCatalog(input:ModelCatalogListInput,env:NodeJS.ProcessEnv=process.env,config?:PilotConfigSnapshot["config"]):ModelCatalogListResult`增加第三可选参数，类型来源原`src/pilot/config/types.ts`。提供config时只消费captured snapshot；省略时保留loadPilotConfig({env}).config，不改validate*。测试沿原`tests/gateway/dialog-model-catalog.test.ts`增加captured/env隔离及省略兼容。E在其lease内传runtime.snapshot.config，不跨写调用点。

#### P25 A实现与本地组合交付

上述准确工厂API已实际落盘并先交E，E三个公共类型仅import type，运行时代码没有composition/Memory依赖。每调用分配三个独立host UUID（session、root、invocation），root同源turn/run/operation；同client requestId不去重。先restore空native session、检查原metadata/commit/settlement query及strict sink，再原metadata commit确认、原turn_started commit确认，之后才createModelPort并发布scope。原principal白名单显式复制三必填与可选agentId，忽略任意host扩展，不复制SDK/browser metadata。原append/replay envelope及checkpoint decoder共用closed whitelist validator，旧无字段记录合法；TranscriptReader保留原JSON，无必要改动。

plain wrapper核原五字段、prepared capability及单次stream，合并取消信号；跟踪实际开始的iterator、pending prepare/settle/consumer。未开始的stream不进active set。真实iterator return后继续next排空cleanup yields，取消/失败对象在本层logCaughtError记录；scope过期/foreign不能发送。原settlement/query与strict consumer在关闭中可收尾，settle同prepared缓存原Promise、投递单Promise，原query同账后仅一次`model.public.completed`（未用auxiliary标签）。run返回后仍排空全部active/pending并完成全部成功prepared的原结算，再terminal→producer release→原sink strict flush→storage dispose；不是返回body即完成。stream提前return保留取消值且terminal为aborted，不写success。多个原错误AggregateError保留顺序/cause，原commit unknown不转成功、不重发。

C已实际发布并经A实读`modelInvocationStream.ts`与`publicModelInvokerAdapter.ts`，因此前节prepare-only“待C”状态已解除。C自己的prepared成功且未开始stream时，合法原`invocationAccounting(id,[],"attempts")`表示已证明未发送：空attempts、knownCostUsd=0、无usage；A不自行造账。A新native组合用例覆盖两种prepare-only（显式C finalize以及callback只prepare后由A最终结算）及一次stream，三个独立operation共send1、strict consumer3、stream M13 row1、prepare M13 row0；原ModelRuntime JSON parser与direct adapter保留public caller/purpose，原raw audit仅stream一条。每个原storage关闭后冷恢复读取profile/project/request/principal含agentId、原五字段账；prepare空attempts费用小计0，stream一attempt费用0.25。fetch仍受控标准JSON Response，不认证远端provider或E真实HTTP断连。

E工厂已知direct adapter需captured invocationLogSink/workspaceId/storageConfigVersion，原wrapper可每次prepare/stream/settle补非identity字段；A保留传入非identity字段且固定A五字段/signal，不需扩options。协调确认E Registry已这样装配。E native6项/HTTP disconnect由E分别验收；A不把E正在定位的HTTP disconnect计绿或拿本地gate替代它。

验证（指定worktree，Node22 PATH、env -u NODE_OPTIONS，无shared构建）：

- 最终`pnpm exec tsx --test --test-reporter=tap tests/agent/session/A-phase1-public-model-operation.spec.ts tests/gateway/dialog-model-catalog.test.ts` **33/33、exit0、0skip/todo**（public30+catalog3）。包含metadata/start/stream/settlement/consumer/terminal/flush七gate，stream/settlement/consumer三处pending时取消即时signal且close等待、四半准入失败及缺query/commit/deliver零callback/零send、foreign/过期拒绝、同账重复消费一次、stream/settlement/consumer/terminal/flush/close原错与聚合、checkpoint白名单、原native冷读与prepare-only。terminal失败保留CommitResultUnknownError/cause；cleanup finally yield已排空。不是任意provider cleanup失败/所有storage backend穷举。
- 受影响原`tests/session/session-event-store.spec.ts`与`tests/session/A-phase1-projection.spec.ts`连同当时public27/catalog3 **46/46、exit0**。后续只加A helper收尾与三取消gate，未改原validator/projection，不重复旧green。
- 最终public/catalog两入口strict ES2022/NodeNext/noEmit **exit0**。tracked上述五文件diff-check exit0；新helper/test no-index --check无whitespace诊断（exit1仅与空文件有差异）。没有全仓构建/tsc/部署。

失败史保留：最初helper strict报generator自引用TS2454，改为先声明准确AsyncGenerator再赋值；扩展错误测试先23/24，测试误认为原settlement失败后仅有一个错，实际原wrapper在stream finally已记录写失败，A原query再拒绝未确认账，改断言AggregateError保留两原错；随后24/24。扩terminal gate首45/46，测试错误期待裸Error，原recorder合法CommitResultUnknownError/cause，改断言而未改生产unknown。缺能力fixture给必填native query赋undefined引TS2322，改显式Object.defineProperty注入；prepare-only测试访问不存在的accounting.usage引TS2339，改断言`"usage" in accounting`为false。一次strict被并行E activeRuntimeModelPorts.ts错误snapshot import TS2307阻断，准确交E，E修原export后最终exit0；未跨写E或把环境/并行诊断当产品通过。

全部A必要测试/type session已收取退出，branch仍standalone_alpha1_clean_1009，原goal实际仍blocked不伪造complete；无提交推送部署、无shared dist/lib、无新会话/子agent/阶段2–5。P25 A原准入/metadata/catalog已交，可供E最终HTTP/同代lease/断连组合核对，不宣布P25/阶段1整体完成。

### 2026-10-20 P25日志逐handler增量附录

按协调本次窄范围，仅用TypeScript AST枚举`PublicModelOperation.ts`及本轮metadata/catalog四文件，遍历CatchClause、Promise.catch、then第二参数及allSettled；随后逐handler人工读本层body、remember和原logCaughtError，不借上层terminal/嵌套cleanup日志认证。本次 **5文件、12 handler（11 catch、1 then rejection）、1 allSettled、parse diagnostics=0**；11 catch均在本层直接调用remember，1个rejection仅做已记录Promise的pending移除。`TranscriptEntry.ts`、`SessionEventLogValidation.ts`、`AgentTranscriptProjections.ts`、`gateway/dialog/modelCatalog.ts`各 **0 handler/0 allSettled**，本次新增validator/captured-config没有catch/吞拒绝。原204文件/359handler为旧快照，本附录单列新增helper的12条，不以旧计数覆盖新文件，也不冒称已刷新全A总量。

**本层日志共同事实：** helper:58–60的remember同步调用`logCaughtError("PublicModelOperation."+phase,error,execution)`。未传expected，故原logger实际固定 **warn**，包括取消，不能写成debug/error或沿C logger推断等级。传入原execution；logger白名单实际输出`sessionId/turnId/runId/operationId`及operation阶段名、受限error.name/code/thrownType。execution的invocationId未被该logger白名单输出，requestId/projectKey/profile/principal也未传入该catch context；不把observation correlation或metadata已有字段冒称catch日志已有字段，不填假身份。底层`catchLog.ts:16–33`自身保护错误getter/输出失败，失败直接writeSync(2)固定诊断，不递归调用logger；fd2失败末级catch无剩余输出渠道。此为原helper源码/先前失败sink证据，本轮未重跑该旧测试。

| PublicModelOperation.ts本层handler | 本层记录、传播与聚合 | 已跑public30动态证据及准确限制 |
| --- | --- | --- |
| 66 track catch | remember(error,phase)，warn后throw同原值。phase由本文件调用点限定为prepare(157)、settlement(205)、query(213)、consumer(126)；不是靠run/terminal补日志 | foreign/过期prepare、原settlement写失败、strict consumer失败与未确认同账拒绝已覆盖；query正常同账已覆盖，**query自身抛错及provider prepare抛错没有单独注入** |
| 69 then第二参数 | `()=>pending.delete(promise)`无本地新日志，**有界移除例外**：此promise只来自上列IIFE，拒绝前66已同步remember并重抛；此回调不替换返回给调用者的原promise | prepare/settlement/consumer失败均经本支移除；不称query拒绝已动态注入。不把它当新的业务错误处理或吞原拒绝 |
| 185 stream catch | remember(error,"stream")，warn并throw原值，finally继续底层实际排空 | stream原错、pending stream取消原Error对象均有断言；三取消gate覆盖关闭等待，不等于所有provider分支 |
| 194 streamDrain catch | remember(error,"streamDrain")，warn并throw同原cleanup值，finally移除active stream；此前stream原错已独立记录/留在failures | early-return finally yield排空、取消后cleanup完成已覆盖；**底层return/cleanup自身throw及主错+cleanup双错只有源码审阅，无专项动态注入** |
| 220 run catch | remember(error,"run")，warn后继续原finalize；原异常保留在failures，最后统一抛 | restore/metadata/start/sink半准入、缺query/commit/deliver、foreign prepare、callback原错、stream错误/取消已覆盖；metadata/start原CommitResultUnknownError及cause保留。前置40–56在此try外，没有新catch，不将该处准入拒绝虚报为本层已记录 |
| 226 drain catch | remember(error,"drain")，warn，继续pending/原账/terminal/close；保留原错误对象 | 显式early-return及cleanup yields已覆盖，但**callback遗留active iterator且finalize的return自身抛错分支未单独动态注入** |
| 234 finalAccounting catch | remember(error,"finalAccounting")，warn后继续后续prepared与收尾；不重发；原settle/query同账失败不假装consumer成功 | 原结算写失败→query未确认拒绝consumer的两错聚合、consumer原错、正常/prepare-only及重复消费一次已覆盖；**query backend抛错/返回冲突未单独动态注入** |
| 238 cancel catch | remember(error,"cancel")，warn，保留signal.throwIfAborted原reason | stream/settlement/consumer三pending gate取消均断言同一原Error、close等待及原账收尾；240的early-return无catch直接remember原字符串取消值，亦有断言 |
| 248 terminal catch | remember(error,"terminal")，warn，仍release/flush/close，不改unknown为成功 | terminal写失败保留原CommitResultUnknownError/cause并关闭storage；terminal等待gate已覆盖 |
| 251 producer catch | remember(error,"producer")，warn，仍strict flush/close | 正常producer release经过；**releaseProducer自身抛错只有源码审阅，无动态注入**；不拿sink flush失败代替它 |
| 253 flush catch | remember(error,"flush")，warn，仍close并最后抛原错 | 原strict sink.flush失败原Error保持、flush gate阻止close均已覆盖；RuntimeObservation内部best-effort flush不能替代此本层catch |
| 255 storageClose catch | remember(error,"storageClose")，warn，最后统一抛原错/聚合 | close原Error、callback原错+close原错AggregateError顺序/cause均已覆盖；不是任意storage backend故障矩阵 |

228的`while(pending.size) await Promise.allSettled([...pending])`不新增rejection handler，也不从结果再次记错：pending集合仅track发布的Promise，每个拒绝已在66本层记录并进入failures；allSettled只等原调用排空。remember先日志、后`failures.includes(error)`按原值去重：**只去重最终错误数组，不去重日志**，同原错经过stream/run/finalAccounting可产生多条真实阶段日志。最终259单错原值重抛；260多错`AggregateError(failures,...,{cause:failures[0]})`保留原对象、首错顺序与cause，不解包/改写原unknown。stream catch的throw即使被finally cleanup抛错覆盖，已remember的原stream错误仍留在最终聚合。

动态引用只用前节已跑`tests/agent/session/A-phase1-public-model-operation.spec.ts` **30/30**（与catalog3合33/33）；这些主要断言业务错误/屏障/原账，**没有逐handler捕获stderr并断言每条日志**。本附录的等级/字段/本层调用/防递归为源码与AST核对，不把public30说成12handler日志动态穷举。metadata白名单/checkpoint与catalog代次隔离原测试结果保持前节边界。本轮只更新本附录、做增量静态读取和文档whitespace检查，不重跑功能/strict/旧green，不修改生产日志策略或跨写C/E；E parser依赖后的HTTP验收仍归E，未计入本轮通过。

#### P25诊断修正后实际等级与字段

协调依据前表指出两个实际缺口后批准本次窄诊断修复。唯一生产writer仍A，仅`PublicModelOperation.ts`的remember传原expected选级、`src/session/diagnostics/catchLog.ts`原标量白名单加入invocationId；新测试`tests/agent/session/A-phase1-public-model-logging.spec.ts`。不改catch控制流/settlement/terminal/原聚合，也不新增logger。前表“全部warn/缺invocationId”为修复前历史，本节给修复后准确状态：

remember现在仅当 **phase属于prepare/stream/run/cancel且原execution.abortSignal已abort，Object.is(error, execution.abortSignal.reason)** 时expected=true，由原helper发debug；没有按signal已abort一概降级，也不凭外部error.name/code/message猜取消。判定不读取error任何字段，因此hostile error getter无法影响选级或替换原错。独立Error即使发生在取消后仍warn；AggregateError也不拆包降级。cleanup、settlement、query、consumer、finalAccounting、terminal、producer、flush、storageClose不在允许phase集合，均warn，即便其异常恰为signal reason也不因此降低必要失败等级。提前return产生本helper自己的原reason仍在cancel阶段记debug。

| 修复后PublicModelOperation.ts handler | 实际等级及原字段（取代前表等级/字段列） |
| --- | --- |
| 68 track catch | prepare仅严格匹配原取消reason时debug；settlement/query/consumer固定warn，独立prepare失败warn |
| 71 then第二参数 | 原pending移除例外，无新增日志；68已本层记录原拒绝，原Promise保持 |
| 187 stream catch | 严格匹配原取消reason时debug，独立流错误warn |
| 196 streamDrain catch | 固定warn，不因外部signal取消降级 |
| 222 run catch | 严格匹配原取消reason时debug；独立准入/写入/cleanup传播/聚合原错warn |
| 228 drain、236 finalAccounting | 固定warn |
| 240 cancel catch；242直接remember取消值 | 原取消reason匹配时debug，否则warn |
| 250 terminal、253 producer、255 flush、257 storageClose | 固定warn |

所有本层remember日志现在经原标量白名单实际输出 **sessionId/turnId/runId/operationId/invocationId**，不dump输入；requestId/projectKey/profile/principal仍未在该catch context传入，不把metadata/observation关联冒称catch字段。原logger异常getter/输出保护及固定fd2防递归不变。remember仍先记日志再按原值去重最终failures，日志不去重；单错原值、多错原顺序AggregateError/cause不变。新行号因诊断两行增加，handler数仍11 catch+1 then rejection，无新catch。

仅运行新入口`pnpm exec tsx --test tests/agent/session/A-phase1-public-model-logging.spec.ts`，**3/3、exit0、0skip/todo**；该入口strict ES2022/NodeNext/noEmit **exit0**。具体动态证据：真实operation在yield后原signal取消，stderr逐行断言stream debug、独立streamDrain warn、向run传播cleanup warn、cancel debug，全部日志原五字段准确，最终AggregateError.errors仍[原取消Error,原cleanupError]且cause原取消Error；日志不含private消息。第二项用带抛错name/code getter的同原取消对象并让stderr输出抛错，原operation仍抛同对象，logger仅固定fd2 fallback且不递归；第三项注入debug logger准确断言原五字段/等级与无任意request，再注入warn方法抛错和debug getter抛错均保持原业务Error。固定fd2四行属于主动失败sink验证。未动态穷举独立writer/settlement在取消中的所有失败，固定warn由phase白名单静态确认；原public30与旧logger/公共功能矩阵不重跑，不以本3项替代E HTTP验收。

### 2026-10-20 P25 error事件与provider异常终态修正

协调交来E默认native root的两个真实反例：实际80ms timeout已产生failed attempt及一次原结算/consumer/M13，NDJSON保留RESULT_UNKNOWN/raw timeout，但A写success/completed；provider401无调用方取消，却因stream异常finally一概设置streamClosed写成aborted/aborted_streaming。两份修前工件由E保留为`E-artifacts/public-model-operation/timeout-terminal-counterexample.json`及`provider-error-terminal-before-fix.json`，此前provider仅断言非success的绿项不是正确终态验收。

A唯一修改原`src/agent/session/PublicModelOperation.ts`：observeEvent在正常next及内外必要drain观察原Canonical error，设置streamFailed并经原logger记录streamEvent warn；原event对象/NDJSON、正常done及返回值不变，不把事件加入failures或凭事件额外throw。streamThrew区分原provider throw与显式return，仅后者设置streamClosed；原provider throw保留同一异常，终态为error/model_error。真实admission取消或显式return仍为aborted，成功与prepare-only仍success/completed。原settlement/query/consumer次数及独立cleanup/settle异常聚合不改。本次无新catch/then rejection，前附录handler计数仍11 catch+1 then rejection；旧行号仅作当时快照。streamEvent使用原安全logger和execution五字段，不输出原message/raw，不借日志建立新账。

新增A唯一writer测试`tests/agent/session/A-phase1-public-model-terminal.spec.ts`，真实native storage/recorder及strict consumer、plain fixture port覆盖5项：error+done原样返回、provider原throw、显式return在cleanup yield error、正常成功、prepare-only。各一原结算/一consumer/一terminal，关闭后冷restore+query同账，失败attempt保持原status；error事件对象身份及原返回值不变，provider异常同对象，drain保留原public_model_stream_closed取消值。error事件日志断言warn、安全code/invocationId且不含private message/raw。此为fixture端口终态证据，不冒称真实HTTP或远端provider。

指定worktree、Node22 PATH及`env -u NODE_OPTIONS`仅运行新入口：`pnpm exec tsx --test tests/agent/session/A-phase1-public-model-terminal.spec.ts`最终 **5/5、exit0、0skip/todo**；该入口strict ES2022/NodeNext/noEmit **exit0**，两个exec已收取退出。早期四项通过后补provider精确分类，最终以5项为准；未重跑public30或旧green矩阵。

E随后沿默认native root/真实本地HTTP及ModelRuntime parser、fixture fetch，只复验provider401与实际80ms预算timeout，最终 **2/2、exit0、0fail/cancel/skip/todo**，两项精确error/model_error及原失败账/consumer/M13/lease0、writer释放后冷query同账均通过；最终定向strict exit0。证据见E.md最终独立增量节、`/tmp/E-p25-failure-final.log`与`/tmp/E-p25-failure-strict-final.log`；本轮已实读E交付记录及动态日志，两份反例继续保留，不重复requestId或原HTTP其余绿项。A未写C/E生产文件或测试，没有提交推送部署、shared构建、新会话/子agent或阶段2–5；这两个终态缺陷已取得定向修后证据，P25与阶段1整体仍开放。

### 2026-10-20 阶段1恢复推进后的A当前原子表

本节按协调「都停了，看看怎么继续推进」的最新明确派工，重读phase-0-work-items正文P0-01–04/18及关联95条附录来源，逐原子条件更新，不启动阶段2–5。现场branch=`standalone_alpha1_clean_1009`，HEAD=`44440c9fd23eacc73d0826e662f746bd28da5aa1`，dirty保留。开始get_goal实际仍原objective/status=blocked、tokensUsed=219828、updatedAt=1792393198；工具没有resume/objective修改接口，未假complete或新建替代goal，直接执行本次具体授权。

本轮写入登记：原A.md、A-owned `src/agent/scope/AgentHandle.ts`（仅日志前移）、`tests/agent/session/agent-turn-inbox.spec.ts`（仅新增gate测试），新增A专属`A-catch-inventory.mjs`及其JSON/Markdown生成附录、`A-source-closure.mjs`及其来源生成附录，均在本目录。除上述日志缺陷外未发现需要再改A生产语义的原门禁缺口。本轮不重跑未变化green；下表既有数字分别引用本文件实际历史执行或E已交记录，不累加为一次最终合跑，不把读取测试源码当本轮执行。每个编号均供来源附录精确回指。

| 编号 / 原子来源 | 实现入口 | 当前适用证据 | 精确剩余 / 交接 |
| --- | --- | --- | --- |
| I1 P0-01 A-INPUT-001；Runtime §2/§3.5/X01 | TurnInputProcessor、TurnRunner、snapshotCandidate | 五入口41/41：direct/queued/synthetic嵌套变更、非法值、query/save窗口、receipt/entry/首次真实AgentLoop.prepare同值；native重开；accepted先于synthetic | A本地原子已交。prepare为fixture；B Context应用、C provider/请求重建的其余条款不由该41项代验 |
| I2 P0-01 IN-02 同ID返回/冲突 | AgentTurnInbox.validateNew/restore、AgentHandle.followup | 同41项中live/cold同ID同内容返回原接纳、不同内容拒绝；历史输入不再次接纳 | 已交原接纳语义，admitted不等于applied；消费/Steer归P0-05 B |
| I3 P0-01 A-META-002 | SessionMetadataStore、snapshotCandidate | 同41项metadata/titleModel嵌套候选冻结、读取隔离与保存等待窗；旧linkedPullRequest可选值兼容 | A本地已交；void/custom writer未因此取得durable确认能力 |
| C1 P0-02 A-COMMIT-001：完整批次/仅补suffix | CommitReceipt、AgentSessionEventRecorder.recordToolResults | A commit8项、原commit/receipt/recorder20/20；少/多/乱序/异值、query失败、最后entry丢ack、cold部分后缀；B真实JSONL→Context原工具仅一次 | 原批次端已交；无descriptor旧恢复不能证明完整则unknown，不自动重做副作用；B/D原补偿仲裁另交 |
| C2 P0-02 A-COMMIT-002：scope/operation/exact refs | CommitReceipt、InMemory/JsonlTranscriptWriter、TranscriptEntry | 同组跨session/turn冲突、ID/sequence/recordKind/payload/runtimeCommit逐条核对、原查询恢复 | A已交；foreign身份不能靠裸operation命中；E wire/旧peer兼容归E |
| C3 P0-02 A-RECORDER-001：cold open turn/step/results | AgentSessionEventRecorder.restore、recordToolResults | A recorder4项；native partial→cold suffix→Context组合26/26有记录，不重执行工具；closed拒绝 | A已交确认前缀；不恢复旧Promise，不声称全部不完整历史均可继续执行；B配对完整边界独立 |
| C4 P0-02 A-RECORDKIND-001：raw/message各一次 | TranscriptEntry分类、两writer、NodeSessionSearchPort | A record-kind2项、reader四文件12/12；两种合法来源和exact refs保留，不能相互删掉 | A已交；D raw fact/B model-visible结果互斥与unknown传播仍按各owner证据合并，不把原D组合行整行计A通过 |
| C5 P0-02 A-SUBSCRIBER-001 条件性回入 | SessionRuntime ALS + enqueue/read/flush/append | subscriber4项：async读/写回入拒绝、跨runtime、failureMode、dispose/顺序、callback返回后detached可用 | 条件门禁已交；原审查未见内置触发caller，不改写成默认生产死锁；不是禁止所有subscriber |
| S1 P0-03 A-PERSIST-001：unknown fence/独占writer | SessionRuntime、JsonlSessionPersistence、ProjectSessionStorage.restore | native recovery7项：两个独立child竞争拒绝、正常关闭后sequence2、SIGKILL残锁保留拒绝、写后ack-loss原query/cold suffix；170/170及后续16/16分别有记录 | 明确拒绝竞争方案已交。残锁按批准策略不TTL/死PID自动接管；断电/fsync未证，不新增此功能 |
| S2 P0-03 A-CHAIN-001 / RESTORE-003：cursor/domain不回退 | TranscriptChain、SessionRuntime.restore/restoreState/includeRestoredEntries | A persistence4项：cycle/duplicate/orphan/branch拒绝、12000层无爆栈、四facade同事实；E native reload原ack/title gate及open turn/step/失败generation rollback已交 | A已交其条件性原链入口；E Factory已先旧owner drain再restore且删除旧cursor/metadata seed，不再等待。其他所有domain组合不虚称已穷举 |
| S3 P0-03 A-SESSIONPATH-001：logical/durable身份 | ProjectSessionStorage、SessionList、ProjectSessionTranscriptReader、NodeSessionSearchPort | native主/child碰撞7项、list/full/digest/search四文件12/12、E alias/fork/delete/rename；原durable ID保留 | 本地native准入已交；不迁移合并旧日志、不外推custom backend。digest/full沿50MiB上限，读取成本边界保留 |
| S4 P0-03 A-RESTORE-002：坏history不ready | ProjectSessionStorage validated load→domain/ledger→hydrate；reader/list | A坏JSON/中段/重复/混身份保留原bytes与无checkpoint；E原submit/read/export/archive/fork/replacement/rename/delete duplicate-ID/seq/cycle矩阵已交 | 旧“Gateway尚未接入”撤销；历史诊断仍fail-closed，checkpoint非权威。未来版本/插件状态/文件fork按P0-22/32，本次不启动 |
| S5 P0-03 A-REPLACE-001：journal与accepted原证据 | NodeProjectSessionReplacementPort prepare/finalize/recover同writer锁 | A malformed/owner-live/rollback；E malformed/missing-backup/unrelated accepted及独立Gateway三进程prepared/accepted×正常/SIGKILL四项；timeout测试已等finalize settled/lock释放 | 已交这些原反例条件；任意活跃writer崩溃自动接管不在批准合同。历史29/30与单项重跑失败保留，不继续把已修同步窗口当缺陷 |
| S6 P0-03 A-OPLEDGER-001：live/cold同转移 | sessionOperationLedger、ModelInvocationSettlement | ledger3项、native/ledger/checkpoint16/16；同终态幂等、冲突unknown/known拒绝；同stream/单调水位仅显式unknown→known | A原owner已交；E真实TCP/cold owner11项另有交付，不据此认证所有wire中断。unknown不被新requestId重执 |
| S7 P0-03 恢复型query裁决/兼容 | readAgentProjectSessionTranscript replacementRecovery:none/legacy；原queryCommit/querySettlement | A query compat7项、E六caller明确consume capability；README原批准最小方案已实现 | 旧“P0-30 query全部待裁”撤销。none对native纯读，不为custom reader内部担保；显式恢复仍command，无新repair/retry |
| P1 P0-04 A-PROJ-001：每cell来源/version/watermark | SessionProjectionDriver、checkpoint codec/binding | projection7项中的bad reducer/view/codec/onError隔离、checkpoint/version/anchor重建；失败cell删除不发旧值 | A本地已交；不拿全局水位代替cell水位，observations不反写事实 |
| P2 P0-04 A-REGISTRY-001 / A-HYDRATE-001 | SessionProjectionRegistry、driver临时cells后发布 | 原observer/disposal、hydrate失败完整旧snapshot/checkpoint保留；155/155记录与专项 | 已交注册/原子hydrate条件；注册名存在不代表ready，不能由一坏cell阻断其他cell |
| P3 P0-04 A-RESTORE-001：四facade/read同事实 | SessionRuntime includeRestoredEntries；InMemory/JSONL/Recording/Fanout | persistence4项与native/checkpoint恢复；冲突组合history拒绝，不将重复seq压平 | A已交这四facade边；外部reader无能力不认证，缺口不能从空集推完整 |
| P4 P0-04 A-META-001：tail/update/close | SessionMetadataStore、TurnRunner.finalizeSessionMetadata | metadata串行/close gates；E rename/tag、ack落盘hold→reload→title一次、native cold同值；主result一次、尾错隔离 | A/E本地原子已交；不再等待rename/tag/旧initialMetadata。artifact归P0-32，不用metadata成功覆盖其旧反例 |
| P5 P0-04 A-USAGE-001：summary累计/Web latest/冷账 | AgentTranscriptProjections turn-summary v2、AgentSessionState、WebHistoryProjections | A nativeCost两项明确0.25+0.5累计0.75/latest0.5；E-phase1-native-usage-projection最终1/1+strict，同attempt M13→settlement→turn→summary/Web→cold，known-zero/unknown/fallback分别核对 | 同事实本地联合门禁已交，撤销旧等待。fixture fetch/默认stdio/native owner；远端provider/source完整性由C各事实证据，不能以此认证全provider |
| H1 P0-18 原五字段冷settlement/单consumer基础 | AgentSessionEventRecorder、ModelInvocationSettlement、plain/durable wrappers | A model-settlement6/6、native7/7、persistence12/12及native/legacy28/28；同账幂等/冲突拒绝、cold main+summary E1/1 | 原Host Transcript唯一owner已交。consume前原query同账；缺query/consumer明确不可用，不造第二账或默认兼容能力 |
| H2 P0-18 P14 judge：逐parent child与scope | SessionJudgeAccountingBinding、AgentSessionRuntimeBundle；C classifier/E scoped sender | A专项13、C/E actual组合15/15+strict；E default CLI/native judge1/1：两session judge/main各一次、M13同attempt/cold query；A三gate/foreign/expired/缺consumer零work | C共享类型、B hasDeliveryConsumer、E scoped factory/CLI均已交，不再等待。trace consumer配置关闭时发送前拒绝是批准合同；远端judge未证 |
| H3 P0-18 P20 auxiliary自然工具 | SessionAuxiliaryModelOwner、bundle注入C原factory | A/C/E四入口36/36+strict，stream/record/consumer三个gate、两session/cold M13；E default CLI/stdio自然工具1/1+strict，实际TCP可信parent；取消body gate | 工厂已实际注入，不再等C/E签名或拿仅构造当接线。E自然链fetch fixture，非远端provider；C drain/实际attempt由原owner负责 |
| H4 P0-18 summary/full/emergency | SessionCompactionModelBinding、ManualCompactionController、durableContextRuntime、bundle plain resolver | A/B compaction26/26、C adapter12/12、A compaction/settlement18/18、E主+summary原native冷账1/1；缺context零prepare、unknown不伪失败 | A手动/宿主接线已交，B auto/Orchestrator及C算法按各owner；不将H3自然工具替代summary或重做summary重试 |
| H5 P0-18 P23 title/suggestion | SessionTitleGenerator、PromptSuggestionGenerator、auxiliaryModelCompletion、TurnRunner/Handle释放 | A native title/suggestion39/39、独立aux失败1/1；原父scope独立invocation、plain port/一次settle/consumer、cleanup gate及原错聚合 | native已接不再一概称旁路。普通title失败best-effort不重写主结果，cleanup/取消保留；complete-only/custom隐藏资源不认证统一，非合作Promise继续pending |
| H6 P0-18 P24 turn/child Memory | SessionMemoryModelBinding、bundle、SubAgentSession/SubagentRuntimeComposition | A memory/bundle29/29；E CLI retrieval2项及reload/child3项；B原timeout/late-success/drain已交 | 每session/child原cell/settlement/consumer已交；capture仍建议性，不升级必需turn提交，不共享parent binding |
| H7 P0-18 P24 独立background Memory | IndependentMemoryOperation restore/start→callback→drain/settle/consumer→terminal/flush/close | A10/10+deadline1/1；E正常原exports包9/9+strict；[B阶段1原子增量](B.md#本轮实现与实测)：MemoryRepository.close成功后幂等，专项1/1、受影响2/2；新隔离包E scheduled heartbeat/dream1/1，真实controller/原generation/native冷settlement通过，无stage-close错误 | 旧source-loader/正常包待交及dream staging重复close缺陷已由后续交付取代，历史失败保留。首次close失败仍抛原错；新包单项不冒称重跑E全9项。共享lib未更新、未正式构建发布/部署 |
| H8 P0-18 P25 public prepare/stream/catalog | PublicModelOperation、native metadata validator/projection、captured modelCatalog | A public30+catalog3=33/33+strict；logging3与terminal5分别通过；E默认root fixture 10项分批、provider401/实际80ms timeout最终2/2+strict，原冷账/consumer/M13/lease排空；[C真实direct adapter产物](C-public-real-provider-sonnet-20261020.json)：成功/取消各1次真实发送，原settlement/consumer/M13及cold query同账 | E root fixture与C远端adapter分别有证，不是同一次远端HTTP→captured root lease整链。原两终态红工件保留；provider实付费用unknown，取消后远端停止未证；旧reader/所有backend不认证，P25整体验收由协调按原条件合并 |

上表为A可交付原子条件与准确消费边；阶段0来源逐行见[A-source-closure.generated.md](A-source-closure.generated.md)，包括95条关联来源及仅承接原行子义的限制。A本地未剩一个“普通签名尚未落地/尚未接线”的实施阻塞；准确跨owner待裁/缺证保留在上表最后一列。全SDK发行、生产部署、断电/fsync、所有backend/所有domain穷举不是本轮擅自新增的验收要求，现只说明未取得这些结论；P0-19–32及Hook新持久schema不由本次收口启动。

### A全范围日志合并清单

本节完整取代旧204文件/359 handler及P25五文件增量作为**当前计数**，不删历史。可复现命令为`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node docs/plan/phase-1/A-catch-inventory.mjs`。脚本、[完整JSON](A-catch-inventory.json)与[逐文件/逐handler表](A-catch-handlers.generated.md)均实际落盘；使用TypeScript AST遍历catch、Promise.catch、then第二参数、allSettled及onError/onFailure，跳过嵌套函数和内catch后才认本层日志。rg枚举显式hidden/no-ignore保证artifacts纳入，测试/fixture/依赖/生成物等仍按声明排除。

当前 **211生产文件，75含handler、136无handler；377 handler=252 catch+107 Promise.catch+18 then rejection；9 allSettled；3 error callback；parse diagnostics=0；未解释handler=0**。372个handler有本层诊断调用（含catchLog的固定fd2替代），以下5个例外逐条实读确认，不以嵌套cleanup或上层terminal补记原错：

| 位置 | 原行为 / 准确处理 |
| --- | --- |
| IndependentMemoryOperation:122 | 仅删除admittedCalls；同pending在119本层catch已remember并throw同值；不替换返回Promise |
| PublicModelOperation:71 | 仅删除pending；68本层catch已remember并throw同值；allSettled只等待同集合，不再次造错 |
| NativeGoalRuntime:116 | `then(operation,operation)`为失败后串行继续；117返回链明确日志rejection，调用者仍获原run |
| AgentHandle:442 | 同样串行恢复continuation，443返回链独立日志，返回原result；不是空吞错误 |
| catchLog:33 | logger/stderr失败已由外层30走固定writeSync(2)；fd2本身也失败后无可靠输出，仅末级不可递归限制 |

9处allSettled已逐消费核对：AgentHandle两处（disposeStart、session/options dispose）逐rejected日志并聚合；AgentSessionRuntimeBundle一处、SessionMemoryModelBinding一处、SubagentRuntimeComposition一处逐rejected日志并聚合；IndependentMemoryOperation两处与PublicModelOperation一处只等已经remember的原Promise；AlwaysOnRuntime.stop一处只等trackControlRun的原Promise，每条拒绝在同owner420日志后移除。三error callback分别TurnRunner SessionEnd.onFailure、DiscoveryScheduler watcher.onError、BackgroundTaskRuntime shell.onError，均本层日志，原结果/释放/output语义保持。

清单覆盖roots为src/session、src/storage、src/task、src/workflow、src/always-on、src/cron、src/goal、src/plan-todo及src/agent/session；整文件例外13条agent路径与P25原modelCatalog准确逐条列在JSON explicit。明确排除C invocationStorage及B SteerMailbox；其余B ContextStore/loopContext/HostTurnUnitRuntime/TurnSteerDelivery/permissionOverrides、C model/router、E transport/protocol/CLI/TraceStore/BackgroundSubagentRuntime等不归A本表。新增PublicModelOperation12 handler、SessionAuxiliaryModelOwner0、SessionJudgeAccountingBinding0、ModelInvocationSettlement0和catalog0均已并入总量。后两helper没有本地catch/拒绝吞错，不为覆盖计数添加无意义catch；其错误沿原C调用owner/A bundle release传播。

本层日志实际采用原logCaughtError：expected显式true为debug（注入logger可fallback info），否则warn；只复制原可用标量sessionId/sessionKey/turnId/runId/operationId/invocationId/taskId/projectKey/requestId/entryId/sequence，无值不伪造。error只受限name/code/thrownType，不输出message/raw/request。PublicModelOperation remember仅prepare/stream/run/cancel严格匹配原signal.reason时debug，独立cleanup/settle/query/consumer等warn；streamEvent固定warn但不造throw/账。旧历史把所有ENOENT/AbortError都当预期的概述已被后续显式expected实现取代。日志失败固定fd2，不改变原异常/fallback/聚合；静态清单不能宣称377条都动态执行，分支等级及已有测试边界沿原交付保留。

本轮逐分支核对发现并修复 **AgentHandle queuedPump原日志在外部onQueuedTurnError await之后**：该回调不返回时原错没有本层记录。仅将同一日志前移到catch入口，callback原顺序/独立失败日志/blocked与下一wake保持。新增原inbox测试`queued pump logs its original error before waiting for a diagnostic callback`：gate未放已恰一原warn/原turn、pending item不丢；放行后回调原错单独记录，原错误同对象、下一wake完成原队列，日志不含private消息。首轮错误期待start Error有cause，断言在gate前抛使测试cancelled1；修fixture改为捕获后在主测试断言原对象，最终 **1/1、exit0、0fail/cancel/skip/todo**。该入口strict ES2022/NodeNext/noEmit **exit0**，所有exec已收取；未重复旧inbox或日志green。原A logger4项、P25 logging3/terminal5只引用既有执行，不计本轮重跑。

最终两个枚举器node --check均exit0，来源脚本实际生成95行（A66/B10/C9/D10）、missingMappings=0；独立结构核对211唯一路径/377 handler、排除项、PublicModelOperation/SessionAuxiliaryModelOwner/artifacts/catalog纳入及95来源行均通过。原两个tracked编辑scoped diff-check exit0；A.md及五个新增清单文件全文no-index --check均无whitespace诊断（exit1仅与空文件有差异）。收尾get_goal与开头完全相同，仍blocked；没有其他未收取test/type session。未修改其他组/总表、共享dist/lib、Desktop checkout，未提交推送部署。本次A原子表/95来源映射/全范围日志交协调合并，不将此记录或377静态handler认证为阶段1整体通过。

### 2026-10-20 P0-06 manual两层unknown修复与P0-05 cold item准确边界

本节消费B.md:479的两条真实原owner反例与协调明确派工，纠正前表H4“宿主unknown已交”的覆盖不足：TurnRunner/durable wrapper原guard没有覆盖ManualCompactionController。实际get_goal仍原blocked/tokensUsed219828/updatedAt1792393198，无resume或替换；本轮直接执行已授权具体修复。唯一生产writer为A原`src/agent/session/ManualCompactionController.ts`；新增A专属`tests/agent/session/A-phase1-manual-unknown.spec.ts`及`A-phase1-cold-steer-evidence.spec.ts`，只更新本文件和A日志生成附录，不写B诊断或任何公共schema/query。B原诊断2/2记录错误事实而非合同通过，历史不改。

**P0-06修复：** compact外层catch:139与persistReplacement catch:179在原本层warn之后、failDeferred/terminal/cancel分类之前，沿原TurnRunner判定`isAgentLoopResultUnknownError(error)`或对象code=RESULT_UNKNOWN，立即throw同原值。summary unknown不再尝试completeTurn而生成新的summary:result未知替换原receipt；replacement写后unknown不再failDeferred或写确定error/aborted terminal。signal同时aborted也不覆盖原unknown；未新建账/重试/receipt、未重存replacement，普通失败/普通取消原路径保持。原两个catch日志均保留，handler数没有增加。

新A native专项用正式createAgentProjectSessionStorage/JSONL/recorder，summary原throw与replacement真实保存后throw×取消false/true四项，全部 **4/4、exit0、0fail/cancel/skip/todo**。各次同一个CommitResultUnknownError/receiptId/operationId向外，summary调用1，failDeferred0/completeTurn0；summary replacement0，replacement原保存1。正式storage关闭后新storage.restore均started1，replacement仅对应case control_boundary1；compaction_failed/completed/turn_result均0，不写伪确定终态。context摘要结果为fixture，持久写与cold reopen为真实native，不是实际provider故障/断电。该新入口strict ES2022/NodeNext/noEmit exit0。已先交协调转B把其诊断改精确目标断言复验，本轮未运行仍期待旧缺陷的B测试。

**P0-05现有持久入口：** `AgentSession.ts:94`将同session mailbox.recordMutation交原recorder.recordInboxMutation，`:369`写原`inbox_mutation`；TranscriptEntry:241定义仅insert/cancel/claim/discard，未定义applied。`SteerMailbox.claim:115`持久claim后内存标claimed；`ack:120–125`仅remove，没有持久写。`TurnRunner:417`沿原itemId组成`${turnId}:steer:${itemId}`原operation，commitTranscript保存canonical单entry并带完整descriptor；`JsonlTranscriptWriter.queryCommitEntries:96`从原eventStore.read真实history检查diagnostics后按runtimeCommit.operationId查条目。冷确认必须再核session/turn、recordKind、原input/payload/order及exact refs；不能仅按裸operationId或文本相同推确认。

原`SessionDomainValidation:102–114,472–482`识别message.metadata.queueItemId，在durable message保存时删除domain claim。这是**保存**的domain转移，不是Context apply确认。B `TurnSteerDelivery`的saved/projected/acknowledged、`HostSteerCommit`的applied/authorized是本实例集合，`SteerMailbox.start`清空旧集合；原AgentTurnInbox.restore是普通next-turn接纳，不是这个Steer item的恢复owner。run/operation terminal、观测steer_applied事件或普通输入started均不能补此项持久应用确认。

| 同item冷事实 | 原owner现可确认的结论 | 不能推出 / 当前处置 |
| --- | --- | --- |
| validated insert→cancel/discard且无匹配saved entry | 该item原准入与明确cancel/discard；原数据与turn内状态可核对 | 不是应用成功；只读返回未应用/已放弃事实，不自动重新入队 |
| validated insert→claim，无原message receipt | claim已确认；未找到已确认保存 | 单凭空查询不能将发生过的未知保存升级为确定未执行；保持unknown，不以新item/新request自动重投 |
| claim+完整原runtimeCommit/message，cold同descriptor恢复原receipt | **保存confirmed**，可从原事实恢复同一receipt，save callback不再调用 | 不能证明旧Context已apply/ack；应用状态unknown，不自动重放旧effect |
| 保存后实际project+ack，随后cold | 持久记录仍与上一行相同：insert/claim/message | 原API没有可持久区分的applied fact或cold逐item resolver；这仍是P0-05精确未闭合边，不拿run query或“已保存”冒称applied |

新增`A-phase1-cold-steer-evidence.spec.ts`准确四项discarded/claimed/saved/applied，使用真实native JSONL、原SteerMailbox/TurnSteerDelivery及原commitTranscript。writer关闭重开后逐item核mutation与原operation query；saved和applied均仅turn_started/insert/claim/durable_message，只有live计数区分project/ack0或1。两种已保存case用cold同descriptor恢复原receipt，save callback0新增，原项目/ack计数保持原值，没有再次投递效果；discard/claim仅报告已见原事实，不作自动恢复。最终 **4/4、exit0、0fail/cancel/skip/todo**，说明现有能力及不可区分边，不是完整cold应用恢复通过。两新入口联合strict最终exit0；旧普通输入restore/run/Steer green不重复。

交B/E/协调的最小准确结论：现有native receipt足以冷确认**同item保存**且零重存；缺口在冷applied/unapplied/unknown如何由原Context/生命周期owner判定、以及准确恢复入口，没有新schema/公共query授权时本轮不发明。B可消费原五字段/descriptor与原日志来源做projection-only或unknown策略，但仅取得saved receipt不能宣布已应用；需协调按P0-05原条款锁定实际consumer与最小恢复合同，不要求新持久schema或第二去重账。

修复后重生成A完整日志表：211文件/377handler（252catch/107Promise.catch/18then rejection）、9allSettled/3callback、parse0/unresolved0，计数不变，新增两个unknown guard仍在本层日志后。所有本轮测试/type exec已收取；没有阶段2–5、跨写B/E、提交推送部署或shared dist/lib。

### 2026-10-20 P0-05 窄范围 host seed 恢复生产接线

协调裁决允许同session原insert→claim→完整saved descriptor确认的Steer用户输入进入当前Context，新turn仅消费恢复投影；旧turn/item/receipt保留原scope，不承诺旧apply/ack、不重新执行旧turn。普通未完成turn其他message仍按原conversation门禁排除。用户补答judge能力检查明确保持A文件范围，由RuntimeObservation owner补接口；本轮只读确认B接口和README既有裁决，不跨写。

A新增`src/agent/session/ColdSteerRecovery.ts`，host-local `planColdSteerSeed`接原entries和同次conversation：沿原event/domain validator校验，分类pending/cancelled/discarded/claim_unknown/saved；仅完整已存用户candidate产生`AgentLoopSavedSteer`。原insert与saved只剥离host timeline装饰比较用户内容；保存descriptor仍使用完整saved canonical含timeline，原runtimeCommit.input/type/session/turn/owner/receipt/entry/order全核，不弱化为文本相等。`CommitReceipt.ts`只提取原validator的无writer只读`confirmTranscriptCommitEntries`，不调用save/query或新增ledger。

seed保留原conversation/messageEntries，仅将获确认且缺失的Steer按原entry sequence插入新accepted_input之前。conversation必须与原entries重新投影全等，缺mapping/重复/候选冲突或非单调历史映射明确拒绝，不能猜跨snapshot重排位置。有效compact snapshot或已terminal legacy replacement覆盖的原item标为superseded，不复活；compact之后item仍在原boundary后按准确entry映射进入。取消按原signal对象抛出，claim无saved不requeue、不制造receipt；cancel/discard不补投，不恢复allowedReadFiles权限。

生产接线为`createAgentSession`注入原`storage.events.read`→`AgentSession.submitInternal`在TurnRunner前读取同runtime原事实并取conversation，完成seed规划→`TurnRunnerOptions.savedSteer`→原`loop.run.turn.savedSteer`。每次读取包含restore后新compact及其他已提交原事实，不只用旧constructor entries猜现状。E独占公共`AgentLoopSavedSteer`/marshal/default factory；B独占final bound Context present核验与原receipt链接，A没有跨写。E额外已锁非空savedSteer+contextOverride.messages明确拒绝、空/缺字段兼容；因此host seed不替代最终messages/messageEntries门禁。

新`tests/agent/session/A-phase1-cold-steer-seed.spec.ts`本轮分批实际证据：最初native分类五项+descriptor拒绝+compact **7/7通过**，host→TurnRunner fixture首轮因误用AgentInput失败，改原type:text后单项 **1/1通过**；随后增强compact前不复活/compact后原序恢复并新增host映射冲突零run/零写，两项 **2/2通过**。这三批共有9个非stdio测试身份，compact因新增断言复验一次，不合并伪报一次整文件9/9。每项真实native JSONL关闭重开，original receipt保持，helper零写；没有重跑旧manual4或旧Steer green。

协调锁E为公开native→默认stdio整链唯一测试writer的消息到达前，A已新增并启动末尾两项native→AgentSession/TurnRunner→默认stdio测试。按要求保留并收取，不再重复启动：normal **1通过**，原receipt/seed顺序/旧保存1/inbox2/新assistant1；override在prepare/send均0后，最终测试断言只匹配INVALID代码字符串而失败，实际外层`AGENT_LOOP_RESULT_UNKNOWN`并保留准确mapping拒绝message。此首次2项结果为 **1pass/1fail/exit1**，不写成2/2。已改断言核原unknown code与原mapping message，未重跑，交E独占公开createAgentSession整链验证。该A对照不覆盖公开createAgentSession入口，也不是远端provider/崩溃或旧apply证明。

最新新测试入口strict ES2022/NodeNext/noEmit **exit0**，含上述两项保留stdio对照；最初strict发现A `Extract<union-type, single-literal>`导致never和fixture参数错误，均修复，不掩盖历史。定向production whitespace检查exit0。全量日志manifest因新增无catch helper增至 **212文件/75有handler/137无handler，377handler=252catch+107Promise.catch+18then rejection，9allSettled/3callback，parse0/unresolved0**；新增helper无本地catch，不新增静默错误处理。所有exec已收取，无在途、shared dist/lib、commit/push/deploy或阶段2–5。公开默认链与阶段1验收仍由协调按E/B实证合并，不能以A host实现替代。
