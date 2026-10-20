# B 组覆盖登记

## 符合性审查口径与范围（2026-10-19）

本节依 [README 新目标](README.md#当前审查目标与完成标准2026-10-19-修订)，替代历史“实现全部通过才可完成审查”的结束条件。以下四态描述**当前实现符合性**，不是 issue 关闭状态：“满足”只对该行明确的规则和范围成立；“不满足”有源码或保留反例；“证据不足”说明欠缺的行为/环境/版本证据；“不适用”说明本组未承担的内部实现责任。跨组代码未读不算环境限制，调用边仍在 X 表处置。多条件合取中已有反例则为不满足，不能以其他条件缺证稀释；局部正向不外推整体。

基线为指定 dirty worktree、HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`；源码范围以下方原逐函数/行表及本节补读为准，审查者 B，日期 2026-10-16 至 2026-10-19。本节各位置均相对仓库根；没有修改生产/测试/公共协议，也没有运行新的业务探针。阅读结论与实现侧原 13 行 partial、X03 partial、X08 blocked、五 P1/一 P2 open 分开保存。

### 权威来源与证据索引

| 简记 | 唯一来源/精确范围 | 本表用途 |
| --- | --- | --- |
| R | [Runtime 合同](../../agent-runtime-contract.zh.md) §2–5（19–183），§7及适用边界（203–232） | owner、Context/Request、身份、收据及完成边界 |
| L | [生命周期 unit](../../lifecycle-units.zh.md) §1–5（77–198）及宿主完成边界13–75 | 阶段、排序、effect/控制、取消和观测；不混用宿主与Loop完成 |
| P | [Loop 插件协议](../../agent-loop-plugins.zh.md) §默认行为、安装、阶段（9–86），兼容补充102以后 | API v2、实际加载、minimal/legacy、状态与生命周期 |
| I | [内部维护卡](../../agent-runtime-internals.zh.md) M05 104–120、M06 123–139、M07 142–158、M08 161–177、M10 199–216、M11 219–236、M16 313–330 | 原始 a/b/c 及 .1/.2 身份，不另设替代检查点 |
| X | [迁移交接表](../../agent-runtime-migration.zh.md) §4.2/4.2.1（132–175） | X01–X15，两端确认与失败责任 |
| E | [唯一权威索引](../../module-entity-contract.zh.md#条款主题与唯一权威入口)；UNI118–149、manifest157–176、方法178–195、四场景197–211、查询262–273、持久326–333、请求335–339、验收543–570、内部584–598、跨边600–619、类型621–631、生效633–650 | 目标与现行wire分别判定；后文维护卡不重复定义规则 |
| S | [扩展/输入/状态/会话/展示/资源](../../extension-session-contract.zh.md) §2–7（24–134） | EXT/IN/STATE/SESSION/UI/RESOURCE原案例身份 |
| W | [通信 SOP](../../../pilotdeck-module-communication-sop.zh.md) 条1–7与 [v2 schema](../../../pilotdeck-module-protocol-v2.schema.json)；[开发 SOP](../../../agent-loop-development-sop.zh.md) §1/4/8/12/13 | 既有Module语义；新增目标不是现有必需字段 |
| D0 | [本轮命令和分类](evidence.md#本轮阅读与命令) | 原123/108聚焦测试及stdio/TCP 2项，deterministic/fixture，不相加、不冒充provider |
| E02 | [X02完整Loop](evidence.md#x02-完整-loop-effect-故障与重放门禁2026-10-18)、[重入三态](evidence.md#b-m07-001-同实例生命周期三态复跑2026-10-18) | effect/短路、原收据恢复、公开runtime重入反例 |
| E03 | [summary保存后apply](evidence.md#x03-真实-summary-保存后-apply-异常与原收据恢复2026-10-18)、[迟到auto](evidence.md#x03-真实-manual-summary-取消迟到完成与同-handle-复用2026-10-18)、[commit pending取消](evidence.md#x03-取消后-pending-删除与迟到响应查询2026-10-18) | 真实summary、故障注入、保存/投影/取消分别核对 |
| E04 | [prepared复制](evidence.md#x04-复制-prepared-的-stream-与账单消费者边2026-10-18)、[默认物化](evidence.md#b-x04-001-默认-sidecar-物化绑定观察复跑2026-10-18) | 复制绑定与来源/generation，C内部问题保留原ID |
| E08 | [真实取消配对](evidence.md#x08-默认-scheduler-取消竞争的-contexttrace-分歧2026-10-18)、[success投影unknown](evidence.md#成功工具投影保存后确认未知与原收据冷查2026-10-19)、[同ID冲突](evidence.md#默认-scheduler-结果边的同-id-冲突三态2026-10-19) | 真实副作用/domain与模型消息、补偿、Host/Gateway分离 |
| E09 | [Steer三态](evidence.md#x09-保存后取消的-pendingcontext-与-mailbox-直接观测2026-10-18)、[replacement](evidence.md#x09-steer-保存后-sidecar-replacement-的-contextmailbox-交叉复验2026-10-18) | item/receipt/Context/ack/清理；含无取消正对照 |
| EP | [磁盘启动](evidence.md#实际-gatewaydefault-stdio-磁盘插件启动五态2026-10-18)、[升级失败](evidence.md#插件升级拒绝旧状态后的缓存替换2026-10-18)、[真实状态续传](evidence.md#真实-provider-插件状态续传与冷重开2026-10-19) | 真实factory/消费者、API/version，目标manifest/状态恢复缺口 |
| EQ | [同sink双进程](evidence.md#uni-同-sink-双进程与独立查询2026-10-18)、[原路径公开恢复](evidence.md#成功工具投影确认未知后的原路径公开恢复2026-10-19) | 共享追踪与持久读端、原unknown保留 |
| ENV | [环境及相邻对照](evidence.md#当前环境与阶段性交接矩阵始于2026-10-17续审更新)、[D原始Linux](evidence.md#d-当前基线-linux-原产物复核2026-10-18)、[实际CLI协议](evidence.md#实际默认-cli-的-module-与-acp-入口边界2026-10-18) | Darwin/远端cgroup/归档版本边界、ACP未接入 |

### 63 单元与 126 检查点的分工处置

| 原模块身份 | a/b/c单元数及.1/.2检查点数 | B适用性与交接 |
| --- | --- | --- |
| M05、M06、M07、M08、M10、M11、M16 | 7×3=21单元；42检查点 | B内部逐条判定见下表；不把13个历史代码范围行误算成13个模块 |
| M01、M02、M03、M04、M18 | 5×3=15单元；30检查点 | 不适用（B内部）；A负责，[A检查点](../A/checkpoint-acceptance.md)；B在X01/03/07/08/09/11/14保留消费边 |
| M12、M13 | 2×3=6单元；12检查点 | 不适用（B内部）；C负责，[C覆盖](../C/coverage.md)；B的M11→M12及usage调用边仍适用 |
| M14、M15 | 2×3=6单元；12检查点 | 不适用（B内部）；D负责，[D覆盖](../D/coverage.md)和[原八项](../D/original-eight-matrix.md)；B结果/权限/unknown消费仍适用 |
| M09、M17、M19、M20、M21 | 5×3=15单元；30检查点 | 不适用（B内部）；E负责，[E覆盖](../E/coverage.md)；B hook/传输/观测/终态消费者仍适用 |
| 合计 | 63单元；126检查点 | B21/42，其余42/84明确归原组；未据此声明其他组审查完成或符合 |

下表每行引用I对应同名检查点的完整原文，前置/写入/后置/异常统一继承R/L、[机制字段表](mechanism-reuse.md)及下方逐函数行表。结论限定该检查点；同父单元另一行不满足时不能宣布父单元符合。源码行已读与行为不足分开，非以文件名推断。

### B 内部 42 检查点符合性矩阵

| 条款（I原ID）/来源 | 实际模块、实体、类/函数及行覆盖 | 证据与四态结论 | 差距/限制、双方责任与修后复验 |
| --- | --- | --- | --- |
| M05.a.1 / R§3身份2/4 | `ContextStore.ts:53-73` constructor；`AgentLoop.ts:440-453` createRunContext；entry/position→运行messageId | D0、EQ；满足（当前实例映射及缺映射标记） | A提供entry位置；B生成contextId，不承诺跨重启原ID稳定；来源变更需重审两端 |
| M05.a.2 / R§3身份2/3 | `ContextStore.ts:99-135` apply的sources/useCounts/version/new ID | D0；满足（重复出现分ID、显式单源保留、合并新建） | 输入来源合法性由validateSources；C请求变换错误不反证该局部算法 |
| M05.b.1 / R§3规则1/保存 | `ContextStore.ts:80-98` reserve/validate；`loopContext.ts:76-121,130-178` 保存前validate/reserve | D0、E02/E03；满足（revision冲突/预留的本地入口） | A保存返回后B转移/释放；不保证跨进程writer互斥，归A-PERSIST-001/X12 |
| M05.b.2 / R§3保存投影 | `ContextStore.ts:99-145` apply；`loopContext.ts:16-72` append/remember/recover/assert | D0、E08/EQ；满足（原子apply、receipt绑定、unknown阻断和仅投影恢复端口） | 原Loop未自动调用恢复、冷replay排除incomplete属组合差距，不能把本地入口满足推导X08整体满足；A/B/D按原receipt复验 |
| M05.c.1 / R§3规则5 | `ContextStore.ts:39-45,53-78,99-135` clone/freeze/getters | D0；满足（嵌套content/metadata隔离） | 仅JSON/canonical状态范围；新增消息类型须重验深隔离 |
| M05.c.2 / R§3来源/事实 | `ContextStore.ts:76-78,129-145` snapshot/messages/receipts及mutation副本 | D0、EQ；满足（只读导出） | E持久追踪完整性另判UNI-02/06，receipt副本不等于持久确认 |
| M06.a.1 / L§2 | `AgentLoop.ts:208-437` runOrdered；`RunContext.ts:1-23`；`createLoopComposition.ts:23-86` | D0/E02；满足（阶段由唯一Loop触发、M07不另执行模型） | provider/tool内部执行分别C/D；阶段新增需同步类型及运行时 |
| M06.a.2 / L§2/3 | `AgentLoop.ts:230-437` stop/retry分支；`LoopPluginRuntime.ts:107-165` dispatch | D0/E02；满足（已检查阶段内短路，不执行后续unit） | 已发生保存不回滚；不等于迟到create资源已排空 |
| M06.b.1 / L§4 | `LoopPluginRuntime.ts:107-225` internal/plugin decisions；`AgentLoop.ts:224-437` continuation | D0；满足（internal Steer与插件恢复原因分开） | 运行额度非模型provider attempt，后者C负责 |
| M06.b.2 / R owner / L§4 | `createLoopComposition.ts:23-86` iteration；`LoopPluginRuntime.ts:165-225` retries；`AgentLoop.ts:224-437` | D0；满足（Loop额度与provider retry职责分开） | 真实provider计费/全部attempt不在此行通过范围，见X05/C |
| M06.c.1 / R§5 / L完成边界 | `RunFinalization.ts:1-79` createRunResult/completeRunStop/completeAborted；`TurnFinalizer.ts:24-48` result构造 | D0、E08；满足（只返回Loop候选，不保存宿主最终结果） | A/M03仍可能将transport unknown归普通error，X11/12不满足另记，不改本行主语 |
| M06.c.2 / R§3配对 / L§4 | `TurnFinalizer.ts:59-86` complete→commitInterrupted；`AgentLoop.ts:173-190` finally close-pairs | E08；不满足 | B-X08-001：取消后重复错误投影/缺结果，A/D/B复验单call/receipt、保存后apply及宿主终态；capture失败隔离局部成立 |
| M07.a.1 / I descriptor版本/依赖/排序、L§1/2及P阶段 | `assembly.ts:1-36`、`loader.ts:1-49`、`plugins/ordering.ts:1-6`→`agent/lifecycle/ordering.ts:1-22`；runtime initialize49-105 | D0/EP；满足（当前descriptor校验、稳定拓扑、循环在ready前拒绝，P声明缺失可选排序目标忽略） | 当前before/after不是required依赖声明；目标manifest创建前必需依赖检查另判不满足，不混改本检查点；失败反向释放由M07.a.2判定 |
| M07.a.2 / L§4 / E生命周期 | `LoopPluginRuntime.ts:49-105,330-389` initialize/finish/snapshot/dispose/abortable/bounded | E02/EP；不满足 | B-M07-001同runtime重入/迟到create跨signal；局部逆序清理不代表无返回实例资源；B声明一次性admission或generation隔离，D外层清理核对 |
| M07.b.1 / L§3 | runtime `executePlugin:197-225`、`snapshot/freeze:362-371`；`protocol.ts:20-40` | D0/E02；满足（输入克隆冻结、移除host/execution） | prepared对象克隆丢绑定是M11/M12交接不符合，不以此授权透传宿主对象 |
| M07.b.2 / I候选收集、L§3/4 | `LoopPluginRuntime.ts:197-225` handler/yield收集；`builtin/policyPlugin.ts:1-88` | D0/E02；证据不足（迟到handler跨generation的完整约束） | 当前run候选收集/取消后忽略有正向；E02的旧create跨signal反例归M07.a.2，不代替handler重入证据。B须显式拒重入或证明旧handler不向新generation派发 |
| M07.c.1 / L§3 / P阶段 | runtime `applyEffect:227-329`；`protocol.ts:42-68` EffectFor/StageAction | D0/E02；满足（类型和运行时双重阶段校验） | toolResults转换保持ID/数量/顺序；未消费的原额外result在M16另判，不混为插件合法转换 |
| M07.c.2 / R§2/3 | runtime `applyEffect/executeInternal:107-329`→loopContext；`createLoopComposition.ts:48-85`服务注入 | E02/E03；满足（effect交原owner、未知阻断、不直接writer/provider） | 压缩取消后durable bracket不闭合归M08组合；修复后按同operation/receipt/revision复验 |
| M08.a.1 / I/R§3 / X03 | `builtin/compactionPolicy.ts:10-167` beforeRequest/requestRouted/modelError；`loopContext.ts:99-121` | E03；证据不足 | 输入revision与预留已读；manual/auto同revision全部并发交错没有完整共同证据，B/M08、A/controller确认冲突/原boundary，不再重复已知迟到反例 |
| M08.a.2 / I/L取消 | `compactionPolicy.ts:10-167`→context.tryAutoCompact；`durableContextRuntime.ts:67-115`调用边 | E03；不满足 | B-X03-001取消后summary迟到丢弃但pending bracket无终态；A/C计算端与B关闭责任按原compactionId复验 |
| M08.b.1 / R保存投影 | `compactionSupport.ts:14-81` persistCompactSnapshot/mark及summary flags；policy候选 | E03；满足（候选与宿主持久命令分开） | 真实summary经M12，不直接改Context；内容质量不在契约本行 |
| M08.b.2 / R来源规则3 | `loopContext.ts:99-121` conservative all-input sources；`compactionSupport.ts:14-81`替换内容/metadata | E03；满足（新身份、自包含候选、保守来源） | 不支持精确逐token摘要来源；A写入版本/重放独立负责 |
| M08.c.1 / R保存/取消 | `loopContext.ts:99-121` validate/reserve/save/requireConfirmed；`compactionSupport.ts:14-60,104-113` | E03；满足（B桥接先保存、unknown不apply、finally释放） | manual unknown被上层记failed沿A-COMPACT-001，不能宣布整体unknown符合 |
| M08.c.2 / R保存后投影失败 | `loopContext.ts:60-68,99-121` failedProjections/recover；runtime compact分支227-329 | E03；满足（保留原receipt、恢复仅apply） | 自动重启/高层旧turn交付证据不满足整体恢复；A/B/D复验原receipt且save0、不创建第二summary |
| M10.a.1 / S IN / I | `SteerMailbox.ts:1-126,158-200` start/enqueue/cancel/drain/claim/serialize | D0/E09；满足（当前turn FIFO/重复item校验与durable-first串行） | mailbox不是Session follow-up队列；跨进程恢复单独判S IN |
| M10.a.2 / S IN / L§4 | `SteerMailbox.ts:127-156` close/finish；delivery73-77；`TurnRunner.ts:572-622`调用边 | E09；不满足 | B-X09-001已消费durable item仍claimed导致非法discard；B/A按保存前后cancel、关闭、replacement核对单未应用或applied |
| M10.b.1 / R收据 / W6 | `TurnSteerDelivery.ts:32-48` commits/inputs/item；`HostSteerCommit.ts:7-58` | D0/E09；满足（原item+payload绑定、冲突拒绝、原Promise去重） | 限当前owner缓存，不宣称跨进程exactly-once；收据恢复由A负责 |
| M10.b.2 / L commit-boundary / W6 | delivery32-48、`loopContext.ts:76-97` commitLoopSteer；server486-514取消调用边 | E09；不满足 | 保存已发生但receipt等待被取消删除，未完成投影/确认且cleanup冲突；B-X09-001、A-STEER-001分别保留，D pending生命周期共同复验 |
| M10.c.1 / R保存→apply / W6 | `SteerLifecycle.ts:3-32`、`applySteerMessages.ts:6-20`、runtime executeInternal；delivery58-62 | E09；不满足（完整保存/应用/确认链） | 正对照receipt/revision一次成立；cancel/replacement未apply，domain消费与内存不一致；B/A/D修后按同item/receipt验证 |
| M10.c.2 / I / L§3/4 | `TurnSteerDelivery.ts:58-62` onSteerApplied先ack后project；`HostSteerCommit.ts:20-58`授权 | D0/E09；不满足 | A-STEER-001 project抛错后ack已移除，重试可漏project；授权后置局部成立不能覆盖ack顺序；B/A负责同步失败原子性 |
| M11.a.1 / R Request | `AgentLoopRequestBuilder.ts:32-80` createContextPrepareInput；preparation49-52/71-79读取snapshot | D0/E04；满足（当前确定revision及副本输入） | 不等于canonical来源逐输出精确；C实际发送另核对 |
| M11.a.2 / R§2/3 | builder32-127 createModelRequest；`modelRequestAssembly.ts:10-92`；`DefaultRequestPolicy.ts:1-76` | D0；满足（只构建候选、不反写Context） | request级插件effect可变更请求；需标来源缺口，见下一行 |
| M11.b.1 / P/R Request | builder80-127/176-236；assembly10-92系统/工具/media候选 | D0/EP；满足（B装配职责及只读边界） | provider媒体支持/实际编码不在B内部认证；官方provider/SDK证据不足见协议表 |
| M11.b.2 / E request-reconstruction | `AgentLoopRequestPreparation.ts:71-79` canonical sources/provenance；`modelRequestAssembly.ts:10-92` | E04、C来源反例；不满足 | opaque替换/注入/删除/重排不能据全Context refs宣称可重建；B/M11映射、C/M12实际请求、E query完整性共同复验；不重复新开C问题 |
| M11.c.1 / R固定canonical | preparation25-80；`snapshotCanonicalModelRequest`调用；builder候选克隆 | D0；满足（canonical内容独立快照，不覆盖前次） | 只判冻结输入，不包含prepared capability对象身份；源码内冻结与provider字节两端证据分开 |
| M11.c.2 / X04 | preparation54-66复制prepared；runtime362-366 clone；`hostModelInvokerPort.ts:78-81,119-122` | E04；不满足 | B-X04-001 WeakMap绑定丢失导致默认预算物化在module call前失败；B/C保持合法preparation绑定，复验单attempt真实bytes及取消/断连 |
| M16.a.1 / R配对 / P toolResults | `projectToolResults.ts:1-99`三转换函数；`ensureToolResultPairing.ts:10-36` | D0/E08；不满足（输入结果不应静默丢弃） | B-M16-001 orphan/duplicate剩余数组被丢弃；默认durable提前拒第二项是另一边，不证明M16修复；D/B显式保留错误/unknown |
| M16.a.2 / R保存→apply | `applyToolResultMessages.ts:1-57`→`loopContext.ts:130-178`；toolBatchStages89-120 | E08；不满足（取消/确认未知组合） | B-X08-001两receipt/零结果；持久success不应被新错误投影当确定失败；A-RECORDER-001和D错误映射共同复验 |
| M16.b.1 / I/R owner | `CommitLedger.ts:11-47` wrap/track/suppress；AgentLoop116/130-136装配 | D0；满足（已确认call进入pending，台账非第二历史） | B本地pending在run范围；不可替代A持久domain或D operation ledger |
| M16.b.2 / R保存/配对 | `CommitLedger.ts:15-25,31-47` recordResults/track；toolBatchStages | E08；不满足（完整真实结果确认/投影链） | 实际执行、domain保存、projection保存与Context apply不一致时仍触发补偿；B-X08-001；修后按同call原receipt核定pending，不重执行工具 |
| M16.c.1 / I / X08 | `CommitLedger.ts:49-58` close；`TurnFinalizer.ts:65-75`自行扫描pending | E08；不满足 | 两个关闭入口对保存后apply失败的“缺失”判断不一致；真实domain success可被错误补偿；A/B/D共同仲裁，保留原事实 |
| M16.c.2 / R保存后失败 / L取消 | `toolBatchStages.ts:119-127` interrupted补偿；finalizer65-78；ledger49-58 | E08；不满足 | B-X08-001同call两独立error receipt/取消零投影；必须单结果及原receipt恢复，晚到真实结果不能二次关闭配对 |

### 权威主题逐条处置

每行使用 E 唯一索引中的主题正文；细分同主题的条件用原章节/条号定位，不把历史方法清单当新权威。满足行只覆盖B组件，整体模块仍可能因同主题其他行不满足而不符合。

| 条款标识/来源 | 实现位置、范围与证据 | 四态结论 | 差距/限制与责任及补证/复验条件 |
| --- | --- | --- | --- |
| R§2 owner / §3规则1–6 | M05.a/b/c全6检查点，ContextStore1-185、loopContext1-187；D0/E02 | 满足（B本地Context结构/身份/深隔离） | 组合配对、来源及保存unknown另见M16/M11，不据局部满足发布整体通过 |
| R§3 保存和投影 / §5 unknown | M08.c/M10.b/M16.a-c；E03/E08/E09 | 不满足（跨owner链） | B-X08/B-X09、A-RECORDER/A-COMPACT；由提交owner核定、B恢复原receipt，禁止盲补偿 |
| R§4 观测副本 / L§5 | AgentLoop104-111/unitEvents、runtime observe330-338；EQ、机制表 | 满足（B不用观测生成业务提交） | E sink/SDK完整查询不在此行满足范围；异步flush不作持久事实确认 |
| R§5 / L宿主完成边界 | AgentLoop140-190、TurnFinalizer59-86→TurnRunner；E08/E09/D原八项 | 不满足（整体完成/unknown保持） | A宿主普通error与D unknown并存；E交付自然结束不证明结算；X11/12/15对齐复验 |
| L§1 身份/清单 / §2排序 | runtime49-105/describe/subscription；D0、EP | 满足（新runtime阶段内unit身份/稳定顺序与查询同源） | 公开同runtime重入不满足单列M07.a.2；创建前目标依赖校验另判 |
| L§3 effects/decision / P阶段 | runtime107-329、protocol42-68；E02 | 满足（合法阶段、单解释器、短路与候选） | 已发生工具结果的取消提交不满足另判M16；不增加新调度器 |
| L§4 commit-boundary / P已执行先存 | M10/M16；E08/E09 | 不满足 | 取消提前结束等待、重复补偿/claimed未闭合；B/A/D按同receipt/call/item修后复验 |
| L§4 bounded cleanup / P生命周期 | runtime330-389、AgentLoop173-190；E02/EP | 不满足（完整释放与generation隔离） | 有界返回与反序调用成立，但旧hook未drain/迟到create漏清理/子进程残留；B插件、D连接各自资源，不能以PID0认全树 |
| P默认minimal/legacy / 安装API2 | config1-56/assembly1-36/loader1-49/createLoopComposition1-86；D0/EP | 满足（当前配置选择、安装不自动启用、API/version执行前拒绝） | 不是目标统一外部extension API或所有provider认证 |
| P snapshot / E activation旧状态 | runtime345-351→AgentLoop184→server741→client257/368/420；EP | 不满足（目标跨重启/升级恢复） | 同Gateway1→2、冷1；v2拒v1后空final覆盖缓存；B snapshot/D cache/A持久恢复职责，保留原快照并显式迁移/重置 |
| E manifest字段/创建前校验 | loader/protocol配置仅id/version/api/preset/options；initialize49-105；EP | 不满足 | 缺required/optional/safety/owner/lifecycle等价装配与创建前依赖检查；B装配owner负责目标接线，D协议不能代替 |
| E communication command/query/event/observation | 机制表、loopContext、M10、M11与五X卡；E02/E08/E09 | 不满足（取消/未知和query语义整体） | query读端多数零写成立；命令部分成功被普通error表示、SDK缺scope沿A/D/E既有问题；失败传播与原owner复验 |
| E replacement观察/增强默认 | runtime observe、minimal及可选policy；D0/E02 | 满足（B声明内的基础策略选择、观察失败隔离） | 仅已声明可选策略；不允许借此降级权限/持久/Context；资源和迟到generation另不满足 |
| E replacement必需执行/已绑定provider | prepared复制与C generation、E/M17断连unknown（含D共同复核证据）；E04/E08 | 不满足 | 原prepared可由新generation实际发送，unknown被Host error；C绑定、E传输、B候选交接共同复验 |
| E replacement安全隔离 | B不创建执行world；D执行Port调用侧、ENV | 证据不足 | 本地Darwin不具Linux kernel条件；远端本基线D overall FAIL且MODEL未跑，dirty源码不等价；D给当前源码cgroup/rootfs/model证据，B核对取消结果消费 |
| E entity-query范围/分页/完整性 | B消费E RuntimeObservation/trace、Gateway/SDK旧run查询；EQ、E-05 | 不满足（完整query目标） | scoped runs.result缺project、complete不等于可重建；E/C负责查询映射，B提供canonical/receipt；不新增独立查询历史 |
| E persistence格式/迁移/投影水位 | B从A replay建立Context，loopContext failedProjection；EQ/EP及A覆盖 | 证据不足（B恢复消费者的全部版本组合） | 正式JSONL恢复/未来坏格式边归A，B无迁移owner；缺插件状态与历史匹配版本/早期fork完整证据；A/B按源边界复验，不称环境不可读 |
| E request-reconstruction / R Request | M11.b.2/c.2；E04、C来源反例 | 不满足 | opaque变换无逐输出mapping、prepared物化绑定失败；B/C/E用实际HTTP与canonical/来源和gap核对 |
| E types来源/一致性闭环 | protocol.ts/Loop API2/Gateway/SDK显式映射；ENV actual CLI与D/C合同证据 | 证据不足（自动闭环/全枚举兼容） | schema可读不等于handler/TS/SDK全量对拍；本组没有生成器，C/D/E须给相同版本全量机器证据；目标字段未冒充现行必需字段 |
| E A2A / suspension / composition | B只消费subagent/tool/Steer窄Port（AgentTurnCapabilities1-227） | 不适用（B内部实现） | A2A adapter、等待路由、父子handle归C/D/E对应owner；B结果/取消交接由X06/08/10/11覆盖；未据此声明这些产品能力通过 |
| E projection消息/事件 | M16.a-c与Gateway consumer；E08/E09 | 不满足 | 执行事实、模型投影与展示并非同语义；不得以配对/完整事件数掩盖success→error/占位，B/C/E/A各自投影复验 |
| E Memory lifecycle / capture | TurnFinalizer59-86 capture仅读候选且失败不改已确定结果；D0 | 满足（B可选capture调用边） | 初始化/readiness/prefetch/迁移/close不适用B内部，由Memory owner/E验；不把capture设turn提交前置条件 |
| E channels领域 | B无ChannelAdapter注册/发送/入站去重 | 不适用（B内部） | E/渠道owner处理交付；B Loop完成不是平台送达，R§5/X15仍适用 |
| E activation废弃窗口/管理生效回执 | P兼容补充、loader实际API2身份及EP drift | 不满足（目标回执/冻结兼容组合未接线） | 现有版本拒绝满足现行API；不能追认v1→v2兼容。B插件/E管理界面给generation/延期/restartRequired及状态迁移证据 |
| E internal边界/并发/资源 / cross边卡 | 机制表、42检查点及X表 | 不满足（实现生命周期/取消条件） | 维护记录齐备不修复M07重入、M16配对、Steer；责任/修后复验已在各行，不等实现修复才结束审查 |
| E conformance Port行为认证 | D0+真实Qwen/TCP/stdio+ENV；见四场景、UNI表 | 证据不足（统一行为认证全环境） | 已证明反例为不满足，其他provider/隔离/部署覆盖不足；可记录限制结束该条审查，不宣称产品验收 |
| W1 hello→capabilities→execute/身份 | 默认stdio及显式TCP原wire，EP/E08；client/server调用边见原行表 | 满足（已有B路径协商顺序及身份绑定） | 仅已测版本/路径，默认resume未开不是违反可选能力支持承诺 |
| W2 stream去重/resume/ack | 默认unsupported与显式TCP response重放，原stdio控制产物；X12 | 满足（公告边界、原游标、ACK非保存确认） | 不代表持久跨重启replay或unknown协调；D全并发/期限矩阵不在局部满足范围 |
| W3 host方法manifest | hostToolPort/context/steer方法调用及EP缺能力拒绝 | 满足（B消费者沿公布的既有Port） | 目标模块manifest/全部method schema兼容不足单列，不用hostModules字段代替 |
| W4 observation协商/身份/gap | EQ双producer、原wire与E query调用边 | 证据不足（B全部故障/重启查询） | 正向保留身份，SIGKILL缺producer end不可重建；C opaque false-complete反例适用UNI-06不抹平；E负责统一gap |
| W5 receipt协商/同entry确认 | loopContext1-187/LoopCommitUnitRuntime1-111、原receipt冷查 | 满足（协商后B命令入口与confirmation类别） | A持久部分写入未知、D信封丢unknown属组合不满足，不以此满足宣称exactly-once |
| W6 Steer保存/canonical/apply/ack | M10.b/c；E09 | 不满足 | receipt后cancel与先ack后project沿B-X09/A-STEER-001；D/A/B共同复验 |
| W7 断连unknown/原owner查询 | E08、D八项原始证据；client accepted EOF→Host普通error | 不满足 | 不根据新成功结算旧unknown；D/A/B/E保持未知和消费者查询语义，原失败保留 |
| 开发SOP §1/4/12/13适用规则 | scope/owner/Port见机制表、W/UNI/四场景矩阵 | 不满足（目标实现装配/排空/unknown） | 本审查只记录不整改；SOP要求开发失败测试/发布前构建不适用于本次文档交付，历史构建限制原样保留 |
| ACP接入目标与实际入口 | ENV实际默认CLI；[ACP合同](../../acp-integration-contract.zh.md)声明未实现 | 不满足（目标接入能力）；Module端拒ACP本身不构成违例 | C/D/E负责生产Gateway adapter、标准client/permission/notification映射；B不得把Module负向请求当ACP互通 |

### S 专项原案例逐项处置

以下是目标符合性而非新增API承诺；未实现目标不能写成产品支持，标不适用仅指不属B内部，消费边另注明。

| 条款/来源S | B实现/证据 | 四态结论与差距 | 双方/修后复验或补证 |
| --- | --- | --- | --- |
| EXT-01 | loader1-49/createLoopComposition1-86，EP真实磁盘Loop插件已消费 | 证据不足（统一外部贡献；仅Loop API2满足局部） | extension owner/E与B分别证明注册消费，不给JSON插件虚构函数能力 |
| EXT-02 | initialize49-105，EP cycle/重复身份；E02重入 | 不满足（重复后残留/旧entries） | B-M07-001；B装配/E注册核对无半清单及资源残留 |
| EXT-03 | EP partial create、迟到create/后代资源 | 不满足（全失败逆序释放） | B创建者/D外层释放；未返回实例也需明确资源归属和失败清理 |
| EXT-04 | loader/API2/host describe→sidecar drift；EP | 满足（已声明Loop API2/id/version缺失执行前失败） | 未支持target required/optional另不满足；远端按身份预装不发送源码 |
| EXT-05 | E02重入、EP子进程/超时、E08/E09 | 不满足（在途排空与迟到generation） | B/D/E按旧scope停止/释放证据复验，不能把人工清理当dispose |
| IN-01 | M10 steer安全阶段；普通/follow-up owner为A | 证据不足（全部三类消费组合） | B本地Steer顺序满足；A/M01-02给busy显式路由/follow-up实际排空证据，不在B重复队列 |
| IN-02 | mailbox34-88/delivery32-48，D0/E09 | 满足（当前Steer同ID同值去重、异值冲突） | A/B重开依据另归IN-06，限定原turn/scope |
| IN-03 | E09 claim后cancel/close非法discard | 不满足 | B-X09-001/A-STEER-001；A/B/D核对单应用/未应用/未知及终态 |
| IN-04 | Gateway精确旧run事件/SDK get、E09/EP | 证据不足（原item交付查询及漏通知完整语义） | E SDK/query、A inbox/B ack应关联同item，run重放不等于item查询 |
| IN-05 | B不拥有follow-up启动；M10关闭/迟到E09 | 证据不足（abort后follow-up真实排空组合） | A调度/E Handle给运行占用屏障；B提供已claimed item结果，不以new success代旧结算 |
| IN-06 | 原路径resume旧turn拒/metadata增1，新turn可执行且旧unknown保留 | 满足（本批未无依据自动续跑旧工具） | 限已留档入口；队列通用恢复A负责，拒绝旧turn不等于旧operation已恢复 |
| STATE-01 | snapshot345-351 assertJson/clone，create49-105 clone；D0/EP | 满足（JSON副本与版本正整数隔离） | 不包括持久历史匹配/迁移，不存Promise/Context别名 |
| STATE-02 | EP state-upgrade：拒v1后空final覆盖缓存，下一run空state | 不满足 | B runtime/D cache/A restore需显式可重置声明或迁移，失败保留旧快照 |
| STATE-03 | client1084-1101/ledger316-323不存pluginState；EP真实三批cold reset | 证据不足（原案例“保存失败不发布恢复成功”） | 已确认目标持久恢复未接线，activation/P snapshot行另判不满足；本批未注入快照持久保存失败，不能用冷reset代替该反例。A/B/D需给真实保存失败及恢复能力不完整报告，业务success保留 |
| STATE-04 | E02旧create跨新signal漏清理；新runtime正常隔离对照 | 不满足（scope隔离合取） | B-M07-001，B必须显式拒重入或隔离generation，不修后不升级实现 |
| STATE-05 | 当前冷链无历史位置匹配pluginState；fork未验 | 证据不足 | A源历史/B快照恢复核对早fork不得用晚snapshot；非环境限制，属于未实现/未验证组合 |
| SESSION-01 | B Context构造clone；Session fork内部A/E | 证据不足（全会话共享状态） | B局部深隔离满足；A/E source/fork/执行world独立身份与写入证据需原owner提供 |
| SESSION-02 | E08完整JSONL→Context/new request、取消双结果冷拒绝 | 不满足（工具配对完整恢复） | B-X08/B-M16与A replay/D原结果仲裁，不能用新turn配对绿洗掉旧事实 |
| SESSION-03 | pluginState无匹配历史恢复，EP/EQ | 证据不足 | A/B提供选定boundary、对应snapshot、早分支消费，无需再跑已证冷reset |
| SESSION-04 | 文件checkpoint失败/部分结果不由B实现 | 不适用（B内部） | A/M18、D执行环境及E SDK报告恢复范围；B不执行文件恢复或回滚副作用 |
| SESSION-05 | EQ旧prefix/receipt不变、旧turn拒绝、工具0 | 证据不足（原案例超时核对/源历史/外部副作用合取） | 已测原路径重试不重放工具及源prefix保持成立；fork创建超时后原operation查询/零重复分支未验证。A/E负责Session分支、D负责外部操作，B无补做旧工具，不用恢复旧turn对照替代fork超时 |
| UI-01 | B与UI解耦ToolExecution，E08无renderer执行真实Bash/write | 满足（非交互工具不要求UI） | 必需问答权限不得静默放行，D权限/E交互owner负责 |
| UI-02 | 通用renderer降级不属B | 不适用（B内部） | E展示owner；B传结构化结果不维护renderer历史 |
| UI-03 | B窄interaction/permission Port，能力不足受D拒绝 | 证据不足（全部必需问答组合） | D/M15/E dialog真实无能力/timeout结果；不以canPrompt=false当批准 |
| UI-04 | reconnect claim/答复lease不属B | 不适用（B内部） | E/M21与D权限按旧request/lease拒迟到，B等待操作/配对仍受X06/08 |
| UI-05 | renderer失败不能改业务终态，B无renderer写权 | 满足（B静态职责边界） | E实际展示投递故障另审；Gateway交付错不覆盖结果见X11/15 |
| RESOURCE-01 | 项目优先/manifest发现为loader调用输入；D0旧loader控制 | 证据不足（统一资源类别解析） | extension discovery/E与B loader核对同名覆盖，不将Loop单入口推广全MCP/skills |
| RESOURCE-02 | Loop entry按包解析，统一空过滤目标无消费者证据 | 证据不足 | E资源解析+B实际入口给空集合/相对路径组合，不视为环境阻塞 |
| RESOURCE-03 | EP版本/entry漂移、API1拒绝，实际模型0 | 满足（Loop声明版本/入口不兼容明确拒绝） | target required capability矩阵另不满足；D远端装配/预装边界保持 |
| RESOURCE-04 | 失败漂移后新run恢复、旧run unknown保留；无自然热reload | 证据不足（全reload失败旧绑定保留） | E配置/B loader/D绑定分别给同scope新旧清单与失败原状态，现记录不是热更认证 |
| RESOURCE-05 | EP同Gateway新stdio/冷state、E02旧runtime；全树残留 | 不满足（旧scope排空/状态恢复合取） | B/D/E按最后资源引用释放、原generation保持及新scope生效复验 |

### X01–X15 双方与审查处置

五条B主责边的具体双方符号/行/原身份已在 [共同复验](joint-verification.md)；下表保留全部15个原身份，附属边只审B端，不代签邻组。修后条件是后续产品复验清单，不是本次审查结束前必须实现的整改。

| 原条款X（来源X§4.2/4.2.1） | B代码/另一端及证据 | 四态结论 | 双方责任与复验条件 |
| --- | --- | --- | --- |
| X01 | AgentLoop440-453 Context初始化；A TurnInputProcessor/TurnRunner213-237；A-INPUT-001、D0 | 不满足（组合输入候选一致性） | A冻结accepted/synthetic候选，B只消费保存投影，核对entry/receipt与首次请求同值；B本地constructor仍满足 |
| X02 | runtime107-329→Context/AgentLoop；E02 | 不满足（生命周期合取） | B-M07-001，B解释/编排/M05写入分开，重入/迟到create/短路/释放按原scope复验 |
| X03 | policy10-167/support1-113→A recorder318-385→loopContext99-121；E03 | 不满足（实现partial保留） | B-X03-001/A-COMPACT-001：原revision/boundary/receipt/迟到pending闭合，A/B/C共同；不等实现修复才结束审查 |
| X04 | M05→builder/preparation25-80→C prepare/materialize；E04 | 不满足 | B-X04-001/C来源和generation：原合法prepared、逐输出mapping/gap、实际attempt bytes；B/C/E各自owner |
| X05 | AgentLoop266-288/mergeUsage1-22消费C settlement | 不满足（组合usage合取，C原M13问题） | C/M12-13逐attempt结算，B按原confirmed usage聚合；E SDK/durable投影，不以B纯加法推完整费用账 |
| X06 | D permission/ToolRuntime→B toolExecution17-115/M16；E08/真实deny对照 | 不满足（取消后结果/排空） | D授权和worker、B保存/投影；deny工具0局部满足，cancel原call结果唯一/worker退出共同复验 |
| X07 | D durableToolPort4-23/A recorder292-304→B projected message；E08 | 不满足（部分成功/内容一致性） | A-RECORDER-001，原fact/model message各recordKind保留关联，部分batch查询不重执行，D/B核对原结果与错误映射 |
| X08 | M16 ledger/pairing/finalizer→A writer→M05；E08 | 不满足（实现blocked保留） | B-X08/B-M16及A/D：单call单结果、原receipt恢复、旧unknown保留/核定；不能以新turn success结算旧operation |
| X09 | mailbox/delivery/HostSteerCommit→A recorder→M05→ack；E09 | 不满足 | B-X09/A-STEER-001；同item保存一次、apply一次、ack后置或失败原子性，cancel/replacement/domain一致 |
| X10 | lifecycleDispatch1-69/hostAdapters1-76、E M09 hook调用；D0 | 证据不足（全部scope重复触发） | B只转换Loop payload，E登记host/Loop scope及invocation；已有本地顺序不代替全部真实hook并发/异常证据 |
| X11 | TurnFinalizer59-86→A/M03 TurnRunner→E Handle/Gateway；E08/09 | 不满足 | A/D typed unknown和宿主结果，B Loop只返回；E按真实退出/交付屏障，三层终态不可互代 |
| X12 | E M17 server/client/ledger→B异常/receipt消费者；D原八项共同复核证据、E08/EQ | 不满足 | E/M17与A/原业务owner协调typed unknown、B不盲补偿、E SDK保持unknown；D/M14–15负责执行/权限交接；复验按accepted前后/已写未确认分别，不要求所有阶段同错误 |
| X13 | AgentLoop104-111/runtime unitEvents→E M19/M20；EQ | 不满足（查询重建语义组合） | B/C提供正确来源、E保持event/producer/sequence与gap；opaque false complete、SIGKILL无end分别复验，不由trace补事实 |
| X14 | B capture/Loop result仅调用边；A M18/M03附属提交 | 不适用（B内部主责） | A检查点原责任；B capture失败隔离有局部证据，不接管title/artifact持久owner，宿主尾部由A/E复验 |
| X15 | B run/finally→E AgentHandle73-92/运行投影/Gateway；EP资源及E08/09 | 不满足（完整排空合取） | E主责占用/交付、D子进程/B插件；直接PID退出不等完整资源树，人工清理明确排除产品drain |

### UNI-01–08 与四场景结论

| 条款（来源E UNI原行） | 代码覆盖/证据 | 四态结论 | 差距/双方责任与复验 |
| --- | --- | --- | --- |
| UNI-01 | [机制表](mechanism-reuse.md) owner/Port/factory/写点；42检查点 | 满足（B职责登记及已读调用归属） | 无另建B store/registry/retry/history；C/D/E/A内部完整性不代签，具体组合反例另行不满足 |
| UNI-02 | AgentLoop104-111/Loop unitEvents/runtime observe→E RuntimeObservation；EQ | 证据不足（全部共享记录与故障查询） | 双producer同sink有正向；缺全资源/全部版本/自然崩溃矩阵，E维护gap，B/C来源失真适用UNI-06 |
| UNI-03 | Context/桥/M16/M10所有写点见机制表；E08/E09/A多writer | 不满足 | 单副作用不足，重复补偿/错误projection/domain竞争已证；A/B/D原receipt、单结果和跨owner写入复验 |
| UNI-04 | composition1-86/loader1-49/runtime49-105、EP/E04 | 不满足 | 目标manifest创建前检查、公开runtime重入、prepared绑定；B/C/D依原scope验证，无隐式第二实例解决问题 |
| UNI-05 | 原wire/receipt/entry/context/run/stream身份链，E08/09/EQ | 不满足（unknown/终态语义合取） | 逻辑ID保留局部满足，但double terminal/error投影不代表原事实；A/B/D/E按同operation核对 |
| UNI-06 | EQ冷Gateway/SDK、C opaque、E-05、正式restore失败 | 不满足 | 查询不能以完整事件/无readDiagnostics冒充可重建；E/C/query与A replay/B来源保留缺口和unknown |
| UNI-07 | 机制表所有本地字段/缓存/Map/资源，EP/E09 | 不满足 | claimed未闭合、state冷重置/拒旧覆盖、旧generation资源未drain；各创建owner清理，不能由observer裁决 |
| UNI-08 | D0与EQ/真实provider/stdio/TCP、ENV分类 | 证据不足（所有适用实现/环境行为认证） | 已确认不符合直接登记；Linux当前dirty证据/官方provider/ACP/全树缺少，责任按ENV，缺证不等代码漏审 |

| 四场景条款（E replacement原表） | 已覆盖代码/决定性证据 | 四态结论 | 责任及修后复验/补证 |
| --- | --- | --- | --- |
| 启动缺失/初始化失败 | EP五态/drift/API2能力三拒绝；loader/initialize/factory | 不满足（目标装配合取） | B目标manifest/先校验后create/回滚，D能力协商；现行版本拒绝不被抹掉 |
| 运行断连 | E08/E09原stdio/TCP/WS、unknown/receipt/真实effects | 不满足 | B/A/D/E保存后确认、投影、原operation unknown和单结果；显式TCP replay成功不覆盖其他路径 |
| 主动卸载 | 实际Gateway/Session dispose、permission late allow、插件listener/后代、C退休provider | 不满足 | B插件、D执行、C generation、E生命周期各自stop→drain→dispose；捕获拒绝监听器及手工清理非默认存活/排空 |
| 替换/重启 | EP state/cold/upgrade、E04 generation、E08/E09原路径、A多owner | 不满足 | 原scope固定绑定，恢复历史/状态匹配，旧receipt不重存；A/B/C/D/E均有明确提供方/消费者，不要求先修才能审结 |

### 环境、未取得证据与结论影响

| 证据缺口 | 已有尝试/限制 | 结论影响与补证责任 |
| --- | --- | --- |
| 当前dirty-source Linux/nsjail执行world | ENV：Darwin本地skip；远端绝对路径nsjail/rootfs存在，但SSH scope controls不可写；D本基线归档overall FAIL/model未跑且非当前dirty源码 | 隔离/UNI-08证据不足；不能称完全没有nsjail，也不能以旧归档验收。D提供当前源码/合法cgroup scope/模型/cleanup证据，B复核结果投影 |
| 官方provider/SDK通用wire | 真实Qwen Chat/Responses兼容服务可达、原HTTP/SSE已保存；未取得官方多provider认证 | 限定真实provider结论，通用兼容证据不足；C提供正式版本与实际wire，B不重复兼容服务反例 |
| ACP adapter | 合同明示未实现，实际CLI为Module且返回INVALID_KIND | 目标不满足，不是环境阻塞；C/D/E实现后标准client/方向/权限/取消复验，B保持Module分工 |
| 统一类型/行为认证全版本 | 当前schema/运行时/TS分别存在；无本组全量一致性闭环证明 | 证据不足，非“无法读取源码”；由D/C/E类型owner给全方法/枚举/兼容证据，B重核影响的消费行 |
| 旧AR原始台账 | 原evidence基线登记未定位；已有MC/TRACK/SEP/CG/CONTRACT引用保留 | 不恢复虚构AR，不影响已明确条款的当下判断；历史迁移闭环证据不足，台账owner提供原始记录后补链接 |
| 生产部署/真实浏览器/StaffDeck审批与完整树 | 本范围未部署/未做浏览器整体验收，既有本地/fixture/真实HTTP分类已列 | 部署验收证据不足；属于外部交付条件，审查可结束但不得宣告部署通过；原owner提交环境与业务证据 |

### 本次补读与无归属代码处置

下列补读填补旧表笼统“全文件”或未登记的声明/辅助入口；不是新增测试通过。其余既有已读范围继续见本页原表，未将相邻完整目录纳入B。

| 位置/符号及完整范围 | 归属与读写/副作用 | 条款判断及限制 |
| --- | --- | --- |
| `AgentLoop.ts:1-76` imports/exports/result类型；77-453原class全方法见旧表 | M06静态装配/结果边界，不执行第三方SDK；run/getters/finally已登记 | R owner满足；取消配对/资源不满足已单列 |
| `AgentLoopInput.ts:1-82` 全类型；`AgentTurnCapabilities.ts:1-227` 所有Port、symbols、isNoop/isCapabilities | M06/M11/M10消费窄能力，两个type guard仅品牌判定不是完整输入validator；无持久写 | R owner满足（类型scope），必需Port/unknown由实际adapter负责；不据品牌guard称schema通过 |
| `TurnStopOutcome.ts:1-18` 全类型；`RunContext.ts:1-23`字段 | M06停止候选与run局部统计；不是宿主owner | M06.c职责满足，usage组合X05另不满足 |
| `model/streamModelResponse.ts:1-60` types/streamModelResponse全部分支/finally由for-await管理 | M06拥有assembler及executedRequest，C Port负责stream；thrown保留部分内容，observer before/after显式策略 | R Request/身份局部满足；provider cleanup/settle取消不满足沿C/D边，不新找bug |
| `model/mergeUsage.ts:1-22` mergeUsage/add | M06只聚合值，双方缺字段保持undefined，包含nativeCost；不生成费用账 | 纯聚合满足；端到端缺usage另X05/C，不误称此helper丢nativeCost |
| `lifecycleDispatch.ts:1-69` constructor/dispatchLifecycle/findLifecycleBlock/findToolLifecycleBlock/isRecord | M06→E M09：构造scope/payload/env，转交signal，未配置空候选；无hook owner复制 | X10全部scope行为证据不足，静态职责满足 |
| `plugins/internal.ts:1-11` PolicyFrame/Stage/Handler/proceed；`plugins/index.ts:1-6`全部导出 | M07内部候选与公共导出，无第二调度/业务写入 | R/L职责满足 |
| `plugins/lifecycleUnits.ts:1-46` alias/Event构造/InternalLifecycleUnit/Action/Effect | M07复用共享unit事件；内部Steer commit-boundary能力不对外暴露 | L声明满足，实际取消失败按M10.b/c不满足 |
| `LoopPluginRuntime.ts:330-389` observe/finish/snapshot/dispose/warn/identity/snapshot/freeze/assertPaired/abortable/bounded | 补齐旧主行至377的尾部；snapshot克隆，bounds仅停止等待，不终止未返回promise | STATE-01满足、M07.a.2/EXT-05不满足；不把超时当drain |
| `builtin/modelCalibrationPolicy.ts:1-28` create及beforeModel/afterModel；`structuredOutputPolicy.ts:1-15` create/afterToolCommit | M07调用modelState校准和结构化停止候选；未写M13账/工具事实 | I M07候选职责满足；校准全重试含义归C原P2/X05 |
| `compactionSupport.ts:1-113` persist/mark/summary flags/log/error/isFatal | 复核旧表完整范围；实际EOF113，含isFatal分支；只生成边界候选/传播fatal | M08.b满足，pending取消/上层unknown仍不满足 |
| `toolBatchStages.ts:1-127` 类型/executeToolBatch/commitToolBatch/commitInterruptedToolResults | 复核旧表完整范围；实际EOF127，含119-127补偿尾部；无128以后代码 | M16.a/c已判不满足，不用覆盖复核宣称实现通过 |
| `ToolContextPort.ts:1-7`、`RequestPolicyPort.ts:1-9`全部接口；`collectToolCalls.ts:1-16`单函数；`toolExecution.ts:1-16`imports | 本次复核窄类型及纯call提取，无独立owner；ToolExecution17-115和LoopCommitUnitRuntime1-111已读原表再次核对 | R owner满足；运行时工具取消及commit边沿X06/08，非type声明认证 |
| `agent/lifecycle/ordering.ts:1-22` orderLifecycleUnits全部；`plugins/config.ts:1-56`全配置/state parser复核 | 共享稳定拓扑、重复/环拒绝；不存在的before/after目标按P作为可选目标忽略；配置与state仅JSON副本 | 原M07.a.1按现行P满足；目标必需依赖声明/创建前校验仍不满足 |

权威正文的细分条件按以下位置逐项落责，不将“主题已列”当省略细则的理由：manifest十类字段及创建前校验由E manifest行承接；communication八种语义中command/query/event/observation沿机制表和X边，serial/bail沿M06/M07，parallel执行归D，waterfall的next链不属于B当前Loop API（不适用B内部，E hook owner另审）。replacement五种能力逐类和完整状态序列由对应三行、四场景及M07/STATE表承接。entity-query的actor/project/session、durability/completeness/reasons、cursor/limit、去重、脱敏归E查询owner；B提供Context/receipt并消费缺口，不实现分页或授权。持久格式/迁移发布/未来格式拒绝归A，B的选定历史/版本匹配/不重放效果归S SESSION及STATE。类型的handler/validator/SDK/未知枚举/必需能力同版本闭环仍证据不足，不以几条拒绝反例宣称全枚举认证。activation兼容四组合、两minor废弃窗口、失败保留旧状态、管理回执各字段和生效scope分别由目标activation行、STATE-02/03/05、RESOURCE-04/05承接；未有完整实现/证据时不升级。内部卡八项及跨边卡八项按[全局台账模板](../../module-responsibilities-review.zh.md#模块内部维护卡模板)由机制表、原逐函数表及共同复验五主边承接，其余X边为B消费端处置，不代邻组内部卡。

本节及原函数表共同解释B内部已读范围和相邻调用边；“证据不足”行中的可实施补证属于后续产品验收条件，不隐藏未读代码。若源文件继续变化，本判断只对本次所读dirty内容成立，相关函数/行及条款须重审。审查封板核对由README单独记录，不改变本页历史实现状态。

补[原scheduler后同ID冲突三态](evidence.md#默认-scheduler-结果边的同-id-冲突三态2026-10-19)：默认ConcurrentToolScheduler/ToolRuntime/Bash原方法委托一次后注入两结果；durableToolPort.ts:12-21→AgentSessionEventRecorder.ts:292-304逐条保存，SessionDomainValidation.ts:290-297拒第二个同ID结果。首项domain取决于输入顺序，hostToolPort:212-214映射整批错误进入M16/下一真实HTTP；recordModelRequest/openNextStep又完成旧step。未到dispatcher数量检查或M16额外输入分支，M04/M14/M16/M05/M11及X08仅read/partial，全部状态保持。

补[确认未知原sidecar的status/resume/ack](evidence.md#投影确认未知终帧前的同实例控制查询2026-10-19)：agentLoopSidecarServer.ts:395-400/462-483在typed unknown时recordFinal后发布unknown；moduleRuntime.ts:48-55将outcome unknown映射state resolving；server:556-626查询原实例状态并拒绝默认resume/ack。原final前status两次完整相等、query不写历史；随后同final进入Host ledger/Gateway interrupted。仅原默认stdio控制/宿主查询边read/partial，不把resolving标签当仲裁正在执行或恢复通过，全部状态保持。

补[原writer缓存/持久查询边](evidence.md#投影确认未知后的原-writer-缓存与持久查询2026-10-19)：真实Gateway业务结束但未shutdown前，调用原writer.queryCommitEntries和commitTranscript。CommitReceipt.ts:54-66在查询持久层前返回原Promise，故障同Error身份保持、重复query0/save0；JsonlTranscriptWriter.ts:93-97直接原query却能读取success投影，独立冷writer可重建entries receipt。M04→M05/M16恢复端口仅read/partial，未清除旧Loop unconfirmed或调用其恢复，全部既定状态保持。

补[投影确认未知后原路径公开恢复](evidence.md#成功工具投影确认未知后的原路径公开恢复2026-10-19)：resumeAgentSession.ts:62-118沿原storage restore/replay；AgentTranscriptProjections.ts:150-189排除未完成turn的durable assistant/tool消息，保留accepted_input。故障原success投影/receipt仍可查，snapshot仅user、两warning，新真实HTTP仅两user；正常组完整工具历史进入HTTP。最终78/82条、旧ledger与独立Gateway查询保持，M04/M05/M11/M16与替换/重启、UNI-03/05/06/07/08仅补局部证据，read/partial保持。

补[成功tool投影保存后确认未知](evidence.md#成功工具投影保存后确认未知与原收据冷查2026-10-19)：TurnRunner.ts:481-483原commitMessage→writer.recordDurableMessage保存后注入typed unknown，dispatchTurn:303-308/hostTurnCallbacks:88-94沿原operation拒绝；AgentLoop:154-159保持unknown。真实故障50条/domain success45/projection success47/HTTP1，独立restore/Context pairing通过，原receipt冷查save0，旧ledger仍unknown、Gateway interrupted8事件。这里只读M04→M16/M05及宿主/transport调用边；不把冷配对视为原Context apply，也不升级X08/UNI/四场景。

补[工具投影receipt冷查与冲突控制](evidence.md#工具投影-receipt-原路径冷恢复与冲突控制2026-10-19)：CommitReceipt.ts:54-95按writer缓存operation/input/Promise并先queryCommitEntries；JsonlTranscriptWriter.ts:93-120从正式restore后的原记录取receipt。真实正常/确认未知两态由独立原路径reader查回、重复/另writer相等，同/新writer冲突拒绝且save0，61/71条正式恢复、原文/effects/Registry保持。仅M04→M16/M05调用边read/partial；未调用Loop恢复或清除unconfirmedCommits，不升级X08/UNI/四场景。

补[跨默认stdio进程的旧身份查询](evidence.md#新默认-stdio-进程查询原业务身份与宿主持久冷读2026-10-19)：原child exit0/Session/writer关闭后实际新CLI hello/capabilities换instance/generation，用原request查status前后UNKNOWN_REQUEST、原stream/binding resume/ack均unsupported，无execute。原native storage/effects/Registry原文和计数不变，独立reader正式restore/Context/ledger仍completed，原Gateway15事件冷重放相等。核对server.ts:82-105/556-626进程内owner与宿主持久查询边，非默认自动重连/状态迁移，read/partial保持。

补[默认stdio真实业务后的控制拒绝](evidence.md#默认-stdio-真实终帧前的-statusresumeack-控制请求2026-10-19)：原CLI/defaultCapabilities与server.ts:556-626/690-694共同核对。真实正常/保存确认未知两态原final暂存，按实际binding/stream及此前连续已交付序号发送status→resume→ack→status，分别completed/RESUME_UNSUPPORTED/ACK_UNSUPPORTED/completed，状态前后相等且JSONL/effects无变。原final随后原样交Host，71条正式恢复/Context通过、Gateway15事件冷重放；仅诊断请求，非默认client自动恢复或旧unknown仲裁，read/partial保持。

补[X08 sidecar死亡原路径恢复](evidence.md#x08-sidecar-死亡后的原路径恢复与旧-gateway-独立冷读2026-10-19)：原86条/native storage/writer/stdio关闭后，另一进程使用同storageConfig/transcriptPath公开resume，effects/Registry不复制且保持；新failed补偿与真实后续completed形成118条，原ledger unknown未改。独立reader正式restore/Context/replay后重开原FileRunRegistry/Gateway/WS/source SDK，旧查询/9事件重放完整相等、Session创建0且日志/effects无变。补上批仅导入新路径的限制；HTTP旧tool仍占位，未作原owner仲裁或新Gateway run登记，read/partial保持。

补[X08公开resume入口与后续模型转换](evidence.md#x08-sidecar-死亡历史公开-resume-补偿与真实-http2026-10-19)：resumeAgentSession.ts:62-118恢复原unpaired snapshot、diagnostics=[]；旧turn拒绝/metadata加1；native prepare成功后LoopPluginRuntime.ts:300-302,374-376拒绝requestRouted。TurnFinalizer.ts:65-75→toolBatchStages.ts:119-127跨旧call补偿到新turn receipt，97条Context通过；后续118条/HTTP200成功但request.ts:405-444将非紧邻错误替换为占位、忽略迟到tool。正式domain/Context/prepared/原生转换/HTTP/SSE/旧ledger独立关联，MessageProjector本例无改动或warning；仅新路径导入/工具guard，read/partial保持。

补[X08真实结果保存后stdio死亡](evidence.md#x08-双成功结果保存后-sidecar-sigkill-与未配对恢复2026-10-18)：真实Qwen同batch两call/原生Bash/default scheduler→success80/81→child SIGKILL→宿主result_unknown83/turn error85；无tool_result_message，正式replay留下两unpaired call、Context校验拒绝。独立cold Gateway9事件/SDK E-05与live一致、无重执行；区别host crash无turn_result时过滤旧消息，本批有error turn_result仍不可配对，read/partial保持。

补[X08恢复后SDK新run全链](evidence.md#x08-原路径恢复后-sdk-提交新-run-与新旧-gateway-冷读2026-10-18)：原路径resume→SDK runs.start→真实WS/InProcessGateway/SessionRouter→默认stdio/真实provider/原生Bash2→新run Registry completed→live精确重放/独立cold18事件；原旧run另进程重放12事件。新SDK live成功/get/observe正常而独立runs.result受E-05失败分列，旧ledger incomplete不变；不是createLocalGateway完整装配/相邻签认，read/partial保持。

补[X08新执行后独立旧Gateway查询](evidence.md#x08-新-turn-真实重交完成后的独立-gateway-再查询2026-10-18)：新增第三业务进程在最终183条上正式restore/replay/ledger，并重新装配原FileRunRegistry/Gateway/WS/source SDK；get/reattach/events/result及精确旧请求重放整体等于重交前，旧ledger incomplete。查询无Session creation且最终JSONL/四行effects/Registry原文保持；补前批仅文件不变的限制，不含新run Gateway登记或unknown仲裁，read/partial保持。

补[X08恢复后新turn重交原任务](evidence.md#x08-宿主崩溃恢复后以新-turn-重交原任务的真实副作用2026-10-18)：从原路径恢复、旧turn admission零执行、新turn新binding/真实provider双call→原生Bash/default scheduler→domain2/projection单receipt→第二HTTP消费同批复核。effects从2行变4行，新旧四call身份独立，原85条及旧incomplete保持；补此前禁用工具恢复探针的执行缺口，不计自主安全重试、同run去重失败或相邻签认，read/partial保持。

补[X08第二真实HTTP完成后的host crash](evidence.md#x08-第二真实模型请求完成后宿主-sigkill-与恢复排除2026-10-18)：原provider日志model:2完整请求含原双call及两个success tool正文、响应B_RECORDER_DONE；审计缓冲canonical events后kill，未交付sidecar/未形成turn terminal。原85条与最终107条正式恢复均通过，但新HTTP排除旧工具历史、旧ledger incomplete；provider消费与宿主持久终结分别核对，read/partial保持。

补[X08成功投影后真实host crash](evidence.md#x08-成功结果投影已保存后宿主-sigkill-与恢复排除2026-10-18)：applyToolResultMessages.ts:45-56持久/追加后进入下一model.prepare，检查点原89条/domain2/projection2单receipt/step completed；SIGKILL后正式conversation projection.ts:162-177仍跳过无turn_result的assistant与tool_result_message，原路径新HTTP无旧工具事实。Gateway12事件中两success仍可冷重放、SDK result_unknown、旧ledger incomplete；与前批domain1/projection0切点分列，手工清理和新成功不计旧结算，read/partial保持。

补[X08真实部分保存宿主崩溃](evidence.md#x08-第一结果保存后宿主-sigkill-与原路径恢复2026-10-18)：原recorder第一save返回后、第二save调用前IPC检查点→监督SIGKILL→独立storage/Gateway→原路径公开resume同次核对；原86条/domain1/projection0/ledger incomplete，最终108条仍保留旧incomplete，真实新HTTP仅原user+新user。AgentTranscriptProjections.ts:162-177跳过incomplete turn消息、RunRegistry.ts:158-175死owner标interrupted、SDK client.ts:3451-3477无terminal回result_unknown与实际证据相符。存活stdio/SSH人工清理不计资源drain；只覆盖该真实host crash切点，无物理盘故障/原owner仲裁/相邻签认，read/partial保持。

补[X08原storage路径公开恢复](evidence.md#x08-部分保存后的原路径独立进程恢复与旧-registry-保留2026-10-18)：三态原生writer关闭后独立进程用原storageConfig/transcriptPath调用resumeAgentSession，不导入日志；原effects.log/Registry原文和旧history/ledger保持，新turn真实请求消费原projection，独立reader恢复125/112/114条。恢复后旧Registry查询/精确submit零Session creation、不写新历史。新覆盖正常关闭后的原路径恢复及原Gateway持久消费，宿主SIGKILL/物理盘故障/旧unknown仲裁与相邻签认仍缺，read/partial保持。

补[X08部分结果保存后的恢复消费](evidence.md#x08-部分保存历史的公开-resume-与旧-unknown-保留2026-10-18)：公开resumeAgentSession.ts:62-118和conversation projection.ts:89-105与上一批三态raw JSONL联合核对。故障domain1/projection2经正式恢复进入真实新HTTP，缺失domain不补写、旧ledger unknown完整不变；旧turn重试仅加metadata，新turn新binding成功。新日志requestBody/SSE/逻辑调用身份独立关联，最终125/114/114条通过正式restore/Context/ledger；新临时路径导入不计原路径恢复或owner仲裁，read/partial保持。

补[X08真实部分结果保存](evidence.md#x08-真实双结果第二条保存前拒绝与-step-屏障2026-10-18)：durableToolPort.ts:12-21、durableModelInvokerPort.ts:12-19、recorder.ts:189-206,291-304,479-523、SessionDomainValidation.ts:290-310和accountingModelInvokerPort.ts:77-80逐调用核对。两合法provider call执行后第二保存前普通/typed拒绝，domain1/projection2、prepare2/HTTP1、step屏障→settlement错误→failed final→host unknown及Gateway model_error同次成立；三态独立读盘/replay/Context/ledger通过。新覆盖注入的保存前部分结果持久化，不计物理盘故障、未知仲裁、恢复执行或相邻签认，read/partial保持。

补[X08真实双结果批量确认未知](evidence.md#x08-真实同批双结果的第二条保存后确认未知2026-10-18)：原recorder逐条保存、client失败信封、hostToolPort整批错误转换及toolBatchStages.ts:89-120/recoveryPolicies.ts:25-28,73-75/toolFailureRecovery.ts:26-126,152-155联合核对。两条domain success、第二确认unknown、两条错误projection/repeatedFailure、下一真实请求与Gateway18事件同次关联；SSE按index重建两个call及参数，103条正式恢复/Context/ledger通过。新覆盖同批两合法call的after-write确认未知，不扩为保存前部分写入、磁盘故障、原owner仲裁或相邻签认，read/partial保持。

补[X08错误投影的native resume消费](evidence.md#x08-确认未知原始历史的-native-resume-与新请求消费2026-10-18)：resumeAgentSession.ts:67-135、AgentTranscriptProjections.ts:89-117,162-177、AgentSession.ts:322-324,402-412与原始Gateway两态历史联合核对。conversation采用tool_result_message，故障domain success不覆盖错误projection；旧turnmetadata加1/零执行，新请求精确承接旧HTTP历史。导出历史导入新临时storage、非原路径或故障owner仲裁，read/partial保持。

补[X08 Gateway真实消费/重放](evidence.md#x08-真实-qwenbash-确认未知的-gateway-消费与独立进程重放2026-10-18)：GatewayAgentEventProjector.ts:140-214,270-307、InProcessGateway.ts:2468-2495与SDK client.ts:311-326,794-817,3415-3478只读核对。两态真实Qwen/Bash/default stdio/WS→单tool finish/detail及completed，Registry原15事件live/replay/cold完全相等；SDK scoped get/observe可查但result丢scope失败。实际默认原生链与独立进程局部消费证据，不计完整生产装配/恢复执行或双方签认，read/partial保持。

补[真实工具结果确认未知](evidence.md#x08-真实-qwenbash-结果保存后确认未知的默认-stdio-传播2026-10-18)：durableToolPort.ts:12-21、AgentSessionEventRecorder.ts:294-306、sidecar client.ts:1247-1280、server.ts:785-788、hostToolPort.ts:184-226,313-331与实际Qwen/默认stdio/Bash/原生storage逐身份核对。单结果先保存success、wire丢outcome、M16错误投影及第二真实HTTP/host completed同时成立；正式restore/Context配对通过不证明语义一致。仅单结果after-write注入，无批量部分写入/物理盘故障或完整共同验收，read/partial保持。

补[prepare后撤销/重新注册消费](evidence.md#x04-session-stdio-prepare-后撤销-provider-与重新注册2026-10-18)：原Registry.unregister/acquire、Router失败归一、accounting/原Session/default stdio共同核对。旧零HTTPfailed/估算账/空assistant receipt，14条前缀在新turn成功后的36条中保持；旧trace缺attempt/log、新trace完整。仅所测公开owner顺序，不扩大自动reload/冷恢复或关闭generation问题，read/partial保持。

补[旧generation清理拒绝](evidence.md#x04-session-stdio-旧代清理拒绝的关闭结果传播2026-10-18)：Registry.ts:95-105,185-202,237-249当前entry聚合、整体Promise缓存和finally disposed，与实际Session/stdio故障注入核对。原retired rejected、重复整体dispose fulfilled而业务22条/completed；callback调用与释放成功分列，非自然provider错误/应用停机或冷恢复，read/partial保持。

补[stdio旧流retire/dispose](evidence.md#x04-session-stdio-旧流退役与-registry-dispose-返回屏障2026-10-18)：ModelInvocationProviderRegistry.replace/acquire/stream/dispose/retire与原Session/default stdio首delta消费联合核对。dispose返回时新接纳已拒绝但旧retired未完/10条incomplete，放行后22条及单receipt/完整provider查询成立；仅显式registry owner/受控迭代边，无project shutdown/物理资源释放或冷恢复验收，read/partial保持。

补[Session/stdio provider替换](evidence.md#x04-session-stdio-prepare-后替换-provider-generation2026-10-18)：routerModelInvokerAdapter.ts:35-96、ModelInvocationProviderRegistry.ts:95-151和RouterModelInvocationPort.ts:35-55与原Session/default stdio实跑核对。原prepared1→stream2、新turn2→2，43条/两receipt/两provider日志及查询成立。RuntimeBundle.ts:129-145,278-334所有权只读核对，借用registry存活不算泄漏；显式替换/观察装配、非自动reload/冷恢复，read/partial保持。

补[内存writer下dispose后接纳](evidence.md#x04-原生内存-writer-下-dispose-后再次真实执行2026-10-18)：原InMemoryTranscriptWriter.ts:36-240无close、AgentSession.ts:180-206,289-296与TurnRunner.ts:713-728、sidecar client.ts:305-307,354起经同Session实跑核对。dispose后第二默认stdio/execute/真实HTTP成功，14→36条内存记录与单assistant receipt独立核对；仅审计导出，无产品持久/重启/全树释放或相邻签认，read/partial保持。

补[dispose后接纳边](evidence.md#x04-dispose-后同-session-新-turn-的接纳与持久拒绝2026-10-18)：AgentSession.ts:180-206重设running/controller、TurnRunner.ts:292-337进入执行/归一错误及disposed guard仅标题用途与同实例新turn实跑核对。新turn前置事件已公开，输入持久失败后异常；无新增wire/HTTP/JSONL，不证明明确停止接纳，read/partial保持。

补[X04 dispose历史公开resume](evidence.md#x04-dispose-原始历史的公开-resume-与新-turn-对照2026-10-18)：resumeAgentSession.ts:62-104、SessionDomainValidation.ts:115-118及原native storage/Session/stdio调用边核对。导出原10条精确保留，旧turn零执行但metadata加1，新turn完整真实请求/单receipt，33条独立恢复且旧ledger incomplete。仅导入新临时路径，不宣称原路径/费用恢复、旧operation协调或全owner接纳门禁通过，read/partial保持。

补[X04 active Session.dispose](evidence.md#x04-真实模型在途-sessiondispose-与持久终态屏障2026-10-18)：AgentSession.ts:289-296、TurnRunner.ts:713-720、JsonlTranscriptWriter.ts:212-215,311-320与真实Qwen/default source stdio核对。dispose返回早于submit/child结束，wire cancelled但正式持久terminal缺失；原10条可restore而ledger incomplete。仅直接Session入口局部反例，不推广Gateway/handle全部释放树或新增B ID，read/partial保持。

补[X04能力协商不兼容](evidence.md#x04-原-server-公告能力不兼容的真实-stdio-拒绝2026-10-18)：原AgentLoopSidecarServer options/handshake/capabilities和client.ts:845-855三个拒绝输入实跑，execution factory marker0、执行/模型/HTTP0，各6条SessionRuntime/Context独立恢复。临时entry配置原server而非改写wire/default CLI；只覆盖这三个协议拒绝分支，全部装配回滚/版本迁移及其他四场景仍partial。

补[X04 startup三态](evidence.md#x04-必需模型端口缺失与真实-stdio-身份拒绝2026-10-18)：AgentLoopSidecarRunner.run的model.bindTurn/dispatcher创建边、accounting prepare绑定及client.acceptHandshakeResponse身份校验与原Session实跑核对。两缺失在连接前TypeError、身份不符在真实hello后拒绝，零execute/模型/HTTP，各6条独立SessionRuntime/Context恢复。仅所测故障边read/partial，不计配置schema、完整激活回滚或streaming协议不兼容覆盖。

补[X04 stdio正常消费者对照](evidence.md#x04-stdio-同观察包装的正常结算与正式恢复对照2026-10-18)：同临时factory包装不取消时原settle返回、原Loop/wire完整文本、单assistant receipt/Context及22条正式恢复同次成立；client.ts:1560-1584的moduleId终态投影单独核对。正式查询61/7/7记录均complete/reconstructable=true，但不等于opaque mapping、预算物化或冷账恢复通过。修正探针reader传输和投影断言，两原失败保留，独立离线核对通过，仅局部read/partial。

补[X04 stdio结算实际消费](evidence.md#x04-stdio-取消后的原-callmodule-拒绝与-loop-返回2026-10-18)：agentLoopSidecarServer.ts:312-317,486-514、hostModelInvokerPort.ts:149-165及accountingModelInvokerPort.ts:51-80、AgentLoop.ts:154-166,266-274与原callModule观察共同核对。host成功response不等于child消费；本批原settle拒绝、Loop零assistant，14条正式恢复成立。临时factory同步marker可能影响调度，仅所测路径read/partial，无全场景或费用恢复验收。

补[X04默认source stdio取消](evidence.md#x04-默认-stdio-首-delta-取消的双-producer-与持久终态2026-10-18)：真实AgentSession/TurnRunner observation、原stdio CLI/default factory、client observation.batch与Session ledger正式恢复同次核对，双producer turn/model查询保留provider缺口。无cleanup gate；本批无部分assistant/Context mutation，与直接Loop边分列。仅所测路径read/partial，不登记发行包/Gateway/SDK或全树drain通过。

补[X04 trace查询/Context receipt](evidence.md#x04-关闭与取消后的正式-trace-消费和-context-收据2026-10-18)：TraceStore.ts:170-200,250-256、RuntimeObservation retain/release及AgentLoop observation接线与真实Qwen两态共同核对；五个独立正式查询保留provider缺口，abort mutation/原receipt/value精确相等。单producer局部read/partial，不计双producer、SDK/CLI或全资源drain通过。

补[X04 Loop模型关闭消费](evidence.md#x04-完整-loop-首-delta-后-return-与-abort-的账单和持久边2026-10-18)：AgentLoop.ts:175-196,266-274、streamModelResponse.ts:35-57、completeAbortedResponse.ts:25-38、createSidecarAgentTurnCapabilities.ts:142及accounting wrapper43-80与真实Qwen/cleanup gate/独立pending和文本receipt共同核对。return/abort语义分列、只有abort单文本提交，无Session/domain/transport或全树drain覆盖；原read/partial保持。

补[X04公开端口stream/settle身份](evidence.md#x04-复制-prepared-的-stream-与账单消费者边2026-10-18)：hostModelInvokerPort.ts:78,119-178,250-266、sidecarDefaultModuleDispatcher.ts:69-98,124-164、AgentLoopRequestPreparation.ts:54-66及LoopPluginRuntime.ts:364-366与三态真实Qwen/独立日志共同核对。浅复制保留stream/settle身份但失去materialize context；clone控制组身份丢失而HTTP0。仅这些调用边read/partial，不增加默认Loop物化、取消/断连或Context恢复覆盖。

补[stdio插件普通子进程](evidence.md#sidecar-退出后的插件普通子进程与人工清理边界2026-10-18)：实际Gateway/default stdio dispose后直接child退出、插件Node spawn后代仍PPID1/端口可达，人工清理后才消失；核对stdioAgentLoopSidecarConnection.ts:129-140直接child关闭边及M07未返回instance。只增资源树局部反例，不登记执行provider/nsjail/内置工具通过或新问题，X02/UNI保持partial。

补[默认stdio SIGKILL升级](evidence.md#忽略-sigterm-后默认-stdio-升级-sigkill2026-10-18)：stdioAgentLoopSidecarConnection.ts:10,129-140第二段等待直接观测，SIGTERM后真实listener/child存活，5002ms后SIGKILL。合法cancelled先于kill、8条恢复accepted但无instance dispose，仍仅child资源边read/partial，不验后代/外部资源/TCP/全树drain或关闭M07/X02/UNI。

补[create不返回的stdio fallback](evidence.md#create-持续不返回时的默认-stdio-终止边界2026-10-18)：实际wire核对stdioAgentLoopSidecarConnection.ts:10,129-146默认5000ms后SIGTERM；合法cancelled在前、child死亡在后，真实listener随进程关闭但没有instance dispose。8条domain/Context accepted仅业务恢复，M07/X02/UNI及全资源drain不升级，SIGKILL分支未运行。

补[Gateway初始化中dispose](evidence.md#完整-gateway-初始化中-dispose-与迟到实例真实-listener-释放2026-10-18)：LoopPluginRuntime.ts:49-75、AgentLoop.ts:143-196、stdioAgentLoopSidecarConnection.ts:129-146、LocalGatewayLifecycleBundle.ts:34-87与实际cancel/final、迟到单dispose、真实TCP listener关闭、8条正式恢复共同核对。只覆盖放行发生于abort后/dispose返回前的受控插件，E-04拒绝与交付屏障分列，不提升M07/X02/UNI状态或声称TCP sidecar/全树drain通过。

补[正式SDK start/handle消费](evidence.md#正式-sdk-发起运行后的-unknown-消费与精确重试2026-10-18)：SDK client.ts:1177-1234/3082-3135/3394-3479、InProcessGateway.ts:758-775、GatewayInteractionCoordinator.ts:75-83、GatewayWsConnection.ts:35-60按实际WebSocket/default stdio输入共同核对。handle failed、get completed/model_error、result scope报错与ledger unknown分列；精确SDK重试零执行零写，仅所列调用边read/partial，不扩为SDK全部、冷重连或共同验收。

补[插件升级拒绝旧state](evidence.md#插件升级拒绝旧状态后的缓存替换2026-10-18)：LoopPluginRuntime.ts:49-105/343-349、AgentLoop.ts:184-196、server.ts:345-389/741、client.ts:420与同Gateway三次wire/消费者共同核对，v1→v2拒绝→空state新run；合法failed与factory unknown分列。仅这些路径read/partial，无迁移/旧缓存保留或冷恢复验收，不升级M07/UNI-07。

补[插件状态实际冷重开](evidence.md#插件状态同-gateway-续传与冷重开重置2026-10-18)：AgentLoop.ts:184-196 snapshot、server.ts:741 final pluginState、client.ts:257,368,420内存续传、1084-1101持久terminal及sessionOperationLedger.ts:316-323恢复字段共同核对。同Gatewaycount1→2、冷create无state/count1，仅所列路径read/partial；不把该本地状态当持久owner，不升级M07/UNI-04/06/07/08。

补[正式SDK三态冷查询](evidence.md#三场景冷重开的正式-sdk-查询边2026-10-18)：packages/sdk/src/client.ts:3414-3479的runs.get/observe/result与实际冷Gateway/持久events共同核对；get/observe与Gateway一致，result旧/新均run_not_found，符合E-05既有project scope缺口。只增强UNI-06/08与D/E投影消费边，不登记完整SDK、ACP或模型provider验收；原unknown保持。

补[三场景独立Gateway冷重开](evidence.md#插件失败与-sigkill-的独立-gateway-冷重开2026-10-18)：B新reader/实际Gateway consumer在原local.dispose/WS关闭后按同storage重建；runGet/runEvents/精确旧submit零执行零写，新submit新binding成功、正式domain/Context/pairing accepted，原unknown保持。只增强替换/重启与UNI-03/05/06/08局部证据，不等同旧operation协调、原宿主进程SIGKILL或真实effect/模型任务恢复。

补[同Gateway探针真实accepted SIGKILL](evidence.md#完整-gateway-accepted-后真实-stdio-sigkill-对照2026-10-18)，以实际stdout EOF/child exit signal与同operation无final，核对stdioConnection.receive/exitBeforeTerminalError→client unknown→Host/Gateway普通error。与factory failed final/status failed的两批做同入口对照；本批无plugin import/provider/tool、未查死child status，不推广为执行后效果恢复、X08或生产部署通过。

补[原sidecar status/host ledger共同核对](evidence.md#插件漂移原-sidecar-status-与宿主-ledger-共同核对2026-10-18)：读取server.ts:556-571按requestId查operation snapshot，B探针failed final后主动发送现有status；同request/operation的server failed与host unknown/Gateway model_error并列实测。未改生产控制请求/terminal逻辑，不把诊断注入当默认协调；startup/disk drift两态局部证据增强UNI-05/06/08，真实effect/EOF及其余X条件不升级。

追加[factory failed final实际wire](evidence.md#插件漂移-failed-final-的实际-stdio-wire2026-10-18)：version/entry两态同operation/request/stream的execute/accepted/final原文与host ledger、Gateway事件并列；final先于host stdin-end及child正常exit。旁录只在B探针观察spawn/stdin/stdout、原写入直接委托，不改wire/factory，不注入status查询。补M07/M10与D X12共同边的UNI-05/06/08局部证据，未覆盖sidecar实时status、真实EOF/崩溃、provider任务或完整共同验收，partial/blocked/open保持。

补[双方符号与共同复验条件](joint-verification.md)，以五条X边的实际函数、原operation/receipt/Context身份和双方输出细化四场景/UNI。新增只读核对范围为该矩阵所列符号，不登记A/C/D/E整模块覆盖或共同签认，不新增运行通过项；全部既定partial/blocked/open保持。

X09真实TCP sidecar/远端provider宿主崩溃补 `B_HOST_STEER=1`：receipt/entry seq17可独立查询，inbox insert/claim后无Steer apply、turn_result或operation terminal，旧ledger incomplete；原status仍running，replacement owner-death后旧run被标interrupted。`resumeAgentSession` 原turn在runtime/连接/model/tool前 duplicate_turn_start（仅session_started，17→18 metadata）；两个新operation实际HTTP200/execute1且不含Steer，旧facts/receipt/inbox保持。只读覆盖 `reproduce-host-crash.md` 相关 `resumeAgentSession.ts:62-135`、`AgentSession.ts:181-213`、`TurnRunner.ts:274-345`、`SessionDomainValidation.ts:112-119`、`AgentTranscriptProjections.ts:88-195`、`sessionOperationLedger.ts:34-56` 及 sidecar status/execute 调用边，状态仍 read / partial。详见[evidence](evidence.md#x09-真实-tcp-sidecar-宿主崩溃后的-steer-保存与原生-session-admission2026-10-18)。

X09完整Gateway保存后在途host SIGKILL补78520：原receipt/entry seq41可独立查询，旧ledger incomplete/turn_result0；恢复run interrupted/revision14、同请求精确重放原12事件且日志模型0，服务端final result_unknown不进入client事件迭代。新turnHTTP非system18精确replay加input，Steer正文0，41→65/restore65；旧receipt/query/facts/字节前缀不变。stdio宿主死后5秒仍存活，由探针清理，不计drain。新增只读TranscriptReplay.ts:1-14、AgentTranscriptProjections.ts:88-105,146-181、RunRegistry.ts:285-300、InProcessGateway.ts:889-904、GatewayWsConnection.ts:148-173、GatewayWsClient.ts:220-232，均为调用边read/partial；本组未直接量测sidecar Context或原client最终事件。四场景替换、UNI-03/05/06/07/08局部增量见[evidence](evidence.md#x09-完整-gateway-steer-保存后宿主崩溃2026-10-18)，全部既定状态保持。

X09保存后主动dispose补23918/59240两组：保持连接的client收到完整15事件，原receipt单保存、ledger cancelled/aborted/messages18、宿主error/model_error及applied/unapplied0。59240在resolve回调首次await前采样project disposed/lease0、stdio22684不存在；23918仅延后采样，不追溯升级。独立Gateway精确查询/重放旧失败、日志模型0，新turnHTTP精确replay加input且旧事实保持。只读复核src/cli/LocalGatewayLifecycleBundle.ts:30-87的dispose/disposeResources/disposeStep，仅read/partial；catch仅warn，局部PID/租约不能替代全树drain，也未直接测量本组sidecar Context。四场景卸载及UNI-03/05/06/07/08增局部证据，B-X09-001及全部状态保持，见[evidence](evidence.md#x09-完整-gateway-steer-保存后主动-dispose2026-10-18)。

X09完整local公开入口新增45493正常/90947保存后WebSocket断连两组：原receipt单保存、正常单applied/success；断连cancelled ledger/messages18、宿主error两诊断、Gateway completed(model_error)/15事件，applied/unapplied0。重连/独立Gateway同请求完整重放、日志模型0，新turnHTTP精确replay加input，旧query/receipt/ledger及字节前缀保持。只读RemoteGateway.ts:174-179、GatewayWsConnection.ts:40-64,148-173,276-281、InProcessGateway.ts:889-908,1569-1582,1623-1629,1800-1825、SessionRouter.ts:307-315、run/RunRegistry.ts:242-264、JsonlTranscriptWriter.ts:93-120、CommitReceipt.ts:54-95；仅这些调用边read/partial，不以本组Gateway公共证据代替sidecar Context内部测量。推进四场景运行断连/已结束宿主替换及UNI-03/05/06/07/08，所有既定状态保持，见[evidence](evidence.md#x09-完整-local-gateway-steer-保存后真实断连与重启2026-10-18)。

状态：`read` 表示当前 worktree 已逐行读取所列范围；`partial` 表示实现读完但跨边/环境证据不足；`blocked` 表示关键共同场景或真实环境未验收。行号以本轮读取工作树为准，后续源变更会使对应覆盖失效并要求重审。

| 责任单元 | 实际代码范围与符号 | 状态 | 关键契约/边界 |
| --- | --- | --- | --- |
| M05.a/b/c | `src/agent/runtime/context/ContextStore.ts:1-185`：类型、`freezeDeep`、`ContextStore` constructor/snapshot/messages/receipts/reserve/validate/apply/validateSources；`validateToolProjection`、`validateCompletedToolProjection`；`src/agent/runtime/context/loopContext.ts:1-187`：WeakMap 绑定、append/recover/Steer/compaction/persist/replace 全部函数及 catch/finally | read / partial | ContextStore 是唯一 Context owner；revision/reservation、深隔离、source mapping、mutation receipt、unknown fail-closed；M04 保存与 M05 应用分离 |
| M06.a/b/c | `src/agent/loop/AgentLoop.ts:70-453`：构造、run 初始化、阶段循环、模型/工具/恢复/完成路径及 finally；`src/agent/loop/RunContext.ts:1-23`、`TurnFinalizer.ts:1-87` | read / partial | 阶段顺序、Loop 额度、取消/终态与 M16 close-pairs 分离；宿主 finalization 未在本组重复验收 |
| M07.a | `src/agent/loop/plugins/LoopPluginRuntime.ts:23-105`：entries、initialize、ordering、inventory、subscribe；`plugins/ordering.ts`、`loader.ts`、`assembly.ts`、`createLoopComposition.ts` | read / partial | apiVersion/依赖/排序/实例装配；同runtime失败重试、无hook重入、迟到create跨signal反例已复现，生产composition与跨owner共同门禁未通过 |
| M07.b/c | `LoopPluginRuntime.ts:107-377`：dispatch、executeInternal/executePlugin、effect 校验/派发、observe/finish/snapshot/dispose、abortable/bounded；`plugins/builtin/policyPlugin.ts:1-88`、`recoveryPolicies.ts:1-98`、`hostAdapters.ts:1-76` | read / partial | snapshot 只读、effects 唯一应用入口、失败/取消/迟到 cleanup、观察非权威；插件不能直接 writer/provider |
| M08.a/b/c | `src/agent/loop/compaction/compactionSupport.ts:1-113`；`plugins/builtin/compactionPolicy.ts:1-167`；`src/agent/loop/tools/toolBatchStages.ts:1-127` 中压缩/提交相关路径；`tests/session/compaction-*.spec.ts` 及 `tests/context/compaction-*.spec.ts` 测试调用侧 | read / partial | M07 判阈值；M08 组织候选；M04 commitCompaction 后 M05 apply；未知/取消/保存后投影失败不能盲重试 |
| M06/M07 recovery | `src/agent/loop/recovery/LargeFileRepair.ts:1-313`；`ModelRecoveryContext.ts:1-96`；`ModelRecoveryState.ts:1-20`；`modelErrorRecovery.ts` 全文件；`modelRecoveryMessages.ts`、`outputBeforeCommit.ts`、`outputBeforeStop.ts`、`outputTokenRetry.ts`、`responseIntegrity.ts`、`toolFailureRecovery.ts`、`types.ts` 全文件；`src/agent/loop/model/AgentLoopModelState.ts:1-252` | read / partial | 恢复次数/提示/输出额度是 run 或 session policy 状态；不直接保存 Context/Transcript；retry/stop 交回 M06，provider attempt 归 M12 |
| M07 assembly/protocol | `src/agent/loop/plugins/assembly.ts:1-36`；`config.ts:1-56`；`createLoopComposition.ts:1-86`；`loader.ts:1-49`；`ordering.ts:1-6`；`protocol.ts:1-86`；`services.ts:1-16`；builtin modelCalibration/structuredOutput 全文件 | read / partial | preset/manifest/JSON state/依赖排序/服务注入；未实现 manifest wire、跨进程插件状态迁移和生效回执保持 pending |
| M08 overflow | `src/agent/loop/compaction/stopAfterCompactionOverflow.ts:1-38` | read / partial | overflow 只产生停止候选和状态；不执行二次压缩、不拥有 Context/Transcript |
| M10.a | `src/agent/session/SteerMailbox.ts:1-200` 全部类型、start/enqueue/cancel/drain/drainOrClose/claim/ack/close/finish/serialize | read / partial | mailbox FIFO、durable-first、claim/ack/close 一次、取消竞争和未应用回收 |
| M10.b/c | `src/agent/turn/TurnSteerDelivery.ts:1-77`；`src/agent/modules/steer/HostSteerCommit.ts:1-58`；`src/agent/modules/steer/SteerLifecycle.ts:1-32`；`src/agent/modules/steer/applySteerMessages.ts:1-20`；loopContext Steer 路径 | read / partial | 目标为保存/投影/确认一致；当前 ack 先于 project，异常后重试可记 applied 而不重投影，见 A-STEER-001 组合反例；原 receipt 保留，普通消息不二次保存 |
| M11.a/b/c | `src/agent/loop/model/AgentLoopRequestBuilder.ts:1-236`；`AgentLoopRequestPreparation.ts:1-80`；`modelRequestAssembly.ts:1-92`；`src/agent/request/DefaultRequestPolicy.ts:1-76` | read / partial | 读取 Context snapshot、canonical 规范化、工具/提示/media 投影、prepared/request 冻结、retry 独立快照；M12 实际 provider 侧由 C 组负责 |
| M16.a | `src/agent/loop/tools/projectToolResults.ts:1-99`；`applyToolResultMessages.ts:1-57`；`toolBatchStages.ts:67-127` | read / partial | 原始工具结果与模型可见消息 recordKind 分离；体积/补充消息投影后由 M04 保存、M05 应用 |
| M16.b/c | `src/agent/loop/CommitLedger.ts:1-59`；`ensureToolResultPairing.ts:1-68`；`completeAbortedResponse.ts:1-36`；`TurnFinalizer.ts:59-86` 相关关闭调用 | read / partial | pending pair 台账、真实结果优先、取消/关闭补偿、保存失败禁止盲补偿；额外 orphan result 风险见 B-M16-001 |
| X02 | M07 `LoopPluginRuntime.applyEffect/dispatch` → M05 `ContextStore/loopContext` → M06 `AgentLoop` | read / partial | JSONL六态、完整Loop/宿主五态及超时旧hook迟到effect隔离有证据；普通error与unknown重放差异保留；同runtime重入失败已有三态反例，资源drain及共同验收未通过 |
| X03 | M07 `compactionPolicy`/M08 `commitContextCompaction` → M04 persistence → M05 apply | read / partial | 真实summary SIGKILL、manual/auto admission/取消及handle复用有证据；保存后sidecar apply注入异常，原生storage重启恢复snapshot与HTTP精确匹配、原receipt不重写。manual真实保存后typed unknown仍返回failed/落error，补A-COMPACT-001；auto迟到丢弃后pending bracket/宿主退出B-X03-001。独立恢复原auto ID拒绝且模型0，但先发session_started/新增metadata；新turn成功后旧bracket仍无终态。完整Gateway auto首delta主动dispose两态单failed/aborted、stdio退出及project disposed/lease0，原5事件跨重启重放/日志模型0。保存后dispose81632另直接观测原commit pending取消delete true、同键迟到成功响应get false；子进程Context未apply，宿主snapshot3/receipt保留，恢复HTTP精确采用snapshot。Router取消检查仍在，不关闭迟到反例；unknown权威核对、跨owner并发及共同验收仍缺 |
| X04 | M05 snapshot → M11 builder/preparation → M12 `ModelInvokerPort.prepare` | read / partial | opaque来源反例引用C既有P1；默认sidecar Loop复制prepared后预算物化绑定失败B-X04-001。额外原对象public-port TCP四态仅补传输边，默认路径物化/generation及共同验收未通过 |
| X08 | M16 `CommitLedger`/pairing → M04 writer → M05 projection | read / blocked | 默认scheduler/内置写断线及取消反例、额外orphan成功domain/错误projection有证据。真实追加SIGKILL后原生storage高层resume先拒原turn，新turn失败并补错误结果，再次新turn成功但HTTP只含占位，旧unknown未结算。当前默认 scheduler replacement 复跑进一步见真实 permission/effect 各1、旧 operation `result_unknown`、old retry duplicate/execute0、new retry 单错误补偿、new_again HTTP200 且工具不重执行；工具模式 `B_HOST_LIVE_OWNER=1` 两次真实 provider/TCP 复跑也确认唯一 durable `tool_result`/文件只写一次。listener close/reopen 两态又显示：cancel 后 sidecar `settled=1/cancelled` 而 host 仍 `result_unknown`，deadline 后 sidecar `settled=1/DEADLINE_EXCEEDED` 而公开 status 为 `resolving`；两态 trace 均因 producer end 缺失不可重建，Context completed pairing 仍拒绝未配对 call。以上都是同storage admission、unknown、listener/pending 与不重复执行的局部证据。B-M16-001/B-X08-001、unknown reconciliation、旧operation结算、业务drain及共同验收未完成 |
| X09 | M10 mailbox/delivery → M04 receipt → M05 apply → M10 ack | read / partial | 正常断线单保存/applied；保存后cancel有B-X09-001清理/终态分歧。49836直接观测原pending取消删除、迟到receipt get=false、Context rev1/messages2/steers0、ack0及close非法discard；59247丢响应重连相同Context/清理结果，未观测迟到get或cancel ack。90214及当前 `B_STEER_NO_CANCEL_BASELINE=1` 对照均见 receipt 关联 apply/revision1→2、ack=true，当前正对照进一步见 pending `set→get→delete`、mailbox `claim→ack→close`、最终 Context revision3/messages4/steers1。宿主存活写error后新进程真实HTTP含原item一次；宿主SIGKILL无turn_result时高层恢复跳过原item，receipt可查但HTTP不含它。新增 `B_HOST_LIVE_OWNER=1` Steer与工具两模式及当前复跑：第二 owner 均只追加metadata并命中 `duplicate_turn_start`，工具模式唯一 `tool_result`/文件一行且无新 inbox mutation，domain inbox为空；replacement 交叉复验 81618/81626/81627 又直接见 durable Steer `claim` 后无 Context apply/ack、mailbox discard 被拒、旧 operation `result_unknown/SIDECAR_INSTANCE_RESTARTED`，新 operation HTTP 只出现一次 Steer；旧operation结算、mailbox/迟到响应、A-STEER-001及共同验收仍缺 |

X09本轮只读补核对ContextStore.ts:53-145、loopContext.ts:13-99、hostTurnCallbacks.ts:23-65、agentLoopSidecarServer.ts:136-145,486-514、HostSteerCommit.ts:20-58、SteerMailbox.ts:107-149、TurnSteerDelivery.ts:32-48,73-77、TurnRunner.ts:350-360,385-390,572-622、SessionDomainValidation.ts:98-109,486-498。原close仅调用一次、缓存拒绝Promise被正常/catch/finally复用，两诊断不等于两次discard。真实provider三态只补运行断连与UNI-03/05/06/07/08局部事实，独立完整replay新turn不替代高层resume或原operation结算，详见[evidence](evidence.md#x09-保存后取消的-pendingcontext-与-mailbox-直接观测2026-10-18)。全部模块/UNI/X及六项open状态保持。

不属于本组的 M12/M14/M15/M17/M19/M20/M21 生产内部只按上述调用边核对，未登记为本组已审。目标文档中未实现的 SDK/ACP/真实 nsjail 能力不以源码存在或 stub 测试关闭。

X03原auto ID恢复重试补读：AgentHandle.ts:73-92、AgentSession.ts:181-213、TurnRunner.ts:274-299,340-342,826-834、SessionDomainValidation.ts:115-118及SessionMetadataStore.ts:80-96。公开submit先发session_started，重复ID在startTurn拒绝，异常finally仍reappendTail；真实复跑仅追加一条metadata、模型0且旧日志前缀不变。新turnHTTP精确恢复后旧compaction/turn仍无终态；只登记上述调用边read/partial，不扩大为完整session恢复或UNI验收，详见[evidence](evidence.md#x03-迟到-auto-summary-失败后的原-id-重试与旧-bracket2026-10-18)。

完整Gateway preset/断连补读：loadPilotConfig.ts:164-168、plugins/config.ts:1-30、SessionAgentConfigBundle.ts:154-159及SessionContextRuntimeBundle.ts:102-110；RouterRuntime.ts:1149-1207的summary signal传递/逐事件取消检查、durableContextRuntime.ts:110-116及AgentSessionEventRecorder.ts:318-357的bracket关闭；RunRegistry.ts:246-262、InProcessGateway.ts:889-908的领域状态映射/同请求回放。上述调用边read/partial；默认minimal无auto事实，显式legacy正常signal及省略底层signal两态均compaction_failed/aborted、重连及跨进程完整持久重放/日志模型0，恢复HTTP精确匹配。没有迟到summary完成，不能关闭B-X03-001、X08或UNI-08；详见[evidence](evidence.md#gateway-minimallegacy-压缩配置与真实-websocket-断连2026-10-18)。

完整Gateway auto summary宿主崩溃补读：RunRegistry.ts:285-308、sessionOperationLedger.ts:34-51、GatewayWsConnection.ts:157-173、GatewayWsClient.ts:220-232及SessionRuntime.ts:143-152。真实首delta崩溃后原compaction started/operation accepted保留，run interrupted/同请求3事件回放且日志模型0，服务端final/result_unknown未push给client；新turn成功后旧ledger incomplete/旧bracket无终态。完整record/events、原日志字节前缀和HTTP恢复分别核对，仅上述调用边read/partial；沿用D既有X12，X03 partial/X08 blocked/全部open保持，详见[evidence](evidence.md#x03-完整-gateway-auto-summary-首-delta-宿主崩溃2026-10-18)。

## 本轮补读的接线证据

2026-10-19补[逐机制复用登记](mechanism-reuse.md)，实际核对Context/桥接/提交memo、Loop/插件/恢复/压缩、Steer两层缓存、prepared绑定、配对账本，以及工具scope/transport/timeline/observation调用边。表内列出的创建/写入范围为read/partial；未读分支、相邻内部实现、全资源释放和行为门禁不因表格齐备计通过。

以下文件补充 host、sidecar、权限、调度和生命周期接线；它们用于确认责任边界，不把调用侧目录覆盖算作模块验收。

| 接线面 | 实际代码范围与符号 | 结论/限制 |
| --- | --- | --- |
| Loop 输入与宿主回调 | `src/agent/loop/AgentLoopInput.ts:16-82`；`src/agent/modules/turn/hostTurnCallbacks.ts:23-130`；`src/agent/turn/HostTurnUnitRuntime.ts:25-85` | Host 只注入窄回调和 receipt；host lifecycle 按 stage 排序、失败后跳过后续单元。宿主生命周期和跨进程失败仍需共同场景。 |
| Composition/插件装配 | `src/agent/loop/plugins/createLoopComposition.ts:23-75`；`assembly.ts:11-35`；`loader.ts:12-48`；`ordering.ts:4-6` | production composition 创建 request/preparation/runtime，loader 校验插件 id/version/apiVersion，ordering 交给统一 lifecycle 排序；无跨进程 manifest 状态迁移验收。 |
| Context host/durable adapter | `src/agent/modules/context/hostContextRuntime.ts:25-110`；`durableContextRuntime.ts:23-121` | adapter 只序列化调用、绑定 step/compaction operation 并记录 durable fact；不取得 Context 写入权。真实 persistence/重启未验收。 |
| 权限/工具 Port | `src/agent/modules/capability/hostToolPort.ts:50-131,134-311`；`durableToolPort.ts:4-23`；`toolSchedulerAdapter.ts:10-22` | 权限与执行分离；批次结果按输入位置校验；取消和 `result_unknown` 传回调用方；未完成真实 provider/执行世界共同复验。 |
| 调度器 | `src/tool/scheduler/ConcurrentToolScheduler.ts:14-63` | concurrency-safe calls 并行、其余顺序执行、结果按原位置归并；scheduler 不拥有 Context、receipt 或终态。共享 scheduler 的 production scope 仍需装配审计。 |
| Sidecar transport | `src/agent/modules/transport/agentLoopSidecarServer.ts:77-240,420-484,571-620,629-738`；`agentLoopSidecarClient.ts:77-141,650-737,742-980` | server 以 operation ledger、stream replay 和 identity 处理取消/断连；client 校验 module/instance/sequence，最多一次 reconnect；fixture-provider stdio/TCP 子进程正常路径已 2/2，显式 resume 的真实模型/只读结果重放已有局部证据。accepted EOF 的 unknown 向宿主普通 error 降级见后文，不宣称全面 fail-closed 或共同验收。 |

## 逐函数补齐的遗漏入口

| 责任单元 | 实际代码范围与符号 | 边界与复验条件 |
| --- | --- | --- |
| M05 commit bridge | `src/agent/runtime/context/loopContext.ts:9-187`：`bindLoopContext`、`appendLoopContext`、`rememberContextCommit`、`recoverCommittedProjection`、`commitLoopSteer`、`commitContextCompaction`、`persistLoopMessage`、`persistProjectedLoopMessage`、`replaceLoopContext` | reservation 在 host save 前取得、receipt 确认后转移/应用；unknown 和 failed projection 均 fail closed；需跨重启 receipt/投影共同复验。 |
| M06 commit kernel | `src/agent/loop/LoopCommitUnitRuntime.ts:8-111`；`src/agent/loop/RunFinalization.ts:1-79`；`TurnFinalizer.ts:1-87`；`completeAbortedResponse.ts:1-37` | M06 负责阶段/终态投影和 receipt unit 调用，不拥有 writer 或 Context；取消/失败仍需 close-pairs 排空，宿主 finalization 不在 B 内部验收。 |
| M06 tool execution boundary | `src/agent/loop/tools/toolExecution.ts:17-115`；`toolBatchStages.ts:21-127`；`collectToolCalls.ts:1-16` | M14 ToolPort 产生执行事实，M06 负责 event pump 和 stop 边界；执行已发生后先投影/保存结果，再接受插件 stop/retry。取消、迟到 worker 和原始结果 observer 需 X08 共同复验。 |
| M16 pairing/projection helpers | `src/agent/loop/tools/ensureToolResultPairing.ts:5-68`；`projectToolResults.ts:1-99`；`applyToolResultMessages.ts:1-57` | `ensureToolResultPairing` 为缺失 call 补错；`projectToolResults` 分离主结果/补充消息并保留 toolCallId；`applyToolResultMessages` 交给 Context budget 后保存并 apply。剩余 orphan/duplicate result 的静默丢弃见 B-M16-001。 |
| M11 request ports | `src/agent/loop/ToolContextPort.ts:1-7`；`RequestPolicyPort.ts:1-9`；`AgentLoopRequestBuilder.ts:1-236`；`AgentLoopRequestPreparation.ts:13-80`；`modelRequestAssembly.ts:10-92` | 端口只提供输入候选和 canonical/frozen request；M11 不写 Context、不重试 provider；retry snapshot、provider attempt 和真实 provider 仍属 C/M12 共同验收。 |
| M10 Steer delivery | `src/agent/turn/TurnSteerDelivery.ts:1-77`；`src/agent/modules/steer/HostSteerCommit.ts:7-58`；`SteerLifecycle.ts:3-32`；`applySteerMessages.ts:6-20` | 保存 receipt 后才 authorize；delivery 内先 ack 再 project，异常后第二次 confirm 可跳过 project 却记 applied。原 receipt 独立读盘可查；sidecar disconnect、Context revision 和 mailbox reopen 仍未共同验收。 |
| M08 overflow/compaction support | `src/agent/loop/compaction/compactionSupport.ts:10-113`；`stopAfterCompactionOverflow.ts:12-38`；`plugins/builtin/compactionPolicy.ts:1-167` | 候选标记 replacement metadata，保存失败转 fatal/unknown；overflow 仅生成 stop，不二次压缩；并发压缩和 manual/auto 竞争需 X03 复验。 |

## 断连能力与资源边界补读（2026-10-17）

| 调用边/实际阅读范围 | 核对结果 | 状态/限制 |
| --- | --- | --- |
| `agentLoopSidecarClient.ts:480-685,685-741,740-980,990-1070,1110-1210` | reconnect检查stream/binding/协商/次数；完成response缓存复用；cancel依声明单次发送 | read / partial；独立sidecar非幂等追加/Steer断连、SIGKILL替换拒绝旧execute已有局部证据；取消出现B-X08-001，未知结算与共同验收未关闭 |
| `agentLoopSidecarServer.ts:55-244,550-738,805-830`；`src/cli/pilotdeck-agent-loop-sidecar.ts:1-46` | server 默认禁用 resume/ack；CLI 未注入 capability override；默认控制请求显式拒绝；detach 仅移除连接映射，不能推导业务已 drain | read / partial；默认 CLI 与显式 fixture 的行为条件分开，未验收业务卸载 |
| `tcpAgentLoopSidecarConnection.ts:1-204`；`tcpAgentLoopSidecarServer.ts:1-81` | connection close 关闭 readline/socket，reconnect 建新连接；TCP listener close 销毁 accepted sockets 并等待 listener close | read / partial；socket/listener 释放不证明 sidecar active execution、pending host call 或 provider stream 已结算 |

这些补读只登记所列函数和范围，不证明 B 全部入口已无遗漏，也不改变任何 M/UNI/X 边状态。

## X03 子进程恢复测试接线补读（2026-10-17）

逐行读取 `tests/agent/session/native-compaction-process-recovery.spec.ts` 与 `native-compaction-process-recovery-worker.ts` 全文件，确认 ready-file 先于 kill、before/after compact boundary、failure/cancel 和新恢复进程请求的断言。直接 `.js` child 启动缺 loader；继承 tsx 后原单项 1/1 通过。此为测试调用侧 read / partial，不新增生产函数覆盖，不把 fixture 恢复升级为真实 provider 或 X03 共同验收。

2026-10-18 恢复续审再次读取两文件全体并构造内存模型替换：真实Qwen summary/后续请求下before/after SIGKILL，独立恢复请求精确匹配原history/已存snapshot；模型404失败尝试单列。新增行为仍为read/partial，不关闭compaction unknown、并发和投影恢复门禁。

## 独立 sidecar 四场景与 X09 补读（2026-10-18）

读取 `tcp-sidecar-transport.spec.ts:1-550,1078-1125,1231-1299` 的reconnect/restart/Steer调用侧；`pilotdeck-agent-loop-default-factory.ts:1-220`；client `395-423,750-864,900-1005,1100-1167`；server `85-170,800-835`；TCP server全文件与connection `1-112`；`AgentSession.ts:290-331`；`TurnRunner.ts:350-405,460-508`；`TurnSteerDelivery.ts:1-77`、`HostSteerCommit.ts:1-58`、`hostTurnCallbacks.ts:1-125`。登记实际接线阅读，不宣称外组全覆盖。

独立child真实provider/临时append证据覆盖启动能力缺失、运行断线、SIGKILL替换与listener关闭；恢复child读取实际operation记录拒绝旧execute，新scope可用。capabilities漏runtimeCommitReceipts造成双保存的对照已定位并修正探针声明，不归为TCP重复执行。X09 persist_steer响应丢失后单保存/单applied及第二请求包含原item亦已实跑。代码未修，所有M read/partial、X08 blocked、X09 partial、UNI partial/blocked和两个P1 open保持；见evidence对应节及两份可复跑Markdown。

## Session 恢复门禁补读（2026-10-17）

2026-10-18 X09增量读取`SessionDomainValidation.ts:88-113,465-503`、`SteerMailbox.ts:100-165`、`TurnSteerDelivery.ts:1-77`、`HostSteerCommit.ts:1-58`、`TurnRunner.ts:560-625`。durable inbox消费与内存claimed的清理分歧由真实取消两态补证，登记B-X09-001；新进程完整JSONL真实续跑不证明原turn交付完成。仅增加这些范围的read/partial，不登记M04/M19全模块覆盖。

X03 admission补读`AgentHandle.ts:1-175`、`AgentSession.ts:108-140,176-245`、`ManualCompactionController.ts:46-150`、`AutoCompactionPolicy.ts:1-50`、`CompactionOrchestrator.ts:1-200`及原worker39-145/176-245。真实manual/auto summary首delta执行三入口拒绝，独立恢复对应快照；仅该范围read/partial，不把M19/M20 admission或Context压缩全部函数列为本组验收。unknown另读`sessionOperationLedger.ts:1-300`及client608-652，未推定receipt可结算Loop。

X02/启动增量再次读取`AgentLoop.ts:90-194`、`LoopPluginRuntime.ts:23-110,110-180,215-296,330-410`、`createAgentSession.ts:1-100`、`AgentLoopRuntimeFactory.ts:1-34`及`AgentSessionRuntimeBundle.ts:190-224`。完整Loop/宿主故障、create中途失败与迟到清理有可复跑局部证据；没有跨owner共同签认或重入修复，不升级M07/X02/UNI。

父53745补旧hook忽略abort至cleanup预算耗尽，原生drained=false；下一run完成后才释放旧gate，旧effect未保存。证明单路径隔离，不证明旧资源已drain。默认scheduler增量读取`AgentSessionScopeBundle.ts:1-160`、`ToolRuntime.ts:1-440`、`PermissionRuntime.ts:1-175`、`ConcurrentToolScheduler.ts:1-63`、`toolSchedulerAdapter.ts:1-33`、`ToolRegistry.ts:1-85`、`durablePermissionAudit.ts:1-112`，路径按各模块实际目录定位。父54741正常/断线与父55294取消两态均经默认装配；后者仍有B-X08-001，不再将scheduler整体概括为未跑。内置工具/权限deny/交互/nsjail仍缺，仅记相邻调用范围read/partial。

父56820补默认scheduler启动缺失/替换/listener关闭：旧operation unknown、host error、domain成功result与模型pending并存，独立旧retry不重发execute；listener仍active1/settled0。父57348显式deny正常/断线对照：check1/execute0/文件ENOENT、单isError结果、deny审计、Context配对及独立trace查询通过。`PermissionRuntime.ts`实际路径为`src/permission/decision/PermissionRuntime.ts`，scope为`src/agent/session/AgentSessionScopeBundle.ts`；权限交互/撤销、内置执行world/nsjail和共同条件未通过。

父58092补原内置write_file/default NodeFs正常/断线及写后cancel四态：前两态单execute/结果，后两态仍复现B-X08-001两补偿/零结果。读取`src/tool/builtin/writeFile.ts:1-190`、`filesystem/writePermissions.ts:1-76`及PermissionRuntime的acceptEdits优先规则；包装未替换原execute/validateInput，权限由workspace acceptEdits规则allow。仅内置写局部路径read/partial，不覆盖工具全集、权限交互/撤销或nsjail。

父60023完整JSONL恢复使用真实provider配置，不再故意throw；两态分别prepare前及requestRouted配对失败，HTTP均0。父61096/61302及独立reader61115/61389的X04 opaque/无变换真实HTTP对照补读`AgentLoopRequestPreparation.ts:30-80`、`LoopPluginRuntime.ts:300-305,374-377`、`TraceStore.ts:208-252`。canonical/实际HTTP/invocation一致但opaque sources仍指原Context，query错误标记可重建；引用C既有P1，不新增B重复ID、不升级X04/UNI。

X03父61947/62194补真实manual取消/迟到完成及同handle复用，父62663严格auto迟到取消失败、62849独立JSONL/真实新进程恢复、63116正常signal对照。读取`ManualCompactionController.ts:70-155`、`AgentHandle.ts:73-198`、`LoopPluginRuntime.ts:197-225`、`eventPump.ts:12-35`、`durableContextRuntime.ts:32-125`、`AgentSessionEventRecorder.ts:318-385`、`TurnRunner.ts:467-640`和`SessionDomainValidation.ts:305-343`。只读调用边，登记B-X03-001下游pending bracket，不将M03/M04整体列为B覆盖，也不关闭C既有auto late summary问题。

入口纠正：61947/62194实际session.compact，未预约handle维护slot；63817改handle.compact后迟到取消、同handle新turn及独立恢复才证明该slot释放。63875补正常auto取消完整终态，completed/status compacted与boundary0/turn aborted并存，不能称replacement已保存；语义仍待共同核对。

维护增量读取AgentHandle.ts:73-175,218-404及AgentSession.ts:140-160,180-295，核对followup的admissionTail、queued pump、whenIdle、dispose先draining再等admission/active/pump。父66310/66487真实summary期间两followup未admit、取消维护后FIFO各成功一次；父66370/66464真实summary期间dispose先拒绝三入口、维护退出后disposed，两组正常signal/故意忽略signal对照均独立恢复匹配历史。只支持本地handle，非跨owner业务排空验收。父66990直接捕获DefaultContextRuntime.tryAutoCompact返回compacted/full、hasResult=false及aborted=true，确认durableContextRuntime非manual立即completed分支；boundary仍0，状态语义不升级。

X04 generation增量读取routerModelInvokerAdapter.ts:1-104、ModelInvocationProviderRegistry.ts:1-240,266-327、RouterModelInvocationPort.ts:1-63、RouterRuntime.ts:1147-1183和invocationStorage.ts:79-153，只登记调用边read/partial。C原prepared-generation probe调用侧1-72已读；父68206真实三态、68585四态和独立日志reader补prepare后替换热换、unregister拒绝、在途旧流绑定与registry.dispose漏等旧retired，引用C既有P2/P1，不接管M12全模块或改C状态。CompactionOrchestrator.ts:260-295与DefaultContextRuntime.ts:490-520仅用于正常取消返回语义核对。

X04默认sidecar增量读取hostModelInvokerPort.ts:1-145,246-292、AgentLoopRequestPreparation.ts:1-80、AgentLoopRequestBuilder.ts:185-238、LoopPluginRuntime.ts:25-270,340-375、policyPlugin.ts:1-87、compactionPolicy.ts:1-167；sidecarPorts.ts:1-100、默认factory:1-240,310-378、AgentSessionRuntimeBundle.ts:155-224、createLoopComposition.ts:1-92仅按接线核对。durableModelInvokerPort、accountingModelInvokerPort及hostModelModule按物化/prepare/stream边阅读，不升级相邻模块。父75354默认Loop窗口变化但物化前绑定失败B-X04-001；父76623额外原对象public-port TCP四态单execute/物化、取消HTTP0/按scope日志0。两条路径明确分开，M/UNI/X状态不升级，见[复跑命令](reproduce-sidecar-materialize.md)。

物化增量读取hostModelInvokerPort.ts:1-230,315-330、sidecarDefaultModuleDispatcher.ts:1-185,486-510、sidecarHostModulePorts.ts:1-238、hostModelServices.ts:1-81和RouterRuntime.ts:675-697。父70109过强取消断言失败保留，父70391同进程原生dispatcher两态对照：迟到物化返回，随后stream取消正常结束/events空/HTTP0；正常态真实HTTP200及独立日志相等。只登记所列调用边，不将TCP/stdio、Loop候选应用或跨owner取消验收列为通过，沿用C既有P2。

读取 `tests/session/agent-publication-rollback.spec.ts:1-411`、`sessionOperationLedger.ts:1-285`、`operationLedger.ts:1-89`、`resumeAgentSession.ts:70-110` 及 client `610-650,846-864`。fixture 缺插件能力声明使恢复前失败；兼容能力的四态探针才触达 terminal/unknown/incomplete 分支并查询同一磁盘事实源。只作 read / partial 调用边证据，未覆盖 ledger 全部辅助函数，未升级 M/UNI/X 状态。

## 真实 provider 跨进程历史补证（2026-10-17）

本轮补读 `tests/gateway/dialog-model-selection.spec.ts:1-165` 与 `tests/sdk/session-transcript-restore-e2e.spec.ts:1-173` 的配置、Gateway 重建与历史请求断言调用侧；只据此构造 stdin 探针，不登记新增生产函数全覆盖。两个不同 Node 进程顺序运行当前 `createLocalGateway`，首进程退出后才启动次进程；真实 vLLM HTTP 请求边界捕获原 user/assistant 进入第二次业务请求，正常退出后 JSONL 读回 54 条、无 diagnostics。此为 M05/M11/M04/M12 历史接线 read / partial 的局部行为，未覆盖 M08 真实 compaction、sidecar 在途恢复或共同 sink，不升级 M/UNI/X。

## Gateway 异常退出调用边补读（2026-10-17）

读取 `tests/gateway/run-registry.spec.ts:1-242` 的持久化、跨进程 owner、duplicate/conflict 与查询断言；`run-registry-restart-worker.ts` 全文件；`src/gateway/run/RunRegistry.ts:1-125,155-185,207-242` 的 owner 生存探测、初始化 fencing、accept 去重与 append 终态门禁；`src/gateway/client/InProcessGateway.ts:830-955` 的 durable accept/duplicate replay 和 preflight 错误；`src/session/resume/resumeAgentSession.ts:1-140` 的 restore、replay、restoredEntries 与 rollback 接线。仅登记相关范围，不宣称上述模块全文件或 E 组验收。

真实 provider 首 delta 后 SIGKILL 的探针补充 Gateway/M04/M05/M11/M12 局部调用边：旧 run interrupted，同 run 不重发 provider/不写 transcript，新 run 从用户历史继续。没有在途旧 operation 终态仲裁、M08 compaction、工具副作用或 observation sink 共同验收；M/UNI/X 状态不升级。

## 环境与相邻台账核对（2026-10-17）

读取 `scripts/session-sandbox-acceptance.mjs:1-46,55-94,100-120` 的 environment、required evidence/cases、cgroup cleanup 与 overall 聚合，以及 `scripts/session-sandbox-delegated.mjs:1-20` 全文件的 dedicated service、写控制文件和 child 接线；只用于界定验收条件，不登记 M14/M15 内部覆盖。nsjail 版本探针结果被记录，但没有独立纳入 checks；不能仅由版本探针退出码推导 overall。

只读核对 A/C/D/E 的 README、A 的 A-COMPACT/A-PERSIST/A-STEER/A-COMMIT/A-RECORDKIND 条目、C materialize cancellation/unknown 条目、D unknown 合同解释与 X07 correlation 条目及 D 远端环境记录。检索中截断的输出不计为相邻组全文件阅读，也不构成其源码重新验收；本轮仅引用问题/边界，无新增生产覆盖或共同签认。M read/partial、X08 blocked、UNI partial/blocked 保持。

## C/D unknown 分歧逐项补读（2026-10-17）

读取 `tests/agent/modules/D-sidecar-unknown-failures.spec.ts:1-111` 全文件、client `325-455,530-652,685-775,840-866,990-1065`、`operationLedger.ts:1-89` 全文件、`TurnRunner.ts:310-336,910-937`；核对 `agent-runtime-contract.zh.md:170-202` 与 `module-entity-contract.zh.md:306-316` 的未知结果不转确定终态、原 operation 查询和不盲重试要求。stdin 探针仅将测试的拒绝断言改为观测输出并包装 ledger 调用计数，不修改磁盘测试。八态、EOF 对照与显式 final 对照分别登记，不将观测 harness 的绿色计为原测试通过；详见 evidence 末尾裁决。

持久对照补读 `JsonlTranscriptWriter.ts:1-90,208-221` 的 store 装配/恢复计数/close、`TranscriptReader.ts:1-65` 的读盘与诊断入口、`sessionOperationLedger.ts:38-174` 的 recover/start/accept/known terminal/unknown/reconcile；仅登记这些范围，不宣称 reader/ledger 全部辅助函数已审。两项 synthetic connection 在真实 JSONL 记录后由独立 child 读取并重建 ledger，确认 unknown 与宿主结果的差异；不升级 M/UNI/X，也不把读取子进程当 sidecar/provider 子进程。

## X02/X03/X08 保存、取消与恢复增量（2026-10-18）

重新读取LoopPluginRuntime:1-185,188-315、protocol/internal全文件、loopContext全文件、ContextStore:1-185、CommitReceipt全文件、commit-candidate-isolation与B-runtime-review测试调用侧；JSONL六态组合验证剩余effect/hook短路和原候选单投影，不替代M06终态/跨重启。

重新读取CommitLedger全文件、ToolExecution:1-115、toolBatchStages全文件、TurnFinalizer全文件、AgentLoop:105-215,370-407、loop-commit-units:1-260调用侧；固定模型实际append的close/abort两态单结果。真实provider/独立sidecar取消进一步读取server:153-195,300-410,486-523、client:390-455,946-987,1325-1361、hostToolPort:165-242、durableToolPort全文件、AgentSessionRuntimeBundle:195-218、AgentSessionEventRecorder:171-230,260-305,475-535、SessionDomainValidation:250-315、TranscriptReplay全文件、AgentTranscriptProjections:28-224。只登记这些调用边范围，不接管A/C/D全模块覆盖。

实际追加后显式cancel的两态读盘分别两个错误补偿/零结果，Context admission或completed pairing拒绝；B-X08-001/P1open，X08仍blocked。trace完整不证明领域配对，独立replay无diagnostics也不证明恢复admission通过。

只读核对D/evidence:670-745及远端原environment/summary/case-results、gateway-crash/cancellation结构化数据；本基线有完成delegated Linux run但overallFAIL，修正此前完全缺fresh artifact的概括，不登记B dirty worktree等价或跨组通过。

## X09 receipt 与确认重试补读（2026-10-17）

重新读取 `TurnSteerDelivery.ts:1-77`、`SteerMailbox.ts:1-200`、`HostSteerCommit.ts:1-58`、`applySteerMessages.ts:1-20`、`SteerLifecycle.ts:1-32`；读取 `tests/agent/session/turn-steer-delivery.spec.ts:1-88`、A reproduce.mjs:282-309、`TurnRunner.ts:380-400`、`CommitReceipt.ts:1-95` 及 Jsonl writer queryCommitEntries/recordSessionEvent 接线。只作 X09 read / partial，不登记相邻模块全覆盖。

组合故障注入补证 receipt 保存后 ack/project/confirm 重试的差异，独立 child 重开查询原 receipt；未检查 Loop Context revision 或真实 sidecar authorize，不能将 receipt 存在视为 applied 已完成，也不改变 X09 partial、X08 blocked 或 M/UNI。

## M07 磁盘装配、删除与跨进程状态增量（2026-10-18）

重新读取loader.ts:1-49、config.ts:1-56、assembly.ts:1-36、createLoopComposition.ts:1-92、protocol.ts:13-16及LoopPluginRuntime.ts:49-71,339-357、AgentLoop.ts:171-196；相邻调用侧parsePluginManifest.ts:1-76、discoverLocalPlugins.ts:1-36、pilot/paths.ts:1-62和默认factory:170-245只登记接线。读取loop-plugin-transport.spec.ts:1-60、loop-plugins.spec.ts:1-149作为既有fixture边界，不重写历史测试结果。

[独立进程命令](reproduce-plugin-loader.md)父78903八child核对默认factory/真实磁盘插件的未选择、缺失、host版本不匹配、非法export、旧state拒绝、同路径替换及fresh child；父79160三child补已装配后删文件和兼容快照显式磁盘恢复。该探针无wire/真实provider/领域writer，state由探针手动序列化，不能升级生产持久恢复、统一manifest、UNI-08或X02共同验收；M07 read/partial与原B-M07-001 open保持。

## M16 额外结果的完整调用链增量（2026-10-18）

重新读取ensureToolResultPairing.ts:1-68、toolBatchStages.ts:1-127、applyToolResultMessages.ts:1-57、toolExecution.ts:17-115、projectToolResults.ts:1-99及createSidecarAgentTurnCapabilities.ts:190-203。原ToolExecution把完整结果交给observer/onCompleted，commitToolBatch:82之后才被M16配对缩减；插件beforeToolCommit与持久投影均在缩减之后。[完整Loop/独立重放四态](reproduce-extra-tool-results.md)补原B-M16-001，不把注入端口等同生产scheduler或完整X08通过。M16 read/partial、X08 blocked及原问题open保持。

## X08 真实 sidecar 部分结果保存增量（2026-10-18）

补读hostToolPort.ts:48-115,140-235,361-390、sidecarDefaultModuleDispatcher.ts:169-198、agentLoopSidecarClient.ts:1101-1190、durableToolPort.ts:1-24、AgentSessionRuntimeBundle.ts:198-207,215-253、AgentSessionEventRecorder.ts:276-305及SessionDomainValidation.ts:280-310。只有这些相邻调用范围登记read/partial，不接管M04/M14全模块。A-RECORDER-001台账原行已读，保持原ID/条件性状态。

真实Qwen/默认factory独立TCP追加后多返回orphan，合法domain先保存、第二项拒绝，M16收到原call的error；不是M16静默丢弃，也没有触达dispatcher的长度拒绝。父84192两态核对单执行、完整error响应缓存重放及实际HTTP；父84479独立恢复、父84802 completed后重启sidecar+独立恢复均保留原success/error/receipt/operation。新turnHTTP成功不证明旧结果语义一致或在途unknown收敛。生产scheduler、host崩溃、nsjail、manifest/生产持久恢复及M/UNI/X共同验收未升级。

## M07 同实例重试与跨 signal 清理增量（2026-10-18）

重新读取LoopPluginRuntime.ts:29-105,330-389、ordering.ts:1-6及lifecycle/ordering.ts:1-25；AgentLoop.ts:130-196和createLoopComposition.ts:23-92仅核对每run新runtime及finally清理调用。父86908的[三态命令](reproduce-plugin-startup.md)直接运行公开runtime：失败重试在新create后重复identity；无hook重入未拒绝却dispose新实例/跳过finish；旧create跨新signal返回漏清理。新实例对照正常。无provider/transport/writer，未读private字段或替换方法；末态手工dispose只为探针收尾。仍归B-M07-001/P1 open，不升级M07/X02/UNI或manifest/生产持久恢复门禁。

## 原生 project storage 高层恢复与 provider 配对增量（2026-10-18）

读取resumeAgentSession.ts:1-155、ProjectSessionStorage.ts:235-345、SessionRuntime.ts:106-109/145调用点、SessionDomainValidation.ts:1-180、TurnRunner.ts:275-310、AgentSessionEventRecorder.ts:115-148、AgentSessionRuntimeBundle.ts:100-150、sessionOperationLedger.ts:1-375及client:100-135,590-655,1020-1068,1420-1445，限定为恢复/admission/operation调用边，不登记M01/M03/M04整体覆盖。补读M16 TurnFinalizer:59-86、toolBatchStages:118-127；OpenAI request.ts:75-85,130-245,389-445仅登记X04实际provider映射。MessageProjector:1-200用于区分占位来源；本次prepare捕获canonical尚有错误全文，HTTP仅占位，对应OpenAI邻接配对而非证明MessageProjector被调用。

父90609严格三child恢复：原turnadmission拒绝、首新turn保存错误补偿/failed、再次新turnHTTP200但只见占位；旧domain success/unknown记录逐字段保留，receipt在第三独立child可查。父91938原生scheduler/permission/ToolRuntime另复现同链，自定义工具allow/执行各1，不外推内置工具/nsjail。D既有X12 full Session resume/admission与reconciliation authority行按原ID引用，未修改D、未新增重复B问题。四场景/UNI/X08保持partial/blocked，manifest/生产持久恢复及真实跨host/host崩溃恢复未通过。

## listener close 后原 stream 的公开查询与取消/期限（2026-10-18）

重新读取tcpAgentLoopSidecarServer.ts:1-88、tcpAgentLoopSidecarConnection.ts:1-198、agentLoopSidecarServer.ts:145-255,280-345,390-445,448-520,530-695、streamReplayStore.ts:1-177和moduleRuntime.ts:1-95，限M17与B loop/结果投影的调用边，不列为B全模块验收。production CLI sidecar:1-54只核对使用默认server/没有探针SIGUSR2/SIGWINCH管理接线；signal处理仅为本探针控制listener，不冒充生产卸载API。合同module-entity-contract:199-211,301-316,568,617分别要求stop/drain/dispose与operation/turn/delivery事实区分。

真实provider/默认scheduler追加后关listener，再用公开hello/status/resume/cancel验证原stream仍pending、取消后Loop settled但宿主JSONL不变；deadline独立对照以原execute期限触发unknown/Loop退出。终态后resume无pending及producer end不证明生产资源树或业务排空，X08仍blocked、UNI及M仍partial，详见evidence与[原命令](reproduce-process-resume.md)。

## 宿主进程 SIGKILL 的恢复差异

新增[独立宿主命令](reproduce-host-crash.md)：监督进程不持有session，在原生scheduler成功domain已保存、capability响应send前SIGKILL宿主；独立reader读取完整文件，旧sidecar公开status查询，随后替换sidecar、三个新child原生resume。宿主来不及保存turn_result，ledger为incomplete而非result_unknown，新turn真实HTTP不含旧工具调用/结果，旧domain成功不被改写。这里只补X08/UNI-03/05/06/08跨进程事实，不证明原operation结算或恢复验收。

本轮只读接线src/session/resume/resumeAgentSession.ts:62-102、src/session/projection/AgentTranscriptProjections.ts:88-195、src/agent/modules/transport/sessionOperationLedger.ts:34-56及既有client incomplete拒绝分支、TurnRunner startTurn和SessionDomainValidation duplicate_turn_start分支；不是M04/宿主全模块复审。replay的accepted_input保留与未完成turn durable message过滤分别记录，不能将raw文件diagnostics=[]写成高层resume无diagnostic。

同命令B_HOST_STEER=1将宿主SIGKILL点推进至persist_steer响应前；M04原消息/receipt跨三个独立storage可查，M05恢复canonical及真实HTTP中该item均0，领域inbox为空、事件applied/unapplied均0。补读AgentSession.ts:83-94（turnInbox与SteerMailbox装配差异）、SteerMailbox.ts:1-200、TurnSteerDelivery.ts:24-77、TurnRunner.ts:381-390、HostSteerCommit.ts:1-58和SessionDomainValidation.ts:98-110；只读相关owner调用边，不扩大为宿主/A组完整验收。沿用X09 partial和D既有X12恢复/admission门禁，不另建重复B问题。

## X03 已保存压缩的 apply 故障与恢复

[真实summary命令](reproduce-real-compaction.md)新增B_COMPACT_APPLY_FAILURE，只通过临时factory在真实stdio sidecar注入一次ContextStore.apply(compact)异常；不改默认factory或测试文件。M04已保存单snapshot/receipt，M05 apply未完成、旧turn error；独立resumeAgentSession恢复完整storage，canonical与实际HTTP投影匹配原snapshot加新input，查询原唯一receipt且旧entries逐字段不变。本轮只读loopContext.ts:94-120、LoopPluginRuntime.ts:278-300、compactionSupport.ts:14-61、TurnRunner.ts:485-498、AgentTranscriptProjections.ts:100-132,201-222及默认stdio部署接线；未知保存/并发/取消门禁保持未通过，X03 partial不变。

## X03 manual 保存后的 typed unknown

同命令新增B_COMPACT_SAVE_UNKNOWN，真实summary及原生JSONL replacement/receipt完成后，临时worker才抛CommitResultUnknownError模拟确认丢失。manual返回failed并保存compaction_failed/error；独立高层resume的新turn请求精确采用原snapshot，另建storage查到原唯一receipt、旧entries未变。补读ManualCompactionController.ts:98-156及JsonlTranscriptWriter.ts:184-200，引用[A-COMPACT-001](../A/issues.md)，不新增B问题或覆盖Gateway行为；本轮未调用Gateway。真实磁盘故障、unknown权威结算与共同验收仍缺，X03 read/partial、X08 read/blocked保持。

保存后abort交错实际返回aborted/落取消终态；保存后writer返回前SIGKILL则只有started/单snapshot、无旧manual终态，独立恢复真实HTTP仍精确采用snapshot。补读ManualCompactionController.ts:226-239、CommitReceipt.ts:1-93、AgentTranscriptProjections.ts:90-225、resumeAgentSession.ts:70-115及SessionDomainValidation.ts:300-349调用边；只登记该范围read/partial，不新增M01/M04全覆盖或共同验收。完整snapshot允许未完成turn重放，与普通工具/Steer过滤分开；未证明旧maintenance结算、恢复后bracket关闭或生产资源drain。

新增SAVE_CRASH恢复后的公开handle.compact原turn重试：duplicate_turn_start/原20条entries不变/模型请求0，随后新turn真实HTTP仍精确采用snapshot并成功；显式读盘确认旧compaction started1、completed/failed0、旧manual turn_result0。补读ManualCompactionController.ts:59-62、AgentSessionEventRecorder.ts:139-146、AgentSession.ts:128-136、AgentHandle.ts:138-176、SessionDomainValidation.ts:115-118及JsonlTranscriptWriter.ts:311-322；仅这些调用边read/partial。新turn可执行与旧maintenance未结算并列，引用D既有恢复/admission边，不新增B ID或全session fence要求，X03 partial保持。

SAVE_UNKNOWN/GATEWAY显式router桥接实际coordinator与handle.compact，FileRunRegistry保存真实三条投影事件，独立恢复child重读completed/model_error记录；原replacement/receipt仍被真实新请求采用。读取GatewayManualCompactionCoordinator.ts:1-84、FileRunRegistry的类型/constructor/key/owner/refresh:1-109及append/get:236-274、InProcessGateway.ts:807-822调用侧，后者本次只读未运行。只登记跨owner read/partial，不声明完整Gateway/router/ws默认装配或registry全部辅助函数验收；沿用A-COMPACT-001，不新增B问题或升级X03/UNI。

## X03 默认 /compact 与普通 turn 的 registry 对照

ADMISSION/SAVE_UNKNOWN/GATEWAY_ENTRY实际通过SessionRouter.getOrCreate发布原native handle，默认InProcessGateway/coordinator/Router.compact完成真实summary、保存后typed unknown仍返回failed/model_error。配置FileRunRegistry而无探针accept/append，公开runGet空、runEvents RUN_NOT_FOUND，独立进程重查相同。另加GATEWAY_CONTROL使恢复continuation走实际普通Gateway入口，同一registry自动保存completed/38events，公开及监督进程独立查询均可见；原manual仍查无记录，snapshot/receipt均保留且实际HTTP精确匹配。首批无普通对照，后批补其区分，详见evidence。

读取SessionRouter.ts:1-197,285-305,421-453、AgentFactoryProvider.ts:1-108、InProcessGateway.ts:547-610,751-822,878-927,975-1045,1129-1177,2468-2493及manual-command测试:1-145调用侧；只登记这些范围read/partial，不声明整个Router/Gateway/M01生命周期验收。/compact在registry accept/persist之前return，上一节completed registry仅是显式写入循环的结果。沿用A-COMPACT-001责任边，不新开B问题，UNI/X03保持partial、X08 blocked，createLocalGateway/ws/跨owner共同验收仍缺。

GATEWAY_HEALTHY对照保留原manual controller/writer，无unknown或保存故障注入：真实summary后compacted/compaction_completed/turn success，默认/compact仍runGet空/runEvents RUN_NOT_FOUND，独立进程重查一致；普通Gateway在同一registry自动保存41事件/completed。原boundary无runtimeCommit，按entryId/完整snapshot及旧entries核对恢复，未把结果receipt冒充replacement receipt。复读ManualCompactionController.ts:146-160、JsonlTranscriptWriter.ts:184-200及InProcessGateway.ts:807-824调用侧，无新增全模块覆盖；X03/UNI仍partial，不把正常返回或可恢复snapshot当预算满足、完整receipt合同或共同验收。

GATEWAY_RETRY_ENTRY补重启后冷态/加载历史两态：冷态无live session，公开/compact映射session_busy、factory0；完整resume发布handle后同runId被重复turn拒绝并映射manual_compaction_failed，原22条entries不变/模型请求0/inFlight0，原完成事件均未重放。随后普通Gateway新turn成功、同registry自动保存107事件，原manual仍无记录。复读SessionRouter.ts:285-307、GatewayManualCompactionCoordinator.ts:29-68、ManualCompactionController.ts:56-88及SessionDomainValidation.ts:112-121，仅这些调用边read/partial，不以busy文本证明实际运行、不把未重复执行当全域幂等或共同验收。X03/UNI和四场景保持partial/blocked。

GATEWAY_WS把同组首worker/恢复冷态/完整resume三处调用接到实际loopback WebSocket、GatewayWsConnection、GatewayWsClient及RemoteGateway。原manual无registry、冷/热重试拒绝和snapshot精确恢复均复现，普通Gateway自动保存134事件、独立registry读回一致。读取GatewayWsConnection.ts:27-183,282-287、GatewayWsClient.ts:89-163,179-233及RemoteGateway.ts:122-149，仅登记这些调用边read/partial。真实终帧与客户端单次交付分开核对；关闭发生在终帧后，不扩展为在途断连、createLocalGateway/生产upgrade、四场景或共同验收，X03/UNI状态保持。

GATEWAY_WS_DROP补首个真实summary delta在途关闭client，正常signal与transport故意忽略signal两组：实际断连入口取消原manual，均保存compaction_failed/aborted且零replacement。忽略signal组两次真实summary迟到完成仍未保存；同宿主重连及独立恢复的冷/加载重试不重放原终态，普通新turn实际HTTP精确采用原16消息history加input，JSONL21→165、旧entries不变，同registry自动保存134事件且独立可查。补读GatewayWsConnection.ts:47-64、InProcessGateway.ts:663-665,1941-1961、GatewayInteractionCoordinator.ts:86-95、SessionRouter.ts:252-258、AgentHandle.ts:167-185及ManualCompactionController.ts:98-131，仅调用边read/partial。两次探针断言失败与修正后的完整通过分别保留；不把本manual闭合结论套用auto B-X03-001或交互preserveTurn，也不升级模块/UNI/X状态。

WS_LOSE_RESULT在原manual返回后、首个结果帧send前terminate真实socket：原client事件0/连接异常，原JSONL22保留单replacement及manual success；同宿主重连与独立恢复run查询仍空、同runId拒绝且entries不变。恢复真实HTTP精确采用四消息snapshot加input，JSONL22→117、普通Gateway同registry85事件可独立读回。复读ManualCompactionController.ts:103-117、SessionRouter.ts:298-305、GatewayManualCompactionCoordinator.ts:33-51及GatewayWsConnection.ts:135-183，仅调用边read/partial。保存、原handle成功、server帧生成及client交付分别核对；无writer注入或result_unknown公开事件，不称命令公共终态已恢复，四场景/UNI/X状态不升级。

`B_COMPACT_GATEWAY_WS_LOSE_RESULT`加强复跑：真实首个 `agent_status` 帧发送前 socket `terminate`，原4帧均 `sent=false`、client事件0；磁盘保留22条记录、唯一 compact boundary、`compaction_completed` 和 manual success。恢复 child 的原查询无 manual registry record；普通 continuation 的 registry record 为 completed/revision135/lastSeq134，真实 HTTP 五条非system消息精确为 snapshot 四条加新input，原 entries 与 restore diagnostics 保持不变。只登记保存/交付分离，未扩展为原结果公共重放或全 Gateway 验收。

GATEWAY_SHUTDOWN在真实summary首delta发起实际Router.shutdown：正常signal及transport忽略signal均先拒新装配/原handle followup，shutdown未返回且handle draining；随后manual持久aborted/零boundary、handle disposed，客户端收到原aborted终态。加强组在shutdown Promise resolve回调读盘确认唯一aborted终态/receipt；三组独立恢复实际HTTP均精确采用原16history加input，原entries不变，普通registry107/133/134事件可独立查询。读取SessionRouter.ts:421-452,487-515、AgentFactoryProvider.ts:93-106、AgentRegistry.ts:84-98及AgentHandle.ts:244-296调用边，仅read/partial。Router维护排空、网络关闭与完整资源树drain分开；不关闭production装配、unknown、B-M07-001/auto B-X03-001或共同验收。

GATEWAY_REPLACE在真实summary首delta markSessionDirty后异步getOrCreate，实际Router替换使用探针原生resume回调。正常/忽略signal/游标加强三组均新handle创建于磁盘19条且旧终态0；旧handle随后draining，getOrCreate返回点旧disposed且磁盘21条/唯一aborted，boundary0。独立恢复真实HTTP精确17消息，旧entries不变，普通registry124/134/100事件可独立查询，manual仍空。加强组新writer公开snapshotState为sequence19，磁盘尾21；未让替换handle提交turn，只记录差异，不推断生产写入损坏。读取SessionRouter.ts:110-196、AgentFactoryProvider.ts:64-89、AgentRegistry.ts:63-81、resumeAgentSession.ts:70-115及SessionRuntime.ts:25-75,106-128，仅调用边read/partial。生产createLocalGateway.ts:823/ProjectRuntimeRegistry.ts:1489-1490委派ProjectSessionFactory.ts:166-204，使用previous snapshot/writerState，与探针resume回调不同；该生产回调及新handle实际写入尚未执行。推进替换/UNI-03/04/05/07/X03局部证据，保持全部partial/blocked/open。

后续GATEWAY_PROJECT_RECREATE执行未改写的ProjectSessionFactory.recreateSession:166-204，prepare依赖以fixture供给，完整ProjectSessionRuntimeBundle/registry装配未执行。只读组新writer仍19/磁盘21，独立恢复精确17消息成功；PROJECT_WRITE两轮均新handle真实普通turn success，而新writer续用sequence20/21，独立正式resume因sequence_not_increasing退出1/模型请求0。加强组raw原21行前缀逐字段不变、旧终态21后追加新turn_started20及accepted_input21，reader43条/diagnostics=[]。补读AgentSession.ts:326-336、TurnRunner.ts:639-645、SessionRuntime.ts:143-152、JsonlSessionPersistence.ts:20-40、TranscriptReader.ts:49-84、ProjectSessionStorage.ts:337-340及SessionEventLogValidation.ts:26-45；仅这些调用边read/partial。沿用A-RESTORE-003/A-PERSIST-001及D替换admission责任，不新增B ID、不将observer通过视为恢复通过。前段未执行/未写入限制由本节补证更新，但完整生产装配及共同验收仍缺，四场景/UNI/X状态不升级。

PROJECT_WRITE正常signal对照也得到相同后果：旧21行不变、普通turn真实success，新writer续用20/21、raw43行而reader无diagnostics，独立resume因sequence_not_increasing退出1/HTTP0。故该已执行方法/fixture依赖的反例不依赖IGNORE_CANCEL；保持原生产装配限制、A/D责任引用及B既定验收状态。

完整createLocalGateway公开入口另以[命令](reproduce-local-gateway-compaction.md)补两组对照：真实manual summary首delta带SDK配置并发提交被SESSION_BUSY拒绝，JSONL19条不变/无额外主流调用；维护后相同配置才触发原registry/factory/runtime bundle重建。加强组旧/新writer22一致、普通HTTP非system八消息精确匹配replay七消息加input；独立Gateway重启后旧/新writer44一致、HTTP十消息精确匹配replay九消息加input。raw22→44→65/原前缀不变、严格递增、正式storage.restore通过。读取SessionRouter.ts:217-224、InProcessGateway.ts:1026-1085及createLocalGateway.ts:820-824调用边read/partial。模型hook包裹原真实ModelRuntime并触发公开并发提交，未替换prepare/Router；完整生产session装配已执行所测正常路径，但没有maintenance中实际重建、扩展/配置热变更全部入口、在途崩溃或部署验收。直接Router反例与公开admission正常对照并存，不关闭A/B问题或升级UNI/X。

完整local装配B_LOCAL_DISPOSE在真实summary首delta发起原local.dispose，正常signal及加强迟到消费对照均在Promise resolve回调独立读到唯一manual aborted21、compaction_completed/skipped20、零boundary；独立Gateway精确采用原16history加input17，raw21→44/原前缀不变/正式restore通过。加强资源组返回点原project runtime disposed/sessionLeases0、registry.resolve拒绝；不以省略signal但无stream end的早期组冒充迟到完成。读取LocalGatewayLifecycleBundle.ts:30-87、InProcessGateway.ts:2002-2007、ProjectRuntimeRegistry.ts:369-387,419-449,1359-1384及ManualCompactionController.ts:80-131，仅调用边read/partial。dispose步骤warn后继续，因此返回点/实际状态分别核对；完整资源树、旧retiring provider、unknown、auto B-X03-001及共同验收仍缺，四场景/UNI/X状态保持。

## 完整local Gateway重建后的同runId重试（2026-10-18）

公开/compact仍无registry记录；同handle重试manual_compaction_failed、raw22不变/模型0，公开SDK配置普通turn成功并执行原recreate后，同runId却新增started/真实summary/第二boundary/completed，结果receipt冲突而无新turn_result。父47305正式restore与独立Gateway加载均duplicate_turn_start，raw1至48递增不能代替domain验收。dispose对照父47740的跨进程冷/加载重试拒绝且raw21不变/模型0，普通续跑HTTP精确17消息、raw21→44/restore通过，registry自动11事件/completed，原manual仍空。前置过强断言失败分别保留；完整反例与最新加强组见evidence。

本轮实际读取InProcessGateway.ts:770-845（/compact提前return）、ProjectSessionFactory.ts:166-212、SessionRuntime.ts:1-165、ProjectSessionStorage.ts:322-347、SessionDomainValidation.ts:108-145、AgentSessionEventRecorder.ts:100-168,470-499及CommitReceipt.ts:1-94。restore后restoreState清空domain，重复turn_started被放行；结果operation按原turnId恢复到旧input而冲突。沿用A-RESTORE-003，不改相邻台账；只登记调用边read/partial，不升级模块、四场景/UNI/X或生产恢复验收。

## 完整local装配真实WebSocket在途断连（2026-10-18）

父49913/50144正常signal与强制真实迟到消费两组，通过原GatewayWsConnection/GatewayWsClient/RemoteGateway接完整createLocalGateway。首真实summary delta关闭client，manual客户端事件0/连接异常；服务端native JSONL为started19/completed skipped20/唯一aborted21，boundary0。原4帧均sent=false，runtime仍active/sessionLeases1；不称整个装配卸载或收到终态。原宿主重连及独立Gateway冷/加载查询缺记录，原runId重试拒绝/raw21不变/模型0；实际网络普通续跑主HTTP非system17消息精确匹配原16history加input，raw21→44/原前缀不变/正式restore通过，自动registry11事件/completed。迟到组实际STREAM_END146 deltas且原signal aborted，不以省略signal单独推断完整响应。

本轮逐行读取GatewayWsConnection.ts:1-205、InProcessGateway.ts:645-674,1934-1967、GatewayInteractionCoordinator.ts:72-103、SessionRouter.ts:240-261、AgentHandle.ts:155-188及createLocalGateway.ts:1480-1507调用边。socket close经disconnectInteraction/preserveTurn及abortTurn→Router.abort→handle maintenanceController取消；无permission/elicitation交互，未验收preserveTurn路径或生产HTTP upgrade。复跑说明只新增loopback网络适配/观测，不替换session factory、Router或manual结果。首轮终帧误配导致提前读盘失败保留；X03/UNI及四场景仍partial/blocked，不关闭auto B-X03-001、M07重入、公共manual重放或资源树门禁。

## 完整local装配保存成功后的结果交付丢失（2026-10-18）

B_LOCAL_WS_LOSE_RESULT会话58138经同完整createLocalGateway/原WebSocket协议入口，在首manual agent_status帧send前terminate socket；实际summary完整146 deltas后已保存boundary20/七消息snapshot、completed21、success22，客户端0事件、原4帧均sent=false。同宿主重连与独立Gateway冷/加载查询空、重试拒绝/raw22不变/模型0；实际网络普通续跑HTTP非system八条精确等于原snapshot加input，raw22→45/原22行不变/正式restore无diagnostics，自动registry11事件/completed。boundary无runtimeCommit，按entry/snapshot核对，不借结果receipt代替replacement receipt。

本轮重读ManualCompactionController.ts:98-133、SessionRouter.ts:270-313及GatewayManualCompactionCoordinator.ts:24-64，确认保存success、释放maintenance、yield结果事件的先后。与原GatewayWsConnection终帧调用边共同支持所测保存/交付分离；read/partial不外推全部协议分支、磁盘unknown、交互重连、生产HTTP upgrade或跨owner共同验收。保持13条模块partial、X03 partial及X08 blocked。

## 完整Gateway auto snapshot保存后真实断连（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)AUTO_SAVE_DROP原writer保存后关闭真实WebSocket再正常返回：加强21927单boundary/receipt可独立restore查询、匹配compaction_completed、operation cancelled、唯一aborted；client原5事件，原/独立Gateway同请求完整重放7事件、日志模型0、原完整record/events/disk相等。恢复HTTP5/非system4精确三条snapshot加input，新turn后旧query/字节前缀和原终态不变；stdio退出/project active/lease1，不作整个Gateway卸载。77058误用已断开RemoteGateway查询失败、51374首次通过及加强组分别保留于[evidence](evidence.md#x03-完整-gateway-auto-snapshot-保存后真实断连2026-10-18)。

本轮read/partial补GatewayWsConnection.ts:48-64、TurnRunner.ts:485-514,631-637、AgentSessionEventRecorder.ts:332-344,371-375、agentLoopSidecarClient.ts:952-962、loopContext.ts:94-115的断连取消、先保存后闭合bracket及后续Context apply边。保存后断连与首delta零boundary/保存后SIGKILL旧bracket未结算分别解释；未直接观察取消后的sidecar内存投影，不替代共同验收。X03/四场景运行断连及UNI-03/05/06/07/08仅局部推进，13条M partial、X08 blocked、五P1/一P2 open及原目标active保持。

## 完整Gateway auto snapshot保存后主动dispose（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)AUTO_SAVE_DISPOSE的79839/exit0：原writer实际保存后发起local.dispose，回调不等待自身排空并正常返回；resolve时单boundary/原receipt、匹配compaction_completed、operation cancelled、唯一aborted，project disposed/lease0及已观察stdio退出。保持连接的client实际收到7事件，重连/独立Gateway同请求完整重放原7事件、日志/模型0及完整query/disk相等。恢复HTTP5/非system4精确三条snapshot加input；新turn后原query/字节前缀/receipt及旧终态不变。输出部分截断，不称完整原始输出留存，完整断言已通过；详见[evidence](evidence.md#x03-完整-gateway-auto-snapshot-保存后主动-dispose2026-10-18)。

对应已读LocalGatewayLifecycleBundle.ts:30-87、AgentHandle.ts:244-300、SessionRouter.ts:421-454、TurnRunner.ts:485-514,631-637、JsonlTranscriptWriter.ts:184-199及sessionOperationLedger.ts:34-51的释放、先保存后闭合与领域恢复边；本段仅所测符号read/partial。保存成功与turn取消并存，不证明预算满足或取消后的sidecar内存投影；资源证据限project/已观察stdio。推进X03、主动卸载及UNI-03/05/06/07/08，不关闭B-X03-001迟到候选无boundary反例，13条M partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持。

加强78147/exit0另在原宿主重连、独立恢复、新turn后三处直接从实际JSONL调用原ledger.recover，均terminal/cancelled/aborted；receipt、完整query/disk及HTTP历史断言均通过。resolution.messages仍17条旧history/input，Transcript snapshot为3条；只读sessionOperationLedger.ts:270-282,316-323及agentLoopSidecarClient.ts:608-623的复制/读取边，不将registry去重或新turnHTTP证明为高层同operation恢复/sidecar Context投影验收。故障时点四行对照见同节evidence，状态保持。

65486/exit0补实际ledger消费者：独立恢复进程直接原createAgentLoopSidecarRuntimeFactory，真实默认stdio CLI新binding握手后查询原durable身份，wire仅hello/capabilities、execute0，返回原aborted/terminal17消息；输入为Transcript snapshot3，执行端口计数0、原JSONL不变且已观察子进程退出。该入口绕过Session/Gateway admission；端口为调用即失败探针，不计真实provider执行或生产高层恢复。后续普通新turn仍真实HTTP200/5消息、精确snapshot3加input、restore57 diagnostics[]。新增read/partial为agentLoopSidecarClient.ts:238-257,307-440,608-623,1061-1077,1421-1463、stdioAgentLoopSidecarConnection.ts:65-94,123-144、sidecarHostModulePorts.ts:183-225及sessionOperationLedger.ts:294-323；只核对所列调用边，不升级任何状态，详见[evidence](evidence.md#x03-保存后-dispose-的-ledger-runtime-消费2026-10-18)。

55610/exit0补第三独立child原生resumeAgentSession/原turn submit：真实日志57条restore成功后抛duplicate_turn_start，session_started已yield，runtime run/连接/模型工具0；只追加metadata58、原57条及字节前缀不变，旧snapshot/receipt/ledger cancelled/唯一aborted保持、正式restore58 diagnostics[]。三入口对照见[evidence](evidence.md#x03-保存后-dispose-的原生-session-重试2026-10-18)。增量read/partial：src/session/resume/resumeAgentSession.ts:65-135、AgentSession.ts:181-213,235-275、TurnRunner.ts:274-345,826-834、SessionDomainValidation.ts:112-119及SessionMetadataStore.ts:80-96；高层拒绝不证明旧terminal经Session恢复或投影成功，X03/UNI/四场景及六项open状态保持。

90633/exit0补同一原生恢复Session的旧turn拒绝后新turn：原57→metadata58，保留实例，stdio/execute1、prepare1、真实HTTP200一次、单success、日志58→78/restore通过；6消息精确当前replay加input，旧前缀/receipt/cancelled operation及唯一aborted不变，观察stdio退出。增量read/partial为AgentSession.ts:275-290,359-376,402-414的finally settle/持久投影选择及replay state；已有resume/sidecar调用边复用。仅实测高层新turn继续可用，原turn未重放、旧Context投影/全树资源/共同验收不升级；详见[evidence](evidence.md#x03-原生-session-拒绝旧-turn-后同实例续跑2026-10-18)。

50697/exit0以临时factory原createSidecarExecution+子进程ContextStore包装补直接投影观测：compact validate1/apply0；Loop返回aborted、17消息，唯一Context revision0/17消息/零mutation receipt。宿主单snapshot3/原receipt和compaction completed仍保留，真实恢复HTTP精确snapshot3加input、restore57通过。完整输出二次断言已执行，后来写入复跑命令的相同断言未另起业务组，二者不重复计数。新增read/partial：agentLoopSidecarServer.ts:137-144,486-518，agentLoopSidecarClient.ts:1121-1152，sidecarDefaultModuleDispatcher.ts:294-305，AgentLoop.ts:441-442及ContextStore.ts:80-102,120-150；复用loopContext.ts:94-123/TurnRunner.ts:485-514保存后投影边。同步观测影响时序、无同探针正对照，不证明全部取消分支；所有模块/UNI/X状态保持，详见[evidence](evidence.md#x03-保存后-dispose-的-sidecar-context-观测2026-10-18)。

85734/exit0补相同Context factory包装无取消正对照，真实Gateway/default stdio/summary、无writer故障：compact apply1、revision0→1、唯一mutation receipt/commitReceiptId与实际boundary receipt相同，三条messages精确snapshot；返回error/3消息，prompt_too_long且无abort。Gateway completed/rev11/10事件不等于success，原生restore34 diagnostics[]，无本组跨重启业务验证。复用已读保存/Context/transport符号，仅read/partial；真实summary内容未冻结、同步观测有扰动，不推广全部时序。详见[evidence](evidence.md#x03-context-观测无取消正对照2026-10-18)，状态全部保持。

98001/exit0在子进程原callModule外加观测：validate/order1、commit-call/2、signal-abort session_shutdown/3、commit-reject SidecarAbortError/4、loop-final aborted/5；commitOperationId与实际宿主boundary receipt一致，无commit-return/apply。完整输出追加断言通过，与原运行基础Context断言分开计数；恢复HTTP snapshot3加input、restore57通过。复核hostTurnCallbacks.ts:30-89的await/receipt校验及agentLoopSidecarServer.ts:137-144,171-183,486-518的response pending/cancel/callModule边，仅read/partial；未观测宿主response发送与接收，不将源码可行分支记为实际丢弃。详见[evidence](evidence.md#x03-保存后-dispose-的-commit-调用取消时间线2026-10-18)，四场景/UNI-03/05/06/07/08及所有M/X状态保持。

27864/exit0另在原stdio stdin增加旁路data观测：同PID order3 wire-cancel、4 abort、5 reject、6 Loop返回、7成功wire-commit-response，receipt/operation与实际boundary相等；Context仍rev0/17/receipt0，恢复HTTP snapshot3加input及restore57。原实跑执行基础/TIMELINE断言，WIRE顺序/receipt为完整输出追加断言；仅补接收侧到达顺序，不直接宣称pending-map忽略分支已被观测。复核pilotdeck-agent-loop-sidecar.ts:14-34的factory装载/原serve、agentLoopSidecarServer.ts:112-144的readline/response分支，以及agentLoopSidecarClient.ts:1121-1152的dispatch/cache/send，仅read/partial。详见[evidence](evidence.md#x03-取消后-commit-响应到达-sidecar-stdin2026-10-18)，四场景/UNI/X及13条模块状态保持。

81632/exit0对原server匹配commit的pending Map实例包装原set/delete/get：set键与response.inReplyTo相同，abort后delete true，Loop返回后成功response到达、随后get false，原receipt/commitOperationId精确等于宿主boundary；全部TIMELINE/WIRE/PENDING断言在本次内嵌运行执行。Context rev0/17/receipt0，独立恢复HTTP精确snapshot3加input、restore57。复核agentLoopSidecarServer.ts:137-144,486-518及571-605，确认pending.get只有response分支、resume用values而不get；仅这些符号read/partial。详见[evidence](evidence.md#x03-取消后-pending-删除与迟到响应查询2026-10-18)。补X03/卸载/跨重启/UNI-03/05/06/07/08局部责任证据，不升级13条M、X08或UNI/X状态。

23783/72045两组exit0补BASELINE+TIMELINE/WIRE/PENDING相同包装无取消对照；前组工具输出截断、后组完整输出保留，不相互迁移完整stdout。72045实际pending-set→response/get true→delete true→commit-return→单次apply，Context revision1/3消息/receipt1，receipt与boundary及mutation精确相同；原turn error/prompt_too_long、Gateway completed只表示终止，正式restore34，无本组跨重启业务。全部新增baseline断言均原运行执行。复核loopContext.ts:94-123及ContextStore.ts:120-150保存确认后apply与原子发布边，复用原transport范围，仅read/partial；真实summary字节未冻结、同步观测扰动仍保留。详见[evidence](evidence.md#x03-wirepending-同探针无取消对照2026-10-18)，四场景/UNI/X及所有模块状态保持。

23279/exit0新增 `B_NATIVE_SCHEDULER=1` 的取消竞争双态：`abort_cancel_baseline` 与 `abort_cancel_disconnect` 均 permission allow、实际临时追加/execute/provider 各1，分别无重连和重连1；两态单 operation `cancelled`、host/step `aborted`。无断线在同一 tool call 下写入两条错误补偿，断线没有 tool result/message；两态 replay diagnostics=[]，但分别为 Context admission+completed pairing 拒绝、以及 Context 保留 unpaired call 且 pairing 拒绝。两态 runtime trace 均 complete/reconstructable（81/78 records，两个 producer），不能替代领域配对/交付验收。新增覆盖 `reproduce-process-resume.md` 的默认 scheduler→permission→effect→cancel→projection 交叉路径；X08/UNI-03/05/06/08 仍局部，问题与模块状态不变。

26855/exit0 在同一 default scheduler 取消双态上增加 `B_CANCEL_CONVERSATION_RETRY=1 B_CANCEL_RETRY_REAL_PROVIDER=1`：无断线恢复 child execute1/model0/tools0/HTTP0，在 terminal payload 以 unpaired result 拒绝；断线恢复 child execute1/model1/tools0/HTTP0，在 requestRouted 以 Context unpaired call 拒绝。原 tool effect 各仅一次，JSONL diagnostics=[]，旧 operation 仍 cancelled，未被新 turn 覆盖。新增跨进程 continuation/admission 交叉覆盖；不证明 provider 重放、unknown reconciliation 或旧 operation 结算，X08/UNI-03/05/06/08 状态保持。

56456/exit0新增BASELINE_RESTART：原组pending get true/delete true、receipt返回/单apply保持，原turn prompt_too_long/error；独立Gateway完整query/disk相等、原10失败事件逐字段重放、模型日志0，旧ledger terminal/failed/error/messages3。新turn真实HTTP精确snapshot3加input，34→58/success57、restore58 diagnostics[]，原receipt/ledger/query/JSONL前缀不变；全部内嵌断言原运行执行。原worker在业务settled/dispose/ready后SIGKILL，不是执行中崩溃；23783/72045不增加此覆盖。复用已读storage/registry/replay/ledger边，只记read/partial，详见[evidence](evidence.md#x03-无取消正对照的独立-gateway-恢复2026-10-18)。推进四场景跨重启与UNI-03/05/06/07/08，不升级模块或UNI/X状态。

75566/exit0补SAVE_DROP+PROJECTION/TIMELINE/WIRE/PENDING：真实socket关闭后wire cancel/aborted、原pending delete true、调用拒绝、Loop-final aborted/Context rev0/17/receipt0，成功response到达后原同键get false；receipt/commitOperationId/inReplyTo精确关联磁盘boundary及原request。project active/lease1、stdio退出，client5/持久7，重连与独立恢复完整重放/模型日志0、ledger cancelled/aborted/messages17、新HTTP精确snapshot3加input、restore57。68056首轮client实际6、旧断言固定5失败，未执行pending或恢复断言；修正为精确持久前缀5或6后再跑，不追溯升级首轮。复核GatewayWsConnection.ts:46-63关闭回调和InProcessGateway.ts:1941-1960默认aborted/Router/fence边，复用server cancel/pending已读范围，仅read/partial。详见[evidence](evidence.md#x03-保存后真实断连的-wirepending-context-观测2026-10-18)，四场景/UNI/X及模块状态保持。

## 完整Gateway auto snapshot保存后宿主崩溃（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)AUTO_SAVE_CRASH在原JsonlTranscriptWriter保存真实snapshot后/返回前挂起，由监督SIGKILL；首通过22538、未restore的加强失败50626/78965及修正加强74519分别保留。独立storage先restore后按原operation查询，保存点/冷恢复/新turn后三次唯一原boundary/receipt逐字段相等；实际恢复HTTP5/非system4精确三条snapshot加input，原字节前缀及旧完整query不变。旧run interrupted/rev7/5事件、原请求重放日志模型0，旧compaction只有started、旧turn_result0/ledger incomplete。stdio5秒存活后人工清理，不称自动drain；normal/emergency展示success不替代领域终态。

本轮read/partial：TurnRunner.ts:485-514,631-637；JsonlTranscriptWriter.ts:93-97,184-199；ProjectSessionStorage.ts:323-345；SessionRuntime.ts:106-115；AgentTranscriptProjections.ts:165-181,201-213；CompactionEngine.ts:348-375。前两失败定位为未hydrate新storage内存eventStore，非receipt丢失；源码/探针无生产修改。推进X03、四场景替换/运行断连、UNI-03/05/06/07/08，沿用D既有X12，不关闭B-X03-001迟到取消或其他六项。13条M partial、X03 partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持，详见[evidence](evidence.md#x03-完整-gateway-auto-snapshot-保存后宿主崩溃2026-10-18)。

## 完整Gateway auto summary主动关闭（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)AUTO_DISPOSE真实provider两态：正常signal加强94893、仅省略底层signal加强14838，summary首delta公开local.dispose返回时compaction_failed/session_shutdown、operation cancelled、唯一turn aborted/零boundary，project disposed/lease0与已观察stdio PID退出。真实WebSocket保持连接，client完整5事件与server完成帧分别核对；原/独立Gateway同请求重放完整原5事件，日志/模型0。跨进程完整query/disk比较、新turn后旧query及原字节前缀断言通过；恢复主HTTP非system18消息精确原history/旧input加新input。初版22875误沿用断连6事件断言失败、首次修正48955通过及两加强组分别保留于[evidence](evidence.md#x03-完整-gateway-auto-summary-主动-dispose2026-10-18)。

只读LocalGatewayLifecycleBundle.ts:30-87、AgentHandle.ts:244-300、src/gateway/SessionRouter.ts:421-454的停止admission/abort/等待active run及资源owner，RouterRuntime.ts:1149-1207和durableContextRuntime.ts:110-116的原signal检查/compaction失败闭合；仅这些符号read/partial。推进四场景主动卸载、X03及UNI-03单提交、05身份、06查询、07已观察资源、08局部行为证据；Router仍拒绝取消后的event，没有完整迟到summary，不关闭B-X03-001。工具/子运行/MCP/权限等待、retiring provider、全树/Linux/nsjail/部署与跨owner验收未覆盖；13条M partial、X03 partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持。

## 完整local普通turn主动关闭及stdio释放（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)新增ORDINARY/DISPOSE普通模型流路径，实际SDK大窗口重建避免auto压缩，真实模型首delta发起原local.dispose。正常signal加强组72922及显式迟到消费组49152在resolve回调独立读盘均唯一aborted、原operation cancelled，project disposed/lease0、先前观察到的stdio子进程PID不存在；原Gateway runGet为aborted/5事件。独立Gateway相同请求含原timeoutMs重试仅重放aborted，JSONL不变/模型0；新turn主HTTP非system18条精确匹配原history/已保存输入加新输入。首组45975漏带timeoutMs只得到conflict，不计同请求重放证明，原结果保留。

只读StdioAgentLoopSidecarConnection.ts:65-145的spawn/close/stdin/SIGTERM/SIGKILL等待，agentLoopSidecarClient.ts:385-444的流消费及finally关闭protocol/dispatcher/extension，AgentHandle.ts:244-300的draining/abort/等待active run和onDispose，SessionRouter.ts:421-454的停止新装配及等待provider/registry。LocalGatewayLifecycleBundle.ts:30-94各步骤catch/warn保留。仅这些调用边read/partial；无工具副作用、子运行/MCP/permission等待或Linux/nsjail，不扩为完整资源树drain、X08或UNI-08验收。README四场景/UNI主表同步原公开重建后domain重置反例，避免只在追加段落保留最新限制；全部状态不升级。

完整local普通WebSocket首delta断连补正常signal/显式迟到消费两态：服务端保存唯一aborted及cancelled operation，stdio PID退出、project仍active/lease1。迟到组明确client收到4启动事件、未收到完成事件，完整消费290 deltas后仍无迟到正文保存；重连及独立恢复同请求重放原aborted，日志/模型0，完整record/events重试前后相等。新turn真实HTTP非system18消息精确匹配原history、旧accepted input和新input。仅推进四场景运行断连及UNI-03/05/06/07/08局部证据，不修复manual缺记录/SDK重建domain重置、auto B-X03-001、工具取消B-X08-001或Steer B-X09-001；13条M partial、X03 partial、X08 blocked、五P1/一P2 open及目标active保持。

普通turn保存成功后完成帧丢失另有完整local WebSocket对照：client收到正文及assistant_block但无完成事件，原JSONL单success/operation completed，stdio退出、project active/lease1。新binding及独立Gateway查询completed/revision298/297事件，同请求重放completed且完整record/events、日志与模型调用保持不变；新turn真实HTTP非system19消息精确包含原16history、旧input/成功答复及新input。首轮通过但输出截断，两次加强尝试HTTP200却零text delta/result_unknown、未触发断连，不计通过；最终加强组47269完整通过。普通成功/取消持久重放与manual缺记录分别保留，不关闭SDK重建domain重置、B-X03-001、X08、资源树或共同验收；13条M partial、X03 partial、X08 blocked、五P1/一P2 open及目标active保持。

完整local普通模型流宿主SIGKILL补真实Qwen/默认stdio/实际WebSocket两组：首text delta向Loop交付前挂起，raw28只有started/accepted、无operation或turn终态；重启原run由running/revision5变interrupted/revision6，仍4事件。相同请求仅回放4启动事件，日志28→28/模型0、完整record/events不变；服务端final/result_unknown而原GatewayWsClient仅关闭流，client无error/completed。新turn真实HTTP非system18消息精确匹配原history、旧accepted input加新input，raw28→50/restore通过，但旧ledger仍incomplete。已观察stdio在宿主退出5秒后仍存活，由探针SIGKILL清理，不称自动排空。沿用[D既有X12恢复边](../D/issues.md)，不新增B ID或修改相邻台账；13条M partial、X03 partial、X08 blocked、五P1/一P2 open、UNI partial/blocked及目标active保持。

完整local三宿主启动顺序对照补运行断连/替换：第二Gateway在原owner存活时启动，owner SIGKILL后runGet/runReattach及同请求重试仍running/revision5/4事件，日志与模型0；第三Gateway随后启动标记interrupted/revision6，第二Gateway不重启即可刷新到同记录，排除本地registry缓存不刷新解释。原operation始终incomplete，新turn真实HTTP精确原history/旧input加新input。加强失败保留模型选工具/权限等待/DEADLINE_EXCEEDED，最后显式toolChoice none控制组通过，不称默认工具选择验收。沿用[D既有X12](../D/issues.md)，仅登记启动孤儿扫描/查询边，不新增B ID；13条M partial、X03 partial、X08 blocked、五P1/一P2 open及目标active保持。

完整local宿主崩溃后stdio长窗观察新增真实provider对照：显式stream hook移除tools schema并设toolChoice none，首delta挂起后SIGKILL宿主；stdio PID的PPID1/STAT S在0至50秒采样均存在，宿主退出后53678ms自行消失，未向该PID发送清理信号。不能把此前5秒存在推为永久泄漏，也未捕获内部退出原因或进程exit code；时间与原60秒deadline接近，仅作相关观察。恢复原run interrupted/4事件、同请求日志/模型0，旧ledger仍incomplete；新turnHTTP精确匹配replay、restore通过。前一尝试即使HTTP tool_choice none仍返回tool事件/权限等待并超时，未触发崩溃，失败保留。13条M partial、X03 partial、X08 blocked、五P1/一P2 open与目标active保持，不新增B ID或修改相邻台账。

## X04 prepared generation 与取消联合补读（2026-10-18）

补读 `ModelInvocationProviderRegistry`、`RouterRuntime`、`routerModelInvokerAdapter` 的共同调用边，并运行旧 generation prepare -> replace/retire -> 已 abort stream 的 source-TS 探针。结果为旧 generation dispose=1、当前 generation=2、provider 使用=[]、stream events=[]。这只覆盖取消已在 stream 入口生效的控制分支；未覆盖未取消 prepared invocation 的 generation 绑定、Router materialize、sidecar transport 或真实 provider。X04 仍为 `partial`，B-X04-001 保持 open。

## 持久 unknown 入口（2026-10-18）

`reproduce-unknown.md` 的双入口复跑覆盖 accepted EOF/reconciler failure 与 explicit unknown final 的 JSONL 落盘、独立 reader recovery 和宿主结果分叉；两项均通过。它仍使用 fixture connection/model，不覆盖真实 TCP/provider、工具结果配对、跨 owner 或完整四场景，因此只计入 D adjacent / X08 local evidence，不能升级 B 模块或关闭问题。

## 权限拒绝与 replacement 联合边（2026-10-18）

真实 `ToolRegistry`/`PermissionRuntime`/`ConcurrentToolScheduler` 的 deny 事实、sidecar replacement、旧 operation unknown、独立 retry admission 和新 scope success 已在同一链路中核对。覆盖到 M14 effect=0、M15 deny audit、M16 projection 尚未形成、M10 replacement 与 M05 replay pairing；未覆盖交互权限、内置工具、nsjail、全资源树或跨 owner，因此仅为 X08/UNI 局部证据。

## 内置 write_file replacement 联合边（2026-10-18）

真实 `createWriteFileTool`/NodeFs 与默认 scheduler 在副作用完成后、projected tool message 前发生 sidecar replacement；覆盖到单次文件写入、workspace permission allow、durable success fact、M16 未投影、旧 operation unknown、retry 不重执行和新 scope admission。仍未覆盖取消后的投影结算、nsjail、全资源树或跨 owner，因此仅推进 X08/UNI 局部证据。

### 原生 storage / 高层 resume 联合边（2026-10-18）

同一 `write_file` replacement 已通过原生 project storage 与 `resumeAgentSession` 三次恢复：旧 turn admission 拒绝；第一次新 turn 形成一次带 receipt 的错误补偿并在 Context pairing 处拒绝；第二次新 turn 才真实 HTTP 成功，工具不重执行，文件副作用不重复。覆盖到 X08/UNI-03/05/06/07/08 的跨重启局部边，仍不覆盖旧 unknown settlement、取消投影、nsjail、全资源树或跨 owner。
### 权限 deny 的原生 storage / 高层恢复联合边（2026-10-18）

真实默认 scheduler 的 deny 事实已与 replacement 和高层恢复串联：permission check 一次、execute/文件副作用为 0，deny audit 与 domain error fact 持久化；projected tool message 尚未形成即进入旧 operation `result_unknown`。三个恢复 child 分别验证旧 turn duplicate、带 receipt 的错误补偿和真实 HTTP continuation，均未执行工具且目标文件保持 `ENOENT`。覆盖 M14/M15/M16/M10 与 X08 的局部交界，仍不覆盖错误交付结算、取消投影、旧 operation settlement、nsjail、完整资源 drain 或跨 owner。

### C 组真实 permission-abort 共同边（2026-10-18）

复跑 C 组 `real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-abort --case=allow`：真实 Qwen/Gateway 的 pending permission、abort、迟到裁决抑制和下一 turn admission 均在同一 archive 中可查。permission pending `1→0`、late decision `delivered=false`、工具 0；同一 call 保存两条独立错误 receipt，生产 pairing/Context 校验拒绝第二条，下一 turn 与冷重开均不再发 provider。该共同边覆盖 M15→M14→M16→M05/M04 与 X08 的取消语义，仍不覆盖所有 cancel 入口、旧 operation settlement、SIGKILL、nsjail、完整 drain 或跨 owner。

## C 组真实 permission-deny 后续 turn 对照（2026-10-18）

同一合法工具与真实 provider 配置的 `--permission-followup --case=deny` 复跑通过：首 turn 只产生一次 permission deny、一次持久 `tool_result(error)` 和一个 receipt/operation，工具与文件副作用均为 0；首 operation completed，独立 100-entry reader 的 read/replay diagnostics 为空。后续 turn 产生单次真实 HTTP 200、completed 结果和单一 receipt，迟到裁决为 `delivered=false`；三笔 raw usage 与 live/durable/cold replay 汇总逐笔一致，原 turn 不变。该正常控制证明 deny 的单结果/continuation 边界，不替代 abort 双结果反例，也不覆盖取消结算、orphan/duplicate 处理、旧 operation reconciliation、SIGKILL、nsjail 或完整 drain；B-X08-001/B-M16-001 继续 open。

## C 组真实 Responses permission-abort 协议共同边（2026-10-18）

`--responses-protocol --permission-abort --sidecar-terminal --case=allow` 通过：真实 `/v1/responses` 一次 HTTP 200，终帧和 raw usage `3522/88/3610`；pending permission `1→0`、取消 ACK `cancelled=true`、sidecar 最终 `agent.execute.cancelled`，迟到裁决 `delivered=false`，工具/文件副作用 0。取消后 92-entry archive 中同一内部 call 只有一条 call message 却有两条独立错误 `tool_result_message`/receipt；生产 pairing 与 ContextStore 报 `Unpaired tool result`，下一 turn 与冷重开 provider POST=0。该边补足 Responses 协议下的 M15→M14→M16→M05/M04 反例，不替代官方协议/SDK、ACP、跨进程恢复、旧 operation settlement、SIGKILL、nsjail 或完整 drain 验收；B-X08-001/B-M16-001 继续 open。

## C 组真实 Responses permission-deny 后续 turn 对照（2026-10-18）

Responses deny 控制复跑通过：两笔真实 `/v1/responses` HTTP 200，wire usage `3522/58/3580` 与 `3681/141/3822`，聚合 `7203/199/7402`；permission request/deny 各一次，工具/文件副作用 0，operation completed。流 call id 与续接 output id 相同，211-entry archive 只有一个 call 和一个 error result，read/replay diagnostics 均为空。该同协议正常控制限定 abort 双结果反例的触发边界；不覆盖官方 Responses/SDK、ACP、结构化 settlement、取消补偿、旧 operation reconciliation、SIGKILL、nsjail 或完整 drain，B-X08-001/B-M16-001 继续 open。

## C 组 ACP permission 方向边界（2026-10-18）

`acp-permission-direction-probe.mjs` exit 0：发送 JSON-RPC 风格 `session/request_permission` 后收到唯一 `INVALID_KIND` error，非 JSON-RPC response，`executionStarted=false`。这是 sidecar 当前协议入口的负向方向证据，不是 ACP agent-to-client permission、双向 bridge 或部署验收；只补 M10/M15 入口边界，B-X08-001/B-M16-001 继续 open。

## B-M07-001 同实例生命周期三态复跑（2026-10-18）

公开 `LoopPluginRuntime` 三态命令 exit 0，覆盖失败 create 后 retry、dispose 后重入、旧 signal 取消后迟到 create。第一态重试先创建新 entries 再因重复 identity 失败；第二态新 generation 被 dispose、finish 短路且 observe 访问旧/新两代；第三态旧 create 返回后 runtime 未 dispose 旧 instance，探针手工收尾。无 provider/transport/writer/外部句柄，故只计 B-M07-001 lifecycle evidence；不升级 M07/X02、四场景卸载、UNI-07、资源树或真实生产 acceptance，问题继续 open。

## B-X04-001 默认 sidecar 物化绑定观察复跑（2026-10-18）

允许的 baseline 观察复跑通过：原 prepared 可调用 materialize，浅复制/structuredClone 在 module call 前报 binding error；默认 sidecar routed 窗口 `65536` 下 `materializations=0`、`execute=1`，post-routing 错误后真实 HTTP 200/turn success，compaction `skipped`，JSONL operation completed，trace complete/reconstructable。该范围没有 cancellation/disconnect，也没有真实 overflow 或修复验证；只补 B-X04-001 的默认 Loop 绑定证据，不升级 X04/UNI 或问题状态。
X09 replacement control 查询已覆盖：replacement 握手使用新 module binding；旧 request 的 `status` 明确返回 `UNKNOWN_REQUEST`，旧 stream 的 `resume` 明确返回 `CURSOR_EXPIRED`，宿主 ledger 仍保留 `result_unknown`。该结果补 transport replacement 与 durable settlement 的边界，不覆盖旧 mailbox claimed item 的 ack/清理、跨 owner 并发或完整资源 drain；X09/UNI 仍 partial，B-X09-001 仍 P1/open。

## 原 owner 存活时不同 turn 的原生恢复（2026-10-18）

`reproduce-host-crash.md` 的 `B_HOST_LIVE_OWNER=1 B_HOST_LIVE_NEW_SCOPE=1` 工具/Steer 两态均通过当前行为断言。第二独立 owner 使用同一 project storage 和同一 TCP sidecar、不同 connection binding 与 turn/run/operation；原宿主停在 durable save 后的 response send，第二 owner 完成前仍存活。两态各 execute/prepare/HTTP 1 次、HTTP200/单 success；旧 entries 前缀及 operation 不变、旧 turn_result=0。工具只追加一次，原 domain success 仍未有 projected result；Steer 原 durable/receipt、inbox mutations 不变，domain inbox 为空且 applied/unapplied=0。

实际新 HTTP 均只带旧 accepted user input 与新 user input；旧 incomplete turn 的 assistant/tool/Steer 未进入请求。工具态 replay warning 1 条、Steer 态 2 条，与 conversation projection 的 completed-turn 过滤一致。SIGKILL 原宿主后独立 `storage.restore()` 分别读到 89/38 entries、diagnostics=[]；旧 ledger incomplete、原 sidecar status running/cancelRequested=false。正式 restore 无诊断与 conversation replay 的 warning 属于不同检查，不能混称全部 replay 无诊断。

覆盖 M05/M16 的持久事实与模型投影、M10 的同实例不同 binding、X08/X09 与 D X12 的直接恢复/admission 交界；没有 replacement 后续恢复链、旧 owner 恢复写入、竞争 append、Gateway/router owner 协调、stdio、nsjail 或部署验证。此处是串行写入窗口的真实 provider/TCP 证据，不是多 writer 仲裁或全 session fence 验收，沿用原责任边；所有模块/UNI/X 与六项问题状态保持。

## 第二 owner 完成后原 writer 续写（2026-10-18）

`B_HOST_LIVE_RELEASE=1` 在上述两开关基础上，通过 IPC 放行原 owner；无生产 writer/序号改写，不删除/重排持久条目。工具态仅在已执行原工具后的 prepare 改为 `toolChoice:none`，结束强制调用；Steer 态沿用原 none。第二 owner 成功后原 owner 才继续，两次 writer 追加不同时竞争，但旧 writer 的 sequence/history 未重新 restore。

加强工具态 session `44790` exit 0：原 entries 68，第二 owner 写至 89；原 owner 再写 sequence `69..83`，共 104 条，重复 `69..83`。原/新 operation completed 分别 sequence 80/86，原/新 success 82/88；工具/文件副作用恰一次，domain result 67 和新形成 projected result 69 各一条。Steer 态 `36143` exit 0：原 entries17，第二 owner 写至38，原 owner 再写 `18..34`，共55条；两 operation completed31/35、success33/37，原 durable/receipt 一份、原 owner applied一次。

两态 `readTranscript()` diagnostics=[]，独立正式 `storage.restore()` 和冷 `resumeAgentSession` 均报 `sequence_not_increasing`；后者模型/runtime 调用0。覆盖 M04 持久 owner→M05/M16 投影/Steer→M10 TCP→X11恢复/UNI-06，以及 D X12 的直接 owner admission 交界。增读 `SessionRuntime.ts:106-152`、`ProjectSessionStorage.ts:337-347`、`SessionEventLogValidation.ts:26-55`、`TranscriptReader.ts:49-84`；只登记调用边 read/partial，不接管 A/D 全模块。沿用 [A-PERSIST-001](../A/issues.md)，不新增 B ID；未验证同时 append、Gateway/router 默认可达、stdio、nsjail、部署或完整 drain。全部既定状态保持。

## D 实际进程死亡后结果内容共同核对（2026-10-18）

[B只读核对](verify-d-recovery-evidence.mjs)执行生产 `SessionRuntime.restore`、`replayTranscriptEntries`、`ContextStore`/completed pairing、`MessageProjector.project` 与 operation ledger recover，并比较 D 原 session、before/after快照、保存的实际模型请求、独立 stdio module日志、效果文件共12个输入。故障A为26→44条、旧ledger unknown、原success fact21；模型占位与生产MessageProjector输出逐字段一致，request34后保存error补偿40、receipt在child response中可见。健康B为35→52条、旧ledger terminal、模型raw精确原success、无新增补偿；两组新工具执行/新domain fact为0、文件与原prefix保持。

增读 `src/context/projection/MessageProjector.ts:20-49,154-203`、`TurnFinalizer.ts:65-84`、`toolBatchStages.ts:118-126` 及 D 恢复probe的原始输入/断言调用侧。占位投影与finalizer补偿是不同阶段，后者在新turn仍pending旧call时构造missing/error，不根据已有domain success恢复内容。两组event log/domain、完成配对/replay均通过，不建立事实/模型/receipt语义一致。对应M05/M11/M16、X08及D X07/X12、UNI-03/05/06；只计read/partial与共同边核对，不接管D实现、不替代新真实provider、nsjail或旧operation结算。所有状态保持，详见[evidence](evidence.md)。

## 实际 CLI 协议入口与完成依赖（2026-10-18）

增读`pilotdeck-agent-loop-sidecar.ts:1-46`、`agentLoopSidecarServer.ts:107-158,195-207`与ACP合同入口/方法/验收表；C的interoperability/method-matrix/permission-direction仅调用内存server，wiring为候选文件/依赖搜索，不能作为ACP往返。B新探针启动实际默认源码CLI，Module hello正对照与ACP initialize/new/prompt、无id cancel负向对照均有完整wire/exit产物。后四条为Module INVALID_KIND且无jsonrpc/id；不是ACP notification违规或有效取消，亦未调用execute/provider/Gateway。

[protocol-gates](protocol-gates.md)将七种协议/接口面、四场景、五X边与八UNI门禁的完成依赖分别登记；本轮只增M10/M11相关transport调用侧read/partial与协议入口证据，不登记ACP adapter实现或关闭任何门禁。实际CLI EOF退出只在零execute场景成立，不作业务资源drain通过，全部原状态保持。

## 权限等待的实际 local.dispose（2026-10-18）

真实Qwen/Chat Completions→Gateway WebSocket→默认stdio→custom ask工具，在pending1时调用原local.dispose、WS不关。补证运行返回回调首次await前project disposed/lease0、已观察stdio退出，pending0/late allow=false/工具0；9项client/durable事件一致、单aborted终态及cancelled ledger，但同call两error receipt使35-entry冷Context/completed pairing报Unpaired tool result（domain/read/replay通过）。wire3477/28/3505与aborted usage{}分开记录。

首轮未经监听器干预的进程因默认post-turn async拒绝exit1；第二轮显式监听unhandledRejection留存证据，exit0不证明默认进程存活。只增M05/M10/M14/M15/M16调用边read/partial，主动卸载、X08及UNI-03/05/06/07局部证据；引用B-X08-001/B-M16-001和E-04，不接管E代码。不覆盖新turn/cold resume、MCP/子运行/退役provider全树、其他协议/隔离/部署，不升级状态。脚本、原失败与完整JSON见[证据](evidence.md)。

后续`--cold-reopen`补上独立实际Gateway重开：精确同请求逐字段重放原9事件、零transport/JSONL写入；SDK配置不同的conflict保留控制。连续两个新run实际默认stdio握手后均在provider前拒绝原Unpaired tool result；Gateway completed/model_error与durable ledger result_unknown/TRANSPORT_INTERRUPTED并存。原34-entry前缀、原cancelled operation、旧run/events及invocation原文保持，最终52条、工具/provider新执行0，domain accepted但Context/pairing仍拒绝。只增M05/M10/M16与X08、UNI-03/05/06恢复消费者证据，未知码不代表真实网络中断；其余资源/协议/部署限制及全部状态保持。

## 实际 Gateway/stdio 磁盘插件启动（2026-10-18）

[五态探针](verify-gateway-plugin-startup.mjs)补真实createLocalGateway/RemoteGateway/socket/default CLI/loader装配：正常beforeRequest stop、未安装、API1、第二create抛错、order循环；生产读取JSONL/ledger及client/durable事件核对。五态provider tripwire0；正常operation completed，create/cycle failed，missing/API错误在operation started前拒绝。domain/Context/pairing均通过；部分create逆序清理已返回实例，cycle在两create后才拒绝并逆序dispose。

增读loader/config/protocol/assembly/createLoopComposition调用边，`parsePluginManifest.ts:61-66`，`agentLoopSidecarClient.ts:353-371`、default factory:199-205、AgentLoop:140-195、LoopPluginRuntime:49-105/330-358及agent/lifecycle/ordering:1-24，均为read/partial。对照module-entity-contract:159-174/640-649，现行plugin身份声明不含required/optional/safety契约，instance.order循环在create后校验；未将缺失能力字段或创建前循环校验记通过。snapshot marker不计持久状态迁移/管理回执，局部dispose不计外部资源树；M07/四场景启动/UNI-01/04/05/06/08只增局部证据，既定状态保持。

## host describe 后磁盘漂移（2026-10-18）

真实Gateway/default stdio的`--drift`在握手observer主动修改临时版本或删除entry，失败marker均空；accepted后factory错误令宿主普通agent_invalid_state/model_error与durable result_unknown/TRANSPORT_INTERRUPTED并存。恢复文件后新run为新stdio/module binding、单插件成功生命周期，旧unknown/prefix/run/events不变；精确旧请求零执行重放原5事件，9→18条均domain/Context/pairing通过、provider/tool执行0。初次限制与加强PID/marker产物均保留。

只增M07/M10与四场景启动后故障/替换、UNI-04/05/06调用边read/partial：loader:35-49、client:353-371/815-868/679-735/1020-1048/1348-1356、server:259-270/311-320/393-424。server先accepted再factory、普通factory错误final缺AgentLoop result，client转unknown；TRANSPORT_INTERRUPTED不当真实断网证据。没有完整execute wire或原sidecar status查询，不把源码分支叫双方实时status；manifest/state/全资源树等原缺口保持。
