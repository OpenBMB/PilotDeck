# 阶段4 D组有界任务

状态（最终有界核对）：D原Port/scope/权限边映射、strict MCP发现及两新增catch日志修复、阶段2–4 catch增量清单均已交付，原E装配及适用有限互签已回交；当前无已定位D本地待修项。官方peer/provider、真实远端drain与全平台缺证保持，不代表ACP/A2A整体互通或阶段4全局验收。当前goal实查与最终交接见文末；旧批次状态/goal记录均保留为历史。来源：phase-0-work-items P0-26/27及逐行附录、architecture/acp-integration-contract.zh.md与module-entity-contract.zh.md。

任务：映射ACP permission/MCP/工具/资源dispose与A2A执行能力边界；给原权限owner、等待身份与取消排空接口。不得以父授权替代子授权。

本批唯一writer：docs/plan/phase-4/D.md。生产/测试写集为空，先只读原对应文件，不开放搜bug。交付精确路径/符号、现有能力与缺口、真实版本或缺证、建议最小验证及后续writer；需要生产修复交协调锁文件再实施。已有阶段1–3整文件writer优先。

实际调用get_goal并登记原结果；无未完目标才create本组有界目标、不设预算。旧goal不能恢复或改objective则记限制继续本批，不假complete。保留dirty/失败；不重跑旧green，不安装/部署/提交推送、不写shared dist、不调用额外provider、不进5。既有本地/stub/真实传输/provider/Linux/冷恢复/旧发行证据分开。

## 首批实际登记与版本事实（2026-10-21）

已实读本阶段README/D/acceptance及阶段3closeout。当前branch为standalone_alpha1_clean_1009，HEAD为7e491d138400f6da9516d8dbaf35bc51faad9c52；共享大量既有A–E dirty保留。首批实际唯一writer仅本表，生产/测试写集均为空；以下为合同映射和候选门禁，不是生产实现或互通验收，不进入5。

实际get_goal返回threadId=01a1450c-8fca-7043-9edd-7090ee34713f，objective仍旧阶段1D工具/权限/环境收口，status=blocked，tokensUsed=1905356，timeUsedSeconds=3606，createdAt=1792469397，updatedAt=1792473003，remainingTokens/completionBudgetReport=null。旧未完goal无法恢复/改objective，不假complete、不新建替代、不设预算，按本轮明确授权继续文档准备。

| 范围 | 当前可核版本事实 | 本批状态/限制 |
| --- | --- | --- |
| ACP | 仓内acp-integration-contract.zh.md:5–13记2026-10-16在线稳定基线protocolVersion:1，未固定规范commit | 历史合同基线，非本轮已冻结标准。E负责重新核对规范/client与具体可选能力；D不自行选另一版本 |
| MCP | package.json:63声明@modelcontextprotocol/sdk ^1.29.0，当前pnpm-lock及node_modules同包package.json实际1.29.0 | 三处版本一致；SDK版本不等于server协商protocol版本或ACP支持。未启动MCP进程/连接，也未安装依赖 |
| ACP/A2A参考client | 只读检查node_modules/@agentclientprotocol/sdk/package.json及@a2a-js/sdk/package.json均ENOENT | 仅两个具体路径不存在，不能推断机器无其他client/CLI。E冻结实际可用标准来源与peer，本批不下载/安装 |
| A2A | ME authority-a2a为目标语义；D原权限/执行Port无AgentCard、远端context/task协议字段 | 标准版本/peer待E冻结；内部SubagentProvider、MCP及sidecar版本均不能替代A2A版本 |

## 条款与原Port映射

准确来源为phase-0-work-items.md P0-26:254–260、P0-27:263–270；ACP原逐行附录src-c-acp-acceptance-gaps-17/18/19/20/22/23/24，A2A-T1–T5沿src-e-coverage-50/51/52/53/54。D原coverage.md:92是等待/权限相关承接，:99明确ACP/A2A专项归对应owner，不能新造D独立ACP十一行或宣称整协议通过。权威细义为ACP合同§2、§3可选门禁、§4权限/工具、§5 MCP/终态、§6释放，以及ME authority-a2a:433–450。

| 精确条款/原行 | 实际符号与调用边 | 可复用能力及未闭合部分 | 最小新增门禁/拟定唯一writer |
| --- | --- | --- | --- |
| ACP §4权限:82–88；src-c-acp-acceptance-gaps-18 | PermissionDecisionPort.decide(tool,input,context,toolCallId)，PermissionRuntime.decide；ToolRuntime.execute:284–307在ask后dispatchLifecycle(PermissionRequest)，消费permission_request_result；Gateway.permissionDecide、listPermissions及GatewayPermissionRequest含requestId/toolCallId | D权限规则与工具实际效果门禁保留，requestId/pending/connection generation归E Bus/Hook，不由D另建。ACP bridge尚无真实请求/答复映射；delivered不等于执行或持久消费 | E adapter只提供allow_once→allow/remember:false，reject_once→deny/false；unknown option/重复/迟答不放行；cancelled走原宿主取消/等待失效，不能映为allow或持久grant。标准client往返加原工具一次effect/deny零effect；D若需改仅原PermissionDecisionPort/Runtime/ToolRuntime且先锁具体缺口，当前无生产修改提案 |
| ACP §2身份/§4工具投影:19–28/69–80；src-c-acp-acceptance-gaps-17 | ToolRuntime以call.id关联原session/turn，PilotDeckToolRuntimeContext.execution保可信host run/operation；工具result/事件提供toolCallId；E原Gateway事件投影 | JSON-RPC id不能当operation；permission requestId不能当toolCallId。工具progress/preview不证明持久完成，child admission与子终态分开 | E adapter按真实run+toolCall稳定投影，工具结果仅真实finished映completed/failed，缺diff完整结构则文本；D提供原效果断言，不造ACP投影store |
| ACP cancel/unknown/stop:40/86–88/104–117/140；src-c-acp-acceptance-gaps-19/20/24 | Gateway.abortTurn({sessionKey,runId,reason}):Promise<void>；ToolRuntime执行前abort复查；ConcurrentToolScheduler.executeAll:57–61原Promise.all/finally allSettled；SessionExecutionHandle.stop/dispose及ProviderHost.dispose | 原D阶段1–3取消/已启动并发drain/borrowed资源证据按原范围复用。abortTurn void、transport close、MCP client close都不是完整业务结算证明 | E adapter停止接单→原run取消→等待A/B/C最终事实及D实际工具drain后原prompt才能cancelled；失联unknown不重发prompt。新增ACP client取消一次pending permission、一个已启动工具门控，复用D旧drain，不另跑完整矩阵；E adapter、A/B原run owner，D仅实际需要的原执行消费 |
| ACP session MCP:92–100/126；src-c-acp-acceptance-gaps-22 | McpRuntimePort.start/stop/listAllTools/callTool，McpRuntimeFactory；PilotDeckMcpServerSpec stdio/streamable_http/sse；GatewaySetMcpServersInput与GatewayMcpSetServersResult | runtime有本地连接/工具Port，Gateway setMcpServers仅可选且added/removed/errors不是原子成功。McpRuntime.start逐server捕获error，listAllTools对非ready跳过、发现抛错也跳过；ProjectMcpRuntimeProvider对部分启动诊断/失败可给空lease，不能将此结果当ACP全部ready | E adapter数组env/headers→Record、隔离session namespace与宿主配置、首次prompt前固定schema、非ready/发现失败拒new并回滚该session。首先最小两session同名+一个发现失败证明宿主/其他session不丢；E原装配/adapter writer。若现Port缺发现失败明确信息，候选D McpRuntimePort.ts/McpRuntime.ts需协调先锁owner及最小结果形状，禁止先加第二runtime/registry |
| ACP MCP调用取消与资源:96–100/140；src-c-acp-acceptance-gaps-22/24 | PluginToToolBridge.buildToolDefinition:81向McpRuntimePort.callTool传context.abortSignal/timeout；McpClient.callTool:245–267传SDK signal；SessionMcpRuntimeRegistry.register返回exact entry dispose；ProjectMcpRuntimeProvider.acquireSharedRuntime返回generation lease.release | 已有注册身份不是单sessionKey替换，旧/新handle可各释放自己的runtime；共享generation按lease释放。MCP本地关闭不证明远端效果取消。McpClient.callWithReconnect:272–307已有一次session-expired reconnect+重试，不能移植成A2A retry，也不能据此宣称有副作用未知时exactly-once | E不得另在adapter重试工具；按原owner核原MCP重试范围。最小两个session lease、关闭一个后另一个仍可用，初始化失败只释放自己；D原Registry/Client/Bridge仅在明确缺口及writer锁定后改，不在本批泛化修复 |
| ACP可选客户端执行:45–59；src-c-acp-acceptance-gaps-23 | SessionExecutionProvider.probe/createSession及SessionExecutionHandle原world/stop/dispose；D PermissionContext与工具门禁 | 宿主执行世界不是ACP client fs/terminal provider，客户端声明能力不是执行授权。resource_link接受引用不自动读取内容，编辑器URI不等于宿主路径；无真实客户端terminalId不可伪造 | 首批E不启用client fs/terminal与通用elicitation，canElicit=false；无审批路径canPrompt=false。标准client声明额外能力仍零client fs/terminal调用，unsupported请求明确拒绝；不得因同名工具/父授权绕过子权限 |
| A2A-T1/T2；ME:433–441；src-e-coverage-50/51 | D PermissionDecisionPort、SessionExecutionProvider/Handle仅本地policy/执行绑定；现SubagentContinuationPort绑定exact parent与scope | AgentCard不是权限批准；本地session/operation与远端endpoint/context/task映射尚无D领域接口，不从MCP server id或childSessionId推导 | E adapter固定宿主端点/scope与能力，不接受模型payload替换；不支持远程权限/隔离能力明确unavailable；A/B给操作关联，D复签所需执行能力，不能新增D task registry |
| A2A-T3/T4；ME:440–448；src-e-coverage-52/53 | D工具效果与原abort/deadline只约束本地调用，B原continuation admission不是远端task确认；Gateway等待/权限各原owner | INPUT_REQUIRED/AUTH_REQUIRED不等于本地allow/完成；本地abort不能确认远端cancelled；无远端query/cancel能力时不能以本地已释放补远端成功 | E/B先锁唯一发送/重试owner，未知发送先查询原task而非新建；D不复制MCP重试器。标准peer含等待/取消未确认/断连未知，保留原remote task关联与零重复发送；无peer只标缺证 |
| A2A-T5；ME:449–450；src-e-coverage-54 | 原D Host/Handle与MCP generation释放可提供本地owner模式，非A2A资源实现 | 连接消费器可释放而remote task仍在途；替换不能迁移旧task到新endpoint。无A2A活跃实例不等于已验取消/释放 | E新adapter唯一writer，stop accepting/本地drain与remote query终态分别验；D只复签借用执行资源未误关。启动缺失、断连、卸载、替换各保留不同结论 |

## 首批交付与后续锁定请求

本批已交E/协调：版本事实、上述原Port/具体缺口与最小门禁。E牵头选择ACP/A2A规范及参考client，并给拟定adapter确切新文件；D不预先占新adapter路径。D当前不请求生产修改：权限一次选择与原工具门禁可先由E接现Gateway；ACP MCP就绪/namespace/rollback若需领域变化，须先由E核现装配入口给明确Port缺格，再协调锁原McpRuntimePort/Runtime/Client/Bridge/Registry实际唯一writer，避免将E装配缺口转成无来源新API。所有公开adapter/wire/SDK归E，A/B/C对应run/事实/内容保持原owner。

最小验证本轮仅只读来源/类型/版本：实际读指定合同及上表所列源码，读取node_modules包元数据，未执行任何动态测试、provider、依赖安装或build，未重复阶段1–3 green。本文不宣称标准interop通过、没有新测试计数；MCP SDK1.29.0与现场Port只是准备事实。累计树预算、跨重启旧Promise、历史文件/执行世界、真实provider/Linux/旧peer仍继承阶段3限定，阶段4实现与验收待协调锁定。

## strict MCP发现最小签名裁定（只读提案）

已实读E.md §5.2、SessionMcpRuntimeBundle.compose:129–162、原McpRuntimePort/Runtime、PluginToToolBridge:42–61及McpClient.listTools:222–240。E指出的缺格成立：compose对start error只诊断，listAllTools跳过非ready/发现失败，Factory返回或空tools均不能证明strict全部就绪。本轮仍仅本表writer，不写生产或测试，以下交协调锁定。

认可原Port可选方法形状：`discoverTools?(input:{serverIds:readonly string[];signal?:AbortSignal}):Promise<{servers:readonly McpToolDiscoveryServerResult[]}>`。建议同文件定义领域结果联合类型：ready分支为`{serverId:string;status:'ready';tools:readonly PilotDeckMcpToolSpec[]}`，error分支为`{serverId:string;status:'error';tools:readonly PilotDeckMcpToolSpec[];error:string}`；error分支实际tools始终为空。保留E消费的共同字段，不增加公共ACP类型或registry。缺方法由E strict消费明确CAPABILITY_UNAVAILABLE，旧listAllTools/普通启动政策保持。

语义锁定：仅检查请求serverIds所指的既有client，按输入顺序逐项给结果；未注册/非ready给error且不隐式start，已ready只调用原listTools；成功零工具为ready+[]，list抛错为error+[]并按现日志规则保serverId。请求ID先复制，重复ID在查询前拒绝，空ID拒绝，空数组成功返回servers=[]。signal预取消不发list，运行中取消不发布late ready，尚未查询项均error，不用Promise.race提前返回假称排空；不执行callTool，不增加Runtime发现重试，既有Client缓存/session-expired策略不冒称新exactly-once。

实际取消缺格及追加writer请求：McpClient.listTools当前无参数，SDK listTools调用只传timeout。若discoverTools.signal需取消正在进行的发现（建议采用），必须另锁原 `src/mcp/client/McpClient.ts`，最小兼容签名`listTools(options:{signal?:AbortSignal}={}):Promise<PilotDeckMcpToolSpec[]>`；缓存返回/实际调用前及返回后复查signal，原SDK listTools options增加同一signal，失败/取消不写新缓存；不修改callTool、不添加重试器/定时器/关闭共享runtime。Runtime等待该原请求结算后才给发现报告。若协调坚持仅Port/Runtime两文件，则只能声明signal为前后检查，无法宣称in-flight发现取消；不能用假的race补齐。Client新增写权尚未锁，D不先改。

Bridge最小签名建议锁原 `src/mcp/runtime/PluginToToolBridge.ts`：新增同步`createMcpToolDefinitionsFromSpecs(runtime:McpRuntimePort,specs:readonly PilotDeckMcpToolSpec[],options:CreateToolDefinitionsOptions={}):PilotDeckToolDefinition[]`，仅复用现buildToolDefinition；对传入spec复制后构造定义，使schema与execute闭包server/tool身份不随原发现报告后改。旧`createMcpToolDefinitionsFromRuntime`只在原listAllTools之后调用该纯映射，不改变普通调用语义。strict装配仅在全部请求server结果ready且集合准确后将该报告specs交新入口，禁止再调旧发现、部分注册后才检查失败，工具调用仍由原runtime及ToolRuntime权限门禁持有。新入口无发现/启动/callTool副作用，不另建Bridge或tool registry；无需更改mcp/index导出，E沿原文件直接import。

拟锁D生产四文件为McpRuntimePort.ts、McpRuntime.ts、McpClient.ts（仅上述signal接缝）、PluginToToolBridge.ts（仅纯映射）；新独占`tests/mcp/D-phase4-discovery-readiness.spec.ts`。D最小验证覆盖ready空/非ready/缺server/list失败、取消前/中后不收late成功、每请求server一次发现且零callTool、映射零二次发现及副本隔离。E独占S1/S2同名namespace/perSession、S1第二server发现失败后精确释放与配置片段回滚、S2和宿主plugin工具保持的真实装配门禁；D专项不模拟这些装配事实。旧green不重跑，未安装依赖/运行provider，所有实现仍待协调锁定。

## 首批实施精确writer（协调后续锁定）

已实读README末节最终裁决并消费新授权：D实际生产仅 `src/mcp/runtime/McpRuntimePort.ts`、`src/mcp/runtime/McpRuntime.ts`、`src/mcp/runtime/PluginToToolBridge.ts`，新专项 `tests/mcp/D-phase4-discovery-readiness.spec.ts`；McpClient不在批准写集中，撤回先前四文件候选。取消最终语义纠正为沿原signal异常传播，不转换error报告；预取消零发现，进行中等待原listTools结算后复查原signal并抛原reason，不race提前返回、不声明SDK即时取消或已中止远端效果。Client原超时/重连策略不改。报告错误只固定安全诊断，不回传原error.message可能含凭据。actual get_goal仍上文旧blocked/计数不变，不新建替代。

锁定Bridge导出名为同步 `createMcpToolDefinitionsFromSpecs(runtime,specs,options={})`，复制spec后复用原buildToolDefinition；旧FromRuntime只委托纯映射，strict路径不二次发现。本轮工件 `docs/architecture/runtime-review-20261016/D/artifacts/phase4-discovery-readiness-20261021/`，原失败保留，最小动态/递归strict后交E接口互签与A/B资源只读复签；不写E六文件/新adapter/CLI/A2A/Client，不重跑旧green。

随后协调追加明确批准Client取消接缝，实读README新末节并登记准确物理路径 `src/mcp/client/McpClient.ts`（不是README初写runtime/McpClient.ts），只改原listTools兼容参数/SDK signal/调用前后取消检查/取消不缓存，callTool和原retry策略不改。实际批准生产最终四文件Port/Runtime/PluginToToolBridge及该client/McpClient.ts；取消使用原signal.throwIfAborted异常，Runtime不吞取消。SDK请求abort不等于远端进程drain，E保持exact资源释放owner。前段“三文件/不写Client”为追加授权前历史，不再作为当前写集。

## strict MCP发现本地交付与验证

最终四文件已落盘：Port新增可选discoverTools及领域结果联合；Runtime复制并校验请求ID，对既有ready client逐项发现，缺失/未ready/发现失败返回固定安全error，成功零工具保持ready；取消抛原signal.reason，不转换error或发布late ready。Bridge新增同步createMcpToolDefinitionsFromSpecs，复制spec后复用原buildToolDefinition，旧FromRuntime在原listAllTools后委托；strict消费本次spec，不二次发现、不执行工具。Client的listTools兼容无参调用，同一signal进入SDK，前后检查且取消不缓存。未新增runtime/store/retry或修改callTool。

真实SDK取消用例首轮暴露必要接缝：SDK 1.29.0把abort包装为McpError(-32001)，原callWithReconnect将其视为timeout并回收transport，随后无参listTools重连失败。原失败工件保留。修复限定为该私有helper新增可选signal，并在原catch日志后、旧reconnect/timeout分类前throwIfAborted；只有listTools传此signal。未取消的旧分类和callTool调用保持原路径。这是取消接线的必要修正，不能称修改了普通timeout/retry政策或证明远端已停止。

新增专项`tests/mcp/D-phase4-discovery-readiness.spec.ts`有4个不同用例：ready空/缺失/非ready/list失败与输入拒绝、真实已安装SDK InMemoryTransport握手及in-flight cancel/不缓存/无参兼容、请求与spec副本隔离、纯映射无发现/无执行且保原schema/调用身份。首轮全专项3 pass/1 fail，失败仅上述SDK取消；修复后只重跑该失败用例1 pass/0 fail，没有把两轮计为5个不同用例，也没有在最终代码重跑其余3个green。最终递归strict以新专项为入口退出0；四个tracked生产文件diff-check退出0，新测试no-index diff-check退出1且无诊断，仅表示新增差异。

工件目录为`docs/architecture/runtime-review-20261016/D/artifacts/phase4-discovery-readiness-20261021/`，包含test-attempt1.log、test-attempt2.log、strict-attempt1.log、strict-attempt2.log及validation.json。SDK用例使用真实SDK和内存双端传输，不是stdio子进程、标准ACP client、真实provider或远端进程drain。E同名session隔离/配置回滚/exact lease释放专项由E另交，D没有代跑或合并验收。未安装、构建shared dist、提交推送、部署或进入阶段5。

## A2A scope来源复签（仅文档）

已按A请求实读E.md §5.3及原宿主入口。结论：当前可给本地关联来源，但尚无选定A2A宿主授权Port，不能冻结remote grant的scope类型。候选关联事件不因本节成为生产或持久格式授权。

| 候选字段/能力 | 现有准确来源与含义 | 本批裁定 |
| --- | --- | --- |
| projectKey/session | ProjectRuntimeRegistry.resolve:1659以宿主选择的projectKey或fallback解析runtime.projectRoot；prepareAcpSession:1416从同一runtime登记sdkSessionProjects；InProcessGateway.prepareSession:2048经validateSessionPreparation后把projectKey/sessionKey传原router | 这是所选本地Gateway/ACP准备的项目关联。未来A2A caller必须消费选定宿主已解析的绑定，不能从模型cwd、child ID或AgentRuntimeConfig.projectRoot自行生成远端授权；准备成功不等于A2A grant |
| exact parent/projectStorage | SubagentSessionHost.bindParent:75、inspect:111及requireBinding使用exact live parent与其projectStorage；不提供远端endpoint、grant、principal或tenant | A继续复核本地session/parent与backend，不能拿子session描述替代宿主binding |
| PermissionContext | src/permission/protocol/types.ts:34的mode/rules/cwd/additionalWorkingDirectories/canPrompt/policyCanPrompt/bypassAvailable/acceptEdits等是本地工具审批上下文 | 不整体复制到binding.scope，不以本地allow、父授权或canPrompt推定远端能力 |
| principal | InProcessGateway.submitTurn:855的trustedContextAuthorizer只为该trustedContext返回principal/source | 此principal仅该功能授权，不是A2A principal来源；本批不纳入候选scope。tenant在上述选定准备/权限入口未提供，不补默认值 |
| bindingId/generation/endpoint/remote rights | 当前批准小批无A2A caller或授权consumer，原MCP server ID、project generation和sidecar binding均不是A2A绑定 | 明确缺少由E选定宿主提供的A2A binding/scope能力。未来最小需宿主提供固定endpoint/protocol与本地project/session关联、绑定身份/代际和被允许的远端操作；准确字段、适用principal/tenant及失效规则待该真实入口锁定，D本批不新造auth/registry/Port |

复签给A/E/协调：保留E候选local与binding关联，但scope仍未锁，不能以缺省对象代表授权。未来门禁沿原提案为同session异project、退役parent/旧binding及模型payload改endpoint/scope拒绝；需先选定宿主来源，再由E公共合同、A原身份/持久、D本地执行能力各自核实。本节无生产修改、动态运行或A2A通过计数。

## 跨组只读复签回执

A已追加其表“D发现与scope交付的只读复签”：实读原Client/Runtime及宿主准备来源，确认原取消异常、不late ready、helper仅listTools接signal，以及原Session registry/exact lease/Factory/Handle仍资源owner；本地project/session关联非remote grant，scope准确shape未锁。B已追加其表“D strict MCP发现交付的B只读复签”：四文件diff、专项及两轮日志无B接线阻断，无新增Promise.race/retry/timer/第二owner/全局stop；客户端先拒绝、server handler随后release只证明请求取消。A/B均按原工件接收4个不同用例首轮3/1、失败例修后1 pass及strict0，未动态重跑，也未代签E装配。

D已只读核当前E `SessionMcpRuntimeBundle.compose`：strict缺discoverTools抛CAPABILITY_UNAVAILABLE；按spec输入检查报告长度/次序及全部ready后，将同一报告tools交createMcpToolDefinitionsFromSpecs，普通分支才走FromRuntime；onReady从该发现报告投影原wireName。确认发现到schema接口一致，没有在strict分支二次发现。该复签只覆盖本接缝，不代签E测试仍在收尾的session隔离/配置回滚及exact释放；E最终结果尚待原owner交付。

后续E已回交最终结果，D实读E.md §7后接收：原Gateway/Factory/Handle/资源装配链配受控MCP Runtime Port fixture，最终9/9动态exit0（session86503）、两个测试入口递归strict0（session25535），工件为`/tmp/E-phase4-prepare-tests.log`及`/tmp/E-phase4-prepare-strict.log`。覆盖双session隔离/host工具及schema保留、第二server start/discovery失败等待exact stop gate且S2不stop、零model/tool、冷history/缺能力拒绝和cleanup失败unknown。E同时实读D最终四文件，接受同report发现到schema互签，无二次发现或新增retry。此段按E原owner工件接收，D未重跑其专项，不将E 9例与D 4个不同SDK用例合计，不提升为实际MCP子进程、ACP标准client、真实provider或阶段4互通验收；前段“待交”是该回执前状态。

## 03:30 权限桥独立准备（仅文档提案）

按README末节与协调新指令，本批唯一writer仍本表，生产/测试写集为空，不改已交付四MCP文件或E adapter。实际get_goal仍原阶段1 objective、blocked，tokensUsed=1905356、timeUsedSeconds=3606、updatedAt=1792473003，remainingTokens/completionBudgetReport=null；无恢复/改objective入口，不假complete或另建目标，继续明确授权任务。已只读原权限请求/答复/取消方法及已有测试，不重跑旧green、不安装/提交部署。

### 准确身份与原入口

| 原文件/符号 | 实际类型或调用边 | 给E的约束 |
| --- | --- | --- |
| src/tool/execution/ToolRuntime.ts:282、dispatchLifecycle:504 | 原PermissionDecisionPort.decide(tool,input,context,call.id)；ask分支把toolUseId=call.id、toolName、toolInput、permissionSuggestions送PermissionRequest生命周期，signal=context.abortSignal | 这是实际工具调用身份，不以工具名/输入相似推断；工具effect仍由原ToolRuntime决定 |
| src/gateway/permission/createGatewayPermissionHook.ts:86–96、125–157 | 优先hookInput.toolCallId，否则toolUseId；bus注册requestId/toolCallId/toolName，replay payload为{toolName,toolCallId,payload}；但emit的permission_request只有{requestId,toolName,payload}，其中payload只是toolInput/input | **事件payload不保证包含toolCallId**，不能读取payload.toolCallId冒认关联。hook本身缺ID会给空串，缺名会给UnknownTool，adapter不得据此补造 |
| src/gateway/protocol/types.ts:638、1090；InProcessGateway.listPermissions:2843 | permission_request事件缺顶层toolCallId；可选listPermissions({sessionKey,projectKey?})→{requests:GatewayPermissionRequest[]}，元素为{requestId,toolCallId,toolName,payload?}。实现从原bus.snapshot复制；内部replay payload是上述wrapper，缺身份时顶层回空串 | 在已绑定session+当前run事件内，按**相同requestId**查询本地live集合，要求恰好一项且非空toolCallId/toolName并与事件名一致。list能力缺失、无live匹配、空关联或冲突明确不可映射，不按同名工具/最近tool_call_started配对；已失效请求不发client审批 |
| src/gateway/client/GatewayTurnEventCoordinator.ts:38 | emit经原replayStore.withRunId加当前runId后入原submit队列 | E原prompt已固定runId；审批只接受同run事件。requestId、原toolCallId与ACP toolCallId各保语义；原Projector:53以JSON.stringify([runId,toolCallId])编码，权限toolCall沿同一编码，不另造基于requestId的tool身份 |
| src/gateway/protocol/types.ts:1077；InProcessGateway.permissionDecide:2839→GatewayInteractionCoordinator.decidePermission:116 | GatewayPermissionDecisionInput={sessionKey,requestId,decision:'allow'|'deny',remember?,reason?,interactionBinding?}，返回Promise<{delivered:boolean}>；coordinator按session/request/可选binding consume后resolve | delivered仅答复交付，非工具执行/持久提交。该输入没有cancel/cancelled枚举，不能用类型强转新增；不调用grantSessionPermission/setPermissionRules |
| src/gateway/permission/GatewayPermissionBus.ts:95、InteractionReconnect.ts:183 | consume先校验传入binding是否当前，随后删除pending及replay登记；无pending/旧binding返回undefined。不传binding时原路径允许按session/request消费 | 重复/迟答delivered=false。本批若要宣称旧连接失效，E必须实际使用原InteractionConnectionBinding，而非仅存adapter generation却在答复省略binding |

### 一次选项与取消映射

E可在原adapter支持子集内部注入如下最小callback候选，不新增公共SDK类型；最终准确writer由协调锁定：

```ts
requestPermission(
  input: {
    sessionId: string;
    toolCall: { toolCallId: string; title: string; status: "pending" };
    options: readonly {
      optionId: "allow_once" | "reject_once";
      name: string;
      kind: "allow_once" | "reject_once";
    }[];
  },
  options: { signal: AbortSignal },
): Promise<{ outcome:
  | { outcome: "selected"; optionId: string }
  | { outcome: "cancelled" }
}>;
```

这是固定stable v1支持子集的候选，不表示已安装标准SDK。只提供本次两项，name为可读选项名，optionId严格核本次集合。selected allow_once→原permissionDecide({sessionKey,requestId,decision:'allow',remember:false,interactionBinding})；selected reject_once→deny/false。原PermissionRequestOption在permission/protocol/types.ts:69是allow_once/allow_session/deny/cancel，PermissionRuntime.createPermissionRequest:315当前默认allow_once/deny/cancel；**reject_once是ACP选项kind，映射原deny，不修改领域枚举，也不开放allow_session/always**。

outcome.cancelled不可授权：先使本次adapter审批callback失效，再沿原同session/request的permissionDecide deny/remember:false释放工具等待，并交E/B已锁定的exact run取消链处理；客户端主动session/cancel亦先失效该run所有本地待答，再发原abortTurn({sessionKey,runId,reason})。deny只是对应工具拒绝，不自动把整个prompt变cancelled；prompt stopReason仍待E/B原run确认。未知option/非法响应/callback失败不调用allow，按原deny入口收束该请求并保能力/协议错误，不能留下不可回答的pending；已consume/超时等delivered=false保失效事实，不改为成功或再次注册。

### 失效与等待边界

原hook持signal abort listener：预取消或abort时consume并resolve deny，await decision后再次检查signal，故已consume allow但signal同时取消也不remember/授权；finally移除listener/timer并dispose确切registration。原ToolRuntime:386在effect前再次检查abortSignal。timeout、emit失败/no sink均原deny；GatewayInteractionCoordinator.rejectPendingTurn:97在turn结束/timeout清理中denySession；closeSession:102同时清pending与原binding。原late答复随后consume不到，不能启动工具。

原disconnectInteraction仅disconnect binding，**保留pending**用于原重连，并可返回preserveTurn=true；它不等于cancel/deny。E若选择ACP断连即取消，须显式失效callback→deny当前已知pending→原run取消/清理；不能只disconnect后称等待已取消。需要旧连接防护时复用可选reconnectInteraction({sessionKey,nextBinding,previousBinding?})与submitTurn.interactionBinding、permissionDecide.interactionBinding；binding形状为src/interaction/InteractionReconnect.ts:8的{connectionId,generation}，同一原宿主绑定链，非新权限registry。reconnect只支持已知原连接的精确前值/代际，不从模型payload取binding。

callback必须可被原prompt取消信号撤销并**实际settle**；客户端答复等待不能挡住原取消清理，不能Promise.race后丢弃仍活跃callback或重发审批。只保本次活跃prompt下的有界requestId/原toolCallId/options/connection binding/失效标记及已发callback Promise，不存授权规则、业务history或第二pending store。无可撤销答复通道/缺listPermissions/缺原答复入口仍canPrompt=false，permission事件明确不可映射。原SessionInteractionBundle:121在session装配时要求profile.permissionProvider='gateway'且canPrompt才安装gateway hook；当前E adapter submit硬编码canPrompt=false，未来只改submit参数不保证已准备session拥有answerer，E必须核原prepare profile与能力后才能打开，组织/SDK policyCanPrompt限制仍归原owner。通用提问canElicit=false保持。

### 最小实现提案与门禁

首选生产仅E原`src/adapters/acp/AcpGatewayAdapter.ts`（必要时同owner原Projector共享已有tool ID编码）及新独占`tests/adapters/acp/E-phase4-permission-bridge.spec.ts`，扩注入Gateway Pick为permissionDecide及可选listPermissions/原interaction binding能力，并加上述可撤销callback。原权限Hook/Bus/Runtime已有真实关联与fail-closed入口，**D本批不请求修改原权限生产**。如果E所选prepare profile无法提供原gateway answerer，先报原SessionInteraction/prepare配置缺口再锁准确文件，不新增平行授权路径；取消确认按当前E/B小批独立锁定，不能由本提案声称drain已闭合。

最少新增验证建议：用原Hook/Bus及实际ToolRuntime工具effect计数接E adapter，一次allow执行1次且allow rules不增；reject执行0、后续真实工具结果不被猜refusal或整prompt取消；同名两个调用以requestId查到不同原toolCallId且仅对应答复；payload伪toolCallId不覆盖live顶层关联、缺关联/缺list能力零client审批零allow；未知option、重复、timeout后迟allow及旧connection binding均零额外effect；callback取消/异常/断连释放pending并迟答失效。加一个已consume allow后原signal取消的门控反例，证明effect前abort复查及零remember。涉及等待取消用E/B新确认接口同一run持门，callback与工具都实际settle后再验prompt响应，不把旧abortTurn void或EOF当drain。

本节结论为准确接口提案与源码证据，未运行新动态或strict，未将现有permission-roundtrip/permission-hook-lifecycle历史green算本批结果；原方法行号为本次实读位置，后续并发编辑以符号为准。

## 04:00 权限桥首版定向复签（源码范围）

已实读README权限writer补充及E首版：AcpGatewayAdapter、Projector共享acpToolCallId、原SessionInteractionBundle/ProjectSessionRuntimeBundle/SessionMcpRuntimeBundle/ProjectRuntimeRegistry的权限准备事实接缝，以及新权限专项6case源码与后续prepare矩阵源码。D仅本表writer，无生产/测试修改，未重跑动态或strict；E首报6case通过只按原owner回交，不冒最终矩阵或标准互通。

本次源码范围未发现权限归属、关联或迟答放行的具体P阻断：

- live查询在client审批前与提交答复前各一次，精确匹配requestId/toolCallId/toolName，不使用事件payload伪ID；ACP工具身份复用Projector同一个acpToolCallId(runId,toolCallId)，不按名合并。重复事件seen集合只在本次prompt有界保留，不重发callback。
- canPrompt同时要求准备结果available、callback、list/decide、原reconnect及取消确认能力；准备结果由原SessionInteractionBundle实际gateway answerer与最终agentConfig.permissionContext.canPrompt合取，沿原strictPreparation.onPermissionReady回同次Registry entry，缺省false，准备成功后返回副本。原SessionAgentConfigBundle组织/SDK canPrompt及dontAsk限制继续生效，这只是能力事实，不是grant或准许工具执行。
- 两个一次选项仅转原allow/deny、remember:false；原Hook/Bus/ToolRuntime生产未改。第二次live查询之后仍由原Bus.consume校验同次捕获interactionBinding，已失效/旧generation不能授权；delivered失败转错误，不把交付当effect。非法选项/callback失败收束原deny，不写session allow规则。
- 外部取消先标cancelRequested；stopPermissions先abort各实际callback controller，再原deny请求，然后原exact run取消确认。该方法不先await callback，故不会与原iterator等待工具互锁；事件消费继续，prompt最后实际await仍活跃callback任务，callback返回后的guard阻止late allow。原Hook await后signal复查与ToolRuntime effect前abort复查继续归原owner。该结论依赖注入callback遵守实际settle-on-abort合同，非任意client有界保证。
- callback自身outcome.cancelled分支先abort本次controller、原deny，再触发同run取消；reject_once只是拒工具，不直接定prompt终态。active dispose/transport断连仍未开放，未从本批补出全drain或标准通知验收。

首版测试证据缺口已直接交E，建议只新增两个不同分支而不重复旧green：其一callback自身返回outcome.cancelled，验证原pending归零、工具effect零、同run一次取消及真实callback结束（原6case只有外部adapter.cancel）；其二原permission timeout/consume先令live请求过期，callback随后给allow，验证第二次list拒绝、零allow/零额外effect及实际callback结算（原late用例仅覆盖adapter controller已abort）。E正在补的prepare矩阵需分别保真实Gateway准备与SDK配置compose证据，后者不是带预存SDK配置的strict新session成功准备。最终结果/退出待E回交，本节不宣称权限专项或生产profile整体通过。

随后E补交上述两个新增反例，D已只读其源码：client cancelled用原deny且exact cancel计数1、effect0/pending0，允许自然成功与取消的原终态竞争，不从选项伪造stopReason；late allow例先由原bus.consume+deny模拟其他消费者结算，再释放client callback，第二次live检查拒绝，零allow/effect且binding后续拒复用。此例不是实际timeout计时，不能填补真实timeout动态缺证。E首报定向2/2（session75195/chunk92f4c0）但进程尾退出尚待回收，D不提前记exit0；prepare真实profile矩阵首项已过，SDK compose项fixture调用错误后定向1/1 exit0（session4418/chunk24a18b），其失败历史由E保留。最终strict session23596仍在途，最终交付结论待E回交。D未代poll或重跑green。

### 权限桥最终有限复签

已实读E.md §12、当前adapter最终权限分支、四原装配事实接缝与B最终限定复签。最后增量明确在本prompt已有permissionError时拒绝后续审批，走原deny不再问client；no-live也由首次列表精确关联失败拒绝。答复前仍二次核同request/tool/name及原binding，remember恒false，原Hook/Bus/PermissionRuntime/ToolRuntime未改。原权限owner、请求失效及effect前signal复查保持；prepare的permissionPrompt只是实际answerer与最终permissionContext.canPrompt合取的能力事实，不是grant，不覆盖组织/SDK/dontAsk政策。**在上述权限归属、真实关联、一次选项、迟答失效和取消边的有限源码范围，D无剩余局部阻断。**

E最终直接回交已回收退出：两新增D分支定向2/2 session75195/chunk2c03df exit0（结果chunk92f4c0）；最后受影响缺关联/invalid两例session82823/chunkcb4c54 exit0；适用双专项递归strict最终session4975/chunka623de exit0，包含permissionError/no-live最终增量。先前session23596/chunkadf202 strict0是中间结果，不当最终改动的验证出口。动态按原owner交付接收，D未重跑、代poll或独立生成raw；唯一新增raw `/tmp/E-permission-sdk-check.log`只对应SDK compose定向命令，不代表整批日志。

计数按E原表：权限专项10个不同case及prepare新增2个case，以首6、增量及受影响定向分批验证，不声称最终全12重跑。真实createLocalGateway prepare矩阵覆盖interactive/headless/disabled/organization；managed/dontAsk仅实际SessionAgentConfigBundle负例与strict拒已有配置入口，非整条strict SDK配置准备。保留首fixture错误与strict缺字段失败历史；B修复的reconnect取消后误submit及发送失败与callback互等两P2已由B关闭，D只接收其范围，不改原签责。

上述通过不升级真实timeout计时、官方client/标准wire、真实Loop/provider、Linux/Windows、断连/active dispose或全资源drain；注入callback仍必须实际响应signal并settle。D本轮仅追加本表，生产/测试写集空，未新增grant/store/retry、安装、提交、推送或部署。前述“待退出/待交”均为该最终回执前状态。

## 05:30 stdio权限响应定向复签（首版在途）

按README与E请求，只读新增`src/adapters/acp/AcpStdioTransport.ts`及`tests/adapters/acp/E-phase4-stdio-transport.spec.ts`，并核既有adapter取消/dispose调用边和已安装MCP SDK的shared/stdio编解码与基础response schema。D仅本表writer，未执行动态/strict或改transport/adapter。E首报9项4过5失败、strict0，关闭时序正在修，不记本批通过。

权限响应有限源码事实：入站inbound与出站outbound是本连接不同Map；出站只发自身递增`permission:N`字符串ID，response只按当前outbound精确字符串ID匹配，不借入站request ID消费审批。未知/重复/已删除响应直接忽略；数字/null响应不能匹配字符串出站登记。settle先delete当前登记，移除同signal abort listener，再resolve/reject；abort回调使实际requestPermission Promise以cancelled结束，不是race遗弃。匹配ID的非法envelope通过rejectResponse拒绝callback；JSON-RPC error或无合法outcome也拒绝，合法selected仍由adapter核本次allow_once/reject_once及live/binding/remember:false。transport不取得原权限效果或grant owner。

当前所读EOF首版有已知顺序风险：stop先settle所有outbound为cancelled，adapter.dispose却到后续microtask才执行，callback可先resume进入原deny/consumer路径而尚未标原active取消。E已主动报告并正在修为先安装shutdown、同步调用原adapter.dispose使active失效，再结算outbound；D已回交所读仍是旧形状，不另重复立同一个问题。修后需重读实际版本和EOF/取消迟allow反例才能给最终权限失效复签，当前不签EOF已闭合。

首9例源码已覆盖正常permission响应、unknown/duplicate ID，以及EOF待答场景；取消通知后迟allow、多连接隔离由E正在补。D另建议一个匹配出站ID的error或非法outcome新反例，实际验证callback reject→原deny、无allow/二次审批，避免只凭response源码宣称这两个分支动态通过。现阶段没有上述关闭顺序以外的新权限放行P项，最终源码/运行回执待E交付；不代签B等待/写队列、官方ACP client/CLI/provider或全资源drain。

### 最新关闭顺序修后有限复签

已重读最新transport.stop:271与新增专项末段。stop首先安装共享shutdown Promise，随后同步stopped/撤data监听，再同步调用原adapter.dispose；后者原方法同步closed并给捕获active标cancelRequested，之后transport才settle outbound。因此EOF回调即便以cancelled恢复，也已处于原active失效之后，不能先沿未取消状态继续审批；原先顺序风险在本次源码范围关闭。abort/stop的settle仍先删除出站ID、移除signal listener，再结算真实callback Promise，原adapter的guard/live/binding检查和deny/效果owner保持不变，没有新grant或第二权限store。

新增源码反例已核：session/cancel通知后等原abort计数对应的cancelled gate再送迟allow，断言所有原decision为deny且prompt响应仅一次；匹配ID的JSON-RPC error与selected但非法optionId两分支使实际callback拒绝、原deny、只发一次审批且exact abort一次；两个独立transport即使各自ID同为permission:1，也只消费本连接Map，关闭第一连接不取消/close第二，第二仍可独立allow，借用root dispose计数0。EOF用例在原input已结束后直接emit late data，无监听且stopped，不能重新登记/授权。以上是本地双向stream与受控Gateway fixture的源码门禁，不升级真实Hook/ToolRuntime效果计数、官方client或跨进程验证。

**D本次有限源码复签：出站审批响应ID、未知/重复/迟答、signal实际settle及EOF权限失效范围无剩余局部阻断。** E回报EOF/pipe修后定向2/2（chunk483aea）与13项在途，尚未交最终进程退出/strict；D不预记最终13/13或类型通过，不重跑旧green。写队列/handler清理整体仍由B范围复签，真实不响应abort的宿主排空、标准client/CLI/provider缺证保持。D仅追加本文，生产/测试写集空。

随后E直接回交已完成动态结果：首13/13（chunkabdc70）；nested/count界限受影响2/2（chunk9ca633）；matched error与停机late cause两例2/2（chunka200a7）；B后续P2修复后受影响4/4（chunk863679）。当前专项16个不同case，以上分批及受影响复验不累加为不同用例，亦非最终full16重跑。权限代码在D已签后未改，本节按E原执行回交接收，不代跑或把E表尚未追加的内容写成已落盘证据；shutdownCause及write失败同步停止准入新边由B复签，不由D扩签。最新strict仍待E收集出口，D不预记最终strict0。无新增raw日志路径回交，不虚构原始工件；标准client/CLI/provider仍未验证。

最终E.md §16已落盘并实读，E直接回交最终strict session57792/chunk687f6e exit0，全部exec已退出。D按E原owner结果接收上述首13及增量/受影响动态exit0与最终strict0，保留首9项4过5失败、修后8过1失败/迟到error及fixture strict失败历史，不重跑green或生成替代raw。**05:30 D最终有限复签完成：出站permission响应ID关联、未知/重复/迟答拒绝、abort实际callback结算与EOF先失效再结算的权限边无剩余局部阻断。** 16个不同case仍是分批验证而非最终全16联合运行；B的shutdownCause/写失败准入范围由B最终签责。本地双向stream配受控Gateway fixture，不升级官方ACP client、CLI子进程、真实provider、真实timeout/远端effect或全资源receipt。前段待strict/待E表登记为本最终出口前历史；D仅本表文档改动。

## 06:30 A2A client-only 固定 operation scope 复签

本轮按README末节只写本表，D生产/测试写集为空。实际get_goal仍旧phase1目标、status=blocked、tokensUsed=1905356、timeUsedSeconds=3606，remainingTokens/completionBudgetReport为null；不以本轮文档完成伪改旧goal或重建替代。沿execution-discipline，不重跑ACP/MCP旧green、不安装、提交、推送、部署或写shared dist。

### 最终可实施形状

已收E最后收紧及A同步确认：operations从binding移到本次scope，每个实例由可信宿主明确授权一个具体本地call的card/query能力。以下替代此前仅检查operation非空的候选；binding保持远端target的历史绑定，不混入当前query的call。

```ts
type LocalIdentity = Readonly<{
  projectKey: string;
  sessionId: string;
  turnId: string;
  operationId: string;
}>;

type FrozenBinding = Readonly<{
  bindingId: string;
  generation: number;
  projectKey: string;
  sessionId: string;
  endpoint: string;
  cardUrl: string;
  protocolVersion: "1.0";
  protocolBinding: "JSONRPC";
}>;

type CallScope = Readonly<{
  call: LocalIdentity;
  operations: readonly ("card" | "query")[];
}>;

// Host-only construction; no model/SDK-facing configuration entry point.
constructor({
  binding,
  scope,
  credentials,
  fetchImpl,
}: {
  binding: FrozenBinding;
  scope: CallScope;
  credentials:
    | { kind: "anonymous" }
    | { kind: "headers"; headers: Readonly<Record<string, string>> };
  fetchImpl?: typeof fetch;
});

readCard(input: {
  call: LocalIdentity;
  operationDeadline: string;
  signal?: AbortSignal;
});

query(input: {
  call: LocalIdentity;
  target: {
    originSend: LocalIdentity;
    binding: FrozenBinding;
    remote: { taskId: string; contextId?: string };
  };
  operationDeadline: string;
  signal?: AbortSignal;
  previousConfirmation?: TaskConfirmation;
});
```

已实读E.md §18最终合同；以上为其scope相关签名摘录，TaskConfirmation及完整返回类型、dispose沿该节唯一导出，D不另造协议枚举或结果类型。operationDeadline沿原绝对ISO字符串，不延长原限额，前次deadline:number候选已被替代。构造时逐项验证并复制冻结binding、scope.call、operations及headers；所有身份字段非空，scope.call的project/session必须等binding。每method在任何HTTP前要求call四字段exact等scope.call，并核本方法在operations中；非空检查不能代替exact比较。宿主显式发起另一次query时构造新实例，不新增registry。

query另核target.binding全部八字段与本实例binding一致，包括数值generation、endpoint、cardUrl和固定协议，不能只比bindingId。originSend同本binding的project/session，但其turnId/operationId可不同于当前call，禁止为了相等而改写原send身份。remote.taskId必须已有且非空，contextId存在则按原确认核对；无task拒绝且零send探测。target是可信宿主参数，不因该结构可序列化就允许模型直接提供。首批受控fixture的已知task可验证primitive，但不证明其来自持久历史。

### 实际来源与授权含义

| 固定字段或能力 | 原宿主来源与本批可承接范围 |
| --- | --- |
| endpoint/cardUrl/protocol/binding generation | 由可信宿主显式选择并传构造器。URL经结构化解析，cardUrl与endpoint同origin；AgentCard只能验证已选接口/版本，不能重选endpoint、扩大operations或提供凭据。首primitive只用显式构造及受控localhost，不先加CLI、YAML/schema或createLocalGateway选项 |
| projectKey | 后续真实宿主接线复用GatewayDialogBundle持有的原dialog.projects.resolveProjectKey，核对宿主固定项目。其原实现为src/gateway/dialog/projectRegistry.ts的注册项目/明确general project解析；ProjectRuntimeRegistry.resolve只是runtime选择及路径规范化，不是授权。realpath/cwd只核执行路径，不能从cwd合成A2A项目授权 |
| sessionId/turnId/operationId | 原src/agent/tools/ToolContextBuilder.ts的可信execution与turn，经src/extension/hooks/protocol/input.ts的copyHookExecutionIdentity校验；本次取原execution.operationId，不能用模型call.id/currentToolCallId、JSON-RPC id代替。project仍由可信宿主绑定，不从execution猜取。首primitive测试由host fixture显式提供这组可信身份 |
| 本地权限与远端权限 | 构造器输入代表宿主允许该具体call对固定peer执行列明card/query；它不证明远端账户grant或tenant。PermissionContext、trustedContextAuthorizer及其principal不提供A2A远端授权来源，不借用或扩造；首profile不支持非空tenant |
| 原send与恢复target | 后续由A的新a2a_call_admitted/a2a_call_observed version1事件、原writer/完整commit确认及readA2ATarget验证给出。原TranscriptFormat基础envelope或裸taskId不足以放行恢复query。validateSessionPreparation要求新session空历史，不能整段拿来验证已有task的query |

已获宿主授权的anonymous localhost peer无需凭据即可做primitive验证；需要远端凭据而宿主未提供时明确不可用，不从card、错误文本或模型参数提取凭据。标准AUTH_REQUIRED保留等待含义，不变成本地allow、远端grant或completed；HTTP认证错误与标准task状态仍由E分别解析，不能凭HTTP码伪造已确认task状态。

凭据只来自构造器，headers复制后用于固定目标请求；readCard/query均无endpoint、credential或scope覆盖参数。请求不跟随重定向，不因card宣告其他接口而再联系另一endpoint；任何自动card/query重试为0，query即便使用POST也不例外。E §18最终选原Node22 global fetch及fetchImpl注入形式，redirect=manual、credentials=omit，协议headers由adapter最后设定，不借model transport或network重试器。前次networkFetch为候选比较，不再作为要求；其现有timeout主要覆盖fetch返回前，不足以代签本次完整body deadline。E以同一operationDeadline/signal覆盖fetch及有界body读取并实际等待清理，不以headers返回冒称完整响应完成，不用race遗弃底层工作。

冻结只防调用者之后修改输入扩权，不产生持久新鲜度、跨实例撤权或远端效果去重。宿主更换binding后由原owner停止调用旧实例；generation相等校验不意味着旧实例会自动获知全局替换，不声称freeze能取消已发请求。本次没有新registry/ledger、send/followup/cancel、provider发布或终态业务consumer。

### 精确writer建议与最小门禁

已按E §18及协调最新锁定收敛为E独占两新文件：`src/adapters/a2a/A2AClientAdapter.ts`、`tests/adapters/a2a/E-phase4-client-primitives.spec.ts`；类型同adapter导出，不新建A2ATaskContract。D本批仅本表，不开放通用远端provider抽象。首primitive不改createLocalGateway/PermissionContext/ToolRuntime/sidecar operationLedger；后续A原事实接口按A.md第二批另锁，D不跨写。

最小动态建议为固定localhost受控peer：card一次/query一次且send=0；wrong project/session/turn/operation与禁用operation均零HTTP；外部修改binding/scope/headers不改变已构造范围；原send与本次call不同operation仍可查询同项目/会话的完整原binding，改generation/endpoint/cardUrl或无task均拒绝。card广告换接口/版本及HTTP redirect不能让未绑定peer收到请求；匿名成功、AUTH_REQUIRED等待、断连/未知与deadline/body gate各按真实结果分别验证，零自动重试。重复显式query不冒称单次业务消费，受控peer不冒官方peer。

有限结果沿B既有terminal/nonterminal/unknown方案：WORKING、INPUT_REQUIRED、AUTH_REQUIRED均有限返回相应非终态；current unknown不抹除旧lastConfirmation的真实remote/state/source/reference，不转普通completed/failed report。原观察追加确认、本地释放、remote终态及业务消费仍各归原owner；本节不重做B提案。A的冷admitted不能分辨未发与发后丢答，绝不许可重放send；首primitive已知fixture task不提升为恢复验证或P0-27完整交付。

**D对实读E §18的scope/credential来源有限复签：无具体字段或接口冲突，可按协调已锁两文件实施；不需要新增authorize Port、远端principal或多租户体系。** previousConfirmation的task/context须同target且由原host提供真实出处，unknown只保副本；dispose仅停本地准入并等本地IO，不取得远端CancelTask或宿主root所有权。以上不代签尚未实现的释放代码。本轮无动态/strict新结果，官方peer、真实provider、持久恢复与完整结果消费继续缺证，各自只限制相应验收格。

### 首版实际代码的 scope/凭据有限复签

已实读锁定`src/adapters/a2a/A2AClientAdapter.ts`全文件及`tests/adapters/a2a/E-phase4-client-primitives.spec.ts`九项源码；本轮只读复签、仅追加本表，未运行测试或strict。实际get_goal仍旧blocked/计数不变，不更改旧目标状态。E实现中释放代码有并发修改，以下源码范围以本次实际读取为准，不代签B的完整IO/dispose等待链。

| 实际符号/行 | D核实的行为与权限边界 |
| --- | --- |
| constructor:64–80，identityKeys/bindingKeys:29–30，copy:37–41 | 固定1.0/JSONRPC及非负safe generation，binding与scope.call的project/session一致；operations只接受card/query。binding和scope经structuredClone递归freeze，headers经原Headers规范化再独立冻结，构造不发IO。URL规范化后固定，card同origin，无URL账号或fragment，HTTP仅loopback；未导入PermissionContext/principal/tenant或配置owner |
| admission:83–90，readCard:93–100，query:113–127 | 每次call四字段exact且本action在scope.operations中才进入request。query复制target，八字段binding逐项比较，originSend非空且同project/session，历史turn/op不强等本次call；无task或空context拒绝。没有send探测、scope扩展或新任务分支。此处只核宿主参数一致性，不能证明target/原send的持久出处 |
| validCard:103–110 | 只在固定cardUrl读一次后核supportedInterfaces含exact endpoint+JSONRPC+1.0及空tenant，未知required extension拒绝。返回card为不可信快照，没有从card重选endpoint、读取URL、扩operations、提取security scheme凭据或注册provider的调用边。其他advertised接口即使保留在快照中也不取得授权 |
| query:120–151 | previousConfirmation须合法state/source/time及同task/context；当前unknown保原确认副本，合法结果只确认exact task及已有context。401/403在perform归本地auth_required失败，无新task confirmation；真实TASK_STATE_AUTH_REQUIRED从合法Task状态进入nonterminal，不是allow或成功report。真实出处仍由原host承担 |
| constructor:74–80与perform:177–198 | 凭据只由构造器输入；先移除大小写规范化后的Content-Type/Accept/A2A-Version/Host覆盖，再由adapter设协议头。credentials=omit且redirect=manual，固定endpoint唯一fetch，无重试/Location跟随。fetch异常不保原text，HTTP/RPC失败仅留分类与code，无raw error/body/log凭据通道 |

最后一项的凭据结论仅指adapter自己保存的headers与异常路径；成功card/task的原JSON是对端提供的不可信快照，代码没有对远端任意metadata做凭据过滤，不能扩称所有快照绝不含对端回显的敏感文本，也不能将metadata变为授权。构造器及方法目前只供可信host调用，未接模型输入；动态结构存在不等于已开放工具/SDK入口。旧实例仍需原host停用，freeze/本地generation比较不提供跨实例撤权、持久新鲜度或去重。

九项专项源码中，与D相关的反例包括构造零IO与外部binding/scope/headers后改隔离、card改url/version/tenant/required extension拒绝、历史originSend不同turn/op仍可query、scope.operation不等/旧generation/跨origin session/空task/card-only query零网络、401/403无confirmation、redirect目标零请求，以及fetch异常含credential时结果不带该原text。scope其余三个字段与binding其余七字段的逐项检查本次为源码核对，不冒称全部有独立动态反例；有效嵌套冻结同样按实际断言范围登记。

E首strict session428165 exit0按原执行回交接收。首动态session51236已由E进度回报九项7过2失败，失败为原生fetch abort后reader.cancel复报同一流错误导致release unknown；D已读到E加入readFailure同对象区分的修订，但尚无该修订最终定向动态/strict出口，不预记9/9或释放通过。此项由E/B原IO owner处理，D不另开同一问题、不重跑green。

**D实际源码有限结论：固定scope、凭据来源及AgentCard不扩权范围未发现剩余具体局部阻断。** 不代签尚在修复的取消/释放动态门禁、完整A2A互通、持久事实恢复或终态业务消费；本批没有D生产/测试修改。

### 最终分批出口补记

E直接回交最终14个不同专项的分批验证：首九项7过2失败保留；后续scope/native caller-abort/deep三项chunk45337a为2过1失败，失败为declared oversize路径提前abort使cancel重复报错。已实读最终finally顺序为先`const cancelling = reader.cancel()`、再`controller.abort()`、最后`await cancelling`；实际read rejection另由hasReadFailure与Object.is核原同错，独立cancel拒绝仍保unknown。B.md已实读该最终顺序并有限复签无新增本地阻断，完整IO等待范围仍归B，不扩大D签责。

E最终受影响第7/8/9/10/14项5/5，chunkc0c818 exit0；最终strict chunkc3645b exit0，按E原执行直接回交接收，D未代跑。14 distinct是首批加增量、受影响复验的范围，不记为最终全14联合运行；首失败与后续45337a失败不抹除。本次读取时E表仍到§18合同，以上出口明确来自E直接消息，不冒称最终运行记录已落E表或另有raw日志。

本次最终修订未改变D已签的固定scope/凭据来源/card不扩权结论；异常message已作固定分类，远端原JSON仍是不可信snapshot，可能回显文本，不声称已过滤。**D最终有限复签完成，所签范围无剩余具体局部阻断。** 受控localhost、注入fetch与源码覆盖按原实际范围分别保留，不升级为官方peer、远端效果、持久恢复、单次终态消费或P0-27整体验收。本轮只追加本表，无生产/测试修改、无旧green重跑。

## 07:30 首次 send 的 operation scope 有限复签

已收E首次send候选并实读README07:30、原`src/session/events/A2AObservation.ts`的query persist链及`src/agent/runtime/context/CommitReceipt.ts`。本轮仅本文，无D生产/测试写入、动态或strict；E新send签名仍属文档候选，不把前批card/query通过当send通过。

scope.operations可明确扩为`readonly ('card' | 'query' | 'send')[]`，本次send仍须可信host显式授予、四字段call exact及固定八字段binding；现有card/query实例不能由card、请求正文或原query receipt自动扩出send。固定headers/endpoint、无tenant、无PermissionContext/principal远端grant的边界保持。首text-only请求的ROLE_USER、真实messageId、text parts及禁止context/task/reference/tenant支持子集由E唯一校验/复制，admitted原事实须保存相同准确请求，不允许闭包调用时替换payload。

拟`prepareFirstSend(CallInput + 原live writer + FirstSendRequest)`无公开裸send方向可实施，D要求沿现有输入快照门禁在首次await前捕获call/binding/request与原operationDeadline/signal。后续live.execute不接受新请求、延长deadline或替换signal；完整准入确认后、HTTP前再核原scope允许send、exact本地身份/绑定、实例未dispose、原deadline及取消。任一不满足均零HTTP；admit已保存但随后到期/取消也不产生补发资格。

已核原commitTranscript在同writer/稳定operation下先登记pending，再经原queryCommitEntries检查已有条目；已有完整entries会跳过save，并发相同input共享原Promise。由此**完整receipt仅证明持久确认，不证明当前prepare是fresh creator**。不能只用外层prior.length===0或receipt.confirmation==='entries'给每个并发prepare各造闭包。最小实现沿原唯一实际save callback保存本次局部fresh标志/闭包归属，只有该次save实际执行且随后完整单条entries确认的调用可交付live资格；其他并发调用即使取得同receipt，也不能另造闭包。不得把save执行中的未确认资格提前交出。

若写入ack或后续完整核对未知，本次不交live闭包、零send；之后即使读回原完整commit，也只能确认已有事实，不能重新授予发送资格。cold admitted、query事实、可复制receipt/ref或另一prepare调用均不能重造live。此机制借用原唯一live writer/原commit owner，不增registry或持久ledger，不把commit去重提升为远端效果去重；跨writer所有权不能由receipt反推，仍沿原宿主session owner。

同一live.execute必须同步缓存唯一Promise后才进入任何await/效果，同一闭包所有引用返回同一Promise；成功、拒绝、unknown及append失败都不清使用状态、不生成第二次send。HTTP发后响应丢失与观察append未知保原send身份，自动重发/查询均零。SendMessage的task/message oneof、八态及direct message无task身份沿E准确协议类型；观察确认、localRelease、持久append及业务消费各自独立，不因AUTH_REQUIRED或direct message补普通completed report。

本次最小新增反例应落A/E已锁后的专属专项：两个并发prepare共享同准入只产生一个可执行资格、execute并发/重入返回同Promise且send1；admit持门或ack未知零send；已有完整/cold receipt不能再造资格；prepare后改request/deadline/signal不改变捕获输入；commit确认后而HTTP前到期/abort/dispose零send；效果后响应丢失及append未知不重发。D不跑旧green或先写这些测试。

**D对新增send scope方向无具体冲突，fresh creator门禁与原输入捕获须落实在A/E准确签名及随后实现中。** 已直接回交E/A，交协调作锁定依据；本轮不预签尚未落盘的send实现、单次网络效果或P0-27整体验收。

### 首次 send 实际实现的有限源码复签

已实读原`src/adapters/a2a/A2AClientAdapter.ts`本批实现全文件、新`tests/adapters/a2a/E-phase4-first-send.spec.ts`八项源码，以及A的prepareLiveA2ASend实际fresh factory接缝。D本轮只追加本表、不运行或代poll动态/strict。get_goal实际仍旧phase1 blocked，tokensUsed=1905356/timeUsedSeconds=3606，不改旧目标状态。当前E八项专项及strict仅收到已启动回交，未预记通过。

| 实际符号/行 | D有限复签结论 |
| --- | --- |
| CallScope:11，constructor:104–120，admission:123–130 | send只由host constructor显式operations授予，四字段call逐项exact，固定binding/project/session与credential副本仍沿前批。无从PermissionContext、card、tenant或remote文本生成send授权的路径；card/query成功不扩scope |
| firstRequest:72–80，prepareFirstSend:133–143 | 仅准确text-only首次params及固定configuration，无task/context/reference/tenant等额外输入；1MiB请求限额。首个持久await前复制冻结call/request、捕获原operationDeadline/signal与writer，预核send admission；持久输入originSend=原call、binding=实例固定binding，不接模型替换目标或凭据 |
| prepareFirstSend:143–161，A prepareLiveA2ASend:270–287 | A仅本次原save实际append成功置fresh，原完整commit及保存后read确认后才createLive；同receipt的非creator不mint。E只从该factory返回execute，不提供public send方法；execute无输入，普通函数先同步缓存含sendOnce+append的同Promise，再进入微任务，失败/unknown不清缓存。原live writer所有权仍是适用前提，不扩大到跨writer效果去重 |
| sendOnce:164–168，request/perform:264–291 | HTTP前复核原exact scope.send、closed、原期限/取消及并发限额；request同步捕获原deadline/signal并登记controller，deferred perform再按原期限/原signal与dispose的controller取消检查。通过后才置attempted并调用固定endpoint一次SendMessage；attempted只表示进入fetch尝试，不证明peer收到或远端效果发生。绑定不可变，execute无endpoint/binding覆盖入口 |
| perform:289–318，sendOnce:174–200 | 固定host headers及协议headers、manual redirect/omit ambient credentials、原安全失败分类保持；HTTP401/403不造task状态。task/message oneof及source=send_response独立，direct message不造task，不引发grant或业务成功消费；raw peer JSON仍不可信，未称过滤回显。append失败只改变独立observationPersistence，不再发send/query |

八项新专项源码已覆盖native准入与并发prepare唯一资格、同execute Promise/同步fetch重入、首次wire及冷事实无execute、八task状态/direct message、坏oneof/auth/redirect、admission ack丢失、prepare持门时后改request/call/deadline/signal仍用原输入、原signal取消、无send scope、坏请求、延长入参期限无效、准入后dispose、发后丢答/append ack未知零重发。与D最直接相关的捕获/HTTP前反例在新专项:120–152；本次只核断言，不把它们记为动态通过。四字段scope及constructor headers副本还沿前批实际源码合同，未冒称本八项已新增逐字段/逐header动态验证。

**D首次send实际scope/凭据来源、入口captured与HTTP前门禁范围未发现剩余具体局部阻断。** 原完整持久/unique creator细节由A复签、execute/append/dispose完整等待链由B/E负责，本结论不代签在途动态、官方peer、宿主配置/Provider、跨重启重放或终态业务消费。本轮D生产/测试写集为空，无旧green重跑。

### 首次 send 最终出口限定

E原执行者直接回交新八项8/8 exit0（chunkf388f8），包含真实native A factory及受控peer wire/观察冷读、captured输入/原signal、准入后deadline/closed零HTTP、无send scope拒绝、丢答与append ack未知不重发、task八态/direct message。首strict exit2（chunkad28ad）仅task.status别名丢失联合收窄，原失败保留；已实读修为先取经过原guard校验的payload.task.status.state再赋task别名，scope/凭据/门禁逻辑未改变。最终strict exit0（chunk0a84cf），最小既有GetTask wire回归1/1 exit0（chunkcb73a3），均按E直接回交接收，D没有代跑或代poll。

上述新八项为该首send专项首轮8/8，不混同前批card/query十四项，也不冒称重跑全部旧query用例。读取时E表仍为§21合同，本出口依据E直接工具结果回交，不虚称已读最终实施报告或另有raw工件。**D首次send scope/凭据来源、captured输入及HTTP前门禁最终有限复签完成，无剩余具体局部阻断。** 原writer须由host保持至prepare/execute及观察追加结束，adapter的IO dispose不代表持久保存或整条业务排空。保留官方peer、真实provider、宿主配置、followup/cancel、SDK发布及终态业务消费缺证，不升级P0-27整体验收；本轮只改本文且无生产/测试写入。

## 08:00 CancelTask 的显式 scope 与目标出处

按协调只读README08:00、A/E当前组表及此前已核原事实/adapter合同；本轮只追加本文，无生产/测试写集、不运行动态/strict或重跑green。A/E正在冻结短签名，本文仅复签本批权限与出处边界，不将候选称已实现。实际get_goal仍旧phase1 blocked、tokensUsed=1905356/timeUsedSeconds=3606，未假complete或重建。

host可在原CallScope.operations显式新增cancel，仍只授予scope.call四字段exact的本次本地操作访问固定binding/endpoint；card/query/send成功、card capability、原send admission、saved query事实或远端状态均不能自行增加cancel权限。凭据只沿host constructor，不从PermissionContext/principal、tenant或远端文本造grant。新的cancel call可与target.originSend不同turn/operation，但project/session须同固定binding；固定八字段binding、已知task及已有context不得被请求替换。首await前captured与HTTP前scope/closed/deadline/signal/容量门禁沿send机制，授权与完整准入确认各自必需。

| 可接受的原host目标出处 | 准确条件及不能推导的事实 |
| --- | --- |
| A validated host_query_fact | 原validated entries经准确admission/observation refs及完整commit重建，保原完整binding/originSend/已知remote.taskId；只证明host给定目标曾被保存，不证明本地originSend已执行、远端grant或cancel授权。已有target但本次query unknown仍可保目标，不为了取消先自动query/send探测 |
| A validated local_send_observation | 原准确refs/完整commit及关联通过，且保存观察current.kind=task、source=send_response、真实taskId/有效已有context与binding/originSend一致，才能提取RemoteTarget。direct message只有message/context，不能把messageId当task；not_sent或unknown无task观察、仅admitted、复制receipt不能产生已知task |
| 当前unknown但另有旧真实task确认 | 可由host沿其准确原事实继续保同target旧确认及真实来源，不因current unknown擦除；不得跨task/context/binding拼接，不能把send_response/task_query改标为cancel_response。没有可核对的已知task则零CancelTask、零send/query探测，不猜ID |

以上条件由原host/A事实owner验证后构造target，D不新增provenance token、授权registry或远端多租户体系。冷事实可作为已知target来源，但cold cancel admitted与可复制ref不能mint live执行资格；每个新cancel call仍须显式scope.cancel及原fresh creator完整确认，同一execute共享包含一次CancelTask和观察append的Promise，unknown/失败不重置。原operation key不因action切换而另开绕过同call冲突的通路。

取消确认只来自一次真实CancelTask Task响应：id必须exact原target.taskId，target已有context则响应必须一致，且标准state=CANCELED才记录该task远端取消确认、source=cancel_response。COMPLETED/FAILED/REJECTED保实际终态而非取消；WORKING/INPUT_REQUIRED/AUTH_REQUIRED等保实际非终态，不能由“取消请求已发”推CANCELED。RPC不可取消/HTTP auth/丢答/期限/本地abort/dispose仅按真实失败保unknown及同target旧确认；观察append成功或本地release也不补远端取消证据。append未知保已获真实远端确认并独立标持久unknown，零重发；dispose仍只本地IO，不隐式发CancelTask。

最小新增门禁应区分无cancel scope、错误call/完整binding/已知task出处均零HTTP，send direct/unknown无task不能被接成取消目标；同task CANCELED与同task其他状态/异task或已有context冲突、不可取消错误、发后断答、本地abort和append未知不能混签。native fresh/cold/同Promise链按A/E原owner专项，D不复制或代跑。

**D对本批显式host cancel scope与上述已知target出处边界有限确认：未见具体合同阻断；A/E最终短签名须保持这些条件，尚未复签其实现。** 已回交A/E及协调，不升级官方peer、真实provider、宿主接线或完整P0-27验收。

随后A回交准确候选`targetSource={kind:'send'|'query';admission:A2AFactRef;observation:A2AFactRef}`，D有限确认无新冲突。query分支沿原readA2ATarget完整refs/commit：known或unknown有lastConfirmation时取该真实remote/state/source/time；没有confirmation仅用原host target.remote，不提升为已确认远端存在。send分支沿readA2ASendFacts且必须current task/send_response，direct/unknown无task拒绝。当前target的originSend及完整binding须沿所引事实，不由新cancel call覆盖；有真实响应新context时准确保留，不能丢弃已确认context以放宽后续身份比较。

独立CancelTaskConfirmation可保send_response/task_query/cancel_response原来源，不扩旧query TaskConfirmation；本次CancelTask新确认才使用cancel_response。admission.previousConfirmation有来源确认时必须携带且严格等所引事实，不能省略/更换；来源无确认则不伪造。新call不要求四字段等originSend，也不要求刻意不同，只核同project/session、固定binding及本次scope.call exact。以上仍为A/E对齐中的文档合同，D不预签实现或动态。

### CancelTask 实际 scope/出处门禁有限复签

已实读E.md §23最终宽条件合同、原adapter本批constructor/admission/prepareCancelTask/cancelOnce及原request路径、A原helper的cancel校验与source重建、新`tests/adapters/a2a/E-phase4-cancel-task.spec.ts`八项全文。D本轮仅本文，不运行或代poll测试/strict。get_goal仍实际旧phase1 blocked、tokensUsed=1905356/timeUsedSeconds=3606，未改状态。E首八项/strict目前只回交启动，以下不预记动态通过。

| 实际符号/行 | D核实范围 |
| --- | --- |
| adapter constructor:117–133，admission:136–143 | operations明确接受cancel，必须host输入scope.call四字段exact且列有cancel；card/query/send及其成功/receipt均无自动扩权边。原固定binding及独立credential headers副本保持，不新增PermissionContext/principal/tenant来源 |
| adapter prepareCancelTask:177–190 | 首await前复制call/target/targetSource/previousConfirmation，捕获原deadline/signal/writer；预核cancel权限，再逐项核八字段binding、originSend同project/session及非空task/有效context。request.id只由已核target产生，不接额外可替换ID；新call与历史originSend不强等 |
| A cancelAdmission:345–355，checkCancelSource:402–417，prepareLiveA2ACancel:427–431 | 原source双ref经readA2ATarget/readA2ASendFacts完整commit核对。query有确认采用真实remote（含学到context），无确认采用原host remote；send必须current task，message/unknown拒绝。target与previous完整等重建来源，有确认不能省略或改source；源无确认则不造。只接受send/query来源，不借cancel ref递归造资格；随后沿原fresh机制 |
| adapter prepareCancelTask:191–208，cancelOnce:211–215 | 唯一factory授予普通execute，无输入覆盖；首次同步缓存整条cancelOnce+一次append Promise，unknown/失败不重置。HTTP前重新admission核cancel/closed/原deadline/signal/容量，已冻结target/binding不变；原request/perform继续捕获原期限与signal并在fetch前核controller。无send/query探测、自动重试或dispose隐式CancelTask |
| adapter cancelOnce:219–244，A checkCancelObservation:419–423 | response exact RPC ID/互斥result-error，直Task必须同task及已有context；仅真实CANCELED返回canceled，新确认source=cancel_response。其他合法状态保实际terminal/nonterminal；RPC/HTTP/断答/本地abort只unknown并保原previous。A unknown观察还须完整等admission旧确认，不因本地release或append成功补取消证据 |

新八项源码已核native唯一fresh/同Promise/冷事实、query unknown无确认的host目标正例及known学context（第2项:71–77）、无cancel scope/错binding-task-context/伪ref/省略真实previous/send message或unknown无task零HTTP（:80–100）、八态/RPC错误、错响应身份/HTTP auth、admission ack丢失与captured signal/原deadline/closed、发后丢答/append ack未知不重发及本地dispose不造取消确认。该范围为本次源码断言复核，未冒首八动态通过；scope全部四字段/八binding字段逐项比较按实际代码核，不虚构本专项每字段独立动态覆盖。

**D实际CancelTask显式scope、target出处、captured输入及HTTP前门禁有限复签无剩余具体局部阻断。** query无确认正例只允许已保存host目标配本次显式cancel，不提升远端存在/grant；只有本次真实同task CANCELED才是新取消确认。完整fresh/持久校验归A、IO及execute/append等待归B/E，不将此签升级动态/官方peer/provider/业务终态消费或P0-27整体验收。D生产/测试写集仍空。

### CancelTask 首批实际出口与新增在途

E原执行者直接回交首八项8/8 exit0（chunkd5afbb）；首strict exit2（chunkff86bd）为not_cancelable扩展failure错误用于IOResult准入失败类型，原失败保留。已实读修为先独立const denied接原admission，IOResult仅消费该原CallFailure；RPC解析后另设CancelTaskFailure，未改scope/出处/HTTP前门禁。修后strict exit0（chunkc87120）按E原工具出口接收，D未代跑或代poll，不用它提前替代后续新增入口最终strict。

已读新增第9/10项源码：第9通过原native writer保存send task/send_response及unknown query带真实旧task_query确认，再各自准确source refs发显式cancel；该send来源是原helper写入的受控事实，不能冒称本专项先实际网络SendMessage。第10为原生localhost持body后caller abort，await实际query与peer close、保原旧确认及同execute Promise、请求1次；不推远端已取消。两项目前仍仅收到在跑，无最终动态/strict出口，不预填通过。既有第2项query unknown无确认及learned context正例、第3项scope/错binding/source/send无task拒绝按首8实际结果接收。

**D所签scope/凭据来源及target出处范围无新增局部阻断，首八动态/修后strict已有限接收；最终增量出口待E回交。** 本轮仅补本文，未改生产/测试或重跑旧green；官方peer及P0-27整体边界不变。

E随后直接回交最终新增两项2/2 exit0（chunk7566f4）、新十项入口递归strict exit0（session75362/chunk2c41cb），以及旧send原native单项1/1 exit0（chunk8f1405）。D仅按原执行者结果补记，不代跑/代poll；首8/8加新增2/2为十个distinct分批，非最终全十重跑，首strict失败ff86bd保留。新增send来源的实际覆盖仍以上节已读源码为准：真实native helper保存的受控send task事实，不称本项先跑网络SendMessage。读取时E §24尚待落盘，出口来源明确为E直接回交，不虚构raw或已读最终E表。

**D CancelTask scope/凭据来源、target出处及captured/HTTP前门禁最终有限复签完成，无剩余具体局部阻断。** 增量在途状态由上述实际出口补齐；只签本地受控primitive范围，官方peer、远端效果、业务终态消费及全P0-27不升级。本轮仅文档、无生产/测试写入。

## 08:30 followup 独立 scope 合同有限确认

已实读README08:30实施锁及E.md §25完整准确合同；本次查看原adapter/Observation尚未出现followup实现，以下只签文档，不称已核实际入口。D仅本文，不运行测试/strict、不扩大生产写集。get_goal实际仍旧phase1 blocked、tokensUsed=1905356/timeUsedSeconds=3606，不假complete或替换目标。

独立operations='followup'须由host明确授予本次scope.call四字段exact调用，完整八字段binding固定；send/query/cancel或其receipt、INPUT_REQUIRED/AUTH_REQUIRED状态与文本均不生成followup授权。text输入不代表远端认证完成，不从消息更新credentials。原call与originSend可不同turn/operation，但同project/session，originSend不改写；每个新业务输入使用显式新call及新真实messageId，不是旧send未知后的重试。

targetSource仅send/query准确双refs及原完整commit：send只真实task/send_response，direct/unknown无task拒绝；query有lastConfirmation须取真实remote/source/state/time及学到context，无确认只原host target、不声称远端存在或非终态。caller target/previous严格等来源重建，来源有确认不能省略/改标，无确认不补造；不新增cancel/followup递归refs或第二registry。来源真实previous为COMPLETED/FAILED/CANCELED/REJECTED任一态即prepare拒绝、零HTTP，含query current unknown所保旧terminal；只持旧非终态不证明远端当前仍非终态，实际响应仍须核对。

请求固定SendMessage与原taskId；已有context须准确携带，无context只taskId且不能由caller补context，禁止context-only创建新task路径。host新messageId在send来源可与原请求ID比较并要求不同，query事实不含历史请求ID则不声称全历史唯一；text-only/configuration/请求上限沿E唯一合同。首await前captured call/target/source/request/previous及原deadline/signal，HTTP前复核独立followup、closed/期限/取消/容量，原fresh creator及同execute Promise覆盖一次HTTP+append，不因unknown或append未知重置。

响应只有同task且已有context匹配的Task八态或明确同task关联message可接受；message不确认task终态。异task、错context或无task直答均unknown，保原target/originSend/messageId、attempted及旧确认，不保存被拒响应为新目标、不重发或自动query。真实task新确认source=send_response，message/unknown仅保原旧确认，不改成task_query；INPUT/AUTH不触发成功report或远端grant。新task迁移与凭据选择不能由协议通用能力替代本期固定scope。

**D对E §25新增followup scope及target来源/terminal边界有限确认无具体合同阻断。** 实际代码落盘后仅按本范围核入口与HTTP前门禁；现不预签实现或动态。最小新反例为无followup scope、来源伪ref/无task/完整binding不符、真实四terminal含unknown旧terminal零HTTP，query无确认host目标显式单attempt、同task新message、异task/context响应unknown零重发。只列本批必要门禁，不复跑旧green；宿主Factory装配及terminal consumer仍未获本复签生产写权。

### followup 实际 scope/来源有限源码复签

已实读原adapter的constructor/admission、followupRequest:117–123、prepareFollowup:241–274、followupOnce:276–317；A原Observation的taskSource:417–430、followupAdmission/checkFollowupSource:476–503及三个实际helper:561–588；新`tests/adapters/a2a/E-phase4-followup.spec.ts`全文。仅追加本文，无动态/strict或代poll，不扩大D生产写集。以下覆盖本次已落实现，替代前节“实现尚未落盘”的在途状态，不抹除合同历史。

constructor明确接受独立followup，admission:166–173仍要求本次call四字段exact与operations含followup，不由send/query/cancel或INPUT/AUTH状态推权；credential与固定binding副本沿原host constructor，没有从正文/card生成新headers的接缝。prepare首await前复制冻结call/target/source/request/previous并捕获原deadline/signal/writer，八字段binding逐项等实例、originSend同project/session、task非空及context有效；execute不接新输入。

followupRequest要求taskId准确等target、有context时准确携带而无context时禁止caller补入，text/configuration及1MiB支持子集复用原首次请求校验。adapter预拒真实四terminal previous；A又校合法source/remote、拒cancel_response和四terminal，checkFollowupSource将完整target/previous与准确原send/query事实重建值deepEqual，因此省略真实terminal旧确认不能绕过。send只current task，并核新messageId不同原request；query无确认仍仅原host target，可显式attempt，真实确认学到的context保留，不宣称全历史messageId去重。

A prepareLiveA2AFollowup在出处核对后调用原prepareFresh，E只从该返回取得普通execute；首次同步缓存包含private followupOnce及一次append的同Promise，unknown/失败不重置。followupOnce再核原scope/closed/deadline/signal/容量后只向固定endpoint一次SendMessage，原request/perform捕获与controller门禁保持；固定target/request不提供HTTP前替换路径。原writer必须由host保持至prepare/execute及append结束，IO dispose不升级为业务全排空。

实际响应Task须同taskId/已有context及合法八态；关联Message须同taskId、真实message/context并通过原mapper。异task/context、无task直答或坏oneof仅protocol unknown，结果保原target/requestMessageId/dispatch及旧confirmation，不接管新task或重发。task新确认source=send_response，message/unknown只保原旧确认；A checkFollowupObservation对非task观察再核旧确认严格等admission，不由消息或append成功制造终态/授权。

新专项源码已核独立scope拒绝（仅send/query/cancel）、错binding/伪ref/省略真实previous/错请求task-context、四terminal且query current unknown的双拒绝（带或省略previous）、query无确认与learned context正例、send来源新messageId、同task八态/关联消息、异task/无task响应unknown保attempt、输入及source持native save gate后改、原signal取消/期限/closed及丢答/append未知不重发。send来源正例是原native helper保存的受控task事实，不冒先实际网络SendMessage。本次只签源码断言，E动态仍由原执行者收取，D未运行或查询其进程，不预记通过。

**D followup实际独立scope、target来源/terminal拒绝、captured及HTTP前门禁有限复签无剩余具体局部阻断。** 原完整fresh/持久验证及IO等待分别由A/B/E签责，不扩大为官方peer、真实provider、宿主装配、业务终态消费或全P0-27验收。本轮D仅本文，生产/测试写集空。

### followup 最终分批出口限定

E原执行者直接回交新专项首九项8过1失败（chunk940725），失败仅fixture把undefined传入带默认值state从而误造确认；原失败保留。已读当前source fixture以显式null表示无确认，真实宽来源正例不再落默认state。修后只跑该失败项及新增RPC/HTTP、成功快照两项，合计3/3 exit0（chunk7ed00d）；共十一个distinct分批已有通过，非最终全十一重跑。首strict exit2（chunk96fd80）仅fixture source联合类型，保留失败；最终strict exit0（chunk0ff228），最小旧native send单项1/1 exit0（chunk7bb2b9）。以上按E直接原工具出口接收，全部运行由E回交已退出，D未代跑或代poll，不虚构raw工件。

E确认生产无后改，D所读实际scope/来源及HTTP前门禁结论保持。**D followup最终有限复签完成，所签独立scope、target来源/terminal拒绝及captured门禁无剩余具体局部阻断。** fixture修复与分批green不升级为完整A2A验收；官方peer、真实provider、宿主装配及单次业务消费缺证保持。本轮只补本文，无生产/测试修改或旧green重跑。

## 09:00 A0900-final-1 可信 host selection 来源复签

已实读A.md唯一最终`A0900-final-1`及E.md §27、README09:00，另核原Registry.buildRuntime、Factory.createSession/composeDisposer与原consumer六字段定义。当前原Registry/Factory尚无a2aHostSelection实际接线，本节仅确认最终短合同的实际来源映射，不将规划写成生产完成。D只本文，无生产/测试写入、动态/strict或旧green复跑。实际get_goal仍旧phase1 blocked、tokensUsed=1905356/timeUsedSeconds=3606，未假complete或替换。

| 最终字段/入口 | D确认的唯一来源及边界 |
| --- | --- |
| A2AHostSelectionFactory | 原ProjectRuntimeRegistryOptions可信程序回调`a2aHostSelection({projectRoot,snapshot,generationId,generation})`，原ResourcesBundle.stage取snapshot后调用、验证并深复制冻结，沿resources/runtime.a2a传Factory。endpoint/card/protocol/credentials/允许actions只来自该显式selection，不从模型、SDK、card、任务正文或PermissionContext补值 |
| generation及binding | 原Registry同次分配UUID generationId与单调safe integer generation，失败候选不回用/溢出拒绝，不parse UUID。Factory bindingId=`JSON.stringify([selection.bindingId,generationId])`，generation为真实数值，projectKey准确runtime.projectRoot、sessionId准确context.sessionKey。canonical项目由原host解析链提供，context alias/cwd不能替代；UUID防新Registry数字重用混旧binding |
| 每call scope | host程序调用原返回Handle只读a2a.execute，action须在selection允许集合内；准确project/session、非空四字段call核过后，每call新client只给该action，不能将允许send推成followup/cancel。旧INPUT/AUTH、任何card/成功/receipt不扩权，caller不传endpoint/credentials/generation或替代writer。selection只含send/query/cancel/followup，不开放发现card或模型Provider |
| 原writer/finite | Factory在原__configure取exact input.storage.transcript及最终compose后的原OneShot实例，不new/包装writer或换原finite owner。consumer六字段由可信host保持首业务身份含首turn，后续query/followup/recover不能换turn绕消费；每call本地turn与consumer首turn可不同，不能把它们强等或混用 |
| recover | caller必填真实LocalRelease证据，冷缺证传unknown；无本次IO不证明历史released。source的confirmed标签须原loader核准确refs/完整commit及当前八字段binding，换generation拒旧facts，不能重绑旧task；recover零网络、零旧live恢复，unknown不得消费terminal |

A最终类型`ProjectSessionHandle = AgentHandle & Readonly<{a2a?: SessionA2AHostPort}>`以原同一Handle对象只读属性发布execute/recover，不新建session lookup registry；缺runtime.a2a时无端口。E pure helper只接Factory私有提供的client/binding/writer/真实finite，operation不提供这些依赖覆盖。query还必须原admit确认→原client.query→原append确认→finite，不能以primitive网络答复冒持久出处；其余动作沿原fresh/同execute。caller supplied target/source仍须既有事实核读，host-only类型本身不证明远端授权。

输入在首await前捕获，原signal与本地abort合并；真实完整prepare→execute/append→finite及client释放先登记到原Factory私有有界活动集合。early listener先同步stop、handle.abort，再await整drain，不能等后置configuredDisposer才阻transcript.close，也不能反等Handle/session dispose。此处D只确认权限有效期随原owner停接的合同，不代签A/B尚未实现的无等待环或资源收束。可信host持有配置/consumer及真实release证据是前提，不新造撤权store、远端principal或自动新鲜度保证。

**D对A0900-final-1最终host选项、固定binding及逐call scope的来源有限确认：无具体合同阻断，可据此锁定原owner实现。** 不将Registry.resolve当独立授权、不声称createLocalGateway/SDK已有透传或公开Provider。代码实施后再核实际selection冻结/固定来源/单action门禁，当前无动态验收；官方peer、真实provider、全P0-27仍独立缺证。A/E表新专项文件名有候选差异，最终精确测试路径由协调实施锁统一，不影响本来源合同。

### A0900-final-1 实际装配及 URL 来源补修有限复签

已实读实际Registry、ResourcesBundle、SessionRuntimeBundle、Factory及新SessionA2AOperation全文相关入口，并读新`tests/cli/E-phase4-a2a-session-operation.spec.ts`当前六项源码。D本轮只追加本文，无生产/测试写入，不运行动态/strict、不查询E在途进程。实际get_goal仍旧phase1 blocked、tokensUsed=1905356/timeUsedSeconds=3606，未改状态；本节替代前节“尚无实际接线”的在途描述，保留合同历史。

| 实际符号/行 | D有限核实结果 |
| --- | --- |
| Registry.buildRuntime:1738–1744、runtime:1825 | stage前先检查计数safe integer及溢出，再递增并分配真实randomUUID；失败候选不退回计数。同一UUID传Resources并成为runtime.generationId，没有UUID解析或散列造generation |
| ResourcesBundle.stage:227–246、resources:436；SessionRuntimeBundle:112 | snapshot后仅调用可信程序selection回调；structuredClone隔离原对象，再校bindingId/四种operations，以原adapter constructor验证URL/protocol/credentials且不发IO，递归freeze后沿resources/runtime.a2a传下去。缺selection则无a2a资源 |
| Factory.create/recreate:169/236、composeDisposer:386–398、publish:425–432 | 原context.sessionKey传入原Handle的sessionId；binding.projectKey取runtime.projectRoot，sessionId取该原Handle。exact input.storage.transcript注入helper，finite委托最终input.dependencies.oneShotSubagentPort的原consume方法。成功创建后在同一原Handle发布不可写/不可配置的a2a端口，缺selection不发布；失败走原Handle清理 |
| Factory.createSessionA2AHost:446–451、479–491 | 再复制generation，显式仅列八字段binding；credentials及operations不spread进binding。每次execute首await前捕获数据，核host active、容量、六字段consumer、允许action及准确project/session；新client只获captured.call与单一captured.action，credentials仍由selection闭包提供。constructor继续校四字段call；operation不能替换writer、endpoint、generation或凭据 |
| SessionA2AOperation:38–67；Factory.recover:493–498 | helper只消费注入的writer/binding/finite；send/cancel/followup最后显式writer覆盖，query按admit确认后query、append、finite，append未知保原远端结果并给observation_unconfirmed。recover要求caller真实localRelease并沿原loader重读准确refs及当前完整binding，不因无新IO造released；无网络或旧live重建入口 |

E直接回交原合法`unused/../rpc`专项复现exit1（chunkf7bd98）：adapter constructor将URL规范化，而Factory原字符串binding使finite比较invalid_source。已读取本次修后ResourcesBundle:232–245：先深复制selection，再以`new URL(...).href`规范化endpoint/cardUrl，随后仍过原constructor的scheme、userinfo、hash、同origin及credentials校验并freeze。Factory与adapter由此使用同一规范表示；这里只统一同一真实地址的来源表示，没有从card/响应选择新endpoint或增加action。该失败保留，修后受影响case及strict目前仅收到在跑，不预记通过。

新专项当前六项源码覆盖真实Registry→Factory→原Handle、native storage和localhost HTTP；包括非规范URL且finite waiting、selection原对象后改不影响凭据/endpoint、事实不带credentials/operations、四动作及零HTTP恢复、admission/append丢ack、跨session/generation、缺配置/坏binding，以及仅query selection拒send且零持久化。以上是源码断言范围，不冒充动态结果；controlled localhost不是官方peer或真实provider。consumer首业务六字段仍由可信host保持，Factory只校形状与本session，不新建身份历史registry，也不强等当前call.turn与consumer首turn。

early dispose listener确已先stop、handle.abort，再返回host.drain；活动集合上限8，登记整条prepare/execute/append/finite及client清理。D只核权限随原owner停止接纳及该接线位置，不代签A/B对全部等待关系、dispose竞态和IO排空的专项结论。此次所审类型/调用链只增加host程序端口，未由此得到模型工具、SDK或公开Provider入口。

**D对最新实际host selection快照/规范化、真实generation、固定八字段binding、单action scope及writer/finite来源有限复签：所审范围无剩余具体局部阻断。** 动态与strict由E回交，生命周期完整性由A/B专项签责；不升级官方peer、真实provider、全P0-27或全局exactly-once验收。D生产/测试写集仍空。

### A0900-final-1 E操作专项最终出口补记

E原执行者直接回交，D已读取E.md §28落盘记录：URL补修后只跑受影响actual Registry selection用例，session58950/chunk2eaafa exit0、1/1；最终E四生产入口递归及该专项strict，session21917/chunk261509 exit0。原真实URL差异失败f7bd98保留，不以修后通过抹除。E文档no-index check chunk9e17f3无诊断、差异预期exit1，作为文档检查记录，不算动态门禁。

§28另明确首五项3过2失败（e0d1ad），修正两项断言后只跑该两项2/2（21698f）；补cold reopen recover及单action后只跑受影响两项2/2（79a7a8）。据原执行者记录，当前六个distinct用例分批已有通过，非单次最终全六回归。D仅接收原执行者出口并核落盘表，未代跑、代poll或虚构raw工件；前节URL修后及strict“在途”状态由上述实际出口补齐。

**D来源/scope有限复签保持，E操作专项及最终strict出口已有限接收。** A生命周期动态门禁仍待原owner回交，E与D均未代签；官方peer、真实provider、远端效果exactly-once及全P0-27边界不变。本轮仅追加本文，无生产/测试修改或旧green重跑。

E随后直接回交第七项窄补验，D已核E.md §28末节落盘：真实host INPUT_REQUIRED send→AUTH_REQUIRED query均waiting，随后terminal query消费、同consumer新query refs为already_consumed，原JSONL仅一条a2a_terminal_consumed、零subagent_completed。仅新例session93022/chunke99c36 exit0、1/1；生产无再改，末次E四入口及全部新专项递归strict session84802/chunk656824 exit0。累计更新为七个distinct分批通过，非单次全七回归；旧strict出口保留，末次以656824为准。D只接收原执行者记录，不重复审已绿代码、运行或查询测试；A生命周期动态门禁及互审仍待原owner，有限来源结论及整体未验收边界保持。

### A正式Factory配置/scope及recover门有限复签

A正式回交后，D仅重读实际Factory:49–55、create/recreate的context.sessionKey与发布点、composeDisposer:382–432及private host:442–532，并核A表正式实现/分批出口/对E互审末节；不泛化重审，不运行、查询或代收测试进程。本轮仅追加本文。

实际原configure先执行，随后只在runtime.a2a存在且原storage、compose后的input.dependencies.oneShotSubagentPort、active Handle齐备时构造staged host。writer准确input.storage.transcript，consume闭包保持原port receiver；没有另建writer或OneShot。binding明确八字段，projectKey为runtime.projectRoot、sessionId沿context.sessionKey创建的原Handle，generation/规范化endpoint/card/protocol来自E原runtime selection；credentials和允许actions留私有selection，不spread进binding。首await前复制冻结operation，host准入核consumer六字段和同session，再核允许action及准确project/session；adapter只获captured.call和该单action。consumer首业务身份由可信host保持，不把当前call.turn强等首turn，也不由Factory另造身份历史或远端grant。

端口只在原resume/create成功后定义于同一原Handle，属性不可写/不可配置且port冻结，随后由staged转active；无runtime.a2a则无端口。recover类型要求localRelease，实际复制request后沿同active/capacity/consumer门登记整Promise，仅将原writer、固定binding、captured consumer/source及localRelease交原finite；confirmed标签仍需原loader核事实，不发HTTP或恢复旧live。真实release证据由可信host负责，cold缺证须unknown；该类型/透传不自行证明release真实性。early listener实际同步stop→handle.abort→return drain，max8覆盖execute/recover，符合本次来源权限随owner停接的有限边界；完整生命周期动态仍归A原执行者。

A表正式出口已落：15个distinct新场景按6+6+2+1通过，依次902696、9d8a87、88da86、882f3b，非修后单次full15；最终入口递归strict session52261/chunk91571f exit0。D按A直接回交及落盘表有限接收，未独立复核全部测试源码或代跑。首fixture/env及rejection断言失败dae85f/51c59b、active fixture严格失败982be2及人工停止f41109等原失败保留在A表，不称全程无失败。最小旧Factory两项045cca不另计新distinct。A对E最终七项及URL规范化的源码互审亦已回交无所审阻断；其披露的早期五项代跑d4118a仅当时快照、不替代E最终出口、不另计distinct。

**D对A正式Factory的配置/scope来源及recover门有限只读复签：无剩余具体局部阻断。** 前节“A动态门禁及互审待回”现由A原owner上述回交补齐，但不将D来源复签冒作独立生命周期全审；官方peer、真实provider、远端effect exactly-once、SDK模型入口及全P0-27均不升级。D仍无生产/测试写入或运行。

## 09:32 原条款与D增量日志收口复核

按README09:32仅核D原scope/MCP/资源来源与外部边界，不开放搜bug。实际get_goal仍旧phase1 objective、status=blocked、tokensUsed=1905356、timeUsedSeconds=3606、updatedAt=1792473003，remainingTokens/completionBudgetReport=null；旧objective中的Linux失败文字不代表其仍未通过，工具不能恢复/改目标，不假complete或建替代。本轮只改本文，无生产、测试、SSH、安装、部署或旧green重跑，模型不变。

| 权威原条款 | 实际符号/来源 | 已有原出口及当前状态 | 未完格/最小后续writer与验证 |
| --- | --- | --- | --- |
| P0-26:257/260；ACP §4:77、82–88，审批归原owner、准确关联、迟答失效 | AcpGatewayAdapter.permission/原listPermissions两次核requestId-toolCallId-name，interactionBinding与remember:false；ProjectSessionRuntimeBundle的permissionPrompt为原answerer与最终canPrompt合取，原Bus/Hook/ToolRuntime仍效果门禁 | 已实现本地一次选项/缺能力fail-closed；D前述权限有限复签与E权限10+prepare2 distinct分批、最终a623de strict0。不是实际timeout计时或所有原生渠道认证 | 官方client/真实provider及真实timeout为外部或专项缺证；不凭事件payload/父授权补grant。E原adapter/准备owner仅对具体缺口另锁，无D新增权限规则提案 |
| ACP §5:94–100/126，MCP独立namespace、全ready/schema固定 | D McpRuntimePort.discoverTools、Runtime.discoverTools、Client.listTools(signal)、Bridge.FromSpecs；E SessionMcpRuntimeBundle.compose:147–180消费同一报告，原Session registry/resources持exact registration | 已实现：缺server/非ready/失败非零工具成功，取消不late ready/不缓存、纯映射不二次发现。D原validation.json首3过1失败、失败项修后1过及strict0；E原装配9/9、strict0见本表:98 | 真实SDK InMemoryTransport与受控Runtime装配是两种证据，非真实MCP stdio子进程/官方ACP client。运行中schema热换及无法核对旧配置的恢复显式拒绝；不从客户端command推执行授权 |
| ACP §6:134/140，取消后drain再释放；ME:428四边界 | 原Gateway/Handle与SessionMcpRuntimeRegistry exact entry、ProjectMcpRuntimeProvider generation lease；D只提供原工具/执行资源取消与排空 | 已实现且受限定复签：E MCP装配失败stop gate、另一session/宿主不受影响；权限stdio EOF先失效再settle，原16 distinct分批、687f6e strict0。不把abortTurn void/MCP close/EOF当全资源receipt | 任意不响应abort的callback、真实远端进程退出及全资源释放未获通用有界保证；B/E原等待owner保留unknown。D原SDK取消只证明本地request结算 |
| ACP §3/§4:76/88及§6:139，可选客户端执行/交互 | 原SessionExecutionProvider/PermissionContext为host执行与本地policy；adapter canElicit:false及可选能力声明 | 显式不支持client fs/terminal、通用提问及持久always授权；host world能力不等于client terminalId，resource URI引用不自动读取 | E核十一类能力拒绝，不由D补模拟client执行或第二审批体系；官方client声明这些能力的双端证据仍缺 |
| P0-27:266/270；ME A2A-T1:437/443，配置/scope与card准入 | E Registry callback→Resources clone/URL.href/validate/freeze→runtime.a2a；A Factory显式八字段/每call单action；adapter.card为独立primitive | 固定scope/凭据来源已实现并有限复签；E七distinct分批/656824 strict0，A十五distinct分批/91571f strict0。card不造grant，PermissionContext/principal/MCP ID非远端授权来源 | **未实现host card激活准入**：当前selection只允四action，Factory未在激活前调用card。primitive存在不满足“缺必需能力拒激活”。最小由E原adapter/selection准备owner给card验证结果与激活接缝，涉及Factory发布则A唯一writer；协调另锁后只补缺卡/不兼容/缺必需能力零send及合法卡激活用例，官方peer另列缺证 |
| ME A2A-T2/T4:444/446/448/450，已知task/取消确认/凭据 | 原source refs与完整binding，adapter独立send/query/cancel/followup scope；本地释放不产生remote CANCELED，AUTH文本不更新credentials | 已实现本地host-only有限链：unknown保原身份/旧确认、原事实loader拒跨session/generation、recover必填真实release，INPUT/AUTH waiting且零旧完成；沿前节A/E原出口，不累加用例 | 显式不支持模型/SDK远端Provider及对外A2A服务；真实远端授权、官方peer/真实provider与远端effect exactly-once缺证。真实consumer/release来自trusted host是前提，类型不是验证远端grant |
| ME A2A-T5:428/448/450，卸载/替换/本地释放与远端分证 | Factory early listener同步stop→handle.abort→drain，原Handle close；替换新UUID binding不接旧facts，raw session.dispose/裸Factory.dispose非该端口释放保证入口 | A原15 distinct分批涵盖gate/失败/重建；D仅复签权限停接与来源，不代A/B全等待审计。连接释放不取消remote task，不迁移到新endpoint | 官方peer下四场景与远端在途核对仍缺证；准确外部peer输入由E，原Handle路径由A/B，不用本地active=0补远端完成 |
| P0-28:273–279；SEP-07/08、ME conformance，真实环境来源 | 原Linux Node22/nsjail/rootfs独立dirty闭包built；D原LIFE/import及execution fork工件；Host.getForkCapabilities只按原source owner，Nsjail storage:current/historicalFiles:false/executionState:false | Linux原两LIFE ID已由原入口PASS核销（一个TAP case对应两ID）；后续真实fork build/run0、1/1见phase1 D末节。阶段3当前bytes/owner换代能力查询已交；历史文件checkpoint/旧执行状态恢复显式不支持 | 仍外部缺证：delegated cgroup资源enforcement/回收、适用规范原件、官方provider/冻结旧peer与SDK发行、Windows原生，以及本轮ACP/A2A Linux真实协议链。无cgroup不抹原LIFE/普通nsjail通过；旧完整62PASS/2FAIL/3NOT_RUN/1N/A不重算。本轮不重探环境 |

### D本阶段catch覆盖增量及具体缺口

原权威为`docs/plan/phase-1/catch-logging.md`：每条catch及同等Promise.catch路径明确日志，预期取消debug/info、异常warn/error，保原错误/fallback；不能只假设上层最终记录。本阶段D准确生产增量仅四MCP文件，已读四文件实际diff并将以下符号作为原D handler覆盖清单的阶段4增补；不重枚举全项目，不用旧路径计数称当前全覆盖。

| D增量handler/文件 | 实际日志、关联与原语义 | 本轮判定/最小修复验证 |
| --- | --- | --- |
| McpRuntime.discoverTools catch:155–158（新增） | 非取消走原logCatch warn/mcp.runtime.discovery_failed，关联serverId，错误仅name/code，返回固定safe error；但input.signal.throwIfAborted在日志前，取消会绕过该层日志 | **未补齐**该catch取消分支。最小D唯一writer原McpRuntime.ts：在取消重抛前明确debug记录原reason/serverId，非取消保原warn及报告；不改变throwIfAborted、等待或fallback |
| McpClient.listTools catch:241–243（新增） | 仅throwIfAborted后重抛，无本层日志；真实SDK拒绝通常已由原callWithReconnect记录，但该catch自身及任意当前signal原因没有明确覆盖声明 | **按每catch原条款未补齐**。最小D唯一writer原McpClient.ts：明确debug取消或warn异常日志、关联serverId，保原signal.reason/非取消原错与不缓存；避免重复同层记录，不因底层常见日志省略该路径 |
| McpClient.callWithReconnect catch:286–287（原handler改动） | 已有logCatch warn带serverId，helper将标准AbortError/ABORT_ERR降debug；随后原signal.throwIfAborted，避免SDK abort误分类timeout/recycle，非取消原重连政策保留 | 已有日志调用；SDK包装取消可能仍warn，最小可在同一D日志补修中按signal.aborted显式选debug，保持原异常与重连边。新增listTools日志不能证明所有旧client handler动态覆盖 |
| Port、Bridge本阶段新增/修改段；Promise.catch | Port只类型、Bridge复制spec纯映射，增量无新catch/Promise.catch；旧Bridge执行catch原warn关联serverId/toolName仍存在 | 无本阶段新增handler缺口；没有借此重新签四文件所有旧分支或D全目录。A Factory/E adapter/helper/CLI属原writer，D仅来源复签不并入自己的日志已完成数 |

上述两新增catch的日志缺口需协调另锁D两原生产文件及新增定向测试范围后继续；本轮不修。最小验证仅对这两handler故障/取消捕获日志，断言serverId、debug/warn、安全字段及原错误/取消reason严格保留，既有SDK取消例仅在真实受影响时定向复验，入口strict；不重跑完整MCP/ACP/A2A green。

底层沿既有`src/tool/catchLogging.ts:12–28`：字段白名单、仅错误name/code，RuntimeObservation可用则原logger，无scope走fd2；logger/getter失败以固定fd2文本降级，fd2也失败时明确不再递归，不覆盖业务错。该helper阶段4未改；旧D日志专项对sink/getter失败、无stdout及原错保持的证据沿阶段1，不称新动态验证。ACP CLI独占进程的console→stderr由E原`pilotdeck-acp.ts:72–75`，D helper本身不写stdout；这只是源码输出边界，官方stdio互通/全部宿主logger及E新增catch覆盖须E给证据。

原D全域清单最新阶段1增量为246生产路径、458位置（D457/B scheduler仅枚举1），位于`phase1-execution-fork-hook-20261020/catch/increment-review.json`；旧245/451是更早快照。上述计数不包含本阶段两新增catch，不算术拼成新全域认证。旧非JS/嵌入/排除与Windows/Electron/LSP实机限制继续原表，未重新审所有旧handler、运行平台或第三方生成物。**当前D阶段4日志仍有上述可执行缺口，全项目日志及阶段4均不得仅凭局部green宣布完成。**

### 09:32正式锁后D两handler日志窄修交付

协调在README追加正式锁后已实施，仅修改原`src/mcp/runtime/McpRuntime.ts`、`src/mcp/client/McpClient.ts`，新增`tests/mcp/D-phase4-discovery-logging.spec.ts`及本文；不跨写card接线。Runtime catch在取消重抛前明确`debug/mcp.runtime.discovery_cancelled`记录原signal.reason与serverId；非取消继续原`warn/mcp.runtime.discovery_failed`及固定safe error报告。Client.listTools catch明确`mcp.client.listTools.failed`，signal已abort取debug/原reason，否则warn/原error，随后仍原throwIfAborted和throw error。原callWithReconnect仅将signal.aborted时既有日志级别改debug，记录原SDK异常，原reason抛出、timeout/reconnect分类及缓存均未修改。

本节是前述覆盖增补两新增handler缺口的实际补齐记录：Runtime每分支已有明确日志，Client新增catch两分支已有明确日志，原helper改动handler亦保持serverId及原错误路径。没有新增catch或Promise.catch，未重建全域handler表；前节“待另锁/未补齐”保留为修前历史，不再表示该两项当前开放。安全字段/防递归继续沿原tool/logCatch，无新sink、配置或stdout写入。

| 本轮实际命令/出口 | 结果及证据限制 |
| --- | --- |
| Node22清NODE_OPTIONS，`node --import tsx --test tests/mcp/D-phase4-discovery-logging.spec.ts`，chunk0b2ee6 exit0 | 新4/4，0fail/cancel/skip，总569.618083ms。Runtime故障safe fallback、取消exact reason，以及Client故障exact原McpClientError/取消exact reason，均分别在正常和抛错observation sink下验证debug/warn、serverId/原关联及安全字段。Client再核一次失败无重试/不缓存，下一成功正常缓存；4 distinct不将sink分支另计用例 |
| 同Node22，`node node_modules/typescript/bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck --types node tests/mcp/D-phase4-discovery-logging.spec.ts`，chunkf82ed2 exit0 | 新入口递归依赖strict无诊断 |
| 原两生产文件`git diff --check`，chunk7ae77d exit0 | scoped空白检查无诊断；新文件/本文no-index结果另附回交 |

抛错sink的六条固定`runtime-observation:record ... diagnostic failed thrownType=object`为预期防递归fallback，原错误/取消及safe报告均未被覆盖。Runtime测试只替原client.listTools注入拒绝/取消，Client测试只隔离transport setup并注入底层listTools，原listTools及callWithReconnect真实执行；没有启动MCP进程、官方client、provider或Linux。生产差异仅日志，无SDK signal/等待/reconnect/cache行为变化，故不重跑原SDK取消或整套green。没有新增raw工件路径，不虚构原日志文件；准确原工具出口为上表chunks。

本轮实际get_goal仍旧blocked、tokensUsed1905356/timeUsedSeconds3606、updatedAt1792473003，remainingTokens/completionBudgetReport=null，未改目标或假complete。所有本轮exec已退出。**D本阶段两新增catch及该helper增量日志缺口已按窄锁补齐并定向验证；旧全项目日志及阶段4整体仍按原未验收边界，不由此宣布完成。**

### Card激活新增来源/能力边有限只读复签

按A请求，仅实读最新Factory create/recreate发布与回滚、原host.verifyActivation/track/stop/drain，E原verifySessionA2AActivation全文、adapter readCard/validCard及A新`tests/cli/A-phase4-a2a-card-activation.spec.ts`全文，并核A正式card末节及E §29.1短合同。无生产/测试写入、动态/strict或代poll；本轮仅本文。get_goal实查仍上述旧blocked及原计数，不改目标。

| 所审实际边 | D核实的来源/权限与证据限制 |
| --- | --- |
| Factory:190/262、verifyActivation:546–563、activate:565–567 | 原create/recreate取得完整未发布Handle后先await verify，成功后才原publish；assembly.failed保原错误且不启动GET。verify只staged一次，成功IO与client清理后再核staged/Handle active并置verified，activate再次核verified。缺selection无端口且无GET |
| Factory:469–472、549–558 | 独立client沿同显式八字段binding及selection.credentials，仅scope.operations=[card]。行政call的project/session来自binding，turnId为a2a-activation:generationId构造标记，operationId为原host新UUID；私有30s期限及controller只用于card scope/日志，不来自模型/card，不入业务facts/consumer。不是新增caller signal API，也不保证任意不响应abort的peer有限drain |
| E helper:34–70、adapter:394–411 | 原readCard只到固定cardUrl GET，原validCard核固定endpoint/JSONRPC/1.0及不支持required extension。helper核available、真实localRelease及outcome/snapshot完整八字段binding；send/followup要求至少同一skill有效input/output均text/plain，非空override优先、空沿defaults。query/cancel不要求标准不存在的能力flag，optional streaming/push不被冒成必需能力。卡片只兼容性发现，不增加四action授权、不改endpoint/凭据、不选择授权skill |
| Factory track:496–516、stop/drain:569–588及原early listener | 校验首await前纳原活动Set，全任务包含原client.dispose；stop覆盖staged controller/IO，early listener等待整任务。校验失败清理后才原Handle.dispose及rollback；独立cleanup错误保原聚合。D只签该来源/释放接线与权限不扩张，无verify反等Handle.dispose/自身drain路径；完整等待竞态仍A/B原专项签责 |

A新13 distinct源码断言已核：404/坏shape/错interface/缺text均拒激活、业务POST=0但允许一次GET；GET body及client cleanup持门时未发布；合法card后只读同Handle并真实send waiting；行政turn不入native事实。未发布Handle关闭/迟到available、期限前检查、拒绝+独立cleanup聚合、缺selection零GET、recreate先旧释放再新GET、assembly原错零GET、available但release unknown或dispose失败均不发布。release unknown/dispose失败是明确故障注入，期限例推进时钟核30s及入IO前过期，不说成真实等待30秒或真实网络释放故障；Fixture截取private prepare只加原Handle/close spy，不替代真实Registry/native/localhost链。

A原owner已落表并直接回交：首11/11 session20105/chunk8aad54 exit0，新增两项2/2 session34350/chunk3e18b8 exit0，合计13 distinct按11+2分批，非最终全13重跑。三A入口联合strict session88547/chunkad220e exit0；受GET影响原lifecycle三项4378ed及日志两项590cd5均按原表接收，不计新distinct。D没有代跑，未据测试源码预填额外出口。

**D对新增card激活的固定配置来源、独立card scope、标准模式门禁及零业务POST/释放接线有限复签：无剩余具体局部阻断。** 本表09:32的“host card激活未实现”现由该实际实现与A原出口补齐，旧缺口记录保留；官方A2A peer、真实provider、远端资源释放、模型/SDK公开Provider及全P0-27/阶段4仍未由本签认证。A/E新增日志仍归原writer覆盖，本次card没有D生产handler增量。

### E §29.8/29.9日志及ACP错误码有限只读复签

按协调指定，仅读E §29.8/29.9、五原文件的新增日志/错误映射相关段、原composition安全helper、三新日志专项全文，以及原stdio专项标准四码与新增业务错误/九方法拒绝两项。不全重审、不代跑或查询测试，D仅追加本文。实际get_goal仍旧phase1 blocked、tokensUsed1905356/timeUsedSeconds3606、updatedAt1792473003，remainingTokens/completionBudgetReport=null，未改目标。

| 所审增量 | D有限源码/断言结论 |
| --- | --- |
| AcpGatewayAdapter cancelActive/permission/closeBindings | 本层cancel等待及各allSettled拒绝明确warn、保原cause与session/run；权限只有controller已abort且error严格等原reason才debug，其他warn，带原requestId。原deny/uncertain/聚合保留，未知准备项不伪造session。没有新增allow/grant或业务重试 |
| AcpStdioTransport completed/delivery/output/stop及CLI各catch | 各拒绝路径明确安全日志；原stop/completed共享结果、cause包装、全部等待与handler不反等stop保持。CLI import路径也记录run/root/stop错误，cleanup始终warn；直启先console→stderr，末catch用safe helper，无新stdout日志写入。protocol output仍仅send编码，日志不添加response |
| A2AClientAdapter reader/perform/cancel/release/dispose及原host query append | read/perform按真实controller.aborted选debug，否则warn；cancel只有同原readFailure作预期debug，独立清理失败warn且localRelease unknown；dispose逐原拒绝/unknown诊断。三append及host query补captured call，保remote确认与持久unknown分离，无凭据/正文dump、不重发 |
| composition/logCaughtError及sink失败 | helper保护name/code getter，只取格式受限name/code与调用点显式字符串关联，不输出error.message/stack/raw cause。无observation时原stderr，logger/字段处理失败固定stderr兜底，stderr失败终端不递归。helper不是通用关联字段白名单，故本次只核五文件明确传入的call/session/run/request/method/signal，不能由此签所有未知调用点或全宿主logger输出 |
| transport.receive:195–204、sendError:260–261 | INVALID_PARAMS为-32602；其他业务1000，固定安全消息，data仅pilotdeck={code,runId?,requiresHostCheck}。code只九个原固定允许值，其余request_failed；runId仅原错误已有且匹配安全格式时携带，无值省略。unknown/未分类需核对宿主，不转发payload/credentials/cause/stack或原message。-32000保留认证含义，当前无认证实现/authMethods空，不从普通异常猜认证或声称已验认证往返 |
| 标准四码与load/optional拒绝 | parse/envelope/method/params仍-32700/-32600/-32601/-32602，null ID原语义保留。request仅initialize/new/prompt allowlist；load/resume/list/close/delete/fork/set_mode/set_config_option/authenticate九名带id为-32601，notification零response且不进入业务。load仍显式不支持，没有打开历史回放 |

三新日志专项共14 distinct源码已核：ACP4、A2A6、CLI4，含普通/抛错sink及stderr也失败的原结果保持、显式stop共享拒绝、独立cleanup聚合、真实native query append unknown与原call；transport/reader/私有close接缝明确fixture，不冒官方client/完整Gateway/OneShot整链。send/cancel/followup三append本次是捕获call静态核对，不声称三handler各有新增独立动态。stdio新业务例以adapter fixture逐次抛原code/runId，断言1000、准确白名单诊断、6次调用无自动retry且不含private错误内容；缺runId/格式过滤按实际代码核，不虚构每分支动态。九方法例断言submit/abort/close/rootDispose均0和消息数准确，标准四码旧分类另列。

按E原执行者及已落表有限接收：14 distinct分批通过（首9、后3、后2，失败项修后各1），非单次full14；保留d4ac31的包装cause断言失败、e3dffb的native unknown类型断言失败，修后a2ad4c/5470d2各1/1。最终五入口strict session88020/chunkfebc87 exit0；原stdio两新项+标准分类session18496/chunk663150 exit0、3/3，标准旧项不计新增；旧CLI import仅受影响1/1 chunkf0fcc3，不并入新日志数。D未代跑、未生成替代raw。

**D对E此次五文件新增日志的安全字段/原关联/取消等级、sink失败隔离、stdio输出边及ACP错误码/显式拒绝范围有限复签：未见剩余具体局部阻断。** 不升级官方client、真实认证、全部旧Gateway等级、全项目handler覆盖或阶段4验收；旧机器清单尚未合并/重新认证的边界仍按E原表。本轮无D生产handler增量、生产/测试修改或运行。

## 10:32 D阶段2–4 catch增量清单归并

按README10:32，仅新增 [D-catch-delta.json](D-catch-delta.json) 并追加本文。基于已掌握的实际D改动、阶段2/3组表与阶段4原工件归并，不运行generator、不覆盖历史清单、不重审全仓、不重跑旧green或修改生产/测试。基线准确指向 `phase1-execution-fork-hook-20261020/catch/inventory.json`、`increment-review.json` 与 `handlers.txt`：246生产路径、458位置（D457、B scheduler仅枚举1）；更早245/451仅历史。`SessionExecutionForks.ts`已在该阶段1基线，不再计阶段2–4新增路径。

| 实际D生产路径/阶段 | 相对最终阶段1基线的handler增量 | 人工语义复核与原验证去向 |
| --- | --- | --- |
| SessionExecutionTracking.ts，阶段2/3 | 新增1、修改0、删除0 | resolver异常明确warn并带sessionKey/generation/providerId，保持未归属且provider继续一次；本轮定向核原observe catch处理体与基线逐字一致。阶段3能力透传零handler增量。phase2 D:90–140原12案/strict及单条日志回归；phase3-fork-recovery原validation |
| SessionExecutionProvider.ts、SessionExecutionProviderHost.ts、nsjail/NsjailProvider.ts，阶段3 | 各新增0、修改0、删除0 | 领域能力声明、原source owner查询、current-copy能力，不改transaction/fallback/catch/retry。fork-recovery两个distinct分批通过及最终strict；不说成最终两案同次重跑 |
| tool/protocol/types.ts、tool/builtin/agent.ts、tool/builtin/subagentContinuation.ts，阶段3 | 各新增0、修改0、删除0 | 原可信deadline/relative timeout条件透传，start原requestId/scope，缺身份省略；不生成deadline、不实现dedupe。原deadline新2+旧3同次5/5、identity新1+旧3同次4/4，各原validation与strict；Port捕获非一次child effect |
| mcp/runtime/McpRuntimePort.ts、PluginToToolBridge.ts，阶段4 | 各新增0、修改0、删除0 | 可选Port/类型与同步spec副本映射，无二次发现或执行；原readiness validation，旧Bridge handler未重新认证 |
| mcp/runtime/McpRuntime.ts，阶段4 | 新增1、修改旧handler0、删除0 | discoverTools同一新增catch经日志窄修：取消debug原reason后重抛，异常warn后固定safe报告，均serverId。readiness与日志两种原证据分别引用，不把窄修再计新增handler |
| mcp/client/McpClient.ts，阶段4 | 新增1、修改旧handler1、删除0 | listTools新catch明确debug/warn并保原错/取消；原callWithReconnect在旧分类前复查signal，取消日志debug且保原SDK异常。仅listTools交helper signal，不改callTool原策略；原readiness与日志验证 |

共11个去重的已知D改动生产路径，均已存在最终阶段1基线；准确已知新增catch3、修改原catch1、删除0、无新增Promise.catch。JSON逐路径含actualWriter、基线文件JSON pointer/原handler数量、stageChanges、人工复核、原验证引用、限制与具体未核点；这些零增量仅覆盖已记录的精确D编辑，不等于整文件或全项目重新认证。全项目当前路径/handler/未核数量明确null，不把458算术加3冒作当前全量。

原验证保留失败/分批边界：Tracking 6→9→12不累计；fork bytes/owner按原失败及定向修后通过；readiness首3过1失败、仅SDK失败项修后1/1而非最终全四；日志专项原chunk0b2ee6四案/exit0与strict f82ed2/exit0，正常及抛错sink是案内分支，不翻倍。日志专项仅注入发现与底层listTools，readiness真实SDK仅InMemoryTransport；不认证MCP stdio进程、官方ACP/A2A peer、真实provider或远端drain。原日志无独立raw工件则引用原组表/chunk，不虚构文件。

排除/owner交接明确：hostToolPort.ts与ToolContextBuilder.ts归B（D候选撤回）；RuntimeObservation归B、entity/trace/装配归E；A Factory/事实、E ACP/A2A/CLI/helper虽有D只读复签，其生产增量仍由实际writer清单收纳。阶段2 R1/R2、raw-receipt/recovery与阶段3agent-resource-owner只有测试/工件，不新增生产路径。旧48排除、16非JS、四嵌入程序及Windows/Electron/LSP实机限制沿基线引用；旧未变handler未重审，delegated cgroup、历史执行恢复及官方环境缺证保持。协调据各组清单合并owner/路径，本表不填旧unresolved空、不宣布全项目日志或阶段4完成。

本次文档检查仅JSON解析、11个路径唯一性/基线pointer及引用存在性和两文档no-index空白检查；无动态/strict重跑、安装、SSH、生成器、生产写入、commit/push/deploy或阶段5工作。

实际检查出口：chunk868fd5 exit0，11条路径唯一且基线JSON pointer/原handlerCount逐项匹配，合计新增3/修改1/删除0，引用的原工件/测试存在；JSON及本文no-index空白检查分别ba2bbf/9ceddb，均无诊断，exit1仅为与/dev/null的新文件差异。

接收最新goal执行要求后已实查get_goal：仍旧阶段1objective，status=blocked、tokensUsed1905356、timeUsedSeconds3606、updatedAt1792473003，remainingTokens/completionBudgetReport=null。原目标包含尚不能由当前清单证明全部满足的P0-28等外部边界；不能为腾位假complete，工具无恢复active/改objective入口，因此不另建替代goal。此次准确报告该限制，继续按当前授权完成D有界交付，不反复申请或逐项回报。当前已知D日志窄缺口已有原修复/定向验证，增量归并已交；全量日志合并、官方环境及阶段4整体仍按原owner/外部缺证，不以本清单假complete。

## 旧goal删除后的D最终有界核对与交接

接收用户已删除旧goal的明确通知后，实际get_goal返回goal=null、remainingTokens=null、completionBudgetReport=null；随即create_goal成功，未设token预算，返回status=active、createdAt/updatedAt=1792552102。实际objective为：

> 完成D组阶段4及阶段2–4日志增量剩余交付核对与最终归并交接，按autonomous-continuation最新授权和原唯一writer自主处理已定位本地缺口及适用最小验证，复用已有实现、测试与清单，不重做已完成项或搜索新bug；保留外部缺证，向协调给一次最终可收口清单。无安装、购买、额外provider额度、提交推送部署或阶段5，保留dirty，不跨写其他组。

已读取autonomous-continuation顶部最新组内goal授权及phase4 README10:32后续安排；该后续Gateway两handler归E，非D writer。此前旧blocked只表示当时工具返回，已删除后不再用其作当前状态。

| 最终交付 | 本次必要核对/当前结论 |
| --- | --- |
| D阶段4 strict MCP发现与日志 | 复用原readiness四distinct分批结果、日志四案与strict出口；原两新增catch缺口已有正式窄修，不重跑green。E装配9/9及A/B接口有限复签已回交，不再标待E装配 |
| D阶段2–4 catch增量 | D-catch-delta.json存在且可解析；chunk7eab54 exit0再次核11个路径及基线pointer/handlerCount、原工件/测试引用准确。已知新增3、修改原1、删除0；未知全局数量仍null，不重跑generator |
| 跨owner去向 | B原hostToolPort/ToolContextBuilder/RuntimeObservation、E entity/trace/装配及ACP/A2A/CLI/helper、A Factory/事实仍归原writer。D有限只读复签不转移生产handler归属；全局路径归并交协调 |
| 旧具体缺口/在途 | D表09:32两日志缺口已由09:32正式窄修节补齐；card激活缺口已由A实现及后续有限复签补齐。旧权限/stdio/A Factory等在途记录已有后文原owner出口覆盖；本轮未发现尚需D执行的已定位本地项，不据此开放搜索 |
| 保留外部缺证 | 官方ACP/A2A peer/真实provider、真实远端取消/排空/效果、Windows/Electron/LSP实机、delegated cgroup及适用旧发行/标准原件仍按原表；历史文件/执行状态恢复显式不支持。不是新goal阻塞，也不随D有界完成升级为通过 |

本轮只更正本文当前状态及追加最终核对，复用已有JSON/生产/测试/工件，不修改其他组或生产/测试，不进行动态/strict重跑。D本有界目标的交付与必要核对已满足，向协调一次性给以上可收口清单；协调全局归并与外部验收不由D局部goal代签。

实际update_goal(status=complete)已成功返回同一objective、status=complete，tokensUsed=26548、timeUsedSeconds=85、updatedAt=1792552188，无token预算。完成前本文no-index空白检查chunk9a1590无诊断，exit1仅新文件差异；非动态验证。此为当前goal最终状态，旧blocked均为历史，不创建后续工作或进入阶段5。
