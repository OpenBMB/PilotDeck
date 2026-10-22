# E 修复登记

收尾精确写集补充：src/extension/hooks/execution/HookRuntime.ts（原执行事实到ambient shared sink及实际executor装配验证）；src/adapters/index.ts、src/adapters/channel/protocol/ChannelAdapter.ts（新增既有合同类型导出）。通道热替换按原adapter实例drain已接单delivery，stop失败保留原handle，不新增业务receipt或重放。

telemetry原root补src/cli/GatewayTelemetryBundle.ts，将observer注册事实接入同entityStore的$project作用域；observer释放失败不提前shutdown其原base collector。query只对实际项目路径作路径替换，普通短ID不损坏关联ID。

ui/tsconfig.json lib从ES2020补至ES2022，覆盖实际使用的AggregateError/cause及引入的host record类型；不改变target/浏览器bundle版本。

A相邻发现builtin browser-use插件与同名standalone skill共用注册key，旧Map静默覆盖，新校验拒发布。E在原PluginRuntime staging合并standalone skill贡献至原插件，保真实MCP/插件能力与skill，不弱化重复真实plugin校验。

公共boot原事实补src/cli/LocalGatewayBootResources.ts；传入同RuntimeObservation，commit/rollback及LocalGatewayLifecycleBundle shutdown步骤投影至同sink，原bootstrap无第二状态账本。内部resource bundle只委托原root lifecycle，不另造可替换模块身份。

SDK消费补写packages/sdk/src/types.ts仅Cron新增result_unknown union，与B真实terminal保同分类；未修改原request业务行为。

ACP真实CLI sink补写src/cli/pilotdeck-acp.ts，与createLocalGateway选同RuntimeEntityStore；其公开结果不新增第二观测store。

公共边界补写精确路径：src/composition/{portAssembly,publicHostRuntimeAdapter,runtimePorts}.ts，src/adapters/{acp/AcpGatewayAdapter,a2a/A2AClientAdapter,a2a/A2AServer}.ts；portAssembly仅沿现有ModuleAssemblyRecord纯验证，不建注册表。UI result_unknown消费写ui/src/types/app.ts及components/main-content-v2/PlansAndCronJobs.tsx；Frontend装配等价卡写ui/src/composition/{runtime,contracts}.ts。

插件唯一写集补充：src/extension/plugins/runtime/{PluginRuntime,PluginRegistry}.ts 原generation/retire事实producer及validate-before-publish；Resources构造注入由D原owner写，E不跨写。状态观测不改变原lease/贡献生命周期。

状态：active。实查get_goal=null后建立新有界无预算修复goal。工作树为standalone-alpha1-claen-1009/PilotDeck，基线c2ce6d275；原pnpm-lock.yaml dirty保留。原audit/E.md不改。

唯一生产写集：src/composition/{moduleAssembly,entityQuery,HttpModuleClient,domainPorts}.ts、src/agent/runtime/observation/{EntityTracking,RuntimeObservation}.ts公共接口、src/telemetry/TelemetryObserverRegistry.ts、src/cli/{LocalGatewayLifecycleBundle,pilotdeckServer,createLocalGateway,ChannelAdapterBundle}.ts、src/adapters/acp/AcpGatewayAdapter.ts、src/adapters/channel/protocol/{types,ChannelStatePersistence}.ts、packages/sdk/src/entities.ts、ui/src/composition/runtime.ts；必要E原extensions/plugin/skills及adapter声明接线在动笔前补具体路径。各领域Bundle不跨写。测试仅E专用新增/原E相关测试，外部反例与候选在稳定artifact目录。

问题关闭条件：LIFE-01 drain失败保留依赖/未释放占用；LIFE-02 shutdown失败传播且不提前释放父资源；TEL-01退役观察者纳入总drain；ACP-01早期prepare失败原会话恰好一次回收；WIRE-01 SDK拒非法实体记录；HTTP-01总budget/取消贯穿discovery和body且未发不unknown；CHANNEL-01等已接单start/replace/stop；CHANNEL-02失败dirty可重试；UI-01 init失败rollback/异步drain/cleanup幂等；SKILL-01独立operation身份。公共MANIFEST/ENTITY沿原record/sink/query扩充真实接线，各域producer原owner写。渠道按真实15+4实现做有界覆盖矩阵，不凑46、不凭静态样本算全平台通过。

接口与验收随实施记录。无provider/新环境安装/shared dist或node_modules修改/commit/push/deploy；C独立复签，C模型由E只读复签，末尾记录原反例与受影响候选验证和未验边界。

新增精确写集：src/cli/{ProjectAutomationBundle,pilotdeck}.ts（原公共root的统一entity sink转传）、src/adapters/channel/loadEnabledChannels.ts及src/adapters/channel/telegram/TelegramChannel.ts（原通用渠道注册/启动真实失败传播）。必要Gateway实体producer写src/gateway/client/InProcessGateway.ts；渠道合同沿src/adapters/channel/protocol/原owner扩展。既有catchLogging.ts/catch-logging.ts路径用户已批准。

渠道失败状态有界补写：src/adapters/channel/{telegram,discord,slack,matrix,mattermost,signal,whatsapp,bluebubbles,dingtalk,wecom-callback,email,sms,homeassistant,api-server,webhook,feishu,qq,wecom}/*Channel.ts 原启动失败空handle标readiness.failed，server统一拒绝connected。weixin真实后台登录原handle标waiting_for_login/starting，不把启动等同登录完成。渠道结构化delivery为可选增量Port，legacy boolean仅accepted/unknown且不证明送达；逐平台真实账户不在本轮环境。

首轮回归：33项中31通过；HTTP 40ms调度夹具使请求在dispatch前到期，改可控body abort；原rollback用例期待consumer dispose失败后释放provider，与保留依赖修复合同冲突，改为断言provider不释放。第二轮33/33通过（assembly/entity query/SDK/ACP/HTTP/telemetry/持久状态/真实HTTP渠道生命周期）。首次渠道测试永不resolve启动导致t.after等待，已终止并改有界gate；历史审计反例未覆盖写。

## 当前实现与复签范围

状态：E生产修复及隔离验证收尾，等待最终候选命令归档；不是全平台/真实provider验收。原audit/E.md及其反例工件不改。唯一writer分工遵循README，A/B/C/D领域原producer不由E复制实现。

| 原问题 | 当前行为与反例闭合 |
| --- | --- |
| LIFE-01 | assembleModules释放失败保留exact实例及递归依赖；无关实例仍释放；创建/rollback错误合并保cause，不clear全部instances。 |
| LIFE-02 | LocalGatewayLifecycleBundle先seal/watcher/refresh，再drain子任务，再父router/MCP/project/world/telemetry；失败reject且不越过依赖边界。GatewayTelemetryBundle observer失败保原collector。 |
| TEL-01 | total dispose覆盖active+retired registrations；成功删除，失败含throw undefined仍draining并保owned引用；不把失败dispose宣称disposed。 |
| ACP-01 | allocation后prepare早失败关闭exact session；host确认或已尝试失败清理由标记防盲重复；返回错session、连接同期close和active取消沿原adapter。 |
| WIRE-01 | SDK每条record验证schema、producer序列、correlation、entity change及revision/phase，非法null/未知schema拒绝；未知合法可选字段兼容。 |
| HTTP-01 | 每call一个deadline贯穿discovery/POST/body；cold caller独立取消；成功manifest才缓存；preabort不dispatch不unknown，已发mutation的断连/坏JSON/坏关联保unknown；readOnly不误报写未知，不自动重发。 |
| CHANNEL-01/02 | close等已接受start/replace/stop及cron delivery；hot replace按exact adapter drain已接受delivery并先seal发送；失败stop保handle、不在其上重启旧代；state dirty仅成功rename后删除exact wrapper，失败重试最新snapshot。 |
| UI-01 | init同步失败撤销发布；异步失败rollback；cleanup memoized，先同步撤exact代贡献，再等late init/cleanup，最后逆序dispose；旧cleanup不卸新代。 |
| SKILL-01 | 每次独立外部mutation UUID；root已有逻辑operation沿ambient传给HTTP，不另生成不相关身份；无自动retry。原SkillManager仍唯一文件CRUD。 |
| MANIFEST/ENTITY | 下表真实选择点先validate，原facts直接emit到root所选同RuntimeEntityStore；开放entity类型通过wildcard live source公开查询。Durable session/model source优先，不造第二history。 |

## 真实边界矩阵

| 选择/原owner | 装配及版本/方法验证 | 原producer → 同sink → query / N-A边界 |
| --- | --- | --- |
| moduleAssembly / localGateway root | 原ModuleAssemblyRecord clone/freeze/deps/capability/authority检查；root store/registry/Gateway原3卡 | 纯装配快照不是业务entity；boot/rollback/shutdown原步骤投影gateway.boot/gateway.shutdown。 |
| 外部model/tool/context runtimePorts | host选binding先验证record，原v2 manifest/call实际合同与required方法；不扩大wire必需字段 | 领域producer仍C/B/D原owner；HTTP是transport，不独立存业务历史。 |
| publicHost callback/HTTP | createRuntimeHostCapabilityProvider对实际选中callable操作验证，借用Port寿命归caller | 原domain事实沿原Port；callback/HTTP只是scope/stream传输，独立业务实体N/A。 |
| PluginRegistry/PluginRuntime | replaceAll发布前完整record，scope/owner/lifecycle；真实plugin重复key拒绝。同名standalone skill在staging合贡献，保真实plugin port | 原generation publish/retire/dispose发plugin.generation，Resources传同ambient observation；query runtime-live。程序内版本/activation不认证跨重启。 |
| HookRuntime / executors | 原SessionInteraction record加5实际executor.execute guards；internal eventBus/asyncRegistry不造新可插拔身份 | execute started/response/throw原点发hook.execution，原trusted session/run/parent op；unknown async/timeout不伪确认外部效果。原LifecycleRuntime委托同producer。 |
| Skills | native SkillManagementPort 8方法先验；external按既有/vN domain contract及methods；disabled Port无业务mutation | root原CRUD started/result/unknown发skill，$project命名空间；文件权威不改；读/list非mutation，不制造receipt。 |
| Knowledge | 原native/independent/HTTP选择验证；query/write按既有operation定义分类 | 原Port call发knowledge.operation，ambient trusted范围，同sink；native query local协议夹具已验，不等真实KnowledgeCore后台。 |
| Gateway/run/delivery | root原RunRegistry实际方法先验；原registry是唯一run projection owner | InProcessGateway发gateway.run/gateway.delivery；原存储恢复不由此重做，局部memory历史不能代原durable run registry。 |
| Project generation | 原Registry stage/publish/retire/dispose观察，不建新registry；各domain bundle卡归原A/B/C/D | project.generation在projectId+$project，失败retire/dispose保unknown；session业务查询不能混用project生命周期namespace。 |
| ACP / A2A | ACP选Gateway必需newSession/submitTurn/closeSession先验；A2A实际client primitive/server选择点验证；host subset版本1与wire版本分别声明 | ACP binding/session，A2A原request发transport operation；不把HTTP成功当Task CommitReceipt。connection/session清理归原adapter，外部官方SDK本轮工具目录缺失未重验。 |
| Channels | 原server在start前channelRegistration record验证，19真实选择由测试构造但不连接账号；config alias按wecom_callback/api_server实际key | start/stop/delivery发channel/channel.delivery到projectId+$project；legacy boolean true仅accepted、false/throw unknown，结构化增量Port保platformMessageId；平台内部active处理和真实送达不由host包装认证。 |
| Telemetry | 原observer注册前验证observe/optional dispose，observer与collector寿命归原owner | 原register/dispose发telemetry.observer，同root sink；分析观测不变业务authority，observer失败不能重发业务操作。 |
| FrontendModule | browser等价record在publish前核identity/frontend API1/deps/lifecycle callable；backend contract只是选择兼容条件，不冒充FrontendModule API版本 | 浏览器投影、无原authenticated host sink，因此host实体producer N/A；原registry贡献状态仍浏览器本地，未另建上报store。 |
| SDK | 包内原assembly version/method guards；entities query内部record验证，无Node host helper依赖 | SDK query只是授权consumer及volatile mirror，独立业务历史N/A；解包消费者验证三个exports及wire拒绝。 |
| A/B/C/D领域边界 | 逐域完整卡/actual guard见原owner remediation/A–D.md；E只转同sink/可信project，SOP第六arg observationForCall及standalone AlwaysOn sink已转 | A session/file/meta/fork/plugin；B Context/Task/Goal/Workflow/SOP/Cron/AlwaysOn/Host unit；C RouterUsageObserver/model attempts；D tools/permission/MCP/LSP/network/world原producer。本表不相加为46或模块总数。 |

LocalGatewayBootResources/LocalGatewayLifecycleBundle/GatewayTelemetryBundle是同一个root的内部资源所有权实现，不是额外可替换domain模块；manifest身份继承原root与实际注入Port，无逐class伪造身份。Frontend/transport/SDK未拥有业务receipt属于职责N/A；外部provider实现未知的声明仍保incomplete，不能据此说其内部合同通过。

## 19 渠道声明边界

共同：不启动外部账号；声明由原registration选择读取并经ModuleAssembly验证。delivery类型现有19个均legacy_boolean，host只映本地accepted/unknown；结构化Port反例测试保platformMessageId。restart=none表示不保证平台跨重启去重，不否定cursor/mapper可持久化。已查看各原start/stop/send/filter，不把15 loader keys加CLI/TUI凑19。

| 实现 / config key | readiness/资源边界 | 原入站去重/retention声明 |
| --- | --- | --- |
| Telegram / telegram | 缺包/token/启动失败为failed；stop等待且失败传播 | 无adapter-owned去重保证；SDK行为不推断 |
| Discord / discord | 缺包/token/启动失败failed；destroy等待且失败传播 | 无adapter-owned去重保证 |
| Slack / slack | 缺包/token/appToken/启动失败failed；stop等待且失败传播 | 无adapter-owned去重保证 |
| Matrix / matrix | 缺包/配置/启动失败failed；stop等待且失败传播 | SDK sync状态不认证durable dedup |
| Mattermost / mattermost | 配置失败failed；原WS/reconnect stop | 无adapter-owned去重保证；socket close ACK未实平台验 |
| Signal / signal | 配置失败failed；原receive promise abort并等待 | timestamp不是adapter持久去重receipt |
| WhatsApp / whatsapp | 缺配置/bridge失败failed；原child/poll清理 | bridge message id内存Set，start清空 |
| BlueBubbles / bluebubbles | 缺配置failed；原poll timer/abort | guid内存Set，start清空 |
| DingTalk / dingtalk | 缺包/配置/启动失败failed；disconnect等待且失败传播 | msgId/messageId有界内存Set；无ID随机fallback |
| WeComCallback / wecomCallback | config key映射wecom_callback；缺配置failed；原listener close | 无adapter-owned去重保证 |
| Email / email | 缺包/配置/启动失败failed；原IMAP/timer stop | UID内存Set+server unseen，不认证跨UIDVALIDITY/重启 |
| SMS / sms | 缺包/配置/启动失败failed；原listener close | 无adapter-owned去重保证 |
| HomeAssistant / homeassistant | 缺包/配置/启动失败failed；原WS/reconnect cleanup | 无adapter-owned去重保证 |
| ApiServer / apiServer | config key映射api_server；原listener start/close | request不提供通用durable dedup承诺 |
| Webhook / webhook | 原listener；启动失败failed | delivery id内存TTL Map，跨重启无保证 |
| Feishu / feishu | 缺凭据failed；stream失败显式webhook fallback ready原因；stop失败传播 | event_id/message_id有界seenEvents；无ID时间fallback |
| Weixin / weixin | 无登录waiting_for_login、有保存凭据starting；原poll/login promise drain | 保存poll cursor不等per-message durable dedup ledger |
| QQ / qq | 连接失败failed，异步认证starting，非直接connected | 无adapter-owned去重保证 |
| WeCom / wecom | 缺包/配置/连接失败failed；原heartbeat/reconnect/WS cleanup | msgid/req_id内存TTL+max-size Map |

未认证：19平台真实入站/送达、所有媒体/群权限、各SDK stop的远端确认、跨进程去重及断网恢复。此轮关闭的是可表达保证边界与原server生命周期反例，不能将这些未验项写PASS。

## 精确验证与首红保留

工件根：`/Users/a1/.codex/artifacts/pilotdeck-module-protocol-remediation-20261022/E`。每个命令有同名`.log`与`-exit.json`，exit为工具实际值；不同运行含重叠测试不累加。

| 工件名 | 实际结果 / 范围 |
| --- | --- |
| source-final | **exit1, 60/62**。ACP CLI日志测试15/16旧空Gateway与新增actual guard不相容，TypeError requires newSession；不是忽略失败。 |
| source-corrections / source-corrections-02 | **exit1**。新Hook public query先发现parentOperationId未投影，后发现短projectId=p被全局replace污染parent ID；E保留原typed parent字段并只替换实际路径，均原实现修复。 |
| source-corrections-03 | **exit0, 37/37**。E13+HTTP20+ACP日志4；ACP夹具补实际newSession/submitTurn/closeSession，保原failure identity断言。修上行两轮Hook/query实现后全过。 |
| lifecycle-adjacent | **exit1, 29/30**。唯一失败旧telemetry bundle期望observer失败后仍shutdown base，与本轮dependency retention合同冲突。其余ACP dispose6、CLI10、channel8、observer3通过。 |
| telemetry-channel-final | **exit0, 4/4**。原telemetry失败反例改断言保base；19选择注册声明真实构造通过，不发平台请求。 |
| composed-final | **exit0, 52/52**。E14（加入plugin/skill同名）、public entity query、module assembly、lifecycle、automation、telemetry、19声明，真实本地WS/FS与故障注入，不是真provider。 |
| channel-final | **exit0, 9/9**。实际Gateway listener，启动/替换/移除/关闭；cron投递drain；失败candidate cleanup不在live资源上rollback。 |
| plugin-history-final | **exit0, 17/17**。A报告builtin browser-use重复后E合贡献修复，原file-history-durable-event及plugin-registry相邻过；A独立重跑原file-history3/3。 |
| boot-final | **exit1, 5/6**。旧BootResources夹具断言subagent先于watchers，与已接受新seal顺序冲突。 |
| boot-final-02 | **exit0, 6/6**。仅更新旧顺序断言，生产新boot观测不改变业务；bootstrap原reverse rollback/聚合也通过。 |
| ui-consumption | **exit0, 10/10**。JSDOM消费、rollback/drain/幂等，相邻render消费。 |
| candidate-types | **exit0**。第一次隔离production strict noEmit，仅src不含历史旧tests。 |
| candidate-build | **exit2**。候选尚未刷新B新增StandaloneAlwaysOnControlDeps，new sink字段不在旧候选类型；全src冻结刷新后消失。 |
| candidate-build-final / candidate-build-02 / candidate-build-03 | **exit0**。隔离production tsc emit；后续刷新新增原producer与QQ状态/技能接线后另有最终命令，见追加结果。 |
| candidate-ui-types / candidate-ui-types-final | **exit2**。前者AggregateError缺失，后者moduleAssembly.ts(271,100)构造第三arg cause不在原UI ES2020 lib。是本轮新引用触发，已由E改lib=ES2022，保target。 |
| candidate-ui-types-02 / candidate-ui-types-03 | **exit0**。修后隔离UI strict noEmit，空log。A已独立核02与UI build/browser工件，不引用首红final为绿。 |
| candidate-sdk-build / candidate-sdk-pack / package-consumer | **exit0**。现有依赖、隔离build/pack，解包到包外consumer；public root/a2a/embedded exports与非法entity wire拒绝。无pnpm/npm新依赖安装，无shared node_modules/dist写入。 |
| candidate-ui-build | **exit0**。原完整UI Vite production build，有既有large-chunk警告，不是失败。 |
| browser首次（session72939） | **exit1**。runner cwd仍主checkout，Vite原config按process.cwd解析react-dom失败；候选未缺依赖。runner改chdir(candidate/ui)后重验，不改产品解析策略。 |
| browser-02 / browser-03 | **exit0**。Chromium 1440x1000及390x844，原activateAssembly、真实Vite module graph，sync rollback/late init/cleanups/version guard；report无page errors。纯frontend acceptance harness，无backend/provider。browser/report.json及两截图。 |

C模型只读复签：E读取ProjectModelRuntimeBundle/ProjectRuntimeResourcesBundle、原RouterUsageObserver/native sink路径；模型19/19在source-final中独立全绿。指出providerAssemblyRecords只看sink、不看trusted projectId的一致性缺口，由C原owner改统一hasTrustedEntityObservation；C更后19/19 exit0已交。E签本地method guard、owned/borrowed rollback/lease、same-sink/query隔离，不签真实provider。C对E bounded复签已接受最终工件适用的manifest/entity/channel/UI行为，提出上述旧红日志归并要求；本节逐条更正，不抹除失败。

外部/环境缺证：本轮`/tmp/pilotdeck-gap-acceptance-20261021-E/tools`不存在，官方ACP/A2A SDK兼容组合未重验，也未新安装工具；provider/平台账号/Windows/旧sidecar/Linux隔离不在本轮PASS。B unknown不盲重放及Cron/AlwaysOn stop drain/domain facts由B专项原证据（freeze-final-third86/86、types-freeze-final0等）支持；E组合只验证所列root接线，不能代各B专项或真实SOP后台。

最终候选追加：`final-candidate-build-exit.json` **code0**（实际tsc生产emit）；`final-candidate-regression-exit.json` **code0,30/30**（从candidate-01自身源码执行E14、原file-history3、automation13）；`final-ui-build-exit.json` **code0**（最终FrontendModule API合同修正后原完整UI Vite build）。最终UI strict精确工件仍为`candidate-ui-types-03-exit.json` **code0**；最新浏览器`browser-03-exit.json` **code0**。core/SDK/UI产物全部写candidate-01，不写共享dist。所有本轮exec sessions均已退出，Chromium/Vite由finally关闭；无provider/新安装/commit/push/deploy。

候选路径：`/Users/a1/.codex/artifacts/pilotdeck-module-protocol-remediation-20261022/E/candidate-01`。`candidate-01-snapshot.json`记录初始HEAD/dirty，`candidate-01-updates.json`记录分批refresh精确路径与时间；后续报告仅引最终命令，前轮失败及绿证据保留不覆盖。canonical 46缺来源，按上述真实Port边界完成有界覆盖，不以维护卡行数造总数。

最终源码一致性：`source-parity-exit.json` **code0**、`source-parity.json` differences=[]，对工作树src与candidate-01/src逐文件直接比较，A/B/C/D冻结生产和E最终新增全部一致；不计算checksum。B最后只增Loop query测试/报告，不要求重复production build。测试/报告目录不以production src一致性冒称全文件快照。

最终状态：**本轮E有界修复、反例/受影响验证、隔离候选及C独立有限复签完成**。C最终回执已实读本报告和实际exit，关闭ACP夹具、telemetry依赖、UI lib三项证据归并意见；所读公共manifest/entity/channel/UI及最终工件范围无新增阻断finding。其精确边界记C.md，不冒全文件逐行重审、官方ACP/A2A兼容认证或真实provider/平台验收。旧active/收尾字样为实施过程保留，以本段和最终结果表为准。未提交、推送或部署。
