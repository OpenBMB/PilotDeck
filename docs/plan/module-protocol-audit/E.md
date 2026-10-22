# E 当前版本模块协议审查

状态：本域有界审查已完成，结论不通过，缺证保留；等待协调归并与修复派工。实查旧goal=null后新建有界无预算审查goal。实际root `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，HEAD `c2ce6d275164bc1224d0b53df6acb64ddaf0f1c3`；初始dirty仅原`pnpm-lock.yaml`及本轮报告目录。只读生产/旧测试，不修复、不安装/provider/commit/push，不写共享输出。唯一repo写集本文件；最小反例放 `/Users/a1/.codex/artifacts/pilotdeck-module-protocol-audit-20261022/E`。

## 范围与身份

原46模块身份待C追溯，本组先按真实公开Port与生产装配核以下领域，分组不是模块计数：Composition/publicHost、Plugin/Hook/Skills、Gateway/SDK、CLI/project runtime、ACP、A2A、Web/Frontend、Channels、Telemetry/RuntimeObservation/shared entity query。不把七槽、M01–21或目录数当46。production factory对应所有权及实体接入必须核，上一轮manifest缺证本轮为适用审查对象。

条款列：A=身份/版本/依赖/manifest，O=状态owner与scope/UNI，M=方法/错误/unknown/幂等，L=缺失/断连/停止接单/排空/替换，Q=producer→共享sink→公开query/完整性，V=类型/wire/兼容，P=持久/恢复/模型重建适用性。各项结论使用符合/不符合/缺证/不适用，不以历史green或类型存在替实际接线。

## 当前结论

本域不能签“全部协议符合”。已在当前基线确认11个实现问题，另有完整manifest/领域实体接入两项横向缺口；下面分别记录，不将缺证当实现通过。新审查未修改生产/旧测试。用户睡前授权允许审计归并后由协调锁唯一writer派修复；本报告不自行抢修。

原46身份由C负责追溯；C本轮反馈当前checkout/历史尚无可追溯的46个canonical ID清单，能证实职责基线、M01–M21审查单元与实际局部ModuleAssemblyRecord，三者不能互代。下表按真实Port和生产装配边界审查，不把18条维护卡行当18模块，也不声称替代46清单。公开Port/owner证据足以确定本域具体不符合，不依赖凑齐历史数字。单个实现内部未逐行验证的后端明确保留缺证；协调最终inventory仍归C/协调，不由本域新造。

C最终交付已核：`C.md:7–33`确认清单来源缺证并提供实际装配映射；E共享store对应`createLocalGateway.ts:2363–2428`中的M19，Gateway/registry对应M21.b/M21.c:registry，SDK对应`packages/sdk/src/module-assembly.ts:205–273`的M21.c，transport deployment仍按其实际Port声明，不升级为canonical身份。C模型侧`ProjectModelRuntimeBundle.ts:252–273`的unversioned记录和`RouterUsageObserver.ts:35–99`的producer覆盖分别归入E-MPA-MANIFEST-01/E-MPA-ENTITY-01；C-MPA-MANIFEST-01/C-MPA-ENTITY-01只保留领域子证据与C唯一writer，不再增加根因计数。C将模型侧影响标P1，协调归并时应保留该优先级依据，不能被E公共P2覆盖。

## 条款矩阵与实际装配

权威：`docs/architecture/module-entity-contract.zh.md:44–48,104–145,155–222,260–347,431–516,584–660`；取消/完成按原`agent-runtime-contract.zh.md`，扩展按`extension-session-contract.zh.md`，ACP按其专用合同。表内“符合”只表示指定边界的源码/反例已核，不代表该目录全量验收。共同N/A：纯投影/传输不拥有业务CommitReceipt、不负责重跑工具或恢复Promise；领域持久事实仍由原owner确认。

| 真实边界/入口与装配 | O：唯一owner/scope/状态写点 | A：manifest/依赖 | M/V：通信、错误、类型与重试 | L：生命周期/替换 | Q：实体链 | P：持久/重建 |
| --- | --- | --- | --- | --- | --- | --- |
| Composition `moduleAssembly.ts:100–262`，`composition/index.ts`公开；原root在`createLocalGateway:629`校验3条 | 符合：scope内装配快照，不建业务registry；authority重复校验 | 符合：clone/freeze、版本/方法/能力/环校验；全域覆盖仍E-MPA-MANIFEST-01 | 符合：factory前统一校验，失败聚合；不重试命令 | 不符合：drain reject后仍dispose同实例及依赖，E-MPA-LIFE-01 | 缺证：records observation为声明非业务producer | N/A：装配无业务持久状态 |
| 外部HTTP Port `registry.ts`、`runtimePorts.ts:91–145`、`HttpModuleClient.ts:33–181` | 符合：冻结模型/工具/Context路由，实际领域owner不迁入adapter | 不符合：binding/远端manifest只有部分字段，见共同manifest项 | 不符合：discovery不接caller取消/预算、已知未发仍unknown，E-MPA-HTTP-01；v2 envelope相关性有校验 | 缺证：无统一stop/drain Port；每次fetch有局部finally | 不符合：无领域entity producer/查询声明；引用ENTITY-01 | N/A：HTTP adapter不应建立第二history；composeToolPorts旧MC-01仍需D/B专项，不据本轮重签 |
| publicHost callback/HTTP `publicHostRuntimeAdapter.ts:95–174`、`publicHostHttpTransport.ts:11–96` | 符合：principal由host选择；只调已有Port；HTTP持有未交付body释放 | 缺证：operations目录不等于完整装配记录 | 符合：公开operation白名单、禁scope override、模型类型错误保持；全部领域结果逐方法validator缺证 | 符合：connection abort与pipeline/未交付stream关闭；provider自身排空归owner | 不符合：未建立public operation领域实体接入卡；ENTITY-01 | N/A：无独立持久事实；既有PublicHost产品证据不能证明全领域receipt |
| Plugin `PluginRuntime.ts:237–360,478–585`→`PluginRegistry.ts:31–181`，ProjectRuntimeResources选入 | 符合：project generation snapshot/session lease；retired实例等lease释放 | 不符合：`protocol/manifest.ts:3–23`仅包资源清单，缺scope/owner/deps/lifecycle等 | 符合：失败staging保留旧代、贡献静态聚合；activation完整管理回执缺证 | 符合：refresh拒绝disposed，dispose等refresh/leases/pendingDisposals；外部贡献具体dispose失败状态缺证 | 不符合：generation/install/activate/retire无entity接入 | 部分：磁盘为源、snapshot为投影；跨重启activation回执缺证 |
| Hooks `HookRuntime.ts:54–280`、`CallbackHookExecutor.ts:27–157`、`AsyncHookRegistry.ts:57–167`，`SessionInteractionBundle.ts:151,366` | 符合：session runtime持串行runTail，注册generation隔离，callback旧registration不删新实例 | 部分符合：SessionInteraction有hook assembly record；全部executor依赖卡缺证 | 符合：复制execution identity、阻塞/非阻塞显式、拒绝reentrant run/dispose；async完成需terminal output | 符合：总inFlight含已开始callback，停止后清async、late complete拒绝；外部async owner实际工作排空缺证 | 不符合：HookExecutionEvent是volatile观察，不是通用entityChange接入 | N/A：不另存Transcript；旧E-02不能照历史重新报告，当前register已按exact object删除 |
| Skills `SkillManager.ts:79–317,332–495`，`domainPorts.ts:39–117`、Gateway原skills方法 | 符合：user/project/builtin根分离，builtin禁变；原Manager唯一CRUD | 不符合：无完整装配/状态revision卡 | 不符合：外部管理调用固定operationId=skills-management，独立写不可区分，E-MPA-SKILL-01；只检结果object，逐方法wire缺证 | 缺证：CRUD无cancel/drain/并发修订声明；write后read失败的部分结果未显式描述 | 不符合：无skill create/write/delete/import entity producer→query | 部分：磁盘SKILL.md为源；无版本迁移/operation receipt；不把普通ok当CommitReceipt |
| Gateway原owner `InProcessGateway.ts:2654–2696,2938–2955`，WS `GatewayWsConnection.ts:307–315` | 符合：run持久投影归注入RunRegistry，session/turn归router/Host；输入project保持 | 符合：local3条记录先校验；全Gateway方法覆盖缺证 | 符合：run query透传scope、显式gap；entity_v2能力门禁；全部方法handler/validator逐项对应缺证 | 不符合：local宿主dispose错误被吞，LIFE-02；Gateway内部全turn并发排空不以这一边证明 | 不符合：gateway.run/delivery缺独立实体source；ENTITY-01 | 符合局部：run恢复从原snapshot/events；业务提交不由registry制造 |
| RunRegistry `gateway/run/RunRegistry.ts:20–37,61–end`，root注入选定对象 | 符合：key含project/session/run，文件锁+重载串行mutation；状态是Gateway投影 | 符合：root校验accept/append/get/events/recover实际方法；注入durability不推断 | 符合：requestMaterial判冲突、terminal拒写、顺序seq；历史E-05当前调用已spread input不重报 | N/A：Port无dispose，寿命归选定owner；caller等待写；真实进程崩溃/多进程锁缺证 | 不符合：未advertise gateway.run entity source | 符合局部：schemaVersion1、原snapshot原子替换/启动orphan fencing；任意损坏record结构验证缺证 |
| SDK `client.ts:1162,3023,3047,3539`、`module-assembly.ts:192–278`、`entities.ts:40–49` | 符合：每query专用transport，control/hosted listener各owner；query不写业务history | 符合局部：native/injected transport方法先检、SDK独立记录；tracking明确incomplete | 不符合：entity记录内部未知schema/null无拒绝，WIRE-01；旧mutation断连unknown修复不扩充为全API通过 | 符合声明边界：close是本地释放，非远端业务drain；忽略abort外部callback无认证 | 不符合：SDK自身无完整entity producer；读取同entity_v2，无另建store | N/A：SDK mirror不权威；包外安装为旧同基线证据，当前反例直接src |
| CLI boot/lifecycle `LocalGatewayBootResources.ts:43–178`→`LocalGatewayLifecycleBundle.ts:32–95` | 符合：original bootstrap登记/commit交生命周期owner；只管资源顺序 | 缺证：boot全部bundle无完整跨域assembly记录 | 不符合：清理失败只有warn且成功resolve，LIFE-02 | 不符合：router失败仍释放MCP/project/execution；不能认证parent安全释放 | 不符合：boot/rollback/shutdown无完整entity接入；ENTITY-01 | N/A：boot资源句柄不应持久化 |
| Project generation `ProjectRuntimeRegistry.ts:259–318,438–482,615–707,1837–1866` | 符合：sole generation publication/lease，原resourcesBundle拥有资源；storage具体A | 缺证：各provider有局部record不等于整个generation/Plugin/adapter清单 | 符合：reload staging失败聚合rollback，成功一次publish；storage/业务提交沿A | 符合局部：retire等session lease，dispose追踪runtimeDisposals；finally标disposed失败状态仍需专项，未凭静态下新缺陷 | 不符合：generation/reload实体无producer，现handle/unit/commit不覆盖它 | 部分：恢复走选定storage；generation内Promise/回调不恢复；真实reload跨进程缺证 |
| ACP `AcpGatewayAdapter.ts:77–159,162–487`→`AcpStdioTransport.ts`→`pilotdeck-acp.ts` | 符合：connection绑定session/project/cwd，prompt单活跃/uncertain fence，Permission归Gateway | 缺证：initialize v1 subset能力不等于完整host manifest；专用文档状态仍历史未实现，代码已实现不可按文档字面跳过 | 符合局部：严格stdio MCP/内容不支持拒绝、cancel匹配原run；无盲重发；外部标准兼容未重验 | 不符合：new取得session后prepare早失败漏close，ACP-01；load projection后已有rollback不误报 | 不符合：ACP binding/prompt/交付无领域entity producer/source | N/A：adapter不存第二history；load读原CanonicalMessage；实际恢复跨重启缺证 |
| A2A client `A2AClientAdapter.ts:128–547`，server `A2AServer.ts:43–439` | 符合局部：binding/call冻结，Task事实原Session owner；server无第二Task authority | 缺证：方法/能力支持子集有声明，完整module assembly欠缺 | 符合局部：先prepareLive事实再execute、单Promise无重发、append失败unknown；server续接consume原wait，事件save后publish；完整协议矩阵缺证 | 符合局部：client pending abort+body release，server停止接单/关闭任务/等requests；在途prepare全交叉时序缺证 | 不符合：A2A原事实只进入Session generic entry，缺A2A领域entity source；A子证据 | 符合原事实路径；query重建使用facts.read；真实远端/crash不在本轮验证 |
| Web入口/Browser client `publicHostHttpTransport.ts`、`web/client/GatewayBrowserClient.ts:58–end`，原Web modules router | 符合：browser仅投影/transport，server原domain Port执行 | 缺证：runtime能力投影有实现/contract/method，生命周期/状态owner卡不完整 | 符合既有同基线范围：两Web出口发送前普通失败、发送后unknown、同deadline；Browser全wire字段validator/重连流恢复缺证 | 缺证：Browser connect/request/stream close全部竞争场景未重跑；不能借旧browser绿代此项 | 不符合：公开Web/Channel operation无完整实体链；UI不应伪造业务producer | N/A：不另写history；session读取/文件恢复归A，A-MPA-FILE-03后续验收需覆盖 |
| Frontend assemble/runtime `ui/src/composition/assemble.ts:69–end`、`runtime.ts:20–52,97–242` | 符合：server能力权威、static catalog不授权，registry exact activeAssembly保护新代 | 部分：frontend id/contract/requires/API版本先检；完整lifecycle/observation卡缺证 | 符合：版本/重复贡献/依赖拒绝；模块所有页面功能/迁移枚举缺证 | 不符合：同步init漏已发布assembly，异步init未排空、cleanup重复dispose，UI-01 | 不符合：frontend lifecycle/entity tracking未接入；业务query仍走原owner | N/A：页面组件不拥有业务history；恢复UI配置仅各owner负责 |
| Channel common Port `protocol/types.ts:35–39`，bundle `ChannelAdapterBundle.ts:61–end`、server `pilotdeckServer.ts:95–324` | 符合：handle归server、配置映射归bundle、Session归Gateway、mapper state归原渠道 | 不符合：Port无完整manifest，`start`无ready失败状态描述；channel boolean delivery无法通用区分unknown | 不符合目标合同：`deliverCronResult`仅boolean，无平台ID/unknown/保证边界；作为缺证卡COV-CHANNEL-01，不为19后端逐个虚构bug | 不符合：close不等在途start/operation，CHANNEL-01 | 不符合：status快照不是领域entity历史，producer缺失 | 不符合：mapper失败write丢dirty，下次flush假成功，CHANNEL-02；snapshot schema/迁移缺证 |
| Telemetry analytics `collector.ts:39–end`→`sender.ts:80–end`，root `GatewayTelemetryBundle.ts:28–end` | 符合职责：analytics自身eventId/queue是独立用途，不是第二Transcript/实体终态 | 缺证：observer/collector/sender全部scope记录未装配校验 | 符合：observe失败隔离，不影响caller；上传有重试指标；端点未调用 | 不符合：retired observer逃过总dispose，TEL-01；sender正在flush时shutdown竞态另属缺证未下结论 | 不符合：不能把analytics envelope当RuntimeRecord或全实体链；与下行共享query分职责 | 部分：queue恢复为analytics缓存，非业务事实；真实上传/远端接收未验 |
| RuntimeObservation/EntityStore/Query `RuntimeObservation.ts:54–210`、`EntityTracking.ts:90–238`、`entityQuery.ts:12–96` | 符合：观察副本、容量/seq/conflict gap，原owner独立；授权每页/绑定scope/cursor | 符合局部：原root3条record含store；所有领域卡欠缺 | 符合：原schema/phase校验、下游失败隔离、公开project脱敏、query只读；filter返回语义依赖source尚缺对抗证据 | 符合局部：emit/query同步，memory不假durable；JSONL下游flush异常记gap | 不符合：开放类型已sink却不可公开query，ENTITY-01；外部SDK校验另WIRE-01 | 符合声明：memory=process_local/不可用，durable Session/ModelStats源读原owner；不宣称全历史 |

## 已确认问题与最小验收

所有E编号唯一owner为E；涉及领域producer只引用A/B/D/C各自ID。优先级是影响判断，非已授权修复写集。修复前需由协调确认精确writer。

| ID / 优先级 | 当前源码证据与影响 | 当前反例 / 最小后续验收 |
| --- | --- | --- |
| E-MPA-LIFE-01 / P2 | `src/composition/moduleAssembly.ts:226–232`：consumer drain拒绝后仍dispose consumer/provider并clear instances，依赖仍在使用就释放；即使最终reject也不满足parent资源留存 | `results.json` assembly-drain-failure：provider.dispose(workLive=true)，instances=0。修后drain未确认不得释放其依赖，错误和剩余占用可查；该通用helper公开但未发现production直接assembleModules调用，不夸为当前root必触发 |
| E-MPA-LIFE-02 / P1 | `src/cli/LocalGatewayLifecycleBundle.ts:64–95`：router shutdown异常被disposeStep吞掉，继续MCP/project/execution清理，local.dispose成功返回；可在活跃turn未排空时释放其环境 | results local-shutdown-error：router failed→mcp/project/execution disposed→resolved。验收故障drain留原错误/unknown，不释放受影响父依赖；无关资源是否可释放按依赖图决定 |
| E-MPA-TEL-01 / P2 | `src/telemetry/TelemetryObserverRegistry.ts:118–135,151–164`：replace/unregister从active Map移除旧registration，总dispose不追踪它们；root随后可shutdown base | results telemetry-retired-drain：registry disposed而oldDisposed=false；手动release并await previousDisposed才完成。验收replace/unregister两条退役路径总dispose等待/聚合失败 |
| E-MPA-ACP-01 / P2 | `src/adapters/acp/AcpGatewayAdapter.ts:137–150`先newSession后prepare，无catch关闭；`createLocalGateway.ts:1816`验证在registry前；Registry1569–1598校验/refresh也在1609后rollback的try之外 | results acp-prepare-failure：allocated orphan，adapter.dispose后closed=[]。验收早验证失败、refresh失败、返回错session、连接同期close都由原owner关闭恰好一次，失败保unknown；不误报Registry已覆盖的prepare内部失败 |
| E-MPA-WIRE-01 / P2 | `packages/sdk/src/entities.ts:45–49`只检外层enum和数组，返回声明为PilotDeckEntityHistory但记录可null/未知schema，reasons可number | results sdk-entity-wire：records=[null,{schemaVersion:999}]、reasons=[77]仍接受complete。验收封闭schema/phase/required field逐record拒绝，合法未知可选字段兼容 |
| E-MPA-HTTP-01 / P2 | `src/composition/HttpModuleClient.ts:34,66–78,104,180`：manifest先于caller signal，discovery独享timeout，再POST重置timeout；preaborted调用仍GET，且未发POST就报result_unknown | results http-predispatch-cancel：manifestDispatched=true、此前未settle，最终MODULE_ABORTED/outcome=result_unknown。验收单逻辑调用总budget、取消覆盖manifest/body，共享manifest waiter不互相误abort；已知未发普通cancel，mutation发后未知保留 |
| E-MPA-CHANNEL-01 / P2 | `src/cli/pilotdeckServer.ts:241–270`close只snapshot runningHandles，未等channelStarts/channelOperations；startAndTrack晚返回才stop(106–114)，故close完成早于已接受资源释放 | `channel-results.json`：start entered→server.close resolved→stop completed（实际HTTP Gateway listener，注入渠道start）。验收在途start/replace/stop全部归原close Promise，失败聚合、不双stop |
| E-MPA-CHANNEL-02 / P2 | `src/adapters/channel/protocol/ChannelStatePersistence.ts:85–101`I/O前删除dirty，mkdir/write/rename失败未恢复；后续flush看不到未存状态 | results channel-failed-save：实际临时目录first flush reject，修复路径后second flush resolve但无state文件。验收保留最新dirty，失败可重试且旧state不能覆盖期间新state |
| E-MPA-UI-01 / P2 | `ui/src/composition/runtime.ts:30–51`先publish再同步init；init同步throw直接逃逸无法拿cleanup。清理不等待init/cleanup，dispose无幂等门 | frontend-results 2/2：sync failure后activeAssembly仍指向失败代；async events=dispose,dispose,init-cleanup。验收失败rollback、late init排空、重复cleanup单次释放、旧cleanup不能卸新代 |
| E-MPA-ENTITY-01 / P2 | `EntityTracking.ts:168–192`source固定7类；`createLocalGateway.ts:1259–1276`仅Session/live/ModelStats三源；开放entity envelope的新类型虽正常入store仍被resolver过滤。全领域producer缺口见下节，不能因有通用接口签完整 | results open-entity-public-query：stored fixture.custom=1，public records=[]/unavailable/entity_source_unavailable。验收host显式覆盖已装配来源/实体及tracking缺口，不增加第二store/ledger；A/B/D原owner producer分别验收 |
| E-MPA-SKILL-01 / P2 | `src/composition/domainPorts.ts:85–99`每次管理调用固定operationId=skills-management，run固定、仅requestId变；独立create/write/delete被标同逻辑操作，违反operation/request分离。`SkillManager.ts:254–315`本地无operation/revision回执卡 | 静态证据，未推断远端已发生重复写。验收两个独立mutation operationId不同，同逻辑重试若支持则保持原ID，无自动重试；query不伪造业务提交receipt |
| E-MPA-MANIFEST-01 / P2 横向目标缺口 | root `localGatewayAssemblyRecords:2363–2435`只有store/registry/gateway3条；SDK有自身2+listener局部record，SessionInteraction有hook局部，其他model/execution记录属C/D。`PluginManifest`/`ExternalModuleBinding`/`ChannelAdapter`/FrontendModule的部分字段不能代每可替换模块完整A/O/L/Q卡 | 当前声明覆盖与目标不符；未臆造重复owner。验收按canonical真实Port补等价装配记录并在create前校验，不扩展v2 wire必需字段、不另建registry；不能只加无接线文本宣称关闭 |
| E-MPA-COV-CHANNEL-01 / P2 目标缺口 | `src/adapters/channel/protocol/types.ts:35–39`start返回唯一stop，deliverCronResult boolean；目标`module-entity-contract:654–656`要求平台接受/送达/失败/未知、messageId及dedup保证。例Telegram48–93缺包/缺token/启动异常返回空stop，server随即connected | 静态可复核，未启动外部平台。验收原Channel Port可表达声明范围/失败/unknown与ready，不把false变送达receipt；19后端各自保证边界必须登记 |

## Producer → Sink → Query 与去重交接

生产共享实例：`createLocalGateway.ts:631`new RuntimeEntityStore；`:632`SessionExecutionTracking注入同store、`:825`wrap；`:1243–1248`turn StoredRuntimeObservation同store；`ProjectRuntimeRegistry.ts:335–338`handle observer同sink。此处确认复用，不报告第二store。`RuntimeObservation.lifecycle:171–193`产host.unit.invocation；Handle/commit与Model producer分别归A/C，E只审共享接线。

公开路由：`createEntityQuery`每页授权→source scope校验/opaque cursor→领域read→record schema/scope→projection；`InProcessGateway.entitiesQueryV2`→WS `entities_query_v2`→SDK `experimentalEntities.query`。旧execution_entities_query仍走原tracking查询投影，不建立第二历史。跨重启memory失效明确，不以JSONL文件存在替全域durable。

| 实体来源 | producer/事实owner证据 | 当前sink/query事实 | 归属 |
| --- | --- | --- | --- |
| session.execution | D：SessionExecutionTracking117–123 | 同store，live advertise；本域接线符合试点，生命周期完整性归D | D producer，E共享 |
| context | B：ContextStore74/136仅context RuntimeRecord无entityChange；实际共享query空 | emit无entityChange在store104返回，不是完整domain chain | B producer问题引用E-MPA-ENTITY-01 |
| Task/Goal/PlanTodo/Workflow/Cron/AlwaysOn/SOP/Subagent | B逐域核无对应业务entityChange producer入口；已存Goal/SOP等事件仍可投影session.entry，不能泛称完全不可查 | root无这些domain独立source/lifecycle覆盖，不能宣称完整生命周期 | B-MPA-ENTITY-01等领域子证据；E公共覆盖 |
| Tool/Permission/Question | D：tool audit recorder；permission/question原SessionEventRecorder/Transcript | SessionEntitySource19–20只advertise session.entry/session.turn，不能按tool/permission/question领域实体检索 | D producer/INT问题；E公共覆盖 |
| MCP/LSP/Network/KM | D查未接统一业务entity producer，KM span_sink未接PD | shared root无domain source；catchLogging diagnostic不算业务接入 | D producer问题；E公共覆盖 |
| Metadata/fork/replacement/file snapshot/A2A facts | A：原事实持久；SessionEntitySource70–81统一泛化entry | 原事实可以session.entry查，但无上述领域source/lifecycle关联，不能冒完整领域历史 | A-MPA-ENTITY-01；E引用 |
| Plugin/Skills/Gateway delivery/ACP/Channel/Frontend/generation/analytics observer | 本域维护卡已核原owner/状态；无对应domain entityChange producer | 现有通用live类型/Session entry不足以覆盖 | E-MPA-ENTITY-01，非创建第二业务store的理由 |

交接不重复计数：D-TOOL-01 alias替换由D唯一处理，E插件贡献consumer后续回归要带入；D-NET-01原network body取消由D处理，不与本域HTTP discovery混同。A-MPA-FILE-03 oversize rewind删除风险由A唯一处理，E后续公开restoreFiles产品验收覆盖。B LifecycleRuntime只是HookRuntime delegate，E已审实际HookRuntime/registry释放owner。hasDeliveryConsumer旧批准已在当前RuntimeObservation100–101落实，不增加接口任务。两个历史catch helper批准已落实，现存helper不成为本轮新writer授权。

## 证据与未验证边界

稳定工件根：`/Users/a1/.codex/artifacts/pilotdeck-module-protocol-audit-20261022/E`。

- `probes.mts`直接import当前源码，8个反例断言全部actual0，输出`results.json`。本地真实文件系统仅临时fixture；ACP/HTTP/资源provider为故障注入，不能声称真平台/真provider。
- `channel-probe.mts`实际startPilotDeckServer+HTTP listener，注入可控ChannelAdapter；actual0，`channel-results.json`，finally释放所有gate/关闭server/删临时目录。
- `frontend.test.ts`实际import runtime.ts，mock仅generated catalog/API/permission registry；2/2 actual0，`frontend-results.json`。不是浏览器或生产页面验收。
- 前端首跑actual1为外部test绝对路径import Vitest API不被hoist识别；改外部config globals后2/2。未修改生产实现，没有把该工件配置失败算产品缺陷。
- 执行均显式Node22 PATH、unset NODE_OPTIONS；无构建/安装/provider请求，未跑无关全suite。反例await完成，未留必要exec session。
- 旧`protocol-remediation/E.md`列出的legacy/KM/SOP实际browser/包外安装证据仅作历史参考；本轮相关E生产文件相对c2ce6d275无diff，仍不代表本轮所有方法/全模块接受。没有重复跑旧green。

渠道后端盘点：生产loader实际15个generic key（telegram/discord/slack/matrix/mattermost/signal/whatsapp/bluebubbles/dingtalk/wecomCallback/email/sms/homeassistant/apiServer/webhook）加bundle原feishu/weixin/qq/wecom4个。已核common Port、loader、bundle、server lifecycle、mapper persistence/status，以及Feishu191–240/Telegram48–99样本；其余具体平台SDK/所有handler/独立dedup、发送恢复逐行与真实账号证据均缺证，不宣称19实现全部通过，也不以19目录作为原46数量。

其余明确缺证：publicHost逐方法运行时类型、Project generation失败资源状态及crash恢复、Browser多connect/流重建、A2A在途prepare/标准远端、Hooks外部async owner实际drain、全部CRUD并发修订。F1累计树预算用户不做；Windows/旧sidecar延后；真实远端/provider/Linux/nsjail/生产部署均未验。本轮目标是审查结论和可复核缺陷，不把上述缺证留空或改标PASS。
