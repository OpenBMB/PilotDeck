# D 全模块协议审查

状态：D 适用条款审查与具体反例完成，待协调归并原清单和唯一修复 writer。实现结论：不符合全部协议；不能据本报告宣称46模块通过。实际 get_goal=null 后创建本轮有界无预算审查 goal。PilotDeck 实查 HEAD `c2ce6d275164bc1224d0b53df6acb64ddaf0f1c3`，仅既有 dirty `pnpm-lock.yaml`及本轮报告目录；外部 KM 原仓 HEAD `34ab3e0dff812d0c289726499613a055ffeed319`、clean。审查阶段只写本报告，生产/旧测试/共享安装只读，无安装、共享构建、provider、commit/push。README睡前授权的修复阶段由协调锁问题ID、唯一writer和验收后另建goal，不把审查完成当修复完成。

## 实际边界登记

原46模块身份溯源已由 [C.md](./C.md) 完成：当前checkout与可见git历史缺少canonical 46来源/ID。C.md:27–29登记本组Tool/Permission/Interaction、SessionExecution/Sandbox/ExecutionWorld及MCP/LSP/Network/KM真实Port映射，其中ProjectRuntimeResourcesBundle.ts:542–563确有SEP provider/lease records，但不构成原46身份证明。以下领域行数不代替46、7槽、M01–21或目录数。

| D 主审领域 | 实际入口/装配与状态 owner | 相邻组边界 |
| --- | --- | --- |
| Tool/调度/审计 | ToolRegistry、ToolRuntime、Concurrent/SequentialToolScheduler、ToolAuditRecorder；ProjectSessionRuntimeBundle 装配 | B 的 Loop tool stages/Context提交；E 的 capability transport/插件贡献只交接 |
| Permission | PermissionRuntime/PermissionDecisionPort、hostPermissionDecisionPort、durablePermissionAudit | E 的 GatewayPermissionBus/公开认证与 A session持久 writer |
| Interaction/挂起答复 | InteractionContract/Policy/Replay/Reconnect、durableElicitationChannel、SessionInteractionBundle | E GatewayInteractionCoordinator，A durable wait/Transcript，B恢复调度 |
| Sandbox/SessionExecution | SessionExecutionProviderHost/Lease/Module/Tracking/Storage/Forks、NsjailProvider/SessionPorts/CgroupLease | A session factory/storage，B background task owner，E统一记录/查询 |
| ExecutionWorld/执行Port | ExecutionWorldBundle 与 fs/subprocess/shell/detached/workspace/code/transport/attachment/network Port，ProjectExecutionWorldBundle | B原BackgroundTaskRuntime内部不重审；A文件历史store不接管 |
| MCP | McpClient、McpRuntime、ProjectMcpRuntimeProvider、SessionMcpRuntimeRegistry、PluginToToolBridge、SessionMcpRuntimeBundle | E插件贡献与配置生效、Gateway/SDK出口 |
| LSP | LspService、NodeStdioLspProvider、protocol types/errors | E插件装配，Tool diagnostics调用双方 |
| Network/egress | network/fetch、NetworkPort、SessionEgressProxy、web urlFetcher/validation/cache | Sandbox网络能力与E外部API出口 |
| KM | 原kernel Runtime/Tasks/Content/API/identity/spaces，domainPorts/knowledgeAgentTools/capability principal | E Web/CLI/装配与共享entity query；领域store仍归外部KM |

## 条款与判定

以 module-entity-contract.zh.md:8-34 的唯一权威索引为准。每领域逐项核：manifest/版本/依赖；owner/scope与全部关键写点；操作/收据/unknown；取消/排空/释放；幂等/重试；entity producer→RuntimeObservationSink/RuntimeEntityStore→公开query；相邻类型/错误映射；兼容/替换；证据匹配。四态为符合/不符合/缺证/不适用；目标合同未实现属于适用差距，不能因未发布wire而宣称PASS。N/A须给启用前提或纯查询依据。

已读上一轮 D runtime-review 的 coverage 仅作线索；其基线44440c9与当前不同，必须逐路径核代码变化再复用，不继承历史PASS或旧finding。上一轮SOP/KM修复同理核当前实现。manifest/entity 本轮明确主审，不能沿用“范围外”。

## 结论与计数边界

本轮新增并由 D 唯一主记的行为缺陷为五项：D-MCP-01/P1、D-LSP-01/P2、D-INT-01/P2、D-TOOL-01/P2、D-NET-01/P2。均有当前源码的最小本地反例；探针 exit 0 表示反例断言成立，不是产品通过。另有适用的装配声明及实体接入差距，下文按领域列出，分别归 E-MPA-MANIFEST-01 / E-MPA-ENTITY-01，不能按表行重复计数。

按 [C.md](./C.md):7–17 的已完成溯源，原46身份结论为缺证；表内“46待映射”统一表示canonical身份无法核实，不表示C尚未完成审查。以下13行是实际可审边界的拆分，不声称13/46。M14/M15是旧内部职责定位，不将M01–21、7槽或63单元视为46清单。身份来源缺证与下列实际条款不符合是不同判定，缺少历史身份不会使真实Port免审，也不能靠目录数量补齐46。

### 条款矩阵

列定义：M=manifest/领域版本/依赖和创建前校验；O=唯一owner、scope、写点；R=操作身份、收据和unknown；L=取消、停止接纳、排空、释放；I=幂等/重试；Q=producer→共享sink→公开query；T=相邻领域类型/错误与兼容。每项四态，不把部分符合写成整模块符合。证据 S01–S13 见后表。

| 实际审查单元/原身份 | M | O | R | L | I | Q | T |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ToolRegistry/能力视图；旧M14入口，46待映射 | 不符合：定义schema不是完整装配记录 | 不符合：replace可夺别名，D-TOOL-01；父子map本地owner清晰 | 符合：注册句柄按原definition身份释放；纯目录操作不提交业务收据 | 符合：disposed拒新注册、清本地表，不释放父registry | 不符合：替换未保冲突约束 | 不符合：无工具注册实体接入卡/producer | 缺证：动态替换与插件端联合兼容，交E；S01 |
| ToolRuntime/Sequential/ConcurrentScheduler；旧M14 | 不符合：无完整运行实例装配记录 | 符合：runtime调permission并执行原tool；调度器分safe并行/其余串行，按原位置归并 | 符合：当前错误映射保unknown与原tool/session/turn；跨M14→M16→M04共同receipt仍缺证，X07-D | 符合：执行前检查abort；并行失败finally等待已启动项；tool自身取消需各provider兑现 | 符合：runtime无自动重执行；MCP内层违反见D-MCP-01 | 不符合：audit不是tool实体接入，durableToolPort事实不等于统一业务实体 | 符合：canonical result保unknown，后处理异常保已执行结果并诊断；S02 |
| PermissionRuntime/hostDecision/durablePermissionAudit；旧M15 | 不符合：PermissionDecisionPort/InteractionProfile不是完整manifest | 符合：规则在原host/session配置，决策由permission，durable记录归原session recorder；不保存第二份历史 | 符合：permission operation/tool/turn身份从runtime向原recorder传；不是副作用成功收据 | 缺证：Gateway pending释放/sidecar死亡的全链由E/B共验，局部decide无独立资源 | 符合：决策不重放tool；session允许不覆盖policy ask/deny | 不符合：permission_*只作为session.entry查询，没有permission实体卡/producer | 符合：ask/deny/cancel/policyCanPrompt明确映射；S03 |
| InteractionPolicy/Deadline/Profile/Replay/Reconnect、durable question；46待映射 | 不符合：只有hook装配记录，不覆盖question/reconnect实现 | 符合：pending/binding在Reconnect owner；durable事实在原Transcript | 不符合：D-INT-01混用turn/tool-call身份 | 缺证：Reconnect dispose仅清内存，无全局closed状态声明；host answerer排空依赖answerer结束，完整会话关闭交E/A | 符合：generation拒stale绑定，重复pending拒绝，重连只重发请求快照，不执行tool | 不符合：question_*只有session.entry投影；无question实体接入 | 不符合：Channel request无独立父turn，适配器不能同时保两种身份；S04 |
| SessionExecutionModule/Host/Lease/Forks/Storage；独立SEP，46待映射 | 符合：v1 contract+等价assembly校验，future-leases-only；实际Linux能力仍需证据 | 符合：Host绑定原provider，generation marker/storage各原owner；handle与lease不变更provider | 符合：创建/停止/释放边界有operation观察，失败记unknown；观察不充当OS提交收据 | 符合：当前Host追pending/handle/provider并allSettled，lease coalesce，late create先dispose再reject | 符合：重复release共用promise；替换只影响未来lease | 符合：共享注入store、无私有history；范围明确process-local/incomplete；并非持久OS恢复证明 | 符合：required方法/version校验，optional缺失显式unavailable；S05/S06 |
| NsjailProvider/SessionPorts/CgroupLease；独立SEP实现 | 符合：复用SEP声明与能力前置检查；不以probe自报代执行验收 | 符合：session/generation资源map，canonical storage、cgroup、egress归bound provider | 缺证：当前Linux执行/崩溃/限额与共同receipt没有本轮实机证据 | 缺证：源码有双侧closed fence、stop→world/egress/cgroup清理；Linux异常清理未本轮运行 | 符合：generation拒旧、并发session拒冲突，fork事务在原owner；不自动host回退 | 不符合：仅聚合session.execution；资源/egress本身无接入卡，不能声称全资源可查 | 符合：平台/必需cgroup/受控egress缺失失败，不降级宿主；S07 |
| ExecutionWorld/ProjectExecutionWorld及fs/shell/subprocess/detached/code/workspace/transport/attachment/plan Port；46待映射 | 不符合：Port结构与factory选项未构成各可替换实现完整记录 | 符合：world组合已有Port；BackgroundTask保B原owner，文件历史保A；不另建账本 | 缺证：外部效果的通用operation/receipt由原Port实现，不是world Promise完成即持久成功 | 符合：当前world先closed再provider dispose+活动调用排空，detached另跟踪清理；具体OS验收缺证 | 符合：dispose coalesce；无内部效果重试；native transport明确不支持时throw | 不符合：仅SEP聚合追踪，不覆盖各Port资源实体 | 符合：BackgroundTasks用既有结构Port；sandbox不可用明确error，范围见下文；S08 |
| MCP client/runtime/bridge；46待映射 | 不符合：MCP server spec/SDK protocol version不是模块装配记录 | 符合：client连接、runtime server表、bridge映射到原ToolRegistry职责分明 | 不符合：session-expired回复未证明原效果未发生却重发；timeout/failure普通tool错误会丢效果不确定性 | 不符合：callWithReconnect未收到调用signal，in-flight与关闭排空未证明；D-MCP-01 | 不符合：D-MCP-01真实重复handler | 不符合：无MCP调用/连接域实体producer，catch日志不是实体历史 | 不符合：桥把失败映为普通tool_execution_failed；S09 |
| ProjectMcpRuntimeProvider/SessionMcpRuntimeRegistry/SessionMcpRuntimeBundle | 不符合：retain/generation文档不代manifest | 符合：shared signature generation由project provider，per-session注册由原handle lease拥有 | 符合：注册释放按entry对象，不用sessionKey代实例身份 | 符合：draining拒接纳、stop promises coalesce；dispose allSettled；业务调用排空仍受client缺口影响 | 符合：旧session retain原generation；新session可选新贡献，不热切旧调用 | 不符合：lease/runtime表是资源状态，无实体producer/card | 符合：strict缺配置/发现/冲突明确失败；可选非strict降级有diagnostic；S10 |
| LspService/NodeStdioLspProvider；46待映射 | 不符合：id/extension验证不含contract/version/完整装配 | 符合：service registry与query短进程各原owner，不写模型/Transcript | 缺证：纯查询无业务mutation收据需求，但资源启动是生命周期命令；无operation接入 | 不符合：D-LSP-01在dispose返回后真实spawn，active登记过晚且删除早于dispose | 符合：query无自动重试；重复extension/provider拒绝 | 不符合：无LSP query/process实体producer/card | 符合：领域LspError、workspace/path/size/response类型验证；S11 |
| networkFetch/Json/PostJson；46待映射 | 不符合：公共helper选项无完整网络provider记录 | 符合：transport只发HTTP，业务结果/提交归调用owner | 缺证：generic error无法判断POST派发后效果，调用owner须保unknown；KM边界已明确处理 | 不符合：D-NET-01 headers后body取消/timeout失效 | 符合：默认maxRetries0；safe方法可显式retry，POST显式retryOnPost且需调用方声明幂等 | 不符合：无网络operation实体producer；diagnostic非authority | 不符合：JSON阶段取消合同未延续至body；S12 |
| NetworkPort/SessionEgressProxy/web fetch/cache；46待映射 | 不符合：egress policy和Port接口不等于完整manifest | 符合：DNS+allowlist在原egress owner，cache是URL投影不接管提交 | 符合：网络deny明确抛错，不伪成功；请求不是业务提交收据 | 缺证：源码socket/abort/dispose可定位；当前Linux/代理故障drain未实测 | 符合：重定向逐跳复核，跨origin剥auth/cookie，非业务重试 | 不符合：onEgress普通观察非共享实体接入；未证明sink失败隔离全部路径 | 符合：固定检查后IP、拒私网/host、body cap；Web旧deadline修复归E，不重复计数；S12 |
| KM domainPort/agent tools + 原kernel Content/Tasks/identity/spaces；46待映射 | 不符合：knowledge-core/v1与config能力目录缺完整owner/lifecycle/observation装配字段；E全局归并 | 符合：文档/jobs/revision由外部原SQLAlchemy store，身份由trusted binding/entrypoint；PD不保存第二套知识历史 | 符合：legacy调用random operationId，HTTP派发后transport故障保unknown；任务id与CAS revision查询原owner | 符合：当前queued CAS、running cancel_requested直到worker退出、事务取消guard、close先停接纳后executor drain | 符合：无自动重发；编辑要求expected_updated_at/create-only；同步parser不能强停须诚实pending | 不符合：span_sink只存引用，没有PD RuntimeRecord producer→sink→query；原KM数据库是领域owner，非违规第二账本 | 符合：input身份字段拒绝、allowed spaces双端检查、服务端actor/tenant来自identity；完整多租户矩阵缺证；S13 |

### UNI 与实体接入逐项结果

UNI-01：Tool/Permission/SessionExecution/MCP/LSP/KM使用的权限、调度、资源和数据owner已逐上表定位；B背景任务、A存储/Transcript、E装配/query边界没有由D接管。网络重试仅在network helper/MCP client，MCP违反默认无重试约束。

UNI-02/04/06：`SessionExecutionTracking.ts:37–48,75–123`要求注入共享RuntimeEntityStore；兼容query从同一个store投影，无新私有buffer。`createLocalGateway.ts:631–632,825,1252–1277`创建/注入/查询有生产接线。但其余D域没有业务实体producer/card，不能把普通audit、catchLogging或已有领域SQL存储称为已统一追踪。

UNI-03：工具真实效果由tool/provider，question/permission事实由原recorder/Transcript，KM由原Content/Tasks事务提交；D-MCP-01重放破坏单次操作效果约束。工具raw facts与M16消息/receipt不是同一事实，X07-D仍需A/B联合给当前共同链路证据。

UNI-05：D-INT-01违反工具调用/父turn分离；D-MCP-01没有可用幂等键就重新执行。SEP随机entityId用于新lease，session/generation/provider保留；原事件未被兼容query重新存一份。

UNI-07：ToolRegistry maps/aliases/hidden/unavailable是能力目录；PermissionContext rules为session权威配置；Reconnect pending/bindings是连接投影；MCP listToolsCache/连接/lease、LSP active process、world pending/handles、Network URL cache/socket是资源/缓存；KM jobs/documents是原业务权威。这些状态允许存在，但除SEP外未形成完整装配/接入卡，释放行为亦有D-LSP-01反例。

UNI-08：本轮用原MCP SDK/bridge/ToolRuntime、真实LSP子进程、真实本地HTTP及原registry/recorder验证具体反例；未对每个未接入域造一个sink后宣称通过。共享多来源query的全局验证由E负责。

| 域实体/producer | 共享sink与公开query实况 | 判定/合并责任 |
| --- | --- | --- |
| session.execution / SessionExecutionTracking | 注入RuntimeEntityStore→runtime-live source→Gateway entities；兼容query同store；process-local，assembly明确tracking=incomplete | 已接入聚合生命周期，不证明每种OS资源或持久恢复；S06 |
| tool raw execution / durableToolPort、ToolRuntime audit | recorder持久tool_call/result→原session.entry source；auditRecorder.recordTool仅host delegate；没有tool实体生命周期producer | 领域事实存在；完整业务实体与共同receipt链未完成。X07-D旧ID保留，E全局接入缺口归并 |
| permission/question / durable adapters | 原recorder→Transcript→SessionEntitySource，entityType仅session.entry/session.turn；并不公开permission/question域类型 | tracking不完整；D-INT-01为独立身份缺陷，A不重复计数 |
| MCP/LSP/各world子Port/egress | local资源表和日志可定位，未见业务entityChange producer接入 | 适用的接入缺口；不能把无记录视为完整空集合 |
| KM document/job/revision | 原KM API读原数据库；kernel.span_sink仅保留注入引用，kernel/api/use_cases没有PD RuntimeRecord emit | 原业务owner合法，统一观察接入未完成；不新增ledger |

`EntityTracking.ts:168–171`公开runtime-live类型目前只列agent.handle/session.execution/model.attempt/model.stats.source/model.stats.producer/host.unit.invocation/session.commit；`SessionEntitySource.ts:19–20,71–81`只投影session.entry/session.turn。故“session.entry里有问题事件”不能推出“所有问题实体已接入”。无接入应标incomplete及原因，不能从普通日志推断完整。全局source路由/类型目录由E-MPA-ENTITY-01唯一主记，D提供上述consumer证据。D域子定位键为D-TRACK-tool、D-TRACK-permission、D-TRACK-question、D-TRACK-mcp、D-TRACK-lsp、D-TRACK-world、D-TRACK-network、D-TRACK-km，仅用于全局项下定位producer/card缺口，不新增八项重复全局缺陷。E已回执其独立fixture.custom可写store却公开query unavailable反例；该反例归E，本组未重跑。

### manifest 缺口的精确边界

合同`module-entity-contract.zh.md:159–174`要求全部可替换模块有manifest或等价记录，并在create前校验。`moduleAssembly.ts:29–67,99–179`确实提供了完整字段/validator，不能泛称项目完全没有manifest机制。

D生产装配中，`ProjectRuntimeResourcesBundle.ts:518–575`确实为session-execution-provider/lease声明contractVersion、scope/generation、依赖、capabilities、state owner、lifecycle、observation并validate。`SessionInteractionBundle.ts:159–163,369–411`记录的是Hook bus/runtime，不是permission/question/reconnect；`ProjectExecutionWorldBundle.ts:53–106`直接创建world和tool目录；`SessionMcpRuntimeBundle.ts:55–156`直接获取lease/创建runtime/注册资源；LSP service直接注册provider；KM config提供methods/modules但不是这组必填字段。D受审源码没有这些域完整record+create前校验，属于目标合同未满足，不能以wire尚无moduleManifest字段改判N/A。

这些都是同一个全局装配覆盖问题E-MPA-MANIFEST-01的具体consumer清单，不在D生成多个平行缺陷ID。修复应扩展现有assembly入口和原factory记录，不能为过审另建registry或ledger；具体可替换粒度由canonical inventory和原Port决定。

## 五项行为缺陷

### D-MCP-01 / P1：session-expired 自动重发可重复执行写工具

- Owner：D，`src/mcp/client/McpClient.ts:257–321`；相邻 `src/mcp/runtime/PluginToToolBridge.ts:84–129`。
- 触发：工具效果已发生后，server返回message匹配`/session.*expired/i`，或statusCode404。`callWithReconnect`直接reconnect后再次调用同一fn，未验证只读或原效果未发生，且没有逻辑幂等键。
- 当前反例：原McpRuntime、MCP SDK Server/InMemoryTransport、原bridge/ToolRegistry/PermissionRuntime/ToolRuntime。一条call.id=one-call的readOnlyHint=false工具，server第一次effects++后throw，第二次返回；最终`effects=2,resultType=success`。这是受控本地handler计数，不是真实外部业务mutation，也未使用模型。
- 影响：一次用户批准的写操作可能执行两次并被报告success。普通失败/timeout桥接也未保留派发后的unknown；代码268调用wrapper未传signal，wrapper289的abort检查对callTool无效。
- 协议：UNI-03/05、ME:180–193默认不可自动重试、205–217必需执行断连unknown。最小修复验收应断言写工具的session-expired后handler仅一次、返回unknown且保call身份；如保留只读discover重连应单独声明，不以重连等于重放安全。
- 证据：`probes.ts`、`probes-final.log`第一项；两次独立运行均复现。未把重连次数当业务幂等证据。

### D-LSP-01 / P2：dispose 返回后仍启动进程

- Owner：D，`src/lsp/provider/NodeStdioLspProvider.ts:48–100`；相邻 `src/lsp/runtime/LspService.ts:64–77`。
- 触发：query在readSource/prepareSubprocess等待期间，provider disposed并snapshot当前active（尚无该query）；等待解除后无disposed复查，62构建进程并74才加入active。finally88又先delete再等待process.dispose，重复dispose也未共享drain promise。
- 当前反例：真实原provider；prepareSubprocess受控gate；await dispose后spawns=0，release gate后原spawn实际创建`process.execPath -e process.stdin.resume()`，assert child.pid存在，`spawnsAfterDispose=1,pid=77565`。probe在finally SIGKILL并await close，未留进程。
- 影响：owner已确认资源释放后仍出现子进程；调用方无法把dispose完成当作drain barrier。没有由此推断一般LSP永久泄漏或真实nsjail绕过。
- 最小验收：dispose等待pre-spawn查询，closing拒后续创建，重复dispose同一个promise，查询finally清理纳入drain；实际child close得到确认。
- 证据：`probes-final.log`第二项。`probes-first.log`早期cwd=/workspace不存在产生ENOENT，仅证明尝试spawn，保留但不作为真实child证据。最终cwd使用当前checkout并assert pid。

### D-INT-01 / P2：question 的父turn与工具调用身份混用

- Owner：D，`src/tool/builtin/askUserQuestion.ts:317–324`，`src/agent/modules/interaction/durableElicitationChannel.ts:32–55`，`src/tool/elicitation/PilotDeckElicitationChannel.ts:33–43`。A只交叉引用持久投影，不重复计数。
- 当前真实工具路径：ToolRuntime.execute的call.id=actual-tool-call、turnId=parent-turn；builtin把context.turnId写入request.toolCallId。原recorder保存`question_started.turnId=parent-turn,toolCallId=parent-turn`，真实工具调用ID丢失。
- 相反，按Channel类型的“underlying tool call stable identifier”传actual-tool-call时，durable adapter35又把request.toolCallId作为turnId写入原recorder。两种身份无法同时正确。不能笼统声称当前ask_user_question路径写错父turn；该路径错的是toolCallId，符合接口的delegate路径错父turn。
- 原recorder`AgentSessionEventRecorder.ts:442–476`直接传这两字段给Transcript；A确认`SessionEntitySource.ts:71–81`原样投影entry.turnId，不纠正。影响为同一turn多问题/工具的事实与执行链无法可靠关联，query会保留错误来源。
- 最小验收：request独立携带父turn与toolCallId，真实tool→channel→recorder→query保两者，未知父turn不能拿callId冒充；无需复制持久历史。
- 证据：`identity-probe.ts`原ToolRuntime+原builtin+原adapter+原AgentSessionEventRecorder；writer仅为捕获边界的spy，不声称完整磁盘/SDK验收。`identity-probe.log`前两行exit0。

### D-TOOL-01 / P2：replace 绕过别名冲突校验

- Owner：D，`src/tool/registry/ToolRegistry.ts:53–73,233–252`；E核对插件/动态贡献调用端但不另计。
- register检查tool名与alias相互冲突；replace先删旧definition，再直接aliases.set，无同等预校验。工具B已注册alias=taken，替换A的aliases=[taken]会将taken静默指向A，而B仍存在。
- 影响：原工具别名会被另一工具接管；替换不再保持注册时同一可见性约束。还会使后续删除B的旧alias清掉A的mapping。此项是原registry允许的公开调用序列，不依赖不合法数据格式。
- 最小验收：替换前完成冲突验证，拒绝时原definition/alias/registration完全保留；替换自身旧alias仍允许；不删除别人的mapping。
- 证据：`identity-probe.log`第三行，原ToolRegistry实例直接断言aliasOwner=ask_user_question、secondToolStillRegistered=true。

### D-NET-01 / P2：JSON body 阶段不再响应取消和timeout

- Owner：D，`src/network/fetch.ts:61–98,105–111`。与旧D-P2-01 Web urlFetcher deadline是不同helper/触发点，不重复计旧项。
- networkFetch在response headers返回后finally清timeout并detach parent abort；networkFetchJson随后才response.text。读取body期间原signal既不能触发controller，也没有该timeout。
- 当前反例：真实本地HTTP server先flushHeaders，gate住JSON body；wrapper已退出后caller.abort，timeoutMs=30，80ms仍pending；release body后成功返回{ok:true}，caller仍aborted。没有调用外部网络/provider。
- 影响：大/慢/卡住body的JSON操作可超过调用预算，取消后的调用仍等待甚至返回success，owner drain受阻。修复应把body读取纳入原请求scope，不为POST增加自动retry。
- 最小验收：headers后门控body下abort和deadline均及时reject并关闭body/socket；正常JSON保持类型/status错误；重试语义不变。
- 证据：`network-probe-final.log`exit0。首版在networkFetch的finally尚未detach前abort，断言失败；保留`network-probe-first.log`exit1。最终probe增加一个setImmediate保证进入body阶段，避免把时序错误报告成已复现。

## 证据与源码覆盖

稳定外部artifact根：`/Users/a1/.codex/artifacts/pilotdeck-module-protocol-audit-20261022/D`。只新增探针及日志，未写生产/旧测试，不安装依赖，不写shared dist/node_modules。运行入口为`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx <绝对probe路径>`，cwd为上述基线checkout。三条最终probe命令均exit0；没有运行全套测试，因本轮为只读审查且疑点已经具体反证。

| 证据 | 实际读取的生产符号/关键区间 | 可支持范围 |
| --- | --- | --- |
| S01 | ToolRegistry.ts:32–318，register/get/list/clone/scopedView/unregister/replace/dispose | 目录owner、alias冲突、父子视图和释放；D-TOOL-01真实反例 |
| S02 | ToolRuntime.ts:36–448,480–501；scheduler两实现全文件；protocol/errors.ts及execution/errorRecovery.ts unknown分支 | 权限前置、执行/后处理区别、并发等待、unknown投影；raw fact共同receipt仍X07-D缺证 |
| S03 | permission/decision/PermissionRuntime.ts全文件；PermissionDecisionPort/protocol；durablePermissionAudit.ts全文件；SessionInteractionBundle.ts:115–170 | 规则优先级、host身份、session recorder、policy限制；不覆盖E认证全矩阵 |
| S04 | interaction/InteractionContract/Policy/Profile/Replay/DeadlinePolicy/Reconnect；durableElicitationChannel全文件；AgentSessionRuntimeBundle.ts:156–185；askUserQuestion.ts:284–324；recorder442–506 | 策略、重连generation/pending、原持久适配和身份缺陷 |
| S05 | SessionExecutionModule全文件；SessionExecutionProviderHost全文件；SessionExecutionLease全文件；SessionExecutionForks/Storage绑定与generation路径；ProjectRuntimeResourcesBundle.ts:518–575 | 新旧绑定/lease、late create、原marker和装配记录；不继承旧SEP-08失败 |
| S06 | SessionExecutionTracking全文件；createLocalGateway.ts:631–632,825,1252–1277；EntityTracking.ts:168–180；SessionEntitySource.ts:11–82 | producer→共享sink→source/query的真实生产线和公开类型范围 |
| S07 | nsjail/NsjailProvider.ts:87–328,435–447,470–518,633–634；NsjailSessionPorts、CgroupLease与egress owner | Linux前置、path/generation、cgroup/egress/closed fence/cleanup源码；无本轮Linux运行证明 |
| S08 | ExecutionWorldBundle.ts:40–95,110–356；NodeSandboxPort全文件；ProjectExecutionWorldBundle全文件及Port类型/对应sandbox wrappers | 原Port组合、closed barrier、活动Promise、detached清理；具体进程/隔离异常非全面验收 |
| S09 | McpClient.ts:start/stop/callTool/callWithReconnect/recycleTransportAfterTimeout；McpRuntime.ts:start/stop/call/discover；PluginToToolBridge.ts:33–129 | SDK实际重放、普通错误映射、signal边界；本地MCP反例无provider |
| S10 | ProjectMcpRuntimeProvider全文件；SessionMcpRuntimeRegistry全文件；SessionMcpRuntimeBundle.ts:53–末尾 | project generation retain/per-session资源lease/strict准备与rollback |
| S11 | lsp/runtime/LspService全文件；provider/NodeStdioLspProvider.ts:40–105,231–243,345–351及readSource/protocol parsing；protocol types/errors | registry、workspace约束、pre-spawn/disposal反例；没有真实语言服务能力验收 |
| S12 | network/fetch.ts全文件；NetworkPort全文件；egress/SessionEgressProxy.ts:29–60,90–193,216–264；web urlFetcher/validation/cache调用边界 | 默认retry/abort/body问题、allowlist/DNS pin、redirect/cap；受控HTTP验证body而非Internet SLA |
| S13 | composition/domainPorts.ts:112–218；knowledgeAgentTools.ts:32–78；knowledgeCoreOperations.mjs:69–119；外部kernel/runtime.py全文件、use_cases.py:16–164,176–273、api.py:49–225、identity.py全文件、modules/spaces.py授权/绑定路径 | 原owner/identity/space、CAS/取消/drain、transport unknown、无统一实体producer；不宣称完整外部KM所有模块审查 |

### 既有证据匹配与限制

已实际比较`git diff 7246f44ea c2ce6d275 -- src/sandbox src/tool/execution-world src/mcp src/lsp src/network src/permission src/agent/modules/interaction`，输出为空。仅这组路径可据此前相同代码的证据定位；新增反例说明未变代码也可能存在此前未发现问题。ToolRuntime/errors/recovery和domainPorts及外部KM此前修复，已逐读取当前分支，不因旧HEAD不同反向撤销已修逻辑。

前轮`docs/plan/standalone-integration/protocol-remediation/D.md`及稳定`pilotdeck-protocol-remediation-20261022/D`保留tool14/14、strict/noEmit exit0、KM port13/13、原源码15/15、隔离wheel16/16。这些是此前定向证据，不写成本轮重跑或全协议通过；本轮确认当前unknown/CAS/cancel_requested/stop_accepting代码仍在，外部实际HEAD34ab3e0df且clean。C独立签认/E安装与产品结果各归其报告。

旧runtime-review的SEP-08 Host active-handle未drain不能继承为当前缺陷：当前Host有pending/handles及late cleanup，world也已有closed fence。旧TRACK/SEP05/06/SDK入口与X06/X07/X12只能由对应当前owner证据关闭，D不从历史报告自动关闭或重开。A本轮AgentHandle dispose失败仍confirmed的项由A唯一主记，D不重复。

环境与适用限制：macOS本轮没有真实Linux/nsjail/rootfs/delegated cgroup限额运行；NodeSandboxPort只声明per-process文件写效果约束（Seatbelt allow default+deny file-write），不能等同Linux进程/网络隔离。危险全访问模式本身明确不wrap。真实模型/provider、跨主机/强杀/完整多租户矩阵没有本轮证据；F1树累计预算由用户排除，Windows/旧sidecar暂缓，均不计PASS。LSP探针只启动受控Node子进程，不是实语言服务器；MCP只用本地SDK transport计数；question writer为边界spy。无全仓AGENTS/风格通过声明。

## 交接与修复入口

已直接交协调五项确认缺陷；A确认D-INT-01唯一owner并只引用其持久query传播，E已收到ToolRegistry替换及network body边界。D不发送或创建新子会话。C已交付原46来源缺证与真实装配映射，见 [C.md](./C.md)；E负责统一manifest/entity gap归并，D表中的领域行不新增全局重复ID。

建议协调分配给原D的精确生产writer为上述五项对应文件：McpClient/必要bridge、NodeStdioLspProvider/必要LspService、PilotDeckElicitationChannel+askUserQuestion+durableElicitationChannel及实际相邻caller、ToolRegistry、network/fetch。每项需对应正反回归，C独立复签；E统一受影响安装/产品验证。完整manifest/entity覆盖应先锁定实际原Port和现有assembly接线，未接入者准确登记incomplete，不未经核实增registry/ledger。

本报告完成是D审查完成，不是实现修复、全46验收、安装或上线完成。原dirty lock保留，无生产源码改动、无commit/push/deploy。
