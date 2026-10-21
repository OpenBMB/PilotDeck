# 阶段2执行总表

> 2026-10-20 最新无人值守授权：按[持续推进规则](../autonomous-continuation.md)自主决断，阶段2收口后推进3，3收口后推进4。此规则覆盖下文旧暂停/仅计划/另行授权条款；阶段2实际进度以交付与验收为准，外部缺证只阻断相关依赖，不伪报通过。

2026-10-20 用户明确确认阶段1交付收口，授权 commit 并推进阶段2。阶段1提交：`43bc9a502`；原缺证/失败见[收口报告](../phase-1/closeout.md)，不抹掉或自动认定通过。唯一总表 writer：协调。

## 范围与门禁

仅 P0-19/20/21/29/32，以及这些子项必需的 P0-28/30；不启动阶段3–5，不开放搜 bug。来源为[阶段0正文及逐行附录](../phase-0-work-items.md)、[权威合同](../../architecture/module-entity-contract.zh.md)及原阶段1 writer/裁决。

| 项 | 牵头 | 交付/验证门禁 | 依赖 |
|---|---|---|---|
| 19 | B；C provider 编码 | canonical/Context/实际 attempt 逐变换映射；opaque/no content 显式 gap；profile/emptytools/Responses 只按实际合同裁决与复验 | 15/16 已交，证据边界保留 |
| 20 | E；A–D producer | scope root 共享副本、双 project 同 ID 隔离、child/remote 结束屏障、flush loss、scope reasons；观测不得改变提交 | 10；领域 writer 交接 |
| 21 | E；各真实领域源 owner | SDK capability/export/cursor/授权scope/默认脱敏；至少两真实领域源同 sink；重启 gap/持久范围明确；缺源不能返回空历史冒充不存在 | 19/20；可先做独立能力/隔离部分 |
| 32 | A；D 执行 fork | 同 workspace 双 owner 不混归因；finish 一次；辅助存储/fork 失败不改主结果；title 沿18、drain沿12 | 03/12/13，MC-05 写点核对 |
| 29 | E 联合入口；各组分域 | 最终源码 stdio/TCP/CLI/SDK 同链；TS/schema/handler/SDK/新旧 peer；UNI01–08、X01–15、四场景及原十场景逐项证据，63/126 映射不丢 | 01–21/28/32；缺证不宣布里程碑通过 |

各组第一轮建立本组原来源逐项表与精确文件 writer 清单，然后直接实现第一个无依赖子项并定向验证，不只写计划。沿阶段1整文件 owner（例外优先于目录）；跨组先在本组文档列所需签名/文件交协调，禁止争抢写。公共传输/SDK E、模型 C、Loop B、宿主 A、执行 D。新增文件按所属领域登记后再写；无法确定 owner 的文件先读不写。

## 验证与完成

本地 stub、真实传输、真实 provider、Linux隔离、持久重启、旧发行兼容分别报告；不复用旧728或无原工件数字为通过。Node22、pnpm10.32.1，构建只写各组隔离目录。已授权现有环境可用；不买资源、安装/部署、不推送。上一批 provider 两次额度已耗尽，不自行新增调用额度。新改动维持 catch 日志与原错/fallback/取消语义。

P0-29 先建缺证矩阵，可独立补现有环境证据；失败回原条款，不自动扩开发。cgroup/规范原件/冻结旧peer/Windows 动态缺证继续保留，仅阻断适用项，不阻断全阶段独立工作。

## Goal 与协调

协调不创建自身 goal。A–E 各自调用 get_goal 并在组表记录真实 objective/status/工具结果；无未完目标时创建本组有界实现 goal（不设 token 预算）。旧未完目标不能假 complete；工具不支持恢复/改 objective 时记录限制并继续本次明确授权的可执行工作。完成仅以本组分配实现与适用验证为准。

阶段2未验收；阶段3–5未授权。每组更新自己的 A.md–E.md，协调维护总表/裁决和依赖。保留所有 dirty 与原失败；后续提交由协调按用户本次范围管理，不由组会话自动提交。

## 2026-10-20 观测文件 writer 裁决

纠正启动组表将 RuntimeObservation 泛归 E 的表述：阶段1 README 第313行的整文件例外继续生效。B 唯一写 `src/agent/runtime/observation/RuntimeObservation.ts`、`ObservationBuffer.ts` 及原观测专属测试，承接 P0-20 producer child/remote 结束屏障和 scope correlation 最小扩展。E 唯一写 `TraceStore.ts`，先推进 flush loss snapshot 与 query workspace 隔离。

`src/agent/runtime/observation/EntityTracking.ts` 原阶段1日志 writer 为 B；本次明确移交 E 整文件独占，以承接 E-20/E-25 scope root/共享实体副本及查询装配责任，B 停止修改该文件。原日志诊断和业务非权威边界保持，不新建 store/registry。E 登记具体所需 scope/producer/barrier 类型与调用点，B 在自身文件实现；未交接的公共签名不得双方并改。原观测专属测试归 B，E 新增阶段2实体/trace 测试归 E。

该修正以阶段1既有 writer、阶段0 P0-20 分工和 E 原矩阵 M19/MF-04/08/10 为依据；不改变协议语义。最小复验分别覆盖 flush 期间 loss、双 workspace 同 ID 隔离、child/remote 完成屏障及取消/失败显式 gap，不能用 trace 局部测试替代 producer 验证。

### P0-20 scope 与 producer 接口交接

批准 E 提出的最小兼容扩展，由 B 唯一修改 `RuntimeCorrelation`：新增可选 readonly `projectId?: string`、`workspaceId?: string`、`actorId?: string`。保留原 record/sink wire 版本及 `retainProducer(): () => void` 签名；在原观测生命周期中共享 producer owner 与 child/remote 完成屏障，不增加第二权威 registry。

scope 字段继承可信宿主 root，不允许 child/remote 对端覆盖。旧无 scope 调用仍可运行，但查询不能将其冒充为已归属。E 在 `createStoredRuntimeObservation` 注入 workspaceId、identity.projectId/actorId，并负责 createLocalGateway root；D 唯一适配 SessionExecutionTracking。B 不写 TraceStore/EntityTracking。兼容复验须覆盖旧无 scope、可信继承/拒绝覆盖、producer 释放及完成屏障；E 的 trace 局部通过不替代这些验证。

### 多 project 执行 scope 装配

协调实读 SessionExecutionTracking：当前 constructor trustedScope 为整个实例固定值，wrap.createSession 接收 TrustedSessionBinding。批准 D 在原 wrap(provider, resolveTrustedScope?) 或等效 create 时宿主注入点增加可选可信 scope resolver，E 在原 registry 装配提供；保留旧调用兼容。不得从 sessionKey 字符串猜 project，不使用 wire actor 授权，不把 boot project 无条件套到其他 project。

resolver 仅接受宿主内部 binding；解析后的 scope 绑定该 handle 的 create/stop/dispose 全生命周期，不能在后续异步环境中漂移。无可信映射保留未归属/gap，不伪造归属。仍共用原 entity store，避免为每 session 新建业务 registry。D/E 各自复验双 project 同 session ID 的隔离及旧无 resolver 路径；E 须证明原 registry 的可信 binding 到 project 关系可达再接线。

E 负责 entityQuery 装配、host authorizer、公共 EntityQuery 可选 projectId/sourceId/cursor/limit 和新测试。跨 project 由宿主 authorizer 明确给出可信 EntitySourceScope，默认仅 boot project；生产查询缺 scope 拒绝，缺历史返回 unavailable/gap。A 真实 SessionEntitySource 已交只读原 events adapter，E 接注册/分页/授权，不能由单域测试宣布 P0-21 两真实源完成。

### 可信 project 装配点细化

核对 ProjectRuntimeResourcesBundle.stage 后，批准 E 在 ProjectRuntimeRegistry options 增加 host-local 可选 `sessionExecutionProviderForProject?: (provider, projectRoot) => provider` 并转交 ResourcesBundle，在已有 provider 选择点包装 D tracking。可信 projectRoot 来自该 project bundle；workspaceId 沿原 resolveProjectStorageId，不能猜 session 字符串。此为前述 resolver 的具体装配方式，不增加 binding wire 字段或新 registry。

原 provider 仍由 boot/application owner dispose；project wrapper 不转移所有权、不重复包装或提前 dispose。D 固定每 handle scope，E 负责准确 root 注入和跨 project 集成验证。旧无回调调用保持兼容。跨 project 的旧无 scope 查询若现返回 ambiguous，应根据原查询合同验证原因与隔离，不能仅为通过测试改掉旧数量断言。

## 2026-10-20 20:00 心跳交付与剩余项核对

五组本轮均已交局部结果，旧 blocked goal/不可恢复限制在各组表保留；不因 idle 本身派工。B producer scope/barrier 10项和request来源4项、C HTTP body3项及真实stats源、D tracking12项、E WS/SDK/source组合、A finish及原Session源分别保留各批证据边界，尚未阶段验收。

本轮按具体缺口继续：A消费D已交MC-05写点完成32归因/辅助fork（E web文件不跨写）；C继续19 provider/media变换来源或明确SDK gap；E消费B映射/C attempt证据，补UNI-08同sink证明并建立29逐原来源矩阵。权威UNI-08要求同sink两个真实实体源，但不要求将A冷查询重新emit；优先核既有真实producer接线，不为测试创造重复业务事实。无新provider额度，平台/旧发行缺证继续分列。

### P0-32 辅助 fork 与产物归因形状锁

实读原 ProjectSessionForkPort、Node transaction 和 E web consumer，批准 A 将 fork 返回扩展为 `Promise<void | ProjectSessionForkResult>`，旧 void provider 仍兼容。result 为 `{auxiliary:{completeness:'complete'|'incomplete',scopes:readonly {scope:'tool-results'|'file-history'|'subagents',status:'copied'|'absent'|'unavailable'|'failed',reason?:string}[]}}`。A 唯一写原 fork Port/Node 实现；E 唯一写 web consumer/legacy adapter/公开映射。

complete 仅针对这三个明确辅助范围且每项 copied 或经实际核实 absent；absent 不等于源不可访问或复制方法未实现。旧 void/optional 方法缺失必须明确 unavailable，不推断 complete。原 Node copy/事务异常继续抛错并沿原 rollback，不吞异常改为成功的 failed 报告；failed 状态只可表达已有允许返回的部分结果，不能改变原事务政策。reason 使用可定位的有限分类，不传播原错误正文或绝对路径。主 fork/turn 结果与辅助完整性分开。

批准 A FileArtifact 可选 attribution：`{completeness:'incomplete',reason:'workspace_diff_unattributed'|'concurrent_workspace_owners',evidence:'tool_report'|'workspace_diff'}`。原 status 不改义；无该字段的旧记录不推断实际 writer 已确认。工具声明仅为 tool_report 证据，不能自动证明实际写入者；无法确认 owner 时显式不完整。E 保留公开/历史映射中的新可选字段。验证旧 void、缺方法/缺目录、事务原错与 rollback、并发归因，以及字段通过实际公开映射保留，不新增 P0-22 恢复功能。

### UNI-08 第二真实实体 producer 接线

实读 C 的 createNativeRouterUsageObserver.observeRequest：当前仅调用 stats.observe；实际类型为 RouterStatsRecord（含可选 invocationId/attemptId），不是新建 RequestStatsRecord。批准 C 在 NativeRouterUsageObserverOptions 增加 host-local 可选 `entityObservationSink?: RuntimeObservationSink` 与 `entityObservationScope?: Readonly<Pick<RuntimeCorrelation,'projectId'|'workspaceId'|'actorId'>>`。E 以可信 project root 将原共享 entityStore 和 scope 注入；C 负责原 RouterRuntime 默认 observer 的必要可选依赖透传，不替换既有 caller-provided observer，不修改 E bundle。

C 在原统计事实产生处、保留 stats.observe 原调用语义的前提下，通过原 RuntimeObservation envelope 映射模型统计实体事实，复用原 invocation/attempt/session 身份。缺身份不能生成虚假的完整 model.attempt，保留显式 gap；统计投影不冒充持久结算或真实副作用确认。无配置保持旧行为。sink 故障只影响观测，不重发模型、不再次结算或改主结果；沿原 producer retain/release/flush 生命周期接入，无新事实数组/缓存/ID历史。原统计失败也不能被改成成功观测。

E 负责 ProjectModel/Router bundle、Registry/ResourcesBundle 所需原装配透传与最终同 sink 验证，精确文件先登记；C/E 交准确类型后接线。UNI-08 必须覆盖原生产模型统计 producer 与 D execution producer 在同一实际 sink、查询同源、记录/副作用不重复、失败隔离和释放边界；不把只读A/C journal query或查询时重emit当满足。

### TraceStore 原专项测试 writer 明确移交

`tests/agent/runtime/trace-store.spec.ts` 从原观测测试集合中明确移交 E 整文件独占，匹配 TraceStore 生产 writer；RuntimeObservation/ObservationBuffer 原专项测试仍 B，不扩大移交。协调实读首例仅含 canonical request 与 provider audit，没有逐变换 mapping，却期待 reconstructable=true，与 P0-19 已明确的缺映射不得报完整不符。

E 迁移该旧反例为显式缺映射/gap 断言，保留 providerLogs 联查、缺目标、缺 attempt 和坏记录验证；完整可重建正例须有可证映射，优先引用已交真实 B+C 联合专项，不通过虚构 mapping 将旧 fixture 粉饰为生产证明。限定复验该专项及必要 strict；不重复 A 的六项或其他旧 green。UNI-08 新2项/原query5项与32 WS6项、19联合7项为 E 本轮报告，最终 strict 未收取前不宣布总体验收。

### SDK 模型来源 project 与执行 cwd 分离

核实 SessionAgentConfigBundle 将 cwd 选择为 executionWorkspaceRoot；AgentRuntimeConfig 目前无独立项目身份。批准增加可选 `readonly projectRoot?: string`，仅由可信宿主 runtime.projectRoot 注入；cwd 继续表示执行目录，不因统计查询而改工具执行路径。缺字段的旧调用沿原 cwd fallback，不能把旧历史自动重归属。字段不是 SDK/wire 授权凭据。

唯一writer：B 修改 `src/agent/runtime/AgentRuntimeConfig.ts` 类型及自身 Loop 构造 ModelExecutionContext 的实际消费点；E 修改 SessionAgentConfigBundle 的可信配置注入；A 修改 AgentSessionRuntimeBundle title/宿主调用及 A-owned turn context 中实际 projectPath 来源；C 修改其原 adapter/helper 的必要消费，保持 ModelStatsEntitySource 严格 projectRoot 过滤。各组先列精确消费文件，不跨写。projectPath 值使用 config.projectRoot ?? config.cwd；主/子 role 单独追查原isSubagent/isMainAgent/decision，不自动强制main。

注意实读 hostModelServices 当前 cwd 参数在函数体未参与projectPath构造，仅改变此实参不构成修复。必须追到实际 ModelExecutionContext/prepare 调用，以 E 原SDK工具同链三输入验证journal项目身份、主/子角色及durable model非空，同时工具实际路径保持execution workspace。历史错误行保留原事实与gap，不扩大授权过滤。

## 2026-10-20 22:30 A119 原生产事实接线裁决

原来源A119/conformance147尚缺host invocation及commit receipt到现有共享entity sink的接入，属于阶段2实际缺口。沿既有RuntimeRecord.data增加兼容可选entityChange，不增加第二次record/历史/store，不从冷source重emit。host unit使用原invocationId及unit/session身份；commit使用原operationId、真实receiptId，未确认保留result_unknown，观测绝不生成业务收据。生命周期取消/失败不得映射成功。E负责可信root共享sink的装配及query；sink失败不得改变提交、重放效果或重复终态。

精确writer：B独占RuntimeObservation.ts的原lifecycle映射；A独占CommitReceipt.ts（阶段1README464已明确例外，纠正A组表将此文件可能归B的表述），按原record补实体元数据及原身份断言；E独占EntityTracking.ts/createLocalGateway.ts及新tests/composition/E-phase2-host-commit-entity.spec.ts，最小必要装配与正常/throwing/query不重emit/释放联合验证。沿现有EntityChange开放类型，A/B/E先对齐同一字段含义；不扩公开wire协议和持久格式。无需重跑SDK十场景。

### A119 host-local observation factory 接缝补充

协调实读InProcessGateway.submitTurn原createTurnObservation及TraceStore原options.observation复用：批准E唯一writer追加src/gateway/client/InProcessGateway.ts的host-local可选createTurnObservation回调，输入sessionKey/projectKey/runId/workspaceId，返回原RuntimeObservation类型；缺省沿原factory。createLocalGateway从原registry可信解析项目身份装配同一个observation，原Handle/TurnRunner透传、retain/release和完成屏障不变。不改wire、持久格式、submit公共输入，不创建第二producer来补实体。

原RuntimeRecord一次产生后同envelope分发trace及共享entity sink，分支故障隔离并保留loss日志。注意仅过滤非entity记录不能消除原producerSequence天然稀疏问题：E须在原EntityTracking接收路径明确区分合法非entity观测与真正invalid/loss，使序列连续性基于实际收到的原envelope判定，实体查询仅返回实体；不重编号、不取消真实gap检测、不增加业务历史store。用连续混合记录与真实缺序列各一例验证，保留原事件身份。factory异常不得泄漏已接纳的preflight/turn资源，沿现有故障清理边界处理，不吞错冒充接线成功。联合案同时确认缺省兼容、两sink失败隔离、原一次业务效果及释放。
