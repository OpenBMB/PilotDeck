# C 组完成性审计


<a id="current-audit"></a>

## 修订目标完成性核对（2026-10-19）

**审查交付已完成；实现不满足，另有证据不足。** 本结论只适用于C原定M12/M13与X04/X05/X12模型侧及实际接触的通用条款。28项原P问题全部open，未整改/未宣布模块验收或全局迁移通过。旧goal经本轮get_goal再次确认仍paused，objective、tokensUsed=21718170、timeUsedSeconds=59362未改；未调用update_goal/complete。当前用户明确继续审查授权与工具状态分别记录。

| 完成标准 | 本次可复核处置 | 审查交付核对 |
| --- | --- | --- |
| 先归档已完成迁移实验，不重跑 | [53761/44903归档](evidence.md#2026-10-19-gateway-权限-turn-与迟到统计迁移写)：control真实7088 cold完整；overlap真实7076两条stats被迟到write覆盖/cold仅synthetic8，业务/live/raw保持；PID/工具结果/清理/局限均记录 | 满足；现存材料是会话工具摘要与脚本断言，临时原数据已清理，未伪称有完整原文件 |
| 逐条来源—实体/函数/行—证据—四态 | [当前矩阵](coverage.md#current-conformance)含原12检查点/3模型边、通用子义、UNI8、四场景12项；每行有双方owner、差距/限制和后续复验 | 满足；适用项不以partial/fail模糊结论；不同子义/范围拆分 |
| 28问题与条款关联 | [关联表](issues.md#clause-links)28行与每个原P标题下关联，保留原标题/证据/关闭条件；P01–P28只是本地定位 | 满足；0新增/0关闭，待裁定语义单列证据不足 |
| 全集和跨组责任保留 | coverage按M01–21逐项保留a/b/c与.1/.2展开规则=63单元/126检查点，列全X01–15；核实A M01–04/M18、B M05–08/M10–11/M16、D M14/M15、E M09/M17/M19–21；C为M12/M13 | 满足；不适用仅C独立内部审查，接触端点未排除；只读责任比对不冒充双方联合签认 |
| 无未说明的代码漏审 | 原全文/片段逐行表保留；catalog旧/新记录冲突已澄清；webFetch/agent/EdgeClaw/Gateway/SDK按实际C端点与其他owner处置 | 满足；不将已读当全部运行覆盖，不把范围交接说成环境不可得 |
| ACP及环境不可得 | [十一项ACP四态表](acp-acceptance-gaps.md#current-acp)区分缺实现与标准client运行缺证；官方provider、Darwin/nsjail、appctl缺失/kubectl无context、built/部署、故障阶段与政策裁定分别列尝试和补证条件 | 满足（审查处置）；产品/环境验收仍不足，无重复空探测 |
| 原始15实现门禁与失败保留 | 下方原12+3逐行表未删，M13.b.2/X05追加权限迁移真实turn范围与限制；原28标题及历史失败保留 | 满足；旧“失败不得完成”只描述已替代的实现验收标准 |
| 写入边界/工具状态 | 本轮只改C六份Markdown，无生产/测试/公共规范/脚本/build/dist/安装/提交/push/部署；未创建子agent、未向其他chat发送消息；旧goal paused保留 | 满足；检查结果见后续聚焦校验记录 |

审查结果不要求所有行是“满足”：已证不满足已给差距、责任、修后复验；证据不足已列缺什么、为何不足和补证条件。不存在需要C继续开放式找bug、重复probe或等待问题修复才能给出的条款处置。后续整改/行为验收应另立授权范围；相关源码或协议变更后，本次受影响判断须重新审查。


### 本轮聚焦校验记录

2026-10-19文档校验最终chunk87e36a exit0：六文档482个本地文件/锚点链接，失效0、行尾空白0；主矩阵原12检查点+3模型边，各7列且四态/owner/复验均非空；通用条款16行、UNI8行、四场景12行；M01–21保留21行与63单元/126检查点展开、X01–15全部保留；28原P标题、28逐题条款关联；原始15门禁各3列；ACP11行分别列实现不满足/运行证据不足；60个mjs全部仍在README登记。首次结构校验chunk9afe1f exit1为校验器从已截去表头的片段再次slice(1)，把M01漏计成20，不是文档缺模块或产品失败；改为显式M编号行计数后通过。此前chunk4f0803发现旧角色预算五处链接缺显式锚点，已在evidence原标题前补同名锚点；未改旧证据。维护卡/X卡行号与UNI02范围判断经过只读复核。git diff --check exit0仅为辅助，C未跟踪文件另以直接文本检查覆盖。本次无provider请求、测试/build/dist或部署执行。

迁移覆盖公开查询30850/071f5c：真实31落stats后被迁移覆盖，新Gateway session usage回退project/seed8、session models空，project也只synthetic8；control23298 session31/项目39完整。fetch/title0/raw及原settle不变。原M13.b.2/X05行纳入公开投影反例，不能再写完全没有Gateway公开查询；Gateway发起turn/WS/ACP/旧费用冷查询仍未验。28项open/原始15行、未完成/未通过/未验收、goal active保持。详见[evidence](evidence.md#2026-10-19-迁移覆盖后的-gateway-公开统计与-session-回退)。

迁移并发推进至真实Router：control37420冷39=真实31+synthetic8完整；overlap67000/b554d9真实31已append后被旧迁移write覆盖，独立cold仅seed8。原settlement/raw/live投影保持，不概括所有账丢失。原M13.b.2/X05行追加真实持久确认反例；仅受控交错，无Gateway/ACP/自然并发/冷settlement或部署验收。首两control probe比较错误保留，28项open/原始15行、未完成/未通过/未验收、goal active保持。详见[evidence](evidence.md#2026-10-19-真实-router-统计在迁移交错中被覆盖)。

迁移25513/6fdfd9补原M13.b.2/X05失败行：顺序控制冷19 synthetic tokens；双迁移交错中已确认append11被迟到migration write覆盖，独立cold19→8；完整write后/backup前SIGKILL冷8/旧源在。不是retention、真实provider/Gateway/旧ModelInvoker费用恢复或写中断/断电验收；本轮没有调用ACP/部署。原始15行/28项open、未完成/未通过/未验收、goal active保持。详见[evidence](evidence.md#2026-10-19-统计迁移并发覆盖与写后备份前退出)。

图片正常重开55856/b41ce0：原Gateway正常dispose后独立新Gateway20845经实际WS读同run/7events/4171tokens公开统计，同图重放/换图conflict，新增发送/收据0、旧文件不变。补正常实例重开，不是父宿主crash、旧operation/ModelInvoker费用核对；原cold ledger发生在dispose前。原始15行/28项open、未完成/未通过/未验收、goal active，ACP/部署保持。详见[evidence](evidence.md#2026-10-19-图片-completed-run-的独立-gateway-正常重开)。

图片内容防重54126/b8ae68：同图/键序重排精确重放8durable事件，content换蓝PNG则conflict，后续POST/receipt0，旧run/events/统计/transcript/raw不变；首turn4172tokens冷业务一致。首83788大小误预期失败保留。补正常M12.a.2/X04、X05及X12相邻重放边界，非旧settlement/unknown owner核对或跨进程恢复。原始15行/28项open、未完成/未通过/未验收、goal active与ACP/部署保持。详见[evidence](evidence.md#2026-10-19-已完成图片-run-的同图重放与换图冲突)。

Gateway inline图片93034/76ee88 exit0：公开WS/生产Session/默认stdio/Router唯一真实请求，PNG payload/raw receipt相同、Red；run/stats/公开查询与独立19entries冷业务result/replay/terminal ledger均4171tokens，费用仅估算。首29975漏批量messages的probe预期错误保留。补M12.a.2/X04/M13.c.1/X05正常图片链，非upload/SDK Query/ACP/crash或旧settlement恢复，也无完整M11来源断言。原始15行/28项open、未完成/未通过/未验收、goal active及部署门禁保持。详见[evidence](evidence.md#2026-10-19-gateway-inline-图片真实-turn-与冷业务汇总)。

图片reference实际发送22714/9d8086：生产request assembly/物化/ModelRuntime两协议HTTP200，固定PNG payload与receipt相同、raw标准usage106/166、独立冷receipt原文保持、冻结源输入不变。补M12.a.2/X04局部证据，非完整M11 owner/ContextStore/Gateway/SDK/费用恢复；Responses输出64tokens截断，不称任务成功。首配置未image opt-in的ENOENT失败与本地text-only拒绝fetch0/stage0对照保留。原始15行/28项open、未完成/未通过/未验收、goal active，ACP/部署保持。详见[evidence](evidence.md#2026-10-19-图片-reference-物化后的双协议真实请求)。

retention/clear竞争4808/dd907b exit0补UNI-07未测分支：锁先释放控制格clear/cold0；持锁交错clear已返回文件空/本地0，compactor恢复rename后cold重现旧seed12 synthetic tokens。补原M13.b.2/X05持久统计行，不作真实费用/公开管理入口验收；默认调用可达性与clear政策未裁定。28项open/原始15行、未完成/未通过/未验收、goal active，ACP/部署保持。详见[evidence](evidence.md#2026-10-19-retention-压缩与-clear-的独立进程竞争)。

SDK权限回调等待中主动取消53480/90e891 exit0：生产Query.abort成功、立即result aborted，callback signal仍false/submit等待；显式释放正常deny回调后，关闭transport上的permission_decide失败，SDK result变failed/transport_error，Gateway aborted/rev54/seq53完整不变。真实3592tokens在raw/标准事件/stats/公开查询保留，冷业务result/replay/cancelled ledger为空。补原M13.c.1/c.2/X05行及X12相邻SDK表达，不新增/关闭P-heading；28项open、原始15行、未完成/未通过/未验收、goal active，ACP/部署保持。详见[evidence](evidence.md#2026-10-19-sdk-权限回调等待中的主动取消终态漂移)。

Responses SDK/Router enabled正常deny77792首轮exit0：SDK result/usage/modelUsage与Gateway、两条stats及独立冷collector、transcript ledger完整同7445tokens，估算费用.0039305。补正常统计实际接线，不把原Gateway仍活时cold read当重启/旧settlement恢复；disabled旧格7468不是本格来源。原始15行、28项open、未完成/未通过/未验收、goal active、ACP/部署保持。详见[evidence](evidence.md#2026-10-19-responses-sdk-启用-router-的逐笔统计对照)。

Responses正常deny已补生产SDK Query：36272 exit0，权限回调一次/deny送达/tool0，两真实请求7468tokens在SDK result、Gateway终态和独立冷transcript/ledger一致；Query.usage project0/modelUsage空同公开Gateway统计，来源为显式关闭的Router，不当真实零用量。仅正常消费链，不补跨重启费用、取消、ACP或官方provider/发布SDK；原始15行局部证据同步、28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-19-responses-sdk-query-权限拒绝与两类用量视图)。

2026-10-19补统计迁移54eec6：八个独立collector进程四格，主/备用正常迁移、已有JSONL跳过、空主候选不回退备用均有文件/冷投影断言；只缩小迁移动态缺口，不作为旧ModelInvoker结算恢复或持久确认验收。coverage四场景/UNI按当前证据更新，D实际原生写后Host crash/B默认prepared绑定追加跨组引用；原始15门禁不增删、28项open、未完成/未通过/未验收、goal active。ACP十一门禁/部署保持，无生产/测试/dist改动，详见[evidence](evidence.md#2026-10-19-统计迁移独立进程与四场景-uni-续审)。

X12无旧result窗口已补72032/24ed30：整Gateway crash原28entries/incomplete/无turn_result，完整副本接生产writer/TurnRunner/stdio后capabilities前取消，recover0却保存aborted空usage/turns0并输出turn_completed，副本冷ledger仍incomplete。副本只增turn_started/turn_result；原run/文件/raw/stats不变、POST0。撤销该窗口完全缺证表述，保留默认Gateway重接可达性/真正业务核对缺口；已有result冲突保护不外推，28项open、原始15行、未完成/未通过/未验收、ACP/部署保持、goal active。详见[evidence](evidence.md#2026-10-18-无旧-result-的-incomplete-恢复取消保存-aborted)。

恢复取消host保存补证93464/fe496f：原真实unknown transcript副本恢复生产writer，TurnRunner/真实stdio capabilities前取消；recover0/无新执行，aborted保存被旧turnId:result payload conflict拒绝，无turn_completed/返回结果，旧error不变。副本仅追加turn_started，原文件/unknown/run/receipt/pending不变；故不能由直接runner返回推断已覆盖旧业务结果。X12原行收窄，缺旧result窗口/默认Gateway恢复/费用核对仍未验，28项open、原始15行、整体未完成/未通过/未验收、ACP/部署保持、goal active。详见[evidence](evidence.md#2026-10-18-恢复取消经-turnrunner-被既有-result-commit-拒绝覆盖)。

X12恢复取消待核对边界已补动态证据48758/b94a91：同一份真实unknown在正常新stdio握手后拒绝重做，在capabilities交付前host abort则recover0/直接返回aborted空usage与turns0，原unknown/文件不变；两格无execute/模型/工具/写入。仅验证直接runner，不据此声称TurnRunner接入后新aborted终态持久化或原效果已核对；既有unknown问题补责任边。原始15行/X12同步，28项open、整体未完成/未通过/未验收、ACP/部署保持、goal active。详见[evidence](evidence.md#2026-10-18-恢复握手取消绕过原-unknown-核对的返回值边界)。

X12三种recover状态已有区分：既有terminal正常恢复/incomplete拒绝后，本轮57776/b05b57将真实retry中kill sidecar留下的持久result_unknown接入新stdio握手，按同operation拒绝execute/无模型工具写入或结果事件。公开completed/model_error/usage{}未被修正，首11496已报告与第二pending/settlement0保持；因此仅补默认无reconciler防重，不补业务核对。X12原行同步，28项open、15行原始要求、整体未完成/未通过/未验收、ACP/部署保持、goal active。详见[evidence](evidence.md#2026-10-18-持久-result_unknown-经真实新-stdio-握手拒绝重做)。

X12从已知terminal恢复推进到crash/incomplete真实握手防重：16395/f957d1原Gateway SIGKILL后3499tokens完整receipt/公开统计在，16004/93815b为3502tokens标准usage在/receipt0/pending1；两独立冷ledger无terminal，真实新stdio hello/capabilities后抛拒绝重做错误，无execute/模型/工具/写入或结果事件。SDK仍result_unknown、业务仍interrupted，不能把防重门禁称owner reconciliation。X12原行同步收窄；28项open、原始15行、整体未完成/未通过/未验收、ACP/部署保持、goal active。详见[evidence](evidence.md#2026-10-18-整-gateway-crash-后-incomplete-operation-的真实-stdio-拒绝重做)。

X12真实transport局部正向：control99329/53babd、overlap7073/198481均exit0，独立cold host恢复生产Session ledger并启动真实stdio CLI，实际新request/binding在hello/capabilities后返回相同持久result/messages；无execute/module_call/start/accept/terminal/模型/工具/写入。业务7091/7081，overlap冷stats仍3521；新Gateway重放分别42/31事件且无新增发送。原X12行同步收窄，首79548探针seedState误断言保留；unknown/取消/费用恢复、ACP十一门禁及部署仍未验收，28项open、整体未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-真实-stdio-新握手后的已知终态冷恢复)。

X12冷ledger身份补证75904/e7ee70与94613/b334b4：同operation原request/新request/新binding完整恢复同terminal/completed/result，精确等turn_result，四durable字段变更未命中、查询write0/突变隔离/诊断空。overlap业务ledger/重放7105与公开stats3521分层保持，control均7097；X12主表纳入局部owner正向，不据此推真实transport新binding重放、unknown/取消reconciliation或费用恢复。28项open、整体未完成/未通过/未验收、ACP十一门禁/部署保持、goal active。详见[evidence](evidence.md#2026-10-18-retention-缺笔下业务-ledger-的-operation-身份冷恢复)。

retention正常重开后completed同请求重放已补：control51966/32事件/7075，overlap37586/33事件/7086；事件精确等durable历史、异内容conflict、历史权限false、provider/title/tool/stage/append新增0、run/events/stats及原文件不变。overlap公开统计仍首3523，因此业务防重正向不补原生账完整性。原M13.b.2/X05/durable accounting主表同步；28项open、未完成/未通过/未验收，ACP十一门禁/部署保持、goal active。详见[evidence](evidence.md#2026-10-18-retention-缺笔与-completed-run-跨重启重放)。

retention实际Gateway turn正常重开已补：control75250业务/统计7088；overlap89851/chunk3471ea原Gateway正常dispose后，新进程WS完整读回旧completed run/events/7104，公开usage/modelUsage仅首3521，raw/stats/transcript不变、fetch/title/新POST0、旧permission false。将“同格新Gateway重开”从完全缺证收窄为正常重开已测，异常退出、SDK Query、旧ModelInvoker费用恢复、自然故障/ACP/部署仍缺。原始M13.b.2/X05/durable accounting主表同步，28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-retention-交错后整个-gateway-正常重开的业务与费用统计)。

retention从Gateway公开冷查询推进到Gateway实际发起权限turn：control99249冷7082完整；overlap30573/chunka07512实际WS allow/工具1/两真实HTTP200、live/run及61entries冷transcript7082，第二stats已append后被rename覆盖、cold3522。M13.b.2/X05/durable accounting补此端到端受控反例，撤销“Gateway发起turn交错完全未测”的当前缺证表述；新Gateway重开同一业务run、旧settlement、自然crash/ACP/部署仍未验。28项open、整体未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-gateway-权限-allow-turn-中的-retention-统计覆盖)。

retention公开统计/原结算核对：overlap68565/chunk6e7c58真实两笔/raw/rename后原prepared结算仍62，独立collector及新Gateway公开usage/modelUsage仅首31；control18317/chunk494f5e均62。补此前未测的rename后原结算查询与Gateway冷公开投影；原主表M13.b.2/X05/durable accounting已同步，不能写成全部账丢失或完整Gateway turn交错验收。首70402公开投影比较错误保留；28项open、未完成/未通过/未验收、ACP十一门禁/部署保持，goal active。详见[evidence](evidence.md#2026-10-18-retention-覆盖后的原结算重查与-gateway-公开统计)。

retention锁竞争已从synthetic推进至真实Router/provider：overlap53958/chunk3d4502两真实31tokens/raw/内存账/已append stats后，受控compaction覆盖第二笔，cold仅31；control24255冷62完整恢复。原始M13.b.2/X05/durable accounting行已并入，不能再称真实retention锁交错完全未测，也不能把控制格通过当完整持久确认。首48417为probe JSON/undefined比较错误，未新增P-heading。仍无Gateway/ACP/自然crash/旧settlement恢复/实付或部署验收，28项open、整体未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-真实-router-统计追加在-retention-交错中被覆盖)。

retention并发门禁已有受控动态证据：session6314/chunk307743 exit0，持锁超时fallback追加已在disk出现的synthetic11tokens会被并发compaction rename覆盖，cold23→12；先释放锁对照完整23。不能再笼统写锁竞争完全未测，但自然负载/clear竞争/混合配置writer、真实provider/Gateway/crash与旧settlement仍缺。该反例补M13.b.2/X05及durable accounting行，不新增/关闭28项，整体未完成/未通过/未验收、ACP十一门禁/部署保持、goal active。详见[evidence](evidence.md#2026-10-18-retention-锁超时追加与-compaction-覆盖交错)。

主表一致性复核：本轮按原始internals237-272/migration141-173逐行对照，下方12个M12/M13检查点及X04/X05/X12共15行保留，纳入近期Gateway预算/正常权限/取消重开/整Gateway已落盘后SIGKILL与Responses续接冷账证据。撤销“完整Gateway预算装配完全未测”的过时范围，部署栏旧命令明确为历史观察；不升级任何失败项。ACP契约、package bins与实际sidecar CLI本轮重读，无新增动态通过证据。28项open、整体未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-原始门禁主表与近期证据一致性复核)。

Responses续接补至持久统计/冷结算：session57666/chunk280064 exit0，两真实POST、首83只在wrapper/终帧未交付，末215标准usage与唯一Router attempt/stats一致；独立新Router正常冷重建完整global/session/model/record仍215/.0001715估算。两种旧settle均must be closed、fetch/stage/append0、raw/stats不变。统计可恢复不等于逐发送attempt完整或ModelInvoker旧账可查询；首未知发送与Chat已报告首usage遗漏分开。无Gateway/ACP/crash/部署验收，28项open、整体未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-responses-续接的持久统计与旧结算冷查询)。

新增异常退出后统计局部正向：session1489/chunkc3ff3d exit0，原Gateway在3501tokens完整raw与stats行落盘后被SIGKILL，独立替换实例公开usage/modelUsage完整等原投影、stats原文不变；SDK unknown/run interrupted/冷ledger incomplete/旧权限不可消费/工具0/新POST0保持。故统计冷恢复已从正常dispose推进到明确的落盘后crash窗口，不能推写中断、业务owner reconciliation或旧ModelInvoker settlement通过。ACP adapter缺实现、部署缺控制面证据，本轮不伪造ACP调用或重复空探测；28项open、整体未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-整-gateway-sigkill-后的原生统计与-unknown-分层)。

正常重开统计正向session25837/chunk19280c exit0：真实3520tokens原raw/stats/公开投影/独立collector一致；原Gateway正常dispose后独立新实例公开usage/modelUsage完整相等，旧aborted run完整不变/usage{}、fetch/tool0，invocation收据及stats原文不变。下一turn及冷Gateway仍Unpaired，不能把统计可读称业务恢复/旧费用settlement恢复。首10831过宽snapshot不变断言失败保留。更正上轮50592实际执行了下一turn与冷Gateway验证，原文未执行表述错误。28项open、未完成/未通过/未验收、goal active，ACP/部署不升级。详见[evidence](evidence.md#2026-10-18-取消统计经独立-gateway-重开的公开查询与探针范围更正)。

取消统计正向不能覆盖业务汇总反例：session50592/chunkc25506 exit0，真实3521tokens在raw/原生stats/公开usage/modelUsage/独立冷collector一致，说明本例持久统计保留已知provider用量；live/run/turn_result/replay及冷ledger cancelled仍空usage，且同tool两持久错误结果保留。统计冷读时原Gateway存活、未恢复旧settlement，费用只是built_in_estimate；探针随后实际自动验证下一turn及冷Gateway均Unpaired，原先记为未重复验证的表述已更正。M13/X05/X12、ACP十一门禁及部署均不升级，28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-权限取消的原生统计冷读与空业务终态分层)。

Gateway角色预算补证session42480/chunk635860 exit0：真实Session/native stdio将未发送compat30tokens/.000015账送回Loop；独立16entries ledger正常恢复terminal/failed，完整result与turn_result相等、usage{}。这补上前轮未装配ledger的边界，仍不证明跨进程费用结算。真实allow统计session1162/chunk39e5d3 exit0：两HTTP200/工具1、7079tokens在两raw/两stats/公开usage/modelUsage/live/run/63entries冷replay一致，独立collector完整records/models一致；原Gateway存活且费用为估算。既有取消/unknown/恢复反例不被正常正向覆盖，ACP十一门禁及部署仍未验收；28项open、整体未完成/未通过/未验收，goal active。详见[evidence](evidence.md#2026-10-18-gateway-预算拒绝冷-ledger-与真实-allow-统计对照)。

角色预算hook结果已推进至JSONL冷读：session45845/chunkd13f43 exit0，独立三reader的8/7/8entries保留唯一预算error与带commit receipt的turn_result；policy后的model_error/tool_error与live一致，live/result/replay usage={}、标准usage0、诊断空/文件不变。此为结果持久正向，不是provider费用账恢复；29tokens/.0000145仍为未发送compat估算。operation ledger未装配，故X12/旧settlement/Gateway权限/ACP/部署不升级；28项open、未完成/未通过/未验收、goal active，详见[evidence](evidence.md#2026-10-18-角色预算-hook-终态的-jsonl-冷重放与账的边界)。

角色预算拒绝到Loop/hook的缺证据已推进：session70250/chunkb9e34d三格exit0，零发送compat账29tokens/.0000145进入afterModel/PostModelInvocation；受控阈值0改变终态为tool_error，高阈值1/无策略仍model_error，turn usage全部{}。由此仅确认调用方hook可消费该估算账，未证默认限额、真实扣费、turn/session费用入账或持久恢复。沿用发送前估算P2，保留M12/M13/X04/X05/X12原范围及权限/ACP/部署缺口，28项open、未完成/未通过/未验收、goal active。详见[evidence](evidence.md#2026-10-18-角色预算拒绝的-loop-hook-费用策略与终态边界)。

真实模型admission/收据补证session96456/chunkc318c0 exit0：native meter拒绝主agent启发式格，fetch/stage/append/receipt/stat均0，compat估算32tokens/.000016；显式选同模型实际HTTP200/275tokens与完整raw、原生账/stat/独立collector完整投影一致。沿用既有发送前估算P2与M12.b.1/M13.a.2/b.1/X04/X05；真实用量不等于provider实付，独立冷读时原Router仍活，不推进旧settlement恢复、取消、Gateway权限、ACP或部署验收。首82956的probe undefined比较错误exit1保留。28项open、整体未完成/未通过/未验收、goal active，详见[evidence](evidence.md#2026-10-18-角色预算拒绝与真实模型显式选择的收据冷统计对照)。

角色到模型端口受控链补齐：chunk2102e5 exit0/五格，生产parser接受关闭autoOrchestrate但保留subagent预算；主agent缺Agent工具仍被拒绝，模型0/native attempt0，compat结算failed/21tokens/.0000105。加Agent/explicit/去预算三对照可执行fixture模型，重复settle/修改隔离成立。推进M12.b.1/M13.a.2/b.1/X04/X05的配置拒绝证据，沿用已有发送前估算P2；没有真实receipt、usage/cost账单或Loop/权限/持久恢复验收，ACP/部署及28项open、整体未完成/未通过/未验收保持，goal active。详见[evidence](evidence.md#2026-10-18-角色启发式到预算拒绝与兼容结算的受控链)。

补清role边界：源码与生产纯函数六格对照chunk93e4f8 exit0表明stats角色来自启发式decision，而非单独证明实际委派；主agent+缺Agent类tools也会标subagent。没有真实检测分支观测或预算/路由后果实证，保留owner语义裁定，不新增P、不关闭M13归属门禁。此为本轮新增证据，非新provider/Gateway验收，28项open、goal active。

本次进展补入正常Router启用分支：matrix `--router-stats` session30648/chunk3bea13 exit0，真实deny/工具0，两笔3518+3667=7185tokens在raw、stats、公开RemoteGateway session usage/modelUsage、live/run及独立transcript冷读一致；独立collector完整records/models和公开aggregate投影相等，文件不变。证明该固定scenario正常路径的持久统计可读，不证明原Gateway退出、crash、pending或旧ModelInvoker结算恢复；估算费用非实付，role=subagent待归因。首34342结构比较错误exit1保留，非生产缺陷。原始M12/M13/X04/X05/X12全部门禁及ACP/部署缺口不变，28项open、整体未完成/未通过/未验收、goal active；详见[evidence](evidence.md#2026-10-18-真实-router-正常-deny-的逐笔统计公开用量与独立冷读)。

统计scope session9671/chunkebb73e exit0：两个项目runtime对同home journal均返回project88synthetic tokens，已有session按ID8/80；missing session普通usage返回project88、modelUsage为空，二者scope同project。补持久统计公开投影的归属边界，不支持projectPath隔离或缺session已确认零用量的推断；scope政策待裁定，不新增生产问题或称租户越权。文件不变/fetch0，无真实模型/SDK/旧settlement，28项open、未完成/未通过/未验收，ACP/权限/部署保持，goal active。

统计home归属session33702/chunk97f5cf exit0：固定pilotHome=B，进程PILOT_HOME=A/B两格公开Gateway usage/modelUsage分别8/80synthetic tokens，文件不变/fetch0。补上轮仅静态的路径责任，不能由Gateway参数目录推统计恢复归属正确；仅两独立进程只读构造，不是多租户/并发写入/真实模型费用或旧settlement验收。28项open、未完成/未通过/未验收，ACP十一门禁/权限/部署保持，goal active。

schema Gateway bootstrap session24109/chunk36e46b exit0：缺usage的受控journal使生产createLocalGateway同步失败，语法坏行创建成功并恢复8tokens，stats关闭创建成功但为空历史统计。已补上轮仅静态的bundle/registry/Gateway构造链，仍无监听服务、client、prompt、真实provider或自然损坏证据；fetch0/文件不变不能代替异常rollback全部排空。首53711探针栈深错误保留，28项open、未完成/未通过/未验收，ACP十一门禁/权限/部署保持，goal active。

schema异常传播session58407/chunk6207e3 exit0：统计启用/retention两格Router构造失败，stats关闭或Router关闭两格构造成功但为空统计，四格modelCalls0/文件不变。补上轮仅collector的动态边界，不能由禁用统计的局部构造正向关闭持久历史恢复，也不由项目bundle静态接线推Gateway实际启动失败。synthetic输入、无provider/自然损坏/旧settlement，28项open、未完成/未通过/未验收，ACP十一门禁/权限/部署保持，goal active。

schema冷恢复受控证据chunk9774a9：默认/24h retention中语法坏行对照可恢复synthetic首末16tokens；合法JSON缺usage则生产collector构造TypeError，文件不变/无聚合结果。不能将之前断尾“仅邻接记录遗漏”推广为所有不完整字段均可隔离；也不能从此fixture推自然生产损坏或Gateway启动失败。未新增provider/transport/settlement恢复，28项open、未完成/未通过/未验收，ACP十一门禁/权限/部署保持，goal active。

retention实际写入session4098/chunk26c696 exit0：三次真实HTTP200/完整wire一致raw/live93tokens，24h保留配置下独立cold仍仅第1/3笔62tokens，stats/raw不变。实际append已补，锁竞争/自然写中断/旧settlement仍未验，归档重放及正常局部正向不关闭M13.b.2/X05。部署入口本轮刷新为appctl缺失/current-context未设置；ACP现有CLI装配与目标契约重读仍无可验adapter。28项open、整体未完成/未通过/未验收，goal active。

retention局部完成性补证chunk79493f exit0：归档真实三笔统计投影重放，无新增provider请求；24h保留期无过期项时坏行不变，有显式过期fixture时构造清理删除坏行，四次独立reader均只恢复第1/3笔62tokens/同估算费用。分支已从完全未测收窄为构造重建/过期清理已测，实时append/锁竞争/自然写中断仍缺；清理成功不恢复第二笔或旧settlement。28项open、未完成/未通过/未验收，ACP十一门禁/权限/部署保持，goal active。

M13.b.2/X05坏尾影响收窄：session5348/chunk51ea89 exit0，三次真实调用/完整wire一致raw/live93tokens；独立cold仅恢复第1/3笔62tokens，已有完整历史及后续完整行保留，紧邻坏尾的第2笔被整行跳过。冷读stats/raw不变，因此局部历史恢复正向不能关闭单笔统计恢复缺口，也不能外推整个文件不可用。首74548的undefined比较错误不计生产缺陷；未验证真实写中断/retention或旧settlement。28项open、整体未完成/未通过/未验收，ACP十一门禁、权限与部署保持，goal active。

M13.b.2/X05断尾恢复反例：session96544/55634均真实31tokens/完整raw/live单attempt，但预置未换行半JSON会使新完整统计粘在同一坏行，独立冷读request0/cost0；仅加换行的对照恢复完整global/session/model/request1/原估算费用。两文件冷读不改写，不能由正常完整journal恢复正向关闭坏尾恢复门禁；fixture不是实际写中SIGKILL或断电，retention/已有完整历史未测。不新增/关闭28项，整体未完成/未通过/未验收，ACP/权限/部署门禁保持，goal active。

M13配置价格与历史冷读补证session88481 exit0：真实31tokens/单attempt、configured_price0.000102，独立collector换100倍价格后历史global/session/model及stats文件不变，新估算0.0102。provider无nativeCost，价格为审计输入，不能升级provider_reported/实付或持久settlement恢复；正常shutdown读统计不覆盖crash/unknown/retry与Gateway聚合。28项open、整体未完成/未通过/未验收，ACP/权限恢复与部署门禁保持，goal active。

completed run正常重开防重session55066 exit0：新Gateway原请求重放47条durable事件/7096终态，旧permission allow+remember=false，fetch/tool/stage/append0、旧run/events/transcript/raw不变，异内容conflict。独立新turn重新提示/deny无执行，四完整真实收据与193entries冷总14504一致。局部证明已知终态重放不重复发送/累计；不替代异常incomplete/unknown的owner核对、ModelInvoker旧结算或ACP/部署验收。28项open、整体未完成/未通过/未验收，goal active。

Gateway正常生命周期补证session26710/chunkd0875f exit0：首轮remember授权完成后正常关闭原Gateway，独立进程同key新turn重新提示/deny=true/执行新增0，旧run及7083tokens不变，新turn7365/冷总14448与四真实完整raw receipt一致。父宿主进程仍存活维持proxy，没有SIGKILL或费用owner reconciliation；因此仅补正常Gateway实例重开及session授权释放边界，不关闭M13/X05/X12、取消双结果/空用量或ACP/部署门禁。28项全部open，整体未完成/未通过/未验收，goal active；原显式close_session/14474证据保持。

pending 恢复完成性复核：当前默认 Gateway sink 只有 stage/append，stage success 为发送前占位，终态 append 未成为调用方持久确认屏障；原生 stats 从 stats.jsonl 冷重建与 ModelInvoker WeakMap 旧结算查询分属两条路径。静态责任链及既有 append 前/后、独立新 sink/新 Router 证据见 [evidence](evidence.md#2026-10-18-pending-恢复责任链与结算证据分层)。本轮没有新增动态通过结论，不能由 raw/统计可读、SDK unknown 或 ledger incomplete 推 owner reconciliation/费用恢复完成；M12.c.2、M13.b.2/X05、X12 仍不满足。ACP 十一门禁及部署未验收，28 项全部 open，整体未完成/未通过/未验收，goal active。

append前SDK/cold ledger补证session4526/chunke83197 exit0：真实3499tokens标准usage在，生产receipt0/pending1/responseComplete=false，独立26entries recover=incomplete/terminal0；SDK仍result_unknown/旧权限false/tool0/重放POST0，turn_result缺/冷汇总空。与append后receipt1的局部正向不能相互覆盖，probe-held完整响应不补造生产收据或cost。两窗口均未建立owner reconciliation、旧ModelInvoker结算及ACP恢复，部署未操作；原close_session14474证据保留，28项open、整体未完成/未通过/未验收，goal active。

Gateway异常退出cold ledger补证session55027/chunk746229 exit0：真实3503tokens完整生产receipt在SIGKILL后保留；SDK result_unknown是公开结果，独立29entries生产ledger recover=incomplete/无terminal，不能相互替代或声称owner reconciliation完成。重复及换requestId查询相同、换runId无记录，write0/文件不变；旧权限false/tool0/新POST0，标准usage有而turn_result缺/冷汇总空。首50159为probe requestId误预期exit1保留。原close_session与14474冷汇总正向不关闭该异常路径；28项open、整体未完成/未通过/未验收，ACP十一门禁、durable accounting/cost、X12与部署保持，goal active。

remember关闭后同key重开session34568/chunk87f035 exit0：公开close_session已返回/规则空，新turn再次真实请求同工具时重新提示，deny=true/新增execute0；两轮7088/7386及独立179entries冷总14474与四原始完整收据一致/首run不变。局部证明显式session关闭生命周期，不能推宿主异常退出后的授权/费用恢复或取消排空。ACP十一门禁、M13/X05/X12与部署仍未验收，28项open、整体未完成/未通过/未验收，goal active。

正常remember下一turn消费已由真实链路补证session43543/chunk48df74 exit0：同session新run再次调用同工具，权限提示0/执行新增1，四真实POST完整raw匹配、两success turn7103/7309及独立160entries冷总14412一致/旧run不变。此正向证明限于正常live session，不是取消后恢复、跨进程权限继承或ModelInvoker旧结算恢复；取消双结果/空用量反例仍在。次轮规则快照的重复user项保留为未裁定观察；ACP十一门禁、M13/X05/X12及部署未验收，28项open、整体未完成/未通过/未验收、goal active。

remember/abort已推进到真实Gateway双序：session69706/23053 exit0，分别迟到remember delivered=false/无audit_tool规则与已送达true/轮末session allow仍在，工具0。真实3520/3523tokens完整raw与标准事件保留，但live/run/turn_result/replay及独立operation恢复仍空usage；34/36entries各有同tool两个不同错误commit，独立Context/下一turn/冷Gateway均Unpaired/POST0。真实模型及transport证据不能关闭授权后的取消收束；新turn未到策略消费，也未证明冷registry继承。ACP十一门禁、M13/X05 durable accounting、X12及部署仍未验收；28项open、整体未完成/未通过/未验收、goal active。

remember/abort三格组件补证chunkfa6106 exit0：生产coordinator同步consume先赢时，hook随后即使signal已abort仍记入一条session allow，后续生产权限策略查询ask→allow；abort先赢则迟到allow=false/deny/规则空。重复grant去重与重叠lease共享/末次release清理为局部正向。受控signal/ask工具、无provider/transport/实际turn/持久写入；不能用该策略查询关闭下一turn恢复，也不因保留已送达remember另立漏洞。真实Gateway取消的Unpaired与空汇总反例仍有效；ACP十一门禁、M13/X05 durable accounting及部署验收不变，28项open、整体未完成/未通过/未验收、goal active。

权限deny→abort反序session67860/chunkf247a7 exit0：deny delivered=true而上轮abort→deny为false，工具均0/pending空；本轮真实3519tokens仍仅raw/标准事件保留，取消live/run/冷汇总空，同tool双结果持久后下一turn及冷重开Unpaired/POST0。补审批确实消费后的取消边界，不把两个顺序的单次观察推广为所有竞态。M13.c/X05、X12持久收束与Gateway权限恢复仍失败，ACP标准往返/费用账/部署未验，28项open、整体未完成/未通过/未验收、goal active。

权限abort/deny重叠session38441/chunk9381fc exit0：同WS无等待提交abort→deny，deny delivered=false/pending空/tool0，但真实3521tokens仅raw/标准事件保留，live/run/独立冷投影仍空；两个独立commit保存同tool双结果，下一turn及独立冷Gateway均Unpaired/POST0。补此前未覆盖的提交交错，不新增/关闭问题或宣称所有竞态正确；反序/allow/timer与标准ACP仍缺。Gateway权限、M13.c/X05、X12取消恢复及部署门禁继续未验收，28项open、整体未完成/未通过/未验收，goal active。

routed取消session56350/chunka8a0b5 exit0/cold0：fixture prepare窗口8192→4096后，真实summary1835完成即abort；取消后预算预览仍物化一次summary候选，但Loop无压缩提交/主发送/continuation，独立冷读保留原12messages及aborted终态，完整统计冷投影相同。补X04/取消消费局部正向与signal/物化缺口，不把预算预览等同主请求放行或实际provider路由；M13费用归属、真实transport、ACP/权限恢复与部署仍未验收。28项open、整体未完成/未通过/未验收，goal active。

emergency取消session83045/chunk060d7c exit0/cold0：首真实summary1841关闭后owner abort，预算fixture仍高，第二reactive真实summary1074在取消已生效时启动/无signal；两笔统计2915及完整独立冷投影一致，summary raw仍缺。Loop提交/主调用0、无continuation，原12messages及独立3entries冷读保留。将既有compaction取消P1推进到取消后新增实际发送；不能称只有context迟到候选，也不能称已污染durable replacement。候选summaryUsage仅末笔不等于统计少记，沿用auxiliary审计/结算归属缺口；routed/emergency fallback/自然溢出与transport、ACP/权限/部署仍未验，28项open、目标未完成/未通过/未验收、goal active。

提交恢复原语session75202/chunk03134e exit0/cold0：真实summary1843后的受控unknown，独立新writer通过生产commitTranscript按原operationId/input恢复同entries receipt，重复相同/save0，缓存及新writer磁盘查询的payload冲突均拒绝、三文件不变。这补充X12相邻的transcript owner局部恢复能力，不能宣称所有提交均不可恢复；未调用默认Session/Gateway reconciliation，也不恢复ModelInvoker旧settlement或summary raw审计。28项open、整体未完成/未通过/未验收，ACP/权限/部署及其他provider门禁保持，goal active。

compaction未知确认session99664/chunk88bfce exit0/cold0：真实summary1848，生产snapshot已写、受控host返回同receipt/unknown；Loop保留typed unknown及收据、无普通终态/主调用/continuation。独立3entries冷读同13条完整snapshot/边界身份但无turn_result，不能以snapshot可读宣称reconciliation或旧执行可安全重做；live store未直接观测，store.apply前拒绝仅源码支持。summary统计可冷重建而raw/ModelInvoker归属仍缺，沿用现有问题。自然transport丢确认、恢复owner、stdio/Gateway/ACP/crash及部署门禁不升级，28项open、目标未完成/未通过/未验收，goal active。

compaction已提交取消session53609 exit0/cold0：真实summary1845、abort前写完snapshot/receipt，取消发生于确认返回gate；Loop等待释放后保留已提交13条消息，独立4entries冷读同boundary/receipt/operation及role/content，主模型0。局部正向支持已确认事实继续投影，不能与提交前候选拦截混判；unknown/写失败/transport/crash和metadata全字段仍未验。28项open、goal active，signal/审计及原验收门禁不升级。

compaction等待取消session17346 exit0/cold0：完整真实响应交付gate中owner abort后100ms，fetch未取消、Loop及candidate pending，释放才结束；真实1858在stats/冷读保留，Loop aborted/提交及主调用0、原12messages冷重放不变。补signal剥离及policy cleanup等待反例，同时保留候选提交拦截正向；不是自然生成取消、无限悬挂或远端计算继续证据，其他验收门禁不升级。沿用两P1、28项open、goal active。

compaction完整Loop门禁session67846 exit0/cold0：真实1848/context full后受控abort，Loop未提交候选、无continuation/主调用，live及独立JSONL3entries冷replay原12messages不变。收窄已有P1的提交影响；policy snapshot剥离execution导致summary无signal的交接缺口仍在，不能以提交拦截代替生成中排空/commit race或routed/emergency验证。统计/审计结论沿用auxiliary P1；首signal误预期exit1保留，28项open、goal active，其他验收门禁不变。

原生compaction session13625 exit0/cold0：真实summary1842在结果/PostCompact/原生stats一致，自动invocation/attempt和完整冷投影保留，但summary无raw收据/端口settlement交接，同runtime独立control完整收据正向。关闭native stream后受控abort仍返回full候选，将既有自动取消P1推进至真实summary/生产装配；未Loop提交、预算为fixture且pre1116/post1120，不推自然触发/压缩率。首stats身份误预期和次control未完整/未等append失败保留，沿用auxiliary/compaction两P1，28项open；stdio/Gateway/ACP/crash/权限/部署门禁不变、goal active。

C/E只读对齐不增加验收：默认server绑定execution signal到RPC等待，dispatcher将宿主signal补入settle context，materialize delegate仍只有两参数。已有stdio反例在取消后pending拒绝/已知账结果交接，不能因host settle call缺方法级signal另立缺陷，亦不能以取消抹去关闭后已知账。E读取时尚无专项发布结论；本轮仅C文档/静态复核，复用既有动态证据，28项open、目标active，原验收门禁不变。

2026-10-18，HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`。**原目标未完成，整体未通过、未验收，28 项问题全部 open。** 本表核对证据是否足以支持完成，不把发现反例、探针 exit0 或文档齐全当作验收。

真实judge取消session55592：owner abort未达complete signal，响应交付gate中prepare/Loop pending，释放后真实99tokens返回；Loop后置取消检查有效，aborted且主stream/settle0。无raw/stats request0，独立cold3entries终态及完整stats相同/文件不变；这补辅助取消缺口及主发送抑制对照，不是远端计算中止、Gateway取消排空、stdio/ACP/crash或judge账恢复。两P1和28项open保持，目标仍active。

真实judge session83027：默认生产complete分类成功/99tokens，prepare后sink0；主stream29对应唯一完整匹配receipt、单attempt账和原生stats，独立collector完整冷读仍29/文件不变。将既有judge P1从fake HTTP推进到真实provider/持久统计，不从旁录128补造结算；首judge400配置前提失败保留。单tier直接Router、未含Loop/stdio/Gateway/ACP/取消/parse retry/crash或费用实付，28项open、原目标未完成，goal active。

同prepared重执行session35233：两次真实发送各31、两完整receipt及原生stats两个attempt合62，独立collector完整冷投影相同/文件不变；端口重复settle仍首attempt31。补M13.b.2/X05重执行与账缓存边界，统计可恢复不等于执行去重或完整结算；非内部retry/普通Loop/Gateway/stdio/crash验收。沿用原重入P2，28项open，ACP/官方其他provider/权限恢复/部署缺口不升级，goal active。

真实Loop helper冷联验session89706：原样Qwen/native端口完成后、Loop聚合前受控abort，text账/stats/live/result/replay25；forced-tool账/stats/标准事件278而live/result/replay{}，工具0。两生产receipt逐字匹配、独立reader诊断空/三文件不变、完整session stats冷读一致，反例从canonical fixture推进到真实provider与原账。首thinking前提未满足和次轮JSON比较失败保留；此为受控取消时点，非自然生成中取消、stdio/Gateway/ACP/crash或费用实付。thinking-only真实分支、完整持久结算/其他provider及部署仍未验，28项open、goal active。

完整Loop/JSONL冷重放session91409：三格模型事件均27，text live/持久turn_result/replay均27，thinking-only及text-with-tool均{}；独立reader诊断空、文件不变，各result都有commit。将既有安全文本条件用量缺失从helper/内存writer推进到完整Loop与跨进程文件重放，未修复。模型及可在abort后查询的本地settlement仍fixture，不能替代真实stdio settle取消路径、Session/Gateway/ACP/crash或M13费用账验收；28项open、goal active。

源码覆盖补齐AgentLoop1-453/事件记录器1-602/ToolContextBuilder1-115；新helper三格chunke5dbd5验证prior7/current27时text累计34，thinking-only及tool半成品final/turn_result仍7，模型事件27保留。该相邻用量合并条件不同于既有真实stdio settle取消失败；内存writer/受控事件不代表真实provider/完整Loop transport/冷恢复，M13.c/X05及28项open保持。

取消后stats实际SIGKILL session65469：真实Responses51tokens已交付即abort+return，原账/stats cancelled/provider；未Router.shutdown，kill host27103后独立cold完整统计等live、raw/stats/pending不变。但receipt0/pending1、两种旧settle拒绝/fetch stage append0，审计终态和旧账恢复仍失败。只此取消且统计已写窗口，不是mid-write/断电/Gateway/ACP验收，28项open。

原生stats实际SIGKILL session63364：单真实Responses51tokens，stream/settle/raw append/stats可读后kill模型host25747，未Router shutdown；独立新Router完整global/session/model投影恢复相等、raw/stats不变/pending空。但旧serialized/fresh prepared两种settle仍拒绝、fetch/stage/append0。补此写入完成后的异常退出正向，不是写入中途/断电/Gateway/ACP或权威旧结算恢复，M13.b.2/X05及28项open保持。

真实retry校准session22917：同请求两次Qwen输入21+21，首wrapper仅交付真实usage触发同请求重试；生产Loop基线实际42/估算13，Router单账仅后27tokens。生产预算消费42/13与末次输入对照21/13均19，clamp限制下本格差值0，不能声称admission已受影响。首4883的partial text续接改变fingerprint使基线被跳过，probe错误保留；无Gateway/stdio/持久校准恢复，原校准P2/M13.a失败及28项open保持。

Prepared真实代际session39509：生产native old/new同真实Qwen服务，prepare上限64后replace/await retired；old观察dispose已调用且fetch0，原prepared实际由new发送max_tokens16，prepared序列化仍不变。完整raw receipt匹配实际报文、usage31与本实例账一致不消除静默热换；M12.a.1/X04原P2失败保持，无自动reload/endpoint迁移/Gateway/stdio或冷恢复验收，28项open。

内部retry身份补证session86278：生产观测dropped0，两provider started分别精确关联raw receipt，但全部3观测无Router accounting attemptId；已交付147tokens而结算/原生stats/独立冷Router仅120，旧settle拒绝且无发送/文件不变。证明启用本格production observation仍不补M12→M13逐发送身份/账，不能把telemetry作结算权威；未传context.runtimeCorrelation的字段差异不单独报产品缺陷。M13.b/X05失败及28项open保持。

Responses权限异常退出session17980：完整raw3577tokens/receipt1在append后SIGKILL及replacement/SDK重放后保留、pending0；run interrupted/活跃权限空/旧决定false/tool0/新POST0。SDK Query/runs.result为result_unknown，普通WS丢final unknown；55旧事件原样重放、73entries标准usage在但turn未完成/replay空。将既有Chat Completions的crash/权限门禁推进到此真实Responses格，不以完整收据/防重/SDK unknown宣布权限或旧结算恢复；ACP/部署及28项open保持。

Responses incomplete受控Gateway session21320：raw12330保留、标准无usage/length，实际stdio账estimated48，公开run及独立冷ledger/replay业务completed/usage={}。将前轮adapter/Router证据推进至M13.c/X05与X12业务持久边界；自然事件、ACP/SDK/费用恢复及部署未验，length映射合同待裁定，28项open。

Responses incomplete持久统计联验session65822：真实raw53仅受控改终帧type，标准usage为空，Router结算estimated38/.000047；原生stats及独立collector/新Router均冷读同估算/来源/attempt，旧settle仍拒绝且不发送。补M13.b.1/X05分支到持久统计的直接证据；非自然上游事件、Gateway汇总或费用恢复验收，28项open。

Responses incomplete受控动态补证session32070：一次真实响应只改终帧type、保留usage52及其余JSON，生产ModelRuntime输出length/无usage事件；同原帧normalizer对照为usage52/stop。冷收据保存实际交付报文及原始usage，不能称原始usage丢失或自然上游事件；Router/turn/session账本格未测。M12.a.2/M13.b.1/X05分支缺口由静态推断推进为受控反例，自然事件/官方provider、ACP/部署及28项open结论保持。

Responses续接session86177：受控移除首真实终帧触发第二发送，两raw receipt与实际交付报文对应；末215tokens在runtime/结算一致，首83tokens只wrapper可见且结算无未知attempt。该局部续接可达不支持逐发送账或官方provider验收，也不能称已交付usage丢失。输出仍截断分析、canonical stop与内部incomplete不一致，未证明任务成功；M12/M13/X04/X05/X12整体失败及ACP/部署门禁保持，28项open、goal active。

Responses持久统计对照session40073：同真实53tokens与attemptId可由原结算、原生stats和两个独立进程重建；第二新Router虽恢复统计，旧invocation的settle仍拒绝，未发送provider且stats/raw未改。统计持久投影是局部正向，不能升级M13.b.2/X05旧结算可查询/去重恢复，亦不能用raw顶层无字段否认结构化stats。当前仅单调用正常关闭/重开，未补取消、retry、crash、官方provider/ACP或部署完成证据；28项open，goal active。

Responses取消session14296：实际stdio cancel ACK并不保证用量/工具结果正确终结；已报告3596tokens仍被空aborted汇总覆盖，同工具两错误结果均有持久commit receipt，下一turn与独立Gateway冷重开失败且不发送provider。补M13.c.1/c.2/X05和X12取消持久边界反例；原始收据完整、pending清空和工具0是局部事实，不能作为取消排空/业务恢复或费用账恢复通过。仍缺官方provider/ACP/部署等完成证据，28项open，goal active。

Responses工具身份session13628：真实流式call_id在Gateway pending/工具事件/续接和冷transcript一致，标准7584tokens完整汇总为局部正向；同一raw completed快照和生产非流式parser取另一ID，说明不能不经映射直接把快照当同一业务身份。该差异在真实上游报文已存在，责任/兼容政策待裁定，不证明已发生恢复重执行或adapter通用缺陷。X04/X12恢复身份、ACP toolCallId映射与M13持久结算仍不具备完成证据；M11/M17、其他provider和部署门禁不升级，28项open，goal active。

Responses正常Gateway权限session82833/97020：allow工具1、deny工具0，两次真实请求的raw/标准/live/run/独立冷replay分别7224/7355tokens一致，function_call_output关联及两条业务operation terminal冷读局部正向。真实provider覆盖从直接ModelRuntime推进到Gateway正常权限链，但当前服务仍是Qwen兼容服务；没有官方SDK/provider、ACP、Responses取消/跨重启pending或ModelInvoker旧结算恢复。raw收据完整不等于费用账持久确认；M11来源、M17未知/排空及部署门禁保持原判，28项open、goal active。

Responses真实协议补证session56477/88249：Qwen兼容服务的stream/complete HTTP200、raw与标准usage均52、child退出后生产收据逐字一致，为局部正向。stream事件名completed与内部incomplete/max_output_tokens矛盾，canonical stop，而complete length；兼容映射待裁定，未将response.incomplete源码分支视为动态已测。raw receipt可读不建立旧ModelInvoker settlement恢复，receipt顶层缺字段亦不否认原生stats已有结构化投影。官方OpenAI/Anthropic/Google、ACP十一门禁、Gateway跨重启权限、M11/M17及部署仍缺相应完成证据；28项open，goal active。

SDK应用权限回调失败session47009：历史permission callback抛错后，Query iterator为permission_callback_error、result() failed；raw socket final仍unknown，独立SDK runs.result也为result_unknown/recovery，runs.get保持interrupted。自动deny未消费（delivered=false）/tool0/POST0，3501tokens生产receipt及run/history不变。补应用错误与durable业务结果区分，未把Query failed作为确定业务失败或权限恢复证据；原unknown门禁、M13费用/ACP/部署仍未验收，28项open。

官方SDK Query终态session64599：显式交接binding后，同input重复已interrupted run，SDK收到error/result_unknown，result()返回result_unknown/recovery。SDK transport保留final event为局部正向，旧GatewayWsClient丢final结论不转用。未交接则interaction_reconnect_required/failed，处于Registry前；历史permission callback仍会被调用但deny未消费，tool0/POST0、run/history/3502tokens收据不变。只补终态表达和入口边界，未恢复权限、旧ModelInvoker结算/完整session账或ACP/部署，28项open。

interrupted同run重提session28922：Gateway死后replacement对相同input只重放7个旧事件，raw final封套含result_unknown，但公开GatewayWsClient丢弃final.event而正常结束，调用者未见unknown。异内容conflict，run/history/收据不变、新POST0，完整3508tokens仍在raw，权限未恢复。补X12/M17客户端可见性与RunRegistry短路边界；防重通过不等于业务核对、权限/费用恢复，28项open。实际SDK Query/ACP在此格未调用。

整个Gateway append后对照session70685：同usage配置等生产收据完成/发送前pending删除，再直接SIGKILL，完整3504tokens收据退出/替换前后逐字不变，响应逐字等proxy。replacement仍interrupted/权限空/旧allow=false/tool0/新POST0；29entries标准usage在，turn_result缺/replay空并有正常未完成警告。append后收据可读是局部正向，append前窗口/权限恢复/权威settlement仍未通过；不以raw完整代替旧账或整个session恢复，28项open。

整个Gateway append窗口实际退出session21886：真实首响应3501tokens已进入标准事件，append受控暂停，permission等待中直接SIGKILL Gateway；replacement读interrupted run/原权限事件，活跃permission为空、迟到allow=false/tool0、新POST0。生产receipt0/pending1逐字不变；27entries读诊断空，replay提示未完成turn并usage={}。补齐整体Gateway的这一crash阶段，不能继续笼统说所有Gateway crash都未测，也不能称全阶段恢复/旧结算已验。首58955因probe把正常未完成警告预期为空exit1，保留历史；28项open。

权限watch实测session67095：submit前旁观SDK已订阅，list见pending/随后空但未收requested/resolved；实际不同key裁决连接收resolved，正确key过滤为空；另一SDK重复deny delivered=false仍收resolved。动态覆盖此前明确未测watch，但资源广播/项目scope及提示与消费收据的合同仍需owner裁定，不能宣称权限订阅验收。正常两POST/tool1/7074tokens与run/SDK游标/冷replay一致不关闭ACP、M13持久结算或部署，28项open。

合并历史独立冷重放session34540：替换Gateway已退出，生产reader/replay/ledger读取45entries、diagnostics=[]；旧已交付11497与新11521的usage均在，但旧turn_result为空，session replay仍只有新11521。旧unknown与pending保持，读取前后transcript字节/收据记录不变、新POST0。此处补齐上一轮未做的完整session冷replay，直接加强M13.c.2/X05；没有恢复ModelInvoker settlement、补未知用量或ACP/部署验收，28项open。

unknown后的新工作边界session77276：独立替换Gateway以新runId/独立prompt完成一次真实调用，11521tokens与新run/raw收据一致；旧ledger unknown、公开completed/model_error、13events、旧transcript条目/receipt/pending均不变。这补新工作实际可执行与旧事实隔离，不能把它称作旧unknown已恢复、同请求重做安全或自动重试；X12类型降级、M13旧账及ACP/部署仍未验收，28项open。

stats持久失败对照session31090/95781：真实单次31tokens在内存settlement/stats/raw完整保留；临时路径阻塞时collector静默best-effort失败，解除阻塞后flush/shutdown仍不补写，独立冷读request0/models空。正常对照同reader恢复完整31tokens及attempt。该反例补M13.b.2/X05持久确认门禁，不能以统计enabled或内存completed推落盘；非retry、Gateway、旧settlement restore或实付验收，28项open。

Gateway权限scope证据session16473：同token/同session传不同未注册projectKey，run读不到而SDK权限list/respond仍作用原pending、tool1，正常用量7076tokens/SDK连续游标/冷replay一致。SDK与Gateway类型/实现对key的含义不一致需owner裁定；未把全Gateway token划成虚构租户权限，也未注册第二项目。该观察不能证明项目隔离或ACP cwd/session映射通过，不增问题计数，28项open，M13/部署缺口不变。

真实ModelRuntime进程SIGKILL：restart-dedup独立--kill-before-append最终session89817与--kill-after-append session43930均exit0；两格真实complete返回33tokens/生产UUID，前者在受控append gate kill后冷读仅发送前pending/receipt0，后者完成append后kill冷读唯一success完整receipt/同用量/pending空。不是仅原宿主存活的并存读，但仍不是Gateway crash、断电、自动补账或M13 settlement恢复。M12.c.2/X05失败增补实际进程退出窗口，已完成append的冷读为局部正向，28项open。

实际dispose反例session52528/90655：首轮未处理registry disposed拒绝导致exit1；诊断复跑显式监听后exit0，dispose 462ms返回、权限清理/工具0/原流aborted，但同错误仍记录。唯一真实用量3518tokens保留raw及标准事件，run/原终态/冷replay仍空，并有同toolCallId两错误结果。冷Gateway读同run/events、POST0/文件不变不修复此差异。callback为async且未await/catch，不据堆栈推断workspace释放跳过；诊断策略不能当正常关闭或ACP cancel/drain通过，M13持久账和部署门禁未补，28项open。

pending冷进程对照session29225：原宿主等待时独立Gateway可读同running run/7durable events及SDK连续游标，但pending=[]、旧requestId裁决false；原宿主pending与文件均不变，随后在原宿主allow成功、tool1、两POST及run/冷汇总7086tokens一致。正向是durable只读/原宿主权限仍可用，不能用它宣称pending已跨进程恢复；原宿主未退出，无crash/restart或ACP报文。X12/ACP权限恢复、M13持久结算及部署仍未验收，不新增或关闭问题，28项open。

M11/X04真实矩阵session58920：六次Qwen HTTP200、六条success完整receipt与六独立冷reader，body/usage/身份均实际核对。无变换来源正向，但替换、注入、删除、重排、host/plugin仍使用原Context整组refs并误报complete/reconstructable=true，冷完整query也相同。新增多消息实际发送/冷读失败证据，未补逐输出mapping、Router materialize或完整Gateway/sidecar恢复；M11/X04总体失败，M13/ACP/部署不由此升级，28项全open。

SDK Query实际联验session14549/80650：取消/正常均完成Query.usage/modelUsage、两receipt、durable run、SDK observe分页游标及独立冷replay对照。Query统计取消保留11496/正常仅末笔11596，而turn结果分别空/23094；独立Gateway同run Query重放完整相等、POST0、stats/raw/transcript不变。SDK游标1..11/1..41连续是正向，取消Query result completed与run资源aborted不一致是M17相邻差异，正常runs.result仍E-05。M13.c.1/c.2/X05总体失败，跨进程同run防重不是旧模型settlement恢复；ACP、M11来源、真实其他provider SDK与部署门禁均保持未验收，28项open。

取消公开统计session55350：--public-stats --abort-retry真实首笔已交付11491/6/11497保留于host cancelled结算、原生stats和公开usage/model统计，但native final、run及冷replay仍usage={}。独立生产Gateway重开两种投影各自不变，新POST0、stats/raw不变。统计保留是局部正向，收窄“全部投影丢失”的说法；M13.c.1/c.2/X05取消汇总反例不变。第二上游11648仅proxy可见，不凭旁录补账；正常关闭重开非crash/结算恢复，28项open。

关闭排空续证session75043：实际local.dispose在两个audit append仍暂停时已完成，203ms观察appendCompleted0/receipt0/pending2；释放才写两receipt，业务run及冷读总量不变。补M12.c.1/c.2、X05/X12的宿主审计owner排空边界，不把正常dispose完成当持久确认。受控注入sink延迟，无进程退出/crash；原问题数28，全部open。

gate期间独立冷读session72297：原audit append仍未释放/receipt0/pending2时，独立生产Gateway也读completed、重放84事件且无新POST，pending全文未变。补齐该窗口跨进程可见性，但run防重未核对模型audit或恢复M13账；原宿主存活、无crash、新run或sidecar reconciliation测试。SDK result仍E-05。沿用M12.c.2/M13.b.2/X05未通过结论，28项不变。

公开持久屏障续证session92206：两个model audit append仍暂停/receipt0/pending2时，真实Gateway durable run、SDK get和host settlement均已完成；释放才有两条receipt，业务run不变。SDK result受scoped E-05限制，不计通过。补M12.c.2/M13.b.2/X05公开边界反例，不能以turn/run完成推收据已持久；后续冷replay是在释放后运行，非gate期间恢复或OS crash。原问题数仍28，不关闭任何验收项。

原期限/retry续证：session35733明确首发送在期限内、第二发送在operationDeadline后124ms仍发生；session94000同期限宿主signal阻止第二发送。独立Router/Model端口期限字段自身未生效，信号正向不履行字段合同；不外推Gateway外围期限。两POST/单attempt账与单取消估算账分别保留，重复settle均一致；首响应只到wrapper，不能据旁录补权威账。M12.b.1/b.2、M13.b.1、X05仍未通过，详见evidence。

最新交错session63544 exit0：取消的旧recall未结束时新turn接纳并成功完成、主wire/run用量11493/5/11498及唯一receipt一致；但旧recall在新主body交付前迟到完成，按session的pending被覆盖，case trace把旧Hello.配新C_MEMORY_NEXT_OK并持久标completed，独立冷读仍相同。沿用memory取消P1，补下一turn/迟到状态反例；观测错配不当作Context晚到注入或权威结算。旧run SDK/冷重放不变、两次recall仍无receipt或settlement身份。ACP、权限、M11/M17及部署既有缺口不因本场景局部成功而关闭。

最新联验session19219 exit0：真实Gateway abortTurn发生在native memory recall body等待中，service取消已到、fetch未取消；turn/abort与SDK aborted先于retrieve结束。官方SDK显式WS游标2+1到seq3、独立进程冷重开同run精确重放/异内容conflict/POST0局部通过；唯一recall254/12/266仍无receipt或可查询settlement身份，run usage={}跨重开保留，费用未知。该证据补齐本取消场景的公开查询/冷读观察，不关闭M12.b.1/c.1、M13.b.1或X05，也未触达sidecar执行/reconciliation。初版87518未运行SDK/冷读，不能回填其验收范围。

正常权限后续token汇总补证：matrix --include-usage --permission-followup的deny/timeout两格session36126/27727均exit0；每案三次真实POST/三条完整raw receipt，两turn live/run/独立原JSONL结果逐笔对齐，冷replay总量分别10801/88/10889、10809/96/10905，diagnostics=[]且旧run不变。此正向证据补M13.c.1/c.2/X05正常分支，不关闭取消用量丢失、raw receipt无结构化账、跨进程permission/ACP或部署门禁；Router disabled，无Router settlement查询。28项全部open。

## 原始要求与证据

公开统计差异session8145：真实Gateway两笔11497+11583、run/live/原transcript冷汇总23080，但公开usage_snapshot/model_usage_snapshot及host结算只有后11583；正常关闭后独立Gateway重读同run/统计差异不变，新POST0、stats/raw不变。M13/X05反例已到公开统计边界，不能只凭run汇总通过；实际调用为RemoteGateway wire，SDK Query方法仅核对接线。首轮默认stats写入的隔离遗漏已单列evidence，不作为产品新缺陷；28项open。

stats启用后的settle冷查询session90327：原Router正常关闭，独立新Router读取同原生统计并恢复旧invocation/attempt记录，但旧prepared序列化及新prepare用同invocationId查询均must be closed，fetch/stage/append0、stats/raw文件不变。真实两笔27+115tokens仍仅持久统计/原账后115。M13.b.1/b.2/X05失败现有stats-enabled对照，不再只依赖stats-disabled旧探针；不是实现的restore API验收，不泛化所有后端，28项open。

持久账证据范围修正session6465：原生stats.jsonl实际有invocationId/attemptId/usage/costSource，独立进程可重建同global/session/model统计，不能把raw收据无字段等同所有存储无结构化账。但真实内部continuation两笔27+139tokens在stats与Router结算均只记录后139，首27遗漏；stats重建不是ModelInvoker旧结算恢复，成本为built_in_estimate非实付。M13.b.1/b.2/X05继续失败，28项open。

断连后权限timer局部正向session14326：原web断开、无rebind/有效裁决，8000ms生产权限timer消费pending并拒绝工具，真实continuation含唯一匹配ID的timeout结果；SDK迟到allow=false，工具0，run/显式SDK游标/独立冷汇总7100/93/7193一致。只补权限等待期限，不是turn cancellation或M12 operationDeadline；ACP、跨进程pending、取消重复结果/空usage、M13持久费用账和部署仍未验收，28项open。

断连后SDK权限资源session99676：原web关闭、binding释放，不reconnectInteraction，独立公开SDK批准保留pending后工具1/两真实请求完成；SDK显式seq8..34与run/raw/冷replay用量7026/51/7077一致，原stream没有终态。此为同宿主控制资源正向，不是自动重挂或跨进程权限恢复；scoped SDK result仍E-05，raw receipt无结构化账、ACP/持久结算/部署门禁未补齐，28项全open。

多SDK控制连接局部证据session47468/29550：公开permissions.list/respond各用独立SDK实例，均看到同pending、相反裁决唯一消费、工具跟随实际胜出结果执行1/0；两SDK后续空pending/重复false、web重复false，两个真实请求及用量冷汇总正确。上一轮同WS范围现扩到两个control连接，但timer/cancel/断连/跨进程pending恢复与ACP adapter仍未验，M13结构化持久账和部署缺口不变，28项全open。

追加permission单次消费对照session33020/7626：同一WS无等待提交allow/deny及deny/allow，首deliveredtrue/次false、完成后重复均false；工具分别1/0，各一调用一结果、两真实请求，用量与run/独立冷读一致。该局部正向证据不否定已有取消重复持久结果和跨进程pending反例，不能替代ACP双向往返、M13持久结算或部署；28项全open。

要求来源为 `docs/architecture/agent-runtime-internals.zh.md:237-272` 的 M12/M13 生命周期及12个细分检查点，以及 `docs/architecture/agent-runtime-migration.zh.md:141-173` 的 X04/X05/X12。附加 M13.a.3/b.3 和 X12.2 是 C 的分析定位符，不冒充原始编号或额外已完成项。以下证据名称均可在 [evidence.md](evidence.md) 定位到同名章节，实际源码范围另见 [coverage.md](coverage.md)，关闭条件沿用 [issues.md](issues.md)。

| 原始检查项 | 已查证据及其限度 | 对完成的判定与仍缺证明 |
| --- | --- | --- |
| M12.a.1 provider 选择/prepared 绑定 | prepared-generation 使用new；真实native/session39509原prepared64仍由new发送wire16、old退休前未发送；raw registry与生产bundle dispose交错反例，整代invalidate另有正向控制 | 反例否定验收；旧prepared须固定原generation或明确拒绝，替换/卸载等待原owner释放。显式replace不代替自动reload/Gateway验收，未授权修改生产实现 |
| M12.a.2 canonical→provider格式 | 空tools真实stream/complete四格400/200；M11 opaque真实body来源误标complete；Responses completed内incomplete时stream stop/complete length；仅改终帧为incomplete的受控动态对照保留raw52却无标准usage；工具流与终快照ID不同，运行链保持流ID；22714固定PNG reference经生产物化在Chat/Responses各一HTTP200，图片payload/receipt精确对应，标准usage106/166，冷receipt一致；93034公开Gateway inline PNG/Chat正常turn到wire/receipt/原生stats及冷业务ledger同4171；54126同图/键序重放8事件、仅content换蓝图conflict；55856图片run独立Gateway正常重开/同图重放7事件/换图conflict | 反例否定验收；93034补正常inline Gateway图片，不补完整M11 provenance、upload/路径resolver/工具图片或Responses Gateway图片；22714 Responses输出达64tokens并截断，未单列终态字段，不称任务/终态合同通过；终态/身份兼容政策待裁定，未证明快照恢复重执行；自然response.incomplete及官方provider/其他媒体组合仍未验，受控对照不替代它们 |
| M12.b.1 身份/deadline/发送前门禁 | stage失败fetch0；TCP/stdio顶层expired execute拒绝；运行中deadline本地取消仍receipt0/pending1；sink-only主调用不审计；memory body超期限且取消未达实际fetch；session42480真实Gateway/Session/stdio预算12>1拒绝、fetch/tool/stage/append0，冷ledger保留failed终态 | 部分门禁有效但总体失败；Gateway预算拒绝完整装配已补，不代表所有子调用deadline或审计身份通过；拒绝后的compat30tokens/.000015估算与真实发送分开，角色/autoOrchestrate预算政策仍待裁定 |
| M12.b.2 provider发送/retry | 已报告两次stream usage但单attempt账；非流式首响应仅wrapper可见；Responses session57666两raw对应实际交付报文，首83未交付、末215进入唯一attempt及持久stats/冷Router；memory真实404重发两次无收据；unknown同run重放无新POST | 粒度反例仍在；Responses已补续接的持久统计，不是自然网络故障或任务文本成功；未知首发送仍未独立列账，不能用旁录83补成已交付用量；RunRegistry防重不等于业务核对 |
| M12.c.1 响应组装/关闭 | 真实TCP/stdio首次close等待与错误被吞；Google SDK early-return为stub；public HTTP断连及受控idle-gap局部退出；memory service/bundle/controller及真实Gateway turn之后local.dispose未排空，释放body后database is not open | 总体失败；Google真机、其他关闭交错/错误确认待验；实际in-process submitTurn/native stdio已补，HTTP/SDK与冷恢复未验，旧seed/anchor及body gate为显式fixture |
| M12.c.2 结算/事实输出 | 真实consumer-return无terminal；session27975取消usage53及65469取消usage51后SIGKILL，结算/stats保留却receipt0/pending1，冷sink不推进；append失败保留pending；Gateway sidecar kill仍pending；public host多分支sink0；complete append前kill仅pending、append后kill完整收据可读 | 总体失败；已知用量或统计可冷读不等于每次真实发送的审计终态已提交；持久确认/恢复须由owner提供，不能靠旁录补造提交；显式consumer早退及受控进程终止不代替自然远端取消/断电/Gateway整体恢复 |
| M13.a.1 输入token/cost估算 | Qwen生成usage输入26、local18/calibrated26均非exact；真实同请求retry session22917将21+21写成baseline42/13，错误与末次输入对照预算均19/clamp；Responses兼容地址count fetch0/local18；受控启用官方origin选择后转发真实Qwen count POST得405，回退local18/exactfalse并保留estimatorError，生成0 | 部分正向、校准粒度反例保持；本格未证错误基线产生预算差值或admission影响，非持久恢复；兼容地址跳过count与实际count拒绝分别成立，非官方网络验收；Anthropic/官方OpenAI精确count、取消/期限组合仍缺证据 |
| M13.a.2 限额/预算返回 | host budget剥离方法级signal；dispatcher重注入execution signal；Loop消费local18回退后aborted/prepare0/stream0；session30539真实stdio owner取消；角色预算Loop/hook三格、cold transcript及session42480完整Gateway/stdio预算拒绝已补，未发送compat账可进入受控费用hook | 方法级取消仍未通过；Gateway预算拒绝已实测，不再列为完全缺少完整装配；高预算/其他routed分支/自然远端取消仍缺。受控费用hook不等于默认美元限额，启发式角色及disabled开关下预算政策待裁定 |
| M13.b.1 各attempt usage | stream retry已交付两笔而结算/原生stats仅后笔；Responses SDK/Router77792正常两笔3605/3840分别保留invocation/attempt及provider usage，冷stats同7445；Responses session57666首83未交付、末215原账/stats/冷Router一致，首未知发送未列attempt；Anthropic initial/cache、judge/辅助调用缺账；memory recall266/后台分类601无匹配收据；session42480 Gateway已拒绝发送仍compat30tokens估算 | 总体失败；正常逐笔统计为局部正向，不补retry未知发送/辅助调用；已报告遗漏、未知发送和已知未发送三类分别成立，不能混称或凭旁录补账；末215冷统计正向不关闭逐发送缺口；memory非空召回/cache/取消仍未验 |
| M13.b.2 logical call一次结算 | 16并发查询/修改隔离正向；终态重执行漏账、同prepare换invocationId返回旧账；63364正常/65469取消已写stats后SIGKILL冷Router可读；session1489整Gateway落盘后SIGKILL公开统计3501完整相等；Responses57666冷stats215可读但两旧settle拒绝；6314/53958/68565/30573受控retention覆盖；4808/clear-competition持锁clear返回空后compaction旧seed写回；89851正常Gateway重开业务7104/公开stats3521；37586 completed重放33事件/7086而stats3523、无新增发送或写入；55856正常dispose后新Gateway公开图片统计4171完整/重放无新增 ；25513双迁移交错已确认append后统计19→8 synthetic tokens，顺序19完整/完整write后备份前SIGKILL冷8 ；67000真实31已append后被迁移覆盖/cold只seed8，37420控制cold真实31+synthetic8完整 ；30850新Gateway真实session usage回退project/seed8、models空，23298控制session31/project39 ；53761/44903真实Gateway WS权限allow/default stdio两HTTP200：control7088冷统计完整，overlap7076已append两笔被迟到迁移覆盖/cold仅synthetic8，原活跃公开统计/run/events/raw/业务冷汇总保持 | 总体失败；已落盘后整Gateway crash统计恢复已补，不推写中断/断电、旧结算可查询/唯一结算或去重恢复；4808是synthetic collector clear竞争，不证明公开Gateway有clear入口或真实费用已清理；旧settle查询拒绝与统计恢复分开，取消pending原反例保留；retention实际权限turn/正常重开/业务防重已补，防重不补费用完整性，原prepared结算保留非跨重启恢复 ；25513只补无retention的collector迁移并发/写后备份前退出，非真实provider/Gateway并发、partial write或旧settlement ；67000补真实Router原生统计写入，原settlement/raw保持，非Gateway/ACP并发或旧账冷恢复 ；30850补覆盖后公开Gateway只读查询，非Gateway发起turn/权限交错或旧settlement恢复 ；53761/44903已补Gateway发起turn/权限迁移交错，旧“非Gateway发起turn”仅限制30850那格；本格未重开Gateway/ACP/crash/旧settlement恢复，冷业务reader在释放前/释放后文件不变 |
| M13.c.1 turn聚合 | Gateway正常permission/reconnect/retry及Responses正常allow/deny局部一致；SDK Query36272 deny7468在SDK result/run/冷ledger一致而disabled统计0；SDK/Router77792两查询、result/Gateway/stats/冷transcript ledger同7445；Router正常allow1162/deny30648分别7079/7185在raw/stats/公开统计/run/冷replay一致；93034 inline图片正常Gateway raw/run/stats/公开查询/冷业务同4171；取消50592/25837已知3521/3520保留raw/stats但run/result空usage；SDK主动abort53480真实3592在raw/标准事件/stats/公开统计而run/冷result空usage；受控incomplete raw12330无标准usage、stdio估算48/空聚合 | 直接反例否定验收；93034正常图片不关闭取消或未知用量聚合；两正常SDK格为独立请求，不是补回旧账；主动abort本地result由aborted变failed/transport_error不改变durable aborted，须与业务聚合分开；disabled统计0不等于真实消耗0，不能将取消空业务汇总泛化为所有持久账丢失；取消已知usage与adapter未归一化usage分开。自然incomplete仍未验，正常分支不能关闭缺陷 |
| M13.c.2 session只读聚合 | A-USAGE-001 nativeCost丢失；native retry取消后新turn未计旧用量；Responses取消冷replay空且双结果使下一turn Unpaired；session25837独立新Gateway公开统计3520可读而旧aborted run/result/replay空；SDK主动abort53480独立73entries冷读/replay/terminal cancelled ledger空usage，标准事件3592仍在、write0/文件不变；统计home/project scope另有受控证据，受控incomplete冷result空usage | 总体失败；归属A的nativeCost不在C关闭；公开统计、transcript replay和业务终态是不同投影，局部冷读相等不证明完整聚合/旧费用恢复；53480未跑下一turn/Context配对validator，不将其他格Unpaired当本格动态结果；scope政策待裁定，受控incomplete非自然事件 |
| X04 snapshot→canonical→attempt | Context未反写正向；opaque来源误报complete、prepared热换；materialize的dispatcher分支不传owner signal，取消后仍返回，显式异步fixture等待至释放，但默认Router物化同步/无provider I/O；Responses续接/流ID局部正向，终快照另一ID；22714冻结fixture reference经生产assembly/物化→两协议真实wire/receipt，源输入不变，独立冷receipt相同；93034真实Gateway inline图片经默认Session/stdio/Router到wire/冷transcript图片正文相同；54126附件正文纳入同run身份、键序变化重放/换图conflict；55856独立新Gateway正常重开同图重放/换正文冲突 | 总体失败；93034已补正常Gateway inline图片装配，但未断言M11 source/revision映射/全ContextStore内部写入；22714冻结fixture也不是完整权威来源验证；不得由局部物化结果推真实模型取消失败或Loop已放行；来源/固定revision/attempt及异步owner需联合复验，真实身份映射政策待定、快照恢复未测 |
| X05 attempt→一次账→聚合 | 正常Responses53、Router Gateway allow7079/deny7185逐层一致；Responses SDK/Router77792两真实发送/两stats/公开SDK查询及业务冷ledger同7445/估算.0039305；93034正常Gateway inline图片一POST/raw/stats/公开查询/run/冷业务ledger同4171/估算.0020875；SDK主动abort53480唯一真实POST/raw/标准usage/stats/公开查询3592，但durable run/冷result/replay/cancelled ledger空usage；Responses续接末215冷stats可读/首83未交付；取消3520正常重开与整Gateway crash3501公开统计可读，但业务空usage或ledger incomplete保持；受控incomplete raw53→estimated38；retention覆盖89851正常重开业务7104/统计3521；37586重放33事件业务7086/统计3523、51966控制7075；4808 synthetic collector clear空journal后被持锁compactor旧seed写回/cold12；54126图片completed重放/换图冲突后POST及统计/raw新增0；55856图片正常重开run/events/公开统计同4171且新POST/收据0 ；25513双迁移交错已确认append后统计19→8 synthetic tokens，顺序19完整/完整write后备份前SIGKILL冷8 ；67000真实31已append后被迁移覆盖/cold只seed8，37420控制cold真实31+synthetic8完整 ；30850新Gateway真实session usage回退project/seed8、models空，23298控制session31/project39 ；53761/44903真实Gateway WS权限allow/default stdio两HTTP200：control7088冷统计完整，overlap7076已append两笔被迟到迁移覆盖/cold仅synthetic8，原活跃公开统计/run/events/raw/业务冷汇总保持 | 总体失败；逐发送、一次结算与聚合分别核对。正常统计/业务防重不补retry/未知首发送、取消汇总、辅助调用、持久写失败或旧settle查询；93034和77792原Gateway在冷读时仍活，无旧ModelInvoker settle查询，非重启账恢复；4808只补组件clear竞争，RouterStatsPort不暴露clear、未证明公开入口/真实费用影响；53480 SDK本地终态漂移不等于原始用量全丢；incomplete Gateway是另一笔12330/estimated48，不拼同次全链；受控retention实际turn/正常重开/重放已补，非自然crash。估算非实付 ；25513只补无retention的collector迁移并发/写后备份前退出，非真实provider/Gateway并发、partial write或旧settlement ；67000补真实Router原生统计写入，原settlement/raw保持，非Gateway/ACP并发或旧账冷恢复 ；30850补覆盖后公开Gateway只读查询，非Gateway发起turn/权限交错或旧settlement恢复 ；53761/44903已补Gateway发起turn/权限迁移交错，旧“非Gateway发起turn”仅限制30850那格；本格未重开Gateway/ACP/crash/旧settlement恢复，冷业务reader在释放前/释放后文件不变 |
| X12 transport↔owner核对 | sidecar kill的unknown降级反例；Gateway预算42480 failed可冷ledger恢复；7073真实stdio恢复completed/7081但stats3521；16395/16004 incomplete及57776持久unknown新握手拒绝重做；48758 capabilities前abort则recover0/直接返回aborted；93464已有result副本接TurnRunner时commit冲突阻止覆盖；72032真实crash无旧result副本接生产TurnRunner/writer/stdio，取消后recover0却保存aborted空usage/turns0及turn_completed，副本冷ledger仍incomplete；原文件/run/raw/stats不变、无新执行/ledger写入；取消双结果/冷重开失败；相邻SDK主动abort53480本地aborted后因callback返回deny/closed transport变failed，Gateway原aborted完整不变；相邻54126正常图片同图重放8durable事件/换图conflict，无新发送；相邻55856正常dispose后独立Gateway重放7图片run事件/换图conflict，无execute | 总体失败；真实stdio恢复/拒绝门禁局部有效，host结果保存取决于旧result commit；无旧result的隔离副本组件组合已测，默认Gateway自动重接可达性及不同commit身份未测。53480是已知取消的SDK结果变化，不是unknown/crash或owner reconciliation；恢复等待取消不等于原效果已取消，仍未完成crash/unknown业务reconciliation；业务ledger与费用owner不互代，stats/receipt可读、ACK或防重门禁不替代排空/reconciliation；未证明同未知请求换runId重做安全 |

## 目标中的其他门禁

| 门禁 | 当前证据/缺口 | 完成判定 |
| --- | --- | --- |
| 真实provider | Qwen/vLLM的Chat Completions及Responses stream/complete、受控续接、正常权限/取消、public HTTP和独立冷读有实际输出；Responses终态/工具快照身份差异及取消反例已记录 | 局部已有证据；Google/Anthropic/官方OpenAI服务与SDK组合未验，Qwen兼容协议成功不能替代它们；受控续接非自然故障 |
| ACP | 仓库契约明确未实现；CLI为Module Protocol sidecar；负向PassThrough探针存在报文方向限制 | 未实现/未验收；按 [ACP缺口表](acp-acceptance-gaps.md) 等待实际adapter、标准client和Gateway双向往返，不重复向非ACP入口发报文代替进展 |
| Gateway权限/SDK | 合法allow/deny/timeout、同进程rebind、SDK显式游标及正常usage冷replay局部通过；Responses正常allow/deny亦一致，但取消双结果已由实际stdio双commit及独立冷重开复现；跨进程pending不可恢复，scoped result为E-05 | 总体未验收；非法fixture失败归因已撤回，跨进程权限与取消恢复仍需实现和复验，不把query称自动stream重挂 |
| durable accounting | 原生stats保存invocation/attempt/usage/cost来源；正常/取消已写stats后SIGKILL冷Router可读，1489整Gateway公开3501、25837正常重开3520；Responses57666冷stats215/两旧settle拒绝；受控retention覆盖89851正常重开业务7104/统计3521；37586 completed重放33事件/7086但stats3523，原文件不变/无新增发送写入。retry、写失败、pending/dedup/append屏障、旧结算及取消聚合反例保留 | 失败；承认上述窗口结构化统计持久化，不由raw顶层缺字段推所有存储缺账；业务重放防重不等于费用完整性核对/补账，统计/ledger/raw可读不等于完整逐发送结算恢复；受控竞争/正常重开/重放已测，异常退出/写入中途/断电/自然频率/其他阶段后端仍未验，估算非实付 |
| 部署 | 最近已归档的只读检查（非本轮重跑）：command -v appctl chunkdb4d9f exit1无输出；kubectl config current-context chunk7e1610 exit1/current-context is not set；更早默认API refused亦为历史，本轮没有集群API请求 | 未验收；上述历史环境状态未本轮重验，无新集群API、构建或发布证据；本地HTTP/SSH provider成功不证明线上Gateway/ACP/nsjail/迁移验收 |

## 后续可推进边界

本表只是完成性审计，未声明所有代码逐行审核完毕。public host已补受控空闲超时和真实404拒绝；仍可在C目录补充其他明确缺少的条件证据，每次应先说明缺少哪项证明、再选择最小验证，避免重复同一反例或无变化的环境门禁。修复28项产品反例、实现ACP或执行部署均超出本次写入授权，不能用增加探针代替这些前提。

未来验收需取得对应实现/配置变化，再按上表原始范围核对两端owner、真实调用与持久确认，逐项复验并保留剩余限制。当前不存在可支持goal complete的证据；受控incomplete已由直接adapter/Router推进到公开Gateway、实际stdio结算及独立冷ledger/session汇总，仍未观察自然事件或刷新部署环境。动态证据是本轮进展，不代表产品修复或任何失败门禁通过。
