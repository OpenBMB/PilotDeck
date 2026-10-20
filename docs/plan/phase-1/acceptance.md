# 阶段1验收总表

2026-10-20建立。唯一writer为协调会话。此表汇总当前证据，不替代阶段0逐行来源、原审核矩阵或A–E历史记录。当前总体：部分验收，最终逐项结论见[收口报告](closeout.md)。协调汇总已结束，必需缺证未豁免。阶段2–5不启动。

## 历史逐包门禁（当前判定以收口报告为准）

每行须按[阶段0原任务及附录](../phase-0-work-items.md)逐子项核对；一个测试不能代表整包。下面“待核对”不表示未实现，也不表示通过。

| 项 | 验收要求 | owner/现有记录 | 当前未闭合的核对 |
|---|---|---|---|
| 01 | 输入候选与保存/首次Context一致；同ID重投、冲突及冷恢复 | A、B；A.md | A当前收口表；首次实际请求交接 |
| 02 | operation/scope/recordKind完整收据；部分确认；subscriber条件性回入 | A、B、D；A.md | 完整集合与各原来源证据核对 |
| 03 | 唯一持久writer；身份碰撞/坏历史拒绝；恢复准入 | A、E；A.md/E.md | 冷恢复与Gateway交接证据核对 |
| 04 | 每cell投影水位、metadata尾序；live/checkpoint/cold一致 | A、C、E；A.md | A-USAGE投影与17独立结算边 |
| 05 | 输入消费与applied确认对应，失败不虚报消费 | A、B、E；组记录 | 生产冷seed、B最终Context门禁、E公开native→默认stdio组合已交；旧apply/ack不可推、claim无saved保持unknown。协调核原来源全子义后给整包结论，不再列接线缺失 |
| 06 | manual/auto压缩仲裁；保存后只恢复投影；迟到候选复查 | A、B、C、E；组记录 | B迟到revision修复与A manual unknown双层修复已交，A native4项/B原反例4项及strict通过；待原子表汇总，不再列已修反例为当前缺陷 |
| 07 | 工具结果按原toolCallId配对，保存/投影一次，不双补偿 | A、B、D；组记录 | 执行副作用到原收据交接 |
| 08 | 原operation查询，unknown不降级，断连不重复执行 | E、A、C；E.md | 真实传输与保留/释放边界 |
| 09 | Host/live/replay/SDK同事实；scope/gap/尾错准确 | E、A；E.md | SDK查询与实际scope对应 |
| 10 | MF-01–11实际替换边声明，创建前拒绝及回滚 | E及领域owner；E.md | 全适用边，不以单一HTTP入口代替 |
| 11 | 插件/Hook旧代隔离，serial取消，共享资源owner，一次性 | B、D、E；组记录 | D自然工具五事件及B本地/E sidecar可信身份接线已交；原TCP丢回复证据单列。按README裁决不新增每Hook持久schema；协调核全scope适用映射 |
| 12 | stop→cancel→实际drain→dispose；保留主错和清理错 | A、E；组记录 | 完成屏障及迟到初始化各原来源 |
| 13 | 所有公开执行world Port停止接单，active/late资源排空 | D、E；D.md | 43方法矩阵、Linux原LIFE/import/fork及实际缺陷修复已交；cgroup资源限制与规范原件缺证只阻断对应子义，见D closure |
| 14 | 断连旧权限失效，错scope/重复/迟到答案不能复活执行 | D、E；D.md | 原请求到实际执行交接 |
| 15 | prepared绑定原代，取消/期限贯穿materialize/judge/budget | C、B、E；C.md | 当前装配与在途真实完成屏障 |
| 16 | 每次发送独立attempt/单终态，stream释放，冷查unknown | C、E、A；C.md | 原发送事实与持久查询证据 |
| 17 | usage/cost来源准确，一次结算，迁移保留append，live/cold一致 | C、A、E；C.md | M13 collector/host投影、session scope与协商启用 |
| 18 | 压缩/judge/title/suggestion/Memory/公开host辅助调用统一入账 | A、B、C、E；组记录 | Memory正常包产物、公开host余项及全入口对应 |
| 28 | 已授权环境与当前源码证据基线 | D及各组 | 部分完成：当前dirty独立Linux/nsjail/rootfs构建、LIFE/import/fork与C真实provider已有工件；专用delegated cgroup、适用规范原件及冻结旧peer/SDK输入缺证，只阻断对应认证，不部署或买资源 |
| 30 | 每个真实协议冲突有来源、owner、理由、兼容及复验条件 | 协调；README.md | 历史待裁项与后续已裁记录对照，不重复等待 |

## 本轮新证据与准确限制

- 2026-10-20 19:13交叉复核：直接阅读A ColdSteerRecovery与B loopContext verifier，原receipt/旧turn/item不改，最终Context精确entry+候选核对且纯观测链接，不创建第二持久账或补旧ack；compact覆盖、重复/映射冲突与claim unknown边界按已交测试保留。原P0-28明确含cgroup及旧peer/SDK准备，当前只部分完成；P0-29完整首里程碑联合验收明确阶段2，不能将其全量门禁暗中变为本阶段新增工作。A当前H7仍把已修Memory.close列为未修、H8未消费C远端adapter结果，已定向交A仅更新当前表，不重跑历史green。阶段1最终逐来源判定与日志语义合并仍未结束。

- 2026-10-20 17:13心跳：五组最新快照均idle，具体已派增量已交，不因idle重复派工。协调实读C两PowerShell文件diff及manual：picker固定exit2不再被stderr失败覆盖，Job Trace/格式化失败保留原bare throw；仅日志保护窄改，2文件7catch结构审阅通过，无Windows/PowerShell/C#编译工具，动态仍未验证。E新增三构建/profile文件均有实际引用且零handler，已纳入。当前合并计数更新为A212/B226/C812（含人工2）/D245/E382，共1877路径；完整排除复核、原子总表/跨组验收尚由协调继续，不以数量或idle认证完成。

- 2026-10-20 16:13心跳：协调实读D fork/hook validation.json，最终strict0，Linux独立763文件build0/run0、1pass/0fail/0skip，无cgroup；本地fork五个distinct分批、原生命周期12和权限5回归均按实际改变触发。已知Host不等fork/目标未保留、并发commit/rollback及copy期间提前dispose问题已修并交对应证据；不将新内部资源生命周期helper当业务权威账。D最新246路径/458位置（其中B仅枚举1）取代旧245/451，新增及改变8自动body有人工增量表。

- 本轮全仓日志路径差集复核：五组当前机器生产集合加D新增helper为1866唯一路径；另有非AST人工表必须合并，不能只看机器集合。实际确认ConcurrentToolScheduler仅D枚举且属B，却未在B清单，已交B补覆盖；scripts/update.sh、docker-entrypoint.sh、scripts/session-sandbox-delegated.mjs交E限定核对生产属性/人工覆盖及日志，不运行安装/隔离配置。164个初筛候选中有大量测试/示例/fixture，未把候选数当真实遗漏数。全量日志仍未完成，未无条件催idle或新开功能。

- P0-05生产接线及默认链新交付：A已交ColdSteerRecovery/原CommitReceipt只读验证、createAgentSession→AgentSession同次entries/conversation seed→TurnRunner.savedSteer；本地9个身份分批验证及strict0，不记为同次9/9。E新增E-phase1-native-saved-steer-stdio.spec.ts报告最终1/1、strict0，协调已读实际测试入口/断言与E记录：真实JSONL正常关闭/新storage restore→公开createAgentSessionWithStorage→A seed→默认stdio/factory→B最终Context校验，宿主被动捕获原receipt而非人工payload。旧item query前后不变、旧保存1、inbox仅原insert/claim2，无旧ack；新assistant1，旧unfinished assistant不复活。模型仍fixture，不认证crash或旧applied。此前“仅harness/缺生产装配与默认链”由本交付更新；原item所有分类、取消/失败与后续跨组复核仍按原门禁合并，未宣布整包通过。E人工payload8项最终strict0不重复动态；A锁writer前stdio1pass/1fail历史保留，修断言未复跑，不计为通过。A清单新增helper后212文件/377handler，其余覆盖待全量合并刷新。

- P0-05窄恢复裁决：依据原05恢复零重复保存/副作用、06已存receipt仅恢复投影，允许A从同次native entries及conversation组当前Context seed，仅补同session insert→claim→完整saved descriptor确认的Steer输入。原turn/item/receipt scope不改，按可验证原entry顺序置于新accepted_input前；有效compact覆盖的不复活，其他未完成turn内容维持原规则。缺映射/重复/候选冲突明确拒绝且零模型send，claim无saved保持unknown、不重投，不伪造旧apply/ack或重启旧turn。A唯一host helper/AgentSession/TurnRunner，E唯一公共可选输入/原sidecar承载，B唯一Context初始化核present及原receipt链接，不跨turnappend。先A给准确readonly类型，再E/B接线；必须补默认跨进程路径证据，方案获准不代表验收通过。

- 2026-10-20 15:42心跳当前核对：B原manual unknown反例改为目标断言4/4、联合strict通过，配合A原native4/4可核销这两层已知unknown缺陷（不关闭整个06）。B本地自然工具Hook2/2及受影响auxiliary5/5、E sidecar自然Hook3/3分别已交，不能合称同一跨进程全链。D仍active，报告真实Linux/nsjail fork专项独立763文件strict构建及1/1，待最终工件收取，不催重复验证。

- P0-05生产恢复尚未接线：B冷消费6/6证明原receipt可恢复当前Context投影且已有entry不重复apply，但分支装配只在harness，未完成旧turn saved message不在原conversation投影。已交A负责宿主原entries验证/合法恢复范围及首次send前方案，B负责Context消费签名，E保留公共AgentLoopInput writer；不得全量带回未完成turn内容、新turn冒充旧receipt、伪造旧ack或自动重投claim unknown。该明确实现缺口继续开放。

- 协调重合并当前五组完整生产文件集合：A211/B225/C810/D244（排除仅枚举B的scheduler）/E374，共1864唯一文件，组间交集为空。前述五遗漏/两重复已在当前manifest修正。该数仅证明现有清单无重复，尚不证明所有仓库生产根/排除/handler语义均完成；D后续生产改动需随交付刷新，不提前宣布全项目日志通过。

- 最新继续推进的具体剩余项已派工：B收口发现P0-06 ManualCompactionController两层unknown被替换/错误终结反例，交A生产修复及cancel保留unknown，B随后原入口目标断言复验；P0-05冷item claim/save/applied由A核原持久事实、B消费、E传输，不能用run查询代替；P0-11自然ToolRuntime Hook execution缺口由D核实并负责tool协议/执行，E可信sidecar和B本地构造按精确合同交接。D的SEP-08 execution fork commit/rollback/关闭竞争明确授权新增最小原合同测试，不能仅因没有旧专案停止补证。均限原阶段1。

- 协调实际合并A/B/C/E日志manifest发现两处重复归属：modelCatalog属于A但E仍收录；hostModelBudgetPort属于C但E仍收录。并集遗漏四个E文件AgentLoopInput、AgentTurnCapabilities、plugins/protocol、hostLifecycleRuntime，以及C llm/index.ts（B仅列他组，不是owner覆盖）。已按原writer交E/C补清单与实际handler复核，未判这些文件必然漏日志。embedded memory/lib为生成物排除。当前全项目清单尚不能认证完整，D245路径合并及其他生产根核对继续。

- 2026-10-20 07:12 UTC心跳：协调实读C-public-real-provider-sonnet-20261020.json，provider2/claude-sonnet-5总发送2，complete/cancel各sends1、records1、consumers1、storageClosed1，passed/iterationSettled/registryDisposed均true；取消分支cancelledOnContent=true。C报告新入口strict通过；仅真实direct adapter与原owner/冷账边，E root仍是fixture组合，remoteComputationStopped明确unverified，估费不等实付。本轮额度已用完，不重复远端调用。

- 同轮协调逐份解析E process-owner-recovery三工件：terminal PID27146→27211、unknown27219→27239、incomplete27255→27256，原与恢复进程均exit0，entries相等；每个successor只有hello/capabilities各两次，starts/executions/modelSends均0。将前条“待逐工件核对”更新为这些结构事实已核对；正常关闭恢复、冻结原账输入的边界不变，不认证crash/真实副作用恢复。E最新逐子义表/日志清单已交；A/B/D快照仍active，B正在补原自然Hook及取消恢复门禁，不重复催促。

- custom factory责任裁决：协调实读ME模块声明/身份装配验收及ProjectModelRuntimeBundle.stage/dispose。当前E可观察的returned providers由pendingProviders/原registry接管回滚；borrowed modelFactory不转移所有权。factory抛错前未交出句柄的私有资源仍由创建方负责清理，不能因不可观察而免除责任，也不能凭E回滚测试认证。暂无具体生产反例，不新增transaction factory公共签名、不自动dispose borrowed资源；E已返回/注册资源证据与caller内部清理未认证分列，后者不作为已确认E泄漏。P0-10/12整体仍须按各实际factory适用实现证据验收。

- E新增独立进程owner恢复报告已收：E.md1671起记录known/result_unknown/incomplete三项首轮3/3及strict exit0，工件E-artifacts/process-owner-recovery下三份JSON。两个不同worker正常退出/restore，原账冻结输入，经全新本地TCP server查询零execute/start/factory/provider重发。此为E交付报告，协调尚未逐份核对工件；不写成crash、跨主机backend或真实副作用恢复通过。

- P0-09 control scope裁决：协调实读原P0-09、E-05及当前SessionRouter/InProcessGateway.abortTurn。原E-05具体缺陷是runs.result丢project，已有后续读路径证据；现live sessions/inFlightTurns按sessionKey，abort另以runId防迟到取消。仅凭durable复合key与live key不同，尚不能认定新的跨project误取消，亦不能用新增可选projectKey自动关闭该问题。当前不扩SDK/公共control签名、不重构live key；E先核对权威合同是否允许同sessionKey跨project live及现有准入行为，给具体来源/反例再裁决。此条不阻断P0-09已有读路径验收或P0-08独立进程恢复验证，未把未验证控制语义标为通过。

- 用户要求继续推进后的收口派工：A核销01–04/18及合并新增日志清单；B核销05–07及11/15/17/18自然入口；C核销15–18并按已有获批配置补确实缺失的P25真实provider证据；D核销13/14/28及环境限制的准确适用来源；E核销08–12及15–18装配边。五条消息均发送成功，随后wait_threads实际快照五组均active/inProgress。各组须直接推进独立可执行原门禁/已知缺陷，不只列计划；旧blocked goal不能恢复时继续本次具体授权，不假complete。协调继续负责逐包总表及全项目日志清单合并，当前未宣布阶段通过。

- D活跃ask实际退休组合已读原validation.json：phase1-active-ask-runtime-replacement-20261020新增1pass/0fail、strict exit0。原Registry退休时保留session lease，随后显式Gateway abort，真实调用排空及旧lease释放后才创建新代；旧迟答无效，新代文件效果一次。仅关闭该组合缺证；不把reload本身当自动取消，不外推fixture provider/runner为真实模型、Linux/cgroup或所有卸载入口。此前“活跃ask待补”由本证据更新，历史记录保留。

- P25终态两项缺陷修后已复验：协调实读`/tmp/E-p25-failure-final.log`为2pass/0fail/0cancel/0skip及四份JSON工件。修后provider-error.json、timeout.json均error/model_error；保留修前provider aborted与timeout success两份反例。E记录各原audit/failed settlement/M13/consumer一次、unknown usage/cost及释放后冷query同账，实际80ms预算而非手工abort；最终定向strict报告exit0。只关闭这两项默认root fixture-fetch终态缺陷，不将此前分批测试写成13项同次全绿，不认证真实provider/Linux/external或P25/阶段1整体。

- P25 E最终交付记录已核对（E.md1591起）：10个新case分批/增量分别通过，非最终同次10/10；原HTTP/lifecycle回归11/11、含10项strict通过。真实本地HTTP断连/惰性body/同代租约与原账工件保留fixture fetch边界。已交E继续原P25剩余provider-error及实际预算timeout默认root门禁，并对最后requestId分类小改补缺/空ID零owner/零发送验证；不重跑其余旧green，不将此记录提升为P25全验收。

- P25日志窄修复已交：协调实读PublicModelOperation.remember，仅prepare/stream/run/cancel且原signal已取消、错误与原reason同值才debug；其余阶段warn，catchLog已保留invocationId。A新增日志专项报告3/3与strict通过，含真实stderr、独立cleanup warn、五字段及hostile getter/失败logger原错保持；原12 handler计数不变。该两项具体缺口关闭，静态/动态边界按A.md保留，不代表全项目catch或E HTTP验收。

- P25 E增量回报：默认root router=false/stats=true剩余项在C parser保留stats后定向1/1通过，新增9项为此前8项加本次1项分别通过，非同轮重跑9项；strict及受影响回归11/11由E报告。协调已实读parser修复和E-artifacts/public-model-operation/success.json、http-disconnect.json，含原准入metadata/账及真实本地HTTP断连工件。当前只记录本地fixture fetch/default native root边；E完整收尾记录与原测试输出仍待收取，真实provider/Linux/external及P25全适用门禁未因此认证。

- 2026-10-20 13:40增量：协调实读D `phase1-gateway-owner-repair-20261020/validation.json`，dirty与upload原入口各最终1pass/0fail，strict最终exit0；旧失败及修夹具过程保留。旧代真实读取排空释放先于新代创建，原关闭窗口无foreign writer acquire，原failure状态落盘1次且upload acquire/release各2。仅本地真实Gateway/Factory/Router/Host/JSONL与fixture provider/Loop的两条产品行为，不认证活跃ask热替换、Linux/cgroup/SDK或整个P0-13/14。前条13:10“仍未修复”由此更新。

- 2026-10-20 13:10增量：协调读取D `phase1-linux-life-drain-20261020/artifacts/result.json`与`original-life.tap`，新独立构建原Linux入口exit0、1pass/0fail，共覆盖LIFE-GATEWAY-CANCEL与LIFE-UNKNOWN-EFFECT两个原ID。D保留三时点及异常清理前后native字节，原RECOVERED_ONCE、counter=1、B_UNAFFECTED均到达；这是两个原门禁新PASS，不重写历史62/2/3/1总表，不表示全Linux/cgroup或阶段1通过。D新增同key重建及upload failure-status writer竞争仍未修复，已交E。

- A独立Memory维护准入新增10项通过，deadline合法ISO修正后该项1/1、strict通过；B后台scope透传18项通过。均仅其分配边。
- E原Router/native storage/controller heartbeat与dream源码组合17项通过，controller增强后定向1/1；settlement/consumer/storage三个gate验证资源不提前释放。协调实读测试与原factory对应，未重复运行。模型响应为fixture，cold query是释放后新storage实例，不冒称独立进程或真实provider。
- E测试使用source loader，embedded包exports仍指旧lib。B正在独立临时目录构建原包；E随后验证正常exports解析。未闭合前不能认证构建产物链。
- D原日志差集仍有B工具调用点选级getter和E exporter name规范化两项，已交原owner。原七处有日志调用不等于全量语义通过。

## 全量日志与退出条件

### 后续增量（2026-10-20）

Linux原LIFE夹具兼容后仍失败：协调实读artifacts-v2事件，A LONG有tool_call_started并aborted_streaming，B完成；A RECOVER报ContextStore的Duplicate tool call: command，counter仍1。与历史Unpaired不同，两个原case继续开放。已交B核对取消保存/补偿与恢复投影，D补原Transcript结构证据；禁止先换fixture ID或放宽重复配对检查掩盖未确认事实。

judge共享类型已由C落盘`src/router/provider/JudgeAccountingScope.ts`，协调实读并交A/E直接消费，解除类型依赖；A绑定原owner与本次真实consumer，E逐调用factory，C是settle/query后consumer唯一主动调用点，尚未有整链通过证据。Linux首轮无工具原因经D真实Gateway诊断确认是统一title stream消耗旧fixture stage；仅测试显式null标题适配获批，原门禁断言不变，复验结果待收取。

真实provider首轮：协调实读`C-real-provider-20261020.json`，原配置默认provider2/CLAUDE_5boy00返回HTTP200但SSE api_error“模型不存在”，单failed attempt，费用/usage unknown，取消分支未执行。证据脚本exit0只表示留存成功，验收失败。允许C在原配置同provider已列claude-sonnet-5上做一次显式有界前置，成功才继续原取消门禁，失败停止，不修改用户默认、不遍历模型；默认模型不可用事实保留。E逐prepared公共可选接口已交，协调已转A消费，握手和默认启用仍未通过。

A-USAGE同事实组合现已交付：协调实读最终测试及工具执行结果，默认stdio AgentLoop→原host model→native SSE parser（fetch fixture）→Router/M13→原settlement→turn result→summary/Web→关闭后新storage与collector冷读，最终专项exit0、1/1，定向strict exit0。同session 0.25/0.5/0/有token无cost分别保留provider小计、明确零与缺省；M13 fallback_estimate按原来源单列，未将估费写入nativeCost。额外无整个usage的独立session保持未知。该原A-USAGE字段联合门禁已获当前本地组合证据，非真实远端provider或整个P0-17/18完成。

Linux原入口复验最新状态：D当前独立严格编译通过，原session-sandbox-cancellation测试执行0pass/1fail，约31.8秒，停在等待counter=1的“A side effect did not start”，A/B均无工具调用。取消/关闭/恢复断言未到达，因此既不关闭也不认定复现历史配对故障。D继续定位原fixture模型路径并核对残留，保留原失败工件；无授权跨owner修改或降断言。

A-USAGE验证边界细化：WebHistoryProjections只对有正token用量的turn更新latestTurnUsage，无usage时沿用上一条为现有行为，不能直接据此判成本投影丢失。协调已交E用同session、token明确但cost省略的响应验证known→unknown字段投影，明确0单独保留；独立session全usage缺失不替代该同事实门禁，不改变现有投影产品规则。

统计availability边：协调实读Registry两个方法、SDK映射及E新3项专项，缺session不再退project；真实collector的两个project同session、known-zero/missing和cold文件读取经注入resolve与JSON transport fixture验证。E报告新3/3及strict通过，非真实SDK网络证据。正在实施的A-USAGE联合测试有unknown成本在web/cold断言写成0的冲突，协调已交E纠正为保留原unknown/明确0差别；若实际链转换则保持失败并交原owner，不能以调整预期迁就。该联合门禁尚未通过。

Linux最新证据：协调实读D归档的nsjail-joint-v2.tap（2pass）与nsjail-lifecycle-v3.tap（1pass），分别证明真实文件效果后取消/原receipt unknown查询，以及无cgroup的进程停止和旧代拒新。工件见`docs/architecture/runtime-review-20261016/D/artifacts/phase1-linux-20261020/`；先前类型编译失败及生命周期harness cancelled保留。该增量覆盖当前dirty入口闭包独立编译，不等于原LIFE-GATEWAY-CANCEL/LIFE-UNKNOWN-EFFECT复跑或完整隔离验收；已交D核对原两失败入口及有界复验可用条件。B同时承接其完整日志逐位置清单收口，避免只以最近5项专项代替本组全范围覆盖。

协调最新实读B工具拒绝日志实现及专项：executeAll.then拒绝回调使用原session/turn/run，保护取消选级，保留原error与finally排空。B报告5/5及定向strict通过，专项确实覆盖普通/取消、提前关闭后迟到普通/unknown拒绝和选级getter失败；该遗漏已交付，不代表全量日志通过。C能力查询与实际lease/每attempt复核获批在原owner实施，默认usage模式仍未启用；逐prepared公共协商由E先给准确兼容接线方案，禁止以固定单provider方案缩小动态route要求。

B校准修复已交6项新增+3项相关回归及strict：协调实读streamModelResponse直接取原assembler usageByAttempt的已匹配bucket，policy只读calibrationUsage；对应不明/取消不校准，aggregate原样保留。此局部缺陷已修，不代替17全部验收。

E exporter诊断字段规范化3/3及syntax已交，协调实读helper/test边界（VM只执行helper，未运行导出）。原D差集的B选级与E name两项现均有修复证据。协调对Loop范围增量AST后人工核对仍发现toolExecution.ts的executeAll.then拒绝回调只赋error、无本地日志，已交B修复。helper内部规范化防递归候选不机械判遗漏；原差集闭合不等于全项目覆盖完成。

缺session统计availability方案已在README批准并交E实施，当前不是等待用户裁决。Hook跨重启原owner仍未闭合：A受派只读核对原Transcript/receipt可复用合同，须分清parent、dispatch、单hook身份以及unknown不自动重放；不增加第二ledger或承诺任意外部副作用exactly-once。待准确方案由协调锁定A/E/B实施。

E报告编译包正常exports组合9/9通过；协调实读E-memory-package-loader.mjs，仅切换包搜索父路径，由Node原exports解析且assert实际lib/index.js，不再将embedded包解析到src。仍是隔离编译包+宿主源码测试，非安装/部署。

C新增native-collector-host四案由4失败修为4通过。协调实读：真实createModelRuntime→Router→TokenStatsCollector与host Registry投影方法，snapshot/delta×成功/取消，同attempt用量/金额和新collector文件冷读一致；fetch是fixture，Registry resolve注入collector，不是完整Gateway/SDK IPC，冷读非独立进程。后续JSON/non-stream显式mode出口仍待C修复，不能把本四案认证为生产默认模式已开启。

协调额外定点复核新IndependentMemoryOperation与ProjectMemoryMaintenanceController异常处理：前者AST候选中的remember调用均落原logCaughtError；pending.then拒绝分支只删同一已由modelCall catch记录的Promise，不把关键词扫描候选直接判遗漏或全量通过。controller现有catch路径有日志；本轮不重复此前全仓扫描。

D报告新增真实本地Node子进程取消门禁1/1及strict通过：SIGTERM后子进程未放行期间operation/dispose pending，退出后PID不存在。该证据待D最终路径归档，只增加native Node world层，不认证Linux/nsjail/cgroup。远端已有Linux/Node22/nsjail/rootfs，但已知delegated services不存在、当前dirty源码无对应远端独立构建，不能从目录存在推断限制生效。

B已交hostToolPort日志选级保护，专属11/11及strict通过。协调实读保护helper及调用点测试：unknown分支的hostile code getter不再被新增日志先行触发，保留原cause；不外推既有业务分类全面支持恶意getter。该原日志残留已修，E exporter项仍等最终交付。

B独立构建产物位于`/tmp/pilotdeck-b-memory-package.7kEtgc`，原tsconfig编译exit0，标准ESM按原包名exports解析到lib/index.js，编译后heartbeat callback=1/fetch=0/pending=0。协调核对产物入口存在及B.md命令/边界，并已交E做完整controller组合；原共享lib未更新，不能据此关闭18。

C当前复核指出旧collector/budget/judge“未接入”记录已有后续交付，最终表待其核实。协调实读Registry usageSnapshotForSdk/modelUsageSnapshotForSdk，确认缺session时两者均标project而前者退project总量、后者仍按缺session过滤，已交E给兼容修正方案。C另发现校准以assembled总量匹配最后request fingerprint，已要求在原owner修复或给准确B交接，不能仅补测试而保留已知缺陷。以上均未通过。

日志范围及writer以[catch-logging.md](catch-logging.md)为准，A–E覆盖清单须覆盖生产目录、等价Promise拒绝处理、UI/SDK/桌面/维护脚本与明确排除；新增代码同期覆盖。原错误/fallback/取消语义、等级、原关联字段、stdio及防递归分别核对。当前全量未验收。

逐原来源保留63/126、X01–15、UNI01–08及四场景的适用映射；延后阶段子义保留去向，不写成N/A。证据分别注明静态、fixture、真实本地传输/文件、真实provider、Linux隔离、跨进程重启、部署。旧728及缺原始产物不继承。必需失败或关键缺证使相应项保持部分完成。全部阶段1和日志要求获证后才完成goal并停止心跳；阶段1通过不等于整个首里程碑通过。
