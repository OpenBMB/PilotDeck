# A 组协议符合性审查结论

审查日期：2026-10-19。对象为 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck` 当前 dirty worktree。范围是 M01–M04/M18 内部、六条主责提交边，以及其他协议在 A 的实际提供/消费端。**本次完成的是审查处置，不是实现验收；实现存在不符合及证据不足。** 不修实现，不关闭原问题，不等待修复再结束审查。

判定以[唯一权威入口](../../module-entity-contract.zh.md#条款主题与唯一权威入口)为准，目标规范与现行 wire/API 分开。本文用主题加原文顺序定位正文子条款，不创造新的公共协议编号。一个合并行中的要求全部适用同一结论；存在已证反例时记不满足，其他未覆盖分支仍列限制。满足仅限明确范围。证据不足表示现有行为证据不能给出更强结论，不把代码未读冒充环境缺失。

## 检查点与结论

[coverage.md](coverage.md)保留 A **15 单元/30 检查点**的逐项判定、全局 **63 单元/126 检查点**适用性、**X01–X15、UNI-01–08、四场景**。A 检查点为 **13 满足、17 不满足、0 证据不足、0 不适用**；这不表示正文全部满足，也不以计数抵消反例。其他组内部 48 单元/96 检查点只在 A 内部实现审查中不适用，A 边界照常审查。

原[checkpoint-acceptance.md](checkpoint-acceptance.md)是历史证据定位表；其“审查中”不是本次四态。原[issues.md](issues.md) **26 条/17 reproduced-open/9 conditional-contract-gap**全部保留。条件性问题在其声明前提下足以否定相应目标不变量，不扩张为所有默认生产路径必现。

## 权威正文逐项处置

代码均相对 `src/`；函数与内部字段、闭包、catch/finally的完整起止行沿[behavior-review](behavior-review.md)、[m04-review](m04-review.md)、[symbol-coverage-ledger](symbol-coverage-ledger.md)查阅。下表提供条款到这些范围的关联，不把目录名或 AST 计数当行为证明。所有 run ID 的命令、原产物、注入与失败轮见[evidence](evidence.md)。

| 权威条款与逐项范围 | A 实现及范围入口 | 四态与依据 | 责任、限制及复验条件 |
| --- | --- | --- | --- |
| Runtime §2：Transcript/Context/Request、领域私有状态与观测各有owner；不得共享可变别名 | TurnInputProcessor29–35；TurnRunner205–222；MetadataStore96–111；CommitReceipt35–95 | 不满足：A-INPUT-001/META-002候选与权威值分叉；三个消息集合及owner结构已读 | A输入/metadata/M04，B Context；固定候选后核对receipt、首request及cold值 |
| Runtime §3规则1/3：Context revision、同步apply、身份映射算法 | loopContext/apply调用端；ContextStore接收端归B | 不适用A内部算法；A保存先行与来源交接适用，见下一行 | B M05主责，A不得从保存成功推断apply成功 |
| Runtime §3规则2/4：历史entry/位置来源、重开身份、不猜文本相等 | AgentTranscriptProjections/replay；TurnRunner453–461；resumeAgentSession62–120 | 不满足于完整恢复：A-RESTORE-002错误日志仍发布可运行实例；正常entry来源对照保留 | A持久/恢复、B Context；错误诊断、旧映射缺口及新context身份显式核对 |
| Runtime §3规则5：嵌套content/metadata隔离 | 输入、metadata写点同上；AgentTurnInbox.validateNew/restore | 不满足：direct/synthetic与metadata别名反例；queued普通候选深复制正常 | A/B；分别复验direct/queued/synthetic，不能用单一入口通过覆盖其余入口 |
| Runtime §3规则6及保存投影：工具配对、先保存后apply、投影失败只修投影 | CommitReceipt；ManualCompactionController118–156；TurnSteerDelivery24–62；recorder291–305 | 不满足：A-COMPACT/STEER/RECORDER/COMMIT-001；M16/M05全部算法不在A内部范围 | A保存/B应用/D执行；原toolCallId/receipt、partial suffix及unknown核对，不重做工具 |
| Runtime §4：身份语义、同事件转发、producer顺序/重启、sink副本与失败隔离 | 下方观测接线表；RuntimeObservation、LifecycleUnitEvents | 不满足整体因果闭环：run-wmeNXV原operation unknown被host确定化；转发保留record与公共producer是正向局部证据 | A/E与业务owner；身份不等于终态一致，补原operation核对；双实体查询另记证据不足 |
| Runtime §5：六种完成事实、精确entry收据、confirmation-only/unknown不造exactly-once | TurnRunner269–337；Handle244–297；CommitReceipt；writers/runtime | 不满足：A-GATEWAY/PERSIST/DISPOSE/COMMIT/RECORDKIND；operation、host、registry、drain各不互证 | A/B/E；修后同时验原事实、各owner收据、实际退出与交付 |
| Runtime §6正常/取消/断连/恢复示例；生命周期units Host与Loop分离、必需尾部finally | host units/TurnRunner；四场景表；run-HPQTMs/wmeNXV/hh1XMk | 不满足：正常控制存在，断链unknown、title与清理反例保留 | A/E；Loop units归B，不能以unit completed代表Handle或delivery排空 |
| manifest：moduleId、contract/version、implementationId、scope/instancePolicy | createAgentSession；ProjectSessionFactory125–201；ProjectRuntimeRegistry；sidecar binding | 证据不足：现有binding/config记录可定位，但未取得A全部可替换Port对应这些字段的等价装配记录及校验联合证据 | A装配/E资源；不要求每个M切片变插件；后续按真实Port提交记录，不能把目标manifest字段说成现有wire |
| manifest：provides/requires、required/optional/safety capabilities与alternatives，激活前版本/环/重复owner校验 | ProjectSessionRuntimeBundle；ProjectRuntimeResourcesBundle；外部loop conformance记录 | 证据不足：已证缺stream/identity在execute前拒绝，未证明跨A全部依赖图与能力组合；隔离无host fallback规则归D | A/E/D；列明确依赖与默认分支，生产缺失/冲突分别验证 |
| manifest：owner/state、lifecycle、observation和初始化回滚 | scope/resources/factory；run-1eln0L/hh1XMk；观测表 | 不满足：sync dispose跳过后续LSP清理、title未归Handle排空；A实体tracking闭环不足 | A/E；主失败与全部rollback失败保留，实际资源排空后才确认 |
| communication：command输入/候选/可写字段，失败/取消/重试/幂等/收据 | 方法语义表；input/commit/metadata/close | 不满足：候选别名、unknown确定化及清理确认反例 | A各owner/E传输；修后方法返回与持久/资源确认分开 |
| communication：query不修事实，observation不作提交 | readAgentProjectSessionTranscript249–255；GatewaySessionHistoryBundle122–134；TraceStore | 不满足于恢复型history query：读取前调用replacement recovery，可回滚/发布存储变更；纯trace查询仍只读 | A读侧/E Gateway；应区分恢复command与snapshot query或明确协议差距，保留原日志/事务核对证据；不新增问题行 |
| communication：event持久与瞬态分开，serial稳定顺序，parallel排空并聚合，waterfall/bail声明 | HostTurnUnitRuntime32–87；SessionRuntime115–179；resources416–425 | 不满足：enabled异常无调用失败事实；sync清理破坏parallel聚合。A宿主无waterfall/bail实现，扩展执行本体归B/E | A host/E composition；修后precondition/后续unit与同步/异步多清理失败复验 |
| replacement：观察/增强/必需执行/安全/绑定provider五类默认行为；四种边界与阶段原因 | coverage能力矩阵；factory/router/registry；run-NBGOxw/JEaTbp | 不满足：配置回执与运行generation可分叉；cursor回退、后台任务和dispose确认反例 | A/E/D；声明降级/延后生效，原generation与事实保留；真实provider断链另缺证 |
| persistence第1项：格式版本/相邻迁移、只读内存转换、独占升级、失败保留、未来拒绝 | TranscriptReader15–114；TranscriptEntry；SessionEventLogValidation26–135；checkpoint parser50–99 | 不满足：原始Transcript没有覆盖全部事件的版本迁移/未来格式拒绝闭环，reader仅形状筛选；checkpoint版本拒绝不能代表Transcript迁移 | A持久/恢复；需定义历史格式与显式迁移后复验旧/未来/半成品，原始历史不得删除；不以未运行迁移当通过 |
| persistence第2项：投影版本/水位/来源失效，cache不反写，迁移与尾部修复分开 | registry/driver/codec/checkpoint；run-jqHDrB/4LDoTp | 不满足：A-PROJ/HYDRATE/RESTORE-002；版本/anchor正常重建六案保留 | A projection；每cell水位、decode失败、坏中段/尾部及cold/live查询共同核对 |
| persistence第3/4项：导出边界、fork身份/确认点、缺能力不伪空、无外部副作用重放 | forkSession420–472；storage child；export/native archive；run-KLtAFJ | 不满足：child辅助能力丢失、部分fork残留、错误日志read/export不一致 | A/D/E；分别报告历史/插件/文件/执行世界恢复范围，原session与effect保留 |
| request reconstruction：三层、临时提示、canonical/实际请求、logicalCallId/attempt、不可重建原因 | A accepted_input/receipt与TraceStore projectRecord/query；请求构建/发送归B/C | 证据不足于A提供的完整来源；正常保存/首request核对存在，真实请求全变换及attempt重建无A联合证据 | A来源/B M11/C M12/E trace；correlation模式主动裁剪内容，不宣称精确可重建；snapshot profile另验 |
| entity query/history：owner与副本、durability/completeness/reasons、分页、scope、重启gap及兼容 | createLocalGateway591–595/1007；TraceStore；E/D公开查询 | 证据不足于A实体接入；现行entity store主要execution源，A host/commit trace不自动进入该查询；目标分页/持久读取未实现 | A producer/E M19/20/D源；不把查询空集解释为实体不存在，两个A实体同sink仍未验 |
| types：领域事实、Module v2/Gateway/SDK/ACP来源分开；方法目录/输入/结果/错误/事件/能力/兼容同步 | TranscriptEntry/CommitReceipt/SessionEventStore；sidecar协议与Gateway映射；DOC-01边界 | 不满足于A错误/事实映射：RECORDKIND及TCP unknown跨层失真。schema/TS自动对拍无完整证据，不因类型可编译判通过 | A事实/E wire/B/D/C消费；新旧peer、未知枚举/字段、能力不足按各协议复验；ACP本体非A |
| A2A：卡片、远端task映射、内容、单一重试owner | A无A2A provider/adapter；现有SubagentProvider与sidecar是独立边界 | 不适用A2A实现内部；不得从sidecar/subagent宣称AgentCard/A2A能力 | 未来A2A owner另立适用审查，A保存未知/结果的通用责任仍适用 |
| suspension：原owner保存等待、接受/消费分离、重复/冲突/旧代次/取消、不可恢复明确 | AgentSession/TurnSteerDelivery/operationLedger；permission/dialog归D/E；SDK恢复边界 | 不满足于A已有输入/恢复交接：STEER应用确认丢失、RESTORE诊断忽略；统一持久等待能力仍未实现，旧Promise不恢复 | A输入/事实、D授权/E交互；别把unknown当再执行请求；未覆盖统一等待应答行为保留不足 |
| composition：provider/委派/子历史/父引用owner，借用资源与输入快照 | SubagentSessionHost74–269；SubagentRuntimeComposition30–218；continuation manager216–655 | 不满足整体：正常两层树/child-first成立，root title遗漏及shutdown内部followup接纳边界未闭合；辅助fork能力缺口保留 | A子事实/E manager/D资源；remote wire组合本体不在A，真实provider父子usage不重复与远端实现等价仍缺证 |
| composition：能力子集、取消/续接/查询、父子工具/预算界限、重复启动和卸载/替换 | 下方application补读；run-hh1XMk；中止admission-race三轮 | 证据不足于全合同：正常取消/继承scope有证据，创建中rollback仅受控局部；远端/所有故障与预算累计未联合验 | A/E/C/D；不把子isSubagent禁title说成子title取消已验；不追加开放式探针 |
| projection：assembler/Gateway/session角色、stream身份、缺口、快照增量、媒体降级 | AgentTranscriptProjections/driver/registry；Gateway投影为消费边 | 不满足：USAGE/PROJ/HYDRATE/RESTORE及artifact live/durable不一致；瞬态tool_progress不要求伪持久 | A projection/E Gateway/C usage；原event/entry来源、丢失可见和重建范围分别复验 |
| memory：候选不改Context、capture建议性/void非收据、晚到/关闭/替换与来源 | ProjectMemoryMaintenanceController.schedule51调用runtime resolve；capture/检索本体归B与memory owner | 不适用A memory后端内部；A afterTurn/关闭交接证据不足：已读resolve触发栈，未验memory任务排空/同源闭环 | A host/E装配/B context；不能把afterTurn新provider误归status writer；capture不升级为turn必需提交 |
| activation：公开入口兼容、可选能力/版本、废弃窗口、安装/启用/绑定/生效分开及回执字段 | GatewayRuntimeRefreshBundle85–131；Factory166–201；ConfigStore/config reload；run-NBGOxw | 不满足于A生效交接：reloaded=true但old runtime、相同配置不重试；安装发现/废弃策略本体不在A | A/E extension composition；复验generation/延期scope/失败原因；冻结旧插件跨minor兼容无现有A证据 |
| channels：注册、媒体、平台送达收据/去重、停止接纳与排空 | A不实现ChannelAdapter；会话保存/完成由A，投递归E/渠道owner | 不适用渠道内部；A终态不能替代送达，X11/X15已判不满足 | A/E；UI/SDK消费不反向补写、平台ACK非Transcript收据 |
| conformance：真实两端/生产装配、输入/重复/并发/错误、四场景、新旧实现及可选能力 | 全矩阵、issues/evidence、下方范围与跨组表 | 不满足实现验收：存在17不符合检查点及原26问题；另有联合证据不足 | 审查记录已可交付；修复责任不转给本次只读审核，不以文档完成宣告产品通过 |

### 生命周期与现行通信条款展开

| 原条款范围 | A四态、代码/证据与边界 | 责任与复验 |
| --- | --- | --- |
| L宿主清单：九unit、describe/subscribe同一注册结果、消费前空/成功后保留、深复制、可选hostLifecycle | 满足：TurnRunner138/177–198、HostTurnUnitRuntime32–53、AgentSession转发；既有host-turn-units控制。Loop清单不并入 | A host；改初始化/列表后复验direct/Session/未消费/失败装配 |
| L宿主顺序：start持久先行、queued不双写、accept→commit→metadata→inputHooks、end→result→tail→settle | 满足该调用顺序：TurnRunner198–292、AgentSession167–205；host source/queue对照；收据内容分叉仍不满足M02.c.1 | A/B/E；顺序正确不代表候选正确，失败不跳越依赖 |
| L宿主异常/取消/提前关闭：主错优先、未知不确定化、保存一次、finally清理、无yield/无提前race | 不满足整体：finalization单Promise成立，TCP unknown/Handle title与清理拒绝反例存在；run-wmeNXV/VoXcGj/dUqnGU | A/E；保存次数、错误类别与实际排空分别验 |
| L §1/2：descriptor字段、稳定拓扑、ID/环、invocation/run身份、执行器与清单一致 | 满足Host范围：HostTurnUnitRuntime32–59、orderLifecycleUnits；已有初始化/顺序控制。Loop策略初始化属于B | A Host/B Loop；不存在目标排序项按可选忽略，缺省host runId不覆盖sidecar业务ID |
| L §3/4：DeepReadonly、effects权限/阶段、Steer提交后应用、领域owner与固定策略 | 不满足A候选/Steer交接：INPUT/STEER/RECORDER；Loop effect解释、retry额度本体不适用A内部 | A保存/B apply、D工具；无额外调度器/自动重做 |
| L §5：started唯一结束/skipped独立、未进入阶段不造记录、单调计时、observer失败隔离 | 不满足Host precondition异常路径（A-HOST-001）；公共LifecycleUnitEvents错误隔离、descriptor复制局部满足；崩溃不保证配对是协议明确限制 | A/E observation；enabled失败需显式调用事实，不以SIGKILL缺尾误报必现bug |
| L §6接入与§7六项验收 | 不满足实现验收：原owner/typed effects/正常传输已有证据，partial/unknown/释放反例及环境缺证保留 | A/B/E各边；已有typecheck阻塞与聚焦测试见evidence，不为文档审查重跑全套 |
| Module v2 SOP第1项：hello/capabilities先于execute，run/operation/request身份分域 | 满足已审A binding与实际stdio/TCP入口：unknown-conformance/正式factory四案；协议parser本体E负责 | A/E；不扩为所有wire方法版本兼容 |
| SOP第2项：stream/sequence去重，resume原游标，ack非持久确认 | 证据不足完整恢复：A原事实核对及E replay接线已读；默认source能力拒绝与恢复能力子集分别存在，不宣称所有端支持resume/ack | E transport/A durable owner；未支持明确拒绝，业务未知需原账本 |
| SOP第3项：hostModules公布/未公布不可调 | 满足已审A公开turn/host能力入口；现有能力不足在execute前拒绝控制。tool/permission/lifecycle内部执行属D/E | A/E/D/B；新增方法必须同步公布和验证，不由接通socket推ready |
| SOP第4项及结尾：observation协商、原producer/event、有界gap，不加入业务write chain | 满足已读转发/缓冲机制，UNI-08双A实体生产查询仍证据不足；观测接线表给全部相关点 | A producer/E transport；旧端标unsupported追踪，不能阻止业务或造receipt |
| SOP第5项：runtimeCommitReceipts协商，旧端事件保存保留、同entry事实 | 不满足整体A收据语义：INPUT/COMMIT/RECORDKIND；协商正常分支有证据，不能只凭host支持跳过legacy保存 | A writer/E dispatcher/B caller；两模式分别核对一次实际保存及精确refs |
| SOP第6项：persist_steer canonical/receipt、保存与applied分开、不再普通persist | 不满足：A-STEER-001/run-wmeNXV；正常两steer只保存一次对照保留 | A/B/E；应用后ack及部分成功原item查询 |
| SOP第7项：断连查原owner、unknown保留、不从观测推提交/重放effect | 不满足：run-wmeNXV/真实source child kill原ledger unknown而host确定model_error | A host/E传输/B消费；原operation查询并维持未知，不换身份重做 |

### 通用验收场景处置

对应authority-conformance原11行，不以文档用例表代执行证明。

| 原场景 | A四态与已有依据 | 未覆盖/复验责任 |
| --- | --- | --- |
| 正常执行与提交 | 不满足通用保证：INPUT/USAGE/RECORDKIND仍有反例，正常factory/source/Bash控制保留 | A/B/C/D/E同operation事实及各确认 |
| 重复命令/答复/事件 | 不满足：COMMIT scope/partial及IN-02更强幂等返回缺口；正常Gateway duplicate不再执行有证据 | A业务owner/E transport，答复本体D/E |
| 取消与完成竞争 | 不满足：title/import/drain与内部followup边界；正常树和claim对照保留 | A/E/D区分取消请求/实际停止/已提交事实 |
| 副作用之后断连 | 不满足：TCP/save receipt丢失被确定化 | A/E原owner核对，不自动重做 |
| 挂起/答复/父子路由 | 证据不足完整统一等待：正常两层子取消及现有permission/dialog范围可定位 | A事实/E交互/D授权；重启恢复需持久依据，不恢复Promise |
| 重启恢复 | 不满足：PERSIST/RESTORE/OPLEDGER，存在真实独立cold反例 | A持久/E admission，不用registry replay代表native有效 |
| 事件重复/乱序/缺口 | 不满足整体查询：A-PROJ/RESTORE可隐藏缺口；观测buffer原身份/gap局部成立 | A projection/E query；不从空集造完整 |
| 启动缺失/版本不兼容 | 证据不足所有A Port组合；外部loop缺必需stream/identity执行前拒绝有正向证据 | A/E/D composition，缺可选与缺安全能力分开 |
| 卸载/替换 | 不满足：title/cleanup/cursor/generation反例 | A/E/D实际drain与原绑定 |
| sink/诊断故障 | 不满足通用隔离：A-PROJ-001自定义onError抛错阻断其他cells；公共observation隔离正常 | A projection/E observer，不泛化为默认factory必现 |
| 多模态/可选能力不足 | 证据不足全部内容类型；A附件文本/upload/native来源有证据，实际发送与媒体降级由B/C/E负责 | A candidate/B request/C provider/E presentation，不能静默伪完整 |

## 专项协议适用检查

以下按 extension-session §2–7 的原验收标识保留每项，不把不属于 A 的内部实现泛化为全局不适用。

| 原检查项 | A提供/消费端、四态与依据 | 责任与复验条件 |
| --- | --- | --- |
| EXT-01 / EXT-02 | 不适用A内部：插件发现/贡献注册/重名裁决属extension owner；A factory只消费已选binding | E/B各贡献owner；A不得从已安装推断生效 |
| EXT-03 | 不满足A rollback消费端：run-1eln0L同步候选清理跳LSP，AggregateError仍保留 | A/E资源；逆序及多失败后实际清理复验 |
| EXT-04 | 满足已审外部loop能力拒绝：identity mismatch/缺stream在execute前失败，unknown-agent-loop-conformance 4/4 | 限该Port及source fixture，不代表全部贡献版本兼容 |
| EXT-05 | 不满足A scope交接：title/Handle释放遗漏与cursor回退 | A/E；旧task、持久确认、新generation边界 |
| IN-01 | 满足本实例消费位置：submit忙拒绝、steer安全边、followup FIFO新turn；run-x7W57l | A/B；不扩为跨进程fencing |
| IN-02 | 不满足完整重投目标：AgentTurnInbox.validateNew同ID即拒绝，不返回同内容原接纳；异内容冲突正常 | A队列；与M01.a.1身份校验满足不矛盾，目标幂等返回更强；复验活/冷同ID同/异内容 |
| IN-03 | 不满足：A-STEER-001持久后ack/projection故障无applied/unapplied事实 | A/B/E；取消/结束与应用裁决同owner |
| IN-04 | 证据不足：registry replay不是所有非Gateway队列项交付查询；run-x7W57l已定位查询覆盖边界 | A/E；未来独立协商查询能力，不把run_not_found推未执行 |
| IN-05 | 不满足完整关闭目标：queued shutdown/正常树有证据，但内部followup与drain、后台任务遗漏未闭合 | A/E；stop accepting覆盖内部入口、旧运行排空后消费 |
| IN-06 | 满足限定声明：恢复事实重建队列，不恢复旧Promise；started无input不自动重做，run-KWeBLb | 不声明自动pump/不完整claim已修复；可发现性/结果责任另保留缺口 |
| STATE-01 / STATE-02 | 不适用A插件内部序列化/版本策略；A保存候选与返回副本适用通用M04，别名已不满足 | B插件owner/A writer；旧快照不能仅靠TS版本当迁移 |
| STATE-03 | 不满足A保存/恢复边界：错误诊断仍ready、部分操作被当完整，A-RESTORE-002/COMMIT-001 | A/B；原快照/entry位置和确认共同核对 |
| STATE-04 | 不满足A旧scope写入边：title late memory-only及metadata旧tail | A/E；旧scope失效与writer停止接纳 |
| STATE-05 | 证据不足A fork提供端：历史/压缩正常覆盖，插件快照与较早fork点的全组合不曾证明 | A/B；按准确历史位置匹配，不能用较晚快照 |
| SESSION-01 | 不满足完整独立性：native路径非单射/foreign identity；正常fork独立写控制存在 | A/D；明确支持ID集合并碰撞前拒绝或隔离 |
| SESSION-02 | 不满足：host kill后不完整turn消息被排除，其他partial recorder恢复会配对阻塞；不能宣称全部历史重建 | A/B；只承诺确认且配对完整边界，失败应显式范围 |
| SESSION-03 | 证据不足：压缩/checkpoint anchor控制不是任意fork位置插件快照证明 | A/B；历史/插件分别报告恢复范围 |
| SESSION-04 | 不满足：run-KLtAFJ child backup/payload丢失、rewind missing，fork仍成功 | A/D；文件恢复独立确认，不合成全部恢复 |
| SESSION-05 | 不满足：fork/delete部分成功残留与主文件缺失后不可继续cleanup；A-REPLACE-001错误提交推断 | A/E/D；保留源/子操作收据、查原operation，不以新fork重试代恢复 |
| UI-01 / UI-02 / UI-03 / UI-04 | 不适用A renderer/dialog内部；A只提供语义结果，D/E拥有问答/授权/claim | 不从headless/断连推批准；A输入/恢复交接已另审 |
| UI-05 | 不满足A持久结果/投影视图一致性：artifact与Gateway/history分叉，不能把展示当确认 | A/E；标准结果降级与持久范围明确，renderer本体不在A |
| RESOURCE-01 / RESOURCE-02 / RESOURCE-03 | 不适用A资源发现/包覆盖/过滤算法；A消费装配结果；外部loop缺能力拒绝已单列EXT-04 | E/extension/B loader；不以read范围代全部loader验收 |
| RESOURCE-04 | 不满足A生效回执：stage失败保留old runtime是正向，但ConfigStore已新值/相同配置不重试 | A/E；显式报告未生效范围和重试条件 |
| RESOURCE-05 | 不满足：generation/title/task/持久cursor边界反例；lease2→1→0正常控制保留 | A/E；最后引用释放不等于后台保存已排空 |

## 方法语义与确认边界

| 方法族/实际Port | 主语义、可写实体及顺序 | 确认/取消/重试与当前结论 |
| --- | --- | --- |
| AgentHandle.submit/followup；AgentSession.submitInternal/submitQueuedTurn；Inbox enqueue/start/discard | command；本session接纳/绑定，串行消费；候选只读 | 入队事实≠已应用。活实例身份/FIFO满足；IN同ID返回与跨owner持久不满足；abort传原controller，失败/unknown不由adapter重做 |
| TurnInputProcessor.accept / input组合 | 纯候选；不写历史；accepted后synthetic | 顺序满足；嵌套引用隔离不满足，A-INPUT-001 |
| commitTranscript / writer.record* / recorder.completeTurn | command；writer是事实owner，单writer队列；同operation缓存Promise | receipt精确entry而非latest；多entry/跨session/部分batch/关闭反例保留；重试先原operation query，原拒绝Promise不自动刷新 |
| queryCommitEntries / projections.snapshot / runtime.read | query；读取原事实或派生快照；不可当修复命令 | COMMIT/PROJ/HYDRATE/RESTORE不满足；read/flush在subscriber重入可deadlock，A-SUBSCRIBER-001前提保留 |
| restore/reload/fork/replace/delete | command；恢复/创建/发布/清理各由原owner；跨资源无隐含原子事务 | 输入/历史来源固定、独立身份与源保留；RESTORE/PERSIST/SESSIONPATH/REPLACE/ARTIFACT不满足；读前recovery不可称纯query |
| drain_steer/drain_or_close_steer/persist_steer/persist_message/commit_compaction/persist_compaction | turn Port command；宿主M04保存、B M05/M10应用/ack；单item/operation关联 | X01/03/07/08/09不满足；未知先查宿主；模型/tool/budget/permission内部方法不由A重复实现 |
| HostTurnUnitRuntime.dispatch；hook转发 | serial command/event编排，默认异常传播；observer只副本 | 生命周期enabled异常事实缺失不满足；hook实际执行与bail/waterfall属E/B；取消后必需提交/清理仍等待原操作 |
| title/suggestion/metadata/artifact finish | optional候选/command，各自owner保存；不能重写已确认主result | metadata与title/Handle、suggestion等待及artifact分叉不满足；provider void/返回不等于durable |
| close/dispose/lease.release | command；stop→drain→资源owner，重复同Promise，子先父后 | 正常树/lease控制成立；sync throw跳清理、finally伪disposed、title遗漏不满足；不重执行provider只重观察缓存错误 |
| RuntimeObservation.record/accept / LifecycleUnitEvents.emit | observation；共享信封复制，新增事实生成ID，转发保留旧ID | 业务不依赖sink；接线见下表，双A实体查询仍证据不足；不转为持久收据 |

## 观测与身份补读

本表处置了UNI-02/05/08原先“可补读”的待办。读取只覆盖列明的A发出/转发和共享机制，不声称E全query实现已由A代审。此前误定位的`runtime/observation/LifecycleUnitEvents.ts`和小写`sidecarStreamReplayStore.ts`不存在，已按实际import分别读取`agent/lifecycle/lifecycleUnits.ts`和`transport/streamReplayStore.ts`，不是环境阻塞。

| 创建/发出/缓冲/查询点 | 已读范围与身份/来源/保留/释放 | 四态处置 |
| --- | --- | --- |
| AgentHandle83–92/327–357；TurnRunner177–185/526；AgentSession259 | Handle创建或继承turn observation，retain/release producer；Runner沿原对象进入generator每个next/return；settled是运行事实副本 | 满足该注入/转发结构，释放/settled完整语义仍被title反例否定；不额外建A日志格式 |
| HostTurnUnitRuntime32–87 → lifecycleUnits34–58 | Host定义/dispatch创建invocation，LifecycleUnitEvents订阅Set非事实历史；先转公共observation再复制给订阅者，sync/async订阅错误隔离 | 不满足enabled异常事实边（A-HOST-001）；已列全部Host emit分支，未把普通warn当实体查询 |
| CommitReceipt35–95 | writer WeakMap账本是业务去重owner；draft同entry runtimeCommit为持久事实；recovered/committed/unconfirmed走公共record | 无私有追踪数组；receipt不从日志查询。业务账本问题仍不满足M04，不以trace覆盖 |
| RuntimeObservation1–179 | 单核心RuntimeRecord；process实例producer，新child共享producer/sequence，remote新span；record生成eventId，accept复制原record不重编号；sink失败计lost | 满足这些已读机制；unitSpans/seenUnitEvents是该观测scope去重/关联缓存，非A第二份历史；没有为M18全实体自动生成tracking |
| TraceStore23–96与query后续原覆盖 | Host-owned JSONL公共sink，512待写容量，overflow/storageFailed独立integrity；correlation裁内容，snapshot保留；createTurnObservation优先注入对象 | 满足公共trace来源复用；durable JSONL不等于durable业务提交，完整请求重建须另证 |
| server observationReplays91/272–318/444–448/605后；ObservationBuffer1–40 | stream最多64组保留，公共512记录buffer及有界gap/historyLost；复制原record；断连重放不重做业务 | 满足已读缓冲身份/用途；整个sidecar重试/终态归E，不能由buffer“无丢失”推业务成功 |
| client576–587/771/848；RuntimeObservation.accept | 显式协商/run/operation校验后accept原eventId/producer/sequence；新增observation.batch诊断是新事件；execute传runtimeCorrelation | 满足此转发身份；run-wmeNXV跨层unknown不满足UNI-05整体，不是假定转发重编号 |
| streamReplayStore1–132及既有原覆盖 | ModuleEvent传输缓存：每stream1024事件/1MiB、terminal TTL30秒、binding/cursor明确失败；不同于ObservationBuffer或Session事实 | 不适用A业务owner内部，E主责；A核对原operation恢复，不把缓存缺失当未执行 |
| createLocalGateway591–595/1007 | 应用创建RuntimeEntityStore，仅显式SessionExecutionTracking注入该store；entitiesQuery直接读它。A turn trace由TraceStore路径创建，未自动共用entity sink | 证据不足：缺两个A生产实体同store查询；这是已读接线缺口，不能用E fixture实体共存测试替代 |
| SessionMetadataStore、title/suggestion、collector | 本地候选/metadata/live缓存及文件派生状态已在owner表；普通console诊断不声明实体历史；无统一entityChange闭环证据 | 证据不足于tracking完整；metadata与迟到写入已判不满足UNI-03/07，不能因无日志就说实体不存在 |

## 文件、符号与条款关联

原86文件/2507节点全部保留其**阅读分类**：251 explicit、1585 parent-detail、671 grouped；0 unresolved。原表`partial-review`是当时行为验收未闭合的标签，不是将可读未读函数偷换成环境限制。以下按实际文件职责将每个文件接到条款；具体每节点完整范围仍从原台账查，不重复生成/篡改原始AST。对端文件只裁定A交接，不代审其内部。

| 原86文件中的范围 | 关联检查点/正文与判断入口 |
| --- | --- |
| AgentSession、AgentTurnInbox、AgentSessionState、createAgentSession、AgentSessionRuntimeBundle、AgentSessionScopeBundle | M01全六项；IN/STATE/SESSION、UNI-01/03/04/07、四场景；behavior输入/会话/装配表 |
| AgentSessionEventRecorder、durableContextRuntime、ManualCompactionController | M03.b/M04.b/c、X03/07/08/11；保存与部分成功；behavior recorder/compact及m04行为表 |
| TurnInputProcessor、InputAdmission、protocol/input、TurnEnvironment、permissionOverrides | M02全项、IN与输入只读/能力来源；permission算法属D |
| TurnRunner、HostTurnUnitRuntime | M02/M03/M18全项、L Host、X01/10/11/14、四场景；behavior主路径/附属入口完整范围 |
| CommitReceipt、TranscriptWriter、InMemory/JsonlTranscriptWriter | M04.a/b/c.1、R5、UNI-03/05、方法收据；m04 writer表及issues COMMIT/PERSIST/RECORDKIND |
| TranscriptReader、TranscriptReplay、TranscriptChain、TranscriptEntry、CompactSnapshot | M04.c、R3来源、persistence/types、SESSION、导出/replay；m04 Domain/Read-side表 |
| SessionRuntime、SessionEventStore、InMemory/JsonlSessionEventStore、SessionEventLogValidation、SessionDomainValidation | M04.b/c、IN/SESSION/persistence、subscriber/recovery；m04 Runtime/Domain表 |
| SessionPersistence、InMemory/JsonlSessionPersistence、SessionPersistenceBinding | M04.b、持久确认/并发owner、四场景；m04 Runtime表、run-9TCqEN/JEaTbp |
| AgentTranscriptProjections、SessionProjectionDriver/Registry/CheckpointCodec、SessionProjection、BuiltinSessionProjections | M01.c/M04.c.2、STATE/SESSION/projection、UNI-06/07；m04 projection/codec全范围 |
| checkpoint下Store/Binding/JsonFileStore/InMemoryStore | M04.c.2、持久迁移/版本水位；m04 checkpoint表、run-jqHDrB；不冒充Transcript迁移 |
| ProjectSessionStorage/Provider/DataPlane/WriteCoordinator、SessionList、SessionLiteReader | M04.b/c、SESSION/identity/持久owner；m04 storage/data-plane/catalog，跨进程边界明确 |
| SessionCatalogPort、ProjectSessionCatalog、NodeSessionCatalog | M04.c/UNI-06、catalog/query/recovery；m04 read-side范围 |
| ProjectSessionForkPort、NodeProjectSessionForkPort、ProjectSessionReplacementPort、NodeProjectSessionReplacementPort | SESSION-01–05、persistence/四场景、M04；m04 fork/replacement与run-CfNnUD/EmmFe5/SJUABv |
| SessionSearchPort、ProjectSessionSearchPort、ChatSearchArgs、searchChatHistory、formatChatHistorySearch、NodeSessionSearchPort | M04.c/UNI-06/types、recordKind等价；m04 read-side，格式化helper无业务写权 |
| SessionTranscriptReaderPort、ProjectSessionReadSideBundle、ProjectSessionTranscriptReader、resumeAgentSession | M01/M04恢复、SESSION/STATE/查询与ready；m04 read-side及behavior恢复补读 |
| SessionMetadataStore、SessionTitlePort/Generator、PromptSuggestionGenerator | M18.b/c、UNI-03/07/四场景；behavior会话与provider表；optional失败边明确 |
| FileArtifactCollector、FileArtifact、ToolResultArtifactStorage、artifacts/index | M18.a、SESSION文件恢复/projection；behavior artifact表；index无行为节点，不充作测试 |
| TurnSteerDelivery、SteerMailbox | X09/IN/UNI-03/05/07；behavior接收侧，A-STEER-001 |
| loopContext、CommitLedger、applyToolResultMessages、toolExecution | X01/07/08的A提交消费边；B内部Context/补偿与D工具执行另组，A只裁receipt/来源/unknown |
| AgentHandle、GatewayManualCompactionCoordinator、GatewayTurnEventCoordinator、AsyncTranscriptStorageAdapter | X03/11/14/15、SESSION、四场景、UNI-04/06；behavior/m04补读，外组内部不代验 |

原86外后补范围明确为application/续接/观测的**A边界补读**，不扩大2507统计：ProjectSessionFactory125–330、ProjectSessionRuntimeBundle214–245/374–444、ProjectRuntimeResourcesBundle282–437、ProjectRuntimeRegistry390–499/1338–1457、AgentFactoryProvider64–145、AgentRegistry69–103、SessionRouter130–170/327–339/486–558，createLocalGateway591–595/725–827/1007/1128–1146/1445–1489；完整分支判断见behavior的2026-10-19补读记录。均关联UNI-04、manifest/activation、X11/14/15、四场景。只读取与A装配/保存有关的方法，其他application业务未宣称全文件覆盖。

续接新增函数范围为SessionSubagentContinuationBundle48–81、GatewaySubagentRuntimeBundle36–106、SubagentSessionHost74–269、SubagentRuntimeComposition30–218、SubagentContinuationManager216–416/463–524/650–655、LocalGatewayLifecycleBundle44–86；每项行为和未运行故障已在behavior末表逐行记录，关联agent-composition、IN、UNI-04、X11/15。观测新增范围见上一表，模块通信本体仍E所有。

测试函数不计生产覆盖：原三份M04测试完整读表仍在m04-review；其他已运行测试只作为其实际断言的证据，不声明每个测试函数逐行审读，也不把未逐行读测试文件当产品源码漏审。

## 双方责任与证据限制

已读对端当前coverage/issues提供责任和相邻证据：B的工具投影receipt/原writer未知Promise/恢复排除记录、C的usage与真实请求统计边界、D的execution world/provider与Linux失败档案、E的transport/observation/Gateway/Handle。它们不是对A矩阵签字，也不改变各自open/partial状态。

| 对端 | A交付与对端职责 | 当前结论与可收口限制 |
| --- | --- | --- |
| B M05–08/M10/M11/M16 | A候选、receipt、partial保存与原operation查询；B Context应用/补偿/请求来源 | X01/03/07/08/09/11不满足；B新增真实链路不能自动覆盖A自定义failure前提。修后两端同entry/toolCallId/Context核对 |
| C M12/M13 | C attempt/usage settlement，A turn/session projection保存聚合 | A-USAGE-001不满足；X05原生usage含nativeCost与各provider两端完整账对照证据不足。费用估算与持久结算分开 |
| D M14/M15/执行世界 | D授权、实际effect/隔离与停止确认；A保存结果/文件恢复及输入来源 | 已有真实本机Bash并非隔离验收；Darwin 2 skips、旧Linux D FAIL/E r3三model PASS分别保留，同dirty-source隔离/取消缺证 |
| E M09/M17/M19–21 | A host/保存事实与原身份；E hook/transport/entity query/registry/delivery | X10/11/12/14/15不满足，X13及双A实体sink不足；A-DISPOSE conditional不换成E-11 confirmed，归同ownership边 |
| StaffDeck/SOP/浏览器/部署 | A只提供持久/恢复/完成端；外部应用与环境由各owner提供 | 现有SOP fixture失败、Python依赖/import阻塞及未运行浏览器记录保留；无当前完整跨应用部署验收，结论证据不足，不阻止只读审查处置 |

证据不足分两类：同dirty-source Linux/nsjail/真实provider/外部部署条件未满足；或当前接线/目标能力尚无联合行为证据（manifest全依赖校验、双实体sink、完整迁移/等待/远程组合）。后者已经读可定位实现，不归环境。补证须固定相同源码/装配与声明能力，给正常/失败/取消/恢复的owner事实和查询范围；不要求继续重复已有反例。

## 完成边界

本次所有A检查点、全局适用性、X、UNI、四场景、权威主题及专项验收项均已有四态处置和证据/限制/责任/复验条件；函数范围沿原台账和补读表可追溯。原问题及失败产物全部保留。文档的结构/链接/计数核对结果另记evidence，不运行产品回归来增加通过数。

审查可在实现不满足和证据不足的情况下完成；实现验收保持未通过。未来代码或契约变更使对应范围/判定失效时，按关联条款重审双方，不能继承本次“审查完成”为实现通过。旧goal工具仍paused且objective不可原地编辑；本次不以虚假complete更改该旧目标。
