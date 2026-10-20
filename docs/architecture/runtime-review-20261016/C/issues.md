# C 组问题与责任边


<a id="clause-links"></a>

## 当前问题条款关联（2026-10-19）

28个原P标题和各段原始证据、owner及关闭条件全部保留open；下表P01–P28只按原标题顺序作本地定位，不创建另一套全局ID。U/R/I/X等来源及代码行见[当前四态矩阵](coverage.md#current-conformance)；每个标题下补入相同关联。差距登记完成无需等待整改，不能据本表宣布产品通过。

迁移补证：权限turn control53761/c645f2真实7088与冷统计完整；overlap44903/8ef92c真实7076已append后被旧迁移write覆盖、冷仅synthetic8，原活跃Gateway业务/公开统计/raw完整不变。补M13.b.2/X05/UNI06持久迁移差距，非retry因果，不新增第29项。[归档及限制](evidence.md#2026-10-19-gateway-权限-turn-与迟到统计迁移写)保留运行标识及清理结果，临时原数据已清理，不能伪称现存完整原始文件。

| 本地定位／原题简名 | 违反或待裁条款 | 当前判断 | 双方责任 | 修后复验条件 |
| --- | --- | --- | --- | --- |
| P01 sink/snapshot身份 | M12.b.1/c.2、X04/05；U身份装配/UNI04，R身份 | 不满足 | C M12／E Gateway装配 | 显式sink的scope与snapshot独立或明确拒绝，真实两配置复验 |
| P02 取消空usage | M13.c.1/c.2、X05；R§5，U投影/UNI03/06 | 不满足 | B Loop／C聚合、E M17、A结果 | 已报告usage保留于取消终态/live/run/冷读，缺usage单列 |
| P03 retry单账 | M12.b.2、M13.b.1/b.2、X05；U方法/UNI01/05 | 不满足 | C发送／C账，B Loop额度 | 每次发送独立attempt、usage/费用来源及唯一settlement；持久旁证分因果 |
| P04 未发送估算费用 | M13.b.1、X05；U提交/身份、I预算与账 | 不满足 | C Router／C兼容wrapper、B费用hook | 未发送不虚构provider消耗，估算与未知发送阶段显式区分 |
| P05 opaque可重建 | M12.a.2、X04；R§2/4，U请求重建/UNI02/06 | 不满足 | B M11／C provider、E TraceStore | 来源不足返回gap，不用Context refs替代内容变换映射 |
| P06 Google提前关闭 | M12.c.1、X12；U生命周期/UNI07 | 不满足 | C Google provider／E关闭root | 提前return调用SDK清理并确认drain；真实SDK另补证 |
| P07 缺审计终态 | M12.c.2、X05；R§5，U提交/生命周期 | 不满足 | C streamModel／C invocation sink、E关闭 | 每个已stage发送在关闭后有明确terminal/诊断与持久profile边界 |
| P08 sink重启去重 | M12.c.2、M13.b.2、X05；U持久重放/UNI03/05 | 不满足 | C sink／C调用账、E恢复 | 同requestLogId跨进程终态幂等，pending恢复/冲突规则明确 |
| P09 未启动lease | M12.c.1；U生命周期/UNI07 | 不满足 | C Registry／E借用scope | 尚未next的stream也能释放lease，重复close/dispose等同排空 |
| P10 Anthropic初始usage | M13.b.1、X05；I各attempt usage，U投影 | 不满足 | C Anthropic parser／C账与assembler | start输入/cache与delta最终output各一次，取消/缺字段分开 |
| P11 retired drain | M12.c.1、M12.a.1；U替换/UNI04/07 | 不满足 | C Registry／E ProjectModelRuntimeBundle | replace/unregister旧代全收集，shutdown等待并传播清理失败 |
| P12 close失败吞掉 | M12.c.1、X12；R§5/6，U方法/生命周期 | 不满足 | C host/dispatcher／E M17 | throw/ok:false/延迟和重复close保留确认，真实stdio/TCP两端复验 |
| P13 prepared热换 | M12.a.1、X04；R快照，U已绑定provider/生效 | 不满足 | C adapter/Registry／B M11、E绑定 | prepare固定旧代或明确拒绝；真实wire与原prepared一致 |
| P14 judge旁路 | M12.b.1/c.2、M13.b.1、X05；UNI01/05 | 不满足 | C Router judge／C调用账、E注入 | judge同样有身份、收据、usage/settlement，不改变路由决定owner |
| P15 终态pull重发 | M12.c.1、M13.b.2、X12；U重入/UNI03/05 | 不满足 | C dispatcher／E M17 | 已结束preparation再次pull不新发送，settle返回原账或明确冲突 |
| P16 prepare丢signal | M12.b.1、X04；U方法取消/生命周期 | 不满足 | C prepare adapter／B Loop、E execution | turn signal传至judge，已启动项退出/unknown明确 |
| P17 operationDeadline | M12.b.1、X12；U原deadline/方法，R身份 | 不满足 | C模型端／E transport、B调用者 | 期限不重算并贯穿每个attempt；顶层execute正向不得代替模型端 |
| P18 materialize signal | M12.a.2、X04；U方法取消/输入边界 | 不满足 | C host materialize／B请求、E dispatcher | 异步端口接收owner signal并复查；默认同步无I/O边界保留 |
| P19 budget signal | M13.a.2；U方法取消/预算 | 不满足 | C budget Port／E dispatcher、B消费者 | 方法级signal和execution signal分别到count层，错误/回退来源明确 |
| P20 auxiliary旁路 | M12.c.2、M13.b.1/b.2、X05；UNI01/04 | 不满足 | C host services／B compaction、D工具、E装配 | 所有auxiliary入口按call/attempt审计结算；Router stats不冒充端口账 |
| P21 calibration粒度 | M13.a.1；U身份/方法，X05事实粒度 | 不满足 | B calibration policy／C TokenAccountingRuntime | 按单实际输入校准，跨retry不累加为baseline；预算影响单独核验 |
| P22 unknown降级 | X12、M12.c.2；R§5/6，U未知结果/投影 | 不满足 | E M17／A TurnRunner、C原owner，D效果 | typed unknown贯穿host/公开结果，原operation核对且不盲重试 |
| P23 M18旁路 | M12.c.2、M13.b.1/b.2、X05；UNI01/04 | 不满足 | A M18／C ModelRuntime、E装配 | title/suggestion各有调用身份/账/审计；候选仍非业务必需提交 |
| P24 EdgeClaw旁路/取消 | M12.b.1/c.2、M13.b.1、X05；U Memory/取消/UNI01 | 不满足 | B Context／C memory模型、E provider scope | 直发请求进入统一调用边，signal/后台工作/close范围明确；capture建议性不变 |
| P25 public host旁路 | M12.c.2、M13.b.1/b.2、X05；UNI01/04 | 不满足 | E public host/Gateway／C ModelRuntime | 公开HTTP/stream主成功、拒绝、断连均有声明的调用账/审计与关闭 |
| P26 delivery-chain保留 | X12模型交接；U本地状态/生命周期/UNI07 | 不满足 | E M17 server／C模型stream消费者 | terminal、ACK/TTL和detach后delivery-chain回收/保留规则统一，不称无限泄漏 |
| P27 compaction迟到候选 | M12.a.2/c.2、X04；U异步revision/取消，R Context候选 | 不满足 | B M08/context compaction／C summary调用、E RPC | summary返回复查signal/revision；候选/实际commit分开，Loop已抑制场景保留 |
| P28 empty tools兼容 | M12.a.2当前Qwen/vLLM profile；普适规范解释证据不足 | 不满足（当前服务兼容）；证据不足（普适规范解释） | C OpenAI request／B request policy、服务profile owner | 声明empty tools策略并重验stream/complete四格；不直接宣称所有OpenAI端点违例 |

**未裁定观察单独处置：** retry owner文字冲突、settlement invocation身份、scope/home回退、role/disabled预算、Responses completed/incomplete与流/终快照tool ID差异均保留**证据不足**，由合同维护者与表中两端明确适用版本/profile及预期后复验。原始差异和当前服务失败不删除，不把未裁定解释写成普适违例。A-USAGE-001/B-X04-001/B-X08-001及E/D原问题按原ID引用，C不关闭相邻台账。

迁移公开影响30850/071f5c补M13.b.2/X05不新增P：真实31tokens已append被覆盖后，新Gateway33921查询该session的usage回退project/8synthetic/requests缺省，session modelUsage为project/[]；project统计仅seed8。control23298新Gateway32845完整session31、项目39。不是已确认session零消耗，scope明示project，不推跨租户或新的scope根因；沿用既有missing-session回退政策待裁定。raw/原prepared settle保持，非全部账丢失、Gateway发起turn/ACP或冷settlement恢复。28项open、未完成/未通过/未验收、goal active保持。详见[evidence](evidence.md#2026-10-19-迁移覆盖后的-gateway-公开统计与-session-回退)。

迁移反例扩至真实原生Router统计，不新增P-heading：overlap67000/b554d9一真实Qwen HTTP200/31tokens在raw/标准usage/原结算及已append journal一致，迟到旧迁移write覆盖后独立cold仅synthetic seed8，真实attempt消失；原settlement/raw/live统计不变，不能称所有账丢失。control37420完整cold39=真实31+synthetic8。受控pause/默认无retention，不是自然并发/Gateway或ACP可达性；费用.000023500000000000002 built_in_estimate非实付。首两control为probe序列化比较错误，保留；沿用M13.b.2/X05持久确认失败、28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-19-真实-router-统计在迁移交错中被覆盖)。

统计迁移25513/6fdfd9补现有M13.b.2/X05持久确认缺口，不新增P-heading：两生产collector均进入迁移后，第二进程迁移/备份/observe返回并确认disk19 synthetic tokens，先暂停的进程随后用旧8tokens覆盖journal，独立cold仅8。顺序对照19完整；完整write后/backup前SIGKILL冷8是局部正向，非写中断/断电或旧ModelInvoker费用恢复。旧JSON/backup原文保持，追加记录不在旧源。无真实provider/Gateway可达性证据，本格未配置retention，不归因retention lock。28项open、未完成/未通过/未验收、goal active保持。详见[evidence](evidence.md#2026-10-19-统计迁移并发覆盖与写后备份前退出)。

图片正常重开55856/b41ce0局部正向：原Gateway正常dispose后独立新Gateway20845真实WS读同run/7events/公开统计4171，同图重放/换图conflict，fetch/title/stage/append0、transcript/stats/raw不变。不是整宿主crash、owner reconciliation或旧ModelInvoker账恢复，不关闭取消空usage/unknown/retention及持久费用缺口，不新增编号；28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-19-图片-completed-run-的独立-gateway-正常重开)。

正常图片防重54126/b8ae68局部正向：同图/键顺序变化各重放8durable事件，content换蓝图conflict；新增POST/receipt0，旧run/events/统计及原transcript/raw不变，首turn4172tokens冷账一致。首83788是PNG大小误预期probe错误，保留，不新增产品编号。正常completed防重不能修复unknown/取消或旧ModelInvoker结算缺口；28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-19-已完成图片-run-的同图重放与换图冲突)。

Gateway inline图片93034/76ee88局部正向：唯一POST/PNG payload/完整raw receipt、run/原生stats/公开查询及独立19entries冷result/replay/terminal ledger均4171tokens，回答Red；费用仅估算。首29975漏读批量messages造成probe失败保留，四处镜像不是重复调用/图片持久丢失。补M12.a.2/X04正常图片链，不关闭opaque来源/热切换、取消/unknown/持久结算或ACP/部署问题；28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-19-gateway-inline-图片真实-turn-与冷业务汇总)。

真实图片reference补证22714/9d8086：固定PNG经生产canonical物化后在两协议真实发送，各一HTTP200/raw及标准usage106/166/独立冷receipt一致，源输入不变。Responses实际分析被64tokens截断，不记任务完成；首text-only配置缺收据读取错误已保留，本地unsupported_modality/fetch0/stage0对照属于正常配置门禁，不新增产品问题。补M12.a.2/X04局部媒体链，不能关闭opaque来源/热切换/取消/持久结算或ACP/部署门禁；28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-19-图片-reference-物化后的双协议真实请求)。

retention/clear相邻持久统计补证4808/dd907b：先释放锁再clear，独立cold0；持锁时clear返回文件空/本地0，释放compactor后旧seed12 synthetic tokens重新写回/cold可读。与旧append被rename覆盖同属锁fallback串行缺口，补M13.b.2/X05/UNI-07；无真实provider或公开Gateway/SDK调用证据，clear政策/可达性待裁定，不新增或关闭P-heading。28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-19-retention-压缩与-clear-的独立进程竞争)。

SDK主动取消补证53480/90e891：Query.abort成功后result先aborted，callback signal未abort；应用回调随后正常返回deny，SDK向关闭transport发送permission_decide，本地result改failed/transport_error，Gateway aborted终态未变。与旧unknown/回调抛错/外部abort投影因果分开，登记于既有SDK相邻边界，不新增C编号。真实3592tokens仍在raw/标准事件/stats/公开查询，业务result/replay/cancelled ledger为空，补已有取消用量P1。28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-19-sdk-权限回调等待中的主动取消终态漂移)。

Responses SDK/Router正常统计补证77792：deny回调1/送达true/tool0，7445tokens在SDK两查询/业务结果、Gateway及两条原生stats/独立冷读一致。费用.0039305仅内建估算；与disabled格7468独立，非旧账恢复或所有重试/取消正确。不新增/关闭P-heading，28项open，原持久确认/取消/unknown/settlement门禁保持，详见[evidence](evidence.md#2026-10-19-responses-sdk-启用-router-的逐笔统计对照)。

Responses SDK Query边界补证36272：真实deny回调一次/delivered true/tool0，7468tokens在SDK result/Gateway业务/冷transcript ledger一致；Query.usage project0与modelUsage空是本格disabled Router统计投影，SDK与Gateway一致，不能算provider零消耗或另定新缺陷。补已有M13.c/X05查询来源责任，不新增/关闭P-heading；取消/unknown/旧settlement与流快照ID政策仍待验，28项open，详见[evidence](evidence.md#2026-10-19-responses-sdk-query-权限拒绝与两类用量视图)。

2026-10-19迁移/UNI续证不新增或关闭P-heading：synthetic旧统计迁移四格54eec6 exit0，主/备用恢复16，已有journal8；空主候选被备份后阻止备用两笔迁移，历史原文仍在，登记候选优先级政策待裁定，不能由冷0判无用量或自动算新缺陷。四场景/UNI表更新为实际已有证据；D原生副作用后Host crash的incomplete与B默认prepared绑定反例仅作跨组归属，不替代C provider/账证据。28项open、未完成/未通过/未验收、goal active，详见[evidence](evidence.md#2026-10-19-统计迁移独立进程与四场景-uni-续审)。

恢复取消缺旧result边界72032/24ed30：原真实Gateway crash history无turn_result，完整副本接生产TurnRunner/writer/stdio，capabilities前abort时recover0，新增aborted空usage/turns0结果及turn_completed；副本冷operation仍incomplete。既有result commit的覆盖保护不能外推无旧结果窗口。原history/run/receipt/stats保持、新POST0；仅隔离副本生产组件组合，未证明默认Gateway自动重接可达，补原unknown条目、不新增P-heading，28项open。详见[evidence](evidence.md#2026-10-18-无旧-result-的-incomplete-恢复取消保存-aborted)。

恢复取消保存边界已收窄：93464/fe496f在原真实unknown transcript副本接生产TurnRunner/writer/stdio，capabilities前abort返回的aborted在host保存时被旧turnId:result payload conflict拒绝，旧error未被覆盖、无turn_completed。副本只新增turn_started；原ledger未知/原文件/receipt/pending不变/新POST0。补既有unknown条目，不将上一轮直接runner返回泛化成持久污染；缺旧result或不同commit身份仍未测，28项open。详见[evidence](evidence.md#2026-10-18-恢复取消经-turnrunner-被既有-result-commit-拒绝覆盖)。

恢复取消返回与原unknown分开：48758/b94a91同一真实持久unknown正常新握手拒绝重做，但在capabilities交付前host abort时recover0、直接返回同session/turn的aborted/usage{}/turns0，原ledger仍unknown，且无execute/模型/工具/写入。该直接runner边界没有经TurnRunner或生成新durable结果，不将它当新的Gateway终态持久污染或第29项；补既有unknown问题的待复验责任，28项open。详见[evidence](evidence.md#2026-10-18-恢复握手取消绕过原-unknown-核对的返回值边界)。

X12持久unknown与直接恢复门禁分层：57776/b05b57中真实新stdio握手按同operation恢复result_unknown并拒绝execute，模型/工具/写入0；原公开run仍completed/model_error/usage{}，首11496已报告用量仍只在标准事件/raw，第二pending未推进。该局部防重正向不关闭既有unknown降级P1或费用持久确认问题；错误是直接runner普通Error/code null，未执行TurnRunner重接此runner，不另推新的降级反例。28项open，详见[evidence](evidence.md#2026-10-18-持久-result_unknown-经真实新-stdio-握手拒绝重做)。

X12防重与恢复继续分开：16395/f957d1、16004/93815b的真实Gateway SIGKILL原ledger incomplete，在真实新stdio握手后明确拒绝重做，execute/模型/工具/ledger写入0且无业务terminal。append后3499tokens完整receipt/公开stats可读，append前3502标准usage在而receipt0/pending1，SDK仍unknown；不再写此crash状态的真实握手防重完全未测。错误为普通Error/code null，仅记录该直接runner接口事实，不推断未执行的TurnRunner接入表现或新增缺陷；unknown降级/取消/持久确认仍未关闭，28项open。详见[evidence](evidence.md#2026-10-18-整-gateway-crash-后-incomplete-operation-的真实-stdio-拒绝重做)。

X12已知terminal正向现已走真实stdio握手：99329/53babd与7073/198481实际新request/binding只hello/capabilities，owner按原operation返回同持久result/messages，无execute/模型/工具/ledger写入。overlap业务7081与冷统计3521仍分离；收窄“真实新binding恢复完全未测”，不关闭unknown降级、取消双结果、费用持久确认等既有问题。首79548为probe误断言seedState，未新增产品缺陷；28项open。详见[evidence](evidence.md#2026-10-18-真实-stdio-新握手后的已知终态冷恢复)。

X12局部恢复正向与费用缺口分开：94613/b334b4真实权限turn的独立ledger按同operation允许新request/binding，完整terminal/completed/result等持久turn_result/7105tokens；四durable字段不匹配均未命中、write0/突变隔离。新Gateway业务重放同7105而公开统计仍3521。不能说所有owner均不可冷恢复，也不由业务ledger正向关闭unknown、取消或M13旧账；未真实M17新binding重放。control75904完整7097，未新增/关闭28项，详见[evidence](evidence.md#2026-10-18-retention-缺笔下业务-ledger-的-operation-身份冷恢复)。

retention与业务防重分层补证：overlap37586/chunk1d98f1新Gateway同completed请求重放33事件/7086tokens、异内容conflict，provider/tool/sink新增0，公开统计仍3523/文件不变；control51966完整7075。证明该场景业务防重保持，未引入重复调用/累计，也没有核对补回已覆盖统计；不将未实现reconciliation称新的自动修复回归。沿用M13.b.2/X05持久确认门禁，不新增/关闭28项。详见[evidence](evidence.md#2026-10-18-retention-缺笔与-completed-run-跨重启重放)。

retention缺笔在正常Gateway重开后仍公开可见：overlap89851/chunk3471ea新进程真实WS完整读回旧completed run/events/7104tokens，usage/modelUsage仅首3521；control75250均7088。原raw两条、84entries冷transcript业务汇总7104仍在，不是所有持久账丢失；正常dispose/reopen没有核对或补回被覆盖的统计。fetch/title/新POST0、旧permission false、文件不变。补M13.b.2/X05持久确认门禁，不新增P-heading，28项全部open；非自然crash/ACP/部署证据。详见[evidence](evidence.md#2026-10-18-retention-交错后整个-gateway-正常重开的业务与费用统计)。

retention反例补真实Gateway权限turn：overlap30573/chunka07512 exit0，一次allow/工具1，两真实HTTP200共7082tokens，业务live/run/61entries冷transcript完整；第二笔stats在disk确认后被受控compaction rename覆盖，cold仅首3522，raw两条保留。control99249冷7082完整。补M13.b.2/X05已有持久确认门禁，不新增P-heading；synthetic过期sentinel/受控暂停非自然crash，不把业务冷汇总保留当原生统计完整，28项全部open。详见[evidence](evidence.md#2026-10-18-gateway-权限-allow-turn-中的-retention-统计覆盖)。

retention反例公开边界收窄：overlap68565/chunk6e7c58真实两笔62tokens的原prepared在rename后重查结算不变/raw两条在，但独立新Gateway公开usage/modelUsage仅首31；control18317完整62。是受控覆盖导致公开冷统计缺笔，不是所有结算/raw都丢失，不因原账仍可查而关闭M13.b.2/X05持久确认。Gateway只读查询/fetch0/title0，未发起turn/WS/权限；首70402为公开投影比较错误。未新增P-heading，28项全部open，详见[evidence](evidence.md#2026-10-18-retention-覆盖后的原结算重查与-gateway-公开统计)。

retention持久确认反例扩至真实provider（不新增P-heading）：overlap session53958/chunk3d4502两真实HTTP200/标准usage/内存attempt/raw合62tokens，第二笔统计完整存在后被受控compaction rename覆盖，独立cold只首31；control24255冷62完整相等。第二笔raw及其已报告用量保留，不能概括全部账丢失或provider重复扣费。费用built_in_estimate，synthetic过期sentinel/受控暂停，无Gateway/ACP/自然crash；首48417为probe JSON比较错误。补M13.b.2/X05原持久确认/恢复门禁，28项全部open。详见[evidence](evidence.md#2026-10-18-真实-router-统计追加在-retention-交错中被覆盖)。

retention持久确认补证（不新增P-heading）：最终session6314/chunk307743 exit0，生产collector在真实锁被独立compactor持有时25次重试后无锁append，writer返回后disk含concurrent-append/11tokens；释放compaction后rename覆盖该笔，cold仅保留seed/12tokens，而先释放锁控制格完整23tokens。synthetic记录及受控fs暂停，不是自然故障、provider实付或Gateway反例；归入M13.b.2/X05已有持久确认/恢复门禁的补充证据，未修复或关闭28项。详见[evidence](evidence.md#2026-10-18-retention-锁超时追加与-compaction-覆盖交错)。

完成性主表维护不改变问题裁定：将近期Gateway预算、正常权限统计、取消统计重开、整Gateway已落盘后crash及Responses冷账证据映入原始15行，明确未发送/未知首发送/已交付遗漏及统计/业务终态/旧settlement边界。部署状态仅历史观察，ACP当前契约和已读CLI仍不支持验收；无新增或关闭P-heading，28项全部open。详见[evidence](evidence.md#2026-10-18-原始门禁主表与近期证据一致性复核)。

逐发送账/旧结算边界补证：Responses续接session57666/chunk280064 exit0，真实两POST的首83tokens仅wrapper可见、运行时未收到，末215进入唯一completed/provider attempt及原生stats，独立冷Router完整恢复215/.0001715估算。不能把本例首83称“已报告usage丢失”，但首未知发送仍未列独立accounting attempt；两种旧settle仍must be closed/fetch0。沿用既有retry P1/M13/X05，不新增或关闭28项，官方provider/ACP/部署不升级。详见[evidence](evidence.md#2026-10-18-responses-续接的持久统计与旧结算冷查询)。

crash统计保留边界：session1489/chunkc3ff3d exit0，真实3501tokens在完整receipt/stats落盘后整Gateway SIGKILL，replacement公开统计完整恢复原值/.0017775估算；run仍interrupted、SDK result_unknown、冷ledger incomplete/terminal0、旧permission false/tool0/新POST0。收窄“crash后全部账不可读”的外推；已完成provider attempt与未知业务operation不另立状态冲突。未恢复旧ModelInvoker settlement、权限或turn_result，不新增/关闭28项。详见[evidence](evidence.md#2026-10-18-整-gateway-sigkill-后的原生统计与-unknown-分层)。

取消用量边界进一步收窄：最终session25837/chunk19280c exit0，真实3520tokens不只可独立collector冷读，还可在原Gateway正常dispose后由独立新Gateway公开usage/modelUsage完整读回；旧aborted run仍空usage/完整不变，收据/stats不变，fetch/tool0，新turn继续Unpaired。持久统计正向不关闭业务汇总遗漏P1/双工具结果及旧settlement恢复门禁。首10831为probe对新snapshot写入的过宽不变预期，保留失败，不新增生产问题；28项open。详见[evidence](evidence.md#2026-10-18-取消统计经独立-gateway-重开的公开查询与探针范围更正)。

既有取消用量P1边界补证：session50592/chunkc25506 exit0仅表示观察完成。真实3521tokens在完整raw、原生stats、公开usage/modelUsage及独立collector可恢复，费用为本地built_in_estimate；同turn的live/run/冷result/replay/恢复cancelled ledger仍usage{}。故问题是业务终态/汇总遗漏已知用量，不应概括所有持久账丢失；stats completed指已完成provider attempt，不与后续业务cancelled另立冲突。cancel ACK后同tool两次独立持久错误结果沿用已有反例，无新增P-heading，28项open。详见[evidence](evidence.md#2026-10-18-权限取消的原生统计冷读与空业务终态分层)。

既有发送前估算P2已推进至真实Gateway/stdio：session42480/chunk635860 exit0，预算12>1拒绝、fetch/tool/sink0，实际settle响应仍为failed/single_attempt_estimate、30tokens/.000015 compatibility_estimate；独立冷ledger仅恢复业务terminal/failed及空usage，并未恢复这笔费用账。真实allow统计session1162/chunk39e5d3 exit0局部正向：两POST/工具1、7079tokens在raw/stats/公开用量/run/冷replay一致，费用.0035875为built_in_estimate。两者均不新增/关闭问题；角色与autoOrchestrate语义待裁定，取消/unknown/旧settlement/ACP/部署缺口保留，28项全部open。详见[evidence](evidence.md#2026-10-18-gateway-预算拒绝冷-ledger-与真实-allow-统计对照)。

角色预算冷持久对照session45845/chunkd13f43 exit0：同P2 hook估算账29tokens/.0000145，三格JSONL冷读8/7/8entries保留预算error及policy后的model_error/tool_error result，usage全{}，标准usage0/诊断空/文件不变。不是丢失真实provider用量；operation ledger未装配，不将其0事件登记产品缺陷或恢复通过。沿用28项open及权限/ACP/跨重启缺口，详见[evidence](evidence.md#2026-10-18-角色预算-hook-终态的-jsonl-冷重放与账的边界)。

角色预算Loop/hook后果已受控验证session70250/chunkb9e34d exit0：未发送的compat29tokens/.0000145传到afterModel/PostModelInvocation；阈值0回调在内置afterInvocation adapter内先tool_error，阻断后续探针observer及StopFailure，高阈值1及无策略保持model_error；三格turn usage={}、fetch/tool/sink/native0。沿用发送前估算P2，不新增问题；回调为受控调用方政策，非默认限额或扣费。真实provider/receipt/持久恢复/权限/ACP门禁保持，28项open，详见[evidence](evidence.md#2026-10-18-角色预算拒绝的-loop-hook-费用策略与终态边界)。

角色预算的原生模型/收据对照session96456/chunkc318c0 exit0：启发式主agent格以native估算14>1拒绝，fetch/stage/append/receipt/stats0，compat仍failed/32tokens/.000016；同消息/tools以metadata显式选同模型则真实HTTP200/275tokens，完整收据/原生attempt/stats/独立冷读一致。补既有发送前估算P2，不新增角色或配置编号；首82956为probe undefined字段比较错误，非生产缺陷。无Loop/Gateway/权限/跨重启旧结算验收，28项open，详见[evidence](evidence.md#2026-10-18-角色预算拒绝与真实模型显式选择的收据冷统计对照)。

角色分类已有受控行为后果：新探针chunk2102e5 exit0，生产parser/Router/端口下主agent缺Agent类工具会进入subagent预算拒绝，即使autoOrchestrate.enabled=false；model/native attempt0但compat failed账21tokens/.0000105。加Agent/explicit/去预算三对照模型fixture可执行。补既有“发送前拒绝或取消仍计为非零provider attempt估算费用”P2，不新增角色/开关问题编号；角色与开关契约仍待裁定，未证真实provider、Loop/Gateway策略、receipt/权限或跨重启影响，28项open。详见[evidence](evidence.md#2026-10-18-角色启发式到预算拒绝与兼容结算的受控链)。

role观察已有静态机制与纯函数对照：chunk93e4f8六格exit0，主agent输入因缺Agent/Task工具仍可被检测成subagent，stats直接投影decision.isSubagent；不能将perRole视为独立的实际委派事实。真实调用分支未instrument，角色定义/是否应服从显式owner身份待裁定，未证明产生预算或路由后果，不新增第29项。详见最新[evidence](evidence.md#2026-10-18-真实-router-正常-deny-的逐笔统计公开用量与独立冷读)。

正常Router权限deny正向对照session30648/chunk3bea13 exit0：两个logical call各一completed/provider stats attempt，raw/公开usage与modelUsage/run/transcript及独立collector冷读一致7185tokens，费用为built_in_estimate。它不触发既有retry/取消/crash/旧settlement反例，不能据此关闭M13/X05；原Gateway仍存活。首34342因probe误比较含perModelUsage的内部aggregate与公开投影而exit1，修正只在C探针，不登记生产缺陷；role=subagent仅观察，归因前不另立P。详见[evidence](evidence.md#2026-10-18-真实-router-正常-deny-的逐笔统计公开用量与独立冷读)，28个P-heading仍全部open、未完成/未通过/未验收。

统计scope观察（沿用M13.c/X05、不新增P-heading）：session9671/chunkebb73e exit0，同home内两条带不同projectPath/session的synthetic记录8/80tokens，两个真实项目目录的公开查询均project88；指定已有session分别8/80，不按项目过滤；missing session时usage回退project88但modelUsage同标project却为空。无真实业务session、provider、WS/SDK或授权政策验证，不能直接称跨租户越权；scope含义及missing-session返回契约待owner裁定。文件不变/fetch0，28项全部open，ACP/权限/部署保持。

统计存储归属观察（不新增P-heading）：session33702/chunk97f5cf exit0，Gateway pilotHome参数固定B，进程PILOT_HOME=A时公开session/project usage及modelUsage读A的8tokens，环境与参数均B后读B的80tokens。两份synthetic journal均不变/fetch0，说明不能由参数隔离推统计路径隔离；不把同进程全局环境的配置行为直接定为租户越权，也未验证统计写入/多实例竞争。M13.c/X05归属、恢复owner及路径契约仍待联合裁定，28项全部open，ACP/权限/部署保持。

schema启动影响推进到真实装配函数：session24109/chunk36e46b exit0，synthetic缺usage journal在Router/stats启用时使createLocalGateway同步抛TypeError；语法坏行创建成功并恢复完整8tokens，禁用stats创建成功但空账。三格使用原生model registry/fetch哨兵0，不是实际provider/Gateway监听服务或自然坏数据；不将禁用统计当恢复方案完成。首53711是探针栈深断言错误。沿用M13.b.2/X05门禁，未新增/关闭28项，ACP/权限/部署保持。

schema恢复的Router影响已受控验证：session58407/chunk6207e3 exit0，缺usage的synthetic journal在统计启用/retention下使createNativeRouterUsageObserver→createRouterRuntime同步抛原TypeError；关闭统计或Router可构造/空统计，不等于已恢复历史账。模型调用0/文件不变；项目bundle.stage直接调用链为静态，未实测Gateway/部署启动，未证明自然writer生成此行。沿用M13.b.2/X05门禁，不新增P-heading，28项全部open。

冷读恢复条件收窄：受控synthetic schema探针chunk9774a9 exit0，语法坏行在默认及24h retention下被跳过、首末记录可恢复；合法JSON但缺usage的记录通过sessionId/startedAt筛选后在聚合处使collector构造TypeError，无可返回全局/会话账。文件未改；这不支持“所有坏记录都仅影响单行”的概括。尚无生产writer生成此记录、自然损坏或Gateway启动影响证据，不另立生产缺陷，沿用M13.b.2/X05门禁/28项全部open，ACP/权限与部署保持。

retention实际append反例session4098/chunk26c696 exit0：三次独立真实调用各31tokens/完整raw，24h保留配置live93、独立cold62，仅坏尾粘连的第二笔漏读。将上轮归档重放扩至生产Router实际observe/retention append，仍沿用M13.b.2/X05，不新增P-heading；无锁竞争或自然crash。appctl缺失/current-context未设置、ACP契约未实现，不能由兼容provider调用成功升级部署或ACP验收；28项全部open。

retention不自动补账：归档重放chunk79493f exit0，24h保留期下无过期记录时同坏行原文不变；增加显式synthetic过期项会触发构造清理并删除坏行，但均只保留第1/3笔62tokens，第二笔完整suffix不恢复。不是新增真实调用或自然故障证据，不能将清理后的全有效JSONL当逐发送账完整，也不称所有retention读取都会改写文件。沿用M13.b.2/X05，未新增/关闭28项，ACP/权限与部署保持。

断尾影响范围已收窄（沿用M13.b.2/X05）：--stats-tail-history session5348 exit0，首完整记录后插入无换行半JSON，随后两次真实调用；live三笔93tokens，独立冷reader精确保留第1/3笔62tokens，只有与坏尾粘连的第2笔遗漏。三完整raw均与wire相同，stats坏行suffix可恢复第2笔完整对象，但生产按整行跳过；不称已有历史或所有后续记录丢失。估算费用live0.0000705/cold0.000047000000000000004不是实付。首74548为探针undefined比较错误，未完成冷读，不新增生产问题；fixture非实际crash/short write，retention仍未动态覆盖。28项全部open，ACP/权限及部署门禁保持。

统计journal断尾恢复反例（沿用M13.b.2/X05门禁，未新增P-heading）：session96544 --stats-tail=unterminated，预置未换行半JSON，后续真实31tokens完整统计写在同一物理行，live request1/估算0.0000235而冷collector request0/费用0；suffix独立解析仍为原完整记录，raw收据不变。session55634仅给同半JSON加换行，对照冷投影等live/request1/31tokens。生产启动不隔离坏尾、append不加前导分隔、rebuild静默跳过坏行，不能以完整文件冷读正向关闭此恢复条件；预置fixture不是自然crash/实际short write证据。28项全部open，ACP/部署门禁保持。

配置费用冷投影正向session88481：真实31tokens/单attempt，在审计配置下knownCostUsd0.000102/configured_price；独立reader换100倍价格后历史global/session/model及stats原文不变，新估算0.0102。没有provider nativeCost，不能称实付或将configured_price改写为provider_reported；本例收窄“统计重开必重新计价”的外推，不新增/关闭问题。M13/X05逐发送、旧settlement/pending/取消汇总与ACP/部署门禁保持，28项全部open。

已知completed防重正向session55066：新Gateway原run重提仅重放47条历史，终态7096不变，旧permission allow+remember=false/无session规则，重放fetch/tool/stage/append0；异内容conflict，持久文件及run/events不变。随后新turndeny无执行、冷总14504一致。此正向收窄“所有跨进程重提都会重发”的外推，不关闭已有interrupted/unknown恢复、取消汇总、ModelInvoker持久结算及ACP/部署门禁；28项全部open。

正常 remember 后 Gateway dispose/独立重开正向：session26710 exit0，新实例同key新turn提示1次/deny=true/实际执行新增0，提示时session audit_tool授权不在；旧run及7083tokens不变，新turn7365、冷总14448与四真实完整receipt一致。这支持session授权随正常Gateway生命周期释放，不在没有持久授权契约时登记“重开丢权限”缺陷；父进程仍活、无SIGKILL/旧账reconciliation，不能关闭既有取消Unpaired/空用量、M13/X05/X12或ACP/部署门禁。28项全部open，原close_session/14474证据保留。

pending 恢复责任复核（静态，未新增问题）：默认 Gateway 采用 invocationStorage.JsonlInvocationLogSink，其 stage 是发送前请求占位，终态 append 不由 streamModel 等待；构造路径无 pending 扫描或结算恢复接口。Router stats 的结构化冷重建是已有正向，ModelInvoker attempts/snapshots 仍只查 WeakMap，不能从 stats 可读推旧 settlement 已恢复。沿用本表提前关闭无审计终态、sink 重启去重以及 M13/X05/X12 门禁；SDK unknown 与 ledger incomplete 不另立状态冲突问题。证据与责任边见 [恢复分层](evidence.md#2026-10-18-pending-恢复责任链与结算证据分层)，28 项全部 open，原 close_session/deny/14474tokens 证据保留。

Gateway append前SDK/ledger联验session4526 exit0：标准usage3499在，但生产receipt0/pending1、responseComplete=false/无响应原文；完整响应仅probe-held旁证。SDK unknown而独立ledger incomplete/terminal0，旧permissionfalse/tool0/新POST0，冷汇总{}。pending outcome=success不能单独作为完整响应或已结算依据；本轮不据字段组合新增P项，沿用M12审计append屏障、M13/X05持久费用及X12恢复门禁。28项全部open，close_session规则清空/deny无执行/14474冷重放证据保持。

Gateway crash恢复状态分层续证session55027 exit0：真实3503tokens完整raw与标准usage在，SDK同run result_unknown，但独立生产operation ledger只有start/accepted、无terminal，recover=incomplete。不是持久unknown已成功恢复或owner核对完成；新requestId可读同durable operation是源码明确匹配策略，不能因首probe误断言另立身份缺陷。旧权限不可消费/tool0/重放POST0，turn_result缺/冷usage空；保留X12/M13-X05及ACP/部署门禁，28项全部open，原close_session规则清空/deny无执行/14474冷重放证据不变。

remember显式关闭正向session34568 exit0：公开close_session后registry allowRules空，同key新turn恢复permission提示，deny送达/新增execute0。两轮真实7088/7386与四完整收据及冷总14474一致，旧run不变；这是live session授权的预期释放，不应按持久权限丢失另立缺陷。取消Unpaired/空用量及跨进程ModelInvoker结算恢复仍未解决，ACP/部署门禁保持，28项全部open。

正常remember后续turn正向对照session43543 exit0：首轮真实allow+remember，下一turn同工具无提示并执行1次，两轮7103/7309及独立冷汇总14412tokens一致、四完整raw receipt匹配。说明正常live session确可消费该授权，收窄“所有后续权限均失效”的错误外推；不关闭取消后Unpaired/空用量或跨重启权限、durable settlement门禁。次轮后快照有两个同user bash规则，本轮未裁定owner/影响，不新增P-heading；28项全部open。

remember/abort真实双序续证（沿用既有问题）：session69706/23053均exit0，abort→allow+remember delivered=false/无audit_tool session规则，反序true/轮末规则保留，工具均0。真实3520/3523tokens标准事件/raw均在，但取消turn及独立34/36entries冷汇总空；两独立错误commit造成下一turn与冷Gateway Unpaired/新POST0。授权消费与取消工具执行抑制不能关闭持久配对/用量失败；保留已送达remember是否应撤销仍无owner契约，不新增越权或持久权限丢失P项，28项全部open。

remember与取消顺序观察（不新增P项）：[组件探针](permission-remember-cancellation-probe.mjs) chunkfa6106 exit0，allow+remember先被同步consume后同栈abort，hook仍返回allow并在恢复时写session规则；取消先consume则迟到allow=false、规则空。前者是已消费决定的实际语义，尚无owner契约要求取消撤销已送达remember，不能直接称越权或新增取消缺陷。后续生产PermissionRuntime策略查询可读此规则，但没有真实Gateway下一turn、工具执行或持久恢复证据；最后lease释放后同key新lease为空，也不构成应当持久却丢失的缺陷结论。保留既有取消配对/用量、X12及ACP/部署门禁，28项全部open。

状态：进行中。当前 28 项问题全部 open，尚无可关闭结论。下文27/26项为此前检查点计数。

Responses权限异常退出/SDK重放session17980：真实唯一POST3577tokens/完整生产receipt在Gateway append后SIGKILL及replacement/同run重放后保留，pending0；run interrupted/原permission事件在、活跃权限空/旧allow和SDK历史deny均false/tool0/新POST0。SDK Query/runs.result正确result_unknown，普通RemoteGateway iterator仍丢final unknown；55durable事件逐项等SDK raw非final，73entries标准usage在、未完成turn无result/replay空。完整收据不代替交互恢复/旧结算，沿用X12/M17门禁；首52853为probe硬编码帧数错误exit1，不新增/关闭28项问题。

Responses incomplete受控Gateway后续session21320：唯一真实报文raw12298/32/12330保留，仅改终帧type；标准无usage/length，实际stdio accounting为estimated15/33/48/.000057。run completed/usage={}；独立49entries/ledger/replay仍业务completed/空usage。补M13.c.1/c.2/X05公开及持久汇总边界，非取消或上游自然事件；AgentLoop无工具成功分支不保留length，合同待裁定，不直接新增通用终态缺陷。stats disabled，不冒充持久结算恢复；28项全部open。

Responses incomplete结算/持久统计受控补证：session65822 exit0，原始usage21/32/53在受控交付报文与冷receipt保留，但无标准usage；Router结算及原生stats均为estimated10/28/38、built_in_estimate .000047，同attempt可由独立collector/新Router冷读。估算来源标记正确，不是全部费用账为空或把估算误标provider；原始provider usage未进入该结算。新Router旧settle两输入仍must be closed、新POST0。补既有M13.b.1/X05用量保留/恢复门禁，受控终帧改写非自然上游事件，未测试Gateway聚合；不新增/关闭P-heading，28项open。

Responses incomplete用量受控补证：session32070 exit0，唯一真实响应仅将终帧type从completed改为incomplete，response.usage20/32/52与其余JSON逐项保留。生产ModelRuntime收到完整usage原文但无标准usage事件、仅length；同原帧离线normalizer有52/stop。冷收据逐字保存受控交付文本且原始usage可读，不是自然上游事件、运行时已报告usage后再丢聚合或Router费用账实测。现有M12.a.2/M13.b.1/X05分支证据从静态推进为动态受控；不新增/关闭P-heading，28项open，自然事件/官方provider仍未验。

Responses续接attempt粒度旁证：session86177 exit0，首真实终帧被受控移除，83tokens只wrapper可见；第二真实POST215tokens进入唯一标准usage及唯一Router completed attempt账。raw audit有distinct requestId/requestLogId与attempt1 incomplete/2 success，但结算不表示首发送未知用量。沿用内部retry身份/未知attempt门禁，明确不同于已报告usage遗漏反例，不从旁录补造首账。续接协议input实际保留partial assistant及续写user，服务HTTP200仅支持当前兼容行为；incomplete映射待决与M13/X05原失败不变，28项open。

Responses持久统计与旧结算分离（沿用既有门禁）：session40073 exit0，真实53tokens在生产Router原结算、原生stats及独立collector冷读一致；第二独立新Router恢复同invocationId/attemptId统计，但旧serialized prepared与fresh prepare两种settle查询仍must be closed，fetch/stage/append0、stats/raw文件不变。adapter attempts WeakMap及accounting wrapper snapshots WeakMap按实例/prepared保存，未从stats恢复settlement。该证据不能写成所有持久账无结构化数据，也不把不存在的restore API当已实现功能回归；M13.b.2/X05完整恢复条件仍未建立，费用为built_in_estimate非实付，28项open。

Responses权限取消协议扩展（沿用既有问题）：matrix --responses-protocol --permission-abort --sidecar-terminal session14296 exit0，真实完整HTTP200/3596tokens已交付，取消终态与冷replay仍usage={}。stdio cancel ACK后两次turn.persist_message均获不同receipt，持久保存同call_ab9dc14b58805ebc的取消及model-error错误结果；独立ContextStore校验和下一turn/冷重开均Unpaired tool result，新增POST0。不是Responses usage适配器未收到用量，也不是probe重复执行工具（execute0）；补既有取消汇总P1/权限取消与M17相邻责任，正常allow/deny局部正向不关闭该失败，28项open。

Responses流/快照身份细查（不新增/关闭问题）：matrix --responses-identity最终session13628 exit0，流item b7c4c6625fe0fac0的call_98ace3480f1498ab贯穿pending permission、工具事件、续接function_call/function_call_output及冷transcript一调用一结果；completed快照用fc_a4d72747ace0ec59/chatcmpl-tool-88f4f72a52ba4ea6，生产parseOpenAIResponsesResponse离线解析该快照得到后者。raw响应逐字等proxy，差异已存在上游；当前stream normalizer使用itemId状态和初始call_id，完成后不以快照重新创建工具，不能把差异归为运行时自行换ID。需owner明确此兼容服务是否应固定ID、未来恢复能否依赖快照及如何保存映射；本轮不改写ID、不重放快照、不称通用provider缺陷或跨重启失败。正常7584tokens汇总/工具0不关闭X04/X12/ACP/M13原门禁，28项open。

Responses正常权限正向（不新增/关闭问题）：matrix --responses-protocol的allow/deny session82833/97020均exit0；真实两POST、tool1/0、唯一permission request，wire function_call到续接function_call_output匹配。run/live/独立冷replay总量分别7224/7355，生产raw response逐字匹配proxy且含逐笔usage，receipt顶层accountingKeys=[]。Router disabled，本格未查询ModelInvoker settlement；不能用正常汇总关闭M13.b.2/X05持久账或取消汇总P1，也不能用业务operation terminal恢复冒充费用恢复。当前Qwen兼容服务的正常completed分支已测，不关闭前项incomplete映射待决、官方provider/ACP或跨进程权限门禁，28项open。

Responses兼容终态映射待裁定（不新增/关闭问题）：真实stream session56477 HTTP200，40帧SSE尾response.completed的response.status却incomplete、reason=max_output_tokens；标准usage20/32/52保留，但message_end为stop。独立complete session88249同token上限正确length/52tokens。openai-responses/stream.ts102-113按事件名completed输出usage及stop/tool_call，115-118对incomplete仅length；response.ts118-123按response.status识别length。真实流没有触达incomplete分支，不能把源码无usage升级为本轮动态丢量；当前服务的事件名/内部状态矛盾需先界定兼容政策，不外推官方服务合同或强增问题。两生产receipt逐字匹配wire，顶层无结构化结算，不改变M12/M13/X04/X05失败或现有28项计数，详见evidence末节。

权限watch语义待裁定（不新增/关闭问题）：reconnect --permission-watch（要求project-scope-control）session67095 exit0，旁观SDK在submit前注册正确/不同projectKey两个watch；list见真实pending，但在同连接list检查边界两watch均无requested，裁决后list为空仍无resolved。实际不同key裁决SDK的同keywatch收到resolved、正确keywatch为空；正确key SDK重复deny返回delivered=false仍收到resolved。GatewayWsConnection65-68只发当前socket，144-150仅提交连接发requested，176-185对成功dispatch的permission_decide无条件发resolved且key来自请求参数；SDK client3761-3781只注册本地通知filter，无资源订阅请求。需owner明确watch是否承诺跨连接资源变化、resolved是否仅为失效提示，不把它直接当“审批被本请求成功消费”的收据。沿用顶部project参数待决，非跨用户授权或ACP测试，28项open。

权限project scope待裁定（不新增/关闭问题）：reconnect --project-scope-control session16473 exit0，SDK defaults/显式传不同projectKey都读原pending，默认不同key的SDK allow=true/tool1；同不同key run_get无记录/run_events RUN_NOT_FOUND。GatewayListPermissionsInput和SDK资源类型有projectKey，SDK list/respond发送该值，但InProcessGateway2723-2733忽略list的key、GatewayPermissionDecisionInput1027-1038无key，coordinator/bus只按session/request。此为同token/同session、未注册临时key，不是第二项目或跨用户授权测试；先裁定权限资源是否刻意Gateway/session全局及SDK参数合同，再决定E/X12责任与修复，不创建第29个P-heading。两实际请求/冷replay7076tokens一致不关闭ACP/持久账门禁。

pending冷进程边界补证（不新增/关闭问题）：reconnect --pending-cold-reader session29225 exit0，原宿主真实等待permission，独立Gateway完整读回同running run/revision8/lastSeq7和durable permission_request；SDK observe1..7连续。但冷SDK pending空、allow原requestId delivered=false，原pending仍在、tool0/POST0、run/events/transcript/invocation文件不变。原宿主SDK随后allow=true并执行tool1，最终completed/usage7025/61/7086与两wire/raw收据/冷replay一致，迟到deny=false。permission bus是每进程Map，list/decide不从durable permission event重建；这证明冷读run不是恢复审批，不证明原宿主退出后的政策、crash/restart或ACP失败，不增加P-heading。原跨进程恢复/持久账门禁仍未验收。

断连后无人裁决的timer正向对照（不新增/关闭问题）：reconnect probe --timeout-after-disconnect session14326 exit0。原web断开/binding释放，无rebind或当前有效decide，生产8000ms权限timer后pending清空、execute0，续接真实请求携带唯一匹配toolCallId的timeout拒绝结果，迟到SDK allow=false；run及SDK游标/冷replay保留7100/93/7193。该正常拒绝不应混同turn取消/operationDeadline，不能关闭取消丢usage/重复结果、跨进程pending或持久账问题；28项open。

断连权限正向边界补证（不新增/关闭问题）：reconnect probe --sdk-control-after-disconnect session99676 exit0，原web关闭/binding释放后不rebind，公开SDK可list/respond原pending；旧binding=false、SDK allow=true、tool1/modelRequests2，完成后pending空/迟到deny=false。SDK显式游标与durable run及冷replay均7026/51/7077，原stream不恢复、scoped result仍E-05。多连接控制现覆盖原web断开，但宿主未退出、无timeout/cancel重叠，不能关闭跨进程pending/取消重复结果或M13持久账缺口。

公开SDK多控制连接对照（不新增/关闭问题）：matrix --sdk-control-competing，session47468/29550 exit0；两个SDK均先list同pending，再无等待提交相反respond，唯一deliveredtrue，实际allow/deny胜出时工具1/0。两SDK之后均list空/重复false，web重复false，run不变，各一调用一结果、两实际POST与冷汇总一致。这补此前仅同WS范围，不证明timer/cancel/断连重叠或跨进程pending恢复；raw receipts仍无结构化费用账、ACP仍无往返，28项open。

竞争permission正向对照（不新增/关闭问题）：--permission-competing同WS先提交相反两裁决再等待，allow/deny与deny/allow两序session33020/7626 exit0，首消费true/次false、完成后重复allow/deny均false。工具分别执行1/0，一调用一结果、pending0、两POST/raw receipt，run不变，用量冷汇总各7035/39/7074、7109/83/7192。同步bus.consume先删除再resolve与本动态结果一致，但不覆盖多连接/超时/取消重叠、跨进程pending恢复或ACP；raw账字段缺口保留，28项仍open。

正常deny/timeout跨turn用量对照（不新增/关闭问题）：matrix追加--include-usage与--permission-followup组合，session36126/27727 exit0。首turn各两笔真实用量与live/run/冷读相同，下一turn各一笔真实用量同live/run，独立JSONL reader保留三条标准usage及两个success结果，session replay分别10801/88/10889、10809/96/10905，diagnostics=[]/文件不变。tool0、一调用一结果、pending0/迟到allow=false、旧run不变；正常拒绝/权限timer超时不必然丢token。三条raw收据仍无结构化费用账/settlement，不能关闭取消空usage、跨进程权限或M13持久结算问题。

权限reconnect用量正向控制（不新增/关闭问题）：ws-permission-reconnect-probe --sdk-observation --include-usage，两次真实HTTP200/逐字body-response匹配raw收据，合计7024/71/7095与durable run/完成事件、SDK游标末事件、原始turn_result/operation terminal和独立冷replay一致。旧decision=false/新decision=true、tool1/modelRequests2、run completed；原socket关闭不阻止本次后端continuation，但不是自动stream重挂。scoped SDK result仍run_not_found（沿用E-05），receipt无结构化usage/cost/settlement，跨进程permission/ACP/费用账恢复/部署未通过。README旧fixture失败归因已明确撤回，原始历史不删除；28项全open。

旧 AR 原始记录未定位，保留缺口。既有 MC/TRACK/SEP/CG/CONTRACT 不在本目录重复关闭或改状态。

跨组续证（不计新C编号）：`real-gateway-permission-matrix-probe.mjs --receipt-identity --permission-abort --case=allow` 在真实Qwen工具请求后、工具尚未执行时公开abort。pending1→0、迟到allow delivered=false、execute0、原run aborted；完整native archive同toolCallId有一条调用消息、两条错误结果消息，下一turn在provider发送前agent_invalid_state/Unpaired tool result。与B-X08-001的取消后持久结果/Context配对边界并列核对；本路径没有已执行工具副作用或断线注入，不能把B的写后取消因果直接迁入。C关注X04下一请求admission和X12取消收束，26项计数不变；详细会话和receipt见evidence末尾。

上述两结果现已核对独立transcript receipt/operation/entry ID：首条raw.error=tool_execution_failed/Tool execution cancelled，次条=tool_execution_failed/Model error interrupted tool execution。独立进程生产配对校验对首结果前缀通过、完整3条消息失败；重复的是实际保存的结果消息，不是查询回显。次条字符串由toolBatchStages的commitInterruptedToolResults生成，TurnFinalizer在仍见pending调用时补齐；不据该文案声称provider/model实际失败，也不据源码推断已经运行时定位首次save/apply中断点。关闭需保证原已保存结果被查询/投影恢复，不能对同call补第二结果；同时保留取消与provider成功收据的不同终态事实。

首次save/apply边界现已补证（不新增编号）：--sidecar-terminal被动记录全部module-call摘要与响应、cancel ACK。真实运行cancel帧index64，收到ACK index66/ok=true/cancelled=true；两次保存请求index69/71均在ACK后，响应构造/发送入口index70/72为ok=true、receipt与实际原JSONL两条commit逐项相等。server cancel处理先controller.abort再ACK，callModule486-509在signal已aborted时先reject并删除pending却仍sendForStream；host dispatchTurn304-307仍执行commitMessage。首持久化调用的本地await因此拒绝，loopContext.persistLoopMessage未执行rememberContextCommit/后续append；TurnFinalizer仍见pending call发起第二保存，第二调用同样先reject却产生持久副作用。server139-145只向仍pending的call投递response，host响应成功不证明内核已收到或应用。上一段未定位中断点是历史限制；本轮收窄到该取消后发送边界，仍不概括任意竞态或B所有路径同根因。

该边界已补原始JSONL和替换Gateway：独立readTranscript/replay均diagnostics=[]，两条commit完整保留，但ContextStore构造拒绝重放出的四条消息；读盘前后文件相同。原Gateway关闭后，独立替换进程通过公开WS看到旧run aborted/pending0；同session新turn仍在provider请求前报同一Unpaired tool result，POST0/execute0。这证明当前数据的恢复失败跨进程保留，非只在旧内存缓存；正常关闭重开不替代任意crash、跨进程pending重放或receipt恢复验收。沿用B-X08-001相邻记录，不新增C编号。

正常拒绝/超时后续对照：新增--permission-followup分别运行deny、timeout，两案archive均一调用/一结果，pending0、迟到allow delivered=false、execute0；下一turn各一次真实HTTP200并完成，新增success/complete receipt body与实际POST一致。不能将abort后的重复补偿概括为普通deny/timeout必现；这不是任意竞态或冷重开正向验收。每案三条receipt仍无计账字段，26项全部open。

## 本轮已复现的缺陷

M13/X05持久账门禁补证（不新增P-heading）：两个真实Qwen探针的--include-usage通过provider配置请求SSE usage。直接stream的wire/事件21/6/27一致，Router的wire/事件/settlement23/8/31一致且usageSource=provider；后者成本仍built_in_estimate，并非provider美元费用。raw receipt.responseBody保留usage，独立进程可以重新解析，不能称原始usage丢失；但receipt无结构化usage/cost/settlement字段，原调用的attempt身份/结算去重/跨重启费用恢复仍未建立。默认未请求include_usage时无frame的旧证据不被改写，也不代表当前配置能力上限。26项全部open。

真实Gateway缺usage边界（不新增编号）：retry probe --no-usage，实际POST省略stream_options，两次HTTP200/匹配raw收据均无usage frame；不是proxy删除usage。Router原样settlement单attempt/completed/estimated usage15/33/48、built_in_estimate knownCostUsd=.000057；标准usage事件0，live/run/turn_result/operation terminal/独立生产ledger恢复和冷replay均usage={}，54entries/diagnostics=[]/文件不变。空值不证明已知零或已报告usage被覆盖，估算来源在内存账明确，但raw receipt仍无结构化账字段，执行operation的known completed也不表示费用已知。不能从这次缺usage声称少记某个真实token/美元数，仍不满足逐发送attempt持久结算及unknown/estimate恢复门禁；28项全部open。

Gateway正常汇总正向控制：permission matrix --receipt-identity --include-usage --case=allow的两笔真实usage合计7035/61/7096，与live完成事件、run结果、原始JSONL turn_result及独立进程冷重放一致，diagnostics=[]且文件不变。不能把旧usage={}或receipt缺结构化字段当作正常turn token汇总必然丢失。该路径Router disabled，两次独立logicalCall、无内部retry，不能关闭retry P1、M13 attempt持久结算、nativeCost projection或provider实付门禁；不新增问题编号。

以下标题是本组证据定位符，不是平行全局问题编号；待协调归入原台账。责任与关闭条件不会因已有测试通过而自动关闭。

### [P1] 注入 invocation sink 因 workspace 身份依赖 snapshot 配置被静默跳过

- 当前条款关联（P01）：M12.b.1/c.2、X04/05；U身份装配/UNI04，R身份。判断：不满足；双方：C M12／E Gateway装配。复验：显式sink的scope与snapshot独立或明确拒绝，真实两配置复验。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 两端：`createLocalGateway.ts:185-186,611-619` 公开支持注入sink并独立选择它，但`1013-1015`仅存在workspaceSnapshotRecorder才装配workspaceIdResolver；`InProcessGateway.ts:941,1484-1486`按该resolver提供workspaceId与sink。`RouterRuntime.ts:1154-1172`要求两者同时存在才给真实ModelRuntime发送配置invocation；缺workspaceId时继续发送而不审计，也不报sink配置错误。
- 真实复现：`real-gateway-retry-usage-probe.mjs --sink-only`，公开WS/Session/生产stdio sidecar/Router，显式sink仍注入，Gateway env仅去除PILOTDECK_STORAGE_ROOT。两次真实Qwen HTTP200、wire11491/6/11497与11564/72/11636，stage/append/receipt=0/0/0；live/run/transcript/operation terminal/冷replay完整保留23055/78/23133。默认配置仅加回临时storage root，对照stage/append/receipt=2/2/2，两个body/response-matched raw收据。模型/重试/Router开关及wrapper逻辑相同，provider文本和tokens非确定性，不主张两案请求字节相同。
- 影响/归属：M12主模型request/response审计被workspace snapshot配置间接关闭，正常turn与M13内存settlement仍可成功。不是辅助调用绕过、append写盘失败或raw receipt缺结构化计账；主调用sink从未被调用。代码门禁同在Router enabled/disabled共用streamAttempt，本轮真实对照固定enabled，不能声称由Router开关导致。M12身份装配/Gateway项目scope owner负责，snapshot不应隐式决定显式sink是否生效。
- 关闭条件：显式sink配置可独立得到稳定workspace scope并记录每次真实发送，或在scope不足时明确拒绝配置/发送，禁止静默跳过；有无snapshot/storage env、项目切换、主/子调用及取消失败场景保持身份一致。保留M13独立settlement责任，不从transcript/observation补造发送收据。本轮仅审计，不修改生产实现。

### [P1] 取消后已报告用量被空 aborted 终态覆盖

- 当前条款关联（P02）：M13.c.1/c.2、X05；R§5，U投影/UNI03/06。判断：不满足；双方：B Loop／C聚合、E M17、A结果。复验：已报告usage保留于取消终态/live/run/冷读，缺usage单列。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 生产SDK主动取消补证：matrix --responses-sdk-abort/Router enabled，session53480/90e891 exit0。在实际canUseTool等待时Query.abort成功，Gateway持久aborted/rev54/seq53不随回调后续完成变化。唯一真实Responses3523/69/3592、完整success receipt c776666c-5bf7-48ee-b372-471ef9ff4403、标准usage、一条provider stats及公开统计均在；独立reader28434读73entries/诊断空/write0/文件不变，却唯一turn_result aborted/usage{}/turns0、replayUsage{}、ledger terminal/cancelled/usage{}。工具0/POST1/迟到allow=false，同tool两独立error commit；本模式未跑validator/下一turn，Unpaired仍只引用既有其他格。SDK本地aborted→failed另列相邻边界，不替代本用量反例或宣称原始账全丢；费用.0018650000000000001为估算，非旧settlement恢复。
- deny→abort反序补证：matrix --deny-competing-abort session67860/PID71517 exit0，先deny紧接abort再统一等待，deny delivered=true、tool0/pending空/迟到allow=false。真实3492/27/3519及完整receipt948bf350-14b9-468d-b1c2-d7d8c06c61f3/标准事件保留，live/run/turn_result/operation cancelled恢复及独立34entries冷replay仍空usage/turns0；同tool两独立错误commit使下一turn和冷Gateway仍Unpaired/POST0。对照上一轮abort→deny时deny=false，证明本问题不依赖“裁决未送达”这一前提；不是新增编号或审批消费故障，更不把delivered=true当取消排空/费用确认，28项open。
- abort/deny重叠补证：matrix --abort-competing-deny（配receipt/include-usage/permission-abort/case=allow）session38441/PID69709 exit0，同WS先提交abort紧接deny再统一等待，deny delivered=false/pending1→0/迟到allow=false/tool0。真实3494/27/3521及完整receipt19b9d72a-5dfe-45e5-8ea1-4ea142c6b2c8与标准usage保留，独立34entries冷读、operation cancelled恢复及live/run/turn_result/replay均空usage。两个不同持久commit仍保存同tool双错误结果，下一turn/独立冷Gateway均Unpaired/POST0，沿用B相邻配对边界。此格只证明该提交顺序观察值，不推所有取消竞态、deny消费先后调用栈或ACP cancel/drain通过；28项open。
- C/E只读对齐：host settle call虽未设方法级abortSignal，默认server仍以execution controller.signal控制等待，dispatcher也将宿主execution.abortSignal补入settlement context；不能据缺字段称delegate丢signal或host无账。既有真实stdio证据是取消后pending被拒绝/删除，host已知账未交接到Loop。protocol489-490定义stream关闭后的幂等snapshot，修复必须保留已完成attempt/usage并明确查询/排空owner，不能仅补signal而丢弃原账；详见evidence首节，本轮无新probe或新P项。
- 真实helper可达性与冷读：real-loop-aborted-usage-cold-probe最终session89706 exit0，原样真实Qwen native端口完成后、Loop聚合前受控owner abort。text20/5/25在原账/stats/live/持久turn_result/replay一致；forced-tool263/15/278在原账/stats/标准事件保留，但live/result/replay{}，工具0/消息提交0、Context1。两次completed/provider原账、完整success收据request/response逐字匹配；独立reader各15entries/诊断空、完整session stats冷读相同、三文件不变。工具attempt4e5246c0-1170-40a1-a299-57d045c7b016/receiptf84adf26-2675-4aa2-a4eb-a8fab759288f/.000154 built_in_estimate，不是实付。不同于stdio settle失败，本格确达helper；不是自然生成中取消/Session/Gateway/ACP/crash。首13855因thinking前提不满足、次35474因undefined/JSON比较失败保留，不作为产品新问题；沿用本P1/28项open。
- 完整Loop/文件冷读补证：loop-aborted-usage-cold-probe session91409/chunkaa9b6b exit0。生产Loop/durable adapter/recorder/JSONL与独立reader，三格已消费usage27后abort、本地settle均成功1次；text保存1、live/持久turn_result/replay均27，thinking-only及text-with-tool保存0、三者均{}。模型usage27仍在，各一条turn:result提交，read/replay诊断空、文件不变、工具0。该helper路径从局部内存writer推进到完整Loop/实际JSONL冷重放，但模型和结算是fixture、无prior usage；不覆盖真实stdio settle取消失败的独立因果，不作真实provider/Session/Gateway/ACP/crash或费用验收。沿用本P1/M13.c/X05，28项open。
- 相邻helper分支补证：aborted-response-usage-probe最终chunke5dbd5/PID30205 exit0，生产assembler/ContextStore/completeAbortedResponse/TurnFinalizer/commit recorder与内存writer三格，prior7/current已报告27。纯text保存1并累计34；thinking-only与text-with-tool不保存半成品、Context不变，但final及turn_result仍7，模型usage事件仍27。helper将merge放在safeMessage保存条件内，已知用量因此随内容可保存性被跳过；本格非真实provider/完整Loop transport/文件冷读，不改写此前真实stdio取消在settle失败、未进入此helper的因果。首chunk68bfaa仅undefined/JSON属性比较错误exit1，修正投影后完成；保留prior说明不是清空全部历史，沿用本P1/28项open。
- 实际dispose补证：reconnect probe --include-usage --dispose-pending，首轮session52528因post-turn未处理拒绝exit1；显式--dispose-diagnostics的session90655 exit0记录同错误并完成独立冷读。唯一真实HTTP200/raw success完整receipt f369b235-3783-4ada-9022-c408486be7ec及标准事件均3488/30/3518，原WS/run/turn_result/operation result/replay usage={}。pending清空、迟到allow=false、tool0，同toolCallId两错误结果沿用B相邻配对问题；冷run/events相同、POST0、文件字节不变。Router disabled，未查settlement/费用；诊断监听只让观察继续，不算关闭通过，28项不变。
- SDK Query实际调用：--public-stats --abort-retry --sdk-query最终session14549 exit0，首已交付11490/6/11496与raw/标准事件/host cancelled结算/stats/Query.usage/modelUsage相同，native final/run/Query result/冷replay仍usage={}。SDK observe分页1..11连续/尾页空，完整等于durable events；独立Gateway同run Query重放的消息、result、两个用量接口及游标逐项相等，POST0、stats/raw/transcript不变。Query result status completed但finishReason aborted_streaming，runs.get state aborted及runs.result status aborted；这是额外SDK终态投影差异，见M17相邻记录，不与丢usage混为一个因果。第二11563/6/11569仅proxy可见，费用built_in_estimate非实付；28项不变。
- 公开统计正向及差异：retry probe --public-stats --abort-retry，session55350 exit0。已交付首笔11491/6/11497在host单cancelled/provider attempt b2051586-2807-431b-beea-a77d1f0e47f0及原生stats完整保留，公开usage_snapshot/model_usage_snapshot均request1/11497tokens/cost .0057545 built_in_estimate；native final有完整result/messages却usage={}，live/run/turn_result/operation terminal/独立ledger恢复与replay同空。独立生产Gateway正常重开后完整统计和aborted run分别不变，新POST0、stats/raw不变。故本例取消已知用量并非所有投影都丢失，缺口在turn及其session replay汇总；不能据此关闭M13.c.1/c.2/X05。第二上游11564/84/11648仅proxy观察，第二raw收据aborted无usage，不凭旁录补账。沿用本P1，28项不变。
- 两端：`src/agent/modules/transport/agentLoopSidecarClient.ts:1366-1380` 对缺完整结果的cancelled final、host signal已取消分支调用abortedResult；`1464-1480` 生成usage={}、turns=0。`683-694` 以module final为权威并抑制先前turn_completed，`1084-1099` 将投影结果写operation ledger；`src/session/projection/AgentTranscriptProjections.ts:303-320` 仅合并turn_result用量，不重算已保存model_stream_event。
- 真实复现：permission matrix `--receipt-identity --include-usage --permission-abort --case=allow`，首个Qwen HTTP200及success/complete receipt在公开abort前已完成，usage3494/27/3521；透明转发body/response逐字匹配收据，原JSONL sequence24标准usage事件同值。工具execute0、pending1→0、迟到allow delivered=false，但live/durable完成事件、run结果、turn_result和独立冷重放usage均{}。结果type=aborted、turns=0、无errors字段；替换Gateway公开WS重读旧run仍aborted/usage={}。
- 原始终态/ledger续证：追加--sidecar-terminal被动包裹生产stdio连接，真实wire3494/28/3522；发送cancel与收到final的operationId/requestId一致，final sequence19/outcome=cancelled/error=Sidecar module call aborted、payload仅error，无result/messages，也没有此前turn_completed帧。原JSONL operation terminal sequence32/lastAppliedSequence19为known cancelled，result aborted/usage={}/turns0，无code/error字段；独立进程用生产SessionAgentLoopOperationLedger从实际条目restore/recover，返回deepEqual同一空结果。故该路径已动态证实client cancelled fallback，缺口不只在turnSummary投影；错误诊断也未随合成结果写入ledger。server397-420 catch将已取消的模块错误包装为error-only final，callModule486-509/SidecarAbortError805-810与原始文案对应。
- native Loop续证：`real-gateway-retry-usage-probe.mjs --abort-retry`，Router enabled、首笔真实11491/6/11497已进入raw receipt与标准事件；第二笔上游完成11564/68/11632但probe未向Gateway交付。公开取消后stage/append/receipt2/2/2、pending0，第二收据aborted/responseComplete=false且无raw usage。host原样settlement仍保留首笔/provider来源/单cancelled attempt11491/6/11497，sidecar原始final却有完整result/messages，aborted/turns1/usage={}；live/run/turn_result/operation terminal/独立冷replay同为空。未发生permission/tool-result配对错误，本例独立支持取消汇总缺陷。
- native路径责任边：`AgentLoop.ts:265-288` 在stream组装后先await settleInvocation，再检查取消或合并usage；`hostModelInvokerPort.ts:148-162` 等待远端settle。实测cancel ACK后仍发settle_invocation、host发送ok和首笔accounting；server486-509在已取消时delete/reject等待却仍发送，139-145不再向已删除pending投递响应。Loop154-170 catch直接completeAborted，`RunFinalization.ts:26-34,59-72`只读取尚空run.state.usage。故本次在settle阶段已中断，未到completeAbortedResponse；后者即使进入，23-36也将usage合并放在安全文本persist之后。native final区别于上述turns0 client fallback，不把二者混为同一控制分支。
- native冷重开/下一turn：追加--reopen-after-abort，独立生产SessionAgentLoopOperationLedger恢复terminal/cancelled、deepEqual同一turns1空结果。替换Gateway公开WS旧run仍空；同session下一turn真实一次HTTP200、11509/6/11515、success完整body/response匹配收据，正常完成且无error/pending。44条原始JSONL中两笔标准usage分别11490/6/11496与11509/6/11515，旧turn_result仍空，replay汇总仅11515而非已交付两笔23011。旧run在新turn前后deepEqual；因此重开和后续成功不会补齐首笔用量，但取消不必然使session无法继续。正常关闭重开不是crash或M13模型attempt账恢复，既有28项计数不变。
- 归属/限制：M12原始receipt和标准事件保留首笔真实用量，不是provider未报告或原始usage丢失。M17取消结果fallback/host投影及Loop合并时机与M13-X05聚合责任相交。原始终态及两次取消后persist_message的ACK/receipt关联已补，见上方跨组记录；未记录内核每次Context apply内部指令，不宣称所有cancel分支或B全范围因果已验收。permission为Router disabled，retry为enabled；后者第二笔usage仅proxy可见，不能要求模型端凭空恢复它。无美元费用，不将tokens推为实付，不与A-USAGE-001 nativeCost或retry attempt覆盖合并。
- 影响：真实已完成provider工作在取消后的turn/session汇总中消失，重启仍为空；已知未执行工具不等于模型调用未发送。重复工具结果及下一turn拒绝另沿用B-X08-001相邻记录，不作为本问题的唯一判据。
- 关闭条件：已接受执行中的取消终态保留此前真实attempt用量/来源和结算身份，并在live、run、transcript、冷重放与替换Gateway一致；执行前取消仍可为零，不从raw audit或observation反推扣账。覆盖正常allow、permission abort、内部retry与真正缺usage/unknown边界；本轮仅复现失败，不修改实现。

### [P1] provider 内部重试只形成一条 attempt 账，丢失已报告费用

- 当前条款关联（P03）：M12.b.2、M13.b.1/b.2、X05；U方法/UNI01/05。判断：不满足；双方：C发送／C账，B Loop额度。复验：每次发送独立attempt、usage/费用来源及唯一settlement；持久旁证分因果。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 观测关联补证session86278：production RuntimeObservation旁录dropped0/3记录，两条provider.attempt.started以requestLogId/requestId/attempt/logicalCallId各唯一匹配两生产raw receipt；全部观测无Router accounting attemptId，raw无attemptId、stats无requestId/requestLogId。真实已交付27+120=147，唯一结算/stats及独立冷Router仍仅后120（attempt64e33270-2ab4-4ec9-8340-431667052f8b/.000086 built_in_estimate），旧settle拒绝/fetch0/文件不变。不能用观测可定位发送推结算完整；本格context.runtimeCorrelation未提供，provider记录缺modelInvocationId不作为产品缺陷，首90927为probe错误假设exit1，详见evidence。
- 持久账旁证（非retry因果、不新增编号）：settlement-receipt probe --include-usage --stats-write-error最终session31090 exit0，实际单次Qwen/raw/标准usage/settlement23/8/31，attempt6faeceee-1337-40e6-a303-c6b33d0fc9e9 completed/provider/built_in_estimate .0000235；临时stats.jsonl目录阻塞写入，内存统计request1/31tokens，解除阻塞后flush/shutdown仍未补写，独立collector冷读request0/session无/models空。raw success完整receipt26a1aa2d-d5cf-472b-b81f-7d34b432881c保留且未变。正常--stats-write-control session95781恢复同31tokens/attempt，排除reader必然读空。TokenStatsCollector appendRecord258-274吞异常、flush230-233空操作；M13成功内存结算非统计持久确认。沿用既有持久账门禁，区别于本P1逐发送粒度缺陷；未验Gateway/旧settlement恢复或实付，28项不变。
- SDK Query正常分支：--public-stats --sdk-query最终session80650 exit0，真实两笔11492/6/11498与11565/31/11596，Query result/live/run/transcript冷汇总23057/37/23094，实际Query.usage/modelUsage只读末笔11565/31/11596、request1、built_in_estimate .005829，与host结算及stats相同。SDK observe连续1..41/尾页空，等于durable events；独立Gateway同run Query精确重放消息/result/统计/游标，POST0、stats/raw/transcript不变。正常run汇总正向不能替代完整attempt账；scoped runs.result仍E-05，不计通过，28项不变。
- 公开Gateway统计及冷重开：retry probe --public-stats session8145 exit0，两真实POST用量11491/6/11497、11564/19/11583；live/run/transcript为23055/25/23080，usage_snapshot/model_usage_snapshot均只含后11564/19/11583、request1及built_in_estimate .0058105。独立生产Gateway正常重开仍有同差异，新POST0、stats/raw不变，沿用本P1而非新增计账问题。公开统计读取Router投影，不能用run总量正确宣称全部SDK统计正确；本次用RemoteGateway调用公开wire，没有运行SDK Query.usage/modelUsage。首轮写入默认stats的探针隔离遗漏详见evidence，不将其作为生产缺陷。

- stats已启用时的旧结算冷查询：internal-retry --reported-usage-retry --persisted-stats --stats-settlement-restart，session90327 exit0。两实际HTTP200/usage27+115，stats与原账只含后115，attempt520a6e5c-0a7d-43f0-9293-7c56164ea96c、built_in_estimate .0000785。新生产Router实际从同stats重建相同global/session/model及旧attempt身份，但旧prepared序列化对象/新prepare对象两次settle均must be closed，fetch/stage/append0、stats/raw文件不变。该对照排除“仅因stats disabled”的解释，不是restore API测试或所有后端无账证明；统计投影与端口settlement恢复仍分别判定。

- 原生持久统计补证：internal-retry probe --reported-usage-retry --persisted-stats，session6465 exit0。真实两POST报告21/6/27与94/45/139，标准usage及raw响应均保留，但stats.jsonl和Router结算同为单attempt50b6cf92-591d-41cc-a197-3fa8b9624b27、94/45/139，built_in_estimate .00011449999999999999。独立进程从原stats文件重建global/session/model完全一致，文件不变；统计可持久恢复是正向，仍漏首已报告27tokens，不能以该投影补齐逐发送账。修正笼统“无持久账”表述：raw invocation receipts无结构化字段不等于stats无结构化投影，stats重建不等于旧ModelInvoker settlement可查或实付恢复。

- local.dispose排空补证：同Gateway probe --append-barrier --append-barrier-dispose，session75043 exit0。两次真实HTTP200/usage11490/6/11496及11563/92/11655后，业务run completed/usage23053/98/23151，host单attempt settlement已回；实际local.dispose在203ms观察时已settled，而appendCompleted0/receipt0/pending2。释放gate并await后两receipt/pending0、run不变；独立transcript冷读相同。LocalGatewayLifecycleBundle全文件及createLocalGateway613-614/1497未把sink排空接入生命周期，ModelInvocationLogSink也仅stage/append；受控注入sink延迟不证明默认后端所有写入调度、进程退出或crash。沿用持久账/owner确认边界，不新增编号。
- append未完成窗口独立进程补证：同Gateway probe --append-barrier --append-barrier-reader，session72297 exit0。原append gate未释放，receipt0/pending2时，新生产Gateway进程公开WS读同run completed/usage23053/79/23132、84events并精确重放同run，provider新增0；run/events和pending全文均不变。SDK get completed，result仍E-05/run_not_found。释放后才有两收据/pending0，新旧业务run不变。runGet/runEvents2471-2496及submit duplicate890-904只通过RunRegistry，未核对模型audit pending；此为并存进程冷读/防重，不是原宿主crash、费用账恢复或sidecar reconciliation。沿用持久账门禁，不新增编号。
- Gateway append屏障补证（沿用持久账门禁）：real-gateway-retry-usage-probe --append-barrier，session92206 exit0。真实WS/Session/native stdio sidecar，两次HTTP200/usage11490/6/11496及11563/80/11643；sink append调用2但均gate未写，receipt0/pending2时，SDK get与durable run已completed/revision91/lastSeq90/usage23053/86/23139，host单attempt settlement已返回后11643 tokens、built_in_estimate .0059015000000000005。释放后两条receipt才出现/pending0，run不变，独立transcript冷重放同总量。故公开业务终态不构成M12 audit持久确认；该受控延迟非append错误/OS crash，冷重放发生在释放后，不能倒称gate期间已完成冷恢复。scoped SDK result为E-05/run_not_found，不计通过，初版29902退出限制见evidence。原费用账与逐attempt缺口保持open，不新增编号。
- 两端：`src/router/RouterRuntime.ts:744-800` 在一次 streamAttempt 外只创建一个 attemptId，最终只取最后 usage；`src/model/streaming/streamModel.ts:207-378` 在同一个 modelRuntime.stream 内实际进行多次发送，每次独立 beginInvocation。
- 实体/scope：一个 logicalCall 下两个真实 provider HTTP attempts。当前 Router 的账和 Model 的原始调用日志使用不同粒度；M13 只收到 Router 的一条账。
- 复现：第一次返回 usage 10/1、nativeCost=0.2 后缺少结束标记，第二次成功返回 20/2、nativeCost=0.3。实际 sends=2、stage=2、append=2，但 accounting.attempts=1、knownCostUsd=0.3，少记 0.2。
- 跨进程复验：真实 stdio/TCP 子进程均得到相同缺账；Loop assembled response usage 累加为 input=30/output=3/nativeCost=0.5，而权威账仍为一次 attempt/0.3。响应 usage 与权威账不一致，不能以其中一条代替另一条。
- 真实provider用量补证：`real-router-internal-retry-settlement-probe.mjs --reported-usage-retry` 两次实际Qwen HTTP200，首响应由probe移除结束标记、保留usage21/6/27，第二响应usage94/45/139；标准事件和raw receipt各保留两笔，而settlement仅一个attempt/provider来源94/45/139，漏首笔27 tokens。两条receipt同logicalCallId、独立requestLogId、attempt1/incomplete与attempt2/success，仍无结构化计账。costSource=built_in_estimate，未报告provider美元费用；不以真实tokens推断真实扣款，也不是自然网络错误。默认模式第一响应是固定SSE，仅第二请求真实，按本次模式补充而不覆盖历史。
- 保留 owner：M12 实际发送层产生逐次 attempt 身份/usage/outcome，M13 按 logicalCall 去重结算。Router 不能把内部多次发送当一个真实 attempt。
- 非流式request retry补证：同probe的--nonstream-request-retry，两次真实Qwen HTTP200、相同request body，wrapper均观察21/6/27；首响应读完后受控抛TypeError(fetch failed)，ModelRuntime实际只接第二响应。首receipt1db5652b-dec3-47be-9094-0c1882e5a52a/attempt1/transport_error/no response，次091ccd72-15d2-4586-88dc-003e138b27df/attempt2/success/582bytes；Router只有attempt e708c158-52eb-4644-abd1-8ae34038083a/completed/provider来源21/6/27、built_in_estimate .0000195。两份receipt与账只共享logicalCallId=c-router-retry:model:1，无显式attemptId↔requestLogId/requestId字段。首次用量未交给运行时，不应要求凭空补27，也不归为“已报告usage丢失”；真正缺口是账只表示第二次成功，首发送的失败/用量未知没有独立attempt。非自然故障/实付，非stream continuation或Gateway重启验收；沿用本问题及持久账门禁，不新增编号。
- Gateway实链补证：`real-gateway-retry-usage-probe.mjs` 通过公开WS/真实Session/生产stdio sidecar与Router，两笔真实HTTP200 usage11490/6/11496、11563/6/11569；raw receipt与标准usage事件均逐笔匹配，最终live/run/turn_result/operation terminal/独立冷replay总量23053/12/23065一致。但旁录原样sidecar响应accounting仅一attempt/provider来源11563/6/11569，遗漏首11496 tokens，knownCostUsd=.0057905000000000005/built_in_estimate。正常turn累计未丢，不能用它替代attempt账；受控首响应移除结束标记、无自然故障或真实扣费证明。沿用本P1，27项全open。
- 影响：失败后重试或 continuation 已产生的用量被最终 usage 覆盖，预算和会话费用偏低；最终响应 usage 与总费用须分别保留。
- 迁移/兼容：将发送层 attempt 事实传给调用账，兼容最终响应 usage 语义；不得从原始审计日志或 observation 反推扣账。与 X05、CG-06、TRACK-02 关联，原状态不变。
- 持久账冷查询对照（非retry复现、不新增编号）：`real-router-settlement-receipt-probe.mjs --include-usage --settlement-restart`，单次真实Qwen raw SSE/标准事件/原实例settlement均23/8/31，attempt2967a098-32c5-4fd1-ab61-4788bb076508、completed/provider用量、built_in_estimate knownCostUsd=.0000235。独立进程构造生产Router/port及同root sink，用同invocationId分别提交序列化旧prepared和新prepare对象查询，均Model invocation must be closed before settlement；新进程fetch/stage/append0/0/0。原receipt3b2739b1-1657-4200-b906-3920ae61595f及raw usage完整可读、文件不变但无结构化账。只建立旧账无法由新端口直接查询的边界；未运行restore API、Gateway重启、取消或retry恢复，不据此推断所有存储均无账。源码Router adapter28-32的attempts WeakMap与accounting wrapper10/68-80的snapshots WeakMap均随实例存在；raw receipt不是结算恢复来源。
- stats写入后实际SIGKILL冷读（沿用持久账门禁，不作retry反例）：real-router-stats-crash-probe session63364 exit0，单Responses真实19/32/51、completed/provider attempt a0132795-504e-4bbc-b39d-a6f2964edc8f与原生stats一致。等stream/重复settle/raw append/stats可读后kill自有host PID25747，未调用Router.shutdown，实际SIGKILL；独立新Router完整global/session/model投影deepEqual live，旧serialized/fresh prepared两种settle仍must be closed、fetch/stage/append0。raw/stats全文不变/pending空，完整receipt与实际报文匹配。该窗口统计恢复为正向，不消除旧结算查询缺口；非写入中途kill、断电、Gateway/ACP/自动补账或provider实付验收，28项open。
- 关闭条件：真实 streamModel + Router + accounting 链通过内部 retry/continuation/nonstream retry、失败/取消/缺 usage 场景；两笔已知费用合计 0.5，独立身份且重复 settlement 不变。

### [P2] 发送前拒绝或取消仍计为非零 provider attempt 估算费用

- 当前条款关联（P04）：M13.b.1、X05；U提交/身份、I预算与账。判断：不满足；双方：C Router／C兼容wrapper、B费用hook。复验：未发送不虚构provider消耗，估算与未知发送阶段显式区分。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 角色hook终态的JSONL冷读续证：同Loop probe `--cold-transcript` session45845/chunkd13f43 exit0，生产durable model adapter/recorder/writer及commitTranscript，独立三reader恢复8/7/8entries，read/replay diagnostics=[]、文件不变。每格唯一标准model error保留预算11>1、无usage事件；唯一turn_result带commit receipt，与live深相等，usage及replay usage={}，零阈值tool_error、其余model_error。估算账29tokens/.0000145在hook中可见不等于持久provider账；本例无真实发送或用量损失。operation ledger未装配、事件0，不据此泛化生产Session无ledger或旧结算恢复已通过；无Gateway/权限/ACP/crash验收。

- 角色预算Loop/hook传播补证：loop-role-budget-accounting-probe session70250/chunkb9e34d exit0，生产Loop/默认工具策略实际prepare仅audit_tool，主agent被判subagent，native预算11>1拒绝，fetch/tool/stage/append/native callback0。compat failed/single_attempt_estimate为29input/0output/29total、knownCostUsd=.0000145/compatibility_estimate，与afterModel、PostModelInvocation及实际HookRuntime回调入参深相等。无策略/阈值1执行探针afterInvocation observer和StopFailure并最终model_error；受控阈值0在内置afterInvocation adapter中返回tool_error/C_ROLE_BUDGET_ESTIMATED_COST_LIMIT，后续observer/StopFailure未执行。三格均单turn_completed、turn usage={}、storage目录空。证明未发送估算账可影响调用方费用策略，不证明默认产品美元限额、turn/session计费或实付；context prepare为显式透传，无durable transcript、Gateway/权限/ACP或跨重启验证。

- 原生ModelRuntime/收据补证：real-router-role-admission-probe session96456/chunkc318c0 exit0，生产parser/Router/模型端口、native token meter及JSONL sink/stats。启发式主agent因14>1预算拒绝，fetch/stage/append0、receipt/pending/stats记录0、native callback0，compat failed/single_attempt_estimate仍32tokens/.000016。相同消息/tools显式选择同模型的正向格真实HTTP200/275tokens，raw receipt815924cb-9a85-465c-b733-c2579d7ccbe6逐字匹配wire、attempt fdbb9060-9fd6-499c-8033-fb252dcb9e74与原生stats一致，独立collector session/models完整相同/文件不变。正向费用.00014450000000000002/built_in_estimate非实付；原Router仍活，不是旧settlement恢复。首82956仅probe比较undefined字段而exit1；失败轮不得回填后续冷读通过。预算拒绝并未发送真实请求，无receipt在本例是正确发送边界，不另立审计缺失问题；端口账的未发送语义缺口仍在。

- 角色预算配置拒绝补证：C内router-role-budget-accounting-probe.mjs chunk2102e5 exit0，生产parser接受autoOrchestrate.enabled=false/subagentMaxTokens5且diagnostics=[]；主agent仅audit_tool经启发式判subagent，Router以受控token meter输入9拒绝，唯一事件subagent_budget_exceeded、model stream0/native onAttemptAccounting0。compat wrapper因无native账仍生成failed/single_attempt_estimate，独立计数21input/0output/21total、knownCostUsd=.0000105/compatibility_estimate；重复settle及返回值修改隔离通过。加Agent工具或metadata显式选同模型可执行，去预算仍subagent但可执行；fixture已报告usage9/1/10记为单原生attempt/fallback_estimate .000006，非真实provider。补请求配置/admission拒绝分支，不把native stats关闭的request0当账已持久化；没有receipt/Loop/Gateway/真实扣费/跨重启验证。角色启发式和开关是否独立控制预算尚待契约裁定，不额外立P。

- 两端：`src/router/RouterRuntime.ts:744-800` 在进入发送逻辑前创建 attemptId，finally 在缺 provider usage 时按请求估算 token 并调用 onAttemptAccounting；`src/agent/modules/llm/routerModelInvokerAdapter.ts:28-32,71-79` 收集该记录；`src/model/protocol/accounting.ts:3-21` 将其定义为模型执行事实，并把所有 costUsd 累加为 knownCostUsd，没有发送状态或失败阶段字段。
- 复现：`real-router-settlement-durability-barrier-probe.mjs --stage-error` 将临时 storage root 创建为普通文件，真实 raw sink stage 报 ENOTDIR。provider readiness 可达，但模型 fetch=0、stage=1、append=0；Router 输出 network_error，随后 settlement 为 coverage=attempts、一条 failed attempt、estimated usage 10/0/10、built_in_estimate costUsd/knownCostUsd=.000005，重复 settlement 相同。
- 发送前取消复验：同 probe 的 `--pre-abort` 在 prepare 后、stream 消费前 abort。Router `RouterRuntime.ts:684-687` 直接 return，无事件/异常、native onAttemptAccounting 回调为0、fetch/stage/append=0/0/0；但 `accountingModelInvokerPort.ts:49-66` 在 native 账缺失时生成 cancelled/single_attempt_estimate，usage=28/0/28、compatibility_estimate costUsd/knownCostUsd=.000014。重复查询一致，storage root 未创建。该 observer 只转发 execute/回调，不替换发送或估算实现。
- Loop 影响范围对照：`--loop-pre-abort` 用真实 AgentLoop/能力装配，在 model port 入口受控 abort、随后消费真实 Router；内部 settlement 为同样28/0/28/.000014，但 afterModel observer 的 unit event 为 skipped/cancelled，afterInvocation 和 PostModelInvocation 未执行，最终 turn=aborted/usage={}。因此本例不能用于声称非零估算账已进入 hook 或 turn/session 费用；无完整 Session/Gateway/部署验收。
- Loop stage 拒绝续证：`--loop-stage-error` 在同一生产 Loop/Router/host lifecycle 装配下真实触发 ENOTDIR，无取消信号。fetch=0、stage=1、append=0、native callback=1，failed/estimated 10/0/10、knownCostUsd=.000005 的同一账（deepEqual）确实进入 afterModel、afterInvocation 和 PostModelInvocation。最终 turn=error/model_error、usage={}；证明 hook 收到已知未发送的非零估算账，不证明 provider 收费或 session 已累计该费用。
- 真实 hook 执行链续证：加 `--hook-cost-limit` 使用生产 LifecycleRuntime/HookRuntime/CallbackHookExecutor 和审计 callback（knownCostUsd>.000001 时 block）。fetch仍0，但 .000005 的同账触发 callback，最终 error/tool_error、C_AUDIT_ESTIMATED_COST_LIMIT，先于 StopFailure；阈值 `.00001` 对照不 block，恢复 ENOTDIR/model_error。callback 为受控调用方策略，不是产品默认计费/限额；证明可影响调用方策略，不证明持久账或扣款。
- 影响：调用账无法区分已知未发送与发送后失败/发送结果未知，发送前拒绝也进入非零 provider attempt 费用合计。usageSource=estimated 和 costSource=built_in_estimate 已保留；本证据不表示 provider 报告费用或已实际扣款。
- 修复责任/兼容：M12 提供实际发送事实/失败阶段，M13 据此区分未发送、已发送和未知；compat wrapper 不能把明确无 native attempt 的取消自动视为已发生模型用量。保留已知用量及估算来源。该问题与内部 retry 漏记真实发送 attempt 独立，不要求所有失败调用费用归零。
- 关闭条件：stage 拒绝、请求构建/配置拒绝、发送前已取消等已知未发送路径不再产生可误读为已发送的非零 attempt 账；实际/未知发送保留相应身份、usage/source 与费用语义；重复 settle 幂等，发送门禁仍保持 fetch=0。stage 拒绝、pre-abort、Loop取消及角色预算admission拒绝已实测；其他请求构建/配置拒绝仍缺证明，受控预算格不代替真实provider、Session/Gateway或部署验收。

### [P1] provider/plugin opaque 请求变换被错误标记为 Context 来源可重建

- 当前条款关联（P05）：M12.a.2、X04；R§2/4，U请求重建/UNI02/06。判断：不满足；双方：B M11／C provider、E TraceStore。复验：来源不足返回gap，不用Context refs替代内容变换映射。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 真实多消息矩阵补证：m11-source-provenance-matrix --real-provider session58920 exit0。六格各一次真实Qwen HTTP200、success完整raw收据且请求/响应与wire逐字相等，标准usage总量分别282/270/283/276/282/272。无变换alpha/beta/gamma对照来源相符；replacement只剩一条却仍三refs，injection三输出仅两原refs，deletion两输出仍三refs，reorder输出gamma/alpha/beta但refs仍原序，host/plugin输出plugin-routed却仍alpha的ref。所有格原/独立冷query完整相同，均complete/reconstructable=true/reasons=[]，receipt字节不变。各变换body在canonical/provider中一致，不是provider未收到或收据身份丢失；缺逐输出来源映射不因冷读完整而修复。实际streamModel及生产Loop/Context/trace，但model prepare和context preparation为显式fixture，无Router/完整Gateway/sidecar或settlement恢复验收。沿用本P1，28项不变。
- 两端：`src/agent/loop/model/AgentLoopRequestPreparation.ts:38-76` 允许 host `prepare` 返回 opaque/transformed request，并允许 `requestBuilt`/`requestRouted` plugin 替换 canonical request 的 `messages`，但 `request.canonical` 仍以当前 Context snapshot 的全部 `messageId/version` 作为 `sources`，并明确把 opaque preparation/plugin mapping 记为 unavailable；`src/agent/runtime/observation/TraceStore.ts:232-239` 只校验这些 source refs 属于 Context revision，不比较 canonical message 内容与 Context message value。
- 最小复现：`m11-opaque-probe.mjs` 用真实 `AgentLoop`、`ContextStore`、`LoopPluginRuntime`、snapshot `JsonlRuntimeTraceSink` 和 invocation log sink；实际执行顺序为 `requestBuilt(original -> opaque built)`、`host.prepare(opaque built -> opaque prepared)`、`requestRouted(opaque prepared -> opaque routed)`。最终 provider body、canonical request 和 JSONL receipt `requestBody` 都是 `opaque routed`，且同一 `requestLogId/requestId/logicalCallId` 可由 TraceStore 对上；但 canonical `sources` 仍指向 initial Context message，`queryRuntimeTrace` 输出 `completeness=complete`、`reconstructable=true`、`reasons=[]`。
- 影响：TraceStore/CLI 会把没有来源映射的 provider/plugin 变换报告成可重建证据，审计者无法区分 Context 原文、插件注入、路由物化和 provider 实际 body；后续费用/请求核对可能基于错误来源链。该问题独立于 request body 与 invocation receipt 是否分别留存。
- 修复责任/兼容：M11 请求投影或插件效果必须携带逐输出 source mapping/opaque boundary，并由 `request.canonical` 保存；TraceStore 在缺失或内容不一致时必须 fail-closed（至少 `incomplete`/`reconstructable=false`），不能把 Context refs 作为变换后的消息证明。不得把 host-only routing state 发送到 sidecar wire。
- 关闭条件：插件替换、注入、删除、重排、context preparation、router materialize 及正常无变换路径分别验证 source mapping；canonical request、provider audit body、invocation receipt 三者按 logicalCall/attempt 可追溯，缺 mapping 或内容冲突均明确降级。真实Qwen六格及独立冷reader已补失败证据；完整Gateway/sidecar、其他provider和恢复政策仍需另验，冷query相同不等于来源已重建。

### [P1] Google iterator 提前关闭未关闭 SDK 流或等待排空

- 当前条款关联（P06）：M12.c.1、X12；U生命周期/UNI07。判断：不满足；双方：C Google provider／E关闭root。复验：提前return调用SDK清理并确认drain；真实SDK另补证。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 两端：`src/model/streaming/streamModel.ts:445-480` 手动调用 SDK iterator.next；`528-530` finally 仅 detachAbort。消费者在 `yield event` 后 return 时绕过 SDK return、abort 和 finishInvocation。
- 实体/scope：一次调用持有的 Google SDK generator 及 streamAbort。资源 owner 是 M12，不是消费者、M13 或传输层。
- 复现：stub SDK generator 的 finally 计数；消费至首个 text_delta 后 iterator.return。输出 closed=0、aborted=false、staged=1、appended=0。
- 影响：本地 iterator 关闭可以在 SDK 资源仍活动时返回，卸载/替换/sidecar close 不能据此承诺 drain；usage/audit 不完整。普通 terminal 分支的 `void stream.return` 也未等待排空，但该分支尚无独立运行复现。
- 修复责任/兼容：M12 finally 应确保拥有的 SDK iterator 关闭/取消并等待 drain，保留主错误、已知用量与不足状态；重复 close 幂等。X12/M17 只能传播真实 owner 的排空结果。
- 关闭条件：消费者提前关闭、signal abort、idle timeout、正常 terminal 均等待 SDK finally 完成；延迟/拒绝清理可诊断；不以 HTTP mock 代表真实 Google 验收。

### [P2] 提前关闭流后没有写入调用审计终态

- 当前条款关联（P07）：M12.c.2、X05；R§5，U提交/生命周期。判断：不满足；双方：C streamModel／C invocation sink、E关闭。复验：每个已stage发送在关闭后有明确terminal/诊断与持久profile边界。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 取消后实际SIGKILL补证：stats-crash probe --cancel-after-usage session65469 exit0，真实Responses标准usage19/32/51后abort+return、message_end0；cancelled/provider attempt025a4bf8-0cf8-49dd-85a6-ffd1ae6124f1与原生stats保留51、.0000575 built_in_estimate。未Router.shutdown，等stats/pending可读后SIGKILL host27103；独立cold Router完整global/session/model投影等live，两种旧settle仍拒绝/fetch stage append0，raw/stats/pending路径及全文不变，receipt0/pending1（a916331f-9d9b-41f7-90d1-bd676a390e2d/发送前占位、无响应字段）。补正常冷读到此异常退出窗口，统计恢复不等于审计终态/旧账恢复；非远端计算停止、写入中途/断电/Gateway/ACP验收，28项open。
- 已交付用量后的取消冷读session27975：真实Responses HTTP200，消费者收到usage21/32/53即abort并return、message_end0。Router cancelled/provider结算与原生stats保留同attempt f6deb7db-3705-4cf4-834a-bebca4557eed/.0000585 built_in_estimate，独立新Router完整冷stats一致；同时sink stage1/append0、receipt0/pending1（2ce50db4-bb6e-41ed-a5bc-2d4739b3acd3/responseComplete=false/无响应字段），新sink构造不推进pending，旧结算两种prepared查询均must be closed，fetch0，raw/stats/pending不变。保留统计恢复正向，缺口是审计终态及旧结算恢复；显式consumer早退、正常关闭冷重开，非远端计算取消/崩溃/Gateway验收。首89170为probe比较undefined属性错误exit1，修正JSON投影后完成，详见evidence。
- 整个Gateway append后退出正向对照：--kill-after-append session70685 exit0，同before格usage配置、title suppress、无先断web；等生产receipt1/pending0再SIGKILL。完整success收据997666d4-5778-4e5d-b51c-89de5247636a含3475/29/3504、响应逐字等proxy，替换读取后文件逐字不变。replacement仍interrupted/权限空/旧allow=false/tool0/新POST0，29entries标准usage3504保留但turnResults=[]/replayUsage={}。这收窄“进程退出一定没有收据”的误读，不关闭append前窗口或恢复门禁，不将未完成turn空汇总等同完成后取消丢账，28项open。
- 整个Gateway异常退出的相邻append窗口（不同于consumer-return因果）：permission-restart --kill-before-append最终session21886 exit0，真实首响应已交付3501tokens并进入标准usage，受控append暂停，权限等待时直接SIGKILL Gateway而不先断web；replacement读interrupted run/原权限事件，但无活跃pending/旧allow=false/tool0/新POST0。生产receipt0/pending1全文不变，27entries冷读/未完成turn replay警告/usage={}。held response保存在probe文件且逐字等proxy，不是生产收据或自动补账；补M12.c.2/X05持久确认/恢复门禁，未新增问题或将其归因为提前close。首58955因probe误期望诊断空exit1已保留，28项open。
- 两端：HTTP `streamModel.ts:299-373` 为 try/catch 而无关闭 finally；Google `478-481,528-530` 在 yield 后 finish，关闭时跳过。`beginInvocation` 已 stage 必需请求，但对应 finishInvocation/append 永不执行。
- 复现：OpenAI HTTP Response stub 和 Google SDK stub 分别消费到 text_delta，再 return；二者均 staged=1、appended=0（等待 setImmediate 后）。HTTP 底层 reader 的关闭情况不由此计数推断。
- 真实 HTTP 加强（2026-10-18）：`real-provider-stream-abort-accounting-probe.mjs --consumer-return` 连接 Qwen，首 delta 后 break、signal 未 abort；实测 reader.cancel=1、raw bytes read=686、stage=1/append=0，JSONL=0，pending=1。同配置 signal-abort 对照 append=1/outcome=aborted/pending=0。`real-router-stream-abort-settlement-probe.mjs --consumer-return` 进一步返回 cancelled/estimated 内存账（22/1/23，cost .0000125），但 append=0/pending=1。仅证明本地 reader cancel 与 durable terminal 不等价，不证明远端计算停止或 Google SDK 真机验收；pending 的初始 outcome=success/responseComplete=false 不是成功终态。
- 真实 TCP 加强：`tcp-module-close-serialization-probe.mjs --real-provider` 的子进程使用生产 host model port，经默认 host protocol/dispatcher/Router 调用真实 Qwen，首 delta 后 return；首次 close 等待受控 delegate finally gate。释放后子进程从 wire 得到一条 cancelled estimated settlement（8/1/9，cost .0000055），但 stage=1/append=0/receipt=0/pending=1，pending.logicalCallId 与 settlement.invocationId 均 tcp-real-model-call。sidecar execution 为 probe fixture，不是完整 Loop/Gateway；没有重复 close、signal abort、stdio 或网络中断，也未验证远端停止。
- 宿主signal加受控暂停续证：同probe `--real-provider --running-deadline --host-deadline-signal`（stdio另加 `--stdio`）在同一8秒绝对期限取消宿主signal；TCP/stdio的首text gate释放前host signal=true、reader cancel=1，释放后wrapper finally结束、reader cancel=2，但stage/append=1/0、receipt/pending=0/1，wire与host保持typed unknown。独立signal-abort对照曾写aborted收据，不能据此覆盖暂停yield后由close/return退出的组合路径。fetch signal=false由响应头后detach解释，非取消丢失证据；不证明远端停止或完整Loop/Gateway。沿用本问题，不新增P项。
- 取消后跨进程读取：追加 `--pending-restart-reader --stdio`，真实响应已读688字节且本地清理结束，独立reader仍只见发送前pending，无responseBody/responseBytes/httpStatus或usage/cost/settlement；新sink构造前后文件内容相同。pending的outcome=success、completedAt=startedAt只是stage初始值，不是终态。该存储记录不能独自还原已收到响应或取消原因；不据此声称所有外部日志都无证据，亦非完整宿主进程重启验收。
- scope/owner：M12 调用日志拥有实际请求/响应事实；可选 observation 不能补写该事实。Jsonl staged 记录保留请求不足以证明取消终态或排空。
- 修复责任：M12 在所有退出路径产生一次 cancelled/incomplete/unknown 终态；保持已收 raw bytes、原始错误和 append 失败诊断。与前一资源问题共用 finally 入口，但验收项独立。
- 关闭条件：HTTP/SDK consumer return、abort、抛错都各一次 append，responseComplete=false；正常路径不重复 append；与真实 sink 查询核对。

### [P2] invocation JSONL sink 重启后不按 requestLogId 去重

- 当前条款关联（P08）：M12.c.2、M13.b.2、X05；U持久重放/UNI03/05。判断：不满足；双方：C sink／C调用账、E恢复。复验：同requestLogId跨进程终态幂等，pending恢复/冲突规则明确。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 真实SIGKILL恢复窗口补证：同restart-dedup probe独立--kill-before-append模式，最终session89817 exit0，生产UUID d521da43-e79c-415c-b479-39df91af8c0f，真实complete返回24/9/33且append终态已有HTTP200/588bytes/success完整，仍受probe gate暂停；只kill自有模型调用子进程，确认SIGKILL后独立新sink构造不改变pending，receipt0、无响应/状态/usage/结算字段。--kill-after-append session43930 exit0先等原append完成再kill，冷读UUID87aa0f9c-359d-462f-8914-cbd94f2a15db唯一成功完整receipt/33tokens、pending空。两reader fetch0；本轮不是固定ID或再发去重测试，不新增唯一性结论。沿用本P2恢复owner及已有M12持久屏障缺口，非Gateway整体crash、任意指令crash或断电持久性/M13结算恢复，28项不变。
- 两端：`src/storage/invocationStorage.ts:83-132` 只在 `JsonlInvocationLogSink` 实例内用 `appended` Set 去重；构造新 sink 时不读取既有 `invocations.jsonl`，也不恢复已完成的 requestLogId。`.pending` 只在成功 append 后删除，没有启动恢复/扫描 owner。
- 复现：同一临时 storage root 创建两个独立 sink 实例，分别对同一个 `requestLogId` 执行 `stage` 和 `append`；`invocation-storage-restart-dedup` 输出 `lines=2, requestLogIds=["request-log","request-log"], pending=[]`。这模拟进程重启后的第二个写入者；不是同一实例内并发去重。
- 独立进程重叠生命周期补证（2026-10-18）：`real-provider-restart-dedup-probe.mjs --concurrent` 的两个真实 Qwen 调用均停在 append gate；wrapper 固定同 requestLogId。第二 stage 覆盖第一 pending；先释放第一 append 后，第二仍被 gate 挡住的 pending 已被删除，最终两条 success receipts。`--concurrent --distinct-ids` 对照中第二 pending 保留、两个 ID 各一条终态。这里是受控 ID 冲突及顺序 append，不是自然 UUID 碰撞、两个 append 同时执行或任意 crash 注入；不据此宣称 JSONL 行发生字节交错。
- pending恢复边界：serialization probe 的 `--real-provider --running-deadline --host-deadline-signal --pending-restart-reader --stdio` 在实际读取688字节并完成本地取消后，用独立进程构造新sink；receipt=0/pending=1且构造前后内容相同。pending仍是stage请求，无responseBody/responseBytes/httpStatus及计账字段；新进程可读不等于可恢复已收响应/usage或可生成可信结算。沿用既有恢复责任，不把该模式称为完整Gateway重启。
- owner/影响：M12 持久调用收据的 storage sink 负责跨进程恢复与唯一终态；M13/TraceStore 只能读取收据，不能事后合并重复 attempt。重启重放或迟到 completion 可能把同一实际 attempt 写成两条 JSONL 记录，查询、费用对账和 requestLogId 唯一性失真。
- 修复责任/兼容：sink 启动或 append 时必须以持久文件/原子 claim 为 owner 恢复已知 requestLogId，并区分同一 requestLogId 的终态冲突与幂等重放；stage 不得覆盖未完成 pending，恢复失败要保留可诊断 marker。不能用进程内 Set 代替跨进程协议。
- 关闭条件：同一 requestLogId 的成功、失败、取消、重启后迟到 append、并发两个 sink 和 `.pending` 恢复各只保留一条终态；不同 attempt/requestLogId 仍分别记录，冲突不会静默覆盖。

### [P2] 尚未启动的 registry stream 持有不可释放 lease

- 当前条款关联（P09）：M12.c.1；U生命周期/UNI07。判断：不满足；双方：C Registry／E借用scope。复验：尚未next的stream也能释放lease，重复close/dispose等同排空。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 两端：`src/model/providers/ModelInvocationProviderRegistry.ts:139-147` 在创建 lazy async generator 前 acquire；release 只在 generator finally。对尚未 next 的 generator 调用 return 不进入函数体/finally。
- 实体/scope：provider generation 的 activeLeases；唯一 owner 是 registry。provider 仅收到 dispose，不应修补 registry 计数。
- 复现：register -> registry.stream -> iterator.return（无 next）-> registry.dispose；50ms 有界观察为 timeout，provider.dispose=0。代码上没有其他释放者，不是单纯慢调度。
- 影响：active unload/shutdown/retired promise 永远等待；旧 generation 资源泄漏。关联 M12.a 生命周期、CG-06/SEP-08，原问题状态不改。
- 迁移/兼容：延迟 acquire 到迭代开始或实现显式可关闭 handle，保持已开始调用的 generation 绑定和 repeated return 幂等。
- 关闭条件：未启动/已启动/正常/异常/取消流、replacement、重复 dispose 都能有界排空；在旧调用完成前不得提前 dispose provider。

## 跨组共同复验

### [P1] Anthropic 流丢弃 message_start 的输入/cache usage

- 当前条款关联（P10）：M13.b.1、X05；I各attempt usage，U投影。判断：不满足；双方：C Anthropic parser／C账与assembler。复验：start输入/cache与delta最终output各一次，取消/缺字段分开。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 两端：`src/model/providers/anthropic/stream.ts:34-35` 只返回 message_start，没有读取 `event.message.usage`；`42-48` 只读取 message_delta.usage。`src/model/response/normalizeUsage.ts:3-19` 本可解析 input/cache，但没有收到数据；RouterRuntime:779 据剩余 output usage 标 usageSource=provider。
- 复现：message_start 提供 input=100、cacheRead=20、cacheWrite=30、output=1；message_delta 提供 output=5。真实 streamModel + fake SSE 最终只有 `{outputTokens:5,totalTokens:5}`，输入/cache 丢失。
- owner/scope：M12 协议 adapter 归一 provider usage，M13 结算不能补造未接收到的精确值。影响成本、context 校准和 M13/X05 数据完整性。
- 迁移/兼容：保留 initial input/cache 与最终 output，明确累计值和增量值语义；不能直接求和造成 output=6。无需改变 Loop API v2；与 TRACK-02/CG-06 关联，状态仍归原台账。
- 关闭条件：Anthropic 标准 start/delta/stop 流与完整响应账一致，含缓存、缺 initial usage、取消及多 delta；输入/cache 各一次、最终 output=5。

### [P1] registry.dispose 不等待已被 replace/unregister 移出的 generation

- 当前条款关联（P11）：M12.c.1、M12.a.1；U替换/UNI04/07。判断：不满足；双方：C Registry／E ProjectModelRuntimeBundle。复验：replace/unregister旧代全收集，shutdown等待并传播清理失败。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 两端：`ModelInvocationProviderRegistry.ts:95-105,108-113` 先移除旧 entry 并单独 return retired；`191-194` dispose 只收集当前 entries，没有所有 retiring generations 集合。
- 复现：启动 old stream，replace(new)，在 old 未关闭时 await registry.dispose。立即返回 `oldDisposed=0,newDisposed=1,retirement=false`；随后显式 old iterator.return、await retired 才排空。
- owner/scope：registry 负责所有它取得的 provider generation；ProjectModelRuntimeBundle:68-69 只等待 registry.dispose，没有收集历史 retired promises。真实 bundle 交错复验仍得到同一边界：直接在已发布 bundle 的 `modelProviders` 上 `replace()` 后调用 `resourcesBundle.dispose()`，只等待当前 new entry；old retired promise 仍需单独等待。ProjectRuntimeRegistry 的整代 `invalidate()` 路径会把整个旧 `resourcesBundle.dispose()` 放入 `runtimeDisposals`，因此该较高层路径的 generation drain 通过不关闭 raw registry 的缺口。
- 影响：应用关闭的返回不证明旧调用/旧资源释放，退役失败也可能不进入整体关闭结果。新 generation 注册成功不移交旧调用所有权。
- 修复责任/兼容：registry 跟踪所有在途 retired generations，dispose 停止接单并等待全部；借用方保持不主动 dispose registry。
- 关闭条件：replace/unregister 与 shutdown 交错，旧调用完成前整体 dispose 保持 pending，清理失败进入返回错误，重复 dispose 共享结果。

### [P1] sidecar close_stream 失败被静默吞掉

- 当前条款关联（P12）：M12.c.1、X12；R§5/6，U方法/生命周期。判断：不满足；双方：C host/dispatcher／E M17。复验：throw/ok:false/延迟和重复close保留确认，真实stdio/TCP两端复验。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 两端：`hostModelInvokerPort.ts:197-207` 发 close_stream 时设置 recordFailure=false 且 catch 返回 undefined；不检查 ok:false。dispatcher:160-164 的首次 close 等待实际 iterator 清理，但在等待前先删除 map entry，重叠的后续 close 可直接确认 closed；首次确认丢失/错误也被 consumer 丢弃。
- 复现：公开 createHostModelInvokerPort，协商 prepare/stream_next/close_stream，首个 delta 后 iterator.return；close handler 抛 `close disconnected`，结果仍 `{closed:1,outcome:'resolved'}`。
- 延迟/重复 close 补证（2026-10-18）：真实 Qwen 经 source host port→dispatcher bridge，首 text delta 后 return，delegate finally 暂停在受控 gate。首次 host return 保持 pending、settle 报 must be closed；同 preparation 的新直接 handler close 已返回 closed=true，delegateClosed=false。释放 gate 后首次 return 完成，settle 得一条 cancelled estimated attempt，stage=1/append=0/receipt=0/pending=1；后者沿用 early-close 终态问题，不重复编号。本次是两端 source bridge 与新 handler call，不是 stdio/TCP、同 messageId wire replay 或真实 SDK 延迟。
- 默认 TCP 调度正向控制：`tcp-module-close-serialization-probe.mjs` 的真实子进程同时创建两条 close，服务端写入链完成且 pendingCalls=2。首次 fixture handler gate 未释放时，host receive/dispatch 仅第一条；释放后第二 handler 才进入，观察到 firstCleanedAtEntry=true，最终 success。`agentLoopSidecarClient.ts:588-597` 的串行 await 限制该反例的默认 wire 可达性；不能把直接并发 dispatcher 结果推广成正常 TCP 必然提前确认。本 probe 无 provider、无实际 iterator、无断连/replay；close throw/ok:false 的既有缺陷不因此关闭。
- 真实 TCP close 失败补证：同 probe `--real-provider --cleanup-error` 在 Qwen Router iterator 实际排空后受控抛 C_AUDIT_CLEANUP_FAILURE；默认 dispatcher/protocol 返回原始 wire ok:false、顶层 code、error.message，子进程生产 host port 仍 return resolved，随后 wire settle 返回 cancelled/estimated 8/1/9、cost .0000055。成功清理对照 wire ok:true/closed:true，return 也 resolved。错误码断言位于 return 之后及父进程，避免被 close catch 吞掉；没有真实 SDK/网络异常，不能将该注入解释为资源仍活动或任意断连验收。receipt=0/pending=1 仍归 early-close 条目。
- 真实 stdio 同边界补证：同 probe 增加 `--stdio`，生产 stdio factory 管理子进程；受控失败和成功清理对照均 exit=0，原始响应分别 ok:false/code=C_AUDIT_CLEANUP_FAILURE 与 ok:true/closed:true，生产 host port return 均 resolved，随后可查询相同语义的 cancelled estimated settlement。仅验证真实 stdio 的本次 fixture 路径；实际 iterator 已排空，不证明远端仍活动、SDK 自然失败、断连或完整 Loop/Gateway 终态。原问题保持 open。
- owner/scope：M12 owner 确认关闭/用量，M17 映射断连结果。adapter 可以保留主错误，但不能把 cleanup 未确认变成成功返回或无诊断。
- 影响：X12 调用方无法区分已 drain 与 unknown；取消可能释放本地占用，而远端 provider 仍活动。与前述 Google owner 漏清理不同，两个修复均必需。
- 兼容/关闭条件：保留 close 未确认及主错误，验证 throw、ok:false、错误 binding、延迟 close、已正常完成和重复 close；真实 stdio/TCP 两端共同复验，不能以本轮单端 stub 关闭。

### [P2] prepare 与 stream 间替换会热换已准备 invocation 的实现

- 当前条款关联（P13）：M12.a.1、X04；R快照，U已绑定provider/生效。判断：不满足；双方：C adapter/Registry／B M11、E绑定。复验：prepare固定旧代或明确拒绝；真实wire与原prepared一致。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 两端：`routerModelInvokerAdapter.ts:35-62` prepared 仅保存 provider/model/request/decision，无 generation lease；registry 仅在 `stream:140` acquire 当前 entry。
- 复现：registry old -> port.prepare -> registry.replace(new)/await retired -> port.stream(prepared)，输出 used=['new']。旧 prepared 继续使用旧路由物化与元数据，实际发送到新实现。
- 真实发送补证：prepared-generation-real session39509/PID18358 exit0，两代均生产native provider/同Qwen服务，old cap64/new cap16；prepare后替换并await retired，old观察dispose已调用且未发送，再执行原prepared，old fetch0/new1。唯一HTTP200的wire max_tokens=16，原prepared仍64且序列化不变；完整receipt逐字匹配实际request/response，usage23/8/31与本实例completed/provider账一致。显式replace/观察dispose钩子，不是ProjectRuntimeRegistry自动reload、endpoint迁移、Gateway/stdio或冷恢复验收；native无原生资源dispose，不据此宣称真实网络资源已释放。完整收据不消除代际绑定失败。
- 契约：M12.a.1 与 module-responsibilities-review:142 要求旧 invocation 不热切换。若 intended binding point 为首次 stream，需要先裁决并改合同，不能在审核中默认降低承诺。
- owner/修复责任：M12/装配绑定 generation，保持 prepare/materialize/execute 元数据一致；主动取消未发送 prepared 也须释放 lease。保留既有 opaque 兼容，不把具体 provider 对象发送到 wire。
- 关闭条件：prepare/stream 中间替换与卸载，旧 invocation 使用原实现或显式拒绝，不能静默切换；新 invocation 使用新实现，全部资源有释放路径。

### 文档裁决待决：retry owner 表述冲突

`agent-runtime-internals.zh.md:244,252` 明确 M12 拥有 provider 层 retry；`agent-loop-development-sop.zh.md:134-136` 则称 retry 保持 agent step boundary。当前 streamModel/Router 都重试而 Loop 也有 recovery。按唯一权威索引保留 M12 provider retry 与 M06 Loop recovery 的区分，但不得据此自行裁决 SOP 字面冲突；由协调者记录统一解释。该项是 CONTRACT-03/CG-06 的证据引用，不新增全局状态。

### [P1] token-saver judge 绕过调用审计与 accounting

- 当前条款关联（P14）：M12.b.1/c.2、M13.b.1、X05；UNI01/05。判断：不满足；双方：C Router judge／C调用账、E注入。复验：judge同样有身份、收据、usage/settlement，不改变路由决定owner。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 真实provider/原生stats补证：real-judge-accounting-probe最终session83027 exit0，生产默认judge装配未注入替代judgeInvoker；真实Qwen首次返回medium/usage91/8/99，complete options仅signal/无invocation，prepare后stage/append0。主stream真实22/7/29，唯一完整receipt5fa567e7-abb0-48a7-8c9f-29c5838b6a80与实际主request/response逐字匹配；结算及原生stats仅单completed/provider attempt6ab2faeb-d6b0-4c71-a711-dd843676528e/29/.0000215 built_in_estimate，独立collector完整global/session/model冷读相同/文件不变。judge99只有wire/native响应旁录、无独立账/费用身份，不能补入主usage或推实付；首21130 judge400未满足成功前提已保留。单tier直接Router，无Loop/stdio/Gateway/ACP/取消/crash验收；沿用本P1，28项open。
- 两端：`RouterRuntime.ts:238-242,451-459` 把 provider complete 直接交给 classifyAndRoute；`classifyAndRoute.ts:123-125,142-145,253` 只传 signal，提取文本后丢弃 response.usage。`routerModelInvokerAdapter.ts:46-51` prepare 不传 invocation sink/身份；attempt 回调只在后续 execute 设置。
- 复现：真实 createModelRuntime、Router、invoker adapter，fake HTTP 分别返回 judge 费用 0.2 和主 stream 费用 0.3；输出 sends=2、staged=1、appended=1、attempts=1、knownCostUsd=0.3。judge 没有可核对的实际请求记录，也没有独立调用账。
- scope/owner：judge 是 M12 的真实辅助 provider 调用；M13 应收该辅助调用账，由明确策略决定归入哪个预算。不能把 judge 费用硬塞成主响应 usage，也不能依赖 telemetry 补造权威账。
- 取消影响：另见下述独立取消复现，不能以 judge 自身 timeout 替代 turn 取消。
- 关闭条件：prepare 阶段 judge 正常/parse retry/timeout/取消各有 logicalCall/attempt、实际请求记录和一次结算，费用 0.2 保留；主响应仍为 0.3，归属策略显式。关联 X04/X05、TRACK-02、CG-06，原状态不变。

### [P2] dispatcher 对已结束的 preparation 再次 stream_next 会重新发送

- 当前条款关联（P15）：M12.c.1、M13.b.2、X12；U重入/UNI03/05。判断：不满足；双方：C dispatcher／E M17。复验：已结束preparation再次pull不新发送，settle返回原账或明确冲突。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 直接端口真实usage/统计冷读补证（不同于dispatcher克隆对象路径）：settlement-receipt probe --repeat-invocation --include-usage --repeat-stats-cold，session35233 exit0。同prepared/context invocation完整执行两次，实际两HTTP200各23/8/31，stage/append2/2、两success完整receipt逐字匹配。原生stats两不同completed/provider attempt ef9da3d5-9c47-4adc-be7c-cd975838cc51/9cbd4389-c686-4108-a975-3531cebac114，同logical invocation合62，独立collector完整global/session/model冷投影相同/文件不变；settle仍缓存首attempt31/.000023500000000000002 built_in_estimate。adapter每次重建records，外层accounting snapshot仅首次写入，第二发送未入当前端口账；不称所有存储漏账或provider实付/重复扣费。非wire replay/普通Loop/Gateway/stdio/crash恢复，沿用本P2及M13-X05，不新增/关闭28项。
- 两端：`sidecarDefaultModuleDispatcher.ts:138-157` 完成时仅删除 modelStreams，preparations 保留到 settlement；再次 stream_next 走缺 iterator 分支重新创建 modelExecution.stream。close_stream 同样没有保留 closed 状态。
- 公开 handler 复现：prepare -> stream_next(text) -> stream_next(done:true) -> 新 requestId 的 stream_next；第三次返回 text/done:false，provider sends=2。脚本 finally 执行 dispatcher.dispose。
- 真实 Qwen 加强（2026-10-18）：`real-router-settlement-receipt-probe.mjs --dispatcher-reentry` 经 source dispatcher 完整消费第一次至 done，再以不同 messageId/requestId 消费第二次，未重新 prepare；fetch/stage/append=2/2/2，同 logicalCallId 两条 success receipts。两个实际 attempt 的 estimated cost 各 .000014，最终 settle 只有第二 attempt/.000014，第一 attempt 丢失；这不是实际 provider 账单。dispatcher 为每次新 iterator 克隆 prepared，最后查询落在第二对象；直接端口同 prepared/同 invocationId 重执行则缓存首账，两路径均没有保留两次执行的完整账。
- 限定：`agentLoopSidecarClient.ts:1136-1153` 对同 messageId 的完全相同 wire 重放有响应缓存，因此不能声称正常 TCP 同消息重传必定重复发送。缺陷是领域 owner 接受同 preparation 的新拉取命令，缺少 terminal/closed 状态门禁；默认 consumer 通常在 done 后停止。
- owner：M12 dispatcher 管 preparation 状态和流生命周期；M17 按 messageId 去重不能代替领域 owner 的终态判定。修复须保留 completed/closed tombstone，允许重复查询已知终态或明确拒绝，不能重新执行。
- 关闭条件：done/close/error 后同 preparation 的重复/新 requestId 拉取、settle 前后、并发 close/next 都不增加实际 provider sends；新 preparation 可执行。关联 X12/CONTRACT-03，原状态不变。

### 待裁定边界：settlement invocation 身份未校验

- `real-router-settlement-receipt-probe.mjs --settlement-identity` 使用真实 Qwen、生产 host port→生产 dispatcher 的 source bridge。一次完整发送后，同 preparation 同 invocationId 重复 settle 相同；改为另一 invocationId 查询仍返回首 invocationId 的原账，native settle 查询仅1次、fetch/stage/append仍1/1/1。
- 两端：`sidecarDefaultModuleDispatcher.ts:89-98` 的 settled cache 仅按 preparationId 返回 prior；`hostModelInvokerPort.ts:147-163` 仅校验基本形状，不比对请求 context.invocationId 与返回 accounting.invocationId。不是 wire 同 messageId replay，也没有第二次模型调用。
- 真实传输续证：`tcp-module-close-serialization-probe.mjs --real-provider --settlement-identity` 及加 `--stdio` 均 exit=0。独立子进程使用生产 model port/protocol，三次 settle 的 messageId 各不相同（requestId 按同 preparation 保持相同），请求 ID 为原/原/不同 invocation，均接受首账；每种传输 native settle=1、fetch/stage/append=1/1/1。fixture execution 完整消费真实 Qwen；未执行完整 AgentLoop/Gateway 或两个实际 logical calls。
- 当前归类：M13.b.2/X12 身份校验缺口，待裁定同 preparation 换 invocationId 查询的合法性及拒绝规则；暂不增加 P-heading 问题数（仍25）。不得声称正常 Loop 已串账、跨 turn/tenant 泄漏、重复扣费或 durable accounting；真实 stdio/TCP 已补，两个实际 logical calls 及策略消费者尚未联验。关闭/接受该边界须明确 preparation 与 invocation 的绑定合同，并验证匹配查询幂等、不匹配拒绝或显式归属，不应默默作为当前调用的账使用。

### 共同证据引用：session nativeCost

A 组已登记 `A-USAGE-001`（`../A/issues.md`）：session projection 合并丢 nativeCost，而 fallback mergeSessionUsage 保留。C 组不另建编号；本轮保存的 stdio/TCP 内部 retry 场景中 turn response usage 为 0.5、权威账为 0.3，未据此验证 durable session projection，不能关闭 A 组问题。

### [P1] prepare 丢弃 turn 取消信号，judge 继续执行

- 当前条款关联（P16）：M12.b.1、X04；U方法取消/生命周期。判断：不满足；双方：C prepare adapter／B Loop、E execution。复验：turn signal传至judge，已启动项退出/unknown明确。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 真实provider/完整Loop消费边界：real-judge-accounting-probe --cancel-prepare-loop session55592 exit0，唯一真实judge HTTP200完整JSON在交付gate中，owner abort后complete层signal仍false、prepare/Loop仍pending；释放后native usage91/8/99/首次medium、prepare resolved，但生产Loop后置取消检查返回aborted/usage{}，主stream/settle0、无新POST。stage/append0/raw缺、stats request0；独立cold读取3entries唯一turn:result、无model events、usage{}，完整stats及文件状态不变。此为真实响应受控暂缓，不是自然慢生成/远端取消，不能推取消后仍算99或主模型被发送。辅助等待未取消与主发送抑制分别判定，judge账缺口沿用另一P1；直接Loop/recorder宿主、非stdio/Gateway/ACP/crash验收，28项open。
- 两端：`routerModelInvokerAdapter.ts:46-51` 没有将 context.abortSignal 传入 RouterDecisionInput.abortSignal；`RouterRuntime.ts:451-459` 本来可以把该字段传给 classifyAndRoute，后者再传给 provider complete。
- 保存脚本 judge-cancellation：真实 ModelRuntime/Router/adapter，fake fetch 停在响应 gate；fetch 开始后 abort turn。实际 turnAborted=true、providerSignalAborted=false，释放响应后 preparation=resolved。没有启动主 stream，不能把结果误称为取消后主模型也被发送。
- owner/影响：M12 prepare 必须接收并转交原 turn 的取消，judge owner 停止等待并排空；当前已取消 turn 仍可付出一次辅助调用费用并等待 judge timeout。计账问题仍归上面的 judge accounting 条目，取消不造第二条账。
- 关闭条件：prepare 前/期间取消，judge provider 收到原信号、没有后续 parse retry/主 stream、资源关闭确认；延迟清理/拒绝清理保留可诊断结果。关联 X04/X12、CONTRACT-03/CG-06，原台账状态不改。

### [P2] 模型端口收到 operationDeadline 后未传递或执行期限

- 当前条款关联（P17）：M12.b.1、X12；U原deadline/方法，R身份。判断：不满足；双方：C模型端／E transport、B调用者。复验：期限不重算并贯穿每个attempt；顶层execute正向不得代替模型端。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 真实内部request retry补证：real-router-internal-retry-settlement-probe --deadline-retry，session35733 exit0。prepare完成后设20秒operationDeadline；首fetch在deadline前19980ms发送/前19694ms完成，wrapper保留原HTTP200响应到期限后受控抛fetch failed，第二fetch在期限后124ms发送、402ms完成。两次21/6/27、两条transport_error/success收据；单Router completed/provider27/built_in_estimate .0000195，重复settle一致。--deadline-retry-signal session94000 exit0，同期限signal在wrapper等待中取消，首响应在期限前12552ms已到、无第二fetch，单aborted收据和cancelled/estimated10/0/10/.000005。首usage仅wrapper可见，非runtime已收丢失。前期session55173的2秒期限仅记录response时间，不能确认首次发送相对期限；session67145因误期待transport_error而exit1，原aborted事实保留不作产品失败。该联验是独立Router/Model端口受控故障，不声称正常Gateway无外围deadline、自然网络故障或远端计算取消；沿用本P2。
- 两端：`protocol.ts:468` 声明 deadline，`AgentLoop.ts:244` 和 dispatcher:496 传入 ModelExecutionContext；`routerModelInvokerAdapter.ts:75-90` 未转交期限，RouterExecuteContext 也无该字段。streamModel 的 request/idle timeout 是每次本地等待规则，不是原 operation 的剩余期限。
- 保存脚本 expired-deadline：context.operationDeadline=2000-01-01T00:00:00.000Z，真实 adapter/Router/ModelRuntime 仍 sends=1 且 stream resolved；无 abortSignal 的独立端口消费即可触发，不推断正常宿主一定没有外围 timeout。
- 顶层 execute 门禁正向对照：`tcp-module-close-serialization-probe.mjs --real-provider --expired-execute-deadline`（stdio另加 --stdio）在生产 host/server 传递同一过期期限，两种传输均在 fixture execution 进入前拒绝，agent_execution_rejected/DEADLINE_EXCEEDED、stopReason=aborted_streaming、turns=0、usage={}，module_call/fetch/native settle/stage/append均0。provider readiness可达但未生成；该外围门禁有效，不能据独立端口反例声称正常sidecar没有期限保护。运行中到期、retry/continuation剩余期限与owner drain仍未由本对照验证。
- 运行中到期续证：同 probe 的 `--real-provider --running-deadline`（stdio另加 --stdio）给 execute 8秒期限，但不传宿主 abortSignal；真实 Qwen 首 text 由 probe gate 暂缓返回，直到子进程实际 deadline abort。两种传输中宿主 model context 收到 deadline但无signal，gate释放前wrapper未清理；释放后close_stream使wrapper finally结束，wire保留result_unknown/DEADLINE_EXCEEDED，宿主抛AGENT_LOOP_RESULT_UNKNOWN。fetch=1/stage=1/append=0，receipt=0/pending=1，未query settle。沿用期限与early-close问题；这是受控暂停/fixture execution，不证明自然慢请求、远端仍计算、完整Loop/Gateway或宿主本有外围signal时的行为。
- 外围signal正向对照：追加 `--host-deadline-signal` 后，TCP/stdio均host signal到期变true、gate释放前响应体reader cancel=1，释放后cancel=2；证明显式宿主signal到本地body取消路径有效。fetch signal在响应头后已detach而保持false，不能据此认定取消失败。相同组合仍receipt=0/pending=1和typed unknown，归入既有early-close终态缺口；本对照没有让deadline字段自身生效，也未覆盖retry剩余期限、完整Gateway或远端停止。
- owner/规范：M12.b.1 要求 attempt deadline，module-entity-contract:300/307/609 要求端到端期限及取消接收方。调用方可同时传 abortSignal，但其存在不履行公开 deadline 字段的约定。
- 关闭条件：过期期限不发送；未过期时重试/continuation 消耗同一剩余期限；跨进程不重新计时；到期后等待原 owner drain 并保留已知 usage/未知结果。关联 CONTRACT-03/CG-06，是否拒绝不支持期限或实施期限由代码 owner 决定。

### [P2] host materialize prepared request 未传递 turn 取消信号

- 当前条款关联（P18）：M12.a.2、X04；U方法取消/输入边界。判断：不满足；双方：C host materialize／B请求、E dispatcher。复验：异步端口接收owner signal并复查；默认同步无I/O边界保留。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- C/E只读对齐：本P2限于物化delegate未收到context/signal；默认factory的callModule由server以execution controller.signal绑定，故host方法字段缺失不等于默认stdio/TCP等待不可取消。dispatcher对settleInvocation会补回execution signal，对materialize只传(prepared,candidate)，两者不可合并为同一缺陷；E读取时无该专项发布结论，复用既有PID9480而不另增编号，详见evidence首节。
- dispatcher联验（PID9480/exit0）：生产host port→dispatcher→HostModelServices/默认Router物化，owner先取消后仍返回candidate；显式异步gate fixture中owner取消30ms后仍pending，释放后返回。materializer收到2参数、无signal，fetch/stream均0。默认Router物化同步且无provider I/O，不能把fixture等待说成默认生产物化延迟或真实模型取消失败；没有运行完整Loop/stdio/TCP。
- 两端：`hostModelInvokerPort.ts:115-144` 的materialize module call未带绑定context.abortSignal；dispatcher虽构造execution context，却在materialize分支只传(prepared,candidate)，不像budget分支重注入signal。`AgentTurnCapabilities.ts:45-51`及HostModelModule/Services物化签名也只有两参数。默认`router/policy/RouterRequestMaterializer.ts`为同步cache/route/cap转换，不含provider I/O。
- 作用域/owner：M11 请求物化与 M17 host module call 的一次候选请求；host model owner 负责物化调用的取消和排空，transport 只传递 signal，不应由 context compaction 或 provider 端猜测取消。
- 复现：`model-boundary-probes.mjs materialize-cancellation` 使用公开 host model port，prepare call 收到 signal，随后 abort turn；materialize call 输出 `hasAbortSignal=false`、`aborted=false`，仍完成返回。该 probe 未发 provider 请求，缺口限于物化边界，不扩展为 provider stream 取消失败。
- 影响/限制：物化端口没有独立取消/排空交接；已取消候选仍可从该方法返回，显式异步扩展的等待不会由本路径signal终止。没有证明默认同步物化发生外部耗费、迟到候选已被提交或后续模型已发送；Loop准备后另有取消门禁，不能由局部端口结果推整turn放行。X04/X12需与真正消费方联合复验。
- 修复责任/兼容：`materialize_prepared_request` 需携带绑定 context 的 `abortSignal`（或等价取消 token）并由 dispatcher/HostModelRoutingPort 接收；取消后保留未物化/未知诊断，不应用迟到候选。不得把 host-only opaque 发送到 wire。
- 关闭条件：物化前、物化中、正常完成、拒绝和重复调用均验证 signal 送达、owner 排空和 preparation 绑定；真实 sidecar/stdio/TCP 与 compaction/recovery 交界复验，取消不触发重新路由或 provider 发送。

### [P2] host budget evaluation 未传递方法级取消信号

- 当前条款关联（P19）：M13.a.2；U方法取消/预算。判断：不满足；双方：C budget Port／E dispatcher、B消费者。复验：方法级signal和execution signal分别到count层，错误/回退来源明确。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- stdio局部正向session30539：真实生产stdio子进程/host port/default dispatcher/accounting，count真实405后受控交付等待中owner取消，宿主signal abort并回退local18/取消错误；实际cancel ACK与cancelled终帧，子进程pending call拒绝Sidecar module call aborted，未消费snapshot。宿主aborted/turns0/usage={}，生成0/sink stage0 append0。fixture loop，不代替生产Loop压缩、自然远端取消或费用账恢复；独立方法级signal缺口仍open。
- Loop消费局部正向session52265：生产AgentLoop/RequestBuilder/默认压缩策略→host port/dispatcher/accounting，count真实405后受控gate中owner取消；预算仍回退local18/state ok/取消错误，生产tryAutoCompact policy_skip，Loop随后aborted且prepare0/stream0/生成0。context准备为显式passthrough fixture；非stdio/Gateway。不能将本格回退snapshot直接推模型被放行，亦不能由owner正向关闭独立方法级signal缺口；高预算/routed/持久恢复仍未验。
- 两端：`src/agent/modules/budget/hostModelBudgetPort.ts:56-68` 接收后剥离options.signal，module call未设置abortSignal；`sidecarDefaultModuleDispatcher.ts:250-276` 会重新注入input.execution.abortSignal。方法级consumer signal与宿主execution signal是不同取消来源，不能由前者丢失推整个turn signal未到计数层。
- 作用域/owner：M13 请求预算/ provider token-count 的一次评估；budget owner 负责停止 provider count、清理等待并返回取消/估算语义，transport 只传递已绑定 signal。
- 复现：旧model-boundary-probes budget-cancellation在调用后abort，module call无signal但stub返回snapshot；不是调用前取消或真实count。session73376补生产host port→生产dispatcher→TokenAccountingRuntime三格：真实count均先完成405，再受控暂停交付；仅consumer abort时transport未abort且30ms内未settled，释放后返回local18/HTTP405错误；execution owner abort则transport abort并在释放前返回local18/取消错误。直接accounting consumer abort对照亦生效。
- 影响/限制：独立方法级取消未传递，不能证明该consumer取消后预算owner立即退出；宿主execution取消注入有效，撤回“所有turn取消都被丢失”的宽泛推断。计数取消被TokenAccountingRuntime作为estimatorError并回退local/exactfalse，是否允许调用方使用该snapshot需按上层取消门禁核对；本轮未证明迟到结果回写候选、完整stdio turn取消失败或远端计算未停止。
- 修复责任/兼容：明确方法级signal与execution signal的绑定/组合，budget port及dispatcher交接独立取消来源；核对取消回退snapshot的消费规则，保留estimatorError及非exact来源，不能因owner注入正向而忽略方法级取消。
- 关闭条件：provider count 正在等待、已取消、超时、fallback local estimate、正常完成和重复评估均有 signal 送达与 owner 排空证据；compaction sidecar/stdio/TCP 交界复验，取消不产生迟到预算候选。

### [P1] 默认 auxiliary model 调用绕过 M12 invocation audit/accounting

- 当前条款关联（P20）：M12.c.2、M13.b.1/b.2、X05；UNI01/04。判断：不满足；双方：C host services／B compaction、D工具、E装配。复验：所有auxiliary入口按call/attempt审计结算；Router stats不冒充端口账。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- emergency两summary范围：--emergency-after-cancel session83045 exit0/cold0，auto1841/reactive1074各自真实usage、不同invocation/attempt与completed/provider统计均存在，完整global/session/model冷投影合2915相同。最终candidate.result.summaryUsage仅末1074，CompactionOrchestrator246替换finalResult，不能把该候选字段当整个操作总费用账或由它断言统计丢首笔。两次summary均无sink/workspace/logicalCall/callback、stage/append0/raw缺，同runtime显式control17tokens收据完整；原P1审计/ModelInvoker结算归属交接保持，不说所有usage缺失或实测summary settle0。
- unknown提交对照仍不补账：--unknown-commit session99664 exit0/cold0，真实summary1744/104/1848在result/PostCompact及原生completed/provider统计一致，invocation49331aae-8023-4e3c-8330-c3cc0e9ef1ff、attempte64a4409-0604-4210-aa98-bf1bff144a43/cost .001028 built_in_estimate，完整global/session/model冷投影相同。summary依旧无sink/workspace/logicalCall/callback、stage/append0/raw缺；同runtime另一次显式control15/2/17有完整匹配收据。Loop typed unknown来自compaction提交确认，不等于summary调用账unknown或用量缺失；本格没有可测的summary ModelInvoker settlement交接，不补造次数或实付。
- 原生compaction真实补证：real-compaction-accounting-probe最终session13625/PID49158 exit0/cold0。SessionContextRuntimeBundle默认summary链真实HTTP200/1744+98=1842，result/PostCompact/原生stats一致；Router自动生成invocation67af0815-b76b-4ae3-96b5-0da7fd9afe96/attempt67c45987-5b81-409f-b657-14551fdcdba4并持久计入session，冷完整投影不变。因此不称summary无任何统计身份/费用记录。composition只传session/turn=compact/project/signal/isMainAgent，缺sink/workspace/parent logicalCall/attempt callback，summary stage/append0/raw缺；同runtime独立显式control有完整匹配收据。缺口为M12审计及M13端口settlement归属交接，不把缺API说成实测settlement次数0；预算fixture/原流关闭后取消，非Loop提交或stdio/Gateway/crash验收，首两probe失败保留，详见evidence首节。
- 两端：`hostModelServices.ts:43-53` 的 `auxiliary.forTurn().stream` 直接调用 `router.stream`，只传 session/turn/project/signal/isMainAgent；没有 `invocationLogSink`、workspace、run/logicalCall 身份或 attempt accounting 回调。`ToolContextBuilder.ts:38-42,82` 将该端口注入工具；`webFetch.ts:372-399` 和 `agent.ts:548-566` 直接消费它。
- 复现：真实 `createAgentSession`、stdio sidecar、fake HTTP，主模型触发一次 `web_fetch` 辅助调用。provider sends=3，模型分别为 `m`,`judge`,`m`，工具调用一次；stage/append=2、主调用 settlements=2、knownCostUsd=0.7，而 provider 报告费用为 0.3+0.2+0.4=0.9。辅助调用没有独立调用日志或结算身份。
- 责任/影响：M12 拥有每次实际 provider attempt，M13 应按明确的 logicalCall 结算辅助调用；当前辅助请求无法进入权威调用账，预算、审计、取消和 X05 聚合可能少记。不能从工具返回的 `_usage` 或 observation 事后补造账。
- 关闭条件：web_fetch、fallback agent、compaction 等辅助调用都获得明确 parent/operation/logicalCall/attempt、实际 request/response audit、一次 settlement；主调用和辅助费用归属策略明确，重复/取消/失败可诊断。

### [P2] model calibration 使用 assembled 跨 retry 累加 usage

- 当前条款关联（P21）：M13.a.1；U身份/方法，X05事实粒度。判断：不满足；双方：B calibration policy／C TokenAccountingRuntime。复验：按单实际输入校准，跨retry不累加为baseline；预算影响单独核验。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 两端：`modelCalibrationPolicy.ts:15-23` 在成功后将 `response.assembled.usage` 写入 `recordTokenCalibration`；`streamModelResponse.ts:36-57` 组装同一 logical call 的所有事件。provider 层重试会把多次 usage 合并到 assembled，而 M12 最后一次实际 request 的输入可能不同。
- 复现：真实 Router/ModelRuntime/AgentLoop，第一次发送 input=10、费用=0.2 后重试，第二次成功发送 input=20、费用=0.3；最终 calibration 为 `actualInputTokens=30, estimatedInputTokens=20`，但最终实际 attempt 输入为 20。
- 真实provider补证：上述10/20为fake HTTP；retry-calibration-real最终session22917/PID24376 exit0，两次真实Qwen请求体逐字相同、各input21/output6/total27，首响应wrapper只交付真实usage而移除text/finish以触发同请求重试。生产Loop baseline实际42/估算13、turn42/12/54，Router唯一completed/provider账仅后21/6/27。生产预算消费baseline42/13得到19，末次输入对照baseline21/13也19，因50%修正上限同截为6，本格未观察预算差值/admission影响。首session4883保留partial text导致continuation改请求，fingerprint门禁跳过baseline，probe误假定存在而exit1，不归为产品缺陷。无自然网络故障/Gateway/stdio/持久校准恢复验收，原P2保持。
- 责任/影响：M13 calibration 基线会把失败/早期 attempt 的 tokens 当作成功请求的单次输入，后续预算估算可能持续偏高；这不是最终响应 usage 与权威账缺账的同一问题，必须分别处理累计响应和单 attempt calibration 语义。
- 关闭条件：明确 calibration 以最终实际 attempt、逐 attempt 或累计 logical call 为单位；对应 estimated 输入、retry/continuation、fallback、取消和缺 usage 测试保持同一语义，不把跨 attempt 累计值静默写成单次基线。

### [P1] sidecar unknown 失败在 TurnRunner 边界被降级为普通 error

- 当前条款关联（P22）：X12、M12.c.2；R§5/6，U未知结果/投影。判断：不满足；双方：E M17／A TurnRunner、C原owner，D效果。复验：typed unknown贯穿host/公开结果，原operation核对且不盲重试。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- SDK主动取消终态漂移（相邻边界，非本unknown/TurnRunner因果、不新增编号）：matrix --responses-sdk-abort session53480/90e891 exit0。生产Query.abort成功后result()为aborted，callback signal仍false、正在进行的next仍等待；显式释放应用callback并正常返回deny后，handlePermission未复查done/terminal而向已close连接请求permission_decide，产生transport_error/Gateway WebSocket is not connected.，next catch因terminalSeen已true将finalResult覆为failed。Gateway aborted/rev54/seq53完整不变；工具0、唯一provider POST、迟到allow=false，未发生crash/unknown或callback throw。client1331-1341未abort内部controller，close1729-1736才abort；1774-1804/1224-1233与transport241-243对应此链。不同于旧外部RemoteGateway abort后Query completed投影，本格是SDK自身abort后本地结果变化；不据retryable=true暗示可安全重做，也不关闭原unknown或M13费用门禁。

- 缺旧result的恢复取消责任边：72032/24ed30真实Gateway SIGKILL后28entries/ledger incomplete/无turn_result。完整副本接生产writer/TurnRunner/真实stdio，capabilities交付前host abort，recover0，host保存aborted/usage{}/turns0并输出单turn_completed；副本冷ledger仍incomplete。与93464已有result而commit冲突拒绝的保护分开，不能由保护格推所有恢复取消都无结果保存。原run/原文件/3502tokens raw/stats不变、新POST0；不是默认Gateway自动重挂可达性或实际原历史污染证据，归现有X12未知语义相邻边界、不新增编号。

- 恢复取消经host保存的限制补证：93464/fe496f在真实unknown原transcript完整副本上接生产Jsonl writer/TurnRunner/真实stdio，使用原accepted input与原run/operation/turn。capabilities前abort后recover0，host收到aborted但保存被原turnId:result的Commit operation payload conflict拒绝，无turn_completed/return result、旧error保持；副本只追加turn_started，原transcript与unknown/receipt/pending不变、新POST0。不是Gateway自动重挂或新aborted持久污染；缺旧turn_result/不同commit身份仍待验。该保护不修复原unknown已降级为error的既有反例，不新增编号。

- 恢复取消返回边界（直接runner，未新增编号）：48758/b94a91在原真实retry-kill的同一份unknown transcript/ledger上，正常新stdio握手recover1后拒绝重做；第二真实子进程于capabilities交付前受控host abort则recover0，runner返回同session/turn的aborted/aborted_streaming/usage{}/turns0、events[]，原unknown深等/文件不变。client611在recover前检查abort并调用1464起abortedResult，未向sidecar发送execute/cancel、无模型/工具/ledger写入。此返回不构成原unknown效果已核对；未经TurnRunner/新持久化，不能写成已实测新aborted业务终态污染，后续须区分取消恢复等待与取消原operation。

- SDK应用回调异常边界（非同一TurnRunner因果，不新增编号）：--sdk-permission-error最终session47009 exit0，重放旧permission时应用handler显式抛错，SDK发送deny/remember false，实际delivered=false，却抛message含tool request was denied的permission_callback_error；Query result()为failed/该error，未继续向应用输出已到socket的final unknown。独立SDK runs.get仍interrupted/rev9/seq7、runs.result() result_unknown/recovery，run/history/3501tokens完整receipt不变/POST0/tool0。client1774-1801处理callback失败，next1224-1233对非transport异常置failed，与raw未知执行事实须分开；不将应用错误直接判为产品新回归或原执行确定失败，不关闭X12/M13，28项open。
- 官方SDK正向控制：--sdk-interrupted最终session64599 exit0，经生产reconnect_interaction从replacement web显式交接binding后，同run/同input Query收到error/result_unknown，result()返回同status及sessionId/runId；SDK transport265-283会push final.event，与GatewayWsClient不同。历史permission仍触发callback一次，实际deny delivered=false/tool0；run/history/3502tokens完整receipt不变、POST0。未交接时实际failed/interaction_reconnect_required发生在Registry前，不能误判为SDK丢unknown；未关闭本TurnRunner问题、权限恢复或M13账，28项open。
- X12/M17相邻客户端可见性（非本TurnRunner因果、不新增编号）：permission restart --kill-after-append --retry-interrupted最终session28922 exit0。整个Gateway SIGKILL后replacement对同run/相同内容只重放7个旧事件，尾为已失效permission_request；raw第8帧final=true含error/result_unknown，但GatewayWsClient220-231忽略final的event并关闭iterator，公开RemoteGateway结果无unknown/无terminal。异内容conflict，run/events/transcript/invocation文件不变、POST0/tool0/权限空，3508tokens完整raw收据仍在。RunRegistry accept215-218先返回duplicate，InProcessGateway899-902重放后return，未进入owner reconciliation；与GatewayWsConnection fallback163-169共同形成本观察。防重正向不能替代已中断运行恢复或client错误可见性，关联E-06但不宣称同一根因，28项open。
- 合并历史冷汇总续证：session34540 exit0，replacement正常退出后另一个生产reader/replay/ledger读取45entries，read/replay diagnostics=[]、旧unknown完整不变。旧11497与新11521tokens的标准usage均保留，但旧turn_result仍空，session replay只合并新11521；读取期间POST0，transcript字节/收据记录/pending不变。补M13.c.2/X05相邻跨turn汇总失败，未把它记作独立unknown根因或新增第29项，也没有旧ModelInvoker settlement恢复。
- unknown后显式新工作：retry probe --kill-retry --reopen-after-kill --next-run-after-kill最终session77276 exit0。替换Gateway先完成同run精确重放/异内容conflict，再以不同runId和独立prompt执行新turn，唯一新增真实POST/完整receipt fa141375-3db7-43a7-97fe-90fcdb64a38f与新run用量11516/5/11521一致，operation completed。旧run仍completed/model_error/usage={}，旧13events/原24条transcript前缀/旧incomplete receipt9037c284-a204-41f7-8e77-6e88511b950f及pending8eeb72e4-028d-48e1-a128-78533de8cb55保持；生产ledger恢复旧unknown完整deepEqual。该独立新turn不是原请求retry，不证明未知效果可安全重做；新工作成功不修复typed unknown降级或旧用量/结算，沿用本P1，28项不变。初版48681在finishReason completed≠probe预期end_turn处exit1，不作产品失败。
- M17相邻SDK取消终态差异（独立于本unknown因果，不新增C编号）：retry --public-stats --abort-retry --sdk-query session81238及14549均exit0。完整native final为cancelled/aborted，durable run和SDK runs.get为aborted，SDK runs.result正常返回aborted/gateway_abort；实际Query的result message和result()却status completed/finishReason aborted_streaming/usage={}。正常关闭后独立Gateway同run Query重放同一completed结果，POST0、文件不变。packages/sdk/src/client.ts748-755无条件把turn_completed映射status completed，1212-1217生成completed finalResult；RunRegistry253-254及SDK runs.result3453起按run.state识别abort。本例为已知取消而非unknown，须由SDK/Gateway投影owner单独核对，不据此修改本P1根因、ACP状态或问题计数。WS末尾重复terminal为final delivery封套，Query terminalSeen只保留一个result，durable只一条终态，不能将原始旁录两次terminal解释为重复持久提交。
- 两端：`agentLoopSidecarClient.ts:624-648,704-736,1002-1047` 在 recovered `incomplete`、无法 reconcile、传输中断或 unknown 写入失败时，部分路径抛普通 `Error`，只有 `AgentLoopResultUnknownError` 才保留未知终态；`TurnRunner.ts:320-329,924-927` 只识别 `AGENT_LOOP_RESULT_UNKNOWN`/`RESULT_UNKNOWN`，其余错误被归一化并生成普通 `turn_failed`/turn_completed error。
- 复现：运行 `tests/agent/modules/D-sidecar-unknown-failures.spec.ts` 的 8 个 failure mode，均得到 `Missing expected rejection`：recovered incomplete/unknown、ledger unavailable、execute send/acceptance lost、reconciliation/unknown write/terminal write failed。相同批次 sidecar-client/sidecar tests 另有 76 pass；失败不是依赖缺失造成。
- 真实Gateway续证：retry probe --kill-retry，两次真实Qwen HTTP200；首11491/6/11497已交付，次11564/61/11625完整到proxy但暂缓交付。SIGKILL该probe拥有的stdio sidecar并确认signal退出后释放gate，无sidecar final；原JSONL operation terminal为result_unknown/TRANSPORT_INTERRUPTED，独立生产ledger恢复同unknown，但公开run completed/model_error，标准error=agent_invalid_state/Sidecar stdin is not writable，持久turn_result error/turns0/usage={}。24entries/diagnostics=[]/文件不变，首标准usage仍11497，replay空。client704-736 catch在reconcileUnknownTerminal1040-1042抛typed unknown后吞掉它并重抛原transport error；TurnRunner320-329/924-927因此按普通错误收尾。已有deterministic反例现有真实provider/公开Gateway支持，不新增问题。
- 发送/清理限制：Gateway dispose后stage/append/receipt2/1/1、第二pending1、settlements=[]；首收据完整保留raw usage，第二仅发送前请求，不能从其stage outcome=success推为模型成功。次响应在杀sidecar后释放，不证明sidecar消费；本轮无工具副作用、自然网络故障、远端取消或Gateway进程重启验收。未自动重发，两次POST均发生在kill之前；不承诺无限期无重发或任意crash恢复。
- 冷重开/同run防重发续证：追加--reopen-after-kill，独立替换Gateway旧run仍completed/model_error、usage={}，独立ledger仍result_unknown/TRANSPORT_INTERRUPTED。同runId和原请求内容提交精确重放13条durable events，不同内容只返回conflict；新增POST0，run/events/24条原JSONL/receipt1/pending1前后逐项不变。Gateway accept892-901先查RunRegistry.accept213-219并重放已有events，未进入sidecar执行/ledger reconciliation；所以有同run幂等正向证据，却未修正unknown降级，不证明所有unknown阶段或新runId可安全重做。原Gateway正常关闭、仅sidecar曾SIGKILL，不是Gateway crash恢复验收；28项不变。
- 影响：sidecar 已接受执行但无法证明终态时，宿主可能收到“普通模型错误”并写入 turn result，掩盖 uncertain side effect，违反 X12/M17 的 fail-closed 和禁止重做约束。该问题与 transport 发送/ledger 本身的失败原因分开；核心是 typed unknown 没有跨 TurnRunner 边界保留。
- 关闭条件：所有 accepted/unknown、recovery unavailable、ledger write failure 和 transport interruption 都统一保留 `AGENT_LOOP_RESULT_UNKNOWN` 或等价不可伪造终态；测试确认无 `turn_completed`/durable turn_result，且 host reconciliation 成功时才发布已知终态。

### [P1] M18 标题与 prompt suggestion 的模型调用绕过 M12/M13 审计与结算

- 当前条款关联（P23）：M12.c.2、M13.b.1/b.2、X05；UNI01/04。判断：不满足；双方：A M18／C ModelRuntime、E装配。复验：title/suggestion各有调用身份/账/审计；候选仍非业务必需提交。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 两端：`src/session/title/SessionTitleGenerator.ts:55-100` 和 `src/session/prompt/PromptSuggestionGenerator.ts:33-65` 直接调用注入的 `ModelRuntime.complete`；生产装配 `src/cli/ProjectSessionRuntimeBundle.ts:499-507` 只传 `runtime.model`。请求 metadata 只有 purpose/sessionId/turnId，options 只有合并后的 signal，没有 `ModelRuntimeOptions.invocation`、workspace/logicalCall/attempt 回调或 M13 settlement。
- 责任/边界：M18 只拥有候选生成与 metadata/UI 投影；模型实际请求仍必须经 M12，M13 必须按独立 logical call 结算。该路径不同于 `hostModelServices.auxiliary.forTurn` 的工具辅助调用，不能合并为同一个缺口或从主 turn 账推算。
- 复现：`model-boundary-probes.mjs post-turn-model-accounting` 使用 source TS provider stub，标题和 suggestion 各发送一次；两次 `calls` 均 `signal=true, hasInvocation=false`，`settled=0, staged=0, appended=0`，但均返回有效结果。结果：实际 provider request 有两次，M12 invocation sink 与 M13 accounting 看不到任一请求。
- 真实Gateway/provider标题补证：restart probe `--receipt-identity --title-owner=observe` 经应用factory注入同一原生标题provider和ModelRuntime.complete透传观测；purpose=session_title_generation、hasSignal=true/hasInvocation=false，实际Qwen返回usage320/12/332、finishReason=stop。其完整system prompt与透明转发额外非流式HTTP200 POST对应，另有主流式工具请求，最终仅主调用receipt=1/pending=0。`--title-owner=suppress`返回null且不调模型的替代provider对照使POST从2降1、主收据仍1。明确加强原生标题分支，不代表真实suggestion、生产任意provider、费用hook或完整结算验收；观测factory不注入invocation，也不替换实际请求/响应。
- 真实suggestion补证：permission matrix `--receipt-identity --suggestion-accounting --request-suggestions --case=allow` 通过sdkSessionConfig.promptSuggestions=true启用，标题替代provider返回null。两次真实主stream均有receipt，第三次nonstream HTTP200的system prompt符合原生suggestion生成器，provider usage158/14/172；WebSocket收到同文本prompt_suggestion后turn_completed，但第三请求无匹配收据，run usage={}。省略SDK开关对照仅两次stream、无suggestion。先前误放顶层开关的开发运行不是有效启用，不据此报产品缺陷；本轮仅成功allow路径，取消/超时/跨重启账仍未验。
- suggestion受控取消补证：同模式追加 `--suggestion-abort`，第三次真实上游complete已完成且usage155/13/168，由转发gate暂缓响应；公开abortTurn使Gateway侧HTTP连接在gate释放前关闭，generator记录provider_error取消原因，未投递prompt_suggestion。最终主run仍completed/usage={}，两条主收据不变，第三调用无匹配收据。只证明本地辅助请求等待的取消，不证明远端计算停止；主回答完成后的终态语义不新增P项，真实自然慢请求/超时及跨重启结算仍未验。
- 影响：自动标题与 opt-in suggestion 的 provider usage/cost、取消、超时与失败没有权威 request/response audit 或调用结算；预算、X05 聚合和 provider lifecycle 可能少记。异步候选失败可降级不改 turn result，但不能以“不是对话消息”免除实际 provider attempt 的审计。
- 修复责任/兼容：M18 provider 接收宿主绑定的 M12 auxiliary/model port 或等价带 invocation identity 的服务；为每次候选生成分配 parent turn、logicalCall、attempt、purpose 和取消/期限，并将 settlement 归属策略写明。保留候选任务独立于 transcript 的语义，不把 title/suggestion 注入 Context 或助手历史。
- 关闭条件：native title、custom title provider、prompt suggestion 的成功/解析失败/超时/取消各产生一次真实 attempt audit 和一次 M13 settlement；主 turn 与附属调用账可分别查询、重复/迟到结果不重复结算；真实 session composition 与 stdio/TCP/外部 provider 边界共同复验。

### [P1] EdgeClaw memory 的模型请求绕过 M12/M13 和 turn 取消

- 当前条款关联（P24）：M12.b.1/c.2、M13.b.1、X05；U Memory/取消/UNI01。判断：不满足；双方：B Context／C memory模型、E provider scope。复验：直发请求进入统一调用边，signal/后台工作/close范围明确；capture建议性不变。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 实际permission等待关闭补证：reconnect probe --include-usage --dispose-pending首轮session52528 exit1，registry disposed后afterTurnCompleted→memoryMaintenance.schedule→resolveRuntime产生未处理拒绝。session90655显式--dispose-diagnostics监听后exit0，await local.dispose 462ms返回，同错误仍在；原WS正常收到aborted，pending空/工具0，独立Gateway同run/events、POST0/文件不变。该回调本身async（GatewayRuntimeRefreshBundle113-131），createLocalGateway1483直接返回Promise，而InProcessGateway1788仅按void调用、未await/catch；不是同步throw阻断1793后workspace release的动态证据，也未证明启动过memory模型请求。沿用本P1关闭owner范围及M17/E相邻责任，不增P-heading、不关闭问题；诊断监听改变进程退出策略，不作正常关闭验收。
- 取消后下一turn/迟到状态补证：--gateway-recall-next-turn，session17026 exit0先观察错配，扩展session63544 exit0以原生listCaseTraces及独立进程冷读确认。旧recall pending且fetch未取消时，下一turn已完成自己的retrieval并进入真实主响应等待；释放旧recall后再完成主响应，持久case trace保存query Hello./retrieval.trace.query Hello.、assistantReply C_MEMORY_NEXT_OK、status completed，覆盖了应归属新query的pending记录。EdgeClawMemoryProvider99仅按session写pendingRetrievals，无取消后检查；capture210-235按session取出并删除，组合旧query和当前assistant回复。新run completed/usage11493/5/11498及唯一主success receipt正向，两个recall254/12/266与298/12/310无收据；旧run仍aborted/usage={}，冷重开没有修复case trace或补账。本事实是持久观测归属错误，未证明Context污染/非空记忆晚到注入，不将trace作为权威receipt；沿用本P1，不新增编号。
- 真实abortTurn/SDK/冷读补证：同probe --gateway-recall-abort，初版session87518 exit0仅覆盖取消断点；扩展session19219 exit0。真实recall响应body gate中service signal已aborted、fetch signal未aborted，200ms后retrieve pending但turn及abortTurn均settled。官方SDK经真实WS已读aborted/result gateway_abort，显式游标2+1连续到seq3，尾页空；释放body后原recall完成none，唯一HTTP200/usage254/12/266。run aborted/revision4/lastSeq3/usage={}，无invocation或pending文件。正常dispose后独立进程重开同root，旧run/events逐项一致、SDK reattach为aborted并从seq2取回终态，同run精确重放3事件、异内容conflict、新POST0，仍无收据。memory无可查询settlement身份，费用未知，不报settlement=0；本次无主provider POST、不据默认stdio配置宣称sidecar已执行，不把RunRegistry重放或旁录tokens当持久费用恢复/远端计算取消。
- 两端：`src/context/memory/createEdgeClawMemoryProviderFromConfig.ts:42-111` 在生产可选 memory 装配中创建 `EdgeClawMemoryService`；`src/context/memory/edgeclaw-memory-core/src/core/skills/llm-extraction.ts:2184-2450` 直接解析 provider/base URL/API key 并调用全局 `fetch`。`callStructuredJson` 自己创建 `AbortController`、timeout 和最多三次 HTTP retry，`MemoryResolver.retrieve` 的 signal 只传到 service，未进入 extractor 请求参数；该调用没有 `ModelRuntime`/`ModelInvokerPort`、logicalCall/attempt、invocation sink 或 `settleInvocation`。
- 责任/影响：Memory provider 可以拥有条目和后台任务，但 M12 仍拥有实际 provider request/attempt；当前 retrieval/indexing/dream/profile 等 memory LLM 请求不在 PilotDeck invocation audit/accounting，provider usage/cost、retry attempt、取消和超时无法进入 M13。`DefaultContextRuntime.captureTurn` 将捕获失败降级为不影响 turn，这不等于模型请求已被审计或取消排空。
- 原source review限制：当时没有安全可用的真实provider配置，仅确认direct fetch/request/response、response-format fallback和retry分支，未作网络复现。该历史范围由下述Qwen独立场景补充，不倒改原运行记录。问题只在启用EdgeClaw LLM memory时可达，不能用主turn、auxiliary、M18或public-host probe代替。
- retrieve取消补证：同probe --retrieve-abort，session7906 exit0，生产工厂provider.retrieve(signal)到原service.retrieveContext的signal身份相同。真实body gate时caller.abort后150ms，caller/service signal均aborted，实际fetch signal独立且未abort、operation仍pending/model_response0；释放body后返回memory_context_empty、retrieve telemetry success，无warning/error。实际POST200/usage229/19/248，无invocation收据。模型原文为query/recent_messages对象、缺route，经normalize回退none，非模型明确选none。补强本问题取消传递断点，不代表AgentLoop整turn取消、非空记忆晚到注入或远端计算取消。
- recall gate归因补证：同--gateway-turn-close session73355 exit0，被动wrapper调用原decideFileMemoryRoute，记录query Hello./route none/completed；真实wire中专属system prompt和user JSON query匹配，POST200/usage254/12/266。主turn completed/usage11475/10/11485，唯一receipt 000b3c2d-6318-48bd-8b7f-7b35e967a916匹配主stream；recall gate与分类583/18/601均无匹配收据。源码reasoning-loop444→llm-extraction2877起对应实际调用；route none不意味着未发送或已知零费用。上一轮26897的unknown purpose保持历史，本轮新证据才确认归属；未证明实际内容召回、cache/retry/取消或冷恢复。
- 真实turn/关闭补证：同probe --gateway-turn-close，session26897 exit0。Gateway submitTurn原生stdio sidecar、真实主模型完成，run completed/usage11476/10/11486，主receipt bf955ca6-0406-49ae-8386-818a19ae56f9/logicalCallId c-memory-real-turn:model:1/success完整，body与主stream wire逐字一致。原生turn finally启动维护（旧seed/anchor为fixture），未直接调用afterTurnCompleted；await local.dispose完成126ms后维护仍pending/signal未abort，释放分类body后ERR_INVALID_STATE/database is not open，宿主诊断。真实POST3：另一个未归因nonstream254/12/266、主stream、分类nonstream583/18/601；唯一receipt只匹配主stream，不将另外两笔归入其账或推定实付。补实际turn可达性，非HTTP/SDK/权限或冷账恢复验收；首轮session58281总请求数3≠2为probe错误，不计产品失败。
- local Gateway dispose补证：同probe --local-gateway-close，session26717 exit0。原生createLocalGateway配置memory，未替换memoryProviderFactory，直接调用gateway内部已装配afterTurnCompleted回调；旧anchor使native due条件启动维护。await local.dispose完成109ms后operation仍pending/fetch signal未abort/classification未完成；释放真实body后classification完成、维护ERR_INVALID_STATE/database is not open，宿主stderr有maintenance failed。唯一POST200/旁录usage583/18/601，无invocation收据。此为真实宿主dispose与直接触发回调的联验，未运行实际对话turn/HTTP/SDK，不将空probe telemetry数组当作宿主无诊断；沿用本P1。
- 生产维护owner补证：同probe --maintenance-close，session44358 exit0。ProjectMemoryBundle原生stage、controller.schedule→实际安装service.runDueScheduledMaintenance；显式autoIndexIntervalMinutes1/旧anchor使native due条件成立。真实body暂停时await bundle.dispose已完成，103ms后operation仍pending/signal未abort；释放body后model_response success、ERR_INVALID_STATE/database is not open，controller trackError及diagnostic各1。唯一POST200/旁录usage583/18/601，无invocation收据。controller的inFlight未参与bundle关闭；createLocalGateway805、GatewayRuntimeRefreshBundle131与ResourcesBundle430存在生产接线，但本轮未实际运行完整Gateway turn/dispose。不新增P项，不把错误诊断说成完全丢失。
- close排空补证：同probe --factory-close，session31918 exit0。实际工厂capture→flush收到真实HTTP200首字节后gate暂停body，显式service.close同步返回；105ms观察flush仍pending/fetch signal未abort/model_response0。释放同body后仍产生model_response，随后flush以database is not open/ERR_INVALID_STATE结束并有heartbeat warning，POST1/旁录usage583/18/601/无invocation收据。service close只关闭repository，未等待本次flush；沿用本问题owner排空责任，不新增P项。不证明自然网络慢、远端取消、Gateway dispose或所有memory消费者均会并发close。
- 生产失败/fallback补证：同probe --factory-error，session15707 exit0，工厂/实际安装lib的capture→flush向真实vLLM发送两次缺失模型请求，均404/NotFoundError，第二次请求恰为首body删除response_format，不是retryable网络重试。分类catch产生1条error telemetry/1条fallback warning，未产生model_response；flush仍capturedSessions1/failedSessions0/writtenFiles0、pending清空，第二次flush不再发送。无invocation收据；索引状态把fallback当已处理，不等于分类成功、没有错误诊断或M13结算成功。用量缺失不能补零，沿用本P1，不另立产品降级策略问题；错误后持久attempt、分类失败重试策略与账恢复仍需分别验收。
- 生产工厂/索引补证：同probe --factory-index，session13898 exit0，实际createEdgeClawMemoryProviderFromConfig加载pnpm安装的edgeclaw-memory-core/lib/index.js，没有build。provider.captureTurn产生pending session1，service.flush实际POST1/HTTP200/usage583/18/601，capturedSessions1/failedSessions0/writtenFiles0，pending清空；第二次flush captured0、POST仍1。目录仅control.sqlite，无invocation收据。实际安装lib/core/skills/llm-extraction.js1873直发fetch、1888清timer、1958读JSON；lib heartbeat507调分类/700标indexed。补上工厂和capture→flush分类分支，不能由index标记/无重复POST推M13账去重；stored-memory创建、retrieve/dream、完整turn、取消/重启结算仍未验。此前source-TS运行的工厂限制保留为历史范围。
- 真实分类补证：real-memory-classification-probe.mjs session45852 exit0，直接导入source-TS EdgeClawMemoryService，临时DB/显式llm配置指向SSH真实Qwen，调用服务暴露的extractor.classifyMemoryTurn。唯一nonstream/json_object POST HTTP200，原响应usage583/18/601、finish_reason=stop，分类shouldStore=false/labels=[]，无warning/error，telemetry仅index model_request/model_response。设置PILOTDECK_STORAGE_ROOT后递归服务目录仅control.sqlite，无invocations.jsonl/pending；接口无invocation sink或settlement参数，不能将该环境变量当有效sink注入或声称实测settlement=0。结合直发fetch源码补强本问题；不证明PilotDeck工厂所引用lib已重建、完整index/retrieve/turn、取消/失败/重试/跨进程或实付费用。
- 响应body期限补证：同probe --body-timeout，session57640 exit0。真实HTTP200原body仅交付首字节，受控暂停剩余部分；timeoutMs5000，fetch返回后6027ms调用仍pending、其signal未abort、model_response0，释放原body后才完成，单POST/usage583/18/601/无warning或error。executeOnce2342起在fetch返回headers后于2359清timer，payload=response.json在其外2431等待，因此当前本地期限不覆盖body。沿用本问题的超时/owner退出责任，不新增P项；不推断永远悬挂、自然网络故障、远端取消或turn取消动态复现。
- 修复责任/兼容：将 memory 的模型调用绑定到宿主提供的 M12-capable service，或定义等价的 memory invocation owner，为每次 retrieval/indexing/background operation 分配 parent scope、logicalCall、attempt、request/response audit、取消/期限和一次 M13 settlement；保留 memory 的建议性 capture 语义，不把捕获成功伪装成 turn receipt。
- 关闭条件：retrieve、capture/index、dream/rewrite 的成功、响应格式 fallback、provider retry、失败、超时、取消和 close/后台排空均能查询实际 attempt 与一次 settlement；取消 signal 到达实际请求，重复/迟到结果不重复计账、不覆盖新turn的pending/观测归属；无凭据或禁用 memory 时明确降级且不宣称 provider 验收。

### [P1] public host 模型端口绕过 M12 invocation audit/accounting

- 当前条款关联（P25）：M12.c.2、M13.b.1/b.2、X05；UNI01/04。判断：不满足；双方：E public host/Gateway／C ModelRuntime。复验：公开HTTP/stream主成功、拒绝、断连均有声明的调用账/审计与关闭。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 真实provider错误补证：同probe --provider-error，session49179 exit0。临时配置catalog声明C_AUDIT_MISSING_MODEL，通过本地prepare后真实vLLM返回HTTP404/NotFoundError/param=model；未改写请求或响应。Gateway HTTP200/NDJSON同生产model均为request_started/error，error code=model_not_found/status404/retryable=false/raw保留原JSON；唯一POST，正常iteratorClosed/signalAbortedAtClose=false，无usage/message_end。显式sink/storage、dispose后stage/append/receipt均0/0/0。补齐该实际provider拒绝分支的审计反例，非本地未发送拒绝；未测429/5xx/认证或媒体错误，未证明usage已知零、实付或settlement计数。沿用本P1，不新增编号。

- 真实空闲超时补证：同probe --idle-timeout，session59270 exit0。实际Qwen HTTP200完整响应由proxy旁录，首text交付后暂停尾部；客户端不主动abort，budget.timeoutMs=5000传为streamTimeoutMs，生产模型和客户端同序request_started/message_start/text_delta/error，code=timeout/raw.name=StreamIdleTimeoutError/streamInterruption.phase=text，无usage/message_end。gate释放前iteratorClosed和模型侧连接closed为true，iterator finally时signalAborted=false，HTTP收尾后宿主signal才abort；客户端正常读完NDJSON。唯一POST、proxy独有20/5/25不算运行时已报告usage，stage/append/receipt0/0/0且dispose后不变。补齐受控idle-gap局部证据，不是provider错误、自然慢网络、远端计算取消、全资源排空或M13恢复验收；沿用本P1。

- 两端：生产装配 `src/cli/createLocalGateway.ts:1506-1521` 的 `getPublicHostCapabilities` 将 `createActiveRuntimeModelPorts` 接入 `createRuntimeHostCapabilityProvider`；`src/composition/activeRuntimeModelPorts.ts:147-158` 的 `stream` 直接调用 `runtime.model.stream`，只转交 public host 的 signal 与本地 `streamTimeoutMs`，没有 `ModelRuntimeOptions.invocation`、logicalCall/attempt 身份或 M13 settlement owner。
- 可达边界：该 port 由 `GatewayServer` 的 `/api/module-host/call` public host transport 暴露，`model_stream` 经 `publicHostRuntimeAdapter` 进入同一生产模型端口；不是仅存在于未装配的测试 helper，也不等同于 `hostModelServices.auxiliary` 或 M18 title/suggestion 调用。
- 复现：`model-boundary-probes.mjs public-host-model-accounting` 通过同一 public runtime adapter 链调用 `model_stream`，fake ModelRuntime 实际发送一次并收到 `signal=true`、`streamTimeoutMs=1234`、`hasInvocation=false`；`staged=0`、`appended=0`、`settled=0`，响应状态 200。调用 owner 没有挂载审计或结算 sink。
- 真实HTTP补证：`real-public-host-accounting-probe.mjs` session33351 exit0，createLocalGateway注入真实counted JsonlInvocationLogSink并配置PILOTDECK_STORAGE_ROOT；startGatewayServer显式接local.getPublicHostCapabilities resolver，与pilotdeck.ts221的接线一致。认证POST /api/module-host/call/model_stream实际Qwen HTTP200、NDJSON usage20/5/25与透明proxy原始SSE一致，modelHeader Qwen3.5-27B/providerHeader audit；被动wrapper原样delegate生产runtime.model.stream，观察hasSignaltrue/timeout45000/hasInvocationfalse，stage/append/receipt0/0/0。同一model和sink、相同request body显式invocation对照20/5/25、1/1/1，success完整receipt f6e43ace-e8c9-4b05-910c-b1e094a2a704/request-response逐字匹配wire，故sink/scanner正常。未调用Session/sidecar/Router settlement，不将缺receipt直接写成实测settlement计数0；原stub settled0也只是未挂载owner的计数。取消/失败/全CLI启动/部署仍未验，沿用本P1。
- 真实断连补证：同probe --disconnect，session20064 exit0。实际Qwen HTTP200完整响应先到proxy，gate只向模型交付到首text；客户端收到request_started/message_start/text_delta后abort。gate释放前宿主signalAborted=true、生产model抛AbortError/iteratorClosed=true、signalAbortedAtClose=true、模型侧HTTP下游closed。未交付usage/message_end；proxy独有usage20/5/25不算运行时已报告用量。配置sink/storage仍在，但stage/append/receipt0/0/0，Gateway dispose后保持；补本地取消/排空局部正向证据和审计负向证据，非远端计算取消、自然慢请求、Session/sidecar或费用恢复验收。不新增问题，沿用本P1。
- 责任/影响：M12 仍拥有 public host 实际 provider request/attempt，M13 应按 public operation 的 parent/profile/request/logicalCall 结算；当前 public host 请求的 provider usage/cost、取消、超时和失败无法进入权威调用账，X05 聚合可能少记。该问题与 auxiliary、M18 候选调用分开登记，不能从主 turn 或 transport response 推算。
- 修复责任/兼容：public host model port 必须绑定 M12 invocation-capable model service，或在等价 owner 中为每次 `model_prepare`/`model_stream` 分配稳定 request、logicalCall、attempt、purpose 与取消/期限，并将一次 settlement 接入 M13；selection/validation/NDJSON wire contract 保持不变。
- 关闭条件：native public host 的 prepare/stream 成功、provider error、超时、取消和重复/迟到响应各有实际 attempt audit 与一次 settlement；request 与 profile/tenant/actor 关联可查询，重复调用不重复结算；真实 Gateway HTTP 边界与 stdio/TCP/外部 provider 共同复验。

### [P2] sidecar 终态后保留 delivery-chain 条目

- 当前条款关联（P26）：X12模型交接；U本地状态/生命周期/UNI07。判断：不满足；双方：E M17 server／C模型stream消费者。复验：terminal、ACK/TTL和detach后delivery-chain回收/保留规则统一，不称无限泄漏。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 两端：`src/agent/modules/transport/agentLoopSidecarServer.ts:259-260` 为每个 accepted stream 创建 `streamDeliveryChains`；`648-665` 只替换已完成的 Promise，`421-448` 执行终态和 `667-671` 连接断开只清理 `streamConnections`，没有删除对应 delivery-chain。`serve()` finally 只在 `203-208` 标记连接关闭、detach 并等待 active executions；当前 server 没有公开 dispose 方法，`streamReplayStore` 的终态 TTL 也不触及该 Map。
- 复现：`model-boundary-probes.mjs sidecar-delivery-chain-cleanup` 通过真实 `AgentLoopSidecarServer` source TS server 执行 3 个已终态 stream，随后关闭输入并等待 `serve()` 返回；输出 `terminalEvents=3, streamConnections=0, deliveryChains=3, serveReturned=true, serverDisposeMethod=false`。连接映射和 active execution 已收束，但每个终态 stream 的 delivery chain 仍由 server 持有。
- 责任/影响：M17 server 负责 transport delivery-chain 的生命周期；replay store/operation ledger 不拥有该 Map，M12 provider 也不能补清理。长生命周期 TCP sidecar 的每次 turn 都会保留一个 Promise 链，造成可累积的资源/内存占用，并可能保留闭包中的 connection 引用。该问题与 replay event TTL、unknown 终态和 close_stream 失败分别计账。
- 修复责任/兼容：在已发送终态且 delivery chain 排空、连接断开或 replay 条目过期时，按 streamId 幂等删除 chain；重连期间不得提前删除仍可能发送/重放的链。保留发送失败后的 replay/unknown 语义。
- 关闭条件：正常成功/失败/取消/unknown、serve 返回/连接断开、断连重连、ACK/TTL 到期及重复 close 均有界释放 `streamDeliveryChains`；释放前不丢失待发送事件，释放后不接受旧 stream 的发送；长生命周期 server 的 Map 大小与活跃/未过期 stream 数有界对应。

### [P1] 自动 compaction 在取消后仍接受迟到 summary

- 当前条款关联（P27）：M12.a.2/c.2、X04；U异步revision/取消，R Context候选。判断：不满足；双方：B M08/context compaction／C summary调用、E RPC。复验：summary返回复查signal/revision；候选/实际commit分开，Loop已抑制场景保留。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- routed取消消费补证：--routed-cancel session56350/PID67746 exit0/cold0，fixture prepare改变窗口8192→4096，pre_route skipped/routed真实summary1835关闭后abort；context仍返回full候选，summary无signal。物化fixture四次中最后一次owner已abort/含summary7messages，为预算预览；Loop compaction提交0、主prepare1/stream settle0/无continuation，独立3entries冷replay保留原12messages及aborted终态，统计1835完整冷读相同。补routed分支的候选阻止提交正向，signal/预算预览取消边界仍在；不是自然路由/异步物化排空或迟到replacement持久污染，28项open。
- emergency新增发送反例：--emergency-after-cancel session83045/PID65628 exit0/cold0，首真实auto summary1744/97/1841原生关闭后受控owner abort；预算fixture保持高，随后reactive summary956/118/1074在ownerAbortedAtStart=true时仍启动/hasSignal=false并成功。两次标准usage/原生统计完整冷读合2915，第二PostCompact cacheReset=true；context返回reactive/full候选。Loop最终aborted、compactCommits及主调用0/无continuation，独立3entries冷replay保留原12messages，故不是实际replacement持久污染。本例证明已取消后新增真实summary调用，不仅是取消前调用迟到返回；与此前等待格上游在abort前完整不同。预算显式fixture，不推自然触发/远端取消或emergency micro/head truncate/routed已验，沿用本P1及28项open。
- transcript恢复原语正向：--unknown-commit-recovery session75202/PID63443 exit0/cold0，真实summary1843、Loop typed unknown/无主调用。独立新进程新writer按磁盘原operationId/input调用commitTranscript，恢复receipt84d045a4-98eb-4f58-a342-8878dc7e04d1/operation911fee98-ff18-43ec-a771-50495eb058da/entrye91af3d5-326d-4f16-b6cc-8cd6856cc18c且confirmation=entries，完整收据等原写入事实；重复相同、save0、同writer及全新writer均拒绝异payload、三文件不变。这是直接原语查询，未修复signal/候选接受、未把原Loop unconfirmed状态清除，也未运行默认Session或Gateway恢复；不能从本P1推transcript无任何恢复原语，28项open。
- unknown确认局部正向：--unknown-commit session99664/PID60957 exit0/cold0，owner未abort、真实summary1848；生产writer写完唯一snapshot/entries receipt后，受控host返回同receipt/unknown，Loop抛AGENT_LOOP_RESULT_UNKNOWN并保留receipt34530cb8-93fa-4ef4-9077-9aac138a723c/operationbd4c6f27-3310-45c8-bafd-ad9c44243f93/entry0361dcb1-76f4-4bb3-88f3-56e3f61549a4，主调用0/无普通terminal或continuation。独立3entries冷读仍接受同13条完整snapshot/无turn_result，这是replayBeforeTurnCompletion策略而非业务owner核对；动态未直接观测live store，requireConfirmedCommit先于store.apply仅由源码确认。本格为已知实际写入后的受控不确认，不是自然transport丢确认、写失败/crash或恢复owner验收；不关闭本P1 signal/候选接受及X12既有传播问题，28项open。
- 已提交取消正向：--cancel-commit session53609/PID58676 exit0/cold0，真实summary1845，host在abort前实际写完snapshot/entries receipt并gate确认返回；abort后100ms Loop pending、boundary1/result0，释放后aborted但最终13条role/content等已提交candidate。独立4entries冷重放同snapshot/receipt af589c57-0da2-4554-b56b-ef1db23cf794及operation a48e32d7-f23c-4891-b838-8c90f1a0bde4、主调用0/continuation0。此时保留确认事实正确，不是取消后新提交迟到candidate；不要求回滚已提交边界。仅此写完未返确认窗口，unknown/写失败/transport/crash仍未验，沿用本P1。
- 等待/排空补证：同probe --cancel-waiting session17346/PID57159 exit0/cold0。真实HTTP200完整响应在交付gate中owner abort，100ms后summary无signal/fetch未abort、Loop及candidate均pending；释放后1858tokens/compacted full，但Loop aborted、compactCommits及主调用0、原12messages及独立3entries冷读不变。outer abortable的拒绝不能结束policy finally对generator cleanup/eventPump completion的等待；补本P1执行信号/排空边界，不能称提交污染或无限悬挂。上游响应在abort前完整，不推远端计算继续、自然生成取消或全部transport；统计completed/provider保留真实1858，不因turn取消抹账。
- 完整Loop消费修正：同probe --loop-consumer最终session67846/PID55107 exit0/cold0，真实summary1848/context返回full，原流关闭后受控abort；Loop compactCommits0/主prepare stream settle0、无continuation，最终及3entries独立冷replay保留原12messages，aborted/usage{}。LoopPluginRuntime190-225在next结果后先检查原signal再applyEffect，故撤回“context返回迟到candidate即会提交replacement”的无条件推断。同时snapshot362-366剥离execution，policyPlugin calculationFrame未补回，compactionPolicy读取execution.abortSignal为undefined，真实summary hasSignal=false；与直接context格signal原样传递不同。本格是关闭后取消/受控预算，未测生成中等待排空或已提交写入race；首sameSignal误断言exit1保留，不新增P项。
- 真实summary/装配补证：real-compaction-accounting-probe最终session13625 exit0/cold0，默认SessionContextRuntimeBundle→native context/Router→真实Qwen1842tokens；native iterator及completed统计结束后、wrapper返回done前受控owner abort，仍PostCompact success/返回compacted full/summaryGenerated且messages含原生summary。signal已原样传到Router，不能归因为signal缺失或生成中取消失败。预算评估fixture前两7800/8192后3900/8192，真实pre1116/post1120，不推自然触发/压缩有效；未执行Loop replacement或durable边界，已返回candidate事实与实际提交分开判定。补本P1真实可达性，沿用28项，不新增问题。
- 两端：`src/context/compaction/CompactionEngine.ts:191-455` 将summary结果直接组装；`CompactionOrchestrator.ts:166-257`在summary返回后没有复查abortSignal，继续返回compacted候选。`compactionPolicy.ts:25-58`计算器可yield loop_compact/turn_continued，但LoopPluginRuntime先检查原signal再应用effect，本轮已取消时未提交。另有policy snapshot→calculationFrame→context的signal缺失，不能与直接context候选接受或server RPC等待取消混为同一边。
- 实体/scope：自动 compaction 的 summary candidate、ContextStore replacement 与 durable compaction boundary。取消是 M06/turn owner 的控制信号，M12 summary owner 必须在接受候选前确认 signal；manual controller 的 post-call `throwIfAborted` 只覆盖手动持久化路径，不能补上自动路径。
- 复现：`model-boundary-probes.mjs auto-compaction-cancellation` 使用真实 `DefaultContextRuntime -> CompactionOrchestrator -> CompactionEngine` source-TS 链；summary 在 `text_delta` 后 abort，仍返回 `{"aborted":true,"resultType":"compacted","tier":"full","summaryGenerated":true,"hasLateSummary":true,"evaluations":2}`。因此取消后的迟到 summary 已进入 replacement candidate；该 probe 未把 loop persistence 伪装成已执行，实际 candidate acceptance 已在 Context runtime 返回值中成立。
- 影响/限制：context会返回取消后的summary候选，默认policy的summary请求未收到原execution signal；但已验证的完整Loop会拦截本取消时点的候选，未覆盖工作窗口、未写durable边界、未发送主模型。生成中等待/cleanup及其他consumer、routed/emergency和commit已开始后的责任仍待验证，不能把局部context行为当作实际持久污染。manual write race、summary accounting和ordinary model cancellation分别判定。
- 修复责任/兼容：在 orchestrator 接受 summary、snip、emergency candidate 前统一执行取消检查；取消后的结果必须丢弃并保持原消息窗口，或返回明确 aborted/unknown 结果，不能以普通 summary failure 降级。Loop 只在未取消且 candidate 已确认后发 `loop_compact`/`turn_continued`。
- 关闭条件：auto pre-route/routed/emergency的summary stream、返回后与budget重评估边界均传递执行signal并明确候选接受规则；未提交候选在取消后不得新提交replacement或公开continuation，正常只提交一次。commit已开始/已确认时必须排空并保留receipt及正确Context投影/unknown核对，不能因取消删除已确认事实。完整Loop本时点拦截是局部正向，其他时点/transport/consumer仍需联合复验。

### [P2] OpenAI 适配器保留空 tools，导致当前 Qwen/vLLM 无工具请求失败

- 当前条款关联（P28）：M12.a.2当前Qwen/vLLM profile；普适规范解释证据不足。判断：当前Qwen/vLLM兼容不满足，普适规范解释证据不足；双方：C OpenAI request／B request policy、服务profile owner。复验：声明empty tools策略并重验stream/complete四格；不直接宣称所有OpenAI端点违例。原证据/关闭条件继续保留，见[条款矩阵](coverage.md#current-conformance)。

- 两端：`src/agent/request/DefaultRequestPolicy.ts:25-35` 将过滤后的工具目录映射为数组，零工具得到 `tools:[]`；`src/model/protocol/canonical.ts:247-252` 允许可选工具数组，`src/model/request/validateModelRequest.ts:47-49` 接受空数组；`src/model/providers/openai/request.ts:85` 直接 map，序列化保留空数组而省略 undefined。
- 实体/scope：合法零工具 canonical request 到 OpenAI-compatible wire request。上一轮真实 Gateway 的 `allowedTools=[]` 已到达该400；本轮最小对照将其他请求字段固定，不把失败归因于 suggestion 或 permission decision。
- 复现：`real-provider-wire-usage-probe.mjs --empty-tools` 对 stream/complete 各执行空数组和省略字段两格，真实 Qwen3.5-27B/vLLM 的四次POST各有一条收据；同方法请求除 tools 外 deepEqual。两格空数组均HTTP400，明确要求省略空 tools，normalized retryable=false、provider_error/responseComplete=false；两格省略均HTTP200/success/responseComplete=true，complete usage=21/6/27。
- 责任/影响：M12 adapter 应实现 canonical 零工具语义到目标协议的兼容序列化。当前合法无工具 turn 可在生成前失败，X04 请求转换未闭合；错误收据落盘是正向控制，不消除兼容缺陷。范围只确认当前实测 Qwen/vLLM，不推断全部 OpenAI endpoints，也不将provider usage当作实际扣费。
- 修复责任/兼容：在目标适配器统一处理空工具目录，并与 toolChoice 的无工具语义保持一致；调用者不应必须保留不可用的虚设工具才能完成零工具请求。
- 关闭条件：当前真实 provider 的 stream/complete 空数组与省略字段均可完成合法无工具请求；Gateway `allowedTools=[]` 正常完成且不执行工具；非空工具、显式 toolChoice、请求收据 body 与实际发送一致性保持正确。其他协议/provider 需按各自合同验证，不自动继承本轮结果。

| 边 | 两端与事实 | 确认/失败/取消/重试责任 | 当前状态 |
| --- | --- | --- | --- |
| X04 | M11 canonical/context revision -> ModelInvokerPort.prepare -> Router materialize -> streamModel provider attempt | M11 固定来源；M12 固定实际请求及 attempt；不得反写 Context | request-projection/trace-roundtrip 正常链通过；judge 审计/取消与 generation 绑定失败，来源全链待验 |
| X05 | M12 attempt accounting -> M13 settleInvocation -> Loop turn 聚合 -> Session projection | M13 去重调用账；turn/session 只聚合；缺 usage 保留不足 | stdio/TCP 实进程确认缺账；Anthropic/judge/A-USAGE-001 open，失败 |
| X12 | hostModelInvokerPort -> Module Protocol v2 -> sidecarDefaultModuleDispatcher 模型方法 | M17 传输身份/断连；M12 原 stream owner 关闭/查询；unknown 不自动重做 | 正常 stdio/TCP 实进程通过；close failure/terminal reentry 失败；断连/恢复双端仍待验 |
