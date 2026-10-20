# C 组审核

## 当前目标与完成标准（2026-10-19 修订）

采用本会话收到的用户批准目标修订：完成C组适用协议的逐条符合性审查，映射条款到实际模块、实体、类、函数及行覆盖，依据当前代码和证据逐项判定“满足、不满足、证据不足、不适用”。交付为可复核符合性矩阵及结论；保留全部问题、失败、原始证据，不负责修复。此标准替代此前“存在失败不得完成/必须全部实现通过”以及开放式持续补探针的结束标准。历史段落中的“goal active/未完成/未验收”是各次检查点，不代表修订后的工具状态或必须修复后才能完成审查。

实际工具核对：本轮首先get_goal返回旧objective“继续完成 C 组 M12–M13 与 X04/X05/X12 模型侧审核，保持未通过结论，继续真实 provider/ACP/Gateway 权限、durable accounting、部署门禁；只更新审计文档和证据，不修改生产代码、测试、构建或部署。”，status=`paused`，tokensUsed=21718170，timeUsedSeconds=59362。现有工具只能读取目标及更新complete/blocked/paused，不能原地修改objective或恢复active。因此以本节登记新目标、替代关系和实际paused状态；不虚假complete旧目标、不声称已恢复active。用户此次明确指示继续审查，以下文档工作按新授权推进，工具状态与审查交付状态分别记录。

审查完成状态：**已完成（2026-10-19修订目标）**。实现符合性：**不满足，另有证据不足项**。既有28项P问题全部保留open；原始15行作为实现门禁保留，无整改、无模块验收通过。交付为[当前四态矩阵](coverage.md#current-conformance)、[28项条款关联](issues.md#clause-links)、[ACP十一门禁](acp-acceptance-gaps.md#current-acp)及[完成性核对](completion-audit.md#current-audit)。矩阵逐项记录权威来源、实体/函数/行覆盖、证据类型、四态、差距/限制、双方owner与复验条件，保留63单元/126检查点和X01–X15全集身份；主责M12/M13六单元12检查点及X04/X05/X12模型侧，UNI-01–08/四场景与相邻条款均已处置。M16归B、M14/M15归D，未虚报跨组联合验收。catalog/辅助工具/Memory/Gateway/SDK实际读行及范围交接、环境尝试/补证条件明示，无未说明的C代码漏审；证据不足是最终审查判断，不等待实现修复。

本轮先归档此前已完成的[Gateway权限turn迁移](evidence.md#2026-10-19-gateway-权限-turn-与迟到统计迁移写)，未重跑：control53761/c645f2真实7088tokens冷统计完整，overlap44903/8ef92c真实7076tokens两笔stats已append后被迟到旧迁移write覆盖、cold仅synthetic8；原活跃Gateway run/events/公开统计和raw/业务记录完整。此格经过真实WS/默认stdio，未重开Gateway、无ACP/crash/旧费用结算恢复；本地费用为估算。运行结果来自会话工具交接，临时原数据已清理，归档没有冒称完整原始文件仍在。只写C六份Markdown，未修产品/改测试或脚本/构建部署/提交push/追加probe。旧goal经本轮读取确认仍paused，不调用complete或篡改其objective；历史active/未完成均按前述替代规则理解。

2026-10-19迁移覆盖公开Gateway统计：real-router-stats-migration probe追加`--public-gateway`，分别配`--case=control`及`--case=overlap`。首轮23298/6217b0与30850/071f5c均exit0；独立新Gateway只读，fetch/title0。control真实session完整31tokens/项目混合39；overlap真实31已append被旧迁移覆盖后，session usage回退scope=project/seed8、session models为空，project仅synthetic8。原settlement/raw不变，不是Gateway发起turn/WS、crash/ACP或旧费用恢复；28项open/15门禁、未完成/未通过/未验收、goal active保持。详见[evidence](evidence.md#2026-10-19-迁移覆盖后的-gateway-公开统计与-session-回退)。

2026-10-19真实Router迁移交错：新增[real-router-stats-migration-probe.mjs](real-router-stats-migration-probe.mjs)，复跑`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-stats-migration-probe.mjs --case=control|overlap`（分别选择一个case）。control37420/1b35e1与overlap67000/b554d9均exit0；各唯一真实HTTP200/31tokens/raw和原settlement完整。旧seed8 synthetic tokens；顺序cold两笔39，交错已append真实31被迟到迁移write覆盖、cold只8。两首control因JSON undefined比较失败保留，非生产问题。补M13.b.2/X05，不代表全部账丢失、Gateway/ACP/自然并发或旧结算恢复；28项open/15门禁、未完成/未通过/未验收、goal active及部署保持。详见[evidence](evidence.md#2026-10-19-真实-router-统计在迁移交错中被覆盖)。

2026-10-19统计迁移并发/中断：新增[stats-migration-race-probe.mjs](stats-migration-race-probe.mjs)，`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/stats-migration-race-probe.mjs`，首轮25513/6fdfd9 exit0。顺序对照19 synthetic tokens冷读完整；双迁移交错中已append并返回的11tokens被迟到旧write覆盖，冷读19→8；完整write后/backup前SIGKILL格冷读8且旧源在。补M13.b.2/X05持久确认，非真实provider/Gateway/旧settlement或写中断/断电。28项open/原始15门禁、未完成/未通过/未验收、goal active及ACP/部署保持。详见[evidence](evidence.md#2026-10-19-统计迁移并发覆盖与写后备份前退出)。

2026-10-19图片Gateway正常重开：inline probe `--completed-replay --gateway-reopen`首轮55856/b41ce0 exit0。原Gateway正常dispose后独立新Gateway20845经真实WS完整读同run/7事件/4171tokens公开统计，同图精确重放/换图conflict，fetch/title/stage/append0、原transcript/stats/raw不变。是实例正常关闭/新进程，不是父宿主crash或旧ModelInvoker settlement恢复；28项open/原始15门禁、未完成/未通过/未验收、goal active，ACP/部署保持。详见[evidence](evidence.md#2026-10-19-图片-completed-run-的独立-gateway-正常重开)。

复跑：`real-gateway-inline-image-probe.mjs --completed-replay --gateway-reopen`在live防重后正常dispose原实例，启动独立新Gateway验证公开冷查询/同图重放/换图冲突；新进程防模型发送与收据写入计数，不执行旧operation恢复。

2026-10-19图片completed重放：inline probe `--completed-replay`最终54126/b8ae68 exit0。红图真实首turn4172tokens；同图/仅键顺序变化各精确重放8durable事件，仅改content为蓝图则conflict。后续POST/receipt新增0，run/events/公开统计/transcript/stats/raw完整不变。首83788蓝/红PNG压缩大小误预期失败保留；最终省略可选bytes，确保只变content。补正常附件防重，不推crash/旧settlement或owner reconciliation；28项open/原始15门禁、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-19-已完成图片-run-的同图重放与换图冲突)。

复跑：`real-gateway-inline-image-probe.mjs --completed-replay`在正常图片turn之后追加同图、键顺序变化、仅正文换蓝图三个提交；默认模式仍仅正常图片turn。此模式从首turn省略可选attachment.bytes，实际PNG正文仍完整核对。

2026-10-19 Gateway inline图片：新probe最终93034/76ee88 exit0，公开WS submit_turn/生产composer/Session/默认stdio/Router，唯一真实Chat Completions HTTP200回答Red。PNG payload与receipt相同，raw/run/原生stats/公开统计/独立19entries冷业务replay及ledger同4171tokens，费用.0020875仅估算。首29975误查entry.message漏批量messages而失败，保留；最终四图片出现位置是历史/commit/request镜像，不计四调用。补M12.a.2/X04/M13.c.1/X05正常图片链，非upload/Responses Gateway图片/SDK Query/ACP/crash或旧settlement恢复；28项open/原始15门禁、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-19-gateway-inline-图片真实-turn-与冷业务汇总)。

2026-10-19真实图片reference双协议：新probe最终session22714/9d8086 exit0，固定64x64红色PNG经生产finalizePreparedModelRequest/物化→ModelRuntime，Chat Completions与Responses各一HTTP200。图片payload/detail与请求receipt完整对应，raw/标准usage各106/166tokens，独立冷receipt相同/源冻结输入不变。前者Red，后者分析识别红色但64token输出截断，不算一词任务成功；首轮custom text-only配置导致缺receipt/ENOENT已保留，显式image opt-in后完成，另有本地unsupported_modality/fetch0/stage0对照。补M12.a.2/X04局部媒体证据，非完整M11/Gateway/SDK、账恢复或ACP/部署；28项open/原始15门禁、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-19-图片-reference-物化后的双协议真实请求)。

2026-10-19 retention/clear竞争补证：既有stats-retention-lock probe追加`--clear-competition`，session4808/dd907b exit0。先释放compaction再clear，冷统计0；compactor持锁暂停时clear返回文件空/本地0，释放后rename写回旧seed，独立cold重新读12 synthetic tokens。补UNI-07明确缺少的clear竞争与M13.b.2/X05持久统计边界；未证明公开Gateway/SDK入口或真实费用影响，不新增编号。28项open/原始15门禁、未完成/未通过/未验收、goal active，ACP/部署保持。详见[evidence](evidence.md#2026-10-19-retention-压缩与-clear-的独立进程竞争)。

复跑入口：[stats-retention-lock-probe.mjs](stats-retention-lock-probe.mjs) 默认保留原append/compaction矩阵；追加`--clear-competition`运行独立clear控制/持锁矩阵，只操作隔离synthetic统计。默认RouterStatsPort不暴露clear，observer关闭清session cache，不据本入口推公开SDK管理命令可达。

2026-10-19 SDK权限回调等待中主动取消：matrix追加`--responses-sdk-abort`，session53480/90e891首轮exit0。生产Query.abort已成功，result先aborted；callback signal仍false/iterator仍等待。显式释放应用回调并正常返回deny后，SDK在已关闭transport发permission_decide，本地result变failed/transport_error，实际Gateway aborted终态完整不变。真实3523/69/3592tokens仍在receipt/标准事件/原生stats/公开统计，冷业务result/replay/cancelled ledger为空；工具0/POST1/迟到allow=false。补SDK相邻终态边界及既有取消用量P1，不新增编号；28项open、原始15门禁、未完成/未通过/未验收、goal active，ACP/部署保持。详见[evidence](evidence.md#2026-10-19-sdk-权限回调等待中的主动取消终态漂移)。

2026-10-19启用Router的Responses SDK对照：session77792/c9d58f首轮exit0，两真实请求7445tokens在SDK result/usage/modelUsage、Gateway、原生stats及独立冷reader一致，费用.0039305为built_in_estimate。deny回调1/送达true/工具0；不把本格正常统计当旧7468恢复或跨重启settlement。仅C写入，28项open、原始15门禁保留、未完成/未通过/未验收、goal active，ACP/部署保持。详见[evidence](evidence.md#2026-10-19-responses-sdk-启用-router-的逐笔统计对照)。

2026-10-19 Responses生产SDK Query补证：matrix --responses-sdk-query/deny，session36272首轮exit0；canUseTool一次、deny delivered=true、工具0，两真实Responses合7468tokens在SDK result/Gateway run/独立246entries冷result/replay/ledger一致。Router关闭时Query.usage为project0、modelUsage空，完整等Gateway统计接口；不是provider零消耗或旧结算恢复。流/快照ID差异继续保留，仅C写入，28项open、原始15门禁、未完成/未通过/未验收、goal active，ACP/部署保持。详见[evidence](evidence.md#2026-10-19-responses-sdk-query-权限拒绝与两类用量视图)。

2026-10-19续审：统计脚本--legacy-migration在八个独立collector进程完成四格，主/备用各恢复16 synthetic tokens，已有JSONL仅8，空主候选生成空JSONL且不读备用；冷重开投影/文件不变。补迁移候选优先级待裁定及四场景/UNI逐项状态，刷新D真实原生写后Host crash与B默认prepared绑定跨边引用。原72032副本aborted/旧operation incomplete与原生产unknown保持分开，原始SIGKILL历史保留。仅C写入，28项open、整体未完成/未通过/未验收、goal active；ACP/部署门禁保持。详见[evidence](evidence.md#2026-10-19-统计迁移独立进程与四场景-uni-续审)。

缺旧result的恢复取消补证：restart新增--cold-stdio-host-replay，72032/24ed30 exit0。真实Gateway SIGKILL留下28entries/incomplete/无turn_result；完整副本接生产writer/TurnRunner/真实stdio，在capabilities交付前取消，recover0却保存aborted空usage/turns0并输出turn_completed，副本冷ledger仍incomplete。副本28→30仅增turn_started/turn_result；原run/文件/3502tokens完整receipt及公开stats不变、新POST0。补X12恢复取消责任边，非默认Gateway自动重挂或费用恢复验收；28项open、未完成/未通过/未验收、goal active。详见[证据](evidence.md#2026-10-18-无旧-result-的-incomplete-恢复取消保存-aborted)。

TurnRunner恢复取消保存边界补证：retry新增--cold-stdio-host-replay，93464/fe496f exit0。在真实unknown原transcript的临时副本恢复生产Jsonl writer，再接生产TurnRunner/真实stdio，capabilities前取消仍recover0；host保存aborted时因旧turnId:result触发Commit operation payload conflict，无公开turn_completed/新结果。副本只追加turn_started，旧error不变；原unknown/transcript/run/receipt/pending全不变，无新增POST。收窄“返回aborted即会覆盖旧结果”的推测，不补业务或费用恢复；28项open、未完成/未通过/未验收、goal active。详见[证据](evidence.md#2026-10-18-恢复取消经-turnrunner-被既有-result-commit-拒绝覆盖)。

恢复取消边界：retry新增--cold-stdio-unknown-abort，session48758/b94a91 exit0。同一份真实unknown先经新stdio握手拒绝重做；再起子进程于capabilities响应交付前host abort，recover0，直接返回原session/turn的aborted/usage{}/turns0，原ledger仍完整unknown。两格无execute/模型/工具/写入，新Gateway原run/events/receipt/pending不变。此为直接runner返回语义与持久状态分离，未测TurnRunner接入/新终态保存，不新增问题；28项open、未完成/未通过/未验收、goal active。详见[证据](evidence.md#2026-10-18-恢复握手取消绕过原-unknown-核对的返回值边界)。

X12持久unknown真实握手补证：retry probe新增--cold-stdio-unknown，session57776/b05b57 exit0。真实retry中kill sidecar后，生产ledger保留result_unknown/TRANSPORT_INTERRUPTED；独立重开进程的新stdio只hello/capabilities，按原operation查询后无reconciler即拒绝重做，无execute/模型/工具/写入/结果事件。公开run仍completed/model_error/usage{}，首已报告11496tokens未进业务汇总、第二pending不变；防重不修复终态分歧或费用恢复。28项open、未完成/未通过/未验收、goal active，详见[证据](evidence.md#2026-10-18-持久-result_unknown-经真实新-stdio-握手拒绝重做)。

X12异常退出的真实新握手防重：restart新增--cold-stdio-recovery，append后session16395/f957d1与append前16004/93815b均exit0。真实独立stdio在hello/capabilities后按原operation查询incomplete并抛明确拒绝重做错误；execute/module_call/模型/工具/ledger写入0，原账不变，无业务terminal。append后真实3499tokens/receipt1/pending0及公开统计可恢复；append前3502tokens/receipt0/pending1、完整响应仅probe-held旁证。两SDK仍result_unknown/run interrupted，不据防重称reconciliation完成；28项open、未完成/未通过/未验收、goal active。详见[证据](evidence.md#2026-10-18-整-gateway-crash-后-incomplete-operation-的真实-stdio-拒绝重做)。

X12真实新binding冷恢复补证：新增[辅助脚本](cold-terminal-stdio-recovery-probe.mjs)，matrix --retention-stdio-recovery在独立冷reader启动真实生产stdio CLI。control99329/53babd与overlap7073/198481均exit0；仅hello/capabilities两请求、两响应后owner recover完整result/messages，无execute/module_call/模型/工具/ledger写入。control业务及冷统计7091；overlap业务恢复7081而统计3521。首79548因探针误要求公开返回seedState失败，已保留并修正。仅已知completed终态局部正向，28项open、未完成/未通过/未验收、goal active。详见[证据](evidence.md#2026-10-18-真实-stdio-新握手后的已知终态冷恢复)。

X12业务ledger身份补证：matrix新增--retention-ledger-identity，control75904/e7ee70、overlap94613/b334b4均exit0。独立冷reader以同operation的原身份/新request/新binding恢复完整terminal/completed/result，精确等turn_result；改run/turn/operation/idempotency未命中，查询突变隔离/write0。overlap业务ledger/重开重放7105tokens而冷公开统计仍3521，control均7097；不把业务owner恢复当费用结算恢复。28项open、未完成/未通过/未验收、goal active，详见[证据](evidence.md#2026-10-18-retention-缺笔下业务-ledger-的-operation-身份冷恢复)。

retention completed run重放补证：新增--retention-completed-replay；control51966/chunkd18a37与overlap37586/chunk1d98f1均exit0。正常新Gateway同请求重放32/33事件精确等durable历史，异内容conflict，历史权限false，fetch/title/tool/stage/append/新POST0。overlap业务重放7086tokens而公开统计仍3523，control均7075；raw/stats/transcript不变。业务防重正向不等于补回统计或旧settlement恢复，28项open、未完成/未通过/未验收、goal active。详见[证据](evidence.md#2026-10-18-retention-缺笔与-completed-run-跨重启重放)。

Gateway retention正常重开补证：新增--retention-gateway-reopen；control75250/chunk94d871、overlap89851/chunk3471ea均exit0。overlap原Gateway正常关闭后，新进程真实WS完整读回completed run/events及7104tokens，但公开usage/modelUsage仍仅首3521；control业务/统计均7088。重开fetch/title/新POST0、旧permission false、raw/stats/transcript不变。仅正常重开/受控交错，非crash/旧ModelInvoker结算/ACP/部署；28项open、未完成/未通过/未验收、goal active。详见[证据](evidence.md#2026-10-18-retention-交错后整个-gateway-正常重开的业务与费用统计)。

Gateway发起turn的retention交错补证：matrix新增受限control|overlap模式；control99249/chunk4dd249 exit0，两真实调用7082tokens完整冷统计；overlap30573/chunka07512 exit0，真实WS权限allow/工具1/两HTTP200，live/run及61entries冷transcript均7082，但第二笔已append后被受控rename覆盖，冷统计仅首3522。原raw两条在，非全部账丢失；无新Gateway重开/旧settlement/ACP/crash/部署验收。28项open、未完成/未通过/未验收、goal active。详见[证据](evidence.md#2026-10-18-gateway-权限-allow-turn-中的-retention-统计覆盖)。

retention公开查询补证：--stats-retention-gateway control18317/chunk494f5e与overlap68565/chunk6e7c58均exit0。overlap真实两笔/raw/rename后原prepared重查结算仍62tokens，独立collector与新Gateway公开usage/modelUsage均仅首31；control均62。Gateway读同原journal、fetch/title0、原文件不变，未发起Gateway turn；首70402为误把完整stats record当公开request投影的探针断言错误。28项open、未完成/未通过/未验收、goal active，详见[证据](evidence.md#2026-10-18-retention-覆盖后的原结算重查与-gateway-公开统计)。

retention并发已补真实Router/provider链：新增受限--stats-retention-lock=control|overlap，control session24255/chunk49634f完整冷恢复62tokens；overlap session53958/chunk3d4502两真实HTTP200/两完整raw/两内存attempt共62，第二笔stats已在disk确认后被受控compaction rename覆盖，cold仅首笔31。首48417为JSON省略undefined的probe比较错误，保留失败。估算非实付，无Gateway/ACP/自然crash/部署，28项open、未完成/未通过/未验收、goal active。详见[证据](evidence.md#2026-10-18-真实-router-统计追加在-retention-交错中被覆盖)。

retention并发补证：新[证据脚本](stats-retention-lock-probe.mjs)两轮exit0；最终session6314/chunk307743，独立真实collector进程在受控compaction暂停下，append锁重试耗尽后仍无锁写入，writer磁盘确认含新11tokens；随后rename将该笔覆盖，cold仅12tokens，对照先释放锁则完整23tokens。synthetic记录/受控调度，无provider/Gateway/ACP/crash，不新增P-heading，补M13.b.2/X05持久确认门禁；28项open、未完成/未通过/未验收、goal active。详见[证据](evidence.md#2026-10-18-retention-锁超时追加与-compaction-覆盖交错)。

完成性主表已与近期证据对齐：原始12个M12/M13检查点及X04/X05/X12共15行保持，纳入Gateway预算拒绝、正常allow/deny、取消统计重开、整Gateway落盘后SIGKILL及Responses续接冷账查询；部署栏改为明确的历史观察，未冒充本轮刷新。原始契约与CLI接线本轮重读，ACP仍未实现/未验收；28项open、整体未完成/未通过/未验收、goal active。详见[完成性审计](completion-audit.md#原始要求与证据)及[证据](evidence.md#2026-10-18-原始门禁主表与近期证据一致性复核)。

Responses续接冷统计补证：internal-retry新增受限Responses/persisted-stats组合，session57666/chunk280064 exit0。两真实HTTP200，首83tokens随终帧被wrapper移除、仅旁录可见，末215为运行时已交付用量；唯一Router attempt/原生stats/独立新Router完整冷投影均215/.0001715估算。两种旧settle均must be closed、fetch/stage/append0、raw/stats不变；不是已报告83丢账或自然断流，也不证旧settlement恢复/ACP/部署。28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-responses-续接的持久统计与旧结算冷查询)。

整Gateway crash统计补证：restart probe新增--router-stats-crash，session1489/chunkc3ff3d exit0（观察完成），真实HTTP200/3501tokens完整receipt及stats落盘后SIGKILL自有Gateway；独立replacement公开usage/modelUsage完整等原投影、stats不变。SDK仍result_unknown、run interrupted、27entries冷ledger incomplete/terminal0、旧权限false/tool0/新增POST0。费用.0017775为built_in_estimate；仅已落盘后crash，不证写中断/旧settlement/ACP或部署。28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-整-gateway-sigkill-后的原生统计与-unknown-分层)。

取消统计的Gateway重开补证：新增--stats-gateway-reopen，最终session25837/chunk19280c exit0，真实3520tokens/完整raw与原生stats后正常关闭原Gateway，独立实例公开usage/modelUsage完整等原投影、fetch/tool0、旧aborted run完整不变/usage{}，收据与stats文件不变；新turn仍Unpaired。首10831错误要求整个snapshot目录不变而exit1，收窄到收据/stats后通过，非生产缺陷。并更正上轮session50592实际也自动验证了下一turn/冷Gateway Unpaired，只有stats冷读当时在原Gateway存活阶段。28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-取消统计经独立-gateway-重开的公开查询与探针范围更正)。

取消账分层补证：matrix --permission-abort --sidecar-terminal --router-stats session50592/chunkc25506 exit0（观察完成），真实单HTTP200/工具0；raw、原生stats、公开usage/modelUsage与独立collector均3492/29/3521，费用.0017894999999999999为built_in_estimate，而live/run/36entries冷result/replay/恢复cancelled ledger均usage{}。cancel ACK后同tool两次独立持久错误结果仍在。收窄为业务终态/汇总遗漏，不能说所有持久账丢失；28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-权限取消的原生统计冷读与空业务终态分层)。

Gateway/持久账补证两格首轮通过：预算拒绝新[探针](gateway-role-budget-ledger-probe.mjs) session42480/chunk635860 exit0，真实WS/Session/native stdio，12>1拒绝、fetch/tool/sink0，但stdio compat账30tokens/.000015；独立16entries冷ledger为terminal/failed，与唯一turn_result/model_error/空usage一致。真实allow统计session1162/chunk39e5d3 exit0，两HTTP200/工具1，raw/stats/公开usage/modelUsage/live/run/63entries冷replay均7031/48/7079，估算费用.0035875。原Gateway均在冷读时存活，不是旧settlement/crash/ACP/部署验收；28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-gateway-预算拒绝冷-ledger-与真实-allow-统计对照)。

角色预算拒绝冷transcript补证：Loop probe新增`--cold-transcript`，session45845/chunkd13f43 exit0，独立reader三格8/7/8entries、诊断空/文件不变；各一预算error/带commit receipt的turn_result、标准usage事件0，live/result/replay usage均{}，model_error/tool_error策略结果原样持久保留。hook账仍29tokens/.0000145估算，无真实发送/receipt/stat；operation ledger未装配/事件0，不作恢复缺陷或X12验收。沿用P2，28项open、未完成/未通过/未验收、goal active，详见[evidence](evidence.md#2026-10-18-角色预算-hook-终态的-jsonl-冷重放与账的边界)。

角色预算拒绝的Loop/hook补证：[新探针](loop-role-budget-accounting-probe.mjs) session70250/chunkb9e34d exit0，三格fetch/tool/stage/append/native attempt均0，native预算11>1拒绝后compat账29tokens/.0000145进入afterModel及PostModelInvocation。无策略/阈值1保留model_error并执行探针afterInvocation observer/StopFailure；受控阈值0在内置afterInvocation adapter中提前tool_error，三格turn usage均{}、storage空。证明未发送估算账可影响受控调用方hook，不是默认美元限额或实际扣费；无持久transcript/Gateway权限/ACP/重启验收。沿用既有P2，28项open、未完成/未通过/未验收、goal active，详见[evidence](evidence.md#2026-10-18-角色预算拒绝的-loop-hook-费用策略与终态边界)。

角色admission真实模型对照：[新探针](real-router-role-admission-probe.mjs) session96456/chunkc318c0 exit0，原生token meter/生产ModelRuntime/sink/stats。主agent仅audit_tool、关闭autoOrchestrate但预算1时估算14而拒绝，fetch/stage/append/receipt/stats均0，compat账32tokens/.000016；metadata显式选同模型则真实HTTP200/268input+7output=275tokens，完整raw、原生结算/stats及独立冷读一致，role=main，费用.00014450000000000002/built_in_estimate。首82956因probe比较undefined字段exit1保留。非Loop/Gateway/权限/crash/旧settlement恢复或实付，沿用既有P2，28项open、未完成/未通过/未验收，goal active，详见[evidence](evidence.md#2026-10-18-角色预算拒绝与真实模型显式选择的收据冷统计对照)。

角色→预算→结算补证：[新受控探针](router-role-budget-accounting-probe.mjs) chunk2102e5/PID7816 exit0，生产parser/Router/模型端口五格。主agent仅audit_tool、autoOrchestrate.enabled=false仍被subagent预算9>5拒绝，model stream/native attempt均0，却产生failed/single_attempt_estimate、21tokens/.0000105 compatibility_estimate；加Agent、显式选模或去掉预算则fixture模型1次、原生账10tokens。重复settle不变且修改返回值隔离。全为fixture/fetch0/stats关闭，无真实receipt或持久恢复，沿用既有发送前估算P2，不新增P；权限/取消/ACP/部署及28项open保持，goal active，详见[evidence](evidence.md#2026-10-18-角色启发式到预算拒绝与兼容结算的受控链)。

角色标签补读：生产detectSubagent/decideScenario六格受控调用chunk93e4f8 exit0，isMainAgent=true且仅audit_tool或tools=[]仍判subagent；加入Agent或tools未定义判main，显式模型metadata绕过检测。源码stats取decision.isSubagent，故统计role不等同实际委派事实；本例真实检测输入/分支未单独观测，语义待owner裁定，不新增P-heading。仅纯函数fixture/provider0，详情在最新[evidence](evidence.md#2026-10-18-真实-router-正常-deny-的逐笔统计公开用量与独立冷读)，28项open、goal active。

真实Router/Gateway正常deny补证：matrix新增受限`--router-stats`，session30648/chunk3bea13 exit0，两真实HTTP200/工具0；raw、两条原生stats、公开session usage/modelUsage、live/durable run及独立96entries transcript冷读均7104input/81output/7185total。独立collector完整records、公开aggregate投影及models相等，原Gateway仍存活、文件不变；费用.0036734999999999997为built_in_estimate。首34342/chunk7ac734因probe误比较内部perModelUsage而exit1保留，非生产缺陷；role=subagent尚待归因。详见[evidence](evidence.md#2026-10-18-真实-router-正常-deny-的逐笔统计公开用量与独立冷读)。非crash/旧settlement/实付/ACP或部署，28项open、未完成/未通过/未验收，goal active。

统计project scope补证：新[项目投影探针](stats-gateway-project-scope-probe.mjs) session9671/chunkebb73e exit0，两个实际项目目录、同home内带各自projectPath的synthetic8/80tokens。两projectKey公开查询均返回project88，已有session分别8/80；不存在session时usage退回project88而modelUsage为空，两者都标project。文件不变/fetch0，无真实session/模型或租户验收；scope语义待owner裁定，沿用M13.c/X05、不新增P-heading，28项open、未完成/未通过/未验收，goal active。

统计home归属补证：新[双目录探针](stats-gateway-home-probe.mjs) session33702/chunk97f5cf exit0，pilotHome参数固定B，进程PILOT_HOME=A时公开Gateway usage/modelUsage读A的synthetic8tokens，进程改B后读B的80tokens。两journal全文不变/fetch0；证明该装配默认统计路径随进程环境，而非仅随pilotHome参数，不作租户隔离或实付结论。沿用M13.c/X05归属与恢复门禁，28项open、未完成/未通过/未验收，ACP/权限/部署保持，goal active。

schema异常Gateway bootstrap补证：新[启动探针](stats-schema-gateway-boot-probe.mjs) session24109/chunk36e46b exit0，独立临时PILOT_HOME/原生模型registry。缺usage的synthetic journal使createLocalGateway同步TypeError；语法坏行对照创建成功并恢复1request/8tokens，关闭统计创建成功但空账。三格fetch0/文件不变，无server/client/prompt或真实provider。首53711因栈采集深度断言exit1保留，不作生产缺陷。28项open、未完成/未通过/未验收，ACP/权限/部署保持，goal active。

schema异常Router传播补证：--router-construction session58407/chunk6207e3 exit0，同一synthetic缺usage文件在统计启用/24h retention下均使createRouterRuntime抛原TypeError；关闭统计或Router可构造但只返回空统计，不是历史恢复。四格modelCalls0/文件不变。动态到Router构造，项目bundle stage仅静态调用链，未测Gateway启动/自然坏数据；沿用M13.b.2/X05，28项open、未完成/未通过/未验收，ACP/权限/部署保持，goal active。

统计冷读schema边界：新[受控探针](stats-schema-cold-read-probe.mjs) chunk9774a9 exit0，默认/24h retention各对照语法坏行与合法JSON缺usage。语法坏行被跳过，前后synthetic记录恢复2requests/16tokens；缺usage则collector构造均TypeError(inputTokens)，无聚合可返回，文件不变。全为显式fixture，无provider或Gateway启动/自然损坏证据，不推生产writer会产生该行；沿用M13.b.2/X05，28项open、未完成/未通过/未验收，ACP/权限/部署保持，goal active。

retention真实append补证：settlement probe --stats-tail-history --stats-tail-retention session4098/chunk26c696 exit0，24h保留期下三次真实HTTP200/三完整wire一致raw/live93tokens，独立冷collector仅首/末两笔62tokens，紧邻受控半行的第二笔遗漏；冷读文件不变。补上轮归档重放未覆盖的实际retention append分支，非锁竞争/自然crash。只读门禁刷新：appctl不存在、kubectl current-context未设置；CLI仍Module Protocol sidecar/ACP契约未实现。28项open、未完成/未通过/未验收，goal active。

retention冷读分支补证：新[归档重放探针](stats-retention-tail-replay-probe.mjs) chunk79493f exit0，无新增provider请求。以三笔已归档真实统计投影重建同坏行，retention=24h无过期时文件不变；额外加入显式过期fixture时构造清理删除坏行，两格均只恢复第1/3笔62tokens/原估算，第二次独立冷读稳定。清理不补回粘连记录；非实时写入/自然crash或旧settlement恢复。28项open、未完成/未通过/未验收，ACP/权限及部署保持，goal active。

统计坏尾影响收窄：--stats-tail-history session5348/chunk51ea89 exit0，三次独立真实调用各31tokens/完整raw，live合93tokens；首笔完整后受控插入无换行半JSON，独立冷collector精确保留第1/3笔、遗漏粘连的第2笔，合62tokens。既有历史及后续完整行仍可恢复，不称整个journal失效；文件冷读不变。首74548因JSON省略undefined导致探针比较错误exit1保留，不作生产缺陷。详见[evidence](evidence.md#2026-10-18-坏尾前后完整历史与三笔真实调用)。28项open、未完成/未通过/未验收，ACP/权限及部署门禁保持，goal active。

统计断尾续写补证：settlement probe --stats-tail=unterminated/newline，session96544/55634均exit0，各真实31tokens/完整raw及live单attempt。无换行半JSON与新完整统计粘成一坏行，独立冷读request0/费用0；换行对照冷读request1/31tokens/原估算费用。受控预置坏尾，不是实际写中SIGKILL或断电；沿用M13.b.2/X05持久统计恢复门禁，不新增P-heading。28项open、未完成/未通过/未验收，ACP/权限及部署保持，goal active。

配置费用历史冷读补证：settlement probe --configured-cost-cold session88481/chunke12f14 exit0，唯一真实31tokens按审计配置2/7美元每百万计0.000102、source=configured_price；独立reader价格改200/700，新估算0.0102但原global/session/model历史投影及文件不变。provider未报告nativeCost，此为配置计价保留正向，非实付、旧settlement或crash恢复。28项open、未完成/未通过/未验收，ACP/权限异常恢复及部署门禁保持，goal active。

已完成run重开防重补证：matrix --remember-completed-replay session55066/chunk4544d9 exit0，独立新Gateway重提原请求只重放47条durable事件/7096tokens；旧permission allow+remember=false，fetch/tool/stage/append0，原run/events/transcript/invocations不变，异内容conflict。随后新turn重新提示/deny/执行新增0，四真实完整收据与冷总14504一致。补正常已知终态的防重，不等于异常unknown核对、ModelInvoker旧结算或ACP/部署验收；28项open、未完成/未通过/未验收，goal active。

正常 remember 后 Gateway 重开补证：matrix 新增 --remember-gateway-restart，session26710/chunkd0875f exit0。原 Gateway 正常关闭/dispose 后，独立进程同 key 新 turn 重新提示1次，deny=true/执行新增0，提示时无 session audit_tool 规则。四真实POST/完整收据匹配，两轮7083/7365及独立冷总14448一致，旧run不变。父宿主进程仍存活，不是SIGKILL/crash或旧费用结算恢复；原close_session/14474证据保留，28项open、未完成/未通过/未验收，ACP/部署门禁保持，goal active。

pending 恢复责任链已按当前源码核对，详见 [evidence.md](evidence.md#2026-10-18-pending-恢复责任链与结算证据分层)。发送前的 success/responseComplete=false 是占位；默认 Gateway sink 只提供 stage/append，未在该路径发现启动扫描或结算重建接口。原生 stats 可冷重建结构化账，但两个 ModelInvoker WeakMap 不读取它；SDK unknown、operation incomplete 与费用结算分别保留。仅补静态责任边并复用既有真实证据，无新增 provider 调用或动态通过结论；28 项 open、未完成/未通过/未验收，ACP/部署门禁保持，goal active。

Gateway append前cold ledger对照：同restart命令改--kill-before-append，session4526/chunke83197 exit0；真实3499tokens标准usage已存，生产receipt0/pending1且responseComplete=false，完整响应只在probe-held旁证。独立26entries ledger仍incomplete/terminal0，SDK result_unknown/旧权限false/tool0/新POST0，turn_result缺/冷汇总空。与上轮append后receipt1/pending0分开，不能由pending outcome=success或旁存响应称持久结算完成；原close_session/14474证据保留，28项open、未完成/未通过/未验收，ACP/计账/部署门禁保持，goal active。

Gateway异常退出的冷operation恢复：restart probe --cold-operation-recovery配after-append/SDK interrupted，最终session55027/chunk746229 exit0；真实3503tokens完整生产receipt在SIGKILL后不变，replacement SDK result_unknown而独立29entries生产ledger recover=incomplete/无terminal，repeat及换requestId同结果、换runId无记录/write0。标准usage在但turn_result缺/冷汇总空，旧权限false/tool0/新POST0；首session50159对requestId匹配的probe误预期exit1保留，不作新生产缺陷。28项open、未完成/未通过/未验收，原close_session/14474tokens证据及ACP/计账/部署门禁保持，goal active。

remember显式关闭边界：matrix --remember-followup --remember-close-followup session34568/chunk87f035 exit0，正常授权后公开close_session返回、registry规则空；同key下一turn重新提示1次，deny=true/工具新增0。四真实POST完整收据与两轮7088/7386tokens、独立179entries冷总14474一致，旧run不变。补live授权随显式session关闭释放的正向，不等于Gateway crash/跨进程授权或持久结算恢复；28项open、未完成/未通过/未验收，ACP/计账/部署门禁保持，goal active。

正常remember下一turn实证：matrix --remember-followup session43543/chunk48df74 exit0；首轮allow+remember后，下一turn再次真实调用audit_tool且权限提示0/执行1，session规则前后可见。四真实HTTP200/完整receipt逐字匹配，首轮7103+下一轮7309=14412tokens，独立160entries两success result/四标准usage/冷replay一致、旧run不变。局部正向不关闭取消Unpaired/空用量、ACP/持久权限及费用恢复/部署门禁；规则快照有重复user bash项，仅保留观察，28项open、整体未完成/未通过/未验收，goal active。

真实Gateway remember/abort双序：matrix新增--abort-competing-remember与--remember-competing-abort；session69706/23053均exit0，真实3520/3523tokens各一完整receipt。abort先提交时allow=false/无audit_tool session规则，allow+remember先提交时true/轮末仍有该规则，工具均0；34/36entries冷读均保留同tool双错误结果、空turn用量，下一turn与替换Gateway均Unpaired/POST0。只两次同WS提交顺序，不宣称所有竞态或授权撤销契约；28项open、未完成/未通过/未验收，ACP/计账/部署门禁保持，goal active。

remember取消时序补证：[组件探针](permission-remember-cancellation-probe.mjs) chunkfa6106 exit0，真实生产hook/coordinator/registry/PermissionRuntime配受控signal及ask工具。allow+remember同步consume后同栈abort，hook恢复才写规则，仍allow且后续策略查询ask→session allow；反序abort先到则迟到allow=false/deny/无规则。重复授权去重、重叠lease共享，末次release后同key重建为空。不是实际Gateway下一turn、真实provider或持久权限恢复，不将已送达授权自动判为取消漏洞；沿用28项open、未完成/未通过/未验收及ACP/计账/部署门禁，goal active。

权限反序交错：matrix --deny-competing-abort session67860/chunkf247a7 exit0，先deny紧接abort且未等待，deny delivered=true；工具0/pending空。真实3519tokens完整receipt和标准事件保留，但live/run/独立34entries冷汇总空、同tool两独立错误commit，下一turn与冷Gateway仍Unpaired/POST0。对照上轮abort→deny的delivered=false，说明权限消费状态与取消后持久收束必须分别验证；仅两次同连接提交顺序，28项open、goal active，ACP/持久结算/部署门禁不变。

权限取消/裁决重叠：matrix --abort-competing-deny session38441/chunk9381fc exit0，同WS先提交abort紧接deny、统一等待，deny delivered=false；pending1→0、迟到allow=false/tool0。真实3521tokens完整receipt/标准事件保留，但live/run/独立34entries冷replay汇总空；同tool两个不同commit的错误结果持久保留，同实例下一turn与独立Gateway冷重开均Unpaired/新POST0。仅该提交顺序，不是全部竞态或ACP cancel往返；沿用取消用量及配对边界，28项open、goal active。

routed取消补证：--routed-cancel session56350/chunka8a0b5 exit0/cold0，fixture prepare将窗口8192→4096，pre_route skipped/routed真实summary1835后受控abort；取消后仍有一次含summary的预算预览物化，但Loop compactCommits0/主stream settle0/无continuation，独立3entries冷replay保留原12messages。完整统计冷读同1835，summary raw仍缺。仅route cap/预算/物化为fixture，不是实际provider路由或Gateway/ACP/部署验收；28项open、goal active。

emergency取消补证：--emergency-after-cancel session83045/chunk060d7c exit0/cold0，首次真实summary1841关闭即abort，预算fixture继续高，owner已取消时仍启动第二次真实reactive summary1074/无signal；两笔统计合2915完整冷读一致。Loop最终aborted/compactCommits及主调用0、无continuation，独立3entries冷replay保留原12messages。补既有compaction取消P1及auxiliary归属缺口，不称迟到持久污染或所有用量均丢失；routed/自然溢出、stdio/Gateway/ACP/部署仍未验，28项open、goal active。

compaction收据冷恢复原语：新增--unknown-commit-recovery session75202/chunk03134e exit0/cold0，真实summary1843；Loop先保留unknown且无terminal/主调用。独立冷进程以磁盘原operationId/payload调用生产commitTranscript，恢复完全相同entries收据、重复相同、save0；同writer和全新writer的异payload均拒绝，三文件不变。仅直接调用恢复原语，不是默认Session/Gateway自动核对或ModelInvoker旧账恢复；ACP/权限/部署门禁保持，28项open、goal active。

compaction未知确认补证：同probe --unknown-commit session99664/chunk88bfce exit0/cold0，真实summary1848；生产writer实际写完snapshot后，受控host将同receipt返回为unknown。完整Loop保留AGENT_LOOP_RESULT_UNKNOWN及receipt、无普通terminal/continuation/主调用；独立3entries冷读可恢复13条完整snapshot但无turn_result，这不是业务reconciliation通过。summary stats完整冷读相同、raw仍缺；未测自然transport丢确认/crash或恢复owner，28项open、整体未完成/未通过/未验收，goal active。详见[evidence.md](evidence.md)。

compaction已提交取消对照：同probe --cancel-commit session53609 exit0/cold0，真实summary1845；snapshot在abort前写完、receipt gate中取消后Loop仍等待，释放后保留同一receipt/边界及13条已提交消息，独立4entries冷重放一致，主调用0。已确认提交应完成投影，不能按取消后零replacement判错；未覆盖unknown/写失败/transport/crash。28项open、goal active。

compaction等待取消补证：同probe新增--cancel-waiting，session17346 exit0/cold0。完整真实响应在交付gate时取消，100ms后fetch未abort、Loop/候选仍pending；释放后1858tokens进入stats，但Loop aborted/提交与主调用0、原12messages及独立冷读不变。上游在abort前已完成，不称远端计算取消失败；补既有signal/排空P1，无新编号，28项open、goal active。

compaction完整Loop消费补证：同probe新增--loop-consumer，最终session67846 exit0/cold0。真实summary1848/context仍返回full，但Loop取消门禁拦住候选，compaction提交/主调用均0、无continuation，独立3entries冷replay保留原12messages。另确认policy snapshot剥离execution，summary hasSignal=false；收窄既有compaction P1提交影响，未验证生成中排空/commit race。首signal误预期失败保留，28项open、goal active，详见[evidence.md](evidence.md)。

原生compaction真实补证：[新探针](real-compaction-accounting-probe.mjs)最终session13625 exit0/cold0，真实summary1842tokens与结果/PostCompact/原生持久stats一致，Router自动生成invocation/attempt，独立完整冷投影不变；summary无sink/workspace/callback及raw收据，同runtime显式control完整收据逐字匹配。native stream关闭后受控abort仍返回full候选，未证明Loop提交。预算为受控fixture，前两失败保留；沿用auxiliary/自动compaction两P1，28项open，不升级stdio/Gateway/ACP/crash/部署验收。

C/E取消边界已只读对齐，见[evidence.md](evidence.md)：默认server用execution signal控制RPC等待，dispatcher也将其补入settlement context；materialize两参数delegate仍未接到context/signal。既有真实stdio取消反例是已知账返回的等待/交接失败，不将host方法缺字段另立为settlement取消缺陷；流关闭后的幂等账查询必须保留已知attempt/usage。E读取时尚无该专项发布结论，本轮未跑新探针，仅补C文档，28项open、整体未完成/未通过/未验收。

状态：2026-10-18 检查点交接；审核仍在进行，未验收。不得据本文宣称项目迁移通过。

真实judge取消/Loop门禁：同probe新增--cancel-prepare-loop，session55592 exit0。真实HTTP200响应交付gate中owner已abort、judge complete signal未取消，prepare/Loop在gate释放前仍pending；释放后真实99tokens返回、prepare resolved，但完整Loop aborted且主stream/settle0。无raw receipt/stats request0，独立3entries冷读终态相同/文件不变。完整响应在abort前已到，不称远端计算继续；沿用取消与judge账P1、28项open，非Gateway/stdio/ACP/crash验收。

真实token-saver judge：[新探针](real-judge-accounting-probe.mjs)最终session83027 exit0，默认生产judge装配真实HTTP200/99tokens、首次分类medium，prepare后stage/append0；主HTTP200/29tokens唯一完整匹配receipt、单attempt账/stats29，独立collector完整冷投影仍29/文件不变。judge options只有signal/无invocation；旁录总128不能补造主账或实付。首judge400配置前提失败保留，沿用judge P1/M13-X05、28项open；非Loop/stdio/Gateway/ACP/取消/crash验收。

同prepared重执行/统计冷读：settlement-receipt probe新增受限--repeat-stats-cold，session35233 exit0。两次原样真实Qwen各31tokens，两success收据逐字匹配、两不同attempt原生stats合62且独立cold完整投影相同；同prepared/同invocation重复执行后settle仍首attempt31。直接端口显式重执行，非内部retry/同wire重传/正常Loop/Gateway或crash恢复；补既有重入P2/M13-X05，28项open。

真实Loop取消冷对照：[新探针](real-loop-aborted-usage-cold-probe.mjs)最终session89706 exit0。两次原样真实Qwen响应/native端口完成后受控abort、Loop汇总前生效；text原账/stats/live/冷replay均25，forced-tool原账/stats/标准事件278却live/持久result/replay{}、工具0。完整生产收据逐字匹配，独立reader诊断空/三文件不变、完整session stats冷读一致。首thinking前提未满足和次轮undefined比较失败保留；非自然生成中取消/stdio/Gateway/ACP/crash或费用实付验收，沿用取消P1，28项open。

完整Loop取消与文件冷读补证：新增[Loop JSONL探针](loop-aborted-usage-cold-probe.mjs)，session91409/chunkaa9b6b exit0。生产Loop/durable adapter/recorder/JSONL及独立reader三格均保留模型usage27；text提交1条消息且live/turn_result/replay均27，thinking-only与text-with-tool提交0且三者均{}，read/replay诊断空、文件不变。模型/本地结算为fixture，非真实provider/stdio/Gateway/ACP/crash或费用验收；沿用取消用量P1，28项open。

Responses预算count拒绝补证session22422：兼容地址不发count/local18；受控启用官方origin选择并显式转发真实Qwen count接口，POST得405，生产预算保留estimatorError、回退同18/exactfalse，生成请求0。补M13.a.1真实拒绝与来源，不是官方OpenAI精确计数或Gateway预算验收；28项open。

Responses incomplete受控Gateway联验session21320：真实WS/Session/native stdio/Router单POST，raw12330tokens保留，标准usage为空、length结束；实际stdio结算estimated48/.000057，公开run与独立49entries冷replay均空usage、业务completed。源码无工具分支与length无提示已核对，截断状态如何映射业务终态待裁定；非自然上游事件、ACP/SDK或持久费用恢复验收，28项open。

Responses incomplete账/统计受控联验：session65822 exit0，真实单次HTTP200，raw53tokens仅改终帧type后完整交付，但标准usage为空；Router唯一attempt正确标estimated、结算38tokens/.000047，原生stats及独立collector/新Router冷读保留同估算。旧settle仍must be closed、无新发送，raw53与stats38各自不变。此证据将分支影响推进到M13/X05持久统计，不是自然上游事件、Gateway聚合或实付验收；28项open。

Responses incomplete受控分支补证：accounting-restart probe新增受限--responses-incomplete-control，session32070 exit0。唯一真实HTTP200/40帧，原completed终帧内incomplete且usage20/32/52；仅改终帧type为incomplete，其他JSON逐项不变，生产ModelRuntime输出length但usage事件0；同原帧离线生产normalizer对照保留52/stop。子进程退出后唯一生产收据逐字等受控交付报文，原始usage仍在；不等于原上游报文。该分支从静态推断推进为受控动态反例，非自然上游事件/官方provider验收，未运行Router账或Gateway汇总。28项open，整体未通过。

Responses受控断流续接：internal-retry probe新增独立`--responses-continuation`，session86177 exit0。首真实HTTP200的完整终帧被wrapper移除（含83tokens，运行时未收到），保留真实文本触发第二POST；续接input含同首段assistant及user续写指令，第二HTTP200/215tokens进入标准usage和单Router attempt账。两生产收据分别attempt1 incomplete/attempt2 success，响应逐字等各自实际交付文本；首未知发送未进入结算attempt列表。此为受控报文截断、非自然故障或已报告usage丢失；模型未完成指定短语，终帧completed内incomplete仍被映射stop。28项open，M13/X05/官方provider/ACP/部署未验收。

Responses统计/旧结算冷查询：settlement-receipt probe新增受限协议模式，session40073 exit0。真实唯一HTTP200、raw/标准usage/原端口结算均21/32/53，生产收据与wire逐字一致；原生stats和独立collector完整冷重建同attempt/估算费用.0000585。第二独立新Router启用同stats后也读到该attempt，但旧prepared序列化/新prepare用旧invocationId的settle均must be closed，fetch/stage/append0，stats/raw文件不变。统计可恢复不等于旧ModelInvoker结算恢复；沿用M13/X05未通过，28项open，官方provider/ACP/部署不升级。

Responses权限取消补证：matrix --responses-protocol --permission-abort --sidecar-terminal最终session14296 exit0（观察完成）。唯一真实POST/完整raw收据及标准usage3519/77/3596保留，但live/run/81entries冷replay均usage={}；工具0、pending空/迟到allow=false。实际stdio cancel ACK后两个独立persist_message收据确认同toolCallId两错误结果；下一turn及独立Gateway冷重开均agent_invalid_state/Unpaired tool result、新POST0。沿用取消用量与权限取消既有反例，不新增问题；28项open，M13/X05/X12、ACP及部署仍未验收。

Responses工具身份细查：matrix追加`--responses-identity`，最终deny session13628 exit0。真实流item added/arguments/done使用call_98ace3480f1498ab，Gateway pending、工具事件、续接call/output和冷transcript同ID；completed快照却为chatcmpl-tool-88f4f72a52ba4ea6，生产非流式parser离线解析同快照亦取后者。未重发快照或替换运行身份，正常两POST/工具0/7584tokens冷汇总一致。当前兼容服务的流/快照不一致及恢复映射责任待裁定，不作官方协议或通用adapter新缺陷结论；首92359误期待permission payload含toolCallId而exit1已保留，公开pending记录才有该字段。28项open，整体未通过。

Responses Gateway权限补证：matrix probe新增受限`--responses-protocol --receipt-identity --include-usage --case=allow|deny`，session82833/97020均exit0。真实/v1/responses两次HTTP200，allow工具1/deny工具0，function_call与续接function_call_output身份匹配；live/durable run/独立原生冷重放分别7131/93/7224与7205/150/7355。四条完整生产收据response逐字等proxy、request结构相同，顶层仍无结算字段。冷读105/162entries、diagnostics空、文件不变是正常分支正向，不升级官方OpenAI/SDK、ACP、取消/跨重启权限或M13持久费用账验收；28项open。

Responses兼容服务补证：accounting-restart probe新增`--responses-protocol`及`--responses-stream`，最终stream session56477、complete session88249均exit0，真实Qwen `/v1/responses` HTTP200、raw/标准usage均20/32/52，生产receipt与实际request/response逐字一致。stream终帧事件名为response.completed，但内部status=incomplete/max_output_tokens，canonical却stop；complete正确length。该服务不一致报文的映射责任待裁定，不称官方OpenAI验收，也没有动态触达response.incomplete分支。收据顶层无结构化usage/cost/settlement，不等于所有统计存储无结构化账；M13持久结算、ACP/权限与部署门禁不升级，28项open。首stream40647误期待incomplete而exit1已保留。

SDK权限回调异常补证：同模式追加`--sdk-permission-error`，最终session47009 exit0。旧permission重放触发应用回调抛错，Query iterator报permission_callback_error、result() failed；原始SDK WS final仍result_unknown，独立SDK runs.get为interrupted、runs.result()为result_unknown/recovery。SDK自动deny delivered=false，tool0/新增POST0，run/history/3501tokens生产receipt不变。应用回调失败不是原业务确定失败，需保留durable恢复定位；不新增问题或关闭unknown/权限/费用门禁。首35472因sessionId/sessionKey比较错误exit1已保留，28项open。

官方SDK interrupted Query补证：同probe追加`--sdk-interrupted`（要求retry-interrupted），最终session64599 exit0。显式从replacement web交接binding后，SDK请求与原turnInput结构相同，Query收到8条消息含error/result_unknown，result()返回result_unknown及session/run恢复定位；旧permission触发一次deny回调但delivered=false/tool0。SDK transport保留final事件，不能把旧GatewayWsClient丢弃final外推到SDK。原3502tokens完整receipt/history/run不变、新POST0，权限/费用未恢复。未交接的前两轮failed/interaction_reconnect_required及一次probe漏connect错误已保留；28项open。

interrupted同run重提补证：permission restart的after-append格追加`--retry-interrupted`，最终session28922 exit0。replacement只重放原7个事件（尾permission_request），raw WS第8帧final含result_unknown，但GatewayWsClient迭代器丢弃final事件并正常结束，未向调用者输出unknown。异内容conflict，run仍interrupted/rev9/seq7，history/收据逐字不变、权限空/旧allow=false/tool0/新POST0；原3508tokens完整receipt保留。RunRegistry防重是局部正向，不是owner核对或权限/费用恢复，28项open。

整个Gateway append后退出对照：同probe `--receipt-identity --title-owner=suppress --kill-after-append` session70685 exit0，同配置请求真实usage、等生产receipt1/pending0再直接SIGKILL Gateway（未先断web）。完整生产收据997666d4-5778-4e5d-b51c-89de5247636a含3504tokens，响应逐字匹配proxy、退出/替换前后文件逐字相同；replacement仍interrupted/权限空/旧allow=false/tool0/新POST0，29entries标准usage在而turn_result缺、replay空并提示未完成turn。与before格区分生产审计是否落盘；收据可读不等于权限或ModelInvoker结算恢复，28项open。

整个Gateway的append窗口退出补证：permission-restart probe `--receipt-identity --title-owner=suppress --kill-before-append`最终session21886 exit0。真实HTTP200/3501tokens已进标准usage，生产append显式gate暂停，在permission等待中直接SIGKILL自有Gateway；替换实例run interrupted、旧事件保留、pending permission空/迟到allow=false/tool0/新POST0。生产receipt0、发送前pending1且文件逐字不变；27entries读诊断空、replay有未完成turn警告、usage={}。响应只保存在明确的probe旁证，不能冒充生产收据。首58955错期望replay诊断空而exit1已保留；本例补整个Gateway的单阶段crash窗口，不是所有阶段或持久结算恢复，28项open。

权限watch补证：reconnect probe在project scope模式追加`--permission-watch`，session67095 exit0。预先订阅的旁观SDK通过list看到pending，却在request/decision/list检查边界无requested/resolved；实际裁决连接收到其不同projectKey的resolved，正确key过滤器不接收；另一连接重复deny虽delivered=false仍收到resolved。源码为当前WS连接发送提示、未按delivered判定。watch资源广播/项目语义待owner裁定，不作跨租户或ACP缺陷结论，不新增P-heading。两真实POST、tool1、run/63entries冷replay均7074tokens，SDK游标8..31连续；28项open。

unknown后合并历史冷重放续证：同一retry模式session34540 exit0，替换Gateway退出后新增独立只读reader，原生45entries/read与replay diagnostics=[]。两标准usage分别11497与11521tokens，旧turn_result仍空、新turn与operation为11521，session replay只含新11521；旧unknown完整不变，transcript字节/收据记录/pending不变，冷读期间新增POST0。补M13.c.2/X05跨turn冷汇总反例，不能将新turn成功称旧账恢复；28项open，ACP/部署仍未验收。

unknown后独立新turn补证：retry probe `--kill-retry --reopen-after-kill --next-run-after-kill` 最终session77276 exit0。替换Gateway后显式提交不同runId/独立prompt，只新增一次真实POST，11516/5/11521与新run及完整raw收据一致；旧unknown/旧run completed-model_error/13events/原transcript条目/旧receipt及pending均未变。新工作成功不是旧unknown核对或自动重试，也不是Gateway crash；首轮48681错断言finishReason end_turn而exit1已保留。X12/持久账仍未通过，28项open。

原生stats写失败补证：settlement-receipt probe `--include-usage --stats-write-error` 最终session31090 exit0，临时stats.jsonl为目录，真实单次Qwen/raw/标准usage/settlement均23/8/31，内存统计request1；解除阻塞后flush/shutdown仍无stats记录，独立collector冷读request0/models空，raw收据不变。`--stats-write-control` session95781 exit0冷读恢复同31tokens/同attempt。首control67242因probe比较undefined字段exit1已保留。沿用M13/X05持久账门禁，非retry/实付/Gateway验收，28项open。

权限project参数补证：reconnect probe `--project-scope-control`（配SDK observation/include-usage/control-after-disconnect）session16473 exit0。同token/同session，SDK默认或显式不同projectKey均列出原pending，不同key的SDK allow=true/tool1，而该key的run_get查无/run_events RUN_NOT_FOUND。不同key未注册为第二项目，不作跨租户越权或双项目同session测试；live bus只按session/request、Gateway decision类型无projectKey，SDK却发送，资源scope语义待裁定，不增P-heading。两真实POST/raw/run/连续SDK游标/冷replay用量7023/53/7076一致；28项open，ACP/持久账/部署仍未验收。

真实调用进程终止补证：`real-provider-restart-dedup-probe.mjs --kill-before-append` 最终session89817 exit0，真实complete已返回24/9/33、终态append被显式gate暂停，SIGKILL自有子进程后独立新sink只见发送前pending，receipt0/响应及usage均缺。`--kill-after-append` session43930 exit0对照先完成append再kill，冷读唯一success完整receipt/同33tokens、pending空。两格保留生产UUID，冷reader fetch0；旧固定ID去重模式仍单列。补M12.c.2/X05恢复边界，非Gateway crash、断电持久性或M13 settlement恢复，28项open。

权限等待中实际关闭补证：reconnect probe `--include-usage --dispose-pending` session52528 exit1，post-turn维护在registry disposed后resolve，未处理拒绝使进程退出。显式加`--dispose-diagnostics`后session90655 exit0仅表示观察完成：dispose 462ms返回、pending空/迟到allow=false/tool0，原WS收到aborted终态；同一拒绝仍被记录。真实单POST/raw/标准usage为3488/30/3518，run与独立冷replay却usage={}，同toolCallId有两条错误结果。冷读run/events相同、POST0、transcript/invocation文件不变。沿用现有memory/取消用量及B相邻问题，28项open；诊断监听改变进程失败策略，不能作为关闭、ACP或持久账验收。

pending与durable run边界：reconnect probe追加`--pending-cold-reader`（配SDK observation/include-usage/control-after-disconnect），session29225 exit0。原宿主真实permission等待中，独立Gateway读同running/revision8/seq7及权限事件，SDK游标1..7连续，但pending=[]、原requestId allow=false；原pending/run/events/transcript/invocation文件不变、tool0/新POST0。原宿主随后allow=true、tool1、run完成，用量7025/61/7086与两raw receipt及冷replay一致。原宿主未退出，不能称跨重启pending恢复；28项open，ACP/持久账/部署未验收。

M11真实来源矩阵补证：`m11-source-provenance-matrix.mjs --real-provider` session58920 exit0，六次真实Qwen HTTP200/六success完整收据/六独立reader。无变换、替换、注入、删除、重排、host/plugin六格均保存实际body及usage；变换格canonical sources仍为原Context整组refs，却全部complete/reconstructable=true。冷读完整query一致、receipt字节不变，沿用M11/X04来源P1，28项全open；不等于Gateway/sidecar、结算恢复或部署验收。

SDK Query实际联验：retry probe新增`--sdk-query`（须配`--public-stats`）。取消/正常最终session14549/80650均exit0，实际调用Query.usage/modelUsage；取消为11496tokens而Query result/run/replay空，正常为末笔11596而Query result/run/replay共23094。SDK observe分页连续1..11/1..41、尾页空，与durable events相等；独立Gateway同run Query重放逐项相等、POST0、stats/raw/transcript不变。取消Query result返回completed/aborted_streaming而SDK runs.get/result识别aborted，补M17相邻终态差异；28项仍全open，ACP/逐发送持久账/部署未验收。

取消后的公开统计对照：retry probe `--public-stats --abort-retry` session55350 exit0。首笔已交付11491/6/11497保留在host cancelled结算、原生stats及公开usage/model统计，但native sidecar final、run与冷replay仍usage={}；独立Gateway重开同差异、POST0、stats/raw不变。第二笔上游11648tokens仅proxy可见，不补入运行时已知用量。沿用取消汇总P1，28项全部open，费用为built_in_estimate非实付。

公开统计与run差异：Gateway retry probe新增`--public-stats`，session8145 exit0。真实两笔11497+11583tokens，run/live/transcript冷汇总23080，而公开usage_snapshot/model_usage_snapshot和host结算只含后11583；独立Gateway重开后同差异、POST0、stats/raw不变。沿用retry P1，28项open。首轮26131因YAML stats.filePath未保留而预期路径ENOENT，实际向默认~/.pilotdeck/router/stats.jsonl写入一条本探针记录；已记录且未删改默认文件，后续用进程PILOT_HOME临时隔离。

stats到结算恢复边界：internal-retry probe追加`--stats-settlement-restart`（配`--reported-usage-retry --persisted-stats`），session90327 exit0。真实两笔27+115tokens，原stats/结算仅最后115；独立新Router重建同统计/attempt身份，但序列化旧prepared和新prepared按旧invocationId查settle均must be closed。子进程fetch/stage/append0，stats/raw文件不变。统计恢复正向不等于模型结算恢复；沿用M13/X05失败，28项全open。

持久统计范围澄清：internal-retry probe `--reported-usage-retry --persisted-stats` session6465 exit0。两次真实HTTP200/标准usage共166tokens，Router结算及原生stats.jsonl仅单attempt139tokens，首27未计；独立进程重建global/session/model统计与文件完全一致。stats确有invocationId/attemptId/usage/costSource结构化持久投影，不得笼统声称所有持久存储均无账；本例粒度缺失、成本为built_in_estimate且不是ModelInvoker settlement恢复，沿用retry P1，28项全open。

断连后无人裁决的权限期限补证：reconnect probe追加`--timeout-after-disconnect`（同时使用`--sdk-observation --include-usage --sdk-control-after-disconnect`），session14326 exit0。原web断开且无rebind/当前有效裁决，配置8000ms生产timer，观察8263ms后pending移除、工具0，continuation仅一条匹配toolCallId的timeout拒绝结果；迟到SDK allow=false。run/SDK显式游标/两真实wire/raw收据/独立冷replay用量7100/93/7193一致，原stream无终态，SDK result仍E-05。权限timeout不是turn取消或模型deadline验收；28项全open。

断连后SDK控制资源补证：reconnect probe `--sdk-observation --include-usage --sdk-control-after-disconnect` session99676 exit0。原web在permission处关闭/binding释放，不调用reconnectInteraction；SDK list同pending/respond allow=true，旧binding裁决false、完成后pending空/迟到deny=false，tool1/modelRequests2。SDK游标seq8..34无gap，run completed/7026/51/7077与两真实wire/raw收据及冷replay一致；原stream仅到permission后client error、无终态，SDK result仍E-05。证明同宿主保留turn的控制路径，不代表自动重挂、进程重启或费用账恢复；28项全open。

独立SDK控制连接补证：matrix追加`--sdk-control-competing`（须配`--permission-competing --receipt-identity --include-usage --case=allow|deny`），session47468/29550 exit0。两个公开SDK permissions客户端均读到同一pending，竞争相反裁决仅一个true；实际allow/deny胜出时tool1/0，各一调用一结果。两SDK最终pending空、重复false，原web重复也false；两POST/raw receipts与live/run/冷汇总各7037/49/7086、7101/91/7192一致。补多控制连接而非所有竞态或跨进程权限恢复；ACP/持久账/部署仍未验收，28项全open。

permission竞争裁决正向对照：matrix新增`--permission-competing --receipt-identity --include-usage --case=allow|deny`，同一WS在等待响应前提交allow/deny或deny/allow，session33020/7626 exit0。两案首delivered=true/次false、完成后重复两决策均false；tool分别1/0、一调用一结果、pending0、两真实POST/两raw收据，live/run/冷汇总分别7035/39/7074、7109/83/7192。只证明同连接该顺序的单次消费，不代表多client/取消/timer竞态、ACP或持久账验收；28项全open。

正常permission后续用量补证：matrix `--receipt-identity --include-usage --permission-followup --case=deny|timeout`，session36126/27727均exit0。每案三次真实Qwen HTTP200，首turn与下一turn/live/run/原JSONL逐笔usage一致，独立冷replay两turn合计分别10801/88/10889、10809/96/10905；旧run未变、tool0、一调用一结果、pending0、迟到allow=false。三条raw收据逐字匹配wire但无结构化账，不升级持久settlement/ACP/部署验收；首轮84025因probe错写内部success类型退出，历史保留。28项全open。

宿主关闭屏障补证：Gateway probe `--append-barrier --append-barrier-dispose` session75043 exit0。真实两次Qwen请求完成后，203ms观察local.dispose已settled，但appendCompleted0/receipt0/pending2；释放gate后才写两条receipt/pending0，run仍completed/usage23053/98/23151，独立transcript冷读一致。生命周期装配未接入sink drain；这是注入sink的受控append延迟，不是进程退出/OS crash或所有后端验收。沿用持久账门禁，28项全open。

append窗口跨进程补证：同Gateway probe追加 `--append-barrier --append-barrier-reader`，session72297 exit0。原append仍暂停/receipt0/pending2时，独立生产Gateway进程也读completed/usage23053/79/23132，精确重放同run全部84事件、新POST0，pending全文不变；SDK get相同而result仍E-05。释放后才有两条receipt/pending0，业务run不变。证明run冷读和防重没有完成模型audit核对；这是原进程仍存活的并存对照，不是crash或费用账恢复。28项全部open。

Gateway持久确认补证：`real-gateway-retry-usage-probe.mjs --append-barrier` session92206 exit0。真实WS/Session/native stdio sidecar两次Qwen响应后，两个sink append仍暂停、receipt0/pending2，但durable run与SDK get已completed/usage23053/86/23139，host settlement已返回单attempt11643 tokens。释放append后才有两条receipt/pending0，run不变，原JSONL独立冷重放汇总一致。scoped SDK result报run_not_found（E-05），不算该方法通过；初版session29902在此退出，修正为记录限制后完成。补公开终态先于模型审计落盘的证据，非OS crash/实付或持久费用账恢复；28项全open。

原期限与内部retry联验：`real-router-internal-retry-settlement-probe.mjs --deadline-retry` session35733 exit0，真实首响应在20秒期限前完成，由wrapper暂停到期后受控抛fetch failed，第二次实际发送在deadline后124ms仍成功；两POST各21/6/27、两收据，但Router单completed attempt只含后27 tokens。`--deadline-retry-signal` session94000 exit0，同期限宿主signal阻止第二发送，单aborted收据、单cancelled/estimated10 tokens/.000005，重复settle一致。首27仅wrapper可见，非已报告用量丢失或实付。补独立端口deadline/retry边界，不泛化Gateway外围期限；前期2秒场景和探针断言失败分别保留，28项全open。

取消后下一turn补证：`real-memory-classification-probe.mjs --gateway-recall-next-turn` session17026 exit0观察到case trace错配，扩展原生持久读取与子进程冷读后session63544 exit0。旧recall未结束时下一turn已接纳、recall完成并进入主响应等待；此时释放旧recall，再完成主响应，原生case trace把旧query Hello.配上新回复C_MEMORY_NEXT_OK并标completed，冷重开同记录仍在。新run completed/usage11493/5/11498与真实wire相同，唯一主receipt success完整；两次recall254/12/266与298/12/310无匹配收据、费用未知。旧run SDK/冷重放仍aborted/usage={}、新POST0。此为显式body交错下持久观测错配，不证明Context晚到注入或远端取消；沿用memory P1，28项全部open。

真实abortTurn联验：`real-memory-classification-probe.mjs --gateway-recall-abort` 初版session87518 exit0确认取消断点；扩展SDK/冷重开后session19219 exit0。真实recall body暂停时service signal已取消、fetch signal未取消，retrieve仍pending而turn/abort已返回；官方SDK经WS已读aborted，分页2+1连续到seq3、尾页空。释放原body后recall完成none；唯一POST200/usage254/12/266，run仍aborted/usage={}，无invocation/pending文件。独立进程同run重放相同3事件，异内容conflict、新POST0，SDK从seq2取回终态。memory无settlement身份，费用未知；冷读/防重不等于补账或sidecar reconciliation，默认stdio配置不证明本次sidecar已执行。部署只读刷新仍appctl不可用/kubectl无context；28项全部open。

memory取消补证：`real-memory-classification-probe.mjs --retrieve-abort` session7906 exit0。生产工厂provider.retrieve的caller signal到达service并取消，但实际fetch用独立未取消signal，150ms观察仍pending；释放真实body后返回memory_context_empty、retrieve telemetry success。真实POST200/usage229/19/248，无invocation收据；原文缺route被规范化none，不称模型明确返回none。补强既有memory P1，不代表AgentLoop整turn取消或远端取消验收，28项全部open。

memory recall归因补证：同 `--gateway-turn-close` session73355 exit0，被动记录生产decideFileMemoryRoute，wire system prompt/query均匹配，Hello.→route=none，真实HTTP200/usage254/12/266无匹配收据。主turn usage11475/10/11485、唯一success收据匹配主stream；后台分类583/18/601仍无收据。证明“不召回”路由也发生实际模型调用，不由此推定费用或所有请求归属；上一轮未归因记录保留。28项全部open。

真实turn维护关闭补证：`real-memory-classification-probe.mjs --gateway-turn-close` session26897 exit0。原生stdio sidecar的Gateway submitTurn完成，run usage11476/10/11486，唯一主调用success收据逐字匹配wire；turn finally自然启动维护，未直接调callback。await local.dispose完成126ms后分类仍pending/signal未abort；释放原body后分类完成、维护database is not open。另有非流式254/12/266请求未归因，分类583/18/601，两者均未匹配主收据；旧seed/anchor为显式fixture，不代表HTTP/SDK或费用恢复验收。首轮总请求数断言失败已保留，28项全部open。

local Gateway关闭补证：`real-memory-classification-probe.mjs --local-gateway-close` session26717 exit0，native memory原生装配，直接触发已安装afterTurnCompleted回调启动维护。await local.dispose完成109ms后维护仍pending/signal未abort；释放真实Qwen body后分类完成，维护因database is not open失败并有宿主诊断。补到实际宿主dispose，但未运行对话turn/HTTP/SDK；28项全部open。

memory维护owner补证：`real-memory-classification-probe.mjs --maintenance-close` session44358 exit0。生产ProjectMemoryBundle与ProjectMemoryMaintenanceController启动native due维护；真实响应body暂停时await bundle.dispose已完成，103ms后维护仍pending/signal未abort。释放body后迟到model_response，controller捕获database is not open并诊断。补齐生产组件交界，完整Gateway turn/dispose仍只读接线，不作动态验收；28项全部open。

memory关闭补证：`real-memory-classification-probe.mjs --factory-close` session31918 exit0。实际工厂flush等待真实Qwen响应body时调用service.close，同步返回105ms后flush仍pending/signal未abort；释放body后仍产生model_response，随后因database is not open/ERR_INVALID_STATE失败。补强既有memory P1的close/owner排空条件，非Gateway dispose或远端取消验收；28项全部open。

memory工厂失败补证：`real-memory-classification-probe.mjs --factory-error` session15707 exit0，实际安装包向真实provider发送两次缺失模型请求，均404；第二次仅删除response_format。分类fallback有error telemetry与warning，但flush返回captured1/failed0、pending清空，第二次flush不重发。两次发送仍无invocation收据；这是既有memory P1的失败/fallback与状态边界证据，不推定零费用或将索引完成当分类/结算成功。28项全部open。

memory生产工厂补证：`real-memory-classification-probe.mjs --factory-index` session13898 exit0，实际createEdgeClawMemoryProviderFromConfig加载pnpm安装包lib，provider.captureTurn→service.flush发出一次真实Qwen HTTP200/usage583/18/601。pending从1到0、capturedSessions1/failed0/writtenFiles0，第二次flush无新增POST；目录仅control.sqlite，无invocation收据。实际安装lib也已核对直发fetch。补齐工厂/capture/flush分类路径，不将索引去重视为费用账去重，stored-memory/retrieve/dream/取消恢复仍未验，28项全部open。

memory响应body期限补证：`real-memory-classification-probe.mjs --body-timeout` session57640 exit0。真实Qwen HTTP200完整响应先到proxy，仅交付原body首字节；配置timeoutMs5000，fetch返回后6027ms分类仍pending/signal未abort/model_response0，释放剩余body后才完成。源码executeOnce在fetch返回后清timer，response.json在其外等待；补强既有memory生命周期P1，非自然网络故障/远端取消/完整turn验收。37个probe、28项全open。

memory真实调用补证：[real-memory-classification-probe.mjs](real-memory-classification-probe.mjs) session45852 exit0，生产source-TS EdgeClawMemoryService的extractor.classifyMemoryTurn直达真实Qwen，单POST HTTP200/JSON格式、用量583/18/601，分类shouldStore=false/labels=[]，无fallback或错误。局部telemetry只报告index model_request/model_response；临时服务目录仅control.sqlite，无invocation收据。结合直发HTTP源码补强既有memory P1，不将配置storage root当sink注入、未查询settlement，也不代表完整index/retrieve/turn或取消恢复验收；37个probe，28项全部open。

public host真实provider错误补证：`real-public-host-accounting-probe.mjs --provider-error` session49179 exit0，临时catalog配置C_AUDIT_MISSING_MODEL，真实vLLM收到一次POST并返回404/NotFoundError。Gateway HTTP200/NDJSON只含request_started和error，保留model_not_found/status404/retryable=false；生产iterator正常退出，无usage/message_end。显式sink/storage下stage/append/receipt仍0/0/0，dispose后不变。补齐该错误分支的直接证据，不推定费用为零或其他错误类型验收，28项全部open。

public host空闲超时补证：`real-public-host-accounting-probe.mjs --idle-timeout` session59270 exit0。真实Qwen HTTP200响应经proxy只交付首text，暂停尾部；客户端不主动取消，5秒后NDJSON收到timeout/text-phase错误并正常读完。生产iterator退出、模型侧连接关闭均先于gate释放；iterator关闭时signal未abort，HTTP收尾后才abort。无usage/message_end交付，Gateway dispose后stage/append/receipt仍0/0/0。局部超时/清理有效，既有public host P1保持open；不证明自然网络超时、远端取消或持久费用恢复，28项全部open。

完成性复核：[原始12个M检查点、X04/X05/X12及其他目标门禁](completion-audit.md)逐项登记证据、反例与缺失证明；现有局部通过不支持整体完成。主coverage已同步真实Qwen budget、非流式retry、取消聚合、public HTTP及sidecar kill/冷重开，修正过时的笼统“待验”；28项全部open，无实现修复或新运行验收。

public host断连补证：上述真实HTTP probe新增 `--disconnect`，实际Qwen响应完整到proxy后，仅交付到首text并暂缓尾部；客户端收到text主动abort。在gate释放前host signal=true、生产model AbortError/iteratorClosed=true、模型侧HTTP连接关闭；无usage/message_end交付。Gateway dispose后stage/append/receipt仍0/0/0。只确认本地取消链与既有public host审计缺口并存，proxy独有20/5/25不能作运行时已收到usage或远端计算取消证据，28项全open。

public host真实HTTP补证：[real-public-host-accounting-probe.mjs](real-public-host-accounting-probe.mjs)经生产Gateway /api/module-host/call、local.getPublicHostCapabilities和active model，实际Qwen HTTP200、wire与客户端NDJSON usage均20/5/25；Gateway显式注入sink且配置storage root，public调用仍hasInvocation=false、stage/append/receipt0/0/0。随后同model/sink、相同请求体显式传invocation对照1/1/1，收据request/response逐字匹配wire；加强既有public host P1，不新增编号。resolver由probe显式接入，与CLI接线一致；不等于完整CLI启动、Session/sidecar或M13费用结算验收，28项全open。

非流式request retry补证：`real-router-internal-retry-settlement-probe.mjs --nonstream-request-retry`，两次真实Qwen HTTP200、相同请求体，各21/6/27；fetch wrapper首响应读完后受控抛fetch failed，仅第二响应交给ModelRuntime。两收据为transport_error/no response与success/582bytes，Router仅一个completed/provider用量27 tokens、built_in_estimate .0000195；共享logicalCallId但没有provider requestLogId与Router attemptId的显式映射。首27仅wrapper可见，不是运行时已收到usage被丢、自然网络故障或实付；加强现有retry粒度/unknown用量门禁，28项全open。

M13冷查询补证：`real-router-settlement-receipt-probe.mjs --include-usage --settlement-restart`，真实Qwen raw SSE/标准usage/原实例settlement同为23/8/31，单completed attempt、built_in_estimate knownCostUsd=.0000235。独立进程新Router/port用旧invocationId和两种prepared查询均must be closed；原收据与raw usage仍可读，fetch/stage/append0/0/0、文件不变。只证明旧账不能由新端口直接取回，不是已实现restore API的失败、Gateway重启、取消恢复或所有后端无持久账证明；28项全部open。

ACP证据复核：[逐项验收缺口](acp-acceptance-gaps.md)区分目标契约、Gateway局部证据和ACP未实现项。既有method matrix中的cancel带id、update反向且带id，permission也是反向输入；仅证明Module Protocol入口拒绝给定报文，不能称标准ACP生命周期/权限往返验收。wiring三个false是命名启发式，须结合契约和CLI接线判断；本轮不重跑同一负向探针，28项全部open。

sidecar中断后的冷重开：`--kill-retry --reopen-after-kill` 独立替换Gateway重读旧run仍completed/model_error，而生产ledger仍result_unknown。相同runId/相同内容提交逐项重放原13条事件，改内容仅返回conflict；新增provider POST0，run/events/原JSONL24entries/receipt1/pending1全部不变。只证明本次已登记run的幂等防重发，未恢复未知结果或模型费用账；新runId、未完成run及任意crash仍未验收，28项全部open。

真实sidecar中断续证：retry probe新增 `--kill-retry`，第二笔真实Qwen上游完整后暂缓交付，只SIGKILL该probe拥有的stdio子进程，确认signal退出再释放响应。原operation及独立ledger恢复为result_unknown/TRANSPORT_INTERRUPTED，公开run却completed/model_error，并保存普通agent_invalid_state error turn_result/usage={}；无sidecar final。Gateway dispose后仍stage/append/receipt2/1/1、第二pending1、settlement0。加强既有M17 unknown降级P1及early-close/持久账门禁，28项全open；受控交付/杀进程不是自然网络故障、远端计算取消或完整恢复验收。

reconnect usage联验：`ws-permission-reconnect-probe.mjs --sdk-observation --include-usage`，两次真实HTTP200/raw收据逐字匹配，用量3487/30/3517与3537/41/3578合计7024/71/7095；durable完成事件/run、SDK显式游标末事件、原JSONL turn_result/operation terminal及独立冷replay全部一致。旧decision false/新decision true、工具1次，run completed；SDK游标连续8..54、末次空页、无gap。scoped runs.result仍run_not_found（E-05），收据仍无结构化账；只是同进程断线重连正向证据，28项全部open，不替代ACP/跨进程权限/持久结算/部署验收。

当前28项全部open：新增“注入invocation sink却因未配置workspace snapshot而静默跳过主模型审计”P1。retry usage probe追加 `--sink-only`，仅删除Gateway env的PILOTDECK_STORAGE_ROOT，真实两次HTTP200且turn持久用量完整，stage/append/receipt却0/0/0；同探针默认配置对照2/2/2。源码将workspaceIdResolver绑定snapshotRecorder，而发送层要求sink与workspaceId同时存在。下文27/26项为此前检查点计数；ACP/完整持久结算/部署仍未通过。

内部retry取消续证：同probe追加 `--abort-retry`，首笔真实11491/6/11497已交付并保存标准usage，第二笔上游11564/68/11632完整到达proxy但暂缓交付，再公开abortTurn。最终stage/append/receipt2/2/2、pending0；第二收据aborted且无响应usage，host settlement保留首笔11497 tokens/单cancelled attempt，但sidecar完整native final为aborted/turns1/usage={}，live/run/turn_result/operation terminal及独立冷replay也全空。取消后settle_invocation等待先被拒绝，Loop在usage合并前catch收尾；区别于permission error-only final的client fallback。扩展既有取消用量P1，不新增编号，28项全部open；受控交付不是远端计算取消或实付费用证据。

native取消冷重开续证：追加 `--reopen-after-abort`，独立生产operation ledger恢复同一known cancelled/turns1/usage={}。正常关闭原Gateway后，独立替换进程公开WS重读旧run仍空，下一turn真实HTTP200、11509/6/11515、success完整收据并完成，pending0；原JSONL44entries保留两笔标准usage11490/6/11496与11509/6/11515，replay总量却仅后者。故空用量跨进程及后续成功turn保留，但不应把permission abort的Unpaired故障泛化到无工具retry取消。28项仍open；正常关闭重开不替代任意crash或模型费用账恢复验收。

缺usage对照：同probe `--no-usage` 仅不请求include_usage，两次真实HTTP200/两条收据均无usage frame，标准usage事件0；Router旁录settlement为单completed/estimated attempt、15/33/48、built_in_estimate knownCostUsd=.000057。live/run/turn_result/operation terminal/独立ledger恢复/冷replay均usage={}，reader54entries/diagnostics=[]/文件不变。该空值是provider未报告的边界，不是已知零、取消丢失已报告用量或实付费用；两次发送仍未形成逐笔持久结算，沿用既有门禁，28项不变。

Gateway内部retry续证：新增 `real-gateway-retry-usage-probe.mjs`，两次真实Qwen HTTP200，首响应保留真实delta/usage但受控移除结束标记。两笔11490/6/11496与11563/6/11569合计23053/12/23065，live/run/turn_result/operation terminal/独立冷重放均一致；同一sidecar调用返回的M13 settlement却仅最后11563/6/11569、一个attempt。turn汇总和逐attempt账在同一真实Gateway链呈现差异，沿用retry P1，27项全open；不是自然网络故障或实付费用证明。

当前27项全部open：新增权限取消后已报告用量被空终态覆盖P1。permission matrix支持 `--receipt-identity --include-usage --permission-abort --case=allow`；取消前真实Qwen已报告3494/27/3521，raw receipt与原JSONL标准usage事件一致，但live完成事件、run、turn_result、冷重放汇总及替换Gateway读取的旧run全为{}。原始用量未丢，取消后汇总缺失跨进程保留；与正常allow汇总通过、重复工具结果问题分别登记。下文26项是此前检查点计数。

取消原始终态续证：上述命令追加 `--sidecar-terminal`，被动包裹生产stdio连接，不改变任何帧。真实用量3494/28/3522仍保留在wire/标准event；sidecar原始final为cancelled/error-only（Sidecar module call aborted，无result/messages），host fallback生成aborted/usage={}/turns0，写入durable operation terminal。独立生产ledger.restore/recover返回同一known cancelled空结果，原始错误未进入该记录。沿用上述P1、27项不变；这是正常关闭重开，不是任意crash或M13费用结算验收。

module-call边界续证：同模式现关联cancel ACK、两次persist_message请求及实际保存的receipt/operation/entry ID。两请求均在cancel ACK后发出，host均保存成功；server在signal已取消时先reject本地等待却仍sendForStream，首结果无法到达persistLoopMessage的remember/Context append，最终补偿再次保存同toolCallId。该路径已定位到“已取消的module call仍发送产生持久副作用、内核未接收应用”，不把host成功收据等同内核已消费。沿用已有跨组配对记录与取消用量P1，27项全open。

Gateway真实用量汇总续证：permission matrix新增 `--receipt-identity --include-usage --case=allow`，显式请求SSE usage。两次调用3494/27/3521与3541/34/3575合计7035/61/7096，实时完成事件、run结果、独立进程原JSONL的turn_result和冷重放均一致；工具执行1次。两条raw receipt保留原始usage却无结构化usage/cost/settlement身份。此前permission usage={}仅是未请求include_usage配置的历史事实，不应推断所有正常Gateway用量汇总失败；retry/持久attempt账、成本、ACP和部署门禁仍未通过，26项open。

内部重试真实用量续证：retry settlement probe新增 `--reported-usage-retry`，两次均真实Qwen HTTP200，首响应仅由probe移除finish_reason/[DONE]以触发生产内部重试，保留真实usage。两笔分别21/6/27与94/45/139，两个标准usage事件及两条raw receipt均保留；M13仅一个provider来源attempt、94/45/139，漏首笔27 tokens。沿用已有retry P1，不新增编号；费用仍built_in_estimate，非provider扣款或自然网络故障证据。26项全部open。

真实stream usage续证：wire-usage与Router settlement探针新增 `--include-usage`，经provider extraBody发送stream_options.include_usage=true。直接调用wire/标准事件21/6/27一致，新进程从raw receipt读回同usage；Router调用wire/事件/settlement23/8/31一致，usageSource=provider，costSource仍built_in_estimate。两条durable receipt都保留原始usage frame，但无结构化usage/cost/settlement身份。旧默认无usage frame结论只适用于当时未请求include_usage的配置；不再泛化为Qwen无法报告stream usage。26项仍open，M13/X05未验收。

权限拒绝/超时后续turn对照：permission matrix新增 `--receipt-identity --permission-followup --case=deny|timeout`。两案均一条调用/一条结果，pending0、迟到allow delivered=false、工具0；同session下一turn成功、各新增一次HTTP200和匹配success receipt。每案合计3次POST/3条receipt，仍无durable计账。与abort的一调用/两结果和下一turn失败形成局部对照，不将取消故障泛化为所有permission拒绝；26项仍open。

权限取消原始存储/替换进程续证：permission-abort现由独立进程直接readTranscript读取同一JSONL，完整保留两条不同commit；read/replay diagnostics均空，replay四条消息仍被ContextStore拒绝。关闭原Gateway后，独立替换进程经公开WebSocket读旧aborted run并提交同session新turn，仍agent_invalid_state/Unpaired tool result、provider POST0/工具0。问题跨进程保留，不能靠重启恢复；这是受控关闭重开，不是SIGKILL或任意crash验收。26项仍open，ACP/计账/部署门禁未闭合。

权限取消重复结果的身份续证：两条结果不是archive镜像，各有独立entry/receipt/operation ID。第一条raw.error为tool_execution_failed/Tool execution cancelled，第二条为tool_execution_failed/Model error interrupted tool execution；后者是finalizer补偿文案，不是本次真实provider失败。独立Node进程对完整archive中的3条消息执行生产validateToolProjection：首结果前缀通过，加入第二结果失败。26项计数不变，沿用B-X08-001相邻责任边；首次save后至Context未更新的精确时序仍未由本轮gate证明。

权限等待取消续证：permission matrix追加 `--receipt-identity --permission-abort --case=allow`。真实首请求已完整落盘后abort，pending从1到0、迟到allow delivered=false、工具执行0，原run aborted/aborted_streaming；success收据只表明取消前模型已完成，不是turn成功。完整archive有同toolCallId的一条调用消息和两条错误结果消息，下一turn在provider发送前以Unpaired tool result失败。记录为B-X08-001相邻的未执行工具路径，未断言全部同根因、不新增C编号；26项仍全部open。

空工具兼容线索已独立复现并登记P2：wire-usage probe追加 `--empty-tools`，同一真实Qwen/vLLM的stream/complete各对照tools=[]和省略字段；除tools外body相同，空数组均400/provider_error/nonretryable，省略均200/success。四次POST各一条收据，complete成功usage21/6/27。当前权威计数为26项全部open；下方旧25项等计数保留为历史检查点，不代表当前总数。

suggestion状态隔离续证：[permission matrix](real-gateway-permission-matrix-probe.mjs)追加 `--suggestion-isolation`，真实候选存在于durable run event，但不在完整67条native transcript、4条portable消息或下一turn的真实provider请求中。下一turn关闭suggestion并成功；两turn共4次provider POST、3条receipt，缺口仍为suggestion。早期下一turn的allowedTools=[]导致tools:[]被vLLM以400拒绝，已保留为兼容性待查线索；最终隔离运行保留一个可见工具且未执行，不以400证明候选污染。

suggestion取消续证：permission matrix追加 `--suggestion-abort`，真实上游已完成并报告usage155/13/168后，由转发gate暂缓响应，通过公开abortTurn取消。Gateway下游HTTP连接在gate释放前关闭，未投递suggestion；最终run仍completed，保留两条主收据，第三suggestion无收据。仅证明本地辅助请求等待可取消、不投递本次候选，不证明远端计算中止；主回答已完成后的run终态语义暂不记新缺陷。既有M18审计缺口仍open。

真实suggestion审计续证：permission matrix追加 `--receipt-identity --suggestion-accounting --request-suggestions --case=allow`，通过sdkSessionConfig.promptSuggestions=true启用并用无模型标题provider排除标题调用。三次HTTP200中，两次主stream各匹配receipt，第三次suggestion complete报告provider usage158/14/172并产生prompt_suggestion，但无匹配receipt；run completed/usage={}。省略开关对照仅两次stream、无suggestion。沿用既有M18 P1；先前误放顶层promptSuggestions的运行保留为无效启用探针，非产品缺陷。

未匹配POST的owner已补证：restart probe 的 `--receipt-identity --title-owner=observe` 透传原生标题provider，实际标题complete返回usage=320/12/332、hasInvocation=false，其system prompt完整匹配额外非流式POST；两次HTTP200生成仍只有主调用一条receipt。`--title-owner=suppress`用返回null的替代标题provider对照，总POST降为1、主收据仍1。沿用M18标题/suggestion绕过M12/M13的既有P1，新增真实Gateway/provider标题证据；未验证真实suggestion、费用结算或部署。

权限重启与收据联验：restart probe 的 `--receipt-identity` 在权限等待且首条收据落盘后受控SIGKILL Gateway，替换进程读取同一收据，request/response文件内容不变、receipt=1/pending=0；run由running变interrupted，旧binding stale、旧decision delivered=false、工具未执行。透明转发观察到重启前两条HTTP200 POST，仅流式带工具请求与收据完整body匹配；另一次非流式无工具请求未匹配，具体owner本轮未裁定。替换进程在读取/重连/旧decision响应的观察窗口内无新POST；非无限期无重发证明。raw receipt保留不等于权限恢复或durable accounting通过。

Gateway权限收据身份续证：permission matrix新增 `--receipt-identity`，allow/deny/timeout各独立运行均关联到同run/turn的两条HTTP200完整收据，logicalCallId分别为model:1/model:2；第一响应tool-call ID与第二请求tool_call_id一致。allow工具执行1次，deny/timeout为0。permission requestId独立于provider requestId，不应按同名字段直接连接；各run最终completed/usage={}，两条receipt均无usage/cost/settlement ID。正常权限延续局部通过，M13/X05、ACP、跨进程权限及部署仍未通过。

取消pending跨进程读取续证：serialization probe 的 `--real-provider --running-deadline --host-deadline-signal --pending-restart-reader --stdio` 在真实响应已读688字节、reader cancel=2及wrapper清理后启动独立reader。新sink构造不改变文件；receipt=0/pending=1，pending只有发送前请求，无responseBody/responseBytes/httpStatus或计账字段。其outcome=success、completedAt=startedAt是stage初始值，不是成功终态；仅凭该pending不能恢复已读响应或结算。沿用现有early-close/recovery问题，非完整Gateway进程重启或恢复验收。

宿主期限 signal 对照：serialization probe 增加 `--real-provider --running-deadline --host-deadline-signal`（stdio另加 `--stdio`）。TCP/stdio均在gate释放前观察到host signal=true、响应体reader cancel=1，释放后cancel=2且wrapper清理完成；fetch signal=false符合响应头返回后解除转发的实现。两种传输仍receipt=0/pending=1、typed result_unknown/DEADLINE_EXCEEDED。取消已到本地响应体仍未补足durable terminal；沿用既有early-close问题，不新增P项，不证明远端停止或完整Loop/Gateway验收。

运行中期限续证：serialization probe 的 `--real-provider --running-deadline` 在TCP/stdio均真实请求Qwen，并将首text受控暂停至实际8秒deadline取消；不提供宿主外围signal。宿主context有deadline但无signal，gate释放后wrapper清理完成，wire终态保持result_unknown/DEADLINE_EXCEEDED、host为AGENT_LOOP_RESULT_UNKNOWN，receipt=0/pending=1。沿用期限/early-close问题，不推断完整Gateway、自然慢请求或远端计算停止；25项仍open。

期限门禁范围修正：serialization probe 的 `--real-provider --expired-execute-deadline` 在TCP和stdio均由生产server在顶层execute接受前拒绝，DEADLINE_EXCEEDED，fixture未进入、fetch/stage/append/native settle均0。独立模型端口的deadline问题仍open，但不能据此声称正常sidecar没有外围期限保护；运行中到期与retry剩余期限未由该对照覆盖。

settlement 身份续证：`--settlement-identity` 一次真实 Qwen 调用后，同 preparation 同 invocationId 重复查询一致，但换 invocationId 查询仍被 host 接受并返回原 invocation 的账；native settle仅1次、fetch/stage/append=1/1/1。登记为 M13.b.2/X12 待裁定身份边界，未增加P-heading计数；source bridge 非 stdio/TCP，不证明正常 Loop 串账或重复扣费。

该身份边界现已补实际 TCP/stdio：serialization probe 的 `--real-provider --settlement-identity`（stdio加 `--stdio`）均使用独立子进程，三次不同 messageId 的 settle 请求仍返回首调用账，native settle=1、fetch/stage/append=1/1/1。仅证明生产 wire/dispatcher/port 的 fixture 路径，不是完整 Loop/Gateway 串账或 durable settlement 验收；仍25项 open。

此前检查点计数：25 项 C 问题全部 open，整体 active、未验收、未通过。当时新增 P2：真实 raw sink stage 在发送前报 ENOTDIR，模型 fetch=0，但 Router settlement 仍生成 failed/estimated 10/0/10、built_in_estimate costUsd/knownCostUsd=.000005，重复查询一致。估算标签存在，不代表 provider 实付或实际扣款；详见 issues 与 evidence 末尾。旧 checkpoint 中“24 项”为当时计数；当前总数见本文顶部。

同一 P2 已补足发送前取消：`--pre-abort` 的 Router native attempt=0，模型 fetch/stage/append=0/0/0，无模型事件；兼容层仍生成 cancelled/single_attempt_estimate 28/0/28、compatibility_estimate knownCostUsd=.000014，重复查询一致且 storage root 未创建。该轮只证明本地取消与计账边界，没有实际 Qwen generation 或 Loop/hook/部署验收。

Loop 边界对照进一步收紧影响范围：`--loop-pre-abort` 在真实 AgentLoop 的 model port 入口受控取消（已过 beforeModel 检查、尚未消费 Router），内部仍查询到上述非零 settlement，但 afterModel observer 被标记 skipped/cancelled，afterInvocation 与 PostModelInvocation 未执行，最终 aborted/usage={}。这证明此路径未将该估算账投影为 turn usage，不证明 session/Gateway/部署验收；仍沿用25项 open。

非取消的 stage 拒绝已有 Loop 续证：`--loop-stage-error` 的 fetch=0、stage=1、append=0，但同一 failed/estimated 10/0/10、knownCostUsd=.000005 账进入 afterModel、afterInvocation 和生产 PostModelInvocation payload，最终 error/model_error、usage={}。沿用同一 P2，不推断 provider 实付或 session 费用累计。

真实 HookRuntime 续证：加 `--hook-cost-limit` 的受控 callback 按 knownCostUsd>.000001 阻断，fetch=0 的 .000005 账使最终原因变为 C_AUDIT_ESTIMATED_COST_LIMIT；阈值 `.00001` 对照恢复 ENOTDIR/model_error。证明调用方策略可受影响；callback 非产品默认策略，不是持久扣费证据。仍25项 open、active、未验收、未通过。

重要证据更正：旧 permission probe 的工具返回值不符合 `PilotDeckToolExecutionOutput`（缺 `content` 数组）。修正后真实 Qwen allow/deny/timeout 全部完成两次模型请求、各两条成功 receipt 和 durable completed；allow 工具执行一次，deny/timeout 不执行。保留 legacy flag 对照可再次得到旧 `undefined.map`，故撤回“合法 Gateway allow 后续链稳定失败”的归因。六条 receipt 仍缺 usage/cost，整体门禁继续未通过。下方旧 checkpoint 中 allow failure/reconnect failure 的结论不得沿用；以 evidence 末尾更正和当前 coverage 为准。

同进程 permission 重连修正后也正常 exit=0：replay=1、旧 decision=false、新 decision=true、tool=1；durable events 含两次模型请求，run completed，两条 success receipts 仍缺计账。旧“无第二模型请求/后台失败”由非法 fixture 和未填充计数失真，已撤回；本次结果通过 run_get/run_events 查询，不代表自动接续原 socket stream。

SDK 恢复接口已补充真实网络证据：`--sdk-observation` 使用公开 runs.reattach/observe/get，从断连前 permission 游标分页读取同一 run 的完整后续事件。该接口是显式游标查询，reattach 返回 run 记录，不恢复原 stream。项目内 `runs.result()` 仍触发 E-05 的 run_not_found，沿用 E 原编号；详见 evidence 末尾。

M13 进程内 settlement 查询补证：真实 Qwen 流中查询拒绝，关闭后16个并发查询一致且返回值修改隔离；同一 prepared 的第二 invocationId 保持独立，旧账不变，两次实际调用仅两次 stage/append。两条 receipts 仍无计账字段，不能据此通过跨进程 durable settlement。

真实 consumer-return 已补足 early-close 反例：首 delta 后 break、不 abort，HTTP reader cancel=1 但 append=0/pending=1；Router 同路径可返回 cancelled estimated settlement，仍没有 durable receipt。signal-abort 对照会写 aborted receipt。沿用已有提前关闭审计终态问题，整体未通过。

真实终态重入已联验计账：source dispatcher 同 preparation 完成后接受新 pull，再次发送 Qwen，fetch/stage/append=2/2/2，而最终账只保留第二 attempt；直接端口同 prepared/invocationId 重执行则保留首账。沿用终态重入问题，区别于同 wire 消息 replay 与不同 invocationId 的正常复用。

独立 sink 并发补证：`real-provider-restart-dedup-probe.mjs --concurrent` 让两个真实 Qwen 子进程同时停在 append gate。同固定 requestLogId 下，第二 stage 覆盖第一 pending，第一 append 删除第二尚未 append 的 pending，最终留下两条成功终态。`--concurrent --distinct-ids` 对照保留第二 pending，最终分别记录两个 ID。沿用已有去重问题；固定 ID 与 append 顺序为受控模拟，不证明自然碰撞、同时执行 append 或任意崩溃恢复。

延迟 close 双端补证：`real-router-settlement-receipt-probe.mjs --delayed-close` 使用真实 Qwen、source host port→dispatcher bridge 和受控 delegate cleanup gate。首次 host return 等待清理、settle 拒绝，但同 preparation 的第二 close 提前返回 closed=true，此时 delegateClosed=false。释放后首次 return 完成并可查询 cancelled estimated 账；append=0/pending=1。沿用 close/early-close 问题；本次未经过 stdio/TCP wire，不推断自然网络重传或远端停止。

TCP 调度对照收紧上述适用范围：生产 server/client 和真实子进程同时发出两条同 preparation close，确认两条写入链完成、pending=2；首次 fixture handler 被 gate 阻塞时 host 只处理第一条，释放后第二条才进入。默认 protocol loop 的串行 await 在本场景未暴露直接并发 handler 反例；不关闭 close 失败吞错问题。该对照无 provider 请求、无真实 iterator 清理，详见新增 serialization probe。

真实 TCP 模型关闭续证：同 serialization probe 的 `--real-provider` 由子进程生产 host model port 通过 wire 调用父进程默认 dispatcher/Router/sink，实际请求 Qwen。首 delta 后 return 在受控 cleanup gate 上等待；释放后 wire settle 返回 cancelled/estimated 8/1/9、cost .0000055，但同 logicalCallId 的 receipt=0/pending=1、append=0。首次关闭等待有真实 wire 正向证据，durable terminal 缺口仍失败；sidecar execution 为 probe fixture，不是完整 AgentLoop/Gateway 验收。

真实 TCP close 错误续证：`--real-provider --cleanup-error` 在实际 Router iterator 排空后受控抛错；子进程收到原始 `ok:false/code=C_AUDIT_CLEANUP_FAILURE`，但生产 host port 的 return 仍正常完成，并可查询 cancelled settlement。成功清理对照为 ok:true/closed:true。沿用 close 吞错问题；此次错误注入不证明资源未释放、网络故障或真实 SDK 自发失败。

真实 stdio 对照已补齐：同 probe 增加 `--stdio`，使用生产 stdio connection factory 启动并回收子进程。成功清理/附加 `--cleanup-error` 均正常退出；原始 close response 分别 ok:true/ok:false，但 return 均 resolved，wire settle 均为 cancelled estimated 8/1/9、.0000055，receipt=0/pending=1。stdout 仅用于 Module Protocol，观测 JSON 走 stderr；沿用现有两项问题，非完整 Loop/Gateway 或真实 SDK 错误验收。

存储错误门禁补证：durability-barrier probe 的 `--stage-error` 使用真实 sink 文件系统错误，provider 可达但 fetch=0、Router 输出 ENOTDIR error event；`--append-error` 则完成一次真实 Qwen 请求，raw sink 因 EISDIR 失败，明确输出关联诊断，同时保留 incomplete pending。Router 仍返回 completed estimated 内存账，不能据此认定 durable terminal；诊断有效不记为新缺陷。

此前 M13.c.2/X05 双 turn nativeCost 对照：实时、冷重放、checkpoint/tail、hydrate 与带 projection session summary 均丢失成本；fallback 累计 `.75`，web-history 保留最新 `.25`。现有 projection 测试 11/11 通过但未检出该差异；沿用 A-USAGE-001。当前 25 项 C 问题全部 open，整体 active、未验收、未通过。命令、fixture 范围和证据归因修正见 [evidence.md](evidence.md) 末尾。

- 范围：M12.a/b/c、M13.a/b/c 及全部 .1/.2；X04/X05/X12 模型侧。
- 工作目录：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。
- 开始读取 HEAD：`44440c9fd23eacc73d0826e662f746bd28da5aa1`。
- 文档基线：44440c9fd；当前文件含既有未提交代码、测试和协议改动，以实际读取内容为准。
- 只读生产代码与测试；本组只写本目录，不修复、不提交、不部署、不写共享 dist。
- 默认模型继承应用设置 gpt6.1-sol / high，未设置覆盖。
- 旧 AR 原始记录未定位，不恢复或推测原内容。MC/TRACK/SEP/CG/CONTRACT 只引用原 ID，状态仍归原台账。

执行入口为 module-entity-contract 的唯一权威索引及 module-responsibilities-review 的模块内部/跨模块维护卡。目标合同、源码存在、静态核对和运行证据分别登记。

最新证据入口见 [evidence.md](evidence.md) 末尾：合法工具输出下真实 Gateway permission 三分支可完成；ACP 未接线、真实 receipt 缺 usage/cost/settlement、Gateway abort receipt 缺口、permission process restart pending binding 缺口及部署门禁仍未关闭。旧 allow 的 `gateway_submit_failed` 已用合法/非法工具输出对照确认来自 audit fixture，不再作为生产门禁失败依据。

当前合法工具矩阵的三种 `run_get` 均为 `completed/turn_completed/usage={}`，所有 receipt 无计账；这不证明当前无 usage event 的 Qwen SSE 已提供 usage 后又丢失。26 项问题继续全部 open，整体 active、未验收、未通过。

当前已登记 26 项本组复现问题，另引用 A-USAGE-001 和 retry-owner 文档冲突，均未关闭。M12/M13 细分检查点及 X04/X05/X12 模型侧已有失败/部分结论；完整范围审核尚未完成。新增空tools导致当前Qwen/vLLM拒绝合法无工具请求的P2；此前还包括发送前stage拒绝的非零估算账、EdgeClaw memory直发HTTP绕过M12/M13且未接收turn cancellation、invocation JSONL sink重启去重失败，以及三层opaque replacement被TraceStore错误标记为可重建。各项证据范围独立，均不代表完整生产验收。

聚焦 source TS 测试此前累计 90 个通过；本检查点另有独立 sidecar/TCP 套件 33/33 通过（与此前记录有重叠），本续接的 registry/bundle lifecycle batch 为 26/26 通过，而 unknown 边界套件的 8 个场景仍失败。保存脚本验证了真实 stdio/TCP 独立 sidecar 子进程，以及实际 Session/Loop 写入临时 JSONL 后的三个独立 CLI 查询；这些 focused tests 的 provider 均为 fake HTTP/SDK。内部 retry 场景中，响应 usage 为 0.5，而权威调用账只有一次 attempt/0.3。后续已补入真实 Qwen provider/Gateway 的局部运行证据，但完整 provider retry/settlement、nsjail 或生产部署验收仍缺失。

- [coverage.md](coverage.md)：实际读行、18 个细分检查点、X 边、生命周期与 owner/写入矩阵，以及未审范围。
- [issues.md](issues.md)：26 项已复现问题、责任边和关闭条件；局部标题不另建全局编号。
- [evidence.md](evidence.md)：测试与 probe 命令、实际输出、环境限制及交接检查点。
- [real-gateway-permission-matrix-probe.mjs](real-gateway-permission-matrix-probe.mjs)：真实Qwen Gateway allow/deny/timeout权限矩阵；`--receipt-identity` 联验收据身份，`--case=allow|deny|timeout` 聚焦分支；`--permission-abort --receipt-identity --case=allow` 核对取消、重复结果及冷重开失败；`--permission-followup --receipt-identity --case=deny|timeout` 对照正常拒绝/超时后的下一turn，追加`--include-usage`核对三次真实用量与两turn冷汇总；`--suggestion-accounting` 抑制标题并透明转发，`--request-suggestions` 设置SDK开关，省略为关闭对照；`--suggestion-abort` 在真实上游完成后的交付gate取消，`--suggestion-isolation` 核对候选与下一turn隔离。
- [responses-sdk-permission-abort-probe.mjs](responses-sdk-permission-abort-probe.mjs)：仅由matrix的`--responses-protocol --responses-identity --responses-sdk-query --responses-sdk-abort --receipt-identity --include-usage --case=deny --router-stats`调用，不能独立运行。在真实canUseTool等待时调用生产Query.abort，分别观察取消后/应用回调显式释放后的signal、SDK result与transport请求，核对raw/stats/公开统计及独立冷业务ledger。回调正常返回deny，无模拟callback错误；不执行下一turn配对检查或ACP恢复。
- [model-boundary-probes.mjs](model-boundary-probes.mjs)：可按名称运行的 source TS 复现脚本。
- [aborted-response-usage-probe.mjs](aborted-response-usage-probe.mjs)：受控canonical事件经生产取消helper/ContextStore/commit recorder和内存writer，对照text/thinking-only/text-with-tool的已知用量合并条件；非真实provider或文件冷恢复验收。
- [real-router-stats-crash-probe.mjs](real-router-stats-crash-probe.mjs)：真实Responses写完收据/原生stats和结算后，实际SIGKILL自有模型宿主（无Router shutdown）；独立新Router核对完整统计及两种旧结算查询。独立`--cancel-after-usage`在usage交付后abort+return、cancelled统计可读时kill，并逐字核对保留的pending；非写入中途、断电、Gateway或ACP验收。
- [session-native-cost-projection-probe.mjs](session-native-cost-projection-probe.mjs)：双 turn 对照 summary、冷重放、checkpoint/tail、hydrate、web-history 与有/无 projection 的 session snapshot；沿用 A-USAGE-001。
- [m11-opaque-probe.mjs](m11-opaque-probe.mjs)：按实际执行顺序 `requestBuilt -> host.prepare -> requestRouted` 记录三层 opaque 来源映射。
- [m11-source-provenance-matrix.mjs](m11-source-provenance-matrix.mjs)：覆盖无变换、替换、注入、删除、重排和 host/plugin opaque 的 provider/canonical/receipt/source 矩阵。`--real-provider` 改为六次真实Qwen请求，核对raw request/response、标准usage和逐格独立进程queryRuntimeTrace冷读；仍是审计端口fixture，不是完整Gateway/sidecar或ModelInvoker结算恢复。
- [m11-correlation-mode-probe.mjs](m11-correlation-mode-probe.mjs)：验证 correlation trace 投影会隐藏 canonical body，保留 provider receipt 与 opaque stage，但不可重建。
- [m11-direct-trace-probe.mjs](m11-direct-trace-probe.mjs)：直接读取 snapshot JSONL、transformed/canonical/provider 记录和 invocation receipt，验证 mapping/identity 字段存在但 body 不一致时 TraceStore 仍报告可重建。
- [m11-normalize-source-map-probe.mjs](m11-normalize-source-map-probe.mjs)：验证 normalize-assistant 的合并、空 assistant 的合并归属和 tool-call 边界仍保留正确的输入 index mapping。
- [acp-wiring-probe.mjs](acp-wiring-probe.mjs)：ACP adapter、stdio 入口和依赖清点的只读 probe。
- [acp-stdio-interoperability-probe.mjs](acp-stdio-interoperability-probe.mjs)：把标准 ACP `initialize` JSON-RPC 单行送入现有 stdio server，记录其 Module Protocol 错误响应。
- [acp-stdio-method-matrix-probe.mjs](acp-stdio-method-matrix-probe.mjs)：把标准 ACP 生命周期方法矩阵送入现有 stdio server，确认各方法均返回 `INVALID_KIND` 且没有 JSON-RPC 响应。
- [acp-permission-direction-probe.mjs](acp-permission-direction-probe.mjs)：将契约中的 agent→client `session/request_permission` 反向送入现有 stdio 入口，记录其方向限制和 `INVALID_KIND`；不把它当作真实权限事件往返。
- [m17-ordinary-error-wire-probe.mjs](m17-ordinary-error-wire-probe.mjs)：在连接保持打开时让已 accepted 的 sidecar execution 抛普通 Error，记录最终 wire event 与 unknown 缺失。
- [m17-close-error-visibility-probe.mjs](m17-close-error-visibility-probe.mjs)：记录 host model port 的 prepare/stream_next/close_stream 序列，验证 close 失败被隐藏且 iterator 仍正常完成。
- [tcp-module-close-serialization-probe.mjs](tcp-module-close-serialization-probe.mjs)：默认模式验证真实 TCP 串行 dispatch；`--real-provider` 核对 Qwen wire close/settlement/durable terminal，`--stdio` 切换生产 stdio factory，`--cleanup-error` 记录排空后受控失败的原始 response 与 return 吞错；`--real-provider --settlement-identity` 核对 wire settle 身份；`--real-provider --expired-execute-deadline` 验证过期execute门禁；`--real-provider --running-deadline` 暂停真实首text至到期，核对signal、close、typed unknown及pending；追加 `--host-deadline-signal` 在同一绝对期限取消宿主signal，分别记录fetch signal、响应体cancel与已读字节；再加 `--pending-restart-reader` 以独立进程读取取消后的pending并核对新sink构造行为。
- [m17-replay-after-serve-probe.mjs](m17-replay-after-serve-probe.mjs)：执行正常终态后关闭 stdio，验证连接清理、delivery chain 保留和进程内终态 replay retention 的分离状态。
- [m17-terminal-cleanup-matrix-probe.mjs](m17-terminal-cleanup-matrix-probe.mjs)：分别注入 completed、普通 failed 和 typed `result_unknown` 终态，比较 serve 返回后的连接、delivery chain 与 replay 状态。
- [m17-observation-replay-after-serve-probe.mjs](m17-observation-replay-after-serve-probe.mjs)：启用 runtime observation 后验证 serve 返回时 observation replay 仍保留 ended stream，并与 business replay、delivery chain 分开记录。
- [m17-ack-ttl-cleanup-probe.mjs](m17-ack-ttl-cleanup-probe.mjs)：验证 ACK 已裁剪 business replay、TTL 已使 replay 返回 `CURSOR_EXPIRED` 后，server 的 delivery chain 仍然保留。
- [m17-pending-call-disconnect-probe.mjs](m17-pending-call-disconnect-probe.mjs)：断开 pending `module_call` 后验证首个 `serve()` 不返回且 pending 保留，随后同进程 resume 回放原请求并释放执行。
- [real-gateway-permission-restart-probe.mjs](real-gateway-permission-restart-probe.mjs)：真实 Qwen3.5-27B Gateway permission 请求后重启进程，验证 accepted run 的 `interrupted` 标记、permission event 保留但 pending request/binding 不可重连；`--receipt-identity` 核对跨进程原始收据、旧decision、工具副作用和透明转发POST/body对应关系；追加 `--title-owner=observe|suppress` 透传原生标题模型调用或用无模型替代provider核对额外POST的归属。
- [real-provider-retry-receipt-probe.mjs](real-provider-retry-receipt-probe.mjs)：第一条响应受控为不完整 SSE、第二条请求真实转发至 Qwen3.5-27B，验证两次独立 invocation receipt 的 retry/settlement 字段。
- [real-provider-restart-dedup-probe.mjs](real-provider-restart-dedup-probe.mjs)：默认/并发模式以固定 `requestLogId` 审计去重；`--kill-before-append` / `--kill-after-append` 独立模式保留生产 UUID，实际终止真实调用子进程后冷读 pending/receipt，核对 append 前后边界。
- [real-gateway-abort-probe.mjs](real-gateway-abort-probe.mjs)：真实 Qwen Gateway 跨 WebSocket `abort_turn`，验证 durable `aborted_streaming` 终态与 invocation receipt 缺口。
- [real-gateway-retry-usage-probe.mjs](real-gateway-retry-usage-probe.mjs)：真实Qwen受控内部continuation经Router/stdio sidecar/Session/Gateway，逐笔wire与raw receipt、settlement及独立冷重放对照；首交付移除结束标记，保留真实usage。`--sink-only` 仅撤去Gateway storage env，检查显式sink被缺workspace身份静默跳过，默认配置提供stage/append/receipt正向对照。`--abort-retry` 暂缓第二笔已完成的上游响应，公开取消后核对首笔已报告usage、pending/terminal receipts及原始sidecar final；与sink-only互斥。再加 `--reopen-after-abort` 以独立Gateway重读旧run、运行同session下一turn并对照冷重放；独立reader同时恢复生产operation ledger。`--public-stats` 用临时PILOT_HOME隔离原生统计，对照公开usage/model统计、host结算和run，再独立Gateway冷读；可单独运行或配`--abort-retry`，与reopen-after-abort等其他模式互斥。`--no-usage` 使用正常完成/默认storage，省略include_usage以核对真实缺usage和估算账；与abort/sink-only互斥。

同probe独立模式 `--kill-retry`：在第二上游完成的交付gate处SIGKILL自有sidecar，记录真实进程退出、公开Gateway结果、独立operation ledger及Gateway dispose后raw receipt/pending；只读当前factory connection的child引用，不扫描或终止其他进程。

再加 `--reopen-after-kill`：正常关闭原Gateway后在独立进程重读旧run、重复同run提交和提交不同内容，核对幂等重放/conflict、不新增provider请求及存储不变；要求kill模式。
- [real-provider-accounting-restart-probe.mjs](real-provider-accounting-restart-probe.mjs)：真实 Qwen `complete()` usage 与跨进程 invocation reader 对照，验证 durable receipt 缺 usage/cost/settlement。
- [real-provider-stream-abort-accounting-probe.mjs](real-provider-stream-abort-accounting-probe.mjs)：真实 Qwen signal-abort receipt 对照；`--consumer-return` 记录无 abort 的提前关闭、reader cancel、pending 与 terminal receipt 缺口。
- [real-provider-crash-window-probe.mjs](real-provider-crash-window-probe.mjs)：真实 Qwen 完成后在 invocation `append()` 窗口受控 `SIGKILL`，比较 `.pending` 与 JSONL，并验证新 sink 构造不做恢复扫描。
- [real-provider-wire-usage-probe.mjs](real-provider-wire-usage-probe.mjs)：默认对照真实Qwen stream/complete usage与receipt；`--include-usage` 启用真实SSE usage并联验标准事件、raw receipt和新进程读取；`--empty-tools` 对照空tools/省略字段的400/200与四条收据。
- [real-media-reference-wire-probe.mjs](real-media-reference-wire-probe.mjs)：固定红色PNG/base64文件经生产request assembly/媒体物化及直接ModelRuntime，真实Chat Completions/Responses各一请求；检查图片data URL/detail、源输入不变、raw receipt/标准usage及独立冷receipt。显式配置image能力，不运行Router/完整Gateway/SDK/ACP或费用恢复；Responses文本截断不计任务成功。
- [real-gateway-inline-image-probe.mjs](real-gateway-inline-image-probe.mjs)：固定红色PNG以公开WS inline附件提交真实Gateway/默认stdio/Router turn，对照实际图片payload/raw receipt/run/公开stats与独立冷transcript/operation ledger。无上传生命周期/SDK Query/ACP或旧模型结算恢复，不把历史镜像出现数当调用数。
- [real-router-settlement-receipt-probe.mjs](real-router-settlement-receipt-probe.mjs)：真实Qwen内存账/receipt对照；`--include-usage` 联验真实SSE usage、标准事件与provider来源settlement；追加 `--settlement-restart` 在独立进程用新生产Router/port只查旧账并核对原收据/raw usage不变、无新发送；`--settlement-concurrency` 检查查询隔离，`--repeat-invocation` / `--dispatcher-reentry` 检查重执行缺账，`--settlement-identity` 核对host/dispatcher接受不匹配invocationId的边界。
- [real-router-internal-retry-settlement-probe.mjs](real-router-internal-retry-settlement-probe.mjs)：默认第一响应为固定不完整SSE、第二次真实Qwen；`--reported-usage-retry` 两次均真实Qwen并保留usage，仅首响应受控移除结束标记；独立模式 `--nonstream-request-retry` 在两次真实complete调用间受控扣住首响应并抛fetch failed，核对两条收据、单attempt账及首用量仅wrapper可见的边界。
- [real-router-settlement-durability-barrier-probe.mjs](real-router-settlement-durability-barrier-probe.mjs)：默认阻塞 append 检查 settlement 屏障；`--stage-error`/`--pre-abort` 验证发送门禁及 fetch=0 仍有非零估算账；`--loop-stage-error`/`--loop-pre-abort` 对照 Loop 内部 settlement、hook payload 与空 turn usage，前者可加 `--hook-cost-limit`/`--hook-cost-limit-usd=0.00001` 检查生产 HookRuntime 下受控阈值策略；`--append-error` 检查真实追加诊断与 pending/内存账差异。
- [real-router-stream-abort-settlement-probe.mjs](real-router-stream-abort-settlement-probe.mjs)：真实 Qwen Router signal-abort；`--consumer-return` 对照提前关闭的 cancelled 内存 settlement 与缺失 durable terminal。
- [real-qwen-budget-accounting-probe.mjs](real-qwen-budget-accounting-probe.mjs)：同一真实 Qwen 请求对照 `complete()` provider usage 与 `TokenAccountingRuntime.evaluateRequestBudget()` 的 local/calibrated source，并记录是否发出 provider token-count 请求。
- [ws-permission-reconnect-probe.mjs](ws-permission-reconnect-probe.mjs)：真实 Gateway permission 重连与单次工具效果；`--sdk-observation` 验证公开 SDK 的显式游标恢复、终态和 scoped result 边界；追加 `--include-usage` 透明联验真实wire、显式raw sink、durable run和独立冷重放，抑制标题/suggestion。`--pending-cold-reader` 配`--sdk-control-after-disconnect --sdk-observation --include-usage`，在原宿主仍等待时启动独立Gateway只读同run/游标、列pending并尝试原requestId决策，再检查原宿主与文件未变；与timeout-after-disconnect互斥，不是宿主crash/重启恢复。旧 fixture failure 已撤回。

本轮 pending-call 复验补充 M17/X12 负向边界：断连后 `serveReturnedBeforeResume=false`、`pendingCallsAfterDisconnect=1`，只有同进程 resume 回放并回复后才完成；ACK/TTL 过期仍不删除 delivery chain。该证据不改变 24 项 open、active、未验收、未通过状态。

续审重点已完成一次边界复验，但未形成验收：M17 unknown fail-closed、delayed close 与 delivery-chain cleanup 仍有反例；M11 plugin opaque replacement 已形成独立反例，完整 context/source/plugin 到 provider receipt 的映射、ACP 接线及跨重启仍缺证据。SDK/Gateway 模型调用链已补读：submit/abort/close/observer-return、WS close、终态 fallback 和 completion fence 均已核对；项目 scope、durable gap、live/durable 终态分类沿用 E-05/E-06/E-12，不在 C 重复登记。`context-source-projection` 与 host preparation/materialize focused checks 仅提供 partial evidence，materialize cancellation 仍输出 `hasAbortSignal=false`；M13 budget cancellation 同样失败。M17 reconnect/resume/process-restart 子集 33/33 通过，新增正向控制为基础 sidecar 20/20 与 TCP 13/13 通过，但 `D-sidecar-unknown-failures` 仍 8/8 失败，close failure 仍被吞，终态 delivery-chain probe 仍保留 3 条。M12 raw registry 与生产 bundle 的 direct replace/dispose 交错仍复现 retired generation 漏等待；ProjectRuntimeRegistry 整代 invalidate 路径已有 26/26 focused evidence，但不替代 raw registry 关闭条件。辅助模型调用审计/计账、public host 模型端口缺账与 retry usage 对 calibration 的影响已各有独立复现，见 issues.md/evidence.md。真实 Qwen provider/Gateway 已有局部单 turn、permission、取消和跨进程 receipt 证据；新增 crash-window probe 进一步显示 provider 已完成而 invocation terminal 尚未落盘时，`.pending` 不会由新 sink 自动恢复。完整 provider/SDK/Gateway/ACP 链、跨重启 durable settlement、nsjail 与部署验收仍缺失。覆盖在对应文件发生后续变化时失效，须重新读取和复验。

2026-10-18 owner 行段复核已补入 `coverage.md`/`evidence.md`：TraceStore 仅校验 canonical Context refs，不比较 transformed message 内容；sidecar server 的 `serve()`/detach 只清理连接，不删除 `streamDeliveryChains`；TurnRunner 只把 typed unknown 或 `RESULT_UNKNOWN` 保留为未知终态；ACP 仍只有目标契约，package bin 没有 ACP stdio server。当前复验重新得到 M11 opaque `complete/reconstructable=true`、delivery chains `3` 条、D unknown `8/8` 失败、ACP `runtimeAdapter=false`/`stdioEntrypoint=false`/`dependency=false`。这些是 deterministic/source-TS 证据，不能替代真实 provider、标准 ACP client/stdin-stdout、跨重启生产账或部署验收。

跨组门禁摘要：B 的真实 vLLM 单 turn、Gateway 重启续接和显式 TCP resume 只补充 X04/M11/M12 的局部行为，B 自身明确不能覆盖 opaque provenance、materialize cancellation、generation/old operation、sidecar crash/restart、late result/compensation、provider/receipt 同 sink 联验、ACP、nsjail 或部署，也不能作为 C/D 联合签认。A-USAGE-001（`nativeCost` 在 summary/checkpoint projection 中丢失）继续阻塞 M13.c2/X05。D 的 accepted EOF 可同时留下 operation `result_unknown` 与 Host error receipt，显式 unknown event 才保留 typed unknown；E-01/E-06/E-12/E-14 分别提供 unknown 终态、durable gap、live/durable 终态分歧和 resource disposer 短路边界，均不能替代 C 的 M17 owner 验收。24 项 C 问题全部保持 open，整体仍 active、未验收、未通过。

当前 checkout 复验（`44440c9fd`，2026-10-18）再次得到 M11 六态 transformed `complete/reconstructable=true`、三层 opaque 来源链只保留 initial ref、M17 close `resolved`/terminal re-entry `sends=2`/delivery chains `3`、D unknown `0/8`；ACP 清点仍无 runtime adapter、stdio entrypoint 或 dependency。

同一检查点的正向控制为 sidecar typed/terminal/deadline `20/20`、TCP reconnect/restart/deadline/late-host `13/13`；这些只证明显式 typed/期限路径，不能关闭普通 Error unknown、close 确认或 delivery cleanup 反例。

ACP 仍未达到直接验收条件：缺少标准 stdin/stdout JSON-RPC client 互操作、Gateway 映射、错误/取消/unknown 路径和 MCP 隔离/排空证据；当前只有目标契约与负向接线清点。

当前 checkout 的全量 `model-boundary-probes.mjs` 已 exit=0；其中仍保留 materialize/budget/judge/deadline/auxiliary/retry/public-host/dedup/delivery/compaction 失败值和 stdio/tcp retry 缺账，脚本成功只表示各 probe 按既定断言复现当前行为，不表示模型侧门禁通过。

以下至文末为历史检查点，保留原始报告措辞，不能作为当前验收结论。其中反复出现的allow `undefined.map`/`gateway_submit_failed`归因已撤回：当时fixture缺content数组，合法allow/deny/timeout均已完成；原始失败只能证明非法fixture路径。未请求include_usage时的空usage也不能推为provider无法报告用量。“标准方法全部INVALID_KIND”仅是向Module Protocol入口发送给定报文的结果，cancel/update的方向与报文限制见顶部ACP复核。历史24项计数以顶部28项为准。

2026-10-18 又在当前 checkout 重跑真实 vLLM Qwen3.5-27B 单 turn：HTTP `200`、routed replacement body 和独立 reader 均已记录，但 TraceStore 仍错误报告 `complete/reconstructable=true`；9 个 SSE frame 完整结束且 `finish_reason=stop`，仍无 usage frame；非流式 `complete()` 则返回 result/raw usage `21/7/28`，但同一 receipt 仍没有 usage/cost 字段；stream retry 的第二个真实 attempt 也成功但两条 receipt 都没有 usage/cost。此前一条真实 WebSocket permission 装配曾完成 allow 与第二次模型请求；本轮新增的 stdio-sidecar permission matrix 在同一真实 provider 下稳定复现 allow 后 `gateway_submit_failed`，而 deny/timeout 完成第二次模型请求，详见末尾矩阵记录。两种装配的结果不能合并为统一 allow 通过，所有 receipts 仍没有 usage/cost，因此直接加强 M11/X04 与 M13/X05 的失败证据。Gateway permission local/deterministic round-trip 为 `4/4 pass`，不等于真实 provider、标准 ACP permission event 或部署验收；ACP 标准方法仍全部 `INVALID_KIND`，restart-dedup 仍输出两条相同 `requestLogId`。`appctl` 不存在，kubectl 无 context 且默认 API 不可达，部署门禁继续缺失。24 项问题仍全部 open，C 组保持 active、未验收、未通过。

历史更正：`ws-permission-reconnect-probe.mjs` 旧版“后台failed、没有第二次模型请求”结论已撤回；当时工具返回值不合法且modelRequests数组未填充，不能归因产品。合法fixture已证实同进程rebind后工具1次、两次模型请求及completed；新增include_usage联验见顶部。原submit socket流仍结束，后续结果由显式run查询/SDK游标取得，不称自动stream reattachment；跨进程permission、ACP及持久结算仍未验收，原始失败历史保留在evidence。

最近一次该 probe 的业务输出与上述结论一致；清理阶段长期不收敛，最终以 exit `130` 中断。该运行限制已在 `evidence.md` 记录，不把业务负向结果计作正常 probe 通过。

本轮又运行 `real-provider-accounting-restart-probe.mjs`：独立子进程真实 `complete()` 返回 usage `22/7/29`，进程结束后新 reader 能读到唯一 invocation receipt，但 receipt 没有 usage、nativeCost、costUsd 或 settlement identity。该跨进程真实 provider 证据直接加强 M13/X05 durable accounting 失败结论；stream retry、取消、数据库后端和部署门禁仍未闭合。

随后运行 `real-provider-stream-abort-accounting-probe.mjs`：真实 Qwen 流式请求在 `text_delta` 后取消，最近一次唯一 receipt 为 `attempt=1/outcome=aborted/responseComplete=false/responseBytes=465`（历史复跑也曾为 `685`），无 usage、native cost 或 costUsd；generator 抛 `AbortError`，没有第二 attempt。该证据补足真实取消终态，但不证明远端计算停止或 Gateway/sidecar 取消恢复，C 组仍 active、未验收、未通过。

新增 `real-gateway-abort-probe.mjs`：真实 Qwen3.5-27B Gateway 由一个 WebSocket 提交 turn，在首个 `assistant_text_delta` 后由第二个已认证 WebSocket 调用 `abort_turn`。submit wire 收到 `turn_completed(finishReason=aborted_streaming)`；`run_get` 为 `state=aborted`，`run_events` 的最后一项为同一 `turn_completed`，没有迟到模型或工具事件。该 Gateway 级取消在真实 provider 已产生响应字节后仍能完成 durable terminal correlation，但本次调用没有写出 invocation JSONL receipt，因而 provider attempt 的取消/usage/cost 没有进入 M13 权威账；不证明远端计算停止。该结果补足 Gateway/跨连接取消证据，不能关闭既有 M13/X05 缺账、M17 unknown/cleanup 或部署门禁。

新增 `real-gateway-permission-matrix-probe.mjs` 并独立重跑两次：allow、deny、timeout 均收到真实 `permission_request`。allow 的 permission decision 让工具执行 1 次并写出 1 条 receipt，但随后稳定以 `gateway_submit_failed`/`Cannot read properties of undefined (reading 'map')` 结束，未产生第二次模型请求；deny 和 timeout 均阻止工具、产生第二次真实模型请求并完成 `turn_completed`，各写出 2 条 receipt。三种模式所有 receipt 都没有 usage、native cost 或 costUsd。该矩阵证明真实 Gateway 权限分支与副作用差异，同时暴露 allow 后续链路失败和统一 durable accounting 缺口；不构成权限或 M13/X05 通过。

本轮新增 `real-gateway-permission-restart-probe.mjs`：真实 permission 请求后的 Gateway 进程被替换。首进程在 `permission_request` 后退出，替换进程将同一 run 标记为 `interrupted`，保留已有 `permission_request` event，但 `reconnect(previousBinding)` 返回 `stale_binding` 且 `listPermissions` 为空。最近一次正常 exit=0 的运行使用 `permissionRequestId=65a12876-5635-468a-a22a-3444a20e01a3`，再次重现该边界。该负向证据表明 permission coordinator/binding 状态只在进程内存中，accepted run 的 pending permission 不能跨进程重放；它加强 X12/M17 的重启恢复缺口，但不另增 issue，也不构成跨进程恢复通过。

本轮又复跑真实 provider wire usage 与 append crash-window：stream 收到 `message_end` 但无 usage event，非流式 `complete()` 返回 `21/6/27` 而两条 invocation receipt 均无 usage/cost；另一受控 `SIGKILL` 位于真实 provider 完成与 append resolve 之间，新 sink 仍看到零 JSONL 终态和一个未恢复的 `.pending`。这进一步加强 M12/M13/X05 durable accounting 失败结论，不改变 24 项 open、active、未验收、未通过状态。

本轮继续复跑真实 retry/restart/Gateway 边界：固定 replay `requestLogId` 的两个独立 Qwen 子进程仍追加两条成功终态；受控不完整 SSE 后的第二个真实 attempt 仍写出 distinct receipt 但两条均无 usage/cost；Gateway 首个 delta 后 abort 仍得到 `aborted_streaming/state=aborted` 但 `receiptCount=0`；permission 请求后的 Gateway 进程替换仍得到 `interrupted/stale_binding` 且无可重放 permission。该 checkpoint 只增加失败证据密度，不改变 24 项状态。

本轮又对照直接 provider cancel 与 Router cancel：两条路径均在首个 delta 后收到 `AbortError` 并写出 `aborted` receipt；Router 同时返回一条 `cancelled` estimated settlement。当前 Router receipt count 为 1（此前一次曾为 0），已有 receipt 均无 usage/nativeCost/costUsd。两次观察不同的原因尚未通过 instrumentation 确认，不能归因为时序，也不能继续声明稳定缺失 receipt；M12/M13/X05 保持未通过。

当前 checkout 全量 `model-boundary-probes.mjs` 再次 exit=0，但输出仍包含 materialize/budget/judge cancellation 丢 signal、expired deadline 仍 sends=1、auxiliary `sends=3/staged=2/settlements=2`、title/suggestion `hasInvocation=false`、public-host `accountingOwner=none`、restart dedup `lines=2` 和 delivery chains `3`。该脚本不运行独立的 opaque/six-state matrix；opaque 结论来自上述独立 probe 的历史运行。同次真实 Router settlement 复验仍为内存 estimated usage `10/6/16`、cost `0.000014`，对应 JSONL receipt 无 usage/cost/settlement。该 checkpoint 只重新确认失败边界，不改变 24 项 open、active、未验收、未通过状态。

本轮门禁矩阵复跑再次确认：真实 Router retry 下 `fetchCalls=2` 但 settlement 只有 `attemptCount=1`、estimated `10/7/17`，底层两个 receipt 均无 usage/cost；append gate 未释放时 settlement 已返回而 JSONL 为空；真实 Gateway allow 为 `gateway_submit_failed/failed/error/usage=null`，deny/timeout 为第二次模型请求完成但 `usage={}` 且 receipts 无计账；ACP lifecycle 五方法均 `INVALID_KIND`；`appctl` 缺失、Kubernetes current-context 未设置且 API refused。该 checkpoint 只加强失败证据，不改变 24 项状态。

本轮进一步复跑 Gateway abort、跨进程 Qwen accounting、ACP permission direction 与部署门禁：Gateway 已产生 `assistant_text_delta` 后 durable run 仍为 `aborted/aborted_streaming/usage={}`，但 `receiptCount=0`；独立 Qwen `complete()` 返回 `22/7/29` 而重启 reader 的 receipt 仍无任何 usage/cost/settlement；反向发送 ACP `session/request_permission` 仍得 `INVALID_KIND` 且无 JSON-RPC response；`appctl`/Kubernetes 控制面仍不可用。该 checkpoint 继续保持 24 项 open、active、未验收、未通过。

本次续证重新运行 ACP wiring/initialize/lifecycle/permission、部署只读门禁、真实 Qwen 跨进程 accounting reader 和真实 Gateway permission matrix：ACP 仍为 `INVALID_KIND`、`jsonRpcAccepted=false`，`appctl` 缺失且 Kubernetes 默认 API refused，Qwen result usage `22/7/29` 对应 receipt 仍无 usage/cost/settlement，allow 仍为 `gateway_submit_failed`，deny/timeout 仍完成第二次模型请求但 `run.result.usage={}`。这些是当前环境的重复负向证据，不改变 24 项 open、active、未验收、未通过状态。
