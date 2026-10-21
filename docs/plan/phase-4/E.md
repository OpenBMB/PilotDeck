# 阶段4 E组有界任务

状态：本地Gateway准备、strict MCP、ACP纯投影、进程内正常首链及有限取消确认已交。取消批11个不同用例分批验证、最终递归strict通过，B复签关闭unknown复用/EOF尾窗P2；历史失败与定向范围见§9/11。ACP transport/CLI、完整权限/断连与A2A未实现，标准互通/全资源drain及阶段4整体未通过。来源：phase-0-work-items P0-26/27及逐行附录、architecture/acp-integration-contract.zh.md与module-entity-contract.zh.md。

任务：牵头冻结ACP与A2A实际可用标准版本/client/peer来源，核仓内规范、已安装依赖与现有实现。逐项映射ACP十一类及A2A-T1–T5，给最小纵向链、新adapter拟定精确路径和原领域接口依赖；不可安装新环境或将自制mock称标准互通。

本批唯一writer：docs/plan/phase-4/E.md。生产/测试写集为空，先只读原对应文件，不开放搜bug。交付精确路径/符号、现有能力与缺口、真实版本或缺证、建议最小验证及后续writer；需要生产修复交协调锁文件再实施。已有阶段1–3整文件writer优先。

实际调用get_goal并登记原结果；无未完目标才create本组有界目标、不设预算。旧goal不能恢复或改objective则记限制继续本批，不假complete。保留dirty/失败；不重跑旧green，不安装/部署/提交推送、不写shared dist、不调用额外provider、不进5。既有本地/stub/真实传输/provider/Linux/冷恢复/旧发行证据分开。

## 1. 本轮实际范围与goal

2026-10-21在`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`工作，branch=`standalone_alpha1_clean_1009`，HEAD=`7e491d138400f6da9516d8dbaf35bc51faad9c52`。共享A–E生产/测试/文档大量dirty原样保留；本批仅写本表，未写Desktop默认checkout、生产或测试。阶段3限定收口及provider/Linux/Windows/冷恢复/冻结旧peer/累计树预算未验收边界继续生效。

本批实际get_goal原结果：旧阶段1 E objective，status=`blocked`，tokensUsed=5785449，timeUsedSeconds=11576，createdAt=1792392044，updatedAt=1792404123，remainingTokens/completionBudgetReport=null。工具不提供恢复或改objective；不假complete、不另造替代goal，按最新阶段4授权继续本批。

用户再次批准`src/composition/catchLogging.ts`、`packages/sdk/src/catch-logging.ts`两个内部helper路径；现场已读到两者现存实现，沿用已有诊断与非递归兜底，无新增helper或日志后端。本批准不改变阶段4本批空生产写集。

## 2. 实际核对的标准与参考实现

以下冻结为**后续实施候选依据**，待协调纳入验收表；版本来源已读，参考client/peer尚未安装或执行。SDK发行版本与协议版本分别记录。

| 标准 | 官方固定来源与本次读取事实 | 候选profile与现有可用性 |
| --- | --- | --- |
| ACP stable v1 | NPM `@agentclientprotocol/sdk@2.0.0`，发布2026-10-19T20:56:04.033Z，gitHead=`c2b1a8633745dd859a2732b4e17d5ed61e869bb6`；固定提交README与`schema/v1/schema.json`均HTTP200 | 默认包入口为stable ACP v1；`/experimental/v2`仍草案，SDK 2.0.0不表示协议v2。使用协议1、标准stdio client→agent；不选unstable或实验v2 |
| ACP参考client | 同一提交README提供`client({name}).onRequest/onNotification`、`connect/connectWith`及`src/examples` | 官方实现来源可读，仓内未安装/执行；旧自制`C/acp-*.mjs`仅审计探针，不是参考client互通工件 |
| A2A v1.0.0 | spec tag `v1.0.0`经git ls-remote解析为`173695755607e884aa9acf8ce4feed90e32727a1`；固定`specification/a2a.proto` HTTP200 | 规范版本v1.0.0；AgentInterface.protocol_version的协商值为`1.0`，不套v0.3字段结构 |
| A2A参考client/peer | NPM `@a2a-js/sdk@1.3.0`，发布2026-09-29T10:45:20.329Z，gitHead=`29417a5bb4038f804f310ce4fffd267a9375aa90`；固定README及`src/client/factory.ts` HTTP200；README声明实现A2A v1.0.0 | 候选ClientFactory及Client.sendMessage/sendMessageStream/getTask/cancelTask，先限JSON-RPC；sample-agent/cancellable-agent仅上游参考，未在本地启动。v0.3兼容为显式选项，未认证旧peer |
| 已有MCP | D核package/lock/installed均`@modelcontextprotocol/sdk@1.29.0`，见D.md | 既有依赖事实，不是ACP/A2A协议版本，也不是标准互通证明；本批未启动MCP |

可复核原始链接：

- ACP：[NPM元数据](https://registry.npmjs.org/@agentclientprotocol/sdk)、[固定SDK README](https://raw.githubusercontent.com/agentclientprotocol/typescript-sdk/c2b1a8633745dd859a2732b4e17d5ed61e869bb6/README.md)、[固定stable v1 schema](https://raw.githubusercontent.com/agentclientprotocol/typescript-sdk/c2b1a8633745dd859a2732b4e17d5ed61e869bb6/schema/v1/schema.json)。
- A2A：[NPM元数据](https://registry.npmjs.org/@a2a-js/sdk)、[固定SDK README](https://raw.githubusercontent.com/a2aproject/a2a-js/29417a5bb4038f804f310ce4fffd267a9375aa90/README.md)、[固定ClientFactory](https://raw.githubusercontent.com/a2aproject/a2a-js/29417a5bb4038f804f310ce4fffd267a9375aa90/src/client/factory.ts)、[固定v1.0.0 proto](https://raw.githubusercontent.com/a2aproject/A2A/173695755607e884aa9acf8ce4feed90e32727a1/specification/a2a.proto)。

根package、SDK package、pnpm-lock精确包名搜索无ACP/A2A依赖；`node_modules/.pnpm`结构化过滤及两个scope包路径未发现安装。仅检查`/opt/homebrew/bin`和`/usr/local/bin`中的acp/a2a未发现CLI，不外推全机不存在。GitHub releases API两次403限流，改用NPM元数据+固定commit raw；A2A `src/types.ts`及`specification/json/a2a.json`为404，依据上述README/factory/proto，不伪称这些路径读取成功。未下载包、安装依赖或执行远端代码。

固定ACP schema明确：text/resource_link为baseline；image/audio/resource须opt-in；MCP stdio为baseline，http/sse才是可协商开关。loadSession=false、sessionCapabilities={}、authMethods=[]为首期目标；不启用client fs/terminal、elicitation或扩展目录。四个基础session方法不能靠全关capabilities豁免。ProtocolVersion类型是uint16，不是const；stable v1选择同时依据固定README和仓内协议1合同。

固定A2A ClientFactory通过`/.well-known/agent-card.json`发现，读`supportedInterfaces`的`protocolBinding/protocolVersion/url/tenant`，优先`1.0`；候选限制JSON-RPC，避免默认REST回退改变绑定。proto TaskState含SUBMITTED/WORKING/COMPLETED/FAILED/CANCELED/INPUT_REQUIRED/REJECTED/AUTH_REQUIRED；task_id与context_id分开，SDK JS字段由标准包提供，不手写0.3类型替代。

## 3. ACP十一类逐原行映射

准确来源：phase0 P0-26:254–260、`src-c-acp-acceptance-gaps-14`至`-24`（1805–1857），ACP合同§1–6。原行历史不满足/证据不足不因Port存在而改成互通通过。下列writer为**待锁提案**；本批均未生产实施。

| 原行/条款 | 实际路径/符号与现有能力 | 缺口与最小新增验证 | 建议唯一writer |
| --- | --- | --- | --- |
| 14 initialize/stdio；合同§1/§3 | `src/gateway/protocol/types.ts:1536` describeServer给宿主能力；现Module/sidecar不是ACP dispatcher | 新标准JSON-RPC入口；以官方client验版本协商、未ready零submit、stdout仅协议、stderr日志、每request一次response/notification零response。版本不兼容不ready | E新adapter/CLI |
| 15 session/new/回滚；§2/§3/§5 | `InProcessGateway.ts:2026` newSession只产生key；`SessionRouter.ts:114/191` getOrCreate→原factory；`ProjectSessionFactory.ts:126/252` createSession/prepare→原RuntimeBundle，失败释放storage/resources | 缺公开不执行prompt的真实prepare+MCP发现屏障；new不能以key当ready。两个session同名MCP、一server发现失败，失败绑定不公开ready、不残留工具/配置/lease、不影响另一个session；new零model/tool执行 | E Gateway/装配；A原Session factory复签，具体文件先锁 |
| 16 prompt唯一提交；§3/§4 | `GatewaySubmitTurnInput` types:157–218；`InProcessGateway.ts:761` submitTurn | 纯输入转换保text顺序，resource_link显式引用且不读取URI；全输入校验后仅一次submit。同session busy拒绝，跨session并行；未支持media整次拒绝且零submit。runId与JSON-RPC id独立 | E adapter；A输入/B执行/C内容复签 |
| 17 update/tool；§4 | `GatewayEvent` types:567起；`GatewayAgentEventProjector.ts:37/527/564`原事件来源；B/C给block/delta/tool与子来源 | agent→client update，按真实run/block/toolCall投影，不按文本去重；相同文本两块保留、同block快照不双显、子报告不冒父。仅结构化完整diff用diff；gap/溢出报不完整。await发送队列后才prompt response | E `GatewayAcpContentProjector`；B/C原事实 |
| 18 permission往返；§4 | types:1076 permissionDecide输入与1090 GatewayPermissionRequest；`InProcessGateway.ts:2787`原消费；事件permission_request缺顶层toolCallId，须按requestId查listPermissions真实关联 | 仅allow_once→allow/remember:false、reject_once→deny/false；delivered不是执行。cancelled取消原run/使等待失效，不allow、不写grant。未知option、重复/迟答无effect；标准client往返核原工具effect一次或零次 | E交互bridge；D权限原owner |
| 19 cancel/完成；§3/§5/§6 | `InProcessGateway.ts:1996–2015` abortTurn精确run+原fence；`GatewayTurnCompletionFencePort.ts`明确volatile；submit:1657 defer终态、1758–1832排队清理 | cancel为无id notification、零response；缓存终态并耗尽同一submit iterator，再await update队列。正常分支pump/completeSubmit清理可用；timeout分支异步close+pump，iterator结束/fence/abort void不普遍证明drain。客户端取消须原取消分类+确认清理后单次cancelled，否则应用错误/unknown | E bridge；B/C模型、D工具、A持久复签 |
| 20 failed/unknown/断连；§2/§5 | `runGet/runEvents/runReattach` types:1517–1519；InProcess:2536/2542/2578，原RunRegistry和gap。runReattach仅runGet，不是流重订阅 | result_unknown/缺分类/非客户端timeout不生成end_turn；断开只保宿主事实，旧generation回调失效。仅查原run/cursor，不重submit；durable append失败及流后错误覆盖终态。SIGKILL/标准断连双端工件后验 | E桥接；A/B/C原unknown与账 |
| 21 load/resume；§3/§4/§5 | `InProcessGateway.ts:2022` resumeSession只回输入；`:2870` readSessionMessages→`GatewaySessionHistoryBundle.ts:123`走Web历史，默认legacy replacementRecovery可能写。A原`SessionTranscriptReaderPort.ts:8/15/37`→validated durable read可复用，但须Gateway授权接线 | 首期loadSession=false且显式拒绝；后续有绑定校验/MCP就绪/完整历史投影及零写验证后才开启。load按序await全部update，零submit/模型/工具/observe，原bytes不变；历史不恢复旧permission Promise或活跃run，运行中拒忙/不可恢复 | E adapter/history调用；A历史owner、B Context |
| 22 session MCP；§5 | `ProjectRuntimeRegistry.ts:1356–1391` setMcpServersForSdk验证后替换session配置；`ProjectSessionRuntimeBundle.ts:282`合并贡献；`SessionMcpRuntimeBundle.ts:46/121/135`共享lease/注册/start。D原Runtime/Registry/Bridge可复用 | 原added/removed/errors非就绪；start per-server error和listAllTools吞发现失败不能空tools成功。须宿主namespace+strict逐server发现+只回滚本次session。env/headers数组转Record；首prompt前固定schema，释放exact注册/lease，不热换/叠retry。精确补缺见§5 | E原装配；D原MCP Port/Runtime仅锁定缺格 |
| 23 optional/client执行；§3/§4 | 原Gateway/执行世界能力不等ACP client capability；Canonical支持media不等已物化 | 首期image/audio/embeddedContext=false，MCP http/sse=false、sessionCapabilities={}；client fs/terminal/elicitation不调用。canPrompt仅真实审批通道启用、canElicit=false；无路径则拒绝相应交互。unsupported明确拒绝，不丢输入继续 | E协商/投影；C modality/D执行复签 |
| 24 dispose；§2/§6 | `InProcessGateway.ts:2045` closeSession等router.close；`:2059` dispose为void且不证明owned root排空；D SessionMcpRuntimeRegistry exact entry与Project generation lease | stop accepting→失效交互→原run取消与真实drain→本连接资源释放；借用Gateway不dispose共享root。卸载/替换旧generation不写新状态，关一session另一个MCP仍活。本地释放/远端effect/宿主账分列 | E adapter/root；A/B/C/D各原资源owner |

终态不凑标准枚举：固定schema StopReason仅`end_turn/max_tokens/max_turn_requests/refusal/cancelled`。原`AgentTurnResult`（`src/agent/protocol/result.ts:10–34`）的success/completed仅在正常drain且无后续unknown/error时可候选end_turn；max_turns需B确认“模型请求次数”同义后才max_turn_requests。现Gateway没有可直接确认token上限/Agent refusal的分类，不从usage、文本、单工具deny或Canonical length/content_filter猜`max_tokens/refusal`。未知/错误用应用错误；JSON-RPC标准-32700/-32600/-32601/-32602及固定ACP错误按其原义，应用错误携带可查询run身份但不制造成功收据。

## 4. A2A-T1–T5逐原行映射

准确来源：phase0 P0-27:263–270、`src-e-coverage-50`至`-54`（2256–2278）；ME authority-a2a:433–451。先候选client-only，不自动开放服务端；官方DefaultRequestHandler/TaskStore不能直接引入第二权威task store。

| 原条款 | 原Port/可用能力与缺口 | 最小新增验证/建议writer |
| --- | --- | --- |
| T1 卡片、endpoint/protocol/scope、缺能力拒绝 | 固定官方ClientFactory读supportedInterfaces；本地`SubagentProvider.ts:91` capabilities仅continuation/depthLimit/toolFilter，无AgentCard能力。原composition/registry不是A2A registry | E新client adapter按宿主固定endpoint/scope激活，模型payload不能改绑定。正确v1.0 JSON-RPC、错版本、缺query/cancel/stream分别拒绝或限能力；标准peer缺失保持未验。D核权限、A宿主配置，不新增第二registry |
| T2 operation↔context/task、最近确认来源 | `ResolvedSubagentRunRequest`有descriptor/父子operation来源；A原receipt/Transcript保存本地事实。远端context/task不由sessionKey或subagentId推导；无现成A2A关联消费Port | E adapter只留边界映射/消费缓存，宿主结果owner存本地事实、远端仍拥有task。原operation下多task、同context多task、同task多本地query不串线。A/B先锁持久关联字段与consumer，不另建history |
| T3 内容、产物、增量、不可变输入 | C Canonical及Gateway事件可复制转换；没有A2A Part/Artifact mapper；本地model attempt/usage不是远端task费用 | E `A2AContentMapper`按固定包类型保message/task/artifact/part来源与append/last语义，原Canonical输入不变。unsupported媒体明确失败，重复query不重复累计；remote usage缺失=unavailable，不估算/记本地attempt、不stats.observe。C只读核来源 |
| T4 唯一retry、query/cancel确认、等待 | `SubagentProvider.start→{result,dispose}`可作候选接入点，但SubagentReport只有markdown/usage/turns等，无task/context/query/wait/source/远端取消确认；OneShot/ContinuationManager不能承载全远端任务语义 | E唯一wire/send owner，逻辑send不自动重试；结果未知且已知task只query原task，task未知则报告unknown而非重发。INPUT_REQUIRED/AUTH_REQUIRED保等待，dispose/本地abort不等remote CANCELED。SDK auth fetch retry(401/403)不默认启用，D MCP一次expired retry不叠用。A/B锁原consumer后才接生产 |
| T5 启动/断连/卸载/替换 | 本地provider generation/资源lease提供模式但无A2A活跃实例，连接关闭不取消远端task | E新adapter stop accepting→排空本地交付→保远端在途状态；新绑定仅接新task，旧task固定原endpoint。四场景分别给本地释放和远端query终态双端证据，缺query/cancel能力不补成功 |

## 5. 下一批精确路径与Port补缺提案（未锁定、未实施）

建议分两小批，先ACP输入/纯投影/prepare就绪合同，再接标准transport；A2A在原结果owner可承接远端等待/unknown后接入，独立于ACP推进。以下路径为E统一提案，吸收C建议，不创建平行类型目录或第二运行时。

| 路径 | 候选唯一writer/职责 | 所依赖的先决条件 |
| --- | --- | --- |
| `src/adapters/acp/AcpGatewayAdapter.ts` | E：协商、绑定、prompt/permission/cancel与generation，借用Gateway | 锁准备Port与确认清理边界；官方SDK实际可用后才声称标准transport |
| `src/adapters/acp/GatewayAcpContentProjector.ts` | E：纯内容/事件投影与有界游标；采用C提案名称 | 固定schema和C/B真实来源，不扩Canonical |
| `src/cli/pilotdeck-acp.ts` | E：stdio入口、宿主root取得/释放、stderr日志 | 现有CLI装配与bin入口具体改动另锁，不安装依赖、不先造自有JSON-RPC冒标准client |
| `tests/adapters/acp/E-phase4-content-projection.spec.ts`、`E-phase4-gateway-adapter.spec.ts`、`E-phase4-stdio-interop.spec.ts` | E：纯投影、真实Gateway最小链、官方client真实stdio分别登记 | 前两类fixture不能替代第三类标准client；受控model不升级真实provider |
| `src/adapters/a2a/A2AClientAdapter.ts`、`src/adapters/a2a/A2AContentMapper.ts` | E：client-only发现/发送/查询/取消与纯内容转换 | 标准SDK/peer可用、A/B结果consumer锁定；不引入官方server TaskStore |
| `tests/adapters/a2a/E-phase4-content-mapping.spec.ts`、`E-phase4-client-interop.spec.ts` | E：不可变转换及标准peer往返各自证据 | 等待/unknown/重复send与远端cancel确认用双端工件，缺peer不称互通 |

### 5.1 原Gateway准备边界

采用A的最小原Port候选：`Gateway.prepareSession?(input: {sessionKey: string; projectKey?: string; channelKey: string; workspaceCwd?: string; allowedTools?: string[]; disallowedTools?: string[]}): Promise<{sessionKey: string}>`，不改变现newSession/resumeSession语义。由InProcessGateway原setSessionCwd→router.getOrCreate，原Factory/Handle保持资源owner，不暴露Session/Transcript、不dummy prompt。这只证明声明的原装配范围，不自动代表strict MCP ready；ACP不可直接凭此返回new成功。

ACP schema必需的mcpServers由原宿主配置owner先安装并设strict profile。候选内部`ProjectRuntimeRegistry.prepareAcpSession(input: {sessionKey: string; projectKey?: string; servers: Record<string, GatewayMcpServerConfig>}, prepare: () => Promise<{sessionKey: string}>): Promise<{sessionKey: string; servers: readonly {name: string; serverId: string; toolNames: readonly string[]}[]}>`，由createLocalGateway的ACP装配闭包传入原gateway.prepareSession回调，adapter只消费该受限闭包，不拿Registry/Session。它包住本次ACP来源配置暂存→原准备→strict报告校验→提交/失败回滚，状态只在既有配置owner中，不新registry。servers仅本次请求且全部连接/发现成功，合法零工具可成功；未支持strict报告时明确拒绝。此内部闭包名称/回调签名待协调锁定，不能绕回现setMcpServers替换全量配置。准备结果是进程内事实，不是持久receipt/跨重启承诺；cwd/project原Gateway绑定与MCP宿主归属必须一致。

候选E路径：`src/gateway/protocol/types.ts`、`src/gateway/client/InProcessGateway.ts`、`src/cli/createLocalGateway.ts`、`src/cli/ProjectRuntimeRegistry.ts`、`src/cli/SessionMcpRuntimeBundle.ts`、`src/cli/ProjectSessionRuntimeBundle.ts`；原`SessionRouter`/Factory/Handle路径先保持不变，A复签原领域所有权，E沿原装配消费。仅发现准确缺口才追加A原Session/Storage文件。第一批仅本地进程内Gateway，不提前扩RemoteGateway/wire/SDK公开接口。

当前缺格：new只生成key，resume只回输入；SessionRouter.getOrCreate虽然真实装配，但返回AgentHandle不含逐server发现结果；`SessionMcpRuntimeBundle.compose`对启动失败仅诊断、发现失败被D runtime吞掉，故不能把现有Promise成功当strict ready。正常准备失败必须await原factory/resource bundle回滚，先前可用会话不得被借来充当此次新会话成功。最小反例：server启动ready而listTools抛错，当前可返回无该工具的session；新边界必须拒绝new、零prompt、自己的lease已释放。

### 5.2 MCP namespace、逐server发现和回滚

namespace由原宿主配置owner分配，adapter仅传客户端name及配置。建议在既有`sdkSessionMcpServers`所属session map中保留独立ACP来源，内部serverId为保留ACP前缀+宿主session身份+客户端name的无碰撞编码；不能只用name或把可逆拼接当唯一性证明。宿主/plugin保留名称及最终`mcp__serverId__tool`碰撞仍由原owner验证。原`ProjectSessionRuntimeBundle:282`继续合并宿主贡献，ACP server强制perSession，不能因非confined路径成为共享project配置；`toPluginMcpConfig:1920`当前不带perSession，需E在原转换边显式保留此绑定，不能只改adapter前缀。

配置整体先校验绝对cwd/宿主项目范围、重复server名、env/header重复键及传输能力，再将数组转换为Record；对ACP来源只增删本session自身配置，不调用替换全部SDK来源的setMcpServers来抹掉已有配置。首期仅新建无活跃run的session；若同session另有未释放generation/配置变动，明确拒绝冲突，不自行恢复旧映射覆盖别人。

原配置owner保存本次ACP片段的前值并装配；逐server启动和发现均确认后才发布sessionId。任意失败：停止本次接单→await本次新handle/resource bundle exact registration.dispose与shared lease.release→只撤销本次ACP片段/恢复前值→返回应用错误。禁止global registry.dispose、释放另一session或将恢复配置后仍存活的失败handle当ready。cleanup失败保留原错与cleanup错误，标unknown，不假称完成回滚；凭据不写持久metadata。

交D锁定的最小领域提案：在`src/mcp/runtime/McpRuntimePort.ts`可选新增`discoverTools?(input: {serverIds: readonly string[]; signal?: AbortSignal}): Promise<{servers: readonly {serverId: string; status: "ready" | "error"; tools: readonly PilotDeckMcpToolSpec[]; error?: string}[]}>`，`McpRuntime.ts`提供逐请求server结果，区分成功零工具、未ready、listTools失败/取消/缺server；不吞成全局空tools。该方法不执行callTool、不启动第二runtime、不叠retry；严格装配不再重复旧listAllTools发现。`PluginToToolBridge.ts`若需要接受已经发现的tool specs，只将原buildToolDefinition纯映射复用，不再二次发现。可选Port缺失时strict ACP准备明确CAPABILITY_UNAVAILABLE；原普通MCP调用保持现有政策。签名/路径尚待D与协调裁决，不要求D泛改Client/Registry。

最小反例/验收：S1/S2都叫同名server；S1原宿主plugin工具保留；S1第二server启动或发现失败时S1不ready、已成功server也释放、S2不受影响；零工具且发现成功的server与抛错server结果可区别；close S1只释放S1 exact lease。原`McpClient.callWithReconnect`已有一次session-expired重试，adapter不再重试，不能外推为A2A未知副作用可重发。

### 5.3 A2A结果consumer门禁

不先改`SubagentReport`塞入远端状态或以本地ContinuationManager代替remote task。交A/B裁决的关联事实最小形状：`{local: {projectKey, sessionId, turnId, runId, operationId}, binding: {bindingId, generation, endpoint, protocolVersion: "1.0", protocolBinding: "JSONRPC", scope}, remote: {contextId?, taskId?}, state, lastConfirmation?: {source: "send_response" | "task_query" | "task_stream" | "cancel_response", observedAt, messageId?}}`。这是关联而非完成收据：taskId未知的send也保原operation/binding；一个operation可多个task，query可多个local调用引用同task。source只来自真实远端答复；EOF/本地abort不写confirmed。state保标准TaskState，另以明确unknown表示未确认，不能凭缺值填COMPLETED。scope的具体宿主类型由A/D锁，不能由模型文本造scope。

A原SessionMetadata是具体字段集合，无任意slot；需持久时沿原TranscriptEntry/SessionEventStore最小事件扩展由A写，B只改实际结果consumer，E wire保持唯一send/query/cancel。等待与unknown/cancel未确认必须能被原owner无损保存；没有这项合同，E最多交纯内容/标准client独立能力，不对外宣称AgentDefinition远端provider可用。SDK公开provider/workflow能力未因此批准。

### 5.4 首个最小纵向链与writer锁

建议协调先锁**原Gateway准备与strict MCP小批**：E仅写§5.1所列六个现有文件，及`tests/gateway/E-phase4-session-prepare.spec.ts`、`tests/cli/E-phase4-acp-mcp-prepare.spec.ts`；D仅写`src/mcp/runtime/McpRuntimePort.ts`、`src/mcp/runtime/McpRuntime.ts`，确需复用纯映射时再锁`src/mcp/runtime/PluginToToolBridge.ts`，D测试`tests/mcp/D-phase4-discovery-readiness.spec.ts`。这些路径均待协调锁，非已授权写集。A/B/C本小批只读复签，不扩大旧模块范围。

链路为已固定host project/cwd→原newSession产生key→原配置owner暂存ACP namespace/perSession/strict策略→原prepareSession真实装配→D逐server发现→原Session工具schema固定→返回进程内ready，失败沿原资源owner回滚。最小反例即同名双session及启动ready但发现失败；所有场景new本身模型/工具effect=0。先解决原能力缺口，随后锁新adapter/stdio文件，以官方client走initialize→new→prompt/update→单次结果；未有标准包时只交原Gateway准备能力，明确仍非ACP互通。纯内容投影可独立有界实施，不能用自制JSON-RPC探针替代官方client。

## 6. 本批验证与独立未验收项

本轮只读仓内指定规范/生产符号、安装元数据及官方固定版本资料；没有动态测试、build、provider调用、依赖安装、部署或提交推送，没有重跑旧green。网络只读进程均已退出。A/B/C/D四张阶段4表均已实读：已纳入A最小prepare候选和Web历史可能恢复写的纠正、B精确pump/fence/timeout/无重submit、C内容/usage与终态限制、D permission/MCP ready边界；这是条款交接，不冒充已共同验收。

已完成的是版本来源核实、16类原行映射、下一批路径/签名与最小反例提案。标准SDK未安装、参考client/peer未实际运行，阻断标准互通；不阻断上述只读Port交付。真实provider、Linux/Windows、旧peer、跨重启任务与完整历史、累计树预算保持各自未验收，不将本地fixture、标准client受控后端与真实provider合并计数。协调锁定后才进入相应生产小批；本表不宣称P0-26/27或阶段4完成，不进入阶段5。

本表实际执行`git diff --no-index --check /dev/null docs/plan/phase-4/E.md`无空白诊断，exit1仅为未跟踪新增文件差异，不记成exit0。已交协调完整版本/路径/签名/首链提案，并交D最小discoverTools缺格、A/B关联consumer、C内容投影复签；等待下一小批锁定，当前生产/测试写集保持为空。

## 7. 已锁本地准备小批实际交付

本节为后续实际实施，覆盖前文历史“待锁/空生产写集”状态。协调README“首批实施裁决”已锁：E仅写`src/gateway/protocol/types.ts`、`src/gateway/client/InProcessGateway.ts`、`src/cli/createLocalGateway.ts`、`src/cli/ProjectRuntimeRegistry.ts`、`src/cli/SessionMcpRuntimeBundle.ts`、`src/cli/ProjectSessionRuntimeBundle.ts`和两个E新专项；A唯一追加`src/cli/ProjectSessionFactory.ts`三处显式可选接线；D原Port/Runtime/Bridge与真实`src/mcp/client/McpClient.ts`归D。本轮所有生产/测试增量按此锁定，未写新adapter/CLI/A2A、Remote/WS/公开SDK或共享dist。

### 7.1 实现与边界

- `GatewayPrepareSessionInput`及可选`Gateway.prepareSession`沿A最小签名；InProcessGateway原router.getOrCreate真实装配，不dummy prompt。拒绝物化/活动/准备中key；准备期间prompt在入口及beginTurn前复查，seed保护，closeSession等待本次preparationDrains。该promise只是短期准备协调，不是第二业务registry或持久drain receipt。
- createLocalGateway内部`prepareAcpSession`先用原project resolver授权及realpath目录范围校验，再沿原validated `readAgentProjectSessionPersistence`确认无durable entries，之后才暂存配置。冷历史拒绝；自定义`nativeSessionStorage`缺声明read-side的profile本批明确CAPABILITY_UNAVAILABLE，不猜其文件布局或宣称可用。该拒绝仅本地新增prepare能力，现普通入口不因此关闭。
- 原Registry的`sdkSessionMcpServers`仍唯一session MCP配置owner；同一个entry包含servers及可选strict准备描述，不另造map/事务账。ACP内部ID为`acp_`+hex(sessionKey)+`_`+hex(clientName)，区分两session同名。宿主plugin和原global/project MCP名称碰撞先拒绝；只接受本批stdio，ACP片段显式perSession。现有SDK来源配置行为沿用，已有配置冲突先拒绝；ACP来源set/toggle/reconnect与strict期间SDK配置改写拒绝，不用替换全量配置清空宿主。
- A原Factory通过`getSessionMcpPreparation?`显式取得同次session的`strictPreparation`，传E ProjectSessionRuntimeBundle→SessionMcpRuntimeBundle。普通undefined路径不调用strict discovery；strict缺可选discover明确CAPABILITY_UNAVAILABLE，容量不足/start error/发现error都失败。D逐server报告与输入顺序/长度/全部ready匹配后，**同一次**tool specs进纯Bridge映射固定工具schema；成功零工具与失败分开，无第二次listAllTools。
- 准备失败沿原RuntimeBundle.resources.release等exact注册dispose及共享/project lease逆序释放，Registry仅关闭本次全新key、删除相同配置entry并恢复原cwd override，另一个session不受影响。RuntimeBundle原catch曾吞cleanup失败，现保原异常cause与cleanup AggregateError并置code=result_unknown，不假称回滚完成。strict临时工具表也加入原资源bundle释放。
- 本批strict profile没有外部cancel输入，不宣称整体inflight取消。D listTools同signal传SDK与取消不缓存只按D独立工件认证，请求abort不代替本批exact资源回收。Gateway prepare返回仅本地装配事实，不是ACP session/new标准响应或远端确认。

### 7.2 实际验证

`tests/gateway/E-phase4-session-prepare.spec.ts`与`tests/cli/E-phase4-acp-mcp-prepare.spec.ts`共9个不同新用例：原Factory gate前不ready/重复与prompt拒绝/close等待；无效cwd及scope零factory；同名双session namespace/perSession隔离、同次发现schema和最终session保留host_marker；第二server启动失败、发现失败两案各等待exact stop gate且S2未stop；ready零工具与缺discover区别；已有物化/SDK配置及错scope暂存前拒绝；冷历史条目不变且无MCP启动；cleanup失败保原错/unknown。准备全程model stream/complete与tool effect计数均0。失败S1释放后project.sessionLeases=1是保留S2，单session缺能力时=0，不写成全局全部lease归零。失败后同key新准备可成功，证明失败配置撤销。

实际命令（Node22、无安装）：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsx --test tests/gateway/E-phase4-session-prepare.spec.ts tests/cli/E-phase4-acp-mcp-prepare.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/gateway/E-phase4-session-prepare.spec.ts tests/cli/E-phase4-acp-mcp-prepare.spec.ts
```

最终动态exit0（session86503），tests=9/pass=9/fail=0；最终递归测试入口strict exit0（session25535），两进程均已收集退出。工件：`/tmp/E-phase4-prepare-tests.log`与`/tmp/E-phase4-prepare-strict.log`（后者为空、exit0由实际session返回确认）。首轮8/8但测试strict因TestContext、工具kind、Record及可选readTranscript类型失败，随后随新增门禁修正后最终9/9+strict0；不把多轮相同用例相加。先前production入口strict0仅局部记录，不冒充当时测试strict通过。

这是**真实原Gateway/Factory/Handle/资源链 + 受控MCP Runtime Port fixture**；无实际MCP子进程/ACP client/模型provider请求。D真官方MCP SDK InMemoryTransport四个不同用例，首轮3pass/1fail→只失败例修后1pass及strict0，独立按D.md及D工件记录，不合并本批计数、不称最终全四重跑。A Factory三处接线递归strict0按A工件收，不重复运行旧green。

### 7.3 交接与未完成项

D已只读复签E strict报告→schema：缺能力拒绝、逐序全ready检查、同report纯映射/onReady，未二次发现。E已实读D最终Port/Runtime/Bridge/Client对应接缝，原signal和安全固定error诊断符合锁定，未叠retry。B已实读原资源链及stop gate、other-session lease计数、cleanup unknown、prepare guard/close等待，未发现B接线阻断；B又实际读取最终动态日志9/9/0及strict空日志，将exit0来源准确记为E实际session交付，不从空日志推exit。close gate最终已覆盖；seed保护与beginTurn前复查仅代码复签，无专门跨await/seed分支动态，不扩覆盖。A原Factory类型接线已复签，完整资源只读复签待回交，不代签标准互通。

最终兼容收敛：RuntimeBundle在普通profile维持原cleanup日志后抛业务原错，只有strictMcpPreparation在cleanup失败保AggregateError/result_unknown。修改后只复跑受影响cleanup失败用例：`tsx --test --test-name-pattern='cleanup failure' tests/cli/E-phase4-acp-mcp-prepare.spec.ts`实际1/1 exit0（session5707），工件`/tmp/E-phase4-cleanup-final.log`；两测试递归strict再次exit0（session86494），工件沿`/tmp/E-phase4-prepare-strict.log`。两进程均退出，不加成10例，也不伪称修改后全9重跑。六生产scoped diffcheck0；两个新增测试及本表no-index check均无空白诊断，exit1为新增差异。

A2A仍仅合同候选：A/B/D补充的originSend/本次call分离、unknown不擦旧lastConfirmation、每条确认关联真实remote/state/source、direct message不造task、scope实际宿主授权Port未选定等保持未锁，未新增生产字段或provider。标准client/peer未安装运行、真实provider/Linux/Windows/冷恢复与旧peer缺证仍各自保留，阶段4未通过。

最终A资源owner限定只读复签完成，未发现本小批阻断：exact配置entry/perSession、原Gateway→Factory→bundle、一次发现纯映射、逆序await exact注册和project lease、仅关闭本次新key/删同entry/恢复cwd、close等待prepare及失败stop gate/S2不释放均已核。A已读strict条件分支；修后1/1 session5707与strict0 session86494结果已交A/协调，B已实读修后日志并复签。冷专项实际比较durable entries深等，不是原文件bytes直接比较；这里只签validated纯读调用链、条目不变与零MCP probe，不声称bytes动态硬断言。A/B/D/E所签均为本地准备小批及接口/资源边界，不是标准ACP互通或阶段4整体通过。

## 8. ACP纯内容投影小批

协调02:30锁定两新文件：`src/adapters/acp/GatewayAcpContentProjector.ts`与`tests/adapters/acp/E-phase4-content-projection.spec.ts`。最小ACP stable v1支持子集仅在投影器内部表达，不导出平行公共协议，不安装包/transport/CLI。`projectAcpPrompt(unknown)`逐块完整校验后返回全新Canonical user内容与显式双换行串联message；text/reference顺序保留，resource_link只呈用户引用name/uri/description，未读URI。image/audio/embedded及坏结构返回整批失败，无部分message或Canonical。

`projectGatewayContent(readonly GatewayEvent[])`是无状态单批纯函数，返回updates与逐项unmappable；临时Map只在本次调用存活。run/block身份关联delta与快照，不按文本去重；真实timeline identity支持精确replay去重、冲突与offset缺口报告。匿名delta按序保留，遇同run/kind快照报告身份不足，不猜对应；已有stream快照不同、快照后delta明确不完整。未带timeline的旧事件无法证明replay去重/流完整性，本批不作该承诺；输入批次仍由调用方提供与保留，本函数不接流式transport。

仅消费Gateway已公开text/thinking；子文本/permission/attachment/未支持事实均显式unmappable，不变父最终答复。工具call ID按真实run+toolCallId无碰撞编码；progress仅in_progress，finished仅自身ok状态；args/resultPreview标preview，不造rawInput/rawOutput/diff/terminal；fullText只沿原字段，path不读取。usage/context/turn_completed/error全部不推导PromptResponse/stopReason/refusal，即使原finishReason=end_turn也不在本批终态接线。没有submit/模型/工具/observe/持久写调用；不持有业务store。

实际验证：Node22命令`corepack pnpm exec tsx --test tests/adapters/acp/E-phase4-content-projection.spec.ts`首轮9/9 exit0，递归strict exit0（session35277）；补timeline-only offset反例后同一专项9/9 exit0（chunk85c234），不合计18。strict参数沿§7.2，仅入口换为本新专项，最终session37581已收集exit0。覆盖immutable/reference顺序、整批media拒绝、同文本不同块/同块快照、timeline replay/冲突/缺口、匿名身份不足、快照差异、tool preview/跨run ID/进度、子来源/deny/media/path、usage与unknown零终态推断。纯fixture不替代标准client、运行中adapter/drain或真实provider证据。C只读内容/usage复签已发，结果待回交。

用户迟到异步回复已明确批准`src/composition/catchLogging.ts`及`packages/sdk/src/catch-logging.ts`两个内部helper；已转告协调。本小批没有catch，不据此重做旧批或扩写helper。

C首签发现局部P2：工具分支未走timeline replay检查。已修为助手和四类工具事件共用本次isReplay，真实run/type/timeline turnId/id/revision为键，`isDeepStrictEqual`检查原事件同身份冲突；无timeline仍不猜去重。新增独立工具replay用例，定向`--test-name-pattern='timeline replay'`实际2/2 exit0（chunk66401d），最终递归strict exit0（session41515已退出）。当前10个不同用例，先前9/9后修共享去重只复验受影响2例，不称最终全10重跑。C修后只读复签已交，待关闭P2；三新增文件no-index whitespace检查无诊断（exit1是新增差异）。

C最终修后只读复签已收并实读C.md末段：P2关闭，无新增局部阻断。start replay/conflict有动态反例；finished/progress/detail共同guard仅代码复签，无各自独立replay动态覆盖。C未重跑或poll E进程，修后2/2和strict0按E实际退出回交登记。未把该复签升级为标准互通、终态/drain或阶段4完成。

## 9. 03:00进程内adapter第一纵向链

协调锁定`src/adapters/acp/AcpGatewayAdapter.ts`与`tests/adapters/acp/E-phase4-gateway-adapter.spec.ts`，纯投影仍原E writer。只注入原Gateway的newSession/submitTurn/closeSession、strict准备闭包及awaitable sendUpdate；不安装包/transport/CLI/公开SDK。固定stable v1 schema再次只读核initialize/new/stdin MCP字段；一次远端读取因NODE_OPTIONS缺失preload失败，清除该变量后固定schema读取成功，不计互通。旧goal实际get_goal仍阶段1 blocked，未改状态或虚假complete。

initialize仅stable1，能力关闭load/media/embedded/http/sse/额外root与client执行；new在strict准备成功且sessionKey一致后发布本连接binding，宿主固定projectKey、cwd由原prepare校验。stdio字段严格转原配置，重复名/env拒绝。连接最多128个binding+preparing；只保存连接绑定与active/uncertain交付状态，无业务历史、重试、调度器。请求cwd/sessionId及Options的projectKey在异步前快照；输入校验零submit。prompt在微任务执行前设置active，同session忙拒、不同session独立；canPrompt/Elicit=false，无附件/URI读取。

原投影新增显式caller-owned cursor，默认纯批调用兼容；每个execute独立8192事件/4Mi JSON UTF16长度预算，存streams/真实identity/匿名scope，不累计事件数组，不淘汰身份后冒称去重。超限清四集合并锁exhausted，adapter记录失败后继续消费原iterator。按序anonymous/snapshot保护保持身份不足显式；seen持复制事件避免借用输入。投影10个用例因该共享重构全跑10/10 exit0（chunkf6ffd4），incremental cursor事件容量/跨事件replay与offset在本新专项通过，字符上限/匿名反向顺序仅源码复签。

每个prompt只一次submit、顺序await每个send。send失败保cause/日志，停止后续发送但继续原迭代直到finally，期间busy；无自动重send/submit。所有agent_status保持显式unknown阻断，包含B指出hostConfirmed后pump抛错仅发gateway_delivery_failed状态的分支，不误以无type:error就成功。最终仅唯一同run resultType=success/finishReason=completed、errors空、无error/status/unmappable/send失败且完整iterator结束后返回end_turn；usage/内容从不猜终态。执行失败保守置binding.uncertain，后续零submit拒用，不把超时EOF/active清除认作原pump可复用；恢复/取消/permission桥另锁。dispose仅idle，本连接新session逐一close并共享缓存同一Promise/最终错误，借用root从不dispose。unknown不等资源idle；这里await原close语义，不另宣全资源receipt。

B先只读正常submit原链至1858复签：deferred terminal/pump finally→registry writes→queue.close→外层reject/endTurn→正常await pump/capture/completeSubmit→fence/claim/workspace/observation释放，可作限定正常本地执行/队列清理证据。原upload lease.release/guard/pump catch可能仅日志，timeout异步close+pump、snapshot吞错与afterTurnCompleted maintenance不在全drain认证；首链text/reference无上传profile，不声称全资源成功释放。真实Gateway专项以受控AgentSession覆盖正常finally gate及success后throw→delivery_failed→unknown，模型/工具/provider为零，不冒称真实Loop/provider或官方client。

验证精确记录：新adapter最初7例6pass/1fail（session31964，真实fixture漏setSessionCwd）；补回调后只失败例定向1/1 exit0（session73987/chunk2b7cbc，含正常/成功后throw两分支）。borrowed-root计数增量受影响1/1 exit0（session44068/chunk4f7e7c）；unknown后拒复用矩阵1/1 exit0（session12975/chunk290ec7）。A发现可变请求身份与并发dispose早返回两项局部阻断，已修入口快照及缓存disposal，新两反例2/2 exit0（session79134/chunk4d42fb）。当前adapter9个不同case，未最终全9重跑，不累加多轮。两专项递归strict最终exit0（session4514/chunk5351b7），全部exec已退出；旧准备/MCP green未重跑。

A入口/binding/dispose修后有限复签待最终回交；B执行/发送和uncertain源码复签无局部阻断，最终运行退出结果已交；C有界内容/usage只读复签通过，已补最终strict退出来源。各组不代跑或代签标准互通。阶段4整体、标准transport/client/permission/cancel/断连/full drain及A2A仍未验收，无提交推送部署。

最终A/B/C有限复签均已收并实读各表：A原两竞态阻断解除，准备/binding/borrowed范围无剩余阻断；B执行、发送、uncertain及dispose增量无新阻断；C有界内容/usage通过。最终退出证据沿E原进程记录，三方未重跑/代poll。四个本批生产/专项/表no-index check无空白诊断（exit1为新增差异）。旧goal仍blocked、不改complete；本批仅按授权交付，不升级标准互通或完整drain验收。

## 10. 03:30取消确认最小提案（仅文档，待协调锁生产）

本轮按README末节仅写本表，生产/测试写集为空；get_goal仍是旧阶段1 blocked，未重建或假complete。实读原abortTurn:2002–2022、Fence/Port、submit preflight:976–1100/pump:1305–1420/finally:1746–1858、Router.abort:268–274、Handle.abort/dispose及既有cancel测试源码；没有重跑旧green或新增安装。以下是候选准确签名，尚未实施；已交B对齐。

### 10.1 当前精确缺格与确认范围

`Gateway.abortTurn`返回void；它按run取消当前fence后await Router.abort，再按session重取waitForCompletion。旧run不匹配可以no-op；Router.abort只同步调用Handle.abort，不等session finally。Fence.done只有本地短期完成，不含终态；timeout路径先queue.close，外层异步close+pump，随后仍complete fence。正常分支complete也在releaseSubmitClaim/releaseWorkspace/releaseObservation之前；completeSubmit抛错可能跳过complete。故不能把旧done或EOF改名drained，也不能将abort请求已发送当cancelled。

新确认仅针对已有03:00 text/resource_link、无上传/client执行profile的原**正常执行与队列清理调用路径**，不是MCP/process/后台maintenance/所有资源释放receipt。必须保留pump异常、registry/status失败、提前consumer return、timeout及清理抛错为unknown；不能只读pumpFinished，因为pump catch可能吞错。原uploaded lease/guard/snapshot吞错如进入该确认范围，需本次局部marker降unknown或明确排除profile；不泛改原错误策略。真实terminal分类仍只由原GatewayEvent提供，确认不造业务终态。

### 10.2 候选唯一接口与原owner接线

```ts
// src/gateway/protocol/types.ts，原Gateway上的可选本地能力；不接Remote/WS。
abortTurnWithConfirmation?(input: {
  sessionKey: string; runId: string; reason?: string;
}): Promise<{
  sessionKey: string; runId: string;
  request: "requested" | "no_active_turn" | "turn_mismatch";
  cleanup: "normal_path_completed" | "unknown";
}>;
```

建议在**原**GatewayTurnCompletionHandle增加可选`confirmation?: Promise<"normal_path_completed" | "unknown">`；原FencePort增加可选`capture?(sessionKey: string, runId: string): GatewayTurnCompletionHandle | undefined`及`settleConfirmation?(handle, outcome): void`。Fence原bySession仍唯一map，同一个MutableCompletionHandle增加resolver/结果Promise，不新增run registry/ledger/持久事实。旧begin/cancel/complete/done/wait签名及时序保持；缺可选能力不从旧void推断，明确能力不可用或unknown。

新方法先同步捕获原run对应handle与Router当前run，再在无await窗口核身份/cancel/调用Router.abort；await仅针对该捕获handle.confirmation，不按session重取后来的run。无当前活跃run为no_active_turn；当前run不同为turn_mismatch，二者零abort、不造取消终态。Router已准入但缺fence/confirmation返回unknown（必要时仅对匹配run发原abort），不能以no-op成功包装；调用throw保原cause。capture只支持活跃进程内handle，完成后不留历史，不能拿它query冷run。

InProcessGateway仅在原submit closure记有限清理marker，不新增map。原外层finally套最外层try/finally：默认unknown；只有非timeout、pump真正结束、正常消费者耗尽、相关失败marker全空，原completeSubmit/claim/workspace/observation步骤执行后才置normal_path_completed；最外finally调用settleConfirmation，任何throw确保确认不会因早退永久漏结算。preflight release结算unknown；timeout按现有有限返回结算unknown，不等待不可控pump冒有限成功；旧done不改，不挪动原权威终态owner。该Promise只在原路径有结算时可证，正常cancel遇不响应abort的session仍可能等待，本批不承诺任意任务有限取消，不Promise.race遗弃执行。

### 10.3 Adapter取消通知与竞争

保持原binding唯一owner，把active从单Promise扩为有限slot `{runId, promise, cancel?: Promise<confirmation>}`，runId在prompt准入时固定，执行仅用同run；不加第二map或历史。`cancel({sessionId}): Promise<void>`对应session/cancel notification，无result body、无第二prompt响应。只允许本连接绑定，未初始化/未绑定沿原拒绝；无active为无副作用no-op。重复cancel复用slot内同一次Promise，零重submit、不因按工具名/最新run猜身份；未知旧run/无活跃不能改未来run。通知错误须由未来transport记录但不回JSON-RPC响应，本批仍无transport。

取消与prompt并行：cancel仅调用原精确确认能力，不await prompt Promise；prompt继续按顺序await update、消费原iterator，最后检查同slot cancel确认，避免互相等待。只有本次request=requested、cleanup=normal_path_completed、唯一同run `resultType=aborted`且stopReason是原`aborted_streaming`或`aborted_tools`，无error/failure/unmappable/send失败、原消费与发送屏障完成，才返回一次cancelled。自然success/completed先胜出仍end_turn，不能被较晚cancel改写；取消请求送达但Host最终error/unknown/缺终态仍unknown。无活跃no-op不制造cancelled；timeout确认unknown，保uncertain禁止复用。

准入早窗必须显式测试：active slot已标但submit微任务尚未运行的cancel，可在本地阻止本次submit并以明确能力/unknown错误结束（零submit，不伪造host cancelled）；已submit但原fence尚不存在时无法证明取消，保持unknown/禁复用并继续原消费，不偷偷重发取消或覆盖自然终态。第一批不宣称所有提交中/断连取消均支持。active dispose仍未开启；断连不推出drained，完整断连收口另锁。

### 10.4 下一实现批最少路径与真实Gate

建议E唯一writer：`src/gateway/protocol/types.ts`、`src/gateway/client/InProcessGateway.ts`、`src/gateway/client/GatewayTurnCompletionFencePort.ts`、`src/gateway/client/GatewayTurnCompletionFence.ts`、`src/adapters/acp/AcpGatewayAdapter.ts`。新专项仅`tests/gateway/E-phase4-cancel-confirmation.spec.ts`和`tests/adapters/acp/E-phase4-cancel.spec.ts`；B原执行只读复签，A/D仅必要领域边界复签，不改Handle/Factory/Loop/Remote/WS，不新transport/registry。等待协调明确锁后才写生产。

最小真实Gateway反例：原SessionRouter+AgentHandle+受控AgentSession，yield input_accepted后等abort；abort被观察后yield真实aborted终态，session finally被gate卡住。保持原submit消费，调用新确认；gate释放前cancel确认与prompt都不得settle，同session busy；释放后原正常finally/claim等完成才确认，原prompt一次cancelled且submit=1。另门控sendUpdate，证明资源确认不越过发送屏障；旧run取消不伤新run/无活跃零abort；自然success后晚cancel仍end_turn；timeout queue EOF时pump gate尚未释放则确认unknown/后续零submit；Host成功后throw、cleanup throw/提前return全部unknown；缺可选Port/确认能力拒绝；重复cancel仅一原abort、通知零response（本地void只证明返回无body，wire仍未验）。均为下一批新测试建议，本轮未执行。

### 10.5 B对齐后的唯一方案与限制（覆盖上文候选细节）

B已初步核定唯一选择：原Fence `capture?` + 同handle `confirmation?` + `settleConfirmation?`，不改旧complete/done时序；Gateway公开候选按§10.2，仅结果normal_path_completed/unknown。不再采用给旧complete添加结果参数的替代案。**最外unknown兜底须覆盖从reserveCompletionFence成功起的整个fence lifetime**，包括后续sdk config/preflight、observation retain、pump构造之前所有可抛入口；仅包当前outer finally不够。settle须exactly-once/idempotent，并只能由持有原handle的submit closure结算，cancel consumer不能自行写正常确认。

局部marker必须包含pump catch（即使hostConfirmed）、pump rejection、uploaded lease.release catch、guard settlement catch；原registry/status失败marker沿用，提前consumer return/异常不能normal，timeout恒unknown。没有异常且正常消费队列、pump与原限定收尾完成，最后release claim/workspace/observation后才normal。B另指出completeSubmit内部吞错，故首批仅`replacementClaim === "none"`普通submit允许正常确认，claimed或缺可证明profile全部unknown，不跨写ReplacementCoordinator。宿主其他资源诊断/异步maintenance仍不纳入全资源receipt。

03:30 D权限独立交接已收：permission_request事件缺toolCallId，需同session/run/requestId的live listPermissions精确关联；allow_once/reject_once转原allow/deny且remember:false，cancelled无新增grant。当前装配profile.canPrompt才安装answerer，不能只改prompt flag。该权限准备/完整桥保持独立未锁，不扩大本取消提案五生产文件。

B最终对齐已回交，同意上述五生产/两专项由E唯一writer、B只文档复签；生产仍须协调锁。补同步重入身份门禁：`AbortController.abort()`会同步触发listener，故fence.cancel后、Router.abort调用前再核当前run仍等于捕获run；若已换新run，绝不abort新run，只等旧handle确认/报告unknown。不能仅凭“中间没有await”省略此复核。下一批反例新增同步abort listener造成run切换，旧取消对新run abort计数为0。

## 11. 取消确认实施交付

README已正式锁§10五生产与两新专项，覆盖前节“仅提案/生产空”历史状态。本批只改这五生产、新两专项和本表，无Remote/WS/Loop/Factory/Handle/权限生产变化。原Fence同handle增加可选confirmation与resolver/capture/settle，仍原bySession唯一map，旧done/complete/abortTurn原签名及时序不动。可选Gateway.abortTurnWithConfirmation按锁返回同session/run与request/cleanup；no_active/mismatch零abort，缺capture/confirmation/settle明确CAPABILITY_UNAVAILABLE，非请求送达；cancel后重查router run，listener重入替换则turn_mismatch/unknown且新run零abort。仅await捕获handle，不重取session下的新fence。

InProcessGateway reserveFence前开始最外try/finally，保留confirmationHandle，preflight释放与末finally均幂等结算unknown兜底，包含retainProducer/pump构造前抛错。normal仅自然消费、pumpFinished、非timeout、所有本地失败marker空、replacementClaim=none且原claim/workspace/observation释放之后。pump主catch即使hostConfirmed仍失败，pump拒绝/lease/guard/snapshot失败纳入；registry/status沿原marker。新增pump rejection catch只标失败并close queue让consumer进入原清理，随后原finally仍await该pump，不race/遗弃。此处unknown确认不承诺retainProducer抛错等旧路径全部资源已释放；只保本次新确认不悬空。timeout旧done可完成但新确认恒unknown。maintenance及旧领域吞错仍非全资源receipt。

Adapter active原slot保存runId/promise/单次cancelPromise；入口早窗cancel阻止submit，明确CAPABILITY_UNAVAILABLE而非造Host cancelled。无active通知void no-op；重复cancel复用同Promise，一次原abort。cancel结果链自身校验身份（错ID抛unknown）、非requested+normal立即uncertain。prompt正常持续消费/await发送，finally另await已到达的尾窗cancel再清active；避免execute刚判success后的Promise adoption窗口漏隔离。真实aborted_streaming/aborted_tools+精确requested/normal+无问题才一次cancelled；自然success保持end_turn，但unknown/mismatch/noactive确认后绑定仍禁复用，不把成功业务结果与取消清理确认证据混为一体。active dispose/断连/permission仍拒绝或未开启，无第二业务store。

### 11.1 实际验证及失败历史

- 首轮两新专项8/8 exit0（session86442/chunk4fd46f），递归strict0（session79561/chunk6b72e7）。真实Gateway/Router/Handle+受控AgentSession覆盖cancel后的finally gate，ACP update send gate独立；正常确认/一次cancel、错run/noactive零abort、早窗零submit、自然成功竞争、aborted_tools/unknown/missing/wrong确认、timeout pump未退但旧done完成、retain throw/提前return/成功后throw、同步listener换run、缺能力拒绝。受控session非真实Loop/provider，void不等wire notification认证。
- 新增pump-finally拒绝独立反例1/1 exit0（session83316/chunkc56c4c），strict0（session27703/chunkd27067）。证明queue不会困住新确认，原pump await/unknown仍保留。
- B首签局部P2：消费期间success+unknown确认未隔离复用；修后矩阵1/1（session26948/chunk11edf3）、strict0（session10355/chunk07a30a）。B随后指出EOF adoption尾窗同P2，改到取消结果链自身检查并在prompt finally等同次cancel。新增尾窗case两级queueMicrotask+确认gate，确认前busy、unknown后保持原end_turn但后续零submit。
- lease release失败/claimed replacement独立case首轮失败（session20395/chunkba26e9，fixture缺projectKey导致PROJECT_NOT_FOUND，非生产修复）；补固定projectKey后定向1/1 exit0（session19421/chunk793ab3）。guard/snapshot及剩余旧领域吞错仅源码复签，无新增动态硬断言。
- 最终受影响自然success矩阵+尾窗2/2 exit0（session26091/chunk7202d4）；最终双新专项递归strict exit0（session68385/chunkadb5c6）。当前11个不同case（Gateway7、adapter4），首8全跑+新增/修改定向，不写最终全11重跑，不累加重复或矩阵模式；全部exec已退出。Node22环境沿前节命令，只改为两新测试入口，旧green未重跑。

B已只读确认完整fence lifetime/marker与新增pump catch必要性，无Gateway新增阻断；尾窗修后P2最终关闭待回交。当前本地确认只覆盖有限原normal path，不是官方client互通、timeout实际排空或全部资源成功receipt，无安装/提交推送部署。旧goal仍blocked不改状态。

B最终有限复签已回交并登记B.md：P2消费主路径与EOF尾窗正式关闭，本范围无剩余B局部阻断。最终退出与11case分批范围按E实际write_stdin session/chunk回交，不由B重跑/代poll。本轮没有另存raw log文件，明确无三份raw log路径；E表是结果登记，不冒充原始日志，未为产生日志重跑green。四既有生产scoped diffcheck exit0；新adapter、两专项及本表no-index无空白诊断，exit1仅新增差异。全部exec已收集退出，本小批按有限合同交付，不假complete旧goal或升级标准互通/全drain。

## 12. 04:00 本地权限桥实施

README锁定adapter/必要Projector/新权限专项；协调另明确原SessionInteractionBundle、ProjectSessionRuntimeBundle、SessionMcpRuntimeBundle和ProjectRuntimeRegistry均由E唯一writer，补既有E-phase4-acp-mcp-prepare专项。用户迟到批准的两个catch helper已存在，本轮不重做。未改原Hook/Bus/PermissionRuntime/ToolRuntime，不新增授权store、transport、公开SDK或主动dispose。

实际默认interactive已装Gateway permission callback；headless/disabled及组织/SDK政策不能靠submit flag推翻。SessionInteractionBundle公开自身实际answerer装配事实，ProjectSessionRuntimeBundle与最终`agentConfig.permissionContext.canPrompt === true`相与（实际字段不是permissions），经原strictPreparation独立可选onPermissionReady、同exact配置entry回传。prepare全部成功后才返回permissionPrompt副本；缺回调事实false，普通准备兼容。Factory仍原对象透传，未跨写。严格new prepare拒已有SDK配置，managed/dontAsk仅实际SessionAgentConfigBundle负例及strict拒配入口，不冒充整条strict SDK装配。

Adapter只有准备事实、callback、原list/decide/reconnect及exact cancel均具备才canPrompt=true；canElicit恒false。原reconnect绑定connectionId/generation，submit与decide均带原binding；拒旧binding/无关pending。事件同run，requestId在原同session live列表唯一且真实toolCallId/toolName非空、name与事件一致才问client，回后再查一次，不信payload。tool ID复用Projector的`JSON.stringify([runId, toolCallId])`。allow_once/reject_once映射allow/deny、remember恒false；delivered只代表原答复送达，不造effect或grant。

每prompt最多128待答及8192已见ID，重复事件不二次问；无效关联/option/callback失败原deny并错误隔离，已发生permissionError后不再问后续client。client cancelled先撤销+deny，launch原同run cancel；不凭选项猜stopReason。外部取消先abort所有callback signal、原bound deny，随后await原exact确认；consumer不停在callback await，最终实际等callback task退出，无race遗弃。回调必须履行signal settle契约；不响应signal的实现不承诺有限排空。旧binding使deny也送不达时走exact cancel解除原工具等待，无省略binding绕过。

### 12.1 首签修复与实际验证

- 新权限专项首6/6 exit0 chunk75e5d8；首递归strict session60840/chunk8a471e exit0。真实HookRuntime+GatewayPermissionHook+Bus+PermissionRuntime+ToolRuntime，模型/外层Gateway用受控fixture，非真实Loop/provider/标准wire。覆盖allow一次effect、下次同名reject零effect、remember空、同名真实ID隔离/重复事件、缺ID/伪name零client、invalid/failure原deny、取消实际callback gate、旧binding、能力关闭与原effect前signal复查。
- B新增P2一：reconnect await期间cancel后仍submit。修为await后/submit前重查同active/cancelRequested；独立gate反例1/1 exit0 chunk57f1d6，零submit，不造cancelled。B源码复签关闭。
- B新增P2二：update失败/其他终止problem只等EOF才撤销callback可互等。修为错run/status/unmappable/send失败立即launch原单次cancel，不在consumer await确认；真实第二update throw且无外部cancel反例1/1 exit0 chunkb2d670，callback signal/task settle、工具等待结束、effect0、unknown/禁复用。B修后源码复签关闭。
- 准备事实新增2case首轮session39113/chunk4e46bb exit1：interactive/headless/disabled/organization真实createLocalGateway准备矩阵第1例通过；第2例fixture错调Gateway未实现setSdkSessionConfig。strict session98707/chunk76a26c exit2另报managed deny/ask必填与shell必填，均fixture问题。改用原registry方法、补字段；SDK定向1/1 session4418/chunk24a18b exit0，原始输出仅这一命令写`/tmp/E-permission-sdk-check.log`。后续strict session34684/chunke6daa2仍报新增progress缺createdAt及shell undefined；补真实createdAt和禁止执行的shell fixture，双专项strict session23596/chunkadf202 exit0。
- D要求新增client直接cancelled与原request被原consumer消费后的迟allow，两独立例定向2/2 session75195结果chunk92f4c0/最终chunk2c03df exit0。client cancelled一次exact cancel、pending0/effect0；已consume的迟答无allow、原取消收束及禁复用。此为原consume过期，不称真实timeout计时覆盖。
- 最后补no-live矩阵和permissionError后阻止后续client，受影响缺关联/invalid两例定向2/2 session82823/chunkcb4c54 exit0。当前权限专项10个不同case、prepare新增2个case，按首6+增量4+准备2登记，不称最终全12重跑，不加总重复矩阵/受影响复验。既有旧green未重复。最终适用strict另列实际退出后再交。

原goal实查仍phase1 blocked，不假complete或重建。四原装配scoped diffcheck exit0 chunk0b1389。B/D有限复签与最终strict待实际回交；官方客户端/标准wire、真实provider、Linux/Windows、真实timeout、断连和active dispose仍未认证，阶段4整体不作通过结论。无安装、提交、推送、部署或shared dist写入。

### 12.2 最终限定回交

最终双专项递归strict（参数沿§11，仅入口为本权限专项与既有prepare专项）session4975/chunka623de已回收exit0，覆盖最后permissionError/no-live改动；全部exec均退出。最终四原装配scoped diffcheck exit0 chunk6dca95，adapter/Projector/新专项/E表no-index检查无空白诊断（exit1仅新增差异），prepare专项检查exit0。

B最终复签已收并登记B.md：reconnect取消窗口与发送失败互等两项P2正式关闭，本地callback/cancel/consume及unknown隔离无剩余B局部阻断。D最终复签已收并登记D.md：实际准备事实、原权限归属、唯一live关联/共享ID/原binding、一次选项、迟答失效与取消边无剩余D局部阻断；接受10权限+新增2prepare分批与strict0，不代跑、不提升真实timeout或标准互通。§12.1/12上文“待回交”仅历史在途状态，以本节为最终有限结果；所有外部缺证和callback实际settle契约限制保持。

## 13. 04:30 本连接 active dispose

README仅锁原AcpGatewayAdapter.ts及新E-phase4-dispose.spec.ts，本轮另写本组表，不扩Gateway/Factory/Handle/原资源owner/transport。旧goal实际仍blocked，未假complete或新建goal。延用execution-discipline，不安装/提交/推送/部署，不写shared dist。

dispose改非async返回缓存同一Promise，同步closed拒新initialize/new/prompt/cancel，快照本连接bindings及原active、准备集合，并同步标原active.cancelRequested防执行微任务早窗。公开cancel仍requireReady；所有已捕获active的内部取消统一cancelActive，闭连接不破坏原权限/交付失败取消，不重找新run。每个binding任务先启动取消再await，各session并行；同时实等原active.promise、完整prompt finally新增finished屏障、同次cancel确认。原callback task仍实际等退出，不race遗弃，不新增定时有限保证。

submitted事实仅原submit入口设置；已提交active须同run requested+normal_path_completed才可exact close，不把unknown/timeout或idle uncertain盲当idle。一个run失败不短路其他run，保留所有原错误到AggregateError并返回result_unknown；正常路径await该session close，成功才移除本连接binding。借用root始终不dispose，其他连接不进入快照。不称normal确认或session close为全资源receipt。

本连接原preparing计数改最多128的准备Promise集合，与bindings合计保持cap，不是业务registry。先登记再调宿主：分配await后已closed则不prepare、只close该新key；已prepare入途则等待原成功、closed后exact close且不publish。prepare失败沿原prepare owner rollback，adapter不追加盲close，保原错；close失败同原错回new和dispose聚合。准备返回后的adoption续体再次查closed，不向调用者返回已关闭binding；若内部已set binding，dispose快照同时捕获binding/prepare，正常exact close。本连接准备集合仅存本次工作，退出删除。

未submitted prompt被本次dispose阻止会保留CAPABILITY_UNAVAILABLE，虽该session可安全close，dispose仍聚合该原错为unknown，不称整体成功。这是有意保错合同，B已明确接受其分层。

### 13.1 实际验证

- 新专项首4/4 session84590/chunk38044e exit0：真实InProcessGateway+SessionRouter+AgentHandle/受控AgentSession双active finally gate，两run在任何gate释放前均收到取消；闭连接公开入口拒绝、内部取消有效、并发dispose同Promise；只close本连接，另一连接仍prompt/正常dispose，root dispose0。另有callback signal/cleanup gate后才close、late allow0，以及allocation/prepare/prepare失败/close失败矩阵、unknown与normal并存独立关闭。受控session不是真实Loop/provider，permission为受控原接口fixture，不重复旧Hook/Bus专项。
- 首strict session69332/chunk81d787 exit2，仅测试deepEqual([], closed)类型缩窄至never和额外注入dispose字段不符Pick；改length断言/去多余字段，未改生产。追加早窗门禁1/1 session77174/chunke4351c exit0，零submit/close1、原prompt错误保留且所有dispose调用同错误。修后strict session67873/chunk00a6d7 exit0。
- 新增独立三session取消reject+close reject聚合反例1/1 session30414/chunk4919fd exit0，两原错误均在聚合，三个原cancel都调用、仅确认正常的两个close（其中一个close失败不漏另一个）。最终递归strict session89407/chunk553d94 exit0，命令沿§12但唯一入口为本新dispose专项。所有exec已实际回收退出。
- 当前6个不同case，按首4全跑+增量1+1登记，无最终全6重跑，无为raw重新运行green。本批没有另存raw日志，证据为上述原exec session/chunk及本表；旧专项不重复。timeout仅继承unknown确认门禁，本批无真实timeout动态覆盖；未响应abort/callback仍可能等待。

A/B源码首签未见局部P阻断，最终只读复签及scoped空白检查待收；官方client/真实transport断连/全drain/provider/Linux/Windows均未升级验收，阶段4整体结论仍由协调限定收取。

### 13.2 最终限定回交

A/B最终有限复签均已收并分别落A.md/B.md：exact binding/原close范围与取消/准备/完整finally等待链无剩余局部P阻断，接受首4+1+1六个不同用例分批及最终strict89407/chunk553d94 exit0，保留首strict失败，不代跑。A明确adoption尾窗仅源码签，动态为allocation/prepare gate；root0采用真实Gateway覆写首例，unknown例未接root stub的局部计数不当独立证据。B核三session聚合不漏取消/close与原错，不提升全drain。

adapter与新专项no-index whitespace检查无诊断（chunkfd1487、chunk6ce115；exit1仅新增差异）。所有运行session实际退出，无残留需回收进程。§13.1上文“待收”为历史状态，以本节最终有限回交为准；所有外部缺证和无响应callback/abort可能持续等待限制保持。

## 14. 05:00 A2A 1.0 纯内容映射

README仅锁新增`src/adapters/a2a/A2AContentMapper.ts`与`tests/adapters/a2a/E-phase4-content-mapping.spec.ts`，本表文档同步；没有A2A wire/send/query/cancel/consumer/scope生产变化。旧goal实查仍phase1 blocked不改，不安装、不提交推送或写shared dist。

重新只读固定spec commit `173695755607e884aa9acf8ce4feed90e32727a1`的`specification/a2a.proto`，以及固定SDK commit `29417a5bb4038f804f310ce4fffd267a9375aa90`的`src/index.ts`→`src/types/index.ts`→`pb/a2a.ts`及`protojson.ts`，实际HTTP200。此前猜测`src/types.ts`仍404，未当成功来源。原件仅下载至`/tmp/E-a2a-1.proto`、`/tmp/E-a2a-generated.ts`、`/tmp/E-a2a-protojson.ts`供只读核对，未执行上游代码、未下载包。

mapper输入明确是1.0 ProtoJSON camelCase外部JSON，不是SDK解码后的`content:{$case,value}`对象，也不是0.3 `kind/file/uri`。固定proto Part真实oneof是text/raw/url/data，没有partId；只保其原index而不生成身份。messageId必填，agent必须真实contextId，taskId仅原输入存在才保留，direct message不造task。mapA2AMessage保ROLE_USER/ROLE_AGENT为Canonical user/assistant，source独立保message/context/task/referenceTaskIds、metadata/extensions；不标本地model/module或trustedContext。mapA2AArtifactUpdate保真实task/context/artifactId与append/lastChunk（ProtoJSON省略bool按proto false），是独立delta，不merge、不推最终task状态/receipt/流完整性、不做重放去重或累积。

text与URL引用逐part保序复制；URL含媒体仅引用文本+filename/mediaType，不读取/下载/解码媒体。raw/data/未知媒体形状、坏oneof、0.3或SDK对象整次明确失败，无部分Canonical输出。JSON metadata验证后深拷贝，part metadata独立保留，任意remote usage metadata仍只是远端metadata，usage始终unavailable，不估算、不造本地attempt、不调用model/stats.observe、不把缺值当0。此转换单次纯函数，无业务store/history/registry或IO。

首专项6/6 exit0 chunkc4d2cf，递归strict exit0 chunk05a706（沿§13参数，唯一入口为本新专项），均命令直接完成无待回收session。覆盖冻结输入/嵌套复制、重复同文本顺序、file/https引用不读取、direct message无task、metadata usage不计账、raw/data/未知形状整拒、缺身份/坏role拒绝、artifact append/last默认与显式delta/重复调用无累计、坏JSON metadata。新增两文件no-index whitespace无诊断（chunkc3d2ee/510a2e，exit1仅新增差异）。C只读复签待回交；标准SDK/client/peer未安装执行，不称A2A互通或远端effect确认。

## 15. ACP transport/CLI 精确下一方案（仅文档，未实施）

当前不安装约束继续有效。可用现有根依赖`@modelcontextprotocol/sdk`实际installed版本1.29.0：`dist/esm/shared/stdio.js`导出ReadBuffer、serializeMessage/deserializeMessage，按换行JSON-RPC分帧；`types.js`公开JSONRPCMessageSchema及request/notification/result/error类型，既有zod依赖可用，AJV8+ajv-formats根依赖亦已声明。根package通配exports允许已有shared/stdio.js/types.js入口，无须新增包。固定ACP SDK2.0.0 package/README可读，但未安装执行；猜测`src/stream.ts`、`src/index.ts`404仅记失败，不据此声称读过官方流实现。

现MCP StdioServerTransport不能直接当完整ACP server：没有stdin end/close监听，send只等write/drain且没有write callback/error/close拒绝；其MCP Server/Protocol有MCP initialize/capability语义，不复用该层。LSP NodeStdioLspProvider的Content-Length framing不适用ACP换行；sidecar stdio类是ModuleMessage+子进程owner，不拿来冒标准协议。可复用最薄层的ReadBuffer/serializeMessage与JSONRPCMessageSchema，再由新ACP dispatcher管理方法路由/响应/客户端请求；解析错误与id:null标准错误包（MCP schema不接受null id）、ACP专有参数仍须固定ACP v1 envelope/schema验证，不能把MCP schema通过当ACP合规。ReadBuffer本身无上限，外层需先做有界字节/行准入再append，不新增无限缓存；这一差距需新专项，不称现状满足。

下一候选唯一writer文件（均未写、待协调锁）：`src/adapters/acp/AcpStdioTransport.ts`，`tests/adapters/acp/E-phase4-stdio-transport.spec.ts`，`src/cli/pilotdeck-acp.ts`，`tests/cli/E-phase4-acp-cli.spec.ts`；若发布CLI别名再单独锁package.json bin，不碰pnpm-lock/装依赖。先transport进程内双向stream专项，后CLI子进程与真实原Gateway准备小批；官方client互通单独缺证，不以这些自有测试替代。

transport唯一借用一个AcpGatewayAdapter，接入Readable/Writable。收到合法request安装本次in-flight ID槽，initialize/session/new/session/prompt分别调原adapter，await结果后仅一个result或error响应；重复在途ID拒绝且不第二次submit。notification（含session/cancel）始终零response，失败stderr诊断；session/update由sendUpdate await原写屏障发notification。接收loop不得等待长prompt handler完成才读下一帧，否则cancel/client permission response无法到达；只持本连接有界in-flight交付集合，不是业务task store。

requestPermission发agent→client `session/request_permission`请求，用独立本连接有界请求ID关联原callback Promise。只接受一次真实response，signal abort时撤销ID并实际resolve cancelled/reject，移除listener，迟到/重复/未知response不转allow；不能Promise.race留下callback活跃。id:null parse error等保标准语义，unknown method/-32700/-32600/-32601/-32602及应用错误分开；参数不完整不进入原adapter。write队列顺序串行，每次同时观察write callback/error/close，失败实际reject所有本连接写等待；不要只等drain造成断连悬挂。

EOF/输入错误/输出broken pipe/显式stop共用同一shutdown Promise：同步stop admission，立即调用本连接adapter.dispose（其同步closed并标捕获active），signal撤销client pending并结算其实际Promise，继续await原handler/adapter prompt/callback/同handle取消与写队列实际结束，聚合unknown；死输出不再尝试response、不伪成功。不能让transport shutdown await自己handler，亦不能让callback反向await transport stop；正常活跃handler只等callback自身结算，统一owner最后等它们。已有adapter未知确认不盲close规则继续；无响应abort或回调契约未履行仍可能等待，不承诺有限drain。

CLI准确root接缝为`createLocalGateway({projectRoot: 已固定宿主cwd, interactionProfile:"interactive"})`返回整个CreateLocalGatewayResult，捕获其gateway、prepareAcpSession及dispose；不是只解构gateway，更不是调用借用gateway.dispose替代root生命周期。原createLocalGateway:609经resolveLocalGatewayBootConfig确定projectRoot/pilotHome，:1608 LocalGatewayBootResources.commit→LocalGatewayLifecycleBundle，:1621返回root.dispose。CLI创建adapter只借gateway，prepareSession注入root.prepareAcpSession固定projectKey闭包；cwd请求仍原prepare验证，不能从客户端任意扩大host root。

独立stdio CLI启动前就把global console替换为stderr Console，再动态import原宿主（createLocalGateway:676/691恢复/迁移日志会console.log，:1823热重载也log），保持直到root清理完成；stdout唯一协议writer，不使用现pilotdeck.ts server/TUI入口的banner/JSON输出。用真实临时目录触发迁移/启动日志并逐行协议断言验证，而非只测静态console配置。正常disconnect先await adapter/transport本连接清理，然后CLI owner在finally恰好一次await原root.dispose；失败也调用原root best-effort并保错误退出码。原LocalGatewayLifecycleBundle.disposeStep会捕获记录部分资源失败，因此root.dispose返回不证明全部资源receipt，不扩写其owner解决这一局限。被嵌入借用root的transport永不调用该root dispose，root仅CLI自己创建时负责。

下一最小门禁应逐项区分：真实双向流initialize/new/prompt/update单response；cancel通知0response且prompt至原finally/发送屏障后终态；permission request真实response/abort后callback实际settle与迟答0allow；多帧/分片/超限/坏包/stdout broken pipe/EOF在活跃与prepare gate；两连接不误close；CLI子进程stdout全协议、stderr日志、root owner exact一次且无遗弃运行。以上均仍是自有固定schema实现/本地传输证据；官方ACP client初始化/取消/审批互通须既有可用官方client或另获安装授权后独立运行，当前保持未验。无transport/CLI生产变更、无安装、无标准client冒认。

### 15.1 本批最终回交

C已实读固定proto/SDK codec与mapper/专项并最终有限复签通过，C.md已落：内容/usage范围无具体P阻断，真实身份/part索引/整批拒绝/深拷贝/usage unavailable符合本批合同；6/6及strict0按E原工具回交登记，C未代跑，不代签send/consumer/scope或标准互通。E表no-index whitespace无诊断（chunk31fae5，exit1仅新增差异）。全部命令已退出，生产仅新增锁定mapper与专项；ACP §15保持文档候选未实施，后续仍待精确writer锁。

## 16. 05:30 ACP 薄 stdio transport

README05:30另行批准后，E仅新增`src/adapters/acp/AcpStdioTransport.ts`和`tests/adapters/acp/E-phase4-stdio-transport.spec.ts`；本表同步。§15的未实施表述是前一批历史，本批只开放transport，不开放CLI/bin/A2A consumer。不安装、不改lock、不提交推送部署或写shared dist。实查get_goal仍原phase1 blocked，未改成complete或重建。

固定ACP SDK commit `c2b1a8633745dd859a2732b4e17d5ed61e869bb6`的`schema/v1/schema.json`为stable v1来源，只读副本`/tmp/E-acp-v1-schema.json`。RequestId允许null，因此入站null是request且响应同null，不能作为notification。仅复用已安装MCP1.29 shared/stdio的deserializeMessage/serializeMessage与JSONRPC基础类型；不使用MCP Server/Protocol。MCP schema不接受null，验证副本临时改0后仍保原ID；外层独立核请求/响应互斥、ID、方法参数、initialize嵌套已知字段。支持initialize/session/new/session/prompt、session/cancel notification、session/update及session/request_permission；MCP server与prompt详细支持子集仍由原adapter整批验证，不据此宣称完整ACP schema或全协议实现。

本连接入站handler与出站审批Map分离，默认frame1MiB、pending128、写队列4MiB/256条，均先准入再保留。读loop不等长prompt；合法request唯一响应，notification不响应，重复在途入站ID停止连接，不二次submit或同ID双答。权限ID只消费本连接精确string ID，先delete并移除abort listener再实际settle；未知/重复/迟答不allow，matched error/非法outcome拒绝callback后沿原deny，不新增授权store。root与Gateway借用，不调用其dispose。

EOF/error/stop共用同Promise；先装shutdown、同步停准入并调用原adapter.dispose标active取消，再settle outbound，最后await捕获handler/写等待/adapter清理。正常stop允许已排写真实callback完成；坏输出同步fail再拒绝全部写，避免handler先递归补error。callback/error/close都结算等待，callback后迟到Node error由不捕获transport的诊断监听观察至close。B新P2指出normal stop在途后新增cause被旧Promise吞掉，已改有界保留首个shutdownCause且重复stop(cause)仍拒绝当前writes，最后聚合原cause；不是新增业务registry。原abort不响应或write既不callback也不error/close仍可能持续等待，不承诺有界排空；unknown不盲close规则沿原adapter。

首轮9项4过5失败exit1(chunk857b46)，strict0(chunk431876)；失败含正常stop过早cancel已写response、EOF fixture顺序与broken pipe迟到error。修后9项8过1失败且仍有迟到error(exit1 chunkfbdb39)，继续保留。修EOF fixture为deny不冒充abort完成、先同步dispose与迟到error观察后受影响2/2 exit0(chunk483aea)。扩展首13/13 exit0(chunkabdc70)；同轮strict因fixture多余dispose属性exit2(chunkf968dc)，以结构化spread保留root计数后strict0(chunk219714)。其后新增/修改仅受影响检查：bounded写数量和nested params2/2(chunk9ca633)；坏审批与stop在途input/output错误2/2(chunka200a7)；最终write callback/close、停机错误及持真实response callback的normal stop4/4(chunk863679)，均exit0。最终strict session57792已收exit0(chunk687f6e)。当前16个不同case按以上分批验证，不称最终全16重跑；未重跑之前各批green。

专项覆盖分片/多帧/null、parse/envelope/method/params、通知0与一次response、长prompt可读cancel并等原finally、审批响应/abort/迟答/error、重复在途ID零二次submit、EOF活跃/prepare、frame/pending/写bytes/count上限、真实write callback屏障、broken pipe/close拒绝且无递归响应、normal stop持callback、新cause保留、双连接及root dispose0。全部exec已退出，无额外raw日志。两新文件no-index whitespace无诊断(chunked6240/0d8a5b，exit1仅新增差异)。D已有限源码复签审批ID/失效无剩余局部阻断；B最后P2修后复签与D最终动态出口补记待回交。以上是受控Gateway fixture的本地双向stream，未运行官方ACP client、CLI子进程、真实provider或全资源receipt验收。

### 16.1 最终有限回交

B.md末节已落最终P2修后有限复签：在途流错误不丢失、同步停止坏输出准入、callback真实结算及handler/write/stop等待无剩余B局部阻断；D.md末节已落实读本表与最终动态/strict出口，审批ID关联、unknown/duplicate/late拒、abort callback实际结算及EOF先失效再settle无剩余D局部阻断。两者均只读复签，不冒独立动态运行；16 distinct分批、失败历史与外部缺证保持。前段待复签是本最终出口前历史。E表no-index whitespace无诊断(chunk93599b，exit1仅新增差异)。本批已交协调限定收取，CLI/bin下一接线仍须另锁；不响应abort或不结算write的有限返回未认证，借用root从未释放。

## 17. 06:00 独立 ACP CLI 接线

README06:00锁两新文件`src/cli/pilotdeck-acp.ts`、`tests/cli/E-phase4-acp-cli.spec.ts`。经准确缺口回交后，协调另锁原`AcpStdioTransport.ts`最小readonly completed接口及原stdio专项仅新增成功/失败两分支，不重跑旧green。CLI没有自行监听EOF/error判断完成；completed是原deferred Promise，另挂handled catch但公开原拒绝，只有原shutdown所有等待结束才以同结果/同错误对象settle。stop共享Promise与原owner不变。

CLI静态只node与type imports，作为库import不启动、不改console/监听信号/取得root。直接执行分支先将Console stdout/stderr都指stderr，之后才动态import宿主，保持至清理结束；stdout只有transport writer。启动参数仅可省略或`--project-root directory`，realpath+directory校验后固定host root；createLocalGateway整体root以interactive取得，fallbackProjectRoot固定同根；adapter借gateway，prepare闭包最后覆盖projectKey为该根，client cwd仍经原validateSessionPreparation的registered-project/realpath/inside校验。默认CLI要求原有效配置与项目注册，本批不绕过注册、不新增注册store或自动扩大根。

信号仅记本次interrupted并调用同transport.stop，boot期间signal等已启动root获取完成，transport建立后同栈stop且handler执行前stopped复查。主流程唯一await completed，finally先await stop、再exact一次await捕获root.dispose，接线getter抛错仍释放已取得root；同一stop错误不重复入聚合，独立root错误保原对象。没有process.exit截断，失败设置exitCode1，信号完成清理后同样非零退出。createLocalGateway未返回root时沿原owner自身失败回滚；其内部disposeStep吞错限制仍在，不声称root返回等于全资源receipt。不响应abort/callback/write的有限退出未认证。

动态证据分开：新增completed专项1个case含success/fail两分支，gate前pending、stop共享及失败同对象通过exit0(chunk55745a)，不是旧16重跑。CLI首7项中import子进程1过，其余6 cancelled(exit1 chunka63a7e)，原因fixture临时路径经realpath从/var转/private/var断言提前失败，等待未传播错误；定向再现chunk4fd526 exit1保留，fixture改canonical路径并传播running错误。首strict fixture EventEmitter返回类型不符exit2(chunk6b914e)，CLI signals改结构方法类型后strict0(chunkddd510)。修后6项4注入通过、2真实因yaml误放project顶层CONFIG_AGENT_MISSING失败(exit1 chunkb88fdc)；改PILOT_HOME/pilotdeck.yaml后真实坏包/SIGTERM通过、new仍未注册失败(exit1 chunkd8e304)，增加诊断断言后准确PROJECT_NOT_FOUND再现exit1(chunk28671f)。随后真实fixture仅在临时PILOT_HOME/projects/acp-fixture/.cwd按原格式登记宿主，未改owner；真实new链1/1 exit0(session52872/chunk4aafea)。

真实默认new链覆盖initialize/new、unsupported image整批拒绝-32602、cwd=/拒绝、stdin EOF自然exit0/null signal；逐行stdout全JSON-RPC且无尾碎片，启动真实bundled-skill迁移日志在stderr且backup实存。临时本地HTTP provider endpoint计数0，环境不带外部provider凭据，不花真实额度。另一真实子进程坏JSON -32700与initialize后SIGTERM退出1/null signal(chunkd8e304中通过那1项)。新增root-acquisition gate信号、接线getter throw清理及真实broken stdout EPIPE自然exit1三项3/3 exit0(session19276/chunk7682d3)；output callback失败专项扩transport/root同时失败两分支1/1 exit0(chunk8ec573)，聚合两错不丢原对象。新增getter推断void导致strict exit2(chunkceaea8)，标never后最终strict session96723已收exit0(chunk50373d)。

当前CLI 10个不同case按首import1、修后注入4、真实SIGTERM1、真实new1、新增3与受影响output1分批通过，重复复验不累加，不称最终full10重跑。fixture验证root exact1/gateway root0/prepare等待与独立错误聚合；真实默认子进程证明启动、协议、拒绝与自然退出，不把fixture计数说成默认全资源释放。所有exec/child已回收；无额外raw日志，不为生成raw重跑green。四本轮文件no-index whitespace均无诊断(chunk12f148/fc4489/07852e/a2598e，exit1仅新增差异)。A原root/binding与B等待链源码有限无新P，最后出口补记待回交。本批不改bin/package/依赖/lock/其他owner，不安装、不提交推送部署、不写shared dist；官方ACP client、真实生成/provider、跨平台与full receipt仍未验。旧goal实查仍phase1 blocked，未伪改complete。

### 17.1 最终有限回交

A.md与B.md末节均已实读本表并接最终strict96723/50373d exit0、全部exec/child回收的原执行证据，完成最终有限复签。A原root/exact binding无剩余具体P阻断；B completed/启动signal/接线失败/stop后root finally及错误去重聚合等待范围无剩余局部阻断，均未代跑。启动gate测试排队initialize的0submit只按该输入，不泛化成完整prompt准入动态覆盖。10 CLI distinct分批与completed独立1case两分支、全部失败史、默认配置及registered project前提不变；官方client/生成provider/full receipt仍未认证。E表空白检查无诊断(chunk1afdd4，exit1仅新增差异)。已交协调限定收取，不擅自开放bin或下一批。

## 18. 06:30 A2A client-only card/query 最小实施合同（文档）

本批仅本表writer，生产/测试写集为空。按README06:30先冻结binding及只读primitive，不开放send/followup/cancel、原Provider/AgentDefinition/工具发布或持久consumer。get_goal实查仍旧phase1 blocked，不改complete、不建替代goal。B既有finite outcome与A原事实writer合同沿用，不重做全阶段设计。

### 18.1 固定标准、方法与现有 fetch 接缝

本次实际重新读取固定SDK commit `29417a5bb4038f804f310ce4fffd267a9375aa90`的`src/client/factory.ts`、`src/client/transports/json_rpc_transport.ts`、`src/client/card-resolver.ts`、`src/constants.ts`及`src/errors/index.ts`，curl均exit0/HTTP成功；不执行上游代码、不下载或安装包。固定spec proto沿§14只读副本。v1 JSONRPC准确方法为`GetTask`、`SendMessage`、`SendStreamingMessage`、`CancelTask`、`SubscribeToTask`、`GetExtendedAgentCard`等PascalCase；本批只实现`GetTask`，不是0.3的`tasks/get`或`message/send`。GetTaskRequest ProtoJSON为`{id:string,historyLength?:number,tenant?:string}`，result直接是Task，非SendMessageResponse的task/message oneof；Task身份是`id`，并非顶层taskId。首query固定`historyLength:0`、不发tenant。

固定AgentInterface字段`url/protocolBinding/protocolVersion/tenant`，binding为`JSONRPC`，版本值`1.0`；HTTP标头`A2A-Version:1.0`，JSONRPC POST Content-Type/Accept为`application/json`。card默认规范位置`/.well-known/agent-card.json`，但本primitive要求宿主显式给完整cardUrl，不由card或模型改发现位置。固定SDK Factory会从card选择interface，默认还能REST fallback/tenant decorator，不直接复用其选择语义；本地首profile只核card中与宿主endpoint完全匹配的v1 JSONRPC interface，不重选endpoint/transport/tenant。

仓内已有`src/adapters/channel/protocol/ImAttachmentStore.ts:10/:40`使用`fetchImpl?:typeof fetch`/`options.fetchImpl ?? fetch`；`src/model/streaming/streamModel.ts:37`定义`ModelTransport=typeof fetch`。新adapter沿同注入形式复用Node22 global fetch原语，不借model transport引入provider统计/重试，也不拿attachment downloader处理A2A JSON。调用明确`redirect:'manual'`与`credentials:'omit'`；3xx为不可用/unknown且不读Location发第二请求，原生fetch无自动应用重试。宿主注入fetch必须保持one-shot、遵守signal；不响应取消的自定义实现不能认证有限返回。

### 18.2 候选唯一类型与构造/方法签名

拟由E唯一新增`src/adapters/a2a/A2AClientAdapter.ts`，以下内部跨adapter类型同文件导出；现阶段不另建A2ATaskContract目录/registry或对外SDK导出。A/D只引用同一类型，不各造scope/标准字段。本批对齐A的sessionId命名，不用sessionKey别名。

```ts
type LocalIdentity = Readonly<{
  projectKey: string; sessionId: string; turnId: string; operationId: string;
}>;
type FrozenBinding = Readonly<{
  bindingId: string; generation: number;
  projectKey: string; sessionId: string;
  endpoint: string; cardUrl: string;
  protocolVersion: "1.0"; protocolBinding: "JSONRPC";
}>;
type CallScope = Readonly<{
  call: LocalIdentity; operations: readonly ("card" | "query")[];
}>;
type Credentials = Readonly<{ kind: "anonymous" } | {
  kind: "headers"; headers: Readonly<Record<string, string>>;
}>;
type TaskState = "TASK_STATE_SUBMITTED" | "TASK_STATE_WORKING"
  | "TASK_STATE_COMPLETED" | "TASK_STATE_FAILED" | "TASK_STATE_CANCELED"
  | "TASK_STATE_INPUT_REQUIRED" | "TASK_STATE_REJECTED" | "TASK_STATE_AUTH_REQUIRED";
type TaskConfirmation = Readonly<{
  remote: Readonly<{ taskId: string; contextId?: string }>;
  state: TaskState; source: "task_query"; observedAt: string;
}>;
type RemoteTarget = Readonly<{
  originSend: LocalIdentity; binding: FrozenBinding;
  remote: Readonly<{ taskId: string; contextId?: string }>;
}>;
type CallInput = Readonly<{
  call: LocalIdentity; operationDeadline: string; signal?: AbortSignal;
}>;
type CallFailure = Readonly<{
  reason: "scope_mismatch" | "binding_mismatch" | "task_unknown"
    | "unavailable" | "auth_required" | "deadline" | "aborted"
    | "transport" | "http" | "protocol" | "capacity";
  cause?: unknown; httpStatus?: number; rpcCode?: number;
}>;
type LocalRelease = Readonly<{ kind: "released" } | { kind: "unknown"; cause: unknown }>;
type CardSnapshot = Readonly<{
  binding: FrozenBinding;
  card: Readonly<Record<string, unknown>>; // Untrusted, copied ProtoJSON metadata.
}>;
type TaskSnapshot = Readonly<{
  id: string; contextId?: string; state: TaskState;
  task: Readonly<Record<string, unknown>>; // One bounded copy, no history accumulation.
}>;
type CardOutcome = Readonly<{
  call: LocalIdentity; binding: FrozenBinding; localRelease: LocalRelease;
  result: { kind: "available"; snapshot: CardSnapshot }
    | { kind: "unavailable"; failure: CallFailure };
}>;
type QueryOutcome = Readonly<{
  call: LocalIdentity;
  observation: Readonly<{
    target: RemoteTarget;
    current: { kind: "known"; state: TaskState } | { kind: "unknown"; failure: CallFailure };
    lastConfirmation?: TaskConfirmation;
  }>;
  result: { kind: "terminal"; snapshot: TaskSnapshot }
    | { kind: "nonterminal"; snapshot: TaskSnapshot }
    | { kind: "unknown"; failure: CallFailure };
  localRelease: LocalRelease;
}>;
class A2AClientAdapter {
  constructor(options: {
    binding: FrozenBinding; scope: CallScope; credentials: Credentials;
    fetchImpl?: typeof fetch;
  });
  readCard(input: CallInput): Promise<CardOutcome>;
  query(input: CallInput & {
    target: RemoteTarget; previousConfirmation?: TaskConfirmation;
  }): Promise<QueryOutcome>;
  dispose(): Promise<void>;
}
```

constructor无IO，校验后深复制/冻结binding、scope和credential headers；generation非负safe integer，身份非空。endpoint/cardUrl为host显式HTTP(S)绝对URL、无user/pass或fragment，同origin；生产HTTPS，受控loopback测试可HTTP。精确固定规范化URL（包括路径和query），card不能更改。credentials不进入公开binding/outcome/日志；headers形态只是宿主供给的请求凭据，不代表远端已grant，协议Content-Type/Accept/A2A-Version由adapter最终设定。匿名是宿主显式选择；远端要求凭据而未供时不可用，不从card security scheme/metadata/消息或AUTH_REQUIRED文本抽凭据。首profile不接tenant，card匹配interface有非空tenant即拒绝该profile，不从空tenant造多租户授权。

scope.call四字段必须与方法call逐项exact；binding与call及originSend的project/session必须一致，但originSend的turn/operation保历史原值，可以不同于本次query call。目标binding的全部字段exact匹配当前绑定，未知/缺taskId或旧generation零HTTP，不通过send探测。后续显式query由原宿主从validated事实重建target并为新call构造新实例；不能把模型提供的结构直接当宿主事实。首primitive不声称已验证持久出处，前提由host组合owner承担，fixture显式供给已知task；不新增签名token/授权registry。

previousConfirmation若有须与target task/context精确相符，来自原宿主持久事实；当前unknown只保其拷贝，不能擦掉/升级它。当前有效query独立返回source=task_query及本地observedAt；不以观察时间当远端全序。Task响应id必须等target.taskId，target已有contextId时必须等响应contextId；缺失/冲突返回protocol unknown，不猜新task或迁移binding。TASK_STATE_UNSPECIFIED、未识别枚举、缺status均unknown无新confirmation；COMPLETED/FAILED/CANCELED/REJECTED为terminal，其余四态nonterminal，INPUT_REQUIRED/AUTH_REQUIRED立即有限返回等待，不生成成功report。401/403是auth_required的本地失败，无task state确认；不能伪造标准TASK_STATE_AUTH_REQUIRED。仅Task真实状态才可确认该枚举。

D接受本shape并限定：冻结副本不提供跨实例撤权、持久事实新鲜度或重复调用去重；旧实例仍由原host owner停止调用/dispose，freeze不会自动取消已发请求。operation scope只是宿主批准该具体本地调用访问固定endpoint的card/query，不是远端grant、principal或tenant。A已对齐完整binding/原身份及后续原事实接缝；其表writer建议仍含历史A2ATaskContract候选，首primitive以本§18.4两新文件为准，类型同adapter导出，不提前新建共享类型文件。

### 18.3 One-shot wire、有限释放及原owner边界

readCard只向固定cardUrl GET一次；验证固定proto必需基础字段及supportedInterfaces，至少一条exact endpoint+JSONRPC+1.0且无tenant，所需未知extension明确不可用；不根据card开push/stream、跑skills/URL或刷新凭据。query独立向固定endpoint POST一次`{jsonrpc:'2.0',id:原本次随机string,method:'GetTask',params:{id:target.remote.taskId,historyLength:0}}`。严格验证非batch、jsonrpc2、response ID精确、result/error互斥；RPC error单独保code，method-not-found为unavailable，不fallback/重试。card成功不证明query必定可用，GetTask真实响应才提供本次query事实。

每call必须提供原绝对ISO operationDeadline，已过期/非法或signal已abort在HTTP前返回；以当前剩余时间驱动同一AbortController，时钟不刷新deadline、不延长原最早限额。timer覆盖fetch header及整个body读取；绑定signal至实际fetch/read，超时/取消await原body读取拒绝并在finally取消未耗尽reader、释放lock、清timer/listener，再返回。不能只Promise.race后遗弃IO。HTTP body按reader逐chunk累计先检查上限，默认单响应1MiB、每实例最多8个in-flight（超限零fetch），无Content-Length也受限；不使用先response.json后检查的无界路径。HTTP非2xx、redirect或中途坏JSON都实际取消body；本地释放失败保独立localRelease.unknown及原cause，不覆盖已确认remote状态。对原生fetch的localhost挂header/body反例证实可取消；自定义fetch不响应则保持等待/不认证有限能力，不造drained。

dispose同步stop admission并捕获本实例controllers/tasks，abort本地请求后allSettled等待实际任务/reader清理，缓存同Promise；没有远端CancelTask，不close共享宿主root。只保存有界本次pending IO，无task history/cache/poller/retry/ledger。完成返回后不保留task快照。primitive不写observationAppend/receipt、不调用model/stats.observe、不填远端usage；Task原始内容仅不可变快照，不提前转换成功Canonical/report，内容mapper需后续锁定消费合同。

A现有`dialog.projects.resolveProjectKey`是本地注册解析入口；`ProjectRuntimeRegistry.resolve`只做runtime解析不能独立授权。`validateSessionPreparation`有空历史前提，不能拿来做已运行task恢复query的授权。未来host-only createLocalGateway选项可承接固定binding，但首primitive不改其选项/YAML/schema；A先锁原operation关联/版本事件及原commit确认后再接。B SubagentReport必填usage且旧OneShot自动completed的缺口沿既有finite outcome提案，当前不跨写Provider/Loop。无持久consumer/终态去重确认前，不对SDK/AgentDefinition发布remote provider。

### 18.4 拟写集和最小新验证

请协调下一小批锁E唯一两新文件：`src/adapters/a2a/A2AClientAdapter.ts`、`tests/adapters/a2a/E-phase4-client-primitives.spec.ts`；类型、one-shot fetch、card/query及本地dispose均同adapter内，不另造transport层。无需改现mapper、createLocalGateway、config、Provider或consumer。若后续确有共享类型需求再拆精确owner，不提前新增目录/平行DTO。

受控localhost HTTP peer仅验证本地wire，不是官方A2A peer，最小门禁：1) 构造零IO、冻结副本、错误version/protocol/URL/scope拒绝；2) card固定路径/标头、合法exact interface，恶意替换endpoint/版本/tenant/required extension拒绝，另origin请求0；3) GetTask准确方法/params/response ID，原call与originSend不串线，known task的terminal四态/nonterminal四态及UNSPECIFIED准确分类；4) 401/403与真实AUTH_REQUIRED分开、缺凭据不从card或文本生成；5) unknown/mismatch task/context/binding或scope零send、零自动retry，RPC错误/坏包/redirect最多一次且redirect目标0；6) 当前unknown保旧confirmation，重复query只返回快照、完成observer/持久append/model请求计数0；7) header/body各持门deadline/abort及响应bytes/并发上限、dispose实际释放并同Promise、失败保原cause/localRelease；8) 两实例/旧binding隔离、凭据不泄漏到结果，输入与嵌套metadata不可变。只跑本新专项与入口递归strict，不重跑旧green。实现/受控peer通过与官方peer、持久恢复、单次终态业务消费、真实远端效果及累计树预算各自独立。

## 19. A2A card/query primitive实施与最终出口

按README实施锁，E仅新增`src/adapters/a2a/A2AClientAdapter.ts`和`tests/adapters/a2a/E-phase4-client-primitives.spec.ts`；类型同adapter导出。未改配置、Provider、consumer、SDK公开入口或既有mapper，未安装依赖或改本批lock/bin，未构建shared dist、提交、推送或部署。用户本轮批准的两个catch helper已现场确认存在，沿用原实现，不重复新增日志后端。

实现固定1.0 ProtoJSON：规范commit `173695755607e884aa9acf8ce4feed90e32727a1`与SDK commit `29417a5bb4038f804f310ce4fffd267a9375aa90`已读取；SDK仅作源码核对，未安装或执行。只向host给定cardUrl GET、endpoint POST一次GetTask，参数`{id,historyLength:0}`，无send、远端cancel、redirect跟随或自动重试。四字段call、八字段binding逐项匹配；冻结副本、固定scope不提供跨实例撤权、持久出处验证或重复消费去重。target及previousConfirmation来自原host同binding持久事实仍是组合前提。

响应先按chunk限制1MiB，再解析JSON并限制嵌套128层；实例最多8个in-flight。原绝对deadline/signal在deferred IO前同步捕获，header/body均使用实际AbortController；原生fetch的持header、持body、caller abort与peer close已覆盖。dispose同步停接新调用、同步abort本实例、共享Promise等待原pending任务及reader取消；不关闭共享root，不声称不响应signal的自定义fetch也可有限结束。

释放修正保留独立localRelease：先取得`reader.cancel()` Promise，再abort并await，最后释放lock/清timer和listener；只有已发生read失败且cancel以Object.is返回同一原因时才不重复记释放失败。独立Error或undefined释放失败均unknown。fetch异常和释放异常文本不复制到公开结果，避免本地凭据进入结果；§18.3原cause文字在本实现收窄为安全失败分类/状态码及独立释放unknown，释放cause是通用Error，不保留原异常对象。D限定保证仅涵盖本地header/异常路径，原始peer JSON可能回显敏感内容，不能声称已过滤远端内容。

### 19.1 实际验证及失败历史

全部命令使用Node22：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm ...`。专项使用`exec tsx --test --test-timeout=20000 tests/adapters/a2a/E-phase4-client-primitives.spec.ts`及受影响test-name-pattern；strict使用`exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/adapters/a2a/E-phase4-client-primitives.spec.ts`。

| 实际轮次 | 结果与证据 | 处理 |
| --- | --- | --- |
| 首9项、首strict | 7过2失败 exit1 `a31c46`；strict exit0 `428165` | deadline/bytes组cancel重复原read错误造成假unknown，保留原失败 |
| 受影响7/8/9 | 3/3 exit0 `e1572a` | 同read错误不重复记释放失败 |
| 新增10/11/12 | 3/3 exit0 `c90e97`；strict exit0 `b9e457` | 实等cancel gate、捕获原deadline/signal、admission至IO过期保持deadline且fetch0 |
| 受影响9 | 1/1 exit0 `1c3551` | hasReadFailure布尔配Object.is，独立undefined拒绝不再混同无read失败 |
| 扩展4及新增13/14 | 2过1失败 exit1 `45337a`；strict exit0 `addcbd` | scope逐字段与native caller abort通过；declared oversize先abort造成cancel假unknown，保留失败 |
| 最终受影响7/8/9/10/14 | 5/5 exit0 `c0c818` | cancel-before-abort修正后本地释放与有界响应专项通过 |
| 最终当前入口递归strict | exit0 `c3645b` | 最终adapter及专项源码类型检查通过 |

共14个distinct专项分批验证；没有把各轮累加冒称新用例，也没有最终全14重跑。测试使用受控localhost HTTP peer与局部fetch fixture，覆盖八标准状态、HTTP auth区别、坏包/RPC/identity/context、旧confirmation、固定URL与redirect目标0、四字段call/八字段binding各不符零网络、不可变快照、并发/bytes/deep限额、释放失败及双实例隔离。源码没有model/stats/receipt/持久append接线；不把静态无接线冒称真实业务consumer验收。全部命令已退出，无待回收测试进程。

### 19.2 限定复签与交付边界

A最终实读同步captured及新增断言，按`c90e97`与`b9e457`关闭其P2，identity/target/快照范围无剩余具体阻断；四字段/八字段与native abort最终出口另已回交。B最终实读hasReadFailure/Object.is及cancel-before-abort顺序，两个P2关闭，原pending/task/dispose等待方向无剩余局部阻断；Error/undefined独立释放失败仍unknown。D此前限定scope/credential/card无局部阻断，最终两轮失败/修正及`c0c818`/`c3645b`已回交，维持本地凭据保证边界，不代签原始peer JSON净化。

本批完成的是显式host构造的client-only card/query primitive及本地wire/释放验证。官方A2A peer互通、真实provider、host持久恢复接入、单次终态业务消费、SDK发布、生产授权/撤权及全P0-27验收仍开放。旧goal工具状态不以本小批通过改成阶段完成。

最终已收到并实读A/B/D末节：三方均已登记`c0c818` 5/5和`c3645b` strict0，分别在identity/target、IO等待、scope/credential/card有限范围无剩余具体阻断；A/B所报P2均关闭。其表读取早于本§19落盘，按直接工具结果回交记载，不冒称先前已读最终E表。两新文件及E表的no-index空白检查均无诊断（exit1只因新增文件有差异）；未为留raw日志重跑green。

## 20. 07:00原query事实持久类型与来源只读复签

按协调本批要求，E仅只读复签A三文件：`src/session/events/A2AObservation.ts`全文、`src/session/transcript/TranscriptEntry.ts`本批A2A差异、`tests/session/A-phase4-a2a-facts.spec.ts`七专项断言；另核既有`CommitReceipt.ts`的commitTranscript/confirmTranscriptCommitEntries与`ProjectSessionStorage.ts`的readAgentProjectSessionPersistence原backend.load/validateSessionHistory链。本批E无生产/测试写，不运行或代poll动态/strict；本文仅留复签证据。

真实签名为`admitA2ACall(writer, A2AQueryAdmission): Promise<A2AConfirmedFact>`、`appendA2AObservation(writer, A2AObservationInput): Promise<A2AConfirmedFact>`、`readA2ATarget(entries, {binding, admission, observation}): A2AQueryFacts`。前者input只含真实call/RemoteTarget及GetTask `{id,historyLength:0}`请求；观察准确type-only消费E的`QueryOutcome['observation']`，没有send/followup/cancel占位DTO。TranscriptEntry仅追加schemaVersion1/action query的admitted和observed事件及联合类型，本批不改既有格式/存储owner。

实际admission逐项核call/target身份、完整八字段binding、固定URL、request.params.id等target.taskId及historyLength严格0。append先借原writer.queryCommitEntries读原admission，entryAt通过稳定operation/ref精确定位，再重建原input/单条expectedEntries并调用confirmTranscriptCommitEntries完整核对；不盲信caller给的ref。观察call与原ref四字段相等，观察target与原admission完整相等。known必须有同state/source task_query确认；原target有context则响应确认必须一致，原target无context时可保存真实响应新context，与E adapter一致。unknown可保同task/context旧确认，current仍unknown；不以observedAt形成远端全序。当前真实adapter失败不含cause，A的严格JSON快照拒非JSON cause是持久支持子集，无需改adapter。

冷读仅按明确admission/observation refs验证operation、receipt、entry、sequence、完整runtimeCommit input及准确单条事件，不按latest/task猜测；两事实call/target及请求binding必须相符。返回`provenance:'host_query_fact'`、call/target/observation的不可变副本。该出处仅证明原host给定目标已在本项目query事实中保存，**不证明target.originSend曾在本地发送、曾获授权或有send receipt，也不能产生send准入凭证**。原query call的turn/operation与历史originSend分开保留。

七专项覆盖原native保存/关闭后fresh reader两task精确恢复且文件不变、同call同事实幂等与冲突拒绝、伪ref/call/target阻止追加、unknown保旧确认、缺/重复/坏完整commit与跨binding拒绝、append ack丢失经原完整commit恢复不重复append、持门/void/缺reader不返回事实确认。测试未调用模型/网络或业务consumer；动态/strict仍待A原执行者实际出口，不因已读断言预记通过。**E所签query类型与来源范围无具体代码阻断**；完整持久验证结果、官方peer、host配置接线、send及业务终态消费分开，不将本复签升级为P0-27整体验收。

### 20.1 最终原出口补记

A原执行者已交全部实际退出并落A.md末节：首七项7/7 exit0（session7951/chunk`2eb3ff`）；首strict exit2（session47482/chunk`c463a4`），为动态模板entry.type不能收窄TS联合及测试spread类实例丢必需writer methods。已实读最终增量：entryAt增加明确admitted/observed联合guard，fixture显式列原必需methods，生产行为及公开签名不变。新增第八项核known可保存实际响应新context但原host target不被改写；与受影响missing-ack项合计2/2 exit0（session78495/chunk`10454c`）。最终递归strict exit0（session49909/chunk`6ef7e6`）。八个distinct专项分批，不称最终全八重跑，首strict失败保留；E不代跑或代poll，依据A原工具出口接收。

E最终有限复签完成：真实query类型、GetTask请求与观察来源、原admission/ref完整对应及host_query_fact恢复出处范围无剩余具体阻断。恢复仍不构成本地originSend执行或send授权证明。全部A执行session已由原执行者收取，E表空白检查无诊断；本批E仅文档，无adapter/Provider等生产修改。

## 21. 07:30首次SendMessage精确合同（仅文档，待实施锁）

已实读README07:30及固定规范`173695755607e884aa9acf8ce4feed90e32727a1`的SendMessageRequest/Response、Message/Part、SendMessageConfiguration与SDK`29417a5bb4038f804f310ce4fffd267a9375aa90`的ProtoJSON codec。JSONRPC方法固定`SendMessage`，params直接为下列FirstSendRequest；result必须恰好一个`{task: Task}`或`{message: Message}`，不是GetTask直Task，也不是SDK内部payload.$case。无0.3回退。首profile只发新text消息，明确拒taskId/contextId/referenceTaskIds/tenant/extensions/metadata/push/stream等额外输入，非续接；有真实messageId，不从内容生成授权。

### 21.1 E同adapter导出与唯一公开入口

以下均拟在原`src/adapters/a2a/A2AClientAdapter.ts`唯一导出。LocalIdentity/FrozenBinding/TaskState/TaskSnapshot/CallFailure/LocalRelease沿既有真实类型；A2AFactRef/A2AConfirmedFact从A原A2AObservation type-only消费。CallScope.operations唯一扩为`readonly ('card'|'query'|'send')[]`，host必须显式授予本次四字段call的send；card/query scope、card内容及cold receipt不能扩大该权。

```ts
type FirstSendRequest = Readonly<{
  message: Readonly<{
    messageId: string;
    role: 'ROLE_USER';
    parts: readonly Readonly<{text: string}>[];
  }>;
  configuration: Readonly<{
    acceptedOutputModes: readonly ['text/plain'];
    historyLength: 0;
    returnImmediately: true;
  }>;
}>;
type FirstSendObservation = Readonly<{
  originSend: LocalIdentity;
  binding: FrozenBinding;
  requestMessageId: string;
  current:
    | Readonly<{kind: 'task'; remote: Readonly<{taskId: string; contextId?: string}>;
        state: TaskState; source: 'send_response'; observedAt: string}>
    | Readonly<{kind: 'message'; remote: Readonly<{messageId: string; contextId: string}>;
        source: 'send_response'; observedAt: string}>
    | Readonly<{kind: 'unknown'; failure: CallFailure}>;
}>;
type FirstSendOutcome = Readonly<{
  call: LocalIdentity;
  dispatch: 'not_sent' | 'attempted';
  observation: FirstSendObservation;
  result:
    | Readonly<{kind: 'terminal' | 'nonterminal'; snapshot: TaskSnapshot}>
    | Readonly<{kind: 'message'; snapshot: Readonly<{messageId: string;
        contextId: string; message: Readonly<Record<string, unknown>>}>}>
    | Readonly<{kind: 'unknown'; failure: CallFailure}>;
  localRelease: LocalRelease;
  observationPersistence:
    | Readonly<{kind: 'confirmed'; receipt: CommitReceipt; fact: A2AFactRef}>
    | Readonly<{kind: 'unknown'; reason: 'append_unconfirmed'}>;
}>;
// Added host-only method; no public bare sendOnce or receipt-to-live constructor.
prepareFirstSend(input: CallInput & Readonly<{
  writer: AgentTranscriptWriter; request: FirstSendRequest;
}>): Promise<Readonly<{
  admission: A2AConfirmedFact;
  execute: () => Promise<FirstSendOutcome>;
}>>;
```

request.messageId必须非空，parts非空且仅text，整体请求JSON编码前/后均有限校验，首上限1MiB UTF8；复制冻结call/request/binding，原deadline字符串和signal引用在prepare首次await前捕获，不clone AbortSignal。configuration固定returnImmediately=true与historyLength0使一次调用可直接返回远端已报告的状态，不等待整个业务完成。请求JSONRPC随机id只用于本次response exact核对，不作远端幂等键，不将messageId当exactly-once证明。

Task结果须真实id、可选有效context、status八态；COMPLETED/FAILED/CANCELED/REJECTED为terminal，其余四态nonterminal，INPUT_REQUIRED/AUTH_REQUIRED不推成功或终结。UNSPECIFIED/缺状态/未知枚举/坏envelope/双payload均unknown，不猜taskId。direct Message须ROLE_AGENT、真实messageId和非空contextId且无taskId，保有界不可变原快照，text/url支持沿既有mapA2AMessage核，URI只引用不读取；不把message结果变Task或成功SubagentReport。原始peer JSON仍不可信，不能宣称已过滤远端回显。HTTP401/403仍本地auth_required失败，不造Task AUTH_REQUIRED。

首次send没有旧lastConfirmation；source准确为send_response。后续已知Task可由host另建本次query call并走既有显式query；既有TaskConfirmation.source仅task_query，不能把send_response改标成task_query来塞入previousConfirmation。首send批不扩query旧确认类型、不自动query或重发。

### 21.2 与A最终对齐的原native资格与保存签名

A最终接受下列签名，早期createLiveA2ASend/LiveSendOutcome/Creation及method wrapper候选均不采用：

```ts
type A2ASendAdmission = Readonly<{
  call: LocalIdentity;
  originSend: LocalIdentity; // Must deepEqual call for this first send.
  binding: FrozenBinding;
  request: FirstSendRequest; // Direct wire params; action send fixes SendMessage.
}>;
prepareLiveA2ASend<Live>(writer: AgentTranscriptWriter,
  input: A2ASendAdmission,
  createLive: (admission: A2AConfirmedFact) => Live
): Promise<Readonly<{admission: A2AConfirmedFact; live: Live}>>;
appendA2ASendObservation(writer: AgentTranscriptWriter, input: Readonly<{
  admission: A2AFactRef; call: LocalIdentity;
  observation: FirstSendOutcome['observation'];
}>): Promise<A2AConfirmedFact>;
```

A唯一修改原`src/session/events/A2AObservation.ts`和`src/session/transcript/TranscriptEntry.ts`，另增首次send事实专项（候选`tests/session/A-phase4-a2a-send-facts.spec.ts`）。schemaVersion1的同admitted/observed类型追加action send/send字段判别联合，原action query/query字段及语义保持。稳定operation key不加入action，防同call query转send绕过冲突。append须完整核原send admission ref/commit、四字段call、originSend===call、完整binding与requestMessageId；send响应task/message/unknown不能被保存成query来源。A另给纯readA2ASendFacts按明确两个refs/binding返回事实，无live/发送资格，不以cold reader创建writer。

资格只由原commitTranscript本次save callback实际成功recordSessionEvent的唯一creator取得：本creator局部fresh标记与完整entries确认、保存后原queryCommitEntries完整确认必须同时成立，然后才invoke createLive。不能以prior.length===0或receipt.confirmation单独判fresh；并发creator共享原commit pending ledger，只有执行save的那个creator可mint。prior已存、pending复用、cold、新writer读已有记录、ack未知均不invoke createLive并reject，HTTP0；createLive抛错也不能再次创建。所有引用由原host分享唯一live对象，不能凭可复制receipt/ref兑换资格。唯一原live writer与session ownership沿原宿主owner前提；不防故意以不合规另开writer破坏原owner。无第二Map/WeakMap/registry/ledger，不修改原CommitReceipt实现。

E在prepareFirstSend内部调用A prepareLiveA2ASend，createLive仅创建普通非async execute函数；第一次execute在任何await或perform前同步缓存同一Promise，再启动private sendOnce及A观察append。重复调用、同步重入、失败与unknown均返回该原Promise，不重置。execute无参数，不能换payload/deadline/signal/binding。原HTTP入口不公开，cold receipt无入口可重建它。E runtime导A helper，A仅type-only导E请求/观察，无runtime双向import环。

完整admitted确认后到HTTP前，private sendOnce重新检查原scope.send/四字段call、固定binding、closed、原signal、原绝对deadline及并发上限；失效返回dispatch not_sent的unknown，仍记录准确观察，绝不发送。dispatch attempted从实际调用fetch前置位，fetch抛错/断答也只能保attempted unknown，不能猜未产生远端效果。复用现有一次请求/固定header/manual redirect/omit credentials/1MiB响应/8inflight/depth128及真实reader释放，不刷新期限、不自动重试。dispose继续只终止本地IO，不发CancelTask；准备持久化与结果append借原writer，host应让原writer存活到prepare/execute结束，adapter不关闭writer/root，不把其IO清理称持久保存或全资源receipt。

private sendOnce结果与观察append分别结算。E只调用一次appendA2ASendObservation，确认得fact/receipt则observationPersistence confirmed；追加失败/ack未知则unknown append_unconfirmed，仍返回原已知remote result/observation与localRelease，不覆盖它们、不再次perform。admission准备失败reject不返回live、不发HTTP；执行后持久未知不能通过重新prepare重发。首次prepare未执行后cold无法证明是否发送，仍永不重建资格。remote确认、原admission/观察保存确认、本地释放与业务消费分别表达，无业务消费ack、usage或Loop/Report改动。

### 21.3 下一最小写集与验证锁建议

E唯一候选：修改原`src/adapters/a2a/A2AClientAdapter.ts`，新增`tests/adapters/a2a/E-phase4-first-send.spec.ts`，不改已收card/query专项、不新建transport。A唯一候选为上节两原文件及独立send事实专项；以此精确合同交协调锁实施，本轮只本文，无生产/测试修改、动态或strict。D已限定确认新增scope方向无冲突，要求fresh本次归属、captured输入、HTTP前exact门禁和同execute Promise不重置；不另造authorize Port。

下一gate仅原native准入→受控localhost单send→原观察保存及fresh冷读：并发prepare同call最多一份live、同execute并发/同步重入只有一次SendMessage；admission持门/void/ack未知HTTP0；已有/cold refs无live，createLive失败不可重建；scope无send、准入后dispose/abort/期限过期零HTTP且不允许更改原输入延长。效果后响应丢失保原身份attempted unknown无重发，append ack未知保真实send结果与独立持久unknown无重发。task八态/direct message/坏oneof/HTTP auth准确分类，INPUT/AUTH不误终结，direct不造task；冷读两task/两消息不串线及文件无恢复写。只跑新专项与入口递归strict，保原失败，不跑无关green。受控peer非官方互通，无真实provider、followup、远端cancel、SDK/AgentDefinition发布、consumer或生产部署。get_goal本轮实查仍原phase1 blocked，未改状态或冒称阶段完成。

已实读A/D最终07:30表并收齐最终generic factory版本。A专属新测试精确采用其表`tests/session/A-phase4-a2a-first-send.spec.ts`，替代上节早期候选文件名；E新测试固定`tests/adapters/a2a/E-phase4-first-send.spec.ts`。A冷读准确签名为`readA2ASendFacts(entries, {binding, admission, observation}): Readonly<{provenance:'local_send_observation'; admitted:A2ASendAdmission; observation:FirstSendOutcome['observation']}>`，无live；此provenance只描述本地准入与已保存观察，不把not_sent/unknown观察称远端执行成功。A/D对上述最终接口、fresh本次归属与scope边界已精确对齐，无额外authorize Port/registry；本轮仅合同可交锁，未签成实现或动态通过。

## 22. 首次SendMessage实施与最终限定出口

按README正式实施锁，本批E仅修改原`src/adapters/a2a/A2AClientAdapter.ts`、新增`tests/adapters/a2a/E-phase4-first-send.spec.ts`及本文。A独占原Observation/TranscriptEntry及其新专项，E未跨写。无配置/Provider/Loop/Report/SDK公开接口、CommitReceipt、依赖/lock/bin改动，无新ledger/map/transport，无安装、shared dist、提交、推送或部署。§21是冻结合同历史，本节为真实实施结果。

真实导出FirstSendRequest/FirstSendObservation/FirstSendOutcome与prepareFirstSend按§21，无重复wrapper。prepare在首await前复制冻结call/request，捕获原deadline/signal/writer；固定binding来自constructor副本，scope显式send。A原factory仅本creator save成功且完整commit/原读回确认才返回唯一execute。execute普通函数以`execution ??= Promise.resolve().then(...)`在效果前同步缓存含private sendOnce与一次观察append的同Promise，成功/失败/unknown均不重置。private sendOnce复查原scope/closed/期限/取消/容量，原request登记controller后perform再次检查取消，attempted紧贴实际fetch前设置；not_sent与attempted均不证明远端效果。固定v1 SendMessage，无自动query/retry/followup/CancelTask。

Task八态/terminal/nonterminal、direct message和unknown准确分开，send_response与既有task_query来源不混。direct要求真实agent message/context且无taskId，text/url校验沿既有mapper，URI不读取；不造task或completed report。观察保存确认、本地release、remote结果与业务消费独立；append抛错经现有catch helper记安全诊断，返回append_unconfirmed但保原result/observation/call/dispatch，不再发送。原IO安全异常分类及raw peer JSON不保证过滤的边界保持。

dispose只停新操作并释放捕获的本地IO，**不等待prepare的native准入或execute后半段观察保存**；host须保持原writer到prepare/execute实际结束。execute的共享Promise才是含append的等待屏障，本轮不把IO dispose称writer或业务全排空。新增第9项持实际观察save gate直接验证该边界。

### 22.1 E实际定向结果与原失败

命令均沿Node22并清继承NODE_OPTIONS；动态入口`pnpm exec tsx --test --test-timeout=20000 tests/adapters/a2a/E-phase4-first-send.spec.ts`，增量及回归带准确test-name-pattern；递归strict沿§19同flags但入口为本新专项。

| 轮次 | 原工具实际出口 | 范围 |
| --- | --- | --- |
| 首新8项 | session65665/chunk`f388f8`，8/8 exit0 | 原native fresh准入→受控localhost一次SendMessage→原观察保存/关闭后fresh冷读；并发唯一live/同Promise、八态/direct/坏包、admit ack未知、captured输入/原signal、过期/closed/无scope、发后断答/observed ack未知不重发、同步fetch重入及active body dispose |
| 首strict | session53821/chunk`ad28ad`，exit2 | Task.status经task别名失TS收窄；保留失败 |
| 修后strict | session74499/chunk`0a84cf`，exit0 | 直接从已校payload.task.status取state再赋task别名，无行为放宽，无重跑首8green |
| 最小旧GetTask wire | chunk`cb73a3`，1/1 exit0 | 原八态wire/身份/不可变专项一项，非全旧primitive重跑 |
| 新第9项 | session51063/chunk`fae3b8`，1/1 exit0 | 真实观察save持门，execute严格同Promise且pending，dispose已结束仍pending，释放gate后持久confirmed |
| 最终入口递归strict | session32137/chunk`2994d2`，exit0 | 当前adapter及新9项最终类型检查 |

E九个distinct新专项分批8+1，不称最终全九重跑、不累计重复分支为新case。效果后断答只证明peer收到了该受控请求再断连接，非真实provider效果；attempted一般只说明进入fetch。首8测试全部使用原A factory/native writer，非fixture receipt冒资格。无为raw日志再跑green，全部执行session已收实际退出。

### 22.2 A原门禁及有限互签

已实读A最终生产factory/append/read、独立send事件分支、新7项全文及最终第7增量、A末节实际出口。factory本次局部fresh只在原save空recovery且record成功后设，原完整commit与保存后read确认后才createLive；并发非creator、prior/cold/新writer读已有条目、ack未知/creator throw均不可重建。稳定operation不含action，query原事实不能换send绕过冲突。append/read严格核完整原ref/commit与call/origin/binding/messageId/source，cold无live，恢复无写。E类型/来源/原资格接缝有限范围无剩余具体阻断。

A原执行结果按直接回交接收并实读其表：首新7/7 exit0 session93406/chunk`fadca5`；首strict2 session87275/chunk`85fb78`（E别名收窄及A readonly fixture）保留。A独自以mutablePart fixture修类型并补第7真实save后第2次queryCommitEntries抛错，creator0、恢复reader仍not fresh；仅受影响1/1 exit0 session15489/chunk`5aedbd`。最终两A入口strict0 session57254/chunk`0effa8`，action联合影响的旧query事实8/8 exit0 session24356/chunk`6a57a4`。E不代跑/代poll，不把分批称最终全量。

A已实读E最终prepare/execute/sendOnce/原IO及首8专项，身份/来源/唯一执行范围无剩余具体阻断；D已实读并限定scope/credential/captured/HTTP前门禁无具体阻断；B已实读普通execute及原pending/reader/dispose方向，无新增self-await/本地取消释放阻断，明确dispose非append排空。三方表均保首strict失败及E原8/8/修后strict/最小query回归出口。新增第9项及最终strict已另交B补记，不借新增断言扩大未修改生产的签责。

本批仅完成原native准入/事实保存与受控localhost首次send本地attempt链。官方A2A peer、真实provider、宿主配置/remote provider发布、远端效果exactly-once、followup/cancel、持久业务consumer与单次终态消费、全P0-27仍开放。get_goal仍原phase1 blocked，不以本小批通过改阶段完成。

B已另实际读第9持原writer gate断言并补表，接收`fae3b8` 1/1及最终`2994d2` strict0，总九项分批8+1非full9；仅补边界证据，原有限结论保持。E已实读B末节，三方最终有限签均收齐。两E文件及本文no-index空白检查均无诊断（exit1仅新增差异），所有本批执行已退出。

## 23. 08:00 CancelTask短合同（仅文档）

已实读README08:00及固定规范`173695755607e884aa9acf8ce4feed90e32727a1`的CancelTask RPC/Request：JSONRPC方法`CancelTask`，params严格`{id: target.remote.taskId}`，首profile不收tenant/metadata，成功result直接Task（非SendMessage的task wrapper）。固定SDK `29417a5bb4038f804f310ce4fffd267a9375aa90`的`src/errors/index.ts`、`errors/json_rpc.ts`本轮curl HTTP200，核TASK_NOT_FOUND=-32001、TASK_NOT_CANCELABLE=-32002、UNSUPPORTED_OPERATION=-32004；不安装SDK或调用真实provider。

### 23.1 E唯一类型与入口

拟原`src/adapters/a2a/A2AClientAdapter.ts`同文件导出以下类型；CallScope.operations只追加`'cancel'`。A2ACancelTargetSource/A2AConfirmedFact沿A原Observation type-only消费，无新共享类型文件。旧query TaskConfirmation不扩source。

```ts
type CancelTaskRequest = Readonly<{id: string}>;
type CancelTaskConfirmation = Readonly<{
  remote: Readonly<{taskId: string; contextId?: string}>;
  state: TaskState;
  source: 'send_response' | 'task_query' | 'cancel_response';
  observedAt: string;
}>;
type CancelTaskFailure = Omit<CallFailure, 'reason'> & Readonly<{
  reason: CallFailure['reason'] | 'not_cancelable';
}>;
type CancelTaskObservation = Readonly<{
  target: RemoteTarget;
  current: Readonly<{kind: 'known'; state: TaskState}>
    | Readonly<{kind: 'unknown'; failure: CancelTaskFailure}>;
  lastConfirmation?: CancelTaskConfirmation;
}>;
type CancelTaskOutcome = Readonly<{
  call: LocalIdentity;
  dispatch: 'not_sent' | 'attempted';
  result: Readonly<{kind: 'canceled' | 'terminal' | 'nonterminal'; snapshot: TaskSnapshot}>
    | Readonly<{kind: 'unknown'; failure: CancelTaskFailure}>;
  observation: CancelTaskObservation;
  localRelease: LocalRelease;
  observationPersistence: FirstSendOutcome['observationPersistence'];
}>;
prepareCancelTask(input: CallInput & Readonly<{
  writer: AgentTranscriptWriter;
  target: RemoteTarget;
  targetSource: A2ACancelTargetSource;
  previousConfirmation?: CancelTaskConfirmation;
}>): Promise<Readonly<{
  admission: A2AConfirmedFact;
  execute: () => Promise<CancelTaskOutcome>;
}>>;
```

同target完整binding必须等实例binding；原originSend与本次cancel call允许历史turn/operation不同，project/session相同。prepare首await前复制冻结call/target/source refs/旧确认与固定binding，捕获原deadline/signal/writer；请求id由已验证target产生，不接另一个可替换id。显式host cancel scope与准确四字段call是独立授权，card/query/send或其receipt均不提供该权。prepare预核，完整native确认后HTTP前再核scope/closed/原期限/signal/容量；execute无替换入参。

private cancelOnce复用原one-shot request/IO limits，只POST固定endpoint一次；exact jsonrpc/id及result/error互斥，成功Task必须同taskId，目标已有context时必须同context；原无context可记录真实响应新context。八态校验：只有CANCELED令result.kind=canceled；COMPLETED/FAILED/REJECTED为terminal而非已取消，其余四态nonterminal。成功生成source=cancel_response的真实lastConfirmation；不把send_response/task_query改标，时间仅本地观察时间。UNSPECIFIED/未知态/错id/context/坏包均unknown，不生成新确认。

RPC -32001映射task_unknown，-32002映射新增not_cancelable，-32601/-32004映射unavailable，其余合法RPC error为protocol；保rpcCode但不保存远端message/data。任何error都不能据错误文字推COMPLETED或CANCELED。HTTP401/403 auth_required、其他HTTP/redirect/http、断答/timeout/本地abort沿安全失败分类，current unknown且只保同target真实旧确认；旧确认本为CANCELED也不把本次unknown升级为本次取消成功。localRelease、dispatch、观察保存确认分别保持，attempted不证明peer收到。dispose只本地IO，不调用CancelTask。

### 23.2 A目标出处及一次live接缝

与A/D最终采用可选旧确认版本，覆盖本轮中间“query必须known/必填previous”较窄候选：

```ts
type A2ACancelTargetSource = Readonly<{
  kind: 'send' | 'query'; admission: A2AFactRef; observation: A2AFactRef;
}>;
type A2ACancelAdmission = Readonly<{
  call: LocalIdentity; target: RemoteTarget;
  targetSource: A2ACancelTargetSource;
  request: CancelTaskRequest;
  previousConfirmation?: CancelTaskConfirmation;
}>;
prepareLiveA2ACancel<Live>(writer: AgentTranscriptWriter,
  input: A2ACancelAdmission, createLive: (admission: A2AConfirmedFact) => Live
): Promise<Readonly<{admission: A2AConfirmedFact; live: Live}>>;
appendA2ACancelObservation(writer: AgentTranscriptWriter, input: Readonly<{
  admission: A2AFactRef; call: LocalIdentity;
  observation: CancelTaskOutcome['observation'];
}>): Promise<A2AConfirmedFact>;
```

A须借同一原live writer按targetSource准确两个refs查原完整commit并用既有readA2ATarget/readA2ASendFacts重建，不按latest。send来源必须current.kind=task且source send_response，从真实task.remote/state/time重建target及旧确认，direct message/unknown无task不接受。query来源允许validated host_query_fact：若有真实lastConfirmation则取其remote/state/source/time（known可学新context）；当前unknown有旧确认同样保留；无确认用原host target.remote且previous必须缺省。后一情况只证明host曾给定准确taskId，不证明远端存在、本地send执行或remote grant；新的本次scope.cancel仍须host明确授予。不能以unknown为由擦掉真实旧确认，也不凭未确认host目标补远端确认。

target.originSend及binding沿所引原事实，remote严格等上述重建值，caller supplied target/previous必须与来源完整匹配；请求严格id等task。首cancel来源仅send/query，不递归引cancel refs；后续可另call显式query后再独立取消。A在原事件schema1追加独立action cancel/cancel字段判别，原send/query保持，稳定operation不加action。冷readA2ACancelFacts仅准确refs/binding核原事实，不带execute或恢复资格；字段按A同轮表最终签名。

唯一fresh准入沿首次send已证实的原commit本次save成功+完整entries+原读回确认机制，prior/pending复用/cold/ack未知/creator throw不mint，无第二ledger。E runtime调用A generic factory，A仅type-only引E DTO。E创建普通execute，首次同步缓存含private cancelOnce+一次append的同Promise，失败/unknown不清；完整准入未知零HTTP，发后断答/append未知零重发或自动query。append失败只置observationPersistence unknown append_unconfirmed，保原remote result/观察及旧确认。host保持writer到prepare/execute结束；dispose仍不排持久流程，不扩大原边界。

### 23.3 最小写集、门禁与工具状态

下一可立即锁定：E原`src/adapters/a2a/A2AClientAdapter.ts`及新`tests/adapters/a2a/E-phase4-cancel-task.spec.ts`；A原`src/session/events/A2AObservation.ts`、`src/session/transcript/TranscriptEntry.ts`及新`tests/session/A-phase4-a2a-cancel-facts.spec.ts`。本轮仅E表，无生产/测试修改、动态或strict，不扩宿主配置/Provider/consumer/Loop/Report/SDK，不安装/提交/部署，模型不变。

最小native→localhost→观察保存冷读门禁：精确CancelTask {id}/直Task；同execute严格同Promise、一次HTTP/append，并发prepare至多一live；cold/准入ack未知/creator throw零资格。send task/query refs来源正例、query unknown无确认仅host目标且显式cancel、query unknown保真实旧确认；direct/无task/伪ref/跨binding/错context或origin均拒绝。准确CANCELED、其他三终态和四非终态、-32001/-32002、错id/context、HTTP auth及发后丢答/本地abort不误已取消；append未知保结果零重发。输入变更、HTTP前期限/abort/closed零HTTP；dispose本地IO不发送CancelTask。只新专项及受action影响的最小send/query回归与入口strict，旧green不泛跑。官方peer、远端效果exactly-once、业务消费及全P0-27单独缺证。

本轮get_goal实际返回旧phase1目标status=blocked，tokensUsed=5785449、timeUsedSeconds=11576、remainingTokens=null、completionBudgetReport=null。该工具对象不是当前阶段4 CancelTask任务，不能据其旧blocked认定本批阻断，也不能用局部合同/门禁通过将旧目标假标complete；工具无恢复目标/改写目标内容能力，本轮不调用create_goal/update_goal替换或伪造状态。当前08:00仅合同已对齐，生产尚未实施，按实际分开记录。

## 24. CancelTask正式实施与实际出口

README随后正式裁决宽query条件并锁实施，E按§23唯一修改原`src/adapters/a2a/A2AClientAdapter.ts`、新增`tests/adapters/a2a/E-phase4-cancel-task.spec.ts`及本文，A原两文件由A独占。真实导出五个CancelTask类型及prepareCancelTask/private cancelOnce；CallScope明确追加cancel。request固定{id}，成功直Task，source cancel_response独立，CANCELED才result canceled，其他终态/nonterminal保实际状态；RPC -32001/-32002分别task_unknown/not_cancelable，错误/current unknown只保原确认。不修改原dispose、本地IO限额或旧query/send确认类型。

prepare首await前捕获call/target/source/previous/原deadline/signal/writer，完整固定binding与scope预核；A核准确source refs/完整原commit，宽query无真实确认仍可接受准确host目标，send仅current task。prepare只从原fresh factory取得唯一execute，普通函数同步缓存含一次cancelOnce/append的同Promise，失败不重置。HTTP前再核原scope/closed/deadline/signal/容量；dispose及caller abort不生成remote取消确认。append未知保result/target/真实旧或新确认，独立append_unconfirmed，无自动CancelTask/query/send重试。host继续持writer到prepare/execute结束，IO dispose不冒持久排空。

### 24.1 E原执行结果

沿Node22清NODE_OPTIONS；新专项`pnpm exec tsx --test --test-timeout=20000 tests/adapters/a2a/E-phase4-cancel-task.spec.ts`，新增/回归用准确test-name-pattern，strict沿既定flags递归本新入口。

| 轮次 | 实际出口 | 准确范围 |
| --- | --- | --- |
| 首新8项 | session93979/chunk`d5afbb`，8/8 exit0 | native query source→fresh取消→localhost CancelTask→原观察/fresh冷读；并发唯一live/同execute、宽query unknown无确认与learned context、无scope/错binding/ref/send无task拒绝、八态及RPC码、错响应/HTTP auth、准入ack未知/输入/HTTP前门禁、断答/观察ack未知无重发、active body dispose保unknown |
| 首strict | session51512/chunk`ff86bd`，exit2 | CancelTaskFailure含not_cancelable不应作为IOResult前置失败类型；保原失败 |
| 修后strict | session15484/chunk`c87120`，exit0 | denied保CallFailure，RPC后独立CancelTaskFailure，纯类型边界不放宽行为 |
| 新增2项 | session90101/chunk`7566f4`，2/2 exit0 | 真实send current task来源与query unknown有旧确认；native caller abort持body后peer close、unknown保原确认、同Promise/1HTTP |
| 最终入口strict | session75362/chunk`2c41cb`，exit0 | 当前adapter及新10项入口递归检查 |
| 最小旧send native回归 | session35863/chunk`8f1405`，1/1 exit0 | 原fresh准入/单SendMessage/共享执行/冷事实一项，非全旧send重跑 |

十个distinct新专项分批8+2，非最终全十重跑；Task八态/RPC分支不拆成额外case。受控peer仅本地协议与释放证据，非官方peer；原native事实与真实A factory接线不是fixture receipt。所有E执行session已收，无为raw日志重跑green。首strict失败保留，未扩大配置/Provider/consumer/Loop/Report/SDK、未改CommitReceipt或新增ledger，未安装/提交/部署，模型不变。

### 24.2 原事实及有限复签进度

已实读A实际cancel源解析/checkCancelSource、prepareFresh抽取、cancel append/read及独立事件联合：source send/query严格原refs全commit，query真实lastConfirmation的remote优先而不改原target，unknown无确认用原host目标且previous缺省；send仅current task。caller target/previous全等来源，cancel unknown旧确认等原admission，cold需source+cancel准确四条且无live。E协议类型/来源有限范围无具体生产阻断；A新专项及最终出口尚待原owner交付，不预签动态。

D已实际复签scope/凭据、captured输入、原目标出处宽条件及HTTP前门禁无剩余具体局部阻断；B已实际核唯一execute/pending IO/reader/dispose方向，无新增self-await或本地取消释放阻断。两方原表初次仅收到首8/首strict，E已另交新增2/2及最终strict/最小send回归待补；不把源码签当未交动态通过。官方peer、远端效果exactly-once、业务consumer与单次终态、Provider发布及全P0-27继续开放。旧goal及工具限制按§23实查，不假complete。

已收齐并实读B/D最终出口补表，均接收新增`7566f4`、最终`2c41cb`与最小旧send`8f1405`，有限范围无剩余具体局部阻断。第9的send来源为原native helper写入受控send task/send_response事实，**不是该专项实际先发送网络SendMessage**；不得把来源校验正例升为send→cancel真实网络整链。两E文件及本文no-index空白检查无诊断（exit1仅新增差异）。A独立取消事实专项及其原最终出口仍待交付，未借E通过代签该未交范围。

### 24.3 A最终出口收到及有限互签完成

现已收到A原owner最终回交，并实际读A.md末节“08:00 CancelTask正式实施与实际出口”。§24.2的“尚待/仍待交付”为当时历史状态，以本节实际收取为准；本轮仅补本文，不改生产或测试、不重跑green。

| A原执行轮次 | 原owner实际出口 | 本次收取范围 |
| --- | --- | --- |
| 首新7项 | session38287/chunk`2b9325`，7/7 exit0 | 已读全部七组源码；准确source refs、宽query/真实旧确认/send task、拒伪来源、fresh/cold/ack/creator及保存后read失败边界 |
| 首strict | session17131/chunk`b6c793`，exit2 | 新fixture records数组回调隐式any，保留原失败 |
| 最终strict | session14444/chunk`2d4e0f`，exit0 | 补明确fixture数组类型并移除未用import，无生产行为变化；未重复已通过七项 |
| 最小旧send | session50865/chunk`34688c`，1/1 exit0 | 原save gate并发fresh唯一creator，核prepareFresh抽取影响 |
| 最小旧query | session38238/chunk`4c5473`，1/1 exit0 | known query实际学context且不改原host target，核cancel来源复用影响 |

以上为A原执行及原表证据，E未代跑。A全部所启session已退出，空白检查无诊断。E已实际读A新七项及checkCancelSource/prepareFresh/append/read，类型、准确事实来源与fresh资格接缝有限范围无剩余具体阻断；A也已实际读E prepareCancelTask/cancelOnce、原IO及新十项，身份/来源/唯一执行有限范围最终签齐。结合B/D已收限定复签，本批交接记录齐全。

本结论仅覆盖原native取消事实和E受控localhost单次attempt链；send来源正例仍是helper写入受控事实，不称先发SendMessage的网络整链。不扩大为官方peer、远端效果exactly-once、真实provider、持久业务consumer/单次终态、Provider发布或全P0-27验收。无安装、shared dist、提交、推送、部署；旧goal及工具限制沿§23，不假complete。下一批另据协调总表锁定，本轮不启动。

## 25. 08:30 followup精确合同与宿主装配候选

本轮仅本文冻结合同，未改生产或测试、未跑旧green。已实际读README08:30、原adapter send/cancel、A原事实接口及权威A2A契约。固定规范仍为`173695755607e884aa9acf8ce4feed90e32727a1`；本轮实时HTTP200读取其docs/specification.md，核§3.1.1、§3.4.2–3.4.3，及已有同commit proto Message/SendMessageConfiguration/SendMessageRequest。规范本身标Release Candidate v1.0，本文不冒称最新版正式发布。taskId必须指已有任务；taskId可单独使用让server推context，两者同给必须匹配；仅contextId可在同context新建task。终态不能接收后续消息。SendMessage通用响应可为task/message，首期只接受能归属原task的响应，不据通用创建task能力迁移目标。

### 25.1 E准确类型及规则

以下拟同原adapter文件导出，A只type-only消费；旧FirstSendRequest/Outcome、TaskConfirmation及query/cancel语义不改。

```ts
type FollowupRequest = Readonly<{
  message: Readonly<{
    messageId: string; role: 'ROLE_USER'; taskId: string; contextId?: string;
    parts: readonly Readonly<{text: string}>[];
  }>;
  configuration: FirstSendRequest['configuration'];
}>;
type FollowupConfirmation = Readonly<{
  remote: Readonly<{taskId: string; contextId?: string}>;
  state: TaskState; source: 'send_response' | 'task_query'; observedAt: string;
}>;
type FollowupObservation = Readonly<{
  target: RemoteTarget; requestMessageId: string;
  current: Readonly<{
    kind: 'task'; remote: Readonly<{taskId: string; contextId?: string}>;
    state: TaskState; source: 'send_response'; observedAt: string;
  }> | Readonly<{
    kind: 'message'; remote: Readonly<{messageId: string; taskId: string; contextId: string}>;
    source: 'send_response'; observedAt: string;
  }> | Readonly<{kind: 'unknown'; failure: CallFailure}>;
  lastConfirmation?: FollowupConfirmation;
}>;
type FollowupOutcome = Readonly<{
  call: LocalIdentity; dispatch: 'not_sent' | 'attempted';
  result: Readonly<{kind: 'terminal' | 'nonterminal'; snapshot: TaskSnapshot}>
    | Readonly<{kind: 'message'; snapshot: Readonly<{
      messageId: string; taskId: string; contextId: string;
      message: Readonly<Record<string, unknown>>;
    }>}>
    | Readonly<{kind: 'unknown'; failure: CallFailure}>;
  observation: FollowupObservation; localRelease: LocalRelease;
  observationPersistence: FirstSendOutcome['observationPersistence'];
}>;
prepareFollowup(input: CallInput & Readonly<{
  writer: AgentTranscriptWriter; target: RemoteTarget;
  targetSource: A2AFollowupTargetSource; request: FollowupRequest;
  previousConfirmation?: FollowupConfirmation;
}>): Promise<Readonly<{
  admission: A2AConfirmedFact; execute: () => Promise<FollowupOutcome>;
}>>;
```

scope独立追加`followup`，constructor允许值/admission判别同步扩展；send/query/cancel scope或INPUT_REQUIRED不授予followup权。完整binding固定，new call四字段等本次scope.call、与原originSend的project/session相同，originSend保持原事实值。每次新业务输入用显式新call，不是旧send重试；稳定operation仍不加action。本期text不能代表AUTH_REQUIRED所需远端认证完成，也不从任务文本更新credentials。

请求exact仅上述wire keys；configuration固定acceptedOutputModes=['text/plain']、historyLength=0、returnImmediately=true。taskId严格等target；target有context必须准确携带，无context只taskId且禁止caller补context。messageId非空、由host提供本次新真实ID；send来源可核原requestMessageId，必须不同。query事实不保存原send messageId，不能声称全历史唯一校验；不为此增历史ledger。非空parts/text-only及请求1MiB上限沿first-send规则。禁tenant/metadata/referenceTaskIds/extensions/push及省略task的context-only创建路径。

来源准确确认的四终态COMPLETED/FAILED/CANCELED/REJECTED一律prepare拒绝、零HTTP，即使query current unknown但保留真实旧terminal确认也拒绝。本期不复活终态。SUBMITTED/WORKING/INPUT_REQUIRED/AUTH_REQUIRED四非终态可在显式scope下attempt；无确认query只证明host给定目标，不证明远端存在或非终态，允许显式attempt由peer响应裁定，不自动query。事实不是全局latest，不能由旧观察推远端当前状态。

一次固定PascalCase SendMessage，exact JSONRPC id/result-error和oneof {task}|{message}沿原send。task必须同taskId及已有context，八态准确；原无context允许由真实响应学得。四终态result terminal、另四态nonterminal，等待不生成成功report。message须ROLE_AGENT、真实messageId/非空contextId、明确同taskId及已有context一致，并通过原mapA2AMessage；只表示原task关联消息，不证明终态。首期无taskId直答或不同task/context均protocol unknown；即使通用协议允许其他交互，也不自动接管新task或改原binding/originSend。保原target/requestMessageId、dispatch及真实旧确认，不保存被拒响应为新目标，不重发。

成功task产生lastConfirmation source=send_response；message无task state，仅保旧确认；unknown也严格只保旧确认，不把send_response改成task_query。RPC -32001为task_unknown，-32601/-32004为unavailable，其余合法RPC error为protocol并只保code；HTTP/transport/abort/deadline沿原安全分类，不存远端error message/data。所有unknown保原attempt身份，observedAt仅本地观察时间。

### 25.2 A/E事实与唯一执行接缝

A已直接接受以上wire/observation/outcome与规则，准确导出以下名字；A仅原Observation/TranscriptEntry扩独立action followup，不拿首次send action冒充。

```ts
type A2AFollowupTargetSource = Readonly<{
  kind: 'send' | 'query'; admission: A2AFactRef; observation: A2AFactRef;
}>;
type A2AFollowupAdmission = Readonly<{
  call: LocalIdentity; target: RemoteTarget; targetSource: A2AFollowupTargetSource;
  request: FollowupRequest; previousConfirmation?: FollowupConfirmation;
}>;
type A2AFollowupObservationInput = Readonly<{
  admission: A2AFactRef; call: LocalIdentity; observation: FollowupOutcome['observation'];
}>;
type A2AFollowupFacts = Readonly<{
  provenance: 'local_followup_observation';
  admitted: A2AFollowupAdmission; observation: FollowupOutcome['observation'];
}>;
prepareLiveA2AFollowup<Live>(writer: AgentTranscriptWriter,
  input: A2AFollowupAdmission, createLive: (admission: A2AConfirmedFact) => Live
): Promise<Readonly<{admission: A2AConfirmedFact; live: Live}>>;
appendA2AFollowupObservation(writer: AgentTranscriptWriter,
  input: A2AFollowupObservationInput): Promise<A2AConfirmedFact>;
readA2AFollowupFacts(entries: readonly AgentTranscriptEntry[], input: Readonly<{
  binding: FrozenBinding; admission: A2AFactRef; observation: A2AFactRef;
}>): A2AFollowupFacts;
```

source仅原send/query两个准确refs，核原完整commit及binding；send须current task/send_response，从current重建target/previous，direct/unknown无task拒绝。query按原validated host_query_fact宽规则：真实lastConfirmation存在则取其remote/原source/state/time、可包含learned context；unknown无确认可用原host target但previous必须缺省。已有确认不可省略或伪造；无确认不可补造。target完整等来源重建值，previous严格等真实来源。首期不收cancel/followup递归refs，不扩旧query source；后续另显式query提供准确出处再followup。source共有解析仅可A同文件复用，原cancel含cancel_response等语义不改。append/read核原source+followup准确四条与完整commit，unknown/message的旧确认严格等准入；task确认匹配原task/context/state。冷read仅事实，无execute/恢复写。

A复用原private prepareFresh：本creator原save实际成功、完整entries+post-save read确认才createLive一次；pending/prior/cold/ack未知/creator throw不mint，不改CommitReceipt/operation key、不增ledger。E首await前复制冻结call/target/source/request/previous，捕获原deadline/signal/writer；预核scope/binding/request及终态，A再核真实出处。E private followupOnce，无公开裸send或ref兑换资格。普通execute首次同步缓存含一次HTTP与一次append的同Promise，失败不重置；HTTP前复核captured scope/closed/deadline/signal/容量。append未知保原remote结果/身份及独立append_unconfirmed，零重发/query。dispose仍本地IO，host持writer至prepare/execute结束；新catch使用已有catchLogging helper。

### 25.3 可锁写集、门禁及固定binding宿主owner候选

followup候选写集：E原`src/adapters/a2a/A2AClientAdapter.ts`、新`tests/adapters/a2a/E-phase4-followup.spec.ts`及本文；A原`src/session/events/A2AObservation.ts`、`src/session/transcript/TranscriptEntry.ts`、新`tests/session/A-phase4-a2a-followup-facts.spec.ts`及A表。本轮仅合同，待协调锁实施。

最小native→localhost→原观察冷读门禁：原send task及query准确来源/learned context/unknown无确认；同task新message wire/显式独立scope；拒send无task/伪refs/错binding/context/messageId及known四terminal零HTTP；并发fresh唯一live、同execute同Promise/1HTTP/1append、cold/准入未知零HTTP；同task八态/关联message/不同task或无task直答unknown；输入快照/HTTP前abort/expiry/closed、效果后丢答/append未知零重发。只新增与受影响最小旧send/cancel/query/fresh回归及入口strict；不为日志重跑green。官方peer/provider/业务消费独立缺证。

固定binding宿主装配**唯一候选owner为原`src/cli/ProjectSessionFactory.ts`的createSession/prepare及composeDisposer**。实际createSession:133取得该runtime/session准确storage，:150把storage交resume；它适合从可信宿主选项取得已固定endpoint/card/protocol/credentials，在准确project/session上派生binding，并为每次本地call构造scope和adapter。候选接口为宿主注入`createA2AClient(input: Readonly<{binding: FrozenBinding; scope: CallScope; credentials: Credentials}>): A2AClientAdapter`，缺配置时仅无A2A能力；不由模型/card重绑，不新增权威registry。固定generation选择仍由原ProjectRuntimeRegistry负责，项目资源生命周期仍由原ProjectRuntimeResourcesBundle负责；两者只在后续锁定时传可信选择，不能把project级sessionless adapter到处复用，也不把generationId字符串默转binding.generation数字。

已实际核原AgentSessionRuntimeBundle:139选择准确storage.transcript、:283–286采用scope services的subagent provider；原createAgentSession生命周期:265先session.dispose，:271 configuredDisposer，:277 resources.dispose。A另回交原storage.close仅等待已入writer写。后续实际装配必须借exact原writer，把prepare和execute的整个Promise纳入原session/subagent run drain，在configuredDisposer先停接/abort本地IO并真正等待该run的prepare/execute，再允许resources/storage关闭；仅await adapter.dispose不能证明尚未入writer的append已排空。SubagentProviderRegistry只拥有已有provider generation/lease，不负责endpoint选择或补第二task registry。本轮这些原文件均未改，尚无生产装配；原writer/业务单次消费准确扩展由A/B各自表交协调，不以本候选声称已支持。

本轮get_goal实查仍旧phase1 objective、status=blocked、tokensUsed=5785449、timeUsedSeconds=11576，remainingTokens/completionBudgetReport均null。工具不能恢复或改目标内容；不create替换、不假complete。该旧状态不冒称本轮followup阻断。无生产修改/动态检查、安装、shared dist、提交、推送、部署或模型变更。

已收到并实读A.md“08:30 followup合同与原业务接缝准备”的最终完整签名：Followup四类型、A四类型/三个helper及E入口与§25.1–25.2一致；source send/query宽条件、真实previous、terminal gate、新message、同task响应、fresh/append/cold边无合同差异。A/E followup合同有限互签齐，可交协调锁实施；非生产或动态验收。A原writer持有/释放接缝与本节候选一致，B单次终态消费新增事件/reader/consume方案仅为另批准备，未据本互签授予实现或扩大E文件写权。

## 26. followup正式实施与实际出口

README08:30随后正式锁定实施。E仅修改原`src/adapters/a2a/A2AClientAdapter.ts`、新增`tests/adapters/a2a/E-phase4-followup.spec.ts`及本文；A原两文件由A独占。§25合同中的“本轮未生产”保留为合同阶段历史。实际导出Followup四DTO、独立scope followup、public prepareFollowup/private followupOnce，A运行时helper单向调用；无公开裸网络followup或可复制ref兑换live入口。

prepare首await前捕获原call/target/source/request/previous/deadline/signal/writer，固定binding/显式scope、exact request与真实旧terminal门禁，A再按原source核全commit/refs与fresh。普通execute同步缓存覆盖单次SendMessage及一次append的同Promise，不因unknown重置。same task/context八态及关联message分别返回；不同task/context、无task直答或坏包为protocol unknown，保原target/requestMessageId/真实旧确认。task成功新确认仅send_response，message不造task state；append未知保remote结果并独立append_unconfirmed。IO上限/本地dispose原语义不变，新catch用既有helper。

### 26.1 E实际执行及保留失败

沿Node22清NODE_OPTIONS；首命令为`pnpm exec tsx --test --test-timeout=20000 tests/adapters/a2a/E-phase4-followup.spec.ts`；修后仅准确test-name-pattern选择失败项与新增两项。strict沿既定ES2022/NodeNext/strict/noEmit入口递归，最小旧send只选native admission共享执行一项。

| 轮次 | 实际出口 | 准确范围 |
| --- | --- | --- |
| 首新9项 | session96242/chunk`940725`，8通过1失败，exit1 | fresh并发唯一live/共享整Promise/native保存冷读、scope/绑定/refs/terminal门禁、send来源新ID、八态/关联message、异task/context/坏包unknown、准入ack/captured abort/expiry/closed、断答/append ack、held body abort/dispose通过；宽query无确认项失败 |
| 首strict | session31868/chunk`96fd80`，exit2 | 仅新fixture previous采用过宽FollowupConfirmation，query要求task_query、send current要求send_response；保原失败 |
| 失败项修复及新增2项 | session45698/chunk`7ed00d`，3/3 exit0 | source(undefined)触默认WORKING导致未构成无确认来源，改null明确无确认；准确query/send source类型。另补RPC/HTTP安全分类及首save await前请求/来源成功快照 |
| 最终入口strict | session67835/chunk`0ff228`，exit0 | 当前adapter及新11项入口递归检查 |
| 最小旧send | session75825/chunk`7bb2b9`，1/1 exit0 | 原native admission/单SendMessage/共享执行/冷事实，非全旧suite |

修复均仅fixture，无生产行为后改。11个distinct新项各已有通过结果，首8项green未重复，非最终full11重跑；八态/RPC分支不冒额外case。全部E启动session已退出，未为raw日志重复运行。原adapter与新spec no-index空白检查无诊断（chunks`549e97`/`e0af5e`，exit1仅新增差异）。send source专项由native helper写受控send_response task事实，不是实际先网络SendMessage；localhost只受控协议/IO证据，不是官方peer。

### 26.2 A原事实及有限复签收取

E已实际读A最终types/action、taskSource共享解析、followupAdmission/checkFollowupSource、prepareFresh、append/read及新7项全文。query宽目标/learned context/严格真实previous、send仅task及新ID、四terminal gate、message/unknown保旧确认、准确冷四条与fresh/ack/creator/post-save read失败边界无剩余具体类型/来源阻断。共享taskSource未改原cancel的source/previous重建语义，不把followup确认塞入旧query类型。

A原owner已交：新7/7 exit0 session9254/chunk`bf25e7`；strict exit0 session1270/chunk`947c7c`，无首失败；受共享taskSource影响最小旧cancel宽query无确认/learned context两项2/2 exit0 session78391/chunk`26d43d`（前项输出`822184`），最小旧send并发fresh1/1 exit0 chunk`10b1c6`。A全部exec退出，无生产后改；以上为原owner出口，E未代跑。A已实际读E prepareFollowup/followupOnce及首9项源码，唯一执行/事实来源有限范围无具体阻断；E新增两项/最终出口已另交A待其最终表收取。D实际scope复签待回，不借合同签冒动态通过。

本批只原native事实及受控localhost单次attempt；远端效果exactly-once、官方peer、真实provider、宿主固定binding装配、OneShot/terminal业务消费与全P0-27未验收。Factory/OneShot/消费事件仍未写，未安装、写shared dist、提交、推送或部署，模型未变；旧goal实际与限制沿§25，不假complete。

已随后实际读A.md末节“08:30 followup正式实施与A实际出口”及D.md“followup 实际 scope/来源有限源码复签”。A收齐并读新增RPC/HTTP与成功快照两项及最终3/3、strict0、最小send出口，来源/身份/唯一执行最终有限互签齐；D已实读constructor/admission、prepareFollowup/followupOnce、A source/terminal校验与新专项全文，独立scope、真实来源、terminal拒绝、captured及HTTP前门禁无剩余具体局部阻断，未代跑动态。§26.2待最终收取为历史在途状态，以本段为准。本批复用原IO/reader/dispose等待，不新增等待原语或扩大B此前IO签责。本轮交接齐全，不据此启动下一批。

D随后已收全部原执行出口并落“followup 最终分批出口限定”，E已实际读其末表；首失败/fixture修复/最终3项与strict及旧send结果均准确保留，D最终有限签齐。A也已实读E§26完整结果并补原表，本次无生产或测试后改。

## 27. 09:00可信宿主注入及完整drain短合同

唯一最终合同标识 **A0900-final-1**。本轮仅本文准备，不改生产/测试、不重跑green。已实际读README09:00、Registry constructor/buildRuntime及原session Factory/create/recreate/configure、RuntimeBundle真实OneShot注入、AgentHandle finishDispose和TurnRunner.dispose；A/B已直接对齐以下唯一版本。此前在途SessionA2AHost.ts合并方案及新增beforeSessionDispose核心hook均撤回，不作为候选。

### 27.1 可信selection及真实generation原注入路径

E唯一新增`src/cli/SessionA2AOperation.ts`，导出下述类型及纯组合函数，不持active/task/history或任何生命周期store。A始终是原`ProjectSessionFactory.ts`唯一writer，私有控制器及port/交叉handle类型由A原Factory导出，E helper不反向import Factory，避免runtime循环。

```ts
type A2AHostSelection = Readonly<{
  bindingId: string; endpoint: string; cardUrl: string;
  protocolVersion: '1.0'; protocolBinding: 'JSONRPC'; credentials: Credentials;
  operations: readonly SessionA2AOperation['action'][];
}>;
type A2AHostGeneration = Readonly<{
  generationId: string; generation: number; selection: A2AHostSelection;
}>;
// Trusted programmatic ProjectRuntimeRegistryOptions/ResourcesBundleOptions hook.
type A2AHostSelectionFactory = (input: Readonly<{
  projectRoot: string; snapshot: PilotConfigSnapshot;
  generationId: string; generation: number;
}>) => A2AHostSelection | undefined;
```

原`ProjectRuntimeRegistryOptions`追加可选`a2aHostSelection?: A2AHostSelectionFactory`。原Registry拥有generation分配：buildRuntime在stage前分配原UUID generationId及同原Registry实例单调递增safe integer generation（新private计数器，仅generation分配，不是第二registry）；溢出拒绝stage，失败的候选generation不回用。不是parse/Number/hash原UUID。把这两个实际值及回调传原ProjectRuntimeResourcesBundleOptions，bundle stage取得原snapshot后调用回调，验证选择并深复制freeze；`ProjectRuntimeResources.a2a?`及`ProjectSessionRuntime.a2a?`携同一个A2AHostGeneration到原Factory。原runtime.generationId使用同一次分配值，不能另造UUID。generationId入bindingId避免Registry重启后数字重用误认旧绑定。

Factory从runtime.a2a直接取固定配置，无第二getter/onReady或配置来源。binding准确为`{bindingId:JSON.stringify([selection.bindingId,generationId]),generation,projectKey:runtime.projectRoot,sessionId:context.sessionKey,endpoint,cardUrl,protocolVersion,protocolBinding}`；projectKey不能用可能是alias的context.projectKey。host-only operation.call四字段必须与该project/session及本次显式scope一致；selection允许该action后，每call新建原adapter，scope只含本次action。endpoint/card同origin、v1 JSONRPC及credentials验证沿原adapter，不从模型/SDK/task正文/card提取或替换；credentials只私有快照，不进outcome/日志/事件。selection不含card开放操作，首期只send/query/cancel/followup。缺配置时handle无a2a，不影响普通session。reload新generation仅给新handle，新host不得接旧generation refs；旧handle沿原generation lease排空，不迁移target。

首批真实可达路径为可信程序构造原ProjectRuntimeRegistry(options.a2aHostSelection) → 原buildRuntime/bundle.stage → runtime.a2a → 原sessionFactory.createSession/recreateSession → 返回handle.a2a.execute/recover。不是新增Gateway SDK、模型Provider或工具入口；createLocalGateway没有本回调透传时不声称其UI/SDK可用。验证必须经真实原Factory返回的handle调用，不能把测试自行new adapter和拼helper称生产装配。

### 27.2 四操作到原finite的唯一thin组合

以下由E新helper导出，复用原DTO/事实/finite，不再设计协议类型：

```ts
type SessionA2AOperation = CallInput & Readonly<{consumer: A2ATerminalConsumer}> & (
  | Readonly<{action: 'send'; request: FirstSendRequest}>
  | Readonly<{action: 'query'; target: RemoteTarget; previousConfirmation?: TaskConfirmation}>
  | Readonly<{action: 'cancel'; target: RemoteTarget; targetSource: A2ACancelTargetSource;
      previousConfirmation?: CancelTaskConfirmation}>
  | Readonly<{action: 'followup'; target: RemoteTarget; targetSource: A2AFollowupTargetSource;
      request: FollowupRequest; previousConfirmation?: FollowupConfirmation}>
);
type SessionA2AOperationOutcome =
  | Readonly<{action: 'send'; remote: FirstSendOutcome; finite: A2AFiniteOutcome}>
  | Readonly<{action: 'query'; remote: QueryOutcome; finite: A2AFiniteOutcome}>
  | Readonly<{action: 'cancel'; remote: CancelTaskOutcome; finite: A2AFiniteOutcome}>
  | Readonly<{action: 'followup'; remote: FollowupOutcome; finite: A2AFiniteOutcome}>;
executeSessionA2AOperation(input: Readonly<{
  client: A2AClientAdapter; binding: FrozenBinding; writer: AgentTranscriptWriter;
  finite: Pick<OneShotSubagentPort, 'consumeA2AObservation'>;
  operation: SessionA2AOperation;
}>): Promise<SessionA2AOperationOutcome>;
```

send/cancel/followup严格调用原prepare入口并await其唯一execute，后者已覆盖HTTP和观察append；构造准确source `{action,admission:prepared.admission.fact,observation:remote.observationPersistence.fact}`交原finite。append_unconfirmed则传原finite持久unknown分支，保独立remote结果，不伪ref或重发。准备reject不发网络，也不虚构remote或finite成功；整调用reject仍必须被host活动Promise收取。

query有确切额外接线：先`admitA2ACall(writer,{call,target,request:{method:'GetTask',params:{id:target.remote.taskId,historyLength:0}}})`完整确认，再原`client.query({call,target,previousConfirmation,operationDeadline,signal})`，再`appendA2AObservation(writer,{admission:admitted.fact,call,observation:remote.observation})`，最后原finite。准入未知零HTTP；append未知保原QueryOutcome，只以finite observation_unconfirmed表达持久缺证，不改原query source或Outcome。query的原primitive自身不保存事实，不能漏这两步或把primitive结果直接标confirmed。原query无需fresh网络副作用资格，但每次host新call与原operation conflict约束保持，不生成重试/自动轮询。

全部finite使用准确原binding/consumer/localRelease和原source，confirmed标签必须由A原load核完整entries；本次current unknown不拿lastConfirmation消费terminal。waiting/message/unknown零旧report/hook/observer，terminal也只A原单消费事件，usage unavailable不造turns/duration。helper不dispose writer，不等host/handle/session生命周期，不启动嵌套操作或额外provider；每call client最终dispose由Factory控制器实际收取，不能遗弃reject。

### 27.3 Factory局部controller与早释放屏障

下列类型仅由A原Factory导出，交叉返回不修改AgentHandle源文件：

```ts
type SessionA2AHostPort = Readonly<{
  execute(operation: SessionA2AOperation): Promise<SessionA2AOperationOutcome>;
  recover(input: Readonly<{
    consumer: A2ATerminalConsumer; source: A2AObservationSource; localRelease: LocalRelease;
  }>): Promise<A2AFiniteOutcome>;
}>;
type ProjectSessionHandle = AgentHandle & Readonly<{a2a?: SessionA2AHostPort}>;
```

Factory __configure原configure先执行，再使用exact `input.storage.transcript`及compose后真实`input.dependencies.oneShotSubagentPort`（AgentSessionRuntimeBundle:308创建或复用）；缺原storage/finite时配置能力拒绝，不另new writer/OneShot，不从baseDependencies拿未compose端口。consumer完整六字段由可信host固定，execute后续query/followup须带同首consumer，不能换turn绕消费。

私有controller staged/active/stopped，active只最多8个完整execute或recover Promise。操作首await前JSON输入深复制freeze，signal保原对象并与本地controller signal合成；同步核active/handle active、容量、action允许和固定身份，**先同步登记整个Promise再进入prepare/read/HTTP**。仅bounded Set跟踪在途生命周期，settled后删除，不存结果/refs/history/网络去重。每call新adapter同固定binding及私有凭据，scope exact call/单action，原signal/deadline不能被后续替换。

stop同步永久停接并abort所有活动controllers、触发每client.dispose本地IO；drain缓存同Promise，真实allSettled全部完整prepare→execute/观察append→finite consume或recover以及adapter disposal，收清错误再返回/汇总；不能以IO dispose先返回代表写完，也不race遗弃不响应的操作。recover同样受staged/cutoff/容量及完整Promise跟踪，只调原finite confirmed source加载/消费，无HTTP/旧live重建。**recover必须传原host真实localRelease证据；cold缺证传unknown，不能因本次无新IO就硬写历史released**，remote validated与本地释放未知独立，未知不消费terminal。准确binding不符（含新generation）原reader拒绝。

已实查关键关闭点：TurnRunner.dispose:788–810在session.dispose内部调用transcript.close，因此configuredDisposer作为唯一屏障太晚。原AgentHandle.addDisposeStartListener及finishDispose:283–323在onDispose/session.dispose之前实际await listener，采用现有接缝：active期注册listener，函数先同步`host.stop(reason)`、再`input.handle.abort(reason)`取消session/maintenance、最后`return host.drain()`。显式abort必须在await drain前，避免原finishDispose要等listener后才abort所致等待环；operation不得反向等待handle.run/maintenance/whenIdle/dispose、session.dispose或host drain。无需新增createAgentSession核心hook；already_disposing注册分支不await，故必须核原handle仍active且未发布时完成注册。

create/recreate仅在原resume/create成功之后给原handle定义只读a2a属性，随后activate再return；不执行外部onReady回调。__configure阶段只staged且无可达活动；原configure抛错或builder失败，未发布/active=0，原rollback可以close。Factory保留createdHandle本地，定义属性/activate异常必须先await该handle.dispose（早listener排空）再原prepared/storage rollback。published host只能沿原handle.dispose/releasePrevious关闭；直接raw session.dispose不能获得本host保障，接口不把raw session发布成A2A释放入口。

recreate沿原snapshotForRuntimeReload后await releasePrevious，旧host同步stop/早drain→session/TurnRunner close→旧lease释放完成，才prepare新runtime/storage。后续recreate失败仍按staged或published状态处理，不能新旧host共享writer/active Set。正常configuredDisposer可幂等确认drain后再释放原continuation/prepared资源，但不是早屏障。Factory.dispose还须覆盖原Factory拥有的已发布handle（如原owner可提供），不新建session registry；若仅registry session owner已有release链则沿原owner，不冒称裸factory.dispose自动关闭全部host。

### 27.4 可锁写集及门禁

| 唯一writer | 精确候选 |
| --- | --- |
| E | 新src/cli/SessionA2AOperation.ts；原src/cli/ProjectRuntimeRegistry.ts、ProjectRuntimeResourcesBundle.ts、ProjectSessionRuntimeBundle.ts的可信selection/generation注入及runtime类型；新tests/cli/E-phase4-a2a-host-operation.spec.ts；本文 |
| A | 原src/cli/ProjectSessionFactory.ts的交叉返回、私有controller、早listener及create/recreate/rollback；新tests/cli/A-phase4-a2a-host-lifecycle.spec.ts；A表 |
| B | 仅B表复签原finite实例获取/无反等/释放边，不新增OneShot或Provider生产变更 |

首批最小门禁须真实原Factory+native storage+localhost，通过返回handle.a2a：正常send→waiting/terminal有限结果、INPUT/AUTH零旧完成；显式query原准入/append→terminal单消费及同consumer新refs已消费；cancel/followup可达且准确source、无未知重发。持prepare、HTTP body、append、consume/read gate时handle.dispose先同步拒新、取消原IO且gate未结束不得close writer；另一session/缺配置隔离；snapshot/原scope及新generation拒旧binding；staged configure失败、create/recreate/属性发布失败回滚及冷recover零网络、无release证据不消费。测试必须用真实OneShot实例与原facts，不把私拼pure helper冒宿主装配。只新增与实际受影响最小旧例/递归strict，无旧green泛跑/真实provider支出。

本轮get_goal再次实查仍旧phase1 objective、status=blocked、tokensUsed5785449/timeUsedSeconds11576，remainingTokens及completionBudgetReport均null；不能恢复或改目标内容，继续当前授权，不替换或假complete。当前仅短合同待协调锁生产；官方peer/远端效果exactly-once、模型Provider发布及全P0-27均未完成，无生产/测试/安装/shared dist/提交推送部署。

已实际读A.md09:00完整A0900-final-1及B.md09:00最终早listener/有限实例接缝，签名、唯一writer、发布/回滚及无反等边一致；B直接确认recover必需真实localRelease。专项最终统一为上表host-operation/host-lifecycle路径，不用此前在途session-operation/session-lifecycle或host.spec简称。A/E/B短合同可交协调锁生产，本轮没有实现或动态验收。

## 28. A0900-final-1 E实施与实际Registry操作专项

README正式实施锁覆盖上一节在途候选命名：E唯一新专项为`tests/cli/E-phase4-a2a-session-operation.spec.ts`，A为`tests/cli/A-phase4-a2a-host-lifecycle.spec.ts`。本轮实际工作树`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，读取HEAD `7e491d138`，保留原大量dirty；未改Desktop checkout。用户迟到异步回复再次批准`src/composition/catchLogging.ts`及`packages/sdk/src/catch-logging.ts`，现场已存在，继续复用，不重新创建或增加后端。

### E准确实施

- 新`SessionA2AOperation.ts`导出最终selection/generation/operation/outcome和纯执行helper，无active/registry/history。send/cancel/followup原prepare→execute（包含append）→准确原OneShot finite；query原admit确认→client.query→append确认→finite，admit异常零HTTP，append未知保原QueryOutcome且finite observation_unconfirmed，无自动重发。
- 原Registry `buildRuntime`在stage前分配原UUID及同registry单调safe integer，UUID同时作为runtime.generationId及selection callback入参；安全整数耗尽明确拒绝，不parse UUID。原ResourcesBundle可信程序选项调用、深拷贝、原binding ID非空/action校验、adapter constructor无IO校验、深冻结，沿最终resources重建对象保留a2a。原SessionRuntimeBundle仅补a2a类型。没有改createLocalGateway/SDK/工具/Provider发布路径。
- 末轮实际发现URL规范化差异：adapter constructor会new URL.href，而Factory原binding取selection原字符串，合法`unused/../rpc`会remote nonterminal但finite invalid_source。新增该输入到真实Registry专项，`f7bd98` exit1复现unknown≠waiting；E在原ResourcesBundle深拷贝后统一endpoint/cardUrl为`new URL(...).href`再原校验/冻结，固定binding及原facts一致。没有改A/B文件。

### 定向验证与首失败

全部Node命令使用`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm`；只运行本轮新增及受影响例，没有安装、共享dist或旧green泛跑。

| 实际命令/出口 | 结论与边界 |
| --- | --- |
| `exec tsx --test tests/cli/E-phase4-a2a-session-operation.spec.ts`，session45873 / `e0d1ad` exit1 | 初版5例3通过2失败。两失败为新测试sourceOf误取一层、跨session应原fact准入reject却断言remote unknown；保留首失败记录，没有改生产来迁就断言 |
| `exec tsx --test --test-name-pattern='send query\|session and generation' ...`，51201 / `21698f` exit0 | 仅修正失败2例，2/2通过 |
| 补cold reopen recover及单action allowlist后，`--test-name-pattern='send query\|trusted action' ...`，4981 / `79a7a8` exit0 | 仅受影响2/2通过；现6项distinct分批通过，不声称单次全6回归 |
| 合法非canonical URL反例，8809 / `f7bd98` exit1 | 真实生产binding差异，非fixture错误，修正如上 |
| 修复后仅`--test-name-pattern='actual Registry selection' ...`，58950 / `2eaafa` exit0 | 受影响1/1通过，HTTP仍到原/rpc，finite waiting，凭据及actions不入facts |
| 最终`exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node src/cli/ProjectRuntimeRegistry.ts src/cli/ProjectRuntimeResourcesBundle.ts src/cli/ProjectSessionRuntimeBundle.ts src/cli/SessionA2AOperation.ts tests/cli/E-phase4-a2a-session-operation.spec.ts`，21917 / `261509` exit0 | E四生产入口递归及新专项严格类型通过；前轮严格`3dff36`、`5b7e5d`也通过，不以旧出口覆盖末次修改 |

新专项用实际direct Registry→原ResourcesBundle→原Factory→原resume/create/runtime/OneShot→返回同Handle.a2a，真实native JSONL和受控localhost HTTP；没有替换private prepare或手拼pure helper冒全宿主装配。六项覆盖：callback准确UUID/安全整数/canonical project、selection/headers/actions修改隔离且只读port、四操作原facts、query admission ack丢失零HTTP、query append ack丢失保remote terminal且无终态消费、cancel terminal只消费一次、cold reopen recover准确旧refs零网络/真实release及缺证unknown、另一session与新generation拒旧目标、无配置无port/非法binding零IO、单action allowlist零HTTP零新增事实。query/followup/cancel source均取实际confirmed refs，不造旧live或release。未运行模型请求；localhost peer不等于官方peer互通。

### 互审与待回交

E已实际读A原Factory create/recreate/composeDisposer/publish及完整private controller：原exact writer与原OneShot receiver，staged成功发布，explicit八字段binding，单action client，execute/recover同步登记全Promise覆盖prepare/execute/append/finite/IO，early listener同步stop+handle.abort再drain，dispose无反等边。源码暂未见阻断，不代签尚未返回的A生命周期动态gate。已实读A新专项初版并提醒其operation/disposing早登记rejection及缺少close计数/gate范围，A owner自行完成。

B已回交实际源码有限复签：原port闭包exact writer、required真实localRelease、四action事实路径及完整drain无新增有限接口/等待环阻断；最终URL补签在途。D实际selection来源/scope复签、A对E源码互审及A生命周期动态出口仍待回交，不能仅用锁前合同签名当实施验收。后续回交在本节补记，不重跑已绿例。

结论仅为E授权写集实现及上述操作专项/严格类型已通过。官方peer、远端效果exactly-once、真实provider、完整外部互通及全P0-27仍缺证；未安装、commit、push或部署。旧goal blocked工具限制沿§27，不替换goal或假complete。

### 最终窄补验与有限复签回交

补齐锁内操作门禁尚缺的真实宿主链：INPUT_REQUIRED send→AUTH_REQUIRED query保持waiting/零terminal消费，随后显式query COMPLETED→同consumer新query refs只返回already_consumed，原JSONL仅一条a2a_terminal_consumed、零subagent_completed。只运行新例`--test-name-pattern='INPUT and AUTH'`，session93022/chunk`e99c36` exit0、1/1；生产无再改。末次同上E四生产入口+全部新专项递归strict，session84802/chunk`656824` exit0。现为**7项distinct分批通过**，非单次全7回归；没有复跑其余green。

B已实读最新URL规范化，确认clone→URL.href→原constructor validate→freeze使Factory/adapter/finite binding同源，所审finite/drain源码无剩余具体阻断；B表保留初败、各批及URL反例修后出口，不代跑。D已实读并落D.md:475起来源/scope有限复签，再有限接收`2eaafa`/`261509`，无所审具体局部阻断。两者结论均不升级完整生命周期动态门禁，A新专项/互审尚待原owner回交。

### A实际源码互审回交

A直接回交已只读E helper全文及Registry generation/Resources selection冻结、URL规范化、runtime.a2a真实注入；query持久准入和观察两步无具体阻断，A/E实际源码互审至此齐。A另披露此前误代跑E当时5项`d4118a` exit0，只视为当时快照，不替代E最终7项各自原执行出口，也不累加新distinct或据此重复测试。

A动态仍在进行：首lifecycle失败`dae85f`归因fixture env缺PILOT_HOME混入全局modules，次`51c59b`为fixture误期待operation reject（实际abort返回有限unknown），原owner已修。A当前扩至before-writer/admit/observe/consume持gate、close spy、maintenance早abort、HTTP body取消、max8/snapshot共6项，dynamic/strict尚在途，configure/publish/recreate失败门仍未完成；Factory strict `7ff27c`及显式复验exit0仅按A回交记录，不冒动态通过。E现场核到上述gate/close/maintenance断言及PILOT_HOME已落源码，未代跑、未代poll其运行session，未改A写集。整体生命周期验收仍待A原owner准确出口。

### A gate/回滚/active最终断言有限复签

A随后直接回交实际批次：首6项session48190/chunk`902696` 6/6、strict8453/`2cc480` exit0；configure/assembly/publication/recreate成功与失败/recover新增6项78329/`9d8a87` 6/6；真实active submit早abort及一reject不短路另一gate新增2项42352/`88da86` 2/2，strict76269/`731d10` exit0。累计14个distinct分批通过，非单次full14。active初fixture错误signal/input type对应strict96337/`982be2` exit2和中止dynamic87329/`f41109`均保留，不计通过。最后新增listener注册失败1项、最小旧2项及最终strict尚在途。

E本次实际读A专项全文和Factory composeDisposer/publish/private controller，所审当前gate及回滚源码无具体局部阻断：

- before-writer/read、admit、observe、consume四阶段各持真实writer gate；dispose后同步拒新，maintenance在gate释放前已abort、close spy仍0且dispose未结束；释放后全Promise及close完成。HTTP body gate未释放时dispose能通过真实fetch取消，finite保unknown，非把unknown当远端取消确认。
- configure/assembly/listener/publication注入仍从原prepare结果进入真实create；未发布a2a，零HTTP、writer最终close、原configured release在适用分支恰一次，assembly/listener/publication取得的Handle最终disposed。listener新增源码已读，动态尚未接收。
- recreate持旧observation gate期间新storage尚未创建，旧Handle draining；释放旧operation并完成旧Handle.dispose后才出现第二storage，成功新Handle有port/独立writer，新configure失败明确reject，不重建旧live。
- recover准确原source/read也被early drain覆盖，close须等读取完成且不增加HTTP。active路径用真实Handle.submit及受控loop runner，早abort在独立A2A gate释放前可见；这证明Handle取消顺序，不声称真实model调用。
- 双操作中第一admission失败后，另一操作gate未释放仍不得close；释放后原失败保留、dispose可reject但Handle仍disposed，`Promise.allSettled`没有因一失败跳过其余drain。max8与调用快照断言在原host入口，未另建历史/业务registry。

本复签仅为E实际源码/断言审查并有限接收A原执行者上述出口，未代跑A测试、未代poll其session或修改A写集。末项listener、最小旧例及最终strict仍待A准确出口，官方peer/provider/全P0-27边界不变。

### A最后出口与E有限互签收束

A最终直接回交：listener注册失败新增1项session3478/chunk`882f3b` exit0、1/1；最小旧resume ownership/rollback两项29865/`045cca` exit0、2/2；最终入口strict52261/`91571f` exit0。A本批累计15个distinct按6+6+2+1分批通过，非单次full15；两项最小旧例单列，不叠加新专项计数。A声明生产自初版无后改、全部exec已退出；tracked空白`35b5f1` exit0、新spec no-index `08b900` exit1无诊断，按原执行者出口有限接收。

E再次实际读取新增active submit、failed-drain、listener三门及最终Factory composeDisposer/publish/controller：active runner使用准确`input.execution.abortSignal`，取消可在独立A2A gate释放前观察；failed-drain仍等待另一gate后才close并保原reject；listener注册抛错后staged host stop、原configured disposer保留，未发布port、零HTTP、原release一次且Handle disposed。所审实现/断言无剩余具体局部阻断，A/E有限互签完成。E未代跑、代poll或修改A生产/测试，仅本表补记并交协调。结合E七项分批通过及B/D有限源码复签，本轮约定宿主装配的局部证据已齐；不据此升级官方peer、真实provider、远端效果exactly-once或全P0-27验收，未提交推送部署。

B最后直接回交已完成A最终Factory及全部15项有限复签，并再读active submit修后、failed-drain及listener失败三门：exact finite receiver、真实release、早listener取消与完整drain、单reject不短路、注册/发布回滚无剩余具体B阻断。B表已收A的15distinct分批及最后`882f3b`、`045cca`、`91571f`出口，确认A exec均退出，未代跑，仅文档。E据此补齐B对A实际最终实现的有限复签接收；不新增测试计数，不将分批记录称full15，不改变上述外部验收边界。

D最后直接回交已核最终Factory配置/scope/recover门及A正式表，D.md:505有限复签所审范围无具体阻断：exact writer/原OneShot receiver、显式八字段binding与单action、同Handle只读发布、recover必填真实release并走原finite loader均落实，E的URL同源规范化沿前签。D按A原执行者表有限接收15distinct分批6+6+2+1及最终strict52261/`91571f`，并收A对E七项/URL源码互审；此前D等待A状态由此补齐。D仅文档、未代跑/查询，check`8d0293`无诊断、差异exit1。A/E互审及B/D对最终实现的有限复签全部回齐，不据此称全生命周期独立审计或扩大外部验收。

## 29. 09:32 条款与日志收口复核

本节更新历史§3/§4的候选状态；仍仅E表文档writer，不修改生产、测试或phase1生成盘点，不重复旧green。当前真实工作树沿§28，Desktop checkout不写。旧goal本轮实际查询仍phase1 objective、blocked，tokensUsed5785449/timeUsedSeconds11576，remainingTokens/completionBudgetReport均null；不替换或假complete。两个内部catch helper已获用户批准并已存在，继续复用。

### 29.1 A2A-T1 卡片激活最小短合同（待协调锁生产）

现场原签名为`A2AClientAdapter.readCard(input: CallInput): Promise<CardOutcome>`；`CallInput={call:LocalIdentity,operationDeadline:string,signal?:AbortSignal}`。`CardOutcome`含原call、固定binding、独立`localRelease`及available(snapshot.binding/card)或unavailable(failure)。原constructor只校验、复制固定binding/scope/credentials，不做IO；`readCard`须独立card scope，GET固定cardUrl。原validCard已核同固定endpoint/JSONRPC/1.0/无tenant接口和不支持required extension，未核宿主文本模式。request首await前登记pending；dispose同步closed并abort，await原IO及真实release，unknown/reject拒绝清理成功。deadline和signal都取消IO，但不承诺不响应abort的实现有限退出；dispose本地释放不证明远端取消。

本轮实际只读固定proto提交`173695755607e884aa9acf8ce4feed90e32727a1`，HTTP200：AgentCard.defaultInputModes/defaultOutputModes是标准媒体字段；AgentSkill.inputModes/outputModes可覆盖defaults；AgentCapabilities只列可选streaming、pushNotifications、extensions、extendedAgentCard，**没有query/cancel能力布尔位**。当前selection允许send/query/cancel/followup，均一次JSONRPC，streaming/push/extended card不是本profile必需，缺省或false不能据此拒绝。基础方法实际不可用仍由后续标准RPC错误返回unknown，不伪称card证明远端执行成功。

E拟唯一原`src/cli/SessionA2AOperation.ts`追加以下纯组合，不新文件/registry、不改selection来源或公开port：

```ts
export async function verifySessionA2AActivation(input: Readonly<{
  client: Pick<A2AClientAdapter, "readCard">;
  binding: FrozenBinding;
  operations: A2AHostSelection["operations"];
  call: CallInput;
}>): Promise<CardSnapshot>;
```

helper await原readCard，unavailable、localRelease unknown、八字段binding不一致或模式不兼容均拒绝，不调用send/query/cancel/followup、不写admission/observation/finite事实。若operations含send或followup，本profile实际请求只text/plain且acceptedOutputModes只text/plain，必须有兼容文本输入输出声明：空skills沿defaults；非空skills至少一个skill的有效input/output模式（非空override优先，否则defaults）同时含text/plain；出现提供了但非字符串数组的模式声明拒绝。这个判断是本宿主固定文本profile的兼容门，不代表选择/授权某skill，不以两项默认模式覆盖所有skill例外；只有query/cancel的selection不额外要求文本模式。card不赋scope、不增加selection.operations、不改变endpoint/cardUrl/credentials，不新增streaming要求。返回CardSnapshot只供构造内部校验，不发布到业务outcome或持久facts。

A唯一原`src/cli/ProjectSessionFactory.ts`新增私有`verifyActivation():Promise<void>`：完整Handle已构造但尚未publish时，在staged状态一次调用；原host active Set首await前登记完整校验task及card-only client（同八字段binding/原credentials，scope.operations仅card），再调E helper。校验成功后仍须await原memoized client.dispose、重查Handle active及host staged，才同步原publish/activate。early listener stop同步abort，drain实际等待校验及清理；校验本身不得等Handle.dispose或自身drain。失败先完成card IO清理，再交原create/recreate catch await已取得Handle.dispose和原rollback；原错误与独立cleanup错误均保留，不先close writer。recreate仍旧releasePrevious完整结束后才新card IO。

构造没有caller signal参数，不能声称已接外部取消API。拟A在verify入口创建真实host行政调用身份：projectKey/sessionId取原固定binding；turnId使用`a2a-activation:${generation.generationId}`明确标为构造标记而非真实模型turn；operationId为本次原host生成UUID，不从card/模型取。该call只用于card scope与日志，不进业务facts/consumer。deadline由A私有固定常量`A2A_ACTIVATION_TIMEOUT_MS=30_000`在本次verify入口计算ISO时间，signal为原host新登记controller；不读取凭空的配置字段，不扩create/recreate公开参数。过期拒绝，Handle listener是实际接入的本地关闭取消路径；有限deadline不冒称任意peer必定有限drain。

候选准确写集：E原`src/cli/SessionA2AOperation.ts`、新增`tests/cli/E-phase4-a2a-card-activation.spec.ts`及本表；A原Factory、新增`tests/cli/A-phase4-a2a-card-activation.spec.ts`及A表。E专项核原adapter真实localhost GET、原卡片结果与文本/标准可选能力/绑定拒绝；A专项核真实Registry→Factory发布门、held GET/关闭/deadline/失败release/回滚和replacement顺序。旧host fixture因GET准入实际受影响时由各原owner只更新受影响fixture并定向，不重复全部旧green。缺卡/错接口/缺真实必需模式均**零四业务POST，允许一次真实GET**；好卡验证并清理完成后才有只读port，同原binding与action。上述为短合同待A/协调锁，尚未实现，不以primitive十四项或原host七项证明此门已通过。

### 29.2 ACP十一类当前结论

权威为phase0 P0-26及`src-c-acp-acceptance-gaps-14`至`-24`、ACP合同§1–6；下表原出口均来自前文正式批次，不在本轮重跑。表中“已实现”仅指列出的本地profile，不等于官方client互通或全资源成功receipt。§9准确为9个distinct分批（非旧在途摘要的8项）。

| 原来源 | 实际符号与当前行为 | 原始最小出口/当前未完格 |
| --- | --- | --- |
| 14 initialize/stdio；ACP§1/3 | AcpGatewayAdapter.initialize仅协议1；AcpStdioTransport.receive分request/notification、精确id/单response；pilotdeck-acp直启先把console转stderr再动态建root | §16 transport16 distinct分批、最后strict57792/687f6e；§17 CLI真实子进程new/initialize 52872/4aafea及输出受影响8ec573。已实现本地stdio；官方参考client、跨平台外部缺证 |
| 15 new/rollback；§2/3/5 | adapter.admitSession→Gateway.prepareSession→原Factory→Registry.prepare ACP/MCP；成功才publish连接binding；绝对cwd/无额外roots/上限128 | §7原9/9 session86503及cleanup修后1/1 session5707、strict86494；§13 prepare/dispose门。已实现真实宿主+受控MCP Port；非真实MCP子进程/模型 |
| 16 prompt唯一提交；§3/4 | projectAcpPrompt整批校验text/resource_link，引用不读URI；adapter.prompt首await前active，execute同次submit一次、同session busy/跨session独立 | §8内容10distinct分批、66401d受影响2/2/strict41515；§9 adapter9distinct分批/strict5351b7。已实现；image/audio/embedded整次显式拒绝，零部分submit |
| 17 updates/tool；§4 | GatewayAcpContentProjector caller cursor按真实run/block/tool/timeline，预算及gap显式失败；execute顺序await send后才response | §8/9纯映射与发送门；C最终内容复签。已实现受支持text/thinking/tool preview；结构化diff/附件及身份不足流显式unmappable；不造raw output或完整性 |
| 18 permission；§4 | 原准备事实+list/decide/reconnect/exact cancel齐才canPrompt；event.requestId在live列表核真实toolCallId，单次allow/reject、remember:false、回后重查；迟答无effect | §12权限10distinct+prepare新增2分批、最终strict4975/a623de；B/D修后签。已实现本地原Hook/Bus/Permission/Tool链；标准wire权限client及真实timeout缺证；callback须响应signal settle |
| 19 cancel/completion；§3/5/6 | notification cancel零response；adapter.cancelActive缓存原取消；Gateway.abortTurnWithConfirmation精确run/fence，normal_path_completed且实际aborted才cancelled；自然success drain后end_turn | §11 Gateway/adapter11distinct分批、7202d4及最终strict68385/adb5c6；B两尾窗P2关闭。已实现限定normal path；timeout/unknown保持隔离，不证明全部旧资源释放 |
| 20 failed/unknown/disconnect；§2/5 | execute对status/error/unmappable/发送失败/后续throw拒成功且uncertain禁复用；transport EOF停止读并wait实际handler/update/adapter；原run事实不自动submit | §9 success后throw、§13 dispose6distinct/strict553d94、§16 EOF/破输出/held write、§17 SIGTERM/EPIPE原出口。**实现缺口：transport业务错误统用-32000且无data.pilotdeck，见29.5**；SIGKILL/外部双端/远端effect缺证 |
| 21 load/resume；§3/4/5 | initialize loadSession:false；receive allowlist不含session/load/resume，带id统一-32601；无history映射/回放入口，不恢复旧permission Promise | 显式不支持load历史，不能拿原Gateway.resumeSession或A纯reader作ACP load完成。§16通用unknown method用`missing`断言-32601/零submit，**尚无load专名动态断言**；可在29.5同transport专项加拒绝矩阵，无需开启load |
| 22 session MCP；§5 | parseServers仅stdio绝对command/唯一name/env；strict原start+逐server discoverTools全ready、同报告固定schema，exact注册/lease回滚 | §7真实Gateway准备9distinct及cleanup修后，D官方MCP SDK InMemoryTransport4distinct独立分批。已实现本地准备；http/sse显式不支持，不把成功零tools等于发现失败；真实子进程未验 |
| 23 optional/client execution；§3/4 | capabilities关闭image/audio/embedded、MCP http/sse；sessionCapabilities:{}，authMethods:[]，canElicit:false；无client fs/terminal调用 | §8全输入拒绝、§12能力实际装配、§16无效params零submit。显式不支持load/resume/list/close/delete/fork/set_mode/set_config_option/authenticate等未发布方法（request为-32601，notification零response）；专名矩阵待补，不拿宿主能力冒ACP协商 |
| 24 stop/drain/dispose；§2/6 | adapter.dispose同步closed/捕获active+preparing，独立cancel、真实finished/confirmation后才exact close；transport.stop全handler/write gates；CLI最终原root释放一次 | §13 6distinct分批/553d94；§16最后affected4/4 863679、completed新增55745a、strict687f6e；§17 CLI10distinct分批/strict50373d。已实现限定本连接/借用root边；无响应callback/abort不承诺有限drain，日志缺口另列 |

当前stopReason只发布end_turn/cancelled。没有可靠token上限、模型请求次数、agent refusal来源，因此max_tokens/max_turn_requests/refusal不推测；这是profile边界，不用自造枚举补齐。未支持媒体不能静默丢失后宣称完整。

### 29.3 A2A-T1–T5、四场景与发布范围

权威为phase0 P0-27、`src-e-coverage-50`至`-54`、ME authority-a2a:433–451。固定规范及本地profile沿§29.1。

| 原条款 | 实际符号/证据 | 当前结论与未完格 |
| --- | --- | --- |
| T1 card/endpoint/protocol/scope、缺必需能力拒激活 | 原adapter.constructor/readCard/validCard已实际GET固定card并核接口；ResourcesBundle深复制/URL.href/冻结，Factory固定八字段binding与单action。primitive14distinct及strictc3645b、host7distinct及strict656824 | **原host没有实际card准入，属实现缺口**。§29.1已获锁并开始E helper实现，A发布前接线在途；不能以primitive存在或新helper5项就称宿主T1通过。card无授权/重绑能力，无query/cancel伪字段 |
| T2 本地call↔context/task、当前与最近确认 | adapter send/query/cancel/followup独立call/originSend/target；A原A2AObservation admission/observation完整commit+refs；SessionA2AOperation.query准入→HTTP→append；原reader纯冷恢复 | 已实现同task多次本地操作、未知保旧确认、跨session/generation拒绝，§20原8distinct、§22send9、§24cancel10、§26followup11及§28host7均分批。A原facts两task精确冷读覆盖存储隔离；**同context多task的完整宿主交错动态尚无专项出口**，不把一对一fixture升级完整多对多验收；不新增第二mapping store |
| T3 不可变内容/来源/增量/不支持明确 | mapA2AMessage复制text/URL reference及真实message/task/context；mapA2AArtifactUpdate纯保append/lastChunk，remote usage unavailable；adapter直message实际调用mapper | 纯映射已实现且有§14原专项；send/followup只text input，raw/media/data显式拒绝。**task.artifacts/history仍原有界TaskSnapshot，不是已接产物转换/finite交付；artifact stream未接线且本profile明确不支持**。pure mapper不证明运行中产物链完整；C沿实际mapper→adapter→finite另复核，不能仅以缺官方peer解释本地未接线 |
| T4 单一retry、query/cancel确认、等待 | 原prepare execute缓存同Promise，一次HTTP+一次append；显式query原task，cancel仅CANCELED确认；finite原OneShot.consume，INPUT/AUTH waiting、terminal原事实单消费 | 已实现§22/24/26及§28 e99c36等待→query→新refs单消费；原错误/append unknown不重发，taskId未知无query目标不补send。无自动poll/auth retry/stream/resubscribe，逻辑send owner为host；远端effect exactly-once与官方peer缺证 |
| T5 启动/断连/卸载/替换及两端 | Factory staged、early listener同步stop+handle.abort、track全prepare→append→finite→dispose、allSettled drain；recreate先旧release；adapter.dispose只本地IO | A15distinct按6+6+2+1/strict91571f，E/B/D有限源码签；见四场景下表。host-only局部实现有证据，card新增边仍待A；本地release与远端终态分开。无官方peer/provider/两端真实释放，不称全T5/P0-27完成 |

| 四场景 | 当前本地行为/原证据 | 不得扩大为 |
| --- | --- | --- |
| 启动缺失 | 无selection普通Handle无a2a/零IO；非法selection Resources拒绝。旧host有selection不读card已列缺口，新锁拟缺卡拒该配置构造、不发布端口；E新GET专项与A发布门分记 | 不能以关闭可选能力掩盖有配置但不兼容；不称所有普通session因缺selection构造失败 |
| 运行断连/取消 | HTTP deadline/abort真实fetch+body取消并保unknown/旧confirmation；已知target显式原query；远端CANCELED只有真实CancelTask答复。§19 primitives、§24cancel和A/E原事实门 | 本地abort/dispose不是远端停止；lost send且无taskId不能盲重发，EOF不推terminal |
| 主动卸载 | 同Handle.dispose早stop拒新，真实原controller abort，drain等完整task后原writer close；四writer门/active/maintenance/failed-drain实际断言 | raw session.dispose绕过listener、裸Factory.dispose仅原MCP集合，不能替代已发布Handle生命周期；不响应signal不保证有限排空 |
| 实现替换 | 原recreate snapshot→await releasePrevious旧Handle全drain/close→新storage/新generation；新配置失败不复活旧live，旧binding refs明确拒绝 | 不把旧task迁给新endpoint，不以reload生成新授权/旧远端取消，不恢复旧live Promise |

发布范围仅**宿主可信程序通过原Registry/Factory返回的同Handle.a2a调用的A2A client接入**；未开放A2A server ingress，不引DefaultRequestHandler/TaskStore第二权威库。模型Provider/工具、公开SDK/HTTP/WS暴露未实现且本批不开放；这个host-only/client-only边界不能覆盖缺card激活或缺产物接线。官方参考client/peer未装未跑、真实provider未用、远端副作用与Linux/Windows保持各自外部缺证。

### 29.4 E阶段4 catch增量覆盖（尚未补齐）

本轮只读解析旧phase1 JSON确认以下7个阶段4新文件**全部不在旧E-catch-inventory.json**：AcpGatewayAdapter、AcpStdioTransport、A2AClientAdapter、pilotdeck-acp、SessionA2AOperation及两个纯mapper。未运行会重写三个phase1工件的generator。旧378 AST/853handler/23settlement及人工union382只是旧快照，不能拿unresolved=[]认证新增路径。

对五个有handler新文件执行只读TypeScript AST，得43个catch/Promise.catch/then拒绝handler及4个allSettled（adapter17+2、transport12+1、A2A7+1、CLI6、host helper1；行号为本次读到快照，卡片helper插入后host原query catch后移）。AST仅定位，以下按分支判读；两个纯mapper无handler，Resources selection clone/normalize/type接线无新增handler。原Factory全文件由A独占并在其新增表处理，不能按CLI目录默认归E双计。

| 文件/准确handler或聚合 | 当前日志/等级/关联与原行为 | 剩余最小处置 |
| --- | --- | --- |
| AcpGatewayAdapter:144/156/194/206/239/241/261/269/280/309/321/327/345/366/369/371 | 各路径已有logCaughtError，默认/显式warn；多数sessionId，执行路径含runId，权限含requestId；仍保uncertain/deny/cancel/throw。permission response在signal已abort仍先warn | 不能统一说取消等级正确；最小按真实controller.signal.aborted且同次取消才debug。纯异常保持warn，补已有准确run/request字段，不猜未验证身份 |
| 同adapter:197 cancelActive catch | 只标uncertain重抛；194的独立cancellation.catch有日志，但本catch未明确记录，不能仅假设上层 | 原cause+sessionId/active.runId明确safe helper；不改confirmation/错误身份 |
| 同adapter:395内allSettled拒绝consumer；410外聚合 | 内层三task拒绝只push原reason，外层只有closing/preparing自身reject才warn，无本地同层完整覆盖；外层已有acp.connection.close但缺可用session上下文 | 内层每原拒绝明确诊断；外层补准确来源标签/已有session但不新造ID；不把ordinary safe=false分支当catch、不改聚合或close政策 |
| AcpStdioTransport:146/164/193/200/277与121 | parse/envelope debug；request/handler/write/shutdown warn；request/handler仅method，已有request id/session字段未传。已用safe helper，stdio stderr | 异常关联可补已验证request id/session，不dump params；不得由错误日志增加response/自动retry |
| 同transport:95、239、244、280、297、315及302结果消费 | completed空catch；permission send/error send/writeTail只fail、stop同步dispose catch只Promise.reject、末then reject只reject/failConnection；allSettled只聚合无逐失败日志。fail().stop().catch日志只覆盖该调用路径，显式stop/completed不必经过它 | 所有上述handler明确安全日志，per-result保原reason；底层error callback已有诊断可复用但需逐路径确认。保同shutdown/completed与全gate等待，禁止在handler反等stop |
| A2AClientAdapter:195/229/264 | append unknown已有warn原cause，无已可用call/session/turn/operation字段；原结果仍独立unknown | 补准确捕获call字段，不dumptarget/credentials/request |
| 同A2A:493/507/512/518、530结果消费 | reader.read只记readFailure重抛；perform仅安全分类；cancel仅判同readError或localRelease unknown；releaseLock无名catch；dispose仅汇总reject/unknown。均未明确日志 | 逐handler用原cause safe helper只取安全name/code，signal/deadline可可靠识别则debug，传输/清理失败warn；同read error取消为预期清理可debug但路径仍明记。保原safe outcome不存raw fetch异常、不改变read/cancel同一错误特判或释放/重试 |
| pilotdeck-acp:37/54/56/60/64/75 | 两stop空catch，run/stop/root只收failures，直启末catch console.error原cause但无防失败；被import的runAcpCli未必有该直启日志 | 均改既有safe helper/准确操作标签；预期signal本身不是失败等级依据，实际cleanup失败warn；stderr、原Aggregate/exitCode/一次root释放不变，不假设终端catch覆盖被import调用 |
| SessionA2AOperation原query append catch（本次前:49） | 已warn原cause，缺operation.call原关联；原observation_unconfirmed、finite结果未改 | 补原session/turn/operation；卡片新helper无catch，A staged track owner负责失败/清理日志，helper不创造吞错路径 |
| 原SessionMcpRuntimeBundle:62/64/140/142/181；ProjectSessionRuntimeBundle:735/738；Registry ACP prepare:1485/1489；InProcessGateway.prepareSession:2122 | 当前逐catch已有原safe helper、session关联，MCP与bundle按可靠AbortError/SidecarAbortError debug否则warn；Registry/prepare统一warn。strict清理仍保原Aggregate或原fallback | 本阶段触及接缝已实读；Registry/prepare取消若不能可靠确认不猜debug。该行不代签D原Runtime/Client，D已独立锁增量日志 |
| Gateway取消确认新增pump catch及原受改finally | gateway.confirmation.pump warn原cause+session/run；同次await pump/guard catch有debug与confirmationFailed标记，原status失败warn；日志不改变unknown门 | 只核本阶段新增/改动接缝；debug guard/pump拒绝是否全为预期取消未获动态证明，最小按真实原取消信号/异常分类进一步核，不凭旧fence完成就称等级正确。其他历史Gateway handler不在本轮全重审 |

原`src/composition/catchLogging.ts`已实读：保护error.name/code访问、只允许规范name/code和字符串关联，不dump message/stack/payload；RuntimeObservation或注入logger失败后固定stderr兜底，stderr再失败为终端不可递归catch，保业务原错。SDK独立helper沿旧批准保留；本批未触SDK，也不认证旧全域动态。CLI stdout只JSONRPC，helper固定stderr；直接CLI console.error末catch仍列缺口。日志sink失败不得覆盖业务异常或改变unknown/取消/清理/重试/commit语义。

E日志候选准确写集为原AcpGatewayAdapter.ts、AcpStdioTransport.ts、A2AClientAdapter.ts、pilotdeck-acp.ts、SessionA2AOperation.ts及新增`tests/adapters/acp/E-phase4-catch-logging.spec.ts`、`tests/adapters/a2a/E-phase4-catch-logging.spec.ts`、`tests/cli/E-phase4-acp-cli-catch-logging.spec.ts`；必要原Gateway等级仅在上述具体catch确认后再单锁。卡片锁不授权本批这些日志生产修改；新增专项只覆盖实际遗漏路径、等级/原关联/原cause与sink失败隔离、原unknown/等待/stdio，不全套旧green。phase1机器表与跨owner Factory转交待协调统一锁同步，本节是明确增补清单，非全项目认证。

### 29.5 ACP业务错误码最小单文件提案

原合同`docs/architecture/acp-integration-contract.zh.md:115`明确：标准parse/envelope/method/params保-32700/-32600/-32601/-32602；未有对应官方应用项用**1000**，`error.data.pilotdeck={code,runId?,...核对宿主标记}`；**-32000是ACP需要认证**。现场原AcpStdioTransport.receive:197–198将所有非INVALID_PARAMS原异常统用-32000、无data，包括session_busy/result_unknown/unsupported_content/CAPABILITY_UNAVAILABLE，故是具体本地协议缺口，不是只缺外部client。

建议E唯一原`src/adapters/acp/AcpStdioTransport.ts`窄修sendError可选data及receive映射：标准参数错误仍-32602，普通业务故障1000，安全命名空间带允许的原code、已知runId及需核对宿主布尔信息；不dump cause/message/params，不新增stopReason/tool status，不要求client理解该自定义诊断才能工作。只有确实认证缺失才用官方-32000，当前authMethods:[]不从普通异常猜认证。新增验证沿原`tests/adapters/acp/E-phase4-stdio-transport.spec.ts`受影响分类case和最小新例，断言busy/unsupported/unknown为1000+data、原run可核对/无重submit、标准四码不变；顺带补session/load及已声明不支持方法的-32601/零业务调用专名矩阵。不打开load、不扩adapter/domain接口。原错误可能没有runId时省略，不伪造。该提案已交协调，**尚未获transport生产锁，本批未改**。

### 29.6 卡片E实现与本批出口

README随后追加正式卡片实施锁，A已接受§29.1并先完成其日志窄修后顺序接Factory。E已在原SessionA2AOperation.ts实现上述准确helper，无新增catch/业务事实；原E host操作专项仅加独立GET fixture，四业务POST原计数不混GET，尚待A接线后定向原Registry选择一项。

新专项`tests/cli/E-phase4-a2a-card-activation.spec.ts`真实原adapter+localhost GET：首轮命令`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsx --test tests/cli/E-phase4-a2a-card-activation.spec.ts`，session55351/chunk3f151c输出5/5，通过后实际收取chunk1550ee exit0；递归strict沿既定flags、入口原helper+该spec，session96904/chunk00f114 exit0。所有E启动exec均退出，无测试初败。

五个distinct涵盖固定GET及不可变卡片/无业务scope、404/错endpoint/version/required extension拒绝、文本defaults/同skill override/分属两skill不拼能力/query cancel无伪flag、localRelease unknown与outcome/snapshot八字段不符、持真实body未settle直到signal/期限取消后才清理。release unknown/八字段冲突为明确注入CardOutcome的边界专项，不冒充真实reader cleanup故障；其余GET/abort/deadline走原fetch。helper不持有client.dispose，A须验证真实发布与清理门；此5项和strict只证明E helper，**不预记A宿主T1通过**。本轮无官方peer/provider、安装、shared dist、提交推送部署，阶段4未宣布通过。

### 29.7 卡片最终宿主互签与受影响出口

A已顺序完成原Factory card接线，原执行者表回交：新13个distinct按首11（session20105/8aad54）+新增2（34350/3e18b8）分批通过，最终新card/新日志/原lifecycle三入口strict88547/ad220e exit0；必要GET适配的旧lifecycle只3项6354/4378ed、旧日志只2项79377/590cd5，均exit0，不累加新card数、不声称full13。原assembly.failed直接publish抛原assembly.error，不先verify遮原错且零GET；30秒deadline测试推进时钟核到期门，未实际等待30秒，短期限body取消由E真实原fetch专项另证。

E本次实际只读最终Factory create/recreate、private verify/track/stop/drain及A新card专项全文，**所审本地card发布/清理/rollback范围无剩余具体阻断**：完整Handle尚未发布时登记card-only整task；同原八字段binding/credentials和真实行政call，不写业务事实；readCard/release通过及memoized dispose实际完成，state/Handle再核后才publish/activate。原early listener关闭持body及cleanup门时不提前close，迟到available拒激活，失败不反等Handle.dispose或自身drain，外层原rollback保原错误与独立cleanup。无selection零GET、replacement先旧Handle完整release再新GET；卡片不赋四action权限、不重绑endpoint。release unknown/清理拒绝为明确方法包装注入，不升级为真实网络清理故障。

E只运行原操作专项受GET影响的`--test-name-pattern='actual Registry selection'`一项，session70007/chunkaec27c exit0、1/1；该fixture独立cardRequests断言恰一次/card GET，原非canonical URL/冻结credentials/send→waiting/四业务POST计数仍在，未全跑旧7项。最终原helper+新card专项+原操作专项联合递归strict session57172/chunk8f35a2 exit0。所有E运行session均已实际收取退出；原helper/新card spec/原操作spec全文no-index空白检查c519bd/3424ab/063394均exit1无诊断，仅新增差异。

A已实际读E helper与5新专项并回签无所审具体局部阻断，原5/5及strict00f114按E原出口接收；E向A回交上述原Registry适配与最终strict，A/E实际源码互签齐。D直接回交已读最终Factory/helper/原adapter与A新专项，D.md:565有限来源/scope复签无所审具体阻断，接A13distinct分批/ad220e且未代跑；D checka7fd68无诊断差异exit1。B新增等待边有限复签已请求，尚未预记。

因此§29.3 T1“原host未实现/在途”的历史状态更新为：**本地host发布前card激活门已实现，E5新项、A13新项分批和必要旧定向、最终strict及A/E/D有限签已齐，B新增边待回交**。不升级官方peer互通、真实provider/远端释放、公开模型/SDK发布或全P0-27/阶段4通过；§29.4日志未覆盖与§29.5错误码提案仍为未修缺口，未借card锁改transport/adapter/CLI生产。

### 29.8 B新增边回签及E日志窄修正式出口

B已直接回交并落B表末：实际读E helper及5新项、A Factory及13新项，helper无writer/finite/四动作/retry/dispose；A首await前track校验+memoized dispose、early stop/drain无反等、原exact OneShot闭包/writer不变，所审等待/原结果范围无具体阻断。有限接收E5/5 1550ee、strict00f114、原Registry1/1 aec27c与最终strict8f35a2，A13按11+2/ad220e，不代跑。卡片A/E互审与B/D新增边有限签至此齐；不扩大外部验收。

协调随后在README正式锁§29.4五原文件/三新日志专项及§29.5同transport/原stdio专项，覆盖前节“待锁/未改”的历史状态；本批未取得原Gateway新增写权，未修改Gateway。生产只沿既有safe helper：

- ACP adapter cancelActive本层catch明确warn/原cause/session/run；内层active allSettled逐原拒绝warn/session/run，外层closing聚合按原index对应session（准备项未知身份省略，不伪造）；permission response只有原signal已abort且error严格为signal.reason时debug，其他warn，补run/request。
- ACP transport补completed、permission/error delivery、writeTail、同步adapter.dispose catch、allSettled每失败、末stop拒绝的明确warn。request/handler补已校验method/request id及提供的sessionId关联；未将关联字段当新授权。原shutdown/completed同Promise结果、异常聚合、handler不反等stop、队列全等待保持。
- A2A adapter七catch全部明确日志：三append未知warn并补captured.call；reader.read与perform仅实际controller aborted时debug否则warn；cancel原same-readError为预期清理debug，独立失败warn；releaseLock原cause warn且仍安全localRelease unknown；dispose逐原reject/unknown诊断。safe helper只取name/code，outcome仍不存raw fetch异常，不改变same-readError特判、原signal/timer、重试或远端确认。
- 原host query append catch补operation.call；CLI两个stop catch及run/finally各层补warn，直启末catch改safe helper取代无保护console.error，stderr约定/exitCode/原错误/一次root释放保持。普通信号不意味着cleanup故障可降debug。两个批准helper自身未改，不新加日志后端或stdout。

原43 handler/4 allSettled位置仍为五新文件快照（无新catch）；每一位置现有本地明确日志或既有safe出口。底层helper保护字段访问和终端不可递归catch沿29.4。新card helper无catch，Factory日志仍A整文件独占。本节只覆盖这些阶段4增量，**没有重新生成旧phase1机器清单，未复审旧全域/未改Gateway的等级争议，不宣称整个项目日志完成**。

新日志测试准确路径为`tests/adapters/acp/E-phase4-catch-logging.spec.ts`、`tests/adapters/a2a/E-phase4-catch-logging.spec.ts`、`tests/cli/E-phase4-acp-cli-catch-logging.spec.ts`。命令Node22清NODE_OPTIONS、pnpm exec tsx --test相应入口；strict沿原ES2022/NodeNext/noEmit flags。

| 原执行出口 | 准确结果/失败保留 |
| --- | --- |
| 首三新入口chunk60e609 exit0；首strict session35161/fa2c7f exit0 | 首9/9。真实read/cancel同错误与release锁失败走明确Response/reader fixture；dispose pending聚合与adapter私有closeBindings为明确接缝，不冒官方peer或完整Gateway动态 |
| 新独立cancel、delivery、signal-stop三项session38208/d4ac31 exit1 | 2过1失败：新tail测试误期原send直接抛底层对象，实际原transport包装ACP output failed并保cause；仅修测试cause断言，无生产语义变化 |
| 只失败delivery一项chunka2ad4c exit0 | 1/1，permission/error/tail三分支各明确诊断，shutdown保原包装cause；此前两green未重复 |
| 新native query append与early signal两项session97154/e3dffb exit1 | early signal通过；query fixture误期日志原Error，实际native commit沿原CommitResultUnknownError/AGENT_LOOP_RESULT_UNKNOWN包装。保留首败，不改生产来规避unknown |
| 只失败native query一项session51231/5470d2 exit0 | 1/1，明确记录原包装类型与call关联，remote terminal及finite persistence unknown分开；finite用显式最小consumer fixture，不冒原OneShot整链 |
| 旧CLI import无副作用/无输出定向chunkf0fcc3 exit0 | 受static helper import影响仅此1/1，不计新日志成绩；未跑旧CLI十项 |
| 最终五入口联合strict session88020/febc87 exit0 | 三新日志+原stdio+原CLI当前递归严格类型通过。此前372470/621821同入口strict也过，最终以febc87为准 |

新日志合计**14个distinct分批通过（首9+后3+后2，失败项修后各1）**，非最终full14，不加旧CLI一项。覆盖logger+stderr双失败仍保原结果/异常、warning/debug可靠分类、safe字段不含private message/headers、explicit stop和completed原共享结果/聚合、active cancel/各原拒绝诊断、independent release unknown、发送fail及CLI signal/早signal/root cleanup。三append send/cancel/followup补关联为同捕获call静态核对，未冒每一handler均独立动态；权限取消级别改动仅严格同reason，其他fallback不变。所有E启动exec已实际收退出。stdio/A2A全文no-index检查4342e8/abedfc差异exit1无诊断，其他文件最终空白另记。

### 29.9 ACP错误码窄修正式出口

同批在日志改动后顺序修改原transport sendError可选data及receive原catch，测试仍原`tests/adapters/acp/E-phase4-stdio-transport.spec.ts`。INVALID_PARAMS沿-32602，其他业务1000；`data.pilotdeck.code`仅原固定允许集合，未知code归request_failed，已存在且安全格式runId才带，缺省不造；requiresHostCheck仅unknown/无分类时true。不转发message/stack/cause/credentials/请求参数，不把普通失败冒-32000认证。无新增stopReason/自动retry/业务domain接口。

准确命令仅`--test-name-pattern='business failures use|load and optional|parse/envelope/method/params'`原stdio专项，session18496/chunk663150 exit0、3/3：新增业务故障1项覆盖SESSION_BUSY/unsupported_content/result_unknown/CAPABILITY_UNAVAILABLE/未知code/INVALID_PARAMS，新增专名拒绝1项覆盖load/resume/list/close/delete/fork/set_mode/set_config_option/authenticate，带id全部-32601且无submit/abort/close、notification零response；旧标准四码分类1项单列不计新增。业务例用transport Adapter fixture直接抛带原runId错误，证明安全转换，不冒每种真实Gateway故障动态；真实adapter缺runId时省略。最后联合strict沿29.8 febc87 exit0。

由此更新29.2第20项业务码实现缺口已修，第21/23项专名拒绝动态已补；load历史仍显式不支持，未打开history回放。日志和错误码两类原出口分别登记，没有为日志补工件整套重跑。官方client/peer/provider/跨平台/远端effect与T3产物运行接线范围仍按原表，阶段4未宣布通过；未安装/shared dist/commit/push/deploy。当前真实goal仍旧blocked限制，不改目标。

最终剩余三原生产、三新日志专项、原stdio专项及本表全文no-index空白检查0d395b/e6a325/1a0c33/7e17c6/3091d5/326321/78da20/ec3d21均exit1无诊断，仅新增文件差异；结合4342e8/abedfc覆盖本批五原生产及测试。已交协调精确写集/原出口请求限定复签，不预记尚未收到的日志/错误码复签结论。

### 29.10 B日志与错误码有限复签回交

B直接回交并落其表末：已实际读五原文件本次相关catch/allSettled、三新日志专项全文、原stdio三分类例及safe helper，所审等待/错误/聚合/排空无具体B阻断，有限复签通过。handler/writeTail/delivery仍诊断后fail、不await自身stop；completed/shutdown保持原结果；adapter原cause/uncertain、A2A同readError特判与独立release unknown、execute/dispose同Promise及全等待不变。query仍分remote terminal与persistence unknown，CLI finally仍transport后原root一次释放。业务1000仅原receive失败出口安全映射、一次send后return，未新增submit/retry/cancel；load及optional继续拒绝。

B按E原出口接收14distinct分批、两fixture首败及修后各1、最终strict febc87，错误码3/3 663150与旧import1/1 f0fcc3单列；未代跑或冒称full14、全日志认证、官方互通。B仅追加组表且空白无诊断。E据此补齐B有限签并交协调，不替代其他owner或协调最终收取，旧goal blocked及外部缺证边界保持；本轮仅本文，无生产/测试或新动态。

D随后按协调指定直接回交D.md:582有限复签：五文件日志安全字段/关联/可靠取消等级、sink失败隔离与stdio stderr边，ACP业务1000/标准四码/九方法拒绝所审无具体局部阻断。data仅固定pilotdeck code、已有安全runId及requiresHostCheck，未知码归request_failed，普通错误不冒认证-32000；认证本身未实现不当已验。helper关联key并非通用白名单，但本批显式调用字段已实际核对；三个append关联静态核及fixture动态边界保持。D有限接收14distinct分批及strictfebc87、码663150 3/3、旧importf0fcc3 1，保留首败、不代跑、不升级官方client/全项目日志；仅D表check29115b无诊断差异exit1。E日志/错误码指定B/D有限签至此回齐，交协调限定收取，非阶段4整体通过。

## 30. 10:02 T3非流式Task产物最小合同（仅文档）

已实读README10:02与C表末T3裁定，以及原mapper、四Task出口、Observation精确refs loader、B原finite：Task原文副本未做产物转换/持久读取，C指出的P2成立，不以关闭streaming豁免。当前仅本表writer，以下签名待A/B/C直接对齐和协调正式锁，不先改生产或测试。E日志/ACP码已限定收取，不再等旧回签或重跑。旧goal blocked限制保持。

### 30.1 E准确投影类型与四出口

E唯一原`src/adapters/a2a/A2AContentMapper.ts`导出已有`PartSource`（必要时只类型导出，不复制定义）及以下准确类型/入口，复用原content/envelope校验与Canonical类型，不套artifactUpdate造chunk事件：

```ts
export type A2ATaskContent = Readonly<{
  kind: "supported";
  taskId: string;
  contextId?: string;
  artifacts: readonly Readonly<{
    index: number;
    artifactId: string;
    canonical: CanonicalMessage;
    parts: readonly PartSource[];
    name?: string;
    description?: string;
    metadata?: Readonly<Record<string, unknown>>;
    extensions?: readonly string[];
  }>[];
  usage: Readonly<{ availability: "unavailable" }>;
}> | Readonly<{
  kind: "unsupported";
  taskId: string;
  contextId?: string;
  issue: Readonly<{ path: string; reason: string }>;
}>;
export function mapA2ATaskArtifacts(input: unknown): Result<A2ATaskContent>;
```

入口前提为原四出口已校验Task真实非空id及可用contextId/state，mapper仍防御校验必要task身份；外层ok:false只表示Task身份不足，四出口既有校验保证正常不触发；合法身份但坏产物用ok:true/value.kind=unsupported，不改变远端状态。原Result类型可export复用，不新造一套错误结构。

合法Task缺artifacts或`[]`为supported空数组，明确只本次响应快照、不称全历史/全产物；artifacts非数组、artifactId缺/空/重复、parts缺/空/非法、raw/data或一项含多个content oneof、非法metadata/extensions均整批unsupported，**不返回部分artifacts**。正常artifact按原数组index保存，同文本不同artifact/part均保留，不按文本去重；PartSource.index为真实parts位置，不造PartID。text及URL reference沿原content纯复制，URL只显式引用不读取；可用context才带，不生成contextId，不加append/lastChunk。name/description/metadata/extensions沿原artifact合法字段复制，metadata token/cost不触observe/本地attempt或usage计账。结果深复制/冻结，与原Task/Canonical输入隔离。

E原`src/adapters/a2a/A2AClientAdapter.ts`：`TaskSnapshot`追加必填`content:A2ATaskContent`；sendOnce/followupOnce/cancelOnce/query四个真实Task分支共用原mapper一次投影，同一投影同时放入snapshot.content与原observation可选`taskContent?:A2ATaskContent`。仅current真实task/known状态可有该字段；message/unknown不造空字段。原query GetTask、cancel CancelTask、send/followup SendMessage仍各一次，无新HTTP。unsupported内容不使已验证COMPLETED/CANCELED变remote unknown，不改dispatch/lastConfirmation/localRelease或重试；raw有界原task快照可继续保留，但不能拿它冒已支持内容。

E原`src/cli/SessionA2AOperation.ts`只沿原query append及send/cancel/followup observation保存已产生的taskContent；不另写事件/自行消费内容，不把caller补入内容交B。query append未知仍保remote snapshot和独立finite observation_unconfirmed；不因内容未知重发。

### 30.2 A原观察与B有限视图签名

拟A唯一原`src/session/events/A2AObservation.ts`四observation checker允许可选taskContent，并核对应current真实Task身份、可用context和投影schema；A原同一observed commit保存该字段，原TranscriptEntry类型引用沿其owner，不新建事件或ledger。旧观察没有字段合法，cold loader绝不补造supported空数组。A原`readA2AObservationFacts/loadA2AObservationFacts`精确source读取后，统一共同顶层必填`contentView`（A导出准确类型），建议：

```ts
export type A2AContentView = Readonly<{
  kind: "snapshot";
  source: A2AObservationSource;
  content: A2ATaskContent;
}> | Readonly<{
  kind: "unavailable";
  reason: "not_recorded" | "observation_unconfirmed" | "invalid_source";
}>;
// 原四分支 A2AObservationFacts 每分支共同追加 contentView: A2AContentView。
```

snapshot内source是本次已校验admission/observation refs，不是新交付ID；content里保真实Task/artifact/part身份，call和四action provenance由source及原facts准确保留。旧无taskContent（含原message/unknown）返回not_recorded；无持久确认/非法source在B原失败分支分别observation_unconfirmed/invalid_source，不造snapshot。A loader只产snapshot或not_recorded，后两种理由供B原失败路径，不要求A吞原校验异常。

B唯一原`src/agent/sub/SubagentProvider.ts`中`A2AFiniteFacts`追加必填`content:A2AObservationFacts["contentView"]`，原`A2AFiniteInput`不接caller内容。原`OneShotSubagentPort.ts`在load准确原facts后、进入release/state/terminal消费之前保存`facts.contentView`，waiting/message/terminal/already_consumed/terminal消费unknown均保该独立视图；load失败/append未知沿原原因给unavailable。unsupported不抹真实state、不阻止原状态单消费；usage仍unavailable，旧report/hook/observer仍0，不将有限内容转换为普通SubagentReport。

稳定归属由完整binding+taskId+artifactId+part index组成，**快照等值**在同binding/task下按有序投影内容结构比较，不把call/ref/state/observedAt改变当内容改变；context由各准确Task校验，新增真实context仍保来源但不凭它另造交付。不同query refs各自保存当次全快照，不自动合并/append、不以新refs当重复交付资格。同内容新refs可读相同正文，后续改变正文可读新视图，旧refs/cold仍旧视图；同refs篡改内容沿原观察完整commit冲突拒绝，不覆盖原事实。返回的是**不可变已保存快照视图**，不执行外部内容delivery副作用，因此不新增content-consumed事件/去重ledger，不承诺内容exactly-once交付。原terminal_consumed只去重原状态消费，既不能吞新query内容，也不能因新query而再消费原terminal。

### 30.3 准确写集与最小新门禁

E候选原`src/adapters/a2a/A2AContentMapper.ts`、`src/adapters/a2a/A2AClientAdapter.ts`、`src/cli/SessionA2AOperation.ts`，新增`tests/cli/E-phase4-a2a-task-content.spec.ts`及本表；纯mapper窄断言可同新专项，不另改已绿纯mapper专项。A候选原Observation/TranscriptEntry及新增`tests/session/A-phase4-a2a-task-content.spec.ts`与A表。B候选原Provider/OneShot及原`tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts`增量与B表。Factory已有完整track涵盖append/finite，无新增生命周期owner或Hook/Registry/Provider发布；C仅内容/usage有限复签。精确命名待对方确认后协调统一，未获生产锁前不编辑。

E新门禁走真实已装配Registry→Handle.a2a/native/localhost：Task含两个artifact/重复文本part/URL，保原序、task/artifact/part来源、输入隔离/零URI读取，实际finite与冷refs读到同正文；COMPLETED带raw/data/坏id/parts整批unsupported而真实terminal/原身份/单消费保持；send/query/cancel/followup四Task出口共用投影，空/缺artifacts合法空，metadata费用仍unavailable。后续query同内容/变内容、已terminal consumed后新refs与旧refs/cold分别可见且无额外状态消费/交付hook/HTTP；不每query制造内容确认。A原commit/伪内容/缺字段兼容/精确冷读及B原所有状态/unknown视图门分别由原owner新增最小断言，失败日志沿既有helper同步纳本阶段。无流式订阅、history全消费、自动poll/retry、外部client/provider安装或旧green全跑。

### 30.4 A/E/B最终短合同对齐（覆盖在途view候选）

A/B直接回交后统一最薄方案，不给原facts再加共同顶层contentView。A唯一导出名称为`A2ASavedTaskContentView`及纯读`readA2ATaskContent(facts:A2AObservationFacts, source:A2AObservationSource):A2ASavedTaskContentView`；union仍为上节snapshot/source/content与unavailable三理由。这个helper不是receipt validator，B必须先成功原load exact refs后传同一个captured source。原facts无refs，故source显式传入；不新建内容receipt/ledger或第二mapper。A的准确测试路径仍`tests/session/A-phase4-a2a-task-content.spec.ts`。

B原`A2AFiniteFacts`最终必填字段为`contentView:A2ASavedTaskContentView`，不采用前文在途`content`字段；`A2AFiniteInput`完全不变。初始unavailable invalid_source，原observationPersistence unknown早返改observation_unconfirmed；load成功同处保存remote validated与`readA2ATaskContent(facts,captured.source)`，再判localRelease/current/consume，后续消费异常也保该view。旧缺字段、unknown/message没有真实Task内容均not_recorded，不复用lastConfirmation造正文。B只改原Provider/OneShot与原finite专项增量，定向pattern为`task content view`，无新专项路径。

A确认taskContent只可跟真实Task current，taskId/context与当前确认一致，校完整投影shape/原序artifact index/唯一artifactId/part index/JSON字段/usage unavailable；旧缺字段保持undefined→not_recorded，不改旧commit。稳定binding/task/artifact/part是来源身份，不是跨快照版本ID：新refs相同identity不同parts允许changed snapshot，不作append或terminal conflict；精确同refs不同payload仍由原commit判冲突。不计算hash、不造view ID。E接受A/B最终命名/读取顺序与全部边界，E类型与四出口签名沿30.1（入口最终`Result<A2ATaskContent>`）；上述写集/测试名已齐，C内容复签与协调生产锁待回交，当前仍仅文档。

A随后作为该类型唯一owner给出最终名称更正：**`A2ASavedTaskContentView`**，`readA2ATaskContent(facts,source):A2ASavedTaskContentView`；覆盖本节交叉消息的`A2ATaskContentView`候选。B字段仍`contentView`，union、读取顺序和无顶层facts DTO均不变。E沿A这次最终owner命名，不保留别名或两套类型，已同步A/B/C与协调。

## 31. T3非流式Task产物实施与原出口

README正式实施锁后，E仅改原mapper、ClientAdapter及新host专项；原SessionA2AOperation已将完整remote.observation交原append，真实链证明无需新增生产代码。另仅给E旧logging专项显式finite fixture补必填contentView，不改变日志生产或原consumer行为。未跨写A/B文件，未新增catch、ledger、事件、内容副作用或网络请求。

### 31.1 实现范围

原mapper新增`mapA2ATaskArtifacts`与`A2ATaskContent`，复用content/envelope；PartSource补原已校验但曾未保存的extensions。合法Task身份下非法产物返回整批unsupported，没有部分artifacts；缺/空为supported空快照。真实task/context、artifactId/index、part index、metadata/extensions及重复文本顺序保留，URL为显式引用且零读取，深复制冻结，usage unavailable。Task身份不足才外层失败。无chunk append/last标记或虚构context/PartID。

原adapter四Task出口各投影一次，同投影置snapshot.content及observation.taskContent；message/unknown不补正文。unsupported不改已验证远端state/身份/释放/dispatch，原观察由原commit保存。新refs同内容只读相同正文，新refs变内容显示新快照，旧refs/cold仍读旧快照；不是外部delivery，不声称exactly-once。

### 31.2 动态、失败保留与strict

统一Node22 PATH、`env -u NODE_OPTIONS`与corepack pnpm。仅新增专项及具体受影响旧例，未跑旧全套。

| 原出口 | 实际结果 |
| --- | --- |
| 新专项首轮session66293/chunkd0b5c7 exit1（启动82caab） | 三项中纯mapper与unsupported/empty两项通过，actual host失败：A part shape未接受extensions，使send观察unknown、finite view unavailable。保留首败；交A原writer修复，不删有效extensions规避 |
| 首strict session68970/chunk20bb38 exit2（启动80bbea） | 仅A175/469对lastConfirmation.remote的类型收窄错误，交A原writer修复；无E类型错误 |
| A修后只失败host session47808/chunk568858 exit1（启动92c484） | 已过send/query，followup准入拒绝：E新fixture漏原合同必需previousConfirmation；只补新fixture followup/cancel输入，不放宽生产验证 |
| 新host修后仅该项session39371/chunkac2d49 exit0（启动9d1e55） | 1/1。实际Registry→Factory→Handle.a2a→native→受控localhost四出口，两个artifact/重复文本/URL/part extensions、原facts view一致；cancel后新query保新正文且already_consumed，重复新query正文一致；dispose后新handle仅card GET，recover旧cancel refs零额外HTTP且旧正文不变；terminal_consumed恰1、subagent_completed为0 |
| E旧logging native query定向session9389/chunk3129db exit0（启动6f8c70） | 必填contentView fixture受影响1/1；remote terminal与append unknown、原安全日志分开 |
| E旧纯mapperordered text and URL定向chunkf16961 exit0 | 受共享PartSource扩展影响1/1；原顺序/引用语义保持，不跑其余五旧例 |
| A修后联合strict session41668/chunk85b2bb exit0（启动11c573） | 新host与E旧logging两入口递归strict通过；host fixture补齐后最终同命令session76899/chunkf3c1a3 exit0（启动60a092） |

E新增共**3 distinct分批通过**（首轮2+失败host修后1），非最终full3；两次host失败原因及首strict失败原出口均保留。新unsupported实际query校raw/data/坏id/空parts整批unsupported并保真实COMPLETED，随后空/缺均合法空快照、原terminal单消费；metadata token/cost仅原文，finite usage仍unavailable。首轮该项初始send遇A extensions未接的unknown，但各受验query均确认且通过，未据此声称初始send已保存；四出口保存由最终host ac2d49证明。

最小命令为新专项`tsx --test tests/cli/E-phase4-a2a-task-content.spec.ts`；失败后仅`--test-name-pattern='actual host persists'`；旧日志仅`native query append uncertainty`、旧mapper仅`ordered text and URL references`。strict为`tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node`加新host/旧logging两入口。无真实模型/provider调用、URI读取、官方peer/client互通证明；localhost只受控本地协议链。所有E启动exec已收退出。

### 31.3 A/B互签与交C边界

E实际只读B Provider必填contentView、OneShot原load exact refs后同处read再判release/current/consume，以及原B新增四项；无新catch/ledger。按B原动态4/4 b6c588、fixture affected1/1 41ecfb及最终recursive strict19c3e7 exit0，所审无具体B有限阻断，已直接回交B最终有限签，不代跑其专项。B首strict仅A收窄及已修自身fixture union失败仍留历史，不能称首轮全绿。

E已读A四checker完整shape/JSON隔离/identity/context/index/usage、pure read helper与六项新专项；part extensions及175/469修复已由E最终strict与真实host确认。A自身六项原出口待owner回交，未先认定通过。待A/E/B最终互签齐后交C内容复核与协调收取；此处不预记C结论、不自关其P2或宣布阶段4完成。旧goal blocked限制仍保持，不恢复/替换/假complete；未安装、写shared dist、commit、push或部署。

### 31.4 最终互签回交（覆盖上节待交状态）

A已回对E最终有限无局部阻断签：实读mapper/四Task出口/新host三项，准确接受ac2d49 1/1、f3c1a3 strict及受影响旧1+1，不代跑。B也回对E最终有限签：实读E§31及原源码，finite内容/等待/状态消费所审无阻断，准确接收首d0b5c7 2过1败、568858 fixture再败、ac2d49修后1/1、f3c1a3及旧1+1，不冒full3。

A原owner最终补交：新7 distinct分批全过，非full7；首bb2d07 5/6与018cc6两次fixture失败（缺previous、原followup来源为终态）保留，修fixture为INPUT_REQUIRED后e57694 1/1；增加direct消息拒绝/同ref冲突/helper action-call/context门后b52825三项通过。其新增断言strict2d8f59 fixture类型失败窄修后最终97918/e6a059 exit0，旧facts仅受影响幂等/context df08c7 2/2。E已追加只读七项新增/增量代码及实际checker/helper，结合E真实四出口链，所审无具体A局部阻断，已回A最终有限签，不代跑A测试。A/E/B互签已交C请求最终实际内容复核；C准备只读已无具体阻断但当时仍等A最终strict，因此不将该准备意见冒最终P2关闭。最终是否收取由C与协调原owner回交。

本批两生产/新host/旧logging fixture/本表全文no-index空白检查69f6aa/0b00ff/bbff25/4d51f0/4f7b3e均差异exit1、无空白诊断。文档后续仅追加准确出口，不因此重跑已绿动态。旧goal已实际get确认仍blocked、tokensUsed5785449/timeUsedSeconds11576，无剩余额度/complete报告；仅如实登记，不更新其状态。

### 31.5 C最终实际复核已回（覆盖待复核状态）

C已在其表“T3实际内容/usage最终复核与原P2关闭”落正式结论，E已实读该最终段：实际核E/A/B源码、各新增断言/准确原出口及三组双向最终互签，内容/usage范围未见具体阻断，原P2“Task.artifacts绕过内容校验且未进入原持久/finite内容出口”关闭。C准确收取E三项分批及两次host失败、最终ac2d49/f3c1a3与旧受影响1+1，未代跑，也未称full3。

关闭仅限非流式text/URL产物校验→原commit保存→exact refs/冷读→finite saved view；无外部内容delivery/exactly-once、history/status.message/streaming、官方peer/client、真实provider或阶段4整体通过主张。E据此交协调限定收取，不继续扩范围或重跑旧green；本批工作与必要复签完成，既有dirty均保留，无提交推送部署。

## 32. 10:32 最后清单、T2同context双task及Gateway等级收口

沿README10:32与随后两handler窄修锁，实际写集仅`docs/plan/phase-4/E-catch-delta.json`、本表、原`tests/cli/E-phase4-a2a-task-content.spec.ts`、原`src/gateway/client/InProcessGateway.ts`两handler及新`tests/gateway/E-phase4-settlement-logging.spec.ts`。未写Desktop checkout、其他owner或旧phase1 generator/清单，不全仓重审或重跑旧green。

用户经协调最新明确要求持续goal执行、减少逐小批验收；E再次实查get_goal仍旧阶段1blocked/原objective，tokensUsed5785449/timeUsedSeconds11576、remaining/completion null。工具没有恢复或改objective入口，旧目标也不能凭当前阶段4局部证据判全满足；不为腾位假complete/create替代。此限制本轮只报告一次，继续现有授权有界任务，自行完成实现/定向验证与原组有限互审，跨writer/协议真冲突才交协调。

### 32.1 阶段2–4 E增量清单

从既有E阶段2/3/4准确生产写集记录提取44条路径，只对这些路径只读TypeScript AST和phase1已存handler body作空白归一对拍（ab00d1），没有执行旧generator或扫描全仓。delta逐文件给原writer/阶段、真实phase1数组指针、handler added/modified/removed/current及聚合、人工语义判断、原验证profile/日志、平台限制和具体未核点。新增文件baseline为null并说明不在旧清单；类型/纯mapper和已核无handler改动才记0；无冻结中间源码的逐阶段归因不猜0。EntityTracking原在B基线145，阶段2正式转E，当前三handler中两处scope理由修改、终端stderr不递归一处未变，明确给交接而不双计。Factory/Observation/OneShot/MCP原owner排除，两个用户批准helper为阶段1既有且本批未改。

原阶段4新五handler文件合43 handler与4 allSettled，沿§29.8–29.10的14 distinct分批/strict febc87及B/D有限语义签；两纯mapper零handler。清单不是新全域动态认证，不用旧unresolved=[]覆盖增量。原TraceStore fanout emit/flush聚合保原reason重抛，RuntimeObservation原record/flush消费者会诊断；独立全失败聚合/logger fallback动态未单录，明确保`E-TRACE-FANOUT-DIAGNOSTIC`验证边界，不伪填无未核点或未经锁改该生产。EntityTracking固定stderr只记thrownType、历史其他name-only取消等级/平台限制也照实保留。

JSON首结构校验c8998b exit0：44路径/44唯一，全部文件存在、profile有定义、E baseline索引准确；后续EntityTracking补精确B索引及Gateway窄修状态后最终校验另记。原引用仅既有执行者记录，不假独立复跑。该清单交协调作路径/owner归并，发现明确漏项后仅定向补。

### 32.2 T2实际同context双task交错及冷recover

原Task专项fixture仅新增multipleTasks显式模式与按task映射的受控peer快照，旧默认单task不变。新增一个场景通过实际Registry→Factory→Handle.a2a/native/localhost：两次独立send，各有原origin/call及task-one/task-two，共同context；按two waiting→one completed→two failed→one新refs→two新refs交错query。每次校原target完整相等、lastConfirmation真实remote/state、准确task正文与usage unavailable。相同consumer下每task初终态consumed一次、新refs already_consumed且新正文可见。dispose/重开仅card GET1，按乱序recover新旧准确refs保原view、零业务HTTP；原terminal事件恰2且taskId及origin operation分别one/two，subagent_completed0。context未被当唯一key。

新增定向命令仅`tsx --test --test-name-pattern='same-context two tasks' tests/cli/E-phase4-a2a-task-content.spec.ts`，Node22 PATH/清NODE_OPTIONS。首session4918/chunk02c4be exit0 1/1、strict22593/a9cf4b exit0；随后仅补每条消费事实taskId/originSend直接断言，有实际断言增量，受影响同一项session68048/chunk67d289 exit0 1/1、strict66510/e92e2d exit0，不累计为两项或冒full4。最终与新Gateway专项联合strict86747/9b5bc6 exit0。无生产缺陷、无自动query/retry、真实provider/官方peer未验。

### 32.3 两原Gateway debug分支具体判定与窄修

已实读原`submitTurn` guardTripSettlement(:1772,label pump:1716)与await pump(:1846,label submitTurn:1782)：前者trip先await emitGatewayFailureStatus→recordGatewayStatusMessage，再finally abort；持久写或事件投影普通失败可拒绝settlement，不能证明只取消。后者原pump finally可能因guard/RunRegistry/收尾普通错误拒绝，先挂的gateway.confirmation.pump warn虽能诊断，不构成await层debug分类可靠依据。两处原classification缺口成立，已回准确owner/位置，协调随后正式授权窄修。

生产仅两处字面量`debug`改`warn`，不增加取消状态/新catch；原caught cause、run/session、安全helper、confirmationFailed=true、return undefined、实际await及原清理顺序完全保留。新专项真实Gateway/Router/Fence配明确受控AgentSession：guard真实recordAgentStatusMessage对run_policy_stopped持门后抛普通STORAGE_FAILED，核未放门前仍active且confirmation未settle，之后warn/安全原name-code-run-session、abort一次、unknown；pump finally通过原Fence.isCurrent注入同普通错误，核持门/实际等待、warn及unknown；logger方法及stderr均抛时两次固定终端兜底仍无递归、无新结果/原清理完成、unknown。

新专项命令`tsx --test tests/gateway/E-phase4-settlement-logging.spec.ts`首session78913/chunk28de56 exit0 **3/3**。首strict7235/920df5 exit2仅测试handle.confirmation可选值未收窄；仅补assert.ok后，两个本轮测试入口联合递归strict86747/9b5bc6 exit0，没有为该类型修正重跑已绿动态。strict参数沿§31.2。普通错误等级不再未核；其他旧Gateway按name-only取消分支未在本批重认证。原pump失败仍正常走unknown/fallback，不把日志改动称恢复成功或全资源receipt；sink隔离夹具实际抛logger和stderr，但不冒全部系统logger后端矩阵。

本轮旧green未重跑，所有E启动exec已收退出；B按原owner实际只读本次新增等待/消费/unknown/日志边有限复核，不代跑，最终结论待其直接回交后仅登记。未安装/shared dist/commit/push/deploy或阶段5，其他dirty保持。

### 32.4 最终机器核验与一次有限互审

最终JSON结构校验b11667 exit0：44/44唯一路径、真实文件/profile及E/B全部baseline数组指针均正确，unresolved仅`E-TRACE-FANOUT-DIAGNOSTIC`独立验证边界；不把未知填0。原Gateway scoped diff-check b66700 exit0；新delta/新日志专项/原task专项/本表no-index e68486/776ddc/fc0791/3e62f5均差异exit1、无空白诊断。所有实际动态/strict session已收exit。

B已一次实读两handler及周边guard/pump finally、三项新日志全文与T2末项/fixture，有限复核通过：所审原await/confirmationFailed/undefined/清理与最终confirmation保持，无具体等待阻断；同context双task的初次消费/新refs重复/旧refs冷读与两条task+origin事实无串线。B准确接收67d289 1/1、e92e2d0、28de56 3/3与920df5 fixture类型失败及assert.ok修正，未代跑或预记当时在途strict；E最终联合strict9b5bc6 exit0在本表承接，不再为同一出口重复请求补签。sink双失败动态仅pump拒绝链，不冒guard也独立测；安全name/code字段断言不冒原Error对象身份动态证明。至此本轮E授权写集与最小验证可交付收口，原goal限制及平台/官方互通/真实provider边界保持。

## 33. 新有界goal实际创建与E最终归并交接

用户明确删除旧goal后，本轮实际get_goal返回goal:null，已不再沿用旧blocked。立即create_goal成功：status=active，无token预算，objective为“在指定worktree完成E阶段4及阶段2–4日志增量剩余交付核对与最终归并交接，按autonomous-continuation最新授权和原唯一writer处理已定位本地缺口及适用最小验证，保外部缺证，给协调一次最终可收口清单；复用已有成果、不搜新bug、不越权写他组、不安装购买/超额度/提交推送部署或阶段5”。旧§32.1/32.4 blocked和fanout未核文字保历史，以本节及delta最终状态为准。

已读autonomous-continuation最新组内自主闭环授权及phase4 README最后已授权范围。实际核delta44条真实路径/精确E/B baseline指针及排除路径均存在；跨当前已落A/B/C/D delta路径只读对比4b965f无重复，EntityTracking B基线→E阶段2正式转交与Factory A、finite B、MCP D分别清楚，不将C是否交表当E写权。全局归并仍由协调承担。既有ACP十一类/A2A-T1–T5限定实现和外部缺证沿§29–32收取，不因此重新运行已绿。

唯一已定位本地剩余验证点为delta的E-TRACE-FANOUT-DIAGNOSTIC；沿最新授权仅新增E原observation范围`tests/agent/runtime/E-phase4-trace-fanout-logging.spec.ts`，零生产修改。通过原createStoredRuntimeObservation真实fanout，明确mock原trace方法及entity sink，检查emit两份原Error身份保留、flush两个gate均实际await及AggregateError原reason顺序/身份；真实RuntimeObservation消费失败的record/flush固定warn stderr诊断与lost计数。stderr再次抛时仍两sink均运行，strict deliver原Error同对象拒绝、entity finally失败不覆盖它。无文件写入或第二日志后端；非全平台/任意logger认证。

新专项首动态session7229/a7fd81 exit0 **2/2**；首strict18336/8ca250 exit2，仅测试调用observation.deliver漏必需data参数；补空data后定向strict fac036 exit0，未复跑已绿动态或其他旧套件。新增两个测试只关闭上述已定位验证空格，不继续搜bug。清单保历史第一失败及原字段/平台限制，当前unresolved=[]仅表示本清单已定位本地缺口均处理，不冒全项目全平台通过。EntityTracking及RuntimeObservation旧固定stderr/缺少完整关联字段、Trace原日志字段边界、旧name-only取消等级、官方peer/client/provider/Linux/Windows/不配合取消的有限drain继续明确保留。

最终可收口交付：E-catch-delta44条及跨owner说明；T2双task1/1与联合strict9b5bc6；Gateway两等级窄修/新3/3及B有限复核；fanout新增2/2及strict fac036；T3原P2与互签沿§31不重做。最终JSON/引用/空白检查后据此正常complete本组有界goal并合并回交协调，不代表阶段4/全日志总体验收；无额外provider调用、安装/shared dist/commit/push/deploy，dirty保留，所有E实际执行已收exit。

最终JSON/存在/引用检查c01c96 exit0，44/44唯一、invalid空，排除路径亦存在；三新增工件no-index空白92845e/0f3c50/b0aa40均差异exit1无诊断。实际update_goal已返回上述新objective status=complete、tokensUsed29049/timeUsedSeconds181，无token预算/remaining；不是旧blocked。仅将该真实工具结果补入本表与delta，不因此重复动态。E本组当前目标完成，余全局归并与明确外部缺证交协调原owner。
