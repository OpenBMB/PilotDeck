# 阶段3计划：恢复、交互、组合与扩展

> 2026-10-20 最新无人值守授权：按[持续推进规则](../autonomous-continuation.md)自主决断，阶段2收口后推进3，3收口后推进4。此规则覆盖下文旧暂停/仅计划/另行授权条款；阶段3实际进度以交付与验收为准，外部缺证只阻断相关依赖，不伪报通过。

2026-10-20 按用户下班前要求制定；状态：已启动首批P0-22及独立准备（2026-10-20阶段2限定收口后）。来源：[阶段0 P0-22–25及逐行附录](../phase-0-work-items.md)、[权威合同](../../architecture/module-entity-contract.zh.md)。阶段2仍在验收，SDK7 fork缺step闭合已有E修复、A冷恢复回归3/3及strict0交付，E原SDK7单案尚需最终结果；不提前标绿。

## 进入条件

协调先收阶段2结论与实际剩余项，按依赖决定可启动子项。P0-22需03/04/11、P0-25需10/11/12/22；P0-23需05/14/22及其实际30裁决；P0-24需12/17/22/23。阶段2的32辅助fork可复用为基线，不能替代22历史点/插件/world恢复。外部证据不足不自动阻断所有开发，但相关验收不得通过。

## 分工与交付

| 项 | 牵头与协作 | 交付及最小验收 |
|---|---|---|
| P0-22 版本迁移、插件状态与fork | A负责历史/持久恢复；B插件state与Loop消费；D文件/world；E公开能力与入口 | 相邻版本迁移、未来版本拒绝、失败保留原快照；原历史点fork获得新身份且对应插件/文件状态。逐层声明恢复程度；不复制lease、不重放副作用。至少覆盖当前/相邻/未来版本、迁移失败、中段历史点和不可恢复能力 |
| P0-23 等待身份与恢复 | E挂起交互/Gateway；A原持久事实；B Steer消费；D权限等待 | wait/request/代次唯一对应；accepted/delivered/consumed/ack分开。消费后ack失败、重复同答/冲突答、取消/迟答、重启恢复分别证明零重复效果；不支持恢复明确能力拒绝，不复活旧Promise |
| P0-24 Agent父子组合 | A宿主/父子资源集成；B原scope/subagent/continuation；C预算usage；D执行资源；E装配/SDK/远端传输 | 父子身份独立、borrowed资源不误释放；并发子项取消后实际drain；预算与usage不重复结算。one-shot、续接、workflow、远程分别按真实支持能力验证，不拿本地subagent替代远程 |
| P0-25 扩展生效、发现与展示 | E activation/discovery/renderer装配；B插件状态；A宿主替换；C模型能力；D执行资源 | installed/enabled/bound/effective分开，回执含实际generation、延期/restartRequired；失败旧绑定可用。空过滤、项目覆盖、相对路径、旧版本、renderer降级逐项证明；平台送达不当业务提交 |

## 推进顺序

1. **第一批：P0-22。** A/B并行交历史版本与插件state方案，D列文件/world恢复能力；E先对齐公开能力。先锁历史点/版本合同再改公共形状。
2. **第二批：P0-23与P0-25可独立部分。** 22对应子义交付后推进等待恢复与扩展生效；25不依赖等待的部分可并行。消费后ack失败及替换失败保留旧代是首批反例。
3. **第三批：P0-24。** 只在所依赖等待/恢复子义具备证据后做父子组合；C预算/usage独立核对可提前，但不能提前认证完整组合。
4. **收口：** 汇总22–25逐来源验收，跨组验证取消/重启/替换边；明确通过、失败、缺证，不自动进入阶段4。

## 退出门禁

每个原子项有来源→实际owner/代码→验证工件→限制映射；四场景（初始化失败、运行断连/取消、卸载、替换）适用格不得遗漏。必须失败或关键缺证则阶段部分完成。旧版本/真实远端/Linux等不可得时保留具体依赖，不用模拟代签。

## 执行约束

本次仅制定计划，未授权启动本阶段实现。阶段2继续执行；阶段3、4需后续明确启动授权。进入阶段时协调建立验收表并核原A–E实际get_goal：不存在未完目标才创建组内有界goal，不设token预算；旧未完目标不得假complete，工具限制如实记录。协调不建自身goal。

文件writer沿阶段2精确例外，领域牵头不等于可跨写。每组启动前从阶段0逐行附录抽取对应来源、登记准确生产/测试文件及Port交接；新增adapter目录仅一个writer。公共类型由E统一写，现有A/B/C/D领域类型仍原owner，跨域先锁签名。不新增第二业务store/registry/retry/history。

每项先复现原缺口或确认缺能力，再实现最小闭环、运行适用定向验证、交另一端共同复验。新增catch沿既有日志约定，保留原异常/fallback/取消语义。stub、真实本地传输、provider、Linux隔离、重启、旧发行兼容分开记录；不重复无变化green，不凭目录或测试数量认定阶段完成。

只用已有已授权环境；不购买资源、安装部署、自动提交推送或写共享dist，不追加已耗尽provider额度。环境缺证只阻断适用子项，继续独立工作。历史失败及阶段1/2未认证边界保留，不能以启动下一阶段豁免。阶段5不在本计划授权范围。

## 当前执行裁决与首批写权

阶段2结论见[限定收口](../phase-2/closeout.md)，覆盖上方历史待SDK7/另行批准/不进入阶段4表述。A–E组表和acceptance.md为本阶段执行入口；首批22开始，23/25依22相关子义后推进，24组合待22/23。当前/相邻/未来schema的本地fixture不能认证冻结旧发行。

整文件writer继承阶段1/2精确例外：A宿主/Transcript/SessionPersistence/CommitReceipt及NodeProjectSessionForkPort；B LoopPluginRuntime与插件state消费/RuntimeObservation；C Router/Stats/模型adapter；D NsjailProvider/SessionExecutionForks及文件world能力；E web forkSession、Gateway/SDK、公共装配及TraceStore/EntityTracking。不得因牵头跨写；公共协议形状由E先公布兼容签名、领域类型原owner维护。新增测试各组独占前缀。每组先登记其实际修改文件路径与原附录锚点；已有清晰独占缺陷可直接实现，跨域签名先交协调裁决。

## 首批22版本与恢复合同裁决

Transcript外层schemaVersion当前1；未版本只能作为已识别原legacy形状在内存兼容读，不把任意缺version对象宣称正式v0发行。显式非法/未来版本给error诊断并阻止restore/append/fork消费不完整前缀，不静默丢未知行继续成功。读取零写；本批优先内存迁移，若必须writer磁盘升级，由A原锁内全量校验、保留原bytes再原子发布，失败不改原文件，不能混作尾修。A独占TranscriptReader.ts、新Transcript格式codec及JsonlSessionPersistence.ts/相关原A类型；无wire版本升级。原plugin state版本与Transcript外层版本独立。

批准E唯一写src/agent/loop/plugins/protocol.ts可选LoopPlugin.state：{ readonly version:number; migrate?:(state:Readonly<{version:number;value:JsonValue}>)=>{version:number;value:JsonValue} }，同步纯数据迁移合同。B唯一写LoopPluginRuntime.ts/必要AgentLoop消费：声明版本为正安全整数，输入与返回必须原JSON可序列化形状；相同版本原副本、仅相邻旧版本可用migrate且返回恰目标版本，未来/非相邻/缺迁移拒绝。create前验证，不改原restored；无state声明保留旧插件自行校验行为，明确不认证框架迁移。初始化失败snapshot返回原restored副本，成功后也不得无解释丢弃未激活插件状态；失败/取消不以空或部分新state覆盖原值。迁移异常保持原错误，catch按既有日志约定。A按真实确认entryId/sequence及session绑定原state副本，历史点选<=cut的真实快照，找不到明确unavailable，不能latest代替或造state历史。

D所提current-storage fork边界批准，先保留原transaction签名；D独占原Provider.ts可选getForkCapabilities(): {storage:'current';historicalFiles:false;executionState:false;copiedScopes:readonly ('workspace'|'home'|'spill'|'artifact')[]}及Nsjail真实声明。这是当前实现能力描述，不宣布未来所有provider只能false。Host消费必须从源handle的原provider/既有owner绑定获取，不能用替换后current provider；缺方法为unknown。若需要跨文件Host透传先给准确原owner路径，不新增registry。E wire映射字段先对齐A现有fork结果，不另造第二并行恢复DTO。当前storage copied不等于历史files/world restored，未知不变true。D先验证当前bytes复制/新身份/源不变；A/E历史点相应层必须明确不可恢复或不完整，不伪造进程/lease或重放效果。

### Transcript版本裁决纠正（以本节为准）

A复读并由协调实读确认：schemaVersion:1仅model_invocation_settled业务事件字段，AgentTranscriptEntryBase没有外层版本。撤回上一节“Transcript外层schemaVersion当前1”的错误前提；禁止解释或改写业务schemaVersion。批准A独立磁盘标记transcriptFormatVersion:1，新append编码添加、decode剥离后返回原logical entry；缺标记为内部legacy格式0，只对已识别历史形状兼容，不称冻结v0发行已验。未知/非法格式按上节拒绝语义处理，业务事件schema另按原合同。

批准A原SessionPersistence可选upgradeFormat():Promise<{status:'unchanged'|'upgraded';fromVersion:0|1;toVersion:1;backupPath?:string}>；仅显式调用、原writer锁及原write tail内排空/串行化，全量验证与备份原bytes成功后原子发布，失败不覆盖原件。query/load不触发升级。混合legacy/current可读输入应明确归fromVersion0并整体规范化；非法/未来行禁止升级与append，不能跳行。保留旧reader/旧发行兼容未验边界，新增格式标记本身不等于历史版本迁移能力全面通过。A独占Reader/codec/JsonlPersistence/SessionPersistence及专项，E仅消费公开恢复程度，不写上述领域文件。

### D源能力查询签名细化

批准D唯一写SessionExecutionProvider.ts、nsjail/NsjailProvider.ts、SessionExecutionProviderHost.ts及必要SessionExecutionTracking.ts透传：getForkCapabilities?(source?: TrustedSessionBinding): SessionExecutionForkCapabilities | undefined，同步只读。Nsjail可声明真实常量；Host无source或owners无该sandboxKey映射时返回undefined，不使用current.provider回退把未知源升级已知。原forkSession执行路径的既有fallback本批不因查询而改动；执行可用与源恢复能力已证明是不同结论。Tracking只透传原source不重建归属。换代旧source查旧owner、无owner/无方法unknown列最小断言，不新增registry或修改transaction。

E已交LoopPlugin.state公共声明由B消费；E sidecar返回缺pluginState不得清空原缓存，沿既有字段语义最小修复/取消失败反例。fork recovery报告沿A原ProjectSessionForkResult一个可选字段统一定义、E映射，不由E猜历史anchor；history/plugins锚点需真实证据，files current-copy与历史恢复分开，world不可恢复/未知如实。A先发布准确类型，未交前E不复制第二类型定义。

### 插件状态锚点公共形状

批准E在原plugins/protocol.ts导出只读数据类型：LoopPluginStateHistory={readonly version:1;readonly sessionId:string;readonly anchor:{readonly entryId:string;readonly sequence:number};readonly state:LoopPluginState}，供A原metadata.loopPluginStateHistory可选字段使用。名称不表示历史集合：本形状是一份锚定快照，不认证任意历史位置均可恢复。A只绑定同session已确认真实entry/sequence，深复制state；B解释各插件版本。无快照、锚点在cut之后或不匹配均明确unavailable，不用latest状态冒充历史点。若现有原历史事实可选出<=cut快照则复用，不为本字段另建store/registry。

E terminal仅传递原runtime确实给出的state及可证明的对应提交身份；terminal送达本身不是持久收据，缺state保留旧值但不得把旧state重新绑定到新anchor。A原writer确认锚点后才保存metadata；若metadata保存失败，报告state持久化缺口，不能重放turn或伪报保存。恢复由A解析验证原session/anchor，再经E既有pluginState入口注入B。明确空state={}与字段缺失不同；失败/取消snapshot沿B保留原state语义，但旧state不能被宣称是新历史点的成功快照。A/E先交准确writer/terminal调用位置并验证因果顺序，再闭合接线。

### A插件历史保存与E交接writer补充

批准A新增src/session/plugins/LoopPluginStateHistory.ts及A原Transcript事件类型/SessionRuntime writer必要扩展，沿既有commitTranscript+recordSessionEvent保存上述version1形状，不另建历史store。原Transcript保存事件是历史恢复权威；metadata.loopPluginStateHistory如保留仅兼容/最新投影，不能独立成为另一份权威或用于覆盖原历史查询。A纯reader须同时校验同session、anchor entryId/sequence真实确认、anchor<=cut且状态保存entry自身<=cut，晚保存不回填早历史点。先前只检查anchor<=cut的规则由此补全。事件重复提交沿原operation/receipt去重，不另造retry账。

A拥有候选验证/原提交及恢复reader；E仅在其既有sidecar/公开装配文件转发候选state与真实提交身份并消费A返回，不写A writer。若候选必须经A-owned AgentSession/TurnRunner等宿主位置调用，仍由A改该调用点；E交准确输入输出，不能因“terminal接线”跨写。保存事件本身位于anchor后，选定历史点未包含保存事件就unavailable，这是诚实边界，不将保存entry的sequence改成anchor或偷偷把cut向后移动。缺state/失败保留旧值规则继续生效。版本/历史格式已绿4/4只按A局部结果记录，待失败/锁及此双端门禁后再验收22。

## P0-23 generic dialog最小等待合同

批准E按E.md提案在原types/Bus/Channel/Journal/InProcessGateway/ProjectSessionRuntimeBundle/Registry与SDK types/client/manual-renderer写集内实现可选wait及confirmation，不跨A/B/D。wait沿原requestId，owner为gateway-user-dialog-channel，scope含真实sessionId及可信projectKey，generation为原channel实例固定uuid；reason/inputKind按原请求真实含义，未声明期限不自动到期。operationId可用原toolCallId作为明确工具调用身份，不能声称它等于host operationId；非工具请求无原operation身份时该字段须可选并保留unknown，不能生成或猜值。现存可信host operation可另按原字段传递，不覆盖原toolCallId。恢复process-local/next-turn-context仅指实际能力，不复活Promise。

response可选wait校验完整提供字段；旧无wait请求沿原兼容能力处理，不认证generation匹配。confirmation沿原owner一次生成并复用id，waitId/operationId/generation与真实request一致；level process-local或durable-context，accepted true、handoff confirmed|unavailable、consumption unavailable。handoff confirmed仅原Channel resolve已成功交付，不代表工具消费或持久业务完成；hosted接受不伪造handoff。durable-context只能来自A原真实receipt，同答确认沿原事实，不能把任意uuid称receiptId。

原bySession条目保settled result/confirmation用于同答原确认、冲突拒绝；在重复返回前仍执行原scope/授权/适用lease校验，不能因settled绕过访问边界。比较经验证输入的结构化内容，不比较文本渲染或对象引用；首次接收复制防后续突变。取消/拒绝后的答复不能转为accepted；同一已确认取消若有可返回原确认，可幂等返回但不重新消费。

批准终态保留上限每session256、5分钟，仅终态从settled时间起计，原map惰性清理无timer。不得淘汰pending或用此TTL给用户等待隐式期限；容量/时间淘汰后明确unknown、不返回新确认、不重建原活等待或触发业务重执行。Journal/Store保wait原字段，cold仅next-turn-context；旧peer/旧记录缺字段保持未知。此缓存不认证跨重启exactly-once。验证同答/冲突/旧代次/scope/取消竞争/容量TTL窗口及cold原receipt边界，复用已有live效果案不重复全套。

### A24缺Context精确策略

不新增contextInheritance:'stateless'共享豁免：当前无可验证无状态能力合同，声明不能证明对象无可变状态。有parent context时，createContext缺失/返回undefined/返回parent同对象均在子效果前拒绝，错误明确Subagent context isolation is unavailable；不得将parent标owned或dispose它。确实无parent context时沿原Null默认，不改变原明确无Context模式。正常factory必须给独立对象，其资源按原子owner释放。

A原phase1 main/child memory专项若main已装配Null适配Context但factory返回undefined，改为factory提供独立子Context，保留同child cell和原memory身份/排空断言；这是适配强化隔离合同，不能删除该用例或改成只期待拒绝取代原功能验证。同时查实际装配caller，若同形态生产路径存在由原E writer补独立factory，不用测试修复掩盖生产退化。无条件Null降级和整份service clone均不批准。

### P0-24 continuation start幂等合同

批准原SubagentStartPortRequest加可选requestId，由真实父工具调用稳定身份传入；不是prompt hash，不因内容相同合并两个独立调用。B唯一写原SubagentContinuationPort.ts/Manager及B原子执行协议必要字段与专项；src/tool/builtin/subagentContinuation.ts沿D工具writer，由D透传原context.currentToolCallId并保留可信父session/operation，B不因“必要时”自行接管。E若有wire消费者仅传数据身份，不传callbacks/signal。

去重范围为可信parent session及其原调用作用域+requestId；同键语义相等且输入已复制的请求返回同一原admission/child关联，不再次启动；同键不同有效payload拒绝。使用原Manager已有记录/生命周期，不新建独立registry或无限历史账。并发同键须在首次await前确定归属；未取得admission的失败不得缓存成成功；已可能启动但确认失败保持unknown并查询原child，不盲目重启。无requestId仍保留独立启动。比较显式有效数据字段，不比较回调/signal对象，不用JSON键顺序差异制造冲突。

只承诺原Manager记录可查询的进程内幂等，重启无持久原关联时明确未认证，不以新UUID假称原执行。最小同键并发/重答一次start、异payload拒绝、不同父或不同键独立、原失败/取消边界验证；不重复D并发drain。typed子结果先由A/E核原child历史/事件引用可用性及必要新字段再裁决，不把notifySettlement文本当持久子终态或重写子历史。

### P0-24续接结果引用事实边界

E只读发现Manager terminalFor以session snapshot idle推completed，notifySettlement仅文本，当前activation未保留原admission turnId。下一修复限定原记录保存实际admission身份（childSessionId/itemId/turnId按原真实返回），不是新history；A原Host.inspect/持久reader读取同child同turn已确认turn_result，才可形成{childSessionId,turnId,entryId,sequence}引用。缺身份、未保存或结果不可确认保持unavailable/unknown，不凭idle制造confirmed或把等待当成功。completed/failed/aborted沿原turn_result分类，引用不替代业务receipt。

A唯一写SubagentSessionHost及其原reader/类型，先公布准确inspect返回形状与错误/缺失语义；B唯一写Manager/Port原activation身份、消费和通知引用，不写A Host。E只映射既有公开能力，缺能力明确不可用，不从WebMessages推原terminal。父通知可携原typed引用，但不复制或改写子历史、不中途再执行child；查询只读且重复无效果。原snapshot可用于调度空闲判断，不能用于持久完成确认。最小idle但无terminal、真实terminal匹配、其他turn不得错配、重复查询/通知无重执行，合并B启动幂等现有输入避免另铺全集。

### 24原接口定位纠正与最终引用合同

A实读确认原Host.inspect已有parent授权的真实child JSONL查询，故撤回新增Host查询API的必要性：保持A Host不改，B消费原inspect。B保留最后成功admission真实itemId/turnId，在原child drain/dispose后按确切child+turn匹配唯一turn_result，核外层及result内身份一致；无/冲突/缺entryId或sequence无效保持unknown，不从其他turn取结果。runtimeCommit可选，不造receipt。typed引用{childSessionId,turnId,entryId,sequence}可放原parent.followup第二参metadata.subagentResultReference，由原agent_turn_enqueued.submitOptions持久保存；不宣称accepted_input含自由metadata。B拥有Manager中的引用数据及其私有类型；若需公共协议导出由E原协议owner写，不新增公共query/Host接口来承载同一事实。

D实读定位SubagentStartPortRequest定义在src/tool/builtin/subagentContinuation.ts，纠正之前将声明归B的泛称：D独占该类型/execute增加可选requestId并透传原currentToolCallId；B独占原SubagentContinuationPort绑定和Manager消费。父身份使用绑定时已有可信parent session/原调用scope，若现有调用scope不足由B/D列精确字段后对齐，不能从payload覆盖父归属。双方在同一声明上不得并写。

### ME490 continuation每run轮数上限

B已定位one-shot消费definition.maxTurns而continuation初始/warm/cold未消费。批准B在原Manager启动与admit路径按真实definition.maxTurns及已有调用policy.maxTurns取更严值，语义仅本次child run，保持原合法值校验，不扣父turn step、不宣称累计树余额。warm保留原已接纳定义约束；冷恢复须由A原descriptor/config提供真实绑定定义及上限，不用当前同名替换定义猜旧授权。若原持久字段不足，A先给原descriptor最小可选保存/读取字段，B消费；旧记录缺证明明确限制未知或按原能力拒绝，不默认为有已认证上限。该跨域字段先对齐准确类型writer，禁止新增registry/预算账。最小初始/warm/冷三路径与较严调用policy断言；累计tokens/cost仍未认证。

deadline当前仅工具scheduler收紧相对timeout，不能据此宣称绝对deadline贯穿continuation；本轮先记录明确能力缺口和适用范围，不将缺字段自行换算成新预算余额。E显式output上限字段仍待来源合同，B原ModelState最终min消费点已定位。

### ME490 requestMaxOutputTokens最终签名与writer

锁定AgentRuntimeConfig可选readonly requestMaxOutputTokens?:number，仅表示可信宿主解析的显式每请求输出上限，须有效正安全整数；undefined表示未声明/旧peer未知，不代表无限授权。E原SessionAgentConfigBundle按现有优先级有效env > SDK settings.agent.maxOutputTokens > resolved agent.maxOutputTokens，再与organizationPolicy.settings.maxOutputTokens取min；org单独存在也产生上限，纯模型capacity不产生该字段。原混合maxOutputTokens兼容路径保持。E来源矩阵须核原解析语义，非法值沿原配置校验不静默提升。

纠正A/E称类型归A：阶段2README93明确AgentRuntimeConfig.ts整文件writer为B，本次保持B，A不得并写。B唯一写该类型、AgentLoopModelState构造Pick/currentMaxOutputTokens及AgentLoopRequestPreparation在requestRouted全部效果之后的最终prepared钳制，保证selected/fallback/retry实际发送请求不因插件扩值或移除maxTokens而绕过显式上限；原实际模型更低上限仍取min，无字段保持旧行为。不增加第二请求/重试/发送，也不使canonical/audit记录与真实发送参数失配。A仅原composition保留该新数据字段，选子模型不得丢失，不添加未有来源的subagentModel独立grant字段。E写CLI来源解析及其专项，B写请求专项，A只定向复签/必要透传专项。

该字段不承担累计token/cost或父树预留，亦不取代maxTurns/deadline门禁。不新增SDK/Gateway wire字段；若原sidecar配置序列化存在白名单遗漏，由其E writer沿既有配置通道最小透传并验证，不能仅in-process通过即称default stdio生效。

B消费接缝追加：批准AgentLoopRequestPreparation constructor第五可选number承载同一requestMaxOutputTokens，由B原createLoopComposition显式传入；旧new省略兼容，不增Builder接口。B在本表登记准确文件路径。E补核raw agent字段不混模型默认cap，SDK已走原settings合成，因此沿解析值传单number，不新增source provenance DTO。

### ME490冷续接定义轮数三态

批准原v2 descriptor可选readonly definitionMaxTurns?:number|null：正安全整数为创建时真实定义每run上限，显式null仅证明当时定义未配置此维度，undefined为旧历史不可证明。null不是无限树余额，也不解除已有调用policy/其他约束。A唯一写原TranscriptEntry.ts、SubagentDescriptor.ts snapshot/parse及必要Host原快照消费，B唯一写Manager创建/activation/admit；新start总是记录number或null，不能从模型工具payload指定该授权快照。

初始/warm采用绑定定义快照与调用policy更严格值；cold只用持久descriptor三态，不用当前同名定义补旧上限。旧缺字段在cold继续执行前明确能力拒绝，保留原历史查询/只读能力；不能将未知当无限或以调用者任意maxTurns证明旧授权。非法number沿原descriptor拒绝，新字段严格parser由A同步。旧reader可能严格拒新字段，明确记录本地schema演进兼容限制，不称冻结旧minor认证；不自动批量迁移旧descriptor或新增版本历史。

### ME490绝对deadline顶层合同及writer纠正

批准沿已有AgentExecutionContext原字符串增加工具Context及fork/launchBackground/continuation内部请求可选operationDeadline?:string，来源只为可信input.execution.identity.operationDeadline，缺失字段省略，不从相对timeout反造绝对身份、不塞进HookExecutionIdentity。原父deadline与本次显式timeout形成更早执行期限，等待/排队/模型切换不得重算延长；沿原deadline解析与错误分类处理非法值，不能当无期限忽略。过期在子新效果前拒绝；已启动沿原取消及drain路径，deadline不是立即释放资源许可。绑定createForkApi如现有请求缺真实来源，应由其原owner绑定同一值，子请求不得用更晚值扩大。

实读阶段1README65：src/agent/tools/ToolContextBuilder.ts明确B-owned，纠正D拟写清单，B唯一加该源字段透传。D只写原工具Context/ForkApi类型所在实际types.ts及agent.ts/subagentContinuation.ts工具调用和D专项，编辑前登记实际路径；B写OneShot/Manager/Port执行消费，E写原sidecar可信恢复/白名单。不得跨写Builder或在多个writer间并改类型；各端先交准确字段落盘再消费。此为本地内部可选数据，不新SDK/Gateway能力或累计预算账。

### deadline执行端与冷恢复补充

沿同名operationDeadline?:string批准B原ToolContextBuilder、executionDeadline适配、OneShotSubagentPort、Continuation Port/Manager执行消费；OneShot原SubagentRunRequest声明若在B原SubagentProvider.ts由B写，A不接管。A唯一原descriptor snapshot/parse增加operationDeadline?:string及必要Host恢复到child execution.identity，原SubagentSessionHost等A文件仍A；准确声明物理路径先双方确认，不按“one-shot”名词泛分writer。

continuation有效期限取原已接纳child约束、本次可信父deadline、本次明确timeout到期点最早，已有原期限不可在followup/cold时延长。有效期限需保存原descriptor给cold，复用既有持久owner/操作，不另造timer registry；新增timer只归原activation生命周期并在结束/失败时清理，过期取消后await原handle drain。初始已过期在provider/create效果前拒绝，排队后再次核期限。没有deadline的旧记录沿原无期限行为，不代表累计预算保证；非法存在值拒绝而非当缺失。

注意followup进一步收紧后若原descriptor无法更新，应向A给准确原持久更新接口/原事实位置，不只更新内存却宣称cold保留新期限；没有证明的持久化结果保持明确缺证。只有请求中实际存在的timeout才形成该次约束，不能把每次恢复重新起算的默认值冒充原期限。保留原取消错误分类/unknown与完成屏障。

### deadline warm/cold事实来源与最终写权

批准B从原validated同child历史的descriptor.operationDeadline与agent_turn_enqueued.submitOptions.execution.operationDeadline取最早有效绝对时间恢复，descriptor仅证明start约束，不重写它。warm收紧必须先由原入队事实持久成功才认证cold可恢复；拒绝/未持久入队不宣称跨cold已收紧。恢复不得采纳其他child/无效记录，非法存在值拒绝，缺省保持旧无期限能力。A复签原类型及持久reader，B给一次warm收紧→冷恢复不放宽最小案。

最终写权：B独占SubagentProvider.ts原SubagentRunRequest声明、内部SubagentDeadline.ts纯校验/min/冻结timeout/可清理长timer helper及B-phase3-subagent-deadline.spec.ts；A独占SubAgentSession.ts、TranscriptEntry.ts、SubagentDescriptor.ts，Session只透传真实deadline，不复制父run/op/idempotency身份。Host若原materialize无需变化不新增接口。D已交Context/ForkApi及工具start/followup可选operationDeadline、timeoutMs，timeout仅来自原context已有配置，B直接消费；缺省continuation不加默认。helper不持有独立store/registry，timer仍归原activation，失败与终态均清理。等待和排队必须重检，到期运行实例按原dispose/drain结束，不能以timer触发代替排空证据。
