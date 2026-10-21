# 阶段2 A 组

状态：已派范围，待本组核实 goal/逐来源与首次交付。唯一 writer：原 A 会话。

有界目标：P0-32 产物归因与辅助存储；P0-20/21 宿主实体源及 P0-29 宿主交接。

沿阶段1 A 整文件 writer：session/storage/task/宿主 AgentSession、TurnRunner、metadata 与附属产物。实际 owner/来源归因或显式不完整；finish 一次、辅助/fork 失败不改主结果；向 E 提供原实体只读来源，不创建第二 store。

遵循 [总表](README.md)。开始前在此记录 get_goal 真实结果、原来源行、精确文件 writer、依赖与最小验证。无法恢复旧 goal 不伪 complete，不阻止已授权可执行工作。

## 首轮范围与真实 Goal

2026-10-20实际get_goal：objective仍为“在指定worktree完成阶段1 A组有界实现与针对性验证”（P0-01–04/18、原Host Transcript/ContextStore/unknown/drain边界），status=blocked，tokensUsed=219828，timeUsedSeconds=1025，createdAt=1792392173，updatedAt=1792393198；remainingTokens/completionBudgetReport均null。工具不支持恢复active或修改objective，不把旧目标假complete来腾位置、不创建替代goal。按本次明确阶段2授权继续执行。现场branch standalone_alpha1_clean_1009；pnpm-lock.yaml既有dirty保留。

| 原来源 | A承接子义与首轮处置 | 依赖/边界 |
|---|---|---|
| P0-32；src-a-coverage-51（M18.a.1/I361–369/X14、A-ARTIFACT-001） | 同workspace多owner归因或显式不完整；finish一次、主结果不重存。首个独立实现为collector finish一次，随后核并发归因 | 原Tool result属于当前turn，不将workspace diff当精确写入owner；D负责执行fork，不跨写 |
| src-a-conformance-review-44/113 | artifact live/native/history一致，展示不充确认 | A原recorder/projection；E Gateway为消费边，公共输出需准确交接 |
| src-a-conformance-review-36/110/126；src-a-coverage-105、src-a-conformance-review-129 | fork辅助能力/文件恢复仅P0-32子义，保留源/子范围与原结果 | P0-22插件/历史组合不启动；MC-05文件写点由D共同核对 |
| P0-20/21及src-a-conformance-review-81；src-a-coverage-104/113、src-a-conformance-review-38/64/131/147 | A提供原Session/Transcript/metadata/产物只读领域来源及scope/完整性边界，不造第二store | E牵头trace/entity/SDK，RuntimeObservation/ContextStore原B writer例外、TraceStore原E writer例外延续 |
| P0-29及src-a-coverage-34/119/121、src-a-conformance-review-33/39/45/48/60/65 | 仅宿主原准入/收据/产物真实链交接，已有失败与环境缺证保持 | E联合验收，不重复provider已耗尽额度、不启动3–5 |

首轮精确writer：A独占`src/session/artifacts/FileArtifactCollector.ts`、`tests/session/A-phase2-artifact-finish.spec.ts`及本文件。后续需改`FileArtifact.ts`/TurnRunner/原session storage时先在本表登记；公共protocol/SDK/transport E、Loop/Context B、模型C、执行world D不跨写。没有新公共签名依赖；finish现有返回类型保持。最小验证：并发finish同Promise/同第一次status、一次收尾、结束后观察不再改变产物，随后定向strict；不运行无关全套。

## 首个独立交付：finish 一次

`FileArtifactCollector.finish`保留现有签名，首次调用锁定terminal status并缓存同一个Promise；并发/后续调用返回同一收尾结果或同一原错误，不重扫描、重materialize或重启辅助效果。finish准入后不再接受迟到tool result改变候选；原finally dispose仍释放同workspace collector登记。TurnRunner已有finishArtifacts一次门禁与辅助失败日志/fallback保持，本次不改主结果或持久保存边，也不新增catch/静默错误处理。

新增专项两项分开实际运行：第一项并发/重复finish、首次incomplete状态、迟到观察不改结果 **1/1 exit0**；第二项now故障保持同原Error/同Promise、后续调用不重试、下一collector独立workspace diff **1/1 exit0**。测试只注入固定fingerprint，使用真实临时目录读写，不新增文件校验要求。首次strict发现fixture缺必填startedAt/completedAt，补齐后入口strict ES2022/NodeNext/noEmit **exit0**；production/doc scoped diff-check **exit0**。未重跑旧collector/TurnRunner全套或provider；所有进程已退出。

P0-32仍有并发实际owner/跨进程显式不完整、辅助storage/fork、live/native/history范围待续，不把finish子项当P0-32通过。已向D交精确执行fork/MC-05写点依赖，向E索取P0-20/21只读source/授权scope/cursor最小合同；A只消费原SessionEventStore.read/subscribe及原projection，不创建第二store，未先写公共entity类型。原pnpm-lock dirty保留，无新goal/commit/push/shared dist/部署/付费资源或阶段3–5。

## P0-21 Session 源 Writer 登记

E已交EntityTracking.ts原接口，A新增唯一writer `src/session/events/SessionEntitySource.ts`及`tests/session/A-phase2-session-entity-source.spec.ts`。factory绑定可信EntitySourceScope及原SessionEventStore.read，显式声明memory/durable；无reader返回unavailable。只读原entry/turn事实，默认只输出来源引用及原持久记录阶段，不输出message/tool payload/路径。scope精确核对、cursor绑定scope/filter/limit及原sequence/entryId上界；不另订阅缓存、不写账。原entry缺稳定ID/映射或读取diagnostic必须标gap；E负责外层授权/cursor/source注册/SDK，本适配器不替代授权。

### 只读 Source 已交

准确factory为`createSessionEntitySource({ scope: EntitySourceScope, reader?: Pick<SessionEventStore,"read">, durability: "memory" | "durable" }): RuntimeEntitySource`，宿主可将已恢复的`AgentProjectSessionStorage.events`直接作为reader，沿其原write tail读取；不需从transcript路径创建第二writer。source id及eventId包含project/session，原entryId+sequence稳定；entityTypes为session.entry/session.turn。`session.entry.persisted`/confirmed仅表示原条目持久/内存owner已接纳，不声称模型/工具副作用或旧apply成功。原entry.operationId优先，缺省才取runtimeCommit.operationId，不从新身份补旧scope。

cursor无状态编码绑定source/可信scope/selector/limit及原最后sequence+entryId，后续追加不扩当前分页上界；原anchor丢失为session_cursor_anchor_missing，缺ID/非法时间为session_entry_mapping_gap，sequence不连续为session_sequence_gap，原reader诊断为session_read_diagnostics。无源/未知type分别unavailable，不把缺源当空历史。reader原throw保持同对象；无新增catch、缓存、订阅或业务写。scope全等校验不替代E宿主授权。

新专项先运行native冷重开稳定分页/默认不暴露正文、缺源/缺映射/原read错误两项 **2/2 exit0**；新增同session/entryId跨project隔离与anchor丢失单项 **1/1 exit0**，随后增加sequence gap断言只复验该单项 **1/1 exit0**。三项测试身份，不累计成四项。最后strict ES2022/NodeNext/noEmit **exit0**。真实临时JSONL与原InMemorySessionEventStore；无provider、CLI/SDK联合或E注册证明。factory及可达原owner已交E，注册/外层cursor/授权/第二真实域源/同sink仍由E合并，P0-21未完成。所有test/type进程已收取；未改公共E/B文件、阶段1历史、shared dist、lock dirty或提交部署。

## P0-32 归因与辅助范围续项登记

已消费D表“给A的执行fork/MC-05精确交接”：Host read/write cache、FileHistoryFs字节恢复及Nsjail复制是不同效果owner；collector本进程overlap或mtime不证明跨进程实际写owner。A新增writer `tests/session/A-phase2-artifact-attribution.spec.ts`，拟追加原A文件`FileArtifact.ts`、`ProjectSessionForkPort.ts`、`NodeProjectSessionForkPort.ts`及新A辅助专项；`src/web/server/forkSession.ts`是E整文件例外，不跨写。P0-22插件/历史组合不启动。

已交协调/E准确最小提案（待公共合同锁定）：FileArtifact可选attribution单列不完整及tool_report/workspace_diff证据，runtime success status不充归因确认；fork返回`void | ProjectSessionForkResult`兼容旧port，逐tool-results/file-history/subagents报告copied/absent/unavailable/failed，不把执行fork成功当所有辅助已复制。Node仅报告原范围，E legacy缺可选方法须明确unavailable，不新增第二fork/业务registry、不自动重试、不吞主事务原错。

### 归因与辅助范围当前交付

协调已将上述形状锁入README，替代提案的待定状态。A实际writer为原`FileArtifact.ts`/`FileArtifactCollector.ts`、`session/fork/ProjectSessionForkPort.ts`/`NodeProjectSessionForkPort.ts`/`fork/index.ts`/`session/index.ts`及两个新A专项；未改E web/公开协议。准确导出`ProjectSessionForkResult`：auxiliary有completeness complete/incomplete及三scope数组，status copied/absent/unavailable/failed和可选reason；原fork返回Promise<void|result>，旧void端口保持类型兼容，由E明确unavailable。complete只认证这三个列明辅助范围，不认证execution world/cache/browser等其他领域。

collector对每条产物添加可选attribution，completeness固定incomplete；本进程overlap的reason为concurrent_workspace_owners，其他未知writer为workspace_diff_unattributed，evidence按原source为tool_report/workspace_diff。status仍仅原turn complete/incomplete。单collector明确tool路径仍只是工具报告，不升级actual writer；旧缺字段不推确认。原反例真实两个collector先后覆盖同shared.txt，双方都报告tool/complete且读取第二方最终bytes；新增断言两方均显式归因不完整。没有新增跨进程锁/watcher或声称已找到实际owner。

Node原copy三目录现在逐项返回真实copied或stat确认ENOENT的absent，不将其他访问错误当absent。原子事务及原copy/transform异常仍抛原错并走原清理；辅助报告不替代异常、不自动重试。子jsonl坏行沿原既有策略保留原bytes与warn，递归汇总retarget不完整，返回subagents copied+有限reason=subagent_entry_retarget_incomplete、auxiliary incomplete，不改变原主fork成功。没有把已有容忍策略升级成全量成功，也不扩P0-22恢复行为。

动态验证实际分批：最初只保留歧义的诊断case1/1；形状落盘后该case及新native copied/absent、子坏行不完整、transform原Error/source保持且target未发布三项联合 **4/4 exit0**，该入口strict **exit0**。再新增workspace未归因字段经native关闭重开/原WebHistoryProjection完整保留，以及原TurnRunner artifact recordFileArtifacts失败仍同一个success result、单次模型执行/辅助保存、单terminal/native turn_result一条，两项 **2/2 exit0**。六个修后测试身份，旧诊断不重复累计。后两项使用真实native JSONL/本地fake Loop，不认证实际Gateway/SDK或远端provider。

最新包含TurnRunner的联合strict当前 **exit2**，仅报C-owned `src/model/streaming/streamModel.ts:1064–1066`的tool_result flatMap union/unknown类型；已定向交C核正在途修改，A不跨写/不弱化检查。此前较窄两专项strict0保留，不能替代当前失败。scoped production/doc diff-check **exit0**，无新增catch；原Node坏行catch仍本层warn，原TurnRunner辅助保存warn保持。所有动态/类型进程已收取，无在途。

剩余准确边：E消费旧void/legacy缺可选复制方法unavailable及公开/实际Gateway历史映射；D执行fork仍只返回commit/rollback，其复制范围不由本三scope确认；跨进程写owner无证据，仅以attribution明确不完整；MC-05恢复字节效果/cache owner与Transcript仍分别归原owner。finish与本六项不能关闭整个32/29/阶段2。A已将落盘准确类型/单项结果交E/协调，无shared dist、commit/push/deploy、provider追加或阶段3–5。

随后C原owner在正在途媒体检查flatMap显式标注CanonicalContentBlock并落盘。A仅重收上述两专项依赖闭包strict，最终 **exit0**；没有重跑已通过六项动态或改C文件。原exit2记录保留为共享工作树中跨owner在途类型问题；最后scoped diff-check exit0，所有exec已退出。

### E 消费交接已回收

上述“E消费……及公开/实际Gateway历史映射”待办现由E原owner交付记录替代，历史待办与失败保留。E Web consumer保留A原`result.auxiliary`；旧void报告`fork_result_unavailable`，legacy缺可选复制方法报告`legacy_copy_method_unavailable`，旧void复制方法报告`legacy_copy_result_unavailable`，均明确incomplete/unavailable。原fork错误保持同一个Error并沿原rollback路径处理，定向断言rollback1/commit0，没有将原失败变为成功报告。

SDK standalone及resource两入口均公开`PilotDeckForkSessionResult`，真实localhost Gateway WS验证报告保留及旧peer缺报告fallback；FileArtifact.attribution经原GatewayAgentEventProjector到Web reducer/live，以及readWebSessionMessages/history保留，旧缺字段不补确认。E新增Web三项与原history三项 **6/6**，受影响依赖联合strict **exit0**；证据见[E本续批交付与验证](E.md#本续批交付与验证)、`tests/web/E-phase2-fork-result.spec.ts`及`tests/web/file-artifact-history.spec.ts`。E首轮SDK resource遗漏auxiliary及WS fixture误用InProcessGateway构造参数已修复，原失败继续保留在E记录。A六个修后动态测试未重跑，A/E各自证据不重复累计。

本次仅回收文档交接，不新增实现或provider调用。localhost真实wire使用本地fixture后端，不认证SDK发行/冻结旧peer、远端服务或Linux；跨进程实际写owner仍无证据，三scope报告仍不认证D执行world/cache/MC-05字节恢复。整个P0-32/P0-29及阶段2是否验收仍由协调按原来源矩阵裁定，不由本交接自签关闭。

### P0-29 SDK 工具查询链片段回收

E新增`tests/sdk/E-phase2-tool-query-chain.spec.ts`补SDK2/3/4/8的public SDK、localhost WS/default stdio、原tool/permission/Node world同链。A实读`/tmp/pilotdeck-phase2-E-sdk-tool-query-isolated-20261020/write-allow.json`，结构化核对permission请求1、writes1、creates1、disposals1；live file_artifacts及sessions.messages history各一个`output.txt`且逐项deepEqual，原attribution为incomplete/workspace_diff_unattributed/tool_report，未被展示升级确认。session.entry页为durable/complete、38条；complete仅指原session持久记录来源，不认证工具效果或实际writer。

原测试先断言repeat session query同records、effects不增加、model.requests仍2，再核live/history及close dispose1，写出工件后才执行末尾modelPage非空断言。A只消费现有工件及断言位置，未重跑。E另交read/deny各0 artifacts、session.entry分别35/35条和各dispose1，本次A未另读这两个工件，保持为E交接证据。三项整测仍因末尾C durable model source按host projectRoot过滤execution workspace而records0失败；A实读write工件也确认modelPage.records为空，原因定位交C/协调，不以此前A片段登记SDK整场景PASS或关闭29。

本次只更新A文档，无新provider、实现或测试运行。结构化读取首轮受环境NODE_OPTIONS引用缺失proxy-preload.mjs阻断，清空该次读取进程的NODE_OPTIONS后读取成功，不涉及产品修复。fixture模型与原Node world不提供远端provider或OS隔离验收。

### SDK 统计项目来源修复写集

协调已锁`AgentRuntimeConfig.readonly projectRoot?: string`，B类型/E可信配置注入/C adapter分别原owner。A本次精确writer为`src/agent/session/AgentSessionRuntimeBundle.ts`、新增`tests/agent/session/A-phase2-model-project-root.spec.ts`及本表。实际model port构造`projectPath`改为`config.projectRoot ?? config.cwd`，title经`createAgentSession→bindNativeSessionTitleProvider→internalSessionPorts.model→prepare/stream`复用同一port。`createHostModelServices`的cwd实参不参与projectPath，保持原值，不把改该实参当修复。

A-owned `createAgentSession`的TurnRunner runtimeContext只有cwd/transcriptPath/collectFileArtifacts，cwd是实际执行/工件目录，保持原义；TurnRunner title将原execution传入生成器，不另建project身份。未发现这些A turn context有另一处projectPath来源，不为统计新增字段或改变工具路径。主/子role仍沿原`!config.isSubagent`传入adapter，不强制main；B/C分别核Loop context/decision消费。最小验证拟用原bundle→title及直接model prepare/stream→router execute，核可信root与旧cwd fallback、主/子原role、单次执行/settlement，不使用远端provider。

A已落盘上述单行`projectPath`修复。新增原bundle/internalSessionPorts→prepare/stream/settle及bound native title专项三个测试身份：host root main、host root subagent、旧cwd fallback **3/3 exit0**。每例直接调用与title共两次execute、两个独立invocation settlement，重复settle不重存；原router.decide收到正确isMainAgent，显式title决策保持原isSubagent，config.cwd/permissionContext.cwd仍execution workspace。此为真实bundle/adapter/settlement与fixture router边界，不替代E三输入端到端journal验收。

首轮strict **exit2**：B尚未落盘AgentRuntimeConfig.projectRoot，另有A fixture resolvedFrom误用default及agentModel缺id两处；A fixture已按原类型改scenario并补id，再复验同三项3/3，不重复累计。已交B等待原类型后收最终strict，未cast绕过类型或跨写。scoped tracked diff-check exit0。E已交可信runtime.projectRoot配置注入落盘，E原三SDK输入由其待A/B/C原owner信号后复验，不在A重复启动。

随后B原owner落盘`readonly projectRoot?: string`。A上述专项依赖闭包strict ES2022/NodeNext/noEmit最终 **exit0**，原exit2记录保留；没有为统计给ModelExecutionContext新增无消费者字段。A最终动态为三个测试身份3/3，所有test/strict进程已收取退出。准确调用点与最终信号已交E/协调，E原SDK三输入及C role决策修复仍由各原owner继续验收，不把A fixture router的角色断言当整链角色已修证明。

### SDK 冻结三输入最终交接

C已执行含全部最终门禁的冻结三输入，E独立实读log/工件assert0；A未重复运行SDK或辅助专项。最终log为`/tmp/pilotdeck-phase2-C-sdk-final-gates-20261020.log`，工件目录为`/tmp/pilotdeck-phase2-C-sdk-final-gates-20261020/`。A实读最终log确认 **3/3、fail0/cancel0/skip0**，并结构化读取write-allow：durable model与原journal各3条，三条projectPath均等于host root、role均main、唯一attempt3；permission1、writes1、creates1、disposals1，live/history各一个output.txt且deepEqual，attribution仍incomplete/workspace_diff_unattributed/tool_report。

E交接每案durable/live/journal model均3，read/deny权限/原效果/create/dispose保持；这些另外两案及live计数本次沿E独立assert交接，A未另读核。上述“三输入仍待/仍红”是此前失败时点，现由本次限定本地3/3交接替代当前状态，旧失败及旧工件保留。E亦交B类型后联合strict exit0。此只认证原本地fixture模型/localhost WS/default stdio/原Node工具链与本轮项目身份修复，不扩为远端provider、SDK发行或OS隔离证明，不关闭P0-29/阶段2。

### SDK7 Fork 开放 Step 反例写集

A实读E冻结`/tmp/pilotdeck-phase2-E-sdk-followup-fork-failure-20261020/resume-fork.json`：parentAfterResume最新turn有step_started1→assistant_message→原step_completed1→turn_result，targetTranscript漏原completion entry e27ff444-2f4c-4130-a2f4-5928ae3063c8，却保留turn_result；backup bytes相同、auxiliary file-history copied不证明主transcript可恢复。实际裁剪在E整文件`src/web/server/forkSession.ts:shouldPreserveSourceEntry`，A-owned Node fork仅将input.entries原样retarget/write，不在该层伪造闭合事实。已交E/协调由原writer修裁剪，只携带cut时已打开step的原completion，避免未来未携带step的completion成为孤立事实。

A精确新增writer `tests/session/A-phase2-fork-step-closure.spec.ts`及本表，复用真实forkWebSession→Node JSONL→cold restore/追加后续turn；覆盖末尾assistant cut与同turn中段cut后不带未来step completion/后续assistant。E负责实际生产修复与原SDK7单案复验，A不跨写E文件，也不扩domain validator容忍错误闭合。旧SDK7失败与工件保留。

首轮原两项 **0/2 exit1**，均在真实cold.restore报同一`turn_has_open_step`，准确复现原缺陷。随后协调确认写集与原owner，E落`openStepAtFork`扫描cut时原开放step，额外保留其原step_completed，不收未来step、不合成条目。A实读修复后上述两项及新增原crash tail缺completion不造事实项，最终 **3/3 exit0**：原completion entryId/字段（仅sessionId retarget）与assistant→completion→turn_result顺序保持；未携带step2/后续assistant/completion均排除；原source不变，cold restore及后续turn追加成功。原缺completion的合法crash tail仍无step_completed/turn_result，不冒称已完成。

该入口strict首次 **exit2** 仅A测试filter/map未收窄AgentTranscriptEntry的message字段；改为原type分支flatMap后最终strict ES2022/NodeNext/noEmit **exit0**，不cast弱化检查。最终scoped文档diff-check exit0，所有动态/strict进程已收取。A只新增回归与本表，未改Node生产或E文件，未重跑SDK7/旧辅助；SDK7默认stdio实际续问及backup效果仍由E单案验收，不以本原生三项关闭整个29/阶段2。

### SDK7 嵌套 Result 身份续项

E exact-step修复后的SDK7仍失败；A实读`/tmp/pilotdeck-phase2-E-sdk-followup-fork-fixed-20261020/resume-fork.json`并沿原ledger恢复核对，先前完整turn的agent_loop_operation_terminal外层sessionId已retarget，内层result.sessionId仍父，触发原validateKnownTerminal不一致。Node只做aux路径，实际共同身份映射仍E retargetEntriesToSession负责；已交E仅source-matching的原result.sessionId同步子身份，保留turn/run/operation/request/stream及unknown无result，不带cut后terminal、不放宽ledger。普通turn_result.result.sessionId同样须保守同步。

A在同一批准测试文件追加第4项，原SessionAgentLoopOperationLedger写前完整turn及cut turn，真实Node fork/cold restore后构造原ledger并recover；核前turn terminal字段仅内外sessionId变化、cut operation仍incomplete/未来terminal排除、普通turn_result内sessionId一致、source不变。首次该单项 **0/1 exit1**：E terminal映射并入后ledger构造及recover已通过，末尾普通turn_result嵌套身份断言红，准确交E补该分支，未弱化断言或重复前三项。

E随后在共同retarget层对terminal/turn_result两类原result.sessionId===source entry.sessionId时同步子session，不修饰已有mismatch、unknown无result不添字段。A实读最终分支后仅复验新增第4项，最终 **1/1 exit0**，依赖闭包strict最终 **exit0**；前三项不重跑，四个不同测试身份分批3/3+1/1，不记为同轮四项全跑。原两项domain失败/新增项nested断言失败/测试收窄strict失败均保留。A未改ledger/Node/E生产，不扩大事实携带，所有进程退出。

E最终状态交接：原SDK7加入两类carried nested identity硬断言后单项及联合strict均通过，覆盖父会话重启resume、子会话续问、实际file-history原bytes复制；tool-results/subagents本案absent，不升级为copied。A未重复该SDK单项，本表四项只认证原生恢复/裁剪与ledger边界，SDK事实沿E原owner证据，不关闭整个P0-29/阶段2。

### P0-29 原 A 96/190 与 119 有界复签

本次按协调只读核原来源，不开放搜bug、不新增实现或测试。权威出处为阶段0锚点`src-a-coverage-96`（原X05要求settlement/aggregate/cold同账）、`src-a-conformance-review-190`（attempt/usage→turn/session、nativeCost及provider费用来源分别核）和`src-a-coverage-119`（明确原A生产实体接入不足）；不改写原审核时点的四态。

**96/190本地子义已满足，只读复签。** 现有`tests/cli/E-phase1-native-usage-projection.spec.ts:16`是同输入联合证据，不是SDK三输入统计计数替代：默认stdio、原ModelRuntime标准SSE parser与fixture fetch，原M13 request行的invocationId/attemptId/turnId逐项对原settlement（一发送一attempt），turn result原nativeCost→session summary累计→Web latest分别核对；正式关闭后新storage.restore、五字段settlement query及独立TokenStatsCollector冷快照同live。断言位置为该文件88–124、130–158。输入费用0.25/0.5/known-zero累计0.75；有token无provider cost保持fallback_estimate且不造nativeCost，无usage独立session保持unknown，cold unknown不补0，固定总发送5且无额外辅助调用。

原最终动态1/1与strict0已在阶段1[E记录](../phase-1/E.md)1274–1280、[A接收记录](../phase-1/A.md)1129–1131及A阶段1逐项表P5登记；本轮实读源码与最终记录，C亦共同复核确认无需新增/重复测试。这里只复签该五输入、每次一个attempt的本地链，不声称同一invocation多retry attempt/取消矩阵或各官方provider全部账通过；这些仍由C按原P0-17/provider证据列范围，实付费用、远端usage来源不能从fixture推定。本次没有需要追加的最小同输入证据。

**119不能由C+D或A冷source代签。** 权威`module-entity-contract.zh.md:133` UNI-08要求同sink两个不同来源、无重复/失败隔离/查询同源/释放，并未要求任意两项都必须属A；现有`tests/composition/E-phase2-shared-entity-sink.spec.ts`的C原stats producer+D execution producer正常/throwing两项已满足其明确双领域范围（同store对象、7条唯一记录、重复query零emit、send/create/stop/dispose各1及单producer end）。但原A coverage119与conformance观测接线表明确追的是A host/commit事实接入，不可将全局双领域通过改成A模块已接入。

原A两个具体来源可定位为`HostTurnUnitRuntime.dispatch→LifecycleUnitEvents.emit→RuntimeObservation.lifecycle`（host unit invocation，当前`RuntimeObservation.ts:170`发unit.*）与`CommitReceipt.commitTranscript→RuntimeObservation.record`（`CommitReceipt.ts:149/154`原operation.committed/commit-unconfirmed）。二者是既有业务owner事实的公共trace副本，当前不含entityChange；`EntityTracking.ts:98`只接合法entityChange，现live source types仅execution/model。A `SessionEntitySource`的session.entry/session.turn是原持久reader的两种投影，不是两个生产emit来源；`createLocalGateway.ts:1072–1088`只读装配，不重emit，不能拿同query或durable记录数量充同sink写入证据。

真实余量是A host invocation与commit receipt两个原生产点到E共享root/entity query的实际接线及一次有界正常/throwing/释放联合行为证据，目前保留缺证。精确动作/owner：A提供上述host/receipt原身份与一次效果断言；E负责现有root/query的领域映射合同、同sink装配及查询验收；若需要改RuntimeObservation/CommitReceipt所在共享观测或Context边，交其原B writer按协调锁定签名修改，A不跨写。仅把原事实映射为实体副本，不新建sink/store/registry、不从冷历史重emit、不由trace生成receipt、不以关闭表格为由扩实现。本轮已交E核是否存在可复签旧工件；未收到该双A接入证明前不标满足。全域/全平台/发行验收及整个29/阶段2仍由协调裁定。

随后E原owner只读确认现有同sink专项仅C model.attempt+D session.execution，不含上述A双源；无可代签119/conformance147的旧工件，cold source未回灌。故当前最终处置为96/190限定本地只读复签、119明确owner/action缺证；不重复SDK3/3、不新增测试/实现，文档scoped diff-check exit0。

### 当前方法目录 A 写权与收据复签

本次只读复签共享[当前方法目录](current-method-map.md)的Host turn六项及Gateway到原A端口的委托边；B115/220、E27/96统一引用该目录，不另建A方法全集。实际核对`sidecarDefaultModuleDispatcher.ts:409–445/580–595`、`modules/turn/hostTurnCallbacks.ts`、`modules/steer/HostSteerCommit.ts`、`TurnSteerDelivery.ts`、`TurnRunner.ts:416–432/517–574`及原`CommitReceipt.ts`，不新增生产写点或重跑既有行为测试。

`persist_message`/`commit_compaction`由dispatcher转交原A persistence端口，payload的`commitOperationId`原样传入TurnRunner的`commitTranscript`，consumer要求返回receipt.operationId与原值相等且receiptId为字符串；外层module run/operation/request身份及`response.ok`都不替代该收据。原writer按session/turn/operation、输入及完整expectedEntries校验持久条目，只有其原确认才可形成entries收据；unknown继续抛`CommitResultUnknownError`并保留result_unknown，观测副本不生成收据。此为原受限owner恢复逻辑，不是transport超时后自动重提命令的许可。

`drain_steer`/`drain_or_close_steer`直接消费原mailbox（后者可关闭），不是无副作用READ，不能因RPC重读而假定同一批仍在；itemId保持原值。`persist_steer`沿HostSteerCommit→原TurnSteerDelivery，后者claim后以`${turnId}:steer:${itemId}`调用原Transcript提交；保存与之后onSteerApplied投影/ack分别处理，重复item的payload冲突拒绝，原unknown不得升级为applied。旧端口缺receipt时consumer仅补legacy confirmation-only/空entries，这只表示旧调用返回，既不证明durable条目，也不证明Context已应用；HostSteerCommit内部durable命名不升级该证据。`persist_compaction`仍为旧onCompactPersisted入口，host内部生成自身operationId，wire仅返回persisted:true，不能据此取得与调用者原operation绑定的精确entry收据。各可选方法沿现有manifest/端口能力门禁，不将声明存在扩成全payload验收。

Gateway实读`GatewayWsConnection.ts:123–145/279–284/336–374/521–529`与`InProcessGateway.ts:1841–1877/2004–2036/2871–2927`：WS转交现有Gateway port；steer/cancel以原active run和itemId进入router/mailbox，close交router及原交互清理，history沿原readSessionMessages来源并进行epoch一致性读取，fork经原写预留/active检查/close后委托既有fork端口，replace/finalize交原coordinator。resumeSession当前只是返回原sessionKey，newSession只构造key，不能从这两个RPC成功推出已冷恢复或已持久创建。WS response.ok及abort/close的{ok:true}只确认该RPC路径返回，不是CommitReceipt，也不将A持久化写权迁给E transport；fork主/辅助范围、同输入SDK实际效果仍沿本表既有SDK7和三输入工件边界，不扩为104方法全行为通过。

本次仅追加本表、复用既有证据，不改E方法目录或B共享实现，不运行动态/strict。A119双生产源接线仍独立缺证，96/190前述限定复签不变；整个P0-29/阶段2仍由协调判定。

### 22:30 A119 原 commit 实体接线写集

已实读阶段2 README97–101最新裁决和阶段1 README464整文件例外：`src/agent/runtime/context/CommitReceipt.ts`唯一writer为A，纠正本表此前可能归B的表述；B仅RuntimeObservation原lifecycle映射，E负责共享root/EntityTracking/query联合案。A本轮精确写集为原CommitReceipt.ts、新`tests/agent/runtime/A-phase2-commit-entity.spec.ts`及本表。旧goal实查仍为阶段1objective/status blocked，工具不能resume/改objective，不假complete或新建替代；按新授权推进本有界任务。

E已确认原record.data补兼容EntityChange：session.commit/id原operationId/owner transcript/scope session/action commit；成功confirmed只指原receipt确认（confirmation-only不当durable），receiptId仅原receipt。catch固定result_unknown，仅原CommitResultUnknownError.receipt可带其receiptId，其他错误省略，不新造收据。correlation沿原observation scope显式原commit operationId，descriptor存在时以其可信session/turn覆盖，缺省不猜。原data字段保持、原record数量保持，不新增store/record/replay或持久格式。拟以原JsonlTranscriptWriter→commitTranscript保存/冷确认及ack loss核原身份和一次保存，交E原正常/throwing共享sink联合验收；本段不是测试通过或119关闭。

随后E最终统一合同覆盖上述初次对齐：原record correlation完全不改，原commit operationId沿entity.id及原receipt/data字段，E以entityId过滤；scope字面session只标领域类别，不作授权/索引；unknown实体元数据一律省略receiptId，避免将owner unknown token提升为持久确认。A已按此最终合同调整，原unknown error/entries/data保持，缺宿主session关联仍是未归属gap，不从冷历史补身份。

最终A原生专项两个测试身份 **2/2 exit0**：真实JsonlTranscriptWriter→commitTranscript→recordDurableMessage，success实体receiptId与原receipt/JSONL entry一致、原operationId不换；同operation再提交返回同receipt对象、save1/record1；关闭后新writer冷确认同receipt且无第二append。ack loss在真实append后抛原cause，保留CommitResultUnknownError/result_unknown、原已写entry和真实owner receipt，实体仅result_unknown且无receiptId/confirmed，save1/record1。correlation逐项等于原observation，不用commit id替换外层operation身份。没有观测范围的冷确认不补emit。入口已交E原正常/throwing共享sink案，A两项不代签联合接线/释放验收。

首轮动态 **1/2 exit1**：unknown业务断言完成后fixture清理先rm再writer.close，锁释放hook报ENOENT；已改为单hook顺序close→rm，修后2/2。首次依赖闭包strict0，清理修后同入口strict ES2022/NodeNext/noEmit最终 **exit0**，失败保留而不归产品。只修改上述A三文件，生产仅import type和原两record兼容data；无新catch/record/持久字段/业务存储/重放、无远端provider/安装/shared dist/提交。A119当前为A原生产事实与定向原生验证已交、E/B共享链待联合回收，仍不自行关闭整个119/P0-29/阶段2。

### A119 E 共享接线联合证据回收

上述“共享链待联合回收”现由E原owner交付替代，旧缺证/初次合同/失败记录保留。A本次只读实读[E最前A119交付节](E.md#a119-本轮交付与验证)、`tests/composition/E-phase2-host-commit-entity.spec.ts:42–183`以及最终14项/增量5项/SDK单项日志尾部，不重跑测试。真实Gateway→HostTurnUnitRuntime→原native accepted-input commit四案为normal、entity emit抛错、trace emit抛错、真实append后ack loss：同可信root/store，host原invocation/unit与commit原operation/实际entry receipt保持，原host envelope在trace/entity两边逐项相同、producer序列不重编，单次accepted write；normal及两sink故障模型发送1/单turn_result，ack loss发送0且error，不从已写条目提升为成功。ack实体phase=result_unknown且无receiptId，原host commit-input无confirmed，符合A最终合同。

同一run再次提交不新增emit/effect；两实体类型重复query及commit entityId精确query均不重emit，正常/trace故障返回原eventId/producerId/sequence，entity故障明确unavailable；原host producer.started/ended各1，dispose第二次不重复。E序列连续性调整只收原合法非实体envelope的紧凑区间，不建第二事实历史；合法过滤不造gap，真缺序/非法元数据/容量裁剪仍显式。sidecar producer保持独立，不能用本host断言替代其身份。

A实读`/tmp/pilotdeck-phase2-E-host-commit-final2-20261020.log`确认组合 **14/14、fail0/cancel0/skip0**；`/tmp/pilotdeck-phase2-E-host-commit-delivery-final-20261020.log`确认追加query-id/strict delivery受影响增量 **5/5**；`/tmp/pilotdeck-phase2-E-host-commit-sdk-alias-20261020.log`确认受目录alias影响scenario2+8所在单项 **1/1**。均为重叠验证，不累计成20个不同测试。最终strict0沿E已退出26155交接，`/tmp/pilotdeck-phase2-E-host-commit-strict-final4-20261020.log`为空本身不独立证明exit0；E首轮fixture/sidecar producer断言/factory误用失败历史保留在E表。A原生2/2不重跑或并入E计数。

据此复签阶段0A coverage119与conformance147所指“两个A生产实体未接同store”的具体缺口已在当前本地源码与行为证据中限定补齐，替代此前该项未接线的当前状态；不代签其他实体/全payload、远端provider、OS隔离/平台、冻结旧peer/SDK发行或阶段2/P0-29整体。只追加本表并交协调，不新增实现、provider调用或测试进程。
