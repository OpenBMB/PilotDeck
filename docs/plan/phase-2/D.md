# 阶段2 D 组

## R1/R2 有界补证登记（2026-10-20）

按协调最新授权接原 `P0-29-evidence.md` 有限动作表 R1/R2，先登记唯一 writer：原 D `tests/tool/D-phase1-world-port-matrix.spec.ts` 仅追加一个 replacement 跨代组合；原 D `tests/tool/D-phase1-execution-fork.spec.ts` 仅追加部分写后失败与 cleanup 失败的确定性 adapter 输入；本文件与 D 独占工件目录 `docs/architecture/runtime-review-20261016/D/artifacts/phase2-R1-R2-20261020/`。生产仅在实际暴露 D owner 缺陷时定向修改，当前无生产修改计划。他组全部 dirty 保留，不写 E 装配/SDK。

R1 保留旧 43 方法引用，真实 ProviderHost/Lease replace、同 key pending 拒绝、一个已接纳 read 排空后新 generation 独立、旧引用围栏和旧 cleanup owner。只跑新增名称，不重跑原 43 close/35 drain。R2 保留原 Nsjail fork/copy/失败路径，以原 handle adapter 在一个文件成功落盘后目标 write 失败；核源 bytes、双 disposer、成功 drain 删除目标和原错/无 transaction。cleanup 失败按实际合同核 AggregateError：create 失败释放 reservation，但未删除 targetRoot，下一 fork 因已有目录拒绝；不混同 settlement 失败保留 reservation，不做补偿 retry。仅最小新增输入与对应 strict noEmit；真实 Linux 本轮未验证，旧 cgroupConfigured=false 证据不认证 enforcement。不安装/新增基础设施，不重跑已接受 B effects、D73/97、E D74/146，不提交/推送/部署/shared dist。

本轮结果：R1 **1pass/0fail/0cancel/0skip、exit0**（case8.97175ms/总592.909125ms），R2 **2pass/0fail/0cancel/0skip、exit0**（case19.744083ms、18.927292ms/总468.7ms）；两入口各自 strict noEmit **exit0**，scoped diff check **exit0**。四条命令均一次成功，无失败重试，无生产修改。准确命令与各退出值见 [validation.json](../../architecture/runtime-review-20261016/D/artifacts/phase2-R1-R2-20261020/validation.json)，同目录保留两份原始 TAP、两份 strict 日志与 R1/R2 三份 JSON 工件。

R1 同一 sandbox 的旧 handle generation1 先持住 fs.readFile，Host replace 到 provider2/network allow，旧 Lease release 已开始但未排空时同 key create 被 session_conflict 拒绝且 provider2 create 为零；read 返回 g1 标记后 release 完成，generation2 独立创建。预先保存的旧 43 个函数值（8同步/35异步）在新 generation 创建后及其43方法各一次调用后均拒绝，底层旧方法总2次（workspace/create与read）、新方法恰43次；旧 codeRuntime/transport/background stop/dispose/workspace cleanup五项只归旧 owner，两 owner/provider dispose各1。此为一个 replacement 组合，未重复逐方法 drain，Port 返回为受控 fixture，不认证43项OS效果或Gateway装配。

R2 原 fork 已实际写出 target workspace/file，第二个 artifact write 注入原 Error；双 disposer 开始后各持 gate，此时目标文件仍有原 bytes、source workspace/artifact逐 Buffer 不变、并行源 reservation 拒绝 contender，未返回 transaction。成功 drain 分支删整个 targetRoot、直接返回同一个原 Error；cleanup失败分支只 source dispose成功，target disposer失败与原write Error按 `AggregateError([original, AggregateError([cleanup])])` 身份保留，目标partial目录保留。创建失败已释放 reservation，下一原fork到达既有存储检查并被 `storage already exists` 拒绝，未创建额外handle；provider dispose未补偿重试，双 disposer共各1。未触动已有 settlement失败保留reservation合同。真实Linux中途失败、nsjail worker及cgroup enforcement仍未由本轮验证；R1/R2确定性补证已交协调，不宣称P0-29/阶段2整体关闭。全部test/strict进程已退出。

## 23:00 single复验与D94/159/160/162去重交接

协调已确认B修复single fallback，本轮只运行原`tests/agent/modules/D-phase2-legacy-capability.spec.ts`，原Node22前缀+`node --import tsx --test --test-timeout=15000 tests/agent/modules/D-phase2-legacy-capability.spec.ts`最终 **1pass/0fail/0cancel/0skip、exit0**，case9.962666ms/总1273.470625ms。原案未改，execute-only与省略methods两分支均执行：真实consumer→默认dispatcher→ToolRuntime/PermissionRuntime各一次，合计effect2/observer2，operation=execute及原run/operation/idempotency保持。此前0/1首分支失败历史保留在下节；该案现在绿，不再列当前红。生产修复归B，D未改hostToolPort、未重跑batch/SDK/strict；进程56753已收退出。

只读核原来源D94（ME543–569汇总验收）、159（nsjail各session port替换/rollback/限额）、160（native world/scheduler关闭与替换）、162（tracking/sink/query生命周期），不将汇总来源再各列一套同义门禁。实际读取原world-port-matrix validation+test、execution-fork-hook validation+本地/真实Linuxtest、active-ask-runtime-replacement validation、当前D tracking/E entity-query/shared-sink/host-commit专项。已充分限定复签：43方法关闭准入且35异步逐项持门drain；原Gateway退休/显式abort/同key generation1→2和旧world拒写；fork commit/rollback/closing-copy、失败结算保留原错与目标占用；共享store固定handle project scope、双project同session query、C+D同sink正常/throwing及一次释放。只读消费，不重跑，不把fixture扩成全部实际OS端口。

去重后具体未覆盖格如下（是建议最小后续动作，本轮未新增或运行）：

| 唯一格及原条款 | 现有证据为何未覆盖 | 最小动作与准确owner |
| --- | --- | --- |
| R1 原支持Port在同sandbox新旧generation替换下的归属（D94/160，159仅实际nsjail适用部分） | 43方法测试逐项关闭/drain但无新generation；Gateway真实换代案只实际核write_file/旧fs，不能拼为43方法跨代接线均验 | D沿原world矩阵与ProviderHost/Lease，在一个固定replacement组合中保存旧Port引用、持住一个已接纳调用，核旧release前同key拒新、释放后新binding及新Port独立，全部旧操作不得进入新provider、cleanup只回旧owner；8同步/35异步沿原矩阵，不新造不支持Port。E Gateway装配若需改则交协调/E，D不跨写 |
| R2 原Nsjail fork部分复制后失败的rollback（D94/159） | 现有真实Linux案验证正常commit、显式rollback及copy-prepare处关闭；failed-settlement是Host fixture commit失败，占用保留，非原copy已写目标后异常 | D沿原`NsjailProvider.forkSessionStorage`最小一个源read/目标write故障：已复制一个文件后原copy拒绝，断言源bytes不变、source/target disposer各应尝试一次、成功drain后target root删除、原错误保留、未交付transaction；cleanup也失败时仅按现有AggregateError/保留占用合同核，不新造重试。owner为D原provider/fork测试，真实Linux仅在原合法环境执行 |
| O1 更换runtime/sink/query路由的既有生命周期（D94/162） | 同store双project、单sink正常/throwing/flush及scope固定已证；未见旧runtime释放后新runtime查询路由与原producer结束在同输入核验 | E沿原registry.invalidate/reload既有路径一个组合，D只供create/stop/dispose计数与固定handle scope：旧producer排空/结束、新producer身份独立、旧记录不改归属、不重emit历史，query走明确source/scope；旧sink失败不改工具效果或重复终态。当前store/downstream构造后固定、无热setSink API，不为此条新增热切换功能。E组合/TraceStore/EntityTracking，B原producer生命周期，D原Tracking各守writer |

外部余量单列而非第四个本地变体：D159 cgroup enforcement/kill/release需原合法delegated root；原Linuxfork明确cgroupConfigured=false，不代签该门禁。原D94 E9完整FAIL与分run证据继续保留，不要求重跑未变全部八项/全Port真实OS/全SDK。capacity已有原provider专项，但未以参数生成证明cgroup enforcement。

给E独占`tests/composition/E-phase2-tool-provider-trace.spec.ts`的D74/146只读交接：已交D自然scheduler三案及E同进程真实dispatcher三案证明host parent白名单，B/C HTTP provenance另案证明attempt/audit；尚缺同一默认stdio turn中自然工具调用前后实际localhost adapter请求与原trace query相联，不能拼原两类green。`sidecarDefaultModuleDispatcher.ts:268–283`从host capabilityContext取execution/context再委托原executeAll；`sidecarToolContext.ts:75–98,172–185`仅以原input.execution.identity与可信session/turn重建parent，外部payload不能造，未绑定不补parent。`ToolRuntime.ts:47–64`准入复制冻结白名单，nested不能替换；`:504–529`自然Pre/Post/Permission hook将同parent交Lifecycle。期望字段sessionId/turnId/runId/operationId、原有才有idempotencyKey；自然tool hook parent不应凭空增加requestId/messageId/attemptId。

最小E断言：用原Node world包装`fs.readFileInRange`仅计目标input.txt一次（`readFile.ts:482`真实路径；小文本固定offset/limit避免合法扩读），或`fs.writeText`目标一次；真实toolCallId在第一个HTTP响应tool call、原工具结果/下一HTTP request的tool result、natural hook.payload.toolUseId及trace工具事实保持同一值，副作用不由observer/event数替代。read案自然PreToolUse/PostToolUse各一次、session/turn与原parent白名单相同，PermissionRequest/Denied不因只读案强求出现。read成功/字节或write实际文件内容、下一模型isError=false及result配对一份；provider创建/关闭各一次，重复query零新HTTP/效果。两个HTTP调用各自logicalCallId/attempt/requestLogId按原实际值关联，不能强行同一个logicalCallId、不能把model attempt等同toolCallId或parent operation。C streamModel原attemptId=requestId，TraceStore按requestLogId/requestId/attempt/logicalCallId匹配原audit及requestBody/bytes；保持现有mapping unavailable/reasons，不要求reconstructable=true。normal与非strict观测sink故障均保持工具效果一次、HTTP两次、原terminal不重复；故障query显式原loss/reasons。strict deliver若被注入拒绝是另一合同，不假定业务不受影响。仅localhost实际adapter/Node world/default stdio边界，不认证远端计算、OS隔离、Hook持久once或全trace完备。

## 22:30 D73/97 单一联合余量登记

已实读README末尾A119裁决：B写RuntimeObservation生命周期映射、A写CommitReceipt原receipt实体元数据、E写共享sink/query与专项；D不跨写，不将此接线与D73/97混为同一验收。实际get_goal仍原阶段1objective、status=blocked、tokensUsed=1905356、timeUsedSeconds=3606、updatedAt=1792473003，remainingTokens/completionBudgetReport=null；工具不能恢复active或改objective，保持原值，不假complete或create替代。

来源为phase-0-work-items.md的D/coverage73（SEP09，raw fact/文件快照/message/receipt共同核验）及97（beforeToolCommit身份/数量/顺序/lifecycle/权限阻断/禁止Context与固定提交）。只读现有B `phase1-tool-results.spec.ts` 五案是pairing顺序/duplicate/orphan/补偿准入，不是plugin effects五限制动态验证；`loop-plugins.spec.ts`有执行后hook失败仍保存事实，但未找到数量/顺序/lifecycle/禁止Context逐项负例。`LoopPluginRuntime.ts:319,373–381`已有这些限制，源码存在不冒称动态通过；内部裁决及其负例仍归B。原deny不可提升1/1已接收，不再重跑；cancel/unknown原证据不重复。

已实读B `recoveryPolicies.ts`两项prepareResults：tool-recovery annotate复制结果，large-file-repair在其后分析结果并原样返回，afterToolCommit才应用恢复控制；该链未见与D真实效果及A文件快照/receipt的同输入联合工件。A `file-history-durable-event.spec.ts`与A阶段1记录418–422已交原trackEdit等待durable、JSONL/replay/rewind，最终原三案+日志四案7/7；这是A既有证据，只读复签，不重复跑。不能把两组分别green拼成同批扩展链已通过。

本轮唯一D必要案：原`tests/tool/D-phase1-tool-receipt-projection.spec.ts`复用实际ToolRuntime/PermissionRuntime/JSONL/ContextStore/CommitLedger，同批一条write_file成功及两条真实invalid_tool_input，接A原FileHistoryStore与同一writer，经过B原tool-recovery→large-file-repair的beforeToolCommit，再原固定commit及afterToolCommit。核raw结果先于扩展且不变、重复失败注解只入原投影、三条身份/数量/顺序及lifecycle不变、beforeToolCommit Context/receipt不变、原文件效果一次、快照事实/投影/receipt同一session/turn/调用批次；原A snapshot有自己的entry事实，不伪造成同一message receipt。只改此D测试及本表，无生产改动。B内部其余负例、A存储实现不接管；D74/146仍保留同自然tool/local HTTP/stdio/trace候选，不另起案。

最终结果：原Node22前缀`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/bin:/bin`，命令`node --import tsx --test --test-timeout=15000 --test-name-pattern='builtin result preparation preserves' tests/tool/D-phase1-tool-receipt-projection.spec.ts` **1pass/0fail/0cancel/0skip、exit0**，case49.066292ms/总2041.778083ms；同入口原ES2022/NodeNext/esModuleInterop/skipLibCheck/strict/noEmit **exit0**。这是一个distinct联合案，不将重试次数累计为新案。三条raw tool_result在prepare前已记录，结束后逐entry相等；其共同receipt绑定`t:step:1:tool-results`且唯一step_completed同receipt。原写入1、executeAll批次1、两个参数错误无文件；同session/turn两个file_snapshot_recorded保留原entry，backupFileName=null/version1表示创建前不存在，非已有文件bytes备份/rewind认证。tool-recovery实际先于large-file-repair，两条错误带Repeated failure注解，原results不变；beforeToolCommit原Context snapshot/保存数不变；工具投影恰一message/三blocks，原message receipt与Context mutation恰一绑定，saves2（call1/result1）。afterToolCommit大文件策略返回retry、追加恢复提示，不重执行tool或重存结果；这是Loop恢复决策，非transport重试许可。

失败历史保留：首轮动态0/1把JSONL去除undefined字段误判为raw变更，strict2发现fixture缺permissionContext/recovery metadata未知类型及message联合类型；修原序列化比较和类型后第二轮0/1误把null backup描述对象当null；第三轮0/1错误取afterToolCommit恢复提示之后的最后一条Context receipt，strict2余一处可选message。按原合同将receipt断言置于进入afterToolCommit时并在结束后核同receipt仍恰一条，message显式收窄，最终上述1/1+strict0；无生产修复、未弱化raw/receipt/单次效果断言。缺文件ENOENT日志为原创建前探测，不等于OS隔离认证。所有test/strict进程已收退出。

交协调/B的唯一剩余子类：B-owned LoopPluginRuntime扩展effects限制的定向动态负例（数量/顺序/lifecycle/禁止Context），现仅静态限制+既有pairing/失败保存与本联合案，不写成全扩展点通过；原deny负例已交不再列缺。准确writer为B `LoopPluginRuntime.ts`及其原loop-plugins/phase1-tool-results专项，D只提供本批真实事实/receipt合同；若需生产修复由协调交B。A原FileHistoryStore/Transcript/CommitReceipt生产仍A，当前没有本案暴露的跨owner生产缺陷。D73/97本轮同批内置两prepareResults+快照/raw/message/receipt连接余量已补，整体是否收口仍由协调核B余项；D74/146未启动。无远端provider/安装/提交/部署/shared dist，未重跑cancel/unknown或已交deny。

## P0-29 legacy execute 消费边登记

**最新writer纠正：**协调实读阶段1 README157后确认`hostToolPort.ts`整文件归B，修复/真实dispatcher专项已交B。D收到纠正时尚未编辑该生产文件，仅新增下述D测试并登记计划；已停止生产编辑/后续修复和复跑。下面“D仅改一行”是已撤销计划，不能当现行writer授权。D测试可供B只读参考，不代替B专项，不重复batch SDK；保留所有他组dirty。

已启动的D单轮反例结果已收：`node --import tsx --test --test-timeout=15000 tests/agent/modules/D-phase2-legacy-capability.spec.ts` 0pass/1fail/0cancel/0skip、exit1，总1123.787167ms。execute-only方法目录第一轮请求被原dispatcher拒绝，经consumer转换为error，测试success断言失败；第二个省略methods分支未执行，不冒称已动态覆盖。未执行strict或修后复验。`git diff -- src/agent/modules/capability/hostToolPort.ts`当时为空，D零生产修改；新增D测试原样留作反例，当前是未收口红测试，不合入通过计数，后续由协调/B决定接管或保留方式。所有进程已退出。

执行侧准确交接：原protocol声明execute、execute_batch；默认dispatcher单execute解析一条call后调用同ToolPort.executeAll并向observer回报一份结果。最小B验证应从真实createHostCapabilityToolPort发请求到真实dispatcher，不人工补operation；固定单call，断言payload.operation=execute、parent run/operation/idempotency保持、ToolRuntime/PermissionRuntime执行1与observer1，若核省略methods需另有实际分支结果。该案为同进程真实adapter/dispatcher接线，不等于stdio/TCP或冻结旧发行兼容；缺operation拒例仍可由E目录维持。D不补wire默认、不修改batch或追加重试。

E准确反例只读裁决：`protocol.ts:54`原HOST_CAPABILITY_MODULE_METHODS已有execute；`hostToolPort.ts`的methods非batch/省略时原fallback调用无operation，`sidecarDefaultModuleDispatcher.ts`要求operation且已有execute分支。既有capability-tool-port测试用模拟callModule响应绕过真实dispatcher，E natural hook测试则人工写operation，两边单测不能证明接线。属当前已支持方法缺字段，不是新增功能/阶段3扩展。按本次唯一writer授权D仅改`src/agent/modules/capability/hostToolPort.ts`该payload一行，新增D独占`tests/agent/modules/D-phase2-legacy-capability.spec.ts`与本表；B日志改动/E dispatcher/方法目录不跨写。先以原consumer→原dispatcher→ToolRuntime/PermissionRuntime构造一个execute-only peer反例，再修字段和定向strict；省略methods旧调用同专项验证，无重试/新wire/默认batch变化。

最新授权同步（2026-10-20）：已实读[持续推进授权](../autonomous-continuation.md)顶部生效段。协调可无人值守处理普通技术/接口/依赖裁决，按书面收口和下一阶段组表/writer/门禁依次推进2→3→4；本文旧“阶段3–5未授权/结束即停”仅为历史。D当前仍执行协调已派阶段2有界任务，不自行进入3/4，阶段5未授权。原模型、dirty、catch、旧goal真实性及不自动commit/push/deploy/install/买资源/超provider额度约束保持；不因普通技术选择等待用户确认。

状态：首轮登记与 TRACK-04 本地实现/定向验证已交；TRACK-03、公共消费及联合验收待交接，阶段2未关闭。唯一 writer：原 D 会话。

有界目标：P0-20 TRACK-03/04；P0-21 执行实体源；P0-32 fork 协作；P0-28/29 执行环境补证。

沿阶段1 D 整文件 writer：tool/sandbox/permission/执行world与Tracking。scope、producer 水位、loss/reasons、结束屏障；辅助 fork 只负责执行侧。缺 cgroup/规范原件仅限相关认证，继续本地/现有已授权 Linux 独立工作。

遵循 [总表](README.md)。开始前在此记录 get_goal 真实结果、原来源行、精确文件 writer、依赖与最小验证。无法恢复旧 goal 不伪 complete，不阻止已授权可执行工作。

## 首轮登记（2026-10-20）

实际 get_goal：objective=`完成D已分配阶段1P0-13–14、P0-07工具执行侧、P0-28已授权环境验证及D生产catch日志逐handler收口；保留Linux原LIFE两门禁失败，待B实际修复交接后按原入口复验；仅在指定worktree、按唯一writer及已批准合同实施和适用验证，不推进阶段2–5。`；status=`blocked`，tokensUsed=1905356，timeUsedSeconds=3606，createdAt=1792469397，updatedAt=1792473003，remainingTokens/completionBudgetReport=null。这是旧阶段1目标，工具不支持恢复 active/改 objective；不假 complete、不另建替代 goal，按当前明确阶段2授权执行。旧目标文字不代表最新 Linux 门禁状态，沿阶段1收口证据保留。

指定 worktree `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，branch=`standalone_alpha1_clean_1009`，阶段1提交 `43bc9a502`、阶段2计划 `7e491d138`。起始保留 `pnpm-lock.yaml`，以及 A/C 在途文档、collector、streamModel 和两组新增测试；不跨写。

| 原来源 | D 子义/当前处置 | owner 与依赖 |
|---|---|---|
| P0-20 L197–203；D issues TRACK-03/04；src-d-coverage-68/114/122/124 | 首项 TRACK-04：兼容查询保留共享源 completeness/reasons，不再把所有缺口写成 truncated。TRACK-03 枚举构造端、scope root 显式注入另行接账 | D `SessionExecutionTracking.ts`；E `RuntimeObservation.ts`/`EntityTracking.ts`/`createLocalGateway.ts`，scope、loss、producer/flush 结束屏障不跨写 |
| P0-21 L206–213；src-d-coverage-86/146/162 | 执行 create/stop/dispose 事实来自实际 provider 调用；generic/compat 同源，unknown 不冒充无副作用 | D 领域 producer；E 公共 schema/能力/export/分页/授权/脱敏/持久查询；两领域整体验收不由 D 单源代替 |
| P0-32 L309–316；MC-05；src-d-coverage-162 | 执行 fork 辅助能力、源/子文件状态实际写点交 A；不改主结果，不发明 owner | A session/storage/artifact，D provider/world/fork；公共形状 E 协调 |
| P0-28 L273–279；P0-29 L282–288；X13 | 登记精确源码、dirty、Node22、命令及适用证据；本轮先补本地同源查询与故障注入 | E 联合入口；Linux/真实 transport/provider/重启/旧 peer 各列缺证，provider 既有额度不增加 |

首项精确 writer（先登记后编辑）：D 独占 `src/sandbox/SessionExecutionTracking.ts`、新增 `tests/tool/D-phase2-execution-tracking.spec.ts` 及本文件。该 D 返回类型改为源 `process_local|incomplete` 并增 `reasons:string[]`；E Gateway 当前直接引用此类型，wire/SDK 枚举消费由 E 接账，不代改。原 `tests/tool/session-execution-entities.spec.ts` 含旧 truncated 断言及尚缺 SDK 源，由 E 联合入口接账，当前不争抢整文件。

TRACK-03 现状：生产 `createLocalGateway.ts:603` 已 `new SessionExecutionTracking(entityStore)`；D catch 与历史 entities 测试仍 default/number 构造。当前构造兼容仍允许私建 store。所需 E 交接为 scope root 身份/共享 store 的正式注入签名、通用/兼容 query 授权 scope 与缺能力返回；D 不擅改公共/组合入口或声明跨 project 已通过。

最小验证：新 D 测试注入原 RuntimeEntityStore，比较 generic/compat eventId、operationId、producer sequence、identity；分别制造 sequence_gap、record_conflict、buffer_overflow、downstream emit/flush 故障并保留原 reasons；provider 原 Error、单次调用及 result_unknown 不受观测失败影响。仅补受影响 catch case 和新入口 strict noEmit，不跑无关 suite，不写 shared dist、不 commit/push/deploy/install。

## TRACK-04 首次实现与验证

已实现：兼容投影直接保留 `EntityHistory.completeness` 和独立复制的 `reasons`，类型引用共享源，records 仍由同一 store 投影；不新增事件/缓存/业务 writer。未改 observe/catch handler，原 catch 清单无需新增位置。新测试覆盖同一 create/stop/dispose entity、三个 operation、dispose 一次、查询副本不可回写；原 store 制造 gap/conflict/overflow/下游 emit 与 flush 故障，保留原原因集合及 provider 原 Error、单次调用、result_unknown。

本机 Node `v22.23.3`，以下命令均在指定 worktree，统一前缀 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/bin:/bin`：

- `node --import tsx --test --test-timeout=20000 tests/tool/D-phase2-execution-tracking.spec.ts`：首轮6/6通过。strict发现测试中assert空数组将reasons收窄为never[]、试图修改readonly data两处；修正测试为后续空数组断言及新建冲突envelope后，最终6pass/0fail/0cancelled/0skip、exit0，总273.290125ms。不是12个distinct case。
- `node node_modules/typescript/bin/tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck --strict tests/tool/D-phase2-execution-tracking.spec.ts`：修正上述两处后exit0，仅此依赖闭包。
- `node --import tsx --test --test-name-pattern='provider logging retains' tests/tool/D-catch-logging.spec.ts`：1pass/0fail/0cancelled/0skip、exit0，保留operation日志、原错及entity-only sink语义。
- scoped `git diff --check` 无诊断、exit0；新增测试 `git diff --no-index --check -- /dev/null tests/tool/D-phase2-execution-tracking.spec.ts` 无诊断、exit1为新增文件差异。全部测试/编译已退出。

这是本地 provider fixture + 真实 RuntimeEntityStore/RuntimeObservation 的6个新案与1个受影响回归；不认证实际OS provider/transport、scope隔离、producer结束屏障、重启或旧SDK。TRACK-04本地映射完成；E需消费新的incomplete/reasons到wire/SDK、更新历史truncated断言并补实际transport。TRACK-03及P0-20/21/29整体仍未关闭。

## 给 A 的执行 fork / MC-05 精确交接

2026-10-20按A本轮请求只读核对，不跨写：

| 事实/返回能力 | 当前实际点与owner |
|---|---|
| provider fork能力与返回 | D `SessionExecutionProvider.ts` 的 `forkSession?` 返回仅 `{commit():Promise<void>;rollback():Promise<void>}`，没有aux completeness/reasons/复制范围字段。`SessionExecutionTracking.ts:65` 仅按真实方法存在转发。`SessionExecutionProviderHost.ts:73–92` 按源sandbox owner选择provider，缺方法报`provider_unavailable`，commit成功才登记target owner；Host方法自身存在不能证明底层provider支持。`probe()`仍直接透传当前provider readiness，不额外编造fork能力 |
| 执行存储实际复制 | D `NsjailProvider.ts:345–405`：从source.world.fs读，经target.world.contextStorage.fileHistoryFs mkdir/writeFile/chmod写；仅workspace/home/spill/artifact，home/.pilotdeck跳过control/browser；拒特殊文件、受100MiB/10000项/depth64限额。缺contextStorage明确抛错，失败释放handle并删targetRoot，cleanup失败AggregateError。不代表缓存/browser/control全部继承 |
| transaction生命周期 | D `SessionExecutionForks.ts` 保留source/target reservation到第一次settlement完成，commit/rollback共享第一Promise，失败保留reservation；dispose排空。当前没有副本完整性查询返回。阶段1已交本地与Linux证据，本次只读核对未重跑 |
| 组合/主宿主消费 | E `createLocalGateway.ts:899–906`选中provider时安装executionStorageFork，缺root或方法明确抛错；`GatewaySessionHistoryBundle.ts:149–164`转交宿主fork。`src/web/server/forkSession.ts:419–443`先prepare执行fork，再durable fork，再commit，失败rollback；返回WebForkSessionResult没有辅助状态。**该web整文件是阶段1 E例外（phase-1/E.md:34），A不可仅凭session目录归属跨写** |
| 辅助能力静默缺失点 | E上述web文件`createLegacyStorageForkPort`对`copyTranscriptSidechains?`/`copyFileHistoryBackups?`/`copyToolResultArtifacts?`用可选调用，缺方法仍可写Transcript。A原`session/fork/ProjectSessionForkPort.ts:25–26`返回`Promise<void>`；`NodeProjectSessionForkPort.ts`复制tool-results/file-history/subagents及重定向引用。现无结构化报告区分未提供/未复制/完整；A可在自己原文件修实现，公共形状及web消费交E，不得用执行fork成功推断辅助全量成功 |
| MC-05缓存owner | 当前真实路径`agent/modules/checkpoint/hostToolCheckpoint.ts:20–27`拥有Host单turn的readFileState/writeSnapshots，构造和snapshot经`seedStateProjection.ts`复制；`sidecarToolContext.ts:154/156`消费同Map，D `ToolRuntime.ts:57–64`仅nested执行缺省懒建共享。`contextInheritance.ts:30/35`与`SubAgentSession.ts:183–184`复制父seed，不共享跨子可变Map；生命周期由原Host/context作用域释放，非独立全局registry |
| MC-05实际缓存写点 | D `tool/builtin/readFile.ts:229/308/368/410/452/515`写readState，459/522写可写快照；`filesystem/seedReadState.ts:73/78`在路径/文件核验后seed。`writeFile.ts:170/178–179`、`editFile.ts:211/219–220`、`editNotebook.ts:299/308–309`在实际写成功后失效旧读缓存并recordWriteSnapshot；`filesystem/writeSnapshots.ts:26–27/36–46/49`为快照写入、失效、新鲜度fs核验。它们不能证明跨进程实际写owner |
| MC-05恢复实际文件写点 | A `session/filesystem/FileHistoryStore.ts:271`调用`restoreBackup.ts`；后者39–47 unlink目标，69/71临时文件writeFile/copyFile、74 chmod、76 rename发布，原FileHistoryFsPort是字节效果owner；D world提供/围栏该Port（`ExecutionWorldBundle.ts:179–183`，NsjailProvider:247–248），D执行fork目标写点如上。恢复逻辑、缓存与Transcript是不同来源，不用workspace diff或mtime冒充实际写入归因 |

A所述collector overlap只覆盖本进程且tool显式路径的边界保留；跨进程或实际workspace写入owner缺证时应显式不完整。D不新增全局watcher或第二实体store。新增辅助结果公共形状需E协调后D才消费，当前不据此改事务主结果或关闭P0-32/MC-05。

## TRACK-03 scope 交接（协调批准后）

以阶段2 README 的最新精确裁决为准：`RuntimeObservation.ts`/`ObservationBuffer.ts`归B，`EntityTracking.ts`/`TraceStore.ts`/composition归E；上方首轮将RuntimeObservation泛归E的登记由此纠正。B新增readonly可选projectId/workspaceId/actorId，child/remote不可覆盖可信root，旧无scope不得冒充已归属；D仅适配原Tracking及自有测试。

首读现场：producer owners已共享，但RuntimeCorrelation尚无三个scope字段，child/remote仍spread覆盖。本轮先实现独立TRACK-03：Tracking构造只接收显式RuntimeEntityStore，删除default/number私建store入口；生产createLocalGateway已显式注入，不跨写。精确追加writer：原D `tests/tool/D-catch-logging.spec.ts`只迁移其一个构造端；新D阶段2测试补显式注入与缺store拒绝。历史`tests/tool/session-execution-entities.spec.ts`两处default/number调用需E在其公共消费工作迁移，不抢writer。可信root参数的实际类型及scope查询由B/E落盘后继续消费，不用本独立项宣称scope完成。

随后B实际落盘`RuntimeCorrelation`三个可选字段及child/remote的trustedScope覆盖（包括undefined去除对端归属）。本轮继续在原D文件消费：导出`SessionExecutionTrackingScope = Pick<RuntimeCorrelation, "projectId" | "workspaceId" | "actorId">`，构造签名`constructor(store: RuntimeEntityStore, trustedScope: SessionExecutionTrackingScope = {})`。仅白名单复制三个值建立Tracking root，不从ambient current或provider binding猜project/workspace/actor；current仅经remote保留trace/parent operation，其scope由B的可信root逻辑覆盖。E可按此精确签名注入host绑定scope，D不写CLI；旧store-only仍运行且归属undefined。查询授权/双project同ID隔离需E原store/query/root消费，不把producer单边正确当整体已通过。新增D测试核root输入后续变更、恶意ambient覆盖、create/stop/dispose跨scope调用与旧无scope。

实际结果：上述原Node22前缀下，`node --import tsx --test --test-timeout=20000 tests/tool/D-phase2-execution-tracking.spec.ts` 本轮9pass/0fail/0cancelled/0skip、exit0，总364.117917ms（前轮6个受影响案+本轮3个新案，不累计为15）。受影响`--test-name-pattern='provider logging retains' tests/tool/D-catch-logging.spec.ts` 1pass、exit0。两测试入口联合原ES2022/NodeNext/strict/noEmit命令exit0；原3个tracked D文件scoped diff-check exit0。全部进程已退出；无B/E文件修改、commit/push/provider调用或shared dist。

本轮D实际交付范围：显式共享store构造与可信scope producer适配、TRACK-04原reasons保留；不在D复制E的查询过滤/授权实现。旧constructor default/number已删除，唯一生产调用已显式传store，但尚待E注入第二参数；旧无scope只保留未归属事实，不能据process_local宣称已授权project归属。历史entities测试的两个构造调用与旧truncated断言仍明确交E迁移。本轮未重跑B producer结束屏障或E trace green；P0-20/21/29整体、真实transport/双project/重启/SDK未由这9案关闭。

## 多 project handle 绑定修正

后续E scope query已落盘，D仅原Tracking/自有阶段2测试适配（编辑前登记）：`query(sessionKey: string, projectId?: string)`直接透传原store，保持旧单project/未归属行为；同session双project不带project必须保留`incomplete/project_ambiguous/records=[]`，显式project各自6条。修正本测试原无scope聚合12条的过时断言，不修改E store/CLI。E将从原project composition绑定wrapper scope；当前binding不含project，D不从session/storage猜映射。前轮query缺参数的限制由本项更新，其授权/真实组合验收仍E。

此适配最终原Node22命令：D阶段2测试12pass/0fail/0cancelled/0skip、exit0，总2238.59325ms；同入口原strict noEmit exit0，scoped tracked diff-check exit0。明确验证：每project generic/compat同源各6，第三project空记录，无project两路均incomplete且唯一reason=project_ambiguous、records=[]；旧无resolver单project/未归属11项仍通过。E联跑的旧断言失败保留为合同演进后的测试迁移，非回退E隔离逻辑；本轮仍12个distinct case，不重复累计。只改D三个文件，无E composition改动，所有进程已退出。

协调批准后，仍仅写原D Tracking/阶段2测试/本表。准确交E签名：`wrap(provider: SessionExecutionProvider, resolveTrustedScope?: (binding: TrustedSessionBinding) => SessionExecutionTrackingScope | undefined): SessionExecutionProvider`。每次create在provider调用前同步解析一次、白名单复制三个scope字段建立该handle独立root，create/stop/dispose闭包固定同一root；不从异步current或session字符串推断。无resolver保持原constructor root兼容；有resolver但无映射时保持未归属，不fallback到constructor项目以免污染。resolver异常作为辅助观测故障warn记录后保持未归属，provider原调用继续且不重试；新增catch位置` sandbox.SessionExecutionTracking.resolveTrustedScope`。仍用原shared entity store，不增加scope registry。最小新增验证：同session双project并发create、后续映射/输入变更与相反ambient调用下全生命周期不串归属；无映射不继承constructor root；resolver异常不替换provider原错。旧无resolver路径由原两案回归。E负责原registry可信resolver、查询授权与隔离组合证据。

本轮最终：原Node22前缀下`node --import tsx --test --test-timeout=20000 tests/tool/D-phase2-execution-tracking.spec.ts` **12pass/0fail/0cancelled/0skip、exit0**，总741.764291ms（新增3案，原9案因原observe生命周期调用变化定向回归，不重复累计）。同入口原ES2022/NodeNext/strict/noEmit exit0；scoped tracked diff-check exit0，新增测试no-index check无诊断、exit1仅表示新增差异。测试与strict进程均已退出。本次仅本地provider fixture和原store/observation，不认证E registry/授权/query双project隔离或真实transport；旧`query(sessionKey)`尚无project参数，不能据producer归属正确声明查询已隔离。E按上述wrap第二参数接可信映射，未映射records三个归属字段均undefined，由其查询缺证/能力合同保持显式未归属。未改B/E/A文件、未提交/推送/部署或调用provider服务。

## P0-29 SDK2/3/4/8 D 片段证据消费

当前复签更新：下方旧modelPage红为历史。实际只读最终`/tmp/pilotdeck-phase2-C-sdk-final-gates-20261020.log`及同名目录三JSON：3pass/0fail/0cancel/0skip，5650.439167ms；每案liveModelPage/modelPage各3、rawModelJournal3，role均main、projectPath均等于可信session.projectKey、三个attemptId唯一。modelPage仍incomplete且保留原三条统计缺口，不将统计提升为完整invocation历史。原D工具效果、permission0/1/1、session35/38/35、execution2及dispose1保持。D70/SEP06据此复签上述SDK同turn限定接线已补，不再写待运行，不外推远端模型/OS隔离/发行。

D126/UNI08只读复签`tests/composition/E-phase2-shared-entity-sink.spec.ts`与E.md实际2/2交付：原createLocalGateway→Registry/Resources/Router同store，C原router本地fetch统计1+D原执行create/stop/dispose6，无重复event，重复query零emit/send/create；throwing sink不改send/create/stop/dispose各1，shutdown producer.ended一次、重复dispose不增加。该2/2不重跑、不计D新自测；只限C统计+D执行真实producer与本地provider adapter，不能代签所有领域/平台/持久恢复。

本轮余量合并（不扩大四场景）：D73+97共享raw fact/permission cancellation/toolResults提交边，既有D-phase1-tool-receipt-projection实际权限取消零写+raw/step/message/receipt同输入、写后取消drain、saved projection恢复/unknown不重写，B phase1-tool-results为配对单元；SDK deny是同turn零写+下模型isError，但不能替beforeToolCommit扩展点。D74+146共享parent/attempt/audit缺口，D natural Hook三案+B/E构造端仅证parent白名单与自然hook，B+C provenance本地HTTP audit4案仅证request/attempt编码，SDK三案模型是fixture而不是实际HTTP audit，不能拼成同输入全链；TRACK04与sink故障原12案已证reasons/业务不受影响，不重复。

编辑前登记唯一新增验证：只在D原`tests/tool/D-phase1-tool-receipt-projection.spec.ts`追加一个联合案，复用原fixture/JSONL/PermissionRuntime/ToolRuntime/ContextStore/CommitLedger，真实deny零写→B原LoopPluginRuntime beforeToolCommit先合法metadata再非法permission提升→原commitToolBatch回落原结果→一次消息receipt。无生产改动，不扩全扩展点。A依赖原writer/receipt权威、B扩展effects裁决（数量/顺序/lifecycle/Context禁止及两内置prepareResults）未覆盖项、C实际attempt/audit、E真实stdio父身份/trace查询保持各自owner；D74/146后续最小联合需同一自然tool call与真实本地HTTP adapter的parent/logicalCall/requestLogId/attempt及sink故障，当前只列缺口不另起第二案。

E交付后只读核对，未重跑、未改E测试或工件。原入口`tests/sdk/E-phase2-tool-query-chain.spec.ts`：public SDK → localhost WS → default stdio loop → 原permission/tool → fixture SessionExecutionProvider包原Node world。工件`/tmp/pilotdeck-phase2-E-sdk-tool-query-isolated-20261020/{read-only,write-allow,write-deny}.json`本轮实际读取并用JSON解析提取计数，非凭会话摘要认定。

| 工件 | D片段实测事实 | 查询与总场景边界 |
|---|---|---|
| read-only | creates1/readFileInRange1/write0/permission0/dispose1；tool.started1/tool.completed1 | session records35；execution records2、memory/process_local，reason=memory_history_process_local |
| write-allow | creates1/read0/writeText1/permission1/dispose1；tool.started1/tool.completed1。原测试canUseTool回调断言决定前writes0且output不存在，之后内容为E fixed output | session records38；execution records2、memory/process_local，同reason |
| write-deny | creates1/read0/write0/permission1/dispose1；tool.started1/tool.failed1且errorCode=permission_denied，第二模型请求tool_result.isError=true | session records35；execution records2、memory/process_local，同reason |

三份工件modelPage均records0、durable/incomplete，reasons=`model_stats_not_invocation_history`、`model_stats_operation_mapping_unavailable`、`model_stats_trace_mapping_unavailable`；原入口末尾model非空门禁仍红，E已交C/协调。这里只消费可见D片段，不记三整场景PASS、不增加D自测数；Node world fixture不认证Linux/nsjail或OS隔离，模型为本地fixture无新增provider调用。关闭dispose1为effects工件值，execution query在关闭前仅create两条，不冒称查询已包含dispose记录。后续总门禁由E/C按原入口复验收口。

## P0-29 本轮有界复签结果

末尾当前状态覆盖上段历史红门禁：已只读复核C最终三JSON与log，SDK2/3/4兼8 **3/3 PASS**，live/durable model各3且可信host项目/main/唯一attempt门禁均通过；统计仍incomplete，不等价完整invocation历史。D70限定同turn SDK submit→工具/权限→entities已补。D126的C+D同sink正常/throwing **2/2**按E实际交付及源码只读复签，无重跑。未以两批局部证据关闭P0-29全部来源。

唯一新增本地联合案`toolResults permission override cannot replace the original denial or duplicate its durable projection`落在原D测试，最终原Node22命令：`node --import tsx --test --test-timeout=15000 --test-name-pattern='toolResults permission override' tests/tool/D-phase1-tool-receipt-projection.spec.ts` **1pass/0fail/0cancel/0skip、exit0**，case24.836958ms、总1992.317083ms；同入口原ES2022/NodeNext/strict/noEmit **exit0**。准确同输入：真实write_file原permission_denied、合法metadata效果由下一插件读到、非法success提升被LoopPluginRuntime拒绝，commitToolBatch返回stop且保留原results未变；write0/实际文件ENOENT，raw tool_result1+step_completed1共享原tool-results receipt，投影message1/Context receipt同源，execution1/saves2（call1+result1），无补偿重复。

测试历史：首轮动态1/1，但strict暴露readonly view作为mutable效果、drainEventBuffer误用async generator；修后动态1/1，strict又定位assembled fixture缺message/hasMessageEnd；按原真实类型补齐后最终上述1/1及strict0。不算三个新case，未放宽业务断言；无生产修改。scoped diff-check0，全部进程已收退出，原SDK3/3、同sink2/2及四场景未重复运行。stderr plugin-dispatch错误是预期非法提升负例；ENOENT来自原缺文件探测，不据此认证隔离。

未覆盖项合并后只保留两组：**D73/97**中所有toolResults扩展点尚未联合全验（B的数量/顺序/lifecycle/禁止Context效果、tool-recovery与large-file-repair具体prepareResults；A原file snapshot及各扩展投影receipt，D供实际工具/权限）。本案只补permission不可提升与单次持久投影，既有取消/unknown/配对不另算缺口或重跑。**D74/146**同一自然tool call的跨stdio parent→actual本地HTTP request/audit/attempt→trace query及sink故障仍缺整链，需B/E保留可信parent及stdio观察、C供实际adapter audit、D工具效果/原operation；不以SDK fixture模型统计或分别green的Hook/audit拼为通过。最小候选为一个固定tool call前后两次本地HTTP attempt加同trace查询，不需远端额度；本轮已用完一个新增联合缺口范围，未启动第二案。阶段2/29仍交协调验收，无commit/push/deploy/install/shared dist。
