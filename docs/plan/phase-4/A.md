# 阶段4 A组有界任务

状态：2026-10-21 首批版本/原Port映射已交协调及E，待锁实施签名。仅文档交付，无ACP/A2A运行或互通验收。来源与准确条款见下表。

任务：映射ACP session/new/load和A2A原operation/child身份、持久历史、恢复/原receipt查询；给原Host/Session精确函数、输入输出与unknown边界。不得为远端task另建history。

本批唯一writer：docs/plan/phase-4/A.md。生产/测试写集为空，先只读原对应文件，不开放搜bug。交付精确路径/符号、现有能力与缺口、真实版本或缺证、建议最小验证及后续writer；需要生产修复交协调锁文件再实施。已有阶段1–3整文件writer优先。

实际调用get_goal并登记原结果；无未完目标才create本组有界目标、不设预算。旧goal不能恢复或改objective则记限制继续本批，不假complete。保留dirty/失败；不重跑旧green，不安装/部署/提交推送、不写shared dist、不调用额外provider、不进5。既有本地/stub/真实传输/provider/Linux/冷恢复/旧发行证据分开。

## 现场与目标登记

实际workdir为`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，branch `standalone_alpha1_clean_1009`，HEAD `7e491d138`。实际git status存在阶段1–3跨组大量既有生产/测试/文档dirty，含AgentHandle/Session、Transcript/Storage、Gateway/Factory及本阶段未跟踪目录；全部保留。本批唯一改动本表，不以旧HEAD当dirty实现版本，不提交或构建。

已实读本阶段README/A/acceptance、阶段3closeout及仓库AGENTS。实际get_goal仍原阶段1 A有界实现、status blocked、tokensUsed219828、timeUsedSeconds1025、updatedAt1792393198，remainingTokens/completionBudgetReport均null；没有恢复或修改objective入口，不建替代、不假complete，继续当前已授权文档任务。

版本边界：ACP仓内合同7行仅为2026-10-16在线目标基线`protocolVersion:1`，没有固定规范提交。当前package.json/锁文件未定位ACP/A2A标准SDK声明；E回交候选ACP SDK2.0.0固定c2b1a863…/stable v1，A2A spec v1.0.0 tag1736957…/SDK1.3.0 commit29417a5…，由E记录完整来源并冻结，A未独立拉取或运行，不将候选写成已安装/互通。内部Module v2、descriptor v1/v2及receipt类型不是ACP/A2A协议版本。

## 条款到原Port映射

本表路径均相对workdir，行号为本轮实读位置；公共adapter/wire由E，原领域事实owner不转移。

| 原条款/附录 | 精确符号与输入输出 | 现有能力及缺口 | 最小后续验证/唯一writer建议 |
| --- | --- | --- | --- |
| P0-26:254–260；ACP:20/26/38；phase0 src-c-acp-acceptance-gaps-15:1810 | `src/gateway/protocol/types.ts:1154` NewSessionInput={projectKey?,channelKey,hint?}→{sessionKey}；`InProcessGateway.ts:2022/2026` resumeSession/newSession | new仅生成key，resume仅return input，无cwd校验、存储存在或MCP就绪确认，不能作ACP ready。ACP request ID不变runId/operationId | E新增原Gateway准备方法并先校验绑定；无dummy prompt、model/tool执行计数0；MCP失败不返回ready，关闭临时资源。新adapter及Gateway/type/transport均拟E，A不改 |
| ACP:38/94–100/132；同附录new/MCP格 | `src/gateway/SessionRouter.ts:114` getOrCreate(GatewaySessionContext)→AgentHandle；context={sessionKey,projectKey?,channelKey,allowedTools?,disallowedTools?}；`src/cli/ProjectSessionFactory.ts:126/252` createSession/prepare→原handle，失败rollback | 原Factory选择project generation、组装MCP/Context/world、resume原storage后移交disposer给Handle；adapter不能直建Loop或持有第二Session。context无cwd字段，cwd须经原setSessionCwd绑定 | 拟E在InProcessGateway内复用router.getOrCreate而非扩SessionRouter；Factory/ProjectSessionRuntimeBundle原E，若查出宿主领域缺口再单列A路径，不本批改 |
| ACP:39/50/59/125/137；phase0 src-c-acp-acceptance-gaps-21:1840 | `Gateway.readSessionMessages`→`InProcessGateway.ts:2870` epoch快照→`src/cli/GatewaySessionHistoryBundle.ts:125`→`src/web/server/readSessionMessages.ts:70`，input含sessionKey/projectKey/cursor/limit，返回分页Web消息及stream | Web消息是投影，非原Canonical/完整Transcript；包含状态/compaction/产物/子引用，不能盲映ACP chunk宣称完整。`ProjectSessionStorage.ts:259` legacy replacementRecovery可调用恢复；Web storage分支81–83选择该legacy路径，不能泛称load零写 | load默认能力关闭直至历史转换完整性、分页、同项目/绑定、顺序、零模型/工具和bytes不变通过；E adapter及Web/Gateway映射，若需A reader扩展先锁具体文件 |
| ACP:39/125/137；ME历史query owner | `src/session/history/SessionTranscriptReaderPort.ts:8/15/37` read({projectRoot,pilotHome,sessionId})→{entries,diagnostics}；`ProjectSessionTranscriptReader.ts:24`→`ProjectSessionStorage.ts:279` readAgentProjectSessionPersistence | 已有backend选择的纯durable读取，不构造SessionRuntime；validateSessionHistory拒error diagnostics/错误session。可作原事实来源，但不能从adapter绕过Gateway scope，不能证明等待Promise或活跃run恢复 | 拟E通过既有宿主read-side装配暴露最小只读能力，必要A原reader/Storage接口由A写；当前可先用新reader验证未来格式拒绝、原bytes不变、无Session/model/tools；本批不运行旧green |
| ACP:39/50及挂起限制；ME:454–471 | `src/session/resume/resumeAgentSession.ts:63` resumeAgentSession({storage,config,dependencies,…})→{session,handle,transcriptPath,diagnostics,metadata}；`createAgentSession.ts:91`实际创建 | 这是有资源的运行恢复，storage.restore取得writer/恢复projection/Inbox，非纯历史load；失败原handle/storage rollback。冷Inbox可恢复已持久input，不复活旧permission/Promise，不等于旧run仍执行 | ACP load先纯历史而非调用此函数冒充query；真正准备交Factory所有权。需要修改resume/create时唯一A，adapter不得复制此恢复逻辑 |
| ACP:26/28/112–117；A2A-T2/T4；ME:437–446 | `src/agent/runtime/context/CommitReceipt.ts:11/180` CommitReceipt及confirmTranscriptCommitEntries(operationId,input,descriptor,entries)；`TranscriptWriter.ts:73` queryCommitEntries?；Storage:434绑定同原backend | receipt确认严格同session/turn/operation/input/expectedEntries/entryId/sequence；只有持久条目或明确confirmation范围，不证明远端task完成。query缺能力或不完整保持unknown；纯confirm零写，不可为查询调用commitTranscript回放业务 | A原receipt/Transcript/Storage唯一writer，E若需公开查询需先锁授权scope/准确输入，不导出裸writer。最小冷query同op原receipt、副本/冲突/缺项unknown及零写，远端确认分开 |
| A2A-T2:phase0 2262；ME:437/444 | `src/agent/modules/transport/operationLedger.ts:10/61` AgentLoopOperationIdentity与recover/reconcile；`sessionOperationLedger.ts:34/42/165` SessionAgentLoopOperationLedger | 身份为本地session/turn/run/operation/request/binding，recover区分terminal/result_unknown/incomplete；这是sidecar原账，不含远端endpoint/context/task，不把Module request或child ID改作A2A task | E拟在原事实owner锁映射字段和确认来源；A若必要仅原TranscriptEntry/SessionEventStore保存/只读，B原ledger仍B；不得新remote history/registry。验证同context多task及多本地调用一task，不假一对一 |
| A2A-T2/T4；ACP unknown/query | `src/gateway/protocol/types.ts:219/220` GatewayRunRefInput/GatewayRunRecord；`InProcessGateway.ts:2536/2542/2577` runGet/runEvents/runReattach→原RunRegistryPort | 现有project/session/run scoped本地查询，events有gap，reattach只是runGet；state不含远端task/INPUT_REQUIRED/AUTH_REQUIRED，runId不能代替operation或远端task。没有registry明确CAPABILITY_UNAVAILABLE | E原Gateway/RunRegistry拥有公开查询，不新registry；断连先查原run/远端task，未知不重发。A只提供原durable事实，不把本地完成投影成远端确认 |
| A2A-T1/T2/T5；ME:435–451；P0-24原组合 | `src/agent/sub/SubagentSessionHost.ts:75/89/111/123` bindParent/create/inspect/resume；`SubagentDescriptor.ts:39/73/81` snapshot/fold/parse | 本地child exact parent授权，inspect选择parent+child原backend；v2本地定义/model/maxTurns/deadline快照无远端身份/卡片。不能将现有child log视为A2A task存储，也不能把inspect失败当任务不存在 | Host/descriptor唯一A；E协议/映射、B委派唯一retry owner需先锁。最小错parent/同ID异project、无query/cancel明确拒绝、remote未知不重复发送；不重跑阶段3green冒充A2A |

## 给E的最小准备边界提案

提案而非已实现API：由E在原Gateway加可选`prepareSession(input):Promise<{sessionKey:string}>`，最小input为`{sessionKey,projectKey?,channelKey,workspaceCwd?,allowedTools?,disallowedTools?}`，均沿原Gateway字段语义；adapter的cwd先经宿主项目/目录政策解析为绑定值。InProcessGateway内部沿现有setSessionCwd消费workspaceCwd，再调用原router.getOrCreate(context)，返回原key，不暴露AgentHandle/Session/Transcript/Ports；该方法只证明声明的原准备范围，不是接受prompt、持久receipt或工具执行。配置与session MCP必须先由原宿主session配置owner安装/验证，不能由adapter新建配置registry。可先限定in-process profile，是否加入Remote/WS/SDK需E和协调锁准确写集，不强迫新增公开SDK能力。

原所有权：SessionRouter/AgentFactory负责唯一活跃handle；ProjectSessionFactory临时prepare和失败rollback，成功后Handle owns disposer，project generation lease与MCP lease沿原owner；adapter仅owns协议连接和自己新建session绑定，失败close仅它新建的session，不能误关load已有session/其他连接或共享MCP。相同session准备中断/竞争、active busy、旧generation、失败无半装配及关闭顺序由E与B/D联合门禁，不从getOrCreate类型返回推定全部通过。

准备门禁具体缺口：`src/cli/SessionMcpRuntimeBundle.ts:79/132–164`原非confined容量不足可return基础tools，start状态error只诊断，异常catch后也return tools。因此普通Factory成功尚不能证明ACP显式要求的MCP全部ready；E应给原MCP owner一个限定profile的严格就绪校验或能力拒绝，不能全局取消原降级。`setMcpServers`仅added/removed/errors也不证明namespace原子合并/回滚。拟后续E唯一改Gateway/Factory/MCP装配，D核原MCP资源合同，A无需新增Session接口。

纯历史门禁具体缺口：ACP load要求零写，故不能直接沿默认replacementRecovery=legacy分支宣称纯query。优先原SessionTranscriptReaderPort/readAgentProjectSessionPersistence的validated read，再经宿主授权投影；若需要向现有history Port增加显式只读模式，由E给准确签名、A只在原Storage/reader消费，不另建reader/history。格式/分页/unsupported消息显式失败后才打开loadSession能力；本批不宣布load已支持。

## A2A持久关联与最小下一批

本轮不预造A2A字段。`SessionMetadataValue`（TranscriptEntry.ts:425）是已声明的具体字段集合，未有endpoint/context/task映射；不能把任意metadata自由写入当已存在能力。首次最小client链由E冻结方向及标准版本后，交`本地project/session/run/operation + 已选endpoint/binding + remote context/task + state/last-confirmation-source`的准确事实形状给协调。A再判断原领域事件最小扩展位置，所有写入留原SessionEventStore/Transcript；远端状态仍remote owner，卡片发现或本地receipt不生成remote完成确认。若只进程内映射须明确重启不可恢复，不能宣称冷query完整。

最小拟定验证包（未运行）：ACP新session准备零model/tool、cwd/scope错误零create、MCP发现失败零ready和lease回滚；load原历史分页/完整工具关联/unsupported拒绝/未来格式拒绝且bytes不变；同operation冷receipt只读确认及缺/冲突unknown；A2A同context多task、多调用一task、断连原task查询不新发送、无query/cancel能力拒绝、INPUT_REQUIRED保持等待、本地close与远端cancel确认分开。启动/断连/卸载/替换逐格由E与对应owner交双端事实，标准client未运行不能记通过。

本批检查仅定向源码/合同读取、branch/HEAD/status核对及本表whitespace；生产/测试写集仍空，无动态/strict重跑，无新依赖/provider、无shared dist、无提交/推送/部署，不进入5。首批可交付状态为Port与缺口映射完成，实施和协议验收保持待锁/未验收。

## E回交后的A2A关联复签（仅文档）

已实读E.md§5.1–5.4。E采纳原Gateway.prepareSession最小提案，本小批不改Router/Factory/Handle；strict MCP仍由原E装配与D逐server发现共同证明，load保持关闭。E六个原文件/D两个原文件仍是待协调锁定候选，不因本表复签成为生产授权。以下只细化E§5.3 client-only关联，不先新增公共类型或持久字段。

候选事实为`local{projectKey,sessionId,turnId,runId,operationId}`、`binding{bindingId,generation,endpoint,protocolVersion:'1.0',protocolBinding:'JSONRPC',scope}`、`remote{contextId?,taskId?}`、`state`、`lastConfirmation?{source,observedAt,messageId?}`。A同意这是宿主记录的关联观察，不是远端完成receipt；source限定E所列真实send_response/task_query/task_stream/cancel_response，EOF、本地abort或dispose均不产生远端确认。

| 需锁定的细义 | 原源码依据与A建议 | 后续唯一writer/最小门禁 |
| --- | --- | --- |
| scope来源与身份 | `SubagentSessionHost.ts:75/111`以exact live parent绑定原projectStorage；`AgentRuntimeConfig.ts:26`只有可信projectRoot，不提供projectKey；`SubagentProvider.ts:51`请求也不含projectKey，不能从cwd或child ID合成。E须在原宿主项目绑定处捕获projectKey/session与实际binding，A原owner复核exact parent和session；workspaceId仅原执行确有值时保留，不以projectRoot路径冒充。`PermissionContext`（permission/protocol/types.ts:34）是mode/rules/cwd/canPrompt等本地工具策略，不是A2A远端授权类型。scope的principal/tenant/远端能力如适用，须E/D从选定宿主授权入口给准确字段与来源后再锁；不能直接复制整份PermissionContext或把关联记录当grant | E原宿主绑定/公共合同，D授权复签，A原持久owner消费。最小同sessionId异project、退役parent/旧binding及模型payload改endpoint/scope拒绝；不为缺值造默认授权 |
| 多对多及send未知 | 原Transcript entryId/sequence标记本地观察顺序，不是远端task ID。建议每条观察固定一个local调用与binding及可选remote身份；同operation新task追加另一条，query调用可引用同task，不覆盖一个operation唯一task slot。发送前须保留原operation/binding准入事实，发送后无taskId仍unknown；若原事实无法确认，不能通过新ID重发补齐。具体send/观察写入先后及query引用原send的字段由E/B先锁，不从现有sidecar requestId套用 | E唯一wire，B原结果consumer，A原事件。同context多task、同task多local调用不互相覆盖；发送后断连/task未知零自动重发，持久追加不确认时保原错误/unknown |
| state与最近确认分开 | `state`需区分标准远端TaskState与本地unknown；标准状态的拼写由E固定规范转换，不由A发明。unknown表示本次不能确认，不能擦除之前真实lastConfirmation；该确认还需能定位其remote身份及当时标准状态，否则“旧COMPLETED确认+当前unknown”的含义不完整。建议将每次远端状态和来源同条事件记录，最近确认通过原日志只读投影取得，不把observedAt当远端全局顺序或跨stream版本号；无序答复/stream重复的优先规则由E给真实协议依据后锁 | E协议顺序和确认来源，A原事实保存，B消费。INPUT_REQUIRED/AUTH_REQUIRED保持等待；unknown不变completed，cancel_response亦须实际状态才可认CANCELED；旧generation回调不得修改新绑定 |
| 原持久入口与结果合同 | `SessionEventStore.ts:13/42`的SessionEventDraft由AgentTranscriptEntry判别联合派生；`TranscriptWriter.ts:26`已有recordSessionEvent可委托原append，`TranscriptEntry.ts:425`的SessionMetadata无自由slot。若后续锁实施，优先候选为原TranscriptEntry新增专用、版本化关联观察事件，经原SessionEventStore排序/持久并由validated reader读；不重用sidecar agent_loop_operation_*或session_metadata标题快照承载remote task。新事件还须精确锁原格式reader/validation/replay兼容位置，不能只加TS联合就称冷恢复通过。`SubagentProvider.ts:81/112`现SubagentReport与result Promise无远端等待/unknown/query/cancel确认，单持久事件不能补出运行结果合同 | A原Transcript/事件/reader，B原结果消费，E公共wire。实际生产路径仍空；先由B交等待/unknown的有限返回/续接合同，不能永久挂Promise或伪造终结report。之后最小原backend冷读保持全部关联、错误scope零写、未来事件格式明确拒绝、重复query不重发/不重复终结消费 |

本复签未采用自由metadata、第二task history或remote registry；不冻结尚无来源的scope结构、关联ID或结果枚举。A可独立交付的是原持久入口与上述最小反例，A2A provider接入仍依赖协调锁E/D宿主scope、E协议观察顺序及B结果consumer准确合同。仅更新本表，未运行动态/strict、未实施或安装协议依赖。

## 已批准Factory最小接线

协调phase-4/README末节已明确批准，取代首批空生产写集在本小项的状态；本次A唯一生产writer为`src/cli/ProjectSessionFactory.ts`，文档仍仅本表，测试写集为空。已先直接向E核准确导出/签名，E确认`./SessionMcpRuntimeBundle.js`导出`SessionMcpRuntimeBundleOptions`，其可选strictPreparation为`{serverIds:readonly string[];onReady(servers:readonly {serverId:string;toolNames:readonly string[]}[]):void}`；E唯一写两个bundle定义和透传，D唯一写逐server发现。

A仅三处增量：import type该原Options；`ProjectSessionFactoryOptions`新增`getSessionMcpPreparation?(sessionKey:string):SessionMcpRuntimeBundleOptions['strictPreparation']`；原prepare构造ProjectSessionRuntimeBundle时传`strictMcpPreparation:this.options.getSessionMcpPreparation?.(context.sessionKey)`。同次key调用一次，缺回调/返回undefined按E可选普通路径；回调结果不编码为Symbol或伪server键。没有修改Router/Handle/prepare调用时机、lease/disposer或失败rollback，也未新增状态store。create/recreate共用原prepare，策略由E配置owner捕获并接收本次onReady。

E两端落盘后已实读复签：`SessionMcpRuntimeBundle.ts:16–20`原Options准确导出，`ProjectSessionRuntimeBundle.ts:171/279`可选字段与原SessionMcp透传一致；A Factory的`:66/294`准确消费。未改E两端实现或D发现代码。定向命令`env -u NODE_OPTIONS node node_modules/typescript/bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck --jsx react-jsx --types node src/cli/ProjectSessionFactory.ts`已实际退出0（session33442），覆盖该入口递归依赖闭包，无类型强转、无产物。生产/本表scoped diff-check exit0。

动态按协调授权由E本轮真实装配专项覆盖，当前未收到其最终运行结果，A不重复该专项或旧green；本节只认证最小接线和类型一致，不是strict MCP就绪或ACP互通验收。A2A候选scope与结果consumer仍独立待锁。无提交/推送/部署或shared dist，所有A检查进程已退出。

## B有限结果合同回交后的持久边界

已实读B.md“给A/E/协调的有限返回与续接合同候选”。原消费点为SubAgentSession.run等待report后finally dispose、Registry lease至dispose、OneShot返回即写completed/成功hook且异常也写errored、D fork/tool只输出report。B提出显式terminal/nonterminal/unknown分支置于这些终结副作用之前，避免等待/unknown进入旧成功或异常终结路径；这些是B核对的原调用证据，A未重跑动态或改上述生产。

A接受待锁候选中`target.originSend`、本次`call`、冻结binding与remote分开；current unknown保留带remote/state/source的lastConfirmation。后续query/followup从原validated事实与可信宿主绑定重新解析target，不依赖已释放handle、不迁旧task到新endpoint；原记录缺失、append不确认或绑定失效均不能新ID重发补齐。A原事件必须能保存task未知的发送准入及多对多观察，不能只存最后一个task。direct message分支由E按标准保留，不能为使remote.taskId必填而造任务。

`observationAppend`只可由A原writer/commit确认对应条目范围，不由E的send答复、void recordSessionEvent返回形状或本地release推导remote receipt。后续实施需锁准确条目引用与确认查询输入；可复用原CommitReceipt及queryCommitEntries时仍核完整operation/input/expectedEntries，不以“读到一条观察”推断完整提交。发送准入确认、远端观察追加确认、远端终态、业务结果消费与本地资源释放分别保留事实。

尤其B所列“重复query不再次消费同终态”仍为新增门禁：单独追加观察及冷读并未提供原结果owner消费去重/崩溃窗口保证。需A/B先锁终态消费身份、原持久记录位置、并发/冷重复及append-ack丢失反例；不新增第二ledger或许诺跨重启exactly-once。usage缺失保独立outcome，不为旧SubagentReport必填值造数。

首链等待为一次显式deadline有界query、自动send/query重试0，不新增持久waiter/poll scheduler，不恢复旧Promise；本地dispose不隐式remote cancel。B提出的有限释放是待实现门禁，不能由Promise.race或deadline字段本身推定排空。A2A合同/生产文件尚未被协调锁定，本轮仅追加本表、scoped whitespace检查，不改已完成Factory接线、不重跑strict或旧green；E ACP准备专项仍独立进行。

## D发现与scope交付的只读复签

已实读D.md末两节及对应当前源码。`ProjectRuntimeRegistry.prepareAcpSession`从resolve(input.projectKey)取得runtime.projectRoot，再登记sdkSessionProjects；`InProcessGateway.prepareSession`经原validateSessionPreparation把project/session传router。这些只是本地准备绑定，不生成A2A grant。原SubagentSessionHost的exact parent/projectStorage继续归A；PermissionContext仅本地工具审批，trustedContextAuthorizer.principal仅该trustedContext功能，上述准备入口没有tenant。D确认A2A host binding/scope Port尚未选定，A同意保持准确shape未锁，不以空对象/路径/默认principal补授权。本复签未新增A2A生产或持久格式。

D原发现资源边界源码复签：McpRuntime.discoverTools复制/验证serverIds，仅查询既有ready client；成功零工具保ready，缺失/非ready/发现失败保error。Runtime等待原listTools结算后复查signal，取消沿原异常抛出不发布late ready。准确Client路径是`src/mcp/client/McpClient.ts`：listTools前后复查并将同signal交SDK，取消不写新缓存；callWithReconnect仅listTools传可选signal，catch日志后先throwIfAborted再进旧session-expired/timeout分类，callTool仍不传此新增参数。因此该取消不被误归timeout进原transport回收支路，但仍只证明请求取消，不能证明远端进程或所有资源drain。原SessionMcp registry/exact lease及Factory/Handle仍资源owner，没有由发现Port取得dispose所有权。

D动态结果按原owner交付记录接收，A未重跑：4个不同用例首轮3 pass/1 fail，失败为SDK abort被原helper误判timeout回收transport；最小signal guard后仅失败例1 pass，最终入口递归strict0，失败工件保留于D原artifacts目录。这不是最终代码一次4/4联合运行，不合并计数，也不是stdio/ACP标准client或远端drain认证。E同名session隔离、宿主工具保留、配置回滚和exact释放装配专项尚待其最终交付；本节不代签该结果。

本次只追加本表，无A生产修改或动态/strict重跑；scoped whitespace检查无诊断。Factory原三处接线及其定向strict0结论保持，不扩阶段4/ACP/A2A验收。

## E本地准备装配资源复签

已按E交接只读核当前六文件中本小批增量、两个新专项及原GatewaySessionResourceLeaseBundle/SessionMcpRuntimeRegistry。原资源所有权限定复签未发现阻断：原Registry在既有session MCP map暂存带ACP来源的exact entry，hex(sessionKey)/hex(name)命名并设perSession，保留宿主配置；原Gateway.prepareSession→router.getOrCreate→A Factory→原Project bundle取得同次strict策略。报告经逐server一次discover、同次spec纯Bridge映射、onReady后返回，不以key或Factory类型本身当就绪。

原Project bundle先保留project lease再组装，失败await原resources.release逆序逐项释放；per-session registration.dispose捕获原entry，不按同key误释放其他runtime。资源bundle在一个release失败后仍继续其余release并保错误。Registry只close本次全新key，finally仅在MCP配置仍为相同entry时删配置/项目关联，并恢复原cwd override。Gateway.closeSession先await本次preparationDrains再router.close；该短期Promise不是持久排空收据。已实读两类第二server失败的stop gate断言：gate未放行准备Promise不settle，另session stops=0，失败后剩余project lease=1保另session。未代签标准进程或远端效果已取消。

最终兼容条件已实读`ProjectSessionRuntimeBundle.compose` catch：cleanup失败只有`this.options.strictMcpPreparation`时抛AggregateError([原业务错,cleanup],cause原错)+code result_unknown；普通路径记录cleanup后继续抛原业务错，未将新strict政策扩到普通MCP。这是E最后修正后的源码复签，受影响cleanup单案及strict复验仍由E交最终结果，不以此前9/9代替修后验证。

冷历史入口已实读：createLocalGateway受限闭包先原project resolver/realpath目录范围检查，再readAgentProjectSessionPersistence的validated原read，发现durable entries即拒绝，之后才暂存ACP配置；nativeSessionStorage自定义布局无read-side时明确CAPABILITY_UNAVAILABLE，不猜路径。该入口不沿Web legacy replacementRecovery，不是load支持。冷专项实际断言前后entries深等及MCP probe=0、model/tool=0，没有直接比较原文件bytes，故这里只接收条目不变和纯读调用链证据，不记为bytes动态硬断言或完整冷恢复。

已实读`/tmp/E-phase4-prepare-tests.log`尾部确认9 tests/9 pass/0 fail/0 cancel/skip/todo。两入口递归strict0按E实际session25535返回交付接收；空strict日志本身不独立证明exit0。该9例为原Gateway/Factory/Handle/resource真实链加受控MCP Runtime Port fixture，无实际MCP子进程、ACP标准client或provider，A未重跑。E最后strict-only cleanup兼容修正后的单案/strict结果待追加，旧失败及D分批四例不合并。仅新增本表复签，无A生产变更，不宣布阶段4通过。

E随后交付兼容修正最终结果：受影响cleanup单案1/1 exit0（session5707，`/tmp/E-phase4-cleanup-final.log`），两测试入口递归strict0（session86494，实际复用`/tmp/E-phase4-prepare-strict.log`）。A实际读取cleanup日志确认单案1 pass/0 fail，strict0沿原owner退出交付接收；不重复运行、不把单案加成10个用例，不称最终代码重跑全部9例。本小批A原Session/Factory/resource限定只读复签完成，未发现阻断；严格profile/普通路径的错误边界及前述冷历史bytes、标准互通限制不变。

## 03:00进程内adapter准备与borrowed范围复核

已实读本批README锁定、`src/adapters/acp/AcpGatewayAdapter.ts`及新`tests/adapters/acp/E-phase4-gateway-adapter.spec.ts`，未运行动态或旧green、未改E生产。现状有准确阻断，已直接交E原writer在已锁文件修，不扩大模块范围；此前本地准备资源复签不被改写为adapter通过。

- 可复用边界：注入Gateway仅Pick newSession/submitTurn/closeSession，未调用gateway.dispose；new仅strict准备成功且同key后公开binding；容量同时计bindings与preparing上限128；prompt检查绑定/active，固定canPrompt/canElicit false且无attachments；active/preparing时dispose明确拒绝。无新增业务历史、retry或root所有权。
- 阻断一（当前`:79–82/91–97`）：跨await/微任务重新读取调用方可变input。`const req={sessionId:bound,prompt}; const p=adapter.prompt(req); req.sessionId='unbound'`在原绑定检查后、execute微任务前修改，实际submit可发向未绑定session。new亦在await后读input.cwd，prepare等待中修改cwd，可使最终binding.cwd与已准备cwd不同；Options.projectKey也未快照。E应入口固定sessionId/cwd和宿主projectKey并仅消费快照，最小门禁验证等待中变更不改变prepare/submit目标；此为进程内API实际边界，不能依赖未来JSON-RPC会复制入参。
- 阻断二（当前`:149–161`）：dispose在第一次close await前置closed=true，后续并发dispose直接成功返回，即使原close仍被gate阻塞；首轮释放失败后再调用也成功，掩盖原unknown。E应共用一次dispose Promise及其最终成功/错误，closed仍拒新接单；最小close gate下两次调用均pending、失败后再次调用保持同次失败，不重关借用root或另建释放owner。

新专项已有准备失败不公开binding、busy/update屏障、root不dispose及原Gateway正常finally路径；尚未覆盖上述可变input和并发dispose反例。本轮只记源码可达反例，不宣称动态复现/测试通过。当前adapter准备/binding/borrowed复签为待修复，标准互通/取消桥仍独立未验。

随后E在同一已锁adapter落修：constructor复制Options以固定projectKey，newSession入口捕获cwd，prompt入口捕获sessionId，微任务仅用捕获值；dispose缓存同一次disposal Promise及最终错误、closed拒绝新准入。A已实读上述修后源码，先前两项源码阻断已修，原问题历史保留。E新增uncertain状态在已接纳执行Promise失败后置true，同binding后续prompt明确result_unknown且零再submit；此状态不等资源已drained，A未签unknown后全资源清理。当前新专项已见unknown复用拒绝断言；可变input/Options与并发dispose close gate/失败重入的新反例动态结果仍待E交付，不重复旧准备green。最终有限复签待这些精确门禁，不新增生产writer范围。

最终A已实读修后adapter及新专项73–111行两反例：prepare gate中改变请求cwd/外部Options.projectKey、prompt调用后改变sessionId均不改变原prepare/submit绑定；close gate中并发第二dispose不早settle，原关闭失败后再次dispose仍unknown且close仅一次。E实际退出交付为新增两案2/2 exit0（session79134/chunk4d42fb），双专项入口递归strict0（session4514/chunk5351b7）；unknown拒复用矩阵另1/1 exit0（chunk290ec7）及strict0（session82059）。A接收原owner退出证据，不重跑、不把分批结果当最终整套联合运行。

本轮准备/binding/borrowed root有限复签完成，原两阻断已解除，未发现本范围剩余阻断。new失败不公开binding、同次快照、容量/active门禁及borrowed Gateway不dispose root均按当前支持子集成立。idle dispose只await既有closeSession语义，uncertain只拒绝同binding复用；不将其认证为timeout后台pump或全部资源drain。取消/权限桥、官方ACP client/stdio、provider及完整阶段4仍未验。A本轮只改本表，保留原失败/发现历史，无生产改动或测试重跑。

## 04:30 active dispose初版只读复签

本节按协调README 04:30新锁定范围复签，取代前批adapter只支持idle dispose的当前能力描述，不改变旧证据。已读当前AcpGatewayAdapter及原SessionRouter.close/Gateway.closeSession范围，未改生产或运行旧green；E新dispose专项当次读取尚未落盘，不能给动态通过结论。

源码限定未发现准确P阻断：dispose同步closed并捕获本连接bindings/原active及准备Promise集合，共用disposal；admit在微任务前登记有限集合、总容量计入128。分配await后closed则不prepare而await该新key close；prepare已入途则等待成功后exact close且不publish，失败仍原prepare owner rollback、不额外盲close。关闭时bindings.map在各首await前启动每项取消，allSettled等待各cancel、active.promise及active.finished（完整prompt finally），并与准备集合共同收取失败；不因一个gate/异常跳过其他session。

已提交active只在同次取消request=requested且cleanup=normal_path_completed时close；未提交早窗可close本次空session，idle uncertain与无法确认取消不close且报unknown。原close仍仅该sessionKey经Gateway至Router/Handle；未取得Gateway root所有权，不dispose借用root、不操作别连接。上述是当前受支持原确认范围，不认证timeout后台pump/远端效果/全部资源排空；请求或callback不响应仍可等待，无虚假deadline有限返回保证。

本轮最终门禁待E新增专项实际退出：两active一项持门另一项仍收到cancel、准备分配/prepare两窗口关闭不publish且等待exact cleanup、unknown不close、失败/并发dispose同结果、借用root0及别连接不受影响。A仅源码范围复签，不重跑已交准备/取消green，不从代码结构推动态完成。

已随后实读新增`E-phase4-dispose.spec.ts`五例及最后publication尾窗：admit在await preparation之后再次检查closed，内部已set binding而外层尚未返回时，dispose同步snapshot可捕获该binding并沿原close收束；尚未set时则closed检查转exact close且不publish。两窗均不向调用者返回已关闭session。dispose还同步将捕获active.cancelRequested置true，早窗执行微任务不会submit；原cancelActive仍不重新查询其他run。当前源码与专项断言未发现本范围准确P阻断。

新专项实际覆盖两real InProcessGateway/Router/Handle加受控Session的finally gate，另一连接仍可prompt/root dispose覆写计数0；callback撤销等待实际退出/迟allow0；allocation/prepare及两类失败矩阵；unknown与normal并存只close正常；最后早窗零submit/close1保原CAPABILITY错误并使dispose保持unknown。unknown矩阵局部rootDisposals未接root stub，不能独立充root0证据；该事实采用第一例真实gateway覆写计数，不扩大测试结论。

E交付首四例4/4实际exit0（session84590/chunk38044e）；首strict exit2（session69332/chunk81d787）为fixture deepEqual收窄never及多余dispose注入，原失败保留。E已修fixture并追加第五早窗例，独立动态session77174与最终strict67873仍待其退出交付。A仅实读源码/断言并接收原owner结果，无测试重跑或生产修改；最终动态/strict状态不得先填通过。发布尾窗与原close范围源码复签已完成，仍不认证标准transport断连/远端全drain。

最终已收E实际退出交付：早窗新增1/1 exit0（session77174/chunke4351c），修后strict0（session67873/chunk00a6d7）；再新增三session取消reject/close reject聚合1/1 exit0（session30414/chunk4919fd），最终入口递归strict0（session89407/chunk553d94）。A已实读最后聚合例与最终closeBindings：三cancel均启动，取消拒绝不盲close该session，另外两个正常确认session仍各close；一个close失败不漏另一个，原cancel/close错误都进入聚合。同次dispose保同一最终错误。按首4+增量1+1共6个不同case接收，不称最终代码全6重跑；首strict fixture失败继续保留。本批无raw文件，退出状态依据E原执行session/chunk交付，不从空输出自行推定。

04:30本连接exact binding/原close范围最终有限复签完成，未发现剩余局部P阻断。publication/adoption尾窗的第二次closed检查仅源码门禁，动态实际是allocation/prepare gate，不冒充独立adoption尾窗时序硬断言；root0采用首例真实gateway覆写证据。仍不将正常确认/close等同全资源receipt，不认证真实timeout、无响应abort/callback的有限排空、标准transport断连或官方client互通。A仅更新本表、定向空白检查，无生产修改或测试重跑，旧问题及分批失败历史保留。

## 06:00 CLI原root与exact binding只读复签

已实读README本批锁定、新`src/cli/pilotdeck-acp.ts`及`tests/cli/E-phase4-acp-cli.spec.ts`、原root返回dispose与transport新增completed/stop接缝。源码限定未发现本范围具体P阻断：CLI静态import仅node及type，不取root或替换console；可执行入口判定后先将console导stderr才动态import宿主。启动参数/cwd经realpath和目录校验固定projectRoot，createRoot同时收projectRoot/fallbackProjectRoot；完整root捕获后adapter仅借gateway，projectKey固定启动root，prepare闭包最后覆盖输入projectKey为该root。客户端session/new cwd仍由原validated scope限制，不能将客户端cwd用于重建或提升host root。

CLI await公开transport.completed，信号只触发原stop；completed保原Promise及shutdown最终同结果fulfilled/rejected，handled catch不替换为成功Promise。finally先await同次transport.stop并保错误，再exact一次await自己取得的root.dispose；构造transport或接线中途失败也保已捕获root释放。没有单独gateway.dispose或process.exit截断；SIGINT/SIGTERM listener在finally移除。原createLocalGateway root.dispose委托既有lifecycle，原部分cleanup错误仅日志的限制保持，不将CLI exact一次调用认作全资源receipt；未响应abort/callback/write仍可能等待。

新专项已实读：library import的console/listener/输出隔离；注入root的EOF持prepare与root dispose gate、固定root、借gateway dispose0；信号重入/清理错误；stdout失败；非法启动参数零root；真实默认子进程临时home触发迁移日志，initialize/new、invalid media/cwd=/拒绝、本地provider请求0、EOF/SIGTERM与stdout逐行协议。fixture root计数与真实子进程是独立证据，不把后者冒作默认root全部资源exact释放证明；手写流client非官方ACP client。

当次读取动态/strict正在E原owner执行，尚未接实际退出结果，A不代跑旧green或预填通过。本轮仅文档及空白检查，无A生产修改，不扩root/Factory/transport写集。最终有限结果待E退出交付，客户端scope与原root源码边界复签已交E。

随后已实读新增exact owner反例与当前CLI：root acquisition gate期间信号记录interrupted，取得root后停止transport、finally仍一次dispose；接线gateway getter抛错时完整root已捕获，finally一次dispose并保原错误；输出失败与root.dispose失败同时发生时聚合保两项，不因completed/stop同一错误重复记账。新增getter返回never是fixture准确抛错类型，不改变生产。原root/exact binding最终源码有限复签无具体P阻断，不要求扩大writer。

E原执行分批交付：root相关fixture4项通过、import子进程1项通过；transport.completed新增1项成功/失败双分支通过（chunk55745a），strict通过（chunkddd5100）。真实默认两项首因fixture把yaml放project顶层而CONFIG_AGENT_MISSING失败，改原PILOT_HOME/pilotdeck.yaml、关闭telemetry并注册PILOT_HOME/projects/acp-fixture/.cwd后，new链1/1退出0（session52872/chunk4aafea），坏包/SIGTERM在chunkd8e304第二例通过；新增root-acquire信号、接线getter抛错、真实broken stdout三例3/3退出0（session19276/chunk7682d3），输出+root双错受影响单案1/1退出0（chunk8ec573）。当前10 CLI不同case分批，不累计重复单案，不称最终全10重跑。fixture realpath/cancelled、yaml及getter strict推void的失败保留；最后getter修为never后的strict仍待E实际退出，不能用旧strict代替。

真实子进程只证明默认启动迁移日志stderr、stdout逐行JSON-RPC、initialize/new和输入拒绝、EOF/SIGTERM/broken stdout可观测退出及本地provider请求0；fixture独立证明root调用计数与清理gate。无远端provider生成、官方ACP client或原root所有资源释放receipt认证。A未代跑任何测试，仅追加本表，最终strict实际出口待补。

E最终出口已接：§17记录最后递归strict实际exit0（session96723/chunk50373d），全部exec已回收。A实读E最终记录并沿原执行者退出证据登记，不从空strict输出自行推成功。当前为CLI10 distinct分批及transport.completed新增1case两分支，不合并称full10或full11；真实new为chunk4aafea，坏包/SIGTERM只采用chunkd8e304中通过的那1项，真实EPIPE与两新gate为3/3 chunk7682d3，双错受影响1/1 chunk8ec573。失败历史及默认配置/registered project启动前提保留。

06:00原root/exact binding最终有限复签完成，无剩余本范围具体P阻断；已交E及协调。仅更新本表并检查空白，无A生产修改或测试重跑，不升级为官方ACP client、全资源receipt或阶段4整体通过。

## 06:30 P0-27原配置、可信binding与原事实最小实施合同

按README末节及协调本轮委派，仅本表writer、生产空。继续采用B的finite outcome，不改SubagentReport/Loop/OneShot，不新建registry/history/ledger。以下为可直接锁文件的候选签名，尚非已实现API；E唯一公共协议类型，A/D消费其最终准确导出，不各造一套shape。

### 原宿主选择与绑定来源

已实读原`src/cli/createLocalGateway.ts:185`的CreateLocalGatewayOptions，以及`:898`的validateSessionPreparation。后续宿主接线最小入口选择**宿主进程内options/闭包**，由E原writer追加host-only配置选择，不改PilotConfig/YAML/model provider/AgentDefinition/schema。首primitive按E最新交接仅由宿主显式构造adapter，**本批不改createLocalGateway选项**；配置接线独立下一锁。未提供宿主显式选择即不装client，不从AgentCard/模型参数/env猜远端授权；需要凭据但宿主未供的远端保持不可用，首批可用无凭据localhost peer。

原`dialog.projects.resolveProjectKey`先验证已注册项目，再与宿主固定project进行比对，必要的cwd仍用原realpath/inside检查；`ProjectRuntimeRegistry.resolve:1672`只做路径/runtime选择，不能当授权。**不能直接调用整个validateSessionPreparation做query准入**：它还要求空durable history，恢复query恰好需要已有历史。只复用原project resolver及本地范围验证，不复制或放宽项目注册规则。session/turn/op必须由原宿主实际caller传入并核对同一绑定；本地ToolRuntime execution身份可提供调用关联，但不是A2A持久事实。

与D/E已交接的最小共同形状如下；generation是宿主提供的非负safe integer失效代际，不补tenant/principal/远端grant，不复用MCP或sidecar generation：

```ts
type LocalIdentity = Readonly<{
  projectKey: string; sessionId: string; turnId: string; operationId: string;
}>;
type FrozenBinding = Readonly<{
  bindingId: string; generation: number;
  projectKey: string; sessionId: string;
  endpoint: string; cardUrl: string;
  protocolVersion: '1.0'; protocolBinding: 'JSONRPC';
}>;
type CallScope = Readonly<{
  call: LocalIdentity; operations: readonly ('card' | 'query')[];
}>;
```

E §18最终选择从`src/adapters/a2a/A2AClientAdapter.ts`同文件导出公共类型，**不新增A2ATaskContract.ts**，取代前期拆文件候选。构造`{binding, scope:{call,operations}, credentials, fetchImpl?}`，operations属于**本次CallScope而非FrozenBinding**，方法仍带call且四字段必须exact等scope.call，不存在operation范围通配。CallInput统一`{call,operationDeadline:string,signal?:AbortSignal}`，deadline为原绝对ISO字符串，不能每次重算延长；fetch沿Node global fetch/注入原语，不借model transport。binding在宿主完成解析后快照；card/query方法无endpoint、project或operation范围覆盖参数。target完整回显binding快照与originSend、remote:{taskId,contextId?}并精确核对，originSend可以是同project/session的旧turn/operation，不能用本次query call替换。后续显式query由宿主validated事实构造新本次call实例；旧binding失效后拒绝，不自动迁移旧task到新endpoint。实例须clone/freeze对象及scope数组；不能只靠TypeScript readonly挡调用后外部变更。凭据仅host-only请求能力，不放入FrozenBinding或transcript。

### 可先实施的card/query边界

首批E只锁公共合同、`A2AClientAdapter.ts`及其专属localhost测试即可实现固定binding、card、一次query；A无需先改持久类型。card只报告对端能力，不改变binding或赋予send权。query有两种明确证据来源：primitive专项由可信测试caller显式给已知taskId，证明一次wire查询；生产恢复入口必须由下述A原事实reader解析target，不能把任意模型taskId包装成validated。前者不宣称原originSend恢复，也不向SDK/AgentDefinition发布远端provider。

首批query仍沿B的本次call与target.originSend分离，已知task才一次query、无task零网络/零send探测；WORKING/INPUT_REQUIRED/AUTH_REQUIRED立即返回对应非终态含义，current unknown保留旧真实confirmation。具体标准state/direct-message/content沿E/C已核合同，不另发明枚举。原持久consumer尚未接通只限制恢复/发送/结果消费，不卡住受控primitive验证。

### send前必须具备的原持久接口

准确原入口为`AgentTranscriptWriter.recordSessionEvent`、`queryCommitEntries`，原`CommitReceipt.ts:83`的commitTranscript及`:180`的confirmTranscriptCommitEntries。`JsonlTranscriptWriter.ts:328`原append在同次写入attributeCommitDraft并acknowledge；不新增writer实现或第二持久文件。`SessionEventDraft`由AgentTranscriptEntry联合推导，故只需原TranscriptEntry新增专用事件及A的验证/helper，无需给TranscriptWriter/SessionEventStore加平行方法。

建议第二批新增`src/session/events/A2AObservation.ts`（A）并在原`src/session/transcript/TranscriptEntry.ts`（A原格式owner）加入两个schemaVersion=1事件：`a2a_call_admitted`保存本次call、originSend、固定binding、action及不可变请求；`a2a_call_observed`保存同次关联、原remote身份与E协议观察。首次send的originSend===call，task/context可缺；后续query/followup引用原originSend与准确已确认task/context，不按“最新一条”跨task覆盖。请求保存E已校验的支持子集和真实messageId/显式续接输入，不保存header/credential/AbortSignal，不为direct message造task。

最小helper与只读入口候选（LocalIdentity/FrozenBinding/RemoteTarget从E adapter准确导出type-only消费；A2AValidatedRequest/A2AProtocolObservation仅表示下一发送批待锁类型，**不是E §18已导出类型**。首query观察可消费其已锁QueryOutcome['observation']，不为未开放send提前造标准DTO）：

```ts
type A2AFactRef = Readonly<{
  call: LocalIdentity; operationId: string; receiptId: string;
  entryId: string; sequence: number;
}>;
type A2ACallAdmission = Readonly<{
  call: LocalIdentity; originSend: LocalIdentity; binding: FrozenBinding;
  action: 'send' | 'followup' | 'query' | 'cancel';
  request: A2AValidatedRequest;
}>;
function admitA2ACall(writer: AgentTranscriptWriter,
  input: A2ACallAdmission): Promise<{receipt: CommitReceipt; fact: A2AFactRef}>;
function appendA2AObservation(writer: AgentTranscriptWriter,
  input: Readonly<{admission: A2AFactRef; call: LocalIdentity;
    originSend: LocalIdentity; binding: FrozenBinding;
    observation: A2AProtocolObservation}>):
  Promise<{receipt: CommitReceipt; fact: A2AFactRef}>;
function readA2ATarget(entries: readonly AgentTranscriptEntry[],
  input: Readonly<{binding: FrozenBinding; originSend: LocalIdentity;
    admission: A2AFactRef; confirmation: A2AFactRef}>): RemoteTarget;
```

辅助函数内部使用稳定operation key（候选`JSON.stringify(['a2a', call.projectKey, call.sessionId, call.turnId, call.operationId, 'admitted'|'observed'])`），完整input及**单一准确expectedEntries**作原commit descriptor；admitted/observed分别确认，不能将它们伪装成跨网络原子事务。receipt必须`confirmation==='entries'`且entry范围与对应原事件完全一致；void writer、confirmation-only、任意伪造ref均不能放行。helper入口先复制/验证input，确认call/originSend的project/session与binding一致；E实际send仍需下一锁的本次scope明确允许send，不能用首批card/query范围绕过。

读侧先由宿主使用已验证原project/session选择`readAgentProjectSessionPersistence`（`ProjectSessionStorage.ts:280`，原backend.load+validateSessionHistory，不创建第二runtime、不触发legacy replacement recovery），再交readA2ATarget。原TranscriptFormat只校基础envelope并type cast，**不是A2A字段validator**；新helper须逐项校schemaVersion/action/身份/绑定/remote/state来源，重建对应完整descriptor并经confirmTranscriptCommitEntries核对operation/input/expectedEntries，缺/重复/跨scope/不完整记录均拒绝。native布局无可用read侧时恢复能力明确不可用，不猜JSONL路径。活动写入借用原live writer；冷读不重新开writer争原session ownership，冷写入口待实际原owner提供，不能以read helper顺带claim写权。

**首次效果边界：**只有本次live owner得到admitted完整持久确认、仍有效的同binding及未取消准入后，E才能发一次send。admit失败/ack未知零发送；发后观察append未知保原send身份、已收到的真实confirmation及unknown，零重发。冷读到admitted只证明已准入，无法区分“尚未发”与“发后丢答”，**永远不能授权重放send**；复用同receipt也不提供网络效果去重。E同次live调用防重复与future业务终态消费仍各由原owner锁，不能把commit去重提升为远端exactly-once。

观察追加沿B finite outcome：本次call可unknown而旧confirmation保留其原remote/state/source/reference；本次append确认、本地release、remote终态和业务消费分别汇合。最后一项仍未实现，第二批不写SubagentReport/Loop或自动completed/failed，不承诺重复query单次业务消费。

### writer与最小验证锁定建议

| 小批 | 精确候选writer / 文件 | 最小验证与退出条件 |
| --- | --- | --- |
| 固定binding+card/query primitive | E：`src/adapters/a2a/A2AClientAdapter.ts`（含统一类型）及`tests/adapters/a2a/E-phase4-client-primitives.spec.ts`。首批宿主显式构造，不接createLocalGateway或持久consumer；D只读scope，A只读本地身份 | 固定project/session、scope.call四字段exact及本次operation范围；外部变更不改binding/scope；target原binding完整相等、originSend不变；card不提升授权；一次query零send/零重试、不接受重定向换endpoint；无task/缺operation零网络；working/input/auth/unknown有限分类。localhost固定peer不算官方peer，不涉及provider发布；项目注册解析只列为后续真实宿主接线门禁 |
| 原准入/观察/只读target | A：新`src/session/events/A2AObservation.ts`、原`src/session/transcript/TranscriptEntry.ts`及新`tests/session/A-phase4-a2a-facts.spec.ts`。原CommitReceipt/Writer/Store/Format保持实现，E锁定标准字段后A消费 | 原真实JSONL/backend链admit gate未确认前send0；commit未知send0；关重开只读核完整receipt与原身份、未知task不造ID；跨project/session/generation、schema版本、伪ref、不完整/重复条目拒绝；多task分别解析；unknown保旧confirmation；发后append未知send仅1且不重发。冷admitted无网络重放；不运行旧green |

上述两批可顺序锁定并立即实施；本轮仍仅本表写入，未改生产或执行动态/strict。累计预算、真实provider、官方peer、完整结果消费及跨重启业务去重继续各自缺证，不泛化成card/query primitive全阶段阻断。未安装、提交、推送或新增registry。

已随后实读E §18最终候选并收D06:30有限复签：八字段FrozenBinding、number generation、scope.call exact、operations仅scope、operationDeadline:string及同adapter导出统一；无scope/credential具体冲突。A接受首primitive只读边界，不将本表后续原持久签名当本批已授权生产写集；原resolver/validated target/完整commit恢复仍由A后续原owner承接。本次仅修订本表，不执行动态或代签E primitive尚未运行的验证。

## 06:30 primitive实际identity/target只读复签

已实读README新增实施锁、实际`src/adapters/a2a/A2AClientAdapter.ts`全文及`tests/adapters/a2a/E-phase4-client-primitives.spec.ts`首9项。A仅本表writer，无生产/测试改动，不执行动态/strict或代poll；E交首strict chunk4281650，首9项动态session51236尚在途，未预记动态通过或最终strict。

实际类型均从adapter同文件导出；constructor复制冻结八字段binding、scope及凭据header，scope.call先核project/session同binding。admission逐项exact比较projectKey/sessionId/turnId/operationId及本次操作范围。query入口复制call/target，在HTTP前对bindingKeys八字段精确核对；originSend只需project/session相符，保留不同历史turn/op，不用当前query身份覆盖。taskId非空，已有context非空；真实GetTask result.id必须等target.taskId，target有context时响应必须相等，缺失/冲突不产生新confirmation。未知枚举/缺status/RPC错误均unknown，零send/自动retry。

previousConfirmation仅接受标准八态、source=task_query、可解析observedAt及与target相同task/context；有效副本在当前unknown时保留，不伪升级为当前known。其类型本身没有binding/originSend，**同一原target的持久出处由host负责**，adapter只核当前target绑定及该confirmation的task/context，不声称证明旧confirmation跨binding来源。源码类注释明确host owns target provenance；未import原storage/registry/consumer，无send/config/provider装配或业务append/usage，因此未冒称原恢复已接通。首profile仅host显式构造，未来A恢复入口仍须完整commit核对后给出target和previousConfirmation。

专项对应断言已读：old-turn/send的originSend与本次turn/query分别回显；八态/真实RPC method与params；operation错、generation旧、originSend跨session、空task及card-only scope零网络；响应task/context错与UNSPECIFIED保同target旧confirmation；RPC ID错/result+error互斥、401/403不造AUTH_REQUIRED、redirect目标0。constructor变更外部binding/scope.call/header后仍消费副本，输出及target.binding冻结。四字段exact/八字段exact为源码逐项门禁；当前动态反例没有逐一变更每个字段，不扩大为全字段独立动态覆盖。所有动态结论仍待E原出口，localhost非官方peer。

**准确P2已交E及协调，待修：** query/readCard快照call/target，但将原可变CallInput传request；request微任务后才进入perform，schedule每次重读input.operationDeadline，listener亦从原input.signal取。调用`const p=client.query(req)`后将req.operationDeadline改远，即可延长刚准入的绝对限额；请求入途后修改同字段，也会在原timer触发schedule时延长。signal改引用还会改变实际监听或finally移除对象。readonly类型不能阻止调用方持有可变原对象。此为源码可达反例，A未运行，不记录动态复现。

最小修复仅E已锁adapter：两方法入口捕获deadline字符串与signal原引用，admission和request/perform/清理只消费同次快照，不deep-clone AbortSignal、不重算期限。专属测试追加调用后/请求入途更改原deadline及signal仍按原限额/原signal结束；只跑新增受影响例及最终递归strict，不重跑无关green。身份/target归属有限范围无其他具体阻断，首primitive完整有限收取仍待此输入快照缺口关闭及E实际动态出口；无持久/官方peer/远端效果/业务去重验收升级。

### 输入快照P2修后源码补签

已按E回交实读修后request：同步捕获`{call:this.scope.call,operationDeadline:input.operationDeadline,signal:input.signal}`后才建立perform微任务，后续schedule/listener/finally只消费captured；两公开方法到request之间没有await，固定deadline字符串和原signal引用均不再被调用方后续改动。无需改公开签名或deep-clone AbortSignal。**A所报可变deadline/signal P2代码层关闭。**

新增专项实际断言已读：native held-body在query调用后将原100ms期限改到60s，结果仍deadline；另在调用后替换signal，再abort原signal仍返回aborted。第二分支是在perform微任务前取消原signal，不能冒称实际在途HTTP signal取消门控；期限分支实际持有native body。B报告的刚过deadline被重标aborted窗口也已读修后`schedule(); if(input.signal?.aborted) abort()`，不再因controller已deadline-aborted而覆盖原因；新增Date.now在admission后/perform前同步推进，断言deadline且fetch0。该项归B等待/取消边，A仅记录源码与新断言，不代签B完整释放结论。

E原动态回交首9项为7 pass/2 fail（不是9/9），释放同readError修后受影响3/3 exit0 chunk e1572a；这些按原执行者回交登记，不由A运行或代poll，不用受影响3项代替最终全9。快照/新窗口专项及修后最终strict尚在途，未预填通过。A identity/target与本次快照源码范围无剩余具体阻断，最终有限动态出口待E交付；本轮仅追加本表及定向空白检查。

### A输入快照P2实证关闭与最终identity范围结论

E已回交上述新增3/3 exit0（chunk c90e97）及递归strict exit0（chunk b9e4570）；A再次实读request同步captured和新专项，对照确认原100ms期限调用后改60s仍deadline、替换signal后原signal仍有效、admission至微任务前已到期保持deadline/fetch0，以及HTTP500 body cancel gate下dispose实际等待。这3个case含各自分支，不拆成额外case、不称最终全量重跑；首9项7/9及受影响3/3 e1572a失败/修复历史继续保留。退出依据E原执行者交付，不从空输出推成功，A未重跑或代poll。

**A所报deadline/signal P2按本次修后源码及原执行者定向证据关闭；identity/target/快照有限范围最终无剩余具体阻断。** host提供target/previousConfirmation同一原binding事实出处仍是前提，primitive没有完成持久验证或恢复。该结论不认证send、原宿主配置、provider/consumer、官方peer、业务去重或完整资源receipt。

随后新增断言已实读：scope.call四字段及binding八字段逐项mismatch均unknown并总网络0，非法/过期期限亦零网络；native caller abort持HTTP body后等实际close，第一实例dispose后第二实例仍可query，任务数2。上述逐字段及双实例专项当次动态在途，未预填通过；此前“未逐字段动态覆盖”是旧版测试状态，由当前源码新增断言补充，实际通过仍待E回交。这些新增不改变已关闭P2的对应3/3证据。A本轮只追加本表、空白检查无诊断，无生产改动。

### primitive最终分批出口补记

E最新原执行者回交：逐字段mismatch、native caller abort双实例和坏JSON/oversize/deep三项在chunk45337a为2 pass/1 fail，失败位于坏body组oversize的清理顺序，保留该失败；不能称三项全过。实际源码已核finally改为先`const cancelling=reader.cancel()`取得原Promise，再controller.abort，最后await cancelling，后续仍releaseLock并清同captured signal/timer。该变更未改变scope/target核对或引入新授权/持久写入；完整释放仍由B相应范围复签。

修后E只重跑受影响第7/8/9/10/14项，实际5/5 exit0（chunk c0c818），最后递归strict exit0（chunk c3645b）。此前45337a通过的逐字段mismatch与native双实例结果，连同修后五项按原执行者证据分别登记，不累加重复case或称最终全量重跑。首9项7/9、e1572a受影响3/3、c90e97新增3/3及中间strict/失败历史继续保留。E §19当次尚未落盘，本节依据其直接工具结果回交，不虚称已读§19；无raw日志路径回交，不另造工件或重跑。

A最终identity/target/输入快照有限复签无剩余具体阻断，所报可变入参P2保持关闭。host必须提供target及previousConfirmation同一原binding出处；primitive不验证原持久事实，不认证send、宿主配置/consumer接线、官方peer、业务去重或完整资源receipt。本轮仅本表及空白检查，无生产修改、动态/strict或代poll；最终结果已交E及协调。

## 07:00 原query事实持久实现与交付

按README07:00锁实际完成三文件：新增`src/session/events/A2AObservation.ts`、原`src/session/transcript/TranscriptEntry.ts`仅本批新增两个query事件/联合成员、新增`tests/session/A-phase4-a2a-facts.spec.ts`。原TranscriptEntry已有loopPluginStateHistory/definitionMaxTurns/operationDeadline/format诊断修改完整保留。无原CommitReceipt/Writer/Store/Format/adapter/配置/Provider/Loop改动，无第二ledger。get_goal实际返回仍为原phase1 blocked、tokensUsed219828/time1025，未改complete或创建替代目标。

实际导出签名（E adapter原四类型均type-only导入）：

```ts
type A2AQueryAdmission = Readonly<{
  call: LocalIdentity; target: RemoteTarget;
  request: Readonly<{method: 'GetTask'; params: Readonly<{id: string; historyLength: 0}>}>;
}>;
type A2AFactRef = Readonly<{
  call: LocalIdentity; operationId: string; receiptId: string; entryId: string; sequence: number;
}>;
type A2AObservationInput = Readonly<{
  admission: A2AFactRef; call: LocalIdentity; observation: QueryOutcome['observation'];
}>;
type A2AConfirmedFact = Readonly<{receipt: CommitReceipt; fact: A2AFactRef}>;
admitA2ACall(writer: AgentTranscriptWriter, input: A2AQueryAdmission): Promise<A2AConfirmedFact>;
appendA2AObservation(writer: AgentTranscriptWriter, input: A2AObservationInput): Promise<A2AConfirmedFact>;
readA2ATarget(entries: readonly AgentTranscriptEntry[], input: Readonly<{
  binding: FrozenBinding; admission: A2AFactRef; observation: A2AFactRef;
}>): A2AQueryFacts;
// A2AQueryFacts = {provenance:'host_query_fact', call, target, observation}
```

两个事件固定schemaVersion1/action=query，分别保存完整query admission及observation输入；request严格GetTask/id===target.taskId/historyLength0。call四字段、target八字段binding/原originSend/remote全部复制冻结并校JSON等值，不收send/followup/cancel DTO，不保存credentials/signal。known必须同task、真实state/source=task_query确认一致；target未知context时允许保存实际响应新context，不改写host target。unknown只保target相同task/context旧confirmation，不升级current；非JSON cause明确拒绝。

原commit按call四身份及admitted/observed稳定operation分别构造单条expectedEntries，保存后再queryCommitEntries核完整input/条目/receipt；void或confirmation-only不返回fact。append先从同一原writer读回admission operation，核唯一entry/ref完整匹配及原commit，再核同call/完整target后追加。重复同事实查完整已存commit返回同ref，不重写；同call不同request/observation拒绝。ack丢失返回原result_unknown，再次显式核读已存完整commit，不触发网络或重放效果。

readA2ATarget为纯函数，host先用原validated backend读entries，再按**准确两个refs**核唯一operation/entry、schema/字段、完整commit、admission引用/call/target及当前binding；两task不能latest混用，重复/缺/坏记录不迁移。原readAgentProjectSessionPersistence保持backend.load/原validateSessionHistory，无新writer或legacy恢复写。返回provenance='host_query_fact'仅证明宿主给定目标在本项目query记录保存；不证明originSend曾在本地执行/获授权，不提供send准入凭证、远端成功receipt、localRelease或业务消费ack。

**实际验证：** 首新专项7/7 exit0（session7951/chunk2eb3ff），覆盖native保存→dispose→fresh原backend冷读、两task准确refs且原文件内容不变、并发同事实/冲突、append伪ref/跨call/完整target、unknown旧确认、冷缺/重复/schema/action/commit输入/receipt破坏、admit及observed各ack丢失后原完整commit恢复且写计数不增、持门未确认/void/缺read能力拒绝。实际执行只触原native storage/commit，无网络/模型/业务结果consumer调用，未把原originSend当本地send证据。

首递归strict exit2（session47482/chunkc463a4）：动态模板字符串type比较未让TS收窄事件联合，及fixture spread类实例丢必需writer方法。原失败保留。修为显式两事件联合guard、fixture列原必需方法，另追加第8case验证known可学实际新context而不改host target；仅受影响missing-ack与新增context两例2/2 exit0（session78495/chunk10454c），最终同入口递归strict exit0（session49909/chunk6ef7e6）。当前8个不同case分批，未称最终全8重跑；所有exec已退出，无新raw日志，不为工件重跑。

E已实际实读三文件并回交类型/来源限定复签无具体代码阻断：消费真实导出、GetTask historyLength0、完整admission/target、unknown旧confirmation和原完整commit/read出处成立；E未代跑。最终工具出口已交E补记。本表及三文件scoped空白检查无诊断，新增文件no-index exit1仅表示新增差异。无安装、shared dist、提交推送部署，不升级真实网络/官方peer、宿主配置/provider接线、send或终态业务去重验收。

已实读E.md §20.1最终补签：E确认最终联合guard/fixture必需方法/新增context用例与A原实际出口，接收首7/7、首strict失败保留、受影响+新增2/2及最终strict0，八个distinct分批非最终全八重跑。E真实query类型、GetTask/观察来源、admission/ref完整对应及host_query_fact恢复出处有限复签无剩余具体阻断；无生产写或代跑。07:00本小批最终交协调限定收取，恢复不构成本地originSend执行、授权或send凭证；无新增验证或扩大验收。

## 07:30 首次send原事实与唯一live资格合同

已实读README07:30及当前A2AObservation、原CommitReceipt的同步pending/save/recovery路径、native JsonlSessionPersistence writer lock。按本轮锁仅本表writer、生产空，不改07:00已交query语义，不改B Loop/Report。get_goal实际仍原phase1 blocked、tokensUsed219828/time1025，保持真实状态。以下精确类型与E当前直接交接对齐，是下一实施锁候选，未落生产或运行测试。

### A/E唯一类型与依赖方向

E最终直接交接固定从原`src/adapters/a2a/A2AClientAdapter.ts`导出FirstSendRequest/FirstSendOutcome，取代早期SendOutcome/createLiveA2ASend包装候选；A只type-only消费，不另建标准DTO或共享类型文件。首次请求固定v1 SendMessage，FirstSendRequest仅wire params，为`{message:{messageId,role:'ROLE_USER',parts:readonly {text:string}[]},configuration:{acceptedOutputModes:readonly ['text/plain'],historyLength:0,returnImmediately:true}}`。首请求不含taskId/contextId/referenceTaskIds/tenant/extensions/push，不接续旧task；真实messageId必须保存，不从receipt构造或重造。请求仅text支持子集，remote响应按E已核task/message oneof，不把SDK内部payload.$case当wire。

E的FirstSendOutcome.observation包含`originSend,binding,requestMessageId,current`：current分别为task（真实remote.taskId/contextId?、八态state、source:'send_response'/observedAt）、message（真实remote.messageId/contextId、同source/time）、unknown（安全CallFailure），首send不含lastConfirmation。FirstSendOutcome含本次call、上述observation、result(task terminal/nonterminal+TaskSnapshot | message+MessageSnapshot | unknown+CallFailure)、localRelease、dispatch:'not_sent'|'attempted'及observationPersistence（confirmed:{receipt,fact}或unknown:reason='append_unconfirmed'）。direct message不造task；INPUT_REQUIRED/AUTH_REQUIRED保持nonterminal，unknown不凭EOF/本地release变远端完成。A只保存observation，不消费含observationPersistence的整份outcome，避免append循环；不将result/localRelease/dispatch解释成业务receipt或消费ack。

```ts
// A2AObservation.ts；FirstSendRequest/FirstSendOutcome均type-only从E adapter消费。
type A2ASendAdmission = Readonly<{
  call: LocalIdentity; originSend: LocalIdentity; binding: FrozenBinding;
  request: FirstSendRequest;
}>;
type A2ASendObservationInput = Readonly<{
  admission: A2AFactRef; call: LocalIdentity;
  observation: FirstSendOutcome['observation'];
}>;
prepareLiveA2ASend<Live>(writer:AgentTranscriptWriter, input:A2ASendAdmission,
  createLive:(admission:A2AConfirmedFact)=>Live):
  Promise<Readonly<{admission:A2AConfirmedFact;live:Live}>>;
appendA2ASendObservation(writer:AgentTranscriptWriter,
  input:A2ASendObservationInput):Promise<A2AConfirmedFact>;
readA2ASendFacts(entries:readonly AgentTranscriptEntry[], input:Readonly<{
  binding:FrozenBinding;admission:A2AFactRef;observation:A2AFactRef;
}>):Readonly<{provenance:'local_send_observation';
  admitted:A2ASendAdmission;observation:FirstSendOutcome['observation']}>;
```

首次originSend必须四字段deepEqual call，binding.project/session同call；observation须与原admission同call/originSend/完整binding/requestMessageId。append仍先原writer.queryCommitEntries查准确admission operation/ref并重建完整descriptor，不盲信输入ref。known task/message校准确身份/state/source/time，不接受混oneof或为message补task；unknown保存原call/messageId/binding及安全失败，不造远端身份。非JSON cause按现有严格持久子集拒绝，转本次observationPersistence.unknown并保原send结果。

E最终公开候选为`prepareFirstSend(input:CallInput & {writer:AgentTranscriptWriter;request:FirstSendRequest}):Promise<{admission:A2AConfirmedFact;execute:()=>Promise<FirstSendOutcome>}>`；内部在首await前复制校验request、精确call与scope.send、固定binding和原deadline/signal，再用A generic factory创建execute，闭包仅调private sendOnce并由E衔接A append。准备失败/非fresh直接reject、HTTP0，不返回receipt兑换资格入口。A仅type-import E；E runtime-import A factory，A不runtime-import adapter，避免双向runtime依赖。createLive仅由E原host adapter组合，不作为模型/wire参数；A不额外包装LiveSendOutcome/LiveSendCreation或启动另一个append链。send admission.request直接存FirstSendRequest参数，固定SendMessage由action='send'表达，不另加method wrapper。

### 防同准入多闭包的原owner接缝

准确复用原`CommitReceipt.ts:83`的commitTranscript：以**同一个原live writer对象**及完整call对应稳定operation/input/单条expectedEntries，在save执行前同步登记pending；重复creator共享原commit Promise，其各自save callback不会重复执行。cold完整已存entries路径同样跳过save。原native session storage/writer lock保持唯一写owner，不新造Map/WeakMap/持久ledger，不把可复制receipt当能力。

A factory用仅本次调用局部`fresh=false`标记；只在其自己的原save callback收到`nextEntryIndex===0`、且本次recordSessionEvent成功返回后置fresh=true。必须继续await原完整commit及保存后queryCommitEntries完整单条确认，**全部确认且fresh=true**才调用一次createLive并返回{admission,live}。若并发另一factory复用该commit Promise，则其fresh恒false，明确reject为非新鲜准入；caller只能从最初host owner共享已取得的同一个live对象，不能“各自读同receipt再构造”。若原事件已存在、ack丢失/完整确认未知、冷reader或新writer读回同admitted，均reject且不调用createLive；后续核读完整事实也不能补mint。createLive抛错或回调后到对象返回之间失败同样耗掉本次机会，保守零重建。

不能直接复用现query `persist`返回receipt后无条件创建闭包，因为该路径也确认历史commit。首次send资格工厂必须直接挂**本次原commit save**，不公开单独admitSend→receipt→factory兑换链。operation key保持现有`['a2a',project,session,turn,operation,'admitted'|'observed']`而不加入action，因此同一call先query再send会完整payload冲突拒绝，不能换action绕过同call唯一请求。前提是原host借用真实live writer，不接受用caller伪造/多包一层writer复制身份来扩资格；对没有等价唯一owner的外部backend，此send profile不可装配，不能声称通用跨writer网络去重。

E execute必须为普通非async方法，同步检查并设置唯一Promise，再进入perform：`execution ??= Promise.resolve().then(sendOnce).then(saveObservation)`。Promise在任何await/用户callback/HTTP前缓存，重复调用及同步重入返回**同一Promise对象**。成功、unknown、append失败和异常均缓存，不清空后重试。sendOnce抛出时同拒绝对象/Promise仍保留，不能catch后换新messageId或补send；正常网络失败应由E返回明确FirstSendOutcome.result.unknown。prepare本身只持久准入、不发送；执行前E再次核原scope/binding/closed/deadline/取消，not_sent也耗掉同次资格，不可延长原deadline。

send得到结果后E只调用一次A原观察append；confirmed来自该准确单条commit，append抛错/ack未知则E返回的FirstSendOutcome仍保已取得call/observation/result/localRelease/dispatch，只将observationPersistence标unknown(reason append_unconfirmed)，零再次sendOnce。之后owner可显式读原commit核对已存观察，但冷读和append补确认均不携带execute。localRelease.unknown、Task/Message结果、观察保存确认和业务消费各保原语义。关闭/撤权由原host停用同实例及E已交dispose；冷重启不恢复旧Promise或live闭包。

### 原事件兼容与native完整确认

原`TranscriptEntry.ts`的两个schemaVersion1事件新增**独立判别分支**：`{type:'a2a_call_admitted',action:'send',send:A2ASendAdmission}`与`{type:'a2a_call_observed',action:'send',send:A2ASendObservationInput}`。已存在action=query/query字段、query helper签名及readA2ATarget只读出处保持，不把query DTO加可选send字段。原entry联合及A helper按action准确分流；query reader遇send ref拒绝，send reader遇query ref拒绝；不改Format版本或自动迁移旧记录。

原commit单条expectedEntries/完整input确认方法保持，send admission/observed分别确认，不伪装网络原子事务。readA2ASendFacts仍host先取原validated native entries，指定两个ref逐一核原operation/input/receipt/entry/sequence及完整同一关联，不按latest。该冷读仅确认“本地首次send准入及保存的远端观察”，没有execute，不证明远端恰好一次；仅admitted缺observed时保持无法核对，不自动send/query。task已明确后，后续显式query仍用07:00能力与原身份，不把本批扩为followup/cancel或结果consumer。

### 下一最小writer与验证锁

| 原writer / 精确候选 | 改动及最小门禁 |
| --- | --- |
| A：原`src/session/events/A2AObservation.ts`、`src/session/transcript/TranscriptEntry.ts`及新`tests/session/A-phase4-a2a-first-send.spec.ts` | query兼容分支保持；原native admitted gate未确认前ready不返回/HTTP0；同writer并发两factory至多一ready、重复/cold/复制ref/ack未知均不能创建第二live；同live并发/同步重入execute严格同Promise/perform1；admission失败0；效果后丢答或observed ack未知perform仍1且保send；冷读准确refs/多task不混、无live字段/方法；查询事实不能兑换send资格 |
| E：原`src/adapters/a2a/A2AClientAdapter.ts`及新`tests/adapters/a2a/E-phase4-first-send.spec.ts` | 导出统一FirstSendRequest/FirstSendOutcome，scope新增send，prepareFirstSend/private sendOnce/唯一execute Promise及append衔接；真实native准入→受控localhost一条SendMessage→原观察保存/冷读，text输入整批校验、真实messageId、task/message oneof与等待态、direct message无task、固定绑定/原期限/取消HTTP前复查、未知零retry，无裸send入口 |

E原验证需使用A真正factory/native writer，不能只fixture receipt冒资格；A native门禁不调用真实provider。跨文件由E先交最终导出类型，A消费后各唯一writer实施，最后E只读复签A原commit/来源。累计预算、官方peer、Provider/Loop发布及业务终态消费缺证继续独立，不泛化成首次send原语阻断。本轮仅本表、空白检查，无生产/测试改动、动态/strict、安装或提交。

已收D同轮意见并对齐：不能用pre-read empty或receipt.entries判fresh，必须本creator原save实际执行+完整确认；首await前捕获全部输入/原期限/signal，execute无替换参数、失败也共享同Promise不重置。上述最终generic factory/E outcome版本覆盖本轮早期createLiveA2ASend包装候选，未实施两套入口。

已实读E.md §21完整最终合同及其末节文件名对齐，A原两文件和新`tests/session/A-phase4-a2a-first-send.spec.ts`、E原adapter和新`tests/adapters/a2a/E-phase4-first-send.spec.ts`准确一致。补锁来源边界：首次send的source只能是send_response，不能冒充task_query传入既有previousConfirmation；既有query TaskConfirmation不扩类型。host可保真实Task身份另建显式query call，不能改标旧确认或自动query。local_send_observation仅表示本地准入与保存观察，不把not_sent/unknown称远端执行成功；冷返回无live。最终generic factory及直接FirstSendRequest参数版本已对齐，可交协调锁实施；本轮仍仅文档，无生产/测试变更或验证运行。

## 首次SendMessage实施与定向验证

已按README“首次SendMessage实施锁定”正式实现，前节文档-only状态为历史合同阶段。本批A唯一写原`src/session/events/A2AObservation.ts`、`src/session/transcript/TranscriptEntry.ts`、新`tests/session/A-phase4-a2a-first-send.spec.ts`及本文。保留既有dirty与query分支；未改CommitReceipt、RuntimeObservation、配置/Provider/Loop/SDK或E文件。旧goal仍为此前实查的phase1 blocked，本批未以局部通过改成阶段完成。

最终接口沿上一节冻结签名：`prepareLiveA2ASend<Live>(writer,input,createLive)`返回`{admission,live}`，`appendA2ASendObservation(writer,input)`返回`A2AConfirmedFact`，`readA2ASendFacts(entries,{binding,admission,observation})`返回`{provenance:'local_send_observation',admitted,observation}`。请求/结果仅type-only引E adapter统一导出；事件schemaVersion1按action query/send判别，旧query字段保持。固定operation key仍不含action，query同call不能换send绕过冲突。

factory直接复用原commitTranscript pending ledger与原native writer锁，仅自身save callback在空recovery且recordSessionEvent成功返回后设局部fresh；await完整commit并保存后原queryCommitEntries完整确认，再由fresh creator调用createLive一次。pending复用/prior/cold/新writer读既存记录/ack未知/creator抛错不可补建资格。append及冷read核准确两个refs、完整原commit与call/originSend/binding/requestMessageId，task/message仅send_response，unknown不造remote；冷读无live且无恢复写。原live writer及原session ownership是装配前提，不泛称任意外部backend跨writer去重。

### 实际验证与保留失败

- 首新native专项7/7 exit0，session93406/chunkfadca5。覆盖并发factory唯一creator、save持门、creator throw、admission ack丢失、两task/message精确冷读、新writer不得mint、伪ref/跨binding/错origin/message/source拒绝、query凭证不能转send、observed ack丢失原fact核回与输入快照/void。
- 首递归strict exit2，session87275/chunk85fb78：E adapter:184的task.status别名unknown，及A fixture:140对readonly text赋值。原失败保留；E独自修其类型收窄，A用显式mutablePart构造可变caller输入，不放宽生产类型。
- 第7项补真实save成功后第二次queryCommitEntries抛错，要求creator0，恢复read后同call仍not fresh。仅该受影响项1/1 exit0，session15489/chunk5aedbd；未将首7项通过与此单项相加冒称修后全7重跑。
- 最终两A入口递归strict exit0，session57254/chunk0effa8：入口为新first-send与原a2a-facts专项，使用`--noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck --jsx react-jsx --types node`。
- action联合影响的原query事实专项8/8 exit0，session24356/chunk6a57a4。只此适用回归，不复跑旧ACP/card或其他green。全部测试清除继承NODE_OPTIONS，未安装/写shared dist或为留raw日志再跑。

### A/E限定复签与边界

A已实读E最终adapter的prepareFirstSend/private sendOnce/原IO与新8case。execute是普通函数，在任何回调/await前同步`??= Promise.resolve().then(...)`缓存完整send+append Promise，无失败重置；A原factory是唯一资格接缝，captured call/request/deadline/signal及constructor固定binding不能在execute替换。sendOnce准确task八态/direct message/unknown及send_response，direct无task；一次append失败保已获结果并独立append_unconfirmed，无自动query/重发。A身份/来源/唯一执行接缝未发现本次具体阻断；不代签scope/凭据、恶意不响应abort的有限排空、官方peer或业务consumer。

E直接回交首新8/8 exit0（session65665/chunkf388f8）、首strict2（session53821/chunkad28ad）及别名收窄修复、最终strict0（session74499/chunk0a84cf）和最小旧GetTask wire1/1 exit0（chunkcb73a3）。以上为E原owner实际出口，A未代跑。E已读A生产factory与7项专项，初步确认fresh/原refs/冷拒/creator throw无类型来源阻断；最终第7项补分支与实际出口已交E完成最终只读复签，未预记未收到的结果。

用户迟到judge preflight回复已现场核对：RuntimeObservation.ts:101原B owner已有`hasDeliveryConsumer():boolean`，协调及B均确认原专项已交，当前原AgentSessionRuntimeBundle已消费。A不跨写、无需重复实现/旧green。true仅sink.deliver函数能力存在，不是交付成功、持久化或receipt；实际原deliver仍须await及处理拒绝。该旧依赖不阻断本次send。

本批只证明原native准入/保存观察与E受控localhost单次本地attempt链；不证明远端副作用exactly-once、官方互通、Provider发布、远端cancel/followup、业务终态单次消费、真实provider或全P0-27。未提交/推送/部署。

E随后已实际读最终第7项mutablePart及保存后read失败增量，接收上述所有真实出口且不代跑；最终明确A原fresh save/完整确认/再读、cold拒绝无剩余E类型/来源阻断。A/E本次限定互签已齐。原tracked TranscriptEntry空白检查exit0（chunkddb5b1）；三untracked helper/新专项/本文no-index --check均无诊断，exit1仅表示与/dev/null存在差异（chunks6dddfb/165e23/9b3427）。全部所启exec已收实际退出。

## 08:00 CancelTask事实与live接缝合同

本轮只写本文，已实读README08:00及原Observation/TranscriptEntry，未改生产/测试或运行动态/strict。真实get_goal仍为本chat原phase1 objective，status=blocked、tokensUsed=219828、timeUsedSeconds=1025，remainingTokens/completionBudgetReport均null；工具无resume/修改objective能力，不新建替代goal或假complete。既有首次send限定收取与该旧工具状态分别保留。

### A/E最终统一类型

以下E协议类型由原`src/adapters/a2a/A2AClientAdapter.ts`导出，A仅type-only消费。固定1.0 JSONRPC `CancelTask`的params直接为`{id:taskId}`，不加context/history/tenant；成功result直Task，不是send的task wrapper。

```ts
type CancelTaskRequest = Readonly<{ id: string }>;
type CancelTaskConfirmation = Readonly<{
  remote: Readonly<{ taskId: string; contextId?: string }>;
  state: TaskState;
  source: 'send_response' | 'task_query' | 'cancel_response';
  observedAt: string;
}>;
type CancelTaskFailure = Omit<CallFailure, 'reason'> & Readonly<{
  reason: CallFailure['reason'] | 'not_cancelable';
}>;
type CancelTaskObservation = Readonly<{
  target: RemoteTarget;
  current: Readonly<{ kind: 'known'; state: TaskState }>
    | Readonly<{ kind: 'unknown'; failure: CancelTaskFailure }>;
  lastConfirmation?: CancelTaskConfirmation;
}>;
type CancelTaskOutcome = Readonly<{
  call: LocalIdentity;
  dispatch: 'not_sent' | 'attempted';
  result: Readonly<{
    kind: 'canceled' | 'terminal' | 'nonterminal'; snapshot: TaskSnapshot;
  }> | Readonly<{ kind: 'unknown'; failure: CancelTaskFailure }>;
  observation: CancelTaskObservation;
  localRelease: LocalRelease;
  observationPersistence: FirstSendOutcome['observationPersistence'];
}>;
```

仅响应准确同task/已有context的真实`TASK_STATE_CANCELED`返回canceled；COMPLETED/FAILED/REJECTED仍terminal，其余四态nonterminal，不因请求成功就写“已取消”。真实成功确认source为cancel_response；旧send_response/task_query来源不改标，不扩既有query TaskConfirmation。E已按固定SDK原件核错误码：-32001 task_unknown、-32002 not_cancelable、-32601/-32004 unavailable、其他protocol；协议错误/断答/超时/本地abort均current unknown，保真实旧确认而非制造CANCELED。A只消费安全失败子集，不持久化非JSON cause或凭据。

以下A事实类型与最终准确签名由原`src/session/events/A2AObservation.ts`导出；E runtime仅调用这些helper，A无adapter runtime import。

```ts
type A2ACancelTargetSource = Readonly<{
  kind: 'send' | 'query';
  admission: A2AFactRef;
  observation: A2AFactRef;
}>;
type A2ACancelAdmission = Readonly<{
  call: LocalIdentity;
  target: RemoteTarget;
  targetSource: A2ACancelTargetSource;
  request: CancelTaskRequest;
  previousConfirmation?: CancelTaskConfirmation;
}>;
type A2ACancelObservationInput = Readonly<{
  admission: A2AFactRef;
  call: LocalIdentity;
  observation: CancelTaskOutcome['observation'];
}>;
type A2ACancelFacts = Readonly<{
  provenance: 'local_cancel_observation';
  admitted: A2ACancelAdmission;
  observation: CancelTaskOutcome['observation'];
}>;
prepareLiveA2ACancel<Live>(writer: AgentTranscriptWriter,
  input: A2ACancelAdmission,
  createLive: (admission: A2AConfirmedFact) => Live
): Promise<Readonly<{ admission: A2AConfirmedFact; live: Live }>>;
appendA2ACancelObservation(writer: AgentTranscriptWriter,
  input: A2ACancelObservationInput): Promise<A2AConfirmedFact>;
readA2ACancelFacts(entries: readonly AgentTranscriptEntry[], input: Readonly<{
  binding: FrozenBinding; admission: A2AFactRef; observation: A2AFactRef;
}>): A2ACancelFacts;
```

E准确入口为`prepareCancelTask(input: CallInput & {writer:AgentTranscriptWriter;target:RemoteTarget;targetSource:A2ACancelTargetSource;previousConfirmation?:CancelTaskConfirmation}):Promise<Readonly<{admission:A2AConfirmedFact;execute:()=>Promise<CancelTaskOutcome>}>>`。request由E从captured target.remote.taskId构造，A要求request exact仅id且等于target。E无public裸cancel或receipt兑换入口；prepare首await前捕获call/target/source/previous/deadline/signal，execute无替换参数，private cancelOnce复用原一次IO。constructor scope需显式cancel，原任何card/query/send事实不赋予它。

### 已知target的唯一出处接受规则

targetSource不是授权或可复制live凭证。prepare从同一原live writer按source两个准确operation读回完整entries，分别调用现有readA2ASendFacts/readA2ATarget核原refs、完整commit、scope/binding和来源，再与新cancel target逐字段deepEqual。append/read也核cancel admission及其source原facts；纯冷reader所给validated entries必须包括所引source两条和本次cancel两条，缺/重复/冲突/跨binding拒绝，不找latest、不恢复写。首批source只收send/query，不收cancel refs，避免递归历史链；后续宿主可另建明确query call提供来源。

- send：必须原send observation.current.kind==='task'且source==='send_response'；target由原admitted.originSend/binding与真实current.remote构成，previousConfirmation由其remote/state/source/observedAt准确派生。direct message或unknown无task不接受，not_sent/未知结果不能仅凭messageId、admission或caller自报task构造target。
- query：接受准确validated host_query_fact内原host已提供的非空taskId，无须额外send receipt或本项目已发送证明。原observation若有真实lastConfirmation，target.remote取该confirmation.remote，允许known query实际学到context；unknown有旧确认照保。没有确认时取原target.remote且previousConfirmation必须缺省。该路径仅证明host提供目标，不证明远端存在、本地send曾获授权或cancel grant。
- 上两路的originSend/binding必须来自所引事实，new call可与历史originSend不同turn/operation，但project/session须一致；本次call独立且稳定operation不含action，同call query/send/cancel payload冲突拒绝。previousConfirmation有则必须严格等上述真实派生值，不得省略已有确认或伪造来源/remote/state/time；无则不能caller补造。A最早提出的“query须known或有旧确认”候选已由A/E共同撤回，以本段宽条件为唯一最终版本，与D host-provided target边界一致。

known cancel观察必须同原target、准确task和已有context，state八态及真实cancel_response确认匹配current；unknown的lastConfirmation严格等admission.previousConfirmation，原无则继续无，绝不擦真实旧值或添加假确认。原target缺context时，实际响应可在新confirmation学到context而不篡改原准入target。取消观察的local provenance仅表示原保存事实，不等远端已取消或业务消费。

### 最小原helper复用与候选写集

TranscriptEntry保持原schemaVersion1两事件，只各追加`{action:'cancel';cancel:A2ACancelAdmission}`及`{action:'cancel';cancel:A2ACancelObservationInput}`判别分支；原query/send字段及source语义保持。Observation新增cancel校验/draft/ref reader与三个public helper；将原prepareLiveA2ASend内部fresh commit部分抽为同文件private generic核心，让send/cancel均复用本creator局部fresh+原pending ledger+原native锁+完整commit/post-save read确认，不调用send factory伪造cancel action。source读取/校验前即同步快照输入；不以pre-read empty授予资格，不改CommitReceipt或新建Map/WeakMap/ledger。

cancel creator只在自身原save空recovery实际append成功、完整确认与读回均成功后createLive一次；并发非creator/prior/cold/新writer读已存/ack未知/creator throw不mint。E普通execute首次同步缓存含一次cancelOnce与一次append的同Promise，失败不重置；HTTP前再核显式scope.cancel、captured身份/binding、期限、signal/closed/容量。发后断答或append未知保原target/真实确认/结果及独立持久unknown，零自动cancel/query/send重发。新显式call仍须重新准入与scope，不把本地一次attempt称远端exactly-once。

A候选仅原Observation/TranscriptEntry、新`tests/session/A-phase4-a2a-cancel-facts.spec.ts`及本文；E候选仅原adapter、新`tests/adapters/a2a/E-phase4-cancel-task.spec.ts`及E表。native最小验证为source send/query准确refs（含unknown无确认query及已学context/真实旧确认）、拒send direct/unknown无task/伪refs/跨binding/伪previous、并发fresh唯一creator与cold/ack/creator throw不mint、append独立unknown与精确冷读无写；E补native→localhost一次CancelTask/同execute同Promise且1HTTP/1append、准确CANCELED/其他终态/不可取消码/断答/abort/append未知及原writer持门边界。实现后仅受影响旧send/query最小回归与新入口strict；本轮不提前跑旧green、不安装/提交/部署、不开放Provider/consumer/followup或称官方peer互通。具体合同交协调锁实施，当前无生产改动。

## 08:00 CancelTask正式实施与实际出口

README随后正式裁决并锁实施，上节“当前无生产改动”为合同阶段历史。A已按锁完成原Observation/TranscriptEntry、新`tests/session/A-phase4-a2a-cancel-facts.spec.ts`及本文，其他文件未写。A/E最终签名与可选previous宽query规则保持；D确认new call不要求等于originSend也不要求刻意不同，只须project/session+完整binding与scope.call exact，原operation payload冲突继续拒绝。

Observation新增A2ACancelTargetSource/Admission/ObservationInput/Facts及三helper，准确来源校验复用原readA2ATarget/readA2ASendFacts；cancel冷read核source+cancel准确四条完整commit与refs，不产live或写恢复。原send fresh片段抽为同文件private prepareFresh，send/cancel复用原pending ledger、本creatorsave及完整commit/post-read确认，未改CommitReceipt或另建ledger。source读取前同步snapshot；append unknown严格保admission真实previous，有则不可省略/改标，无则不补造；known只接受匹配task/context/state的cancel_response，允许原无context时由真实响应学得。原query/send action及字段未改义。

### A实际验证与保留失败

命令沿Node22并清继承NODE_OPTIONS，新专项为`node --import tsx --test tests/session/A-phase4-a2a-cancel-facts.spec.ts`；strict为既定NodeNext/ES2022/strict/noEmit入口递归，新/旧回归均仅指定专项或准确test-name-pattern。

| 轮次 | 原工具实际出口 | 范围 |
| --- | --- | --- |
| 首新7项 | session38287/chunk2b9325，7/7 exit0 | query unknown无确认仍可准入、source+cancel冷读无live/无写/new writer不mint；learned context/真实旧确认/send task；伪refs/binding/task/origin/request/previous与send无task拒绝；并发fresh唯一creator/throw；ack/void与observed ack核原fact；unknown旧确认/known cancel_response独立；输入快照与保存后read失败不可mint |
| 首strict | session17131/chunkb6c793，exit2 | 仅新fixture records数组在assert回调使用时推断any，保原失败 |
| 最终strict | session14444/chunk2d4e0f，exit0 | records补准确A2ACancelAdmission/A2AConfirmedFact数组类型并去掉未用import；生产无行为改，不为纯fixture类型修复重复7项green |
| 最小旧send | session50865/chunk34688c，1/1 exit0 | 原save gate并发唯一creator/同call不可重建，核prepareFresh抽取影响 |
| 最小旧query | session38238/chunk4c5473，1/1 exit0 | 原known query真实学context且不改host target，核新cancel source复用影响 |

以上7个distinct新case为首完整一轮通过；修后仅类型检查，不称修后全7重跑。原native sender事实正例由helper写受控send_response task，不将其称实际先发SendMessage网络。A测试不调provider/网络，E独占受控peer联合链。tracked TranscriptEntry空白check exit0（chunkb43177）；untracked helper/新spec no-index --check均无诊断，exit1仅新增差异（chunks316cba/0fb745）。全部所启session已收实际退出，未为raw工件重跑。

### A/E最终有限互签

A已实际读E最终prepareCancelTask/cancelOnce、原IO及新10项源码。入口首await前captured call/target/source/previous/deadline/signal；完整binding预核和显式cancel scope与原A来源核读独立，query unknown无确认采用准确host目标。A fresh factory是唯一资格接缝；E普通execute同步缓存含一次cancelOnce/一次append的同Promise，无失败重置。直Task准确身份/context及八态核对，只有CANCELED回canceled；unknown保真实原来源、不造cancel_response。append未知保原result/target/确认，零retry/query/send；dispose只IO，execute才含writer append等待。A身份/来源/唯一执行有限范围无剩余具体阻断，未代跑E测试。

E原实际出口已收并实读E.md§24：首新8/8 exit0（session93979/chunkd5afbb）；首strict2（session51512/chunkff86bd）因前置IOResult不应使用含not_cancelable的扩展失败类型，E独自修为denied原CallFailure/RPC后CancelTaskFailure；修后strict0（session15484/chunkc87120）；新增2/2 exit0（session90101/chunk7566f4）；最终strict0（session75362/chunk2c41cb）；最小旧send native1/1 exit0（session35863/chunk8f1405）。总10个distinct新专项分批8+2，非最终full10。D/B已限定复签scope/出处及等待IO边，不扩大为官方peer/全资源证明。

E已实际读A新7项与checkCancelSource/prepareFresh/append/read，明确宽query/learned context/旧确认/send task、伪refs/previous、cold/ack/creator/read失败边界无剩余类型/来源/fresh接缝具体阻断；本节最终原出口另交E补记，未替E代跑。当前只完成原native取消事实与E受控localhost单次attempt链，不证明远端效果exactly-once、官方A2A peer、真实provider、持久业务consumer/单次终态、Provider发布或全P0-27。无安装、shared dist、提交、推送、部署，模型未变；旧goal状态按上节实查如实保留。

## 08:30 followup合同与原业务接缝准备

本轮按README08:30仅本文writer，实读原Observation/TranscriptEntry及下述原生命周期/消费文件；生产/测试空、不重跑green。get_goal本轮实际仍原phase1 blocked、tokensUsed219828/timeUsedSeconds1025，remainingTokens/completionBudgetReport均null，工具无resume或改objective；不替换goal或假complete，继续本次已授权合同工作。

### A/E同task新message最终合同

E固定规范核对：已有taskId（可带context）是续原task，context-only可创建新task，不在本批。已知四terminal不可续接，不能用INPUT_REQUIRED推授权或用text完成AUTH_REQUIRED。首期source仍仅send/query，宽query已提供task可用；有真实确认不可省略或改标。send仅current task，direct/unknown无task拒绝；未知task不send探测。

E同原adapter导出以下准确类型，A仅type-only消费：

```ts
type FollowupRequest = Readonly<{
  message: Readonly<{
    messageId: string; role: 'ROLE_USER'; taskId: string; contextId?: string;
    parts: readonly Readonly<{ text: string }>[];
  }>;
  configuration: FirstSendRequest['configuration'];
}>;
type FollowupConfirmation = Readonly<{
  remote: Readonly<{ taskId: string; contextId?: string }>;
  state: TaskState; source: 'send_response' | 'task_query'; observedAt: string;
}>;
type FollowupObservation = Readonly<{
  target: RemoteTarget; requestMessageId: string;
  current:
    | Readonly<{ kind: 'task'; remote: Readonly<{ taskId: string; contextId?: string }>;
        state: TaskState; source: 'send_response'; observedAt: string }>
    | Readonly<{ kind: 'message'; remote: Readonly<{ messageId: string; taskId: string; contextId: string }>;
        source: 'send_response'; observedAt: string }>
    | Readonly<{ kind: 'unknown'; failure: CallFailure }>;
  lastConfirmation?: FollowupConfirmation;
}>;
type FollowupOutcome = Readonly<{
  call: LocalIdentity; dispatch: 'not_sent' | 'attempted';
  result: Readonly<{ kind: 'terminal' | 'nonterminal'; snapshot: TaskSnapshot }>
    | Readonly<{ kind: 'message'; snapshot: Readonly<{
        messageId: string; taskId: string; contextId: string;
        message: Readonly<Record<string, unknown>>;
      }> }>
    | Readonly<{ kind: 'unknown'; failure: CallFailure }>;
  observation: FollowupObservation; localRelease: LocalRelease;
  observationPersistence: FirstSendOutcome['observationPersistence'];
}>;
```

A同原Observation导出以下精确类型及三helper；独立命名复用原source形状，不把followup冒cancel或first send：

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
): Promise<Readonly<{ admission: A2AConfirmedFact; live: Live }>>;
appendA2AFollowupObservation(writer: AgentTranscriptWriter,
  input: A2AFollowupObservationInput): Promise<A2AConfirmedFact>;
readA2AFollowupFacts(entries: readonly AgentTranscriptEntry[], input: Readonly<{
  binding: FrozenBinding; admission: A2AFactRef; observation: A2AFactRef;
}>): A2AFollowupFacts;
```

E入口准确为`prepareFollowup(input:CallInput & {writer:AgentTranscriptWriter;target:RemoteTarget;targetSource:A2AFollowupTargetSource;request:FollowupRequest;previousConfirmation?:FollowupConfirmation}):Promise<Readonly<{admission:A2AConfirmedFact;execute:()=>Promise<FollowupOutcome>}>>`，普通execute同步缓存含private followupOnce与一次append的同Promise，不重置。scope独立followup，send/cancel/query不赋权；首await前快照原call/target/source/request/previous/deadline/signal，HTTP前复核scope/closed/原期限/取消/容量。完整binding/originSend不变，新业务输入是显式新call不是旧send retry。

source按原准确两refs完整commit重建target：send真实task及send_response；query无确认取host原target，有真实确认取其remote（含学得context），previous严格equal，有则不可省略、无则不可补造。若previous是COMPLETED/FAILED/CANCELED/REJECTED，即使current unknown亦拒绝准入零HTTP；无确认不猜terminal。request仅text/new messageId/ROLE_USER及固定configuration，taskId严格target；context在target有时必须相等，无时不补caller虚构context，只taskId可发。messageId非空；所引send来源可核时须不同于原requestMessageId，query无原messageId可核只检查非空，host负责新真实ID，不建历史唯一ledger。

响应SendMessage oneof：task严格同task/已有context/八态，真实current task与新lastConfirmation均send_response；message要求ROLE_AGENT、真实messageId、同taskId、非空context且已有context匹配，保message分支不推task state，仅保真实旧确认。无task direct答复、不同task/context、坏oneof均protocol unknown保原target/previous/本次requestMessageId，原attempt身份不迁移、不重发。unknown同样不擦旧确认。原无context可由真实task/message响应学得，但原admission.target不改；message只确认消息身份，不制造task状态。append确认、远端响应、本地release及业务消费独立。

TranscriptEntry只在原schemaVersion1的admitted/observed各加`{action:'followup';followup:...}`分支。原prepareFresh可直接消费followup admission；原cancel source解析抽为同文件private共用，保持cancel宽条件不改，followup额外核terminal/messageId/request。operation仍不含action；pending/prior/cold/ack未知/creator throw不可mint，原native writer锁不变，无第二ledger。append/cold read核source两条+followup两条、准确refs/commit及新message/target/previous；冷只事实无live，不递归引用followup/cancel refs，下一显式query可提供新来源。

可锁A写集仅原Observation/TranscriptEntry、新`tests/session/A-phase4-a2a-followup-facts.spec.ts`及本文；E原adapter+新`tests/adapters/a2a/E-phase4-followup.spec.ts`。最小验证包含query unknown无确认且合法taskId正例、真实旧terminal拒绝、task-only/已有context/new message校验、send无task/伪refs/错binding拒绝、响应换task/context保unknown不重发、fresh/cold/ack/creator同门禁、同execute一次HTTP/append与冷read无写。当前只合同，未提前生产或动态验收。

### 原writer持有与释放的真实接缝

| 现场原位置 | 真实owner及最小接线要求 |
| --- | --- |
| ProjectSessionFactory.ts:133/150，AgentSessionRuntimeBundle.ts:139 | 原Factory取得storage转入resume/session；RuntimeBundle选exact storage.transcript。A2A只能借这个原writer，不能另开session writer换对象绕fresh。 |
| createAgentSession.ts:265/271/277；ProjectSessionFactory.ts:343 | 原session.dispose后await configuredDisposer，再resources.dispose。Factory composeDisposer先原configured再releasePreparedResources；未来固定binding宿主装配应沿原configured/run disposer停接并收取prepare/execute/consume后才允许资源释放，不新建全局生命周期owner。 |
| AgentSessionRuntimeBundle.ts:415–435；ProjectSessionStorage.ts:407–427 | 现auxiliary/judge/memory drain先于storage；storage transcript.close仅能等已admitted写，不知道HTTP返回后的未来append。当前没有A2A prepare/execute drain注册，不能声称现成已保持writer或仅adapter.dispose足够。 |
| SubAgentSession.ts:110–133，OneShotSubagentPort.ts:209–211，SubagentProvider.ts:47/113 | 原provider run.result后finally await run.dispose，OneShot再释放sidechain后记录parent completed；provider/result必须覆盖prepare+execute+事实消费，run.dispose停接/abort并实际await本run的完整准备/执行/消费，再返回给OneShot释放借用sidechain。结果不可提前resolve后让append悬空。 |

可复用原最短owner签名仍为`SubagentRunHandle {result:Promise<SubagentReport>;dispose(reason?):Promise<void>}`及session `__configure`返回的`AgentSessionDisposer`，但remote缺usage时不能强塞旧report；B首批host-only有限消费入口与原provider装配尚待另锁。这里只定位必要等待边，不新增run map/registry或修改原host文件。future abort不响应仍可能等待，不能race遗弃后宣称writer已安全释放。

### B单次终态事实准备与最小缺口

现A2A admitted/observed只证明准入及观察，不能证明业务消费。OneShotSubagentPort.ts:211写subagent_completed后才SubagentStop/emitter/observer，局部boolean不跨恢复；JsonlTranscriptWriter.ts:271仅append无remote消费键。TranscriptEntry.ts:566的旧completed虽usage可缺，仍必填summary/turns/duration；AgentTranscriptProjections.ts:408按subagentId认完成，SessionProjectionCheckpointCodec.ts:218校turns/duration，不能为remote造0或借此误触普通report完成。

A/B共同候选为**同原Transcript唯一权威事件**`a2a_terminal_consumed`，走recordSessionEvent+commitTranscript完整expectedEntries，不是第二store/ledger，不把observed重命名成consumed。B首批host-only `consumeA2AObservation({writer,consumer,source,localRelease})`只有限返回waiting/unknown/terminal/message；waiting/unknown/message不写旧completed、不hook、不observer。terminal由A原writer新增helper确认该事件，无任意外部hook exactly-once承诺。consumer固定首host身份，后续query/new call不得换turnId绕去重。

```ts
type A2ATerminalConsumer = Readonly<{
  kind: 'one-shot-subagent'; sessionId: string; turnId: string;
  subagentId: string; subagentSessionId: string; definitionId: string;
}>;
type A2AObservationSource = Readonly<{
  action: 'send' | 'query' | 'cancel' | 'followup';
  admission: A2AFactRef; observation: A2AFactRef;
}>;
// Returns the original validated branch, without discarding source-specific identity.
type A2AObservationFacts =
  | Readonly<{ action: 'send'; facts: A2ASendFacts }>
  | Readonly<{ action: 'query'; facts: A2AQueryFacts }>
  | Readonly<{ action: 'cancel'; facts: A2ACancelFacts }>
  | Readonly<{ action: 'followup'; facts: A2AFollowupFacts }>;
readA2AObservationFacts(entries: readonly AgentTranscriptEntry[], input: Readonly<{
  binding: FrozenBinding; source: A2AObservationSource;
}>): A2AObservationFacts;
loadA2AObservationFacts(writer: AgentTranscriptWriter, input: Readonly<{
  binding: FrozenBinding; source: A2AObservationSource;
}>): Promise<A2AObservationFacts>;
consumeA2ATerminal(writer: AgentTranscriptWriter, input: Readonly<{
  consumer: A2ATerminalConsumer; binding: FrozenBinding; source: A2AObservationSource;
}>): Promise<
  Readonly<{ kind: 'consumed' | 'already_consumed'; receipt: CommitReceipt;
    fact: A2AFactRef; target: RemoteTarget; confirmation: CancelTaskConfirmation }>
  | Readonly<{ kind: 'unknown'; reason: 'terminal_conflict' | 'append_unconfirmed' }>
>;
```

上列业务签名仅可锁准备候选，尚未生产；B先核localRelease及源观察持久确认，A helper重读原source refs核current确为四terminal之一，不能把unknown里的lastConfirmation当当前terminal消费。A2AObservationFacts采用原事实判别联合，避免统一shape丢direct message/无task边界；B各action按真实current分流，不信caller复制outcome。terminal事件保存consumer、完整target、首source refs及真实confirmation，不造usage/report，A2AFactRef.call取首次source call作原receipt关联而非canonical去重键。

canonical operation取固定字段序数组编码`['a2a-terminal-consume',consumer.kind,consumer.sessionId,consumer.turnId,consumer.subagentId,consumer.subagentSessionId,consumer.definitionId,binding.bindingId,binding.generation,binding.projectKey,binding.sessionId,binding.endpoint,binding.cardUrl,binding.protocolVersion,binding.protocolBinding,taskId]`，不依对象key顺序；固定consumer完整含原turnId，**不含本次query/cancel/followup call、sourceRef、state或context**，context可后学不新开消费。仅每个固定consumer/task一次，不冒global task一次。读已有事件完整原commit后以存量scope/input/descriptor确认，核相同consumer/binding/task与terminal状态，动态新source ref不进入同键payload重放；相同终态返回already_consumed，无二次写/hook，不同terminal状态冲突unknown。并发不同refs都读空时，原commit payload冲突后只重读原赢家完整事件，相同则already_consumed，不建额外ledger。append ack未知仍unknown，后续只能核已有完整事实，不重放外部效果。

该新事件/reader/consume helper及B类型/OneShot host-only方法需协调另锁具体生产与专项文件；本轮未实现。旧run/fork/result/Registry/工具协议不扩，remote Provider仍未发布。writer必须覆盖prepare+execute+consume，observer/hook暂0；未来要驱动不可幂等外部effect仍须原effect owner独立合同，不能靠本持久claim声称崩溃窗口exactly-once。模型未变，无安装/提交/部署。

A/B末次对齐：consumer含首host固定turnId的版本为唯一最终候选，B中间“turnId不入key”建议已明确撤回。loadA2AObservationFacts只是原writer薄装载：按source准确refs读取原条目，cancel/followup再带其原targetSource两条，交同纯reader核完整commit；无缓存、latest选择或恢复写，B不另拼validator。consumer入口显式binding，A再与source重建绑定deepEqual；无持久确认时B可接收live outcome作为evidence但仅有限unknown，不能调用terminal消费或把复制outcome当权威。A/B已一致独立事件方案及原writer需覆盖consume，所有签名仍属待锁文档候选。

已实读E.md§25最终协议类型、A三helper/四事实类型及writer装配候选，与本节followup合同一致，无新增接口分歧。原ProjectSessionFactory为固定binding装配候选不代表本轮已接线，generation/credentials仍可信host owner选择。本文no-index空白检查无诊断；一次文档patch因上下文拼写错误未应用，随后按实际文本修正，无生产或测试变化。

## 08:30 followup正式实施与A实际出口

README随后已锁followup实施，本批A仅原Observation/TranscriptEntry、新`tests/session/A-phase4-a2a-followup-facts.spec.ts`及本文。前节合同-only为历史阶段。未实现业务reader/terminal消费事件、OneShot或宿主装配，未跨写E文件。

真实导出A2AFollowupTargetSource/Admission/ObservationInput/Facts及prepareLiveA2AFollowup/appendA2AFollowupObservation/readA2AFollowupFacts，与A/E冻结签名一致。原taskSource从cancel解析抽同文件共用，保持cancel宽query规则；followup额外核task/context、新messageId、真实previous及四terminal拒绝。请求task-only合法，无context不造；send来源可核旧messageId必须不同，query不冒全历史唯一。原schema1新增独立followup action，原operation key未改。

原prepareFresh仍唯一native本creator save+完整commit/post-read门，pending/prior/cold/ack/creator throw均无新资格。append/read核原source+followup准确四条，task确认严格send_response及同task/context/state/time，message或unknown严格保原previous，不造状态。输入在source read前快照；冷read无live、无恢复写。已知旧terminal即便query unknown亦拒绝；无确认host query可显式准入，不称远端存在或grant。

| A执行轮次 | 实际出口 | 范围 |
| --- | --- | --- |
| 首新7项 | session9254/chunkbf25e7，7/7 exit0 | query unknown无确认task-only/学context/四条冷读无live无写；旧确认与关联message；全部四terminal及unknown保旧terminal拒；伪refs/prev/binding/task/context/复用send message与send无task拒；并发fresh/creator/cold；ack/void/post-read失败；observed ack核原fact与快照/错响应字段拒 |
| 首入口strict | session1270/chunk947c7c，exit0 | 新followup事实入口及递归生产类型，无本批动态或strict失败 |
| 最小旧cancel | session78391/chunk26d43d（前段822184），2/2 exit0 | shared taskSource抽取影响的query unknown无确认、学context/旧确认/send task来源两项 |
| 最小旧send | chunk10b1c6，1/1 exit0 | 原save gate并发唯一creator，核prepareFresh扩union影响 |

命令均Node22清继承NODE_OPTIONS，新入口`node --import tsx --test tests/session/A-phase4-a2a-followup-facts.spec.ts`，strict沿已记NodeNext/ES2022/strict/noEmit flags；旧例仅准确test-name-pattern。不重跑已绿新7项、不跑无关旧green、全部exec已退出。tracked TranscriptEntry空白check exit0（b88afe），untracked helper/spec no-index --check均无诊断（e97407/7032c8，exit1仅新增差异）。

A已实际读E prepareFollowup/private followupOnce与新9项专项全文。唯一execute普通函数同步缓存含一次HTTP/append同Promise，无失败重置，A fresh为唯一资格入口；captured target/source/request/previous及scope独立，same task/context及oneof准确核，task新确认send_response、message非终态保旧、拒异task/无task直答不迁目标或重发。A身份/来源/唯一执行接缝有限范围无剩余具体阻断，E原动态/strict出口待其原owner回交，不预记未收到结果。原writer仍须完整prepare/execute（未来含consume）结束后才释放，adapter.dispose只IO。

本批只原native事实门禁及受控peer协议范围；send来源正例是helper写入事实，不冒先实际发SendMessage网络整链。官方peer、真实provider、远端效果exactly-once、host装配/Provider公开/业务单消费及全P0-27保持独立未完。无安装/shared dist/提交/推送/部署，模型未变；旧goal限制按本轮实查保留。

E已实际读A完整新7项及taskSource/checkFollowupSource/admission/append/read，宽query无确认/learned context/严格previous、send task/newID、真实旧terminal及fresh/ack/cold/creator/post-read边有限范围无具体阻断。E原首新9项8pass1fail exit1（session96242/chunk940725），仅fixture source(undefined)触默认WORKING令本应无确认者带context；E改null明确无确认。首strict2（session31868/chunk96fd80）仅fixture previous source联合过宽，E分query task_query/send send_response修类型，无生产改动。原失败保留，E受影响1项+新增RPC/HTTP及成功快照2项、最终strict/最小旧send出口仍在原owner收取，A不代poll/预记通过。B最终有限消费候选input已接受显式binding与confirmed/append_unconfirmed分支，原facts判别联合/load/consume候选保持；没有持久确认只有限unknown，不生产实现业务helper。

E最终原出口已随后直接回交：失败1项修后+新增RPC/HTTP及首await前成功快照2项定向3/3 exit0（session45698/chunk7ed00d）；最终strict0（session67835/chunk0ff228）；最小旧native send1/1 exit0（session75825/chunk7bb2b9），全部E session退出。共11个distinct新专项分批首轮8项通过+修后受影响1项及新增2项，非最终full11，首失败与strict2均保留。A已实读修后新增两项全文，原captured source/request/期限及错误保旧确认与前述有限结论一致；没有E生产后改。A/E本次来源/身份/唯一执行有限互签齐，E据A正式实现表补其§26；不据此推进尚未锁的业务装配/消费生产。

现已实读E.md§26正式实现/全部实际出口与§26.2 A原结果收取，双方记录一致；原adapter/spec空白检查549e97/e0af5e无诊断亦已收。A/E来源、身份与唯一执行限定互签完成，D实际scope复签在本次E回交时仍待回，未把A/E结论扩成D验收或全组收口。本轮仅本文补记，无生产/测试变更或重复验证。

已实读B.md08:30最终可锁签名、有限分流与精确写集，与A原facts联合/load/consume含binding候选一致。terminal消费候选返回联合可命名A2ATerminalConsumption供B type-only引用；canonical不含context，但已知两方context均存在而不同必须terminal_conflict，缺省到真实学得context可兼容，不因不入key而忽略冲突。稳定consumer保持首次host turnId，完整consumer/binding/task同键才可already_consumed。B候选仅原SubagentProvider.ts类型、OneShotSubagentPort.ts host-only方法与新B-phase4-a2a-finite-outcome.spec.ts；A仅原Observation/TranscriptEntry与新A-phase4-a2a-terminal-consumption.spec.ts。双方准备合同可交协调另锁，当前没有业务public helper/消费事件生产实现，无测试复跑。

## 原终态消费正式实施与有限互签

README末节随后已授权finite outcome与原终态消费实施；上节候选状态为历史阶段。本批A只改原`A2AObservation.ts`、`TranscriptEntry.ts`、新`tests/session/A-phase4-a2a-terminal-consumption.spec.ts`及本文，无Factory/drain/Provider注册/Loop/旧run或工具写入。

已真实导出`A2ATerminalConsumer`、`A2AObservationSource/Facts`、`A2ATerminalConsumptionFact/Consumption`及`readA2AObservationFacts`、`loadA2AObservationFacts`、`consumeA2ATerminal`。四类source按准确admission/observation refs完整读回，cancel/followup有界加载其原send/query来源；不选latest、不缓存、不恢复写。消费只认当前四terminal，unknown即便带旧terminal也拒绝，waiting/message不能消费。

唯一新增原权威事件为schema1 `a2a_terminal_consumed`，保存稳定consumer六字段、完整target、首次source及真实confirmation，沿原`commitTranscript`单entry完整确认。canonical按已冻结字段序数组编码，含首host turnId、完整binding八字段与taskId，不含本次call/ref/state/context；只承诺固定consumer/task去重。已存事件须回核原source与完整commit；同state且context兼容返回原receipt/fact，已知context或terminal state冲突返回unknown，不第二次写。缺context到真实学得context兼容，仍返回首次权威事件，不改存量。

同refs在途共享原commit，仅实际save creator返回consumed；异refs同键在途payload冲突，若原赢家尚未完整保存则append_unconfirmed，后续显式调用才可读already_consumed。没有第二pending表/ledger或轮询。ack丢失/void写入/写后读回失败保持unknown；commit已返回后不在同次catch重新确认，只有commit本身竞争失败才读完整原赢家。该事件不代表任意外部hook exactly-once，所有旧report/completed/hook/observer均零，usage/turns/duration不补造。借writer不关闭，host仍须覆盖prepare+execute+consume后才释放原storage。

### 实际验证出口

| 检查 | 实际结果 | 结论 |
| --- | --- | --- |
| 首新7项 | session26240/chunk71b6a0，6pass1fail，exit1 | 前六项通过；最后写后读回故障误被catch同次读取变already，保留失败 |
| 首入口strict | session51764/chunk364cce，exit2 | 测试assert.equal已收窄后重复比较unknown导致两处TS2367，已删冗余比较 |
| 首修补定向1项 | session18140/chunkb029c1，exit1 | commitReturned声明误放同文件旧函数导致ReferenceError，立即移到terminal函数；保留失败 |
| 首修补strict | session1256/chunkbc8d56，exit2 | 同声明位置导致两处TS2304，已修；旧函数无净改动 |
| 最终受影响3项 | session34211/chunk42cc77，3/3，exit0 | 同/异refs竞争、ack/void未知及写后读回/腐坏事实边界均通过 |
| 最终入口strict | session58243/chunk30d09e，exit0 | NodeNext/ES2022 strict noEmit通过 |
| 空白检查 | tracked TranscriptEntry chunk186eb9 exit0；untracked helper/spec chunkfdcd9a/ac9377 exit1且无诊断 | 后两项exit1仅新增文件差异，非空白问题 |

新7项按首轮6项通过、修后受影响3项通过收取，七个distinct场景均有通过证据，未声称修后full7。涵盖四源准确loader、固定consumer跨query/冷writer只一事实、并发一write、terminal/context冲突、unknown旧terminal/waiting/message/伪身份/伪refs/错binding/重复记录拒绝、ack/void、写后读回及存量腐坏。命令均Node22清继承NODE_OPTIONS：动态`node --import tsx --test`，末次仅准确三个test-name-pattern；strict沿既有`--noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck --jsx react-jsx --types node`单入口。无无关旧green复跑，全部本组exec已退出。

### B生产与新专项只读互签

A已实际读`SubagentProvider.ts`有限类型、`OneShotSubagentPort.ts`独立`consumeA2AObservation`全文及新B九项。入口先捕获binding/consumer/persistence并精确核consumer六字段，确认source须经A loader；remote validated事实与localRelease/消费unknown分别保留。waiting/unknown/message先有限返回，terminal await原helper，未进入旧fork/run/report生命周期、未关借用writer，所有分支usage unavailable。有限源码/合同范围未见具体阻断，A未代跑B检查。

B原owner回交实际结果：首新9/9 session28373/chunkf7ca37 exit0；首strict session32050/chunk6ef203 exit2仅fixture回调返回void，改async；补consumer六字段后受影响身份1/1 session16292/chunk4e22e2 exit0，最终入口strict session39261/chunka533b2 exit0。均为原owner报告，非A动态复验。B已实际读A read/load/terminalFact/canonical/confirmedConsumption/compatible/consume及新7项，来源、当前terminal、稳定键、完整原commit、竞争/ack/冷恢复有限范围无具体接口阻断；本轮A随后修正写后读回catch边界，待B收取该最终差异及出口。

B随后已直接回交最终差异复签：实际读当前`commitReturned`分界，commit返回后post-read失败保持append_unconfirmed，commit本身异ref争用才读原完整赢家，无新增接口/等待阻断。A/B源码有限互签齐；A最终受影响3/3及strict0准确出口再次回交B，不把分批结果称最终full7/full9。

用户迟到judge preflight回复继续要求保持文件范围、交该文件owner补接口。现场`RuntimeObservation.ts:101`已有原owner `hasDeliveryConsumer`，A不跨写或重复实现，既有原owner状态不作为本次terminal专项验收证据。

本批只原native事实与host-only有限入口，宿主装配/active drain/Provider公开、官方peer/真实provider、全P0-27及外部effect exactly-once仍未验收。无安装/shared dist/提交/推送/部署，旧goal仍blocked不改。

## 09:00 原Factory装配与完整drain最终可锁合同

本节唯一最终合同标识`A0900-final-1`，替代在途消息中的双helper及`SessionA2AHost.ts`候选。本轮仅本文writer，以下尚未实现、不跑旧green。原Factory始终A唯一writer，E候选owner未转移写权。

### 实际早关闭点与唯一等待顺序

| 原位置 | 已实读事实 | 本批必须满足 |
| --- | --- | --- |
| `ProjectSessionFactory.ts:133/150/199/210`；`resumeAgentSession.ts:99`；`AgentSessionRuntimeBundle.ts:139` | Factory取得准确storage，resume/create都把原`storage.transcript`交runtime；`__configure`收到同storage及最终dependencies | 仅借exact `input.storage.transcript`，不另开writer、不包装writer绕fresh，不替换原OneShot实例 |
| `AgentSessionRuntimeBundle.ts:308`；`createAgentSession.ts:227` | runtime创建/复用`dependencies.oneShotSubagentPort`，随后准确实例进入`__configure` | Factory捕获该实例，helper调用原`consumeA2AObservation`；缺storage/consumer实例不发布配置能力 |
| `AgentHandle.ts:257/273/283` | active期注册的dispose-start listener在任何active/maintenance等待和onDispose之前调用并allSettled等待；already-disposing分支仅异步通知、不构成屏障 | 必须在active期注册，失败关闭staged host；不能在发布后迟注册 |
| `createAgentSession.ts:265/271/277`；`AgentSession.ts:324`；`TurnRunner.ts:788/805` | session.dispose早于configuredDisposer；TurnRunner.dispose已执行`transcript.close()`，比storage.dispose还早 | **configuredDisposer不是早屏障**。listener同步stop、显式handle.abort后再await完整A2A drain，完成后才允许原session.dispose/close |
| `ProjectSessionFactory.ts:191/197` | recreate先snapshot，再await原releasePrevious，之后prepare新runtime/storage | 旧Handle先完成早drain/close，再取得新writer；失败不复活旧live，不重发 |

最终listener为`reason => { host.stop(reason); input.handle.abort(reason); return host.drain(); }`。`stop`同步封口、abort所有本地controllers并启动每个client.dispose；显式`handle.abort`同步取消session/maintenance，避免等待listener时尚未执行原默认abort。`drain`等待全部完整operation及IO释放后才返回。操作不得加入Handle run/maintenance/admissionTail，不等handle.whenIdle/dispose、session.dispose或自身drain；finite只等原writer。因此无反向等待边，不需新增`__beforeSessionDispose`或改变核心顺序。若peer/read/write不实际结束则继续等待，不race遗弃后关闭writer。正常published host只能经原Handle.dispose/releasePrevious释放，raw session.dispose绕过此屏障不受支持。

### 准确类型与真实可达入口

E唯一新增`src/cli/SessionA2AOperation.ts`，只纯组合、无活动store。导出`A2AHostSelection`、`A2AHostGeneration`、`SessionA2AOperation`及`SessionA2AOperationOutcome`：

```ts
type A2AHostSelection = Readonly<{
  bindingId: string; endpoint: string; cardUrl: string;
  protocolVersion: '1.0'; protocolBinding: 'JSONRPC'; credentials: Credentials;
  operations: readonly SessionA2AOperation['action'][];
}>;
type A2AHostGeneration = Readonly<{
  generationId: string; generation: number; selection: A2AHostSelection;
}>;
type SessionA2AOperation = CallInput & Readonly<{ consumer: A2ATerminalConsumer }> & (
  | Readonly<{ action: 'send'; request: FirstSendRequest }>
  | Readonly<{ action: 'query'; target: RemoteTarget; previousConfirmation?: TaskConfirmation }>
  | Readonly<{ action: 'cancel'; target: RemoteTarget; targetSource: A2ACancelTargetSource;
      previousConfirmation?: CancelTaskConfirmation }>
  | Readonly<{ action: 'followup'; target: RemoteTarget; targetSource: A2AFollowupTargetSource;
      request: FollowupRequest; previousConfirmation?: FollowupConfirmation }>
);
type SessionA2AOperationOutcome =
  | Readonly<{ action: 'send'; remote: FirstSendOutcome; finite: A2AFiniteOutcome }>
  | Readonly<{ action: 'query'; remote: QueryOutcome; finite: A2AFiniteOutcome }>
  | Readonly<{ action: 'cancel'; remote: CancelTaskOutcome; finite: A2AFiniteOutcome }>
  | Readonly<{ action: 'followup'; remote: FollowupOutcome; finite: A2AFiniteOutcome }>;
executeSessionA2AOperation(input: Readonly<{
  client: A2AClientAdapter; binding: FrozenBinding; writer: AgentTranscriptWriter;
  finite: Pick<OneShotSubagentPort, 'consumeA2AObservation'>;
  operation: SessionA2AOperation;
}>): Promise<SessionA2AOperationOutcome>;
```

A仅原Factory导出以下交叉返回类型和host端口，create/recreate保持返回同一个原Handle对象，不修改AgentHandle类、不另建session lookup map：

```ts
type SessionA2AHostPort = Readonly<{
  execute(operation: SessionA2AOperation): Promise<SessionA2AOperationOutcome>;
  recover(input: Readonly<{
    consumer: A2ATerminalConsumer; source: A2AObservationSource; localRelease: LocalRelease;
  }>): Promise<A2AFiniteOutcome>;
}>;
type ProjectSessionHandle = AgentHandle & Readonly<{ a2a?: SessionA2AHostPort }>;
```

可信宿主程序持原Factory/Registry.createSession返回的Handle即可调用`handle.a2a?.execute(...)`，是生产构造链返回对象上的真实host-only入口；不靠测试拼装、cast私有字段或新Provider/模型工具。无runtime.a2a时属性缺省、普通session兼容。create/recreate只在原resume/create成功后把port定义为不可改写的只读属性并activate，再返回；无onReady回调/第二配置getter。stage期间execute/recover均拒绝、constructor不发IO、不写事实。

原Registry由E在每次buildRuntime stage前分配真实UUID generationId及同registry单调safe integer generation；不parse UUID或使用第二registry。原ResourcesBundle stage调用可信程序选项`a2aHostSelection({projectRoot,snapshot,generationId,generation})`并深拷贝冻结，沿原runtime.a2a传入Factory；缺选择无能力。Factory固定binding采用`bindingId: JSON.stringify([selection.bindingId, generationId])`、真实整数generation、canonical `runtime.projectRoot`（不取context alias）、准确context.sessionKey及原endpoint/card/protocol。UUID进入bindingId避免重启后整数重用撞旧binding。凭据只留闭包，不进port结果/日志/事实；每call只授予selection允许的单action scope，不由模型/card选择端点。

Factory原文件内private controller只持staged/active/closed、至多8个活动条目及对应AbortController/client/完整Promise；execute与recover共同计容量。首await前快照JSON请求/consumer/source，signal保原对象并合并本地abort。同步验证active/cutoff/容量/准确project-session/action及consumer后，登记整个Promise，再调用helper；不能先await prepare再登记。每call新client，绑定准确本次call及单action，成功/失败均实际释放client，条目覆盖prepare（尚未入writer）、execute含观察append、finite consume和IO结束，settle后删除，无业务registry/history。stop同步不可逆封口及abort，drain只等已登记完整任务/IO，不能只等adapter.dispose或吞清理未知后声称成功。正常业务有限unknown不是close成功receipt。

E helper按send/cancel/followup原prepare→唯一execute→finite组合，source由真实admission.fact与confirmed observation.fact构造；append未知给finite原unknown分支，保remote结果。query必须独立`admitA2ACall`确认→原`client.query`→`appendA2AObservation`确认→finite，不能将primitive query答复当持久确认；准入失败零HTTP，观察append失败保原query结果且finite observation_unconfirmed。所有finite输入writer/binding/consumer由Factory捕获，waiting/message/unknown零旧report/hook/observer。

recover同样纳同步cutoff/容量及整Promise跟踪，仅调用准确绑定原finite，`observationPersistence:{kind:'confirmed',source}`仍须loader核完整事实；无网络、无旧live、无自动send/query。**localRelease必填且来自可信host真实证据，cold缺证传unknown，不因没有新IO就捏造历史released**；unknown可保validated remote但不消费terminal。当前binding/generation改变则旧source拒绝，不以新runtime重绑旧task。

### create/recreate/rollback准确顺序与写集

1. create：原prepare→原createStorage→resume原restore/extend→runtime exact writer/OneShot→`__configure`先原configure，再构造staged host、active期注册早listener、返回幂等configured disposer；原resume全部成功返回→只读port发布/activate→返回原Handle。
2. 正常关闭：Handle同步draining→listener同步stop+handle.abort→await整host drain→原Handle active/maintenance/queued等待→原onDispose memory/session.dispose（此时才transcript.close）→configured disposer幂等stop/drain并移除listener、旧configured/releasePrepared→原resources/storage.dispose。host drain不依赖后续任何一步。
3. 构造失败：原configure抛错或listener未登记时host未发布且零active，按原builder/runtime及Factory rollback清理；若host构造/注册失败，立即stop staged host、回收已注册listener及原configured资源，不能丢原disposer。成功取得Handle后的属性发布/activate异常，Factory必须先await该Handle.dispose使早屏障执行，再走原prepared/storage rollback；不得先直接storage.dispose。
4. recreate：原snapshot→await releasePrevious（旧Handle.stop/drain/close完成）→原prepare新generation→createStorage/restore/extend/create→同staged configure→成功发布。新构造失败只回收新资源，不重建旧live；旧任务冷facts不派网络。原prepared/storage释放保持幂等，原失败和清理失败均保留。

可锁精确写集：A原`src/cli/ProjectSessionFactory.ts`、新`tests/cli/A-phase4-a2a-host-lifecycle.spec.ts`及A表；E原`src/cli/ProjectRuntimeRegistry.ts`、`src/cli/ProjectRuntimeResourcesBundle.ts`、`src/cli/ProjectSessionRuntimeBundle.ts`类型接线，新`src/cli/SessionA2AOperation.ts`、新`tests/cli/E-phase4-a2a-host-operation.spec.ts`及E表。B原OneShot/Provider无需再写，只有限方法实例/等待边复签；D固定配置/scope来源只读复签。无createAgentSession/AgentHandle/TurnRunner/Loop/工具/SDK公开写入。E若实际原Options路径不同须先登记，不能默扩。

最小门禁：真实原Factory实例+native storage+受控localhost peer send→有限结果；waiting零旧完成、显式query当前terminal跨refs单消费；prepare未入writer/HTTP/append/consume持gate时Handle.dispose均不能越过transcript.close，dispose调用同步拒新并真实abort IO；active session及maintenance取消已先发生、无listener等待环；另一session隔离；无配置无端口；configure失败零active、发布异常先Handle释放；recreate先旧drain再新storage及失败rollback；cold recover缺release证据unknown/零网络，准确已知release可只消费原fact；变generation拒旧binding。仅新增/受影响检查和入口strict，不复跑旧green、不安装/真实provider消耗；官方peer和完整外部互通另列缺证。

B已实读并接受早listener显式abort+完整drain取代其新增beforeSessionDispose hook候选；E的runtime可信generation及pure helper路径已对齐，recover真实release修正已发B收取，最终以`A0900-final-1`标识防在途命名交叉。本轮get_goal实际仍旧phase1 objective、status blocked、tokensUsed 219828、timeUsedSeconds 1025，remainingTokens/completionBudgetReport均null；不替换goal、不假complete。本轮只有文档准备、无生产/测试变更或动态复跑。

随后E明确回交“接受A0900-final-1”；B已回签required真实localRelease并落B.md:679起最终短合同。A已实读其原实例/Pick、早close、early listener、staged/发布与recover段，与本节一致；B表残留`queryTask`是旧消息命名，实际原方法为`client.query`，已直接提醒原owner更正。A/E测试准确路径分别为`tests/cli/A-phase4-a2a-host-lifecycle.spec.ts`及候选`tests/cli/E-phase4-a2a-host-operation.spec.ts`，后者待E最终表确认。A表no-index空白检查chunk7667e6 exit1且无诊断，仅新增差异。

## A0900-final-1正式装配实现与实际分批验证

README正式实施锁随后批准立即实施，并覆盖锁前E测试候选名：唯一E专项为`tests/cli/E-phase4-a2a-session-operation.spec.ts`，A仍`tests/cli/A-phase4-a2a-host-lifecycle.spec.ts`。本批A仅原Factory、新A专项及本文；没有Host.ts/核心hook/模型Provider/工具写入。

原Factory create/recreate真实返回同Handle上的只读`a2a`交叉端口，execute/recover实际可达。`__configure`在原configure后借exact `input.storage.transcript`，捕获compose后原OneShot方法receiver闭包；缺端口/storage或active状态不发布。组装失败先记assembly错误并返回原configured disposer，等完整Handle构造返回后publish抛出，Factory先await Handle.dispose再原rollback，避免在同步configure里丢已取得的原disposer。成功构造后才定义只读port/activate，stage无可调用操作；原configure自身抛错仍零active，走原builder rollback。

private controller只保最多8个execute/recover在途条目，首await前复制冻结JSON输入、保原signal并合并本地abort；先登记全Promise再进入prepare/read。每call单独原adapter，固定八字段binding显式构造，不spread凭据/operations；端点来自E规范化冻结的runtime selection，bindingId含真实generation UUID。完整任务包含prepare、唯一execute/观察append、finite消费及adapter释放，settle即删，无结果/history/重试store。recover也登记原read/consume，真实localRelease必填，不派网络/恢复旧live。

active期注册原dispose-start listener：同步stop全部准入/本地controller/client IO，显式handle.abort先取消maintenance/session，然后返回全host drain。原Handle实际等待listener后才原session.dispose/TurnRunner.close。drain用allSettled等全部完整任务，单项失败不短路其他写入；汇总失败沿原Handle dispose保留，资源仍按原生命周期回收。configured disposer只幂等drain/移除listener/原configured/prepared释放，非早屏障。recreate先await旧releasePrevious及其早drain/close后，才取得新storage。raw session.dispose及裸Factory.dispose不是本host释放保证入口，published资源须沿原Handle owner释放。

### 本组实际命令与出口

全部动态为Node22清继承NODE_OPTIONS，`node --import tsx --test`；末次各批用准确test-name-pattern，只新增/受影响例。入口strict为`node node_modules/typescript/bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck --jsx react-jsx --types node tests/cli/A-phase4-a2a-host-lifecycle.spec.ts`。Factory初版单入口strict也通过（session47058/chunk7ff27c；另一次显式收exit0），不把单生产类型通过当动态验收。

| 轮次 | 实际出口 | 准确证据 |
| --- | --- | --- |
| 首lifecycle1项 | chunkdae85f exit1 | fixture env未设PILOT_HOME，混入机器全局modules导致MODULE_CONTRACT_UNSUPPORTED；无生产结论，改测试隔离env |
| 次lifecycle1项 | session27234/chunk51c59b exit1 | fixture错误期待abort后的operation/dispose reject，实际有限unknown；原assert promise造成unhandled Missing expected rejection，改立即allSettled捕获并核真实结果 |
| 首6 distinct | session48190/chunk902696，6/6 exit0 | before-writer/admission/observation/consumption四门，HTTP body取消，max8/captured projectKey |
| 首6入口strict | session8453/chunk2cc480 exit0 | 新入口递归strict通过 |
| 新增6 distinct | session78329/chunk9d8a87，6/6 exit0 | configure/assembly/publication三失败，recreate正常/新configure失败两项，recover原source读门 |
| active/failed-drain首补strict | session96337/chunk982be2 exit2 | fixture错误用input.abortSignal与缺AgentInput.type，已改input.execution.abortSignal及type:text；无生产变更 |
| 上轮动态 | session87329/chunk7f881e在途TypeError，人工中止chunkf41109 exit1 | fixture错signal令running等待悬挂，严格失败后停止该运行；不算通过或基础设施失败 |
| active/failed-drain修后 | session42352/chunk88da86，2/2 exit0 | 真实active Handle.submit取消先于独立A2A门；一个reject仍等另一个writer门完成才close，最终dispose保失败 |
| 上轮入口strict | session76269/chunk731d10 exit0 | 修后严格类型通过 |
| 新listener注册失败 | session3478/chunk882f3b，1/1 exit0 | staged listener抛错未发布/零IO、原configured disposer恰好收取 |
| 最小旧Factory2项 | session29865/chunk045cca，2/2 exit0 | 原resume接管storage rollback、recreate保primary及两清理失败；非旧全套 |
| 最终新入口strict | session52261/chunk91571f exit0 | 全部当前15 distinct新专项及Factory/helper递归strict通过 |
| 最终空白 | tracked Factory chunk35b5f1 exit0；新spec chunk08b900 exit1无诊断 | 后者只是no-index新增差异 |

本批**15个distinct场景按6+6+2+1分批通过，非修后full15**，不复跑已绿项。四写门都有direct transcript.close spy，在门未放开时close=0；dispose调用后同步拒新，maintenance取消在门前发生。before-writer/read与admission门取消后零HTTP，observe/consume门前各真实1HTTP。HTTP body持门用真实localhost fetch并取消，原append/finite完成才关闭writer。max8覆盖全操作容量，快照断言准确projectKey；text虽修改但未独立wire断言，不扩证据。

失败/回滚门通过真实Registry→Factory→resume/build/runtime/OneShot/native链，只有故障注入用private prepare改原configure，未用伪OneShot/伪writer替换实现。三构造/发布失败及listener失败核无a2a/零HTTP/实际close与原disposer（configure本身未返回者不造disposer）。recreate在旧观察门持有时new storage数量不变，旧drain/close后才新writer；replacement配置失败不复活旧live。recover源读门同样阻止close且零额外HTTP。active门实际驱动Handle.submit至受控runner，显式abort在A2A gate前可见；受控runner不调用模型/provider。

生产Factory初版落地后没有行为后改，所有上述修复均为新fixture/新增门禁。所有本组exec已退出，无安装/shared dist/commit/push/deploy，dirty无关变化保留。

### E真实注入与操作链互审

A已实际读E最终纯helper全文、Registry同次UUID/安全整数分配、ResourcesBundle callback/selection深复制与URL.href规范化冻结、runtime.a2a，以及当前全部7个distinct新操作专项。query原admit→client.query→append→finite持久两步、unknown保remote、单action允许列表、真实refs、冷reopen恢复真实release及新generation拒旧目标，限定源码范围无具体阻断。URL非canonical端点原反例由E实际复现后在原ResourcesBundle修正，Factory与adapter/finite同源binding；不扩大其他生产。

E原owner回交：7 distinct分批通过，末次INPUT/AUTH等待→query当前terminal→同consumer新refs只一消费专项session93022/chunke99c36 exit0；最终E四生产+新专项strict session84802/chunk656824 exit0。此前URL反例chunkf7bd98 exit1，修后受影响session58950/chunk2eaafa exit0、strict21917/chunk261509 exit0，完整其余首失败/fixture与出口以E.md§28为原证据。A误代跑过当时5项chunkd4118a exit0，已主动披露，仅当时快照、不替E最终7项、不额外计distinct、不再代跑。

B已实读Factory完整生产及前12项门，原OneShot实例/finite与等待/回滚边无具体阻断；active/failed-drain2项及listener1项最终源码/出口已交B/E限定复签在途。D已收最终实际Factory配置/scope路径请求，只读来源复签待回，不把锁前合同当动态验收。以上仍是本地native/受控peer及host-only接口，官方peer/远端effect exactly-once、真实provider、SDK模型入口及全P0-27不冒完成。

E随后已直接回交最终限定复签，A已实读E.md§28最后“最后出口与有限互签收束”：再次实际读active准确signal、failed-drain另一gate等待与listener失败原release保留，接收882f3b/045cca/91571f全部实际出口，当前Factory及全部新门所审无具体局部阻断，A/E有限互签齐。B也已直接复签active/failed-drain两门无反等/短路阻断，其最后listener/旧2/strict准确出口已再次发回；不以在途旧表覆盖已收到实际结果。D.md最新实际来源表已实读：Registry/Resources/Factory单action及exact writer/finite来源、规范URL、真实generation均明确有限无阻断，D不代签生命周期动态。A表末次空白chunk1f7cea exit1无诊断。

B最终随后直接回交：实际重读active/failed-drain/listener完整断言和A正式实现/失败出口表，与Factory及15新项一致；真实实例/release/早abort/全drain/注册发布回滚所审无剩余具体B阻断，882f3b/045cca/91571f及分批15项准确接收，未代跑。A/B/E最终有限互签齐，D实际来源有限签保持；不改上述外部边界或旧goal状态。

D随后直接回交正式Factory复签，A已实读D.md:505起落盘：准确原writer/compose后port receiver、规范化selection的八字段binding、单action/同session consumer、staged成功只读发布及recover required真实release透传原finite/零网络，所审配置/scope来源与recover门无剩余具体局部阻断。release真实性仍为可信host前提，D不代签完整生命周期或独立跑测试；15distinct分批及91571f strict0按A原出口有限接收，失败保留。至此本批A/B/E互审与D正式来源有限复签均已收齐，本轮仅本文补记，无生产/测试更改或复跑。

## 09:32 原条款、释放边界与日志增量复核

本轮仅本文写入；按README09:32只读本组阶段4增量及原合同，不开放搜bug、不改生产或测试、不重跑旧green。实际get_goal仍原阶段1 objective、blocked、tokensUsed219828/timeUsedSeconds1025，remainingTokens/completionBudgetReport为null；工具无恢复/改objective入口，未新建替代或假complete。用户再次回复旧judge preflight要求保持文件范围、交原owner补接口：现场RuntimeObservation.ts:101已存在B原owner的hasDeliveryConsumer，phase-1/B.md:378起登记1/1和strict0；已转协调，不重复实现、跨写或复跑。true只表示sink.deliver函数存在。

### 原条款到实际能力

权威原条款为phase-0-work-items.md:254-271的P0-26/P0-27，以及同文件:2256-2278逐字承接的ME A2A-T1-T5；下表只复核A承接子义。旧阶段0差距作为来源保留，当前实现以本表及各正式批次原出口更新，不能由本表代签E完整ACP十一类或整个P0-27。

| 权威原条款 | 当前实际符号 | 已有原出口 | 当前结论及准确边界 |
| --- | --- | --- | --- |
| A2A-T2，本地operation与远端context/task多对多、状态及最近确认 | A2AObservation.ts:236/241/249 query准入/观察/read；:322/347/358 send；:466/473/483 cancel；:581/588/598 followup；原TranscriptEntry两类事实事件 | 本文07:00 query首7/7、受影响+新增2/2、strict6ef7e6；send首7/7及受影响1/1、strict0effa8；cancel/followup正式批原出口见各节，原失败不删 | 已实现原native完整commit与准确refs核对；originSend、完整binding和远端身份分别保留，query provenance不证明本地原send执行/授权。无latest查找或第二history/ledger |
| A2A-T2/T4，断连后查原task，不把未知当成功或新send资格 | prepareFresh:327-345；readA2AObservationFacts:616、loadA2AObservationFacts:629；Factory recover:496 | send ack/creator/read失败原专项；terminal首7中6过1败、修后受影响3/3与strict30d09e0；E原cold reopen操作专项已交 | 已实现纯冷读与有限recover；旧/pending/cold/ack不明不mint live，recover零HTTP。跨进程旧Promise、自动waiter/轮询/唤醒显式不支持；新generation拒旧binding，不能借新配置重绑旧task |
| A2A-T4，query/cancel确认、等待与原结果消费 | consumeA2ATerminal:701、consumptionOperation:652；B OneShotSubagentPort:71 finite | A终态七个distinct分批，B原finite九项及stricta533b2；E最新等待→query→新refs单消费e99c36 | 已实现同稳定consumer+完整binding+task的原terminal事件单次消费；仅当前真实terminal且原完整source有效、localRelease真实released时进入消费。waiting/message/unknown零旧report/hook/observer；旧lastConfirmation不替代当前terminal。不是外部业务effect/hook exactly-once，不造usage/turns/duration |
| A2A-T5，启动与卸载/替换、本地释放及远端证据分别确认 | Factory:377 composeDisposer、:425 publish、:442 host、:468 track、:506 stop/:514 drain；原AgentHandle:274/281 | A15 distinct按6+6+2+1分批、旧Factory受影响2/2、最终strict91571f；A/B/E互审及D正式来源有限签齐 | host-only已实现staged→成功发布、同步停接单/abort、整prepare→execute→append→consume→IO drain后才原storage close；失败不短路，recreate先releasePrevious。正常本地释放不证明远端cancel/停止或远端终态；不响应abort的有限drain未认证 |
| A2A-T5原owner释放适用范围；ACP dispose原资源边界 | 原Handle early dispose-start listener；Factory configured disposer为后段幂等清理，Factory.dispose只原MCP runtime集合 | A四writer门/recover读门close spy、active/maintenance早abort、failed-drain/listener/发布回滚实际门禁见正式表 | 保证入口是同原Handle.dispose及原releasePrevious。raw session.dispose绕过early listener、裸Factory.dispose不能证明已发布host全释放，明确不支持用这两条路径替代；不得给它们全资源receipt。此为接口适用边界，本轮未发现需扩大到新生命周期owner的具体缺口 |
| A2A-T1/T5完整激活与P0-27两端证据 | 当前仅Registry→Resources→Factory→handle.a2a可信程序入口；card primitive/完整激活政策由E核 | 真实native+受控localhost peer与本地生命周期出口；无新增官方peer/provider运行 | host-only实现可用；模型remote Provider/工具/公开SDK发布未实现且本批明确不开放。官方peer/provider及两端远端释放为外部缺证；card primitive存在不等于宿主已执行card准入。完整T1/T5及P0-27不能写通过 |
| P0-26 load/unknown/dispose与原恢复/事实查询区别 | 原SessionTranscriptReaderPort纯历史read；resumeAgentSession为有资源恢复；本批不另扩load | 本文ACP/CLI早前有限只读签，实际标准transport与load声明由E总表承接 | 不以resume等同只读load，不以runGet/reattach等同远端确认。A本轮未改这些实现；完整历史转换/标准client能力仍按E实际声明与缺证核定 |

### 本阶段A writer catch覆盖增量

原合同phase-1/catch-logging.md:7-10明确要求每个catch执行路径留定位日志，包含重抛/清理/Promise.catch，不能只假设上层最终记录。原A既有清单入口为phase-1/A.md“ A全范围日志合并清单 ”及A-catch-inventory.json/A-catch-handlers.generated.md；其中211文件/377 handler是该历史快照，**尚未合入本阶段新增Observation及Factory转交写集，不能充作当前全项目总量**。本轮按仅本组表限制在此登记增量，不改生成附录或运行枚举器。

本阶段实际生产写集三文件：A2AObservation.ts全新文件有3 catch；TranscriptEntry.ts本阶段新增事件联合无catch/Promise.catch/拒绝handler；Factory新增7 catch、1 Promise.catch、2 then拒绝回调，共10 handler，另1 allSettled聚合。合计新增13 handler，以下逐项判读；现成日志2处不能据此写全部覆盖。Factory原7个catch本层日志仍在，非本次新增；其他组helper/adapter/OneShot由原writer清单负责，不纳A计数。

| 本层位置 | 原行为与当前日志 | 复核结论/最小后续处理 |
| --- | --- | --- |
| Observation:217 persist、:342 prepareFresh | 保存后读回/确认失败包装CommitResultUnknownError，保原cause/receipt未知；均无本层日志 | 两处明确未覆盖。A原文件补warn和原call的session/turn/operation，再原样包装；没有signal证据不按错误名称猜正常取消 |
| Observation:725 consume终态catch | 已logCaughtError(a2a.terminal_consumption_unconfirmed,cause)，默认warn；随后只在commit未返回且非unknown时核原竞争赢家，否则append_unconfirmed | 路径已有日志，但未显式传可用consumer/session/turn、source原operation；建议A仅补原关联字段。须保commitReturned屏障/原竞争/unknown语义，不将日志改成重读或重试 |
| Factory:195 create、:263 recreate已取得Handle的回滚失败 | 仅failures.push(cleanupError)，外层原业务错在cleanup之前已记录，不覆盖该独立清理失败 | 两处明确未覆盖。A原Factory补cleanup warn及context.sessionKey，继续保原对象与AggregateError全部成员 |
| Factory:400 assembly失败 | 记assembly.failed/error、stop staged host，返回原configured disposer；publish以后才抛 | 无本层日志，不能用未来create/recreate日志替代。A补装配warn和input.handle.sessionId；保持延迟抛出以不丢原disposer |
| Factory:410 host.drain、:411 configured、:416 releasePreparedResources | 依次收集错误、finally移除listener，单错原抛/多错聚合 | 三处明确未覆盖。A分别记录cleanup warn、原session；保完整等待/原错误顺序/幂等，不用上层Handle的AggregateError诊断替代各原失败 |
| Factory:470 track的then拒绝回调、:472内部IO清理catch | work失败先实际disposeClient，再抛原错；cleanup失败聚合原work+cleanup；二者均无本层日志 | 两个handler明确未覆盖。A补work失败日志及独立IO cleanup warn；只有实际原signal取消依据才可debug。需要从捕获的operation/consumer沿本私有entry传原身份，不造operation或记录请求/凭据 |
| Factory:476 task.then第二回调 | 只active.delete(entry)，公开task仍保原拒绝；无日志 | 仅集合移除可沿原清单相同例外处理，但前提是同一task每条拒绝已有本层日志。当前:470未覆盖，且成功work后dispose失败绕过:470，故该前提尚不满足；A需在统一task失败出口记录或保证work/IO两失败边都记录后，再明确该删除回调免重复理由 |
| Factory:511 disposeClient.catch | 已logCaughtError(a2a.host.io_release,error)，默认warn；不替换memoized disposal，整task仍await它 | 路径已覆盖，缺显式可用session与原call字段；cleanup warn合理。A补字段时须避免stop与task重复记录同一IO失败，无关task不得失去记录 |
| Factory:517 allSettled消费 | 收全部rejected reason后聚合，无日志，单项不短路其他task | 非新增catch计数；不能直接当已覆盖。与track统一失败出口合并判读，每个实际失败在等待后聚合前需已有同owner可定位记录，禁止仅指望后段Handle日志 |

上述新增13 handler中：10处确定无本层日志（含work then拒绝）、2处已有warn但缺显式原关联字段、1处集合删除回调的免重复前提未成立；另allSettled失败覆盖需随统一出口核定。原Factory 190/200/207/258/267/273/372已有debug(AbortError/SidecarAbortError名称)/warn及sessionId日志；其名称分级为既有实现，本轮未认证全范围取消分类或重写原政策。新增清理失败不得因伴随取消统一降debug。

底层与stdio：本轮实读现成composition/catchLogging.ts，仅输出受限name/code、不dump message/raw请求；无当前observation时写stderr，logger/correlation/属性访问失败走固定stderr fallback，末级stderr失败明确不可递归且不替代业务错。该helper自身getter防护catch不是本轮A新增，不跨写E helper。observation存在时实际委托其logger，完整sink/stdio输出边界仍需B/E原owner证据；A本轮没有stdio动态复跑，不能仅凭helper字符串宣称协议全程无stdout污染。

### 具体可执行缺口交接

本次发现的本地可执行缺口是上表日志覆盖与原关联字段；当前仅文档登记，待协调另锁A原Observation.ts、原Factory.ts及一个A专属新增日志专项，随后由A实施。最小验证只覆盖新增路径：原post-save read失败保持CommitResultUnknownError同cause/receipt；构造/发布rollback与configured/drain/IO双失败保原AggregateError；普通失败warn、实际取消debug仅适用work；可用原session/turn/operation字段、敏感payload不输出、stderr与日志设施失败不替原错、纯集合移除不重复日志。复用现有gate受影响case，增加精确日志断言，不复跑全部15/旧green。生成清单合并由协调锁A增量/Factory原E清单转交，不能两组双计或把旧全项目覆盖泛称已完成。无其他已定位需本轮扩大生产写集的A条款缺口；这不等于完整ACP/A2A或阶段4通过。

### 09:32追加card激活缺口的Factory接缝准备

协调随后确认D定位的T1具体实现缺口：原host未把readCard纳入激活，E正在冻结card/selection准确短合同。该缺口不是外部互通缺证，必须本地补实现后才可收此格；前表host-only已实现仅指旧固定binding操作装配，不含card激活准入。本节仍仅文档，Factory唯一writer为A，E不跨写。已直接向E要原类型/helper准确签名，以下生命周期接缝不预记其尚未回交的协议政策。

现场原符号：A2AClientAdapter.readCard(input:CallInput):Promise<CardOutcome>在:394，必须独立scope.operations含card；返回available/unavailable及localRelease。原validCard:404已核固定endpoint/JSONRPC/1.0接口、基本shape及不支持required extension；不能把该方法存在当宿主已调用。原request:457同步登记IO，dispose:525同步closed/abort所有已登记controller，再await全部task并检查localRelease；deadline会取消本次IO，但不保证不响应abort的peer有限退出。E负责冻结标准真实必需能力/媒体与selection政策；不发明query/cancel布尔位、不扩大scope、不从卡片替换endpoint。

拟最小A生命周期短合同：private SessionA2AHost增加`verifyActivation():Promise<void>`（最终名字与E helper回交对齐），仅staged调用一次，复用原八字段binding的独立card-only client，不调用四操作prepare/append/finite，不写业务facts。原create/recreate取得完整但未发布的Handle后，先await该校验，成功且card IO真实released、card client实际dispose完成、Handle仍active、host仍staged，才同步原publishA2A→define只读port→activate→return。同栈不得在校验之前发布可用host；缺selection仍普通无端口/零card IO。

card-only client和其整verify任务须在第一个await/实际GET前同步登记到原host有界在途集合，或同一host内一个专属activation槽；不是第二registry/history/cache。stop必须覆盖staged activation：同步封口、abort校验原signal/controller并调用同memoized client.dispose，early listener等待完整verify与IO。verify不等待Handle.dispose/whenIdle/run/maintenance，也不调用自己的host.drain，避免listener反等。正常verify完成后移除活动项；stop/drain与verify并发时校验即使收到合法迟答也不得activate。

卡片unavailable/不兼容/必需能力不足、deadline/取消、release unknown或dispose拒绝均拒绝构造且零SendMessage/GetTask/CancelTask/followup；允许一次真实GET discovery，并不把零send说成零HTTP。失败先让verify自身完成其client清理，保原错误及独立cleanup错误，再由现create/recreate catch await已取得Handle.dispose，最后原prepared/storage rollback；不能先关writer或丢原configured disposer。若外部原Handle关闭已触发同清理，复用原memoized dispose与host stop，不重开IO。recreate仍旧releasePrevious完全结束后才新storage/card IO，新验证失败不复活旧live。

待E短合同必须精确落定的输入：card校验helper路径/签名、selection实际必需模式/能力字段、构造校验call的真实host身份与有限deadline来源。当前Factory create/recreate没有caller signal参数，不伪称已经接入新外部取消API；最小方案须沿原host controller/Handle listener与E批准的有限构造deadline，不默扩公开签名或伪造operation字段。已交E对齐后由协调锁，签名前不写生产。

拟最小门禁为新增原Factory/native+localhost专项：卡片404/坏shape/不兼容interface/缺实际必需模式均构造reject且四业务POST=0；成功卡片IO结束前Handle不发布；GET body gate下原Handle关闭先abort、writer close不得越过verify/IO；迟到available不能activate；校验与cleanup双失败保原聚合；无selection零GET；recreate先旧drain再新GET且验证失败原回滚恰一次。只新增/受影响门与入口strict，旧15/7不泛跑，官方peer/provider仍单列缺证。本节未实现、未运行这些门，不计入已有通过数。

### 09:32日志窄修正式实施与出口

协调README实施锁已批准A原Observation、Factory及新tests/cli/A-phase4-a2a-catch-logging.spec.ts，现已完成。Observation两确认catch补warn及原call session/turn/operation，terminal catch补原validated source call字段，原CommitResultUnknownError cause/receipt未知及commitReturned屏障不变。Factory装配、publication rollback、configured drain/release、prepared release各本层补warn及原session；活动entry仅保存原身份/取消signal及本条目有界logged集合，统一report调用现成安全helper。work仅原signal.aborted且原错误严格等于signal.reason时debug；IO/cleanup始终warn。原work与独立IO清理失败先分别记录、再保原AggregateError成员；新聚合标作已记录，terminal删除及allSettled仍明确调用同report以覆盖成功work后的IO失败，已记录同错误不再重复。本集合随entry settle删除，不成为业务账本/全局错误cache。没有新catch或吞错；13个增量handler均有本层日志调用或同条目统一安全report，allSettled逐失败同出口。旧全域清单未重新生成/认证。

实际命令为Node22清NODE_OPTIONS、node --import tsx --test此新入口；strict为原ES2022/NodeNext/noEmit参数只该入口。首7项session58840/chunkbb3421 exit1，3过4失败：fixture把commit原有包装unknown误期为底层原错，strict90039/b7a135 exit2是void|Promise disposer断言类型；保留失败。改为在明确原work接缝注入错误以验证task身份，实际native commit路径保留独立unknown/cause测试，disposer用async包装，不改生产合同。仅受影响4项session92791/c5cd1c 4/4 exit0；strict14093/2fbd24 exit0。新增success-work后IO拒绝、真实Registry create/recreate publication-cleanup两项session70041/b8b2c9 2/2 exit0；最终入口strict75089/8d6a92 exit0。共9个distinct按首成功3+修后4+新增2分批通过，非最终full9，未跑旧生命周期全套。tracked Factory空白e4efcc exit0；新增文件另全文no-index检查，不为工件重跑。

日志测试覆盖：native post-save persist/live确认原cause/unknown及creator0，terminal append有限unknown和原call；assembly/独立configured+prepared失败原对象，work普通warn/严格原取消debug且terminal不重复；stop与work/IO双失败持门等待及聚合，success-work失败IO的terminal安全出口；logger与stderr均失败仍保work原错；真实Registry/Factory create及recreate publication后清理失败各本层日志、原独立cleanup对象留在AggregateError。private assembly测试仅为窄日志/错误接缝，未冒完整Registry生命周期验收。无新增stdout写入，安全helper不输出private payload；全stdio协议动态、旧377 handler及其他writer仍不由此认证。所有本组日志exec已收取退出，未安装/提交/部署/写shared dist。

已实读并接受E.md§29.1准确card helper、标准模式条件及host行政call/私有30s deadline，协调随后正式锁实施：日志完成后顺序改A原Factory及新A-phase4-a2a-card-activation.spec.ts；E仅原SessionA2AOperation.ts及其新专项。以下card生产/验证结果待后节记录，不能把前述9日志例算card验收。

## A2A-T1发布前card校验正式实施与实际出口

README已正式锁两组写集，A完成日志窄修后顺序修改原Factory、新tests/cli/A-phase4-a2a-card-activation.spec.ts及本文。原A lifecycle GET fixture和新日志fixture因生产新增GET准入实际受影响，按锁最小更新，不改四业务POST计数、不修改E文件。原selection无card能力位扩展、无新registry/事实/公开caller signal。

Factory原create/recreate取得完整未发布Handle后，assembly未失败才await原host.verifyActivation，随后原publish/activate。assembly.failed仍直接交publish抛原assembly.error，避免先verify遮蔽listener等原失败，且该分支零GET。verify仅staged第一次创建card-only client，沿同八字段binding/原credentials；host行政call用本项目/session、a2a-activation:generationId构造标记及新UUID，私有30_000ms deadline与原controller.signal，不进业务facts。首await前track全校验+原client.dispose Promise进入原Set，E helper只读card/标准兼容；成功IO与清理结束并复核host staged/Handle active后才verified，activate再次核verified/状态。stop覆盖staged校验，early listener实际等全部task后才close，无verify→Handle.dispose/自身drain反等。失败先清理自身IO，原create/recreate已取得Handle的catch实际await原Handle.dispose，再沿旧rollback；原cause/独立cleanup聚合保持。

card校验复用前批统一report，没有新增catch/Promise.catch；四操作仍相同helper/writer/finite。校验结束后的状态复核rejection由create/recreate原catch明确记录，若Handle已停则拒绝发布。原task的logged集合只本条目错误去重，不泄请求/凭据，不成为业务ledger。没有把getCard当授权或凭card改端点；query/cancel无自造能力位，标准文本模式/required extension判断沿E原helper。

| 实际本组命令/出口 | 准确结果与范围 |
| --- | --- |
| Node22清NODE_OPTIONS，node --import tsx --test新A card入口；session20105/chunk8aad54 exit0 | 首11/11，无fail/cancel/skip；真实Registry→Resources→Factory→原runtime/native/localhost GET，未调用模型 |
| 同新入口strict ES2022/NodeNext/noEmit，session28998/7b8045 exit0 | 首11项类型与递归生产通过 |
| 补assembly原错门及available但release unknown/dispose失败门，仅test-name-pattern两新项；34350/3e18b8 exit0 | 新2/2；目前13 distinct按11+2分批通过，非最终full13。release unknown由明确CardOutcome注入，dispose失败由原方法包装注入，不冒真实网络释放故障 |
| 受GET影响原A lifecycle只before-writer/listener/publication三项；6354/4378ed exit0 | 3/3，原stop/drain writer门和原注册/发布回滚保留；未跑旧15全套，不新增distinct成绩 |
| 受GET影响日志只原work warn/private组装与真实create/recreate publication两项；79377/590cd5 exit0 | 2/2；private日志fixture显式fake card只做日志接缝、不冒真实IO。日志九项历史数字不累加 |
| 三A入口联合strict；88547/ad220e exit0 | 新card、新logging、原lifecycle当前源码递归严格类型通过；无产物 |
| tracked Factory/原lifecycle空白30f486 exit0；新card0c57f4、新logging5ddb50、新Observationbbf4c6全文no-index均exit1无诊断 | exit1仅新文件与空文件差异，不作失败或功能测试 |

实际13个card场景覆盖404/坏shape/不兼容interface/缺text拒绝且业务POST0、真实GET body与dispose清理双门未发布、好卡完成后同Handle不可改写port及真实send→waiting、行政turn未入native事实、未发布Handle关闭取消真实body且cleanup门前close0、迟到available不激活、真实30s行政call字段及通过推进测试时钟使入IO前已过期、卡片拒绝+独立cleanup保聚合、无selection零GET、recreate旧Handle释放后才新GET及不兼容新实例回滚、assembly原错零GET、available的release unknown/成功work后dispose失败均不发布。deadline测试验证原30s生成与到期门，不声称实际等待30秒；真实短期限body取消由E专项证明。所有本组exec已收取退出，无安装/shared dist/commit/push/deploy。

### E helper实际源码互审与原出口接收

A已实际读原verifySessionA2AActivation全文及E新5项：readCard available+真实localRelease、outcome/snapshot八字段binding都核；文本模式在同一skill有效input/output匹配，非空override优先/空fallback，query/cancel无需自造flags，不接管dispose/四POST/facts/endpoint授权。与A track实际清IO/发布接缝一致，所审范围无具体局部阻断。E原owner回交首5/5 session55351/chunk1550ee exit0（初输出3f151c）、strict96904/00f114 exit0；含真实localhost GET/错接口/required extension/模式、真实body取消与短deadline，release/binding差异为显式fake结果，不冒真实IO故障。A未代跑。当时在途的E原Registry定向与最终互审、B/D有限签均已由本节末尾实际回交收齐，此格当前已关闭。

本节补齐的是T1本地host激活门，不宣称官方A2A peer、真实provider/远端资源释放、模型/SDK公开Provider、全P0-27或阶段4通过。原raw session.dispose/裸Factory.dispose不构成本host释放保证的范围保持。旧真实goal仍phase1 blocked工具限制，未改目标或假complete。

B已直接回交并落B表“Card激活新增等待边有限只读复签”，A已实读：原Set完整helper+memoized dispose、末then仅同步状态无额外writer/IO等待、早stop/drain无反等、失败聚合与Handle回滚、assembly原错/迟答/recreate实际边无具体B阻断；13断言及11+2/受影响3+2/strictad220e均准确有限接收。D已直接回交并落D.md:565起，A已实读：八字段/原凭据/独立card scope、行政身份/期限非业务事实、同skill有效模式及query/cancel无伪flag、零POST/真实release发布门所审无具体局部阻断，原故障注入和推进时钟限制保留。二者只文档未代跑；B check67b1ad、D checka7fd68均exit1无诊断。A表该轮no-index check4c1078 exit1无诊断，仅新增差异；当时待E回交的历史状态由下一段最终出口取代，不再是当前待办。

E随后直接回交最终实际互签：完整Factory/new A card专项已读，assembly.failed保原错、staged整track/IO释放/状态复查后发布、关闭清理与迟答/rollback所审无具体局部阻断，准确接收A13按11+2及ad220e/旧受影响3+2，未代跑。E原Registry GET适配定向1/1 session70007/aec27c exit0；原helper+新card+原操作专项最终联合strict57172/8f35a2 exit0，全部E exec已退出；五新项仍首5/5，旧1不加新数。E三文件no-index c519bd/3424ab/063394均exit1无诊断。A按原owner准确出口接收，至此A/E实际互审及B/D新增边有限签全部收齐；本地card激活门和A日志窄修交协调限定收取，外部缺证/阶段整体未通过及历史失败保持。

E再次回交后已实读E.md§29.7-29.9最终落盘：卡片A/E/B/D签齐与aec27c/8f35a2一致，关闭上述历史在途格。E续锁日志14distinct分批、最终strictfebc87及ACP业务1000/安全namespace和load专名矩阵新增2+旧四码1共3项663150均为E原执行者出口，本轮A只接收文档状态，不代跑或将其计入A测试/签责；E明确未改A文件、全部exec退出，原失败/外部限制保留。本轮仅本文状态收口，无生产/测试变更或新增验证。

## 10:02 T3非流式产物原观察/冷读最终短合同

按README10:02及C最终P2裁定，本轮仅本文准备；不把Task原始快照或终态消费当已完成内容保存/交付，不因缺官方peer跳过本地必需缺口。已直接与E/B/C对齐：E原mapper/adapter负责真实Task一次有序产物投影，A原观察/commit保存与准确冷读，B原finite只暴露保存视图，C复签内容来源。生产须协调正式锁后实施。真实get_goal仍原phase1 blocked、tokensUsed219828/timeUsedSeconds1025、remainingTokens/completionBudgetReport null，不替换或假complete。

### 准确类型、字段与唯一writer

E原A2AContentMapper.ts导出`A2ATaskContent`：supported分支为`{kind:'supported',taskId,contextId?,artifacts:[{artifactId,index,canonical,parts,name?,description?,metadata?,extensions?}],usage:{availability:'unavailable'}}`，unsupported分支为`{kind:'unsupported',taskId,contextId?,issue:{path,reason}}`。详细artifact/part类型以E§30准确导出为唯一来源，A仅type-only import不自建第二mapper或Canonical格式。E原`mapA2ATaskArtifacts(task:unknown)`对一次非流式Task整批投影，不调用artifact chunk入口，不造append/lastChunk/contextId/Part ID；text/URL引用首期、零URI读取，非法/raw/data整批unsupported无部分内容，缺/空artifacts为明确supported空snapshot。metadata不变成usage或金额。

E四Task出口在TaskSnapshot必带`content:A2ATaskContent`，四种原observation统一可选`taskContent?:A2ATaskContent`，仅当前真实Task分支填同一投影。unknown或direct message不携带旧确认内容；旧记录无该可选字段保持缺省，绝不通过读时补字段改变旧commit payload或补造空数组。A四个原ObservationInput/原Transcript observed事件直接保存该字段于同一次原expectedEntries/commit，admission与terminal schema/key不变，不另写content事件/store。原保存/读函数名称及签名保持，只校验并允许该可选成员；TranscriptEntry沿原四action输入类型引用，不导入新持久格式版本。

A原Observation.ts新增唯一纯读导出（A/B最终已直接同意，替代交叉候选名A2ATaskContentView、A2AObservationContentView或facts顶层view）：

```ts
export type A2ASavedTaskContentView =
  | Readonly<{ kind: 'snapshot'; source: A2AObservationSource; content: A2ATaskContent }>
  | Readonly<{ kind: 'unavailable'; reason: 'not_recorded' | 'observation_unconfirmed' | 'invalid_source' }>;
export function readA2ATaskContent(
  facts: A2AObservationFacts,
  source: A2AObservationSource,
): A2ASavedTaskContentView;
```

该helper只消费已经由原`loadA2AObservationFacts(writer,{binding,source})`或原完整entries reader验证的facts及**同一**source，不是独立receipt验证器。实现需核source action/call与facts对应，返回JSON深复制冻结的视图；原refs含call，不另造view ID/调用身份。原四facts联合不加顶层DTO。B唯一在原SubagentProvider的A2AFiniteFacts新增必填`contentView:A2ASavedTaskContentView`，A2AFiniteInput不接caller内容、不变；原OneShot load成功后同处设置remote validated与此view，再进行localRelease/current/terminal消费各分支。加载前/保存未确认和非法source分别unavailable observation_unconfirmed/invalid_source，成功读到旧无字段则not_recorded；snapshot.content.kind只沿E supported/unsupported，不在外层再造available/unsupported联合。

### 原保存校验与兼容

A原query/send/cancel/followup观察shape只新增可选taskContent；存在时必须当前是对应真实known/task而非unknown/message，taskId严格等于本次远端Task，contextId只沿该次真实确认（query/cancel lastConfirmation.remote，send/followup current.remote）逐项相符，不用历史未知值补知。输入先原snapshot验证JSON等值/冻结；校验E投影的严格shape、supported artifact真实非空ID/索引连续有序且同快照唯一ID、parts索引连续/类型text或url与Canonical块一一对应、usage固定unavailable；unsupported必须本task/context且只含issue path/reason，无部分artifacts。投影正文不是请求/凭据，不输出进catch日志。A不重复执行远端mapper，不读取URI，不将metadata解析为账单。

原append从同writer读准入/ref完整commit后保存整观察；回读必须核完整expectedEntries含taskContent，ack未知不转confirmed内容。原精确refs loader保同一观察及内容，不读latest、不混另一task/source；旧缺taskContent仍通过原旧payload确认，只在视图层not_recorded。非法新内容不能偷偷剥字段而把内容保存报成功；真实远端Task state留在E原remote outcome，append未确认时finite内容为observation_unconfirmed，不重发、不抹真实远端已收到的终态。

### 身份、变更与读取副作用

完整binding八字段+taskId限定内容来源；artifactId与part index是该Task快照内来源身份，有序artifact/part及实际text/URL/元信息保留，重复文本不去重。跨快照内容相等按完整binding+taskId+有序投影结构深等值，refs/call/state/observedAt不构成内容版本；context新知只保来源，不能单因新query refs就称新内容已交付。单快照同artifactId重复或同原refs原commit payload不符是冲突/非法；不同refs同artifactId/part位置但正文变更可以是不同完整snapshot，不推断append/lastChunk，也不改为terminal_conflict。无hash/checksum或新内容ID。

本批只有不可变**保存视图读取**：每次准确refs/cold读取均可得到该snapshot，不执行外部delivery/report/hook/observer，不写content-consumed确认、第二ledger或自动poll/retry。原terminal_consumed只去重状态消费，不能吞掉后续query实际新内容；B须先建立当前source视图，已terminal consumed或消费unknown仍保当前view。旧refs仍原内容、新refs变内容可见，重复读相同内容不是新增交付副作用。不能宣称外部内容exactly-once；将来若要副作用交付须另锁原consumer/writer及崩溃确认，此批不预建协议。

### 准确候选写集与最小门禁

A唯一原`src/session/events/A2AObservation.ts`、原`src/session/transcript/TranscriptEntry.ts`（仅确有类型说明需要，已有别组dirty保留）、新`tests/session/A-phase4-a2a-task-content.spec.ts`及本文。E唯一原A2AContentMapper.ts、A2AClientAdapter.ts、SessionA2AOperation.ts、新`tests/cli/E-phase4-a2a-task-content.spec.ts`及E表；B唯一原SubagentProvider.ts、OneShotSubagentPort.ts与原`tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts`仅新增pattern task content view及B表。C只读内容来源复签，Factory与原生命周期本批无需写；无新ledger/registry/通用schema版本。原catch不新增时不为计数造catch；如实际新增须同锁本层安全日志。

A新专项拟验证同原native四观察准入→保存→close→冷exact refs正文/URL顺序及输入冻结；两artifact/重复text/part真实归属；旧观察缺字段not_recorded与新缺/空artifacts supported空区别；unsupported保存及真终态保留、坏task/context/index/shape拒绝、同refs内容篡改完整commit拒绝；新query refs同内容/变更内容均可读，原terminal consumed/already后当前view不被吞、冷重复视图零新写/HTTP/旧effect；ack丢失仍unknown后仅原完整commit核回。E实际装配handle/native/localhost联合验证四Task出口共用、零URI读取；B最小新finite例覆盖waiting/terminal/already/消费unknown/local-release unknown保view及usage unavailable。只新增/受影响门和入口strict，不重跑旧green。当前仅合同未实现、未运行，不预记通过；待C精确复签和协调正式锁后继续。

随后A/B/E直接回交已全部统一主段为`A2ASavedTaskContentView`、`readA2ATaskContent(facts,source)`及finite `contentView`，不留旧候选别名。E§30.1入口最终准确为`mapA2ATaskArtifacts(input:unknown):Result<A2ATaskContent>`：outer false只Task身份不足；合法Task的坏产物为outer true/unsupported，不抹真state。A接受此准确签名；B原Input/来源读取先后与上文一致，测试路径已齐。本轮仅本文准备，空白9e594d及10055a均exit1无诊断。

C随后已在“E §30与A/B落盘最终合同复签”实际读三组最终表后有限接受，A已实读其落盘结论：来源坐标与快照比较值分开，已知context冲突不能忽略；无需新增等值API/版本ID/比较缓存。A按此冻结保存校验沿本条实际确认的context并复用原已知context冲突门，不通过内容比较忽略它；新refs合法changed snapshot仍保真state。C无新增内容/usage阻断修订，原T3 P2仍待实际四Task→原commit冷读→finite门禁后才关。至此准确短合同/写集/测试名与C有限内容签齐，交协调锁实现；当前无生产或测试变更，无动态/strict复跑。

## T3正式锁：A原观察保存与纯读视图实施出口

README随后正式锁实施，A仅修改原A2AObservation.ts、TranscriptEntry.ts的一条原事件说明、新tests/session/A-phase4-a2a-task-content.spec.ts及本文。四action观察校验允许可选taskContent，并核当前真实Task身份/context、严格supported/unsupported shape、artifactId唯一、连续有序artifact/part索引、text/URL provenance、Canonical文本对应、metadata/extensions与usage unavailable；unknown/message不能携带旧内容。整个字段沿原snapshot和同次原expectedEntries保存，不造内容事件/schema/ledger，原refs篡改正文仍由完整commit核验拒绝。旧字段缺省仍原payload确认，视图返回not_recorded；新明确空内容则snapshot。新增纯读A2ASavedTaskContentView/readA2ATaskContent按已验证facts与同source的action/call核对应，深复制冻结，明确不是独立receipt校验器。无新catch、网络、URI读取、外部delivery/report/hook/observer或usage核算。

B/E只读互审发现A初版part optional漏extensions、query/cancel两处lastConfirmation.remote未被TS收窄，A原位补optional并沿contentMetadata校字符串数组，改为record guard取remote。主四action/cold fixture真实带urn:source，非法矩阵含number extension，不删合法provenance规避。用户对旧judge能力查询范围扩展明确要求“保持文件范围，交该文件owner补接口”，A已转协调；未修改RuntimeObservation.ts或替其owner补接口。

| A实际命令/出口 | 准确结果 |
| --- | --- |
| 新专项首轮Node22清NODE_OPTIONS、node --import tsx --test，session69356/chunkbb2d07 exit1 | 首6项5过1失败；四action fixture cancel漏原来源previousConfirmation，不是生产内容校验失败。其余旧字段/空snapshot、新refs变内容及单terminal、unsupported保state、非法shape/commit篡改、输入隔离/ack未知均通过 |
| 首入口strict session28551/chunk22e8ef exit0 | 原ES2022/NodeNext/noEmit/strict参数，只新入口递归生产类型通过 |
| 仅失败四action项session24866/chunk018cc6 exit1 | 补previous后followup仍按原规则拒绝终态来源，保留第二fixture失败；改为INPUT_REQUIRED来源及匹配previous，不放宽生产准入 |
| 四action fixture修后session45901/chunke57694 exit0 | 1/1，四原观察写入后真实dispose/重开writer、exact refs深冻正文与source，纯读前后原transcript字节不变 |
| 新入口加旧日志入口strict session68663/chunkb86bc2 exit0 | 递归生产与原日志fixture类型通过，不为类型门重跑旧日志动态 |
| 补direct message拒绝、helper action/call错误、同refs正文冲突、context新知/已知冲突，以及URL fixture对齐真实mapper引用格式后，session84289/chunkb52825 exit0 | 只受影响四action/非法矩阵及新context三项3/3；当前新入口7 distinct分批通过，非最终full7 |
| 上述新增断言首strict session15039/chunk2d8f59 exit2 | 新fixture facts union未收窄、readonly lastConfirmation赋值两处，保留失败；仅fixture改为action guard与不可变构造 |
| 最终入口strict session97918/chunke6a059 exit0 | 新入口及递归生产严格类型通过，无产物 |
| 原facts最小受影响idempotent/context两项chunkdf08c7 exit0 | 2/2，原同call冲突与context新知兼容保持；未跑旧全套，不计新distinct |

新7项以首成功5、修后四action1、新context1计distinct；b52825内两个已有case仅补边回归，不重复累加。原ack丢失例明确先result_unknown，再由同原commit确认且单write，不自动重发。新query refs同artifact/part变内容合法且after already消费保新view，旧refs原内容不变；原terminal只单状态消费、subagent_completed为0。所有A本批exec已收退出；无安装、shared dist、提交、推送或部署。官方peer/真实provider与远端资源释放不由native/localhost证明。

### A对E/B实际实现有限互签

A已实读E mapper/adapter四Task出口及真实host新专项：原content/envelope复用，合法Task坏产物整批unsupported保真实state，四出口相同投影进snapshot.content与observation.taskContent，unknown/message不复用历史内容；URL仅引用、重复文本/part provenance/extensions按序保存、无context合成或metadata计费。准确接收E首d0b5c7两项成功及A extensions差异失败、20bb38 strict失败、修后568858为E漏previous fixture失败、最终hostac2d49 1/1及f3c1a3 strict0；原logging3129db/mapperf16961各1/1为受影响旧回归。最终host确证四操作保存/各load view、冷recover旧cancel零额外HTTP（重启只有card GET1）、changed/same query仍view且terminal1/hook0。所审无具体E局部阻断，未代跑；E新增3 distinct分批而非最终full3。

A已实读B Provider必填contentView、Input未扩、OneShot exact load后先建view再判release/current/consume及新增四项：source未确认/非法不可用，consume未知/localRelease未知保saved view，already后新refs变内容可见，旧cold仍原文、usage unavailable，无新catch/外部副作用/ledger。准确接收B新4/4 b6c588、fixture affected1/1 41ecfb、最终strict19c3e7 exit0，首两次strict失败保历史；所审无具体B局部阻断，未代跑。

A/E/B最终互签及C实际内容复核仍待直接回交，以上不是合同签代替实际内容签；未自关C的P2、未宣布阶段4通过。旧真实goal仍原phase1 blocked工具限制，不替换、不假complete。

随后E/B均直接回交最终A有限签：E已实读七项最新direct message/同refs/source action-call/context增量与全部四checker/helper，结合原真hostac2d49，所审身份/内容/原commit/view边无具体局部阻断；B实读正式锁出口节与所有新增断言，原保存视图/等待/finite消费边无具体局部阻断。二者准确接收新7 distinct分批、两次fixture动态失败及新增fixture strict失败、e6a059最终strict0、df08c7旧受影响2/2，均未代跑。A/E/B相互最终有限实现签现已齐，C实际内容复核仍待原owner回交，不预关P2。

C随后已完成并落盘“ T3实际内容/usage最终复核与原P2关闭”，A已实读其完整结论：实际四Task投影、原观察完整commit、exact refs/cold及finite saved view所审无具体内容/usage阻断，原Task.artifacts具体P2关闭；准确保留A7/E3/B4分批、原失败及各最终strict，确认三组最终有限互签齐。该结论取代上段C在途格，仅此本地非流式支持子集问题关闭；官方peer/真实provider、外部交付exactly-once、流式/history及阶段4整体仍不在本次结论中。C仅表文与只读复核、未代跑。交协调限定收取，原blocked goal不改。

## 10:32 阶段2至4 catch增量清单归并

按README10:32仅新增本组A-catch-delta.json及本文，不改生产、历史generator/appendix或他组清单，不运行旧green。清单逐项列26个实际A生产增改路径、原writer与A/B/E历史基线指针、handler新增/修改/零增量、人工语义判读、原验证引用与具体限制。以原阶段2/3交付节及阶段4既有准确记录为来源；仅对这些路径及对应原机器条目作有界只读对照，不开展全仓重审。原A211文件/377 handler仍是历史快照，不能与增量简单相加当当前全项目总量。

新增distinct handler为阶段2零、阶段3五、阶段4十三：阶段3JsonlSessionPersistence显式upgradeFormat的publication catch/temp cleanup Promise.catch/writeTail拒绝三处，LoopPluginStateHistory无效保存state读取一处，TurnRunner已成功结果后的plugin保存失败一处；本层均明确安全warn，只有原temp ENOENT为expected/debug，无已知session/turn的文件升级处不伪造关联。阶段4原Observation三处与Factory十处，日志窄修是对这些已新增handler的修改，不双计为二十六；另Factory allSettled失败聚合单列一处。card与T3随后零新增handler，保原track/report和完整commit语义。Node旧坏行catch加incomplete、CommitReceipt旧outer catch加未知entity数据各为原handler修改，不冒新catch。类型/export及只透传字段的路径均据实际源码登记零。

真实writer交接明确：Factory历史在E清单，阶段4由A原锁独占；AgentLoopRuntimeFactory、Descriptor与Host的历史基线在B清单，本阶段A仅按明确锁写plugin输入/原定义limit及deadline子义，不吞并B其他生命周期改动。Host历史B把handle-rollback记catch而当前是Promise.catch，此逻辑位置未因A定义limit改动新增，清单明确交B/协调合并其来源，不把未知外组修改填A零总量。RuntimeObservation仍B，用户原指示保持文件范围；A没有读内部sink或跨写接口。

具体未核动态边已逐路径列出：阶段3三类新增保存/读取/升级日志站点的原测试证明行为、回滚与结果保持，但没有对每站点新增log/sink故障断言；不据此冒全平台动态证明。阶段4日志九distinct分批及最终strict8d6a92、card受影响590cd5/最终ad220e、T3七distinct分批/final e6a059均只引用原执行出口，原失败保留，本轮未代跑。原Factory七handler的按error.name降debug政策仅继承历史实现，未在本增量重新认证；safe helper底层不可递归/stdio完整sink归原owner。官方peer/provider、Linux/旧发行与raw dispose等限制保留，不沿用旧unresolved空。

本轮结构化读取最初误将E数组清单当A的files对象而失败，随后只读按各自真实JSON形状纠正；没有写历史清单或运行generator。交协调按path/owner做最终归并，发现具体漏项再定向，不自称全项目/阶段4通过；原blocked goal工具限制不变。

清单结构化最小检查chunk3c3899 exit0：26唯一路径/source存在、原evidence键有效、数字非负、added合计18与summary一致；本文空白4c057a exit0。本轮get_goal实际仍原phase1 objective/status blocked、tokens219828/time1025、remainingTokens/completionBudgetReport null，未更改或假complete。以上仅manifest一致性/空白，不算生产动态或重新generator验收；已交协调和B原Host记录差异。

JSON及本文最终显式尾空白/结尾换行检查9b9031 exit0。随后按用户新执行方式继续既有授权，不逐小批请求协调锁/验收；原owner不转移，跨writer真实冲突才升级，原失败仅受影响复验，已绿不重跑。旧blocked目标限制已实际核对并一次报告，不为腾位假complete；A本轮有界清单与交接已完成，不凭它宣称旧阶段1目标或全量任务完成。

B随后核清Host来源并落其delta crossOwnerBaselineClarifications，A已实读：phase1 B.md324已有handle rollback日志；inventory #/187/handlers/3把旧249行标catch，但同表父#/187/handlers/2/body已包含handle.dispose(...).catch。当前252行operation/warn/sessionId/onCleanupError原body一致，仅历史kind标签差异，不是阶段3 A/B新增；当前Host业务diff仅A锁定maxTurns/resume guard/value。A清单已把此项从未核改为明确基线说明，原B日志归属与A业务子义分别保留，不修改历史generator、不重跑动态；26路径与18新增distinct计数不变。

## A当前有界goal与最终归并交接

用户删除旧goal后，本轮实际get_goal返回goal=null；立即create_goal（无token预算）返回active，objective为“完成A组阶段4及阶段2–4日志增量剩余交付核对与最终归并交接，按autonomous-continuation最新授权和原唯一writer自主处理已定位本地缺口及适用最小验证，保留外部缺证，复用已有实现、测试和清单，不重做已完成项或搜新bug，向协调给一次最终可收口清单。”createdAt=1792552113。旧blocked各段仅历史，不能再作当前工具状态。

实读autonomous-continuation最新授权、README当前writer/剩余任务、acceptance末T3具体P2关闭及本表最终交付。最小结构核对99b513 exit0：26唯一路径存在、22个A/B/E历史基线path匹配、4个明确新路径、引用evidence key/汇总数/Host跨owner澄清及空白均有效，issues=[]。不运行生产测试或generator，不重复已绿、不重读全仓。当前已定位可执行A实现缺口无剩余；阶段3逐站点日志故障断言未核和原Factory旧等级政策未重认证仍为具体证据限制，不能改为全量动态通过或虚构新的必需实现。E同context多task验证/Gateway日志窄修和其他组清单仍归其owner，不阻止A本组交接、不冒其完成。

最终可归并交付为：原四观察事实/准确冷读与稳定terminal单消费；同Handle生命周期完整drain及card发布前准入；阶段4十三新增handler及allSettled逐失败诊断；T3不可变saved content view和具体P2关闭；阶段2–4二十六path/十八新增distinct日志delta，含原writer/基线/原验证/排除/具体未核与Host历史标签澄清。A/E/B及适用D/C实际有限签已按原记录回收，所有本组必要执行已退出。官方peer/client、真实provider、Linux/冻结旧发行、远端释放与阶段4整体等原缺证继续保留。交协调仅做全局归并和总裁定，无A生产/测试追加事项；不假称旧phase1目标完成，也不以本目标完成替代阶段整体通过。

最终manifest/交接空白与JSON检查ec0b79 exit0，合并清单已直接回交协调。update_goal已实际返回status=complete、tokensUsed=14220、timeUsedSeconds=71、updatedAt=1792552185，无token预算；仅完成上述A本轮有界核对/交接目标，不改全局验收结论。
