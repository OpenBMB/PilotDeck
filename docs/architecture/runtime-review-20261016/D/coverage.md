# D 组覆盖

## 当前符合性矩阵（2026-10-19，优先于历史覆盖状态）

本节是本次审查的判定入口。下文历史“已读/部分/未审”只描述当时阅读或运行覆盖，不等于符合性。四态固定为：**满足**（限定范围有代码及相称证据）、**不满足**（有明确代码缺口或反例，含适用目标协议要求但尚未实现）、**证据不足**（现有证据不能确定所要求的完整行为）、**不适用**（条款具有明确启用前提且当前场景未触发）。未发布不免除适用目标要求；区分目标与现行公开API只限定违约描述，不降低目标符合性判定。移交其他组是审查分工，不是条款不适用或第五种符合性结论。同一条款已有明确缺失/反例时不以“证据不足”掩盖。证据不足可以作为完成审查的结论，但不能成为实现通过的结论。

基线为指定 worktree 的 `44440c9fd23eacc73d0826e662f746bd28da5aa1` 及保留的 dirty source；代码行号指当前 checkout，远端归档/本地归档反例分别注明，不能仅由 HEAD 相同认定全部源码相同。10-19 仅补充阅读和文档，没有新测试、构建、远端运行或新探针。

### 权威来源与适用范围

以下缩写均为本地引用，不新造协议编号。唯一权威索引是 [ME:8–34](../../module-entity-contract.zh.md#条款主题与唯一权威入口)；同主题以该索引指定正文为准，示例、试点状态和方法表不另设规范。

| 缩写 | 源文件及适用行 | 本组用途 |
|---|---|---|
| R | `docs/architecture/agent-runtime-contract.zh.md:19–38,92–105,158–183,195–201` | Context/Transcript/Request owner、身份与保存后应用、unknown、完成屏障 |
| ME | `docs/architecture/module-entity-contract.zh.md:42–73,75–96,118–174,178–211,239–346,409–430,454–471,498–516,543–648` | SEP、UNI、声明/能力、通信/生命周期、查询/类型/重放、挂起/投影和一致性 |
| MI | `docs/architecture/agent-runtime-internals.zh.md:275–310`，M16/M17 交接从 313 行起 | M14/M15 六单元、12 检查点及双方接口 |
| MG | `docs/architecture/agent-runtime-migration.zh.md:77–100,121–122,138–174,223` | owner 分段、X01–X15、全局 63 单元/126 检查点 |
| MR | `docs/architecture/module-responsibilities-review.zh.md` 的模块内部/跨模块维护卡及 D/SEP/MC/TRACK 原问题 | 分工及问题状态；本组不另设全局裁决 |
| V2 | `docs/pilotdeck-module-communication-sop.zh.md:3–13`、`docs/pilotdeck-module-protocol-v2.schema.json` | 现行 hello/method/stream/observation/receipt/unknown；schema 只拥有 wire 结构 |
| LU / EXT | `docs/architecture/lifecycle-units.zh.md:15–31,65–75,136–169` / `extension-session-contract.zh.md:80–96`（ME 权威索引指定主题） | D 只审工具阶段交接及 session binding/fork；扩展贡献、输入、插件状态、renderer/resource 的内部实现由原负责组审 |

全局计数不变：M01–M21 各 a/b/c，共 **63 单元/126 检查点**。D 主审 **M14.a/b/c、M15.a/b/c，6 单元/12 检查点**；sandbox/SEP/world 是独立领域依赖，不另增 M 单元。其余 **57 单元/114 检查点**保留原分工：M01–04/M18 由 A，M12–13 由 C，M05–08/M10–11/M16 由 B，M09/M17/M19–21 由 E；具体文件 owner 仍按 MG/MR，不因本组读取接口转移。该57/114移交原组，D不作独立内部实现判定，**对全局审查仍适用且未由 D 宣布通过**。与 D 相关的交接列于 X 表。

### 证据索引

以下 E 编号仅为本页引用，完整运行条件、首轮失败和原始输出见 [evidence.md](evidence.md)。均为保留证据，本轮没有重跑。

| 证据 | D 内相对路径/外部归属 | 能证明与不能证明 |
|---|---|---|
| E1 | `artifacts/session-world-permission-five-modes/fresh-process-query.json`；`artifacts/stdio-builtin-write-five-modes/fact-model-join-query.json` | 实际 Gateway/stdio/builtin/native fs，审计 provider、确定性模型；decide 各1，效果1/0/1/0/0；非 abort 四案 fact/message/model/receipt 一致；不等于生产 nsjail/真实模型 |
| E2 | `artifacts/host-drain-process/`；`host-pending-process-return-snapshot/`；`host-replacement-dispose-failure/` | 独立进程证明 Host drain/late return 边界；provider 故意不代替 Host 全局清理。同步 throw 是注入边界故障，不推断 nsjail 泄漏 |
| E3 | `artifacts/world-close-admission-corrected/` | 实际 native world 在 draining/closed 仍启动新效果；不是完整 Gateway 派发或 nsjail 泄漏证据 |
| E4 | `artifacts/sdk-isolated-node22/` | D-only clean tsc/import 成功，公共 entity 源码/导出缺失；不是现有 SDK 实体 API 已可用 |
| E5 | [original-eight-matrix.md](original-eight-matrix.md)；`artifacts/original-eight-observed-assertions/`；`unknown-jsonl-observation/` | 原八项仍0/8；stub 调用观测与实际 JSONL/TCP unknown/error receipt 分层，不弱化断言 |
| E6 | `artifacts/gateway-permission-abort-stacks/`；`archive-permission-abort-recovery/`；`archive-effect-abort-recovery/` | 两个保存调用的 owner/栈、两个收据、重复结果和 replay 失败；归档源码本地复现，不认定远端失败同根因 |
| E7 | `artifacts/builtin-write-process-restart/`；`sidecar-process-restart-receipts/`；`direct-crash-operation-retry/`；`direct-builtin-unknown-default/`；`direct-builtin-unknown-ledger-query/` | 真 SIGKILL/新 PID、效果不重复及原 owner 拒绝重执行；旧 operation unknown/incomplete、普通 Error 和默认协调缺口仍在 |
| E8 | `artifacts/pending-crash-same-root-recovery/`；`host-crash-same-root-recovery/` | 同目录新 turn 可运行；旧成功 fact/占位/补偿结果分歧或旧 call 不进模型，不是旧操作已恢复 |
| E9 | `artifacts/completion-gate-audit-corrected/` 与证据页远端归档记录 | 原完整 Linux run 68 mandatory：62 PASS/2 FAIL/3 NOT_RUN/1 N/A。r3 真模型三案 PASS 是另一次无 delegated cgroup 的 run；后续 cgroup.procs Permission denied 也另计 |
| E10 | `artifacts/concurrent-session-permission/`；`cross-session-permission/`；`cross-session-permission-crash/`；`cross-session-permission-crash-delayed/` | 并发 ask/错 scope/重复与迟到回答、session 隔离；sidecar 死后显式授权仍可执行，不是未经授权执行 |

### M14/M15：12 检查点

行范围内的注册、调用、异常、finally/释放和下游交接均按符号阅读；“满足”仅覆盖该检查点列明语义，不传递为整个模块通过。跨组复验是修后验收条件，不是等待其执行才能交付本次审查。

| 检查点/条款 | 实际覆盖：文件、函数/行 | 输入、状态 owner、输出及失败边界 | 四态/证据与差距 | 双方及共同复验条件 |
|---|---|---|---|---|
| M14.a.1 / MI:286–290 | `ToolRuntime.ts:44–263,630–659,661–827` execute/validation/helpers；`hostToolPort.ts:135–311,361–391` raw/batch | calls/args 先验证；M14 管 batch 输入；非法调用生成失败候选不启动 effect，不写 Context | **满足**：结构/参数与前置拒绝路径已读；历史 capability/permission fixtures及 E1；不涵盖各业务 tool 内部算法 | D M14 ↔ B M16；变更校验时核对非法调用执行0、结果只投影一次 |
| M14.a.2 / MI:286–290、X06 | `ToolRuntime.execute:264–361`；`hostToolPort.ts:50–132,422–444` permission adapter/host context | descriptor + host scope → M15；M14 消费决定，不自造 allow；sidecar path 与 native ToolRuntime path 分别装配 | **满足**：E1/E10 的受支持 stdio/TCP 装配每 call decide1、错 session 拒绝；全部 provider 组合另列 X06 证据不足 | D M14/M15 ↔ E M17；同 operation 保留 host binding、deny 不启动，无双层授权 |
| M14.b.1 / MI:287–290 | `ConcurrentToolScheduler.ts:14–63`、`SequentialToolScheduler.ts:6–18` executeAll；`ToolRuntime.ts:364–443` | scheduler 拥有批次顺序/在途 Promise，具体工具/provider 拥有效果；并行安全判断后启动，返回原序结果 | **满足**：代码分支及历史 scheduler/capability 证据；E10 只读并发正反例；不声称并发写工具全覆盖 | D scheduler/tool ↔ 独立 provider；新增并发能力需逆序完成、拒绝/失败下结果顺序和效果计数 |
| M14.b.2 / MI:287–290、ME:197–211 | schedulers finally drain；`toolExecution.ts:31–100`；`ExecutionWorldBundle.ts:112–253`；Host:34–78；Lease:22–56 | 取消等待已开始任务；world/handle 拥有进程释放，Lease 合并 release；不得以 dispose 返回代替全部排空 | **不满足**：E2 Host 不排 active/late handle、E3 native world 关闭仍可接单；通用 scheduler 的 finally 等待不消除此反例 | D world/SEP ↔ E M21/装配 owner；统一 stop_accepting→drain→dispose，实进程退出及全部公开 Port 拒绝新工作 |
| M14.c.1 / MI:288–290、R:158–183 | `ToolRuntime.ts:385–458,605–659`；`hostToolPort.ts:313–420` unknown/transport；M17 client catch 与 `TurnRunner.ts:584–607`（E01） | raw success/error/unknown → result 候选；报告错误不证明零效果；未知由原 owner 核对，不改成确定业务终态 | **不满足**：局部 adapter 标 unsafe/unknown，但 E5/E7 的链路最终 ordinary Host error 与未知账本并存；E8 旧成功事实与模型结果分歧 | D M14 ↔ B M16/A-C M04/E M17-M03；typed unknown 穿透、原效果可核对，禁止由 error receipt 推断未执行 |
| M14.c.2 / MI:288–290、X07 | `toolExecution.ts:31–100` pump/drain；`toolBatchStages.ts:29–127` execute/commit/compensate；`ToolRuntime.ts:472–626` audit/events | transient result/event queue 交 M16；观察异常隔离，finally 等已启动执行；M04 保存、M05 应用 | **不满足**：单个 pump 的 tail drain/observer isolation 有代码支持，E1/E6 取消仍对同 call 保存两条结果；不能以局部 drain 当共同交接通过 | D M14 ↔ B M16/A-C M04；raw recordKind 与 message 区分、保存各一次、保存成功投影失败不重做/重存 |
| M15.a.1 / MI:306–310 | `PermissionRuntime.ts:16–456` decide/rules；`InteractionPolicy.ts:6–47`；`ProjectSessionRuntimeBundle.ts:247–444,775–837`；`hostToolPort.ts:422–444` | host 规则/模式/scope 为权威；缺可回答能力拒绝；wire 只传描述，不提升 host policy | **满足**：规则优先级、profile admission、blockedToolNames 已读；E1/E10 scope 和 readonly 对照 | D M15 ↔ host composition/E transport；伪造/缺 scope、缺 answerer、配置 deny 不得变 allow |
| M15.a.2 / MI:306–310 | `PermissionRuntime.decide:16–161` 及 helpers163–456；`ProfiledPermissionDecisionPort.ts:23–51` | 唯一规则决定 allow/deny/ask；profile 仅限制 ask，不另建 pending owner | **满足**：历史权限五案及 E1；deny/timeout/abort 执行0，allow/ask-allow执行1 | D M15 ↔ M14；每种模式核对决定次数及最终许可，不以日志代替许可 |
| M15.b.1 / MI:307–310、ME:454–471 | `GatewayPermissionBus.ts:52–113` register/consume；`createGatewayPermissionHook.ts:20–240`；`SessionInteractionBundle.ts:94–266,273–322` | ask 注册 request/session/binding，等待一次 answer；pending 是 M15/Gateway 交互状态，不是工具执行账本 | **满足**：E1/E10 双 pending、逆序答复、错 session、重复 answer；accepted/delivered 只说明交互投递 | D M15 ↔ E Gateway/M17；同 request scope/generation 对应、一次消费，无执行或持久保存职责转移 |
| M15.b.2 / MI:307–310、ME:197–211,454–471 | `GatewayPermissionBus.ts:98–179` invalidate/deny/dispose/reconnect；hook abort/timeout；M17 connection cancellation | 本地 abort/timeout/teardown 无效化等待；连接死亡需要两端明确谁触发失效，迟到 answer 不复活旧执行 | **不满足**（共同 disconnect 边）：本地取消有正证据；E10 SIGKILL 后250ms A ask 仍 pending、显式 late allow 仍 delivered并执行。不是无授权执行，不据此重开问题 | D M15/M14 ↔ E M17/Gateway；连接结束传播取消、pending 清零/失效、迟到 allow 不启动，健康 B 不受影响 |
| M15.c.1 / MI:308–310 | `PermissionRuntime` finalize helpers；`ToolRuntime.ts:264–361`；permission adapter:50–110 | 规则及 answer 固定最终决定，M14 单次消费，deny 不执行；断连仍依 M15.b.2 处置 | **满足**：E1 每 call 一次最终 permission、效果计数和 E10 错 scope 对照；不替代 disconnect 失效检查 | D M15 ↔ M14；重复 answer/dispatch 不产生第二决定或第二 effect |
| M15.c.2 / MI:308–310、R:92–105 | `ToolRuntime.ts:472–491,499–560,605–626` audit/lifecycle/report；`PermissionRuntime.ts:16–161` decision delivery | M15 决定、M14 audit adapter 交存储；诊断/审计不能授权或声明持久提交 | **证据不足**：E1 有最终决定及审计/业务消息局部观测；完整 permission audit 的持久 owner/失败契约/重启查询未形成共同验收；不新增审计权威 | D M15/M14 ↔ audit persistence/M04 owner；同 decision 身份、审计失败按声明传播，query 区分决定、投递、保存 |

### SEP-01–10 与独立执行环境

| 条款 / ME:83–96 | 覆盖与四态 | 差距、证据、责任及修后复验 |
|---|---|---|
| SEP-01 | **满足**：Provider.ts:4–141 类型/registry；Module.ts:4–24 validator；Host.ts:21–55 依赖与可选方法拒绝；Sandboxed* 端口见下方补充表 | 历史 module/Port 测试；只确认当前必需方法/版本兼容，完整目标 manifest 另列 |
| SEP-02 | **满足**（tracking 方法语义）：Tracking.ts:54–108 固定 handle entity、每次逻辑方法独立 operation、dispose Promise 合并；Lease:42–56 | 不把重复方法确认当持久收据，E2 Host 排空另判；tracking owner 改动后需核同一实例身份/不同操作/重复 dispose |
| SEP-03 | **满足**（provider adapter）：Tracking.observe:81–108 调用一次、错误保留并记录 unknown，不自动重做 provider | 这不是全链路 unknown 通过；M14.c.1/X12 的 E5/E7 反例由 D/E/原 owner 共同复验 |
| SEP-04 | **不满足**：Tracking.query:40–51；副本/有界 store 复用已有机制，但 incomplete 一律变 truncated | TRACK-04；D tracking ↔ E store/query，保留 gap/conflict/downstream 原因并核对内外查询 |
| SEP-05 | **不满足**（适用目标能力缺失）：Gateway/runtime 进程内查询试点；SDK index:1–48/package exports 无 entities；E4 | D-ENT-LOAD、SEP-05/06 是已确认交付缺口；ME:75–80“待实现”说明不是现行公开SDK API，不豁免目标协议要求；SDK/Gateway owner 交付后核旧端 unsupported/session/schema/同源查询 |
| SEP-06 | **不满足**（目标完整链路所需公共实体入口缺失）：真实 Gateway/stdio 工具链 E1 不等于完整 SDK submit+entities | 尚未验证的完整turn行为另为证据不足，但已确认的源码/导出缺失足以判本项不满足；不能由普通 query=function/clean tsc 推成满足；SDK/Gateway/M14/M15 同一 turn 联验 |
| SEP-07 | **不满足**（完整同契约验收）：NsjailProvider.ts:71–721 及各 session ports/helper 已审；E9 完整 run FAIL | ENV-01/SEP-07，LIFE 两案失败；其他 nsjail/模型/隔离局部通过与 cgroup enforcement 缺证分开；需真实 Linux 完整适用 run |
| SEP-08 | **不满足**：Host:34–78、Lease:22–56、NsjailProvider:129–414、Storage:10–60 | E2，直接 Host shutdown/late create 与 native world E3 反例；可选 fork/delete 有代码及历史测试，不能抹去整体生命周期缺口；明确 Host/provider/lease 唯一 drain 责任后联验 |
| SEP-09 | **不满足**：ToolRuntime:44–659、toolBatchStages:29–127 与 M16/M04 边 | E1/E6/E8；非取消四案消息收据 join 不补足 raw fact，取消重复保存/重启表达分歧；D/B/M04 共同核事实、文件快照、消息和 receipt |
| SEP-10 | **证据不足**：Tracking.observe:81–108、ToolRuntime report605–626、hostToolPort/M17、RuntimeObservation | 当前 trace 缺真实 provider attempt/log，不能证明跨 sidecar parent/attempt/trace 全链；D/E 与 provider 联验 sink 失败不改业务、身份保留 |

### 通用条款适用性与结论

条款没有独立编号时使用正文行范围定位；同主题细分要求在本行内分别处置，不能把条件性目标当现行 wire 字段。

| 来源/主题 | 实际实现覆盖与四态 | 差距/限制、双方和共同复验条件 |
|---|---|---|
| ME:42–73,285–324 领域 owner/身份/方法确认 | **不满足**（完整边界）：Provider/Host/Lease/Tracking；ToolRuntime/PermissionRuntime；toolBatchStages；状态表见下节 | 基本领域分工成立，但 MC-05 owner 未闭环、SEP-08 生命周期反例、X07 同类重复写；D ↔ session/M04/B/E，需按字段/recordKind 核所有写点 |
| ME:157–174 声明/依赖 | **不满足**：Module contract4–13仅有identity/version/scope/methods/replacement/owner片段，validator15–24只校验provider.id、contractVersion和必需方法；createLocalGateway591–595在已传入provider实例上wrap；Host constructor21–24/replace26–30直接绑定，ProjectRuntimeResourcesBundle276–299只校验storageRoot/probe | 缺完整manifest或等价装配记录中的依赖/能力版本、安全替代、state/lifecycle/observation等要求及创建实例前完整校验；现有局部校验/回滚不等价于能力冲突、重复owner、依赖环检查。D/装配owner须先校验完整声明再创建实例，失败回滚；无需为此新增v3 wire。MC-03原问题保留 |
| ME:178–193,239–258 方法语义 | **满足**（D 主路径）：ToolRuntime execute、scheduler executeAll、M15 decide、SEP create/stop/dispose；query 只读；hook 交 M09 | command/query/observation 分工、顺序/并行与事件隔离已有代码证据；**证据不足**：所有扩展点 waterfall/bail/serial 的全局适用性由 E/M09 等审；D 不泛化 |
| ME:197–211 生命周期 | **不满足**：下方四场景表，Host/world 反例 E2/E3；权限 disconnect E10 | D ↔ E M17/M21/Gateway及装配；停接单、在途排空、释放各有独立事实 |
| ME:262–273 实体 query | **不满足**（completeness及project/session范围）：Tracking.query40–51 TRACK-04；E既有E-20/E-21确认query缺project身份及完整性跨session污染；SDK目标入口缺失按SEP-05/06判**不满足**；**证据不足**（完整actor授权、分页行为） | 当前 memory/process_local 试点无历史 SLA，未接入实体为空不表示不存在；D tracking ↔ E query/Gateway/SDK，校验 scope、reasons、同源、只读。目标未发布不免除适用要求；尚未核实的分页行为保持缺证，本轮不重跑E探针 |
| ME:275–283,621–631 类型权威 | **满足**（D Port 类型来源）：Provider.ts、PermissionDecisionPort.ts、ExecutionWorldBundle.ts、hostToolPort 序列化复用既有类型；**证据不足**（自动一致性闭环） | 未有全套生成/校验脚本证明；不存在该脚本本身不额外定违约。协议/Port/SDK owner 核 wire schema映射及负例；E4 缺实体类型出口另记 |
| R:19–38,92–105；ME:326–333 持久/恢复/fork | **不满足**（D 共同边）：Storage:10–60 generation/retarget、Nsjail fork326–381/delete383–402、toolBatchStages、M04/M16 | E6/E7/E8：已保存未应用后的补偿重复，旧结果恢复缺口；fork/delete代码覆盖不等于全部 backend 持久场景；D/B/M04/E 联验 generation、同 operation、不重执行 |
| ME:335–339 请求来源/重建 | **证据不足**（D 相关片段）：E1 比较同 call raw/message/下一模型，E8 实际请求暴露分歧；非 D 的 canonical/provider-attempt 算法归 B/C | 没有逐 provider attempt 重建全证据；D 结果交 B M11/M16/C M12 后应按原 request snapshot 查询，不从关联日志猜精确请求 |
| ME:341–346 实体历史 | **证据不足**：SEP lifecycle 已接 store；permission/tool 日志和消息不是所有实体统一历史 | D/E 需同一 sink 的真实两来源、重启缺口/完整性证明；不把未接入实体空集当不存在或完整 |
| ME:409–430,580–618 内部/跨模块卡 | **满足**（本轮审查交付）：本页12检查点、状态表、X表记录前后置/owner/失败/重验；实现符合性仍逐行四态 | 本页是 review card，不宣称 production manifest 已实现；涉及变更须两端重审 |
| ME:454–471 挂起/回答/恢复 | **不满足**（permission disconnect 边）：Bus/Hooks/Interaction 全覆盖，M15.b.2/E10；本地 abort/timeout/错 scope 正例保留 | accepted/delivered ≠ consumed/committed，D/E 对 request/generation/断连失效联合复验；“不得复活旧Promise”仍适用于D交互恢复，不能因未声明能力排除；A2A resume token专项移交对应owner，不作D内部判定 |
| ME:498–516；R:158–183 投影/完成/未知 | **不满足**：M14/M16/M04/M17/M03 边；E5/E6/E8 | raw fact、event、model message、receipt 不能互替；unknown不得凭 error receipt变确定终态。D/B/M04/E 复验取消/restart下结果一致与各完成屏障 |
| ME:543–569 契约一致性验收 | **不满足**（实现验收）：E9完整FAIL、E5原八项0/8及 E2/E3/E6反例；本轮 review 完成另计 | 原失败不弱化、不合并不同 run；修后只重验受影响条款/双方及必要真实环境 |
| ME:633–648 插件安装/兼容/生效 | **不适用**仅限本次未发生插件安装/启用/废弃/移除事务时的该事务回执与迁移条款；provider替换的公开契约兼容/能力检查仍适用且**不满足**（Host.replace26–30未经完整声明校验直接绑定，见ME:157–174） | 事务触发型N/A不免除目标管理能力要求，也不把未发布能力排除；Host.replace future-scope绑定局部成立，旧scope drain仍有SEP-08反例。D/装配owner先验版本/能力/owner/依赖再创建绑定，管理回执不等于业务提交 |
| V2:3–13 hello/method/stream/obs/receipt/owner query | **满足**（D adapter 局部）：hostToolPort permission/batch/identity 与已宣告方法；**不满足**（unknown共同链）：E5/E7/E01 | M17 handshake/ACK/dedup完整性归 E；D消费/原owner不可按ACK/observer重做；STEER条款6移交B/A/E，不以审查分工判N/A |
| LU:15–31,65–75,136–169 阶段/固定提交/取消 | **不满足**（D共同提交边）：toolBatchStages65–127及E6；取消先拒绝本地等待而Host仍保存，补偿再保存，违反开始提交须等确认的边界；**证据不足**（所有toolResults扩展点） | D/B/M04复验beforeToolCommit保留身份/数量/顺序/权限阻断、无直接Context写入、固定commit不重试；B拥有插件effects裁决内部。completed/取消事件不充当业务持久事实；LU不新增宿主崩溃exactly-once保证 |
| EXT SESSION:80–96、SESSION-01–05 | **证据不足**（D执行环境/文件恢复片段）：Storage10–60、Nsjail fork326–381/delete383–402、E7/E8；历史新turn/局部fork不证明组合恢复 | A Session固定源历史 ↔ B Context ↔ D provider/checkpoint；核新身份/generation、源历史不变、无外部效果重放，分别报告历史/文件/环境恢复范围。插件快照版本和任意历史点内部归A/B；不把未来组合恢复保证强加现有API |
| ME 权威索引的其余专项主题 | 移交原专项owner，D不作内部符合性判定：A2A、ACP、Memory、渠道、扩展贡献/输入/插件状态/展示/资源发现、Loop策略及各独立业务模块内部算法 | 审查分工不构成条款N/A；适用目标是否缺失由对应owner判定。MCP/任务/plan经过D仅核Port/效果边界，不继承其内部通过结论 |

### UNI-01–08：状态、机制和写入点

下面是 D 的机制复用表。资源注册表和 Promise 并非仅因“多个 Map”就构成第二权威；必须按同一职责/实体 scope 判定。调用方传入的业务 owner 状态与 transient cache 也不能混为一类。

| 机制/实体/scope | 唯一 owner、Port与创建/注入 | 本地状态/全部已定位写入范围、来源与释放 | 查询/兼容及差距 |
|---|---|---|---|
| provider/handle，process+session/generation | Host/Registry、SEP Port；ProjectRuntimeResourcesBundle:276–330 注入 | Registry.ts（位于 Provider.ts）104–141 map；Host:10–82 providers/pending/disposed/disposePromise；NsjailProvider:61–69集合，129–324创建/回滚、326–414 fork/delete/dispose。是资源领域权威，不是工具事实账本 | lifecycle方法确认≠持久提交；Host active drain SEP-08，Nsjail有自身handles清理但不抹去通用Host缺口 |
| lease，session | `SessionExecutionLease.ts:9–61`，router/composition创建，acquire/release Port | acquirePromise/handle/releasePromise/stopped 22–56；从绑定provider取得，stop后拒绝、late handle释放，release共享Promise | 释放确认由lease等待；不由Host pending集合代替。E2正反例 |
| execution world，project/session | bundle/native factory112–239、sandbox提供者；session world由handle注入 | active Promise集合/AbortController/provider资源；track118–132、dispose227–253；Nsjail fence/stop129–324；底层child/fs/transport见补充覆盖 | 权威是资源存活/效果，非消息；native world缺stop_admission D-WORLD-01；backgroundTasks暴露具体类 MC-03 |
| permission rule与pending，session/turn/request | PermissionRuntime:16–456；Profiled port23–51；InteractionBundle94–322 注入Gateway hook | rule snapshot/decision由M15；Bus pending52–113、cleanup120–179；hook timeout/abort在20–240。答案来自interaction，不持有执行权 | Bus是交互投影/等待，不是M04历史；断连未触发失效见M15.b.2/E10；最终许可消费在ToolRuntime264–361 |
| tool batch/原始结果/事件，operation | M14 ToolRuntime、scheduler；`toolExecution.ts:20–115`、`toolBatchStages.ts:29–127` | runtime输入/结果、并发Promise、event queue与observer副本；执行/入队/消费/尾部finally排空；batch结束不成为独立query store | raw事实不等于M16模型消息；M16/M04共同单次保存反例X07，不能靠event buffer生成receipt |
| readFileState/writeSnapshots，调用context | ToolRuntime:44–65 创建/传递 Map，context业务字段在tool consumer维护 | 读取/写快照用于文件变更；本轮只核M14创建/注入及报告562–603；各文件工具写入/失效的领域owner未闭环，沿用MC-05 | **证据不足**；明确非D业务工具内部审查边界，未把这些Map判为已证实第二数据库；D↔session/fileHistory owner须列全部consumer写点及失效 |
| plan/task/fileHistory，独立领域scope | ProjectSessionRuntimeBundle对应注入；ToolRuntime只调用既有Port | planTodo gate249–263；fileChanged562–603；world.planStorage/backgroundTasks。D不接管plan/task状态机 | 跨Port调用已审；各业务内部写点归原owner，MC-03/05原问题保留 |
| tracking，Gateway process与session filter | RuntimeObservation + RuntimeEntityStore由createLocalGateway注入；Tracking:30–108适配 | constructor34–37可隐式new store（TRACK-03）；observe80–107生成当前operation记录/异常隔离；wrap55–78方法包装，没有私有记录数组 | query40–53读同store兼容投影，但incomplete→truncated（TRACK-04）；durability=memory，不反向修改领域状态 |
| 持久message/Context/transport/observation | M04保存、M05 Context；M16配对；M17RPC pending；M19事件副本，各scope由原composition创建 | D经hostToolPort135–469 / toolBatchStages29–127交接；各账本作用不同，不合并为一个终态store | E5–E8；D读取两端合同/反例，不宣称M04/M05/M17/M19内部全审；共享核对operation/toolCallId/recordKind/receipt |

| UNI / ME:118–149 | 四态与直接依据 | 双方及复验 |
|---|---|---|
| UNI-01 机制归属 | **证据不足**：上表已列owner/Port；MC-03具体class边界、MC-05文件状态owner仍待定 | D tool/world ↔ task/session；形成唯一字段owner及全部consumer说明，不用目录名称替代 |
| UNI-02 统一追踪 | **满足**（SEP adapter）：Tracking:54–108→RuntimeObservation共享信封，未另存私有数组；ToolRuntime audit/report不被本审查当实体权威 | D tracking ↔ E observation；注入sink失败不改provider结果，记录不重写业务 |
| UNI-03 单写/提交 | **不满足**：E6同call两条M16结果经M04保存；原始fact与模型消息本是两类记录，未误删合法记录 | D/B/M04；每recordKind保存一次，保存成功未apply时只修投影，保留原receipt |
| UNI-04 装配实例 | **不满足**：TRACK-03 Tracking.constructor34–37隐式创建隔离store，生产显式注入正例不能抹去其他调用路径 | D tracking ↔ E composition/query；显式scope root注入并核全部调用方同源 |
| UNI-05 身份因果 | **不满足**（共同结果边）：E6双终态补偿、E8 raw/model/synthetic分歧；provider方法独立operation与transport attempt区别已核 | D/B/M04/E；保留原operation/父子attempt/producer身份，取消/restart不生成第二终态事实 |
| UNI-06 查询兼容 | **不满足**：TRACK-04；SDK实体接口缺失亦为目标不满足，未伪造为现有API | D tracking ↔ E query/SDK；同源读取、完整性原因保留、旧端明确unsupported |
| UNI-07 本地状态 | **证据不足**：资源/Promise/transient队列已逐项分类，MC-05 readFileState/writeSnapshots全部consumer/失效未闭环 | D↔session/file tools；区分缓存与领域权威、重建来源/失效/释放，不引入新存储 |
| UNI-08 行为证明 | **证据不足**：SEP真实接线和M16/M04 message joins有证据；同sink两个真实领域实体来源/全release/缺口未完整证明，不能用测试Context/Permission样例冒充已迁移 | D/E/第二领域owner；真实双来源、无重复效果、失败隔离、同源query和释放负例 |

### X01–X15：范围、双方及共验

来源 MG:138–174。非D主边标明移交原组，属于分工而非条款“不适用”；D不作内部判定，不能以未发布免除对应组的目标协议要求。三条主边及相关边都保留原问题ID。

| X | D适用性/四态 | 实际双方/已审边界、缺口与共同复验 |
|---|---|---|
| X01 | 移交A/B，D不作内部判定 | M01/M02/M04/M05；D只消费已接纳calls，不审核输入保存内部流程 |
| X02 | 移交B，D不作内部判定 | M07/M05/M06；D执行Port不拥有Loop effects仲裁 |
| X03 | 移交A/B，D不作内部判定 | M07/M08/M04/M05；无D压缩权威 |
| X04 | **证据不足**（D结果到下一请求相关片段） | B M05/M11 ↔ C M12；E1实际model raw局部一致/E8分歧；D不能替代canonical/attempt重建全审 |
| X05 | 移交C，D不作内部判定 | C M12/M13；tool effect不是模型usage settlement |
| X06 | **不满足**（完整共同边，X06-D仍partial/open） | D M15 PermissionRuntime/Bus/hook ↔ D M14 ToolRuntime264–443 ↔ B M16；E1一次授权正例，E10 disconnect晚答仍执行，E2/E3资源排空反例；修后一次决定、deny/取消0effect、worker退出、真实provider与M17传播共同检查 |
| X07 | **不满足**（X07-D pending） | D ToolRuntime385–626/hostToolPort135–420 ↔ B toolBatchStages65–127/applyToolResultMessages ↔ M04 persistLoopMessage；E1消息收据/M16 join成立，E6重复同类保存、E8结果分歧；按operation/toolCallId/recordKind查询原fact与message，各一次、重启一致 |
| X08 | **不满足**（X07-D共享，不重开） | B M16配对/补偿 ↔ M04 writer/M05 Context；E6两次保存前均本地取消、零apply，finalizer再次补齐。修后保存成功保留receipt并恢复投影，迟到结果不二次关闭pending |
| X09 | 移交A/B，D不作内部判定 | B M10 ↔ A M04/B M05；权限request answer不是Steer item applied ack |
| X10 | **证据不足**（D调用端） | ToolRuntime lifecycle499–560 ↔ E M09；D已读pre/post hook分支，全部scope hook唯一触发与异步注册替换由E审；需相同scope/stage/invocation一次触发、observer失败隔离 |
| X11 | **不满足**（E01共享） | D unknown结果边 ↔ E M17、M03 TurnRunner584–607 ↔ M04/M21；E5/E7未知被Host普通error终态；修后unknown不伪造确定结果，保存/结算/实际退出各有事实 |
| X12 | **不满足**（X12-D pending） | D hostToolPort135–469 ↔ E M17 client/server ↔ 原M14/M04 owner；E5原八项、E7真实重启拒绝重做但typed unknown/旧协调缺口；同operation状态查询、late result、真实效果最多一次，不弱化原断言 |
| X13 | **不满足**（TRACK-04共享；全链另有缺证） | D Tracking30–108/ToolRuntime report605–626 ↔ E M19/M20；incomplete兼容投影丢原因，SEP-10 provider日志缺证。修后保留producer/event/sequence/gap，同query/日志失败不改业务 |
| X14 | 内部移交A/E；D相关关闭证据**不满足** | M18 ↔ E/M03；pending-provider-close中dispose后maintenance异常引用E-04，未推断该异步形态workspace泄漏；修后尾部失败不改主结果、释放不遗漏 |
| X15 | **不满足**（D资源交接） | D Host/Lease/world ↔ E M21.a Handle，M21.b交付/M21.c registry仍分开；E2/E3证明Host返回/旧快照不足当drained，E-04关闭尾部未通过；实generator/worker退出、queued delivery与registry分别共验 |

已核对E组现有共享问题的条款表及相关正文，而非新增探针或D缺陷：E-13交互ack后Promise失去结算路径（通用user dialog，不与permission bus正常路径混写）；E-14项目disposer同步异常跳过world；E-15 acquire成功后marker写失败未release；E-18 EOF未传播到active operation/pending module call；E-20 project/session实体查询缺scope；E-21跨session completeness污染；E-25共享producer过早ended（仅已证child/remote注入范围，不外推默认Gateway）。这些分别归E M21/M17/M19，D保留provider/permission/tool事实owner，修后双方条件见issues共享关联表。实现共同边按既有反例**不满足**，未被D宣告内部全审或关闭。

### 四个生命周期场景

来源 ME:197–211。初始化含缺失/失败；断连含在途取消。替换仅对新scope生效，不能把旧operation热切到新provider。每格是独立结论。

| 模块/实体 | 初始化/缺失失败 | 取消或断连 | 主动卸载 | 替换实现 |
|---|---|---|---|---|
| SEP Host/Lease/Registry | **不满足**（完整初始化合同）：ME:157–174完整声明/创建前校验缺失；validator/registry局部身份/方法/重复检查及probe拒绝不ready仍有满足证据，不能代表整体；真实环境见下行 | **不满足**：E2 direct Host迟到返回handle，Lease release正例不覆盖Host全部路径 | **不满足**：Host不排active handle；E2真实worker返回后有效果 | **不满足**（完整生命周期）：Host.replace future-leases-only绑定代码成立；完整声明校验及旧/新provider整体cleanup缺口保留，同步throw注入边界单列 |
| nsjail provider/各session port | **满足**（fail-closed代码/已有slice）：平台/rootfs/path/generation/capacity/cgroup依赖校验；完整环境验收另计 | **证据不足**：stop/fence/cgroup kill已读，E9 LIFE失败但未证明远端同根因；Linux/model/cgroup证据分run | **证据不足**：handles/egress/cgroup/transport清理代码及局部Linux正例，完整acceptance仍FAIL，不能继承Host反例为nsjail泄漏 | **证据不足**：binding/generation/fork/delete/新scope代码已审，真实全部替换/失败rollback/限额联验不足 |
| native world/工具scheduler | **满足**（本地策略）：sandbox缺失拒绝，无静默fallback；端口兼容已读，BASE-02测试缺陷另存 | **不满足**（资源整体）：scheduler finally/drain正例，但E3 draining仍准入；E6取消重复结果交接 | **不满足**：E3 dispose后新subprocess及fs仍写入；D-WORLD-01 | **证据不足**：通过bundle/handle注入新scope，旧world关闭缺口已知；无完整所有Port替换验收 |
| permission/rules/Gateway等待 | **满足**：缺answerer/prompt能力fail-closed、注册回滚；历史权限/interaction及E1 | **不满足**（disconnect）：本地abort/timeout正例，E10死sidecar仍pending且late allow可执行；显式授权，不是越权 | **满足**（本地bus/hook边界）：Bus.dispose拒绝pending、hook清计时/监听；不能替代完整Gateway E-04 | **满足**（本地binding）：旧binding回答不消费新request，profile/规则新scope；全连接替换失效仍属disconnect不满足 |
| tracking/observation/query | **不满足**（实例装配/查询scope）：生产共享store注入正例，隐式new TRACK-03；E-20/E-21既有查询范围/完整性反例 | **不满足**（完整性投影）：incomplete→truncated TRACK-04；sink失败隔离局部成立，不改变业务 | **证据不足**（D全部scope）：owner负责sink flush/dispose；E-25的child/remote producer释放已有**不满足**反例，默认Gateway不外推 | **证据不足**：新producer/scope规则已读，真实双来源/更换sink/query路由未全证；不能声称旧memory历史迁移 |

### 本轮补充逐符号阅读与历史表更正

下表列出旧表仅写“全文件/部分”或行号不准的代码覆盖；源码阅读与运行证据分开。所有行均已阅读，行为限制由上述四态表处置，不再把缺少Linux环境写成“代码未审”。类型/import/常量与相邻函数一并覆盖；其他owner的内部函数只登记接口边界，不声称全读。

| 文件（既有目录内） | 已读符号/行 | 运行证据边界 |
|---|---|---|
| `src/sandbox/SessionExecutionModule.ts`；`SessionExecutionTracking.ts` | contract4–13/validator15–24；types8–27、constructor34–37/query40–53/wrap55–78/observe80–107，全文件至108 | 本地结构/追踪，不是持久确认；不把末尾空行计为函数覆盖 |
| `src/sandbox/nsjail/NsjailProvider.ts` | constructor71–80/probe82–127/create129–136/createSessionHandle138–324/fork326–381/delete383–402/dispose404–414/sandbox416–431/buildCommand433–499；ensureOwnedDirectory502–521/guestStorage524–530/path532–547/mounts550–561/args563–578/executable580–593/binding595–650/storage652–667/cwd669–676/resolveExecutable678–708/guestExecutable710–716/isPathWithin718–721 | 全文件721行；Linux/cgroup/model按E9分层，不是690行读到即通过 |
| `NsjailSessionPorts.ts` | 全1–108：fence13–27/workspace29–54/transport56–86/plan89–108 | assertActive入口/完成双检查、workspace/fd释放代码；真实场景非全部分支 |
| `NsjailFsPort.ts` | 全1–147：factory10–101/path17–30/call31–48/adapters49–100/guest worker103–147 | 路径映射和guest执行，不以native Fs替代kernel隔离 |
| `NsjailCgroupLease.ts`；`NsjailBackgroundTasks.ts`；`NsjailAttachmentDeliveryPort.ts` | 全1–68 acquire8–44/key47–50/remove52–68；全1–67 binding/start14–24/list25–28/get29/output30–34/wait35–41/stop42–46/subscribe47–59/proxy61–67；全1–37 import13–21/prepare22–35 | cgroup可写及enforcement需真实环境；background skip保留 |
| `src/sandbox/egress/SessionEgressProxy.ts` | 全1–297：policy32–60/isPublic62–72/create74–261（resolve95/send112/fetch164/server197/track218/CONNECT220/init240/dispose254）/headers263–265/launcher269–297 | allowlist/local service、socket/abort/cleanup已读；真实网络全部隔离边界未验收 |
| `src/tool/execution-world/SandboxedFsPort.ts`；`SandboxedShellPort.ts`；`SandboxedCodeRuntimePort.ts` | 全1–135、1–69、1–66；factory/path/abort/策略与child helper调用 | 替代历史129/61/57截断行号；BASE-02是异步测试断言问题 |
| `NodeCodeRuntimePort.ts`；`NodeFsPort.ts`；`NodeExecutionWorkspacePort.ts` | 全1–222：factory6–50/resolve52–81/run83–142/head144–156/headTail158–205/kill207–222；全1–208：factory12–63/read65–115/lines117–190/BOM192/abort196/error202/type206；全1–64：create7–44/prefix46–52/resolve54–64 | native进程/文件行为，不提升为nsjail |
| `DetachedShellPort.ts`；`SubprocessPort.ts` | 全1–162：types1–40/executable49–88/shell91–133/terminate136–162；全1–155：types9–34/factory37–49/executable51–155 | **实际文件名**；没有 `NodeDetachedShellPort.ts` 或 `NodeSubprocessPort.ts`，旧表合并行更正于下方 |
| `src/agent/loop/tools/toolExecution.ts`；`toolBatchStages.ts` | 全1–115：class20–101/execute31–83/drain86–100/mode103–115；全1–127：execute29–62/commit65–116/compensate119–127 | observer structuredClone/catch、finally等待启动任务；提交边共B/M04 |
| `src/agent/modules/capability/hostToolPort.ts` | 全1–469：permission50–110/auth113–132/raw135–311/unknown313–333/permission335–359/batch361–370/error372–391/transport393–416/abort418–420/context422–434/execution436–444/enums446–469 | transport unknown与Host最终转换分开判 |
| `src/cli/ProjectSessionRuntimeBundle.ts`（D相关片段） | compose214–487 中 world214–245/tools247–373/interaction374–444/dependencies445–487；blockedToolNames775–837；其他helpers723–774/838–891及非D业务组合488–721不作D内部全读声明 | world/permission/ToolRuntime依赖接线已读；其余明确交session/fileHistory/业务owner，不以无运行环境掩盖漏审 |

E组共享问题对齐另核 `ProjectRuntimeResourcesBundle.ts:299–330,402–430`（acquire至marker失败回滚、disposer求值顺序）、`ProjectSessionRuntimeBundle.ts:706–722` catch/release、`EntityTracking.ts:65–100` reasons/过滤/clone及 `agentLoopSidecarClient.ts:610–651,704–742`恢复拒绝/内部catch。它们只补足上述共同边阅读；E-13 user-dialog、E-25 producer等内部覆盖明确引用E原审查，不冒称D全函数阅读。ProjectSessionRuntimeBundle的user-dialog装配638–652/839–891属于该引用边界，不与D permission装配全读混写。

本次审查的覆盖处置到此完成：D 6/12 检查点逐项判定；独立SEP、UNI、X01–X15和四场景均有明确结论/限制。**实现结论包含不满足和证据不足，未验收通过**。历史记录继续保留；其“整体未完成/goal保持active/等待修复”是旧实现验收目标，不能覆盖本轮审查完成标准。

## 历史阅读与运行覆盖（保留）

状态含义：`已读`表示已逐函数阅读；`部分`表示代码已读但跨端或环境证据不足；`未审`表示不在本组本轮覆盖。目录清单不作为通过证据。

## sandbox / Session Execution Provider

| 文件 | 符号与行 | 状态 | 证据/缺口 |
|---|---:|---|---|
| `src/sandbox/SessionExecutionProvider.ts` | `SessionIsolationPolicy`、`TrustedSessionBinding`、`SessionExecutionHandle`、`SessionExecutionProvider` 4-86；`SessionExecutionProviderError` 88-102；`SessionExecutionProviderRegistry.register/get/list/dispose/assertActive` 104-141 | 已读 | 类型、必选/可选方法、registry duplicate/dispose 路径已核对；真实 provider 证据另见 SEP/ENV 问题 |
| `src/sandbox/SessionExecutionProviderHost.ts` | `SessionExecutionProviderHost` 10-82；constructor/replace/probe/createSession/forkSession/deleteSessionStorage/dispose/assertActive 21-82 | 已读 | future-leases-only 快照、active/pending、重复 dispose 已读；通用 provider active handle 排空需跨 provider 复验 |
| `src/sandbox/SessionExecutionLease.ts` | 类及 acquire/stop/release/closedError 9-61 | 已读 | pending acquire 后 release、重复 release 共享 Promise 路径已读；相关 SEP-11 已在全局台账记录 |
| `src/sandbox/SessionExecutionModule.ts` | contract 4-13；`validateSessionExecutionModule` 15-24 | 已读 | contractVersion/必需方法验证；不代表实现 provider 已 ready |
| `src/sandbox/SessionExecutionStorage.ts` | `nextSessionExecutionBinding` 10-29；`retargetExecutionSnapshot` 31-60 | 已读 | generation、路径 retarget 和特殊消息分支已读；持久 session/fork 组合仍需 provider 实测 |
| `src/sandbox/SessionExecutionTracking.ts` | record/history 8-27；constructor/query/wrap/observe 30-107 | 已读 | 使用 RuntimeObservation/RuntimeEntityStore、operation 独立记录、拒绝记 `result_unknown`；兼容 constructor/query 的 TRACK-03/TRACK-04 仍未关闭 |
| `src/sandbox/nsjail/NsjailProvider.ts` | provider/options 23-75；probe 86-123；createSession/createSessionHandle 125-323；fork 326-381；delete 383-402；dispose 404-414；createSandboxPort/buildCommand 416-455；binding/path helpers 595-690 | 已读 | 路径、generation、capacity、cgroup、egress、world、fork/delete、dispose 全部阅读；本机未执行 Linux/nsjail，2026-10-18 精确基线远端 slice 已提供可归属运行证据，但完整 acceptance 仍 FAIL |
| `src/sandbox/nsjail/NsjailSessionPorts.ts` | 全文件导出 port factory/fence 符号 | 部分 | 由 provider 装配路径阅读；远端当前基线 delegated slice 覆盖 provider/session 行为，但未形成逐函数或完整 acceptance 通过证据 |
| `src/sandbox/nsjail/NsjailFsPort.ts` | 全文件 session FS/路径围栏符号 | 部分 | provider 组合已读；远端当前基线 artifacts 覆盖路径边界，未证明所有 mount/namespace 分支 |
| `src/sandbox/nsjail/NsjailCgroupLease.ts` | 全文件 cgroup lease helpers | 部分 | provider 调用边已读；当前基线已有 delegated cgroup v2 Linux 运行证据，但完整 acceptance 仍为 FAIL，故跨环境覆盖仍部分 |
| `src/sandbox/nsjail/NsjailBackgroundTasks.ts`、`NsjailAttachmentDeliveryPort.ts` | 全文件导出绑定/交付符号 | 部分 | provider wiring 已读；远端当前基线 execution-world slice 有运行证据，但 read-only shell/background cases 仍 skip，不能关闭 execution-world gate |
| `src/sandbox/egress/SessionEgressProxy.ts` | 全文件 proxy/rule/observation 符号 | 部分 | provider allowlist/local-service 接线已读；真实网络隔离未验收 |

## execution world / tool execution

| 文件 | 符号与行 | 状态 | 证据/缺口 |
|---|---:|---|---|
| `src/tool/execution-world/ExecutionWorldBundle.ts` | types 39-97；`createExecutionWorldBundle` 100-109；`createNodeExecutionWorldBundle` 112-239；`disposeOwnedProviders` 241-253 | 已读 | fs/subprocess/shell/detached/code/background/transport 组合、execution signal、dispose/drain 已核对；项目级 provider 与 session provider 生命周期仍需跨装配复验 |
| `src/tool/execution-world/NodeSandboxPort.ts` | `createNodeSandboxPort` 18-51；options 53-60；`seatbeltProfileArgs` 62-75；probe/helpers 77-111 | 已读 | macOS Seatbelt fail-closed 和 exact argv 已读；这是受信进程围栏，不替代 nsjail kernel 隔离 |
| `src/tool/execution-world/SandboxedFsPort.ts` | `createNodeSandboxedFsPort` 30-48；path canonicalization/within-root/deny helpers 50-129 | 已读 | symlink/ancestor canonicalization、read-only/workspace-write 已读；测试存在异步 assertion 失败 |
| `src/tool/execution-world/SandboxedSubprocessPort.ts` | factory/execute/executeFile 12-41 | 已读 | shell/direct executable 均走同一 SandboxPort；无 provider 不自动回退 |
| `src/tool/execution-world/SandboxedShellPort.ts` | factory/execute 28-61 | 已读 | exact inner shell argv、policy、signal/streams 已读 |
| `src/tool/execution-world/SandboxedDetachedShellPort.ts` | factory/start 30-58 | 已读 | detached task 责任交给 BackgroundTaskRuntime；启动前 fail closed 已测 |
| `src/tool/execution-world/SandboxedCodeRuntimePort.ts` | factory/resolveExecutable/run/dispose 16-57 | 已读 | code runtime 复用相同 sandbox prepare；远端当前基线覆盖 execution-world disposal/subprocess slice，read-only shell/background cases 仍未运行 |
| `src/tool/execution-world/NodeCodeRuntimePort.ts`、`NodeFsPort.ts`、`NodeExecutionWorkspacePort.ts`、`DetachedShellPort.ts`、`SubprocessPort.ts` | 10-19补充全文件符号/行见上表；旧表两个 Node 前缀文件名不存在，已更正 | 已读（10-19补充） | native factory/child lifecycle已逐函数阅读；真实Linux/provider行为仍按四态矩阵限制 |
| `src/tool/execution/ToolRuntime.ts` | `ToolRuntime` 34-443；audit/error/lifecycle helpers 445-659；plan/path/result helpers 661-828 | 已读 | 输入校验、hook、M15 decision、allow/deny/ask/cancel、执行、post hook、audit、结果归一和 abort 边界已读；M04 持久提交由其他 owner，跨端证据 pending |
| `src/tool/scheduler/ConcurrentToolScheduler.ts` | class/executeAll 14-63 | 已读 | 并发安全批次 Promise.all + finally Promise.allSettled；顺序批次及原序结果已读 |
| `src/tool/scheduler/SequentialToolScheduler.ts` | class/executeAll 6-18 | 已读 | 逐调用等待；与 concurrent composition 的选择由上层装配 |
| `src/agent/modules/capability/hostToolPort.ts` | `createPermissionAwareToolPort` 50-110；`createPermissionToolAuthorizationPort` 113-132；`createHostCapabilityToolPort` 135+；unknown/result helpers 320-468 | 已读 | permission adapter、batch、idempotency/operation serialization、transport `result_unknown` 证据已读；与 ToolRuntime 是否双重授权需共同装配复验 |

## M15 permission / interaction 补充覆盖

| 文件 | 符号与行 | 状态 | 证据/缺口 |
|---|---:|---|---|
| `src/permission/decision/PermissionRuntime.ts` | `PermissionRuntime.decide` 16-161；workspace edit/mode/rule/ask/finalize helpers 163-456 | 已读 | deny > ask > session/user allow > tool check > mode 的顺序、`bypassPermissions`、`acceptEdits`、plan mode、policyCanPrompt/canPrompt fail-closed 已核对 |
| `src/permission/PermissionDecisionPort.ts` | `PermissionDecisionPort.decide` 5-11 | 已读 | M15 唯一决定 Port；不拥有执行或消息提交 |
| `src/interaction/ProfiledPermissionDecisionPort.ts` | `createProfiledPermissionDecisionPort` 23-51 | 已读 | 只处理 underlying ask 的 profile admission；非 ask 原样透传，不创建第二 pending owner |
| `src/interaction/InteractionPolicy.ts` | types 6-25；`createDefaultInteractionPolicy` 32-47 | 已读 | disabled/headless/no-answerer fail-closed；interactive 仅在可回答时保留 ask |
| `src/gateway/permission/GatewayPermissionBus.ts` | register/consume/reject/deny/dispose/reconnect 46-179 | 已读 | request identity、旧 binding、session teardown deny、reconnect state 已读 |
| `src/gateway/permission/createGatewayPermissionHook.ts` | factory/hook 20-240 | 已读 | hook 仅消费 M15 ask，负责 Gateway pending/timeout/abort/late answer 映射；不拥有规则决定 |
| `src/cli/SessionInteractionBundle.ts` | constructor 94-266；attach 273-322 | 已读 | 真实装配为 `PermissionRuntime -> ProfiledPermissionDecisionPort`，Gateway callback 只注册到 PermissionRequest hook |
| `src/cli/ProjectSessionRuntimeBundle.ts` | session execution + interaction composition 214-245、374-444 | 部分 | session handle/world、interaction permission、ToolRuntime dependencies 已核对；跨 sidecar 路径仍需共同复验 |
| `src/agent/modules/transport/sidecarPorts.ts` | `createSidecarPorts` 43-90 | 已读 | sidecar raw capability 外包 `createPermissionAwareToolPort`；这是独立 sidecar path，不能与 native ToolRuntime path 合并计数 |

## lifecycle / SDK 装配补充覆盖

| 文件 | 符号与行 | 状态 | 证据/缺口 |
|---|---:|---|---|
| `src/cli/LocalGatewayBootResources.ts` | ownership/rollback/commit 42-175 | 已读 | provider 纳入统一 boot inventory；重复注册与不完整 commit 有测试 |
| `src/cli/LocalGatewayLifecycleBundle.ts` | `dispose`/`disposeResources`/`disposeStep` 25-89 | 已读 | watcher stop、Gateway/session/router/project runtime、provider、telemetry 顺序与失败隔离已读 |
| `src/cli/ProjectRuntimeResourcesBundle.ts` | session provider setup 276-330；dispose 402-430 | 已读 | readiness probe、lease create、generation、session world 和 project world teardown 已读 |
| `packages/sdk/src/index.ts` | exports 1-48 | 已读 | 没有 entities/execution-entities export |
| `packages/sdk/src/transport.ts` | `GatewayTransportClient` 44-56；`GatewayTransport` 58+ | 已读 | 通用 request/stream/describe transport 存在，但没有实体 query typed adapter |

## 跨组边覆盖

| 边 | 两端实际符号 | 状态 |
|---|---|---|
| X06 | `ToolRuntime.execute` 187-387 / `PermissionDecisionPort.decide` 调用 264-361；`createPermissionAwareToolPort` 65-107 | 部分：deny/ask/cancel 不执行路径已读；等待取消、hook 与 adapter 是否重复授权需 M15 端共同复验 |
| X07 | `ToolRuntime` 原始 `PilotDeckToolResult` 385-443；`agent/loop/tools/applyToolResultMessages.ts`（M16）及 session writer（M04） | 部分：执行事实与模型消息类型分离已读；本组未把单方 audit/observer 当持久提交确认 |
| X12 | `createHostCapabilityToolPort` transport request/response 与 unknown helpers 135+、320-420；M17 sidecar transport | 部分：operation/idempotency 字段和 unknown fail-closed 已读；真实断连/重放与 owner 核对需 M17 共同证据 |
| X12 Host error projection | `agentLoopSidecarClient.ts:703-742,1038-1055` / `TurnRunner.ts:584-607` / 原八模式 fixture | 部分：八模式内存观测确认普通异常转 Host error terminal，accepted 故障含重复 ledger 调用；原测试仍 0/8，stub 不证明 durable unknown/receipt 状态或外部副作用 |
| X12 JSONL/TCP 与 M04 turn receipt | `SessionAgentLoopOperationLedger.recover/resultUnknown/terminal/reconcile` 40-161、`sameUnknownTerminal` 335-340；`AgentSessionEventRecorder.completeTurn` 479-492 | 部分：实际 writer/ledger + TCP accepted EOF/reconnect failure 及新 Node 进程复读确认 unknown/incomplete operation 与 error turn receipt 并存；显式 unknown event 对照保留 typed unknown。实际 ledger 拒绝不同 unknown retry；未覆盖完整 Session restore、真实 sidecar restart 或外部副作用 |
| X12 full Session restore / admission | `resumeAgentSession` 64-136；`AgentSessionEventRecorder.startTurn` 139-146；`SessionDomainValidation` 115-118；`sameDurableOperation` 308-314 | 部分：九个独立进程用实际 Session restore/submit；ledger-only 恢复成功对照、完整历史 duplicate-turn 与新 turn identity-conflict 均已记录，零 execute。未验证 owner 指定的完整历史 reconciliation 路径、实际 sidecar 重启或外部副作用 |
| X06 supported Gateway/TCP default factory | `createSidecarExecution` permission/capability 163-191；`AgentSessionScopeBundle` ToolRuntime/scheduler 80-87；`ToolRuntime` permission 264-361；deployment resolver 133-135 | 部分：真实 Gateway/TCP 五场景每调用一次 decide，allow/ask-allow 各一执行，deny/timeout/abort 零执行；实际 Gateway interaction 已记录。native deployment 被拒绝；未覆盖全部 provider/stdio/native ToolRuntime 边 |
| X07 same-turn M16/M04 message receipt | 实际 capability execute_batch -> apply_tool_results -> persist_message receipt -> queryCommitEntries -> next model prepare | 部分：四场景 tool-result message receipt entry ID 跨进程 query 一致，sequence 21 先于 model_request 24；同 toolCallId 进入下一请求。raw facts 16/19 无 runtimeCommit，共同 observation/receipt 关联未验收 |
| X07 configured RuntimeObservation / final abort history | RuntimeObservation.record/accept、JsonlRuntimeTraceSink/queryRuntimeTrace；M16 mutation receipt 与 message runtimeCommit；ContextStore.validateToolProjection | 部分：四场景实际 observation/M16/M04 receipt ID joins 成立；全 trace 因 provider logs 缺失 incomplete。取消最终 JSONL 同工具两结果消息均 receipted，production replay validator 报 duplicate/orphan；未证明远端同根因或 raw fact 共同收据 |
| X07/X12 cancel writer/confirmation ordering | `agentLoopSidecarServer.callModule` 486-516；`applyToolResultMessages` 27-51；`persistLoopMessage` 125-144；`AgentLoop.runObserved` 154-171；`TurnFinalizer.complete` 66-75；`CommitLedger.wrap/close` 29-58；`dispatchTurn` 304-307 / `TurnRunner` 484 | 部分：实际调用栈归属两次 persist 请求和 Host writer；两次本地取消拒绝先于两次 Host 写入，context revision 同为 1、零 result apply；第二条由 finalizer 补齐而非 ledger.close。跨进程按真实 operation/receipt 查到两条结果，replay 失败；本次落盘先于 completion/dispose。远端同根因、真实 provider/restart 未验证 |
| X12 Gateway stored-history startup / remote source boundary | `AgentLoop.createRunContext` 136/439-442、`ContextStore.constructor` 58-64；实际 Gateway closeSession/submitTurn/new process；归档 server callModule 497-513 / finalizer 66-73；取消测试 finally 86-99 | 部分：同进程及独立 Node Gateway 重启均模型 stream 前失败，保留三份 native history 与真实 receipt query；内存候选隔离 duplicate pair，未修复历史。远端五文件 archive=HEAD、四生产文件与当前 dirty source 不同；远端缺 canonical history，不能认定同根因或 independent sidecar restart/replay 通过 |
| X12 original archived source execution | D 内原 archive 源码：`persistLoopMessage` 107/111；`applyToolResultMessages`50；`TurnFinalizer.complete`72；`commitInterruptedToolResults`121；真实 Gateway/default factory/TCP | 部分：511 个生产栈帧全部来自归档，实际双写与同/独立进程恢复失败再次成立，排除 dirty source 是必要条件；仍为 Darwin/本机依赖/零 effect prompt-abort 场景，未覆盖原远端 Linux/nsjail bash 外部副作用或独立 sidecar restart/replay |
| X12 archived-source file effect then cancellation | 实际 archived `ToolRuntime.execute`383 / scheduler27 / durableToolPort15 / dispatcher184 -> D 自定义工具 awaited write/readback -> Gateway.abortTurn；原 ledger21 cancelled / 恢复30、39 result_unknown | 部分：真实 D 文件1先于取消，结果19/20重复、两种恢复失败、文件仍1；515个生产帧均归档，raw result fact缺失、message receipts可查但history无效。未证明成功恢复、一般最多一次、nsjail/bash原远端同根因或独立sidecar replay |
| X12 independent sidecar OS process / commit-response loss | production TCP/default factory/Session/JSONL/ledger；`agentLoopSidecarClient` reconnect + SIDECAR_INSTANCE_RESTARTED + receipt negotiation413-415/847；D spawned children with immediate exit listeners | 部分：实际子进程SIGKILL/新PID同端口，execute1/B0、effect1、valid replay与真实receipt跨进程query；unknown+Host error或注入reconciler后completed。首轮漏receipt协商导致duplicate call，保留并纠正归因；非默认reconciler/真实provider/Host restart/Linux验收 |
| SDK Node22 isolated compilation/import | production SDK tsconfig and index/package exports；direct Node22 TypeScript entrypoint with D-only fresh outDir | 编译/主入口通过，所有产物位于D，排除pnpm Node24/shared dist限制；entities source/export/JS缺失且导入ERR_MODULE_NOT_FOUND，未提供缺失API的query行为证据 |
| X12 business reconciliation authority | `AgentSessionRuntimeBundle`141-148；factory232-242；ledger recover41-49/reconcile159-164；client1038-1054/1421-1455 | 新进程对原OS崩溃JSONL调用实际ledger：有工具/turn收据仍unknown/undefined；已注入完整terminal的对照才completed。文本比较确认历史未修改；工具保存operation不等于整轮operation，默认业务恢复仍pending |
| SEP-08 process-owned active handle after Host dispose | actual `SessionExecutionProviderHost`34-48/68-78 + `SessionExecutionTracking`63-78；D provider owns independent child | Host返回后stop/dispose0、child写D文件1，Tracking仅create两记录；显式handle.dispose才SIGTERM退出并新增dispose记录。provider.dispose显式无清理，用于隔离通用Host义务；非生产nsjail泄漏证据 |
| X06/X07 independent stdio Gateway permission chain | deployment resolver60-79/101-111；stdio connection74-85/129-150；production sidecar CLI15-35/default factory；Host PermissionRuntime/ToolRuntime + D bootstrap/log wrapper | 五独立子进程exit0；各execute1/execute_batch1/decide1/final permission1，effects文件1/0/1/0/0。非abort消息receipt在sidecar response与独立writer query精确匹配；abort两条19/20收据、cancelled/aborted但replay失败。无真实provider/nsjail/world/trace验收，不关闭X06/X07/X12 |
| X12 independent Gateway + stdio full-history control/recovery | actual Gateway submit with restored project storage, new stdio child/default factory; ContextStore58-64/validator; ledger recover41-49/reconcile159-164 and actual writer receipt queries | 原allow/abort JSONL逐字节复制到D新storage，独立Gateway各提交新turn；allow模型1成功，abort模型0且invalid history、unknown+Host error。原历史/前缀/收据不变，工具均0；独立复读确认。首轮缺配置失败保留；非原地修复、非OS崩溃注入/Linux/provider验收 |
| X12 execute-send / accepted-loss uncertainty | client612-651/704-736/797-811；server accepted send261-269 then factory312-317；TurnRunner584-607 | 独立production TCP server子进程+审计factory写文件：send前0、真实send后完成丢失1、Host隐藏accepted1；三案实际ledger incomplete/无accepted与terminal、Host error receipt。新进程query/新attempt binding恢复仍incomplete，无自动重发；非实际ToolRuntime/provider副作用验收 |
| D-WORLD-01 native world dispose admission | `ExecutionWorldBundle`contract72-73/factory100-109/native track118-132/dispose225-237；actual SubprocessPort executeFile；nsjail assertActive200-203/stop267-276/provider dispose404-414 and SessionPorts fence13-27 | 新真实子进程验证旧foreground排空，但draining新进程及closed新进程/fs写入成功，均D文件1，独立读进程复查；四生产文件=HEAD。区分nsjail独立abort/fence，不声称Linux/provider泄漏；关闭准入缺口confirmed |

新增产品内置工具边证据：`ProjectExecutionWorldBundle.stage/createTools:61-83 -> createBuiltinRegistry:128-146 -> writeFile.execute:152-215`；独立stdio/default-factory五场景使用真实native project world fs，实际builtin执行1/0/1/0/0，四案raw fact/持久消息/下一模型raw内容相等且receipt/M16 observation精确关联。取消仍duplicate result、raw fact仍无runtimeCommit，其他provider/world、真实模型、Linux与X07/X12恢复门禁未关闭。详见evidence末节与`artifacts/stdio-builtin-write-five-modes/fact-model-join-query.json`。

X12新增实际builtin/world重启边：`createLocalGateway`支持的agentLoopFactory -> production TCP client/server/default factory -> Host实际registry/ToolRuntime/write_file/native world fs -> Host M04 persist response故障 -> SIGKILL/同端口新进程。builtin1/B0、单结果/有效replay与原收据query已由独立进程验证；Context/M16应用0、ledger unknown/reconcile undefined、Host error。补齐本地真实builtin/world效果，不代表Host完整恢复、Linux/nsjail、真实模型或默认协调通过，详见evidence末节。

X12完整有效unknown历史的新turn准入：`sessionOperationLedger.recover:41-49/sameDurableOperation:308-314 -> agentLoopSidecarClient:612-650`按当前operation恢复。实际独立Gateway/生产stdio从精确历史副本提交新operation成功，模型得到旧builtin结果，ToolRuntime/execute_batch0；旧operation仍unknown/reconcile undefined、原收据与历史前缀不变。已补成功续接局部证据；非原地Host崩溃/旧操作协调或任意模型最多一次，重复历史仍失败，详见evidence末节。

新增session world组合证据：`ProjectSessionRuntimeBundle.compose:225-245/404-406 -> ProjectExecutionWorldBundle.createTools:76-83 -> builtin write_file/fs`。审计SessionExecutionProvider返回实际Node session world，独立stdio两案均permission allow1/builtin进入1，workspace-write文件1、read-only fs拒绝文件0；fact/持久消息/实际模型raw相等，receipt/M16应用各1。正常lease dispose与进程内create实体已观测，不替代生产nsjail/SEP-08直接Host drain/SDK持久query验收。详见evidence末节。

SEP-08 pending/late-create真实进程证据：`SessionExecutionProviderHost.createSession:34-48/dispose:68-77` 对比 `SessionExecutionLease.acquire:24-29/release:41-56`；屏障确认Host关门后等待create，但迟到handle仍交付、Host返回dispose0且随后文件1。Lease对照拒绝并清理成功，Host返回时仅dispose started，须另等lease。审计provider不做全局清理、非生产nsjail/Gateway泄漏；原取样与补采保留，详见evidence末节。

完整Gateway pending-provider关闭：`SessionRouter:180-184/421-445`的late publication dispose与`LocalGatewayLifecycleBundle:43-75`顺序在实际local.dispose中成立，handle先于provider释放、模型/sidecar0；但`InProcessGateway:1788 -> GatewayRuntimeRefreshBundle:131 -> ProjectMemoryMaintenanceController:51 -> disposed registry`形成未处理async rejection，首轮exit1。对应E-04，非新的D ID或nsjail泄漏，详见evidence末节。

X07 fs效果/失败表达边：`writeFile.execute:170-180 -> ToolRuntime:385-447 -> M16/M04 -> actual next model`；D audit provider在真实fs之前/返回并读回之后注入相同拒绝，两案error/content/recovery相同但实际文件0/23字节，receipt/M16/replay有效且loop completed。区别tool.execute返回后executedResult保护与返回前效果未知，不能由error收据推断无效果；既有X07-D pending，非真实磁盘/重试验收，详见evidence末节。

Host post-write崩溃边：D audit provider `session-world-provider.mjs:37-41`在实际native写入/读回后等待IPC屏障，`host-crash-after-write.mjs`监督真实Gateway Host SIGKILL；生产`AgentTranscriptProjections.ts:161-179`跳过未完成turn的durable message、`ContextStore.ts:162-185`允许pending但completed validator拒绝原始未配对call、`SessionAgentLoopOperationLedger.recover:40-47`返回incomplete已由独立reader核对。持久assistant收据存在而模型投影省略call，文件仍23字节；尚未启动原地恢复或重试，不能推断最多一次/修复。详见evidence末节，X07/X12 pending及远端FAIL/SDK/SEP缺口保留。

原地Host恢复补证：`ProjectSessionFactory.ts:141 -> resumeAgentSession.ts:70-101 -> AgentTranscriptProjections.ts:100-105,161-179`将原JSONL投影为Context并把raw entries交给ledger。D独立Gateway同project/pilotHome/session workspace新turn成功，实际模型无旧call/result、旧ledger incomplete，原前缀/文件保留；生产投影/收据存在不等于旧操作恢复。无工具确定性模型仅证明新turn入口，不证明同操作重试/一般最多一次；详见evidence末节。

原runId重试边：`createLocalGateway.ts:981-982 -> FileRunRegistry.initialize:159-181/accept:211-219/events:274-282 -> InProcessGateway.submitTurn:891-915`；真实崩溃案的同请求重试只重放5条事件，无模型/工具/session/sidecar；runGet/runReattach在2468-2497返回interrupted，与Session ledger incomplete分属不同状态。改请求conflict；原持久内容/文件不变，未进入SessionDomainValidation或M17同operation重试。预建模型factory1与实际请求0分开计数。详见evidence末节，X12未关闭。

M17原operation直接恢复边：公开factory/runner `agentLoopSidecarClient.ts:232-251,348-377,612-650,703-742`及真实`SessionAgentLoopOperationLedger.recover:40-47/sameDurableOperation:308-314`；绕过Gateway/Session，以真实崩溃entries和独立TCP生产server/default factory握手。新request/binding仍recover incomplete，execute0、普通Error/code=null，原始JSONL/文件不变。补充原八项recovered incomplete真实ledger证据，非整Session terminal/一般最多一次或协调通过。

M17真实unknown恢复边：`agentLoopSidecarClient.ts:625-632`默认只查询显式reconcileResultUnknown，未配置则拒绝；委托`SessionAgentLoopOperationLedger.reconcile:155-161`返回undefined，成功工具message receipt不能替代known loop terminal。D两案使用真实builtin sidecar重启history、新独立TCP生产server，均execute0/普通Error，raw历史/文件不变；补充original-eight recovered unknown，不关闭完整Session/typed unknown/协调门禁。

Session-world X06五案补证：既有 `ProjectSessionRuntimeBundle` session tools/lease/permission装配，经D审计provider实际native world复验allow/deny/ask-allow/timeout/abort，decide各1、fs效果1/0/1/0/0，project目标不存在，正常lease释放各1。四案fact/message/model/M04/M16 join有效，abort双结果反例保留。`AgentLoopDeploymentProfile.readTransport:133-140`明确拒绝native loop，stdio/tcp才是部署选项；native execution world与native loop transport须区分。非生产nsjail或并发验收，详见evidence末节。

X06产品只读并发补证：`glob.ts:91-92`原生readOnly/concurrencySafe，与`writeFile.ts:111-112`不可并发区别保留；D probe不改调度flags。同一生产stdio/default-factory execute_batch下两个权限ask同时待回答，逆序deny/allow各decide1/最终permission1、实际glob执行allow1/deny0。`ToolRuntime.ts:333-343`把prompt deny映射为permission_required；首轮reader预期permission_denied失败另存，修正后reader27260通过。两个fact与单一保存消息及下一模型raw一致、原receipt接收/query、replay有效，正常handle先于provider释放。无trace sink/M16 observation join、并发写工具或nsjail验收，详见evidence末节；X06 partial/open。

X06跨session路由/效果补证：`InProcessGateway.ts:2719-2734 -> GatewayInteractionCoordinator.ts:116-125 -> GatewayPermissionBus.ts:98-112`按sessionKey/requestId消费待决请求；D完整Gateway双session/独立stdio/default factory/实际产品write_file核对同toolCallId及同相对路径仍隔离。两次错session回答false，listPermissions前后快照一致；正确allow A/deny B各decide1/final permission1，A session native fs写入1、B0、project0。独立reader29405核对原history未变、两个结果各自fact/message/model一致、原receipt被各自child接收/query及replay有效。两handle先于provider释放；D wrapper仅新增可选按PID日志模式，默认旧文件名不变。无RuntimeObservation/M16 trace join或真实nsjail结论，X06保持partial/open。

真实stdio待授权崩溃边：`agentLoopSidecarClient.ts:588-597`顺序await sendModuleResponse；`1122-1154`先await完整Host dispatch再send/reconnect；`703-742`传输协调后仍可能抛原普通错误。D双session生产stdio/default factory/产品write_file，A SIGKILL且ESRCH后立即及250ms均仍pending，显式late allow产生实际native写入1。A raw fact成功而tool_result_message0、model请求1、ledger unknown/Host error，完成态投影未配对；B独立完成，正常fact/message/model/收到receipt有效。reader31078复查原JSONL未变、原文件及原receipt；这不是无授权写入或生产nsjail泄漏证明，不关闭X06/X07/X12。详见evidence末节。

待授权崩溃原地恢复补证：`MessageProjector.ts:180-203`为未匹配旧call在模型视图注入无raw占位；`TurnFinalizer.ts:65-75 -> toolBatchStages.ts:119-126`在新turn结束时持久化synthetic interrupted result。D独立Gateway同原project/session/workspace复验A/B均新turn成功、实际工具/授权/fs0；A模型旧result为占位，后存error与原成功raw fact不一致、旧ledger unknown未变，synthetic receipt813d0524-c7f5-479d-8a08-53fe4ea6d347已接收/query。B模型沿用原成功raw，无synthetic。reader32396确认原前缀/文件不变、完成态投影有效；不以配对有效推断事实一致/业务协调完成，X07/X12 pending。

## 未覆盖

SEP-08 replacement异常隔离补证：`SessionExecutionProviderHost.ts:68-77`在Promise.allSettled前同步map调用每个provider.dispose，旧A同步throw会阻止B调用；Promise rejection则B可正常清理。D真实独立B worker对照两案，sync案Host失败后文件1、B.dispose0，async案B.dispose1/worker退出，无文件。重复Host dispose复用同一失败Promise、create/replace仍拒绝；reader37118核对实际文件/进程/事件。`SessionExecutionProvider.ts:85`声明Promise合同、`SessionExecutionModule.ts:17-26`仅校验函数存在、Tracking:61直接委托；sync为注入的合同故障，非真实nsjail异常。原hot-update测试51-63先主动释放handles，未测此边界；SEP-08保持confirmed。

八模式保留断言观测：`probes/original-eight-observer.mjs`逐项执行原D-sidecar-unknown-failures回调，仅适配注册/委托ledger观测，保留assert.rejects和后续原断言。八项仍在Missing expected rejection处失败，实际各Host error turn1；后续原无终态断言未执行。独立query核对原fixture文本、方法参数/错误/结果、execute计数。见original-eight-matrix.md；recovery unavailable只有原注入故障，不冒充真实存储故障；其他模式分别链接实际补证。

完整门禁复核入口/证据依赖：见completion-gates.md及artifacts/completion-gate-audit-corrected/result.json。本次重跑原八项失败、只读重取远端environment/summary并保留原文，读取当前SDK exports/Host.dispose/native loop resolver，复核已有真实进程、trace及恢复结果。不以历史build/process artifacts冒充新运行；未执行新Linux/model run或生产修复，全部门禁保留原状态。


M15 permission/interaction 的完整规则、等待持久化和审计 owner；M16 消息提交实现；M04 durable receipts；M17 全部 transport；真实模型/真实线上部署。它们只做边界读取，不在本组宣称通过。
