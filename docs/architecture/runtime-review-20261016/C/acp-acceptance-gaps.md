# ACP 验收缺口与证据边界


<a id="current-acp"></a>

## 当前四态处置（2026-10-19）

本表将**目标实现差距**与**标准client运行证据不足**分别记录。唯一规则为[ACP接入契约](../../acp-integration-contract.zh.md)；每行源行号沿原十一门禁。现有可复用代码为 `src/gateway/client/InProcessGateway.ts:855-950,1414-1429,2335-2343`（提交/查询端点）、`src/gateway/server/GatewayWsConnection.ts:125-157,450-480`（WS交付/rebind）、`src/agent/modules/transport/agentLoopSidecarServer.ts:128-208,368-424,480-548`（**Module Protocol**入口/终态/module call）、`src/agent/modules/llm/hostModelInvokerPort.ts:88-207`（模型方法/close）、`packages/sdk/src/client.ts:1120-1238,1745-1804`（Query/权限）。这些端点已读，但不是ACP adapter；仓库无已实现ACP dispatcher/stdio入口的既有接线证据，原命名搜索仅辅助定位，不单独充当缺失证明。

目标接入路径缺失使以下十一项目标实现均判**不满足**；因为没有ACP adapter/标准client实际运行，每行相应互操作行为判**证据不足**，不把给Module入口的反向/带id负向报文称标准ACP失败测试。总四态不是“所有现行wire均违法”，也不将未支持的目标能力装成当前已发布API。

| 契约行／目标门禁 | 实体/现有类函数端点及证据 | 实现四态 | 运行证据四态 | 差距/限制 | 双方owner／复验条件 |
| --- | --- | --- | --- | --- | --- |
| 11-13/36-37/130 initialize、stdio、能力 | sidecarServer serve/dispatch上述行；acp-stdio-interoperability/INVALID_KIND | 不满足 | 证据不足 | 自有Module入口无ACP JSON-RPC协商；负向不覆盖标准client | E adapter/CLI↔Gateway；实际stdio单响应、stderr隔离、版本/ready拒绝 |
| 20/26/38/131 session/new与回滚 | InProcessGateway session端口及现有绑定；ACP mapping未实现 | 不满足 | 证据不足 | sessionId/project/cwd/MCP就绪和部分失败回滚无ACP路径 | E session adapter↔A/E Session；创建前验证、失败无ready残留 |
| 21/40/65-68/123/132-133/139 prompt输入唯一提交 | Gateway WS submitTurn/真实allow/deny两请求 | 不满足 | 证据不足 | 模型内部两请求不证明prompt重复或幂等；text/resource_link映射缺 | E adapter↔A输入、B request、C模型；正确输入/拒绝/same-session busy/跨session并发 |
| 23/42/69-80/132 update/tool投影 | GatewayWsConnection事件/SDK Query游标及真实工具turn | 不满足 | 证据不足 | 缺agent→client notification；反向update不覆盖 | E projector↔B工具投影/C模型事件；tool/block ID、重复/缺口/结构diff |
| 22/43/77/84-88/135 permission往返 | SDK handlePermission与真实Gateway allow/deny/timeout/rebind；取消有反例 | 不满足 | 证据不足 | 没有ACP agent request→client selected/cancelled→host消费链 | E ACP/Gateway↔D权限、C模型等待；optionId/重复/迟到/timer/单次副作用 |
| 28/41/88/111/134 cancel及完成 | Gateway abort及hostModelInvokerPort close；取消空usage/双结果 | 不满足 | 证据不足 | ACP notification无id/不响应、原prompt等待真实drain未实现 | E adapter↔C iterator、A结果/D工具；正确通知及原owner关闭确认 |
| 26/28/59/112-117/136 failed/unknown断连 | sidecarServer终态/client unknown、TurnRunner与真实SIGKILL/ledger | 不满足 | 证据不足 | Module unknown与公开model_error分歧，非ACP error映射证据 | E adapter/M17↔C原操作、A宿主、D效果；旧generation失效、unknown不重做/不虚假end_turn |
| 39/50/59/137 load/resume历史 | InProcessGateway runGet/replay、独立冷reader和SDK Query | 不满足 | 证据不足 | 历史读取不是活跃permission/settlement恢复；默认不公布可选能力也需明确拒绝 | E adapter↔A历史/B Context/C账；恢复范围明确、零新增模型/工具/写入 |
| 24/94-100/126/138 session MCP | Gateway可选setMcpServers接口；原门禁静态接线 | 不满足 | 证据不足 | 无ACP session隔离/配置转换/失败回滚/重启lease行为证据 | E MCP/composition↔D工具；两session同名、env/header数组、schema固定、最后lease释放 |
| 45-59/139 可选能力与客户端执行 | 当前契约默认不启用；Module capabilities不是ACP返回 | 不满足 | 证据不足 | 不要求凭空支持editor fs/terminal；必须正确协商/拒绝，不把elicitation当permission | E adapter↔D能力/C modality；仅公布已验证项，未支持输入明确拒绝 |
| 19/28/140 stop-accepting/drain/dispose | host close/sidecar pending/delivery-chain及Gateway dispose既有反例 | 不满足 | 证据不足 | transport close不确认宿主模型/工具排空；ACP资源树未实现 | E adapter/root↔C模型/D执行/A任务；停止接单、交互失效、旧项结算/释放、共享MCP不误关 |

最新权限turn迁移[53761/44903](evidence.md#2026-10-19-gateway-权限-turn-与迟到统计迁移写)已归档：真实7088 control冷统计完整，真实7076 overlap落盘被覆盖只剩synthetic8，原业务/live统计完整。它经过公开WS/生产stdio，但未经过ACP、不重开Gateway、不恢复旧settlement，十一项运行证据仍不足。

本文件审查处置齐备不等于ACP接入完成。后续实现/运行验收按各行双方owner进行，当前C审查无需等待adapter开发；旧28问题/原始15实现门禁与所有原报文限制保留。旧goal paused不变；历史active/未完成为旧目标记录。

迁移覆盖补公开Gateway查询30850：真实31仍在raw/原settle，新Gateway真实session的usage回退project/seed8、modelUsage空；control23298 session31完整。仅createLocalGateway公开方法的独立只读调用，不经WS/SDK Query、ACP adapter/client、session-load/prompt/cancel/drain，也不是旧ModelInvoker冷费用恢复。十一门禁、28项open/原始15行、未完成/未通过/未验收、goal active及部署限制保持。详见[evidence](evidence.md#2026-10-19-迁移覆盖后的-gateway-公开统计与-session-回退)。

真实Router迁移overlap67000一HTTP200/31tokens在完整receipt/原结算保持，统计cold却只synthetic8；control37420冷39完整。没有ACP adapter/client、session-load/prompt/cancel/drain、Gateway权限或旧ModelInvoker冷查询，不能以模型真实发送替代ACP十一门禁；并发覆盖补M13.b.2/X05失败。原始15行/28项open、未完成/未通过/未验收、goal active及部署限制保持。详见[evidence](evidence.md#2026-10-19-真实-router-统计在迁移交错中被覆盖)。

统计迁移25513/6fdfd9是独立collector/synthetic历史的并发覆盖及完整write后备份前SIGKILL，不经ACP adapter/client、Gateway权限或session-load/prompt/cancel/drain。冷读8/顺序19不补旧operation/ModelInvoker settlement；并发已确认追加19→8仍阻塞M13.b.2/X05。十一门禁、28项open、原始15行、未完成/未通过/未验收、goal active及部署限制保持，未重复无变化的ACP/部署空探测。详见[evidence](evidence.md#2026-10-19-统计迁移并发覆盖与写后备份前退出)。

图片Gateway正常重开55856/b41ce0补既有公开WS消费链：独立新Gateway20845读取同run/7events/公开统计4171，同图重放/换图conflict/新发送0。未经过ACP adapter/标准client或session-load/prompt/cancel/drain，RunRegistry冷查询不是旧operation或费用owner reconciliation；正常dispose不补crash。十一门禁、28项open、未完成/未通过/未验收、goal active及部署限制保持。详见[evidence](evidence.md#2026-10-19-图片-completed-run-的独立-gateway-正常重开)。

图片run同活跃Gateway防重54126/b8ae68：同图/键序变化重放8durable事件、换content冲突、新POST0，原4172tokens及业务历史不变。不是ACP session-load/prompt身份或断线恢复证据，未运行标准adapter/client/permission/cancel/drain；业务RunRegistry短路不等于旧模型费用/未知效果reconciliation。十一门禁、28项open、未完成/未通过/未验收、goal active及部署限制保持。详见[evidence](evidence.md#2026-10-19-已完成图片-run-的同图重放与换图冲突)。

Gateway inline图片93034/76ee88已到生产WS/Session/默认stdio/Router/冷业务ledger，同4171tokens及Red；仍未运行ACP标准client/adapter、媒体prompt装配、session-load/cancel/drain。业务cold读取时原Gateway仍活，不是旧费用恢复或跨重启ACP运行恢复，费用内建估算；upload/SDK Query亦未运行。十一门禁、28项open、未完成/未通过/未验收、goal active及部署限制保持。详见[evidence](evidence.md#2026-10-19-gateway-inline-图片真实-turn-与冷业务汇总)。

图片reference两协议22714/9d8086局部正向仅到生产canonical物化/ModelRuntime/真实请求receipt及usage106/166，未经过ACP adapter/标准client、Gateway附件/permission/session-load/cancel。冻结源输入不变不是M11权威revision核对，冷raw可读不是旧费用恢复；Responses截断不映射prompt完成。首配置门禁失败保留。十一门禁、28项open、未完成/未通过/未验收、goal active及部署限制保持。详见[evidence](evidence.md#2026-10-19-图片-reference-物化后的双协议真实请求)。

retention/clear独立collector补证4808/dd907b：受控持锁交错中clear空journal被compactor旧seed写回，cold重现12 synthetic tokens。只补生产统计组件竞争，未运行provider/Gateway/SDK/ACP或旧结算，不据此证明ACP session-load账恢复、cancel/drain或标准adapter行为。十一门禁、28项open、未完成/未通过/未验收、goal active及部署限制保持。详见[evidence](evidence.md#2026-10-19-retention-压缩与-clear-的独立进程竞争)。

SDK主动取消53480/90e891仍非ACP取消验收：Query.abort确认Gateway aborted后，未取消的canUseTool signal与仍等待的应用回调正常返回deny，SDK在关闭连接发送决定而本地result改failed/transport_error，durable业务终态不变。3592tokens在raw/stats/公开查询，冷业务汇总为空；没有ACP adapter/标准client/session-load/cancel或drain报文，不把WS abort ACK、SDK本地失败或cancelled ledger等同ACP排空/费用reconciliation。十一门禁、28项open、未完成/未通过/未验收、goal active及部署限制保持。详见[evidence](evidence.md#2026-10-19-sdk-权限回调等待中的主动取消终态漂移)。

Responses SDK与Router enabled正常统计77792：真实deny送达/工具0、7445tokens在SDK两查询/Gateway/冷统计和业务ledger一致，费用内建估算。现有生产SDK/Gateway消费链仍非ACP adapter/标准client/session-load/permission/cancel，正常cold collector不补旧prompt费用reconciliation。十一门禁、28项open、未完成/未通过/未验收、goal active及部署限制保持，详见[evidence](evidence.md#2026-10-19-responses-sdk-启用-router-的逐笔统计对照)。

Responses生产SDK Query正常deny36272：真实回调一次、deny送达/tool0，SDK业务结果7468tokens与Gateway/冷ledger一致；Query.usage另读disabled Router统计0，与同Gateway接口相同。该现有SDK/Gateway链不是ACP标准client/双向permission或session-load/cancel恢复，不能映射为旧prompt费用已确认；ACP十一门禁、28项open、未完成/未通过/未验收、goal active/部署门禁保持。详见[evidence](evidence.md#2026-10-19-responses-sdk-query-权限拒绝与两类用量视图)。

2026-10-19统计迁移/UNI补证只涉及生产collector的synthetic旧文件与冷查询，没有ACP adapter/client、permission/session-load/cancel报文；主/备用候选迁移不构成ACP账恢复或旧operation核对。D原生效果后Host crash与C副本新aborted/旧incomplete继续分开，均不能映射为标准ACP原操作取消已确认。十一门禁、28项open、未完成/未通过/未验收、goal active及部署限制保持，详见[evidence](evidence.md#2026-10-19-统计迁移独立进程与四场景-uni-续审)。

缺旧result的取消恢复组件证据72032：真实Gateway crash history副本中生产TurnRunner/stdio在capabilities前abort，未查owner就保存aborted/输出turn_completed，而冷ledger仍incomplete。不能将该返回/保存映射为ACP原prompt取消已确认或未知业务已resolved；原Gateway SDK仍unknown。非默认Gateway自动恢复，ACP十一门禁、28项open、未完成/未通过/未验收、goal active及部署门禁保持。详见[evidence](evidence.md#2026-10-18-无旧-result-的-incomplete-恢复取消保存-aborted)。

恢复取消经host保存补证93464：真实unknown transcript副本上生产TurnRunner/writer/stdio在capabilities前取消，原result commit拒绝aborted覆盖，旧error与unknown分歧保持，无新terminal或执行。此为隔离副本上的生产组件组合，非ACP session/load/cancel或Gateway自动恢复；不能由commit拒绝称原业务已reconcile。ACP十一门禁、28项open、未完成/未通过/未验收、goal active及部署门禁保持。详见[evidence](evidence.md#2026-10-18-恢复取消经-turnrunner-被既有-result-commit-拒绝覆盖)。

恢复等待取消相邻证据48758：真实新Module Protocol握手在capabilities交付前host abort，原operation recover0，直接runner返回aborted而持久ledger仍unknown；无execute或新写入。不能把这个本地返回值映射为ACP原prompt cancel已确认、未知效果已resolved或持久业务已aborted。ACP十一门禁、28项open、未完成/未通过/未验收、goal active及部署门禁保持。详见[evidence](evidence.md#2026-10-18-恢复握手取消绕过原-unknown-核对的返回值边界)。

持久unknown真实Module Protocol握手补证57776/b05b57：新stdio hello/capabilities后host读取原result_unknown，无reconciler即拒绝重做且无execute/模型/工具/写入；公开Gateway终态与底层unknown分歧保持。该局部拒绝不能映射为ACP标准failed/unknown/session/load/cancel已验收，更未实现业务或费用reconciliation。ACP十一门禁、28项open、未完成/未通过/未验收、goal active及部署门禁保持。详见[evidence](evidence.md#2026-10-18-持久-result_unknown-经真实新-stdio-握手拒绝重做)。

Gateway crash后的Module Protocol防重补证16395/16004：真实新stdio hello/capabilities后host ledger仍incomplete，拒绝execute且模型/工具/写入0；SDK另一路保留result_unknown，旧权限不可消费。原operation拒绝重做既不恢复未知业务，也不提供ACP session/load/cancel/permission接口或费用reconciliation。ACP十一门禁、28项open、未完成/未通过/未验收、goal active及部署门禁保持。详见[evidence](evidence.md#2026-10-18-整-gateway-crash-后-incomplete-operation-的真实-stdio-拒绝重做)。

真实stdio新binding补证7073/198481：现有Module Protocol hello/capabilities后host按operation恢复完整completed result/messages/7081tokens，无execute或新模型/工具/写入；费用统计仍3521。此为现有sidecar生产路径局部正向，不能当ACP session/load、标准client或permission/cancel恢复验收。ACP十一门禁、28项open、未完成/未通过/未验收、goal active及部署门禁保持。详见[evidence](evidence.md#2026-10-18-真实-stdio-新握手后的已知终态冷恢复)。

operation身份冷恢复94613仅现有Session ledger生产recover调用：同operation可换request/binding恢复完整业务result7105，四durable字段不匹配未命中/write0；公开费用统计仍3521。该owner原语不是ACP session/load或M17真实新binding协议重放，也不证明旧ModelInvoker费用结算恢复；ACP十一门禁、28项open、未完成/未通过/未验收、goal active保持，无部署操作。详见[evidence](evidence.md#2026-10-18-retention-缺笔下业务-ledger-的-operation-身份冷恢复)。

retention重开completed重放37586：现有Gateway WS精确重放33历史事件/7086业务用量，公开费用统计仍3523，异内容conflict、历史权限false/新增发送0。业务幂等不能替代费用完整性reconciliation，亦非ACP session/load/标准client/permission恢复验收；十一门禁与28项open、未完成/未通过/未验收、goal active保持。无部署操作。详见[evidence](evidence.md#2026-10-18-retention-缺笔与-completed-run-跨重启重放)。

Gateway retention正常重开session89851：新进程真实WS读回原completed run/events/7104tokens，公开费用统计仅3521，fetch/title/新POST0、旧权限不可再消费。此为既有Gateway协议正常重开，非ACP session/load/标准client/费用reconciliation；不能由业务恢复完整推统计逐笔完整。十一门禁及28项open、未完成/未通过/未验收、goal active保持，无部署操作。详见[evidence](evidence.md#2026-10-18-retention-交错后整个-gateway-正常重开的业务与费用统计)。

Gateway发起权限turn的retention反例session30573：真实allow/工具1/两HTTP200、业务live/run/冷transcript7082而原生冷统计3522，raw两笔在。现有WS/Session/native stdio不是ACP标准client/双向报文；业务冷汇总与统计不一致仍需未来费用映射/完整性核对。无ACP session/load/permission option/cancel排空/旧账reconciliation或部署证据；十一门禁及28项open、未完成/未通过/未验收、goal active保持。详见[evidence](evidence.md#2026-10-18-gateway-权限-allow-turn-中的-retention-统计覆盖)。

retention覆盖后公开查询session68565：真实两笔/raw/原prepared结算62仍在，独立新Gateway usage/modelUsage仅31；control18317完整62，Gateway fetch/title0、原文件不变。公开统计读回成功不保证逐笔完整，原prepared可查也不是ACP session/load或权威旧账恢复；本轮没有Gateway发起turn/WS/权限或ACP往返。首70402探针公开投影预期错误保留。十一门禁及28项open、未完成/未通过/未验收、goal active保持，部署未操作。详见[evidence](evidence.md#2026-10-18-retention-覆盖后的原结算重查与-gateway-公开统计)。

真实Router retention交错session53958：两真实HTTP200/raw/原内存attempt共62tokens，第二笔stats已append后被受控rename覆盖，cold仅31；control24255完整冷62。未来ACP费用投影仍需持久确认/完整性核对，不能由正常冷读或raw存在推权威旧结算恢复；本轮无ACP adapter/client/permission/cancel/session-load、Gateway或部署请求。首48417为探针比较错误，十一门禁及28项open、未完成/未通过/未验收、goal active保持。详见[evidence](evidence.md#2026-10-18-真实-router-统计追加在-retention-交错中被覆盖)。

retention锁竞争session6314仅synthetic记录/独立生产collector进程与受控compaction暂停：已append统计被rename覆盖，cold只剩12/原23tokens。未来ACP费用投影不能以observe返回或stats曾可读当持久确认；本轮无ACP adapter/client/session/load/permission/cancel往返，也无provider/Gateway/crash。十一门禁及28项open、未完成/未通过/未验收、goal active保持；部署未操作。详见[evidence](evidence.md#2026-10-18-retention-锁超时追加与-compaction-覆盖交错)。

本轮重新读取ACP契约1-65、package bin与sidecar CLI：契约仍目标/未实现/未验收，两个bin无ACP入口，实际CLI创建AgentLoopSidecarServer并serve或TCP；所查Gateway装配文件无ACP/initialize/session-new接线命中。结合已读行为保留十一门禁，不单凭名称或无命中证明所有代码不存在手写协议。完成性主表已纳入近期宿主证据并标明部署检查为历史；无新增ACP client/报文或部署请求，28项open、goal active。详见[evidence](evidence.md#2026-10-18-原始门禁主表与近期证据一致性复核)。

Responses续接session57666仅直接ModelRuntime/Router及独立新Router冷查询：实际两POST、首83tokens未交付、末215进入原生账/持久统计且可冷重建，旧settle均拒绝。未来ACP费用投影不能由stats可读补造未知首笔费用，或当作旧settlement/session恢复已完成；本轮无标准client/adapter/permission/cancel/drain往返。十一门禁及28项open、未完成/未通过/未验收、goal active保持，部署未操作。详见[evidence](evidence.md#2026-10-18-responses-续接的持久统计与旧结算冷查询)。

整Gateway crash统计session1489：已落盘3501tokens在SIGKILL后由replacement公开查询完整保留，但SDK result_unknown/run interrupted/operation ledger incomplete及旧权限失效均在。未来ACP费用与session/load映射不能把provider stats completed当业务operation完成或权限恢复；本轮无ACP adapter/标准client/permission option/cancel排空/reconciliation。十一门禁及28项open、未完成/未通过/未验收、goal active保持，部署未操作。详见[evidence](evidence.md#2026-10-18-整-gateway-sigkill-后的原生统计与-unknown-分层)。

取消统计正常Gateway重开session25837：独立新实例公开usage/modelUsage恢复同3520tokens及原估算，旧aborted run仍空usage/不变，新turnUnpaired/fetch0/tool0。此为正常dispose/新进程的Gateway统计查询，不是ACP session/load、标准client、permission恢复、cancel排空或旧ModelInvoker settlement/reconciliation；十一门禁与28项open、未完成/未通过/未验收、goal active保持。首10831探针预期错误和上轮执行范围更正均已归档，部署未操作。详见[evidence](evidence.md#2026-10-18-取消统计经独立-gateway-重开的公开查询与探针范围更正)。

取消统计session50592仅真实Gateway/native stdio Module Protocol对照：3521tokens统计可冷读而业务cancelled result/replay空usage，同tool双持久错误结果仍在。ACP未来费用投影不能把业务usage{}当确认零费用，也不能从stats可读推旧settlement或cancel排空已核对；本轮没有标准client、permission optionId/session/load或ACP cancel通知往返。十一门禁与28项open、未完成/未通过/未验收、goal active保持；部署环境未变化未重复空探测。详见[evidence](evidence.md#2026-10-18-权限取消的原生统计冷读与空业务终态分层)。

本轮Gateway预算拒绝session42480与真实allow统计session1162均为现有WebSocket/Session/native stdio Module Protocol证据。前者未发送估算账30tokens/.000015、业务failed终态可冷ledger恢复；后者真实两POST/工具1、7079tokens及估算费用.0035875可冷统计重建。无标准ACP client、initialize/session/load、permission optionId或cancel/drain/reconciliation往返；正常terminal与stats可读不替代旧费用结算或异常权限恢复。十一门禁及28项open、未完成/未通过/未验收、goal active保持；部署环境未变化，本轮不重复空探测。详见[evidence](evidence.md#2026-10-18-gateway-预算拒绝冷-ledger-与真实-allow-统计对照)。

角色hook终态冷JSONL对照session45845/chunkd13f43 exit0仅in-process Loop/durable model adapter/recorder及独立reader，三格result/replay空usage、策略终态完整保存。未装配operation ledger/stdio/TCP/ACP或Gateway权限，不能由commit receipt可读推owner核对或旧费用结算恢复。十一门禁及28项open、未完成/未通过/未验收、goal active保持，详见[evidence](evidence.md#2026-10-18-角色预算-hook-终态的-jsonl-冷重放与账的边界)。

Loop角色预算hook对照session70250/chunkb9e34d exit0仅in-process生产Loop/Router/端口/HookRuntime；使用sidecar能力装配函数不代表实际启动Module Protocol或ACP传输。未发送估算账可影响受控hook，turn usage仍{}；没有Gateway权限、durable transcript、重启或owner reconciliation。十一ACP门禁及28项open保持，整体未完成/未通过/未验收、goal active，详见[evidence](evidence.md#2026-10-18-角色预算拒绝的-loop-hook-费用策略与终态边界)。

原生ModelRuntime角色预算对照session96456/chunkc318c0 exit0补发送/receipt/stat边界：拒绝格无发送却有compat估算账，显式同模型控制格真实275tokens完整raw/原生账/stat/独立冷读一致。未经过Loop、Gateway/SDK权限或ACP传输，原Router在冷读时仍活；不能用它验收ACP身份、权限取消或跨重启结算。首82956探针比较错误保留，十一ACP门禁及28项open、未完成/未通过/未验收、goal active保持。详见[evidence](evidence.md#2026-10-18-角色预算拒绝与真实模型显式选择的收据冷统计对照)。

角色admission/accounting五格chunk2102e5 exit0仅生产parser/Router/模型端口的受控输入输出；未启动Module Protocol或ACP传输、Gateway/SDK、权限回调，也没有receipt、持久统计或跨重启结算。主agent启发式预算拒绝后的compat估算账补既有P2，不构成ACP身份/权限取消或reconciliation通过。十一ACP门禁、28项open、整体未完成/未通过/未验收及goal active保持，详见[evidence](evidence.md#2026-10-18-角色启发式到预算拒绝与兼容结算的受控链)。

role来源纯函数补证chunk93e4f8 exit0：主agent输入在缺Agent类tools时仍可标subagent，stats投影启发式decision。它不证明实际委派、ACP session身份或跨端owner核对；真实分支未单独观测，语义待裁定，十一ACP门禁与28项open保持。

Router正常deny统计联验session30648/chunk3bea13 exit0：真实两POST/工具0、raw/stats/RemoteGateway公开用量/run/独立transcript及collector冷读一致7185tokens。传输仍为现有Gateway与native Module Protocol链，未出现ACP adapter或标准client双向往返；独立collector读取时原Gateway仍活，不是权限或旧settlement跨重启恢复，费用仅built_in_estimate。首34342为probe结构比较错误exit1保留，role=subagent待归因。十一ACP门禁继续未验收、28项open，整体未完成/未通过/未验收，详见[evidence](evidence.md#2026-10-18-真实-router-正常-deny-的逐笔统计公开用量与独立冷读)。

统计scope session9671仅公开in-process Gateway查询：两个项目对synthetic journal均返回project88，missing session时usage仍88但modelUsage空、两者scope同project。未来ACP费用映射不能未经核对把project标签当项目过滤、把空models当该session已确认零费用。无ACP client/session/load/permission/cancel、真实turn或租户验收；十一门禁及28项open、部署未验收保持。

统计home归属session33702仅公开in-process Gateway用量查询：pilotHome参数固定B，进程环境A/B分别读8/80synthetic tokens，不能把参数指定目录当费用恢复存储边界。无ACP session/load、client、permission/cancel或模型调用；不扩成租户隔离结论。十一门禁、28项open和部署未验收保持。

schema Gateway构造session24109已实测createLocalGateway对synthetic缺usage journal同步抛TypeError，语法坏行与stats关闭对照可构造；后者空账不代表已确认零费用。三格无ACP dispatcher/client、监听服务、permission/cancel或prompt，不能将Gateway装配函数证据升级ACP兼容或部署验收。十一门禁、28项open保持，原首53711探针错误不作产品缺陷。

schema Router传播session58407仍无ACP运行：synthetic缺usage文件在stats启用/retention下阻断Router构造，关闭stats或Router只得到空统计；没有provider/permission/cancel请求，不能把空统计投影成确认零费用或恢复完成。Gateway启动/ACP装配尚未动态验证，十一门禁、28项open及部署未验收保持。

统计schema受控冷读chunk9774a9没有ACP交互：合法JSON缺usage可使collector构造TypeError，语法坏行对照仍恢复首末记录；均为synthetic文件，不是provider回报或实际Gateway/ACP启动证据。未来费用投影需区分“无可用统计结果”与确认零费用，不能把文件仍在或JSON可解析视为reconciliation。十一门禁、28项open及部署未验收保持。

真实retention session4098仅Router统计分支：三完整raw/live93tokens与cold62的差异仍在，无ACP报文或费用reconciliation。本轮重读package bins及sidecar CLI，仍装配Module Protocol；ACP契约状态仍未实现/未验收。未向非ACP入口重复发送伪JSON-RPC替代进展。appctl定位失败、Kubernetes context未设置，未发起集群业务请求或部署；十一门禁及28项open保持。

retention归档重放chunk79493f不新增ACP证据：生产collector在过期fixture触发清理后可得到全有效JSONL，却仍只恢复第1/3笔62tokens，粘连的第二笔未补回；无过期对照保持原坏行。未来ACP费用投影不能以文件已清理或二次冷读稳定替代逐发送完整性/owner reconciliation。无新增模型请求、标准client或permission/cancel往返，十一门禁及28项open、部署未验收保持。

坏尾历史session5348仅直接Router/ModelInvoker及独立统计冷读：三笔真实raw/live93tokens，cold保留第1/3笔62tokens，遗漏紧邻受控半行的第2笔。既有和后续完整行可读不等于逐发送费用账完整，更不能把缺失的31tokens算已确认零费用；配置为默认无retention，非实际crash或ACP恢复。本轮无标准client、session/load、permission/cancel报文，首74548探针比较失败保留；十一门禁、28项open及部署未验收保持。

统计断尾session96544/55634为直接Router恢复对照：真实31tokens完整raw/live结算在，无换行坏尾使后续完整统计冷读为空，换行对照保留31及估算费用。未来ACP费用投影不能把空统计当已确认零费用或据raw完整声称reconciliation完成；本轮无标准ACP client、session/load、permission/cancel报文，预置坏尾非实际crash。十一门禁及28项open保持，部署未操作。

费用来源session88481仅直接Router/ModelInvoker与统计冷读：真实31tokens按审计配置计0.000102/configured_price，冷reader换价后保留历史而新估算0.0102。ACP未来费用投影须保留这种来源区分，不能将配置价或统计重建当provider实付/settlement确认；本轮无ACP client/报文、session/load、permission或cancel排空。十一门禁、28项open及部署未验收保持。

completed重放session55066为Gateway正常关闭后独立实例证据：47条历史含旧permission，但旧allow+remember=false、fetch/tool/sink0，7096终态及文件不变；异内容conflict，独立新turn重新提示/deny，冷总14504一致。重放交互事件不代表可消费权限恢复，已知run终态也不等于ACP session/load、permission optionId、cancel drain或费用reconciliation。十一门禁与28项open保持，父进程未kill，部署未操作。

Gateway正常重开session26710：首turn remember后正常dispose原实例，独立进程新实例同key新turn重新提示，deny已消费/执行新增0；旧7083及新7365、冷总14448与四真实收据一致。Gateway布尔remember的session生命周期不定义ACP allow_always/session/load持久语义；本轮没有标准ACP client、optionId、cancel notification/原prompt排空或费用reconciliation，父进程也未被kill。十一门禁及28项open保持，原close_session/14474证据保留，部署未操作。

pending 恢复责任链复核仅为 Gateway/M12/M13 源码证据：发送前 success 占位、完整 raw receipt、Router stats 冷重建、ModelInvoker 内存结算与 operation ledger 是不同事实，详见 [恢复分层](evidence.md#2026-10-18-pending-恢复责任链与结算证据分层)。未来 ACP adapter 不能从其中任一层可读推 session/load、权限恢复、cancel 排空或费用核对完成；本轮未新增标准 ACP client/报文、optionId 往返、reconciliation 或部署证据。十一门禁、28 项 open 和整体未完成/未通过/未验收保持；close_session/deny/14474tokens 正向仍仅属于此前 Gateway 场景。

Gateway append前session4526：真实3499tokens标准事件保留而生产receipt0/pending1，独立ledger incomplete/terminal0、SDK result_unknown，旧权限false/工具0/新POST0。probe-held响应不能作为ACP交互、取消排空或费用收据，pending outcome=success也不能覆盖responseComplete=false。与append后对照只补Gateway异常窗口，十一门禁和28项open保持；原close_session/14474证据保留，部署未操作。

Gateway crash冷operation补证session55027：真实3503tokens完整receipt及标准usage保留，SDK公开result_unknown但独立生产ledger只有incomplete/无terminal，旧pending不恢复/决定false/tool0/新POST0。ACP未来恢复不能把运输层unknown、账本incomplete、原文可读和费用结算视为同一收据；无标准ACP client/permission option/cancel排空或owner reconciliation。本轮十一门禁与28项open保持，原close_session/14474证据保留，部署未操作。

Gateway remember显式关闭session34568：公开close_session后规则清空，同key新turn重新提示，deny送达/execute新增0，四真实请求与冷总14474tokens一致。该Gateway session生命周期不等同ACP session/load或allow_always持久语义；没有标准ACP client、permission optionId或取消原prompt排空证据。十一门禁及28项open保持，跨进程权限与durable settlement/部署仍未验。

正常Gateway remember下一turn session43543：真实allow+remember后，同session新run再次工具调用无新permission提示/执行1，四POST与完整收据、两轮及冷总14412tokens相等。这补Gateway live授权消费正向，不包含ACP optionId/allow_always、标准client、cancel排空或跨进程权限/结算恢复；不能由正常两turn通过替代取消后Unpaired失败。十一门禁及28项open保持，部署未操作。

真实Gateway remember/abort双序session69706/23053：迟到allow+remember=false/无session audit_tool规则，反序true/轮末规则保留；工具均0，却同tool双持久错误结果使下一turn/冷Gateway Unpaired，3520/3523tokens取消汇总空。仅Gateway boolean remember及同WS请求、真实Module Protocol stdio/模型与冷读，没有标准ACP permission optionId/allow_always、cancel notification、原prompt排空返回或持久授权恢复。十一门禁和28项open保持，不能将RPC送达或工具0作为ACP取消验收。

remember取消组件补证chunkfa6106：生产hook/coordinator同步消费allow+remember后，即使同栈abort，恢复后仍写入session allow；abort先到则迟到allow=false/无规则。此为直接组件顺序及后续PermissionRuntime查询，没有ACP optionId、标准client、原prompt返回或cancel排空。不能将其boolean remember语义等同ACP allow_always、持久授权或撤销契约；十一门禁与28项open保持，真实Gateway下一turn仍受既有Unpaired反例阻断。

Gateway deny→abort反序session67860：同WS先deny紧接abort，deny delivered=true/tool0，但3519tokens在取消汇总中仍空、两个持久工具错误结果使下一turn及冷重开Unpaired。与上轮反序deny=false分开记录；Gateway权限裁决已送达也不能替代ACP原prompt取消排空、工具终态及费用归属收据。本轮无标准ACP报文/client/option响应往返，11门禁和28项open保持。

Gateway abort/deny提交交错session38441：同WS先发abort紧接deny、未等待响应，deny delivered=false/tool0/pending空，但3521tokens汇总空、两个持久错误结果使下一turn及冷重开Unpaired。这是Gateway公开RPC/真实stdio及冷读证据，没有标准ACP无id cancel notification、原prompt等drain返回或permission response往返；不能据abort RPC已返回、deny未消费和工具0宣布ACP取消完成。11门禁及28项open保持，反序/allow/timer/多client交错亦未由本格覆盖。

Responses权限异常退出补证session17980：生产Gateway append后SIGKILL，replacement保留3577tokens完整收据和旧权限事件，却无活跃permission/旧决定false；同run重放不发新POST，SDK Query/runs.result为result_unknown，普通WS丢final unknown。该格扩展真实兼容协议及Gateway/SDK边界，没有ACP报文、标准ACP client、permission选项往返或排空/reconciliation；十一门禁与28项open不变，完整收据不能作为ACP交互恢复证明。

2026-10-18，HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`。结论：**未实现、未验收**；本表不新增或关闭 C 问题，28 项 P-heading 仍全部 open。

Responses incomplete受控Gateway session21320：实际Module Protocol stdio结算estimated48，模型length却业务completed/空usage，冷ledger/session仍相同，raw12330保留。这里只补Gateway宿主映射证据，未来ACP不能由业务completed/运输收据完整推生成文本成功或provider用量已确认；无标准ACP client/报文，十一门禁不变。

Responses incomplete后续session65822为Router/原生stats受控分支：raw53但结算及冷统计estimated38，旧settle仍拒绝。ACP adapter未来不能以统计可读或模型length终态推provider usage已核对；本轮没有ACP报文或Gateway权限/取消链，十一门禁及28项open不变。

Responses incomplete受控分支session32070仅为直接ModelRuntime/冷收据对照：raw52保留但标准usage事件缺失、length结束。没有ACP报文、Gateway/SDK、权限或费用结算；不能由message_end或完整运输收据推ACP完成/费用确认。自然事件与官方provider亦未验，十一门禁和28项open不变。

Responses内部续接session86177为直接Router/ModelRuntime受控终帧截断，实际两POST、末215tokens结算；首83仅wrapper可见、无未知attempt账。没有Gateway prompt重放或ACP报文，模型内部续接不能当ACP prompt重提/断连恢复/费用核对通过。十一门禁、28项open与部署未验收保持。

Responses统计/结算冷查询session40073为直接Router/ModelInvoker证据：53tokens与attempt结构化统计可冷重建，但新Router旧invocation的settle仍must be closed。不能由公开统计/原始收据可读推ACP会话费用已恢复；本例无Gateway、ACP报文或权限/取消排空，十一门禁及28项open不变，费用仍本地估算。

Responses取消session14296是Gateway/实际stdio Module Protocol证据：cancel ACK后出现同工具两次持久结果，3596tokens已知用量仍不进入aborted汇总；下一turn及冷重开失败、新POST0。不能将cancelled=true ACK、pending为空或raw收据可读当ACP取消排空收据；没有ACP notification/request_permission/client response，十一项门禁未变。当前Qwen兼容服务正常allow/deny成功也不补该取消缺陷或M13持久结算，28项open。

Responses身份对照session13628：Gateway pending/工具事件/续接/冷transcript采用同一流式call_id，但同真实响应completed快照经生产非流式parser得另一ID。公开permission_request的payload为工具业务输入，toolCallId需读权威pending记录，本轮已核对；不能从该payload臆造ACP关联字段。未来ACP恢复/update/permission映射必须明确采用的业务身份与来源，当前没有ACP adapter报文、标准client或快照恢复行为，本格不改变十一门禁与28项open。

Responses Gateway权限session82833/97020补allow/deny正常分支：真实工具1/0、两次模型请求及用量冷重放7224/7355一致，工具call_id到function_call_output匹配。这是Gateway已知审批接口与Qwen兼容服务的模型协议往返，没有ACP agent→client request_permission、optionId/client response、initialize或cancel/drain报文，也未运行SDK Query或跨重启pending。因此可复用为未来adapter宿主对照，十一项ACP门禁仍未验收，28项open。

Responses协议补证session56477/88249仅为直接生产ModelRuntime对真实Qwen兼容服务的stream/complete：usage52保留、raw receipt冷读匹配，但stream终帧completed内status=incomplete而canonical stop，complete为length。adapter的stopReason与provider终态需独立核对；本例没有ACP报文、标准client、Gateway权限或清理排空，不能据HTTP200/自然结束公布ACP完成能力。官方OpenAI服务/SDK及原M13结算恢复未验，十一门禁与28项open不变。

SDK回调异常格session47009：旧permission重放时handler抛错，Query failed/permission_callback_error，实际自动deny delivered=false；raw final和独立runs.result仍result_unknown，原run interrupted。应用层failed不能替代业务owner的unknown事实，收到旧权限事件也不等于可消费。无ACP callback/标准permission响应或取消排空协议，本格不改变11项ACP门禁和28项open。

官方SDK Query终态补证session64599：生产binding交接后收到result_unknown error，result()返回unknown/recovery；与旧GatewayWsClient丢final不同。重放permission调用旧callback、实际deny delivered=false，故收到permission事件不代表活跃请求恢复。此为SDK/Gateway真实跨重启对照，没有ACP initialize/session/permission报文、标准ACP client或drain验收；11项ACP门禁和28项open保持。

interrupted同run重提session28922：replacement重放旧7事件至失效permission_request，WS final封套另含result_unknown，但GatewayWsClient iterator忽略final.event而只正常结束。新POST0与异内容conflict仅证明RunRegistry防重，未恢复permission callback或旧结算。ACP adapter不能由本地迭代器自然结束推成功/已知终态；本格未发ACP报文或调用SDK Query，不改变11门禁和28项open。

Gateway append后退出对照session70685：完整生产receipt3504tokens在整个Gateway SIGKILL/替换后逐字保留，pending0；但替换实例依然无活跃permission、旧binding stale/旧allow=false，run interrupted、原权限事件在，新POST0。证明审计可读并不建立ACP权限会话恢复或cancel/drain屏障；没有ACP报文、标准client或旧ModelInvoker账恢复，11门禁和28项open不变。

整个Gateway在真实permission/append窗口SIGKILL补证session21886：已交付3501tokens仍在标准事件，replacement读interrupted run/旧permission事件，但无活跃权限/迟到allow=false/tool0/新POST0；生产receipt0、发送前pending1未变，session replay空并提示未完成turn。这个阶段的异常退出已有证据，仍没有ACP标准client/cancel/drain/权限重建或旧结算恢复，不能把run可读作为这些门禁通过；11项ACP门禁与28项open保持。

Gateway权限watch补证session67095：实际SDK资源watch仅收到本连接decide提示，旁观连接在list可见pending期间无requested、消费后无resolved；不同key消费true与重复正确key消费false都向各自连接发resolved，通知key取请求参数。ACP adapter不能把这类提示直接当标准permission消费收据或跨连接广播保证，需明确session/cwd映射与owner政策。本轮无ACP报文或标准client，不改变11项门禁及28项open。

unknown后新工作对照session77276：sidecar SIGKILL后替换Gateway，显式新runId/独立prompt真实完成11521tokens；旧unknown及其公开completed/model_error和pending不变。新工作不构成旧owner核对，也不证明相同未知请求换runId重做安全；无ACP transport或标准client，不能据后续成功关闭unknown/drain/recovery门禁，28项open。

session34540追加replacement退出后的独立完整冷replay：45entries、diagnostics=[]，旧11497tokens标准usage在而旧turn_result空，session只汇总新11521，旧unknown和pending不变、冷读POST0。此为M13.c.2/X05证据，仍无ACP报文、permission映射、远端cancel/drain或旧settlement恢复，不改变11项ACP门禁。

原生stats持久失败session31090/95781：真实31tokens的内存settlement completed不保证统计文件持久，解除路径阻塞后flush/shutdown仍无补写，冷读request0；正常写入对照完整恢复。此为Router原生统计边界，未运行Gateway/ACP，也未由raw收据补造费用账；ACP drain/费用与恢复门禁不能由内存完成或stats enabled代替，28项open。

权限资源project参数对照session16473：SDK在同token/同session传不同未注册projectKey仍能list/allow原pending（工具1），但durable run按该key无记录。Gateway live permission实际session/request全局，SDK公开类型/请求却携带projectKey；需明确adapter的ACP session/cwd→Gateway owner映射及参数政策，不能直接把SDK key当隔离保证。未运行第二注册项目或跨用户授权，更无ACP报文，门禁不升级；28项open。

模型调用子进程终止对照session89817/43930：真实complete已返回33tokens，在受控append前SIGKILL只留无响应/usage的pending，append后SIGKILL则独立冷读完整receipt/同用量；reader均不调用provider。补模型审计写入窗口，未运行Gateway或ACP adapter，更不能由完整receipt读回推ACP cancel/drain、活跃会话恢复或M13费用恢复通过；28项open。

Gateway实际dispose对照session52528/90655：权限等待时local.dispose清pending并终止原流，工具0/迟到allow=false；同时post-turn async维护resolve已disposed registry，原策略exit1，显式诊断监听后才完成冷读。run/replay空usage与两条同tool错误持久保留，冷读成功不消除关闭失败。没有ACP cancel notification/request_permission/client response或标准client；此为Gateway关闭反例，不能作为ACP清理/取消、跨重启恢复或费用账验收，28项open。

pending独立Gateway对照session29225：原宿主真实permission仍等待时，新Gateway同存储读同running run及permission_request事件、SDK游标连续，但pending=[]且原requestId allow=false；原pending未被消费，原宿主后续allow成功/tool1/用量冷汇总7086tokens。durable事件不是已恢复的交互注册，不能据runGet/observe成功公布活跃ACP恢复能力。原宿主未退出，也无ACP agent→client request_permission/client response或cancel通知，不能把该并存读对照当ACP重启失败；权限/恢复/清理门禁仍未验收。

SDK Query对照session14549/80650：真实Gateway取消/正常turn的Query两个用量接口、SDK连续游标、durable run与同run冷Query重放已有联验，POST0、stats/raw/transcript不变；取消Query result却completed/aborted_streaming，而run资源为aborted。该差异说明SDK流封套不能直接当ACP stopReason或清理收据；没有agent→client ACP update/request_permission、标准client response或cancel notification。仅补Gateway/SDK边界，ACP十一门禁仍未实现/未验收；同run冷重放也不是活跃ACP会话恢复或模型结算恢复。

断连权限timer对照session14326：原web关闭后无人有效裁决，Gateway生产权限timer消费保留pending并拒绝工具，迟到SDK allow=false；后端正常续接且显式游标可读终态。这是Gateway同宿主期限政策，不是ACP client超时响应/cancel notification/断连政策互操作证据，也不是宿主进程重启；ACP门禁保持未验收。

断连控制边界session99676：原web在权限pending时断开/binding释放，公开SDK不rebind仍可批准并使同宿主turn完成，后续显式游标连续取回终态；原stream不恢复。这补Gateway资源路径，不能代替ACP transport断连后的pending失效/保留政策、标准client请求响应或宿主进程重启恢复，ACP各门禁保持未验收。

公开SDK控制资源补证session47468/29550：两个独立SDK控制连接可list/respond原web turn的pending，竞争裁决唯一消费，工具跟随实际胜出决策1/0、后续list空/重复false。这验证Gateway既有SDK资源政策，不是ACP请求/response或optionId映射；原web保持在线、无timer/cancel重叠及跨进程恢复，各ACP门禁仍未验收。

Gateway竞争裁决对照session33020/7626：同WS无等待提交相反决策，首true/次false，完成后重复均false、工具1/0。这只补Gateway单次消费；没有agent→client ACP request_permission或client selected/cancelled响应，也未验证optionId、独立client、timer/cancel竞态及跨进程恢复，不升级ACP门禁。

Gateway权限用量对照session36126/27727：显式deny与生产1200ms权限timer超时后，工具不执行、迟到allow=false，下一turn成功且两turn token冷汇总与三笔真实wire相同。这补充Gateway正常分支，未发送ACP报文、未运行标准client，也没有补上agent→client permission请求/option response往返或跨进程pending恢复；ACP各门禁保持未验收。

后续turn对照session63544：Gateway允许新turn在已取消旧recall pending期间执行，新主调用正常完成，但迟到recall使memory case trace跨turn错配并持久保留。该宿主观测反例补充cancel/drain门禁，不能单看新turn成功就认定旧资源已排空；无ACP报文/权限请求，也未证明Context污染，不作为新增ACP动态测试。

追加memory取消对照session19219：真实abortTurn已返回且SDK/run为aborted时，原生recall fetch signal仍未取消、retrieve仍pending；因此契约111/134的清理门禁不能由abortTurn返回或SDK终态单独证明。此为Gateway/memory反例，无ACP报文、无权限审批请求，不推广为ACP adapter动态失败；原权限三分支/跨重启pending证据及其限制继续保留。

依据仓库 `docs/architecture/acp-integration-contract.zh.md` 的日期标记目标契约逐项核对。本轮没有重新读取在线 ACP 规范，也没有固定规范版本或使用官方 schema 校验；以下“要求”均指该仓库契约，不构成对当前在线标准的独立认证。

## 现有入口和探针能证明什么

- `package.json:21-24` 仅声明 `pilotdeck` 和 `pilotdeck-agent-loop-sidecar`。`src/cli/pilotdeck-agent-loop-sidecar.ts:28-38` 实际创建 `AgentLoopSidecarServer`，默认 `serve()`，可选 TCP；它不是 ACP adapter。`src/cli/index.ts:1-6` 只是 server/Gateway 导出。
- `acp-wiring-probe.mjs` 的 `runtimeAdapter` 根据命中文件路径是否含 acp 推断，`stdioEntrypoint` 根据 bin 名称推断，dependency 只匹配指定名称。这是启发式清点：没有 ACP 依赖并不排除手写协议，命名不同也可能漏检。当前“未实现”结论同时依据契约状态、已读 CLI 接线和既有入口行为，不单凭三个 false。
- `acp-stdio-interoperability-probe.mjs` 与 method matrix 使用 `PassThrough` 调用 source-TS `AgentLoopSidecarServer.serve()`；没有启动正式 CLI 子进程、真实编辑器或标准 ACP client。`INVALID_KIND` 证明该 Module Protocol dispatcher 拒绝给定 JSON-RPC 外形输入，不能称 ACP 互操作全链测试失败或通过。
- method matrix 中 `initialize`、`session/new`、`session/prompt` 是按 client→agent 外形构造的请求，但并未成功初始化或创建 session；后三者不能独立证明 ACP 方法处理。`session/cancel` 带 id，和契约的无 id notification 不符；`session/update` 带 id 且由 client 发向 agent，方向/报文种类均不符。原始 5/5 INVALID_KIND 结果保留，仅作入口边界证据。
- `acp-permission-direction-probe.mjs` 将 agent→client 的 `session/request_permission` 反向发送，源码已明确限制；不存在收到 agent 请求、选择 option、回传 response 并核对宿主裁决的往返证据。

## 逐项门禁

下表行号均属于 `docs/architecture/acp-integration-contract.zh.md`。Gateway 名称为 TypeScript Port，不直接当远程 wire 方法名。

| 门禁及契约位置 | 当前可复用证据 | ACP 仍需的具体证据与状态 |
| --- | --- | --- |
| stdio/初始化/能力协商，11-13、36-37、130 | Module Protocol 入口拒绝 initialize；CLI 直接装配 sidecar | ACP dispatcher、真实 client/stdin-stdout、版本冲突/未 ready 拒绝、单次响应与 stderr 日志隔离；未实现/未验收 |
| session/new 绑定与失败回滚，20、26、38、131 | Gateway Port 有 newSession/resumeSession | cwd/project 绑定、MCP 就绪后才返回 sessionId、部分失败后无可执行半成品；无 ACP 证据 |
| prompt 输入与唯一提交，21、40、65-68、123、132-133、139 | 真实 Gateway 正常 turn；合法 permission allow/deny/timeout 各两次模型调用并完成 | text/resource_link 顺序、整次拒绝不支持附件、canPrompt/canElicit、session_busy 与不同 session 并发；无 ACP 证据，不能拿内部模型 retry 计数当 prompt 重复提交 |
| update/tool 投影，23、42、69-80、132 | Gateway durable 事件和 SDK 显式游标有连续性证据 | agent→client notification、真实 toolCallId 关联、block/delta 去重、结构化 diff、gap/溢出报错；反向 update probe 不覆盖 |
| 权限往返，22、43、77、84-88、135 | Gateway 三分支、同进程 rebind、旧 decision 拒绝/新 decision 生效、tool 一次；permission 取消有独立反例 | agent 发请求、client 返回本次 selected/cancelled、optionId 校验、重复/迟到/超时与 tool 终态关联；无 ACP 往返证据 |
| cancel/清理完成，28、41、88、111、134 | Gateway 公开取消可产生 aborted；native retry 取消与 permission 取消结果不同，已报告 usage 仍会被空终态覆盖 | 正确无 id notification 不响应；原 prompt 等宿主取消/排空确认再返回 cancelled；无 ACP 证据，abortTurn 的 Promise<void> 不足以证明完成 |
| failed/unknown 与断连，26、28、59、112-117、136 | 自有 sidecar SIGKILL 后 ledger result_unknown，但公开 run completed/model_error；冷重开同 run 重放不新增 POST | ACP 应用错误、旧 generation/pending 失效、不虚假 end_turn、不自动重发；同 run 去重在 RunRegistry 截止，未触达 ACP 或 sidecar reconciliation |
| load/resume 与历史，39、50、59、137 | Session 冷读与 SDK 显式 run 游标各有局部证据；scoped SDK result 仍为 E-05 | 默认不公布；有序历史投影、无重复写/工具副作用、活跃 run 拒绝或独立恢复验收；无 ACP 证据 |
| session MCP，24、94-100、126、138 | Gateway Port 有可选 setMcpServers | 两 session 同名隔离、env/headers 数组转换、发现失败回滚、首次执行前 schema 固定、重启配置核对/lease 释放；接口存在不证明目标政策实现 |
| 可选能力/客户端执行，45-59、139 | 契约定义默认不启用；未见 ACP 能力返回 | 实际能力只公布已验项；拒绝不支持内容/配置，不隐式调用 editor fs/terminal，不把 elicitation 当 permission；无 ACP 协商证据 |
| stop-accepting→drain→dispose，19、28、140 | 既有 sidecar close failure/unknown/delivery-chain 反例；Gateway dispose 后仍可能保留 pending receipt | 真实 adapter 停止接单、交互失效、等待宿主结算/排空、共享 MCP 不互相关闭；transport close 不能充当完成收据；无 ACP 证据 |

## 验收顺序和保留限制

先有经生产 Gateway 装配的 ACP adapter 和明确可调用入口，再用标准 client 验 initialize/new/prompt/update；随后验证权限双向往返、cancel/unknown、内容拒绝、MCP 隔离、停止排空，以及门禁允许后才公布的历史恢复能力。每项保留 JSON-RPC request/notification/response 的方向、id、run/permission/tool 关联和宿主终态；不能以替代 Loop/stub 的通过结果宣称编辑器兼容。

实现 adapter 超出本次只写 C 审计目录的范围。已有真实 provider/Gateway/SDK/冷读证据可用于后续对照，但没有任何一项自动升级为 ACP acceptance。部署控制面缺口沿用既有记录，本轮未重跑部署或 provider 请求。
