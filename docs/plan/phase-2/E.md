# 阶段2 E 组

## 最终有限动作执行登记 O1/K1/K2/P1/P2

按acceptance“23:00批次回收与最终有限动作授权”顺序继续，无逐项等待再批。沿execution-discipline，仅当前明确缺格最小验证，不跨A/B/D整文件writer，不安装/共享build/远端provider/提交部署。旧goal工具状态仍保留，不能以文档进度伪complete。P0-23/E242当前为后续阶段已授权、尚未启动；先前未授权文字仅为历史。

O1独占新增`tests/composition/E-phase2-reload-observation.spec.ts`：原registry.reload在原公开runtime lease持有时更换generation，真实原router/provider observation和原execution handle；旧释放后producer ended、新producer独立，同一store显式source/scope查询且不重emit历史。normal与仅旧producer ended sink失败两输入，模型/统计/执行/trace全部tmp或本地fixture；复用原关闭/drain证据，不重验全Port。

O1最终2/2 exit0（98599已收），strict13389 exit0；日志`/tmp/pilotdeck-phase2-E-reload-second-20261020.log`及`...reload-strict-20261020.log`。真实原router两发送、execution create/stop/dispose各2、old/new producer独立、旧lease释放前零end/释放后1 end；故障仅旧end emit失败1，业务计数不变，原显式live source query两attempt/两turn且重复无emit，保持incomplete。首轮0/2日志`...reload-first-20261020.log`保留：测试误省sourceId，model.attempt存在live与stats两个source，原接口正确返回source required；补显式live source后通过，生产未改。

K1独占新增`tests/sdk/E-phase2-optional-events.spec.ts`，真实localhost WS→原GatewayTransport→公开query：未知可选非终态业务event、已知assistant event扩展字段、terminal扩展字段三个固定输入；核显式映射与后续合法输出/result不失真，复用unknown terminal/seq既有证据，不重跑分类全集。不需生产新透传功能。

K1最终3/3 exit0、strict13805 exit0，日志`/tmp/pilotdeck-phase2-E-optional-second-20261020.log`及`...optional-strict-20261020.log`。原wire保留扩展、facade显式命名未知event为pilotdeck.*，public消息保留字段而result()仍按既有结果DTO不输出任意extension；后续hello输出/成功终态保持。首次入口误从client.js import不存在query，加载失败日志`...optional-first-20261020.log`保留；改从原public index导入后通过，无生产修改。

K2独占新增`tests/sdk/E-phase2-query-controls.spec.ts`。固定原7个Query控制方法，不增加能力：现有initialize内guard/E26、未开始flag/thinking和rewind正常已只读核。新增真实原GatewayWsConnection缺port路径（setModel的set/clear异构分支各一输入）及setModel等待catalog/updateSettings等待connect期间close的两个后续写入反例。若证实E-owned client.ts缺guard，先登记精确修改点；不跨域writer、不展开全状态矩阵。

K2第三轮8/10，两个真实反例为close后catalog返回仍session_model_set、connect返回仍update_settings，精确日志`/tmp/pilotdeck-phase2-E-controls-third-20261020.log`。先两轮fixture漏clientVersion/旧protocol1.1握手被正确拒导致10cancel，日志first/second保留，不记产品失败。现登记E唯一生产writer原`packages/sdk/src/client.ts`：7控制入口与其await后使用同一个timeout/abort guard，setModel另在catalog后核；guard不以done判断，保留正常结果后原允许control/rewind，不改wire/capability/领域效果。修复两个已定位迟到写入，不扩到其他API。

K2修后原10输入10/10 exit0、strict5171 exit0，日志`/tmp/pilotdeck-phase2-E-controls-final-20261020.log`及`...controls-strict-20261020.log`。因生产加guard影响正常控制，额外只复验原permission auto、未开始flag、thinking+完成后rewind三案3/3 exit0，`...controls-positive-20261020.log`；updateSettings原allowlist单案定向另收，不重跑42 control/E26全集。当前guard复用原timeoutError/abort signal，不把自然done当close；7方法固定集合外未改。

P1独占新增`tests/sdk/E-phase2-package-exports.spec.ts`：单次原SDK tsconfig全源码输出全新tmp包，拷贝原package.json exports布局，仅symlink现有node_modules；从包外import原`.`/`./embedded`、类型声明消费以及entities缺能力零request拒绝。所有编译/consumer/artifact写tmp，不运行原package-install.spec.ts的shared build/install，不认证正式发行或旧peer。

P1最终1/1 exit0（52811已收），测试入口strict exit0；`/tmp/pilotdeck-phase2-E-package-first-20261020.log`与`...package-strict-20261020.log`，工件`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-package-exports-MuM97k/acceptance.json`含三个子命令实际日志。SDK全源码原tsconfig/declaration构建、包外consumer编译、独立Node import均退出0；原exports恰`.`/`./embedded`，8函数可用，entities两旧能力拒绝且request0。该构建已包含K2最后生产修复。K2原updateSettings allowlist单案1/1 exit0另见`...controls-settings-positive-20261020.log`。K1后将fixture handshake改用当前原protocol常量1.2，仅复验受影响三输入`...optional-final-20261020.log`3/3 exit0，不再用硬编码1.1冒当前peer。

O1精确范围补强登记：早2/2仅原router/lease没有公开terminal计数，不能以此签原有限表终态子义；现同一个新专项改沿原Gateway submitTurn/closeSession，仍持旧public runtime lease跨reload，并用原Node world。中间gateway首轮因fixture world空对象初始化TypeError（1fail/1cancel）、补真实Node world后2fail仅自然释放stop期待2实为0；Gateway正常lease release原合同只dispose、不必调用stop，原creates/disposals均2且业务/终态/query已过。两个中间日志`...reload-gateway-20261020.log`/`...reload-gateway-second-20261020.log`保留；不把测试误期望当生产泄漏，不给生产添加stop。本批最终以`...reload-final-20261020.log`和末尾strict收取为准，旧结果不认证补强后源码。

### P2 本轮增量同输入台账（只读，无新baseline）

P2唯一writer本E.md与P0-29-evidence.md，不新增测试/动态。原阶段1scope/gap/terminal/初始化沿下面已保留前后证据；没有冻结before全量源码，不认证SDK整体旧新发行parity，原两装配parity测试也不扩大为全部功能。

| 精确输入/批准适配边界 | 原失败与修后同输入证据 | 本轮只读结论与限制 |
|---|---|---|
| E05/E06 durable run项目scope/页gap；只转发原project并校验seq，不写第二history | 阶段1E.md217–223：原recovery新12项先全失败→12/12；扩大后13pass/10fail→原recovery18+init22+Gateway history6组合46/46；真实WS双project同session/run原证据1692及E12补证 | 原失败/修后来自当时同专项，不是当前重跑；不同扩大输入不相减成通过率。无冻结before发行工件，本轮只签原输入修复边界；abort跨project新增门禁已由协调拒绝 |
| E12显式host分类/先行诊断/尾错/unknown，公开字段裁决后实现 | 阶段1E.md816–839：首组合29pass/1fail仅新session recovery期待错误；最终独立编译54/54（42新+12原）及旧选定6/6，保留原failure记录；其早EV-E12同run failed/live与durable completed原问题仍存档 | unknown terminal/live+durable及错误列表已覆盖；不把fixture host分类或本轮K1可选字段等同冻结旧reader已纠错 |
| E26初始化connect/session/model/prompt及late Hook/MCP，停止后不submit/不迟到发布 | 阶段1E.md135/223/239：原新增6先0/6→扩大22/22；原139组合与后42组合各按当时输入记录，中间fixture405/406与abort runId误用保留 | 原guard内路径只读复签，不全矩阵重跑；K2的两guard外异构路径另列下一行，不用E26旧green冲销新缺陷 |
| 纯文本live与durable同block一份输出，原SDK durableRunOutput修复 | 本轮实读first与final pure-text.json：两者request均1；first durable.output=live.output两遍，final逐字相等。日志`...sdk-text-first-20261020.log`/`...sdk-text-final-20261020.log`；原5个输出unit与17个恢复回归有界通过 | 结构化只读exit0，未重跑。按run/block identity合并、不同block同文本保留，不按内容相等去重；原strict55545误报已改52053 exit0，不改写历史 |
| 默认SDK fork/resume原cut，携带真实step completion及既有nested session映射，E forkSession消费点批准 | 本轮实读fork-failure→fork-fixed→resume-final三工件：最后assistant turn step completion 0→1→1，nested session mismatch 3→3→0，fork followup failed→failed→completed，request4→4→5。工件原路径见本E.md场景7节；A原专项3+1及E最终1/1/strict0分别保留 | 原输入先补闭合仍因ledger nested身份失败，最终两者都修后成功；不能把中间validators ok当场景通过。无伪造completion/未来terminal，非Node持久层丢事实，不代签tool-results/subagents实际复制 |
| K2 close期间setModel等catalog/updateSettings等connect，原7控制范围 | 原新专项第三轮8/10，两反例确有close后session_model_set/update_settings；只加timeout/abort guard后同10输入10/10、strict0。first/second握手fixture取消另列，原正常control3+1回归通过 | 本轮精确同输入red→green，不是SDK全功能parity；自然result done不当close，完成后rewind仍过；没有冻结旧发行/全baseline，版本parity仍外部输入 |

上述pureText/fork五JSON本轮结构化检查exit0，未改原工件；原规范审批和writer边界沿acceptance/阶段1授权保留，没有临时改输入绕过旧故障。

最终O1 Gateway normal/旧end sink失败 **2/2 exit0**（86449已收），联合O1/K1最后源码strict **60782 exit0**，日志`/tmp/pilotdeck-phase2-E-reload-final-20261020.log`与`/tmp/pilotdeck-phase2-E-reload-optional-strict-final-20261020.log`。每案两个turn各turn_completed1/error0/tool0，模型2/create2/dispose2，原自然close stop0；两个原model.stats producer各end1（故障案旧end尝试抛错1），历史原scope不变，显式source查询两turn且重复无emit/发送，query保持incomplete。最终工件为该log的两个artifact root，末尾JSON包含关闭后counts与全部turn events，不复用先前router-only JSON。K2十输入10/10+原正常3+1、K1当前协议3/3、P1全源码包外1/1均按各自日志分列，不拼成一次全套。P2只读完成。所有本批动态/strict/子命令进程已收退出，无A/B/D生产跨写、远端provider、install/shared dist/lib、commit/push/deploy；P0-23已授权后续但本批未启动。

最终工件结构化实读exit0：O1 normal `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-reload-observation-gfDuNb/acceptance.json`、old sink failure `.../E-reload-observation-LhDSwS/acceptance.json`；K1三个输入分别`.../E-optional-event-kbDmIX/acceptance.json`、`.../E-optional-event-qEssgv/acceptance.json`、`.../E-optional-event-wY5h4o/acceptance.json`（共同前缀同上述tmp目录）。60身份/唯一60，当前X17/S14/M24/L4/O1。原client.ts/E.md scoped whitespace0；四新增专项及P0表no-index --check均无诊断（exit1仅新增diff）。只本批生产增量为client.ts七控制guard，既有durableRunOutput/fork等dirty保留，D同时工作不覆盖。原方法目录本地结构证据复用，client行号因插入发生正常位移，不把旧行号当当前源码定位权威。

## D74/146 默认 Stdio 与实际 HTTP Trace 登记

按协调23:00 acceptance派工，E独占新增 `tests/composition/E-phase2-tool-provider-trace.spec.ts`；固定自然tool call前后两次真实localhost HTTP原adapter请求，默认stdio、实际Node工具效果、原parent/attempt/requestLog/audit/trace query，正常及sink失败两输入。stats/trace全部显式临时隔离，不用fixture stats冒充actual audit，不远端provider/安装/shared dist。C/D只读提供原领域精确断言，跨writer缺陷定向交接，不自动跨写。A119已限定收口不重跑。

附属只读工作：收敛P0-29原60行L/M余量为有限精确动作表，复用原工件/复签，合并重复生命周期，P0-23 O类留阶段3；不新造全版本门禁、不据表存在认证执行。get_goal仍旧阶段1objective blocked、updatedAt1792404123、tokensUsed5785449/time11576，工具不能恢复/改objective，保留原事实，沿本次明确派工执行。

### D74/146 本轮交付与限定结果

仅新增上述测试，生产代码无改。两输入均使用默认原stdio Loop、原OpenAI HTTP adapter/parser和真实127.0.0.1服务：第一次SSE自然提出read_file，实际Node world读取一次，第二次HTTP正文携同一toolCallId及实际文件内容。原PreToolUse/PostToolUse各一次，execution严格保持session/turn/run/operation白名单，原ambient parentSpan与host root相同，不补request/attempt身份。原公开工具开始/成功各一次、turn_completed一次；create/dispose各一次，重复原query无新HTTP/emit/读取。

每案原stage与terminal audit各两条；真实收包Buffer与audit requestBody UTF-8 bytes完全相等，requestBytes、requestLogId/requestId/logicalCallId/attempt及session/turn/run/workspace逐项核对。stage仅准备快照responseComplete=false，terminal成功/http200/responseComplete=true；原native settlement每invocation一attempt且attemptId等于audit.requestId。原provider attempt、canonical span/parent及provider-encoding输出相联；未另外断言M13 journal row，不把native settlement证据扩成新统计逐行验收。

正常原query仍incomplete/reconstructable=false，保留canonical及各transform/provider_encoding_mapping_unavailable；不以实际bytes相等伪造来源mapping完整。故障只在第一条非strict provider.attempt.started emit抛错，原业务仍成功，原query明确sink_loss、sequence_gap:<原producerId>、provider_attempt_unobserved/provider_attempt_missing；严格deliver、原audit stage/append未被替换为假成功。append原promise和observation flush均等到完成。

最终动态 **2/2、0fail/cancel/skip/todo、exit0**（12351已收退出），日志`/tmp/pilotdeck-phase2-E-tool-provider-second-20261020.log`。最终聚焦strict ES2022/NodeNext/noEmit **31761 exit0**，日志`/tmp/pilotdeck-phase2-E-tool-provider-strict-final-20261020.log`；无共享输出。两最终JSON结构化实读通过：normal `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-tool-provider-trace-23qh5X/acceptance.json`，failure `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-tool-provider-trace-UWPXvp/acceptance.json`。原JSONL、HTTP正文、events/transport/records/hooks/native entries全部留在各临时root，不清理失败工件。

首轮动态 **1/2、exit1** 保留在`/tmp/pilotdeck-phase2-E-tool-provider-first-20261020.log`及原failure root `E-tool-provider-trace-1RdqQC`：正常通过，故障案业务/身份/audit已过，末尾错误期待无producer后缀sequence_gap；修为原query的sequence_gap:<producerId>合同后两案通过。首次strict89827 exit0在增补C/D身份断言前，最终以31761为准，不以首次覆盖最后源码。已交C/D最终工件只读窄复签；本地D74/146联合缺口已补，协调验收与全部provider/版本/平台边界分列。无远端provider、安装、shared dist/lib、commit/push/deploy，A119不重跑。

P0-29有限余量表已在`P0-29-evidence.md`逐一保留原60来源，读原条款与现成工件而非新建审查身份。A121原义是运行TCP断链后的unknown/禁止重做，不强加owner crash业务恢复；B126只证明SIGKILL缺end，不混用。D给R1/R2/O1去重，SDK给K1/K2/P1，余下只读签证S0与增量parity登记P2；本批仅列后续动作，没有启动这些新测试。P0-23仍阶段3，阶段2/P0-29继续开放。

C已写C.md窄复签，D已回只读结构化复签：HTTP/audit/native settlement与自然工具效果/parent条款在上述两输入内通过，无C/D生产缺陷。证据边界明确：原始收包Buffer未持久化到JSON，bytes相等依据专项原Buffer断言和最终2/2；JSON在关闭前保存且不含dispose字段，dispose1依据专项末尾原断言及最终通过日志，不由JSON单独认证；不代签M13 journal。60行结构检查为60身份且去重60，分类X17/S12/M24/L6/O1；六个补证组合R1/R2/O1/K1/K2/P1与两个只读S0/P2。tracked scoped whitespace0，新增测试及证据文档no-index --check均无诊断（exit1仅新增diff）；所有本批动态/strict进程已收退出。

## A119 Host Invocation 与 Commit 接线执行登记

本轮沿 README 22:30 及 host-local factory 补充裁决，唯一 writer 为 `EntityTracking.ts`、`TraceStore.ts`、`createLocalGateway.ts`、`InProcessGateway.ts`、新增 `tests/composition/E-phase2-host-commit-entity.spec.ts`，以及 E 原 shared-sink 专项的 source 目录适配。原 A/B producer 不跨写；当前 B 源码 owner 为 `host`，scope 为 `session`。只用原 RuntimeRecord 同 envelope fanout，可信 registry project/workspace 注入；原 retain/release、strict trace delivery 保留。接收连续性使用原 envelope 的紧凑序列区间，不存第二份事实历史；合法非实体仅参与连续性。验证真实 Gateway→HostTurnUnitRuntime→原 transcript commit、两 sink 故障隔离、一次效果、查询无 emit、释放与缺省 factory/异常清理。

本轮 get_goal 仍返回旧阶段1 objective、blocked、updatedAt=1792404123、tokensUsed=5785449/timeUsedSeconds=11576；无恢复/改 objective 工具，不伪 complete。按最新明确授权执行本项，P0-29/阶段2不据此整体验收。

精确 writer 追加原 E `tests/sdk/E-phase2-tool-query-chain.spec.ts` 一处 live source alias 随目录新增类型同步；仅定向原 scenario 2 验证，不重跑十场景。序列 watermark 按原 capacity 限定 producer 与离散区间数量，裁剪显式 `sequence_history_lost`，不将观测历史截断冒充完整。

### A119 本轮交付与验证

消费A原CommitReceipt及B原lifecycle最终元数据，E只在原TraceStore factory增加可选entity sink、原InProcessGateway增加host-local可选factory，并由createLocalGateway通过registry可信projectRoot/resolveProjectStorageId装配。原RuntimeRecord仅生成一次后同envelope分发；trace emit失败仍送entity、entity失败仍送trace并计原droppedRecords。严格deliver仍由原trace决定是否接受，memory store不冒充delivery consumer；trace拒绝保持原错，entity失败不覆盖trace成功。缺省factory沿原路径；factory异常先释放原preflight资源再持久化错误，下一run成功证明无workspace/session admission泄漏。

RuntimeEntityStore合法无entityChange记录仅参与紧凑原序列区间、不进实体历史；非法元数据仍invalid、真实缺序仍sequence_gap、迟到补齐可消除gap。原eventId/producerId/sequence不重编号；容量裁剪显式sequence_history_lost。live类型目录新增host.unit.invocation/session.commit，原两个E测试alias同步。查询仍只读原共享store；未从冷source重emit、无第二业务store/producer/barrier。

新增专项最终7输入：mixed连续/真缺序/非法/限界；实际Gateway→HostTurnUnitRuntime→原native commit的normal/entity throwing/trace throwing/ack loss四案；strict deliver；factory失败→缺省下一run。四案核同store、可信scope、host原invocation与unit、commit原operation及实际entry receipt、原一次accepted write、normal模型发送1/ack0、终态不重复、重复run/query不新增emit或效果、host producer start/end各1、dispose幂等。ack实际entry已写但保持result_unknown，无entity receiptId/无commit-input confirmed。sidecar原producer保持独立身份，不伪造成宿主producer。

组合新7+原query5+C/D2最终 **14/14、exit0**，日志 `/tmp/pilotdeck-phase2-E-host-commit-final2-20261020.log`（49783已退出）。追加commit entityId精确查询与严格delivery成功/拒绝后，仅重跑受影响四案+delivery **5/5、exit0**，`/tmp/pilotdeck-phase2-E-host-commit-delivery-final-20261020.log`。SDK仅受alias影响scenario2+8 **1/1、exit0**，`/tmp/pilotdeck-phase2-E-host-commit-sdk-alias-20261020.log`（20955已退出），其余十场景不重跑。最终定向strict收取见本节结尾，生产代码未再改。

失败历史保留：first3/6，fixture默认辅助模型未禁用且捕获遗漏strict trace deliver；second3/6误将sidecar lifecycle producer都断言同host；修fixture后third6/6。后组合13/14唯一新factory案误取不存在local.router，同时strict-final报该两行exit2，删误用后factory最小1/1，组合14/14。各日志保留 `/tmp/pilotdeck-phase2-E-host-commit-{first,second,third,final}-20261020.log` 及 strict-final；不记为业务失败或掩盖。新文件no-index whitespace无诊断（exit1为新差异），tracked scoped whitespace0。

来源 [A coverage119](../phase-0-work-items.md#src-a-coverage-119) 与 [A conformance147](../phase-0-work-items.md#src-a-conformance-review-147) 的“两个A生产实体未接同store”已在当前源码本地限定补齐，P0-29原行已更新；全实现/平台/provider/旧peer仍开放，不关闭阶段2。用户重批两个catch helper沿既有实现，不重复创建；无install/provider远端/commit/push/deploy/shared dist。

最终 strict **26155 exit0**，日志 `/tmp/pilotdeck-phase2-E-host-commit-strict-final4-20261020.log`，覆盖新专项/原query/CD shared专项及受alias影响SDK专项全部递归依赖；最后增量5项 **88375 exit0**。全部执行进程已收退出。

状态：执行中，首项 P0-20/E-10。唯一 writer：原 E 会话。

有界目标：P0-20 观测/trace/query 牵头；P0-21 统一实体查询/SDK 牵头；P0-29 联合入口牵头。

沿阶段1整文件 writer 及阶段2协调裁决：TraceStore、transport/composition/Gateway/SDK归E；RuntimeObservation/ObservationBuffer及原观测测试归B；EntityTracking原B日志writer，本次正式移交E独占。scope root 注入共享副本、双 project 同 ID 隔离、flush loss 不丢/child remote barrier；查询能力/export/cursor/授权/默认脱敏/重启 gap，至少两真实领域源。领域 producer 交 A–D。

遵循 [总表](README.md)。开始前在此记录 get_goal 真实结果、原来源行、精确文件 writer、依赖与最小验证。无法恢复旧 goal 不伪 complete，不阻止已授权可执行工作。

## 本轮执行登记

2026-10-20 实际 `get_goal` 返回原阶段1 E objective（P0-08–10/12/11 等，原文仍禁止阶段2），status=`blocked`，updatedAt=1792404123，tokensUsed=5785449，timeUsedSeconds=11576。工具没有恢复/修改 objective 能力，不伪 complete/recreate；按用户最新阶段2授权执行。

来源：阶段0 P0-20 正文197–204及附录 E/coverage L239、240、241、243、255、256（阶段0文件2826–2868）；原 E/issues E-10（158–168）、E-19（341–368）、E-20/21/25；P0-21 正文206–214及合同262–282。P0-29 正文282–289，联合证据矩阵后续登记，不以首项通过关闭整组。

精确 writer：E 整文件维护 `src/agent/runtime/observation/TraceStore.ts`（阶段1 README313显式从B移交）、`EntityTracking.ts`（本次协调正式从B移交）、新增 `tests/agent/runtime/E-phase2-trace-integrity.spec.ts`、本文件。阶段1旧例外仍将 `RuntimeObservation.ts`、`ObservationBuffer.ts`及原观测测试归B，E只读。其他组现有dirty与pnpm-lock保留。

首项：E-10 integrity append 纳入原 write tail；只移走待写snapshot，新增loss保留，失败恢复原snapshot，flush并发串行且原异常传回。最小验证覆盖同producer扩展、新producer全丢、并发flush、写失败恢复、结束水位交错，使用真实临时JSONL及受控fs阻塞。后续E-19省略workspace不跨scope合并独立推进。

依赖：B负责共享producer child/remote结束屏障和scope correlation扩展；A请求原SessionEventStore/read/subscribe宿主源接口，E待现有entity/query形状核对后交准确类型与注册位置，不另建权威store。C/D领域源同理。未写共享dist，无provider发送、提交、推送或部署。

## 首项交付与交接

E-10：flush integrity append串入原tail，detach本次loss snapshot，新overflow留待下次；写失败恢复snapshot并保留原错，tail恢复供后续flush。query除原collector_loss外保留`collector_loss:<producerId>`，全丢producer仍可归属。E-19：配置存在但workspace省略/空白时直接`unavailable/workspace_required`，不扫描任何workspace，不再跨scope合并；显式workspace继续原行为。无新增持久账或业务效果。

新增测试最终3/3、exit0（Node22/pnpm10.32.1）：并发3次flush、同producer新增范围、全丢producer、ended overflow；受控integrity append失败后原错与范围重试；两个workspace完全相同session/turn/model/message/context/provider log IDs，显式查询各自complete/reconstructable，省略scope两轮始终unavailable/空records。真实临时JSONL及本地invocation log；provider为fixture，无网络发送。原trace-store.spec.ts 5/5；原E-phase1-trace-delivery.spec.ts 5/5；最终新增入口strict noEmit exit0，无共享输出。

历史失败：首轮新增两项因fs mock未syncBuiltinESMExports而cancelled（原delivery5项通过），同步并在after恢复后2/2；跨workspace首轮message选择人工引用未连Context导致reconstructable false，改同Context身份的真实message后3/3。strict首轮providerLogs联合类型不能直接访问workspaceId，改in guard后exit0。保留失败，不当生产缺陷。

B交接准确签名（已交协调）：RuntimeCorrelation可选readonly `projectId?: string`、`workspaceId?: string`、`actorId?: string`；retainProducer签名不变，owners进入共享producer，child/remote共享结束屏障，scope继承可信root，不由remote覆写。E后续调用点为TraceStore.createStoredRuntimeObservation及Gateway root；D负责Tracking binding。B不写TraceStore/EntityTracking。

A交接已落盘类型（EntityTracking.ts）：`EntitySourceScope { projectId, sessionId, actorId? }`；`RuntimeEntitySource { id, entityTypes, scope, read(request): Promise<EntitySourcePage> }`；request含可信scope、可选entityType/entityId/operationId/source cursor、必需limit；page schemaVersion1、durability、completeness、reasons、RuntimeRecord[]及nextCursor。`EntitySourceResolver(scope)`仅宿主装配，不从wire注册。source cursor由原owner生成，query外层cursor后续由E封装source+scope，不把客户端actor当授权。A可在其领域新增adapter文件从原SessionEventStore.read消费同源事实，并校验request.scope与绑定scope一致；没有真实历史或未知映射返回明确gap，不伪造complete。注册位置由E后续在createLocalGateway的entitiesQuery装配处接resolver及原共享sink，A不跨写CLI。此时只有类型，尚无注册/授权/分页/SDK实现，不声明P0-21完成。

当前仍开放：P0-20 entity scope/reasons/root及B barrier、D TRACK03/04；P0-21真实source/授权/cursor/脱敏/SDK/重启边界；P0-29联合矩阵与适用验证。Trace局部green不关闭整个20/21/阶段2。

B新scope字段落盘后，E已消费到TraceStore.createStoredRuntimeObservation：原scope.workspaceId与identity.projectId/actorId注入既有RuntimeCorrelation，createTurnObservation execution兼容透传可选字段。新增真实JSONL root复制用例。Gateway root/领域接线仍待各原owner来源，不从workspace猜project授权。integrity成功写出后清除已记录storageFailed pending位，后续空flush不重复写同一失败事实；失败后重置仍交原tail guard，不覆盖原错。

最终新增入口4/4通过，0cancel/skip/todo，exit0；EntityTracking及该入口联合strict noEmit exit0。E三已跟踪文件diff --check exit0；新增测试no-index --check无诊断（exit1只表示新增）。本轮所有测试/编译进程均已收取退出，未改旧blocked goal状态。阶段2整体继续开放，本轮仅交首批独立实现及source类型交接。

## 第二批写集与实现

协调已批准：E继续EntityTracking.ts、createLocalGateway.ts及公共EntityQuery可选字段；新增`src/composition/entityQuery.ts`、`tests/composition/E-phase2-entity-query.spec.ts`。Gateway两原E公共文件`src/gateway/client/InProcessGateway.ts`和`src/gateway/protocol/types.ts`将query返回类型引用只读EntitySourcePage，原EntityHistory继续用于memory兼容投影。旧query方法/capability暂保留，production缺projectId明确拒绝；新能力/版本协商与SDK待下一批，不认旧peer通过。

A已交`createSessionEntitySource`。实读原storage.restore会acquireWriter，不用于查询；Gateway adapter只调用原`storage.persistence.load()`并释放未restore的包装，复用同一后端事实，不申请writer、不写投影。默认host authorizer只准boot project；跨project须宿主注入`entityQueryAuthorizer`返回可信scope，wire actor不参与授权。多源必须显式source或entityType，外层cursor绑定授权scope/filters/limit与source，分页每次重授权。默认投影只保留实体阶段/关联，不返领域payload、project路径或原错误。

live store冲突/淘汰原因绑定project/session，query先选scope后归属reason；省略project且同session跨project返回project_ambiguous/空记录。live source返回memory/process_local，缺历史unavailable并保留memory_history_process_local；cursor锚点丢失明确gap。全局无归属无效记录不污染已知scope。producer序列连续性按原producer全部保留记录核验后仅给被选producer传播，避免实体过滤导致假gap。

首轮新测试1pass/2fail：授权调用数期待8实际7、after先删临时目录再dispose造成ENOENT，均为测试错误，已修；第二轮E3/3通过。联合D12项中11pass/1fail：其新增跨project测试仍期待旧无project混合12条，而E已按scope返回project_ambiguous/空；已交D迁移断言，不改D测试。strict最先捕获boot/project可选string，已加host绑定guard与已验证query字段后重新验证。未掩盖历史失败。

追加E既有composition writer：`ProjectRuntimeRegistry.ts`、`ProjectRuntimeResourcesBundle.ts`，新增host-local可选`sessionExecutionProviderForProject(provider, projectRoot)`选择点，在原project资源stage绑定D的实际wrap resolver。原binding没有project，禁止从sessionKey或storage路径反猜；原options.projectRoot是可信原project generation事实。原provider仍由boot释放，wrapper只作本地转发，不新增生命周期owner。

第二批最终E新5项和迁移旧实体6项动态联合**11/11、exit0、0skip/cancel/todo**：单Gateway双project的原runtime→createSessionExecution→D wrap→shared store→authorizer query各6条、entity各1、provider create/dispose各2；原native writer持有时load/query仍成功且原entries不变；来源分页追加后重复records保持，外层token随机字节不要求同nextCursor文本，但两个nextCursor读取同一后继页；另建query进程实例旧token明确ENTITY_CURSOR_UNAVAILABLE。原默认无callback路径由既有RuntimeResourcesBundle保留，D旧无scope单project兼容已有验证。额外新增无scope和default跨project拒绝验证待最后收取。

第三批精确writer：原E `src/gateway/protocol/frames.ts`、`types.ts`、`server/GatewayWsConnection.ts`、`client/InProcessGateway.ts`、`packages/sdk/src/index.ts`；新增`packages/sdk/src/entities.ts`与`execution-entities.ts`（原测试引用但无实现），E迁移原`tests/tool/session-execution-entities.spec.ts`的default/number构造为显式store，并将原truncated断言改为真实incomplete+buffer_overflow理由。新`entities_query_v2`独立能力/WS method，production明确contractVersion2才广告；旧entities_query不自动等同新合同。SDK从public index导出，协商v2才发请求，不回退无scope查询；原execution兼容保留独立reasons。

真实localhost WS→SDK public export→Gateway→A原native持久源已通过；缺v2能力零request、未知completeness拒绝、坏cursor wire明确错误。默认输出为受限entityChange投影（丢弃任意domain data/原错误/路径），source cursor通过进程本地密钥封装为不透明token，原持久历史重启仍可新查询，旧token不声称持久恢复。原owner source不写回共享sink，本批仅同查询装配已有live store和A持久source；两真实领域源同sink及C统计源尚待，不认P0-21完整通过。

本批新增日志catch：entityQuery cursor/source，Gateway native_read/native_dispose均调用原helper，source失败对外通用错误/cause保持；cleanup失败不覆盖原read失败。strict首轮捕获旧测试不完整Gateway fixture直接cast，改显式unknown边界后待收取。早期新增双project测试缺fallback root config导致CONFIG_AGENT_MISSING，补原fixture root配置后通过；随机token引起原deepEqual nextCursor不同，改核同records和两个后继token语义相同后通过，未弱化record/scope断言。

最后增量结果：default跨project拒绝首轮传未登记project触发PROJECT_NOT_FOUND而非预期scope错误；改default授权先比较host已绑定projectId，再进入resolver，最终Gateway native/WS单项1/1、exit0（无域源读取/registry resolve前拒绝foreign）。追加跨project相同producer/eventId/sequence反例，producer连续性索引同时绑定project，scope测试1/1通过。源组合追加C原TokenStatsCollector真实journal（非recent cache），统一query分别读A session、C model.attempt和live source，保留C `incomplete/model_stats_not_invocation_history`，该专项1/1通过；production resolver取原runtime.router.stats接C adapter。C source为原owner独立writer，E只消费。

最终两测试入口strict noEmit **exit0**；SDK按原packages/sdk/tsconfig.json独立输出`/tmp/pilotdeck-phase2-E-sdk-package` **exit0**，原dist未写。独立Node进程import编译index核两个public函数导出及旧能力零request拒绝 **exit0**（仅临时目录指向现有依赖的symlink）。未改包exports配置/发包/部署，不冒称冻结旧SDK发行验收。所有本轮编译/测试进程已收取退出。

尚待验收：A/C两个真实source当前同授权query组合，A事实/cold source不在查询时重emit共享live store；严格“两真实领域源同sink”的原条款仍开放。P0-29完整UNI/X/四场景/原十场景证据矩阵待建立；SDK实际发行/旧peer/Windows/Linux缺证仍按原边界。当前第二/三批不得关闭整个P0-20/21/29或阶段2。未commit/push/deploy/shared dist，保留lock及他组dirty。旧goal仍blocked，不伪更新。

## P0-32 与证据链续批登记

协调锁定A `ProjectSessionForkResult`后，E写集：`src/web/server/forkSession.ts` consumer/legacy adapter、`src/web/client/protocol.ts`公开结果、`packages/sdk/src/types.ts`公开类型及`client.ts`旧peer映射、新增`tests/web/E-phase2-fork-result.spec.ts`；原artifact history与Gateway已直接透传FileArtifact，补定向断言不另造投影。旧void/缺optional方法返回incomplete/unavailable，primary fork/commit异常仍沿原rollback抛出，不降为成功报告。A原类型/Node/collector不跨写。两个catch helper本已随阶段1存在，本次批准不重复创建。

后续E独占TraceStore查询及新增`tests/agent/runtime/E-phase2-trace-provenance.spec.ts`，消费B真实mapping/reasons和C实际attempt/audit；缺环节明确gap。新增`docs/plan/phase-2/P0-29-evidence.md`按原来源矩阵登记；同query不等于同sink，缺production接线将交准确owner/signature。

UNI08协调锁接口已由C落盘。E追加独占writer `src/cli/ProjectRouterRuntimeBundle.ts`，沿原`createLocalGateway→ProjectRuntimeRegistry→ProjectRuntimeResourcesBundle→ProjectRouterRuntimeBundle`注入同entityStore及可信projectRoot/resolveProjectStorageId scope，透传C `RouterRuntimeDeps.entityObservationSink/entityObservationScope`；原caller-provided usageObserver仍由C的原??选择保留。新增`tests/composition/E-phase2-shared-entity-sink.spec.ts`核实际C统计/D执行producer同sink、效果计数/读取不重emit/释放与失败隔离，不另建生产缓存。

协调将原`tests/agent/runtime/trace-store.spec.ts`整文件正式移交E；仅将旧无mapping fixture的complete/reconstructable断言迁为明确gap/false，providerLogs联查、缺目标/attempt/坏记录原断言均保留。不虚构mapping使旧fixture全绿；RuntimeObservation/ObservationBuffer原专项仍B。

## 本续批交付与验证

P0-32：Web consumer保留A原auxiliary；void明确`fork_result_unavailable`，legacy optional缺失明确`legacy_copy_method_unavailable`，旧void copy即使存在仍`legacy_copy_result_unavailable`而不猜copied/absent。SDK standalone与resource两入口公开`PilotDeckForkSessionResult`，缺报告旧peer回incomplete/三scope unavailable。原fork/commit错误仍rollback并抛出，测试原Error同对象/rollback1/commit0。FileArtifact经原GatewayAgentEventProjector→Web reducer/live及readWebSessionMessages/history直接保留attribution，旧记录不补“已确认”。Web新3+原history3 **6/6**，真实localhost WS/public SDK两入口；此前SDK store7+Web2+history3 **12/12**。A六项未重跑，不借E结果代签A。SDK发行/冻结旧peer不在此本地wire验证内。

P0-19：TraceStore消费B canonical.sourceMapping/status/reasons及contextSources，后者只核baseline不证明精确映射；每个required transformed stage/mapping/reasons/snapshot/context/order均检查。C provider-encoding/media分开按同logicalCall/requestId/requestLogId/attempt关联，核canonical输入、audit JSON输出和requestBytes；Google非HTTP边界明确provider_wire_unavailable，opaque映射不因内容相等升级。缺step、encoding、错误audit身份/bytes均命名gap。新增真实AgentLoop准备→C complete本地fetch→JSONL stage/terminal→TraceStore **4/4**；旧integrity **4/4**在本轮前一批通过；迁移原trace-store专项 **5/5**。该真实代码链provider是本地adapter，零远端provider调用；完整来源仍incomplete，未声称精确重建。

UNI08：原Gateway entityStore经Registry/Resources/RouterBundle注入C native usage observer，可信scope来自原projectRoot/resolveProjectStorageId。live source公开execution与model stats实体，和C durable stats同entityType时必须显式sourceId选来源，不混成同一历史。store保留被选记录的incomplete/reasons。实际C统计+D执行producer的正常/throwing sink **2/2**，原entity-query **5/5**联合通过：同一个store对象，D6+C1无重复event，重复query零emit，send/create/stop/dispose各1，shutdown一次producer end、二次dispose不重复；C事实仍model_stats_not_invocation_history。C caller-provided observer按原??保留，由C专项验证，不替换外部observer、不新缓存、不回灌A冷源。本地此双领域条款已有行为证据，不外推全部实体/平台/发行版。

历史失败保留：P0-32初strict发现resource fork遗漏auxiliary，补两入口一致映射；真实WS测试首轮误把options作InProcessGateway第一个router参数，改原SessionRouter构造后6/6，未改生产以适应fixture。P0-19首轮6pass/1fail误把C新postcanonical provider-encoding纳入precanonical排序，现按真实阶段分开关联后通过；后追加缺encoding反例4/4。同sink strict首轮test record隐式any，显式RuntimeRecord后通过。最终受影响Web/history/provenance/entity-query/shared-sink联合strict **exit0**，迁移旧TraceStore+最新provenance+shared-sink最后strict **exit0**。无共享dist；所有测试/编译进程均已退出。

P0-29矩阵已初建：`P0-29-evidence.md`列阶段0附录60条原来源及原文、63单元/126子身份、X01–15、UNI01–08、E七模块四场景28格和SDK原十场景。已交、缺证、环境限制及本地可执行项分列；旧矩阵/原失败不重写，本轮未逐格联合复签整项目。当前完整十场景、全方法schema/TS/handler/SDK闭环、冻结旧peer/SDK发行、delegated cgroup/规范原件及Windows仍缺证，阶段2/P0-29未验收。最新get_goal仍原阶段1blocked/updatedAt1792404123，按本次明确授权继续，不伪更新。未commit/push/deploy，保留lock和他组dirty。

文档最终校验：首次本地链接检查发现B机制表沿用phase-0相对路径，新增文件whitespace检查发现EOF多余空行；已修正目标路径并移除空行。复核60条原来源各出现一次、63单元/126子身份、255个本地链接全部通过，exit0；E已跟踪写集diff --check exit0，新增矩阵no-index --check无诊断（exit1仅表示新增差异）。本次仅文档修正，不重复累计动态测试。A已回收P0-32的E消费证据，整体32/29/阶段2仍交协调验收。

## 当前方法目录与机器对拍写集

协调22:00授权合并E27/96、B115/220等重复条款，只核当前实现，不要求阶段3+新功能。E新增唯一writer `tests/protocol/E-phase2-method-map.spec.ts`、`docs/plan/phase-2/current-method-map.md`；必要时仅修既有E-owned `docs/pilotdeck-module-protocol-v2.schema.json`与运行时已拒绝字段的具体差异。生产Gateway/SDK/Port行为不扩展，SDK十场景不重跑。机器核Gateway声明→WS路由→Gateway接口签名→SDK实际literal调用及显式dynamic wrapper边，Module host数组→schema枚举→默认dispatcher分支/manifest，版本分别核对；目录/结构对齐不冒充全部payload行为、冻结旧发行或业务owner复签。

用户本轮再次批准原`src/composition/catchLogging.ts`和`packages/sdk/src/catch-logging.ts`，已现场读到既有实现，继续沿用，不重复创建。A119已只读回复：现有同sink工件仅C+D，A host/commit trace未entityChange，cold SessionEntitySource不回灌；不能借UNI08双源限定代签A119。

追加既有E整文件writer `src/gateway/protocol/types.ts`：当前InProcessGateway已advertise `memory_wipe`且现行WS/SDK已路由，GatewayCapability union漏一项；只同步现行枚举声明，不改运行时功能或gate。schema同样只补现行query_invocation_accounting枚举与execute保留字段限制。

## SDK 十场景有界第一批

协调20:30授权仅补2/3/4与8同链，随后列5/7/9/10本地入口依赖，不重跑已交6/4/2。新增唯一测试writer `tests/sdk/E-phase2-tool-query-chain.spec.ts`。固定当前HEAD `7e491d138400f6da9516d8dbaf35bc51faad9c52`加共享dirty源码、同提示词、read_file/input.txt和write_file/output.txt固定输入；模型为明确in-process ModelRuntime fixture，真实public createPilotDeckClient→localhost WebSocket→GatewayWsConnection→默认stdio AgentLoop→原ToolRuntime/PermissionRuntime→原Node execution world，经fixture SessionExecutionProvider作计数包装。无loop替身，不改默认链，Node world不认证OS隔离。

原三输入同链事实：readFileInRange1/permission0/write0；allow permission1、决定前output不存在、writeText1且实际内容匹配；deny permission1/write0、tool.failed/errorCode=permission_denied与下一模型tool_result.isError=true。每项tool.started/finished各1，session/run/toolCallId一致、下轮model收到原tool result、agent模型请求2次。SDK session.entry durable/complete分别35/38/35，execution entities2条；allow实时/history artifact逐项deepEqual且1个output.txt，原attribution incomplete/workspace_diff_unattributed/tool_report保留，read/deny0；A已实读allow回收，D已交接。重复query记录一致且effects/agent model请求不增，close各dispose1。

SDK usage/modelUsage原统计3次包含title1+agent2，fixture无provider usage/cost保持unknown。修复前live model source3条/incomplete/model_stats_not_invocation_history已核；durable model source三项均records0。原同session journal projectPath=execution workspace，ModelStatsEntitySource按host projectRoot严格排除；tool loop role=subagent而title main。末尾非空门禁保留，当时专项**0pass/3fail**，不是整体场景PASS。准确失败工件 `/tmp/pilotdeck-phase2-E-sdk-tool-query-isolated-20261020/{read-only,write-allow,write-deny}.json`，失败log `/tmp/pilotdeck-phase2-E-sdk-chain-final-gate.log`；rawModelJournal仅同session原记录。query失败交C/协调，不扩大授权、不重归属旧历史；修后结果见下方最终记录。

历史执行失败保留：首次title调用消耗fixture第一条工具响应，0/3，改按真实request.tools区分title；计数包装漏readFileInRange及既有project路径脱敏断言未归一，0/3，补原方法计数/预期脱敏；随后usage预期漏title且durable model空，0/3，统计改核实际totalStreams，非空门禁不减；project与pilotHome拆开后先缺root config、再缺project注册，各0/3，补各自config和原项目.cwd登记后原链正常；最终仍3项只失败于durable model非空。首次几轮stats未显式filePath，原默认逻辑曾追加用户 `~/.pilotdeck/router/stats.jsonl`，该副作用已报告协调，未删除/改写原数据；现显式tmp stats路径。一次只读工件检查漏清NODE_OPTIONS被旧proxy-preload阻断，改env -u后完成，不计产品失败。新增入口strict noEmit在project字段新增前两次exit0，无shared dist，所有这些测试/strict已收取退出。

协调锁跨owner签名后，E追加writer仅`src/cli/SessionAgentConfigBundle.ts`，在返回AgentRuntimeConfig中注入可信runtime.projectRoot；cwd保留execution root。B唯一写AgentRuntimeConfig可选readonly projectRoot类型及Loop实际ModelExecutionContext消费；A负责原title/宿主消费，C保持source严格过滤并核role。hostModelServices旧cwd实参体内未用，不能只改该实参当修复。待A/B实际落盘信号后以原三输入复验，不改fixture绕过。SDK5/7/9/10准确本地入口/组合依赖已列P0-29-evidence.md，不把当前未执行全归外部限制；旧发行/cgroup/Windows/额度仍单列。

该字段注入后的原`tests/cli/session-agent-config-bundle.spec.ts`最小专项3/3、exit0；联合strict首次exit2仅两处projectRoot尚不在B原AgentRuntimeConfig类型（A消费224/E注入141），等B类型落盘后复核，不改成any。矩阵原60/63/255本地链接及E跟踪diff-check仍通过，新增专项/矩阵no-index --check无诊断。最终专项追加journal项目身份/role/唯一attempt计数与PreModelRequest只读cwd断言，待跨组落盘后执行；此时未声称已通过这些新增断言。

最终跨组源码已核：B交付可选readonly projectRoot类型；实读唯一Loop ModelExecutionContext构造及协议均无projectPath消费者，无需增加空协议字段。A在原AgentSessionRuntimeBundle native router port使用`config.projectRoot ?? config.cwd`，bound title复用该port；C原adapter已传递该值。C只在统计写入处优先原明确caller区分main/subagent，缺caller仍沿原decision回退；不改工具路由判定。E仅注入可信root，execution/permission/PreModelRequest cwd保持workspace；ModelStatsEntitySource严格项目过滤、旧错误历史均未改。

最终动态证据为**C执行E冻结专项**，不是E另跑一次：`tests/sdk/E-phase2-tool-query-chain.spec.ts` **3/3 PASS、0fail/cancel/skip/todo、exit0**，5650.439167ms。完整日志 `/tmp/pilotdeck-phase2-C-sdk-final-gates-20261020.log`，三工件 `/tmp/pilotdeck-phase2-C-sdk-final-gates-20261020/{read-only,write-allow,write-deny}.json`。本次涵盖新增的只读PreModelRequest cwd、liveModelPage、journal末尾全部门禁；更早C attribution工件未含这些新增断言，不作最终证据。E独立结构化实读最终log/三工件assert **exit0**：每案journal/live/durable model各3，projectPath均等于该session可信host project、role均main、invocation/attempt身份唯一3；session.entry分别35/38/35、execution各2，原读1/写1/拒写0、permission0/1/1、create/dispose各1，live/history artifact一致。模型统计仍incomplete/not_invocation_history，unknown usage/cost不提升为已知。

B类型落盘后E对该专项及SessionAgentConfigBundle联合strict noEmit **exit0**（90605，已收退出）；A/B已交host root main/subagent与旧cwd fallback专项3/3及相关strict0。B最终信号确认没有后续Loop行为变更，因此不重复三输入动态运行。当前仅SDK原2/3/4及8上述本地同链输入通过；5/7/9/10已列可执行入口和组合依赖，未执行，不统一归外部阻塞。无远端provider、shared dist、安装、commit/push/deploy，不关闭P0-29/阶段2或认证跨重启、旧发行、Linux/Windows。

本次文档复核：60原来源逐一恰出现一次、63单元、255本地链接及三份最终工件结构化断言联合exit0；E跟踪文件diff-check exit0，新增矩阵no-index --check无诊断（exit1仅表示新增）。首次校验脚本只匹配coverage来源而漏conformance-review，报53/60；改按原阶段0显式P0-29来源逐项核对后通过，未改矩阵条数或产品门禁。

## SDK 本地后续四场景写集

协调继续授权5/10后7/9。E唯一新增测试writer：`tests/sdk/E-phase2-chain-fixture.ts`（本地WS/隔离config/model fixture及工件共用装配）、`tests/sdk/E-phase2-steer-reconnect.spec.ts`（5/10）、`tests/sdk/E-phase2-resume-mcp.spec.ts`（7/9）；文档仍仅E.md/P0-29-evidence.md。固定本地输入，stats显式tmp路径；public SDK、原Gateway/default stdio/原取消/收据/恢复/持久源/MCP保留。跨A/B/D生产缺陷先交具体反例，不跨写；不重复原3/3或旧辅助专项，不安装/调用远端provider/写shared产物，不因测试文件建立而填PASS。

场景5独立最小入口最终**1/1、exit0**，日志`/tmp/pilotdeck-phase2-E-sdk-steer-final-20261020.log`，工件`/tmp/pilotdeck-phase2-E-sdk-followup-final-20261020/steer.json`。public query经WS/default stdio，模型门闩期间SDK提交两个固定guidance，cancelSteer第二项receipt cancelled=true；release后原durable_message恰1与唯一pilotdeck.steer_applied timeline一致，次模型保留guidance恰1、所有模型取消guidance0；共模型2，session.entry durable非空、重复query同records且零新增effect/request。测试直接读原native persistence核durable steer，不拿accepted当commit。

场景10独立最小入口最终**1/1、exit0**，日志`/tmp/pilotdeck-phase2-E-sdk-reconnect-final-20261020.log`，工件同final目录`reconnect.json`。原write_file实际写1且bytes匹配后切断submit WS；旧SDK transport_error/result_unknown，新public SDK按原sessionId/runId reattach先running与result_unknown；原Gateway普通断线合同最终abort，release后原持久run读aborted/resultType=aborted/aborted_streaming。完整observe seq从1连续、重复reattach同run，越界afterSeq明确gap=true/空events；写1/模型2始终未增加。没有把已发生文件效果逆推为turn success，也未伪造crash/跨host恢复。

场景9独立最小入口**1/1、exit0**，日志`/tmp/pilotdeck-phase2-E-sdk-mcp-first-20261020.log`，工件`/tmp/pilotdeck-phase2-E-sdk-followup-first-20261020/mcp.json`。public client.mcp.setServers配置SDK localhost streamable HTTP endpoint，经原WS/default stdio/MCP runtime/permission执行mcp__fixed__lookup，handler1/permission1/tool.started与completed各1，下一模型收到原ticket result；session.entry tool_result、execution2及close dispose1。模型2、endpoint由原SDK关闭，未用control-only配置冒充实际tool执行。

场景7修前真实反例保留：原read_file→write_file修改已有文件产生native file-history备份，关session/重启createLocalGateway后SDK resume+续问成功，原question/answer进入恢复模型。默认client.sessions.fork返回auxiliary complete且实际backup copied/bytes仍E original file；但targetTranscript最后turn保留step_started1、assistant_message、turn_result，却漏parentAfterResume已有step_completed1，fork续问被原域校验turn_has_open_step拒绝，未进入第五模型。冻结失败log`/tmp/pilotdeck-phase2-E-sdk-resume-fork-failure-20261020.log`，完整父/子原JSONL、backup、fork/result位于`/tmp/pilotdeck-phase2-E-sdk-followup-fork-failure-20261020/resume-fork.json`，已交A核Node原边界。E不改fromEntryId绕过默认cut；该时点整场景7未通过，修后见下。

执行历史不抹除：场景5首轮误传string而非PilotDeckInput，SDK validation_error；第二轮错用内部steer_applied而非public pilotdeck.steer_applied，已有原事实但断言失败；修测试后最终1/1。场景10首轮错误期待普通断线后completed，原合同实为aborted，按原结果核准后最终1/1。场景7前两轮漏先读已有文件，write原校验拒绝导致无backup，enableFileCheckpointing只管SDK rewind gate、不能绕读后写；补真实read_file后才暴露上述fork缺step_completed产品反例。为保留原父/子失败工件仅重跑该单场景，未冲销失败。strict首次两处fork.sessionId可选未narrow，补assert.ok后联合strict exit0；后续新增工件字段收取另记。新增stats全部tmp隔离，之前默认stats副作用仍保留不改。

A/协调核源码后锁定E原整文件writer `src/web/server/forkSession.ts` 修复：截点之前只扫描同turn原step_started/completed，target后只保留截点仍开放step对应的原step_completed，不带后续未携带step/completion/消息、不生成闭合事实，原entry身份/顺序保持。A新原生专项先准确0/2红，修后末尾cut/中段cut/原crash tail三项3/3、strict0；精确覆盖及源不变见A.md。

仅闭合修复后SDK7仍失败，新工件`/tmp/pilotdeck-phase2-E-sdk-followup-fork-fixed-20261020/resume-fork.json`与同批log保留：event/domain validators均ok，但原SessionAgentLoopOperationLedger.validateKnownTerminal拒绝已携带前一turn terminal.result.sessionId仍父session。A核身份映射仍E公共retarget消费点；E对已携带agent_loop_operation_terminal及turn_result的嵌套result.sessionId仅在原值等于source entry.sessionId时同步新session，保留turn/run/operation/request/stream/entry等身份，mismatch不洗白、unknown无result不造字段，不带target后未来terminal。terminal-only映射时SDK7已1/1，随后补turn_result及两类nested identity硬断言，收最终源码验证。

场景7最终独立**1/1、0fail/cancel/skip/todo、exit0**，日志`/tmp/pilotdeck-phase2-E-sdk-resume-final-20261020.log`，工件`/tmp/pilotdeck-phase2-E-sdk-followup-resume-final-20261020/resume-fork.json`，含原父/子JSONL、actual backup bytes、恢复/fork续问和模型请求5次。public默认fork cut不变，原native storage/world，不写fixture provider fork；原先读后写及恢复/fork均完成，file-history copied实际bytes相同，tool-results/subagents absent，不冒称其实际复制。父消息不出现fork follow-up、子模型带原resume question/answer，重复恢复未重新执行原工具。最终三个新E入口+forkSession联合strict noEmit **exit0**（38002已收退出），无shared输出。5/10/9因不受此fork修复影响未重复动态；阶段2/P0-29仍开放。

A最终新增ledger身份单项**1/1、strict exit0**已收（不重跑原3）：前完整terminal原ledger restore/recover成功；cut operation仍incomplete、未来terminal不携带；原terminal仅内外sessionId映射、所有carried turn_result nested身份一致、source不变。A首次该项0/1的turn_result nested断言红保留在A.md。E最后只读联合断言四场景工件、60原来源/63单元/255链接**exit0**；E tracked diff-check0，三个新增测试/矩阵no-index --check均无诊断（exit1只表示新增）。全部本轮测试/strict进程已收退出，未运行宽套/原3/3，无额外provider、安装、shared产物、commit/push/deploy；未启动阶段3/4实现。

## SDK 纯文本与主动取消写集

协调21:30继续授权补原1/6。E唯一新增writer `tests/sdk/E-phase2-text-abort.spec.ts`，复用已建chain-fixture，不改其他场景输入/生产。1固定纯文本响应，6固定模型stream已开始后由public client.runs.abort发控制请求，原signal/取消drain/持久单终态/结果查询/零重执行联合核；普通断连不替代主动abort。stats沿原fixture显式tmp，模型为本地fixture，不认证远端计算停止。不重跑已交3/3与5/7/9/10，文档仅E.md/P0-29-evidence.md；P0-29余项逐行标本地/混合/外部输入/未授权范围，不泛以全量缺证结束。

场景1真实反例扩大E精确写集：原`packages/sdk/src/client.ts`的durableRunOutput及新增`packages/sdk/test/E-phase2-run-output.test.ts`。同block的assistant_text_delta和assistant_block重复投影须按run/block identity合并；不同block同文本、无blockId旧事件保持各自事实，不按文本相等去重。修复与负例仅定向验证，原失败工件保留。

场景1首轮真实失败0/1：live result仅一份文本而runs.result从原FileRunRegistry读取同block delta+snapshot拼接两遍。冻结`/tmp/pilotdeck-phase2-E-sdk-text-abort-first-20261020/pure-text.json`与`/tmp/pilotdeck-phase2-E-sdk-text-first-20261020.log`。修复仅SDK durableRunOutput：按runId及blockId（或原timeline.id）保持块首次顺序，同block delta累积、snapshot替代该块，独立block同文本保留两次，无id旧chunks不去重，structured output优先保持。新增定向五例**5/5、exit0**（日志`/tmp/pilotdeck-phase2-E-sdk-output-unit-20261020.log`），不改原失败断言。

场景1修后独立**1/1、0fail/cancel/skip/todo、exit0**，日志`/tmp/pilotdeck-phase2-E-sdk-text-final-20261020.log`，工件`/tmp/pilotdeck-phase2-E-sdk-text-abort-final-20261020/pure-text.json`。public SDK create/run→真实WS/default stdio→单次本地模型纯文本，run实时与durable结果逐字一致，live/durable terminal各1、原session持久query非空、重复结果查询零新增请求/效果、close dispose1。工具定义仅为fixture区分title/agent，模型没有调用工具，read/write效果0。

场景6独立**1/1、0fail/cancel/skip/todo、exit0**，日志`/tmp/pilotdeck-phase2-E-sdk-abort-second-20261020.log`，工件`/tmp/pilotdeck-phase2-E-sdk-text-abort-second-20261020/explicit-abort.json`。public run已收到固定stream delta后，client.runs.abort主动发送原abort_turn，非切断submit连接；原model signal收到1，drain门闩释放前abort promise未返回/active1/drained0，释放后active0/drained1，原SDK/持久registry结果均aborted，live result/registry turn_completed/原turn_result各1。模型请求1、无tool效果，重复result与reattach零重执行，session close dispose1。只证明合作本地ModelRuntime fixture停止，不认证远端provider计算实际退出。

场景6首轮漏includePartialMessages，SDK按默认过滤delta，fixture等待触发门闩导致45秒timeout/cancelled1；补原公开选项后通过，不计产品取消失败。首轮新测试strict0；新增unit联合strict首次exit2因PilotDeckResult未先收窄就取output，补completed断言后最终联合strict **exit0**（52053已收退出，日志`/tmp/pilotdeck-phase2-E-sdk-text-abort-strict-narrowed-20261020.log`）。曾误将55545口头报strict0，已立即向协调更正为2，不采用为通过证据。

矩阵十场景现均有本地固定输入的分批证据，不等一次全套或发行/平台认证；2/3/4三输入兼验8，其余各单项。矩阵另逐一分类60条原来源余量为本地L/外部X/混合M/限定待复签S/未授权O，列owner与具体动作；原D70同turn工具实体、E22同sink、E142十场景等过时“待补”状态由本批证据更新，不能以文档分类冒称执行了所有余量。无额外provider/安装/shared产物/commit/push/deploy，未启动阶段3/4实现。

SDK durableRunOutput共享读取影响的原`packages/sdk/test/E-phase1-run-recovery.test.ts`只运行durable scope/gap/非法lastSeq/分页overlap筛选项**17/17、exit0**，日志`/tmp/pilotdeck-phase2-E-sdk-output-recovery-20261020.log`；未重跑其余已交场景。最后结构化复读两个新工件及矩阵60原来源/60逐项处置/63单元/255本地链接**exit0**。最终strict已收退出；本轮全部执行进程结束。

## 当前方法目录交付

新增`current-method-map.md`是E27/96、B115/220及相关重复types条款的同一当前目录。AST核104 Gateway方法=103 switch+submit特例，逐一port签名/route/首个SDK literal，SDK96个不同方法及2个固定动态wrapper；8个无public SDK literal单列，不新增SDK功能。Gateway/Web/SDK版本一致，64个GatewayCapability与原InProcessGateway advertise相等；8组29个host声明/schema/dispatcher/manifest相等，8个request envelope及outcome/retryability枚举一致。28个显式consumer、1个legacy single operation缺口准确列出。目录给每行主语义/原写权、能力及缺省、重试与receipt边界，response.ok/telemetry不当durable证据。

仅三处既有漂移修正：schema模型枚举加已实现query_invocation_accounting；execute schema加runtime早已要求的顶层attemptId/stepId禁例，其他extension继续允许；GatewayCapability加运行时已advertise的memory_wipe。无新方法或运行时执行策略。初版新5+原schema2联合**7/7 exit0**，日志`/tmp/pilotdeck-phase2-E-method-map-final2-20261020.log`；后追加consumer映射与single缺operation反例，当前新专项**6/6 exit0**，日志`/tmp/pilotdeck-phase2-E-method-map-bounded-20261020.log`。最终strict **39180 exit0**，`/tmp/pilotdeck-phase2-E-method-map-strict-final-20261020.log`；上一strict71900因测试import HostToolCheckpoint大小写exit2，修到原hostToolCheckpoint后通过，失败保留。

当前工件`/tmp/pilotdeck-phase2-E-method-map-20261020.json`保留所有104方法port签名、行号、所有SDK调用位置、缺port分类及29 host默认分支/consumer位置。最小Gateway负例是真实GatewayWsConnection text channel，无真实socket；SDK缺v2/execution能力零request，不回退旧history；Module未知method/保留字段拒例和扩展字段兼容分别核。single反例直接原dispatcher拒绝缺operation且tool effects0，**不是single修复PASS**。

历史失败保留：first日志为AST named误选call属性导致初始化失败；negative日志同时捕获schema漏模型枚举/保留字段接受及测试误猜unknown error code；capability-negative含实际memory_wipe漏声明及AST误把类型索引capabilities当能力名，后仅扫描array表达式；complete日志consumer只查ModelInvoker遗漏metadata factory，complete2路径层级错，complete3确认single无operation，后明确分类未弱化dispatcher。准确单tool consumer hostToolPort原writer为B（协调按阶段1README157纠正E最初发D的交接），B获派原合同修复；E不跨写、不让server drain分类充当operation。A/B/C/D均获当前目录只读复签请求，既有工件能满足的边不重跑。

本地结构对拍与目录已交；single消费差异/原owner语义复签、冻结旧SDK/peer与全payload行为组合仍分别列出，不以局部通过认证P0-29或阶段2。A119 host/commit双源entity接线无既有工件且未实施，C+D UNI08限定2/2不代签。已消费用户最新无人值守授权：后续阶段3再4由协调先分表/writer/门禁后派工，E不自行抢跑；旧仅计划/暂停文字为历史，不改写。未commit/push/deploy/安装/shared dist或provider调用。

### 目录最终复签与single交接消费

B已补原hostToolPort single payload的`operation:"execute"`；B原consumer→默认dispatcher→执行port五输入success/cancelled/pre-aborted/unknown-response/unknown-throw **5/5 exit0、strict0**，B.md准确交付范围原样保留，E未重复该动态。E实读源码及B专项，原single缺字段是修前历史；新AST改成全部29项必须有显式consumer，不冻结旧缺陷。E仅重跑两项受影响结构核对 **2/2 exit0**，`/tmp/pilotdeck-phase2-E-method-map-consumers-final-20261020.log`；最新strict **89237 exit0**，`/tmp/pilotdeck-phase2-E-method-map-strict-consumers-final-20261020.log`，JSON同路径刷新。原缺operation输入仍拒绝的负例保留，dispatcher不放宽。

A只读复签Host turn六项及Gateway委托：commitOperationId/receipt匹配、mailbox drain消费非纯READ、persist_steer durable/applied/legacy分开；resume返回key/new构造key不证明cold恢复或持久创建。B只读复签Context五项与Loop写权/恢复额度/捕获失败处理；B115/220完整全版本目标仍证据不足。C只读复签model8/budget3，补明evaluate预算可调用provider count API，estimate不发送生成请求不等于零网络。D只读复签capability/permission/lifecycle/event，planTodo durable仍SessionRuntime，observer只同步原结果/permission mode不取得工具写权，event turnId存在时才核且volatile失败记录后继续。均沿既有工件，未重跑旧行为/SDK。已将上述限定写入同目录，不将它们扩大为每payload/每版本认证。

最终文档：60来源身份逐一一次、60处置逐一一次、63单元 **exit0**；564本地链接存在性 **exit0**；tracked scoped whitespace **exit0**，新增三文件no-index --check均无诊断（exit1表示新差异）。首两次处置计数脚本误把7个“A conformance”简写匹配为conformance-review而报53，未改原条数，已按阶段0每个准确ID映射后通过，并即时更正协调误报。全部执行进程已收退出。当前方法结构与owner语义限定复签齐，冻结旧发行/全payload/平台及A119仍独立余量，不关闭P0-29或阶段2。
